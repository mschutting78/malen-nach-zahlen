/* ---------- Eigenes Foto → Malen nach Zahlen ----------
   Läuft komplett auf dem Gerät, das Foto wird nirgends hochgeladen.
   1. Foto auf 4:5 zuschneiden und verkleinern
   2. Farben auf wenige Farbtöne reduzieren (k-means im Lab-Farbraum)
   3. Rauschen glätten, zusammenhängende Flächen finden, zu kleine Flächen mit Nachbarn verschmelzen
   4. Umrisse jeder Fläche nachziehen und leicht abrunden → SVG-Pfade wie bei den gezeichneten Bildern */

const PHOTO_LEVELS = {
  //          Farben   kleinste Fläche (Pixel im Arbeitsraster 300×375)   Glättungsdurchgänge
  leicht:  { k: 10, min: 300, smooth: 2 },
  mittel:  { k: 18, min: 110, smooth: 1 },
  profi:   { k: 26, min: 50,  smooth: 1 },
  meister: { k: 36, min: 22,  smooth: 1 }
};
const PW = 300, PH = 375, PS = 4 / 3; // Arbeitsraster, Skalierung auf das Bildformat 400×500

// Eigene Kachel auf der Startseite (öffnet die Fotoauswahl statt der Bildauswahl)
CATEGORIES.foto = { name: 'Eigenes Foto', emoji: '📷', color: '#5b8def', gens: [], photo: true };

function loadPhoto(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Bild konnte nicht geladen werden')); };
    img.src = url;
  });
}

