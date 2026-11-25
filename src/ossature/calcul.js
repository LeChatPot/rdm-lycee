/* =====================================================================
   Ossatures planes – calcul par la méthode des déplacements : portiques,
   treillis, poutres reliées entre elles de façon rigide ou par rotule.
   3 ddl par nœud (u, v, θz). Sans dépendance ni DOM. Unités SI.
   ---------------------------------------------------------------------
   Conventions de RDM 7 – Ossatures (Y. Debard, IUT du Mans) :
     - repère global {O; x, y}, y vers le haut, θz sens trigonométrique ;
     - repère local : X de l'origine vers l'extrémité de la poutre,
       Y à +90° de X ;
     - efforts = action de la partie droite sur la partie gauche :
       dN/dX + qX = 0 ; dTy/dX + qY = 0 ; dMfz/dX + Ty = 0 ;
       N > 0 : traction ; Mfz = E·Iz·θ' ;
     - contrainte normale : σ = N/A − Y·Mfz/Iz.
   Modèle de Bernoulli, ou de Timoshenko si la poutre a une rigidité au
   cisaillement GAk. Les charges en travée sont traitées exactement : la
   poutre est coupée aux points singuliers, et sur chaque morceau les
   efforts et les déplacements sont des polynômes.

   Modèle reçu :
   { noeuds:  [{ x, y }],
     poutres: [{ a, b, rotA, rotB, E, A, I, GAk?, alpha?, rho?, vsup?, vinf? }],
     liaisons:[{ n, angle?, u?, v?, t? }]   u, v, t : { impose } ou { k }
              (angle : repère de la liaison, rad ; u suivant x', v suivant y')
     charges: [{ type, ... }]  voir appliquerCharge
     g }
   ===================================================================== */

/* ---------------- polynômes : tableau de coefficients [c0, c1…] ---------------- */
function evalue(p, x) { var s = 0; for (var i = p.length - 1; i >= 0; i--) s = s * x + p[i]; return s; }
function primitive(p, c) { return [c].concat(p.map(function (v, i) { return v / (i + 1); })); }
function somme(p, q) { var r = []; for (var i = 0; i < Math.max(p.length, q.length); i++) r.push((p[i] || 0) + (q[i] || 0)); return r; }
function fois(p, k) { return p.map(function (v) { return v * k; }); }
/** Racines réelles d'un polynôme de degré ≤ 2 dans ]0, L[. */
function racines(p, L) {
  var a = p[2] || 0, b = p[1] || 0, c = p[0] || 0, r = [], m = Math.max(Math.abs(a) * L * L, Math.abs(b) * L, Math.abs(c));
  if (m === 0) return r;
  if (Math.abs(a) * L * L < 1e-12 * m) { if (Math.abs(b) * L > 1e-12 * m) r.push(-c / b); } else {
    var d = b * b - 4 * a * c;
    if (d >= 0) { var q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2; r.push(q / a); if (q) r.push(c / q); }
  }
  return r.filter(function (x) { return x > 1e-9 * L && x < L * (1 - 1e-9); });
}

