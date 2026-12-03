'use strict';
// Malen nach Zahlen – Kategorie „Kawaii“: süße Tiere im Anime-/Chibi-Stil (eigene Figuren)
// Großer Kopf, große glänzende Augen, Bäckchen, Pastellfarben. Baut auf motifs.js auf.

function kawaiiBg(S) {
  const bg = S.pick([C.pinkLight, C.lilac, C.mint, C.skyLight, C.lemon]);
  S.add(G.rect(0, 0, 400, 500), bg);
  const deco = S.shuffle([[46, 58], [354, 58], [40, 175], [360, 185], [48, 305], [352, 300], [200, 34], [118, 40], [284, 38]]).slice(0, S.int(5, 7));
  const cols = S.shuffle([C.pink, C.yellow, C.purple, C.sky, C.red, C.teal].filter(c => c !== bg));
  const hearts = [], stars = [];
  deco.forEach(([x, y]) => {
    const k = S.pick(['heart', 'star', 'star', 'heart', 'cloud']);
    if (k === 'heart') hearts.push(...G.heart(x, y, S.rand(17, 22)));
    else if (k === 'star') stars.push(...G.smooth(G.starPts(x, y, S.rand(22, 26), 11, 5, -Math.PI / 2 + S.rand(-0.3, 0.3)), true, 0.4));
    else cloud(S, x, y, 70, C.white);
  });
  if (hearts.length) S.add(hearts, cols[0]);
  if (stars.length) S.add(stars, cols[1]);
  for (let i = 0; i < 6; i++) {
    const x = S.rand(20, 380), y = S.rand(20, 330);
    if (x > 95 && x < 305 && y > 90) continue;
    S.fix(G.poly(G.starPts(x, y, 7, 2, 4)), C.white);
  }
  // Wolkenboden
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push([-20 + i * 44, 420 + (i % 2 ? -14 : 8) + S.rand(-5, 5)]);
  const segs = G.smooth(pts, false); segs.push(['L', 420, 520], ['L', -20, 520], ['Z']);
  S.add(segs, bg === C.pinkLight ? C.white : S.pick([C.white, C.pinkLight]));
}

function kawaiiEye(S, T, x, y, col) {
  S.add(T(G.ell(x, y, 15, 19)), col);
  S.fix(T(G.circ(x - 5, y - 8, 6)), C.white, { ns: 1 });
  S.fix(T(G.circ(x + 5, y + 8, 2.6)), C.white, { ns: 1 });
}

