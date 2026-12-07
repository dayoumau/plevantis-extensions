// Работает внутри TikTok, но только когда его открыла колонка на plevantis.net.
// 1. Притворяется телефоном — TikTok отдаёт мобильную вёрстку, она подходит под узкую колонку.
// 2. Колёсико мыши и стрелки ↑ ↓ листают ленту (мобильная лента рассчитана на свайпы пальцем).
// 3. Закрывает окно «Откройте приложение».

(() => {
  if (window.top === window) return;
  const anc = location.ancestorOrigins;
  if (!anc || !anc.length || anc[anc.length - 1] !== 'https://plevantis.net') return;

  // ---------- телефон ----------
  const desktopUA = navigator.userAgent;
  const mobileUA = desktopUA
    .replace(/\((?:Windows|Macintosh|X11)[^)]*\)/, '(Linux; Android 10; K)')
    .replace(/ Safari\//, ' Mobile Safari/');
  const define = (obj, prop, value) => {
    try { Object.defineProperty(obj, prop, { get: () => value, configurable: true }); } catch (_) {}
  };
  define(Navigator.prototype, 'userAgent', mobileUA);
  define(Navigator.prototype, 'appVersion', mobileUA.replace(/^Mozilla\//, ''));
  define(Navigator.prototype, 'platform', 'Linux armv81');
  define(Navigator.prototype, 'maxTouchPoints', 5);
  const uad = navigator.userAgentData;
  if (uad) {
    const fake = {
      brands: uad.brands, mobile: true, platform: 'Android',
      getHighEntropyValues: hints => uad.getHighEntropyValues(hints).then(v => ({ ...v, mobile: true, platform: 'Android' })),
      toJSON: () => ({ brands: uad.brands, mobile: true, platform: 'Android' }),
    };
    define(Navigator.prototype, 'userAgentData', fake);
  }

  // ---------- листание колёсиком и стрелками ----------
  const feed = () => {
    const active = document.querySelector('[data-e2e="video-slide-active"]');
    return active?.closest('.swiper')?.swiper || document.querySelector('.swiper.swiper-vertical')?.swiper || null;
  };
  // в комментариях и окнах колёсико работает как обычно
  const inPanel = el => !!el?.closest?.('[role="dialog"], [class*="Comment"], [class*="Drawer"], [class*="Modal"], [class*="Panel"]');
  let lockUntil = 0;
  const step = down => {
    const sw = feed();
    if (!sw) return false;
    if (Date.now() < lockUntil) return true;
    lockUntil = Date.now() + 650;   // один щелчок колёсика — одно видео
    down ? sw.slideNext() : sw.slidePrev();
    return true;
  };
  addEventListener('wheel', e => {
    if (inPanel(e.target) || Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
    if (Math.abs(e.deltaY) < 4) return;
    if (step(e.deltaY > 0)) e.preventDefault();
  }, { passive: false, capture: true });
  addEventListener('keydown', e => {
    if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (step(e.key === 'ArrowDown')) e.preventDefault(); }
  }, true);

  // ---------- окно «Откройте приложение» ----------
  const NOT_NOW = /^(не сейчас|not now|позже|maybe later)$/i;
  function closePromo() {
    for (const b of document.querySelectorAll('button, [role="button"]')) {
      if (NOT_NOW.test((b.textContent || '').trim())) b.click();
    }
  }
  const start = () => {
    new MutationObserver(() => { clearTimeout(start.t); start.t = setTimeout(closePromo, 150); })
      .observe(document.documentElement, { childList: true, subtree: true });
    closePromo();
  };
  if (document.documentElement) start(); else addEventListener('DOMContentLoaded', start);
})();
