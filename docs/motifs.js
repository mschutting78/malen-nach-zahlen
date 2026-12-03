'use strict';
// Malen nach Zahlen – Bildgenerator
// Jedes Bild wird aus Bausteinen zusammengesetzt (Hintergrund, Hauptmotiv, Deko).
// Alle Formen werden direkt als Pfade in Bildkoordinaten (400 x 500) erzeugt.

const K = 0.5522847498;

const G = {
  ell(cx, cy, rx, ry, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const P = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
    const kx = rx * K, ky = ry * K;
    return [
      ['M', ...P(rx, 0)],
      ['C', ...P(rx, ky), ...P(kx, ry), ...P(0, ry)],
      ['C', ...P(-kx, ry), ...P(-rx, ky), ...P(-rx, 0)],
      ['C', ...P(-rx, -ky), ...P(-kx, -ry), ...P(0, -ry)],
      ['C', ...P(kx, -ry), ...P(rx, -ky), ...P(rx, 0)],
      ['Z']
    ];
  },
  circ(cx, cy, r) { return G.ell(cx, cy, r, r); },
  poly(pts) { return [['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p]), ['Z']]; },
  rect(x, y, w, h) { return G.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); },
  rrect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    const k = r * (1 - K);
    return [
      ['M', x + r, y], ['L', x + w - r, y], ['C', x + w - k, y, x + w, y + k, x + w, y + r],
      ['L', x + w, y + h - r], ['C', x + w, y + h - k, x + w - k, y + h, x + w - r, y + h],
      ['L', x + r, y + h], ['C', x + k, y + h, x, y + h - k, x, y + h - r],
      ['L', x, y + r], ['C', x, y + k, x + k, y, x + r, y], ['Z']
    ];
  },
  // Catmull-Rom-Kurve durch Punkte
  smooth(pts, closed = true, ten = 1) {
    const n = pts.length;
    const get = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
    const segs = [['M', ...pts[0]]];
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      segs.push(['C',
        p1[0] + (p2[0] - p0[0]) / 6 * ten, p1[1] + (p2[1] - p0[1]) / 6 * ten,
        p2[0] - (p3[0] - p1[0]) / 6 * ten, p2[1] - (p3[1] - p1[1]) / 6 * ten,
        p2[0], p2[1]]);
    }
    if (closed) segs.push(['Z']);
    return segs;
  },
  line(pts) { return [['M', ...pts[0]], ...pts.slice(1).map(p => ['L', ...p])]; },
  curve(pts) { return G.smooth(pts, false); },
  // Schlauchform entlang einer Mittellinie (Schwanz, Strohhalm, Stamm, Seegras)
  tube(pts, w0, w1 = w0) {
    const L = [], R = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len, ny = dx / len, w = (w0 + (w1 - w0) * i / (n - 1)) / 2;
      L.push([p[0] + nx * w, p[1] + ny * w]);
      R.push([p[0] - nx * w, p[1] - ny * w]);
    }
    return G.smooth([...L, ...R.reverse()], true, 0.8);
  },
  heart(cx, cy, s) {
    return [['M', cx, cy + s * 0.9],
      ['C', cx - s * 1.4, cy - s * 0.1, cx - s * 0.7, cy - s * 1.2, cx, cy - s * 0.42],
      ['C', cx + s * 0.7, cy - s * 1.2, cx + s * 1.4, cy - s * 0.1, cx, cy + s * 0.9], ['Z']];
  },
  starPts(cx, cy, R, r, n = 5, rot = -Math.PI / 2) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = rot + i * Math.PI / n, rr = i % 2 ? r : R;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    return pts;
  },
  xf(segs, t) {
    const { x = 0, y = 0, s = 1, fx = false, rot = 0 } = t;
    const c = Math.cos(rot), sn = Math.sin(rot);
    const P = (px, py) => { px *= (fx ? -1 : 1) * s; py *= s; return [x + px * c - py * sn, y + px * sn + py * c]; };
    return segs.map(sg => {
      if (sg[0] === 'Z') return sg;
      const out = [sg[0]];
      for (let i = 1; i < sg.length; i += 2) out.push(...P(sg[i], sg[i + 1]));
      return out;
    });
  },
  d(segs) {
    return segs.map(s => s[0] + (s.length > 1 ? s.slice(1).map(v => Math.round(v * 10) / 10).join(' ') : '')).join('');
  }
};

const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const C = {
  sky: '#8fd3ff', skyLight: '#cfefff', peach: '#ffd3a5', yellow: '#ffd93b', lemon: '#fff3a0',
  orange: '#ff9f43', red: '#ff5a5f', pink: '#ff9ecd', pinkLight: '#ffd6e7', purple: '#a77bff',
  lilac: '#d9ccff', blue: '#3b82f6', navy: '#2b4c9b', teal: '#2ec4b6', mint: '#c8f7dc',
  green: '#4caf50', lightgreen: '#a6e07a', darkgreen: '#2e7d32', brown: '#8d5a3b',
  lightbrown: '#d9a066', sand: '#f3d9a4', white: '#ffffff', lightgray: '#dcdcdc', gray: '#9e9e9e',
  slate: '#7c8fa6', black: '#333333', glass: '#e3f6ff'
};

const COLOR_NAMES = {
  '#8fd3ff': 'Himmelblau', '#cfefff': 'Hellblau', '#ffd3a5': 'Pfirsich', '#ffd93b': 'Gelb',
  '#fff3a0': 'Zitronengelb', '#ff9f43': 'Orange', '#ff5a5f': 'Rot', '#ff9ecd': 'Rosa',
  '#ffd6e7': 'Hellrosa', '#a77bff': 'Lila', '#d9ccff': 'Flieder', '#3b82f6': 'Blau',
  '#2b4c9b': 'Dunkelblau', '#2ec4b6': 'Türkis', '#c8f7dc': 'Mint', '#4caf50': 'Grün',
  '#a6e07a': 'Hellgrün', '#2e7d32': 'Dunkelgrün', '#8d5a3b': 'Braun', '#d9a066': 'Hellbraun',
  '#f3d9a4': 'Sand', '#ffffff': 'Weiß', '#dcdcdc': 'Hellgrau', '#9e9e9e': 'Grau',
  '#7c8fa6': 'Blaugrau', '#333333': 'Schwarz', '#e3f6ff': 'Glasblau'
};

function rng32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

class Scene {
  constructor(seed) { this.rng = rng32(seed); this.items = []; this.title = ''; }
  rand(a, b) { return a + (b - a) * this.rng(); }
  int(a, b) { return Math.floor(this.rand(a, b + 1)); }
  pick(arr) { return arr[Math.floor(this.rng() * arr.length)]; }
  chance(p) { return this.rng() < p; }
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  // Fläche zum Ausmalen
  add(segs, c, o = {}) { this.items.push({ t: 'r', d: G.d(segs), c, ...(o.evenodd ? { fr: 'evenodd' } : {}) }); }
  // fertig eingefärbtes Detail (Augen, Punkte …)
  fix(segs, c, o = {}) {
    this.items.push({ t: 'f', d: G.d(segs), c, ...(o.ns ? { ns: 1 } : {}), ...(o.evenodd ? { fr: 'evenodd' } : {}) });
  }
  // reine Linie
  ln(segs, w = 2.5) { this.items.push({ t: 'l', d: G.d(segs), w }); }
}

/* ---------- Bausteine ---------- */

function bgSky(S, col) { S.add(G.rect(0, 0, 400, 500), col || S.pick([C.sky, C.skyLight])); }

