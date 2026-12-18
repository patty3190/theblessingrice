// 共用：連線 Supabase、預設資料、小工具
(function () {
  const cfg = window.FY_CONFIG || {};
  const ready = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  const sb = ready ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  // 還沒接上資料庫時，用這份資料顯示商品（不能下單）
  const DEMO_SETTINGS = {
    fee_711: 65, fee_home: 160, fee_pickup: 0, free_shipping_over: 1500, free_711_over: 600, kg_711: 10, kg_home: 20, ecpay_merchant_id: '', ecpay_stage: true, ecpay_subtype: 'UNIMARTC2C', enable_cod: true, cod_fee: 0, liff_id: '',
    enable_711: true, enable_home: true, enable_pickup: true, enable_transfer: true, enable_cash: true,
    cash_label: '現金（自取時付款）', bank_name: '[銀行名稱]', bank_branch: '[分行]', bank_account_name: '[戶名]',
    bank_account_no: '[帳號]', transfer_days: 3, pickup_address: '雲林縣大埤鄉大埤路399-1號', line_id: '@348dlbqj',
    line_url: '', phone: '0906-660-740', email: 'theblessingrice@gmail.com', ship_days: '付款確認後 2–3 個工作天出貨'
  };
  const DEMO_PRODUCTS = [
    [1, '白米', '一斤', '米', 80, true, ''],
    [3, '糙米', '一斤', '米', 90, false, ''],
    [2, '胚芽米', '一斤', '米', 90, false, ''],
    [4, '玄米茶', '12 入', '玄米茶', 250, true, ''],
    [5, '阿里山玄米紅茶', '12 入', '玄米茶', 350, true, ''],
    [6, '阿里山玄米烏龍茶', '12 入', '玄米茶', 300, false, ''],
    [10, '阿里山玄米咖啡', '單包裝', '玄米茶', 40, false, ''],
    [7, '玄米甘酒', '300ml', '甘酒', 300, false, ''],
    [8, '香檬甘酒', '300ml', '甘酒', 360, false, ''],
    [9, '糙米餅', '70 克', '米食', 100, false, '不油炸、無添加。']
  ].map(([id, name, spec, category, price, award, description], i) => ({ id, name, spec, category, price, award, description, stock: 99, active: true, image_url: '', sort: i }));

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'NT$ ' + Number(n || 0).toLocaleString('en-US');
  const STATUS = {
    unpaid: ['待付款', '#FBEBD3', '#7A4406'], paid: ['待出貨', '#FCE1CC', '#8A3A00'], shipped: ['已出貨', '#E3ECF6', '#1F4572'],
    done: ['已完成', '#E4EEDC', '#2F4A1E'], cancelled: ['已取消', '#ECE8E1', '#5E564A']
  };
  const SHIP = { '711': '7-11 取貨', home: '宅配', pickup: '自取' };
  const PAY = { transfer: '銀行轉帳', cash: '現金', cod: '黑貓貨到付款' };
  const SOURCE = { web: '官網', line: 'LINE', myship: '賣貨便', other: '其他' };
  function badge(status) {
    const s = STATUS[status] || [status, '#eee', '#333'];
    return `<span class="st-badge" style="display:inline-block;padding:3px 11px;border-radius:999px;font-size:13px;font-weight:700;background:${s[1]};color:${s[2]}">${s[0]}</span>`;
  }
  function toast(msg) {
    let t = document.getElementById('toast');
    if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function errMsg(e) {
    const m = (e && (e.message || e.error_description)) || String(e);
    if (/Failed to fetch|NetworkError/i.test(m)) return '網路連線有問題，請稍後再試';
    return m;
  }
  function lineUrl(s) {
    if (s.line_url) return s.line_url;
    const id = String(s.line_id || '').trim();
    return 'https://line.me/R/ti/p/' + encodeURIComponent(id.startsWith('@') ? id : '@' + id);
  }
  // 匯款帳號不放網站，請顧客用 LINE 聯絡小編
  function bankViaLine(s, total) {
    return `<div class="ok-box" style="margin:12px 0">匯款帳號請透過 LINE 聯絡小編索取${total != null ? `，應付金額 <b>${money(total)}</b>` : ''}。<br>
      <a class="btn" style="margin-top:10px;display:inline-flex;align-items:center;background:#06C755;color:#fff;border-color:#06C755" href="${esc(lineUrl(s))}" target="_blank" rel="noopener">LINE 聯絡小編（${esc(s.line_id)}）</a></div>`;
  }
  // 運費；貨到付款手續費（cod_fee）併入運費，和資料庫 place_order 的算法一致
  function fee(settings, ship, subtotal, pay) {
    let f = ship === '711' ? settings.fee_711 : ship === 'home' ? settings.fee_home : settings.fee_pickup;
    if (ship === '711' && settings.free_711_over > 0 && subtotal >= settings.free_711_over) f = 0;
    if (ship === 'home' && settings.free_shipping_over > 0 && subtotal >= settings.free_shipping_over) f = 0;
    if (pay === 'cod') f += settings.cod_fee || 0;
    return f;
  }
  async function loadSettings() {
    if (!sb) return { ...DEMO_SETTINGS };
    const { data, error } = await sb.from('settings').select('*').eq('id', 1).single();
    if (error) throw error;
    return data;
  }
  async function loadProducts() {
    if (!sb) return DEMO_PRODUCTS.slice();
    const { data, error } = await sb.from('products').select('*').eq('active', true).order('sort').order('id');
    if (error) throw error;
    return data;
  }

  window.FY = { sb, ready, esc, money, STATUS, SHIP, PAY, SOURCE, badge, toast, errMsg, fee, lineUrl, bankViaLine, loadSettings, loadProducts, DEMO_SETTINGS };
})();