/* ---------------- morceau de poutre : deux bouts, charge linéaire (qX, qY) et allongement thermique ---------------- */
/** Efforts et déplacements d'un morceau à partir de son bout gauche : N0, T0, M0, u0, v0, th0. */
function morceauPoly(m, g) {
  var N = fois(primitive(m.qx, 0), -1), T = fois(primitive(m.qy, 0), -1);
  N[0] += g.N; T[0] += g.T;
  var M = fois(primitive(T, 0), -1); M[0] += g.M;
  var u = primitive(somme(fois(N, 1 / m.EA), [m.dilat]), g.u);
  var th = primitive(fois(M, 1 / m.EI), g.th);
  var v = primitive(m.GAk ? somme(th, fois(T, 1 / m.GAk)) : th, g.v);
  return { N: N, T: T, M: M, u: u, v: v, th: th };
}
/** Forces exercées sur les bouts par le morceau encastré aux deux bouts et chargé (u = v = θ = 0). */
function encastre(m) {
  var L = m.L, z = { N: 0, T: 0, M: 0, u: 0, v: 0, th: 0 };
  var p = morceauPoly(m, z), uL = evalue(p.u, L), vL = evalue(p.v, L), tL = evalue(p.th, L), c = m.GAk ? L / m.GAk : 0;
  // déplacements du bout droit dus à N0, T0, M0 : u = N0 L/EA ; θ = M0 L/EI − T0 L²/2EI ; v = M0 L²/2EI − T0 L³/6EI + T0 L/GAk
  var N0 = -uL * m.EA / L;
  var a11 = -L * L / (2 * m.EI), a12 = L / m.EI, a21 = -L * L * L / (6 * m.EI) + c, a22 = L * L / (2 * m.EI), det = a11 * a22 - a12 * a21;
  return { N: N0, T: (-tL * a22 + vL * a12) / det, M: (-vL * a11 + tL * a21) / det, u: 0, v: 0, th: 0 };
}
/** Matrice de rigidité locale 6 × 6 (u, v, θ à gauche puis à droite). */
function raideurLocale(m) {
  var L = m.L, f = m.GAk ? 12 * m.EI / (m.GAk * L * L) : 0, d = m.EI / (1 + f), a = m.EA / L;
  var k1 = 12 * d / (L * L * L), k2 = 6 * d / (L * L), k3 = (4 + f) * d / L, k4 = (2 - f) * d / L;
  return [[a, 0, 0, -a, 0, 0], [0, k1, k2, 0, -k1, k2], [0, k2, k3, 0, -k2, k4], [-a, 0, 0, a, 0, 0], [0, -k1, -k2, 0, k1, -k2], [0, k2, k4, 0, -k2, k3]];
}

/* ---------------- système symétrique : LDLᵗ, matrice pleine ---------------- */
/** Factorise sur place. Retourne -1, ou l'indice du premier pivot nul (mécanisme). */
function factoriser(K, n) {
  var d0 = new Float64Array(n);
  for (var i = 0; i < n; i++) d0[i] = Math.abs(K[i * n + i]);
  for (var j = 0; j < n; j++) {
    var s = K[j * n + j], k;
    for (k = 0; k < j; k++) s -= K[j * n + k] * K[j * n + k] * K[k * n + k];
    if (!(s > 1e-11 * d0[j])) return j;
    K[j * n + j] = s;
    for (i = j + 1; i < n; i++) {
      var t = K[i * n + j], li = i * n, lj = j * n;
      for (k = 0; k < j; k++) { var q = K[lj + k]; if (q !== 0) t -= K[li + k] * q * K[k * n + k]; }
      K[li + j] = t / s;
    }
  }
  return -1;
}
function resoudreLDL(K, n, b) {
  var x = Float64Array.from(b), i, k;
  for (i = 0; i < n; i++) for (k = 0; k < i; k++) x[i] -= K[i * n + k] * x[k];
  for (i = 0; i < n; i++) x[i] /= K[i * n + i];
  for (i = n - 1; i >= 0; i--) for (k = i + 1; k < n; k++) x[i] -= K[k * n + i] * x[k];
  return x;
}
/** Mouvement libre quand le pivot j est nul : déplacements sans effort. */
function mouvement(K, n, j) {
  var x = new Float64Array(n);
  x[j] = 1;
  for (var i = j - 1; i >= 0; i--) { var s = 0; for (var k = i + 1; k <= j; k++) s += K[k * n + i] * x[k]; x[i] = -s; }
  return x;
}

/* ---------------- charges ---------------- */
/** Composantes locales d'une force donnée en repère global ou local. */
function enLocal(p, rep, fx, fy) { return rep === 'local' ? [fx, fy] : [fx * p.c + fy * p.s, -fx * p.s + fy * p.c]; }
/** Range une charge sur les nœuds ou les poutres. Types :
 *  force    { n, Fx, Fy, Mz }                      force et couple sur un nœud
 *  travee   { p, d, Fx, Fy, Mz, repere }           force et couple à la distance d de l'origine
 *  repartie { p, x1?, x2?, qx1, qy1, qx2, qy2, repere : global | local | projete }
 *  poids    {}                                     poids propre (ρ·g·A)
 *  temperature { p?, dT }                          toutes les poutres si p est absent
 *  coef : coefficient de la combinaison. */