function sun(S, cx, cy, r) {
  const rays = [], n = 8;
  for (let i = 0; i < n; i++) {
    const a = i / n * 2 * Math.PI + 0.2;
    rays.push(...G.poly([
      [cx + Math.cos(a - 0.24) * (r + 4), cy + Math.sin(a - 0.24) * (r + 4)],
      [cx + Math.cos(a) * (r + 36), cy + Math.sin(a) * (r + 36)],
      [cx + Math.cos(a + 0.24) * (r + 4), cy + Math.sin(a + 0.24) * (r + 4)]]));
  }
  S.add(rays, C.orange);
  S.add(G.circ(cx, cy, r), C.yellow);
  if (S.level && S.level !== 'leicht') return;
  S.fix(G.circ(cx - r * 0.34, cy - r * 0.12, r * 0.09), C.black, { ns: 1 });
  S.fix(G.circ(cx + r * 0.34, cy - r * 0.12, r * 0.09), C.black, { ns: 1 });
  S.ln(G.curve([[cx - r * 0.38, cy + r * 0.22], [cx, cy + r * 0.48], [cx + r * 0.38, cy + r * 0.22]]), 2.5);
}

function cloud(S, cx, cy, w, col = C.white) {
  const h = w * 0.45, pts = [], n = 12;
  for (let i = 0; i < n; i++) {
    const a = i / n * 2 * Math.PI;
    let x = cx + Math.cos(a) * w / 2, y = cy + Math.sin(a) * h / 2;
    if (Math.sin(a) < 0.3) {
      const f = i % 2 ? 1.0 : 1.2;
      x = cx + Math.cos(a) * w / 2 * f; y = cy + Math.sin(a) * h / 2 * f;
    } else y = cy + h * 0.38;
    pts.push([x, y]);
  }
  S.add(G.smooth(pts), col);
}

function clouds(S, n, sunX) {
  const spots = S.shuffle([[115, 70], [290, 78], [80, 165], [325, 160]])
    .filter(([x, y]) => sunX == null || Math.hypot(x - sunX, y - 75) > 120);
  spots.slice(0, n).forEach(([x, y]) => cloud(S, x + S.rand(-15, 15), y + S.rand(-10, 10), S.rand(105, 140)));
}

function hill(S, pts, col) {
  const segs = G.smooth(pts, false);
  segs.push(['L', 420, 520], ['L', -20, 520], ['Z']);
  S.add(segs, col);
}

function flower(S, cx, cy, r, pc, cc, stem = 0) {
  if (stem) {
    S.ln(G.line([[cx, cy], [cx, cy + stem]]), 4);
    S.add(G.ell(cx + 13, cy + stem * 0.55, 13, 6, -0.5), C.green);
  }
  const n = S.pick([5, 6]), petals = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * 2 * Math.PI;
    petals.push(...G.ell(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.52, r * 0.36, a));
  }
  S.add(petals, pc);
  S.add(G.circ(cx, cy, r * 0.38), cc);
}

function fir(S, x, yb, h, col = C.darkgreen) {
  const tw = h * 0.14, th = h * 0.16;
  S.add(G.rect(x - tw / 2, yb - th, tw, th + 2), C.brown);
  const tiers = [];
  for (let k = 0; k < 3; k++) {
    const base = yb - th - (2 - k) * 0.2 * h, apex = base - 0.44 * h, hw = h * (0.22 + 0.08 * k);
    tiers.push(...G.poly([[x - hw, base], [x, apex], [x + hw, base]]));
  }
  S.add(tiers, col);
}

function hut(S, x, yb, w) {
  const h = w * 0.7;
  const wall = S.pick([C.lightbrown, C.red, C.lemon]);
  if (S.chance(0.6)) S.add(G.rect(x + w * 0.18, yb - h - w * 0.42, w * 0.14, w * 0.3), C.gray);
  S.add(G.rect(x - w / 2, yb - h, w, h), wall);
  S.add(G.poly([[x - w / 2 - 12, yb - h + 2], [x, yb - h - w * 0.5], [x + w / 2 + 12, yb - h + 2]]), S.pick([C.brown, C.red, C.navy]));
  S.add(G.rect(x - w * 0.14, yb - h * 0.56, w * 0.28, h * 0.56), C.brown);
  S.add(G.rect(x + w * 0.22, yb - h * 0.74, w * 0.2, w * 0.2), C.yellow);
  S.add(G.rect(x - w * 0.42, yb - h * 0.74, w * 0.2, w * 0.2), C.yellow);
}

/* ---------- Tiere ---------- */

function meadow(S) {
  bgSky(S);
  const sunX = S.pick([70, 330]);
  const hasSun = S.chance(0.75);
  if (hasSun) sun(S, sunX, 74, 32);
  clouds(S, S.int(1, 2), hasSun ? sunX : null);
  const a = S.rand(-15, 15), b = S.rand(-15, 15);
  hill(S, [[-20, 290 + a], [90, 262 + b], [210, 292 - a], [320, 258 - b], [420, 285 + a]], C.lightgreen);
  hill(S, [[-20, 368], [110, 348 + b], [250, 374 + a], [420, 344]], C.green);
}

function meadowFlowers(S, k = S.int(1, 3)) {
  const spots = S.shuffle([[48, 440], [352, 446], [100, 478], [300, 480]]).slice(0, k);
  const pc = S.pick([C.red, C.pink, C.purple, C.yellow]);
  const cc = pc === C.yellow ? C.orange : C.yellow;
  spots.forEach(([x, y]) => flower(S, x, y, S.rand(23, 28), pc, cc, 70));
}

function eye(S, T, x, y, r) {
  S.fix(T(G.circ(x, y, r)), C.black, { ns: 1 });
  S.fix(T(G.circ(x - r * 0.35, y - r * 0.35, r * 0.35)), C.white, { ns: 1 });
}

