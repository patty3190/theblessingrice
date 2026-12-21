-- 2026-12-21 追加：首頁跑馬燈「最新消息」
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行。
-- news_on：開關；news_items：消息內容，一行一則。

alter table public.settings add column if not exists news_on boolean not null default false;
alter table public.settings add column if not exists news_items text not null default '';

-- 先放幾則範例消息（只有在還沒填過時才放），開關預設關閉，到後台「最新消息」確認後再打開
update public.settings set news_items = E'🧧 2027 新年禮盒開始預購，送禮自用兩相宜\n2026 英國 Great Taste Awards 三項一星肯定\n超商滿 600、宅配滿 1,500 免運'
  where id = 1 and news_items = '';

select news_on, news_items from public.settings;