function appliquerCharge(m, P, noeud, c) {
  var k = c.coef === undefined ? 1 : c.coef;
  if (c.type === 'force') { noeud(c.n, k * (c.Fx || 0), k * (c.Fy || 0), k * (c.Mz || 0)); return; }
  if (c.type === 'travee') {
    var f = enLocal(P[c.p], c.repere, k * (c.Fx || 0), k * (c.Fy || 0));
    if (!(c.d >= 0 && c.d <= P[c.p].L * (1 + 1e-9))) throw new Error('Charge en travée hors de la poutre ' + (c.p + 1) + '.');
    P[c.p].points.push({ x: Math.min(c.d, P[c.p].L), F: f, M: k * (c.Mz || 0) });
    return;
  }
  if (c.type === 'repartie') {
    var p = P[c.p], x1 = c.x1 === undefined ? 0 : c.x1, x2 = c.x2 === undefined ? p.L : c.x2;
    if (!(x1 >= 0 && x2 > x1 && x2 <= p.L * (1 + 1e-9))) throw new Error('Charge répartie hors de la poutre ' + (c.p + 1) + '.');
    var r = c.repere === 'projete' ? Math.abs(p.c) : 1; // par mètre horizontal
    var a = enLocal(p, c.repere, k * r * (c.qx1 || 0), k * r * (c.qy1 || 0));
    var b = enLocal(p, c.repere, k * r * (c.qx2 === undefined ? c.qx1 || 0 : c.qx2), k * r * (c.qy2 === undefined ? c.qy1 || 0 : c.qy2));
    p.repart.push({ x1: x1, x2: Math.min(x2, p.L), a: a, b: b });
    return;
  }
  if (c.type === 'poids') {
    P.forEach(function (q) { var w = enLocal(q, 'global', 0, -k * (q.rho || 0) * m.g * q.A); q.repart.push({ x1: 0, x2: q.L, a: w, b: w }); });
    return;
  }
  if (c.type === 'temperature') { P.forEach(function (q, i) { if (c.p === undefined || c.p === i) q.dT += k * c.dT; }); return; }
  throw new Error('Charge inconnue : ' + c.type);
}

