// 前台：商品列表、購物車、結帳
(function () {
  const { esc, money, toast, errMsg, fee, SHIP } = FY;
  const $ = (id) => document.getElementById(id);
  const KEY = 'fy_cart_v1';
  let settings = { ...FY.DEMO_SETTINGS };
  let products = [];
  let cat = '全部';
  let cart = {};
  try { cart = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { cart = {}; }

  const save = () => { localStorage.setItem(KEY, JSON.stringify(cart)); renderCart(); };
  const byId = (id) => products.find((p) => String(p.id) === String(id));
  const lines = () => Object.entries(cart).map(([id, qty]) => ({ p: byId(id), qty })).filter((l) => l.p && l.qty > 0);
  const subtotal = () => lines().reduce((a, l) => a + l.p.price * l.qty, 0);

  function lineLink() {
    const id = (settings.line_id || '').trim();
    if (!id || id.startsWith('[')) return '#contact';
    return 'https://line.me/R/ti/p/' + encodeURIComponent(id.startsWith('@') ? id : '@' + id);
  }

  const SERIES = [
    { code: 'A', cat: '米', title: '台灣優質米系列', en: 'RICE', lead: '一碗好飯，從一粒米開始。', desc: '來自自家稻田，提供不同加工方式的米品。' },
    { code: 'B', cat: '玄米茶', title: '玄米茶系列', en: 'BROWN RICE TEA', lead: '把米香，變成生活中的不同風味。', desc: '以自家糙米為基礎，結合不同茶葉與咖啡風味。' },
    { code: 'C', cat: '甘酒', title: '甘酒系列', en: 'AMAZAKE', lead: '用自家種植的糙米，研發不同風味的甘酒。', desc: '無酒精，用糙米與米麴發酵製成，富含葡萄糖、胺基酸、維生素 B 群與發酵產物。' },
    { code: 'D', cat: '清酒', title: '清酒系列', en: 'SAKE', lead: '從自己種的米，開發一瓶清酒。', desc: '使用自家種植的糙米作為釀造原料，不嗆、辛辣，順口甘甜，保留糙米最佳營養。', sake: true },
    { code: 'E', cat: '米食', title: '米食系列', en: 'RICE FOODS', lead: '一粒米，也能變成好吃的點心。', desc: '產品特色：不油炸、無添加。' }
  ];

  function renderShopInfo() {
    const tel = settings.phone.replace(/[^0-9+]/g, '');
    $('cPhone').innerHTML = tel ? `<a href="tel:${esc(tel)}">${esc(settings.phone)}</a>` : esc(settings.phone);
    $('cLine').innerHTML = `<a class="js-line" href="#contact">${esc(settings.line_id)}</a>`;
    $('cEmail').innerHTML = settings.email.includes('@') ? `<a href="mailto:${esc(settings.email)}">${esc(settings.email)}</a>` : esc(settings.email);
    $('cAddr').textContent = settings.pickup_address;
    if (settings.email.includes('@')) $('coopBtn').href = `mailto:${settings.email}?subject=${encodeURIComponent('福運稻 合作洽詢')}`;
    document.querySelectorAll('.js-line').forEach((a) => { a.href = lineLink(); if (a.href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; } });
  }

  function renderFilters() {
    const cats = [['全部', '全部'], ...SERIES.map((x) => [x.cat, x.title.replace('系列', '')])];
    $('filters').innerHTML = cats.map(([c, l]) => `<button class="chip${c === cat ? ' on' : ''}" data-cat="${esc(c)}" aria-pressed="${c === cat}">${esc(l)}</button>`).join('');
  }

  // 商品照片：後台有填圖片網址就用後台的，否則依商品名稱對應
  const PIMG = { '白米': 'white-rice', '糙米': 'brown-rice', '胚芽米': 'germ-rice', '玄米茶': 'genmaicha', '阿里山玄米紅茶': 'black-tea', '阿里山玄米烏龍茶': 'oolong', '阿里山玄米咖啡': 'coffee', '玄米甘酒': 'amazake', '香檬甘酒': 'shekwasha-amazake', '糙米餅': 'rice-cracker' };
  const imgOf = (p) => p.image_url || (PIMG[p.name] ? `assets/img/products/${PIMG[p.name]}.jpg` : '');
  function card(p) {
    const buy = p.price > 0 && p.stock > 0;
    return `<article class="prod">
        <div class="pic" data-view="${p.id}" role="button" tabindex="0" aria-label="看${esc(p.name)}的大圖與介紹">${imgOf(p) ? `<img src="${esc(imgOf(p))}" alt="${esc(p.name)} ${esc(p.spec)}" loading="lazy">` : `<span class="ph" aria-hidden="true">${esc(p.name.slice(0, 1))}</span>`}
        ${p.award ? '<span class="tag"><i aria-hidden="true">★</i>Great Taste 一星</span>' : ''}<span class="zoom" aria-hidden="true">看大圖</span></div>
        <div class="body">
          <h3 class="serif">${esc(p.name)}</h3>
          <p class="spec">${esc(p.spec)}</p>
          ${p.description ? `<p class="desc">${esc(p.description)}</p>` : ''}
          <div class="foot">${p.price > 0 ? `<span class="price">${money(p.price)}</span>` : '<span class="price ask">價格請洽 LINE</span>'}
          ${buy ? `<button class="add" data-add="${p.id}">加入購物車</button>` : p.price > 0 ? '<span class="soldout">暫時售完</span>' : ''}</div>
        </div>
      </article>`;
  }

  // ---- 禮盒專區：分類為「禮盒」的商品，後台開關打開才顯示在商品區上方 ----
  const GIFT = '禮盒';
  function renderGift() {
    const sec = $('gift'); if (!sec) return;
    const gifts = products.filter((p) => p.category === GIFT);
    const on = !!settings.giftbox_on && gifts.length > 0;
    sec.hidden = !on;
    document.querySelectorAll('.js-gift-nav').forEach((a) => { a.hidden = !on; });
    if (!on) return;
    $('giftTitle').textContent = settings.giftbox_title || '新年禮盒';
    $('giftDesc').textContent = settings.giftbox_desc || '';
    $('giftGrid').innerHTML = gifts.map(card).join('');
  }
  // ---- 跑馬燈最新消息：後台每行一則，開關打開才顯示 ----
  function renderNews() {
    const bar = $('newsBar'); if (!bar) return;
    const items = String(settings.news_items || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const on = !!settings.news_on && items.length > 0;
    bar.hidden = !on;
    if (!on) return;
    const one = items.map((x) => `<span>${esc(x)}</span><i aria-hidden="true">✦</i>`).join('');
    const move = $('newsMove');
    move.innerHTML = `<span>${one}</span>`;
    // 消息太少時先重複到比畫面寬，再整組放兩次，捲到一半時無縫接回開頭；重複的部分螢幕報讀略過
    const w = move.firstElementChild.offsetWidth || 1, need = move.parentElement.offsetWidth || 1;
    const reps = Math.min(20, Math.max(1, Math.ceil(need / w)));
    const group = one + `<span aria-hidden="true" style="display:contents">${one}</span>`.repeat(reps - 1);
    move.innerHTML = `<span>${group}</span><span aria-hidden="true">${group}</span>`;
    move.style.setProperty('--dur', Math.max(15, Math.round((w * reps) / 60)) + 's');  // 約每秒 60px
  }
  function renderGrid() {
    renderNews();
    renderGift();
    const known = SERIES.map((x) => x.cat);
    const extra = [...new Set(products.map((p) => p.category).filter((c) => !known.includes(c) && c !== GIFT))].map((c) => ({ code: '', cat: c, title: c, en: '', lead: '', desc: '' }));
    const list = [...SERIES, ...extra].filter((x) => cat === '全部' || x.cat === cat);
    $('series').innerHTML = list.map((x) => {
      const items = products.filter((p) => p.category === x.cat);
      if (!x.sake && !items.length) return '';
      return `<div class="series"><div class="series-head">${x.code ? `<span class="series-code">${x.code}</span>` : ''}<h3 class="serif">${esc(x.title)}</h3>${x.en ? `<span class="en">${x.en}</span>` : ''}
        ${x.lead ? `<p class="lead">${esc(x.lead)}</p>` : ''}${x.desc ? `<p class="desc">${esc(x.desc)}</p>` : ''}</div>
        ${x.sake ? `<div class="sake-card"><div class="sake-pic" data-view="sake" role="button" tabindex="0" aria-label="看福稻純糙米清酒的大圖與介紹"><img src="assets/img/products/sake-bottle.jpg" alt="福稻純糙米清酒酒瓶與外盒" loading="lazy"><span class="zoom" aria-hidden="true">看大圖</span></div><div class="t"><h4 class="serif">福稻純糙米清酒</h4><p>依法酒類不於網路販售，購買請透過 LINE 洽詢或實體通路。</p>
          <a class="btn line js-line" href="#contact">透過 LINE 洽詢</a><p style="margin:14px 0 0;font-weight:700;color:#F6F0E4">禁止酒駕，未滿十八歲請勿飲酒。</p></div></div>`
          : `<div class="grid">${items.map(card).join('')}</div>`}</div>`;
    }).join('') || '<p class="muted">這個系列目前沒有商品。</p>';
    document.querySelectorAll('#series .js-line').forEach((a) => { a.href = lineLink(); if (a.href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; } });
  }

  function renderCart() {
    const ls = lines();
    $('cartCount').textContent = ls.reduce((a, l) => a + l.qty, 0);
    $('cartItems').innerHTML = ls.length ? ls.map((l) => `
      <div class="ci"><div class="t"><b>${esc(l.p.name)}</b><small>${esc(l.p.spec)}・${money(l.p.price)}</small></div>
      <div class="qty"><button data-dec="${l.p.id}" aria-label="減少 ${esc(l.p.name)}">−</button><span>${l.qty}</span><button data-inc="${l.p.id}" aria-label="增加 ${esc(l.p.name)}">＋</button></div></div>`).join('')
      : '<p class="muted" style="padding:24px 0">購物車是空的，去挑點好米吧。</p>';
    const sub = subtotal();
    $('cartSub').textContent = money(sub);
    const hint = (label, over) => over > 0 ? (sub >= over ? `${label}已免運` : `${label}再買 ${money(over - sub)} 免運`) : '';
    $('freeHint').textContent = sub === 0 ? '' : [settings.enable_711 && hint('超商', settings.free_711_over), settings.enable_home && hint('宅配', settings.free_shipping_over)].filter(Boolean).join('；');
    $('toCheckout').disabled = ls.length === 0;
  }

  function openCart(open) {
    $('drawer').classList.toggle('open', open); $('overlay').classList.toggle('open', open);
    $('drawer').setAttribute('aria-hidden', String(!open));
  }

  function shipOpts() {
    const o = [];
    const free = (over) => over > 0 ? `，滿 ${money(over)} 免運` : '';
    if (settings.enable_711) o.push(['711', '7-11 取貨', `運費 ${money(settings.fee_711)}${free(settings.free_711_over)}・限重 ${settings.kg_711} 公斤`]);
    if (settings.enable_home) o.push(['home', '宅配到府', `運費 ${money(settings.fee_home)}${free(settings.free_shipping_over)}・限重 ${settings.kg_home} 公斤`]);
    if (settings.enable_pickup) o.push(['pickup', '到福運稻實體店自取', '需聯繫小編確認取貨時間']);
    return o;
  }
  // 付款方式依取貨方式而定：貨到付款只限宅配、現金只限自取
  function payOpts(ship) {
    const o = [];
    if (settings.enable_transfer) o.push(['transfer', '銀行轉帳', `匯款帳號請 LINE 洽小編，${settings.transfer_days} 天內匯款`]);
    if (ship === 'home' && settings.enable_cod) o.push(['cod', '貨到付款（黑貓宅急便）', settings.cod_fee ? `收到貨時付現給司機，另加手續費 ${money(settings.cod_fee)}` : '收到貨時付現給司機']);
    if (ship === 'pickup' && settings.enable_cash) o.push(['cash', settings.cash_label, '自取時付現']);
    return o;
  }
  function renderPay(f, ship) {
    const box = $('payOpts'); if (!box) return;
    if (box.dataset.ship === ship) return;
    const cur = f.payment_method ? f.payment_method.value : '';
    const opts = payOpts(ship);
    box.dataset.ship = ship;
    box.innerHTML = radios('payment_method', opts);
    const keep = f.querySelector(`input[name=payment_method][value="${CSS.escape(cur || '')}"]`);
    if (keep) { keep.checked = true; } else if (!opts.length) { box.innerHTML = '<p class="err">這個取貨方式目前沒有可用的付款方式</p>'; }
  }
  const radios = (name, opts) => opts.map(([v, t, s], i) => `<label class="opt"><input type="radio" name="${name}" value="${v}" ${i === 0 ? 'checked' : ''}><span><b>${esc(t)}</b><small>${esc(s)}</small></span></label>`).join('');

  function checkoutForm() {
    if (!FY.ready) {
      return `<h2 class="serif" id="coTitle">線上下單即將開放</h2>
        <p>網站還在最後設定中，現在請先透過 LINE 告訴我們想買的商品，阿銘會親自回覆你。</p>
        <a class="btn line" href="${esc(lineLink())}" target="_blank" rel="noopener">透過 LINE 訂購</a>`;
    }
    return `<h2 class="serif" id="coTitle">填寫訂購資料</h2>
    <form class="form" id="coForm" novalidate>
      <label class="field">收件人姓名<input name="name" autocomplete="name" required maxlength="40"></label>
      <label class="field">手機<small>查詢訂單時會用到</small><input name="phone" type="tel" autocomplete="tel" required inputmode="tel" placeholder="09xx-xxx-xxx"></label>
      <label class="field">Email（選填）<input name="email" type="email" autocomplete="email"></label>
      <fieldset class="field" style="border:none;padding:0;margin:0"><legend style="margin-bottom:6px">取貨方式</legend><div class="opts">${radios('ship_method', shipOpts())}</div></fieldset>
      <div class="ok-box" id="pickupNote" hidden></div>
      <label class="field" id="detailField"><span id="detailLabel">取貨門市</span><small id="detailHint"></small><input name="ship_detail" maxlength="200"><div id="cvsBox"></div></label>
      <fieldset class="field" style="border:none;padding:0;margin:0"><legend style="margin-bottom:6px">付款方式</legend><div class="opts" id="payOpts"></div></fieldset>
      <label class="field">備註（選填）<textarea name="note" maxlength="500" placeholder="例如：送禮用、希望收件時間"></textarea></label>
      ${lineUser ? `<div class="line-chip">已連結 LINE：<b>${esc(lineUser.name)}</b>，小編會知道是你下的單</div>` : ''}
      <div class="summary" id="coSummary"></div>
      <div class="err" id="coErr" hidden></div>
      <button class="btn" type="submit" id="coSubmit">送出訂單</button>
      <p class="muted" style="margin:0;font-size:13px">${esc(settings.ship_days)}。</p>
    </form>`;
  }

  function updateCheckout() {
    const f = $('coForm'); if (!f) return;
    const ship = (f.ship_method && f.ship_method.value) || '711';
    const df = $('detailField');
    df.hidden = ship === 'pickup';
    const pn = $('pickupNote'); pn.hidden = ship !== 'pickup';
    if (ship === 'pickup' && !pn.innerHTML) pn.innerHTML = `取貨地點：${esc(settings.pickup_address)}<br>下單後請聯繫小編確認取貨時間。<br><a class="btn" style="margin-top:10px;display:inline-flex;align-items:center;background:#06C755;color:#fff;border-color:#06C755" href="${esc(lineLink())}" target="_blank" rel="noopener">LINE 聯絡小編（${esc(settings.line_id)}）</a>`;
    $('detailLabel').textContent = ship === '711' ? '取貨門市' : '收件地址';
    $('detailHint').innerHTML = ship === '711' ? '請填門市名稱或店號，可到 <a href="https://emap.pcsc.com.tw/" target="_blank" rel="noopener">7-11 門市查詢</a> 找' : ship === 'home' ? '請填完整地址' : '';
    f.ship_detail.placeholder = ship === '711' ? '例：大埤門市' : '例：雲林縣大埤鄉○○路○號';
    renderCvs(f, ship);
    renderPay(f, ship);
    const pay = f.payment_method ? f.payment_method.value : '';
    const sub = subtotal(), fe = fee(settings, ship, sub, pay);
    $('coSummary').innerHTML = lines().map((l) => `<div class="row"><span>${esc(l.p.name)} × ${l.qty}</span><span>${money(l.p.price * l.qty)}</span></div>`).join('')
      + `<div class="row muted"><span>運費${pay === 'cod' && settings.cod_fee ? '（含貨到付款手續費）' : ''}</span><span>${fe ? money(fe) : '免運'}</span></div><div class="row total"><span>合計</span><span>${money(sub + fe)}</span></div>`;
  }

  // ---- 綠界 7-11 電子地圖選門市 ----
  let cvs = null;
  const mapOn = () => !!String(settings.ecpay_merchant_id || '').trim();
  const cvsText = (c) => `7-11 ${c.name}門市（店號 ${c.id}）${c.address}`;
  function renderCvs(f, ship) {
    const box = $('cvsBox'); if (!box) return;
    const use = ship === '711' && mapOn();
    f.ship_detail.hidden = use; f.ship_detail.readOnly = use;
    if (!use) { box.innerHTML = ''; box.dataset.key = ''; if (cvs && f.ship_detail.value === cvsText(cvs)) f.ship_detail.value = ''; return; }
    $('detailHint').textContent = '用 7-11 官方地圖選擇門市，店名和地址會自動帶入';
    f.ship_detail.value = cvs ? cvsText(cvs) : '';
    // 內容沒變就不重畫，避免輸入框失焦觸發重畫時把按鈕換掉、吃掉這次點擊
    const key = cvs ? cvsText(cvs) : '-';
    if (box.dataset.key === key && $('cvsBtn')) return;
    box.dataset.key = key;
    box.innerHTML = cvs
      ? `<div class="cvs-pick"><div><b>${esc(cvs.name)}門市</b>（店號 ${esc(cvs.id)}）<div class="muted">${esc(cvs.address)}</div></div><button type="button" class="btn cvs-re" id="cvsBtn">重新選擇</button></div>`
      : `<button type="button" class="btn dark" id="cvsBtn">選擇 7-11 門市</button>`;
    $('cvsBtn').onclick = openMap;
  }
  const DRAFT = 'fy_checkout_draft';
  function saveDraft() {
    const f = $('coForm'); if (!f) return;
    const d = {}; ['name', 'phone', 'email', 'note'].forEach((k) => { d[k] = f.elements[k].value; });
    ['ship_method', 'payment_method'].forEach((k) => { d[k] = f.elements[k] ? f.elements[k].value : ''; });
    sessionStorage.setItem(DRAFT, JSON.stringify(d));
  }
  function restoreDraft() {
    const f = $('coForm'); let d; try { d = JSON.parse(sessionStorage.getItem(DRAFT) || 'null'); } catch (e) { d = null; }
    if (!f || !d) return;
    ['name', 'phone', 'email', 'note'].forEach((k) => { if (d[k]) f.elements[k].value = d[k]; });
    ['ship_method', 'payment_method'].forEach((k) => { const el = f.querySelector(`input[name=${k}][value="${CSS.escape(d[k] || '')}"]`); if (el) el.checked = true; if (k === 'ship_method') updateCheckout(); });
    sessionStorage.removeItem(DRAFT);
  }
  function openMap() {
    saveDraft();
    const stage = settings.ecpay_stage !== false;
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = stage ? 'https://logistics-stage.ecpay.com.tw/Express/map' : 'https://logistics.ecpay.com.tw/Express/map';
    const fields = {
      MerchantID: String(settings.ecpay_merchant_id).trim(), LogisticsType: 'CVS', LogisticsSubType: settings.ecpay_subtype || 'UNIMARTC2C',
      IsCollection: 'N', ServerReplyURL: FY_CONFIG.SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/cvs-map',
      Device: matchMedia('(max-width:720px)').matches ? '1' : '0'
    };
    Object.entries(fields).forEach(([k, v]) => { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; form.appendChild(i); });
    const w = window.open('', 'fy_cvs_map', 'width=1024,height=760');
    form.target = w ? 'fy_cvs_map' : '_self';
    document.body.appendChild(form); form.submit(); form.remove();
  }
  function setStore(c) {
    if (!c || !/^\d{3,10}$/.test(String(c.id || ''))) return;
    cvs = { id: String(c.id), name: String(c.name || '').slice(0, 40), address: String(c.address || '').slice(0, 120) };
    updateCheckout();
  }
  window.addEventListener('message', (e) => { if (e.origin === location.origin && e.data && e.data.type === 'fy-cvs-store') setStore(e.data); });
  // 地圖選完會回到 #cvs=...：在彈出視窗裡就交回原視窗並關閉；在同一頁就記下來，載入後重新打開結帳
  let pendingCvs = null;
  (function readHash() {
    const m = location.hash.match(/^#cvs=(.+)$/); if (!m) return;
    let c = null; try { c = JSON.parse(decodeURIComponent(m[1])); } catch (e) { return; }
    history.replaceState(null, '', location.pathname + location.search);
    try { if (window.opener && window.opener.location.origin === location.origin) { window.opener.postMessage({ type: 'fy-cvs-store', ...c }, location.origin); window.close(); return; } } catch (e) {}
    pendingCvs = c;
  })();

  function openCheckout() {
    openCart(false);
    $('coBody').innerHTML = checkoutForm();
    $('checkout').classList.add('open');
    updateCheckout();
    const f = $('coForm');
    if (f) { f.addEventListener('change', updateCheckout); f.addEventListener('submit', submitOrder); f.querySelector('[name=name]').focus(); }
  }
  const closeCheckout = () => $('checkout').classList.remove('open');

  async function submitOrder(e) {
    e.preventDefault();
    const f = e.target, err = $('coErr');
    const data = Object.fromEntries(new FormData(f).entries());
    const msg = !data.name.trim() ? '請填寫收件人姓名'
      : data.phone.replace(/[^0-9]/g, '').length < 8 ? '請填寫正確的手機號碼'
      : data.ship_method !== 'pickup' && !data.ship_detail.trim() ? (data.ship_method === '711' ? '請填寫取貨門市' : '請填寫收件地址') : '';
    if (msg) { err.textContent = msg; err.hidden = false; return; }
    err.hidden = true;
    const btn = $('coSubmit'); btn.disabled = true; btn.textContent = '送出中…';
    try {
      const items = lines().map((l) => ({ product_id: l.p.id, qty: l.qty }));
      if (lineUser) { data.line_user_id = lineUser.id; data.line_name = lineUser.name; }
      const { data: res, error } = await FY.sb.rpc('place_order', { customer: data, items });
      if (error) throw error;
      cart = {}; save(); cvs = null;
      showDone(res, data);
      products = await FY.loadProducts(); renderGrid();
    } catch (ex) {
      err.textContent = errMsg(ex); err.hidden = false; btn.disabled = false; btn.textContent = '送出訂單';
    }
  }

  function showDone(res, data) {
    const transfer = res.payment_method === 'transfer';
    $('coBody').innerHTML = `<h2 class="serif" id="coTitle">訂單成立，謝謝你！</h2>
      <div class="ok-box"><div>訂單編號</div><div style="font-size:26px;font-weight:700;letter-spacing:.04em">${esc(res.order_no)}</div><div>應付金額 <b>${money(res.total)}</b>（含運費 ${money(res.shipping_fee)}）</div></div>
      ${transfer ? `<p style="margin:18px 0 8px;font-weight:700">請在 ${settings.transfer_days} 天內完成匯款。</p>
      ${FY.bankViaLine(settings, res.total)}
      <p>匯款後，請到 <a href="order.html?no=${encodeURIComponent(res.order_no)}">查詢訂單</a> 填寫帳號末五碼，我們確認收款後就會出貨。</p>`
      : res.payment_method === 'cod' ? `<p style="margin:18px 0">選擇<b>貨到付款</b>：我們會用黑貓宅急便寄出，收到貨時請準備 <b>${money(res.total)}</b> 現金交給司機。</p>`
      : `<p style="margin:18px 0">${esc(settings.cash_label)}，到福運稻實體店取貨時付款即可。</p>`}
      ${res.ship_method === 'pickup' || data.ship_method === 'pickup' ? `<div class="ok-box" style="margin:0 0 14px">請聯繫小編確認取貨時間（取貨地點：${esc(settings.pickup_address)}）。<br><a class="btn" style="margin-top:10px;display:inline-flex;background:#06C755;color:#fff;border-color:#06C755" href="${esc(lineLink())}" target="_blank" rel="noopener">LINE 聯絡小編</a></div>` : ''}
      <p class="muted" style="font-size:14px">請截圖或記下訂單編號，之後用「訂單編號＋手機 ${esc(data.phone)}」就能查詢進度。</p>
      <button class="btn dark" id="doneClose">好的</button>`;
    $('doneClose').onclick = closeCheckout;
  }

  // ---- 商品大圖：點商品照片，卡片翻轉放大，顯示大圖與介紹 ----
  const pv = document.createElement('div');
  pv.className = 'pv'; pv.hidden = true;
  pv.innerHTML = '<div class="pv-back"></div><div class="pv-card" role="dialog" aria-modal="true" aria-labelledby="pvTitle"><button class="pv-x" type="button" aria-label="關閉">×</button><div class="pv-img"></div><div class="pv-info"></div></div>';
  document.body.appendChild(pv);
  const pvCard = pv.querySelector('.pv-card');
  let pvFrom = null, pvBusy = false;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fromTransform(r) {
    const c = pvCard.getBoundingClientRect();
    const dx = (r.left + r.width / 2) - (c.left + c.width / 2), dy = (r.top + r.height / 2) - (c.top + c.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${Math.max(0.15, r.width / c.width)}) rotateY(-100deg)`;
  }
  // 清酒依法不在網路販售：卡片只放介紹與 LINE 洽詢，不放購物車
  function sakeViewer() {
    const ser = SERIES.find((x) => x.sake) || {};
    pv.querySelector('.pv-img').innerHTML = '<img src="assets/img/products/sake-bottle.jpg" alt="福稻純糙米清酒酒瓶與外盒">';
    pv.querySelector('.pv-info').innerHTML = `<p class="eyebrow">${esc(ser.title || '清酒系列')}</p><h2 class="serif" id="pvTitle">福稻純糙米清酒</h2>
      ${[ser.lead, ser.desc].filter(Boolean).length ? `<p class="pv-desc">${esc([ser.lead, ser.desc].filter(Boolean).join(' '))}</p>` : ''}
      <p class="pv-desc" style="font-size:15px">依法酒類不於網路販售，購買請透過 LINE 洽詢或實體通路。</p>
      <div class="pv-foot" style="flex-direction:column;align-items:flex-start"><a class="btn line" href="${esc(lineLink())}"${lineLink().startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>透過 LINE 洽詢</a>
      <p style="margin:0;font-weight:700">禁止酒駕，未滿十八歲請勿飲酒。</p></div>`;
  }
  function openViewer(id, pic) {
    if (pvBusy) return;
    const p = id === 'sake' ? null : byId(id); if (id !== 'sake' && !p) return;
    if (id === 'sake') { sakeViewer(); return showViewer(pic); }
    const ser = SERIES.find((x) => x.cat === p.category);
    const intro = p.description || (p.category === GIFT ? settings.giftbox_desc : ser ? [ser.lead, ser.desc].filter(Boolean).join(' ') : '');
    const buy = p.price > 0 && p.stock > 0;
    pv.querySelector('.pv-img').innerHTML = imgOf(p) ? `<img src="${esc(imgOf(p))}" alt="${esc(p.name)} ${esc(p.spec)}">` : `<span class="ph">${esc(p.name.slice(0, 1))}</span>`;
    pv.querySelector('.pv-info').innerHTML = `<p class="eyebrow">${esc(p.category === GIFT ? (settings.giftbox_title || '新年禮盒') : ser ? ser.title : p.category)}</p>
      <h2 class="serif" id="pvTitle">${esc(p.name)}</h2>${p.spec ? `<p class="pv-spec">${esc(p.spec)}</p>` : ''}
      ${p.award ? '<span class="tag pv-tag"><i aria-hidden="true">★</i>2026 Great Taste 一星</span>' : ''}
      ${intro ? `<p class="pv-desc">${esc(intro)}</p>` : ''}
      <div class="pv-foot">${p.price > 0 ? `<span class="price">${money(p.price)}</span>` : '<span class="price ask">價格請洽 LINE</span>'}
      ${buy ? `<button class="add" data-add="${p.id}">加入購物車</button>` : p.price > 0 ? '<span class="soldout">暫時售完</span>' : ''}</div>`;
    showViewer(pic);
  }
  function showViewer(pic) {
    pvFrom = pic; pv.hidden = false; document.body.style.overflow = 'hidden';
    pv.querySelector('.pv-x').focus({ preventScroll: true });
    if (calm() || !pvCard.animate) return;
    pvBusy = true;
    pvCard.animate([{ transform: fromTransform(pic.getBoundingClientRect()), opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: 'cubic-bezier(.2,.8,.2,1)' }).onfinish = () => { pvBusy = false; };
    pv.querySelector('.pv-back').animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400 });
  }
  function closeViewer() {
    if (pv.hidden || pvBusy) return;
    const done = () => { pv.hidden = true; document.body.style.overflow = ''; pvBusy = false; if (pvFrom) pvFrom.focus({ preventScroll: true }); };
    if (calm() || !pvCard.animate || !pvFrom) return done();
    pvBusy = true;
    pvCard.animate([{ transform: 'none', opacity: 1 }, { transform: fromTransform(pvFrom.getBoundingClientRect()), opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.5,0,.75,0)' }).onfinish = done;
    pv.querySelector('.pv-back').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, fill: 'forwards' });
  }
  pv.querySelector('.pv-x').onclick = closeViewer;
  pv.querySelector('.pv-back').onclick = closeViewer;
  document.addEventListener('click', (e) => { const pic = e.target.closest('[data-view]'); if (pic) openViewer(pic.dataset.view, pic); });
  document.addEventListener('keydown', (e) => {
    if (!pv.hidden && e.key === 'Escape') { e.stopPropagation(); closeViewer(); return; }
    const pic = e.target.closest && e.target.closest('[data-view]');
    if (pic && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openViewer(pic.dataset.view, pic); }
  }, true);

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const d = b.dataset;
    if (d.cat) { cat = d.cat; renderFilters(); renderGrid(); }
    else if (d.add) { const p = byId(d.add); if (!p || p.price <= 0) return; const q = (cart[d.add] || 0) + 1; if (q > p.stock) return toast('庫存不足'); cart[d.add] = q; save(); toast(`已加入：${p.name}`); }
    else if (d.inc) { const p = byId(d.inc); if (cart[d.inc] + 1 > p.stock) return toast('庫存不足'); cart[d.inc]++; save(); }
    else if (d.dec) { cart[d.dec]--; if (cart[d.dec] <= 0) delete cart[d.dec]; save(); }
  });
  $('openCart').onclick = () => openCart(true);
  $('closeCart').onclick = () => openCart(false);
  // 只有「按下」和「放開」都在背景上才算點背景，避免在輸入框裡選字、拖曳時放開滑鼠就把視窗關掉
  let downOn = null;
  document.addEventListener('mousedown', (e) => { downOn = e.target; }, true);
  $('overlay').onclick = (e) => { if (downOn === e.target) openCart(false); };
  $('toCheckout').onclick = openCheckout;
  $('closeCo').onclick = closeCheckout;
  $('checkout').addEventListener('click', (e) => { if (e.target.id === 'checkout' && downOn === e.target && !formDirty()) closeCheckout(); });
  // 已經填了資料就不要因為點到背景而關掉；中文輸入法選字時按 Esc 也不關
  function formDirty() {
    const f = $('coForm'); if (!f) return false;
    return [...f.querySelectorAll('input:not([type=radio]),textarea')].some((i) => i.value.trim());
  }
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return;
    openCart(false);
    if (!formDirty()) closeCheckout();
  });

  // ---- 從 LINE 圖文選單（LIFF）進來時，取得客人的 LINE 名稱，下單時記在訂單上 ----
  let lineUser = null;
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  async function initLine() {
    const id = String(settings.liff_id || (window.FY_CONFIG && FY_CONFIG.LIFF_ID) || '').trim(); if (!id) return;
    const fromLine = /Line\//i.test(navigator.userAgent) || /liff/.test(location.search + location.hash) || sessionStorage.getItem('fy_liff') === '1';
    if (!fromLine) return;
    try {
      await loadScript('https://static.line-scdn.net/liff/edge/2/sdk.js');
      await window.liff.init({ liffId: id });
      if (!window.liff.isLoggedIn()) { if (window.liff.isInClient()) window.liff.login(); return; }
      sessionStorage.setItem('fy_liff', '1');
      const p = await window.liff.getProfile();
      if (p && /^U[0-9a-f]{32}$/.test(p.userId)) lineUser = { id: p.userId, name: String(p.displayName || '').slice(0, 60) };
    } catch (e) { console.warn('LINE 連結失敗', e); }
  }

  (async function init() {
    if (!FY.ready) $('setupBar').hidden = false;
    try {
      [settings, products] = await Promise.all([FY.loadSettings(), FY.loadProducts()]);
    } catch (e) {
      $('series').innerHTML = `<p class="err">商品載入失敗：${esc(errMsg(e))}</p>`;
      return;
    }
    Object.keys(cart).forEach((id) => { if (!byId(id)) delete cart[id]; });
    renderShopInfo(); renderFilters(); renderGrid(); renderCart();
    initLine();
    if (pendingCvs && lines().length) { openCheckout(); restoreDraft(); setStore(pendingCvs); pendingCvs = null; }
  })();
})();
