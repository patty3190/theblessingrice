-- 2026-12-17 追加：綠界 7-11 電子地圖選門市的設定欄位
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
alter table public.settings add column if not exists ecpay_merchant_id text not null default '';
alter table public.settings add column if not exists ecpay_stage boolean not null default true;
alter table public.settings add column if not exists ecpay_subtype text not null default 'UNIMARTC2C';

select ecpay_merchant_id, ecpay_stage, ecpay_subtype from public.settings;