/** Calcul complet. Retourne { ok, message, ... } ; si l'ossature peut bouger : { ok: false, mecanisme: [{u, v, t}] }. */
export function calculerOssature(m) {
  var nb = m.noeuds.length;
  // poutres : géométrie et morceaux
  var P = m.poutres.map(function (p) {
    var dx = m.noeuds[p.b].x - m.noeuds[p.a].x, dy = m.noeuds[p.b].y - m.noeuds[p.a].y, L = Math.hypot(dx, dy);
    return Object.assign({}, p, { L: L, c: dx / L, s: dy / L, points: [], repart: [], dT: 0 });
  });
  if (P.some(function (p) { return !(p.L > 0); })) return { ok: false, message: 'Une poutre a une longueur nulle.' };
  var Fnoeud = m.noeuds.map(function () { return [0, 0, 0]; });
  (m.charges || []).forEach(function (c) { appliquerCharge(m, P, function (n, fx, fy, mz) { Fnoeud[n][0] += fx; Fnoeud[n][1] += fy; Fnoeud[n][2] += mz; }, c); });

  // numérotation : 3 ddl par nœud (θ seulement si une poutre ou une liaison le tient), puis rotules et points intérieurs
  var tient = m.noeuds.map(function () { return false; });
  P.forEach(function (p) { if (!p.rotA) tient[p.a] = true; if (!p.rotB) tient[p.b] = true; });
  m.liaisons.forEach(function (l) { if (l.t && l.t.k) tient[l.n] = true; });
  var n = 3 * nb;
  function ddl() { n += 1; return n - 1; }
  var pieces = [];
  P.forEach(function (p, ip) {
    var xs = [0, p.L];
    p.points.forEach(function (q) { xs.push(q.x); });
    p.repart.forEach(function (q) { xs.push(q.x1, q.x2); });
    xs = xs.sort(function (a, b) { return a - b; }).filter(function (x, i, t) { return i === 0 || x - t[i - 1] > 1e-9 * p.L; });
    xs[xs.length - 1] = p.L;
    var g = [3 * p.a, 3 * p.a + 1, p.rotA ? ddl() : 3 * p.a + 2];
    var fin = [3 * p.b, 3 * p.b + 1, p.rotB ? ddl() : 3 * p.b + 2];
    p.morceaux = [];
    p.force = {}; // forces des points intérieurs, par ddl
    for (var i = 0; i + 1 < xs.length; i++) {
      var d = i + 2 === xs.length ? fin : [ddl(), ddl(), ddl()], x1 = xs[i], x2 = xs[i + 1], L = x2 - x1, qx = [0, 0], qy = [0, 0];
      p.repart.forEach(function (q) {
        if (q.x1 > x1 + 1e-9 * p.L || q.x2 < x2 - 1e-9 * p.L) return;
        var h = q.x2 - q.x1, at = function (j, x) { return q.a[j] + (q.b[j] - q.a[j]) * (x - q.x1) / h; };
        qx[0] += at(0, x1); qx[1] += (at(0, x2) - at(0, x1)) / L; qy[0] += at(1, x1); qy[1] += (at(1, x2) - at(1, x1)) / L;
      });
      var mo = { p: ip, x1: x1, x2: x2, L: L, g: g, d: d, qx: qx, qy: qy, EA: p.E * p.A, EI: p.E * p.I, GAk: p.GAk || 0, dilat: (p.alpha || 0) * p.dT };
      p.morceaux.push(mo); pieces.push(mo);
      g = d;
    }
    p.points.forEach(function (q) {
      var mo = p.morceaux.find(function (w) { return Math.abs(w.x1 - q.x) <= 1e-9 * p.L; }), dd = mo ? mo.g : fin;
      p.force[dd[0]] = [dd, (p.force[dd[0]] ? p.force[dd[0]][1] : [0, 0, 0]).map(function (v, j) { return v + [q.F[0], q.F[1], q.M][j]; })];
    });
  });

  // assemblage en repère global
  var K = new Float64Array(n * n), F = new Float64Array(n), eff = new Float64Array(n);
  function tourner(p, v) { return [v[0] * p.c - v[1] * p.s, v[0] * p.s + v[1] * p.c, v[2]]; }
  pieces.forEach(function (mo) {
    var p = P[mo.p], k = raideurLocale(mo), T = [[p.c, p.s, 0], [-p.s, p.c, 0], [0, 0, 1]], idx = mo.g.concat(mo.d), kg = [];
    for (var i = 0; i < 6; i++) { kg.push([]); for (var j = 0; j < 6; j++) { var s = 0; for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) s += T[a][i % 3] * k[a + 3 * (i > 2)][b + 3 * (j > 2)] * T[b][j % 3]; kg[i].push(s); } }
    for (i = 0; i < 6; i++) for (j = 0; j < 6; j++) K[idx[i] * n + idx[j]] += kg[i][j];
    mo.enc = encastre(mo);
    var q = morceauPoly(mo, mo.enc), fg = tourner(p, [-mo.enc.N, -mo.enc.T, -mo.enc.M]), fd = tourner(p, [evalue(q.N, mo.L), evalue(q.T, mo.L), evalue(q.M, mo.L)]);
    // forces nodales équivalentes = opposé des forces que les nœuds exercent sur le morceau encastré
    for (i = 0; i < 3; i++) { F[mo.g[i]] -= fg[i]; F[mo.d[i]] -= fd[i]; }
  });
  P.forEach(function (p) { Object.keys(p.force).forEach(function (k) { var w = p.force[k], f = tourner(p, w[1]); for (var i = 0; i < 3; i++) F[w[0][i]] += f[i]; }); });
  Fnoeud.forEach(function (f, i) { for (var j = 0; j < 3; j++) F[3 * i + j] += f[j]; });
  // un couple ne peut pas s'appliquer à un nœud dont toutes les poutres sont articulées
  for (var i = 0; i < nb; i++) if (!tient[i] && Math.abs(Fnoeud[i][2]) > 0) return { ok: false, message: 'Le couple au nœud ' + (i + 1) + ' ne peut pas être repris : toutes les poutres y sont articulées.' };

  // liaisons : repère de la liaison, ddl imposés, ressorts
  var fixe = new Array(n).fill(false), impose = new Float64Array(n), angle = {};
  var isoles = [];
  for (i = 0; i < nb; i++) {
    if (!P.some(function (p) { return p.a === i || p.b === i; })) { isoles.push(i); fixe[3 * i] = fixe[3 * i + 1] = true; }
    if (!tient[i]) fixe[3 * i + 2] = true;
  }
  m.liaisons.forEach(function (l) { if (l.angle) angle[l.n] = l.angle; });
  // changement de repère des ddl (u, v) des nœuds à liaison inclinée : K et F tournés
  function tourneNoeud(no, al) {
    var c = Math.cos(al), s = Math.sin(al), a = 3 * no, b = a + 1, x, y, r;
    for (r = 0; r < n; r++) { x = K[r * n + a]; y = K[r * n + b]; K[r * n + a] = c * x + s * y; K[r * n + b] = -s * x + c * y; }
    for (r = 0; r < n; r++) { x = K[a * n + r]; y = K[b * n + r]; K[a * n + r] = c * x + s * y; K[b * n + r] = -s * x + c * y; }
    x = F[a]; y = F[b]; F[a] = c * x + s * y; F[b] = -s * x + c * y;
  }
  Object.keys(angle).forEach(function (no) { tourneNoeud(+no, angle[no]); });
  var K0 = K.slice(), F0 = F.slice(), ressorts = [];
  m.liaisons.forEach(function (l) {
    ['u', 'v', 't'].forEach(function (q, j) {
      var w = l[q], d = 3 * l.n + j;
      if (!w) return;
      if (w.k) { K[d * n + d] += w.k; ressorts.push([d, w.k]); } else { fixe[d] = true; impose[d] = w.impose || 0; }
    });
  });
  // système réduit
  var libres = [];
  for (i = 0; i < n; i++) if (!fixe[i]) libres.push(i);
  var N = libres.length, Kr = new Float64Array(N * N), Fr = new Float64Array(N);
  libres.forEach(function (a, i2) {
    var s = F[a];
    for (var j2 = 0; j2 < n; j2++) if (fixe[j2] && impose[j2]) s -= K[a * n + j2] * impose[j2];
    Fr[i2] = s;
    libres.forEach(function (b, j3) { Kr[i2 * N + j3] = K[a * n + b]; });
  });
  function vers(x) { // déplacements complets, en repère global
    var U = Float64Array.from(impose);
    libres.forEach(function (a, i2) { U[a] = x[i2]; });
    Object.keys(angle).forEach(function (no) { var c = Math.cos(angle[no]), s = Math.sin(angle[no]), a = 3 * no, b = a + 1, u = U[a], v = U[b]; U[a] = c * u - s * v; U[b] = s * u + c * v; });
    return U;
  }
  var nul = N ? factoriser(Kr, N) : -1;
  if (nul >= 0) {
    var ox = vers(mouvement(Kr, N, nul)), mm = 0;
    for (i = 0; i < nb; i++) mm = Math.max(mm, Math.abs(ox[3 * i]), Math.abs(ox[3 * i + 1]));
    return { ok: false, message: messageMecanisme(m, libres[nul]), mecanisme: m.noeuds.map(function (q, i2) { return { u: mm ? ox[3 * i2] / mm : 0, v: mm ? ox[3 * i2 + 1] / mm : 0 }; }) };
  }
  var xr = N ? resoudreLDL(Kr, N, Fr) : new Float64Array(0), U = vers(xr);

  // réactions : K·U − F aux ddl des liaisons, en repère global
  var Ul = Float64Array.from(U);
  Object.keys(angle).forEach(function (no) { var c = Math.cos(angle[no]), s = Math.sin(angle[no]), a = 3 * no, b = a + 1, u = U[a], v = U[b]; Ul[a] = c * u + s * v; Ul[b] = -s * u + c * v; });
  var reactions = [];
  var lies = {}; m.liaisons.forEach(function (l) { lies[l.n] = true; });
  Object.keys(lies).map(Number).sort(function (a, b) { return a - b; }).forEach(function (no) {
    var R = [0, 1, 2].map(function (j) {
      var d = 3 * no + j, r = 0, concerne = m.liaisons.some(function (l) { return l.n === no && l[['u', 'v', 't'][j]]; });
      if (!concerne || (j === 2 && !tient[no])) return 0;
      for (var q = 0; q < n; q++) r += K0[d * n + q] * Ul[q];
      return r - F0[d];
    });
    var al = angle[no] || 0, c = Math.cos(al), s = Math.sin(al);
    reactions.push({ n: no, Rx: c * R[0] - s * R[1], Ry: s * R[0] + c * R[1], Mz: R[2], locale: R });
  });

  // morceaux : efforts et déplacements en polynômes
  pieces.forEach(function (mo) {
    var p = P[mo.p];
    function local(d) { return [U[d[0]] * p.c + U[d[1]] * p.s, -U[d[0]] * p.s + U[d[1]] * p.c, U[d[2]]]; }
    var a = local(mo.g), b = local(mo.d), k = raideurLocale(mo), w = a.concat(b), f = [0, 1, 2].map(function (i2) { var s = 0; for (var j2 = 0; j2 < 6; j2++) s += k[i2][j2] * w[j2]; return s; });
    mo.poly = morceauPoly(mo, { N: mo.enc.N - f[0], T: mo.enc.T - f[1], M: mo.enc.M - f[2], u: a[0], v: a[1], th: a[2] });
  });

  var res = {
    ok: true, modele: m, poutres: P, reactions: reactions, isoles: isoles,
    noeuds: m.noeuds.map(function (q, i2) { return { u: U[3 * i2], v: U[3 * i2 + 1], t: tient[i2] ? U[3 * i2 + 2] : null }; }),
    hyper: degreHyperstatiqueOssature(m, tient)
  };
  res.bilan = equilibre(m, P, Fnoeud, reactions);
  res.extremes = P.map(function (p, i2) { return extremesPoutre(res, i2); });
  return res;
}