function catScene(S) {
  S.title = 'Katze';
  meadow(S);
  const t = { x: 200, y: 300, s: S.rand(1.0, 1.12), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const body = S.pick([C.orange, C.lightgray, C.lightbrown, C.gray]);
  const belly = S.pick([C.white, C.sand]);
  const eyes = S.pick([C.green, C.teal, C.yellow]);
  S.add(T(G.tube([[38, 96], [86, 82], [104, 40], [94, 0], [110, -30]], 20, 15)), body);
  S.add(T(G.ell(0, 40, 56, 68)), body);
  S.add(T(G.ell(0, 58, 31, 44)), belly);
  S.add(T(G.ell(-25, 104, 21, 13)), belly);
  S.add(T(G.ell(25, 104, 21, 13)), belly);
  S.add(T(G.poly([[-56, -64], [-48, -130], [-6, -94]])), body);
  S.add(T(G.poly([[56, -64], [48, -130], [6, -94]])), body);
  S.add(T(G.poly([[-46, -88], [-44, -120], [-20, -100]])), C.pink);
  S.add(T(G.poly([[46, -88], [44, -120], [20, -100]])), C.pink);
  S.add(T(G.ell(0, -52, 60, 47)), body);
  S.add(T(G.ell(-23, -60, 12, 14)), eyes);
  S.add(T(G.ell(23, -60, 12, 14)), eyes);
  S.fix(T(G.ell(-23, -59, 4, 10)), C.black, { ns: 1 });
  S.fix(T(G.ell(23, -59, 4, 10)), C.black, { ns: 1 });
  S.fix(T(G.poly([[-8, -38], [8, -38], [0, -29]])), C.pink);
  S.ln(T(G.curve([[-15, -22], [-7, -20], [0, -28]])), 2.5);
  S.ln(T(G.curve([[0, -28], [7, -20], [15, -22]])), 2.5);
  for (const sx of [-1, 1]) {
    S.ln(T(G.line([[sx * 30, -33], [sx * 64, -40]])), 2);
    S.ln(T(G.line([[sx * 30, -26], [sx * 64, -24]])), 2);
  }
  if (S.chance(0.5)) { // Wollknäuel
    const yc = S.pick([C.red, C.blue, C.purple, C.pink]);
    S.ln(T(G.curve([[30, 110], [55, 122], [80, 112]])), 2.5);
    S.add(T(G.circ(98, 104, 28)), yc);
    S.ln(T([...G.curve([[76, 92], [96, 104], [116, 120]]), ...G.curve([[84, 82], [104, 94], [122, 108]]), ...G.curve([[80, 118], [92, 100], [110, 84]])]), 2);
  }
  meadowFlowers(S);
}

function birdScene(S) {
  S.title = 'Vogel';
  meadow(S);
  const t = { x: 200, y: 255, s: S.rand(1.1, 1.25), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const cols = S.shuffle([C.blue, C.red, C.yellow, C.teal, C.purple, C.orange]);
  const body = cols[0], wing = cols[1], belly = S.pick([C.lemon, C.sand, C.white]);
  S.add(T(G.tube([[-200, 92], [-80, 86], [60, 93], [200, 84]], 18, 13)), C.brown);
  S.add(T(G.ell(-140, 76, 20, 10, -0.5)), C.green);
  S.add(T(G.ell(135, 72, 20, 10, 0.5)), C.green);
  S.ln(T(G.line([[-16, 56], [-16, 86]])), 4);
  S.ln(T(G.line([[16, 56], [16, 86]])), 4);
  S.add(T(G.poly([[45, 0], [120, -30], [128, 12], [52, 34]])), wing);
  S.add(T(G.poly([[-22, -56], [-14, -84], [-2, -58]])), wing);
  S.add(T(G.poly([[-4, -58], [8, -88], [14, -56]])), wing);
  S.add(T(G.ell(0, 0, 72, 62)), body);
  S.add(T(G.ell(-16, 24, 44, 34)), belly);
  S.add(T(G.ell(30, 6, 40, 27, -0.35)), wing);
  S.add(T(G.poly([[-66, -14], [-98, -3], [-66, 8]])), C.orange);
  eye(S, T, -36, -20, 8);
  meadowFlowers(S, S.int(1, 2));
}

function snailScene(S) {
  S.title = 'Schnecke';
  meadow(S);
  const t = { x: 200, y: 362, s: S.rand(1.05, 1.18), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const body = S.pick([C.lightgreen, C.sand, C.lemon, C.pinkLight]);
  const [a, b] = S.shuffle([C.orange, C.purple, C.blue, C.red, C.lightbrown, C.pink]);
  S.ln(T(G.curve([[-112, 6], [-120, -14], [-130, -32]])), 3);
  S.ln(T(G.curve([[-98, 4], [-96, -16], [-92, -36]])), 3);
  S.fix(T(G.circ(-130, -34, 6)), body);
  S.fix(T(G.circ(-92, -38, 6)), body);
  S.add(T(G.smooth([[-130, 68], [-128, 30], [-116, 2], [-92, -4], [-82, 22], [-62, 42], [60, 44], [118, 56], [130, 72], [0, 78]])), body);
  S.add(T(G.circ(22, -16, 64)), a);
  S.add(T(G.circ(28, -10, 43)), b);
  S.add(T(G.circ(33, -5, 22)), a);
  eye(S, T, -104, 14, 5);
  S.ln(T(G.curve([[-120, 34], [-110, 41], [-99, 35]])), 2.5);
  meadowFlowers(S);
}

function butterflyScene(S) {
  S.title = 'Schmetterling';
  meadow(S);
  const t = { x: 200, y: 245, s: S.rand(1.1, 1.2) }, T = s => G.xf(s, t);
  const [w1, w2, w3] = S.shuffle([C.purple, C.blue, C.orange, C.pink, C.yellow, C.teal, C.red]);
  const body = S.pick([C.brown, C.navy]);
  const up = [[-8, -10], [-40, -75], [-95, -102], [-132, -72], [-122, -22], [-60, 6]];
  const low = [[-8, 6], [-60, 16], [-100, 50], [-86, 96], [-40, 92], [-12, 42]];
  const M = pts => pts.map(p => [-p[0], p[1]]);
  S.add(T(G.smooth(low)), w2); S.add(T(G.smooth(M(low))), w2);
  S.add(T(G.smooth(up)), w1); S.add(T(G.smooth(M(up))), w1);
  for (const sx of [-1, 1]) {
    S.add(T(G.circ(sx * 82, -58, 20)), w3);
    S.add(T(G.circ(sx * 46, -38, 11)), w2);
    S.add(T(G.circ(sx * 62, 56, 16)), w3);
  }
  S.ln(T(G.curve([[-5, -72], [-14, -100], [-32, -122]])), 3);
  S.ln(T(G.curve([[5, -72], [14, -100], [32, -122]])), 3);
  S.fix(T(G.circ(-33, -124, 6)), body);
  S.fix(T(G.circ(33, -124, 6)), body);
  S.add(T(G.ell(0, 10, 12, 62)), body);
  S.add(T(G.circ(0, -62, 17)), body);
  eye(S, T, -6, -65, 3.5); eye(S, T, 6, -65, 3.5);
  meadowFlowers(S, S.int(2, 3));
}

function bunnyScene(S) {
  S.title = 'Hase';
  meadow(S);
  const t = { x: 200, y: 300, s: S.rand(1.0, 1.08), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const body = S.pick([C.white, C.lightgray, C.lightbrown, C.sand]);
  const belly = body === C.white ? C.pinkLight : C.white;
  S.add(T(G.ell(-22, -122, 16, 50, -0.15)), body);
  S.add(T(G.ell(22, -122, 16, 50, 0.15)), body);
  S.add(T(G.ell(-21, -118, 8, 34, -0.15)), C.pink);
  S.add(T(G.ell(21, -118, 8, 34, 0.15)), C.pink);
  S.add(T(G.circ(58, 72, 21)), C.white);
  S.add(T(G.ell(0, 42, 58, 64)), body);
  S.add(T(G.ell(0, 56, 33, 42)), belly);
  S.add(T(G.ell(-32, 104, 27, 13)), body);
  S.add(T(G.ell(32, 104, 27, 13)), body);
  S.add(T(G.ell(0, -48, 47, 41)), body);
  eye(S, T, -17, -56, 6); eye(S, T, 17, -56, 6);
  S.add(T(G.ell(-28, -34, 9, 6)), C.pink);
  S.add(T(G.ell(28, -34, 9, 6)), C.pink);
  S.fix(T(G.heart(0, -40, 6)), C.pink);
  S.ln(T(G.curve([[-10, -26], [-5, -23], [0, -30]])), 2.5);
  S.ln(T(G.curve([[0, -30], [5, -23], [10, -26]])), 2.5);
  if (S.chance(0.6)) { // Karotte
    const c = { x: t.fx ? 105 : 295, y: 420, s: 1, rot: t.fx ? 0.5 : -0.5 }, CT = s => G.xf(s, c);
    S.add(CT(G.poly([[-8, -50], [0, -78], [8, -50]])), C.green);
    S.add(CT(G.poly([[-20, -48], [-30, -72], [-6, -50]])), C.green);
    S.add(CT(G.smooth([[-16, -48], [16, -48], [4, 30], [0, 36], [-4, 30]], true, 0.6)), C.orange);
  }
  meadowFlowers(S, S.int(1, 2));
}

/* ---------- Essen & Trinken: Küche ---------- */

function wallWindow(S, x, y, w, h) {
  S.add(G.rect(x - 7, y - 7, w + 14, h + 14), C.white);
  const pw = w / 2 - 3, ph = h / 2 - 3;
  S.add([...G.rect(x, y, pw, ph), ...G.rect(x + w / 2 + 3, y, pw, ph),
    ...G.rect(x, y + h / 2 + 3, pw, ph), ...G.rect(x + w / 2 + 3, y + h / 2 + 3, pw, ph)], C.sky);
}

function kitchen(S) {
  const wall = S.pick([C.lemon, C.skyLight, C.pinkLight, C.mint, C.lilac]);
  S.add(G.rect(0, 0, 400, 335), wall);
  if (S.chance(0.65)) wallWindow(S, S.pick([22, 278]), 36, 100, 90);
  else {
    const x = S.pick([60, 340]);
    S.add(G.rect(x - 40, 46, 80, 70), C.lightbrown);
    S.add(G.rect(x - 30, 56, 60, 50), C.white);
    S.add(G.heart(x, 82, 15), C.red);
  }
  const cloth = S.pick([C.red, C.blue, C.green, C.orange, C.purple]);
  S.add(G.rect(0, 335, 400, 165), cloth);
  const stripes = [];
  for (let x = 20; x < 400; x += 80) stripes.push(...G.rect(x, 335, 40, 165));
  S.add(stripes, C.white);
}

function plate(S, cx, cy, rx, ry) {
  const col = S.pick([C.white, C.skyLight, C.lemon]);
  S.add(G.ell(cx, cy, rx, ry), col);
  S.add(G.ell(cx, cy - 2, rx * 0.72, ry * 0.6), col === C.white ? C.lightgray : C.white);
}

function sprinkles(S, cx, cy, rx, ry, n) {
  const cols = [C.red, C.blue, C.yellow, C.green, C.purple];
  for (let i = 0; i < n; i++) {
    const a = S.rand(0, Math.PI * 2), r = Math.sqrt(S.rng());
    S.fix(G.xf(G.rrect(-6, -2, 12, 4, 2), { x: cx + Math.cos(a) * rx * r, y: cy + Math.sin(a) * ry * r, rot: S.rand(0, 3) }), S.pick(cols));
  }
}

function scoop(S, cx, cy, r, col) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI + i / 8 * Math.PI;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.95]);
  }
  const m = 7;
  for (let j = 1; j < m; j++) pts.push([cx + r - j * 2 * r / m, cy + r * 0.38 + (j % 2 ? 14 : 0)]);
  S.add(G.smooth(pts, true, 0.9), col);
}

