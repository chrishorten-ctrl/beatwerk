// Beatwerk als eigenständige Windows-App (Electron).
// - Passwort-Sperre beim Start (das Passwort legt der Nutzer selbst fest; gespeichert wird nur ein scrypt-Hash)
// - Automatische Updates: die Web-App (Ordner "web") wird beim Start mit dem öffentlichen GitHub-Projekt abgeglichen
// - Die Web-App läuft über das eigene Protokoll app://beatwerk/, damit Worker, WebAssembly und IndexedDB funktionieren
const { app, BrowserWindow, protocol, session, shell, Menu, ipcMain } = require('electron');
const path = require('path'), fs = require('fs'), crypto = require('crypto');

const UPDATE_BASE = process.env.BEATWERK_UPDATE_URL || 'https://raw.githubusercontent.com/chrishorten-ctrl/beatwerk/main/web/';
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);
if (!app.requestSingleInstanceLock()) app.quit();

const BUNDLED = path.join(__dirname, 'web');
const UD = () => app.getPath('userData');
const LIVE = () => path.join(UD(), 'web');            // per Update geladene Version
const LOCK = () => path.join(UD(), 'lock.json');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.css': 'text/css' };

const readJson = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch (e) { return null } };
const verNum = m => (m && m.version) || 0;
// Die neuere von "mitgeliefert" und "per Update geladen" verwenden
function webRoot() { const a = readJson(path.join(BUNDLED, 'manifest.json')), b = readJson(path.join(LIVE(), 'manifest.json')); return b && verNum(b) > verNum(a) && fs.existsSync(path.join(LIVE(), 'index.html')) ? LIVE() : BUNDLED; }

let unlocked = false, win = null;

// ---------- Passwort ----------
const hash = (pw, salt) => crypto.scryptSync(String(pw), Buffer.from(salt, 'hex'), 64).toString('hex');
ipcMain.handle('lock:state', () => (readJson(LOCK()) ? 'set' : 'new'));
ipcMain.handle('lock:set', (e, pw) => {
  if (readJson(LOCK())) return { ok: false, msg: 'Es gibt schon ein Passwort.' };
  if (typeof pw !== 'string' || pw.length < 4) return { ok: false, msg: 'Mindestens 4 Zeichen.' };
  const salt = crypto.randomBytes(16).toString('hex');
  fs.mkdirSync(UD(), { recursive: true }); fs.writeFileSync(LOCK(), JSON.stringify({ salt, hash: hash(pw, salt) }));
  unlocked = true; openApp(); return { ok: true };
});
let fails = 0, waitUntil = 0;
ipcMain.handle('lock:check', async (e, pw) => {
  const L = readJson(LOCK()); if (!L) return { ok: false, msg: 'Kein Passwort gesetzt.' };
  if (Date.now() < waitUntil) return { ok: false, msg: 'Zu viele Versuche – bitte kurz warten.' };
  const ok = crypto.timingSafeEqual(Buffer.from(hash(pw, L.salt), 'hex'), Buffer.from(L.hash, 'hex'));
  if (!ok) { fails++; if (fails >= 5) { waitUntil = Date.now() + 30000; fails = 0 } await new Promise(r => setTimeout(r, 600)); return { ok: false, msg: 'Falsches Passwort.' } }
  fails = 0; unlocked = true; openApp(); return { ok: true };
});
ipcMain.handle('lock:change', (e, oldPw, newPw) => {
  const L = readJson(LOCK()); if (!L || hash(oldPw, L.salt) !== L.hash) return { ok: false, msg: 'Altes Passwort stimmt nicht.' };
  if (typeof newPw !== 'string' || newPw.length < 4) return { ok: false, msg: 'Mindestens 4 Zeichen.' };
  const salt = crypto.randomBytes(16).toString('hex'); fs.writeFileSync(LOCK(), JSON.stringify({ salt, hash: hash(newPw, salt) })); return { ok: true };
});
ipcMain.handle('app:lock', () => { unlocked = false; win && win.loadFile(path.join(__dirname, 'lock.html')); });
ipcMain.handle('app:info', () => ({ version: verNum(readJson(path.join(webRoot(), 'manifest.json'))), shell: app.getVersion() }));
ipcMain.handle('app:reload', () => { if (unlocked && win) win.loadURL('app://beatwerk/index.html'); });

