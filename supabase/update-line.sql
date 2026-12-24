-- 2026-12-18 追加：從 LINE 圖文選單進官網時，訂單記下客人的 LINE 名稱
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行（需先跑過 update-cod.sql）。
alter table public.settings add column if not exists liff_id text not null default '';
alter table public.orders add column if not exists line_user_id text not null default '';
alter table public.orders add column if not exists line_name text not null default '';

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

select liff_id from public.settings;
