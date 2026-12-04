'use strict';
// Malen nach Zahlen – App-Logik (Bildschirme, Malen, Speichern, Galerie, Teilen)

const $ = id => document.getElementById(id);
const svg = $('svg'), world = $('world');
const W = 400, H = 500;

/* ---------- Speicher (IndexedDB, nur lokal im Browser) ---------- */
const DB = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('malen-nach-zahlen', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' });
      r.onsuccess = () => res(this.db = r.result);
      r.onerror = () => rej(r.error);
    });
  },
  req(mode, fn) {
    return new Promise((res, rej) => {
      const q = fn(this.db.transaction('pics', mode).objectStore('pics'));
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  },
  put(o) { return this.req('readwrite', s => s.put(o)); },
  get(id) { return this.req('readonly', s => s.get(id)); },
  all() { return this.req('readonly', s => s.getAll()); },
  del(id) { return this.req('readwrite', s => s.delete(id)); }
};
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};

/* ---------- Zahlen-Positionen berechnen ---------- */
// Alle Flächen werden in eine unsichtbare Leinwand gezeichnet. Für jede Fläche wird der Punkt gesucht,
// der am weitesten vom Rand entfernt ist – dort steht die Zahl. Sehr kleine Flächen werden vorab eingefärbt.
// Zeichnet alle Elemente (Schattierungen nur innerhalb ihrer Fläche)
function drawItems(ctx, items, style) {
  items.forEach((it, k) => {
    const p = new Path2D(it.d);
    if (it.t === 'l') { if (style.line(it) !== false) ctx.stroke(p); ctx.globalAlpha = 1; return; }
    if (it.clip != null) { ctx.save(); ctx.clip(new Path2D(items[it.clip].d), items[it.clip].fr || 'nonzero'); }
    style.fill(it, k); ctx.fill(p, it.fr || 'nonzero');
    if (style.over) style.over(it, k, p);
    if (style.stroke(it, k)) ctx.stroke(p);
    if (it.clip != null) ctx.restore();
  });
}

function rasterOwners(items) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#000';
  drawItems(ctx, items, {
    line: it => { ctx.lineWidth = it.w + 1.5; },
    fill: (it, k) => { const id = k + 1; ctx.fillStyle = it.t === 'r' ? `rgb(${id & 255},${(id >> 8) & 255},7)` : '#000'; },
    stroke: () => { ctx.lineWidth = 2.5; return true; }
  });
  const data = ctx.getImageData(0, 0, W, H).data, N = W * H;
  const own = new Int32Array(N);
  for (let p = 0; p < N; p++) own[p] = data[p * 4 + 2] === 7 ? data[p * 4] + data[p * 4 + 1] * 256 : 0;
  return own;
}

/* ---------- Schattierung für größere Kinder ---------- */
// Große Flächen bekommen einen Schatten (dunklerer Ton), bei „Profi“ auch ein Licht (hellerer Ton).
function addShading(items, level, seed) {
  const rnd = rng32(seed ^ 0x5bd1e995);
  const own = rasterOwners(items);
  const st = new Map();
  for (let p = 0; p < own.length; p++) {
    const id = own[p]; if (!id) continue;
    const x = p % W, y = (p / W) | 0;
    let s = st.get(id);
    if (!s) st.set(id, s = { n: 0, x0: x, x1: x, y0: y, y1: y });
    s.n++; if (x < s.x0) s.x0 = x; if (x > s.x1) s.x1 = x; if (y < s.y0) s.y0 = y; if (y > s.y1) s.y1 = y;
  }
  // Schwierigkeit: Flächen ab „cell[0]“ Pixeln werden in viele kleine unregelmäßige Felder (ca. „cell[1]“ Pixel groß)
  // in Hell-/Dunkeltönen zerlegt; kleinere Flächen bekommen Schatten und Licht. Meister: rechteckiges Mosaik.
  const L = {
    leicht:  { shade: 600, light: 1500, extra: Infinity, mosaic: Infinity, band: null, cell: [1400, 650] },
    mittel:  { shade: 350, light: 900,  extra: 2400,     mosaic: Infinity, band: null, cell: [800, 380] },
    profi:   { shade: 250, light: 600,  extra: 1600,     mosaic: Infinity, band: null, cell: [500, 230] },
    meister: { shade: 200, light: Infinity, extra: Infinity, mosaic: 300, band: null, cell: null }
  }[level] || {};
  const minShade = L.shade, minLight = L.light;
  // Große Figurenteile bekommen zusätzlich einen tieferen Schatten und einen zweiten Lichtpunkt
  const minExtra = L.extra;
  const minMosaic = L.mosaic;
  // Farbverlauf: große Flächen werden in Streifen von hell (oben) nach dunkel (unten) geteilt
  // band = [Mindestfläche, Mindesthöhe, Streifenhöhe in px, höchstens Streifen]
  const bandCount = (n, h) => L.band && n >= L.band[0] && h >= L.band[1] ? Math.min(L.band[3], Math.max(3, Math.round(h / L.band[2]))) : 0;
  const out = [];
  items.forEach((it, k) => {
    const idx = out.length;
    out.push(it);
    const s = st.get(k + 1), tone = TONES[it.c];
    if (it.t !== 'r' || !s || !tone || s.n < minShade) return;
    const w = s.x1 - s.x0, h = s.y1 - s.y0;
    if (s.n >= minMosaic) {
      mosaic(s, w, h, it.c, tone, rnd).forEach(([poly, c]) => out.push({ t: 'r', d: G.d(G.poly(poly)), c, clip: idx }));
      out.push({ t: 'l', d: it.d, w: 2, of: idx });
      return;
    }
    if (L.cell && s.n >= L.cell[0]) {
      const cs = cellSplit(own, k + 1, s, w, h, it.c, L.cell[1], rnd);
      if (cs.length >= 3) {
        cs.forEach(([poly, c]) => out.push({ t: 'r', d: G.d(G.poly(poly)), c, clip: idx }));
        out.push({ t: 'l', d: it.d, w: 2, of: idx });
        return;
      }
    }
    // Streifen-Verlauf nur für breite Hintergründe (Himmel, Meer, Wiese) – Figuren bekommen Schatten + Licht
    const nb = w > 250 ? bandCount(s.n, h) : 0;
    if (nb) {
      gradientBands(s, w, h, it.c, nb, rnd).forEach(([d, c]) => out.push({ t: 'r', d, c, clip: idx }));
      out.push({ t: 'l', d: it.d, w: 2, of: idx });
      return;
    }
    let shade;
    if (w > 300) {
      const top = s.y0 < 5, amp = Math.min(14, h * 0.08), pts = [];
      const yb = top ? s.y0 + h * 0.3 : s.y1 - h * 0.38;
      for (let i = 0; i <= 8; i++) pts.push([-20 + i * 55, yb + (i % 2 ? -amp : amp) * (0.6 + rnd() * 0.8)]);
      const edge = top ? -30 : 530;
      const segs = G.smooth(pts, false);
      segs.push(['L', 420, edge], ['L', -20, edge], ['Z']);
      shade = G.d(segs);
    } else {
      shade = G.d(G.ell(s.x0 + w * (0.68 + rnd() * 0.1), s.y0 + h * 0.82, w * 0.5, h * 0.42, -0.3 + rnd() * 0.3));
    }
    out.push({ t: 'r', d: shade, c: tone[0], clip: idx });
    const { up, dn } = toneLadder(it.c);
    if (w <= 300 && s.n >= minExtra) {
      const deep = dn[1] || dn[0];
      if (deep) out.push({ t: 'r', d: G.d(G.ell(s.x0 + w * 0.8, s.y0 + h * 0.95, w * 0.32, h * 0.22, -0.3 + rnd() * 0.3)), c: deep, clip: idx });
      // Halbschatten-Band quer durch die Mitte
      out.push({ t: 'r', d: G.d(G.ell(s.x0 + w * 0.12, s.y0 + h * 0.75, w * 0.22, h * 0.2, 0.4)), c: tone[0], clip: idx });
      const l2 = up[up.length - 1];
      if (l2) out.push({ t: 'r', d: G.d(G.ell(s.x0 + w * 0.62, s.y0 + h * 0.2, w * 0.1, h * 0.08, rnd() - 0.5)), c: l2, clip: idx });
    }
    if (s.n >= minLight && tone[1] && w <= 300) {
      out.push({ t: 'r', d: G.d(G.ell(s.x0 + w * 0.32, s.y0 + h * 0.3, w * 0.17, h * 0.13, rnd() - 0.5)), c: tone[1], clip: idx });
      if (s.n >= minExtra && up[0]) out.push({ t: 'r', d: G.d(G.ell(s.x0 + w * 0.3, s.y0 + h * 0.28, w * 0.07, h * 0.05, 0)), c: up[0], clip: idx });
    }
    out.push({ t: 'l', d: it.d, w: 2, of: idx });
  });
  return out;
}

