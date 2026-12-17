# 福運稻官網：訂單 Email 通知與 7-11 選門市設定步驟

程式都已經寫好放在網站裡，只差下面這些要用你的帳號登入才能做的步驟。所有密碼、金鑰都只貼在 Supabase 裡，不要貼到聊天室。

## 一、先在 Supabase 跑一段 SQL（1 分鐘）

1. 打開 Supabase → 左邊 **SQL Editor** → **New query**。
2. 打開 https://github.com/patty3190/theblessingrice/blob/main/supabase/update-2026-12-17b.sql ，整份複製貼上，按 **Run**。
3. 如果你還沒跑過 `update-2026-12-17.sql`（新版價格、運費），也照同樣方式跑一次。

## 二、新訂單 Email 通知（約 10 分鐘）

做好之後，每次有客人在官網下單，theblessingrice@gmail.com 就會收到一封「【福運稻】新訂單」的信，裡面有訂單編號、收件人、商品、金額，還有一個按鈕可以直接打開後台。

### 1. 申請 Resend（免費寄信服務）
1. 到 https://resend.com 按 **Sign up**，**用 theblessingrice@gmail.com 註冊**（重要：沒有自己網域時，Resend 只能寄給註冊用的這個信箱）。
2. 登入後左邊 **API Keys** → **Create API Key**，名稱填 `fuyundao`，權限選 **Sending access** → **Add**。
3. 畫面會顯示一串 `re_` 開頭的金鑰，先複製起來（只會顯示一次）。免費方案每天 100 封、每月 3,000 封，足夠用。

### 2. 把金鑰存進 Supabase
1. Supabase 左邊 **Edge Functions** → **Secrets**（或 Project Settings → Edge Functions）。
2. 新增一筆：Name 填 `RESEND_API_KEY`，Value 貼上剛剛的 `re_...` 金鑰 → **Save**。

### 3. 建立寄信程式
1. Supabase 左邊 **Edge Functions** → **Deploy a new function** → **Via Editor**。
2. Function 名稱填 `notify-order`。
3. 把編輯器裡原本的內容全部刪掉，貼上 https://github.com/patty3190/theblessingrice/blob/main/supabase/functions/notify-order/index.ts 的整份內容（GitHub 頁面右上角有複製按鈕）。
4. 按 **Deploy function**。
5. 部署好後點進 `notify-order` → **Details**，把 **Verify JWT / Enforce JWT verification** 關掉並儲存。（程式只會寄出資料庫裡真的存在的訂單，關掉也不會被拿來亂寄信。）

### 4. 設定「有新訂單就呼叫寄信程式」
1. Supabase 左邊 **Database** → **Webhooks**（第一次會要你按 Enable webhooks）→ **Create a new hook**。
2. Name：`new-order-email`；Table：`orders`；Events：只勾 **Insert**。
3. Type of webhook 選 **Supabase Edge Functions**，Edge Function 選 `notify-order`，Method `POST`。
4. 按 **Create webhook**。

### 5. 測試
在官網下一張測試單（選自取、現金即可），1 分鐘內 theblessingrice@gmail.com 應該會收到信。第一次可能在「垃圾郵件」，請標記為「不是垃圾郵件」。測完可以在後台把測試單取消。

> 後台手動新增的訂單（LINE、賣貨便）不會寄通知，只有官網下的單會寄。

## 三、7-11 電子地圖選門市（綠界）

做好之後，客人結帳選 7-11 時，會出現「選擇 7-11 門市」按鈕，點了打開 7-11 官方地圖，選好後店名、店號、地址自動帶回結帳頁，例如「7-11 東引門市（店號 188957）連江縣東引鄉中柳村85與86號1樓」。

### 1. 申請綠界帳號
1. 到綠界官網 https://www.ecpay.com.tw 註冊會員，選 **個人賣家** 或 **公司/行號**（有營業登記選後者）。
2. 完成身分驗證後，申請開通 **物流服務**（不用申請信用卡收款）。小量出貨建議用 **7-11 店到店（C2C）**，寄件時到 7-11 用代碼寄件。
3. 開通後到 **廠商後台 → 系統開發管理 → 系統介接設定**，可以看到你的 **特店編號（MerchantID）**。選門市只需要特店編號；HashKey、HashIV 是之後要「自動建立寄件單」才用到，先不用給任何人。

### 2. 建立回傳程式（讓地圖把門市資料送回網站）
1. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**，名稱填 `cvs-map`。
2. 貼上 https://github.com/patty3190/theblessingrice/blob/main/supabase/functions/cvs-map/index.ts 的整份內容，按 **Deploy function**。
3. 部署好後點進 `cvs-map` → **Details**（或 Settings），把 **Verify JWT / Enforce JWT verification** 關掉並儲存。（綠界送資料回來時不會帶登入資訊，不關掉會被擋。）

### 3. 先用測試帳號試
1. 打開後台 → **運送與金流設定** → 「綠界 7-11 選門市」。
2. 特店編號填 `2000933`（綠界公開的 C2C 測試編號），**測試模式打開**，物流類型選 **7-11 店到店（C2C）** → 儲存設定。
3. 到官網加商品 → 結帳 → 選 7-11 → 按「選擇 7-11 門市」，應該會開出地圖，選好後自動帶回。測試環境的門市資料可能是測試用的，只要能帶回就代表串接成功。

### 4. 正式上線
綠界帳號開通後，回到同一個設定，特店編號改成你自己的、**關掉測試模式** → 儲存。

> 還沒設定特店編號時，結帳頁維持現在的樣子：客人自己輸入門市，旁邊有 7-11 官方門市查詢連結。
