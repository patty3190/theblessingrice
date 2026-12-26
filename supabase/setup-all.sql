-- 福運稻網站：全新 Supabase 專案一次設定（自動產生，請勿手改；改原始檔後跑 tools/build-setup-all.py）
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行，不會刪資料。
-- 包含：資料表與下單規則、禮盒專區＋照片空間、最新消息跑馬燈、新訂單 Email 通知（https://htveggekcjyavebvsqov.supabase.co）、後台 Google 登入名單、備份還原。

-- ======================================================
-- 來源：supabase/schema.sql
-- ======================================================
-- 福運稻網站資料庫結構
-- 用法：在 Supabase 專案的 SQL Editor 貼上整份內容，按 Run。可以重複執行。

-- ========== 資料表 ==========

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  shop_name text not null default '福運稻',
  fee_711 int not null default 65,
  fee_home int not null default 160,
  fee_pickup int not null default 0,
  free_shipping_over int not null default 1500,
  enable_711 boolean not null default true,
  enable_home boolean not null default true,
  enable_pickup boolean not null default true,
  enable_transfer boolean not null default true,
  enable_cash boolean not null default true,
  cash_label text not null default '現金（自取時付款）',
  bank_name text not null default '[銀行名稱]',
  bank_branch text not null default '[分行]',
  bank_account_name text not null default '[戶名]',
  bank_account_no text not null default '[帳號]',
  transfer_days int not null default 3,
  pickup_address text not null default '雲林縣大埤鄉大埤路399-1號',
  line_id text not null default '@348dlbqj',
  line_url text not null default '',
  phone text not null default '0906-660-740',
  email text not null default 'theblessingrice@gmail.com',
  ship_days text not null default '付款確認後 2–3 個工作天出貨',
  updated_at timestamptz not null default now()
);
alter table public.settings add column if not exists free_711_over int not null default 600;
alter table public.settings add column if not exists kg_711 int not null default 10;
alter table public.settings add column if not exists kg_home int not null default 20;
alter table public.settings add column if not exists ecpay_merchant_id text not null default '';
alter table public.settings add column if not exists ecpay_stage boolean not null default true;
alter table public.settings add column if not exists ecpay_subtype text not null default 'UNIMARTC2C';
alter table public.settings add column if not exists enable_cod boolean not null default true;
alter table public.settings add column if not exists cod_fee int not null default 0;
insert into public.settings (id) values (1) on conflict (id) do nothing;

create table if not exists public.products (
  id bigint generated always as identity primary key,
  name text not null,
  spec text not null default '',
  category text not null default '米',
  description text not null default '',
  price int not null check (price >= 0),
  stock int not null default 0 check (stock >= 0),
  active boolean not null default true,
  award boolean not null default false,
  image_url text not null default '',
  sort int not null default 100,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique,
  created_at timestamptz not null default now(),
  source text not null default 'web' check (source in ('web','line','myship','other')),
  customer_name text not null,
  phone text not null,
  email text not null default '',
  ship_method text not null check (ship_method in ('711','home','pickup')),
  ship_detail text not null default '',
  payment_method text not null,
  transfer_last5 text not null default '',
  transfer_reported_at timestamptz,
  note text not null default '',
  subtotal int not null default 0,
  shipping_fee int not null default 0,
  total int not null default 0,
  status text not null default 'unpaid' check (status in ('unpaid','paid','shipped','done','cancelled')),
  tracking_no text not null default '',
  admin_note text not null default '',
  paid_at timestamptz,
  shipped_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.settings add column if not exists liff_id text not null default '';
alter table public.orders add column if not exists line_user_id text not null default '';
alter table public.orders add column if not exists line_name text not null default '';
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('transfer','cash','cod'));
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_phone_idx on public.orders (phone);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id) on delete set null,
  name text not null,
  spec text not null default '',
  price int not null,
  qty int not null check (qty > 0)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- ========== 權限輔助 ==========

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ========== 安全規則（RLS） ==========