function cherry(S, x, y, r) {
  S.ln(G.curve([[x + 2, y - r + 2], [x + 6, y - r - 14], [x + 18, y - r - 28]]), 3);
  S.add(G.circ(x, y, r), C.red);
  S.fix(G.circ(x - r * 0.35, y - r * 0.35, r * 0.25), C.white, { ns: 1 });
}

function iceScene(S) {
  S.title = 'Eis';
  kitchen(S);
  const A = [138, 300], B = [262, 300], P = [200, 470];
  S.add(G.poly([A, B, P]), C.lightbrown);
  for (const t of [0.25, 0.5, 0.75]) {
    S.ln(G.line([lerp(A, P, t), lerp(A, B, t)]), 2);
    S.ln(G.line([lerp(B, P, t), lerp(B, A, t)]), 2);
  }
  const flavors = S.shuffle([C.pink, C.brown, C.sand, C.lightgreen, C.lilac, C.lemon]);
  const n = S.int(2, 3);
  let top = 0, cx = 200;
  for (let k = 0; k < n; k++) {
    const r = 64 - k * 7; cx = 200 + S.rand(-6, 6);
    const cy = 268 - k * 80;
    scoop(S, cx, cy, r, flavors[k]);
    top = cy - r;
  }
  if (S.chance(0.6)) cherry(S, cx + 4, top - 8, 17);
  else {
    S.add(G.xf(G.rrect(-12, -45, 24, 90, 6), { x: cx + 30, y: top + 10, rot: 0.4 }), C.sand);
    sprinkles(S, cx - 10, top + 35, 32, 18, 7);
  }
}

function burgerScene(S) {
  S.title = 'Burger';
  kitchen(S);
  plate(S, 200, 420, 170, 40);
  let y = 410;
  S.add(G.rrect(105, y - 40, 190, 40, 18), C.lightbrown); y -= 34;
  const patty = () => { S.add(G.rrect(96, y - 36, 208, 36, 18), C.brown); y -= 30; };
  patty();
  if (S.chance(0.8)) {
    const yy = y + 4;
    S.add(G.poly([[100, yy - 6], [300, yy - 6], [300, yy + 6], [280, yy + 30], [262, yy + 6], [220, yy + 6],
      [200, yy + 34], [180, yy + 6], [140, yy + 6], [122, yy + 28], [104, yy + 6]]), C.yellow);
    y -= 8;
  }
  if (S.chance(0.35)) patty();
  if (S.chance(0.75)) { S.add(G.rrect(108, y - 22, 184, 22, 10), C.red); y -= 16; }
  const lt = [];
  for (let i = 0; i <= 8; i++) lt.push([92 + i * 27, y - 8 + (i % 2 ? 12 : 0)]);
  S.add(G.smooth([[92, y - 18], [200, y - 22], [308, y - 18], ...lt.reverse()], true, 0.7), C.lightgreen);
  y -= 14;
  S.add(G.smooth([[94, y + 2], [100, y - 48], [140, y - 88], [200, y - 100], [260, y - 88], [300, y - 48], [306, y + 2], [200, y + 6]], true, 0.9), C.lightbrown);
  for (let i = 0; i < 7; i++) {
    const sx = 135 + S.rand(0, 130), sy = y - 25 - S.rand(0, 55);
    S.fix(G.ell(sx, sy, 5, 3, S.rand(-0.5, 0.5)), C.white);
  }
  if (S.chance(0.5)) {
    S.ln(G.line([[200, y - 98], [200, y - 150]]), 3);
    S.add(G.poly([[202, y - 150], [240, y - 140], [202, y - 128]]), C.red);
  }
}

function cupcakeScene(S) {
  S.title = 'Cupcake';
  kitchen(S);
  plate(S, 200, 440, 150, 34);
  const wrap = S.pick([C.pink, C.blue, C.teal, C.purple, C.yellow]);
  S.add(G.poly([[132, 320], [268, 320], [248, 440], [152, 440]]), wrap);
  for (let i = 1; i < 6; i++) S.ln(G.line([[132 + i * 136 / 6, 322], [152 + i * 96 / 6, 438]]), 2);
  const frost = S.pick([C.pinkLight, C.white, C.lilac, C.mint, C.brown]);
  S.add(G.ell(200, 318, 82, 30), frost);
  S.add(G.ell(200, 280, 66, 27), frost);
  S.add(G.ell(200, 246, 46, 24), frost);
  if (S.chance(0.5)) {
    S.add(G.rrect(192, 150, 16, 80, 4), S.pick([C.blue, C.red, C.yellow]));
    S.add(G.smooth([[200, 100], [212, 128], [200, 146], [188, 128]], true, 0.8), C.orange);
    S.fix(G.smooth([[200, 118], [205, 132], [200, 141], [195, 132]], true, 0.8), C.yellow, { ns: 1 });
  } else {
    S.add(G.smooth([[200, 190], [218, 214], [228, 236], [200, 244], [172, 236], [182, 214]], true, 0.8), frost);
    cherry(S, 202, 186, 17);
  }
  sprinkles(S, 200, 290, 60, 40, 9);
}