// Grundfigur: sitzendes Chibi-Tier
function chibi(S, spec) {
  const t = { x: 200, y: 268, s: S.rand(1.1, 1.16), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const { body, belly, inner, type } = spec;
  const eyeC = spec.eye || S.pick([C.navy, C.brown, C.purple, C.black]);

  // Schwanz (hinten)
  if (type === 'cat') S.add(T(G.tube([[44, 96], [86, 86], [100, 50], [92, 20], [104, 0]], 18, 14)), body);
  if (type === 'fox') {
    S.add(T(G.xf(G.smooth([[0, 0], [40, -30], [86, -50], [104, -20], [80, 20], [30, 26]], true, 0.9), { x: 40, y: 96, rot: -0.5 })), body);
    S.add(T(G.xf(G.ell(88, -28, 18, 14, 0.3), { x: 40, y: 96, rot: -0.5 })), C.white);
  }
  if (type === 'bear' || type === 'panda' || type === 'bunny') S.add(T(G.circ(50, 100, 16)), type === 'panda' ? C.black : type === 'bunny' ? C.white : body);
  if (type === 'unicorn') {
    const cols = spec.mane;
    [[0, 20], [8, 34], [16, 48]].forEach(([dx, dy], i) => S.add(T(G.tube([[44, 84 + i * 6], [76 + dx, 80 + dy], [92 + dx, 100 + dy]], 14, 9)), cols[i % cols.length]));
  }

  // Körper
  S.add(T(G.ell(0, 72, 54, 46)), body);
  S.add(T(G.ell(0, 80, 33, 30)), belly);
  if (type === 'penguin') {
    S.add(T(G.ell(-52, 66, 13, 30, 0.4)), body);
    S.add(T(G.ell(52, 66, 13, 30, -0.4)), body);
  }
  S.add(T(G.ell(-27, 112, 22, 13)), type === 'penguin' ? C.orange : type === 'panda' ? C.black : body);
  S.add(T(G.ell(27, 112, 22, 13)), type === 'penguin' ? C.orange : type === 'panda' ? C.black : body);

  // Gegenstand vor der Brust
  const item = spec.item || S.pick(['heart', 'strawberry', 'boba', 'wand', 'flower', 'none']);
  const wx = t.x, wy = t.y + 70 * t.s;
  if (item === 'heart') S.add(T(G.heart(0, 74, 24)), S.pick([C.red, C.pink]));
  else if (item === 'strawberry') strawberry(S, wx, wy, 0.75 * t.s);
  else if (item === 'boba') {
    S.add(T(G.tube([[6, 40], [10, 10], [18, -4]], 7)), C.pink);
    S.add(T(G.poly([[-22, 44], [22, 44], [17, 102], [-17, 102]])), S.pick([C.peach, C.lilac, C.mint, C.lightbrown]));
    S.add(T(G.rrect(-25, 36, 50, 11, 5)), C.white);
    for (const [x, y] of [[-9, 92], [2, 94], [11, 90], [-4, 84], [7, 82]]) S.fix(T(G.circ(x, y, 4)), C.brown);
  } else if (item === 'wand') {
    S.ln(T(G.line([[10, 100], [26, 30]])), 4);
    S.add(T(G.smooth(G.starPts(28, 22, 24, 11), true, 0.4)), C.yellow);
  } else if (item === 'flower') flower(S, wx, wy, 26, S.pick([C.pink, C.purple, C.red]), C.yellow);
  if (item !== 'none') {
    S.add(T(G.ell(-36, 74, 13, 11)), type === 'panda' ? C.black : body);
    S.add(T(G.ell(36, 74, 13, 11)), type === 'panda' ? C.black : body);
  } else {
    S.add(T(G.ell(-30, 60, 13, 11)), type === 'panda' ? C.black : body);
    S.add(T(G.ell(30, 60, 13, 11)), type === 'panda' ? C.black : body);
  }

  // Ohren (hinter dem Kopf)
  if (type === 'cat' || type === 'fox') {
    const big = type === 'fox';
    for (const sx of [-1, 1]) {
      S.add(T(G.smooth([[sx * 82, -50], [sx * (big ? 84 : 76), -126], [sx * 26, -92]], true, 0.35)), body);
      S.add(T(G.smooth([[sx * 70, -72], [sx * (big ? 74 : 68), -112], [sx * 40, -92]], true, 0.35)), type === 'fox' ? C.white : inner);
    }
  } else if (type === 'bunny') {
    for (const sx of [-1, 1]) {
      S.add(T(G.ell(sx * 36, -124, 19, 54, sx * 0.18)), body);
      S.add(T(G.ell(sx * 36, -120, 9, 38, sx * 0.18)), inner);
    }
  } else if (type === 'bear' || type === 'panda' || type === 'hamster') {
    const r = type === 'hamster' ? 20 : 27;
    for (const sx of [-1, 1]) {
      S.add(T(G.circ(sx * 62, -86, r)), type === 'panda' ? C.black : body);
      S.add(T(G.circ(sx * 62, -86, r * 0.55)), type === 'panda' ? C.gray : inner);
    }
  } else if (type === 'unicorn') {
    for (const sx of [-1, 1]) S.add(T(G.smooth([[sx * 74, -60], [sx * 70, -112], [sx * 40, -86]], true, 0.4)), body);
  }

  // Kopf
  S.add(T(G.ell(0, -30, 90, 72)), body);
  if (type === 'fox') S.add(T(G.smooth([[-86, -14], [-40, -4], [0, 12], [40, -4], [86, -14], [60, 30], [0, 42], [-60, 30]], true, 0.9)), C.white);
  if (type === 'hamster') { S.add(T(G.ell(-54, 8, 32, 26)), C.white); S.add(T(G.ell(54, 8, 32, 26)), C.white); }
  if (type === 'penguin') S.add(T(G.smooth([[-72, -10], [-64, -52], [-32, -64], [0, -46], [32, -64], [64, -52], [72, -10], [52, 28], [0, 40], [-52, 28]], true, 0.9)), C.white);
  if (type === 'bear') S.add(T(G.ell(0, 10, 28, 20)), belly);
  if (type === 'panda') { S.add(T(G.ell(-38, -18, 25, 30, 0.35)), C.black); S.add(T(G.ell(38, -18, 25, 30, -0.35)), C.black); }
  if (type === 'unicorn') {
    S.add(T(G.poly([[-14, -96], [0, -158], [14, -96]])), C.yellow);
    S.ln(T([...G.line([[-10, -110], [10, -116]]), ...G.line([[-7, -126], [7, -131]]), ...G.line([[-4, -142], [4, -145]])]), 2);
    S.add(T(G.ell(-42, -86, 46, 22, -0.35)), spec.mane[0]);
    S.add(T(G.ell(24, -94, 38, 18, 0.2)), spec.mane[1]);
    S.add(T(G.ell(70, -62, 18, 34, -0.5)), spec.mane[2]);
  }

  // Gesicht
  kawaiiEye(S, T, -36, -22, eyeC);
  kawaiiEye(S, T, 36, -22, eyeC);
  S.add(T(G.ell(-60, 4, 14, 8)), C.pink);
  S.add(T(G.ell(60, 4, 14, 8)), C.pink);
  if (type === 'penguin') S.add(T(G.poly([[-10, -2], [10, -2], [0, 10]])), C.orange);
  else {
    S.fix(T(G.ell(0, -4, 6, 4)), type === 'bear' || type === 'panda' ? C.black : C.pink);
    S.ln(T([...G.curve([[-11, 4], [-5, 11], [0, 4]]), ...G.curve([[0, 4], [5, 11], [11, 4]])]), 2.5);
  }
  if (type === 'cat') for (const sx of [-1, 1]) S.ln(T([...G.line([[sx * 72, -6], [sx * 100, -12]]), ...G.line([[sx * 72, 4], [sx * 100, 6]])]), 2);

  // Kopfschmuck
  const acc = type === 'unicorn' ? S.pick(['none', 'crown']) : S.pick(['bow', 'bow', 'crown', 'none']);
  if (acc === 'bow') {
    const c = S.pick([C.red, C.pink, C.sky, C.purple, C.yellow]);
    const bx = type === 'bunny' ? 66 : 58, by = type === 'bunny' ? -84 : -94;
    S.add(T(G.smooth([[bx, by], [bx - 34, by - 22], [bx - 36, by + 18]], true, 0.5)), c);
    S.add(T(G.smooth([[bx, by], [bx + 34, by - 22], [bx + 36, by + 18]], true, 0.5)), c);
    S.add(T(G.circ(bx, by, 10)), c);
  } else if (acc === 'crown') {
    const pc = S.pick([C.pink, C.purple, C.red]);
    for (const [x, y] of [[-48, -88], [0, -102], [48, -88]]) flower(S, t.x + (t.fx ? -x : x) * t.s, t.y + y * t.s, 21, pc, C.yellow);
  }
}

function kawaiiScene(title, spec) {
  return S => {
    S.title = title;
    kawaiiBg(S);
    chibi(S, typeof spec === 'function' ? spec(S) : spec);
  };
}

const kawaiiCat = kawaiiScene('Kätzchen', S => ({ type: 'cat', body: S.pick([C.white, C.lightgray, C.peach, C.lemon]), belly: C.white, inner: C.pink }));
const kawaiiBunny = kawaiiScene('Häschen', S => ({ type: 'bunny', body: S.pick([C.white, C.pinkLight, C.lilac, C.sand]), belly: C.white, inner: C.pink }));
const kawaiiBear = kawaiiScene('Bärchen', S => {
  const body = S.pick([C.lightbrown, C.sand, C.peach]);
  return { type: 'bear', body, belly: C.white, inner: C.pink };
});
const kawaiiPanda = kawaiiScene('Panda', { type: 'panda', body: C.white, belly: C.white, inner: C.gray, eye: C.navy });
const kawaiiFox = kawaiiScene('Füchschen', { type: 'fox', body: C.orange, belly: C.white, inner: C.white });
const kawaiiHamster = kawaiiScene('Hamster', S => ({ type: 'hamster', body: S.pick([C.peach, C.sand, C.lemon]), belly: C.white, inner: C.pink }));
const kawaiiPenguin = kawaiiScene('Pinguin', { type: 'penguin', body: C.navy, belly: C.white, inner: C.white });
const kawaiiUnicorn = kawaiiScene('Einhorn', S => ({
  type: 'unicorn', body: C.white, belly: C.pinkLight, inner: C.pink,
  mane: S.shuffle([C.pink, C.lilac, C.sky, C.mint, C.lemon]).slice(0, 3), eye: S.pick([C.purple, C.navy])
}));

CATEGORIES.kawaii = {
  name: 'Kawaii', emoji: '🌸', color: '#ff8fc7',
  gens: [kawaiiCat, kawaiiBunny, kawaiiBear, kawaiiPanda, kawaiiFox, kawaiiHamster, kawaiiPenguin, kawaiiUnicorn]
};