alter table public.admins enable row level security;
alter table public.settings enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "admins read self" on public.admins;
create policy "admins read self" on public.admins for select using (user_id = auth.uid());

drop policy if exists "settings public read" on public.settings;
create policy "settings public read" on public.settings for select using (true);
drop policy if exists "settings admin write" on public.settings;
create policy "settings admin write" on public.settings for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "products public read" on public.products;
create policy "products public read" on public.products for select using (active or public.is_admin());
drop policy if exists "products admin write" on public.products;
create policy "products admin write" on public.products for all using (public.is_admin()) with check (public.is_admin());

-- 顧客不能直接讀寫訂單，只能透過下面的 place_order / lookup_order / report_transfer
drop policy if exists "orders admin all" on public.orders;
create policy "orders admin all" on public.orders for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists "items admin all" on public.order_items;
create policy "items admin all" on public.order_items for all using (public.is_admin()) with check (public.is_admin());

-- ========== 下單（價格與運費都在伺服器端計算） ==========

create or replace function public.place_order(customer jsonb, items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.settings%rowtype;
  it jsonb;
  p public.products%rowtype;
  v_qty int;
  v_sub int := 0;
  v_fee int := 0;
  v_no text;
  v_id uuid;
  v_ship text := customer->>'ship_method';
  v_pay text := customer->>'payment_method';
  v_name text := trim(coalesce(customer->>'name',''));
  v_phone text := regexp_replace(coalesce(customer->>'phone',''), '[^0-9+]', '', 'g');
  v_detail text := trim(coalesce(customer->>'ship_detail',''));
  v_line_id text := coalesce(customer->>'line_user_id','');
  v_line_name text := left(trim(coalesce(customer->>'line_name','')), 60);
begin
  if v_line_id !~ '^U[0-9a-f]{32}$' then v_line_id := ''; v_line_name := ''; end if;
  select * into s from public.settings where id = 1;
  if v_name = '' or length(v_name) > 40 then raise exception '請填寫收件人姓名'; end if;
  if length(v_phone) < 8 or length(v_phone) > 15 then raise exception '請填寫正確的手機號碼'; end if;
  if v_ship not in ('711','home','pickup')
     or (v_ship = '711' and not s.enable_711)
     or (v_ship = 'home' and not s.enable_home)
     or (v_ship = 'pickup' and not s.enable_pickup) then raise exception '請選擇取貨方式'; end if;
  if v_ship in ('711','home') and (v_detail = '' or length(v_detail) > 200) then raise exception '請填寫取貨門市或地址'; end if;
  if v_pay not in ('transfer','cash','cod')
     or (v_pay = 'transfer' and not s.enable_transfer)
     or (v_pay = 'cash' and not s.enable_cash)
     or (v_pay = 'cod' and not s.enable_cod) then raise exception '請選擇付款方式'; end if;
  if v_pay = 'cash' and v_ship <> 'pickup' then raise exception '現金付款只限到福運稻實體店自取'; end if;
  if v_pay = 'cod' and v_ship <> 'home' then raise exception '貨到付款只限宅配'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 or jsonb_array_length(items) > 30 then
    raise exception '購物車是空的';
  end if;

  v_no := 'FY' || to_char(now() at time zone 'Asia/Taipei', 'YYMMDD') || lpad((floor(random() * 10000))::int::text, 4, '0');
  while exists (select 1 from public.orders where order_no = v_no) loop
    v_no := 'FY' || to_char(now() at time zone 'Asia/Taipei', 'YYMMDD') || lpad((floor(random() * 10000))::int::text, 4, '0');
  end loop;

  insert into public.orders (order_no, customer_name, phone, email, ship_method, ship_detail, payment_method, note, line_user_id, line_name)
  values (v_no, v_name, v_phone, left(coalesce(customer->>'email',''), 120), v_ship,
          case when v_ship = 'pickup' then s.pickup_address else v_detail end,
          v_pay, left(coalesce(customer->>'note',''), 500), v_line_id, v_line_name)
  returning id into v_id;

  for it in select * from jsonb_array_elements(items) loop
    v_qty := (it->>'qty')::int;
    if v_qty is null or v_qty < 1 or v_qty > 50 then raise exception '數量不正確'; end if;
    select * into p from public.products where id = (it->>'product_id')::bigint and active for update;
    if not found then raise exception '有商品已下架，請重新整理頁面'; end if;
    if p.price <= 0 then raise exception '「%」目前請透過 LINE 洽詢', p.name; end if;
    if p.stock < v_qty then raise exception '「%」庫存只剩 % 件', p.name, p.stock; end if;
    update public.products set stock = stock - v_qty where id = p.id;
    insert into public.order_items (order_id, product_id, name, spec, price, qty) values (v_id, p.id, p.name, p.spec, p.price, v_qty);
    v_sub := v_sub + p.price * v_qty;
  end loop;

  v_fee := case v_ship when '711' then s.fee_711 when 'home' then s.fee_home else s.fee_pickup end;
  if v_ship = '711' and s.free_711_over > 0 and v_sub >= s.free_711_over then v_fee := 0; end if;
  if v_ship = 'home' and s.free_shipping_over > 0 and v_sub >= s.free_shipping_over then v_fee := 0; end if;
  if v_pay = 'cod' then v_fee := v_fee + s.cod_fee; end if;  -- 貨到付款手續費併入運費
  update public.orders set subtotal = v_sub, shipping_fee = v_fee, total = v_sub + v_fee where id = v_id;

  return jsonb_build_object('order_no', v_no, 'subtotal', v_sub, 'shipping_fee', v_fee, 'total', v_sub + v_fee, 'payment_method', v_pay);
end $$;

-- ========== 顧客查訂單（需訂單編號＋手機） ==========

create or replace function public.lookup_order(p_order_no text, p_phone text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'order_no', o.order_no, 'created_at', o.created_at, 'status', o.status,
    'customer_name', o.customer_name, 'ship_method', o.ship_method, 'ship_detail', o.ship_detail,
    'payment_method', o.payment_method, 'transfer_last5', o.transfer_last5,
    'subtotal', o.subtotal, 'shipping_fee', o.shipping_fee, 'total', o.total, 'tracking_no', o.tracking_no,
    'items', coalesce((select jsonb_agg(jsonb_build_object('name', i.name, 'spec', i.spec, 'price', i.price, 'qty', i.qty)) from public.order_items i where i.order_id = o.id), '[]'::jsonb))
  from public.orders o
  where o.order_no = upper(trim(p_order_no))
    and o.phone = regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g');
$$;

-- ========== 顧客回報匯款末五碼 ==========

create or replace function public.report_transfer(p_order_no text, p_phone text, p_last5 text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if p_last5 !~ '^[0-9]{5}$' then raise exception '請輸入 5 位數字'; end if;
  update public.orders set transfer_last5 = p_last5, transfer_reported_at = now(), updated_at = now()
  where order_no = upper(trim(p_order_no))
    and phone = regexp_replace(coalesce(p_phone,''), '[^0-9+]', '', 'g')
    and payment_method = 'transfer' and status = 'unpaid';
  if not found then raise exception '找不到待付款的訂單，請確認訂單編號與手機'; end if;
  return true;
end $$;

-- ========== 取消訂單時自動把庫存加回去 ==========

create or replace function public.orders_on_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('fy.restoring', true) = '1' then return new; end if;  -- 從備份還原時保留檔案裡的內容，不動庫存
  new.updated_at := now();
  if new.status = 'paid' and old.status = 'unpaid' and new.paid_at is null then new.paid_at := now(); end if;
  if new.status = 'shipped' and old.status <> 'shipped' and new.shipped_at is null then new.shipped_at := now(); end if;
  if new.status = 'cancelled' and old.status <> 'cancelled' then
    update public.products p set stock = p.stock + i.qty
    from public.order_items i where i.order_id = new.id and i.product_id = p.id;
  elsif old.status = 'cancelled' and new.status <> 'cancelled' then
    update public.products p set stock = greatest(0, p.stock - i.qty)
    from public.order_items i where i.order_id = new.id and i.product_id = p.id;
  end if;
  return new;
end $$;
drop trigger if exists orders_on_update on public.orders;
create trigger orders_on_update before update on public.orders for each row execute function public.orders_on_update();

-- ========== 函式權限 ==========

revoke all on function public.place_order(jsonb, jsonb) from public;
revoke all on function public.lookup_order(text, text) from public;
revoke all on function public.report_transfer(text, text, text) from public;
grant execute on function public.place_order(jsonb, jsonb) to anon, authenticated;
grant execute on function public.lookup_order(text, text) to anon, authenticated;
grant execute on function public.report_transfer(text, text, text) to anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- ========== 示範商品（價格請在後台修改） ==========

insert into public.products (name, spec, category, price, stock, award, sort, description)
select * from (values
  ('白米', '一斤', '米', 80, 50, true, 10, ''),
  ('糙米', '一斤', '米', 90, 50, false, 20, ''),
  ('胚芽米', '一斤', '米', 90, 50, false, 30, ''),
  ('玄米茶', '12 入', '玄米茶', 250, 50, true, 40, ''),
  ('阿里山玄米紅茶', '12 入', '玄米茶', 350, 40, true, 50, ''),
  ('阿里山玄米烏龍茶', '12 入', '玄米茶', 300, 40, false, 60, ''),
  ('阿里山玄米咖啡', '單包裝', '玄米茶', 40, 100, false, 70, ''),
  ('玄米甘酒', '300ml', '甘酒', 300, 20, false, 80, ''),
  ('香檬甘酒', '300ml', '甘酒', 360, 20, false, 90, ''),
  ('糙米餅', '70 克', '米食', 100, 40, false, 100, '不油炸、無添加。')
) as v(name, spec, category, price, stock, award, sort, description)
where not exists (select 1 from public.products);

-- ======================================================
-- 來源：supabase/update-giftbox.sql
-- ======================================================
-- 2026-12-21 追加：禮盒專區（新年禮盒）
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- 禮盒就是分類為「禮盒」的商品；首頁要不要顯示禮盒區塊由 settings.giftbox_on 控制。
-- 另外建立公開的圖片空間 product-images，讓後台可以直接上傳商品照片（只有管理員能上傳）。

alter table public.settings add column if not exists giftbox_on boolean not null default false;
alter table public.settings add column if not exists giftbox_title text not null default '新年禮盒';
alter table public.settings add column if not exists giftbox_desc text not null default '把雲林大埤的米香，裝進一份心意，送給重要的人。';

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "product images admin insert" on storage.objects;
create policy "product images admin insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin update" on storage.objects;
create policy "product images admin update" on storage.objects for update to authenticated
  using (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product images admin delete" on storage.objects;
create policy "product images admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'product-images' and public.is_admin());

-- ======================================================
-- 來源：supabase/update-news.sql
-- ======================================================
-- 2026-12-21 追加：首頁跑馬燈「最新消息」
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- news_on：開關；news_items：消息內容，一行一則。

alter table public.settings add column if not exists news_on boolean not null default false;
alter table public.settings add column if not exists news_items text not null default '';

-- 先放幾則範例消息（只有在還沒填過時才放），開關預設關閉，到後台「最新消息」確認後再打開
update public.settings set news_items = E'🧧 2027 新年禮盒開始預購，送禮自用兩相宜\n2026 英國 Great Taste Awards 三項一星肯定\n超商滿 600、宅配滿 1,500 免運'
  where id = 1 and news_items = '';

-- ======================================================
-- 來源：supabase/notify-email.sql
-- ======================================================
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
update public.notify_config set email_hook_url = 'https://htveggekcjyavebvsqov.supabase.co/functions/v1/notify-order', updated_at = now()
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

-- ======================================================
-- 來源：supabase/update-google-login.sql
-- ======================================================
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

-- ======================================================
-- 來源：supabase/update-backup.sql
-- ======================================================
-- 2026-12-26 追加：後台「備份與還原」用的還原函式
-- 用法：已併入 setup-all.sql；重新跑一次 setup-all.sql 即可（可以重複執行）。
-- restore_backup(資料, 是否覆蓋)：
--   覆蓋 = false：只補回資料庫裡沒有的資料（用 id 判斷），現有資料完全不動。
--   覆蓋 = true ：同一個 id 的資料改成備份檔的內容；備份檔沒有的資料不會被刪掉。
-- 還原時不寄新訂單通知信、不重新扣或加庫存（見 orders_on_update / notify_new_order 開頭的 fy.restoring）。
-- 只有管理員可以執行。

-- 把一列資料整理成資料表能接受的樣子：只留資料表有的欄位；非文字欄位的空字串當成「沒有值」
create or replace function public._restore_clean(p_table text, p_row jsonb)
returns jsonb language sql stable set search_path = public as $$
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
  from jsonb_each(p_row) e
  join information_schema.columns c on c.table_schema = 'public' and c.table_name = p_table and c.column_name = e.key
  where not (e.value = 'null'::jsonb or (e.value = to_jsonb(''::text) and c.data_type <> 'text'));
$$;

create or replace function public._restore_table(p_table text, p_rows jsonb, p_overwrite boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r jsonb; c jsonb; cols text; sets text; n_add int := 0; n_upd int := 0; n_skip int := 0; errs text[] := '{}'; k int;
begin
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    c := public._restore_clean(p_table, r);
    if not (c ? 'id') then n_skip := n_skip + 1; continue; end if;
    begin
      select string_agg(format('%I', key), ',') into cols from jsonb_object_keys(c) key;
      execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_record(null::public.%I, $1) on conflict (id) do nothing',
        p_table, cols, cols, p_table) using c;
      get diagnostics k = row_count;
      if k > 0 then n_add := n_add + 1;
      elsif p_overwrite then
        select string_agg(format('%I = x.%I', key, key), ',') into sets from jsonb_object_keys(c) key where key <> 'id';
        if sets is not null then
          execute format('update public.%I t set %s from jsonb_populate_record(null::public.%I, $1) x where t.id = x.id', p_table, sets, p_table) using c;
          n_upd := n_upd + 1;
        end if;
      else n_skip := n_skip + 1;
      end if;
    exception when others then
      n_skip := n_skip + 1;
      if coalesce(array_length(errs, 1), 0) < 5 then errs := errs || (coalesce(c->>'order_no', c->>'name', c->>'id') || '：' || sqlerrm); end if;
    end;
  end loop;
  return jsonb_build_object('added', n_add, 'updated', n_upd, 'skipped', n_skip, 'errors', to_jsonb(errs));
end $$;

create or replace function public.restore_backup(p_data jsonb, p_overwrite boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare res jsonb := '{}'::jsonb; s jsonb;
begin
  if not public.is_admin() then raise exception '只有管理員可以還原備份'; end if;
  perform set_config('fy.restoring', '1', true);
  res := res || jsonb_build_object('products', public._restore_table('products', p_data->'products', p_overwrite));
  res := res || jsonb_build_object('orders', public._restore_table('orders', p_data->'orders', p_overwrite));
  res := res || jsonb_build_object('order_items', public._restore_table('order_items', p_data->'order_items', p_overwrite));
  -- 編號接續到目前最大值，之後新增的商品、明細才不會撞號
  perform setval(pg_get_serial_sequence('public.products', 'id'), greatest(1, (select coalesce(max(id), 1) from public.products)));
  perform setval(pg_get_serial_sequence('public.order_items', 'id'), greatest(1, (select coalesce(max(id), 1) from public.order_items)));
  -- 店家設定只有在「覆蓋」時才還原
  s := p_data->'settings'->0;
  if p_overwrite and s is not null then
    s := (public._restore_clean('settings', s) - 'id') || '{"id":1}'::jsonb;
    res := res || jsonb_build_object('settings', public._restore_table('settings', jsonb_build_array(s), true));
  end if;
  perform set_config('fy.restoring', '', true);
  return res;
end $$;

revoke all on function public._restore_clean(text, jsonb) from public, anon, authenticated;
revoke all on function public._restore_table(text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.restore_backup(jsonb, boolean) from public, anon;
grant execute on function public.restore_backup(jsonb, boolean) to authenticated;

-- ========== Google 試算表每日備份 ==========
-- 試算表裡的小程式用一把「只能讀備份資料」的金鑰呼叫 backup_export，拿不到其他權限、也不能改任何資料。
-- 金鑰只有管理員在後台看得到，可以隨時在後台重新產生（舊的立刻失效）。
create table if not exists public.backup_config (
  id int primary key default 1 check (id = 1),
  token text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  last_export_at timestamptz
);
insert into public.backup_config (id) values (1) on conflict (id) do nothing;
alter table public.backup_config enable row level security;
drop policy if exists backup_config_admin on public.backup_config;
create policy backup_config_admin on public.backup_config for select to authenticated using (public.is_admin());

create or replace function public.backup_export(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_token, '') = '' or not exists (select 1 from public.backup_config where id = 1 and token = p_token) then
    raise exception '備份金鑰不對，請到後台「備份與還原」重新複製程式';
  end if;
  update public.backup_config set last_export_at = now() where id = 1;
  return jsonb_build_object(
    'orders', coalesce((select jsonb_agg(to_jsonb(o) order by o.created_at) from public.orders o), '[]'::jsonb),
    'order_items', coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.order_items i), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from public.products p), '[]'::jsonb),
    'settings', coalesce((select jsonb_agg(to_jsonb(s)) from public.settings s), '[]'::jsonb));
end $$;

create or replace function public.backup_new_token()
returns text language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not public.is_admin() then raise exception '只有管理員可以重新產生金鑰'; end if;
  update public.backup_config set token = t where id = 1;
  return t;
end $$;

revoke all on function public.backup_export(text) from public;
grant execute on function public.backup_export(text) to anon, authenticated;
revoke all on function public.backup_new_token() from public, anon;
grant execute on function public.backup_new_token() to authenticated;

-- ======================================================
-- 來源：supabase/grants.sql
-- ======================================================
-- 資料表存取權限（新的 Supabase 專案預設不再自動開放，要明確授權）
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- 實際能看/能改什麼，仍由各資料表的 RLS 規則把關（例如訂單只有管理員看得到）。

grant usage on schema public to anon, authenticated;
-- 一般訪客：只能讀商品與店家設定；下單、查訂單走專用函式
grant select on public.settings, public.products to anon;
-- 登入的人（後台）：可以讀寫，但 RLS 只放行管理員
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 伺服器程式（notify-order 寄通知信時要讀訂單）用的 service_role：Supabase 舊專案預設就有，新專案要補
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ======================================================
-- 既有的店家設定（綠界正式特店編號）；只在還沒設定過時填入
-- ======================================================
-- 可以用 Google 登入後台的 Gmail（之後在後台「運送與金流設定 → 後台管理員」增減）
insert into public.admin_emails (email) values ('theblessingrice@gmail.com') on conflict do nothing;

update public.settings set ecpay_merchant_id = '3525196', ecpay_stage = false
  where id = 1 and ecpay_merchant_id = '';

select 'ok：資料表 ' || (select count(*) from information_schema.tables where table_schema = 'public') || ' 個，商品 ' || (select count(*) from public.products) || ' 個' as result;