// Tonleiter einer Farbe: [heller2, hell, Grundfarbe, dunkel, dunkler2] (nur vorhandene, ohne Doppelte)
function toneLadder(base) {
  const t = TONES[base] || [], up = t[1], dn = t[0];
  const up2 = up && TONES[up] && TONES[up][1], dn2 = dn && TONES[dn] && TONES[dn][0];
  return { up: [up2, up].filter(c => c && c !== base), dn: [dn, dn2].filter(c => c && c !== base) };
}
// Verlauf: n leicht gewellte, schräge Streifen; Farben von hell nach dunkel
function gradientBands(s, w, h, base, n, rnd) {
  const { up, dn } = toneLadder(base);
  // Farbfolge: Tonleiter hell → dunkel, auf n Streifen verteilt (gleiche Farbe darf mehrfach vorkommen,
  // es bleiben trotzdem eigene kleine Felder)
  const ladder = [...up, base, ...dn];
  const lo = up.length ? 0 : ladder.indexOf(base), hi = ladder.length - 1;
  const merged = Array.from({ length: n }, (_, i) => ({ c: ladder[Math.round(lo + (hi - lo) * i / Math.max(1, n - 1))], k: 1 }));
  const tilt = (rnd() - 0.5) * 0.35, amp = Math.min(7, h / n * 0.18), ph = rnd() * 6, cx = (s.x0 + s.x1) / 2;
  // weit über den Rand hinaus, damit beim weichen Verlauf kein heller Saum entsteht
  const X0 = s.x0 - 40, X1 = s.x1 + 40, step = Math.max(18, (X1 - X0) / 12);
  const edge = (y) => { const pts = []; for (let x = X0; x <= X1 + 0.1; x += step) pts.push([x, y + tilt * (x - cx) + Math.sin(x / 23 + ph) * amp]); return pts; };
  const res = []; let done = 0;
  merged.forEach(({ c, k }, i) => {
    const ya = s.y0 + h * done / n, yb = s.y0 + h * (done + k) / n; done += k;
    const top = i === 0 ? [[X0, s.y0 - 40 - Math.abs(tilt) * w], [X1, s.y0 - 40 - Math.abs(tilt) * w]] : edge(ya);
    const bot = i === merged.length - 1 ? [[X1, s.y1 + 40 + Math.abs(tilt) * w], [X0, s.y1 + 40 + Math.abs(tilt) * w]] : edge(yb).reverse();
    const segs = i === 0 ? [['M', ...top[0]], ['L', ...top[1]]] : G.smooth(top, false);
    if (i === merged.length - 1) segs.push(['L', ...bot[0]], ['L', ...bot[1]]);
    else { const b = G.smooth(bot, false); b[0][0] = 'L'; segs.push(...b); }
    segs.push(['Z']);
    res.push([G.d(segs), c]);
  });
  return res;
}

// Fläche in viele kleine, unregelmäßige Felder zerlegen (Voronoi-Zellen um zufällig verschobene Rasterpunkte).
// Farbton nach Lage: oben links hell, unten rechts dunkel, leicht gestreut → wirkt wie ein gemalter Farbverlauf.
function cellSplit(own, id, s, w, h, base, tileArea, rnd) {
  const sp = Math.sqrt(tileArea), pts = [];
  for (let gy = s.y0 + sp * 0.5; gy < s.y1 + sp * 0.5; gy += sp) for (let gx = s.x0 + sp * 0.5; gx < s.x1 + sp * 0.5; gx += sp) {
    const x = gx + (rnd() - 0.5) * sp * 0.7, y = gy + (rnd() - 0.5) * sp * 0.7;
    const xi = Math.round(x), yi = Math.round(y);
    if (xi >= 0 && yi >= 0 && xi < W && yi < H && own[yi * W + xi] === id) pts.push([x, y]);
  }
  if (pts.length < 3) return [];
  const { up, dn } = toneLadder(base), ladder = [...up, base, ...dn], bi = up.length;
  const box = [[s.x0 - 12, s.y0 - 12], [s.x1 + 12, s.y0 - 12], [s.x1 + 12, s.y1 + 12], [s.x0 - 12, s.y1 + 12]];
  return pts.map(([px, py]) => {
    let poly = box;
    for (const [qx, qy] of pts) {
      if (qx === px && qy === py) continue;
      // Halbebene: Punkte, die näher an p als an q liegen
      const nx = qx - px, ny = qy - py, c0 = (nx * (px + qx) + ny * (py + qy)) / 2, res = [];
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        const da = nx * a[0] + ny * a[1] - c0, db = nx * b[0] + ny * b[1] - c0;
        if (da <= 0) res.push(a);
        if ((da <= 0) !== (db <= 0)) { const t = da / (da - db); res.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
      }
      poly = res; if (poly.length < 3) break;
    }
    // Lage im Verlauf (−1 hell … +1 dunkel) → Ton aus der Tonleiter
    const f = ((px - s.x0) / Math.max(w, 1) * 0.4 + (py - s.y0) / Math.max(h, 1) * 0.6) * 2 - 1 + (rnd() - 0.5) * 0.7;
    const ti = Math.max(0, Math.min(ladder.length - 1, Math.round(bi + f * (f < 0 ? bi : dn.length))));
    return [poly.map(p => [+p[0].toFixed(1), +p[1].toFixed(1)]), ladder[ti]];
  }).filter(c => c[0].length >= 3);
}

