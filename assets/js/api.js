// 共用：連線 Supabase、預設資料、小工具
(function () {
  const cfg = window.FY_CONFIG || {};
  const ready = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  const sb = ready ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  // 還沒接上資料庫時，用這份資料顯示商品（不能下單）
  const DEMO_SETTINGS = {
    fee_711: 60, fee_home: 100, fee_pickup: 0, free_shipping_over: 1500,
    enable_711: true, enable_home: true, enable_pickup: true, enable_transfer: true, enable_cash: true,
    cash_label: '現金（自取時付款）', bank_name: '[銀行名稱]', bank_branch: '[分行]', bank_account_name: '[戶名]',
    bank_account_no: '[帳號]', transfer_days: 3, pickup_address: '雲林縣大埤鄉 [地址]', line_id: '[LINE 官方帳號 ID]',
    line_url: '', phone: '[電話]', email: '[信箱]', ship_days: '付款確認後 2–3 個工作天出貨'
  };
  const DEMO_PRODUCTS = [
    [1, '福運稻好米・白米', '2kg 真空包', '米', 320, true, '雲林大埤自家稻田種植，2026 Great Taste 一星。'],
    [2, '胚芽米', '2kg', '米', 340, false, '保留胚芽的營養與香氣。'],
    [3, '糙米', '2kg', '米', 300, false, '自家種植的糙米。'],
    [4, '玄米茶', '茶包 15 入', '玄米茶', 280, true, '2026 Great Taste 一星。'],
    [5, '阿里山玄米紅茶', '茶包 12 入', '玄米茶', 350, true, '2026 Great Taste 一星。'],
    [6, '阿里山玄米烏龍茶', '茶包 12 入', '玄米茶', 350, false, ''],
    [7, '玄米甘酒', '300ml', '甘酒', 220, false, ''],
    [8, '香檬甘酒', '300ml', '甘酒', 240, false, ''],
    [9, '自產糙米米餅', '10 片入', '點心', 150, false, '']
  ].map(([id, name, spec, category, price, award, description], i) => ({ id, name, spec, category, price, award, description, stock: 99, active: true, image_url: '', sort: i }));

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'NT$ ' + Number(n || 0).toLocaleString('en-US');
  const STATUS = {
    unpaid: ['待付款', '#FBEBD3', '#7A4406'], paid: ['待出貨', '#FCE1CC', '#8A3A00'], shipped: ['已出貨', '#E3ECF6', '#1F4572'],
    done: ['已完成', '#E4EEDC', '#2F4A1E'], cancelled: ['已取消', '#ECE8E1', '#5E564A']
  };
  const SHIP = { '711': '7-11 取貨', home: '宅配', pickup: '自取' };
  const PAY = { transfer: '銀行轉帳', cash: '現金' };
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
  function fee(settings, ship, subtotal) {
    if (settings.free_shipping_over > 0 && subtotal >= settings.free_shipping_over) return 0;
    return ship === '711' ? settings.fee_711 : ship === 'home' ? settings.fee_home : settings.fee_pickup;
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

  window.FY = { sb, ready, esc, money, STATUS, SHIP, PAY, SOURCE, badge, toast, errMsg, fee, loadSettings, loadProducts, DEMO_SETTINGS };
})();