function messageMecanisme(m, d) {
  if (d < 3 * m.noeuds.length) {
    var no = Math.floor(d / 3) + 1, t = ['se déplacer horizontalement', 'se déplacer verticalement', 'tourner'][d % 3];
    return 'L\'ossature peut bouger : le nœud ' + no + ' peut ' + t + '. Ajoute une liaison, une poutre, ou retire une rotule.';
  }
  return 'L\'ossature peut bouger : une poutre articulée à ses deux bouts peut tourner. Ajoute une liaison ou une poutre.';
}
/** Degré d'hyperstaticité : inconnues de liaison + 3 par poutre − rotules − équations d'équilibre des nœuds. */
function degreHyperstatiqueOssature(m, tient) {
  var inc = 3 * m.poutres.length, eq = 0;
  m.poutres.forEach(function (p) { inc -= (p.rotA ? 1 : 0) + (p.rotB ? 1 : 0); });
  m.noeuds.forEach(function (q, i) { if (m.poutres.some(function (p) { return p.a === i || p.b === i; })) eq += tient[i] ? 3 : 2; });
  var vus = {};
  m.liaisons.forEach(function (l) { ['u', 'v', 't'].forEach(function (q) { if (l[q] && !vus[l.n + q] && (q !== 't' || tient[l.n])) { vus[l.n + q] = true; inc += 1; } }); });
  return inc - eq;
}
/** Somme des charges et des réactions (doit être nulle). */
function equilibre(m, P, Fnoeud, reactions) {
  var s = [0, 0, 0], a = [0, 0, 0];
  function plus(x, y, fx, fy, mz) { var t = [fx, fy, mz + x * fy - y * fx]; for (var i = 0; i < 3; i++) { s[i] += t[i]; a[i] += Math.abs(t[i]); } }
  Fnoeud.forEach(function (f, i) { plus(m.noeuds[i].x, m.noeuds[i].y, f[0], f[1], f[2]); });
  P.forEach(function (p) {
    var o = m.noeuds[p.a];
    function pt(x, f, mz) { plus(o.x + p.c * x, o.y + p.s * x, f[0] * p.c - f[1] * p.s, f[0] * p.s + f[1] * p.c, mz); }
    p.points.forEach(function (q) { pt(q.x, q.F, q.M); });
    p.repart.forEach(function (q) { // deux triangles : résultantes exactes
      var h = q.x2 - q.x1;
      pt(q.x1 + h / 3, [q.a[0] * h / 2, q.a[1] * h / 2], 0); pt(q.x1 + 2 * h / 3, [q.b[0] * h / 2, q.b[1] * h / 2], 0);
    });
  });
  var charges = s.slice();
  reactions.forEach(function (r) { plus(m.noeuds[r.n].x, m.noeuds[r.n].y, r.Rx, r.Ry, r.Mz); });
  return { charges: charges, reste: s, ref: a };
}

