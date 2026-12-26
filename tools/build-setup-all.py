#!/usr/bin/env python3
"""把所有 SQL 合成一份 supabase/setup-all.sql，給「全新的 Supabase 專案」一次跑完。
通知網址會用 assets/js/config.js 裡的 SUPABASE_URL。換專案後改好 config.js 再跑一次：
    python3 tools/build-setup-all.py            （用 config.js 的網址）
    python3 tools/build-setup-all.py https://xxx.supabase.co   （指定網址）
"""
import pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
url = sys.argv[1].rstrip('/') if len(sys.argv) > 1 else re.search(r"SUPABASE_URL:\s*'([^']+)'", (R / 'assets/js/config.js').read_text(encoding='utf-8')).group(1).rstrip('/')
OLD = 'https://chkmmzblqwqjfsmzrarq.supabase.co'
parts = ['schema.sql', 'update-giftbox.sql', 'update-news.sql', 'notify-email.sql', 'update-google-login.sql', 'update-backup.sql', 'grants.sql']
out = [f"""-- 福運稻網站：全新 Supabase 專案一次設定（自動產生，請勿手改；改原始檔後跑 tools/build-setup-all.py）
-- 用法：Supabase → SQL Editor → New query，貼上整份，按 Run。可以重複執行，不會刪資料。
-- 包含：資料表與下單規則、禮盒專區＋照片空間、最新消息跑馬燈、新訂單 Email 通知（{url}）、後台 Google 登入名單、備份還原。
"""]
for f in parts:
    sql = (R / 'supabase' / f).read_text(encoding='utf-8').replace(OLD, url)
    sql = re.sub(r"(?m)^select .* from public\.settings;\s*$", '', sql)   # 去掉各檔最後的檢查查詢
    sql = re.sub(r"(?m)^select 'ok' as result;\s*$", '', sql)
    out.append(f'\n-- ======================================================\n-- 來源：supabase/{f}\n-- ======================================================\n' + sql.strip() + '\n')
out.append("""
-- ======================================================
-- 既有的店家設定（綠界正式特店編號）；只在還沒設定過時填入
-- ======================================================
-- 可以用 Google 登入後台的 Gmail（之後在後台「運送與金流設定 → 後台管理員」增減）
insert into public.admin_emails (email) values ('theblessingrice@gmail.com') on conflict do nothing;

update public.settings set ecpay_merchant_id = '3525196', ecpay_stage = false
  where id = 1 and ecpay_merchant_id = '';

select 'ok：資料表 ' || (select count(*) from information_schema.tables where table_schema = 'public') || ' 個，商品 ' || (select count(*) from public.products) || ' 個' as result;
""")
(R / 'supabase/setup-all.sql').write_text(''.join(out), encoding='utf-8')
print('wrote supabase/setup-all.sql for', url)
