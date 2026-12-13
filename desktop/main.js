'use strict';
const { app, BrowserWindow, Menu, dialog, shell, ipcMain, protocol, safeStorage } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os'), { spawn } = require('child_process');
const hot = require('./lib/hot');

const REPO = process.env.OPENTGA_REPO || 'thomasschoenberger111-code/OpenTGA';
const SCHEME = 'opentga';
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

let win = null, current = null;
const userDir = () => app.getPath('userData'), hotDir = () => path.join(userDir(), 'app'), cfgFile = () => path.join(userDir(), 'config.json');
const bundled = () => {
  const dir = path.join(__dirname, 'app');
  let version = 'app-dev'; try { version = JSON.parse(fs.readFileSync(path.join(dir, 'app-version.json'), 'utf8')).version; } catch (e) { /* dev */ }
  return { file: path.join(dir, 'OpenTGA.html'), version };
};

// ---- settings: window position and the update token (encrypted with Windows' own key store) --------------------------
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgFile(), 'utf8')); } catch (e) { return {}; } }
function writeCfg(c) { try { fs.mkdirSync(userDir(), { recursive: true }); fs.writeFileSync(cfgFile(), JSON.stringify(c)); } catch (e) { /* not critical */ } }
function getToken() {
  if (process.env.OPENTGA_UPDATE_TOKEN) return process.env.OPENTGA_UPDATE_TOKEN;
  const c = readCfg();
  try { if (c.tokenEnc && safeStorage.isEncryptionAvailable()) return safeStorage.decryptString(Buffer.from(c.tokenEnc, 'base64')); } catch (e) { /* unreadable: ask again */ }
  return '';
}
function setToken(t) {
  const c = readCfg(); delete c.token; delete c.tokenEnc;
  if (t) { if (safeStorage.isEncryptionAvailable()) c.tokenEnc = safeStorage.encryptString(t).toString('base64'); else c.token = t; }
  writeCfg(c);
}
function askToken(parent) {
  return new Promise(resolve => {
    const w = new BrowserWindow({ parent, modal: !!parent, width: 560, height: 330, resizable: false, minimizable: false, maximizable: false, title: 'Update-Zugang',
      webPreferences: { preload: path.join(__dirname, 'ask-preload.js'), contextIsolation: true, sandbox: true } });
    w.removeMenu(); let done = false;
    const fin = v => { if (!done) { done = true; ipcMain.removeAllListeners('ask:result'); resolve(v); } };
    ipcMain.once('ask:result', (e, v) => { fin(typeof v === 'string' ? v.trim() : null); w.close(); });
    w.on('closed', () => fin(null));
    w.loadFile(path.join(__dirname, 'ask.html'));
  });
}

// ---- updates ------------------------------------------------------------------------------------------------------------
const ctx = () => ({ repo: REPO, token: getToken(), fetchImpl: fetch });
const say = (message, detail, type = 'info') => dialog.showMessageBox(win, { type, message, detail, buttons: ['OK'], title: 'OpenTGA' });

async function checkApp(manual) {
  try {
    const res = await hot.checkApp({ ...ctx(), dir: hotDir(), currentVersion: current.version });
    if (res.status === 'updated') {
      const r = await dialog.showMessageBox(win, { type: 'info', title: 'OpenTGA', message: 'Neue Programmversion geladen: ' + res.version,
        detail: 'Jetzt neu laden? Das Projekt vorher bitte speichern.', buttons: ['Jetzt neu laden', 'Später'], defaultId: 1, cancelId: 1 });
      current = hot.chooseApp(hotDir(), bundled());
      if (r.response === 0) win.webContents.reloadIgnoringCache();
    } else if (manual) await say(res.status === 'none' ? 'Keine Updates veröffentlicht.' : 'Das Programm ist aktuell.', 'Version ' + current.version);
  } catch (e) { if (manual) await say('Update-Prüfung fehlgeschlagen', String(e.message || e), 'warning'); else console.error('update check:', e.message); }
}
async function checkShell(manual) {
  try {
    const found = await hot.checkShell({ ...ctx(), currentVersion: app.getVersion() });
    if (found.status !== 'available') { if (manual) await say('Die Programm-Hülle ist aktuell.', 'Version ' + app.getVersion()); return; }
    const r = await dialog.showMessageBox(win, { type: 'question', title: 'OpenTGA', message: 'Neue Installation verfügbar: ' + found.version,
      detail: 'Die Hülle (Fenster, Updater) wird neu installiert. Ihre Projekte bleiben erhalten. OpenTGA startet danach von selbst.', buttons: ['Jetzt installieren', 'Später'], defaultId: 1, cancelId: 1 });
    if (r.response !== 0) return;
    const file = await hot.downloadShell({ found, token: getToken(), fetchImpl: fetch, tmpDir: os.tmpdir() });
    spawn(file, ['/S', '--updated', '--force-run'], { detached: true, stdio: 'ignore' }).unref();
    app.quit();
  } catch (e) { if (manual) await say('Installer-Update fehlgeschlagen', String(e.message || e), 'warning'); else console.error('shell check:', e.message); }
}
async function setupAccess() {
  const t = await askToken(win);
  if (t === null) return;
  setToken(t);
  await say(t ? 'Update-Zugang gespeichert.' : 'Update-Zugang entfernt.', t ? 'Die Updates werden jetzt geprüft.' : '');
  if (t) { await checkApp(true); }
}