function pizzaScene(S) {
  S.title = 'Pizza';
  S.add(G.rect(0, 0, 400, 500), C.lightbrown);
  for (let y = 100; y < 500; y += 100) S.ln(G.line([[0, y], [400, y]]), 2);
  S.add(G.rrect(170, 400, 60, 100, 14), C.brown);
  S.add(G.circ(200, 250, 174), C.brown);
  S.add(G.circ(200, 250, 152), C.sand);
  S.add(G.circ(200, 250, 132), C.orange);
  const cp = [];
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2, r = 112 + (i % 2 ? 8 : -6);
    cp.push([200 + Math.cos(a) * r, 250 + Math.sin(a) * r]);
  }
  S.add(G.smooth(cp), C.lemon);
  const n = S.pick([6, 8]), off = S.rand(0, 1);
  for (let i = 0; i < n; i++) {
    const a = off + i / n * Math.PI * 2;
    S.ln(G.line([[200, 250], [200 + Math.cos(a) * 152, 250 + Math.sin(a) * 152]]), 2);
  }
  const placed = [];
  const place = (minD) => {
    for (let tries = 0; tries < 200; tries++) {
      const a = S.rand(0, Math.PI * 2), r = Math.sqrt(S.rng()) * 92;
      const p = [200 + Math.cos(a) * r, 250 + Math.sin(a) * r];
      if (placed.every(q => Math.hypot(q[0] - p[0], q[1] - p[1]) > minD)) { placed.push(p); return p; }
    }
    return null;
  };
  for (let i = S.int(5, 7); i > 0; i--) {
    const p = place(44); if (!p) break;
    S.add(G.circ(p[0], p[1], 19), C.red);
    S.fix(G.circ(p[0] - 6, p[1] - 4, 2.5), C.white, { ns: 1 });
    S.fix(G.circ(p[0] + 5, p[1] + 6, 2.5), C.white, { ns: 1 });
  }
  for (let i = S.int(0, 3); i > 0; i--) {
    const p = place(38); if (!p) break;
    S.add(G.xf(G.smooth([[-16, 2], [-15, -8], [-6, -16], [6, -16], [15, -8], [16, 2], [6, 2], [6, 14], [-6, 14], [-6, 2]], true, 0.5), { x: p[0], y: p[1], rot: S.rand(0, 6) }), C.white);
  }
  for (let i = S.int(2, 4); i > 0; i--) {
    const p = place(34); if (!p) break;
    S.add(G.ell(p[0], p[1], 9, 17, S.rand(0, 3)), C.green);
  }
  for (let i = S.int(3, 5); i > 0; i--) {
    const p = place(26); if (!p) break;
    S.fix([...G.circ(p[0], p[1], 7), ...G.circ(p[0], p[1], 3)], C.black, { evenodd: 1 });
  }
}

function apple(S, x, y, r, col) {
  S.ln(G.curve([[x, y - r * 0.8], [x + 2, y - r - 6], [x + 6, y - r - 14]]), 4);
  S.add(G.ell(x + r * 0.45, y - r - 8, r * 0.38, r * 0.18, -0.4), C.green);
  S.add(G.smooth([[x, y - r * 0.72], [x + r * 0.6, y - r * 0.95], [x + r, y - r * 0.2], [x + r * 0.7, y + r * 0.8],
    [x, y + r * 0.95], [x - r * 0.7, y + r * 0.8], [x - r, y - r * 0.2], [x - r * 0.6, y - r * 0.95]]), col);
}
function orangeFruit(S, x, y, r) {
  S.add(G.circ(x, y, r), C.orange);
  S.add(G.ell(x + 10, y - r - 4, r * 0.4, r * 0.18, -0.3), C.green);
}
function banana(S, x, y, s, rot) {
  const T = p => G.xf(p, { x, y, s, rot });
  S.add(T(G.smooth([[-62, -12], [-20, 14], [30, 12], [62, -20], [68, -12], [36, 26], [-20, 34], [-64, 0]], true, 0.9)), C.yellow);
  S.fix(T(G.circ(-64, -6, 5)), C.brown);
}
function pear(S, x, y, s) {
  const T = p => G.xf(p, { x, y, s });
  S.ln(T(G.curve([[0, -44], [2, -54], [6, -62]])), 4);
  S.add(T(G.smooth([[0, -46], [13, -38], [17, -14], [34, 10], [31, 36], [0, 50], [-31, 36], [-34, 10], [-17, -14], [-13, -38]])), C.lightgreen);
}
function grapes(S, x, y, col, s = 1) {
  S.ln(G.curve([[x, y - 46 * s], [x + 4 * s, y - 60 * s], [x + 12 * s, y - 68 * s]]), 4);
  const rows = [4, 3, 2, 1];
  rows.forEach((n, ri) => {
    for (let i = 0; i < n; i++) S.add(G.circ(x + (i - (n - 1) / 2) * 25 * s, y + (-34 + ri * 21) * s, 14 * s), col);
  });
}
function strawberry(S, x, y, s) {
  const T = p => G.xf(p, { x, y, s });
  S.add(T(G.smooth([[0, -30], [30, -34], [36, -8], [18, 30], [0, 44], [-18, 30], [-36, -8], [-30, -34]])), C.red);
  for (const [sx, sy] of [[-14, -14], [8, -18], [-4, 4], [16, 2], [-16, 14], [4, 22]]) S.fix(T(G.ell(sx, sy, 2, 3)), C.lemon, { ns: 1 });
  S.add(T(G.poly(G.starPts(0, -34, 22, 8, 5))), C.green);
}

function fruitScene(S) {
  S.title = 'Obstschale';
  kitchen(S);
  const kinds = S.shuffle(['apple', 'orange', 'banana', 'pear', 'grapes', 'strawberry', 'apple2']);
  const slots = [[140, 240], [260, 240], [112, 300], [200, 285], [288, 300]];
  slots.forEach(([x, y], i) => {
    const k = kinds[i];
    if (k === 'apple') apple(S, x, y, 50, C.red);
    else if (k === 'apple2') apple(S, x, y, 47, S.pick([C.lightgreen, C.yellow]));
    else if (k === 'orange') orangeFruit(S, x, y, 48);
    else if (k === 'banana') banana(S, x, y, 1.15, S.rand(-0.3, 0.3));
    else if (k === 'pear') pear(S, x, y - 8, 1.3);
    else if (k === 'grapes') grapes(S, x, y, S.pick([C.purple, C.lightgreen]), 1.25);
    else strawberry(S, x, y, 1.25);
  });
  const bowl = S.pick([C.blue, C.teal, C.yellow, C.pink, C.white]);
  S.add(G.smooth([[78, 330], [200, 346], [322, 330], [300, 395], [245, 430], [155, 430], [100, 395]], true, 0.8), bowl);
  S.add(G.smooth([[96, 372], [200, 386], [304, 372], [298, 392], [200, 404], [102, 392]], true, 0.6), S.pick([C.white, C.orange, C.purple].filter(c => c !== bowl)));
}

function lemonSlice(S, x, y, r) {
  S.add(G.circ(x, y, r), C.yellow);
  S.add(G.circ(x, y, r * 0.8), C.lemon);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    S.ln(G.line([[x, y], [x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8]]), 2);
  }
}

