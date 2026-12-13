'use strict';
// Copies the built single-file app into desktop/app and writes its version + checksum.
// APP_VERSION is set by the release workflow (tag name); locally it is "app-dev".
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const src = path.join(__dirname, '..', '..', 'OpenTGA.html'), dir = path.join(__dirname, '..', 'app');
if (!fs.existsSync(src)) { console.error('OpenTGA.html fehlt - zuerst "python web/build.py" ausfuehren.'); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
const buf = fs.readFileSync(src);
fs.writeFileSync(path.join(dir, 'OpenTGA.html'), buf);
const info = { version: process.env.APP_VERSION || 'app-dev', sha256: crypto.createHash('sha256').update(buf).digest('hex'), size: buf.length };
fs.writeFileSync(path.join(dir, 'app-version.json'), JSON.stringify(info, null, 2));
console.log('App:', info.version, info.sha256.slice(0, 12), info.size, 'Bytes');
