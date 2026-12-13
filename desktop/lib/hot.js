'use strict';
// Update logic without Electron: finds releases on GitHub, loads the new app file (hot update) or the installer (shell update).
// Everything that touches the network goes through the passed fetch function, so it can be tested.
const fs = require('fs'), path = require('path'), crypto = require('crypto');

const API = 'https://api.github.com';

function verParts(v) { return (String(v || '').match(/\d+/g) || []).map(Number); }
function cmpVersion(a, b) {
  const x = verParts(a), y = verParts(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
  return 0;
}
// the newest release whose tag starts with prefix ("app-" = hot update, "v" = shell/installer); drafts are ignored
function pickRelease(list, prefix) {
  const ok = (Array.isArray(list) ? list : []).filter(r => r && !r.draft && typeof r.tag_name === 'string' && r.tag_name.startsWith(prefix) && Array.isArray(r.assets));
  ok.sort((a, b) => cmpVersion(b.tag_name, a.tag_name));
  return ok[0] || null;
}
const sha256Hex = buf => crypto.createHash('sha256').update(buf).digest('hex');
const sha512B64 = buf => crypto.createHash('sha512').update(buf).digest('base64');

function headers(token, accept) {
  const h = { 'User-Agent': 'OpenTGA-Desktop', Accept: accept || 'application/vnd.github+json' };
  if (token) h.Authorization = 'Bearer ' + token;
  return h;
}
async function getJson(f, url, token) {
  const r = await f(url, { headers: headers(token) });
  if (!r.ok) throw new Error(`GitHub ${r.status} (${url.replace(API, '')})${r.status === 404 && !token ? ' - privates Repository: Update-Zugang einrichten' : ''}`);
  return r.json();
}
async function getAsset(f, asset, token) { // the API URL of the asset also works for private repositories
  const r = await f(asset.url, { headers: headers(token, 'application/octet-stream'), redirect: 'follow' });
  if (!r.ok) throw new Error(`Download ${asset.name}: ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
const releases = (f, repo, token) => getJson(f, `${API}/repos/${repo}/releases?per_page=30`, token);

// ---- hot update of the app file -------------------------------------------------------------------------------------
function readMeta(dir) { try { return JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8')); } catch (e) { return null; } }

// which app file to start: the downloaded one if it is newer than the bundled one and intact, otherwise the bundled one
function chooseApp(dir, bundled) {
  try {
    const meta = readMeta(dir), file = path.join(dir, 'OpenTGA.html');
    if (meta && cmpVersion(meta.version, bundled.version) > 0 && fs.existsSync(file) && sha256Hex(fs.readFileSync(file)) === meta.sha256)
      return { file, version: meta.version, source: 'update' };
  } catch (e) { /* damaged: fall back */ }
  return { file: bundled.file, version: bundled.version, source: 'bundled' };
}
function looksLikeApp(buf) { return buf.length > 100000 && buf.slice(0, 4000).toString('utf8').includes('<title>OpenTGA'); }

async function checkApp({ repo, token, fetchImpl, dir, currentVersion }) {
  const rel = pickRelease(await releases(fetchImpl, repo, token), 'app-');
  if (!rel) return { status: 'none' };
  if (cmpVersion(rel.tag_name, currentVersion) <= 0) return { status: 'current', version: currentVersion };
  const html = rel.assets.find(a => a.name === 'OpenTGA.html'), info = rel.assets.find(a => a.name === 'app-version.json');
  if (!html || !info) throw new Error('Release ' + rel.tag_name + ' enthaelt OpenTGA.html / app-version.json nicht');
  const meta = JSON.parse((await getAsset(fetchImpl, info, token)).toString('utf8')), buf = await getAsset(fetchImpl, html, token);
  if (sha256Hex(buf) !== meta.sha256) throw new Error('Pruefsumme der neuen Programmdatei stimmt nicht - nicht uebernommen');
  if (!looksLikeApp(buf)) throw new Error('Die neue Datei sieht nicht wie OpenTGA aus - nicht uebernommen');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'OpenTGA.html'), tmp = file + '.tmp';
  fs.writeFileSync(tmp, buf);
  if (fs.existsSync(file)) fs.copyFileSync(file, path.join(dir, 'OpenTGA.prev.html'));
  fs.renameSync(tmp, file);
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ version: rel.tag_name, sha256: meta.sha256, installed: new Date().toISOString() }));
  return { status: 'updated', version: rel.tag_name, notes: rel.body || '' };
}
function rollbackApp(dir) { // back to the bundled version
  for (const n of ['OpenTGA.html', 'OpenTGA.prev.html', 'OpenTGA.html.tmp', 'meta.json']) { try { fs.unlinkSync(path.join(dir, n)); } catch (e) { /* not there */ } }
}

// ---- shell update (installer) -----------------------------------------------------------------------------------------
function parseLatestYml(text, fileName) { // electron-builder's latest.yml: the sha512 that belongs to one file
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/url:\s*(\S+)/);
    if (m && m[1] === fileName) for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) { const s = lines[j].match(/sha512:\s*(\S+)/); if (s) return s[1]; }
  }
  return null;
}
async function checkShell({ repo, token, fetchImpl, currentVersion }) {
  const rel = pickRelease(await releases(fetchImpl, repo, token), 'v');
  if (!rel) return { status: 'none' };
  if (cmpVersion(rel.tag_name, currentVersion) <= 0) return { status: 'current', version: currentVersion };
  const exe = rel.assets.find(a => /^OpenTGA-Setup-.*\.exe$/.test(a.name)), yml = rel.assets.find(a => a.name === 'latest.yml');
  if (!exe || !yml) return { status: 'none' };
  return { status: 'available', version: rel.tag_name, exe, yml, notes: rel.body || '' };
}
async function downloadShell({ found, token, fetchImpl, tmpDir }) {
  const sum = parseLatestYml((await getAsset(fetchImpl, found.yml, token)).toString('utf8'), found.exe.name), buf = await getAsset(fetchImpl, found.exe, token);
  if (!sum) throw new Error('latest.yml enthaelt keine Pruefsumme fuer ' + found.exe.name);
  if (sha512B64(buf) !== sum) throw new Error('Pruefsumme des Installers stimmt nicht - nicht ausgefuehrt');
  const file = path.join(tmpDir, found.exe.name); fs.writeFileSync(file, buf);
  return file;
}

module.exports = { cmpVersion, pickRelease, sha256Hex, sha512B64, chooseApp, checkApp, rollbackApp, readMeta, parseLatestYml, checkShell, downloadShell, looksLikeApp };
