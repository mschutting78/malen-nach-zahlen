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
function computeLabels(items) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#000';
  items.forEach((it, k) => {
    const p = new Path2D(it.d);
    if (it.t === 'l') { ctx.lineWidth = it.w + 1.5; ctx.stroke(p); return; }
    const id = k + 1;
    ctx.fillStyle = it.t === 'r' ? `rgb(${id & 255},${(id >> 8) & 255},7)` : '#000';
    ctx.fill(p, it.fr || 'nonzero');
    ctx.lineWidth = 2.5; ctx.stroke(p);
  });
  const data = ctx.getImageData(0, 0, W, H).data, N = W * H;
  const own = new Int32Array(N), dist = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const o = p * 4;
    own[p] = data[o + 2] === 7 ? data[o] + data[o + 1] * 256 : 0;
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
    if (!b || b.d < 5.5) { tiny.push(k); return; }
    const x = b.p % W + 0.5, y = ((b.p / W) | 0) + 0.5;
    labels[k] = [x, y, Math.round(Math.min(26, Math.max(9, b.d * 1.1)))];
  });
  return { labels, tiny };
}

/* ---------- Bild erzeugen ---------- */
function newPicture(cat, avoidTitle) {
  const seed = (Math.random() * 2 ** 31) | 0;
  const g = generatePicture(cat, seed, avoidTitle);
  const { labels, tiny } = computeLabels(g.items);
  const palette = [];
  g.items.forEach((it, k) => {
    if (it.t === 'r' && !tiny.includes(k) && !palette.includes(it.c)) palette.push(it.c);
  });
  // vorgefärbte Mini-Flächen, deren Farbe sonst nirgends vorkommt, brauchen keinen Farbtopf
  return {
    id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    cat, title: g.title, seed, created: Date.now(), updated: Date.now(),
    items: g.items, labels, palette, filled: tiny.slice(), pre: tiny.length, done: false, started: false
  };
}

/* ---------- Zustand ---------- */
let pic = null, filled = new Set(), sel = 1, hint = LS.get('mnz-hint') === '1';
let regionEls = [], labelEls = {};

function numOf(k) { return pic.palette.indexOf(pic.items[k].c) + 1; }
function regionsOf(n) { return pic.items.map((it, k) => k).filter(k => pic.items[k].t === 'r' && numOf(k) === n); }
function remaining(n) { return regionsOf(n).filter(k => !filled.has(k)).length; }
function totalRegions() { return pic.items.filter(it => it.t === 'r').length; }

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
      b.onclick = () => startNew(key);
      box.appendChild(b);
    });
    const b = document.createElement('button');
    b.className = 'cat surprise';
    b.innerHTML = '<span class="e">🎲</span>Überraschung';
    b.onclick = () => startNew(null);
    box.appendChild(b);
  }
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

function startNew(cat, avoidTitle) {
  const keys = Object.keys(CATEGORIES);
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
  $('ptitle').textContent = `${CATEGORIES[p.cat].emoji} ${p.title}`;
  if (pic.started) LS.set('mnz-last', pic.id);
  show('paint');
}

/* ---------- Bild anzeigen ---------- */
function renderPicture() {
  const out = [];
  pic.items.forEach((it, k) => {
    const fr = it.fr ? ` fill-rule="${it.fr}"` : '';
    if (it.t === 'r') out.push(`<path class="r" data-i="${k}" d="${it.d}"${fr}/>`);
    else if (it.t === 'f') out.push(`<path class="f${it.ns ? ' ns' : ''}" d="${it.d}"${fr} style="fill:${it.c}"/>`);
    else out.push(`<path class="l" d="${it.d}" stroke-width="${it.w}"/>`);
  });
  for (const [k, [x, y, fs]] of Object.entries(pic.labels)) {
    out.push(`<text data-i="${k}" x="${x}" y="${y}" font-size="${fs}">${numOf(+k)}</text>`);
  }
  world.innerHTML = out.join('');
  regionEls = [];
  world.querySelectorAll('.r').forEach(el => { regionEls[+el.dataset.i] = el; });
  labelEls = {};
  world.querySelectorAll('text').forEach(el => { labelEls[el.dataset.i] = el; });
  filled.forEach(k => paintRegion(k, false));
}

function paintRegion(k, anim = true) {
  const el = regionEls[k]; if (!el) return;
  el.style.fill = pic.items[k].c;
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
  if (user) blinkTargets();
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
  pic.items.forEach((it, k) => {
    const p = new Path2D(it.d);
    if (it.t === 'l') { ctx.lineWidth = it.w; ctx.stroke(p); return; }
    ctx.fillStyle = it.t === 'f' ? it.c : (filled.has(k) ? it.c : '#fff');
    ctx.fill(p, it.fr || 'nonzero');
    if (!(it.t === 'f' && it.ns)) { ctx.lineWidth = it.t === 'f' ? 1.5 : 2; ctx.stroke(p); }
  });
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
function applyView() { world.setAttribute('transform', `translate(${view.x} ${view.y}) scale(${view.s})`); }
function clampView() {
  view.s = Math.min(5, Math.max(1, view.s));
  view.x = Math.min(0, Math.max(W - W * view.s, view.x));
  view.y = Math.min(0, Math.max(H - H * view.s, view.y));
}
function resetView() { view.s = 1; view.x = 0; view.y = 0; applyView(); }
function toSvg(cx, cy) {
  const pt = svg.createSVGPoint(); pt.x = cx; pt.y = cy;
  return pt.matrixTransform(svg.getScreenCTM().inverse());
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
const unit = () => 1 / svg.getScreenCTM().a;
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
$('toGallery').onclick = () => show('gallery');
$('share').onclick = () => sharePicture();
$('newPic').onclick = () => { save(); startNew(pic.surprise ? null : pic.cat, pic.title); };
$('hint').onclick = () => {
  hint = !hint; LS.set('mnz-hint', hint ? '1' : '0');
  $('hint').setAttribute('aria-pressed', hint); applyHighlights();
  toast(hint ? 'Hilfe an: passende Felder leuchten 💡' : 'Hilfe aus');
};
$('hint').setAttribute('aria-pressed', hint);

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
  if ('serviceWorker' in navigator && !local) navigator.serviceWorker.register('sw.js').catch(() => { });
})();
