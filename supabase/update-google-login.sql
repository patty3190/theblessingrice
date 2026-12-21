-- 2026-12-21 追加：後台用 Google 帳號登入，只有名單內的 Email 能登入
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- 原理：
--   1. admin_emails 是「可以進後台的 Email 名單」。
--   2. 有人第一次用 Google 登入時，Supabase 會建立帳號；不在名單上的 Email 一律擋下，連帳號都不會建立。
--   3. 在名單上的 Email 登入後自動成為管理員；從名單移除就自動失去權限。
--   名單可以在後台「運送與金流設定 → 後台管理員」新增或移除。

create table if not exists public.admin_emails (
  email text primary key check (email = lower(trim(email)) and email like '%@%'),
  created_at timestamptz not null default now()
);
alter table public.admin_emails enable row level security;
drop policy if exists "admin emails admin all" on public.admin_emails;
create policy "admin emails admin all" on public.admin_emails for all using (public.is_admin()) with check (public.is_admin());

-- 擋下名單外的 Email 建立帳號（Google 登入、後台 Add user 都一樣）
create or replace function public.only_listed_users()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.admin_emails where email = lower(trim(coalesce(new.email, '')))) then
    raise exception '這個 Email 沒有後台權限：%', new.email;
  end if;
  return new;
end $$;
drop trigger if exists only_listed_users on auth.users;
create trigger only_listed_users before insert on auth.users for each row execute function public.only_listed_users();

-- 帳號建立後自動設為管理員
create or replace function public.grant_admin_by_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.admin_emails where email = lower(trim(coalesce(new.email, '')))) then
    insert into public.admins (user_id) values (new.id) on conflict do nothing;
  end if;
  return new;
end $$;
drop trigger if exists grant_admin_by_email on auth.users;
create trigger grant_admin_by_email after insert or update of email on auth.users for each row execute function public.grant_admin_by_email();

-- 名單變動時同步管理員
create or replace function public.admin_emails_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    delete from public.admins a using auth.users u where a.user_id = u.id and lower(u.email) = old.email;
    return old;
  end if;
  insert into public.admins (user_id) select id from auth.users where lower(email) = new.email on conflict do nothing;
  return new;
end $$;
drop trigger if exists admin_emails_sync on public.admin_emails;
create trigger admin_emails_sync after insert or delete on public.admin_emails for each row execute function public.admin_emails_sync();

-- 防止把名單刪到一個都不剩（不然就沒有人能進後台）
create or replace function public.admin_emails_keep_one()
returns trigger language plpgsql as $$
begin
  if not exists (select 1 from public.admin_emails) then raise exception '至少要保留一個管理員 Email'; end if;
  return null;
end $$;
drop trigger if exists admin_emails_keep_one on public.admin_emails;
create constraint trigger admin_emails_keep_one after delete on public.admin_emails deferrable initially deferred for each row execute function public.admin_emails_keep_one();

-- 舊的帳號密碼管理員，也把他們的 Email 放進名單，避免被擋
insert into public.admin_emails (email)
select lower(u.email) from public.admins a join auth.users u on u.id = a.user_id where u.email is not null
on conflict do nothing;