function openApp() { if (win && unlocked) win.loadURL('app://beatwerk/index.html'); }

// ---------- Updates ----------
async function fetchBuf(url) { const r = await fetch(url + (url.includes('?') ? '&' : '?') + 't=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error(r.status + ' ' + url); return Buffer.from(await r.arrayBuffer()); }
async function checkUpdate() {
  try {
    const remote = JSON.parse((await fetchBuf(UPDATE_BASE + 'manifest.json')).toString('utf8'));
    const curRoot = webRoot(), cur = readJson(path.join(curRoot, 'manifest.json')) || {};
    if (verNum(remote) <= verNum(cur)) return;
    const tmp = path.join(UD(), 'web-neu'); fs.rmSync(tmp, { recursive: true, force: true });
    for (const [rel, sha] of Object.entries(remote.files || {})) {
      if (rel.includes('..')) continue;
      const dst = path.join(tmp, rel); fs.mkdirSync(path.dirname(dst), { recursive: true });
      const old = path.join(curRoot, rel);
      if (cur.files && cur.files[rel] === sha && fs.existsSync(old)) { fs.copyFileSync(old, dst); continue; }
      const data = await fetchBuf(UPDATE_BASE + rel.split('/').map(encodeURIComponent).join('/'));
      if (crypto.createHash('sha256').update(data).digest('hex') !== sha) throw new Error('Prüfsumme falsch: ' + rel);
      fs.writeFileSync(dst, data);
    }
    fs.writeFileSync(path.join(tmp, 'manifest.json'), JSON.stringify(remote));
    fs.rmSync(LIVE(), { recursive: true, force: true }); fs.renameSync(tmp, LIVE());
    if (win && unlocked) win.webContents.send('update:ready', { version: remote.version, notes: remote.notes || '' });
  } catch (e) { console.log('Update-Prüfung:', e.message); }
}

// ---------- Fenster ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, title: 'Beatwerk', backgroundColor: '#1f2427', autoHideMenuBar: true,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, preload: path.join(__dirname, 'preload.js') }
  });
  win.loadFile(path.join(__dirname, 'lock.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://') && !url.startsWith('file://')) { e.preventDefault(); if (/^https:\/\//.test(url)) shell.openExternal(url); } });
}
function shortcuts() {
  // Beim ersten Start Verknüpfungen auf dem Desktop und im Startmenü anlegen
  if (process.platform !== 'win32') return; const flag = path.join(UD(), 'shortcuts.done'); if (fs.existsSync(flag)) return;
  try {
    const opts = { target: process.execPath, description: 'Beatwerk', icon: process.execPath, iconIndex: 0 };
    shell.writeShortcutLink(path.join(app.getPath('desktop'), 'Beatwerk.lnk'), 'create', opts);
    const sm = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs'); fs.mkdirSync(sm, { recursive: true });
    shell.writeShortcutLink(path.join(sm, 'Beatwerk.lnk'), 'create', opts); fs.writeFileSync(flag, '1');
  } catch (e) { }
}

app.whenReady().then(() => {
  protocol.handle('app', async (req) => {
    if (!unlocked) return new Response('Gesperrt', { status: 403 });
    let p = decodeURIComponent(new URL(req.url).pathname); if (!p || p === '/') p = '/index.html';
    const root = webRoot(), file = path.normalize(path.join(root, p));
    if (!file.startsWith(root)) return new Response('Nicht erlaubt', { status: 403 });
    try { return new Response(await fs.promises.readFile(file), { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } }); }
    catch (e) { return new Response('Nicht gefunden', { status: 404 }); }
  });
  const allow = new Set(['media', 'midi', 'midiSysex', 'clipboard-sanitized-write', 'fullscreen']);
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(unlocked && allow.has(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => unlocked && allow.has(perm));
  Menu.setApplicationMenu(null);
  shortcuts(); createWindow(); checkUpdate(); setInterval(checkUpdate, 30 * 60 * 1000);
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
});
app.on('window-all-closed', () => app.quit());
