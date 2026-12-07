// Обновления с GitHub.
// 1. Раз в час сверяет версию с manifest.json в репозитории — если там новее, на иконке «NEW».
// 2. Раз в минуту сверяет manifest.json на диске: если update.cmd уже скачал новые файлы — перезагружает расширение.

const REPO = 'dayoumau/plevantis-extensions';
const FOLDER = 'tiktok';
const REMOTE = `https://raw.githubusercontent.com/${REPO}/main/${FOLDER}/manifest.json`;

const running = () => chrome.runtime.getManifest().version;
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

async function checkDisk() {
  try {
    const disk = await readJson(chrome.runtime.getURL('manifest.json'));
    if (newer(disk.version, running())) chrome.runtime.reload();
  } catch (_) {}
}

async function checkRemote() {
  try {
    const remote = await readJson(REMOTE + '?t=' + Date.now());
    const has = newer(remote.version, running());
    await chrome.action.setBadgeText({ text: has ? 'NEW' : '' });
    await chrome.action.setBadgeBackgroundColor({ color: '#fe2c55' });
    await chrome.action.setTitle({
      title: has
        ? `${chrome.runtime.getManifest().name}: есть версия ${remote.version} (у вас ${running()}). Запустите update.cmd в папке расширений.`
        : `${chrome.runtime.getManifest().name} ${running()} — последняя версия`,
    });
  } catch (_) {}
}

chrome.alarms.create('disk', { periodInMinutes: 1 });
chrome.alarms.create('remote', { periodInMinutes: 60 });
chrome.alarms.onAlarm.addListener(a => (a.name === 'disk' ? checkDisk() : checkRemote()));
chrome.runtime.onStartup.addListener(checkRemote);
chrome.runtime.onInstalled.addListener(checkRemote);
chrome.action.onClicked.addListener(checkRemote);