/** Valeurs dans la poutre i à la distance x de l'origine (cote 'g' ou 'd' à une discontinuité). */
export function valeurPoutre(res, i, x, cote) {
  var p = res.poutres[i], l = p.morceaux, k = l.findIndex(function (q) { return x < q.x2 + (cote === 'g' ? 1e-9 : -1e-9) * p.L; });
  if (k < 0) k = l.length - 1;
  var mo = l[k], t = Math.max(0, Math.min(mo.L, x - mo.x1)), v = {};
  ['N', 'T', 'M', 'u', 'v', 'th'].forEach(function (q) { v[q] = evalue(mo.poly[q], t); });
  // déplacements en repère global
  v.ug = v.u * p.c - v.v * p.s; v.vg = v.u * p.s + v.v * p.c;
  v.sN = v.N / p.A;
  if (p.vsup) { v.sSup = v.sN - p.vsup * v.M / p.I; v.sInf = v.sN + p.vinf * v.M / p.I; }
  return v;
}
/** Extrêmes exacts de N, T, M et des contraintes dans une poutre : { N: { max, xmax, min, xmin }, … }. */
function extremesPoutre(res, i) {
  var p = res.poutres[i], e = {}, cles = ['N', 'T', 'M'].concat(p.vsup ? ['sSup', 'sInf'] : []);
  function voir(q, v, x) { var r = e[q]; if (!r) { e[q] = { max: v, xmax: x, min: v, xmin: x }; return; } if (v > r.max) { r.max = v; r.xmax = x; } if (v < r.min) { r.min = v; r.xmin = x; } }
  p.morceaux.forEach(function (mo) {
    var xs = [0, mo.L], d = { N: mo.qx, T: mo.qy, M: mo.poly.T };
    cles.forEach(function (q) {
      var der = d[q] || somme(fois(mo.qx, -1 / p.A), fois(mo.poly.T, (q === 'sSup' ? p.vsup : -p.vinf) / p.I));
      racines(der, mo.L).concat(xs).forEach(function (t) {
        var N = evalue(mo.poly.N, t), M = evalue(mo.poly.M, t);
        voir(q, { N: N, T: evalue(mo.poly.T, t), M: M, sSup: N / p.A - p.vsup * M / p.I, sInf: N / p.A + p.vinf * M / p.I }[q], mo.x1 + t);
      });
    });
  });
  // déplacement le plus grand : recherche fine (la norme n'est pas un polynôme)
  var best = { d: -1, x: 0 }, pas = p.L / 60, f = function (x) { var v = valeurPoutre(res, i, x); return Math.hypot(v.u, v.v); };
  for (var k = 0; k <= 60; k++) { var q = f(k * pas); if (q > best.d) best = { d: q, x: k * pas }; }
  var lo = Math.max(0, best.x - pas), hi = Math.min(p.L, best.x + pas);
  for (k = 0; k < 40; k++) { var a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (f(a) < f(b)) lo = a; else hi = b; }
  var xm = (lo + hi) / 2, vm = f(xm);
  e.d = vm > best.d ? { max: vm, xmax: xm } : { max: best.d, xmax: best.x };
  return e;
}
/** Allongement d'une poutre (m). */
export function allongement(res, i) {
  var p = res.poutres[i], a = res.noeuds[p.a], b = res.noeuds[p.b];
  return (b.u - a.u) * p.c + (b.v - a.v) * p.s;
}
/** Réaction au nœud n, ou null. */
export function reactionNoeud(res, n) { return res.reactions.find(function (r) { return r.n === n; }) || null; }
