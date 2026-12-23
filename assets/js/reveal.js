// 往下滑時內容慢慢浮現（滑到才出現，只播一次）
(function () {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.documentElement.classList.add('rv-on');
  const SEL = [
    '.section .eyebrow', '.section .h2', '.section .prose', '.section .lead-dark', '.gift-desc',
    '.story-photo', '.years', '.steps > div', '.award-cards > div', '#award .wrap > div:first-child',
    '.q-card', '.series-head', '.prod', '.sake-card', '#sake .wrap > *', '.cta .wrap > *', '.filters'
  ].join(',');
  const io = new IntersectionObserver((es) => {
    es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
  function scan(root) {
    root.querySelectorAll(SEL).forEach((el) => {
      if (el.classList.contains('rv') || el.closest('.hero, #products')) return;  // 商品系列不加特效
      el.classList.add('rv');
      if (el.closest('#award, #quality, #contact')) el.classList.add('rv-fast');  // 得獎以下出來快一點
      // 同一排的卡片依序出現
      const sibs = [...el.parentElement.children].filter((x) => x.matches(SEL));
      const i = sibs.indexOf(el);
      if (sibs.length > 1 && i > 0) el.style.setProperty('--d', Math.min(i, 5) * (el.classList.contains('rv-fast') ? 0.05 : 0.09) + 's');
      io.observe(el);
    });
  }
  scan(document);
  // 年數卡：滑鼠經過（手機點一下）時轉一圈（轉完才能再轉）
  const yc = document.querySelector('.years');
  if (yc) {
    const spin = () => { if (yc.classList.contains('in') && !yc.classList.contains('spin')) yc.classList.add('spin'); };
    yc.addEventListener('mouseenter', spin);
    yc.addEventListener('click', spin);  // 手機沒有滑鼠，點一下也會轉
    yc.addEventListener('animationend', (e) => { if (e.animationName === 'yrSpin') yc.classList.remove('spin'); });
  }
  // 商品、禮盒是載入後才畫出來的，畫好再補上
  new MutationObserver(() => scan(document)).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
})();