// Mosaik (Stufe Meister): Fläche in rechteckige Kacheln zerlegen, Farbton von hell (links oben) nach dunkel (rechts unten)
function mosaic(s, w, h, base, tone, rnd) {
  const n = Math.max(4, Math.min(900, Math.round(s.n / 70)));
  const cols = Math.max(1, Math.round(Math.sqrt(n * w / Math.max(h, 1))));
  const rows = Math.max(1, Math.round(n / cols));
  // Rechteck-Kacheln: gleich hohe Reihen, jede Reihe mit leicht unterschiedlich breiten Kacheln
  const dark = tone[0], light = tone[1] || base;
  const x0 = s.x0 - 3, y0 = s.y0 - 3, ww = w + 6, rh = (h + 6) / rows, cells = [];
  for (let r = 0; r < rows; r++) {
    const wts = Array.from({ length: cols }, () => 0.7 + rnd() * 0.6), sum = wts.reduce((a, b) => a + b, 0);
    let x = x0;
    wts.forEach(wt => {
      const cw = ww * wt / sum, y = y0 + r * rh;
      const f = ((x + cw / 2 - s.x0) / w) * 0.45 + ((y + rh / 2 - s.y0) / h) * 0.55 + (rnd() - 0.5) * 0.35;
      cells.push([[[x, y], [x + cw, y], [x + cw, y + rh], [x, y + rh]], f < 0.36 ? light : f > 0.68 ? dark : base]);
      x += cw;
    });
  }
  return cells;
}

function computeLabels(items, minD = 5.5, minFont = 8) {
  const own = rasterOwners(items), N = W * H;
  const dist = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const x = p % W, y = (p / W) | 0;
    dist[p] = (own[p] === 0 || x === 0 || y === 0 || x === W - 1 || y === H - 1) ? 0 : 1e9;
  }
  const D = Math.SQRT2;
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const p = y * W + x; if (!dist[p]) continue;
    dist[p] = Math.min(dist[p], dist[p - 1] + 1, dist[p - W] + 1, dist[p - W - 1] + D, dist[p - W + 1] + D);
  }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) {
    const p = y * W + x; if (!dist[p]) continue;
    dist[p] = Math.min(dist[p], dist[p + 1] + 1, dist[p + W] + 1, dist[p + W + 1] + D, dist[p + W - 1] + D);
  }
  const best = new Map();
  for (let p = 0; p < N; p++) {
    const id = own[p]; if (!id) continue;
    const b = best.get(id);
    if (!b || dist[p] > b.d) best.set(id, { d: dist[p], p });
  }
  const labels = {}, tiny = [];
  items.forEach((it, k) => {
    if (it.t !== 'r') return;
    const b = best.get(k + 1);
    if (!b || b.d < minD) { tiny.push(k); return; }
    const x = b.p % W + 0.5, y = ((b.p / W) | 0) + 0.5;
    labels[k] = [x, y, +Math.min(26, Math.max(minFont, b.d * 1.15)).toFixed(1)];
  });
  return { labels, tiny };
}

/* ---------- Bild erzeugen ---------- */
let level = LEVELS[LS.get('mnz-level')] ? LS.get('mnz-level') : 'mittel';

function newPicture(cat, avoidTitle, seed = (Math.random() * 2 ** 31) | 0, genIdx = null) {
  const g = generatePicture(cat, seed, avoidTitle, level, genIdx);
  const items = addShading(g.items, level, seed); // auch Leicht bekommt jetzt einige Schattenfelder
  const { labels, tiny } = computeLabels(items, { leicht: 4.5, mittel: 4, profi: 3.5, meister: 3.2 }[level], 6);
  const palette = [];
  items.forEach((it, k) => {
    if (it.t === 'r' && !tiny.includes(k) && !palette.includes(it.c)) palette.push(it.c);
  });
  palette.sort((a, b) => colorKey(a) - colorKey(b));
  return {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    cat, title: g.title, seed, level, created: Date.now(), updated: Date.now(),
    items, labels, palette, filled: tiny.slice(), pre: tiny.length, done: false, started: false
  };
}

/* ---------- Zustand ---------- */
// Hilfe-Leuchten einmalig ausschalten (Wunsch: Zahlen selbst suchen); mit 💡 kann man sie wieder einschalten
if (!LS.get('mnz-hint-v2')) { LS.set('mnz-hint', '0'); LS.set('mnz-hint-v2', '1'); }
let pic = null, filled = new Set(), sel = 1, hint = LS.get('mnz-hint') === '1';
let regionEls = [], glitEls = [], labelEls = {}, glitter = { '0': '', gems: 'gems' }[LS.get('mnz-glit')] ?? 'stars'; // 'stars' | 'gems' | '' (aus)

/* ---------- Glitzer ---------- */
// Funkelnde Sterne als Muster über ausgemalten Feldern (weiß und gold, damit es auf hellen und dunklen Farben sichtbar ist)
// Dichtes Muster: viele funkelnde Sterne (weiß, gold, rosa, türkis) + feiner Glitzerstaub
const GLIT_COLS = ['#ffffff', '#ffffff', '#ffe36b', '#fff3b0', '#ffc2e8', '#c8fbff'];
const SPARKLES = [], DOTS = [];
{
  const r = rng32(4242);
  for (let i = 0; i < 12; i++) SPARKLES.push([+(r() * 42).toFixed(1), +(r() * 42).toFixed(1), +(2.5 + r() * 4.5).toFixed(1),
    GLIT_COLS[i % GLIT_COLS.length], +(0.8 + r() * 1.1).toFixed(2), +(r() * 1.5).toFixed(2)]);
  for (let i = 0; i < 26; i++) DOTS.push([+(r() * 42).toFixed(1), +(r() * 42).toFixed(1), +(0.5 + r() * 0.9).toFixed(2),
    i % 3 === 0 ? '#ffe36b' : '#ffffff', +(0.6 + r() * 1.2).toFixed(2), +(r() * 1.2).toFixed(2)]);
}
const starPath = (x, y, s) => `M${x} ${y - s}L${x + s * 0.25} ${y - s * 0.25}L${x + s} ${y}L${x + s * 0.25} ${y + s * 0.25}L${x} ${y + s}L${x - s * 0.25} ${y + s * 0.25}L${x - s} ${y}L${x - s * 0.25} ${y - s * 0.25}Z`;
const GLITTER_SVG = '<pattern id="glitpat" width="42" height="42" patternUnits="userSpaceOnUse">' +
  SPARKLES.map(([x, y, s, c, dur, beg]) =>
    `<path d="${starPath(x, y, s)}" fill="${c}"><animate attributeName="opacity" values="0;1;0" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></path>`).join('') +
  DOTS.map(([x, y, r, c, dur, beg], i) => i % 2
    ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".85"/>`
    : `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"><animate attributeName="opacity" values=".15;1;.15" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/></circle>`).join('') + '</pattern>';
// Glitzersteinchen: dicht gesetzte kleine Strass-Steinchen (versetztes Raster) mit Lichtpunkt, einige funkeln
const GEMS = [];
{
  const r = rng32(777), tints = ['#ffffff', '#ffffff', '#fff6c8', '#ffe0f4', '#e0fbff'];
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++)
    GEMS.push([col * 6 + (row % 2 ? 3 : 0) + 1.5, row * 6 + 1.5, tints[(row * 4 + col) % tints.length],
      r() < 0.45 ? +(0.9 + r() * 1.4).toFixed(2) : 0, +(r() * 1.5).toFixed(2)]);
}
// Steinchen lassen die Feldfarbe kräftig durchscheinen: kleiner weißer Lichtpunkt, dunkler Rand für Tiefe
const GEM_SVG = '<radialGradient id="gemgrad" cx="38%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".85"/>' +
  '<stop offset=".3" stop-color="#fff" stop-opacity=".1"/><stop offset=".7" stop-color="#000" stop-opacity=".05"/>' +
  '<stop offset="1" stop-color="#000" stop-opacity=".38"/></radialGradient>' +
  '<pattern id="gempat" width="24" height="24" patternUnits="userSpaceOnUse">' +
  GEMS.map(([x, y, c, dur, beg]) =>
    `<g><circle cx="${x}" cy="${y}" r="2" fill="url(#gemgrad)" stroke="${c}" stroke-width=".45" stroke-opacity=".7"/>` +
    `<circle cx="${x - 0.6}" cy="${y - 0.6}" r=".55" fill="#fff"/>` +
    (dur ? `<animate attributeName="opacity" values=".45;1;.45" dur="${dur}s" begin="${beg}s" repeatCount="indefinite"/>` : '') + '</g>').join('') +
  '</pattern>';