function juiceScene(S) {
  S.title = 'Saftglas';
  kitchen(S);
  S.add(G.ell(200, 434, 100, 18), S.pick([C.lightbrown, C.white]));
  const ex = y => 130 + (y - 170) / 260 * 15;
  S.add(G.poly([[130, 170], [270, 170], [255, 430], [145, 430]]), C.glass);
  const juice = S.pick([C.orange, C.red, C.purple, C.yellow, C.pink]);
  S.add(G.tube([[215, 390], [236, 210], [246, 130], [290, 104]], 15), S.pick([C.red, C.blue, C.green].filter(c => c !== juice)));
  const ly = 222;
  S.add(G.poly([[ex(ly) + 8, ly], [400 - ex(ly) - 8, ly], [400 - ex(422) - 8, 422], [ex(422) + 8, 422]]), juice);
  for (const [x, y, r] of [[170, 260, 0.3], [218, 286, -0.4]]) S.add(G.xf(G.rrect(-19, -19, 38, 38, 7), { x, y, rot: r }), C.white);
  for (let i = 0; i < 5; i++) S.fix(G.circ(S.rand(165, 235), S.rand(320, 410), S.rand(3, 5)), C.white);
  if (S.chance(0.6)) lemonSlice(S, 268, 182, 36);
  else { // Cocktail-Schirmchen
    S.ln(G.line([[150, 240], [118, 120]]), 3);
    const cx = 118, cy = 120, r = 52, cols = [C.pink, C.yellow];
    for (let i = 0; i < 4; i++) {
      const a0 = Math.PI + i * Math.PI / 4 - 0.3, a1 = a0 + Math.PI / 4;
      S.add(G.poly([[cx, cy - 26], [cx + Math.cos(a0) * r, cy + Math.sin(a0) * r * 0.6], [cx + Math.cos(a1) * r, cy + Math.sin(a1) * r * 0.6]]), cols[i % 2]);
    }
  }
}

function shakeScene(S) {
  S.title = 'Milchshake';
  kitchen(S);
  const shake = S.pick([C.pink, C.brown, C.sand, C.lightgreen, C.lilac]);
  S.add(G.ell(200, 440, 70, 14), C.glass);
  S.add(G.rect(190, 396, 20, 44), C.glass);
  S.add(G.tube([[220, 250], [238, 150], [250, 90], [282, 70]], 15), S.pick([C.red, C.blue, C.yellow]));
  S.add(G.smooth([[130, 196], [270, 196], [246, 392], [200, 404], [154, 392]], true, 0.5), shake);
  S.add(G.smooth([[150, 300], [250, 300], [244, 330], [156, 330]], true, 0.5), C.white);
  cloud(S, 200, 188, 175, C.white);
  sprinkles(S, 200, 170, 60, 14, 8);
  cherry(S, 200, 140, 17);
}

function mugScene(S) {
  S.title = 'Kakao';
  kitchen(S);
  S.add(G.ell(200, 432, 150, 28), S.pick([C.white, C.skyLight, C.lemon]));
  const mug = S.pick([C.red, C.blue, C.yellow, C.teal, C.pink, C.purple]);
  S.add([...G.ell(280, 330, 46, 54), ...G.ell(280, 330, 25, 33)], mug, { evenodd: 1 });
  S.add(G.rrect(110, 240, 160, 190, 26), mug);
  S.add(G.ell(190, 252, 74, 15), C.brown);
  for (const [x, r] of [[165, 0.3], [205, -0.2]]) S.add(G.xf(G.rrect(-13, -8, 26, 16, 5), { x, y: 250, rot: r }), C.white);
  const deco = S.pick(['heart', 'star', 'dots']);
  if (deco === 'heart') S.add(G.heart(190, 340, 34), C.white);
  else if (deco === 'star') S.add(G.poly(G.starPts(190, 340, 42, 18)), C.yellow);
  else { const d = []; for (const [x, y] of [[150, 300], [210, 300], [180, 350], [240, 360], [140, 380], [205, 400]]) d.push(...G.circ(x, y, 13)); S.add(d, C.white); }
  if (S.chance(0.6)) {
    for (let i = 0; i < 3; i++) S.add(G.heart(150 + i * 40, 195 - (i % 2) * 30, 13), C.pink);
  } else {
    for (let i = 0; i < 3; i++) S.ln(G.curve([[155 + i * 35, 225], [145 + i * 35, 200], [165 + i * 35, 175], [155 + i * 35, 150]]), 3);
  }
  if (S.chance(0.6)) {
    S.add(G.circ(335, 430, 28), C.lightbrown);
    for (const [x, y] of [[326, 422], [344, 430], [332, 442], [346, 416]]) S.fix(G.circ(x, y, 4), C.brown);
  }
}

function juiceboxScene(S) {
  S.title = 'Saftpackerl';
  kitchen(S);
  const [front, side] = S.pick([[C.orange, C.yellow], [C.green, C.lightgreen], [C.red, C.pink], [C.blue, C.skyLight], [C.purple, C.lilac]]);
  S.add(G.tube([[230, 190], [234, 120], [240, 96], [268, 82]], 13), C.white);
  S.add(G.poly([[140, 200], [180, 178], [300, 178], [260, 200]]), side);
  S.add(G.poly([[260, 200], [300, 178], [300, 398], [260, 420]]), side);
  S.add(G.rect(140, 200, 120, 220), front);
  S.add(G.rrect(150, 240, 100, 120, 14), C.white);
  const k = S.pick(['apple', 'orange', 'strawberry', 'grapes']);
  if (k === 'apple') apple(S, 200, 304, 34, C.red);
  else if (k === 'orange') orangeFruit(S, 200, 304, 34);
  else if (k === 'strawberry') strawberry(S, 200, 298, 0.85);
  else grapes(S, 200, 316, C.purple);
}

/* ---------- Berge ---------- */

function mountain(S, cx, peakY, baseY, hw, col, snow) {
  const jag = S.rand(-12, 12);
  const peak = [cx, peakY];
  const l = [cx - hw * 0.45, peakY + (baseY - peakY) * 0.45 + jag];
  const r = [cx + hw * 0.5, peakY + (baseY - peakY) * 0.5 - jag];
  S.add(G.poly([[cx - hw, baseY], l, peak, r, [cx + hw, baseY]]), col);
  if (snow) {
    const f = S.rand(0.55, 0.75);
    const L = lerp(peak, l, f), R = lerp(peak, r, f);
    const z = [1, 2, 3].map(j => { const p = lerp(L, R, j / 4); return [p[0], p[1] + (j % 2 ? -16 : 4)]; });
    S.add(G.poly([peak, L, ...z, R]), C.white);
  }
}

function mountainScene(S) {
  S.title = 'Berge';
  bgSky(S, S.pick([C.sky, C.skyLight, C.peach]));
  const sunX = S.pick([70, 330]);
  sun(S, sunX, 76, 30);
  clouds(S, S.int(1, 2), sunX);
  const back = S.pick([C.lilac, C.slate, C.gray]);
  const front = S.pick([C.slate, C.purple, C.gray].filter(c => c !== back));
  mountain(S, S.rand(80, 130), S.rand(130, 170), 340, 170, back, true);
  mountain(S, S.rand(280, 330), S.rand(110, 150), 340, 180, back, true);
  mountain(S, S.rand(170, 230), S.rand(170, 210), 350, 150, front, S.chance(0.7));
  for (let i = S.int(0, 2); i > 0; i--) {
    const x = S.rand(120, 280), y = S.rand(60, 120);
    S.ln([...G.curve([[x - 12, y - 3], [x - 6, y - 8], [x, y]]), ...G.curve([[x, y], [x + 6, y - 8], [x + 12, y - 3]])], 2.5);
  }
  const hp = [[-20, 350 + S.rand(-10, 10)], [120, 330 + S.rand(-10, 10)], [260, 360 + S.rand(-10, 10)], [420, 336]];
  hill(S, hp, C.lightgreen);
  const hy = x => { for (let i = 0; i < hp.length - 1; i++) if (x <= hp[i + 1][0]) return lerp(hp[i], hp[i + 1], (x - hp[i][0]) / (hp[i + 1][0] - hp[i][0]))[1]; return 340; };
  const lake = S.chance(0.6) ? { x: S.rand(150, 250), y: 438, rx: 105, ry: 30 } : null;
  if (lake) S.add(G.ell(lake.x, lake.y, lake.rx, lake.ry), C.blue);
  const objs = [];
  const free = (x, yb, w) => {
    if (lake && Math.abs(x - lake.x) < lake.rx + w * 0.5 && yb > lake.y - lake.ry - 10 && yb - 60 < lake.y + lake.ry) return false;
    return objs.every(o => Math.abs(o.x - x) > (o.w + w) / 2 + 6 || Math.abs(o.yb - yb) > 70);
  };
  if (S.chance(0.6)) {
    for (let t = 0; t < 50; t++) {
      const x = S.rand(70, 330), yb = S.rand(hy(x) + 70, 470);
      if (free(x, yb, 100)) { objs.push({ x, yb, w: 100, hut: true }); break; }
    }
  }
  const nt = S.int(3, 6);
  for (let i = 0, t = 0; i < nt && t < 300; t++) {
    const x = S.rand(20, 380), yb = S.rand(hy(x) + 30, 495), h = 55 + (yb - 330) * 0.45;
    if (free(x, yb, h * 0.6)) { objs.push({ x, yb, w: h * 0.6, h }); i++; }
  }
  objs.sort((a, b) => a.yb - b.yb).forEach(o => o.hut ? hut(S, o.x, o.yb, 90) : fir(S, o.x, o.yb, o.h, S.pick([C.darkgreen, C.green])));
}

