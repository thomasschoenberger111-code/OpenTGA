// Update logic with a faked GitHub:  node --test desktop/test/
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const H = require('../lib/hot.js');

const HTML = Buffer.from('<!doctype html><html><head><title>OpenTGA</title></head><body>' + 'x'.repeat(120000) + '</body></html>');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'otga-'));
const asset = (name, data) => ({ name, url: 'https://api.github.com/assets/' + name, data });
function fakeGitHub(rels, calls = []) {
  return async (url, opt = {}) => {
    calls.push({ url, auth: opt.headers && opt.headers.Authorization });
    const ok = (body, json) => ({ ok: true, status: 200, json: async () => body, arrayBuffer: async () => { const b = Buffer.from(body); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); } });
    if (url.includes('/releases?')) return ok(rels.map(r => ({ ...r, assets: r.assets.map(({ name, url: u }) => ({ name, url: u })) })));
    for (const r of rels) for (const a of r.assets) if (a.url === url) return ok(a.data);
    return { ok: false, status: 404 };
  };
}
const appRelease = (tag, html = HTML) => ({ tag_name: tag, draft: false, prerelease: true, body: 'notes', assets: [
  asset('OpenTGA.html', html), asset('app-version.json', Buffer.from(JSON.stringify({ version: tag, sha256: H.sha256Hex(html) }))) ] });

test('version order: dates and counters, installer versions, dev builds', () => {
  assert.equal(H.cmpVersion('app-20261213.2', 'app-20261213.10'), -1);
  assert.equal(H.cmpVersion('app-20261214.0', 'app-20261213.9'), 1);
  assert.equal(H.cmpVersion('v1.2.0', '1.10.0'), -1);
  assert.equal(H.cmpVersion('app-dev', 'app-20261213.1'), -1);
  assert.equal(H.cmpVersion('v1.0.0', '1.0.0'), 0);
});

test('release selection: right prefix, no drafts, newest first', () => {
  const l = [{ tag_name: 'app-1.1', assets: [] }, { tag_name: 'app-1.3', draft: true, assets: [] }, { tag_name: 'v2.0.0', assets: [] }, { tag_name: 'app-1.2', assets: [] }];
  assert.equal(H.pickRelease(l, 'app-').tag_name, 'app-1.2');
  assert.equal(H.pickRelease(l, 'v').tag_name, 'v2.0.0');
  assert.equal(H.pickRelease([], 'app-'), null);
});

test('hot update: downloads, checks the checksum, keeps the previous file, is chosen at the next start', async () => {
  const dir = tmp(), bundledFile = path.join(dir, 'bundled.html'); fs.writeFileSync(bundledFile, 'old');
  const bundled = { file: bundledFile, version: 'app-20261201.0' }, calls = [];
  const rel = [appRelease('app-20261213.1')];
  const r = await H.checkApp({ repo: 'o/r', token: 'tok', fetchImpl: fakeGitHub(rel, calls), dir: path.join(dir, 'hot'), currentVersion: bundled.version });
  assert.equal(r.status, 'updated');
  assert.ok(calls.every(c => c.auth === 'Bearer tok'));
  const c = H.chooseApp(path.join(dir, 'hot'), bundled);
  assert.equal(c.source, 'update'); assert.equal(c.version, 'app-20261213.1'); assert.deepEqual(fs.readFileSync(c.file), HTML);
  // same version again: nothing to do
  assert.equal((await H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub(rel), dir: path.join(dir, 'hot'), currentVersion: c.version })).status, 'current');
  // next update keeps the previous file
  const html2 = Buffer.concat([HTML, Buffer.from('<!--2-->')]);
  await H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub([appRelease('app-20261214.1', html2)]), dir: path.join(dir, 'hot'), currentVersion: c.version });
  assert.deepEqual(fs.readFileSync(path.join(dir, 'hot', 'OpenTGA.prev.html')), HTML);
  assert.deepEqual(fs.readFileSync(path.join(dir, 'hot', 'OpenTGA.html')), html2);
});