// Bei Glitzersteinchen leuchten die Farben kräftiger (mehr Sättigung, Pastell wird satt; Weiß/Grau bleiben)
const vividCache = {};
function vivid(hex) {
  if (vividCache[hex]) return vividCache[hex];
  const n = parseInt(hex.slice(1), 16), R = (n >> 16 & 255) / 255, Gr = (n >> 8 & 255) / 255, B = (n & 255) / 255;
  const mx = Math.max(R, Gr, B), mn = Math.min(R, Gr, B), d = mx - mn;
  if (d < 0.05) return (vividCache[hex] = hex);
  let l = (mx + mn) / 2, sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === R ? (Gr - B) / d + (Gr < B ? 6 : 0) : mx === Gr ? (B - R) / d + 2 : (R - Gr) / d + 4; h /= 6;
  sat = Math.min(1, sat * 1.4 + 0.25); l = l > 0.6 ? 0.6 + (l - 0.6) * 0.45 : l * 0.95;
  const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, p = 2 * l - q;
  const ch = t => { t = (t + 1) % 1;
    const v = t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
    return Math.round(v * 255).toString(16).padStart(2, '0'); };
  return (vividCache[hex] = '#' + ch(h + 1 / 3) + ch(h) + ch(h - 1 / 3));
}
const fillOf = c => glitter === 'gems' ? vivid(c) : c;
const glitPatterns = {};
function canvasGlitter(ctx, mode) {
  if (!glitPatterns[mode]) {
    const size = mode === 'gems' ? 24 : 42;
    const t = document.createElement('canvas'); t.width = size; t.height = size;
    const c = t.getContext('2d');
    if (mode === 'gems') {
      GEMS.forEach(([x, y, col]) => {
        const g = c.createRadialGradient(x - 0.5, y - 0.6, 0, x, y, 2.2);
        g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(0.3, 'rgba(255,255,255,.1)'); g.addColorStop(0.7, 'rgba(0,0,0,.05)'); g.addColorStop(1, 'rgba(0,0,0,.38)');
        c.fillStyle = g; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill();
        c.strokeStyle = col; c.globalAlpha = 0.7; c.lineWidth = 0.45; c.stroke(); c.globalAlpha = 1;
        c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 0.6, y - 0.6, 0.55, 0, 7); c.fill();
      });
    } else {
      SPARKLES.forEach(([x, y, s, col]) => { c.fillStyle = col; c.globalAlpha = 1; c.fill(new Path2D(starPath(x, y, s))); });
      DOTS.forEach(([x, y, r, col]) => { c.fillStyle = col; c.globalAlpha = 0.85; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); });
    }
    glitPatterns[mode] = t;
  }
  return ctx.createPattern(glitPatterns[mode], 'repeat');
}

function numOf(k) { return pic.palette.indexOf(pic.items[k].c) + 1; }
function regionsOf(n) { return pic.items.map((it, k) => k).filter(k => pic.items[k].t === 'r' && numOf(k) === n); }
function remaining(n) { return regionsOf(n).filter(k => !filled.has(k)).length; }
function totalRegions() { return pic.items.filter(it => it.t === 'r').length; }

// Sortierschlüssel für die Farbleiste: nach Farbton, ähnliche Töne nebeneinander, Grautöne am Ende
function colorKey(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  if (d < 0.12) return 1000 - l;
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360 + 15) % 360;
  return Math.round(h / 30) * 10 + (1 - l) * 9;
}

function mix(hex, f) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const m = c => Math.round(c + (255 - c) * f);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}
function lum(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

/* ---------- Bildschirme ---------- */
function show(name, push = true) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === name));
  if (push && history.state?.screen !== name) history.pushState({ screen: name }, '', name === 'home' ? '#' : '#' + name);
  if (name === 'home') renderHome();
  if (name === 'gallery') renderGallery();
}
window.addEventListener('popstate', e => {
  const s = e.state?.screen || 'home';
  if (s === 'paint' && !pic) return show('home', false);
  if (s === 'pick' && !pickCat) return show('home', false);
  $('done').hidden = true;
  show(s, false);
});

/* ---------- Start ---------- */
function renderHome() {
  const box = $('cats');
  if (!box.childElementCount) {
    Object.entries(CATEGORIES).forEach(([key, c]) => {
      const b = document.createElement('button');
      b.className = 'cat'; b.style.background = c.color;
      b.innerHTML = `<span class="e">${c.emoji}</span>${c.name}`;
      b.onclick = () => c.photo ? pickPhoto() : openPick(key);
      box.appendChild(b);
    });
    const b = document.createElement('button');
    b.className = 'cat surprise';
    b.innerHTML = '<span class="e">🎲</span>Überraschung';
    b.onclick = () => startNew(null);
    box.appendChild(b);
  }
  const lv = $('levels');
  lv.innerHTML = Object.entries(LEVELS).map(([k, l]) =>
    `<button data-l="${k}" class="${k === level ? 'on' : ''}" aria-pressed="${k === level}">${l.emoji} ${l.name}</button>`).join('');
  lv.querySelectorAll('button').forEach(b => b.onclick = () => {
    level = b.dataset.l; LS.set('mnz-level', level); renderHome();
  });
  const last = LS.get('mnz-last');
  $('continue').hidden = true;
  if (last) DB.get(last).then(p => {
    if (!p || p.done) return;
    $('contThumb').src = p.thumb || '';
    $('contInfo').textContent = `${CATEGORIES[p.cat].emoji} ${p.title} – ${progressPct(p)} % fertig`;
    $('continue').hidden = false;
    $('continue').onclick = () => openPicture(p);
  }).catch(() => { });
}
function progressPct(p) {
  const total = p.items.filter(it => it.t === 'r').length - p.pre;
  return total > 0 ? Math.round((p.filled.length - p.pre) / total * 100) : 100;
}

