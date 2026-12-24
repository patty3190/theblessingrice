// 福運稻：新訂單 Email 通知（Google Apps Script）
// 用 theblessingrice@gmail.com 登入 https://script.google.com → 新專案 → 把這整份貼上 → 部署成「網頁應用程式」。
// 有新訂單時，Supabase 會把訂單資料送到這裡，這裡用你的 Gmail 寄信給你自己。

var TO = 'theblessingrice@gmail.com';   // 收通知的信箱，可以改成多個：'a@gmail.com,b@gmail.com'
var ADMIN_URL = 'https://patty3190.github.io/theblessingrice/admin/';

var SHIP = { '711': '7-11 取貨', home: '宅配到府', pickup: '到福運稻實體店自取' };
var PAY = { transfer: '銀行轉帳', cash: '現金' };

function doPost(e) {
  var o;
  try { o = JSON.parse(e.postData.contents); } catch (err) { return out('bad json'); }
  if (!o || !o.order_no) return out('ignored');
  sendOrderMail(o);
  return out('ok');
}

function out(t) { return ContentService.createTextOutput(t); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function money(n) { return 'NT$ ' + Number(n || 0).toLocaleString('en-US'); }

function sendOrderMail(o) {
  var items = o.items || [];
  var rows = items.map(function (i) {
    return '<tr><td style="padding:6px 0">' + esc(i.name) + (i.spec ? '（' + esc(i.spec) + '）' : '') + ' × ' + i.qty + '</td><td style="padding:6px 0;text-align:right">' + money(i.price * i.qty) + '</td></tr>';
  }).join('');
  var line = function (k, v) { return v ? '<tr><td style="color:#5E564A;width:90px;padding:4px 0">' + k + '</td><td>' + v + '</td></tr>' : ''; };
  var when = Utilities.formatDate(new Date(o.created_at || Date.now()), 'Asia/Taipei', 'yyyy/MM/dd HH:mm');
  var html = '<div style="font-family:sans-serif;max-width:560px;color:#2A2620;line-height:1.6">'
    + '<h2 style="margin:0 0 8px">有一筆新訂單</h2><p style="margin:0 0 16px;color:#5E564A">' + when + '・官網</p>'
    + '<table style="width:100%;border-collapse:collapse;font-size:15px">'
    + line('訂單編號', '<b>' + esc(o.order_no) + '</b>') + line('收件人', esc(o.customer_name)) + line('手機', esc(o.phone))
    + line('Email', esc(o.email)) + line('取貨方式', esc(SHIP[o.ship_method] || o.ship_method) + (o.ship_detail ? '：' + esc(o.ship_detail) : ''))
    + line('付款方式', esc(PAY[o.payment_method] || o.payment_method)) + line('顧客備註', esc(o.note))
    + '</table><table style="width:100%;border-collapse:collapse;font-size:15px;margin-top:16px;border-top:1px solid #E4D9C4">' + rows
    + '<tr><td style="padding:6px 0;color:#5E564A">運費</td><td style="padding:6px 0;text-align:right;color:#5E564A">' + money(o.shipping_fee) + '</td></tr>'
    + '<tr><td style="padding:8px 0;font-weight:700;border-top:1px dashed #D8CCB4">合計</td><td style="padding:8px 0;text-align:right;font-weight:700;border-top:1px dashed #D8CCB4">' + money(o.total) + '</td></tr></table>'
    + '<p style="margin:20px 0"><a href="' + ADMIN_URL + '" style="background:#2A2620;color:#F6F0E4;padding:10px 18px;border-radius:8px;text-decoration:none">打開後台看訂單</a></p></div>';
  MailApp.sendEmail({ to: TO, subject: '【福運稻】新訂單 ' + o.order_no + '｜' + o.customer_name + '｜' + money(o.total), htmlBody: html, name: '福運稻訂單通知' });
}

// 在編輯器上方選這個函式按「執行」，可以先寄一封測試信（第一次會要你授權）
function testMail() {
  sendOrderMail({ order_no: 'TEST0001', customer_name: '測試顧客', phone: '0912345678', ship_method: '711', ship_detail: '7-11 東引門市（店號 188957）', payment_method: 'transfer', note: '這是測試信', items: [{ name: '白米', spec: '一斤', price: 80, qty: 2 }], shipping_fee: 65, total: 225, created_at: new Date().toISOString() });
}
