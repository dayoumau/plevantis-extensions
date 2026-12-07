// Работает внутри TikTok, но только когда его открыла колонка на plevantis.net.
// 1. Притворяется телефоном — TikTok отдаёт мобильную вёрстку, она подходит под узкую колонку.
// 2. Колёсико мыши и стрелки ↑ ↓ листают ленту (мобильная лента рассчитана на свайпы пальцем).
// 3. Закрывает окно «Откройте приложение».
// 4. Громкость берёт из ползунка в шапке колонки (у мобильного TikTok своего ползунка нет).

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

  // ---------- громкость ----------
  // Колонка присылает {volume, muted}; держим это значение на текущем видео, даже если TikTok его сбрасывает.
  // Если звук поменяли кнопкой самого TikTok (был клик внутри ленты) — запоминаем и сообщаем колонке.
  const PARENT = 'https://plevantis.net';
  const tell = msg => { try { parent.postMessage(msg, PARENT); } catch (_) {} };
  let want = null, blocked = false, applying = false, clickAt = 0;
  addEventListener('pointerdown', e => { if (e.isTrusted) { clickAt = Date.now(); if (blocked) { blocked = false; setTimeout(applyAll, 0); } } }, true);
  const isMedia = el => el instanceof HTMLMediaElement;
  const isActive = v => !document.querySelector('[data-e2e="video-slide-active"]') || !!v.closest('[data-e2e="video-slide-active"]');
  function apply(v, withMute) {
    if (!want) return;
    applying = true;
    try {
      if (Math.abs(v.volume - want.volume) > 0.001) v.volume = want.volume;
      const mute = want.muted || blocked;
      if (withMute && v.muted !== mute) {
        const playing = !v.paused;
        v.muted = mute;
        // без клика по странице браузер может остановить видео со звуком — тогда тихо и ждём клик по 🔊
        if (!mute && playing) setTimeout(() => {
          if (!v.paused || v.ended || v.muted) return;
          blocked = true; tell({ type: 'plevantis-tiktok-blocked' });
          applying = true; v.muted = true; applying = false;
          v.play().catch(() => {});
        }, 300);
      }
    } finally { applying = false; }
  }
  const applyAll = () => document.querySelectorAll('video, audio').forEach(v => apply(v, !v.paused && isActive(v)));
  addEventListener('message', e => {
    if (e.origin !== PARENT || e.data?.type !== 'plevantis-tiktok-volume') return;
    want = { volume: Math.max(0, Math.min(1, +e.data.volume || 0)), muted: !!e.data.muted };
    blocked = false;
    applyAll();
  });
  addEventListener('play', e => { if (isMedia(e.target) && isActive(e.target)) apply(e.target, true); }, true);
  addEventListener('loadedmetadata', e => { if (isMedia(e.target)) apply(e.target, false); }, true);
  addEventListener('volumechange', e => {
    const v = e.target;
    if (!isMedia(v) || applying || !want || !isActive(v)) return;
    if (Date.now() - clickAt < 1000) {
      want = { volume: v.volume, muted: v.muted };
      tell({ type: 'plevantis-tiktok-user-volume', ...want });
    } else apply(v, !v.paused);
  }, true);
  tell({ type: 'plevantis-tiktok-hello' });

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
