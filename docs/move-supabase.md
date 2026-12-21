# 搬到新的 Supabase 專案

1. 接受邀請，打開新專案。
2. SQL Editor → New query，貼上 `supabase/setup-all.sql` 整份 → Run（一次建好全部：資料表、下單規則、禮盒、跑馬燈、Email 通知）。
3. Authentication → Users → Add user（勾 Auto Confirm User），再到 SQL Editor 執行：
   `insert into public.admins (user_id) select id from auth.users where email = '你的Email';`
4. Authentication → Sign In / Providers → 關閉 Allow new users to sign up。
5. Edge Functions → Deploy a new function → Via Editor，建立 `cvs-map` 與 `notify-order`（程式在 `supabase/functions/`），兩個都把 Verify JWT 關掉。
6. Edge Functions → Secrets：新增 `RESEND_API_KEY`（自己貼，不要傳給任何人）。
7. 把新的 Project URL 和 publishable key 換進 `assets/js/config.js`，再跑 `python3 tools/build-setup-all.py`（讓通知網址指向新專案）。
8. 後台重新上傳禮盒照片、確認運費與商品價格庫存。舊專案的訂單不會自動搬過來，需要的話先在舊後台匯出 CSV。
