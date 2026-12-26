-- 新訂單 Email 通知
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- 官網訂單成立時，資料庫會呼叫下面的通知網址（預設是 Supabase 的 notify-order 程式，用 Resend 寄信）。
-- 若改用 Google Apps Script，到後台「運送與金流設定」換成 Apps Script 網址即可。

create extension if not exists pg_net;

-- 只有管理員看得到的設定（網址不公開，避免被拿來亂寄信）
create table if not exists public.notify_config (
  id int primary key default 1 check (id = 1),
  email_hook_url text not null default '',
  updated_at timestamptz not null default now()
);
insert into public.notify_config (id) values (1) on conflict (id) do nothing;
update public.notify_config set email_hook_url = 'https://chkmmzblqwqjfsmzrarq.supabase.co/functions/v1/notify-order', updated_at = now()
  where id = 1 and email_hook_url = '';
alter table public.notify_config enable row level security;
drop policy if exists "notify admin read" on public.notify_config;
create policy "notify admin read" on public.notify_config for select using (public.is_admin());
drop policy if exists "notify admin write" on public.notify_config;
create policy "notify admin write" on public.notify_config for update using (public.is_admin()) with check (public.is_admin());

-- 官網下單時，place_order 最後會把金額從 0 補上；這時明細也都寫好了，就寄出通知
create or replace function public.notify_new_order()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_url text;
  v_body jsonb;
begin
  if current_setting('fy.restoring', true) = '1' then return new; end if;  -- 從備份還原時不寄信
  select email_hook_url into v_url from public.notify_config where id = 1;
  if coalesce(trim(v_url), '') = '' then return new; end if;
  select to_jsonb(new) || jsonb_build_object('items', coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'spec', i.spec, 'price', i.price, 'qty', i.qty) order by i.id), '[]'::jsonb))
    into v_body from public.order_items i where i.order_id = new.id;
  begin
    perform net.http_post(url := v_url, body := v_body, headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 10000);
  exception when others then
    raise warning 'notify_new_order failed: %', sqlerrm;  -- 通知失敗也不影響下單
  end;
  return new;
end $$;

drop trigger if exists orders_notify_new on public.orders;
create trigger orders_notify_new after update of total on public.orders
  for each row when (old.total = 0 and new.total > 0 and new.source = 'web')
  execute function public.notify_new_order();

select 'ok' as result;
