# 福運稻 The Blessing Rice 網站

- 前台（顧客看的）：https://patty3190.github.io/theblessingrice/
- 查詢訂單：https://patty3190.github.io/theblessingrice/order.html
- 商家後台：https://patty3190.github.io/theblessingrice/admin/
- 後台示範（假資料）：https://patty3190.github.io/theblessingrice/demo/

網站本身放在 GitHub Pages，訂單、商品、設定存在 Supabase 雲端資料庫。付款方式只有銀行轉帳和現金，不經過金流公司。

## 第一次設定（只要做一次）

1. **建立 Supabase 專案**：到 https://supabase.com 用 GitHub 登入 → New project。名稱填 `theblessingrice`，Region 選 Northeast Asia (Tokyo)，資料庫密碼自己設定並保存好。
2. **建立資料表**：左邊選單打開 SQL Editor → New query，把 [`supabase/schema.sql`](supabase/schema.sql) 整份內容貼上去，按 Run。這份可以重複執行，不會刪掉資料。
3. **建立後台帳號**：Authentication → Users → Add user → Create new user，填 Email 和密碼，勾選 Auto Confirm User。
4. **把帳號設成管理員**：回到 SQL Editor 執行下面這段（Email 換成第 3 步填的）：
   ```sql
   insert into public.admins (user_id)
   select id from auth.users where email = '你的Email';
   ```
5. **關掉公開註冊**：Authentication → Sign In / Providers → 關閉 Allow new users to sign up。後台帳號只由你自己新增。
6. **把網站接上資料庫**：Project Settings → API，複製 Project URL 和 anon public key，填進 [`assets/js/config.js`](assets/js/config.js)。
   > anon key 本來就是公開用的，放在網站上沒關係。**service_role key 和資料庫密碼絕對不要放進網站或傳給別人。**
7. 打開商家後台，到「運送與金流設定」確認運費、免運門檻、LINE ID（匯款帳號不放網站，顧客會用 LINE 問小編）；到「商品與庫存」改好售價和庫存。

## 每天怎麼用

- 顧客在官網下單 → 訂單自動出現在後台「待付款」。
- 轉帳的顧客會在「查詢訂單」頁回報末五碼，後台會顯示「已回報」。對完帳按「確認已收款」。
- 出貨後填物流單號，按「標記已出貨」。顧客用訂單編號＋手機就能查到單號。
- LINE、賣貨便來的訂單，用後台「＋ 新增訂單」補進來，報表就會包含三個通路。
- 「匯出 Excel（CSV）」可以下載訂單做對帳。

## 注意

- 福稻純糙米清酒依《菸酒管理法》不在網路販售，前台只導向 LINE 洽詢。
- 取消訂單時，庫存會自動加回去。
- Supabase 免費方案如果一週沒有任何人使用會暫停，登入 Supabase 按一下 Restore 就會恢復；網站有人在用就不會暫停。

## 檔案

| 檔案 | 用途 |
| --- | --- |
| `index.html`、`assets/js/store.js` | 前台首頁、商品、購物車、結帳 |
| `order.html` | 顧客查詢訂單、回報匯款 |
| `admin/index.html`、`assets/js/admin.js` | 商家後台 |
| `assets/js/config.js` | Supabase 連線設定 |
| `supabase/schema.sql` | 資料庫結構、安全規則、下單流程 |
| `supabase/update-2026-12-17.sql` | 一次性更新：新版售價、聯絡資訊、新增阿里山玄米咖啡（已建過資料表的人執行一次即可） |
| `policy.html` | 運送與運費、退換貨、隱私權說明 |
| `demo/` | 早期的後台示範畫面（假資料） |
