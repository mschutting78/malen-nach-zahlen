'use strict';
// Malen nach Zahlen – Tiere mit mehreren Posen
// Baut auf motifs.js auf (G, C, Scene, Hintergründe). Jedes Tier hat 2 Posen,
// bei jedem neuen Bild wird zuerst das Tier, dann die Pose gewürfelt.

/* ---------- zusätzliche Hintergründe ---------- */

function nightSky(S) {
  S.add(G.rect(0, 0, 400, 500), C.navy);
  const mx = S.pick([80, 320]);
  S.add(G.circ(mx, 80, 40), C.lemon);
  for (const [dx, dy, r] of [[-12, -10, 8], [14, 8, 6], [-6, 18, 4]]) S.fix(G.circ(mx + dx, 80 + dy, r), C.yellow);
  const stars = [];
  for (const [x, y] of S.shuffle([[200, 50], [140, 130], [260, 120], [330 - mx + 80, 60], [360, 190], [40, 200], [200, 180]]).slice(0, 5)) {
    stars.push(...G.poly(G.starPts(x, y, 15, 7)));
  }
  S.add(stars, C.yellow);
}

function snowLand(S) {
  bgSky(S, S.pick([C.sky, C.skyLight]));
  const sx = S.pick([70, 330]);
  if (S.chance(0.6)) sun(S, sx, 74, 30);
  else for (let i = 0; i < 7; i++) S.fix(G.poly(G.starPts(S.rand(20, 380), S.rand(20, 240), 7, 3, 6)), C.white);
  clouds(S, 1, sx);
  const back = [];
  for (let i = 0; i <= 8; i++) back.push([-20 + i * 55, 270 + (i % 2 ? -40 : 10) + S.rand(-10, 10)]);
  S.add(G.poly([...back, [420, 520], [-20, 520]]), C.lilac);
  hill(S, [[-20, 350], [120, 325], [260, 352], [420, 330]], C.white);
  if (S.chance(0.6)) {
    const ix = S.pick([62, 338]);
    S.add(G.smooth([[ix - 58, 352], [ix - 50, 312], [ix, 290], [ix + 50, 312], [ix + 58, 352]], true, 0.9), C.white);
    S.add(G.smooth([[ix - 18, 352], [ix - 16, 332], [ix, 324], [ix + 16, 332], [ix + 18, 352]], true, 0.9), C.slate);
    S.ln(G.curve([[ix - 54, 330], [ix, 322], [ix + 54, 330]]), 2);
    S.ln(G.curve([[ix - 40, 308], [ix, 302], [ix + 40, 308]]), 2);
  }
}

function acacia(S, x, y) {
  S.add(G.tube([[x, y + 170], [x + 4, y + 90], [x - 6, y + 30], [x - 30, y + 6]], 18, 10), C.brown);
  S.add(G.tube([[x + 2, y + 70], [x + 30, y + 30], [x + 44, y + 8]], 12, 8), C.brown);
  S.add([...G.ell(x - 26, y - 4, 64, 22), ...G.ell(x + 38, y - 2, 58, 20)], C.green);
}

function savanna(S) {
  bgSky(S, S.pick([C.sky, C.peach]));
  const sx = S.pick([70, 330]);
  sun(S, sx, 74, 32);
  clouds(S, 1, sx);
  hill(S, [[-20, 300], [110, 280], [240, 305], [420, 285]], C.lightgreen);
  acacia(S, 400 - sx, 190);
  hill(S, [[-20, 380], [130, 360], [270, 385], [420, 365]], C.sand);
  for (let i = 0; i < 5; i++) {
    const x = S.rand(20, 380), y = S.rand(400, 490);
    S.ln([...G.line([[x - 6, y], [x - 9, y - 12]]), ...G.line([[x, y], [x, y - 15]]), ...G.line([[x + 6, y], [x + 9, y - 12]])], 2);
  }
}

function pond(S) {
  meadow(S);
  S.add(G.ell(200, 470, 250, 105), C.blue);
  for (const x of S.shuffle([30, 370]).slice(0, S.int(1, 2))) {
    S.add([...G.tube([[x, 430], [x - 4, 360], [x + 2, 300]], 8, 6), ...G.tube([[x + 16, 430], [x + 20, 370], [x + 26, 320]], 8, 6)], C.darkgreen);
    S.add([...G.rrect(x - 6, 290, 16, 44, 8), ...G.rrect(x + 18, 308, 16, 40, 8)], C.brown);
  }
}

