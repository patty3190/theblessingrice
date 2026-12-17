// 綠界 7-11 電子地圖的回傳網址（ServerReplyURL）
// 顧客在綠界地圖選好門市後，綠界會把門市資料 POST 到這裡；
// 這裡把店號、店名、地址帶回官網（網址 #cvs=...），官網再填進結帳表單。
// 這個函式要關閉「Verify JWT」（綠界不會帶登入資訊）。
// 選填 Secret：SITE_URL（預設 https://patty3190.github.io/theblessingrice/）

const clean = (v: FormDataEntryValue | null, max: number) =>
  String(v ?? "").replace(/[\u0000-\u001f<>"'`\\]/g, "").trim().slice(0, max);

export function backUrl(store: { id: string; name: string; address: string }, siteUrl: string) {
  return siteUrl + "#cvs=" + encodeURIComponent(JSON.stringify(store));
}

Deno.serve(async (req) => {
  const siteUrl = Deno.env.get("SITE_URL") || "https://patty3190.github.io/theblessingrice/";
  if (req.method !== "POST") return Response.redirect(siteUrl, 303);
  const f = await req.formData().catch(() => null);
  if (!f || !f.get("CVSStoreID")) return Response.redirect(siteUrl, 303);
  const store = { id: clean(f.get("CVSStoreID"), 10), name: clean(f.get("CVSStoreName"), 40), address: clean(f.get("CVSAddress"), 120) };
  return new Response(null, { status: 303, headers: { Location: backUrl(store, siteUrl) } });
});