/* ---------- Bildauswahl: ca. 20 Bilder je Kategorie zum Durchscrollen ---------- */
const PICK_COUNT = 20;
let pickCat = null, pickObs = null;
function pickBase(cat) {
  let b = +LS.get('mnz-pick-' + cat);
  if (!b) { b = ((Math.random() * 2 ** 30) | 0) + 1; LS.set('mnz-pick-' + cat, String(b)); }
  return b;
}
// Bild i: Motive der Reihe nach (so kommt jedes Tier/Motiv vor), Farben/Pose per Startwert
const pickSeed = (cat, i) => (pickBase(cat) + i * 104729) % 2 ** 31;
function openPick(cat) {
  pickCat = cat;
  const c = CATEGORIES[cat];
  $('pkTitle').textContent = `${c.emoji} ${c.name}`;
  renderPick();
  show('pick');
}
function renderPick() {
  const cat = pickCat, grid = $('pgrid');
  grid.innerHTML = ''; grid.scrollTop = 0;
  if (pickObs) pickObs.disconnect();
  // Vorschaubilder erst zeichnen, wenn sie ins Bild scrollen (schont das Handy)
  pickObs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    pickObs.unobserve(e.target); drawPickThumb(e.target);
  }), { root: grid, rootMargin: '300px' });
  for (let i = 0; i < PICK_COUNT; i++) {
    const t = document.createElement('button');
    t.className = 'tile pick'; t.dataset.i = i;
    t.innerHTML = `<canvas width="200" height="250"></canvas><div class="meta"><span>…</span></div>`;
    t.onclick = () => {
      pic = newPicture(cat, null, pickSeed(cat, i), i);
      openPicture(pic);
    };
    grid.appendChild(t); pickObs.observe(t);
  }
  const more = document.createElement('button');
  more.className = 'btn more'; more.textContent = '🔄 Andere Bilder';
  more.onclick = () => { LS.set('mnz-pick-' + cat, String(((Math.random() * 2 ** 30) | 0) + 1)); renderPick(); };
  grid.appendChild(more);
}
function drawPickThumb(t) {
  const i = +t.dataset.i, g = generatePicture(pickCat, pickSeed(pickCat, i), null, level, i);
  const cv = t.querySelector('canvas'), ctx = cv.getContext('2d');
  ctx.scale(0.5, 0.5);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#3d3d3d';
  drawItems(ctx, g.items, {
    line: it => { ctx.lineWidth = it.w; },
    fill: it => { ctx.fillStyle = it.c; },
    stroke: it => { ctx.lineWidth = 2; return !(it.t === 'f' && it.ns); }
  });
  t.querySelector('.meta span').textContent = g.title;
}

/* ---------- Eigenes Foto ---------- */
function pickPhoto() { const inp = $('photoIn'); inp.value = ''; inp.click(); }
$('photoIn').onchange = async e => {
  const file = e.target.files && e.target.files[0]; if (!file) return;
  const busy = $('busy'); busy.hidden = false;
  try {
    const r = await photoToPicture(file, level, msg => { $('busyMsg').textContent = msg; });
    $('busyMsg').textContent = 'Zahlen werden verteilt …';
    await new Promise(res => setTimeout(res, 0));
    const { labels, tiny } = computeLabels(r.items, { leicht: 4, mittel: 3.2, profi: 2.8, meister: 2.4 }[level], 4.5);
    const palette = [];
    r.items.forEach((it, k) => { if (!tiny.includes(k) && !palette.includes(it.c)) palette.push(it.c); });
    palette.sort((a, b) => colorKey(a) - colorKey(b));
    pic = {
      id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      cat: 'foto', title: 'Mein Foto', photo: true, original: r.thumb, seed: 0, level,
      created: Date.now(), updated: Date.now(),
      items: r.items, labels, palette, filled: tiny.slice(), pre: tiny.length, done: false, started: false
    };
    busy.hidden = true;
    openPicture(pic);
  } catch (err) {
    busy.hidden = true;
    toast('Das Foto hat leider nicht geklappt 😕');
    console.error(err);
  }
};

function startNew(cat, avoidTitle) {
  if (cat === 'foto') return pickPhoto();
  const keys = Object.keys(CATEGORIES).filter(k => CATEGORIES[k].gens.length);
  const c = cat || keys[Math.floor(Math.random() * keys.length)];
  pic = newPicture(c, avoidTitle);
  pic.surprise = !cat;
  openPicture(pic);
}

function openPicture(p) {
  pic = p;
  filled = new Set(p.filled);
  resetView();
  renderPicture();
  const firstOpen = pic.palette.findIndex((c, i) => remaining(i + 1) > 0);
  sel = firstOpen >= 0 ? firstOpen + 1 : 1;
  renderPalette();
  applyHighlights();
  updateProgress();
  $('ptitle').textContent = `${CATEGORIES[p.cat].emoji} ${p.title}` + (p.level && p.level !== 'leicht' ? ` · ${LEVELS[p.level].emoji}` : '');
  if (pic.started) LS.set('mnz-last', pic.id);
  show('paint');
}

/* ---------- Bild anzeigen ---------- */
/* ---------- Farbverlauf beim Ausmalen ----------
   Ist ein Feld ausgemalt und sind auch alle seine Nachbarfelder ausgemalt, verschwindet seine schwarze
   Linie und seine Farbe geht weich in die Nachbarfarben über.
   Technik (schnell auch bei 1000 Feldern): eine Kopie ALLER Farbflächen wird als Ganzes EINMAL weichgezeichnet
   und über das Bild gelegt – aber nur dort sichtbar, wo verlaufene Felder sind (Maske). Linien, Details
   und noch nicht verlaufene Felder bleiben in der Maske schwarz und damit scharf. */
let groups = {}, neigh = {}, meltedGroups = new Set(), meltedFields = new Set(), outlineEls = {}, blendEls = [], maskEls = [], maskLineEls = {};
function computeGroups() {
  groups = {}; neigh = {};
  pic.items.forEach((it, k) => { if (it.clip != null) (groups[it.clip] = groups[it.clip] || [it.clip]).push(k); });
  // Nachbarn über die Linien hinweg finden: Pixel in 5 px Abstand gehören zu einem anderen Feld
  const own = rasterOwners(pic.items);
  const add = (a, b) => { (neigh[a] = neigh[a] || new Set()).add(b); };
  for (let y = 0; y < H - 5; y += 2) for (let x = 0; x < W - 5; x += 2) {
    const a = own[y * W + x]; if (!a) continue;
    for (const q of [y * W + x + 5, (y + 5) * W + x, (y + 5) * W + x + 5]) {
      const b = own[q];
      if (b && b !== a) { add(a - 1, b - 1); add(b - 1, a - 1); }
    }
  }
}
function updateMelt() {
  meltedFields = new Set(); meltedGroups = new Set();
  pic.items.forEach((it, k) => {
    if (it.t === 'r' && filled.has(k) && [...(neigh[k] || [])].every(n => filled.has(n))) meltedFields.add(k);
  });
  // Umriss einer schattierten Fläche verschwindet, wenn alle Felder darin verlaufen sind
  for (const [p, ks] of Object.entries(groups)) if (ks.every(k => meltedFields.has(k))) meltedGroups.add(+p);
  if (!world.firstChild) return;
  regionEls.forEach((el, k) => {
    if (!el) return;
    const m = meltedFields.has(k);
    el.classList.toggle('m', m);
    // statt schwarzer Linie eine Kante in der eigenen Farbe – schließt helle Haarlinien zwischen den Flächen
    el.style.stroke = m ? fillOf(pic.items[k].c) : '';
    const b = blendEls[k];
    if (b) b.style.fill = filled.has(k) ? fillOf(pic.items[k].c) : '#fff';
    maskEls[k]?.classList.toggle('on', m);
  });
  for (const [p, els] of Object.entries(outlineEls)) els.forEach(el => el.classList.toggle('m', meltedGroups.has(+p)));
  for (const [p, els] of Object.entries(maskLineEls)) els.forEach(el => el.classList.toggle('m', meltedGroups.has(+p)));
}