test('a wrong checksum or a foreign file is not taken over', async () => {
  const dir = tmp(), bad = appRelease('app-20261213.1'); bad.assets[1] = asset('app-version.json', Buffer.from(JSON.stringify({ version: 'x', sha256: 'deadbeef' })));
  await assert.rejects(H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub([bad]), dir, currentVersion: 'app-dev' }), /Pruefsumme/);
  assert.ok(!fs.existsSync(path.join(dir, 'OpenTGA.html')));
  const alien = Buffer.from('<html><title>Other</title></html>' + 'x'.repeat(150000));
  await assert.rejects(H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub([appRelease('app-20261213.1', alien)]), dir, currentVersion: 'app-dev' }), /OpenTGA/);
});

test('a damaged downloaded file falls back to the bundled one; rollback removes the update', async () => {
  const dir = tmp(), bundled = { file: path.join(dir, 'b.html'), version: 'app-20261201.0' }; fs.writeFileSync(bundled.file, 'b');
  await H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub([appRelease('app-20261213.1')]), dir: path.join(dir, 'hot'), currentVersion: bundled.version });
  fs.appendFileSync(path.join(dir, 'hot', 'OpenTGA.html'), 'broken');
  assert.equal(H.chooseApp(path.join(dir, 'hot'), bundled).source, 'bundled');
  await H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub([appRelease('app-20261213.1')]), dir: path.join(dir, 'hot'), currentVersion: bundled.version });
  assert.equal(H.chooseApp(path.join(dir, 'hot'), bundled).source, 'update');
  H.rollbackApp(path.join(dir, 'hot'));
  assert.equal(H.chooseApp(path.join(dir, 'hot'), bundled).source, 'bundled');
  // an update older than a newer installation is ignored
  await H.checkApp({ repo: 'o/r', fetchImpl: fakeGitHub([appRelease('app-20261213.1')]), dir: path.join(dir, 'hot'), currentVersion: 'app-dev' });
  assert.equal(H.chooseApp(path.join(dir, 'hot'), { ...bundled, version: 'app-20261220.0' }).source, 'bundled');
});

test('shell update: finds the installer, checks sha512 from latest.yml', async () => {
  const exe = Buffer.from('MZ-installer-bytes'), name = 'OpenTGA-Setup-1.1.0.exe';
  const yml = `version: 1.1.0\nfiles:\n  - url: ${name}\n    sha512: ${H.sha512B64(exe)}\n    size: ${exe.length}\npath: ${name}\nsha512: ${H.sha512B64(exe)}\n`;
  const rel = { tag_name: 'v1.1.0', draft: false, assets: [asset(name, exe), asset('latest.yml', Buffer.from(yml))] };
  assert.equal((await H.checkShell({ repo: 'o/r', fetchImpl: fakeGitHub([rel]), currentVersion: '1.1.0' })).status, 'current');
  const found = await H.checkShell({ repo: 'o/r', fetchImpl: fakeGitHub([rel]), currentVersion: '1.0.0' });
  assert.equal(found.status, 'available'); assert.equal(found.version, 'v1.1.0');
  const dir = tmp(), file = await H.downloadShell({ found, fetchImpl: fakeGitHub([rel]), tmpDir: dir });
  assert.deepEqual(fs.readFileSync(file), exe);
  const bad = { ...rel, assets: [asset(name, Buffer.from('tampered')), asset('latest.yml', Buffer.from(yml))] };
  await assert.rejects(H.downloadShell({ found: await H.checkShell({ repo: 'o/r', fetchImpl: fakeGitHub([bad]), currentVersion: '1.0.0' }), fetchImpl: fakeGitHub([bad]), tmpDir: tmp() }), /Pruefsumme/);
  assert.equal(H.parseLatestYml(yml, 'other.exe'), null);
});

test('private repository without a token: the error says what to do', async () => {
  const f = async () => ({ ok: false, status: 404 });
  await assert.rejects(H.checkApp({ repo: 'o/r', fetchImpl: f, dir: tmp(), currentVersion: 'app-dev' }), /Update-Zugang/);
});
