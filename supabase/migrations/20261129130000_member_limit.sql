-- Ev’et — bir çeyiz alanında en fazla 2 kişi (sahip + eş)
-- Supabase SQL Editor'de bir kez çalıştırın (veya `supabase db push`).

-- Her üye eklemesinde sınırı veritabanı düzeyinde uygular; istemci atlatılsa bile geçerlidir.
create or replace function public.enforce_member_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Aynı anda iki kişi katılmaya çalışırsa ikisinin de sığmasını engellemek için alanı kilitle
  perform 1 from public.workspaces where id = new.workspace_id for update;
  if (select count(*) from public.members where workspace_id = new.workspace_id) >= 2 then
    raise exception 'Bu liste dolu';
  end if;
  return new;
end $$;

drop trigger if exists members_limit on public.members;
create trigger members_limit before insert on public.members
  for each row execute function public.enforce_member_limit();

-- Zaten üye olan biri linke tekrar tıklarsa "dolu" hatası almasın
create or replace function public.join_workspace(p_code text, p_display_name text, p_side text)
returns public.workspaces
language plpgsql security definer set search_path = public, extensions as $$
declare w public.workspaces;
begin
  if auth.uid() is null then raise exception 'Giriş gerekli'; end if;
  select * into w from public.workspaces where invite_code = upper(trim(p_code));
  if not found then raise exception 'Davet kodu geçersiz'; end if;
  if exists (select 1 from public.members where workspace_id = w.id and user_id = auth.uid()) then
    return w;
  end if;
  insert into public.members (workspace_id, user_id, role, display_name, side)
  values (w.id, auth.uid(), 'member', coalesce(p_display_name, ''), p_side);
  return w;
end $$;

-- Sahip bir üyeyi çıkarır; çıkarılan kişi eski linkle dönemesin diye davet kodu yenilenir.
create or replace function public.remove_member(p_ws uuid, p_user uuid) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  if not public.is_owner(p_ws) then raise exception 'Yalnızca alan sahibi'; end if;
  if p_user = auth.uid() then raise exception 'Sahip kendini çıkaramaz'; end if;
  delete from public.members where workspace_id = p_ws and user_id = p_user;
  if not found then raise exception 'Üye bulunamadı'; end if;
  c := public.gen_code(7);
  update public.workspaces set invite_code = c where id = p_ws;
  return c;
end $$;

revoke execute on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.remove_member(uuid, uuid) to authenticated;
