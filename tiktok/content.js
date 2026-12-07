// Plevantis TikTok — колонка с лентой TikTok между списком тикетов и открытым тикетом.
//
// Как устроено: в ряд «список | тикет» вставляется пустой блок нужного размера (место в разметке),
// а сам TikTok лежит поверх него и каждый кадр подгоняется под его положение.
// Сайт перерисовывает страницу — лента не перезагружается и не теряет место, где вы листали.
// Встроить tiktok.com позволяет правило из rules.json (только когда его открывает plevantis.net).
// Клик по иконке расширения выключает колонку (настройка enabled в chrome.storage).

(() => {
  'use strict';
  if (window.top !== window) return;

  const KEY = 'tm-plevantis-tiktok-feed';
  const SLOT_ID = 'tm-plevantis-tiktok-slot';
  const HEADER_H = 32;
  const WIDTHS = [240, 270, 320];
  const DEFAULT_W = 270;
  const HOME = 'https://www.tiktok.com/foryou';
  const LEFT_SEL = 'div[style*="display: flex; gap: 12px; align-items: flex-start"] > div[style*="min-width: 300px"][style*="flex-shrink: 0"]';
  const ext = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome : null;

  const cfg = { collapsed: false, width: DEFAULT_W, volume: 50, muted: false };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) {}
  if (!WIDTHS.includes(cfg.width)) cfg.width = DEFAULT_W;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {} };

  let enabled = false;

  // ---------- ряд «список | тикет» ----------
  function findLeftColumn() {
    const byStyle = document.querySelector(LEFT_SEL);
    if (byStyle) return byStyle;
    // запасной путь: колонка с больше всего ссылок на тикеты, стоящая в горизонтальном flex-ряду
    let best = null, bestN = 0;
    for (const a of document.querySelectorAll('a[href*="ticket="]')) {
      for (let n = a.parentElement, i = 0; n && n !== document.body && i < 8; n = n.parentElement, i++) {
        const p = n.parentElement;
        if (!p || !n.nextElementSibling) continue;
        const cs = getComputedStyle(p);
        if (cs.display !== 'flex' || cs.flexDirection !== 'row') continue;
        const k = n.querySelectorAll('a[href*="ticket="]').length;
        if (k > bestN) { best = n; bestN = k; }
        break;
      }
    }
    return bestN >= 3 ? best : null;
  }

  // вертикальное видео 9:16 по ширине колонки, но не выше экрана
  const height = () => cfg.collapsed ? HEADER_H : Math.min(HEADER_H + Math.round(cfg.width * 16 / 9), Math.max(300, innerHeight - 32));

  let slot = null, left = null;
  function placeSlot() {
    left = enabled ? findLeftColumn() : null;
    if (!left) { slot?.remove(); return; }
    if (!slot) { slot = document.createElement('div'); slot.id = SLOT_ID; }
    const w = cfg.collapsed ? 140 : cfg.width;
    slot.style.cssText = `flex:0 0 ${w}px;width:${w}px;height:${height()}px;position:sticky;top:16px;align-self:flex-start;pointer-events:none;`;
    if (left.nextElementSibling !== slot) left.after(slot);
  }

  // ---------- сам блок, в Shadow DOM — темы страницы его не перекрашивают ----------
  const host = document.createElement('div');
  host.id = 'tm-plevantis-tiktok-feed';
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:20;visibility:hidden;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font: 12px/1.3 system-ui, sans-serif; }
      .box { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; color: #e6e8f0;
             background: rgb(22,25,34); border: 1px solid rgba(140,150,180,.22); border-radius: 12px;
             box-shadow: inset 0 2px 0 rgba(254,44,85,.6); }
      .bar { height: ${HEADER_H}px; flex: none; display: flex; align-items: center; gap: 4px; padding: 0 6px 0 10px; }
      .title { flex: 1; font-weight: 800; white-space: nowrap; cursor: pointer; user-select: none;
               color: #fff; text-shadow: -1px -1px 0 #25f4ee, 1px 1px 0 #fe2c55; }
      button { flex: none; min-width: 24px; height: 22px; padding: 0 6px; border: 0; border-radius: 6px; background: transparent;
               color: #9aa3bd; cursor: pointer; font-size: 13px; }
      button:hover { background: rgba(255,255,255,.08); color: #fff; }
      .body { position: relative; flex: 1; background: #000; }
      .vol { flex: none; width: 64px; height: 4px; margin: 0 4px 0 0; accent-color: #fe2c55; cursor: pointer; }
      iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: #000; }
    </style>
    <div class="box">
      <div class="bar">
        <span class="title" title="Свернуть / развернуть (Alt+Y)">TikTok</span>
        <button class="mute" title="Звук вкл / выкл">🔊</button>
        <input class="vol" type="range" min="0" max="100" step="1" title="Громкость (колёсико — точнее)">
        <button class="home" title="На главную ленту">⟳</button>
        <button class="wide" title="Ширина колонки">↔</button>
        <button class="min" title="Свернуть / развернуть (Alt+Y)">▾</button>
      </div>
      <div class="body"></div>
    </div>`;

  const $ = s => root.querySelector(s);
  const body = $('.body'), minBtn = $('.min');
  let frame = null, frameToken = 0;

  // перед загрузкой просим фоновую часть включить для этой вкладки «телефонный» TikTok
  const askMobile = () => ext
    ? Promise.race([ext.runtime.sendMessage({ type: 'tiktok-feed' }).catch(() => {}), new Promise(r => setTimeout(r, 1500))])
    : Promise.resolve();

  async function makeFrame() {
    const token = ++frameToken;
    frame?.remove(); frame = null;
    await askMobile();
    if (token !== frameToken || !enabled) return;
    frame = document.createElement('iframe');
    frame.src = HOME;
    // без allow-top-navigation: TikTok не сможет увести всю страницу plevantis на себя
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms allow-presentation');
    frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write';
    frame.allowFullscreen = true;
    frame.addEventListener('load', sendVolume);
    body.append(frame);
  }

  // ---------- громкость: ползунок в шапке, применяет frame.js внутри TikTok ----------
  const muteBtn = $('.mute'), vol = $('.vol');
  let blocked = false;   // браузер не дал включить звук без клика — ждём клик по 🔊
  function paintVolume() {
    const off = cfg.muted || !cfg.volume || blocked;
    muteBtn.textContent = off ? '🔇' : cfg.volume < 50 ? '🔉' : '🔊';
    muteBtn.title = blocked ? 'Нажмите, чтобы включить звук' : 'Звук вкл / выкл';
    vol.value = cfg.volume;
  }
  function sendVolume() {
    frame?.contentWindow?.postMessage({ type: 'plevantis-tiktok-volume', volume: cfg.volume / 100, muted: cfg.muted }, '*');
  }
  function setVolume(v, muted) {
    cfg.volume = Math.max(0, Math.min(100, Math.round(v)));
    cfg.muted = muted ?? !cfg.volume;
    blocked = false;
    paintVolume(); sendVolume(); save();
  }
  vol.addEventListener('input', () => setVolume(+vol.value, false));
  vol.addEventListener('wheel', e => { e.preventDefault(); setVolume(cfg.volume + (e.deltaY < 0 ? 5 : -5), false); }, { passive: false });
  for (const t of ['keydown', 'keyup', 'keypress']) vol.addEventListener(t, e => e.stopPropagation());   // стрелки — громкость, а не горячие клавиши сайта
  muteBtn.onclick = () => {
    if (blocked) return setVolume(cfg.volume || 50, false);
    const on = cfg.muted || !cfg.volume;
    setVolume(on && !cfg.volume ? 50 : cfg.volume, !on);
  };
  addEventListener('message', e => {
    if (!frame || e.source !== frame.contentWindow) return;
    const d = e.data || {};
    if (d.type === 'plevantis-tiktok-hello') sendVolume();
    else if (d.type === 'plevantis-tiktok-blocked') { blocked = true; paintVolume(); }
    else if (d.type === 'plevantis-tiktok-user-volume') {   // звук поменяли кнопками самого TikTok
      cfg.volume = Math.round(d.volume * 100); cfg.muted = !!d.muted; blocked = false;
      paintVolume(); save();
    }
  });
  paintVolume();

  function update() {
    if (!enabled) return;
    minBtn.textContent = cfg.collapsed ? '▸' : '▾';
    body.style.display = cfg.collapsed ? 'none' : '';
    for (const el of [$('.home'), $('.wide'), muteBtn, vol]) el.style.display = cfg.collapsed ? 'none' : '';
    if (!frame) makeFrame();
    save();
    placeSlot();
  }

  // ---------- включить / выключить (клик по иконке расширения) ----------
  function setEnabled(on) {
    if (on === enabled) return;
    enabled = on;
    if (on) { document.body.append(host); update(); return; }
    frameToken++;
    frame?.remove(); frame = null;   // видео останавливается
    slot?.remove();
    host.remove();
    last = '';
  }

  const toggle = () => { if (!enabled) return; cfg.collapsed = !cfg.collapsed; update(); };
  minBtn.onclick = toggle;
  $('.title').onclick = toggle;
  $('.home').onclick = makeFrame;
  $('.wide').onclick = () => { cfg.width = WIDTHS[(WIDTHS.indexOf(cfg.width) + 1) % WIDTHS.length]; update(); };
  addEventListener('keydown', e => {
    if (enabled && e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyY') { e.preventDefault(); toggle(); }
  }, true);

  // ---------- каждый кадр: блок ровно поверх места ----------
  let last = '';
  function follow() {
    requestAnimationFrame(follow);
    if (!enabled) return;
    if (!host.isConnected) document.body.append(host);
    const ok = slot && slot.isConnected && left && left.isConnected && slot.previousElementSibling === left;
    if (!ok) { if (last !== 'hidden') { host.style.visibility = 'hidden'; last = 'hidden'; } return; }
    const r = slot.getBoundingClientRect();
    const top = Math.max(0, -r.top), bottom = Math.max(0, r.bottom - innerHeight);
    const visible = r.width > 0 && top + bottom < r.height;
    const key = [r.left, r.top, r.width, r.height, top, bottom, visible].join('|');
    if (key === last) return;
    last = key;
    Object.assign(host.style, {
      left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px',
      visibility: visible ? 'visible' : 'hidden', clipPath: `inset(${top}px 0 ${bottom}px 0)`,
    });
  }

  let t = 0;
  new MutationObserver(muts => {
    if (!enabled || muts.every(m => m.target === slot || m.target === host)) return;
    if (!t) t = setTimeout(() => { t = 0; placeSlot(); }, 300);
  }).observe(document.body, { childList: true, subtree: true });
  addEventListener('resize', () => placeSlot());

  follow();
  if (ext) {
    ext.storage.local.get({ enabled: true }).then(s => setEnabled(s.enabled !== false));
    ext.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.enabled) setEnabled(ch.enabled.newValue !== false); });
  } else setEnabled(true);   // тестовая страница без расширения
})();
