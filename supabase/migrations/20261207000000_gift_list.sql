-- Hediye listesi: çift, çeyiz ürünlerinden seçtiklerini herkese açık bir linkte sunar.
-- Misafir giriş yapmadan bir hediye seçer; kimin seçtiği ve notu yalnızca üyelere görünür.

-- pgcrypto Supabase'de "extensions" şemasında; varsayılan ifade arama yolundan bağımsız olsun diye sarmalanır.
create or replace function public.gen_token() returns text
language sql volatile set search_path = public, extensions as $$ select encode(gen_random_bytes(18), 'hex') $$;
revoke execute on function public.gen_token() from anon;

alter table public.workspaces
  add column gift_token text not null unique default public.gen_token(),
  add column gift_enabled boolean not null default false,
  add column gift_show_prices boolean not null default false;

alter table public.items add column gift_listed boolean not null default false;

create table public.gift_claims (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null unique references public.items(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  guest_name text not null check (char_length(guest_name) between 1 and 80),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index gift_claims_ws_idx on public.gift_claims(workspace_id);

alter table public.gift_claims enable row level security;
-- Yalnız üyeler okur ve siler; ekleme sadece claim_gift fonksiyonuyla yapılır.
create policy gc_select on public.gift_claims for select using (public.is_member(workspace_id));
create policy gc_delete on public.gift_claims for delete using (public.is_member(workspace_id));

alter publication supabase_realtime add table public.gift_claims;

-- Misafirin gördüğü liste: seçen kişi ve not asla dönmez, yalnızca "seçildi mi".
create or replace function public.get_gift_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare w public.workspaces;
begin
  select * into w from public.workspaces where gift_token = p_token and gift_enabled;
  if not found then return null; end if;
  return jsonb_build_object(
    'workspace', jsonb_build_object('name', w.name, 'wedding_date', w.wedding_date, 'currency', w.currency, 'gift_show_prices', w.gift_show_prices),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'icon', c.icon, 'color', c.color, 'sort_order', c.sort_order) order by c.sort_order)
      from public.categories c
      where c.workspace_id = w.id and exists (select 1 from public.items i where i.category_id = c.id and i.gift_listed)
    ), '[]'::jsonb),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'category_id', i.category_id, 'name', i.name, 'quantity', i.quantity, 'url', i.url, 'sort_order', i.sort_order,
        'price', case when w.gift_show_prices then coalesce(i.actual_price, i.planned_price) end,
        -- Çiftin zaten aldığı ya da hediye geldi işaretlediği ürünler de seçilmiş görünür
        'claimed', i.status in ('bought', 'gifted') or exists (select 1 from public.gift_claims g where g.item_id = i.id)
      ) order by i.sort_order)
      from public.items i where i.workspace_id = w.id and i.gift_listed
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.claim_gift(p_token text, p_item uuid, p_name text, p_note text) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare w_id uuid; st text; n text := btrim(coalesce(p_name, '')); t text := btrim(coalesce(p_note, ''));
begin
  if char_length(n) not between 1 and 80 then raise exception 'Lütfen adınızı yazın'; end if;
  if char_length(t) > 1000 then raise exception 'Not çok uzun'; end if;
  select w.id, i.status into w_id, st
    from public.workspaces w join public.items i on i.workspace_id = w.id
    where w.gift_token = p_token and w.gift_enabled and i.id = p_item and i.gift_listed
    for update of i;
  if not found then raise exception 'Bu hediye artık listede değil'; end if;
  if st in ('bought', 'gifted') then raise exception 'Bu hediye az önce seçildi'; end if;
  begin
    insert into public.gift_claims (item_id, workspace_id, guest_name, note) values (p_item, w_id, n, t);
  exception when unique_violation then
    raise exception 'Bu hediye az önce seçildi';
  end;
  update public.items set status = 'gifted', purchased_at = coalesce(purchased_at, now()) where id = p_item;
end $$;

create or replace function public.release_gift(p_item uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare ws uuid;
begin
  select workspace_id into ws from public.items where id = p_item;
  if ws is null or not public.is_member(ws) then raise exception 'Yetki yok'; end if;
  delete from public.gift_claims where item_id = p_item;
  if found then update public.items set status = 'todo', purchased_at = null where id = p_item; end if;
end $$;

create or replace function public.regenerate_gift_token(p_ws uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  if not public.is_member(p_ws) then raise exception 'Yetki yok'; end if;
  t := public.gen_token();
  update public.workspaces set gift_token = t where id = p_ws;
  return t;
end $$;

grant execute on function public.get_gift_list(text) to anon, authenticated;
grant execute on function public.claim_gift(text, uuid, text, text) to anon, authenticated;
revoke execute on function public.release_gift(uuid) from public, anon;
grant execute on function public.release_gift(uuid) to authenticated;
revoke execute on function public.regenerate_gift_token(uuid) from public, anon;
grant execute on function public.regenerate_gift_token(uuid) to authenticated;
