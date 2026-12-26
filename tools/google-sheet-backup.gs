// 福運稻官網：每天自動備份到這份 Google 試算表
// 這段程式由官網後台「備份與還原」產生，已經填好網址和備份金鑰，整段貼上即可。
// 備份金鑰只能「讀」備份資料，不能改官網任何東西；後台可以隨時重新產生，舊的立刻失效。
// 第一次：在上方選 setup，按「執行」，依畫面授權。之後每天凌晨 3～4 點自動備份。

const SUPABASE_URL = '__URL__';
const SUPABASE_KEY = '__KEY__';
const BACKUP_TOKEN = '__TOKEN__';
const KEEP_DAYS = 30;               // 每日副本保留天數
const FOLDER_NAME = '福運稻每日備份';  // 每日副本放在雲端硬碟的這個資料夾
const SHEETS = [['orders', '訂單'], ['order_items', '訂單明細'], ['products', '商品'], ['settings', '設定']];

// 第一次設定：建立每天自動備份，並馬上備份一次
function setup() {
  ScriptApp.getProjectTriggers().forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backupNow').timeBased().everyDays(1).atHour(3).create();
  backupNow();
}

// 立刻備份一次（每天會自動執行）
function backupNow() {
  const res = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/backup_export', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY },
    payload: JSON.stringify({ p_token: BACKUP_TOKEN })
  });
  if (res.getResponseCode() !== 200) throw new Error('備份失敗：' + res.getContentText());
  const d = JSON.parse(res.getContentText());
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const now = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy/MM/dd HH:mm');
  writeRows(ss, '說明', [
    { 項目: '福運稻官網備份', 內容: '' },
    { 項目: '最後備份時間', 內容: now },
    { 項目: '訂單', 內容: d.orders.length + ' 筆' },
    { 項目: '商品', 內容: d.products.length + ' 筆' },
    { 項目: '如何還原', 內容: '檔案 → 下載 → Microsoft Excel (.xlsx)，再到官網後台「備份與還原」選這個檔案。' },
    { 項目: '注意', 內容: '在這裡改資料不會改到官網。請不要改分頁名稱和第一列欄位名稱。' }
  ], 0);
  SHEETS.forEach(([k, name], i) => writeRows(ss, name, d[k] || [], i + 1));
  writeRows(ss, '顧客名單', customers(d.orders), SHEETS.length + 1);
  keepDailyCopy(ss);
}

function writeRows(ss, name, rows, pos) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name, pos);
  sh.clear();
  const head = [];
  rows.forEach((r) => Object.keys(r).forEach((k) => { if (head.indexOf(k) < 0) head.push(k); }));
  if (!head.length) head.push('id');
  const cell = (v) => (v === null || v === undefined) ? '' : (typeof v === 'object' ? JSON.stringify(v) : v);
  const values = [head].concat(rows.map((r) => head.map((k) => cell(r[k]))));
  // 文字欄位設成「純文字」，電話開頭的 0、日期、編號才不會被試算表改掉
  const colFmt = head.map((k) => rows.some((r) => typeof r[k] === 'number' || typeof r[k] === 'boolean') ? 'General' : '@');
  const fmt = values.map(() => colFmt);
  const range = sh.getRange(1, 1, values.length, head.length);
  range.setNumberFormats(fmt);
  range.setValues(values);
  sh.getRange(1, 1, 1, head.length).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function customers(orders) {
  const m = {};
  orders.filter((o) => o.status !== 'cancelled').forEach((o) => {
    const c = m[o.phone] || (m[o.phone] = { 姓名: o.customer_name, 電話: o.phone, Email: '', LINE名稱: '', 訂單數: 0, 累積消費: 0, 最近購買: '' });
    c.訂單數 += 1; c.累積消費 += o.total || 0;
    if (o.email) c.Email = o.email;
    if (o.line_name) c.LINE名稱 = o.line_name;
    if (o.created_at > c.最近購買) { c.最近購買 = o.created_at; c.姓名 = o.customer_name; }
  });
  return Object.keys(m).map((k) => m[k]).map((c) => Object.assign(c, { 最近購買: c.最近購買.slice(0, 10) }));
}

function keepDailyCopy(ss) {
  const it = DriveApp.getFoldersByName(FOLDER_NAME);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(FOLDER_NAME);
  const day = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd');
  const name = '福運稻備份_' + day;
  const same = folder.getFilesByName(name);
  while (same.hasNext()) same.next().setTrashed(true);
  DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  const limit = Date.now() - KEEP_DAYS * 864e5;
  const files = folder.getFiles();
  while (files.hasNext()) { const f = files.next(); if (f.getDateCreated().getTime() < limit) f.setTrashed(true); }
}
