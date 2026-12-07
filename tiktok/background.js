// Plevantis TikTok — фоновая часть.
// • Клик по иконке расширения — включить / выключить колонку (на иконке «OFF», когда выключено).
// • TikTok в колонке получает «телефонный» User-Agent — только во вкладках, где открыта колонка.
// • Обновления: раз в час сверка версии с GitHub (на иконке «NEW»), раз в минуту — с файлами на диске
//   (update.cmd скачал новые — расширение перезагружается само).

const REPO = 'dayoumau/plevantis-extensions';
const FOLDER = 'tiktok';
const REMOTE = `https://raw.githubusercontent.com/${REPO}/main/${FOLDER}/manifest.json`;
const BADGE_COLOR = '#fe2c55';
const MOBILE_RULE_ID = 100;

const running = () => chrome.runtime.getManifest().version;
const appName = () => chrome.runtime.getManifest().name;
function newer(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}
async function readJson(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

// ---------- иконка: включено / выключено / есть обновление ----------
async function state() {
  const s = await chrome.storage.local.get({ enabled: true, remoteVersion: '' });
  return { enabled: s.enabled !== false, update: s.remoteVersion && newer(s.remoteVersion, running()) ? s.remoteVersion : '' };
}
async function paintIcon() {
  const { enabled, update } = await state();
  await chrome.action.setBadgeBackgroundColor({ color: enabled ? BADGE_COLOR : '#6b7280' });
  await chrome.action.setBadgeText({ text: !enabled ? 'OFF' : update ? 'NEW' : '' });
  const lines = [`${appName()} ${running()} — ${enabled ? 'включено' : 'выключено'}. Клик — ${enabled ? 'выключить' : 'включить'}.`];
  if (update) lines.push(`Есть версия ${update}: запустите update.cmd в папке расширений.`);
  await chrome.action.setTitle({ title: lines.join('\n') });
}
chrome.action.onClicked.addListener(async () => {
  const { enabled } = await state();
  await chrome.storage.local.set({ enabled: !enabled });
  await paintIcon();
});

// ---------- обновления ----------
async function checkDisk() {
  try {
    const disk = await readJson(chrome.runtime.getURL('manifest.json'));
    if (newer(disk.version, running())) chrome.runtime.reload();
  } catch (_) {}
}
async function checkRemote() {
  try {
    const remote = await readJson(REMOTE + '?t=' + Date.now());
    await chrome.storage.local.set({ remoteVersion: remote.version });
  } catch (_) {}
  await paintIcon();
}

// ---------- «телефонный» TikTok во вкладках с колонкой ----------
function mobileUA() {
  return navigator.userAgent
    .replace(/\((?:Windows|Macintosh|X11)[^)]*\)/, '(Linux; Android 10; K)')
    .replace(/ Safari\//, ' Mobile Safari/');
}
async function setMobileTabs(change) {
  const rules = await chrome.declarativeNetRequest.getSessionRules();
  const old = rules.find(r => r.id === MOBILE_RULE_ID);
  const tabs = new Set(old?.condition?.tabIds || []);
  change(tabs);
  const add = tabs.size ? [{
    id: MOBILE_RULE_ID,
    priority: 1,
    action: {
      type: 'modifyHeaders',
      requestHeaders: [
        { header: 'user-agent', operation: 'set', value: mobileUA() },
        { header: 'sec-ch-ua-mobile', operation: 'set', value: '?1' },
        { header: 'sec-ch-ua-platform', operation: 'set', value: '"Android"' },
      ],
    },
    condition: { requestDomains: ['tiktok.com', 'tiktokv.com'], tabIds: [...tabs] },
  }] : [];
  await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds: [MOBILE_RULE_ID], addRules: add });
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'tiktok-feed' || !(sender.tab?.id >= 0)) return;
  setMobileTabs(t => t.add(sender.tab.id)).then(() => reply(true), () => reply(false));
  return true;
});
chrome.tabs.onRemoved.addListener(id => { setMobileTabs(t => t.delete(id)).catch(() => {}); });

// ---------- расписание ----------
chrome.alarms.create('disk', { periodInMinutes: 1 });
chrome.alarms.create('remote', { periodInMinutes: 60 });
chrome.alarms.onAlarm.addListener(a => (a.name === 'disk' ? checkDisk() : checkRemote()));
chrome.runtime.onStartup.addListener(checkRemote);
chrome.runtime.onInstalled.addListener(checkRemote);
paintIcon();
