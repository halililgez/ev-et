-- Ev’et — ilk şema
-- Supabase SQL Editor'de bir kez çalıştırın (veya `supabase db push`).

create extension if not exists pgcrypto;

-- ---------- Tablolar ----------

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  wedding_date date,
  total_budget numeric(14,2) not null default 0 check (total_budget >= 0),
  currency text not null default 'TRY',
  invite_code text not null unique,
  share_token text not null unique,
  share_enabled boolean not null default false,
  share_show_prices boolean not null default true,
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.members (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  display_name text not null default '',
  side text check (side in ('bride','groom','shared')),
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index members_user_idx on public.members(user_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  icon text not null default '📦',
  color text not null default '#E8B4B8',
  budget_limit numeric(14,2) check (budget_limit is null or budget_limit >= 0),
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index categories_ws_idx on public.categories(workspace_id);

create table public.items (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  status text not null default 'todo' check (status in ('todo','researching','bought','gifted')),
  priority text not null default 'nice' check (priority in ('must','nice','later')),
  side text not null default 'shared' check (side in ('bride','groom','shared')),
  quantity int not null default 1 check (quantity between 1 and 999),
  planned_price numeric(14,2) check (planned_price is null or planned_price >= 0),
  actual_price numeric(14,2) check (actual_price is null or actual_price >= 0),
  store text not null default '',
  url text not null default '',
  notes text not null default '',
  photos text[] not null default '{}',
  purchased_at timestamptz,
  sort_order int not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index items_ws_idx on public.items(workspace_id);
create index items_cat_idx on public.items(category_id);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  store text not null default '',
  url text not null default '',
  price numeric(14,2) not null check (price >= 0),
  note text not null default '',
  is_chosen boolean not null default false,
  created_at timestamptz not null default now()
);
create index offers_item_idx on public.offers(item_id);
create index offers_ws_idx on public.offers(workspace_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.items(id) on delete cascade,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null default auth.uid(),
  author_name text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index comments_item_idx on public.comments(item_id);
create index comments_ws_idx on public.comments(workspace_id);

-- updated_at otomatik
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create trigger items_touch before update on public.items for each row execute function public.touch_updated_at();

-- ---------- Yetki yardımcıları ----------

create or replace function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.members m where m.workspace_id = ws and m.user_id = auth.uid());
$$;

create or replace function public.is_owner(ws uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.members m where m.workspace_id = ws and m.user_id = auth.uid() and m.role = 'owner');
$$;

-- Kategori, ürün ve teklif kayıtlarının workspace_id'si üst kayıtla tutarlı olmalı
create or replace function public.check_item_workspace() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.categories c where c.id = new.category_id and c.workspace_id = new.workspace_id) then
    raise exception 'Kategori bu çeyiz alanına ait değil';
  end if;
  return new;
end $$;
create trigger items_ws_check before insert or update of category_id, workspace_id on public.items
  for each row execute function public.check_item_workspace();

create or replace function public.check_child_workspace() returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.items i where i.id = new.item_id and i.workspace_id = new.workspace_id) then
    raise exception 'Ürün bu çeyiz alanına ait değil';
  end if;
  return new;
end $$;
create trigger offers_ws_check before insert or update of item_id, workspace_id on public.offers
  for each row execute function public.check_child_workspace();
create trigger comments_ws_check before insert or update of item_id, workspace_id on public.comments
  for each row execute function public.check_child_workspace();

-- ---------- RLS ----------

alter table public.workspaces enable row level security;
alter table public.members enable row level security;
alter table public.categories enable row level security;
alter table public.items enable row level security;
alter table public.offers enable row level security;
alter table public.comments enable row level security;

create policy ws_select on public.workspaces for select using (public.is_member(id));
create policy ws_update on public.workspaces for update using (public.is_member(id)) with check (public.is_member(id));
create policy ws_delete on public.workspaces for delete using (public.is_owner(id));
-- Ekleme yalnızca create_workspace() RPC'si ile

create policy mem_select on public.members for select using (public.is_member(workspace_id));
create policy mem_update_self on public.members for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy mem_delete on public.members for delete using (user_id = auth.uid() or public.is_owner(workspace_id));

create policy cat_all on public.categories for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy item_all on public.items for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy offer_all on public.offers for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));
create policy com_select on public.comments for select using (public.is_member(workspace_id));
create policy com_insert on public.comments for insert with check (public.is_member(workspace_id) and author_id = auth.uid());
create policy com_delete on public.comments for delete using (author_id = auth.uid() or public.is_owner(workspace_id));

-- Rol/owner alanının üye tarafından değiştirilmesini engelle
create or replace function public.guard_member_update() returns trigger language plpgsql as $$
begin
  if new.role <> old.role or new.user_id <> old.user_id or new.workspace_id <> old.workspace_id then
    raise exception 'Bu alan değiştirilemez';
  end if;
  return new;
