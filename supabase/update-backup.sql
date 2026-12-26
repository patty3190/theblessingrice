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