/* ---------- Meer ---------- */

function fish(S, x, y, s, fx, body, accent) {
  const T = p => G.xf(p, { x, y, s, fx });
  S.add(T(G.poly([[40, 0], [82, -32], [74, 0], [82, 32]])), accent);
  S.add(T(G.poly([[-14, -26], [10, -48], [26, -24]])), accent);
  S.add(T(G.ell(0, 0, 52, 33)), body);
  for (const dx of [-8, 18]) {
    const hh = 33 * Math.sqrt(1 - (dx / 52) ** 2) * 0.9;
    S.add(T(G.ell(dx, 0, 7, hh)), accent);
  }
  eye(S, T, -30, -8, 6);
  S.ln(T(G.curve([[-50, 6], [-44, 10], [-38, 8]])), 2);
}

function starfish(S, x, y, r, col = C.orange) {
  S.add(G.smooth(G.starPts(x, y, r, r * 0.48, 5, -Math.PI / 2 + S.rand(-0.3, 0.3)), true, 0.35), col);
}

function shell(S, x, y, s, col = C.pink) {
  const T = p => G.xf(p, { x, y, s });
  S.add(T(G.smooth([[0, 26], [-30, 4], [-34, -16], [-18, -32], [0, -36], [18, -32], [34, -16], [30, 4]], true, 0.8)), col);
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) S.ln(T(G.line([[0, 22], [Math.sin(a) * 30, -Math.cos(a) * 30]])), 2);
}

function palm(S, x, yb, s) {
  const T = p => G.xf(p, { x, y: yb, s });
  S.add(T(G.tube([[0, 0], [6, -40], [16, -80], [30, -118]], 18, 11)), C.brown);
  const leaves = [];
  for (const [rot, fx] of [[-0.4, false], [0.3, false], [-0.4, true], [0.3, true], [-1.2, false]]) {
    leaves.push(...G.xf(G.smooth([[0, 0], [30, -22], [66, -14], [84, 10], [52, -2], [22, 8]], true, 0.9), { rot, fx }));
  }
  S.add(G.xf(leaves, { x: x + 30 * s, y: yb - 118 * s, s }), C.green);
  S.fix(T(G.circ(24, -112, 8)), C.brown);
  S.fix(T(G.circ(38, -110, 8)), C.brown);
}

function boat(S, x, y, s) {
  const T = p => G.xf(p, { x, y, s, fx: S.chance(0.5) });
  const hull = S.pick([C.red, C.brown, C.blue]);
  S.fix(T(G.rect(-3, -160, 6, 160)), C.lightbrown);
  S.add(T(G.poly([[6, -10], [6, -150], [84, -10]])), C.white);
  S.add(T(G.poly([[-6, -10], [-6, -128], [-66, -10]])), S.pick([C.yellow, C.orange, C.pink]));
  S.add(T(G.poly([[3, -160], [32, -150], [3, -140]])), C.red);
  S.add(T(G.poly([[-92, 0], [92, 0], [66, 40], [-66, 40]])), hull);
  for (const px of [-40, 0, 40]) S.fix(T(G.circ(px, 18, 6)), C.white);
}

function beachScene(S) {
  S.title = 'Am Meer';
  bgSky(S);
  const sunX = S.pick([70, 330]);
  sun(S, sunX, 76, 32);
  clouds(S, S.int(1, 2), sunX);
  for (let i = S.int(0, 2); i > 0; i--) {
    const x = S.rand(130, 270), y = S.rand(60, 130);
    S.ln([...G.curve([[x - 12, y - 3], [x - 6, y - 8], [x, y]]), ...G.curve([[x, y], [x + 6, y - 8], [x + 12, y - 3]])], 2.5);
  }
  const wave = (y0, amp, n) => { const p = []; for (let i = 0; i <= n; i++) p.push([-20 + i * 440 / n, y0 + (i % 2 ? -amp : amp)]); return p; };
  hill(S, wave(262, 4, 10), C.blue);
  if (S.chance(0.6)) {
    const ix = S.pick([80, 320]);
    S.add(G.ell(ix, 268, 75, 22), C.sand);
    palm(S, ix - 10, 262, 0.8);
  }
  hill(S, wave(318, 6, 8), C.teal);
  boat(S, S.rand(150, 250), 330, S.rand(0.8, 0.95));
  hill(S, wave(362, 7, 9), C.sky);
  hill(S, [[-20, 432], [100, 418], [230, 440], [420, 420]], C.sand);
  const deco = S.shuffle(['star', 'shell', 'bucket', 'star2']).slice(0, 2);
  const xs = S.shuffle([70, 200, 330]);
  deco.forEach((d, i) => {
    const x = xs[i], y = 468;
    if (d === 'star' || d === 'star2') starfish(S, x, y - 4, 34, S.pick([C.orange, C.red, C.pink]));
    else if (d === 'shell') shell(S, x, y - 4, 1.1);
    else {
      S.ln(G.curve([[x - 26, y - 22], [x, y - 52], [x + 26, y - 22]]), 3);
      S.add(G.poly([[x - 30, y - 24], [x + 30, y - 24], [x + 22, y + 22], [x - 22, y + 22]]), S.pick([C.red, C.blue, C.yellow]));
    }
  });
}

function turtle(S, x, y, s, fx) {
  const T = p => G.xf(p, { x, y, s, fx });
  const skin = C.lightgreen, shellC = S.pick([C.green, C.darkgreen, C.lightbrown]);
  S.add(T(G.ell(-34, 50, 30, 14, 0.5)), skin);
  S.add(T(G.ell(42, 52, 30, 14, -0.5)), skin);
  S.add(T(G.ell(-50, -40, 40, 17, -0.6)), skin);
  S.add(T(G.ell(52, -36, 36, 15, 0.6)), skin);
  S.add(T(G.poly([[-84, 0], [-104, -8], [-100, 10]])), skin);
  S.add(T(G.circ(98, -6, 27)), skin);
  S.add(T(G.ell(0, 0, 84, 58)), shellC);
  const plate = S.pick([C.sand, C.yellow, C.lightbrown].filter(c => c !== shellC));
  S.add(T(G.poly([[-20, -26], [20, -26], [34, 0], [20, 26], [-20, 26], [-34, 0]])), plate);
  S.add(T(G.poly([[-60, -18], [-36, -30], [-26, -8], [-30, 16], [-56, 22], [-68, 2]])), plate);
  S.add(T(G.poly([[60, -18], [36, -30], [26, -8], [30, 16], [56, 22], [68, 2]])), plate);
  eye(S, T, 106, -12, 5);
  S.ln(T(G.curve([[96, 6], [106, 10], [116, 4]])), 2.5);
}

