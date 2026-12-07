// Plevantis Twitch — блок с Twitch-стримом в правой колонке, под карточкой клиента.
// При переключении тикетов стрим не перезапускается. Alt+T — свернуть / развернуть.

if (window.top === window) 
(() => {
  'use strict';

  // Как устроено: в колонку под карточкой клиента вставляется пустой блок нужного размера (SLOT) —
  // он часть разметки, двигается и прокручивается вместе со страницей. Сам плеер лежит поверх этого блока
  // и каждый кадр подгоняется под его положение. Так сайт может сколько угодно перерисовывать карточку —
  // плеер не пересоздаётся и стрим не перезапускается.

  const KEY = 'tm-plevantis-twitch';
  const SLOT_ID = 'tm-plevantis-twitch-slot';
  const HEADER_H = 32;
  const GAP = 12;

  const ext = typeof chrome !== 'undefined' && chrome.runtime?.id ? chrome : null;
  let enabled = false;   // клик по иконке расширения включает / выключает блок (chrome.storage: enabled)

  const cfg = { channel: '', collapsed: false, stopped: false };
  try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (_) {} };

  const cleanChannel = s => {
    s = String(s || '').trim();
    const m = s.match(/twitch\.tv\/([a-z0-9_]{2,25})/i);
    return (m ? m[1] : s).replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 25);
  };
  const playerUrl = ch => 'https://player.twitch.tv/?channel=' + encodeURIComponent(ch) +
    '&parent=' + encodeURIComponent(location.hostname) + '&muted=true&autoplay=true';

  // ---------- карточка клиента ----------
  const norm = s => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();
  const labels = (root, word) => [...root.querySelectorAll('div, span, label, dt, td, th, p')]
    .filter(el => !el.children.length && norm(el.textContent).replace(/:$/, '') === word);

  // панель, где есть строка «Контакт» и ровно одна «Команда» (как в «админке по контакту»)
  function findPanel() {
    for (const label of labels(document.body, 'контакт')) {
      let p = label.parentElement;
      for (let i = 0; p && p !== document.body && i < 7; i++, p = p.parentElement) {
        if (labels(p, 'команда').length === 1) return p;
      }
    }
    return null;
  }
  const isCard = el => {
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    return parseFloat(cs.borderTopLeftRadius) > 0 && bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg);
  };
  // сама карточка — ближайший предок панели с фоном и скруглением
  function cardOf(panel) {
    for (let n = panel, i = 0; n && n !== document.body && i < 6; n = n.parentElement, i++) if (isCard(n)) return n;
    return panel;
  }

  // ---------- блок-место в колонке ----------
  let slot = null, card = null;
  function placeSlot() {
    const panel = enabled ? findPanel() : null;
    card = panel ? cardOf(panel) : null;
    if (!card) { slot?.remove(); return; }
    if (!slot) { slot = document.createElement('div'); slot.id = SLOT_ID; }
    slot.style.cssText = `display:block;flex:none;width:100%;margin-top:${GAP}px;height:${totalHeight()}px;pointer-events:none;`;
    if (card.nextElementSibling !== slot) card.after(slot);
  }
  function totalHeight() {
    if (cfg.collapsed) return HEADER_H;
    const w = slot?.offsetWidth || card?.offsetWidth || 360;
    return HEADER_H + Math.round(w * 9 / 16);
  }

  // ---------- сам блок (поверх места), в Shadow DOM — темы страницы его не перекрашивают ----------
  const host = document.createElement('div');
  host.id = 'tm-plevantis-twitch';
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:20;visibility:hidden;';
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { all: initial; }
      * { box-sizing: border-box; font: 12px/1.3 system-ui, sans-serif; }
      .box { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; color: #e6e8f0; }
      .bar { height: ${HEADER_H}px; flex: none; display: flex; align-items: center; gap: 6px; padding: 0 8px 0 10px; }
      .title { font-weight: 700; color: #a970ff; white-space: nowrap; cursor: pointer; user-select: none; }
      input { flex: 1; min-width: 0; height: 22px; padding: 0 7px; border: 1px solid rgba(150,160,190,.3); border-radius: 6px;
              background: rgba(0,0,0,.25); color: inherit; outline: none; }
      input:focus { border-color: #9146ff; }
      button { flex: none; width: 24px; height: 22px; padding: 0; border: 0; border-radius: 6px; background: transparent;
               color: #9aa3bd; cursor: pointer; font-size: 13px; }
      button:hover { background: rgba(255,255,255,.08); color: #fff; }
      .body { position: relative; flex: 1; background: #000; }
      iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
      .empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 12px;
               text-align: center; color: #9aa3bd; background: rgba(0,0,0,.2); }
      .empty button { width: auto; padding: 0 10px; margin-top: 8px; background: #9146ff; color: #fff; }
    </style>
    <div class="box">
      <div class="bar">
        <span class="title" title="Свернуть / развернуть (Alt+T)">📺 Twitch</span>
        <input class="ch" placeholder="канал или ссылка, Enter" spellcheck="false">
        <button class="stop" title="Остановить стрим">⏹</button>
        <button class="min" title="Свернуть / развернуть (Alt+T)">▾</button>
      </div>
      <div class="body"><div class="empty"></div></div>
    </div>`;

  const box = root.querySelector('.box');
  const body = root.querySelector('.body');
  const input = root.querySelector('.ch');
  const empty = root.querySelector('.empty');
  const minBtn = root.querySelector('.min');
  let frame = null;

  function loadStream() {
    const want = cfg.channel && !cfg.stopped ? playerUrl(cfg.channel) : '';
    if (!want) {
      frame?.remove(); frame = null;
      empty.style.display = 'flex';
      empty.innerHTML = '';
      if (cfg.channel) {
        const b = document.createElement('button'); b.textContent = '▶ Смотреть ' + cfg.channel;
        b.onclick = () => { cfg.stopped = false; update(); };
        empty.append(b);
      } else empty.textContent = 'Впишите канал Twitch и нажмите Enter';
      return;
    }
    empty.style.display = 'none';
    if (frame && frame.dataset.src === want) return;
    frame?.remove();
    frame = document.createElement('iframe');
    frame.dataset.src = want;
    frame.src = want;
    frame.allow = 'autoplay; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    body.prepend(frame);
  }

  function update() {
    if (!enabled) return;
    minBtn.textContent = cfg.collapsed ? '▸' : '▾';
    body.style.display = cfg.collapsed ? 'none' : 'block';
    loadStream();
    save();
    placeSlot();
  }

  input.value = cfg.channel;
  for (const t of ['keydown', 'keyup', 'keypress']) input.addEventListener(t, e => e.stopPropagation());   // горячие клавиши сайта не ловят набор
  input.addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    cfg.channel = cleanChannel(input.value); input.value = cfg.channel;
    cfg.stopped = false; cfg.collapsed = false;
    update(); input.blur();
  });
  const toggle = () => { cfg.collapsed = !cfg.collapsed; update(); };
  minBtn.onclick = toggle;
  root.querySelector('.title').onclick = toggle;
  root.querySelector('.stop').onclick = () => { cfg.stopped = true; update(); };
  addEventListener('keydown', e => {
    if (enabled && e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyT') { e.preventDefault(); toggle(); }
  }, true);

  // ---------- каждый кадр: блок ровно поверх места, с обрезкой по прокручиваемой колонке ----------
  const scrollParent = el => {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
      const o = getComputedStyle(n).overflowY;
      if (o === 'auto' || o === 'scroll' || o === 'hidden') return n;
    }
    return null;
  };
  let last = '';
  function follow() {
    requestAnimationFrame(follow);
    if (!enabled) return;
    if (!host.isConnected) document.body.append(host);
    const ok = slot && slot.isConnected && card && card.isConnected && slot.previousElementSibling === card;
    if (!ok) { if (last !== 'hidden') { host.style.visibility = 'hidden'; last = 'hidden'; } return; }
    const h = totalHeight();
    if (parseFloat(slot.style.height) !== h) slot.style.height = h + 'px';
    const r = slot.getBoundingClientRect();
    const sp = scrollParent(slot);
    const v = sp ? sp.getBoundingClientRect() : { top: 0, left: 0, right: innerWidth, bottom: innerHeight };
    const top = Math.max(0, v.top - r.top), bottom = Math.max(0, r.bottom - Math.min(v.bottom, innerHeight));
    const visible = r.width > 0 && top + bottom < r.height;
    // вид карточки сайта: фон, рамка, скругление
    const cs = getComputedStyle(card);
    const key = [r.left, r.top, r.width, r.height, top, bottom, visible, cs.backgroundColor, cs.borderTopColor, cs.borderTopLeftRadius].join('|');
    if (key === last) return;
    last = key;
    Object.assign(host.style, {
      left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px',
      visibility: visible ? 'visible' : 'hidden',
      clipPath: `inset(${top}px 0 ${bottom}px 0)`,
    });
    Object.assign(box.style, {
      background: cs.backgroundColor, borderRadius: cs.borderTopLeftRadius,
      border: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`,
    });
  }

  // карточку ищем заново, когда страница меняется (не чаще раза в 300 мс)
  let t = 0;
  new MutationObserver(muts => {
    if (!enabled || muts.every(m => m.target === slot || m.target === host)) return;
    if (!t) t = setTimeout(() => { t = 0; placeSlot(); }, 300);
  }).observe(document.body, { childList: true, subtree: true });

  // ---------- включить / выключить (клик по иконке расширения) ----------
  function setEnabled(on) {
    if (on === enabled) return;
    enabled = on;
    if (on) { document.body.append(host); update(); return; }
    frame?.remove(); frame = null;   // стрим останавливается
    slot?.remove();
    host.remove();
    last = '';
  }

  follow();
  if (ext) {
    ext.storage.local.get({ enabled: true }).then(s => setEnabled(s.enabled !== false));
    ext.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.enabled) setEnabled(ch.enabled.newValue !== false); });
  } else setEnabled(true);   // тестовая страница без расширения
})();