// ---- window ---------------------------------------------------------------------------------------------------------------
function buildMenu() {
  const T = [
    { label: 'Datei', submenu: [{ label: 'Neu laden', accelerator: 'CmdOrCtrl+R', click: () => win && win.webContents.reload() }, { type: 'separator' }, { role: 'quit', label: 'Beenden' }] },
    { label: 'Bearbeiten', submenu: [{ role: 'undo', label: 'Rückgängig' }, { role: 'redo', label: 'Wiederholen' }, { type: 'separator' }, { role: 'cut', label: 'Ausschneiden' }, { role: 'copy', label: 'Kopieren' }, { role: 'paste', label: 'Einfügen' }, { role: 'selectAll', label: 'Alles auswählen' }] },
    { label: 'Ansicht', submenu: [{ role: 'togglefullscreen', label: 'Vollbild' }, { role: 'resetZoom', label: 'Zoom 100 %' }, { role: 'zoomIn', label: 'Vergrößern' }, { role: 'zoomOut', label: 'Verkleinern' }] },
    { label: 'Hilfe', submenu: [
      { label: 'Nach Programm-Updates suchen', click: () => checkApp(true) },
      { label: 'Nach Installer-Update suchen', click: () => checkShell(true) },
      { label: 'Update-Zugang einrichten…', click: setupAccess },
      { type: 'separator' },
      { label: 'Auf mitgelieferte Version zurücksetzen', click: async () => {
        const r = await dialog.showMessageBox(win, { type: 'question', message: 'Heruntergeladene Updates verwerfen?', detail: 'OpenTGA startet mit der Version aus der Installation. Projekte bleiben erhalten.', buttons: ['Zurücksetzen', 'Abbrechen'], defaultId: 1, cancelId: 1 });
        if (r.response === 0) { hot.rollbackApp(hotDir()); current = hot.chooseApp(hotDir(), bundled()); win.webContents.reloadIgnoringCache(); }
      } },
      { label: 'Datenordner öffnen', click: () => shell.openPath(userDir()) },
      { label: 'Entwicklerwerkzeuge', accelerator: 'F12', click: () => win && win.webContents.toggleDevTools() },
      { type: 'separator' },
      { label: 'Über OpenTGA', click: () => say('OpenTGA', `Programm ${current.version}${current.source === 'update' ? ' (Update)' : ''}\nHülle ${app.getVersion()}\nRepository ${REPO}`) },
    ] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(T));
}

function createWindow() {
  const c = readCfg(), b = c.bounds || {};
  win = new BrowserWindow({ width: b.width || 1400, height: b.height || 900, x: b.x, y: b.y, minWidth: 900, minHeight: 600, backgroundColor: '#14161c', show: false, title: 'OpenTGA',
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } });
  if (c.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
  const save = () => { if (win && !win.isDestroyed()) writeCfg({ ...readCfg(), bounds: win.isMaximized() ? (readCfg().bounds || b) : win.getBounds(), maximized: win.isMaximized() }); };
  win.on('close', save);
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(SCHEME + '://')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  win.webContents.on('render-process-gone', async () => { await say('OpenTGA ist abgestürzt.', 'Die Seite wird neu geladen. Wenn es nach einem Update passiert: Hilfe → Auf mitgelieferte Version zurücksetzen.', 'error'); win.webContents.reload(); });
  win.loadURL(SCHEME + '://app/');
  win.on('closed', () => { win = null; });
}

const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    current = hot.chooseApp(hotDir(), bundled());
    // the app is served from a fixed address, so the browser storage (projects) stays the same across updates and install folders
    protocol.handle(SCHEME, req => {
      const u = new URL(req.url);
      if (u.hostname === 'app' && (u.pathname === '/' || u.pathname === '/index.html'))
        return new Response(fs.readFileSync(current.file), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      return new Response('Not found', { status: 404 });
    });
    buildMenu(); createWindow();
    if (app.isPackaged) setTimeout(async () => { await checkApp(false); await checkShell(false); }, 4000);
  });
  app.on('window-all-closed', () => app.quit());
}
