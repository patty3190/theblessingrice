// 新訂單 Email 通知
// 由 Supabase Database Webhook（orders 表 INSERT）呼叫，用 Resend 寄信給店家。
// 需要的 Secrets：RESEND_API_KEY（必填）、NOTIFY_TO（選填，預設 theblessingrice@gmail.com）、
//   WEBHOOK_SECRET（選填；有設定時，Webhook 要帶 x-webhook-secret 標頭）
// SUPABASE_URL 與服務金鑰由 Supabase 自動提供。這個函式請關閉「Verify JWT」。
// 安全：只會寄出資料庫裡真的存在的訂單，傳來的內容本身不會被寄出。

const SHIP: Record<string, string> = { "711": "7-11 取貨", home: "宅配到府", pickup: "到加工場自取" };
const PAY: Record<string, string> = { transfer: "銀行轉帳", cash: "現金" };
const SOURCE: Record<string, string> = { web: "官網", line: "LINE", myship: "賣貨便", other: "其他" };

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const money = (n: number) => "NT$ " + Number(n || 0).toLocaleString("en-US");

export function buildEmail(o: any, adminUrl: string) {
  const items = (o.order_items || []) as any[];
  const rows = items.map((i) =>
    `<tr><td style="padding:6px 0">${esc(i.name)}${i.spec ? "（" + esc(i.spec) + "）" : ""} × ${i.qty}</td><td style="padding:6px 0;text-align:right">${money(i.price * i.qty)}</td></tr>`
  ).join("");
  const subject = `【福運稻】新訂單 ${o.order_no}｜${o.customer_name}｜${money(o.total)}`;
  const html = `<div style="font-family:'PingFang TC','Microsoft JhengHei',sans-serif;max-width:560px;color:#2A2620;line-height:1.6">
<h2 style="margin:0 0 8px">有一筆新訂單</h2>
<p style="margin:0 0 16px;color:#5E564A">${esc(new Date(o.created_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei" }))}・來源：${esc(SOURCE[o.source] || o.source)}</p>
<table style="width:100%;border-collapse:collapse;font-size:15px">
<tr><td style="color:#5E564A;width:90px;padding:4px 0">訂單編號</td><td><b>${esc(o.order_no)}</b></td></tr>
<tr><td style="color:#5E564A;padding:4px 0">收件人</td><td>${esc(o.customer_name)}</td></tr>
<tr><td style="color:#5E564A;padding:4px 0">手機</td><td>${esc(o.phone)}</td></tr>
${o.email ? `<tr><td style="color:#5E564A;padding:4px 0">Email</td><td>${esc(o.email)}</td></tr>` : ""}
<tr><td style="color:#5E564A;padding:4px 0">取貨方式</td><td>${esc(SHIP[o.ship_method] || o.ship_method)}${o.ship_detail ? "：" + esc(o.ship_detail) : ""}</td></tr>
<tr><td style="color:#5E564A;padding:4px 0">付款方式</td><td>${esc(PAY[o.payment_method] || o.payment_method)}</td></tr>
${o.note ? `<tr><td style="color:#5E564A;padding:4px 0">顧客備註</td><td>${esc(o.note)}</td></tr>` : ""}
</table>
<table style="width:100%;border-collapse:collapse;font-size:15px;margin-top:16px;border-top:1px solid #E4D9C4">
${rows}
<tr><td style="padding:6px 0;color:#5E564A">運費</td><td style="padding:6px 0;text-align:right;color:#5E564A">${money(o.shipping_fee)}</td></tr>
<tr><td style="padding:8px 0;font-weight:700;border-top:1px dashed #D8CCB4">合計</td><td style="padding:8px 0;text-align:right;font-weight:700;border-top:1px dashed #D8CCB4">${money(o.total)}</td></tr>
</table>
<p style="margin:20px 0"><a href="${esc(adminUrl)}" style="background:#2A2620;color:#F6F0E4;padding:10px 18px;border-radius:8px;text-decoration:none">打開後台看訂單</a></p>
</div>`;
  return { subject, html };
}

Deno.serve(async (req) => {
  try {
    const need = Deno.env.get("WEBHOOK_SECRET");
    if (need && req.headers.get("x-webhook-secret") !== need) return new Response("forbidden", { status: 403 });
    const body = await req.json().catch(() => ({}));
    const rec = body.record;
    if (body.type !== "INSERT" || body.table !== "orders" || !rec?.id) return new Response("ignored", { status: 200 });
    if (rec.source && rec.source !== "web") return new Response("not a web order", { status: 200 });

    const url = Deno.env.get("SUPABASE_URL")!;
    let key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    if (!key) { try { key = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default || ""; } catch { key = ""; } }
    const headers: Record<string, string> = { apikey: key };
    if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`;
    // 下單流程會在同一個交易裡補上明細與金額，這裡重新讀一次完整訂單
    const r = await fetch(`${url}/rest/v1/orders?id=eq.${encodeURIComponent(rec.id)}&select=*,order_items(*)`, { headers });
    const rows = await r.json();
    const o = Array.isArray(rows) && rows[0] ? rows[0] : null;
    if (!o) return new Response("order not found", { status: 404 });
    if (o.source !== "web") return new Response("not a web order", { status: 200 });

    const apiKey = Deno.env.get("RESEND_API_KEY");
    if (!apiKey) return new Response("RESEND_API_KEY not set", { status: 500 });
    const to = Deno.env.get("NOTIFY_TO") || "theblessingrice@gmail.com";
    const from = Deno.env.get("NOTIFY_FROM") || "福運稻訂單通知 <onboarding@resend.dev>";
    const { subject, html } = buildEmail(o, Deno.env.get("ADMIN_URL") || "https://patty3190.github.io/theblessingrice/admin/");
    const s = await fetch(Deno.env.get("RESEND_URL") || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, html }),
    });
    const t = await s.text();
    return new Response(t, { status: s.ok ? 200 : 502 });
  } catch (e) {
    return new Response(String(e), { status: 500 });
  }
});
