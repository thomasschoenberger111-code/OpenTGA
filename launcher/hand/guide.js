// Illustrated guide of the hand control. Every page shows an animated hand next to a small house that reacts to it;
// with the camera on, the reader tries the movement right there and the house follows his own hand.
(function (root) {
  'use strict';
  // hand poses in palm units, seen like in a mirror (checked against the recogniser in gesture.test.js)
  const F = (a, b, c, e) => [a, b, c, e];
  const POSE = {
    open: [[0, 1], ...F([-.32, .78], [-.58, .5], [-.78, .25], [-.95, .02]), ...F([-.3, .02], [-.36, -.42], [-.39, -.7], [-.41, -.95]), ...F([-.06, -.05], [-.07, -.55], [-.07, -.86], [-.07, -1.12]), ...F([.17, 0], [.21, -.46], [.23, -.75], [.25, -1]), ...F([.37, .12], [.46, -.22], [.51, -.44], [.55, -.64])],
    pinch: [[0, 1], ...F([-.3, .78], [-.56, .5], [-.74, .2], [-.78, -.1]), ...F([-.3, .02], [-.5, -.36], [-.72, -.36], [-.8, -.16]), ...F([-.06, -.05], [-.04, -.55], [-.02, -.86], [0, -1.12]), ...F([.17, 0], [.25, -.46], [.3, -.74], [.34, -.98]), ...F([.37, .12], [.5, -.2], [.58, -.4], [.65, -.58])],
    fist: [[0, 1], ...F([-.3, .8], [-.5, .56], [-.42, .32], [-.1, .27]), ...F([-.32, .06], [-.34, -.2], [-.33, .02], [-.31, .24]), ...F([-.08, 0], [-.09, -.27], [-.09, -.03], [-.08, .22]), ...F([.16, .03], [.16, -.23], [.15, .01], [.14, .24]), ...F([.38, .12], [.39, -.1], [.37, .09], [.35, .28])],
  };
  const mix = (a, b, u) => a.map((p, i) => [p[0] + (b[i][0] - p[0]) * u, p[1] + (b[i][1] - p[1]) * u]);
  const ease = u => (u = Math.max(0, Math.min(1, u)), u * u * (3 - 2 * u));

  function drawHand(g, P, x, y, s, o) {
    o = o || {}; const X = p => x + (o.flip ? -p[0] : p[0]) * s, Y = p => y + (p[1] - .1) * s, line = '#6b4431', skin = o.ok === false ? '#e9b7a4' : '#f3c9a5', shade = '#e2ac84';
    const stroke = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w * s; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))); g.stroke(); };
    const e = 3.2 / s, wrist = [[.0, 1.02], [.0, 1.36]];
    g.save(); stroke(wrist, .5 + e, line); stroke(wrist, .5, skin);
    const palm = [P[0], [P[1][0] * .9, P[1][1]], P[5], P[9], P[13], P[17], [P[17][0] * .95, .7]];
    const poly = (c, w) => { g.beginPath(); palm.forEach((p, i) => i ? g.lineTo(X(p), Y(p)) : g.moveTo(X(p), Y(p))); g.closePath(); g.lineJoin = 'round'; g.lineWidth = w * s; g.strokeStyle = c; g.fillStyle = c; g.stroke(); g.fill(); };
    const fingers = [[17, 18, 19, 20, .2], [13, 14, 15, 16, .23], [9, 10, 11, 12, .24], [5, 6, 7, 8, .235]], bent = i => P[i + 3][1] > P[i + 1][1] + .1;
    const finger = ([a, b, c, d, w], col) => stroke([P[a], P[b], P[c], P[d]], w + (col === line ? e : 0), col), thumb = [P[1], P[2], P[3], P[4]];
    const straight = fingers.filter(f => !bent(f[0])), curl = fingers.filter(f => bent(f[0]));
    for (const f of straight) finger(f, line); poly(line, .3 + e); if (!curl.length || straight.length) { stroke(thumb, .27 + e, line); }
    poly(skin, .3); for (const f of straight) finger(f, skin); stroke(wrist, .46, skin);
    for (const f of curl) { finger(f, line); finger(f, skin); stroke([P[f[1]], P[f[2]]], .05, shade); }
    if (curl.length && !straight.length) stroke(thumb, .27 + e, line); if (curl.length && straight.length) stroke([P[2], P[3], P[4]], .25 + e, line);
    stroke(thumb, .27, skin); g.restore();
  }
  function arrow(g, x0, y0, x1, y1, c) { const a = Math.atan2(y1 - y0, x1 - x0); g.strokeStyle = g.fillStyle = c || '#06afce'; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1 - Math.cos(a) * 10, y1 - Math.sin(a) * 10); g.stroke(); g.beginPath(); g.moveTo(x1 + Math.cos(a) * 4, y1 + Math.sin(a) * 4); for (const q of [2.5, -2.5]) g.lineTo(x1 + Math.cos(a + q) * 17, y1 + Math.sin(a + q) * 17); g.closePath(); g.fill(); }
  // small house with roof, door and a pipe
  function drawHouse(g, cx, cy, R, v) {
    const cs = Math.cos(v.yaw), sn = Math.sin(v.yaw), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch), k = R * v.k, pr = p => { const x = p[0] * cs - p[1] * sn, y = p[0] * sn + p[1] * cs; return [cx + v.x + x * k, cy + v.y - (p[2] * cp + y * sp) * k, y * cp - p[2] * sp]; };
    const w = 1, d = .75, h = .45, t = 1, z = -.35, f = [];
    const add = (pts, c) => f.push([pts, c]), W = [[-w, -d], [w, -d], [w, d], [-w, d]];
    add([[-1.6, -1.3, z], [1.6, -1.3, z], [1.6, 1.3, z], [-1.6, 1.3, z]], '#a9c98d');
    [['#d9cdbb'], ['#c4b6a1'], ['#d9cdbb'], ['#c4b6a1']].forEach(([c], i) => { const a = W[i], b = W[(i + 1) % 4]; const q = [[...a, z], [...b, z], [...b, h], [...a, h]]; if (i % 2) q.splice(3, 0, [a[0], 0, t]); add(q, c); });
    add([[-.25, -d - .01, z], [.1, -d - .01, z], [.1, -d - .01, .25], [-.25, -d - .01, .25]], '#7d5a3c'); add([[.4, -d - .01, -.05], [.78, -d - .01, -.05], [.78, -d - .01, .25], [.4, -d - .01, .25]], '#8fc7dd');
    add([[-w - .08, -d - .08, h - .04], [w + .08, -d - .08, h - .04], [w + .08, 0, t], [-w - .08, 0, t]], '#b4483c'); add([[-w - .08, d + .08, h - .04], [w + .08, d + .08, h - .04], [w + .08, 0, t], [-w - .08, 0, t]], '#97392f');
    const S = f.map(([p, c]) => { const q = p.map(pr); let A = 0; q.forEach((a, i) => { const b = q[(i + 1) % q.length]; A += a[0] * b[1] - b[0] * a[1]; }); return { q, c, z: q.reduce((s, a) => s + a[2], 0) / q.length, A }; });
    const ground = S.shift(), paint = s => { g.beginPath(); s.q.forEach((a, i) => i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1])); g.closePath(); g.fillStyle = s.c; g.fill(); g.strokeStyle = 'rgba(40,30,25,.55)'; g.lineWidth = 1.4; g.stroke(); };
    paint(ground); S.sort((a, b) => b.z - a.z).forEach(paint);
  }

  const T = {
    ru: { title: 'Как двигать модель рукой', next: 'Дальше', back: 'Назад', end: 'Закрыть', demo: 'Показ', now: 'Попробуйте сейчас', off: 'Включите камеру на телефоне, и здесь можно будет сразу попробовать.', nohand: 'Покажите руку камере', see: 'Вижу: ', K: { open: 'раскрытая ладонь', pinch: 'пальцы соединены', fist: 'кулак' }, done: 'Получилось!', ph: ['Рука раскрыта: модель стоит', 'Сжали: модель схвачена', 'Ведём руку', 'Раскрыли: модель отпущена', 'Рука возвращается, модель стоит'], own: 'У вас записаны свои жесты, поэтому картинки могут не совпадать.', reset: 'Вернуть стандартные жесты', good: 'Правильно', bad: 'Неправильно',
      P: [['Поставьте телефон', 'Телефон стоит, а не лежит, и камера смотрит на ваши руки. До рук 50–80 см. Ладонь повёрнута к камере, свет падает спереди.'],
        ['Главное: схватил, потянул, отпустил', 'Сжатые пальцы держат модель, раскрытая ладонь отпускает. Пока ладонь раскрыта, модель стоит, как бы вы ни двигали рукой.', 'Соедините большой и указательный палец, потом раскройте ладонь.'],
        ['Вращать', 'Соедините большой и указательный палец, остальные держите прямо. Ведите руку вбок, чтобы повернуть, вверх или вниз, чтобы наклонить.', 'Соедините пальцы и медленно ведите руку вбок.'],
        ['Двигать', 'Сожмите одну руку в кулак и ведите её туда, куда нужно сдвинуть модель. Вторую руку уберите или раскройте.', 'Сожмите кулак и медленно ведите его вбок.'],
        ['Приблизить и отдалить', 'Сожмите обе руки в кулаки. Разводите их, и модель станет ближе. Сводите, и она станет дальше.', 'Сожмите оба кулака и медленно разведите их.'],
        ['Не хватает места? Переставьте руку', 'Рука дошла до края: раскройте ладонь, верните руку, снова сожмите и ведите дальше. Как мышка, которую переставляют на коврике.', 'Сделайте так два раза: сжать, провести, раскрыть.'],
        ['Частые ошибки', '']],
      E: [['Кулак вместо вращения', 'Для вращения средний, безымянный и мизинец должны быть прямыми.'], ['Вторая рука тоже сжата', 'Тогда меняется масштаб. Вторую руку уберите или раскройте.'], ['Рука у края картинки', 'Держите руку внутри светлой области и двигайте медленно.']] },
    de: { title: 'Das Modell mit der Hand bewegen', next: 'Weiter', back: 'Zurück', end: 'Schließen', demo: 'Vorführung', now: 'Jetzt ausprobieren', off: 'Kamera am Telefon einschalten, dann können Sie es hier gleich ausprobieren.', nohand: 'Zeigen Sie der Kamera Ihre Hand', see: 'Ich sehe: ', K: { open: 'offene Hand', pinch: 'Finger zusammen', fist: 'Faust' }, done: 'Geschafft!', ph: ['Hand offen: Modell steht', 'Geschlossen: Modell gegriffen', 'Hand führen', 'Geöffnet: Modell losgelassen', 'Hand zurück, Modell steht'], own: 'Sie haben eigene Gesten gespeichert, die Bilder können abweichen.', reset: 'Standardgesten wiederherstellen', good: 'Richtig', bad: 'Falsch',
      P: [['Telefon aufstellen', 'Das Telefon steht und liegt nicht, die Kamera sieht Ihre Hände. Abstand 50–80 cm. Handfläche zur Kamera, Licht von vorn.'],
        ['Das Wichtigste: greifen, ziehen, loslassen', 'Geschlossene Finger halten das Modell, die offene Hand lässt es los. Solange die Hand offen ist, bleibt das Modell stehen.', 'Daumen und Zeigefinger zusammen, dann die Hand öffnen.'],
        ['Drehen', 'Daumen und Zeigefinger zusammen, die anderen Finger gerade. Hand zur Seite führen dreht, nach oben oder unten kippt.', 'Finger zusammen und die Hand langsam zur Seite führen.'],
        ['Verschieben', 'Eine Hand zur Faust schließen und dorthin führen, wohin das Modell soll. Die andere Hand weg oder offen.', 'Faust machen und langsam zur Seite führen.'],
        ['Näher und weiter', 'Beide Hände zur Faust. Auseinander: Modell kommt näher. Zusammen: es geht weiter weg.', 'Beide Fäuste langsam auseinander führen.'],
        ['Kein Platz mehr? Hand umsetzen', 'Am Rand angekommen: Hand öffnen, zurückführen, wieder schließen und weiter. Wie eine Maus, die man umsetzt.', 'Zweimal: schließen, führen, öffnen.'],
        ['Häufige Fehler', '']],
      E: [['Faust statt Drehen', 'Zum Drehen müssen Mittel-, Ring- und kleiner Finger gerade sein.'], ['Zweite Hand auch geschlossen', 'Dann wird gezoomt. Zweite Hand wegnehmen oder öffnen.'], ['Hand am Bildrand', 'Hand im hellen Feld halten und langsam bewegen.']] },
    en: { title: 'Moving the model with your hand', next: 'Next', back: 'Back', end: 'Close', demo: 'Demo', now: 'Try it now', off: 'Turn on the camera on the phone and you can try it right here.', nohand: 'Show your hand to the camera', see: 'I see: ', K: { open: 'open hand', pinch: 'fingers together', fist: 'fist' }, done: 'Well done!', ph: ['Open hand: model stands still', 'Closed: model is grabbed', 'Move your hand', 'Opened: model is released', 'Hand goes back, model stands still'], own: 'You have saved your own gestures, so the pictures may differ.', reset: 'Restore standard gestures', good: 'Right', bad: 'Wrong',
      P: [['Set up the phone', 'The phone stands upright and the camera sees your hands. Distance 50–80 cm. Palm towards the camera, light from the front.'],
        ['The idea: grab, pull, let go', 'Closed fingers hold the model, the open hand lets go. While the hand is open, the model stays, however you move.', 'Put thumb and index finger together, then open your hand.'],
        ['Rotate', 'Thumb and index finger together, the other fingers straight. Move sideways to turn, up or down to tilt.', 'Fingers together and move your hand slowly sideways.'],
        ['Move', 'Make a fist with one hand and move it where the model should go. Keep the other hand away or open.', 'Make a fist and move it slowly sideways.'],
        ['Closer and farther', 'Make fists with both hands. Apart: the model comes closer. Together: it goes away.', 'Move both fists slowly apart.'],
        ['Out of space? Reposition your hand', 'At the edge: open your hand, bring it back, close it again and go on. Like lifting a mouse on its pad.', 'Do it twice: close, move, open.'],
        ['Common mistakes', '']],
      E: [['Fist instead of rotating', 'To rotate, keep the middle, ring and little finger straight.'], ['The other hand is closed too', 'Then it zooms. Take the other hand away or open it.'], ['Hand at the edge', 'Keep your hand inside the light area and move slowly.']] } };

  let A = null;
  const V0 = () => ({ yaw: .6, pitch: .42, x: 0, y: 0, k: 1 });
  function el(t, css, txt) { const e = document.createElement(t); if (css) e.style.cssText = css; if (txt) e.textContent = txt; return e; }
  // one demonstration: phases open, close, move, open, back; returns hands to draw and the state of the house
  function demo(page, ms) {
    const T0 = 6200, u = (ms % T0) / T0, close = ease((u - .1) / .08) - ease((u - .6) / .07), go = ease((u - .2) / .38), back = ease((u - .7) / .25), m = go - back, v = V0(), kind = page === 3 || page === 4 ? 'fist' : 'pinch';
    const ph = u < .1 ? 0 : u < .2 ? 1 : u < .6 ? 2 : u < .7 ? 3 : 4, P = mix(POSE.open, POSE[kind], close), H = [];
    if (page === 4) { H.push([P, -52 - 45 * m, 0, false], [P, 52 + 45 * m, 0, true]); v.k = .72 + .5 * go * (1 - 0) - (u > .95 ? .5 * ease((u - .95) / .05) : 0); }
    else {
      const second = page === 2 && Math.floor(ms / T0) % 2 === 1, dx = second ? 0 : -75 + 150 * m, dy = second ? 26 - 52 * m : 0; H.push([P, dx, dy, false]); const n = Math.floor(ms / T0);
      if (page === 3) { v.x = -45 + 95 * go; if (u > .95) v.x -= 95 * ease((u - .95) / .05); }
      else if (page === 1) v.yaw += .5 * go; else if (second) v.pitch += -.3 * go; else v.yaw += (page === 5 ? (n % 3 + go) * .9 : 1.25 * go);
      if (page !== 5 && u > .95) { const r = 1 - ease((u - .95) / .05), b = V0(); for (const k of ['yaw', 'pitch']) v[k] = b[k] + (v[k] - b[k]) * r; }
    }
    return { H, v, ph, m, second: page === 2 && Math.floor(ms / T0) % 2 === 1 };
  }
  function picture(g, W, H, page, ms, L) { // the still pages
    if (page === 0) {
      g.fillStyle = '#e4e7ec'; g.fillRect(40, H - 52, W - 80, 12); g.save(); g.translate(150, H - 52); g.rotate(-.12); g.fillStyle = '#22262e'; g.beginPath(); g.roundRect(-14, -150, 28, 150, 7); g.fill(); g.fillStyle = '#06afce'; g.beginPath(); g.arc(12, -132, 6, 0, 7); g.fill(); g.restore(); g.strokeStyle = '#8a92a0'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(138, H - 100); g.lineTo(100, H - 54); g.stroke();
      g.fillStyle = 'rgba(6,175,206,.13)'; g.beginPath(); g.moveTo(180, H - 182); g.lineTo(500, 14); g.lineTo(500, H - 62); g.closePath(); g.fill(); drawHand(g, POSE.open, 500 + 6 * Math.sin(ms / 500), H / 2 - 24, 62);
      g.strokeStyle = '#5b6270'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(170, H - 26); g.lineTo(500, H - 26); g.stroke(); g.setLineDash([]); g.fillStyle = '#16181d'; g.font = '600 17px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('50–80 cm', 335, H - 10);
    } else {
      const cw = W / 3; L.E.forEach((e, i) => { const x = cw * i + cw / 2, y = 112; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cw * i + 10, 10, cw - 20, H - 20, 12); g.fill();
        if (i === 0) { drawHand(g, POSE.fist, x - 50, y, 50, { ok: false }); drawHand(g, POSE.pinch, x + 50, y + 4, 50); } else if (i === 1) { drawHand(g, POSE.fist, x - 50, y, 50); drawHand(g, POSE.fist, x + 50, y, 50, { flip: true, ok: false }); } else { g.strokeStyle = '#06afce'; g.lineWidth = 2; g.strokeRect(cw * i + 22, 26, cw - 70, 162); g.save(); g.beginPath(); g.rect(cw * i + 10, 10, cw - 20, H - 20); g.clip(); drawHand(g, POSE.pinch, x + 74, y + 4, 44, { ok: false }); drawHand(g, POSE.pinch, x - 36, y + 4, 44); g.restore(); }
        const mark = (mx, ok) => { g.fillStyle = ok ? '#1a7f37' : '#c1121f'; g.beginPath(); g.arc(mx, 218, 12, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 13px system-ui'; g.textAlign = 'center'; g.fillText(ok ? '✓' : '✕', mx, 223); };
        if (i === 0) { mark(x - 50, false); mark(x + 50, true); } else if (i === 1) mark(x + 50, false); else { mark(x + 66, false); mark(x - 34, true); } }); }
  }
  function draw() {
    if (!A) return; A.raf = requestAnimationFrame(draw); const g = A.g, W = A.W, H = A.H, ms = performance.now() - A.t0, L = A.L, p = A.page; g.setTransform(A.d, 0, 0, A.d, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = '#eef1f4'; g.beginPath(); g.roundRect(0, 0, W, H, 14); g.fill();
    if (p === 0 || p === 6) { picture(g, W, H, p, ms, L); return; }
    const liveNow = A.live && Date.now() - A.live.at < 1200 && A.live.hands.length && A.tried, half = W / 2; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(10, 10, half - 15, H - 20, 10); g.fill(); g.beginPath(); g.roundRect(half + 5, 10, half - 15, H - 20, 10); g.fill();
    const D = demo(p, ms); let v = D.v; g.save(); g.beginPath(); g.rect(10, 10, half - 15, H - 20); g.clip(); const hx = half / 2 + 2, hy = H / 2 - 20;
    if (p === 4) { arrow(g, hx - 20, H - 42, hx - 100, H - 42); arrow(g, hx + 20, H - 42, hx + 100, H - 42); } else if (p !== 1) { if (D.second) arrow(g, half - 40, H - 74, half - 40, 56); else arrow(g, hx - 70, H - 42, hx + 78, H - 42); }
    for (const [P, dx, dy, fl] of D.H) drawHand(g, P, hx + dx, hy + dy - 8, p === 4 ? 46 : 56, { flip: fl }); g.restore();
    g.fillStyle = D.ph === 2 ? '#0a86a0' : '#5b6270'; g.font = '600 14px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(L.ph[D.ph], half / 2 + 2, H - 17);
    if (liveNow) v = A.v; g.save(); g.beginPath(); g.rect(half + 5, 10, half - 15, H - 20); g.clip(); drawHouse(g, half * 1.5 - 2, H / 2 + 6, 74, v); g.restore();
    g.fillStyle = liveNow ? '#0a86a0' : '#8a92a0'; g.font = '600 13px system-ui,sans-serif'; g.textAlign = 'left'; g.fillText(liveNow ? L.now : L.demo, half + 18, 32);
  }
  function page(n) {
    A.page = n; A.t0 = performance.now(); A.v = V0(); A.sum = 0; A.grabs = 0; A.shut = false; A.tried = false; const L = A.L, P = L.P[n]; A.head.textContent = P[0]; A.text.textContent = P[1]; A.text.style.display = P[1] ? '' : 'none'; A.err.textContent = ''; A.err.style.display = n === 6 ? 'grid' : 'none';
    if (n === 6) L.E.forEach(e => { const d = el('div'); d.appendChild(el('b', '', e[0])); d.appendChild(el('div', 'color:#5b6270;margin-top:3px', e[1])); A.err.appendChild(d); });
    A.task.textContent = P[2] || ''; A.tryBox.style.display = P[2] ? '' : 'none'; A.bar.style.width = '0'; A.back.style.visibility = n ? 'visible' : 'hidden'; A.next.textContent = n === 6 ? L.end : L.next;
    [...A.dots.children].forEach((d, i) => { d.style.background = i === n ? '#06afce' : A.ok[i] ? '#1a7f37' : '#cfd4dc'; }); status();
  }
  function status() {
    if (!A || !A.L.P[A.page][2]) return; const L = A.L, l = A.live, on = l && Date.now() - l.at < 1500; let s = L.off, c = '#5b6270';
    if (A.ok[A.page] && A.sum >= 1) { s = '✓ ' + L.done; c = '#1a7f37'; } else if (on) s = l.hands.length ? L.see + l.hands.map(k => L.K[k]).join(' + ') : L.nohand; A.stat.textContent = s; A.stat.style.color = c;
  }
  function feed(o) { // o: result of Control.update
    if (!A) return; A.live = { at: Date.now(), hands: (o.kinds || []) }; const p = A.page, v = A.v, on = o.mode !== 'none' && o.mode !== 'stop'; if (on) A.tried = true;
    v.yaw -= o.yaw; v.pitch = Math.max(.05, Math.min(1.4, v.pitch + o.pitch)); v.x = Math.max(-110, Math.min(110, v.x + o.px * .5)); v.y = Math.max(-80, Math.min(80, v.y + o.py * .5)); v.k = Math.max(.35, Math.min(2.1, v.k / o.zoom));
    if (on && !A.shut) A.grabs++; const opened = A.shut && !on; A.shut = on;
    if (p === 1) { if (A.grabs && opened) A.sum = 1; else if (on) A.sum = Math.max(A.sum, .5); } else if (p === 2) A.sum += (Math.abs(o.yaw) + Math.abs(o.pitch)) / 1.2; else if (p === 3) A.sum += Math.hypot(o.px, o.py) / 190; else if (p === 4) A.sum += Math.abs(Math.log(o.zoom)) / .5; else if (p === 5 && opened) A.sum = Math.min(1, A.sum + .5);
    if (A.sum >= 1 && A.L.P[p][2] && !A.ok[p]) { A.ok[p] = true; A.dots.children[p].style.background = '#1a7f37'; } A.bar.style.width = Math.min(100, A.sum * 100) + '%'; status();
  }
  function close() { if (!A) return; cancelAnimationFrame(A.raf); clearInterval(A.iv); A.box.remove(); const f = A.onClose; A = null; if (f) f(); }
  function open(opt) {
    close(); const L = T[(opt.lang || 'de').slice(0, 2)] || T.en, B = 'font:600 15px system-ui,sans-serif;padding:10px 22px;border-radius:10px;border:1px solid #cfd4dc;background:#fff;color:#16181d;cursor:pointer';
    const box = el('div', 'position:fixed;inset:0;z-index:2147483003;background:rgba(20,22,28,.45);display:grid;place-items:center;font:16px/1.45 system-ui,sans-serif;color:#16181d'), card = el('div', 'width:min(720px,94vw);max-height:94vh;overflow:auto;background:#fff;border-radius:18px;padding:20px 24px;box-shadow:0 18px 60px rgba(0,0,0,.35);box-sizing:border-box'); box.id = 'otga-guide'; box.appendChild(card);
    const top = el('div', 'display:flex;align-items:center;gap:10px;color:#5b6270;font-size:14px'), x = el('button', 'margin-left:auto;border:0;background:none;font-size:20px;cursor:pointer;color:#5b6270', '✕'); x.setAttribute('aria-label', L.end); x.onclick = close; top.appendChild(el('span', '', L.title)); top.appendChild(x); card.appendChild(top);
    const head = el('h2', 'margin:4px 0 10px;font-size:24px;line-height:1.2'), cv = el('canvas', 'width:100%;display:block'), text = el('p', 'margin:12px 0 0'), err = el('div', 'display:none;grid-template-columns:repeat(3,1fr);gap:14px;font-size:14px;margin-top:12px'); for (const e of [head, cv, text, err]) card.appendChild(e);
    const tryBox = el('div', 'margin-top:12px;padding:11px 14px;border-radius:12px;background:#e8f8fb'), task = el('div', 'margin-top:2px'), stat = el('div', 'font-weight:600;margin-top:6px;min-height:22px'), bw = el('div', 'height:7px;border-radius:4px;background:#cfe6eb;overflow:hidden;margin-top:6px'), bar = el('div', 'height:100%;width:0;background:#06afce;transition:width .15s'); bw.appendChild(bar); tryBox.appendChild(el('b', 'color:#0a86a0', L.now)); for (const e of [task, stat, bw]) tryBox.appendChild(e); card.appendChild(tryBox);
    if (opt.own) { const o = el('div', 'margin-top:10px;padding:10px 14px;border-radius:12px;background:#fff4e0;font-size:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap'), r = el('button', B + ';padding:6px 12px;font-size:13px', L.reset); r.onclick = () => { opt.reset(); o.remove(); }; o.appendChild(el('span', 'flex:1;min-width:220px', L.own)); o.appendChild(r); card.appendChild(o); }
    const foot = el('div', 'display:flex;align-items:center;gap:12px;margin-top:16px'), back = el('button', B, L.back), dots = el('div', 'flex:1;display:flex;justify-content:center;gap:8px'), next = el('button', B + ';background:#0a86a0;color:#fff;border-color:#0a86a0', L.next); L.P.forEach((q, i) => { const d = el('button', 'width:12px;height:12px;border-radius:6px;border:0;padding:0;cursor:pointer;background:#cfd4dc'); d.title = q[0]; d.setAttribute('aria-label', q[0]); d.onclick = () => page(i); dots.appendChild(d); }); back.onclick = () => page(Math.max(0, A.page - 1)); next.onclick = () => (A.page === 6 ? close() : page(A.page + 1)); next.id = 'otga-guide-next'; for (const e of [back, dots, next]) foot.appendChild(e); card.appendChild(foot);
    document.body.appendChild(box); const W = 672, H = 250, d = Math.min(3, (window.devicePixelRatio || 1) * 1.2); cv.width = W * d; cv.height = H * d; cv.style.aspectRatio = W + '/' + H;
    A = { box, L, head, text, err, tryBox, task, stat, bar, back, next, dots, g: cv.getContext('2d'), W, H, d, ok: {}, onClose: opt.onClose, live: null }; A.iv = setInterval(status, 700); page(0); draw();
  }
  const api = { open, close, feed, isOpen: () => !!A, POSE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.OtgaGuide = api;
})(typeof window !== 'undefined' ? window : globalThis);