function jelly(S, x, y, s, col) {
  const T = p => G.xf(p, { x, y, s });
  for (const dx of [-24, -8, 8, 24]) S.ln(T(G.curve([[dx, 0], [dx - 8, 22], [dx + 6, 44], [dx - 4, 66]])), 3);
  S.add(T(G.smooth([[-40, 2], [-38, -26], [-18, -44], [0, -48], [18, -44], [38, -26], [40, 2], [0, 8]], true, 0.9)), col);
  eye(S, T, -12, -18, 4); eye(S, T, 12, -18, 4);
  S.ln(T(G.curve([[-8, -6], [0, -2], [8, -6]])), 2);
}

function underwaterScene(S) {
  S.title = 'Unterwasser';
  S.add(G.rect(0, 0, 400, 500), C.skyLight);
  const band = (y0, amp) => { const p = []; for (let i = 0; i <= 8; i++) p.push([-20 + i * 55, y0 + (i % 2 ? -amp : amp)]); return p; };
  hill(S, band(150, 8), C.sky);
  hill(S, band(300, 8), C.teal);
  for (let i = S.int(2, 4); i > 0; i--) {
    const x = S.rand(20, 380), h = S.rand(150, 240), w = S.rand(26, 32), pts = [];
    for (let k = 0; k <= 5; k++) pts.push([x + (k % 2 ? 12 : -12) * (k ? 1 : 0), 480 - k * h / 5]);
    S.add(G.tube(pts, w, 16), S.pick([C.green, C.darkgreen, C.lightgreen]));
  }
  hill(S, [[-20, 430], [90, 410], [210, 432], [320, 412], [420, 428]], C.sand);
  if (S.chance(0.7)) S.add(G.smooth([[300, 440], [310, 400], [345, 386], [380, 400], [392, 440]], true, 0.9), C.gray);
  const main = S.pick(['fish', 'turtle', 'jelly']);
  const fcol = () => S.shuffle([C.orange, C.yellow, C.red, C.purple, C.pink, C.blue]);
  if (main === 'turtle') {
    turtle(S, 195, 260, S.rand(1.3, 1.4), S.chance(0.5));
    const [a, b] = fcol(); fish(S, S.rand(110, 290), 95, 0.95, S.chance(0.5), a, b);
  } else if (main === 'jelly') {
    const col = S.pick([C.pink, C.lilac, C.purple]);
    jelly(S, 120, 140, 1.5, col); jelly(S, 290, 200, 1.25, col);
    const [a, b] = fcol(); fish(S, 190, 335, 1.2, S.chance(0.5), a, b);
  } else {
    const spots = S.shuffle([[200, 115], [130, 235], [270, 340]]).slice(0, S.int(2, 3));
    spots.forEach(([x, y]) => { const [a, b] = fcol(); fish(S, x + S.rand(-10, 10), y, S.rand(1.25, 1.45), S.chance(0.5), a, b); });
  }
  starfish(S, S.rand(60, 140), 458, 36, S.pick([C.orange, C.red, C.pink]));
  shell(S, S.rand(220, 270), 462, 1.15, S.pick([C.pink, C.white, C.lilac]));
  const bx = S.pick([60, 340]);
  for (let i = 0; i < 4; i++) S.fix(G.circ(bx + (i % 2 ? 8 : -6), 220 - i * 40, 6 + i * 1.5), C.white);
}

/* ---------- Kategorien ---------- */

const CATEGORIES = {
  tiere: { name: 'Tiere', emoji: '🐾', color: '#ffb84d', gens: [catScene, birdScene, snailScene, butterflyScene, bunnyScene] },
  essen: { name: 'Essen', emoji: '🍔', color: '#ff7a7a', gens: [iceScene, burgerScene, cupcakeScene, pizzaScene, fruitScene] },
  trinken: { name: 'Trinken', emoji: '🥤', color: '#b48cff', gens: [juiceScene, shakeScene, mugScene, juiceboxScene] },
  berge: { name: 'Berge', emoji: '⛰️', color: '#6cc27a', gens: [mountainScene] },
  meer: { name: 'Meer', emoji: '🌊', color: '#4fb3ff', gens: [beachScene, underwaterScene] }
};

// Farbtöne für Schatten (dunkler) und Lichter (heller) bei Mittel/Profi
const TONES = {
  '#8fd3ff': ['#3b82f6', '#cfefff'], '#cfefff': ['#8fd3ff', '#e3f6ff'], '#ffd3a5': ['#ff9f43', '#fff3a0'],
  '#ffd93b': ['#ff9f43', '#fff3a0'], '#fff3a0': ['#ffd93b', '#ffffff'], '#ff9f43': ['#e8692b', '#ffd93b'],
  '#ff5a5f': ['#c62f3a', '#ff9ecd'], '#ff9ecd': ['#ff5a5f', '#ffd6e7'], '#ffd6e7': ['#ff9ecd', '#ffffff'],
  '#a77bff': ['#6f4bd8', '#d9ccff'], '#d9ccff': ['#a77bff', '#ffffff'], '#3b82f6': ['#2b4c9b', '#8fd3ff'],
  '#2b4c9b': ['#1c2f66', '#3b82f6'], '#2ec4b6': ['#1f8a80', '#c8f7dc'], '#c8f7dc': ['#a6e07a', '#ffffff'],
  '#4caf50': ['#2e7d32', '#a6e07a'], '#a6e07a': ['#4caf50', '#c8f7dc'], '#2e7d32': ['#1d5220', '#4caf50'],
  '#8d5a3b': ['#5e3a24', '#d9a066'], '#d9a066': ['#8d5a3b', '#f3d9a4'], '#f3d9a4': ['#d9a066', '#ffffff'],
  '#ffffff': ['#dcdcdc', null], '#dcdcdc': ['#9e9e9e', '#ffffff'], '#9e9e9e': ['#7c8fa6', '#dcdcdc'],
  '#7c8fa6': ['#4f5d70', '#dcdcdc'], '#e3f6ff': ['#cfefff', '#ffffff']
};
Object.assign(COLOR_NAMES, {
  '#e8692b': 'Dunkelorange', '#c62f3a': 'Dunkelrot', '#6f4bd8': 'Dunkellila', '#1c2f66': 'Nachtblau',
  '#1f8a80': 'Petrol', '#1d5220': 'Tannengrün', '#5e3a24': 'Dunkelbraun', '#4f5d70': 'Schiefergrau'
});

const LEVELS = {
  leicht: { name: 'Leicht', emoji: '🐣' },
  mittel: { name: 'Mittel', emoji: '🦊' },
  profi: { name: 'Profi', emoji: '🦉' },
  meister: { name: 'Meister', emoji: '🎨' }
};

// genIdx (optional): bestimmtes Motiv der Kategorie statt Zufall – für die Bildauswahl
function generatePicture(cat, seed, avoidTitle, level = 'leicht', genIdx = null) {
  const gens = CATEGORIES[cat].gens;
  let S;
  for (let attempt = 0; attempt < 6; attempt++) {
    S = new Scene(seed + attempt * 7919);
    S.level = level;
    const r = S.rng();
    let g = gens[genIdx != null ? genIdx % gens.length : Math.floor(r * gens.length)];
    if (Array.isArray(g)) g = g[Math.floor(S.rng() * g.length)];
    g(S);
    if (gens.length === 1 || genIdx != null || S.title !== avoidTitle) break;
  }
  return { title: S.title, items: S.items };
}