// sRGB → Lab (für Farbabstände, die dem Auge entsprechen)
function toLab(r, g, b) {
  const f = c => { c /= 255; return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92; };
  const R = f(r), G2 = f(g), B = f(b);
  let x = (R * 0.4124 + G2 * 0.3576 + B * 0.1805) / 0.95047, y = R * 0.2126 + G2 * 0.7152 + B * 0.0722, z = (R * 0.0193 + G2 * 0.1192 + B * 0.9505) / 1.08883;
  const g3 = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  x = g3(x); y = g3(y); z = g3(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const hex2 = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');

const tick = () => new Promise(r => setTimeout(r, 0));

async function photoToPicture(file, lvl, onStep = () => { }) {
  const P = PHOTO_LEVELS[lvl] || PHOTO_LEVELS.mittel;
  onStep('Foto wird geladen …');
  const img = await loadPhoto(file);

  // 1. zuschneiden (Mitte, 4:5) und leicht weichzeichnen gegen Bildrauschen
  const cv = document.createElement('canvas'); cv.width = PW; cv.height = PH;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const ir = img.naturalWidth / img.naturalHeight, tr = PW / PH;
  let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
  if (ir > tr) { sw = sh * tr; sx = (img.naturalWidth - sw) / 2; } else { sh = sw / tr; sy = (img.naturalHeight - sh) / 2; }
  ctx.filter = 'blur(0.45px)';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, PW, PH);
  ctx.filter = 'none';
  const px = ctx.getImageData(0, 0, PW, PH).data, N = PW * PH;
  const thumb = (() => { const c = document.createElement('canvas'); c.width = 160; c.height = 200; c.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, 160, 200); return c.toDataURL('image/jpeg', 0.7); })();

  // 2. Farben reduzieren: k-means im Lab-Raum
  onStep('Farben werden gemischt …'); await tick();
  const lab = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const L = toLab(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); lab[i * 3] = L[0]; lab[i * 3 + 1] = L[1]; lab[i * 3 + 2] = L[2]; }
  const K = P.k, cen = new Float32Array(K * 3), rnd = rng32(N + K);
  // k-means++ Start auf einer Stichprobe
  const sample = []; for (let i = 0; i < N; i += 7) sample.push(i);
  let first = sample[Math.floor(rnd() * sample.length)];
  cen.set(lab.subarray(first * 3, first * 3 + 3), 0);
  const dmin = new Float32Array(sample.length).fill(1e9);
  for (let c = 1; c < K; c++) {
    let sum = 0;
    sample.forEach((i, s) => {
      const d = (lab[i * 3] - cen[(c - 1) * 3]) ** 2 + (lab[i * 3 + 1] - cen[(c - 1) * 3 + 1]) ** 2 + (lab[i * 3 + 2] - cen[(c - 1) * 3 + 2]) ** 2;
      if (d < dmin[s]) dmin[s] = d; sum += dmin[s];
    });
    let t = rnd() * sum, pick = sample[0];
    for (let s = 0; s < sample.length; s++) { t -= dmin[s]; if (t <= 0) { pick = sample[s]; break; } }
    cen.set(lab.subarray(pick * 3, pick * 3 + 3), c * 3);
  }
  const asg = new Uint8Array(N);
  for (let it = 0; it < 12; it++) {
    const acc = new Float64Array(K * 4);
    for (let i = 0; i < N; i++) {
      let best = 0, bd = 1e12;
      for (let c = 0; c < K; c++) {
        const d = (lab[i * 3] - cen[c * 3]) ** 2 + (lab[i * 3 + 1] - cen[c * 3 + 1]) ** 2 + (lab[i * 3 + 2] - cen[c * 3 + 2]) ** 2;
        if (d < bd) { bd = d; best = c; }
      }
      asg[i] = best;
      acc[best * 4] += lab[i * 3]; acc[best * 4 + 1] += lab[i * 3 + 1]; acc[best * 4 + 2] += lab[i * 3 + 2]; acc[best * 4 + 3]++;
    }
    for (let c = 0; c < K; c++) if (acc[c * 4 + 3]) { cen[c * 3] = acc[c * 4] / acc[c * 4 + 3]; cen[c * 3 + 1] = acc[c * 4 + 1] / acc[c * 4 + 3]; cen[c * 3 + 2] = acc[c * 4 + 2] / acc[c * 4 + 3]; }
    if (it % 4 === 3) await tick();
  }
  // Farbe je Gruppe = Mittelwert der echten Pixelfarben (RGB)
  const rgbAcc = new Float64Array(K * 4);
  for (let i = 0; i < N; i++) { const c = asg[i]; rgbAcc[c * 4] += px[i * 4]; rgbAcc[c * 4 + 1] += px[i * 4 + 1]; rgbAcc[c * 4 + 2] += px[i * 4 + 2]; rgbAcc[c * 4 + 3]++; }
  const colHex = Array.from({ length: K }, (_, c) => { const n = rgbAcc[c * 4 + 3] || 1; return '#' + hex2(rgbAcc[c * 4] / n) + hex2(rgbAcc[c * 4 + 1] / n) + hex2(rgbAcc[c * 4 + 2] / n); });

  // 3a. glätten: Mehrheitsfilter 3×3 (zweimal)
  onStep('Felder werden eingeteilt …'); await tick();
  let a = asg;
  for (let pass = 0; pass < P.smooth; pass++) {
    const b = new Uint8Array(N), cnt = new Uint16Array(K);
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const touched = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= PW || yy >= PH) continue;
        const c = a[yy * PW + xx]; if (!cnt[c]) touched.push(c); cnt[c]++;
      }
      let best = a[y * PW + x], bc = cnt[best];
      touched.forEach(c => { if (cnt[c] > bc) { bc = cnt[c]; best = c; } cnt[c] = 0; });
      b[y * PW + x] = best;
    }
    a = b;
  }

  // 3b. zusammenhängende Flächen (4er-Nachbarschaft)
  const reg = new Int32Array(N).fill(-1), regCol = [];
  let nReg = 0;
  const stack = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (reg[i] >= 0) continue;
    const c = a[i]; let sp = 0; stack[sp++] = i; reg[i] = nReg;
    while (sp) {
      const p = stack[--sp], x = p % PW, y = (p / PW) | 0;
      if (x > 0 && reg[p - 1] < 0 && a[p - 1] === c) { reg[p - 1] = nReg; stack[sp++] = p - 1; }
      if (x < PW - 1 && reg[p + 1] < 0 && a[p + 1] === c) { reg[p + 1] = nReg; stack[sp++] = p + 1; }
      if (y > 0 && reg[p - PW] < 0 && a[p - PW] === c) { reg[p - PW] = nReg; stack[sp++] = p - PW; }
      if (y < PH - 1 && reg[p + PW] < 0 && a[p + PW] === c) { reg[p + PW] = nReg; stack[sp++] = p + PW; }
    }
    regCol.push(c); nReg++;
  }

  // 3c. zu kleine Flächen in den Nachbarn mit der längsten gemeinsamen Grenze verschmelzen
  const parent = Int32Array.from({ length: nReg }, (_, i) => i);
  const find = r => { while (parent[r] !== r) r = parent[r] = parent[parent[r]]; return r; };
  for (let pass = 0; pass < 12; pass++) {
    const size = new Int32Array(nReg);
    for (let i = 0; i < N; i++) size[find(reg[i])]++;
    const small = new Set(); for (let r = 0; r < nReg; r++) if (find(r) === r && size[r] > 0 && size[r] < P.min) small.add(r);
    if (!small.size) break;
    const border = new Map(); // klein → Map(nachbar → Länge)
    const note = (r, o) => { if (!small.has(r) || r === o) return; let m = border.get(r); if (!m) border.set(r, m = new Map()); m.set(o, (m.get(o) || 0) + 1); };
    for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
      const p = y * PW + x, r = find(reg[p]);
      if (x < PW - 1) { const o = find(reg[p + 1]); if (o !== r) { note(r, o); note(o, r); } }
      if (y < PH - 1) { const o = find(reg[p + PW]); if (o !== r) { note(r, o); note(o, r); } }
    }
    // kleinste zuerst; Ziel bevorzugt groß
    [...small].sort((u, v) => size[u] - size[v]).forEach(r => {
      const m = border.get(r); if (!m) return;
      let best = -1, bs = -1;
      m.forEach((len, o) => { const fo = find(o); if (fo === r) return; const s = len * 4 + Math.min(size[fo], 400) / 100; if (s > bs) { bs = s; best = fo; } });
      if (best >= 0 && find(r) === r) { parent[r] = best; size[best] += size[r]; }
    });
    if (pass % 3 === 2) await tick();
  }
  // Endgültige Flächennummern
  const idOf = new Map(); const fin = new Int32Array(N), finCol = [];
  for (let i = 0; i < N; i++) {
    const r = find(reg[i]);
    let id = idOf.get(r);
    if (id == null) { id = idOf.size; idOf.set(r, id); finCol.push(regCol[r]); }
    fin[i] = id;
  }
  const nFin = idOf.size;

  // 4. Umrisse: Pixelkanten je Fläche zu geschlossenen Linien verbinden, gerade Stücke zusammenfassen, Ecken abrunden
  onStep('Umrisse werden gezeichnet …'); await tick();
  const VW = PW + 1;
  const edges = Array.from({ length: nFin }, () => new Map()); // Startpunkt → [Endpunkte]
  const addE = (r, x1, y1, x2, y2) => { const m = edges[r], k = y1 * VW + x1; let l = m.get(k); if (!l) m.set(k, l = []); l.push(y2 * VW + x2); };
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const r = fin[y * PW + x];
    if (y === 0 || fin[(y - 1) * PW + x] !== r) addE(r, x, y, x + 1, y);
    if (x === PW - 1 || fin[y * PW + x + 1] !== r) addE(r, x + 1, y, x + 1, y + 1);
    if (y === PH - 1 || fin[(y + 1) * PW + x] !== r) addE(r, x + 1, y + 1, x, y + 1);
    if (x === 0 || fin[y * PW + x - 1] !== r) addE(r, x, y + 1, x, y);
  }
  // Feste Punkte: Bildrand und Stellen, an denen 3+ Flächen zusammenstoßen. Sie werden nicht verschoben,
  // so bekommen zwei Nachbarflächen beim Abrunden exakt dieselbe Grenzlinie (keine weißen Lücken).
  const pin = new Uint8Array(VW * (PH + 1));
  for (let vy = 0; vy <= PH; vy++) for (let vx = 0; vx <= PW; vx++) {
    if (vx === 0 || vy === 0 || vx === PW || vy === PH) { pin[vy * VW + vx] = 1; continue; }
    const a1 = fin[(vy - 1) * PW + vx - 1], b1 = fin[(vy - 1) * PW + vx], c1 = fin[vy * PW + vx - 1], d1 = fin[vy * PW + vx];
    const n = new Set([a1, b1, c1, d1]).size;
    if (n >= 3 || (n === 2 && a1 === d1 && b1 === c1)) pin[vy * VW + vx] = 1;
  }
  const smoothLoop = pts => {
    // gerade Strecken zusammenfassen (feste Punkte bleiben)
    let q = pts.filter((p, i) => {
      if (p[2]) return true;
      const a0 = pts[(i - 1 + pts.length) % pts.length], b0 = pts[(i + 1) % pts.length];
      return (b0[0] - p[0]) * (p[1] - a0[1]) !== (b0[1] - p[1]) * (p[0] - a0[0]);
    });
    if (q.length < 3) q = pts;
    // Treppenstufen abrunden (Ecken abschneiden), feste Punkte bleiben stehen
    for (let it = 0; it < 2; it++) {
      const r2 = [];
      q.forEach((p, i) => {
        const n = q[(i + 1) % q.length];
        if (p[2]) r2.push(p);
        r2.push([p[0] * 0.75 + n[0] * 0.25, p[1] * 0.75 + n[1] * 0.25, 0], [p[0] * 0.25 + n[0] * 0.75, p[1] * 0.25 + n[1] * 0.75, 0]);
      });
      q = r2;
    }
    return 'M' + q.map(p => `${+(p[0] * PS).toFixed(1)} ${+(p[1] * PS).toFixed(1)}`).join('L') + 'Z';
  };
  const items = [];
  // Hintergrund zuerst, damit an Stoßstellen nie Weiß durchblitzt
  const order = [...Array(nFin).keys()];
  for (const r of order) {
    const m = edges[r], loops = [];
    for (const [start, ends] of m) {
      while (ends.length) {
        const pts = []; let cur = start, nxt = ends.pop();
        pts.push([cur % VW, (cur / VW) | 0, pin[cur]]);
        let guard = 0;
        while (nxt !== start && guard++ < 100000) {
          pts.push([nxt % VW, (nxt / VW) | 0, pin[nxt]]);
          const l = m.get(nxt); if (!l || !l.length) break;
          cur = nxt; nxt = l.pop();
        }
        if (pts.length >= 4) loops.push(smoothLoop(pts));
      }
    }
    if (loops.length) items.push({ t: 'r', d: loops.join(''), c: colHex[finCol[r]], fr: 'evenodd' });
    if (r % 40 === 39) await tick();
  }
  return { items, palette: colHex, thumb, regions: items.length };
}