// Alle Elemente des Bildes in Zeichenreihenfolge ausgeben; Schattierungs-Felder (clip) gruppiert in ihrer Grundfläche
function layerOut(items, out, emit) {
  for (let k = 0; k < items.length; k++) {
    const it = items[k];
    if (it.clip != null) {
      const p = it.clip;
      out.push(`<g clip-path="url(#cp${p})">`);
      while (k < items.length && items[k].clip === p) { emit(items[k], k); k++; }
      k--;
      out.push('</g>');
      continue;
    }
    emit(it, k);
  }
}

function renderPicture() {
  svg.classList.toggle('thin', !!pic.photo); // Fotos: viele kleine Felder → dünnere Linien
  const out = [], clips = new Set(pic.items.filter(it => it.clip != null).map(it => it.clip));
  computeGroups();
  out.push('<defs>', GLITTER_SVG, GEM_SVG,
    '<filter id="blend" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.5"/></filter>');
  clips.forEach(k => out.push(`<clipPath id="cp${k}"><path d="${pic.items[k].d}"${pic.items[k].fr ? ` clip-rule="${pic.items[k].fr}"` : ''}/></clipPath>`));
  // Bild auf seinen Rahmen zuschneiden, damit weiche Übergänge nicht über den Rand hinauslaufen
  out.push(`<clipPath id="frame"><rect x="0" y="0" width="${W}" height="${H}"/></clipPath>`, '</defs>', '<g clip-path="url(#frame)">');
  const items = pic.items;
  for (let k = 0; k < items.length; k++) {
    const it = items[k], fr = it.fr ? ` fill-rule="${it.fr}"` : '';
    if (it.clip != null) {
      // zusammenhängende Schattierungs-Felder einer Fläche: Farben in eine Gruppe (für den Verlauf),
      // Glitzer in eine eigene Gruppe darüber (bleibt scharf)
      const p = it.clip, run = [];
      while (k < items.length && items[k].clip === p) run.push(k++);
      k--;
      out.push(`<g class="grp" data-grp="${p}" clip-path="url(#cp${p})">`);
      run.forEach(j => out.push(`<path class="r" data-i="${j}" d="${items[j].d}"${items[j].fr ? ` fill-rule="${items[j].fr}"` : ''}/>`));
      out.push('</g>');
      continue;
    }
    if (it.t === 'r') out.push(`<path class="r" data-i="${k}" d="${it.d}"${fr}/>`);
    else if (it.t === 'f') out.push(`<path class="f${it.ns ? ' ns' : ''}" d="${it.d}"${fr} style="fill:${it.c}"/>`);
    else out.push(`<path class="l"${it.of != null ? ` data-of="${it.of}"` : ''} d="${it.d}" stroke-width="${it.w}"/>`);
  }
  // Verlaufs-Ebene: weichgezeichnete Farbkopie + Glitzer, sichtbar nur durch die Maske
  // Masken: „mm“ = verlaufene Felder (für den weichen Übergang), „gm“ = ausgemalte Felder (für den Glitzer).
  // Linien und Details sind in beiden Masken schwarz und bleiben damit scharf sichtbar.
  const maskOf = (id, cls) => {
    const m = [`<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}">`];
    layerOut(items, m, (it, k) => {
      const fr = it.fr ? ` fill-rule="${it.fr}"` : '';
      if (it.t === 'r') m.push(`<path class="${cls}" data-k="${k}" d="${it.d}"${fr}/>`);
      else if (it.t === 'f') m.push(`<path class="mf${it.ns ? ' ns' : ''}" d="${it.d}"${fr}/>`);
      else m.push(`<path class="ml"${it.of != null ? ` data-of="${it.of}"` : ''} d="${it.d}" stroke-width="${it.w + 0.5}"/>`);
    });
    m.push('</mask>');
    return m;
  };
  out.push(...maskOf('mm', 'mk'), ...maskOf('gm', 'gk'));
  // Verlaufs-Ebene: Kopie aller Farbflächen, als Ganzes EINMAL weichgezeichnet
  out.push('<g class="blendwrap" mask="url(#mm)"><g filter="url(#blend)">');
  out.push(`<rect x="-20" y="-20" width="${W + 40}" height="${H + 40}" fill="#fff"/>`);
  layerOut(items, out, (it, k) => {
    if (it.t === 'r') out.push(`<path class="bc" data-b="${k}" d="${it.d}"${it.fr ? ` fill-rule="${it.fr}"` : ''}/>`);
  });
  out.push('</g></g>');
  // EINE Glitzerschicht für das ganze Bild, sichtbar nur auf ausgemalten Feldern
  out.push(`<rect class="glitall" mask="url(#gm)" x="0" y="0" width="${W}" height="${H}"/>`);
  out.push('</g>');
  for (const [k, [x, y, fs]] of Object.entries(pic.labels)) {
    out.push(`<text data-i="${k}" x="${x}" y="${y}" font-size="${fs}">${numOf(+k)}</text>`);
  }
  world.innerHTML = out.join('');
  regionEls = []; glitEls = [];
  world.querySelectorAll('.r').forEach(el => { regionEls[+el.dataset.i] = el; });
  world.querySelectorAll('.gk').forEach(el => { glitEls[+el.dataset.k] = el; }); // Glitzer-Maske je Feld
  blendEls = []; outlineEls = {}; maskEls = []; maskLineEls = {};
  world.querySelectorAll('.bc').forEach(el => { blendEls[+el.dataset.b] = el; });
  world.querySelectorAll('.mk').forEach(el => { maskEls[+el.dataset.k] = el; });
  world.querySelectorAll('.l[data-of]').forEach(el => { (outlineEls[el.dataset.of] = outlineEls[el.dataset.of] || []).push(el); });
  world.querySelectorAll('.ml[data-of]').forEach(el => { (maskLineEls[el.dataset.of] = maskLineEls[el.dataset.of] || []).push(el); });
  labelEls = {};
  world.querySelectorAll('text').forEach(el => { labelEls[el.dataset.i] = el; });
  filled.forEach(k => paintRegion(k, false));
  updateMelt();
  // Funkeln (Animation) nur bei Bildern mit nicht zu vielen Feldern – sonst wird das Handy langsam
  if (regionEls.filter(Boolean).length > 200) svg.pauseAnimations(); else svg.unpauseAnimations();
}

function paintRegion(k, anim = true) {
  const el = regionEls[k]; if (!el) return;
  el.style.fill = fillOf(pic.items[k].c);
  glitEls[k]?.classList.add('on');
  labelEls[k]?.classList.add('hide');
  if (anim && el.animate) el.animate([{ opacity: 0.4 }, { opacity: 1 }], { duration: 250 });
}

function applyHighlights() {
  regionEls.forEach((el, k) => {
    if (!el || filled.has(k)) return;
    el.style.fill = hint && numOf(k) === sel ? mix(pic.items[k].c, 0.6) : '';
  });
}

function blinkTargets() {
  regionsOf(sel).forEach(k => {
    const el = regionEls[k];
    if (!el || filled.has(k)) return;
    el.classList.remove('blink'); void el.getBBox(); el.classList.add('blink');
    setTimeout(() => el.classList.remove('blink'), 950);
  });
}

