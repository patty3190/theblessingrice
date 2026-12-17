-- 2026-12-17 更新：新的商品價格與聯絡資訊
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。只要執行一次。

-- 0. 新增設定欄位：超商免運門檻、限重
alter table public.settings add column if not exists free_711_over int not null default 600;
alter table public.settings add column if not exists kg_711 int not null default 10;
alter table public.settings add column if not exists kg_home int not null default 20;

-- 1. 價格為 0 的商品不能線上下單；超商、宅配各自的免運門檻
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
begin
  select * into s from public.settings where id = 1;
  if v_name = '' or length(v_name) > 40 then raise exception '請填寫收件人姓名'; end if;
  if length(v_phone) < 8 or length(v_phone) > 15 then raise exception '請填寫正確的手機號碼'; end if;
  if v_ship not in ('711','home','pickup')
     or (v_ship = '711' and not s.enable_711)
     or (v_ship = 'home' and not s.enable_home)
     or (v_ship = 'pickup' and not s.enable_pickup) then raise exception '請選擇取貨方式'; end if;
  if v_ship in ('711','home') and (v_detail = '' or length(v_detail) > 200) then raise exception '請填寫取貨門市或地址'; end if;
  if v_pay not in ('transfer','cash')
     or (v_pay = 'transfer' and not s.enable_transfer)
     or (v_pay = 'cash' and not s.enable_cash) then raise exception '請選擇付款方式'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) = 0 or jsonb_array_length(items) > 30 then
    raise exception '購物車是空的';
  end if;

  v_no := 'FY' || to_char(now() at time zone 'Asia/Taipei', 'YYMMDD') || lpad((floor(random() * 10000))::int::text, 4, '0');
  while exists (select 1 from public.orders where order_no = v_no) loop
    v_no := 'FY' || to_char(now() at time zone 'Asia/Taipei', 'YYMMDD') || lpad((floor(random() * 10000))::int::text, 4, '0');
  end loop;

  insert into public.orders (order_no, customer_name, phone, email, ship_method, ship_detail, payment_method, note)
  values (v_no, v_name, v_phone, left(coalesce(customer->>'email',''), 120), v_ship,
          case when v_ship = 'pickup' then s.pickup_address else v_detail end,
          v_pay, left(coalesce(customer->>'note',''), 500))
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
  update public.orders set subtotal = v_sub, shipping_fee = v_fee, total = v_sub + v_fee where id = v_id;

  return jsonb_build_object('order_no', v_no, 'subtotal', v_sub, 'shipping_fee', v_fee, 'total', v_sub + v_fee, 'payment_method', v_pay);
end $$;

-- 2. 聯絡資訊
update public.settings set
  phone = '0906-660-740',
  line_id = '@348dlbqj',
  email = 'theblessingrice@gmail.com',
  pickup_address = '雲林縣大埤鄉大埤路399-1號',
  fee_711 = 65, fee_home = 160,
  free_711_over = 600, free_shipping_over = 1500,
  kg_711 = 10, kg_home = 20,
  updated_at = now()
where id = 1;

-- 3. 商品名稱、規格、價格（依原本的商品編號）
update public.products set name = '白米',           spec = '一斤',   category = '米',     price = 80,  award = true,  sort = 10,  description = '' where id = 1;
update public.products set name = '胚芽米',         spec = '一斤',   category = '米',     price = 90,  award = false, sort = 30,  description = '' where id = 2;
update public.products set name = '糙米',           spec = '一斤',   category = '米',     price = 90,  award = false, sort = 20,  description = '' where id = 3;
update public.products set name = '玄米茶',         spec = '12 入',  category = '玄米茶', price = 250, award = true,  sort = 40,  description = '' where id = 4;
update public.products set name = '阿里山玄米紅茶', spec = '12 入',  category = '玄米茶', price = 350, award = true,  sort = 50,  description = '' where id = 5;
update public.products set name = '阿里山玄米烏龍茶', spec = '12 入', category = '玄米茶', price = 300, award = false, sort = 60,  description = '' where id = 6;
update public.products set name = '玄米甘酒',       spec = '300ml',  category = '甘酒',   price = 300, award = false, sort = 80,  description = '' where id = 7;
update public.products set name = '香檬甘酒',       spec = '300ml',  category = '甘酒',   price = 360, award = false, sort = 90,  description = '' where id = 8;
update public.products set name = '糙米餅',         spec = '70 克',  category = '米食',   price = 100, award = false, sort = 100, description = '不油炸、無添加。' where id = 9;

-- 4. 新商品：阿里山玄米咖啡
insert into public.products (name, spec, category, price, stock, award, sort, description)
select '阿里山玄米咖啡', '單包裝', '玄米茶', 40, 100, false, 70, ''
where not exists (select 1 from public.products where name = '阿里山玄米咖啡');

select id, name, spec, category, price, stock from public.products order by sort;
