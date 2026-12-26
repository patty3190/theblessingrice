// 商家後台
(function () {
  const { sb, esc, money, badge, toast, errMsg, SHIP, PAY, SOURCE, STATUS } = FY;
  const root = document.getElementById('root');
  const modal = document.getElementById('modal'), modalBox = document.getElementById('modalBox');
  const st = {
    user: null, page: 'orders', orders: [], products: [], settings: null,
    tab: 'all', q: '', src: 'all', sel: null, ctab: 'all', csel: null, range: '30d'
  };
  const SRC_COLOR = { web: ['#FCE1CC', '#8A3A00'], line: ['#DDF3E5', '#0E5A2B'], myship: ['#E3ECF6', '#1F4572'], other: ['#ECE8E1', '#5E564A'] };
  const srcChip = (s) => `<span class="chip" style="background:${SRC_COLOR[s][0]};color:${SRC_COLOR[s][1]}">${SOURCE[s]}</span>`;
  const fmtTime = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const isToday = (t) => new Date(t).toDateString() === new Date().toDateString();
  const counted = (o) => o.status !== 'cancelled';

  // ---------- 登入 ----------
  const G_ICON = '<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  // Google 登入失敗時，Supabase 會把原因放在網址 # 後面帶回來
  function oauthError() {
    const h = new URLSearchParams(location.hash.slice(1) || location.search.slice(1));
    const d = h.get('error_description'); if (!d) return '';
    history.replaceState(null, '', location.pathname);
    return /database error saving new user|沒有後台權限|signups not allowed/i.test(d) ? '這個 Google 帳號沒有後台權限。請用已加入名單的 Gmail 登入，或請管理員在後台「運送與金流設定 → 後台管理員」把你加進去。' : 'Google 登入失敗：' + d;
  }
  function loginView(msg, showPwd) {
    root.innerHTML = `<div class="card login">
      <div style="display:flex;align-items:center;gap:10px"><img src="../assets/img/brand/logo-mark.png" width="26" height="38" alt=""><h1 class="serif" style="font-size:24px">福運稻 商家後台</h1></div>
      ${!FY.ready ? '<div class="err">還沒連上資料庫：請先在 assets/js/config.js 填入 Supabase 的網址和 anon key。</div>' : ''}
      ${msg ? `<div class="err">${esc(msg)}</div>` : ''}
      <button class="btn g-btn" id="gLogin" type="button" ${FY.ready ? '' : 'disabled'}>${G_ICON}<span>用 Google 帳號登入</span></button>
      <p class="muted" style="font-size:13px;margin:-4px 0 0">只有加入管理員名單的 Gmail 可以登入。</p>
      <details ${showPwd ? 'open' : ''} style="font-size:14px"><summary style="cursor:pointer;color:var(--muted,#6B6355)">改用 Email 和密碼登入</summary>
      <form id="lf" style="display:flex;flex-direction:column;gap:12px;margin-top:12px">
        <label class="f">Email<input class="in" name="email" type="email" autocomplete="username" required></label>
        <label class="f">密碼<input class="in" name="password" type="password" autocomplete="current-password" required></label>
        <button class="btn dark" type="submit" ${FY.ready ? '' : 'disabled'}>登入</button>
      </form></details>
      <a href="../index.html" style="font-size:14px">← 回到前台網站</a></div>`;
    document.getElementById('gLogin').onclick = async () => {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, queryParams: { prompt: 'select_account' } } });
      if (error) loginView(/provider is not enabled/i.test(error.message) ? '還沒開啟 Google 登入：請到 Supabase → Authentication → Providers 打開 Google。' : errMsg(error));
    };
    const f = document.getElementById('lf');
    f.onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.signInWithPassword({ email: f.elements.email.value.trim(), password: f.elements.password.value });
      if (error) return loginView(error.message === 'Invalid login credentials' ? 'Email 或密碼錯誤' : errMsg(error), true);
      boot();
    };
  }

  async function boot() {
    if (!FY.ready) return loginView();
    const bad = oauthError();
    const { data: { session } } = await sb.auth.getSession();
    if (location.hash.includes('access_token')) history.replaceState(null, '', location.pathname);
    if (!session) return loginView(bad);
    st.user = session.user;
    const { data: ok, error } = await sb.rpc('is_admin');
    if (error) return loginView(errMsg(error));
    if (!ok) {
      root.innerHTML = `<div class="card login"><h1 class="serif" style="font-size:22px">這個帳號沒有後台權限</h1>
        <p>目前登入的是 <b>${esc(st.user.email || '')}</b>。請改用已加入管理員名單的帳號，或請管理員在後台「運送與金流設定 → 後台管理員」把這個 Email 加進去。</p>
        <button class="btn" id="lo">登出，換帳號</button></div>`;
      document.getElementById('lo').onclick = logout;
      return;
    }
    await loadAll();
    render();
  }
  async function logout() { await sb.auth.signOut(); st.user = null; loginView(); }

  async function loadAll() {
    const [o, p, s] = await Promise.all([
      sb.from('orders').select('*, order_items(*)').order('created_at', { ascending: false }).limit(2000),
      sb.from('products').select('*').order('sort').order('id'),
      sb.from('settings').select('*').eq('id', 1).single()
    ]);
    for (const r of [o, p, s]) if (r.error) { toast(errMsg(r.error)); throw r.error; }
    st.orders = o.data; st.products = p.data; st.settings = s.data;
    if (!st.sel && st.orders[0]) st.sel = st.orders[0].id;
  }
  async function refresh() { try { await loadAll(); render(); toast('已更新'); } catch (e) { /* toast shown */ } }

  // ---------- 外框 ----------
  const NAV = [['orders', '訂單管理'], ['products', '商品與庫存'], ['gifts', '禮盒專區'], ['news', '最新消息'], ['customers', '顧客名單'], ['reports', '銷售報表'], ['settings', '運送與金流設定'], ['backup', '備份與還原']];
  function render() {
    const pages = { orders: pageOrders, products: pageProducts, gifts: pageGifts, news: pageNews, customers: pageCustomers, reports: pageReports, settings: pageSettings, backup: pageBackup };
    root.innerHTML = `<div class="app"><aside>
      <div class="brand"><img src="../assets/img/brand/logo-mark.png" width="26" height="38" alt="">
      <div style="line-height:1.2"><div class="serif" style="font-weight:900;font-size:18px;letter-spacing:.1em;color:#F6F0E4">福運稻</div><div style="font-size:12px;color:#B8AF9C">商家後台</div></div></div>
      <nav aria-label="後台選單" style="display:contents">${NAV.map(([k, l]) => `<button class="navbtn${st.page === k ? ' on' : ''}" ${st.page === k ? 'aria-current="page"' : ''} data-page="${k}">${l}</button>`).join('')}</nav>
      <div class="side-foot"><span>${esc(st.user.email)}</span>${(st.user.app_metadata || {}).provider === 'email' ? '<button data-act="pwd">修改密碼</button>' : ''}<button data-act="logout">登出</button><a href="../index.html" target="_blank" style="color:#F2C27A">查看前台 ↗</a></div>
    </aside><main id="main">${pages[st.page]()}</main></div>`;
    bindPage();
    if (st.page === 'backup') loadGs();
  }

  // ---------- 訂單 ----------
  function filteredOrders() {
    const q = st.q.trim().toLowerCase();
    return st.orders.filter((o) => (st.tab === 'all' || o.status === st.tab) && (st.src === 'all' || o.source === st.src)
      && (!q || o.order_no.toLowerCase().includes(q) || o.customer_name.toLowerCase().includes(q) || o.phone.includes(q)));
  }
  function pageOrders() {
    const os = st.orders, cnt = (k) => (k === 'all' ? os.length : os.filter((o) => o.status === k).length);
    const now = new Date(), monthTotal = os.filter((o) => counted(o) && new Date(o.created_at).getMonth() === now.getMonth() && new Date(o.created_at).getFullYear() === now.getFullYear()).reduce((a, o) => a + o.total, 0);
    const rows = filteredOrders();
    const s = os.find((o) => o.id === st.sel);
    return `<div class="head"><div><h1 class="serif">訂單管理</h1><p class="sub">官網訂單會自動進來；LINE、賣貨便的訂單可以手動新增。</p></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap" class="no-print"><button class="btn" data-act="refresh">重新整理</button><button class="btn" data-act="csv">匯出 Excel（CSV）</button><button class="btn dark" data-act="newOrder">＋ 新增訂單</button></div></div>
    <div class="stats">
      <div class="card stat"><div class="l">今日新訂單</div><div class="v">${os.filter((o) => isToday(o.created_at)).length}</div></div>
      <div class="card stat"><div class="l">待付款</div><div class="v">${cnt('unpaid')}</div></div>
      <div class="card stat"><div class="l">待出貨</div><div class="v" style="color:#9A4F0B">${cnt('paid')}</div></div>
      <div class="card stat"><div class="l">本月營業額</div><div class="v">${money(monthTotal)}</div></div></div>
    <div class="split"><section class="card grow" style="overflow:hidden">
      <div class="tabs">${[['all', '全部'], ['unpaid', '待付款'], ['paid', '待出貨'], ['shipped', '已出貨'], ['done', '已完成'], ['cancelled', '已取消']].map(([k, l]) => `<button class="tab${st.tab === k ? ' on' : ''}" data-tab="${k}">${l} <small>${cnt(k)}</small></button>`).join('')}</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;padding:12px">
        <input class="in" id="q" placeholder="搜尋訂單編號、姓名、電話" value="${esc(st.q)}" style="flex:1 1 220px;width:auto">
        <select class="in" id="src" style="width:auto"><option value="all">全部通路</option>${Object.entries(SOURCE).map(([k, l]) => `<option value="${k}" ${st.src === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="scroll"><table><thead><tr><th style="padding-left:14px">訂單編號</th><th>通路</th><th>下單時間</th><th>顧客</th><th>付款</th><th>取貨</th><th class="r">金額</th><th>狀態</th></tr></thead><tbody>
      ${rows.map((o) => `<tr class="${o.id === st.sel ? 'sel' : ''}"><td style="padding-left:14px"><button class="link" data-sel="${o.id}">${esc(o.order_no)}</button></td><td>${srcChip(o.source)}</td><td class="muted">${fmtTime(o.created_at)}</td><td>${esc(o.customer_name)}${o.line_name ? ` <span class="chip" style="background:#E7F8EE;color:#0B5A2E">LINE：${esc(o.line_name)}</span>` : ''}</td>
        <td>${o.payment_method === 'cod' ? '<span class="chip" style="background:#FDE3C8;color:#7A3B00;font-weight:700">貨到付款</span>' : PAY[o.payment_method]}${o.transfer_last5 && o.status === 'unpaid' ? ' <span class="chip" style="background:#FFF1C9;color:#6B4A00">已回報</span>' : ''}</td><td>${SHIP[o.ship_method]}</td><td class="r">${money(o.total)}</td><td>${badge(o.status)}</td></tr>`).join('')}
      </tbody></table></div>${rows.length ? '' : '<p class="muted" style="padding:28px;text-align:center;margin:0">沒有符合的訂單</p>'}</section>
      <section class="card side">${s ? orderDetail(s) : '<p class="muted">點左邊的訂單編號看明細</p>'}</section></div>`;
  }
  function orderDetail(o) {
    return `<div class="row" style="align-items:center"><h2 style="margin:0;font-size:20px">${esc(o.order_no)}</h2>${badge(o.status)}</div>
    <div class="muted" style="font-size:13px">${new Date(o.created_at).toLocaleString('zh-TW')}・${srcChip(o.source)}</div>
    <div class="sep"><b>收件人</b><div>${esc(o.customer_name)}${o.line_name ? ` <span class="chip" style="background:#E7F8EE;color:#0B5A2E">LINE：${esc(o.line_name)}</span>` : ''}　<a href="tel:${esc(o.phone)}">${esc(o.phone)}</a></div>${o.email ? `<div class="muted">${esc(o.email)}</div>` : ''}
      <div>${SHIP[o.ship_method]}${o.ship_detail ? '：' + esc(o.ship_detail) : ''}</div></div>
    <div class="sep" style="display:flex;flex-direction:column;gap:4px"><b>購買商品</b>
      ${o.order_items.map((i) => `<div class="row"><span>${esc(i.name)} ${esc(i.spec)} × ${i.qty}</span><span style="white-space:nowrap">${money(i.price * i.qty)}</span></div>`).join('')}
      <div class="row muted"><span>運費</span><span>${money(o.shipping_fee)}</span></div>
      <div class="row" style="font-weight:700;font-size:17px;border-top:1px dashed #D8CCB4;padding-top:6px"><span>合計</span><span>${money(o.total)}</span></div></div>
    <div class="sep"><b>付款</b>：${PAY[o.payment_method]}${o.payment_method === 'cod' ? `<div style="background:#FDE3C8;color:#7A3B00;border-radius:8px;padding:8px 10px;margin-top:6px">黑貓寄件時請填<b>代收貨款 ${money(o.total)}</b></div>` : ''}${o.payment_method === 'transfer' ? `<div>${o.transfer_last5 ? `顧客回報末五碼 <b>${esc(o.transfer_last5)}</b>` : '<span class="muted">顧客還沒在網站上回報匯款</span>'}</div>` : ''}${o.paid_at ? `<div class="muted" style="font-size:13px">收款確認：${new Date(o.paid_at).toLocaleString('zh-TW')}</div>` : ''}</div>
    ${o.note ? `<div class="sep"><b>顧客備註</b><div>${esc(o.note)}</div></div>` : ''}
    ${o.payment_method === 'transfer' ? `<div class="sep no-print"><label class="f">匯款末五碼（顧客在 LINE 告訴你的話，可以自己填）<input class="in" id="last5" inputmode="numeric" maxlength="5" value="${esc(o.transfer_last5 || '')}" placeholder="例：12345"></label></div>` : ''}
    <div class="sep no-print"><label class="f">物流單號<input class="in" id="track" value="${esc(o.tracking_no)}" placeholder="出貨後填寫"></label></div>
    <div class="no-print"><label class="f">內部備註（顧客看不到）<textarea class="in" id="anote">${esc(o.admin_note)}</textarea></label></div>
    <div class="no-print" style="display:flex;flex-direction:column;gap:8px">
      <button class="btn" data-act="saveOrder">儲存${o.payment_method === 'transfer' ? '末五碼、' : ''}單號與備註</button>
      ${o.status === 'unpaid' ? '<button class="btn dark" data-st="paid">確認已收款</button>' : ''}
      ${o.status === 'paid' ? '<button class="btn orange" data-st="shipped">標記已出貨</button>' : ''}
      ${o.status === 'shipped' ? '<button class="btn" data-st="done">標記顧客已取貨（完成）</button>' : ''}
      ${o.status === 'unpaid' && o.payment_method === 'cash' ? '<button class="btn orange" data-st="shipped">先出貨（取貨時收現）</button>' : ''}
      ${o.status === 'unpaid' && o.payment_method === 'cod' ? '<button class="btn orange" data-st="shipped">已交黑貓出貨（貨到收款）</button>' : ''}
      <button class="btn" data-act="print">列印出貨單</button>
      ${o.status !== 'cancelled' && o.status !== 'done' ? '<button class="btn danger" data-st="cancelled">取消訂單（庫存會加回）</button>' : ''}
      ${o.status === 'cancelled' ? '<button class="btn" data-st="unpaid">恢復訂單</button>' : ''}
    </div>`;
  }
  async function setStatus(status) {
    const o = st.orders.find((x) => x.id === st.sel); if (!o) return;
    if (status === 'cancelled' && !confirm(`確定要取消訂單 ${o.order_no}？`)) return;
    const patch = { status };
    const track = document.getElementById('track'); if (track) patch.tracking_no = track.value.trim();
    const l5 = readLast5(); if (l5 === false) return; if (l5 !== undefined) patch.transfer_last5 = l5;
    const { error } = await sb.from('orders').update(patch).eq('id', o.id);
    if (error) return toast(errMsg(error));
    toast({ paid: '已確認收款', shipped: '已標記出貨', done: '訂單完成', cancelled: '訂單已取消', unpaid: '訂單已恢復' }[status]);
    await loadAll(); render();
  }
  // 回傳 undefined（沒有這欄）、''（清空）、五碼字串，或 false（格式錯誤）
  function readLast5() {
    const el = document.getElementById('last5'); if (!el) return undefined;
    const v = el.value.replace(/\D/g, '');
    if (!v) return '';
    if (v.length !== 5) { toast('匯款末五碼要剛好 5 個數字'); el.focus(); return false; }
    return v;
  }
  async function saveOrder() {
    const o = st.orders.find((x) => x.id === st.sel); if (!o) return;
    const patch = { tracking_no: document.getElementById('track').value.trim(), admin_note: document.getElementById('anote').value };
    const l5 = readLast5(); if (l5 === false) return; if (l5 !== undefined) patch.transfer_last5 = l5;
    const { error } = await sb.from('orders').update(patch).eq('id', o.id);
    if (error) return toast(errMsg(error));
    toast('已儲存'); await loadAll(); render();
  }
  function exportCsv() {
    const rows = [['訂單編號', '通路', '下單時間', '狀態', '姓名', 'LINE 名稱', '電話', 'Email', '取貨方式', '門市或地址', '付款方式', '匯款末五碼', '商品', '小計', '運費', '合計', '物流單號', '顧客備註', '內部備註']];
    filteredOrders().forEach((o) => rows.push([o.order_no, SOURCE[o.source], new Date(o.created_at).toLocaleString('zh-TW'), STATUS[o.status][0], o.customer_name, o.line_name || '', o.phone, o.email, SHIP[o.ship_method], o.ship_detail, PAY[o.payment_method], o.transfer_last5,
      o.order_items.map((i) => `${i.name}${i.spec ? '(' + i.spec + ')' : ''}x${i.qty}`).join('、'), o.subtotal, o.shipping_fee, o.total, o.tracking_no, o.note, o.admin_note]));
    const csv = '\ufeff' + rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = `福運稻訂單_${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  }

  // 手動新增訂單（LINE、賣貨便等）
  function newOrderModal() {
    const s = st.settings;
    modalBox.innerHTML = `<div class="row" style="align-items:center"><h2 style="margin:0">新增訂單</h2><button class="btn" data-act="closeModal">關閉</button></div>
    <form id="nf" style="display:flex;flex-direction:column;gap:12px">
      <div class="grid2">
        <label class="f">訂單來源<select class="in" name="source"><option value="line">LINE</option><option value="myship">賣貨便</option><option value="other">其他（電話、現場）</option></select></label>
        <label class="f">訂單編號<input class="in" name="order_no" placeholder="留空會自動產生"></label>
        <label class="f">姓名<input class="in" name="customer_name" required></label>
        <label class="f">電話<input class="in" name="phone" required></label>
        <label class="f">取貨方式<select class="in" name="ship_method"><option value="711">7-11 取貨</option><option value="home">宅配</option><option value="pickup">實體店自取</option></select></label>
        <label class="f">門市或地址<input class="in" name="ship_detail"></label>
        <label class="f">付款方式<select class="in" name="payment_method"><option value="transfer">轉帳</option><option value="cash">現金</option><option value="cod">黑貓貨到付款</option></select></label>
        <label class="f">目前狀態<select class="in" name="status"><option value="unpaid">待付款</option><option value="paid">已付款，待出貨</option><option value="shipped">已出貨</option><option value="done">已完成</option></select></label>
      </div>
      <div><b style="font-size:14px">商品數量</b><div class="grid2" style="margin-top:6px">${st.products.map((p) => `<label class="f" style="font-weight:400">${esc(p.name)} ${esc(p.spec)}（${money(p.price)}）<input class="in" type="number" min="0" value="0" data-pid="${p.id}"></label>`).join('')}</div></div>
      <div class="grid2"><label class="f">運費<input class="in" type="number" name="shipping_fee" value="${s.fee_711}" min="0"></label>
        <label class="f" style="flex-direction:row;align-items:center;gap:8px;font-weight:400"><input type="checkbox" name="deduct" checked> 從庫存扣掉這些數量</label></div>
      <label class="f">備註<textarea class="in" name="admin_note"></textarea></label>
      <div class="err" id="nErr" hidden></div>
      <button class="btn dark" type="submit">建立訂單</button></form>`;
    modal.classList.add('open');
    const f = document.getElementById('nf');
    f.elements.ship_method.onchange = () => { const v = f.elements.ship_method.value; f.elements.shipping_fee.value = v === '711' ? s.fee_711 : v === 'home' ? s.fee_home : s.fee_pickup; };
    f.onsubmit = async (e) => {
      e.preventDefault();
      const err = document.getElementById('nErr'); err.hidden = true;
      const items = [...f.querySelectorAll('[data-pid]')].map((i) => ({ p: st.products.find((p) => String(p.id) === i.dataset.pid), qty: parseInt(i.value, 10) || 0 })).filter((x) => x.qty > 0);
      if (!f.elements.customer_name.value.trim() || !f.elements.phone.value.trim()) { err.textContent = '請填姓名和電話'; err.hidden = false; return; }
      if (!items.length) { err.textContent = '請至少填一樣商品數量'; err.hidden = false; return; }
      const sub = items.reduce((a, x) => a + x.p.price * x.qty, 0), fee = parseInt(f.elements.shipping_fee.value, 10) || 0;
      const prefix = { line: 'LN', myship: 'MH', other: 'OT' }[f.elements.source.value];
      const d = new Date(), no = f.elements.order_no.value.trim().toUpperCase() || `${prefix}${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
      const status = f.elements.status.value;
      const { data: ord, error } = await sb.from('orders').insert({
        order_no: no, source: f.elements.source.value, customer_name: f.elements.customer_name.value.trim(), phone: f.elements.phone.value.replace(/[^0-9+]/g, ''),
        ship_method: f.elements.ship_method.value, ship_detail: f.elements.ship_detail.value.trim(), payment_method: f.elements.payment_method.value,
        subtotal: sub, shipping_fee: fee, total: sub + fee, status, admin_note: f.elements.admin_note.value,
        paid_at: status !== 'unpaid' ? new Date().toISOString() : null
      }).select().single();
      if (error) { err.textContent = /duplicate/.test(error.message) ? '這個訂單編號已經存在' : errMsg(error); err.hidden = false; return; }
      const r = await sb.from('order_items').insert(items.map((x) => ({ order_id: ord.id, product_id: x.p.id, name: x.p.name, spec: x.p.spec, price: x.p.price, qty: x.qty })));
      if (r.error) { err.textContent = errMsg(r.error); err.hidden = false; return; }
      if (f.elements.deduct.checked) for (const x of items) await sb.from('products').update({ stock: Math.max(0, x.p.stock - x.qty) }).eq('id', x.p.id);
      modal.classList.remove('open'); st.sel = ord.id; st.tab = 'all'; toast('訂單已建立'); await loadAll(); render();
    };
  }

  // ---------- 商品 ----------
  // 官網內建的商品照片（沒上傳時用這些）
  const PIMG = { '白米': 'white-rice', '糙米': 'brown-rice', '胚芽米': 'germ-rice', '玄米茶': 'genmaicha', '阿里山玄米紅茶': 'black-tea', '阿里山玄米烏龍茶': 'oolong', '阿里山玄米咖啡': 'coffee', '玄米甘酒': 'amazake', '香檬甘酒': 'shekwasha-amazake', '糙米餅': 'rice-cracker' };
  const prodImg = (p) => p.image_url || (PIMG[p.name] ? `../assets/img/products/${PIMG[p.name]}.jpg` : '');
  async function clearImage(id) {
    const { error } = await sb.from('products').update({ image_url: '' }).eq('id', id);
    if (error) return toast(errMsg(error));
    toast('已移除上傳的照片'); await loadAll(); render();
  }
  function pageProducts() {
    const P = st.products.filter((p) => p.category !== GIFT);
    return `<div class="head"><div><h1 class="serif">商品與庫存</h1><p class="sub">改完一列按「儲存」。關掉「上架」的商品，前台就看不到。</p></div><button class="btn dark" data-act="newProduct">＋ 新增商品</button></div>
    <div class="stats"><div class="card stat"><div class="l">上架中</div><div class="v">${P.filter((p) => p.active).length}</div></div>
      <div class="card stat"><div class="l">庫存偏低（少於 10）</div><div class="v" style="color:#9A4F0B">${P.filter((p) => p.active && p.stock > 0 && p.stock < 10).length}</div></div>
      <div class="card stat"><div class="l">已售完</div><div class="v">${P.filter((p) => p.active && p.stock === 0).length}</div></div></div>
    <section class="card scroll"><table><thead><tr><th style="padding-left:14px">排序</th><th>商品名稱</th><th>規格</th><th>分類</th><th>售價</th><th>庫存</th><th>得獎標</th><th>上架</th><th>照片</th><th>介紹</th><th></th></tr></thead><tbody>
    ${P.map((p) => `<tr data-row="${p.id}">
      <td style="padding-left:14px"><input class="in" data-k="sort" type="number" value="${p.sort}" style="width:64px"></td>
      <td><input class="in" data-k="name" value="${esc(p.name)}" style="min-width:160px"></td>
      <td><input class="in" data-k="spec" value="${esc(p.spec)}" style="width:74px"></td>
      <td><input class="in" data-k="category" value="${esc(p.category)}" style="width:80px"></td>
      <td><input class="in num3" data-k="price" type="number" min="0" inputmode="numeric" value="${p.price}"></td>
      <td><input class="in num3" data-k="stock" type="number" min="0" inputmode="numeric" value="${p.stock}" style="${p.stock < 10 ? 'color:#8A3A00;font-weight:700' : ''}"></td>
      <td><input type="checkbox" data-k="award" ${p.award ? 'checked' : ''} aria-label="Great Taste 得獎標"></td>
      <td><input type="checkbox" data-k="active" ${p.active ? 'checked' : ''} aria-label="上架"></td>
      <td><div style="display:flex;align-items:center;gap:8px">
        <span style="width:52px;height:52px;border-radius:8px;background:#F3EEE4;overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center">${prodImg(p) ? `<img src="${esc(prodImg(p))}" alt="" style="width:100%;height:100%;object-fit:cover">` : '<span class="muted" style="font-size:11px">無</span>'}</span>
        <span style="display:flex;flex-direction:column;gap:4px"><label class="btn" style="min-height:32px;padding:0 12px;font-size:13px;cursor:pointer;white-space:nowrap">上傳<input type="file" accept="image/*" data-upload="${p.id}" hidden></label>
        ${p.image_url ? `<button type="button" class="link" data-clearimg="${p.id}" style="font-size:12px">${PIMG[p.name] ? '改回原圖' : '移除'}</button>` : ''}</span></div>
        <input type="hidden" data-k="image_url" value="${esc(p.image_url)}"></td>
      <td><input class="in" data-k="description" value="${esc(p.description)}" style="min-width:200px"></td>
      <td><button class="btn dark" data-saveprod="${p.id}">儲存</button></td></tr>`).join('')}
    </tbody></table></section>
    <p class="muted" style="margin:0;font-size:13px">福稻純糙米清酒依法不在網路販售，請不要上架。商品照片按「上傳」從電腦或手機選照片就好，會自動縮小；建議用正方形、白底的照片。沒上傳的話，會使用網站內建的照片。</p>`;
  }
  function rowData(tr) {
    const d = {};
    tr.querySelectorAll('[data-k]').forEach((i) => { const k = i.dataset.k; d[k] = i.type === 'checkbox' ? i.checked : ['sort', 'price', 'stock'].includes(k) ? parseInt(i.value, 10) || 0 : i.value.trim(); });
    return d;
  }
  async function saveProduct(id) {
    const d = rowData(document.querySelector(`[data-row="${id}"]`));
    if (!d.name) return toast('商品名稱不能空白');
    const { error } = await sb.from('products').update(d).eq('id', id);
    if (error) return toast(errMsg(error));
    toast('商品已儲存'); await loadAll(); render();
  }
  async function newProduct() {
    const { error } = await sb.from('products').insert({ name: '新商品', spec: '', category: '米', price: 0, stock: 0, active: false, sort: 999 });
    if (error) return toast(errMsg(error));
    toast('已新增一列（預設未上架），填好後按儲存'); await loadAll(); render();
  }

  // ---------- 禮盒專區 ----------
  const GIFT = '禮盒';
  function pageGifts() {
    const s = st.settings, G = st.products.filter((p) => p.category === GIFT);
    const ready = 'giftbox_on' in s;
    const field = (p, k, label, type = 'text', extra = '') => `<label class="f">${label}<input class="in" data-k="${k}" type="${type}" value="${esc(p[k])}" ${extra}></label>`;
    return `<div class="head"><div><h1 class="serif">禮盒專區</h1><p class="sub">打開開關，首頁的商品區上方就會出現禮盒區塊（至少要有一個上架的禮盒）。</p></div><button class="btn dark" data-act="newGift">＋ 新增禮盒</button></div>
    ${ready ? '' : '<div class="err">請先在 Supabase 執行 supabase/update-giftbox.sql，才能使用禮盒專區。</div>'}
    <section class="card" style="padding:4px 20px 18px" id="giftCfg">
      <div class="row sep" style="align-items:center;padding:12px 0"><div><b>在首頁顯示禮盒區塊</b><div class="muted" style="font-size:13px">${s.giftbox_on ? '目前：顯示中' : '目前：關閉'}・上架中的禮盒 ${G.filter((p) => p.active).length} 個</div></div>
        <button type="button" class="sw${s.giftbox_on ? ' on' : ''}" aria-pressed="${!!s.giftbox_on}" aria-label="在首頁顯示禮盒區塊" data-gsw="1"><span></span></button></div>
      <div class="grid2" style="margin-top:10px"><label class="f">區塊標題<input class="in" id="gTitle" value="${esc(s.giftbox_title || '新年禮盒')}"></label><label class="f">區塊說明<input class="in" id="gDesc" value="${esc(s.giftbox_desc || '')}"></label></div>
      <button class="btn dark" data-act="saveGiftCfg" style="margin-top:12px">儲存區塊設定</button></section>
    ${G.length ? G.map((p) => `<section class="card gift-row" data-row="${p.id}" style="padding:16px 20px;display:grid;grid-template-columns:160px 1fr;gap:18px;align-items:start">
      <div><div style="aspect-ratio:1;border-radius:10px;background:#F3EEE4;overflow:hidden;display:flex;align-items:center;justify-content:center">${p.image_url ? `<img src="${esc(p.image_url)}" alt="" style="width:100%;height:100%;object-fit:cover">` : '<span class="muted" style="font-size:13px">還沒有照片</span>'}</div>
        <label class="btn" style="margin-top:8px;display:flex;justify-content:center;align-items:center;cursor:pointer">上傳照片<input type="file" accept="image/*" data-upload="${p.id}" hidden></label></div>
      <div style="display:flex;flex-direction:column;gap:10px">
        <div class="grid2">${field(p, 'name', '禮盒名稱')}${field(p, 'spec', '內容／規格（例：白米一斤＋玄米茶 12 入）')}</div>
        <div class="grid2">${field(p, 'price', '售價', 'number', 'min="0"')}${field(p, 'stock', '庫存', 'number', 'min="0"')}</div>
        ${field(p, 'description', '介紹（選填）')}
        <input type="hidden" data-k="image_url" value="${esc(p.image_url)}"><input type="hidden" data-k="sort" value="${p.sort}">
        <div class="row" style="align-items:center;flex-wrap:wrap;gap:10px"><label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-k="active" ${p.active ? 'checked' : ''}> 上架</label>
          <span style="display:flex;gap:8px"><button class="btn" data-delgift="${p.id}">刪除</button><button class="btn dark" data-saveprod="${p.id}">儲存</button></span></div>
      </div></section>`).join('') : '<section class="card" style="padding:28px;text-align:center" ><p class="muted" style="margin:0">還沒有禮盒，按右上角「＋ 新增禮盒」開始。</p></section>'}
    <p class="muted" style="margin:0;font-size:13px">照片建議用正方形，上傳時會自動縮小。禮盒下單、庫存、訂單都跟一般商品一樣處理。</p>
    <section class="card" style="padding:4px 20px 18px"><h2 style="font-size:18px;margin-bottom:4px">預覽</h2><p class="muted" style="font-size:13px;margin:0 0 10px">官網上看起來的樣子，邊打字邊更新（還沒按儲存也看得到）。只會顯示有勾「上架」的禮盒。</p>
      <iframe id="giftPrev" title="官網預覽" style="width:100%;border:1px solid #E2D9C8;border-radius:10px;background:#F6F0E4;display:block;height:320px"></iframe></section>`;
  }
  // ---------- 最新消息（首頁跑馬燈） ----------
  function pageNews() {
    const s = st.settings, ready = 'news_on' in s;
    const n = String(s.news_items || '').split('\n').filter((x) => x.trim()).length;
    return `<div class="head"><div><h1 class="serif">最新消息</h1><p class="sub">打開開關，首頁最上方會出現紅底白字的跑馬燈，消息會一則接一則捲動。</p></div></div>
    ${ready ? '' : '<div class="err">請先在 Supabase 執行 supabase/update-news.sql，才能使用最新消息。</div>'}
    <section class="card" style="padding:4px 20px 18px">
      <div class="row sep" style="align-items:center;padding:12px 0"><div><b>在首頁顯示跑馬燈</b><div class="muted" style="font-size:13px">${s.news_on ? '目前：顯示中' : '目前：關閉'}・共 ${n} 則消息</div></div>
        <button type="button" class="sw${s.news_on ? ' on' : ''}" aria-pressed="${!!s.news_on}" aria-label="在首頁顯示跑馬燈" data-nsw="1"><span></span></button></div>
      <label class="f" style="margin-top:12px">消息內容（一行一則，按 Enter 換下一則）
        <textarea class="in" id="newsItems" rows="8" style="resize:vertical;line-height:1.7" placeholder="🧧 2027 新年禮盒開始預購&#10;超商滿 600、宅配滿 1,500 免運">${esc(s.news_items || '')}</textarea></label>
      <p class="muted" style="font-size:13px;margin:8px 0 0">小技巧：可以加表情符號，例如 🧧 🎁 🌾。想暫時拿掉某一則，直接刪掉那一行再儲存就好。</p>
      <button class="btn dark" data-act="saveNews" style="margin-top:12px">儲存</button></section>
    <section class="card" style="padding:4px 20px 18px"><h2 style="font-size:18px;margin-bottom:4px">預覽</h2><p class="muted" style="font-size:13px;margin:0 0 10px">官網最上方的跑馬燈，邊打字邊更新（還沒按儲存也看得到）。</p>
      <iframe id="newsPrev" title="官網預覽" style="width:100%;border:1px solid #E2D9C8;border-radius:10px;background:#F6F0E4;display:block;height:64px"></iframe></section>`;
  }
  // ========== 備份與還原（Excel） ==========
  const BK_SHEETS = [['orders', '訂單'], ['order_items', '訂單明細'], ['products', '商品'], ['settings', '設定']];
  let xlsxLib = null;
  function loadXlsx() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (!xlsxLib) xlsxLib = new Promise((ok, no) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => ok(window.XLSX); sc.onerror = () => { xlsxLib = null; no(new Error('Excel 工具載入失敗，請檢查網路後再試一次')); };
      document.head.appendChild(sc);
    });
    return xlsxLib;
  }
  async function fetchAllRows(table) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from(table).select('*').order('id').range(from, from + 999);
      if (error) throw error;
      out.push(...data);
      if (data.length < 1000) return out;
    }
  }
  function stamp() {
    const d = new Date(), z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`;
  }
  async function downloadBackup(prefix) {
    const X = await loadXlsx();
    const data = {};
    for (const [t] of BK_SHEETS) data[t] = await fetchAllRows(t);
    const wb = X.utils.book_new();
    const info = [['福運稻官網備份'], ['備份時間', new Date().toLocaleString('zh-TW')],
      ['訂單', data.orders.length + ' 筆'], ['訂單明細', data.order_items.length + ' 筆'], ['商品', data.products.length + ' 筆'], [],
      ['這個檔案可以在後台「備份與還原」匯入，把資料救回來。'], ['請不要修改其他分頁的內容或欄位名稱，改了可能無法還原。'], ['商品照片不在檔案裡（照片另外存在 Supabase Storage）。']];
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(info), '說明');
    for (const [t, name] of BK_SHEETS) {
      const rows = data[t].map((r) => { const o = {}; for (const k in r) o[k] = r[k] === null ? '' : (typeof r[k] === 'object' ? JSON.stringify(r[k]) : r[k]); return o; });
      const ws = rows.length ? X.utils.json_to_sheet(rows) : X.utils.aoa_to_sheet([['id']]);
      X.utils.book_append_sheet(wb, ws, name);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([X.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `${prefix}_${stamp()}.xlsx`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    return data;
  }
  function pageBackup() {
    return `<div class="head"><div><h1 class="serif">備份與還原</h1><p class="sub">把訂單、商品和店家設定存成一個 Excel 檔。資料不小心被刪掉或改壞時，可以用這個檔救回來。</p></div></div>
    <section class="card" style="padding:4px 20px 18px">
      <h2 style="font-size:18px;margin-bottom:4px">下載備份</h2>
      <p class="muted" style="font-size:14px;margin:0 0 12px">目前有 ${st.orders.length} 筆訂單、${st.products.length} 個商品。建議每週下載一次，存在電腦或雲端硬碟。</p>
      <button class="btn dark" data-act="bkExport">下載 Excel 備份</button>
      <p class="muted" style="font-size:13px;margin:10px 0 0">檔案裡有：訂單、訂單明細、商品（含價格與庫存）、店家設定。商品照片不在檔案裡。</p></section>
    <section class="card" style="padding:4px 20px 18px">
      <h2 style="font-size:18px;margin-bottom:4px">從備份還原</h2>
      <p class="muted" style="font-size:14px;margin:0 0 12px">選一個之前下載的備份檔。還原前會先自動下載一份「現在的資料」，萬一還原錯了還能再救回來。還原時不會寄新訂單通知信，也不會重新扣庫存。</p>
      <label class="btn" style="display:inline-flex;align-items:center;cursor:pointer">選擇備份檔（.xlsx）<input type="file" id="bkFile" accept=".xlsx" hidden></label>
      <div id="bkPick" style="margin-top:12px"></div></section>
    <section class="card" style="padding:4px 20px 18px" id="gsBox">
      <h2 style="font-size:18px;margin-bottom:4px">每天自動備份到 Google 試算表</h2>
      <p class="muted" style="font-size:14px;margin:0 0 12px">設定一次之後，每天凌晨會自動把訂單、商品、設定和顧客名單抄到店家的 Google 試算表，並在雲端硬碟「福運稻每日備份」資料夾留 30 天的每日副本。要救資料時，把試算表下載成 Excel，再用上面的「從備份還原」。</p>
      <div id="gsInfo" class="muted" style="font-size:14px">讀取中…</div></section>`;
  }
  let gsCode = '';
  async function loadGs() {
    const box = document.getElementById('gsInfo'); if (!box) return;
    const { data, error } = await sb.from('backup_config').select('token,last_export_at').eq('id', 1).maybeSingle();
    if (error || !data) { box.innerHTML = '<div class="err">請先在 Supabase 重新執行最新的 setup-all.sql，才能設定 Google 試算表備份。</div>'; return; }
    try {
      const r = await fetch('../tools/google-sheet-backup.gs', { cache: 'no-store' });
      if (!r.ok) throw new Error();
      gsCode = (await r.text()).replace('__URL__', window.FY_CONFIG.SUPABASE_URL).replace('__KEY__', window.FY_CONFIG.SUPABASE_ANON_KEY).replace('__TOKEN__', data.token);
    } catch (e) { box.innerHTML = '<div class="err">程式範本讀取失敗，請重新整理頁面再試一次。</div>'; return; }
    box.innerHTML = `<div style="margin-bottom:10px">上次自動備份：<b>${data.last_export_at ? new Date(data.last_export_at).toLocaleString('zh-TW') : '還沒有'}</b></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn dark" data-act="gsCopy">複製試算表程式</button><button class="btn" data-act="gsNewToken">重新產生備份金鑰</button></div>
      <p style="font-size:13px;margin:10px 0 0">程式裡有一把「只能讀備份資料」的金鑰，不能改官網任何東西。試算表請不要分享給不需要的人（裡面有顧客資料）。如果懷疑金鑰外流，按「重新產生備份金鑰」，再把新的程式貼到試算表一次。</p>`;
  }
  async function gsCopy() {
    try { await navigator.clipboard.writeText(gsCode); toast('已複製，請到試算表的 Apps Script 貼上'); }
    catch (e) { modalBox.innerHTML = `<div class="row" style="align-items:center"><h2 style="margin:0">試算表程式</h2><button class="btn" data-act="closeModal">關閉</button></div><p class="muted" style="font-size:14px">請全選下面的文字並複製。</p><textarea class="in" rows="16" style="width:100%;font-family:monospace;font-size:12px" readonly>${esc(gsCode)}</textarea>`; modal.classList.add('open'); }
  }
  async function gsNewToken() {
    if (!confirm('確定要重新產生備份金鑰嗎？\n舊的金鑰會立刻失效，要把新的程式重新貼到試算表一次，否則每天的自動備份會停止。')) return;
    const { error } = await sb.rpc('backup_new_token');
    if (error) return toast(errMsg(error));
    toast('已產生新金鑰，請按「複製試算表程式」並重新貼到試算表'); loadGs();
  }
  let bkData = null;
  async function bkExport() {
    try { toast('正在準備備份檔…'); const d = await downloadBackup('福運稻備份'); toast(`已下載：${d.orders.length} 筆訂單、${d.products.length} 個商品`); }
    catch (e) { toast(errMsg(e)); }
  }
  async function bkRead(file) {
    const box = document.getElementById('bkPick'); bkData = null;
    if (!file) return;
    try {
      const X = await loadXlsx();
      const wb = X.read(await file.arrayBuffer());
      const miss = BK_SHEETS.filter(([, n]) => !wb.Sheets[n]).map(([, n]) => n);
      if (miss.length) throw new Error(`這個檔案不是福運稻的備份檔（缺少分頁：${miss.join('、')}）`);
      bkData = {};
      for (const [t, n] of BK_SHEETS) bkData[t] = X.utils.sheet_to_json(wb.Sheets[n], { defval: '' }).filter((r) => r.id !== '' && r.id != null);
      box.innerHTML = `<div class="card" style="padding:14px 16px;background:#F6F0E4">
        <b>${esc(file.name)}</b><div class="muted" style="font-size:14px;margin-top:4px">裡面有 ${bkData.orders.length} 筆訂單、${bkData.order_items.length} 筆訂單明細、${bkData.products.length} 個商品。</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin:14px 0">
          <label style="display:flex;gap:8px;align-items:flex-start"><input type="radio" name="bkMode" value="add" checked style="margin-top:4px"><span><b>只補回不見的資料（建議）</b><br><span class="muted" style="font-size:13px">現在的訂單、價格、庫存都不動，只把被刪掉的訂單或商品加回來。</span></span></label>
          <label style="display:flex;gap:8px;align-items:flex-start"><input type="radio" name="bkMode" value="over" style="margin-top:4px"><span><b>以備份檔為準覆蓋</b><br><span class="muted" style="font-size:13px">檔案裡有的訂單、商品、店家設定，全部改回備份當時的樣子（包含庫存和訂單狀態）。備份之後才新增的訂單會保留。</span></span></label>
        </div>
        <button class="btn dark" data-act="bkRestore">開始還原</button></div>`;
    } catch (e) { box.innerHTML = `<div class="err">${esc(errMsg(e))}</div>`; }
  }
  async function bkRestore() {
    if (!bkData) return;
    const over = document.querySelector('input[name="bkMode"]:checked').value === 'over';
    if (!confirm(over ? '確定要以備份檔為準覆蓋嗎？\n訂單狀態、商品價格、庫存、店家設定都會改回備份當時的樣子。\n（會先自動下載一份現在的資料）' : '確定要把不見的資料補回來嗎？\n（會先自動下載一份現在的資料）')) return;
    const btn = document.querySelector('[data-act="bkRestore"]'); btn.disabled = true; btn.textContent = '還原中…';
    try {
      await downloadBackup('還原前自動備份');
      const { data, error } = await sb.rpc('restore_backup', { p_data: bkData, p_overwrite: over });
      if (error) throw error;
      const L = { orders: '訂單', order_items: '訂單明細', products: '商品', settings: '店家設定' };
      const lines = Object.keys(L).filter((k) => data[k]).map((k) => {
        const r = data[k], parts = [];
        if (r.added) parts.push(`補回 ${r.added}`); if (r.updated) parts.push(`覆蓋 ${r.updated}`);
        if (r.skipped) parts.push(`${over ? '略過' : '已存在'} ${r.skipped}`);
        return `<li>${L[k]}：${parts.join('、') || '沒有變動'}${r.errors && r.errors.length ? `<div class="muted" style="font-size:13px">有問題的資料：${r.errors.map(esc).join('；')}</div>` : ''}</li>`;
      });
      await loadAll(); render();
      document.getElementById('bkPick').innerHTML = `<div class="card" style="padding:14px 16px;background:#EEF4E6"><b>還原完成</b><ul style="margin:8px 0 0;padding-left:20px;line-height:1.8">${lines.join('')}</ul></div>`;
      toast('還原完成');
    } catch (e) {
      btn.disabled = false; btn.textContent = '開始還原';
      toast(/Could not find the function|restore_backup/.test(errMsg(e)) ? '請先在 Supabase 重新執行最新的 setup-all.sql，才能還原' : errMsg(e));
    }
  }
  async function saveNews() {
    const on = document.querySelector('[data-nsw]').classList.contains('on');
    const items = document.getElementById('newsItems').value.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
    const { error } = await sb.from('settings').update({ news_on: on, news_items: items, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) return toast(errMsg(error));
    toast(on ? (items ? '已儲存：首頁會顯示跑馬燈' : '已儲存，但還沒有消息，所以首頁不會顯示') : '已儲存：首頁不顯示跑馬燈'); await loadAll(); render();
  }
  async function newGift() {
    const { error } = await sb.from('products').insert({ name: '新年禮盒', spec: '', category: GIFT, price: 0, stock: 0, active: false, sort: 0 });
    if (error) return toast(errMsg(error));
    toast('已新增一個禮盒（預設未上架），填好後按儲存'); await loadAll(); render();
  }
  async function saveGiftCfg() {
    const on = document.querySelector('[data-gsw]').classList.contains('on');
    const d = { giftbox_on: on, giftbox_title: document.getElementById('gTitle').value.trim() || '新年禮盒', giftbox_desc: document.getElementById('gDesc').value.trim(), updated_at: new Date().toISOString() };
    const { error } = await sb.from('settings').update(d).eq('id', 1);
    if (error) return toast(errMsg(error));
    toast(on ? '已儲存：首頁會顯示禮盒區塊' : '已儲存：首頁不顯示禮盒區塊'); await loadAll(); render();
  }
  async function deleteGift(id) {
    const p = st.products.find((x) => String(x.id) === String(id)); if (!p) return;
    if (!confirm(`確定要刪除「${p.name}」？已經成立的訂單不受影響。`)) return;
    const { error } = await sb.from('products').delete().eq('id', id);
    if (error) return toast(errMsg(error));
    toast('已刪除'); await loadAll(); render();
  }
  // 上傳前先縮成最長 1200px 的 JPEG，省流量也讓網頁載入快
  function shrink(file) {
    return new Promise((ok, no) => {
      const img = new Image(); img.onload = () => {
        const k = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => (b ? ok(b) : no(new Error('圖片處理失敗'))), 'image/jpeg', 0.85); URL.revokeObjectURL(img.src);
      }; img.onerror = () => no(new Error('讀不到這張圖片')); img.src = URL.createObjectURL(file);
    });
  }
  async function uploadImage(id, file) {
    if (!file) return;
    try {
      toast('照片上傳中…');
      const blob = await shrink(file), path = `products/${id}-${Date.now()}.jpg`;
      const up = await sb.storage.from('product-images').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (up.error) throw up.error;
      const url = sb.storage.from('product-images').getPublicUrl(path).data.publicUrl;
      const { error } = await sb.from('products').update({ image_url: url }).eq('id', id);
      if (error) throw error;
      toast('照片已更新'); await loadAll(); render();
    } catch (e) { toast('上傳失敗：' + errMsg(e)); }
  }

  // ---------- 顧客 ----------
  function customers() {
    const m = new Map();
    for (const o of st.orders) {
      const c = m.get(o.phone) || { phone: o.phone, name: o.customer_name, orders: 0, spent: 0, last: o.created_at, first: o.created_at, items: {}, sources: new Set(), list: [] };
      c.list.push(o); c.sources.add(o.source);
      if (counted(o)) { c.orders++; c.spent += o.total; o.order_items.forEach((i) => { c.items[i.name] = (c.items[i.name] || 0) + i.qty; }); }
      if (o.created_at > c.last) { c.last = o.created_at; c.name = o.customer_name; }
      if (o.created_at < c.first) c.first = o.created_at;
      m.set(o.phone, c);
    }
    const now = Date.now();
    return [...m.values()].map((c) => {
      const days = (now - new Date(c.last)) / 864e5;
      c.tag = c.spent >= 3000 || c.orders >= 5 ? 'VIP' : days > 120 ? '沉睡客' : c.orders >= 2 ? '回購客' : '新客';
      c.fav = Object.entries(c.items).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]).join('、') || '—';
      return c;
    }).sort((a, b) => b.spent - a.spent);
  }
  const TAG = { VIP: ['#FCE1CC', '#8A3A00'], '回購客': ['#E4EEDC', '#2F4A1E'], '新客': ['#E3ECF6', '#1F4572'], '沉睡客': ['#ECE8E1', '#5E564A'] };
  function pageCustomers() {
    const all = customers(), list = all.filter((c) => st.ctab === 'all' || c.tag === st.ctab);
    const c = all.find((x) => x.phone === st.csel) || list[0];
    return `<div class="head"><div><h1 class="serif">顧客名單</h1><p class="sub">依訂單自動整理（同一支手機算同一位顧客）。VIP：累積 NT$3,000 或 5 筆以上；沉睡客：超過 4 個月沒買。</p></div></div>
    <div style="display:flex;flex-wrap:wrap;gap:8px">${[['all', '全部'], ['VIP', 'VIP'], ['回購客', '回購客'], ['新客', '新客'], ['沉睡客', '沉睡客']].map(([k, l]) => `<button class="pill${st.ctab === k ? ' on' : ''}" data-ctab="${k}">${l} ${k === 'all' ? all.length : all.filter((x) => x.tag === k).length}</button>`).join('')}</div>
    <div class="split"><section class="card grow scroll"><table><thead><tr><th style="padding-left:14px">顧客</th><th>標籤</th><th class="r">訂單數</th><th class="r">累積消費</th><th>最近購買</th></tr></thead><tbody>
    ${list.map((x) => `<tr class="${c && x.phone === c.phone ? 'sel' : ''}"><td style="padding-left:14px"><button class="link" data-csel="${esc(x.phone)}">${esc(x.name)}</button><div class="muted" style="font-size:12px">${esc(x.phone)}</div></td>
      <td><span class="chip" style="background:${TAG[x.tag][0]};color:${TAG[x.tag][1]}">${x.tag}</span></td><td class="r">${x.orders}</td><td class="r">${money(x.spent)}</td><td>${new Date(x.last).toLocaleDateString('zh-TW')}</td></tr>`).join('')}
    </tbody></table>${list.length ? '' : '<p class="muted" style="padding:28px;text-align:center;margin:0">還沒有顧客資料</p>'}</section>
    <section class="card side">${c ? `<h2 style="margin:0;font-size:20px">${esc(c.name)}</h2><div class="muted"><a href="tel:${esc(c.phone)}">${esc(c.phone)}</a></div>
      <div class="grid2"><div style="background:#F6F0E4;border-radius:8px;padding:10px"><div class="muted" style="font-size:13px">累積消費</div><b style="font-size:18px">${money(c.spent)}</b></div><div style="background:#F6F0E4;border-radius:8px;padding:10px"><div class="muted" style="font-size:13px">訂單數</div><b style="font-size:18px">${c.orders} 筆</b></div></div>
      <div><b>常買：</b>${esc(c.fav)}</div><div><b>來源：</b>${[...c.sources].map((s) => SOURCE[s]).join('、')}</div><div><b>第一次購買：</b>${new Date(c.first).toLocaleDateString('zh-TW')}</div>
      <div class="sep"><b>歷史訂單</b>${c.list.map((o) => `<div class="row" style="font-size:14px"><button class="link" data-goorder="${o.id}">${esc(o.order_no)}</button><span>${money(o.total)} ${badge(o.status)}</span></div>`).join('')}</div>` : '<p class="muted">點左邊的顧客看詳細資料</p>'}</section></div>`;
  }

  // ---------- 報表 ----------
  function pageReports() {
    const R = { '7d': [7, 'day', '近 7 天每日營業額'], '30d': [30, 'day', '近 30 天每日營業額'], '12m': [12, 'month', '近 12 個月每月營業額'] }[st.range];
    const now = new Date(), buckets = [];
    for (let i = R[0] - 1; i >= 0; i--) {
      const d = R[1] === 'day' ? new Date(now.getFullYear(), now.getMonth(), now.getDate() - i) : new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({ key: R[1] === 'day' ? d.toDateString() : `${d.getFullYear()}-${d.getMonth()}`, label: R[1] === 'day' ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getMonth() + 1}月`, v: 0, start: d });
    }
    const start = buckets[0].start;
    const os = st.orders.filter((o) => counted(o) && new Date(o.created_at) >= start);
    os.forEach((o) => { const d = new Date(o.created_at); const k = R[1] === 'day' ? d.toDateString() : `${d.getFullYear()}-${d.getMonth()}`; const b = buckets.find((x) => x.key === k); if (b) b.v += o.total; });
    const tot = os.reduce((a, o) => a + o.total, 0), mx = Math.max(1, ...buckets.map((b) => b.v));
    const phones = {}; st.orders.filter(counted).forEach((o) => { phones[o.phone] = (phones[o.phone] || 0) + 1; });
    const buyers = new Set(os.map((o) => o.phone)), repeat = [...buyers].filter((p) => phones[p] >= 2).length;
    const prod = {}; os.forEach((o) => o.order_items.forEach((i) => { prod[i.name] = (prod[i.name] || 0) + i.qty; }));
    const top = Object.entries(prod).sort((a, b) => b[1] - a[1]).slice(0, 6), topMax = top[0] ? top[0][1] : 1;
    const src = {}; os.forEach((o) => { src[o.source] = (src[o.source] || 0) + o.total; });
    const every = buckets.length > 14 ? Math.ceil(buckets.length / 10) : 1;
    return `<div class="head"><div><h1 class="serif">銷售報表</h1><p class="sub">只計算未取消的訂單（含待付款）。</p></div>
      <div style="display:flex;gap:6px">${[['7d', '7 天'], ['30d', '30 天'], ['12m', '12 個月']].map(([k, l]) => `<button class="pill${st.range === k ? ' on' : ''}" data-range="${k}">${l}</button>`).join('')}</div></div>
    <div class="stats"><div class="card stat"><div class="l">營業額</div><div class="v">${money(tot)}</div></div>
      <div class="card stat"><div class="l">訂單數</div><div class="v">${os.length}</div></div>
      <div class="card stat"><div class="l">平均客單價</div><div class="v">${money(os.length ? Math.round(tot / os.length) : 0)}</div></div>
      <div class="card stat"><div class="l">回購顧客比例</div><div class="v">${buyers.size ? Math.round(repeat / buyers.size * 100) : 0}%</div></div></div>
    <div class="split"><section class="card grow" style="padding:20px"><h2 style="margin:0 0 4px;font-size:18px">${R[2]}</h2><p class="muted" style="margin:0 0 16px;font-size:13px">單位：新台幣</p>
      <div class="bars" role="img" aria-label="${R[2]}">${buckets.map((b, i) => `<div class="bar" title="${b.label} ${money(b.v)}">${b.v && (buckets.length <= 14 || b.v === mx) ? `<span>${b.v >= 10000 ? (b.v / 10000).toFixed(1) + '萬' : b.v.toLocaleString()}</span>` : ''}<div style="height:${Math.round(b.v / mx * 170)}px;${i === buckets.length - 1 ? 'background:#E38A2C' : ''}"></div></div>`).join('')}</div>
      <div class="labels">${buckets.map((b, i) => `<span>${i % every === 0 ? b.label : ''}</span>`).join('')}</div></section>
    <section class="card side" style="position:static"><h2 style="margin:0;font-size:18px">熱賣商品</h2>
      ${top.length ? top.map(([n, q]) => `<div style="font-size:14px"><div class="row"><span>${esc(n)}</span><span class="muted">${q} 件</span></div><div style="height:10px;border-radius:999px;background:#F0E8D8"><div style="height:10px;border-radius:999px;background:#E38A2C;width:${Math.round(q / topMax * 100)}%"></div></div></div>`).join('') : '<p class="muted">這段期間還沒有銷售</p>'}
      <h2 style="margin:8px 0 0;font-size:18px">銷售通路</h2>
      ${Object.keys(SOURCE).map((k) => `<div class="row sep" style="font-size:14px;padding-top:8px"><span>${SOURCE[k]}</span><b>${money(src[k] || 0)}${tot ? `（${Math.round((src[k] || 0) / tot * 100)}%）` : ''}</b></div>`).join('')}
    </section></div>`;
  }

  // ---------- 設定 ----------
  function pageSettings() {
    const s = st.settings;
    const sw = (k, label, desc) => `<div class="row sep" style="align-items:center;padding:12px 0"><div><b>${label}</b><div class="muted" style="font-size:13px">${desc}</div></div><button type="button" class="sw${s[k] ? ' on' : ''}" aria-pressed="${!!s[k]}" aria-label="${label}" data-sw="${k}"><span></span></button></div>`;
    const inp = (k, label, type = 'text') => `<label class="f">${label}<input class="in" name="${k}" type="${type}" value="${esc(s[k])}"></label>`;
    return `<div><h1 class="serif">運送與金流設定</h1><p class="sub">改完按最下面的「儲存設定」，前台結帳頁就會跟著改。</p></div>
    <form id="sf" style="display:flex;flex-direction:column;gap:18px;max-width:900px">
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">運送方式</h2>
        ${sw('enable_711', '7-11 取貨', '顧客填門市名稱，你到 7-11 寄件')}${sw('enable_home', '宅配到府', '顧客填地址')}${sw('enable_pickup', '到福運稻實體店自取', '顯示下面的自取地址')}
        <div class="grid2" style="margin-top:10px">${inp('fee_711', '7-11 運費', 'number')}${inp('fee_home', '宅配運費', 'number')}${inp('fee_pickup', '實體店自取費用', 'number')}${inp('free_711_over', '超商滿額免運（0 = 不提供）', 'number')}${inp('free_shipping_over', '宅配滿額免運（0 = 不提供）', 'number')}${inp('kg_711', '超商限重（公斤）', 'number')}${inp('kg_home', '宅配限重（公斤）', 'number')}</div>
        <div class="grid2" style="margin-top:10px">${inp('pickup_address', '實體店地址（自取）')}${inp('ship_days', '出貨時間說明')}</div></section>
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">付款方式</h2>
        ${sw('enable_transfer', '銀行轉帳', '顧客透過 LINE 向小編索取帳號，匯款後回報末五碼')}${sw('enable_cod', '貨到付款（宅配）', '黑貓宅急便代收貨款；只有選宅配時才會出現')}${sw('enable_cash', '現金', '取貨或自取時付現')}
        <div class="grid2" style="margin-top:10px">${inp('cod_fee', '貨到付款手續費（0 = 不另收）', 'number')}${inp('cash_label', '現金選項的名稱')}${inp('transfer_days', '幾天內要匯款', 'number')}</div>
        <p class="muted" style="font-size:13px;margin:10px 0 0">網站不會顯示匯款帳號，選轉帳的顧客會看到「LINE 聯絡小編」按鈕（使用下面的 LINE 帳號）。</p></section>
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">新訂單 Email 通知</h2>
        <p class="muted" style="font-size:13px;margin:0 0 6px">官網有新訂單時，系統會呼叫這個網址寄通知信。預設是 Supabase 的 notify-order 程式（用 Resend 寄）；也可以換成 Google Apps Script 網址改用 Gmail 寄。這個網址只有管理員看得到。</p>
        <label class="f">通知網址<input class="in" id="hookUrl" placeholder="https://htveggekcjyavebvsqov.supabase.co/functions/v1/notify-order" autocomplete="off"></label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button type="button" class="btn dark" data-act="saveHook">儲存通知網址</button><button type="button" class="btn" data-act="testHook">寄一封測試信</button></div>
        <p class="muted" id="hookMsg" style="font-size:13px;margin:8px 0 0"></p></section>
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">後台管理員（Google 登入）</h2>
        <p class="muted" style="font-size:13px;margin:0 0 6px">名單內的 Gmail 可以用「Google 帳號登入」進後台；不在名單上的人無法登入。移除後該帳號立刻失去權限。</p>
        <div id="admList" style="display:flex;flex-direction:column;gap:6px"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input class="in" id="admEmail" type="email" placeholder="例：someone@gmail.com" style="flex:1 1 220px;width:auto" autocomplete="off"><button type="button" class="btn dark" data-act="addAdmin">加入名單</button></div>
        <p class="muted" id="admMsg" style="font-size:13px;margin:8px 0 0"></p></section>
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">綠界 7-11 選門市</h2>
        <p class="muted" style="font-size:13px;margin:0 0 6px">填了綠界特店編號，結帳選 7-11 時就會改成用官方地圖選門市、自動帶出店名與地址；留空則讓顧客自己輸入門市。</p>
        ${sw('ecpay_stage', '測試模式', '開著時使用綠界測試環境（地圖上是測試門市）；正式上線請關掉')}
        <div class="grid2" style="margin-top:10px">${inp('ecpay_merchant_id', '綠界特店編號（MerchantID）')}<label class="f">物流類型<select class="in" name="ecpay_subtype">${[['UNIMARTC2C', '7-11 店到店（C2C）'], ['UNIMART', '7-11 大宗寄倉（B2C）']].map(([v, t]) => `<option value="${v}"${s.ecpay_subtype === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label></div></section>
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">LINE 圖文選單連結官網（LIFF）</h2>
        <p class="muted" style="font-size:13px;margin:0 0 6px">填了 LIFF ID 後，客人從 LINE 圖文選單點進官網下單，訂單會記下他的 LINE 名稱。圖文選單的連結請設成 https://liff.line.me/你的LIFF ID</p>
        <div class="grid2">${inp('liff_id', 'LIFF ID（例：2001234567-AbCdEfGh）')}</div></section>
      <section class="card" style="padding:4px 20px 16px"><h2 style="font-size:18px">聯絡資訊（顯示在網站下方）</h2>
        <div class="grid2" style="grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">${inp('line_id', 'LINE 官方帳號 ID')}${inp('phone', '電話')}${inp('email', 'Email', 'email')}</div>
        <p class="muted" style="font-size:13px;margin:8px 0 0">LINE ID 要含 @，例如 @348dlbqj；網站上的 LINE 按鈕會自動用這個 ID 產生加好友連結。</p></section>
      <div class="err" id="sErr" hidden></div>
      <button class="btn dark" type="submit" style="align-self:flex-start;min-height:48px;padding:0 28px">儲存設定</button>
    </form>`;
  }
  // ---- 新訂單 Email 通知（notify_config，只有管理員可讀寫）----
  const hookOk = (u) => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || /^https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/[\w-]+$/.test(u);
  async function loadHook() {
    const el = document.getElementById('hookUrl'), msg = document.getElementById('hookMsg'); if (!el) return;
    const { data, error } = await sb.from('notify_config').select('email_hook_url').eq('id', 1).maybeSingle();
    if (error) { msg.textContent = '還沒建立通知設定：請先在 Supabase 執行 supabase/notify-email.sql'; return; }
    el.value = (data && data.email_hook_url) || '';
    msg.textContent = el.value ? '已設定，官網新訂單會寄通知信。' : '尚未設定。';
  }
  async function saveHook() {
    const el = document.getElementById('hookUrl'), msg = document.getElementById('hookMsg');
    const u = el.value.trim();
    if (u && !hookOk(u)) { msg.textContent = '網址格式不對：應該是 Supabase 的 …/functions/v1/notify-order，或 Google Apps Script 的 …/exec'; return; }
    const { error } = await sb.from('notify_config').update({ email_hook_url: u, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) { msg.textContent = errMsg(error); return; }
    msg.textContent = u ? '已儲存，官網新訂單會寄通知信。' : '已清除，不會寄通知信。'; toast('已儲存通知網址');
  }
  async function testHook() {
    const u = document.getElementById('hookUrl').value.trim(), msg = document.getElementById('hookMsg');
    if (!hookOk(u)) { msg.textContent = '請先填上正確的通知網址'; return; }
    if (/supabase\.co/.test(u)) { msg.textContent = 'Resend 版本請直接在官網下一張測試單（選實體店自取、現金），1 分鐘內會收到信。'; return; }
    const sample = { order_no: 'TEST' + Date.now().toString().slice(-6), customer_name: '測試顧客', phone: '0912345678', ship_method: '711', ship_detail: '7-11 東引門市（店號 188957）', payment_method: 'transfer', note: '這是後台寄出的測試信', items: [{ name: '白米', spec: '一斤', price: 80, qty: 2 }], shipping_fee: 65, total: 225, created_at: new Date().toISOString() };
    try { await fetch(u, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(sample) }); msg.textContent = '已送出測試，請到信箱看看（1 分鐘內，也看一下垃圾郵件）。'; }
    catch (e) { msg.textContent = '送出失敗：' + errMsg(e); }
  }
  async function saveSettings(f) {
    const d = {};
    [...f.elements].forEach((i) => { if (i.name) d[i.name] = i.type === 'number' ? parseInt(i.value, 10) || 0 : i.value.trim(); });
    f.querySelectorAll('[data-sw]').forEach((b) => { d[b.dataset.sw] = b.classList.contains('on'); });
    Object.keys(d).forEach((k) => { if (!(k in st.settings)) delete d[k]; });  // 資料庫還沒有的欄位先不送（例如還沒跑新的 SQL）
    d.updated_at = new Date().toISOString();
    const { error } = await sb.from('settings').update(d).eq('id', 1);
    if (error) { const e = document.getElementById('sErr'); e.textContent = errMsg(error); e.hidden = false; return; }
    toast('設定已儲存'); await loadAll(); render();
  }

  // ---------- 修改密碼 ----------
  function pwdModal() {
    modalBox.innerHTML = `<div class="row" style="align-items:center"><h2 style="margin:0">修改密碼</h2><button class="btn" data-act="closeModal">關閉</button></div>
    <p class="muted" style="margin:0">帳號：${esc(st.user.email)}</p>
    <form id="pf" style="display:flex;flex-direction:column;gap:12px;max-width:360px">
      <label class="f">新密碼（至少 8 個字）<input class="in" name="p1" type="password" autocomplete="new-password" minlength="8" required></label>
      <label class="f">再輸入一次新密碼<input class="in" name="p2" type="password" autocomplete="new-password" minlength="8" required></label>
      <div class="err" id="pErr" hidden></div>
      <button class="btn dark" type="submit">更新密碼</button></form>`;
    modal.classList.add('open');
    const f = document.getElementById('pf'), err = document.getElementById('pErr');
    f.elements.p1.focus();
    f.onsubmit = async (e) => {
      e.preventDefault(); err.hidden = true;
      const p1 = f.elements.p1.value, p2 = f.elements.p2.value;
      const msg = p1.length < 8 ? '密碼至少要 8 個字' : p1 !== p2 ? '兩次輸入的密碼不一樣' : '';
      if (msg) { err.textContent = msg; err.hidden = false; return; }
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      const { error } = await sb.auth.updateUser({ password: p1 });
      btn.disabled = false;
      if (error) {
        err.textContent = /different from the old/i.test(error.message) ? '新密碼不能和舊密碼一樣' : /reauthentication|recent/i.test(error.message) ? '為了安全，請先登出再登入一次，然後馬上修改密碼' : errMsg(error);
        err.hidden = false; return;
      }
      modal.classList.remove('open'); toast('密碼已更新，下次請用新密碼登入');
    };
  }

  // ---------- 事件 ----------
  // ---- 後台管理員名單（admin_emails）----
  async function loadAdmins() {
    const box = document.getElementById('admList'), msg = document.getElementById('admMsg'); if (!box) return;
    const { data, error } = await sb.from('admin_emails').select('email').order('created_at');
    if (error) { box.innerHTML = ''; msg.textContent = '還沒建立管理員名單：請先在 Supabase 執行 supabase/update-google-login.sql'; return; }
    const me = (st.user.email || '').toLowerCase();
    box.innerHTML = data.map((r) => `<div class="row" style="align-items:center;padding:8px 12px;background:#F7F3EA;border-radius:8px"><span>${esc(r.email)}${r.email === me ? ' <span class="chip" style="background:#E7F8EE;color:#0B5A2E">你</span>' : ''}</span>
      <button type="button" class="btn" data-deladm="${esc(r.email)}" ${data.length < 2 ? 'disabled title="至少要保留一個管理員"' : ''}>移除</button></div>`).join('');
    msg.textContent = `共 ${data.length} 個管理員`;
  }
  async function addAdmin() {
    const el = document.getElementById('admEmail'), msg = document.getElementById('admMsg');
    const e = el.value.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { msg.textContent = '請輸入正確的 Email'; return; }
    const { error } = await sb.from('admin_emails').insert({ email: e });
    if (error) { msg.textContent = /duplicate/i.test(error.message) ? '這個 Email 已經在名單上了' : errMsg(error); return; }
    el.value = ''; toast('已加入，對方現在可以用 Google 登入後台'); loadAdmins();
  }
  async function delAdmin(e) {
    const me = (st.user.email || '').toLowerCase();
    if (!confirm(e === me ? `要把你自己（${e}）移出名單嗎？移除後你會馬上無法使用後台。` : `確定要移除 ${e}？對方將無法再進入後台。`)) return;
    const { error } = await sb.from('admin_emails').delete().eq('email', e);
    if (error) return toast(errMsg(error));
    toast('已移除'); if (e === me) return logout(); loadAdmins();
  }
  // ---------- 預覽（iframe 載入官網樣式，和正式網站長得一樣） ----------
  const SITE = new URL('../', location.href).href;
  function previewDoc(body, script) {
    return `<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><base href="${SITE}">
      <link href="https://fonts.googleapis.com/css2?family=LXGW+WenKai+TC:wght@400;700&family=Noto+Sans+TC:wght@400;500;700&family=Noto+Serif+TC:wght@500;700;900&display=swap" rel="stylesheet">
      <link rel="stylesheet" href="assets/css/site.css"><style>body{margin:0}a,button{pointer-events:none}</style></head><body>${body}${script ? `<script>${script}<\/script>` : ''}</body></html>`;
  }
  const debounce = (fn, ms) => { let t; return () => { clearTimeout(t); t = setTimeout(fn, ms); }; };
  function newsPreview() {
    const fr = document.getElementById('newsPrev'); if (!fr) return;
    const items = document.getElementById('newsItems').value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!items.length) { fr.srcdoc = previewDoc('<p style="padding:20px;margin:0;color:#8A8170;font-size:14px">還沒有消息，跑馬燈不會顯示。</p>'); return; }
    const one = items.map((x) => `<span>${esc(x)}</span><i aria-hidden="true">✦</i>`).join('');
    fr.srcdoc = previewDoc(`<div class="news-bar"><div class="news-label"><span class="dot"></span>最新消息<span class="en">NEWS</span></div><div class="news-track"><div class="news-move" id="m"><span>${one}</span></div></div></div>`,
      `const m=document.getElementById('m'),one=m.innerHTML;const go=()=>{const w=m.firstElementChild.offsetWidth||1,need=m.parentElement.offsetWidth||1,r=Math.min(20,Math.max(1,Math.ceil(need/w)));const g=m.firstElementChild.innerHTML.repeat(r);m.innerHTML='<span>'+g+'</span><span>'+g+'</span>';m.style.setProperty('--dur',Math.max(15,Math.round(w*r/60))+'s')};document.fonts.ready.then(go);`);
  }
  function giftPreview() {
    const fr = document.getElementById('giftPrev'); if (!fr) return;
    const rows = [...document.querySelectorAll('.gift-row')].map((r) => {
      const v = (k) => { const el = r.querySelector(`[data-k="${k}"]`); return el ? (el.type === 'checkbox' ? el.checked : el.value) : ''; };
      return { name: v('name'), spec: v('spec'), price: Number(v('price')) || 0, stock: Number(v('stock')) || 0, description: v('description'), image_url: v('image_url'), active: v('active') };
    }).filter((p) => p.active);
    const card = (p) => `<article class="prod"><div class="pic">${p.image_url ? `<img src="${esc(p.image_url)}" alt="">` : `<span class="ph">${esc((p.name || '禮').slice(0, 1))}</span>`}</div>
      <div class="body"><h3 class="serif">${esc(p.name)}</h3><p class="spec">${esc(p.spec)}</p>${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
      <div class="foot">${p.price > 0 ? `<span class="price">${money(p.price)}</span>` : '<span class="price ask">價格請洽 LINE</span>'}${p.price > 0 && p.stock > 0 ? '<button class="add">加入購物車</button>' : p.price > 0 ? '<span class="soldout">暫時售完</span>' : ''}</div></div></article>`;
    const on = document.querySelector('[data-gsw]').classList.contains('on');
    const note = !on ? '開關目前是關的，官網不會顯示這個區塊（下面是打開後的樣子）。' : !rows.length ? '目前沒有勾「上架」的禮盒，官網不會顯示這個區塊。' : '';
    fr.srcdoc = previewDoc(`${note ? `<p style="margin:0;padding:10px 16px;background:#FFF1C9;color:#6B4A00;font-size:13px">${esc(note)}</p>` : ''}
      <section class="section gift" style="padding:40px 0"><div class="wrap"><p class="eyebrow">GIFT BOX · 禮盒專區</p><h2 class="h2 serif">${esc(document.getElementById('gTitle').value || '新年禮盒')}</h2>
      <p class="gift-desc">${esc(document.getElementById('gDesc').value)}</p><div class="grid">${rows.map(card).join('')}</div></div></section>`);
    fr.onload = () => { try { fr.style.height = Math.min(1400, fr.contentDocument.documentElement.scrollHeight + 4) + 'px'; } catch (e) { /* ignore */ } };
  }
  function bindPage() {
    const ni = document.getElementById('newsItems'); if (ni) { ni.oninput = debounce(newsPreview, 300); newsPreview(); }
    if (document.getElementById('giftPrev')) { const m = document.getElementById('main'), up = debounce(giftPreview, 300); m.oninput = up; m.onchange = up; m.onclick = (e) => { if (e.target.closest('[data-gsw]')) setTimeout(giftPreview, 0); }; giftPreview(); }
    const q = document.getElementById('q');
    if (q) q.oninput = () => { st.q = q.value; const pos = q.selectionStart; render(); const nq = document.getElementById('q'); nq.focus(); nq.setSelectionRange(pos, pos); };
    const src = document.getElementById('src'); if (src) src.onchange = () => { st.src = src.value; render(); };
    const sf = document.getElementById('sf'); if (sf) { sf.onsubmit = (e) => { e.preventDefault(); saveSettings(sf); }; loadHook(); loadAdmins();
      const ae = document.getElementById('admEmail'); if (ae) ae.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); addAdmin(); } }; }
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.page) { st.page = d.page; render(); window.scrollTo(0, 0); }
    else if (d.tab) { st.tab = d.tab; render(); }
    else if (d.sel) { st.sel = d.sel; render(); }
    else if (d.st) setStatus(d.st);
    else if (d.ctab) { st.ctab = d.ctab; render(); }
    else if (d.csel) { st.csel = d.csel; render(); }
    else if (d.goorder) { st.page = 'orders'; st.tab = 'all'; st.q = ''; st.src = 'all'; st.sel = d.goorder; render(); }
    else if (d.range) { st.range = d.range; render(); }
    else if (d.saveprod) saveProduct(d.saveprod);
    else if (d.delgift) deleteGift(d.delgift);
    else if (d.deladm) delAdmin(d.deladm);
    else if (d.clearimg) clearImage(d.clearimg);
    else if (d.gsw || d.nsw) { b.classList.toggle('on'); b.setAttribute('aria-pressed', String(b.classList.contains('on'))); }
    else if (d.sw) { b.classList.toggle('on'); b.setAttribute('aria-pressed', String(b.classList.contains('on'))); }
    else if (d.act) ({
      logout, pwd: pwdModal, refresh, saveHook, testHook, newGift, saveGiftCfg, saveNews, addAdmin, bkExport, bkRestore, gsCopy, gsNewToken, csv: exportCsv, newOrder: newOrderModal, saveOrder, newProduct,
      print: () => window.print(), closeModal: () => modal.classList.remove('open')
    }[d.act] || (() => {}))();
  });
  document.addEventListener('change', (e) => { const i = e.target.closest('[data-upload]'); if (i) uploadImage(i.dataset.upload, i.files[0]); if (e.target.id === 'bkFile') bkRead(e.target.files[0]); });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });

  boot().catch((e) => loginView(errMsg(e)));
})();