/* ---------- Farbpalette ---------- */
function renderPalette() {
  const nav = $('palette'); nav.innerHTML = '';
  pic.palette.forEach((c, i) => {
    const n = i + 1, b = document.createElement('button');
    b.className = 'sw'; b.style.background = c; b.style.color = lum(c) > 0.6 ? '#3b3355' : '#fff';
    b.textContent = n; b.dataset.n = n;
    b.setAttribute('aria-label', `Farbe ${n}: ${COLOR_NAMES[c] || ''}`);
    b.onclick = () => selectColor(n, true);
    nav.appendChild(b);
  });
  updatePalette();
}
function updatePalette() {
  $('palette').querySelectorAll('.sw').forEach(b => {
    const n = +b.dataset.n;
    b.classList.toggle('sel', n === sel);
    b.classList.toggle('done', remaining(n) === 0);
  });
}
function selectColor(n, user) {
  sel = n;
  updatePalette(); applyHighlights();
  const b = $('palette').querySelector(`[data-n="${n}"]`);
  b?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  // kein Aufblinken mehr beim Farbwählen – die Zahlen sucht man selbst (Hilfe nur über 💡)
}

/* ---------- Malen ---------- */
function tapAt(cx, cy) {
  const el = document.elementFromPoint(cx, cy);
  if (!el || !el.classList.contains('r')) return;
  const k = +el.dataset.i;
  if (filled.has(k)) return;
  const n = numOf(k);
  if (n !== sel) {
    el.classList.remove('nope'); void el.getBBox(); el.classList.add('nope');
    setTimeout(() => el.classList.remove('nope'), 520);
    const sw = $('palette').querySelector(`[data-n="${n}"]`);
    if (sw) { sw.classList.remove('wiggle'); void sw.offsetWidth; sw.classList.add('wiggle'); }
    navigator.vibrate?.(40);
    toast(`Hier kommt Farbe ${n} hin 🙂`);
    return;
  }
  filled.add(k);
  paintRegion(k);
  updateMelt();
  pic.started = true;
  LS.set('mnz-last', pic.id);
  updateProgress();
  if (remaining(sel) === 0) {
    updatePalette();
    const next = pic.palette.findIndex((c, i) => remaining(i + 1) > 0);
    if (next >= 0) setTimeout(() => selectColor(next + 1, false), 350);
  }
  if (filled.size === totalRegions()) finish();
  else scheduleSave();
}

function updateProgress() {
  const total = totalRegions() - pic.pre;
  const pct = total > 0 ? (filled.size - pic.pre) / total * 100 : 100;
  $('pbar').style.width = pct + '%';
}

/* ---------- Speichern ---------- */
let saveTimer = null;
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 500); }
async function save() {
  clearTimeout(saveTimer);
  if (!pic || !pic.started) return;
  pic.filled = [...filled];
  pic.updated = Date.now();
  pic.thumb = renderToCanvas(0.4).toDataURL('image/png');
  try { await DB.put(pic); } catch (e) { toast('Speichern hat nicht geklappt'); }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

function renderToCanvas(scale) {
  const cv = document.createElement('canvas');
  cv.width = W * scale; cv.height = H * scale;
  const ctx = cv.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#3d3d3d';
  // Verlaufene Felder: scharf füllen, dann unscharfe Kopie darüber; ohne Linie. Glitzer danach scharf.
  const blurOn = 'filter' in ctx;
  drawItems(ctx, pic.items, {
    line: it => {
      // Umriss einer fertig verlaufenen Figur: fein und hell statt schwarz
      const soft = it.of != null && meltedGroups.has(it.of);
      ctx.lineWidth = soft ? 1.2 : it.w; ctx.globalAlpha = soft ? 0.55 : 1;
    },
    fill: (it, k) => { ctx.fillStyle = it.t === 'f' ? it.c : (filled.has(k) ? fillOf(it.c) : '#fff'); },
    over: (it, k, p) => {
      if (meltedFields.has(k)) {
        // Kante in eigener Farbe (gegen Haarlinien), dann unscharfe Kopie darüber
        ctx.save(); ctx.strokeStyle = fillOf(it.c); ctx.lineWidth = 1.6; ctx.stroke(p); ctx.restore();
        if (blurOn) { ctx.filter = `blur(${2.5 * scale}px)`; ctx.fill(p, it.fr || 'nonzero'); ctx.filter = 'none'; }
      }
      if (!glitter || it.t !== 'r' || !filled.has(k)) return;
      ctx.save(); ctx.fillStyle = canvasGlitter(ctx, glitter); ctx.fill(p, it.fr || 'nonzero'); ctx.restore();
    },
    stroke: (it, k) => {
      if (meltedFields.has(k)) return false;
      ctx.lineWidth = it.t === 'f' ? 1.5 : pic.photo ? 1.1 : 2; return !(it.t === 'f' && it.ns);
    }
  });
  ctx.filter = 'none';
  return cv;
}

/* ---------- Fertig ---------- */
async function finish() {
  pic.done = true;
  await save();
  LS.del('mnz-last');
  navigator.vibrate?.([60, 40, 60]);
  confetti();
  setTimeout(() => {
    $('doneImg').src = renderToCanvas(1).toDataURL('image/png');
    $('done').hidden = false;
  }, 900);
}
$('doneShare').onclick = () => sharePicture();
$('doneNew').onclick = () => { $('done').hidden = true; startNew(pic.surprise ? null : pic.cat, pic.title); };
$('doneGallery').onclick = () => { $('done').hidden = true; show('gallery'); };

function confetti() {
  const cv = $('confetti'), ctx = cv.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.scale(dpr, dpr);
  const cols = ['#ff5a5f', '#ffd93b', '#4caf50', '#3b82f6', '#a77bff', '#ff9ecd', '#ff9f43'];
  const parts = Array.from({ length: 160 }, () => ({
    x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 16 - 4,
    r: Math.random() * 6 + 4, c: cols[(Math.random() * cols.length) | 0], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4
  }));
  const t0 = performance.now();
  (function frame(t) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach(p => {
      p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c;
      ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore();
    });
    if (t - t0 < 3200) requestAnimationFrame(frame); else ctx.clearRect(0, 0, innerWidth, innerHeight);
  })(t0);
}

