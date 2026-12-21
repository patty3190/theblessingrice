# 搬到新的 Supabase 專案（含後台 Google 登入）

## A. Supabase 資料庫
1. 接受邀請，打開新專案。
2. SQL Editor → New query，貼上 `supabase/setup-all.sql` 整份 → Run。
   一次建好：資料表、下單規則、禮盒、跑馬燈、Email 通知、後台 Google 登入名單（預設 theblessingrice@gmail.com）。
3. 想再加別的 Gmail 進後台：登入後台後到「運送與金流設定 → 後台管理員」加，或在 SQL Editor 執行
   `insert into public.admin_emails (email) values ('xxx@gmail.com');`

## B. Google 登入（Google Cloud，免費）
1. https://console.cloud.google.com → 建立新專案（建議用店家的 Google 帳號）。
2. 左上選單 → Google Auth Platform（或 APIs & Services → OAuth consent screen）→ Get started：
   App name `福運稻後台`、User support email 選自己、Audience 選 **External**、Contact email 填自己 → Create。
3. Audience → **Publish app**（發布後名單內的 Gmail 都能登入；不發布就只能登入「Test users」裡的帳號）。
4. Clients → Create client → Application type **Web application**：
   - Authorized JavaScript origins：`https://patty3190.github.io`
   - Authorized redirect URIs：Supabase → Authentication → Sign In / Providers → Google 頁面上顯示的 **Callback URL**（長得像 `https://你的專案ID.supabase.co/auth/v1/callback`）
   → Create，畫面會出現 Client ID 和 Client secret。
5. Supabase → Authentication → Sign In / Providers → **Google** → 打開，貼上 Client ID 和 Client secret（自己貼，不要傳給任何人）→ Save。
6. 同一頁把 **Email** 登入方式關掉（只用 Google 登入，避免有人用 Email 註冊）。
   **Allow new users to sign up 要保持打開**：第一次用 Google 登入會自動建立帳號，不在名單上的 Gmail 會被資料庫擋下。
7. Authentication → URL Configuration：
   - Site URL：`https://patty3190.github.io/theblessingrice/`
   - Redirect URLs → Add URL：`https://patty3190.github.io/theblessingrice/admin/`

## C. 程式與金鑰
1. Edge Functions → Deploy a new function → Via Editor，建立 `cvs-map` 與 `notify-order`（程式在 `supabase/functions/`），兩個都把 Verify JWT 關掉。
2. Edge Functions → Secrets：新增 `RESEND_API_KEY`（自己貼）。
3. 把新的 Project URL 和 publishable key 換進 `assets/js/config.js`，再跑 `python3 tools/build-setup-all.py`（通知網址指向新專案）。

## D. 最後
- 後台重新上傳禮盒照片、確認運費、商品價格與庫存。
- 舊專案的訂單不會自動搬過來，需要的話先在舊後台匯出 CSV。
- 你的身分如果是 Developer 而有頁面不能按，請專案擁有者改成 Administrator。