end $$;
create trigger members_guard before update on public.members for each row execute function public.guard_member_update();

create or replace function public.guard_workspace_update() returns trigger language plpgsql as $$
begin
  if new.owner_id <> old.owner_id then raise exception 'Sahip değiştirilemez'; end if;
  return new;
end $$;
create trigger workspaces_guard before update on public.workspaces for each row execute function public.guard_workspace_update();

-- ---------- RPC'ler ----------

create or replace function public.gen_code(len int default 7) returns text language plpgsql set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  out text := '';
begin
  for i in 1..len loop
    out := out || substr(alphabet, 1 + (get_byte(gen_random_bytes(1), 0) % 32), 1);
  end loop;
  return out;
end $$;

create or replace function public.create_workspace(
  p_name text, p_wedding_date date, p_total_budget numeric, p_display_name text, p_side text
) returns public.workspaces
language plpgsql security definer set search_path = public, extensions as $$
declare w public.workspaces;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  insert into public.workspaces (name, wedding_date, total_budget, invite_code, share_token, owner_id)
  values (coalesce(nullif(trim(p_name), ''), 'Çeyizimiz'), p_wedding_date, greatest(coalesce(p_total_budget, 0), 0),
          public.gen_code(7), encode(gen_random_bytes(18), 'hex'), auth.uid())
  returning * into w;
  insert into public.members (workspace_id, user_id, role, display_name, side)
  values (w.id, auth.uid(), 'owner', coalesce(p_display_name, ''), p_side);
  return w;
end $$;

create or replace function public.join_workspace(p_code text, p_display_name text, p_side text)
returns public.workspaces
language plpgsql security definer set search_path = public, extensions as $$
declare w public.workspaces;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  select * into w from public.workspaces where invite_code = upper(trim(p_code));
  if not found then raise exception 'Davet kodu geçersiz'; end if;
  insert into public.members (workspace_id, user_id, role, display_name, side)
  values (w.id, auth.uid(), 'member', coalesce(p_display_name, ''), p_side)
  on conflict (workspace_id, user_id) do nothing;
  return w;
end $$;

create or replace function public.regenerate_invite_code(p_ws uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  if not public.is_owner(p_ws) then raise exception 'Yalnızca alan sahibi'; end if;
  c := public.gen_code(7);
  update public.workspaces set invite_code = c where id = p_ws;
  return c;
end $$;

create or replace function public.regenerate_share_token(p_ws uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare t text;
begin
  if not public.is_member(p_ws) then raise exception 'Yetki yok'; end if;
  t := encode(gen_random_bytes(18), 'hex');
  update public.workspaces set share_token = t where id = p_ws;
  return t;
end $$;

-- Salt-okunur paylaşım: giriş gerektirmez
create or replace function public.get_shared_workspace(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare w public.workspaces; show boolean;
begin
  select * into w from public.workspaces where share_token = p_token and share_enabled;
  if not found then return null; end if;
  show := w.share_show_prices;
  return jsonb_build_object(
    'workspace', jsonb_build_object('name', w.name, 'wedding_date', w.wedding_date, 'currency', w.currency, 'share_show_prices', show),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('budget_limit', case when show then c.budget_limit end) order by c.sort_order)
                            from public.categories c where c.workspace_id = w.id), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(to_jsonb(i) - 'notes' - 'created_by'
                                        || jsonb_build_object('notes', '',
                                                              'planned_price', case when show then i.planned_price end,
                                                              'actual_price', case when show then i.actual_price end,
                                                              'photos', '[]'::jsonb)
                                        order by i.sort_order)
                       from public.items i where i.workspace_id = w.id), '[]'::jsonb)
  );
end $$;

grant execute on function public.get_shared_workspace(text) to anon, authenticated;
grant execute on function public.create_workspace(text, date, numeric, text, text) to authenticated;
grant execute on function public.join_workspace(text, text, text) to authenticated;
grant execute on function public.regenerate_invite_code(uuid) to authenticated;
grant execute on function public.regenerate_share_token(uuid) to authenticated;
revoke execute on function public.gen_code(int) from anon;

-- ---------- Storage ----------

insert into storage.buckets (id, name, public) values ('item-photos', 'item-photos', false)
on conflict (id) do nothing;

create policy "photos read" on storage.objects for select to authenticated
  using (bucket_id = 'item-photos' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "photos insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'item-photos' and public.is_member(((storage.foldername(name))[1])::uuid));
create policy "photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'item-photos' and public.is_member(((storage.foldername(name))[1])::uuid));

-- ---------- Realtime ----------

alter publication supabase_realtime add table public.workspaces, public.members, public.categories, public.items, public.offers, public.comments;