/* ---------- Teilen (WhatsApp über das Teilen-Menü des Handys) ---------- */
async function sharePicture() {
  if (!pic) return;
  const blob = await new Promise(r => renderToCanvas(3).toBlob(r, 'image/png'));
  const name = `${pic.title.toLowerCase().replace(/[^a-zäöüß0-9]+/g, '-')}-gemalt.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const text = pic.done ? 'Schau mal, was ich gemalt habe! 🎨' : 'Schau mal, woran ich gerade male! 🎨';
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Bild gespeichert – jetzt in WhatsApp anhängen 📎');
}

/* ---------- Galerie ---------- */
async function renderGallery() {
  const grid = $('grid'); grid.innerHTML = '';
  let list = [];
  try { list = await DB.all(); } catch { }
  list.sort((a, b) => b.updated - a.updated);
  $('gEmpty').hidden = list.length > 0;
  list.forEach(p => {
    const t = document.createElement('div');
    t.className = 'tile';
    const pct = progressPct(p);
    t.innerHTML = `<img alt="${p.title}" src="${p.thumb || ''}">
      <div class="meta"><span>${CATEGORIES[p.cat].emoji} ${p.title}</span>
      <span class="badge${p.done ? ' ok' : ''}">${p.done ? '✓ fertig' : pct + ' %'}</span></div>
      <button class="del" aria-label="Löschen">🗑️</button>`;
    t.querySelector('img').onclick = () => openPicture(p);
    t.querySelector('.del').onclick = async () => {
      if (!confirm(`Bild „${p.title}“ wirklich löschen?`)) return;
      await DB.del(p.id);
      if (LS.get('mnz-last') === p.id) LS.del('mnz-last');
      renderGallery();
    };
    grid.appendChild(t);
  });
}

/* ---------- Zoomen & Verschieben ---------- */
const view = { s: 1, x: 0, y: 0 };
/* Flüssiges Zoomen auch bei 1000 Feldern: Während der Bewegung wird das fertig gezeichnete Bild nur per
   CSS (Grafikkarte) verschoben/vergrößert. Erst kurz nach dem Loslassen wird es im neuen Maßstab scharf
   neu gezeichnet („festschreiben“). */
const shown = { s: 1, x: 0, y: 0 }; // Stand, in dem das SVG zuletzt gezeichnet wurde
let baseM = null, baseRect = null, cssOn = false, commitTimer = 0;
function base() {
  if (!cssOn || !baseM) { baseM = svg.getScreenCTM(); baseRect = svg.getBoundingClientRect(); }
  return baseM;
}
function commitView() {
  clearTimeout(commitTimer);
  world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.s})`);
  Object.assign(shown, view);
  svg.style.transform = '';
  cssOn = false; baseM = null;
}
function applyView(now = false) {
  if (now || !world.firstChild) return commitView();
  const M = base(), b = M.a, ox = M.e - baseRect.left, oy = M.f - baseRect.top, r = view.s / shown.s;
  const tx = ox * (1 - r) + b * (view.x - r * shown.x), ty = oy * (1 - r) + b * (view.y - r * shown.y);
  svg.style.transformOrigin = '0 0';
  svg.style.transform = `translate(${tx}px, ${ty}px) scale(${r})`;
  cssOn = true;
  clearTimeout(commitTimer);
  commitTimer = setTimeout(commitView, 180);
}
window.addEventListener('resize', () => { if (!cssOn) baseM = null; });
function clampView() {
  view.s = Math.min(5, Math.max(1, view.s));
  view.x = Math.min(0, Math.max(W - W * view.s, view.x));
  view.y = Math.min(0, Math.max(H - H * view.s, view.y));
}
function resetView() { view.s = 1; view.x = 0; view.y = 0; applyView(true); }
// Bildschirm → SVG-Koordinaten; während einer CSS-Bewegung mit dem Stand vor der Bewegung rechnen
function toSvg(cx, cy) {
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
  return pt.matrixTransform(base().inverse());
}
function zoomAt(f, px, py) {
  const ns = Math.min(5, Math.max(1, view.s * f)), k = ns / view.s;
  view.x = px - (px - view.x) * k; view.y = py - (py - view.y) * k; view.s = ns;
  clampView(); applyView();
}
$('zin').onclick = () => zoomAt(1.5, W / 2, H / 2);
$('zout').onclick = () => zoomAt(1 / 1.5, W / 2, H / 2);
svg.addEventListener('wheel', e => { e.preventDefault(); const p = toSvg(e.clientX, e.clientY); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, p.x, p.y); }, { passive: false });

const ptrs = new Map();
let gest = null;
const unit = () => 1 / base().a;
svg.addEventListener('pointerdown', e => {
  svg.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size === 1) gest = { sx: e.clientX, sy: e.clientY, moved: false, multi: false, vx: view.x, vy: view.y };
  else if (gest) { gest.multi = true; gest.pinch = pinchInfo(); }
});
function pinchInfo() {
  const [a, b] = [...ptrs.values()];
  return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
}
svg.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId) || !gest) return;
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (ptrs.size >= 2) {
    const now = pinchInfo(), was = gest.pinch, u = unit();
    const m = toSvg(now.mx, now.my);
    zoomAt(now.d / was.d, m.x, m.y);
    view.x += (now.mx - was.mx) * u; view.y += (now.my - was.my) * u;
    clampView(); applyView();
    gest.pinch = now;
  } else if (!gest.multi) {
    const dx = e.clientX - gest.sx, dy = e.clientY - gest.sy;
    if (Math.hypot(dx, dy) > 10) gest.moved = true;
    if (gest.moved && view.s > 1) {
      const u = unit();
      view.x = gest.vx + dx * u; view.y = gest.vy + dy * u;
      clampView(); applyView();
    }
  }
});
function endPtr(e) {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size === 0 && gest) {
    if (!gest.moved && !gest.multi && e.type === 'pointerup') tapAt(e.clientX, e.clientY);
    gest = null;
  } else if (ptrs.size === 1 && gest) gest.pinch = null;
}
svg.addEventListener('pointerup', endPtr);
svg.addEventListener('pointercancel', endPtr);

/* ---------- Kopfzeile ---------- */
$('back').onclick = () => { save(); history.length > 1 && history.state?.screen === 'paint' ? history.back() : show('home'); };
$('gBack').onclick = () => show('home');
$('pkBack').onclick = () => history.state?.screen === 'pick' && history.length > 1 ? history.back() : show('home');
$('toGallery').onclick = () => show('gallery');
$('share').onclick = () => sharePicture();
$('newPic').onclick = () => { save(); startNew(pic.surprise ? null : pic.cat, pic.title); };
$('hint').onclick = () => {
  hint = !hint; LS.set('mnz-hint', hint ? '1' : '0');
  $('hint').setAttribute('aria-pressed', hint); applyHighlights();
  toast(hint ? 'Hilfe an: passende Felder leuchten 💡' : 'Hilfe aus');
};
$('hint').setAttribute('aria-pressed', hint);
// Knopf wechselt: Sterne-Glitzer ✨ → Glitzersteinchen 💎 → aus
function applyGlitter() {
  svg.classList.toggle('noglit', !glitter);
  svg.classList.toggle('gems', glitter === 'gems');
  const b = $('glit');
  b.textContent = glitter === 'gems' ? '💎' : '✨';
  b.setAttribute('aria-pressed', !!glitter);
  if (pic) { filled.forEach(k => { if (regionEls[k]) regionEls[k].style.fill = fillOf(pic.items[k].c); }); updateMelt(); }
  b.setAttribute('aria-label', glitter === 'gems' ? 'Glitzersteinchen' : glitter ? 'Sterne-Glitzer' : 'Glitzer aus');
}
$('glit').onclick = () => {
  glitter = glitter === 'stars' ? 'gems' : glitter === 'gems' ? '' : 'stars';
  LS.set('mnz-glit', glitter || '0'); applyGlitter();
  toast(glitter === 'stars' ? 'Sterne-Glitzer ✨' : glitter === 'gems' ? 'Glitzersteinchen 💎' : 'Glitzer aus');
};
applyGlitter();

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
}

/* ---------- Start ---------- */
(async function init() {
  try { await DB.open(); } catch { toast('Speichern ist in diesem Browser nicht möglich'); }
  history.replaceState({ screen: 'home' }, '', '#');
  show('home', false);
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && !local) {
    // Neue Version: sobald sie bereitsteht, App einmal automatisch neu laden
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloaded) return;
      reloaded = true;
      Promise.resolve(save()).catch(() => { }).finally(() => location.reload()); // erst Fortschritt speichern
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      // auch beim Zurückkehren in die App (aus dem Hintergrund) nach Updates schauen
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => { }); });
    }).catch(() => { });
  }
})();
