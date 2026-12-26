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