function leaf(S, x, y, s, rot, col) {
  const T = p => G.xf(p, { x, y, s, rot });
  S.add(T(G.smooth([[-170, 0], [-100, -55], [20, -72], [150, -32], [178, 0], [100, 40], [-20, 56], [-120, 36]])), col);
  S.ln(T(G.curve([[-165, 0], [-40, -4], [80, -6], [170, 0]])), 2.5);
  for (const px of [-90, -10, 70]) {
    S.ln(T(G.line([[px, -4], [px + 34, -40]])), 2);
    S.ln(T(G.line([[px, -4], [px + 30, 34]])), 2);
  }
}

function mushroom(S, x, yb, s) {
  const T = p => G.xf(p, { x, y: yb, s });
  S.add(T(G.rrect(-16, -60, 32, 62, 12)), C.white);
  S.add(T(G.smooth([[-60, -50], [-50, -90], [0, -112], [50, -90], [60, -50], [0, -42]], true, 0.9)), C.red);
  S.add(T([...G.circ(-28, -74, 9), ...G.circ(6, -92, 8), ...G.circ(30, -66, 9)]), C.white);
}

/* ---------- Katze ---------- */

function catSleepScene(S) {
  S.title = 'Katze';
  meadow(S);
  const t = { x: 205, y: 335, s: S.rand(1.0, 1.08), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const body = S.pick([C.orange, C.lightgray, C.lightbrown, C.gray]);
  const stripe = body === C.orange ? C.brown : body === C.lightbrown ? C.brown : C.slate;
  S.add(T(G.rrect(-155, 40, 310, 64, 30)), S.pick([C.red, C.blue, C.purple, C.teal]));
  S.add(T(G.ell(15, 15, 98, 52)), body);
  for (const x of [-15, 20, 55]) S.add(T(G.ell(x, -10, 9, 15)), stripe);
  S.add(T(G.tube([[96, 40], [80, 70], [20, 84], [-50, 80], [-92, 64]], 24, 16)), body);
  S.add(T(G.poly([[-114, -12], [-112, -66], [-80, -34]])), body);
  S.add(T(G.poly([[-60, -38], [-40, -74], [-30, -24]])), body);
  S.add(T(G.ell(-72, 0, 50, 40)), body);
  S.ln(T(G.curve([[-98, 2], [-90, 9], [-82, 2]])), 2.5);
  S.ln(T(G.curve([[-64, 2], [-56, 9], [-48, 2]])), 2.5);
  S.fix(T(G.poly([[-79, 13], [-67, 13], [-73, 20]])), C.pink);
  S.ln(T(G.curve([[-82, 26], [-73, 22], [-64, 26]])), 2);
  for (const dy of [14, 22]) S.ln(T(G.line([[-102, dy], [-134, dy - 4]])), 2);
  // Zzz
  for (const [x, y, s] of [[-20, -78, 14], [6, -104, 18], [38, -134, 22]]) {
    S.ln(T(G.line([[x, y], [x + s, y], [x, y + s], [x + s, y + s]])), 3);
  }
  meadowFlowers(S, S.int(1, 2));
}

/* ---------- Hund ---------- */

function dogColors(S) {
  const body = S.pick([C.lightbrown, C.sand, C.white, C.lightgray]);
  const ear = S.pick([C.brown, C.lightbrown, C.gray].filter(c => c !== body));
  return { body, ear, muzzle: body === C.white ? C.sand : C.white };
}

function dogSitScene(S) {
  S.title = 'Hund';
  meadow(S);
  const t = { x: 200, y: 300, s: S.rand(1.02, 1.1), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const { body, ear, muzzle } = dogColors(S);
  S.add(T(G.tube([[40, 92], [82, 72], [98, 30], [92, 6]], 18, 11)), body);
  S.add(T(G.ell(0, 45, 54, 64)), body);
  S.add(T(G.ell(0, 58, 29, 42)), muzzle);
  S.add(T(G.ell(-24, 106, 22, 13)), body);
  S.add(T(G.ell(24, 106, 22, 13)), body);
  S.add(T(G.ell(0, -45, 54, 47)), body);
  S.add(T(G.ell(-20, -58, 17, 15)), ear);
  S.add(T(G.ell(-56, -38, 20, 44, 0.25)), ear);
  S.add(T(G.ell(56, -38, 20, 44, -0.25)), ear);
  S.add(T(G.ell(0, -22, 28, 21)), muzzle);
  eye(S, T, -20, -58, 6); eye(S, T, 20, -58, 6);
  S.fix(T(G.ell(0, -34, 11, 8)), C.black);
  S.ln(T(G.line([[0, -26], [0, -16]])), 2.5);
  S.ln(T(G.curve([[-14, -14], [-7, -10], [0, -16]])), 2.5);
  S.ln(T(G.curve([[0, -16], [7, -10], [14, -14]])), 2.5);
  S.add(T(G.tube([[-36, 6], [0, 14], [36, 6]], 13)), S.pick([C.red, C.blue, C.purple]));
  S.fix(T(G.circ(0, 24, 7)), C.yellow);
  if (S.chance(0.5)) { // Knochen
    const b = p => G.xf(p, { x: t.fx ? 92 : 308, y: 440, rot: 0.3 });
    S.add(b([...G.rrect(-34, -8, 68, 16, 6), ...G.circ(-36, -9, 11), ...G.circ(-36, 9, 11), ...G.circ(36, -9, 11), ...G.circ(36, 9, 11)]), C.white);
  }
  meadowFlowers(S, S.int(1, 2));
}

function dogStandScene(S) {
  S.title = 'Hund';
  meadow(S);
  const t = { x: 215, y: 318, s: S.rand(1.05, 1.12), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const { body, ear, muzzle } = dogColors(S);
  S.add(T(G.tube([[78, 0], [100, -30], [110, -64]], 15, 9)), body);
  S.add(T(G.rrect(42, 10, 22, 74, 10)), body);
  S.add(T(G.rrect(-72, 10, 22, 74, 10)), body);
  S.add(T(G.ell(0, 10, 86, 42)), body);
  S.add(T(G.ell(26, 0, 26, 18)), ear);
  S.add(T(G.rrect(58, 18, 25, 76, 11)), body);
  S.add(T(G.rrect(-55, 18, 25, 76, 11)), body);
  S.add(T(G.ell(-90, -42, 40, 36)), body);
  S.add(T(G.ell(-127, -30, 27, 18)), muzzle);
  S.fix(T(G.ell(-151, -37, 8, 7)), C.black);
  S.ln(T(G.curve([[-146, -18], [-134, -14], [-122, -18]])), 2.5);
  S.add(T(G.ell(-78, -36, 15, 32, 0.35)), ear);
  eye(S, T, -102, -54, 5.5);
  S.add(T(G.tube([[-64, -60], [-56, -36], [-58, -8]], 12)), S.pick([C.red, C.blue, C.purple]));
  if (S.chance(0.6)) { // Ball
    const bx = t.fx ? 200 + 160 : 200 - 160;
    S.add(G.circ(bx, 430, 26), S.pick([C.red, C.yellow, C.blue]));
    S.ln(G.curve([[bx - 24, 422], [bx, 434], [bx + 24, 422]]), 2.5);
  }
  meadowFlowers(S, 1);
}

/* ---------- Vogel ---------- */

function birdFlyScene(S) {
  S.title = 'Vogel';
  bgSky(S);
  const sx = S.pick([70, 330]);
  if (S.chance(0.6)) sun(S, sx, 74, 30);
  clouds(S, 2, sx);
  hill(S, [[-20, 430], [120, 410], [260, 438], [420, 415]], C.lightgreen);
  const t = { x: 200, y: 250, s: S.rand(1.2, 1.32), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const cols = S.shuffle([C.blue, C.red, C.yellow, C.teal, C.purple, C.orange]);
  const body = cols[0], wing = cols[1], belly = S.pick([C.lemon, C.sand, C.white]);
  S.add(T(G.smooth([[-5, -15], [-28, -82], [2, -104], [32, -40]], true, 0.9)), wing);
  S.add(T(G.poly([[45, 0], [108, -24], [116, 12], [104, 38], [48, 24]])), wing);
  S.add(T(G.ell(0, 5, 62, 42)), body);
  S.add(T(G.ell(-12, 22, 40, 22)), belly);
  S.add(T(G.circ(-60, -20, 34)), body);
  S.add(T(G.smooth([[-15, -8], [6, -82], [56, -120], [80, -92], [62, -30], [26, 2]], true, 0.9)), wing);
  S.add(T(G.poly([[-90, -28], [-120, -17], [-90, -8]])), C.orange);
  eye(S, T, -68, -28, 6.5);
  for (const [x, y] of [[70, 360], [310, 345]]) {
    if (S.chance(0.5)) flower(S, x, y + 60, 24, C.pink, C.yellow, 40);
  }
}

/* ---------- Hase ---------- */

function bunnyHopScene(S) {
  S.title = 'Hase';
  meadow(S);
  const t = { x: 215, y: 330, s: S.rand(1.12, 1.2), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const body = S.pick([C.white, C.lightgray, C.lightbrown, C.sand]);
  S.add(T(G.ell(-40, -106, 13, 44, 0.45)), body);
  S.add(T(G.ell(-60, -112, 16, 46, 0.22)), body);
  S.add(T(G.ell(-59, -110, 8, 32, 0.22)), C.pink);
  S.add(T(G.circ(74, -10, 19)), C.white);
  S.add(T(G.ell(5, 0, 74, 50, -0.15)), body);
  S.add(T(G.ell(40, 32, 48, 20, 0.1)), body);
  S.add(T(G.ell(-62, 44, 24, 11)), body);
  S.add(T(G.circ(-74, -50, 39)), body);
  eye(S, T, -84, -60, 6);
  S.add(T(G.ell(-84, -36, 10, 6)), C.pink);
  S.fix(T(G.ell(-110, -48, 6, 4)), C.pink);
  S.ln(T(G.curve([[-110, -40], [-104, -34], [-98, -38]])), 2.5);
  if (S.chance(0.6)) {
    const c = { x: t.fx ? 300 : 100, y: 440, rot: t.fx ? -0.6 : 0.6 }, CT = s => G.xf(s, c);
    S.add(CT(G.poly([[-8, -50], [0, -78], [8, -50]])), C.green);
    S.add(CT(G.smooth([[-16, -48], [16, -48], [4, 30], [0, 36], [-4, 30]], true, 0.6)), C.orange);
  }
  meadowFlowers(S, 1);
}

/* ---------- Schmetterling ---------- */

function butterflyFlowerScene(S) {
  S.title = 'Schmetterling';
  meadow(S);
  const pc = S.pick([C.red, C.pink, C.yellow]);
  S.ln(G.line([[200, 400], [200, 520]]), 6);
  S.add(G.ell(228, 455, 30, 12, -0.5), C.green);
  S.add(G.ell(172, 470, 30, 12, 0.5), C.green);
  flower(S, 200, 365, 64, pc, pc === C.yellow ? C.orange : C.yellow);
  const t = { x: 205, y: 300, s: S.rand(1.2, 1.3), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const [w1, w2, w3] = S.shuffle([C.purple, C.blue, C.orange, C.teal, C.lilac, C.red].filter(c => c !== pc));
  S.add(T(G.smooth([[0, 0], [30, -45], [76, -62], [86, -24], [40, 6]])), w2);
  S.add(T(G.smooth([[-5, 0], [-30, -70], [0, -130], [56, -128], [62, -60], [26, -5]])), w1);
  S.add(T(G.circ(14, -84, 19)), w3);
  S.add(T(G.circ(36, -42, 11)), w2);
  S.add(T(G.circ(64, -30, 10)), w3);
  S.ln(T(G.curve([[-40, -6], [-56, -32], [-68, -50]])), 3);
  S.fix(T(G.circ(-69, -52, 5)), C.brown);
  S.add(T(G.ell(10, 8, 44, 11)), C.brown);
  S.add(T(G.circ(-38, 2, 14)), C.brown);
  eye(S, T, -42, -1, 3.5);
}

/* ---------- Schnecke ---------- */

function drawSnail(S, t, body, a, b) {
  const T = s => G.xf(s, t);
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
}
function snailColors(S) {
  const body = S.pick([C.lightgreen, C.sand, C.lemon, C.pinkLight]);
  const [a, b] = S.shuffle([C.orange, C.purple, C.blue, C.red, C.lightbrown, C.pink]);
  return [body, a, b];
}
function snailMushroomScene(S) {
  S.title = 'Schnecke';
  meadow(S);
  const fx = S.chance(0.5);
  mushroom(S, fx ? 90 : 310, 405, 1.15);
  drawSnail(S, { x: fx ? 245 : 155, y: 370, s: 0.95, fx: !fx }, ...snailColors(S));
  meadowFlowers(S, 1);
}
function snailLeafScene(S) {
  S.title = 'Schnecke';
  meadow(S);
  leaf(S, 200, 395, 1.05, -0.2, S.pick([C.green, C.lightgreen, C.darkgreen]));
  const fx = S.chance(0.5);
  drawSnail(S, { x: 205, y: 320, s: 0.95, fx, rot: fx ? 0.2 : -0.2 }, ...snailColors(S));
}

/* ---------- Marienkäfer ---------- */

function ladybug(S, t, open) {
  const T = s => G.xf(s, t);
  for (const sx of [-1, 1]) for (const y of [-25, 5, 35]) S.ln(T(G.line([[sx * 40, y], [sx * 86, y + (y - 5) * 0.4]])), 3);
  S.ln(T(G.curve([[-12, -78], [-22, -100], [-36, -114]])), 3);
  S.ln(T(G.curve([[12, -78], [22, -100], [36, -114]])), 3);
  S.fix(T(G.circ(-37, -116, 6)), C.black);
  S.fix(T(G.circ(37, -116, 6)), C.black);
  const spots = [[-34, -12], [-44, 30], [-18, 54], [-20, 10]];
  if (!open) {
    S.add(T(G.ell(0, -60, 40, 28)), C.black);
    S.add(T(G.circ(0, 10, 72)), C.red);
    S.ln(T(G.line([[0, -60], [0, 82]])), 2.5);
    const sp = [];
    for (const [x, y] of spots) { sp.push(...G.circ(x, y, 12), ...G.circ(-x, y, 12)); }
    S.add(T(sp), C.black);
    S.fix(T(G.circ(-15, -66, 6)), C.white); S.fix(T(G.circ(15, -66, 6)), C.white);
  } else {
    S.add(T(G.ell(-68, 18, 30, 72, 0.7)), C.glass);
    S.add(T(G.ell(68, 18, 30, 72, -0.7)), C.glass);
    S.add(T(G.ell(0, 12, 32, 62)), C.black);
    for (const fx of [false, true]) {
      const W = p => T(G.xf(p, { x: 0, y: -48, rot: fx ? 0.5 : -0.5, fx }));
      S.add(W(G.smooth([[0, 0], [-42, 4], [-66, 50], [-54, 104], [-14, 112], [-4, 60]], true, 0.9)), C.red);
      S.add(W([...G.circ(-34, 36, 11), ...G.circ(-36, 80, 11), ...G.circ(-18, 100, 8)]), C.black);
    }
    S.add(T(G.ell(0, -60, 36, 26)), C.black);
    S.fix(T(G.circ(-14, -66, 6)), C.white); S.fix(T(G.circ(14, -66, 6)), C.white);
  }
}
function ladybugLeafScene(S) {
  S.title = 'Marienkäfer';
  meadow(S);
  leaf(S, 200, 360, 1.08, S.rand(-0.3, 0.3), S.pick([C.green, C.lightgreen]));
  ladybug(S, { x: 200, y: 330, s: 1.05, rot: S.rand(-0.5, 0.5) }, false);
  meadowFlowers(S, S.int(1, 2));
}
function ladybugFlyScene(S) {
  S.title = 'Marienkäfer';
  meadow(S);
  const fx = S.chance(0.5);
  ladybug(S, { x: 200, y: 250, s: 1.1, rot: fx ? 0.35 : -0.35 }, true);
  for (const dy of [-20, 10, 40]) {
    const x = fx ? 330 : 70;
    S.ln(G.line([[x - 25, 300 + dy], [x + 25, 300 + dy]]), 3);
  }
  meadowFlowers(S, S.int(2, 3));
}

/* ---------- Eule ---------- */

function owlColors(S) {
  const [body, wing] = S.pick([[C.lightbrown, C.brown], [C.gray, C.slate], [C.purple, C.lilac], [C.orange, C.brown]]);
  return { body, wing, face: S.pick([C.white, C.sand]), eyes: S.pick([C.yellow, C.orange]) };
}
function owlFace(S, T, c, y0 = 0) {
  S.add(T([...G.circ(-27, -32 + y0, 30), ...G.circ(27, -32 + y0, 30)]), c.face);
  S.add(T(G.circ(-27, -32 + y0, 17)), c.eyes);
  S.add(T(G.circ(27, -32 + y0, 17)), c.eyes);
  eye(S, T, -27, -32 + y0, 9); eye(S, T, 27, -32 + y0, 9);
  S.add(T(G.poly([[-10, -12 + y0], [10, -12 + y0], [0, 6 + y0]])), C.orange);
}
function owlSitScene(S) {
  S.title = 'Eule';
  const night = S.chance(0.6);
  if (night) {
    nightSky(S);
    hill(S, [[-20, 430], [130, 405], [270, 432], [420, 410]], C.darkgreen);
  } else meadow(S);
  const t = { x: 200, y: 270, s: S.rand(1.1, 1.18), fx: S.chance(0.5) }, T = s => G.xf(s, t);
  const c = owlColors(S);
  S.add(T(G.poly([[-60, -60], [-58, -112], [-28, -78]])), c.body);
  S.add(T(G.poly([[60, -60], [58, -112], [28, -78]])), c.body);
  S.add(T(G.ell(0, 15, 72, 92)), c.body);
  S.add(T(G.ell(0, 50, 45, 52)), c.face);
  for (const [x, y] of [[-18, 30], [18, 30], [0, 52], [-22, 72], [22, 72]]) S.ln(T(G.curve([[x - 8, y], [x, y + 7], [x + 8, y]])), 2);
  S.add(T(G.ell(-66, 30, 22, 56, 0.2)), c.wing);
  S.add(T(G.ell(66, 30, 22, 56, -0.2)), c.wing);
  owlFace(S, T, c);
  S.add(T(G.tube([[-200, 112], [-60, 110], [60, 114], [200, 104]], 24, 18)), C.brown);
  S.add(T(G.ell(-150, 96, 22, 10, -0.5)), C.green);
  S.fix(T(G.ell(-22, 104, 13, 7)), C.orange);
  S.fix(T(G.ell(22, 104, 13, 7)), C.orange);
}
function owlFlyScene(S) {
  S.title = 'Eule';
  nightSky(S);
  hill(S, [[-20, 440], [130, 418], [270, 445], [420, 420]], C.darkgreen);
  for (const x of [60, 340]) if (S.chance(0.5)) fir(S, x, 470, 110, C.green);
  const t = { x: 200, y: 260, s: S.rand(1.05, 1.12), rot: S.rand(-0.15, 0.15) }, T = s => G.xf(s, t);
  const c = owlColors(S);
  for (const fx of [false, true]) {
    const W = p => T(G.xf(p, { fx }));
    S.add(W(G.smooth([[-40, -10], [-110, -80], [-178, -72], [-164, -24], [-124, 14], [-52, 40]], true, 0.9)), c.wing);
    S.ln(W([...G.line([[-150, -40], [-110, -20]]), ...G.line([[-130, -10], [-90, 4]])]), 2);
  }
  S.add(T(G.poly([[-46, -60], [-44, -100], [-20, -74]])), c.body);
  S.add(T(G.poly([[46, -60], [44, -100], [20, -74]])), c.body);
  S.add(T(G.ell(0, 10, 58, 76)), c.body);
  S.add(T(G.ell(0, 42, 38, 40)), c.face);
  owlFace(S, T, c, 4);
  S.fix(T(G.ell(-16, 88, 11, 7)), C.orange);
  S.fix(T(G.ell(16, 88, 11, 7)), C.orange);
}

/* ---------- Pinguin ---------- */

function penguin(S, t, o = {}) {
  const T = s => G.xf(s, t);
  S.add(T(G.ell(-62, 20, 16, 50, 0.3)), C.navy);
  S.add(T(o.wave ? G.ell(74, -48, 16, 48, 0.6) : G.ell(62, 20, 16, 50, -0.3)), C.navy);
  S.add(T(G.ell(0, 20, 62, 95)), C.navy);
  S.add(T([...G.ell(0, 42, 46, 70), ...G.circ(-19, -38, 25), ...G.circ(19, -38, 25)]), C.white);
  S.add(T(G.ell(-24, 112, 24, 10)), C.orange);
  S.add(T(G.ell(24, 112, 24, 10)), C.orange);
  eye(S, T, -18, -42, 6); eye(S, T, 18, -42, 6);
  S.add(T(G.poly([[-11, -28], [11, -28], [0, -12]])), C.orange);
  S.fix(T(G.ell(-32, -22, 8, 5)), C.pink, { ns: 1 });
  S.fix(T(G.ell(32, -22, 8, 5)), C.pink, { ns: 1 });
  if (o.scarf) {
    S.add(T([...G.tube([[-50, -6], [0, 6], [50, -6]], 17), ...G.rrect(18, 0, 18, 48, 6)]), o.scarf);
  }
  if (o.hat) {
    S.add(T(G.smooth([[-50, -70], [-42, -104], [0, -122], [42, -104], [50, -70]], true, 0.9)), o.hat);
    S.add(T(G.rrect(-54, -80, 108, 18, 9)), C.white);
    S.add(T(G.circ(0, -124, 14)), C.white);
  }
}
function penguinScene(S) {
  S.title = 'Pinguin';
  snowLand(S);
  const [a, b] = S.shuffle([C.red, C.blue, C.yellow, C.teal, C.pink, C.purple]);
  penguin(S, { x: 200, y: 300, s: S.rand(1.08, 1.15) }, { scarf: S.chance(0.7) ? a : null, hat: S.chance(0.6) ? b : null });
}
function penguinWaveScene(S) {
  S.title = 'Pinguin';
  snowLand(S);
  const fx = S.chance(0.5);
  const [a, b] = S.shuffle([C.red, C.blue, C.yellow, C.teal, C.pink, C.purple]);
  penguin(S, { x: fx ? 240 : 160, y: 290, s: 1.02, fx }, { wave: true, scarf: a });
  penguin(S, { x: fx ? 100 : 300, y: 382, s: 0.58, fx: !fx }, { hat: b });
}

/* ---------- Elefant ---------- */

function elephant(S, t, trunkUp) {
  const T = s => G.xf(s, t);
  const skin = C.gray, ear = S.pick([C.pinkLight, C.lightgray, C.lilac]);
  S.ln(T(G.curve([[114, -10], [126, 20], [122, 46]])), 3);
  S.fix(T(G.ell(122, 52, 6, 10)), C.black);
  S.add(T(G.rrect(-62, 20, 30, 80, 12)), skin);
  S.add(T(G.rrect(52, 20, 30, 80, 12)), skin);
  S.add(T(G.ell(20, 0, 98, 66)), skin);
  S.add(T(G.rrect(-40, 25, 34, 86, 14)), skin);
  S.add(T(G.rrect(76, 25, 34, 86, 14)), skin);
  for (const x of [-34, -23, 82, 93]) S.fix(T(G.ell(x + 6, 106, 4, 3)), C.white);
  if (trunkUp) S.add(T(G.tube([[-112, -40], [-150, -66], [-162, -106], [-148, -140]], 32, 18)), skin);
  else S.add(T(G.tube([[-120, -20], [-140, 20], [-142, 60], [-128, 94]], 32, 18)), skin);
  S.add(T(G.circ(-80, -36, 56)), skin);
  S.add(T(G.smooth([[-70, -86], [-14, -82], [6, -34], [-14, 20], [-54, 16], [-62, -30]], true, 0.9)), ear);
  S.fix(T(G.smooth([[-112, 2], [-128, 14], [-144, 12], [-130, 2]], true, 0.8)), C.white);
  eye(S, T, -96, -50, 6);
  if (trunkUp) {
    const drops = [];
    for (const [x, y] of [[-150, -170], [-176, -160], [-128, -168], [-162, -196], [-136, -200], [-190, -186]]) {
      drops.push(...G.smooth([[x, y - 16], [x + 10, y + 2], [x, y + 11], [x - 10, y + 2]], true, 0.9));
    }
    S.add(T(drops), C.blue);
  }
}
function elephantScene(S, up) {
  S.title = 'Elefant';
  savanna(S);
  const fx = S.chance(0.5);
  elephant(S, { x: fx ? 185 : 215, y: up ? 335 : 320, s: up ? 0.98 : 1.04, fx }, up);
}
const elephantDownScene = S => elephantScene(S, false);
const elephantUpScene = S => elephantScene(S, true);

/* ---------- Frosch ---------- */

function frogColors(S) {
  return S.pick([[C.green, C.lemon], [C.lightgreen, C.white], [C.teal, C.lemon]]);
}
function frogSitScene(S) {
  S.title = 'Frosch';
  pond(S);
  const [body, belly] = frogColors(S);
  S.add(G.ell(200, 418, 128, 32), C.darkgreen);
  if (S.chance(0.6)) {
    const x = S.pick([60, 340]);
    S.add(G.ell(x, 470, 55, 16), C.darkgreen);
    flower(S, x, 458, 24, C.pink, C.yellow);
  }
  const t = { x: 200, y: 330, s: S.rand(1.0, 1.06) }, T = s => G.xf(s, t);
  S.add(T(G.ell(-64, 70, 34, 20, 0.2)), body);
  S.add(T(G.ell(64, 70, 34, 20, -0.2)), body);
  S.add(T(G.ell(0, 40, 68, 55)), body);
  S.add(T(G.ell(0, 56, 40, 34)), belly);
  S.add(T(G.ell(-30, 92, 20, 9)), body);
  S.add(T(G.ell(30, 92, 20, 9)), body);
  S.add(T(G.ell(0, -18, 74, 44)), body);
  S.add(T(G.circ(-40, -54, 26)), body);
  S.add(T(G.circ(40, -54, 26)), body);
  S.add(T(G.circ(-40, -56, 17)), C.white);
  S.add(T(G.circ(40, -56, 17)), C.white);
  eye(S, T, -40, -56, 8); eye(S, T, 40, -56, 8);
  S.ln(T(G.curve([[-42, -6], [0, 12], [42, -6]])), 3);
  S.add(T(G.ell(-54, -4, 11, 7)), C.pink);
  S.add(T(G.ell(54, -4, 11, 7)), C.pink);
  if (S.chance(0.5)) S.add(T(G.poly([[-22, -64], [-22, -96], [-11, -80], [0, -100], [11, -80], [22, -96], [22, -64]])), C.yellow);
}
function frogJumpScene(S) {
  S.title = 'Frosch';
  pond(S);
  const [body, belly] = frogColors(S);
  S.ln([...G.ell(200, 430, 70, 14), ...G.ell(200, 430, 40, 8)], 2.5);
  const fx = S.chance(0.5);
  const t = { x: 200, y: 250, s: S.rand(1.15, 1.22), fx }, T = s => G.xf(s, t);
  S.add(T(G.tube([[60, 25], [100, 45], [138, 62]], 20, 13)), body);
  S.add(T(G.ell(152, 64, 24, 9)), body);
  S.add(T(G.ell(40, 10, 42, 19, 0.4)), body);
  S.add(T(G.ell(0, 0, 64, 35, -0.35)), body);
  S.add(T(G.ell(-6, 14, 40, 15, -0.35)), belly);
  S.add(T(G.tube([[-40, 14], [-70, 38], [-92, 54]], 15, 11)), body);
  S.add(T(G.ell(-60, -32, 37, 27, -0.35)), body);
  S.add(T(G.circ(-60, -60, 18)), body);
  S.add(T(G.circ(-61, -61, 12)), C.white);
  eye(S, T, -63, -61, 6);
  S.ln(T(G.curve([[-94, -24], [-74, -16], [-56, -22]])), 2.5);
}

/* ---------- Goldfisch ---------- */

function goldfishScene(S) {
  S.title = 'Goldfisch';
  kitchen(S);
  const cx = 200, cy = 250, r = 138;
  S.add(G.circ(cx, cy, r), C.glass);
  const pts = [], top = 165;
  const a0 = Math.asin((top - cy) / (r - 8));
  for (let i = 0; i <= 30; i++) {
    const a = a0 + i / 30 * (Math.PI - 2 * a0);
    pts.push([cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8)]);
  }
  S.add(G.poly(pts), C.sky);
  S.add(G.ell(cx, cy - r * 0.86, r * 0.52, 13), C.white);
  S.add(G.tube([[150, 370], [138, 330], [154, 290], [140, 250], [152, 220]], 24, 12), C.green);
  const peb = [], pc = [];
  for (let x = 110; x <= 290; x += 30) peb.push([x + S.rand(-4, 4), 365 - Math.abs(x - 200) * 0.25 + S.rand(-3, 3)]);
  const pcols = S.shuffle([C.pink, C.yellow, C.lilac, C.white]);
  peb.forEach(([x, y], i) => S.add(G.ell(x, y, 17, 12), pcols[i % 3]));
  const two = S.chance(0.4);
  fish(S, 225, two ? 230 : 255, two ? 0.95 : 1.15, S.chance(0.5), C.orange, C.yellow);
  if (two) fish(S, 180, 310, 0.75, S.chance(0.5), C.yellow, C.orange);
  for (let i = 0; i < 4; i++) S.fix(G.circ(260 + (i % 2 ? 8 : -4), 210 - i * 22, 4 + i), C.white);
}

/* ---------- Zusammenstellung ---------- */
// Jeder Eintrag ist ein Tier mit seinen Posen.
CATEGORIES.tiere.gens = [
  [catScene, catSleepScene],
  [dogSitScene, dogStandScene],
  [birdScene, birdFlyScene],
  [bunnyScene, bunnyHopScene],
  [butterflyScene, butterflyFlowerScene],
  [snailScene, snailMushroomScene, snailLeafScene],
  [ladybugLeafScene, ladybugFlyScene],
  [owlSitScene, owlFlyScene],
  [penguinScene, penguinWaveScene],
  [elephantDownScene, elephantUpScene],
  [frogSitScene, frogJumpScene],
  [goldfishScene]
];
