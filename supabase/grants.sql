-- 資料表存取權限（新的 Supabase 專案預設不再自動開放，要明確授權）
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- 實際能看/能改什麼，仍由各資料表的 RLS 規則把關（例如訂單只有管理員看得到）。

grant usage on schema public to anon, authenticated;
-- 一般訪客：只能讀商品與店家設定；下單、查訂單走專用函式
grant select on public.settings, public.products to anon;
-- 登入的人（後台）：可以讀寫，但 RLS 只放行管理員
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;

select 'ok' as result;
