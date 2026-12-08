/* =====================================================================
   Éléments finis – élasticité plane (contraintes planes CP, déformations
   planes DP) et de révolution (AXI, axe y vertical, x = rayon).
   Triangles à 6 nœuds, matériau homogène isotrope élastique linéaire,
   petits déplacements. Sans DOM.
   Unités : mm, N, MPa, kg/m³, °C. En révolution, forces sur le tour
   complet (2π).
   Déformations : εxx, εyy, γxy, εtt (tt : direction perpendiculaire au
   dessin, circonférentielle en révolution).
   ===================================================================== */
import { renumeroter, matriceProfil } from './solveur.js';
import { ordonner, factoriserProfil, sousEspace } from '../ossature/valeurs_propres.js';

/* 6 points d'intégration, exact au degré 4 */
export var PG = [], ga = 0.445948490915965, gb = 0.091576213509771, gp = 0.223381589678011 / 2, gq = 0.109951743655322 / 2;
[[ga, ga], [1 - 2 * ga, ga], [ga, 1 - 2 * ga]].forEach(function (p) { PG.push([p[0], p[1], gp]); });
[[gb, gb], [1 - 2 * gb, gb], [gb, 1 - 2 * gb]].forEach(function (p) { PG.push([p[0], p[1], gq]); });
export function forme(r, s) {
  var t = 1 - r - s;
  return { N: [t * (2 * t - 1), r * (2 * r - 1), s * (2 * s - 1), 4 * r * t, 4 * r * s, 4 * s * t], r: [1 - 4 * t, 4 * r - 1, 0, 4 * (t - r), 4 * s, -4 * s], s: [1 - 4 * t, 0, 4 * s - 1, -4 * r, 4 * r, 4 * (t - s)] };
}
export var FG = PG.map(function (q) { return forme(q[0], q[1]); });
/** Point d'un triangle : fonctions, gradients, jacobien, position. */
export function enPointEF(m, t, f) {
  var xr = 0, xs = 0, yr = 0, ys = 0, x = 0, y = 0, i, p;
  for (i = 0; i < 6; i++) { p = m.noeuds[t[i]]; x += f.N[i] * p.x; y += f.N[i] * p.y; xr += f.r[i] * p.x; xs += f.s[i] * p.x; yr += f.r[i] * p.y; ys += f.s[i] * p.y; }
  var d = xr * ys - xs * yr, gx = [], gy = [];
  for (i = 0; i < 6; i++) { gx.push((f.r[i] * ys - f.s[i] * yr) / d); gy.push((f.s[i] * xr - f.r[i] * xs) / d); }
  return { N: f.N, gx: gx, gy: gy, d: d, x: x, y: y };
}
/** Matrice d'élasticité 4 × 4 (xx, yy, xy, tt). */
export function matriceElastique(type, E, nu) {
  var G = E / (2 * (1 + nu));
  if (type === 'CP') { var c = E / (1 - nu * nu); return [[c, c * nu, 0, 0], [c * nu, c, 0, 0], [0, 0, G, 0], [0, 0, 0, 0]]; }
  var l = E * nu / ((1 + nu) * (1 - 2 * nu)), p = l + 2 * G;
  return [[p, l, 0, l], [l, p, 0, l], [0, 0, G, 0], [l, l, 0, p]];
}
/** Poids d'intégration : épaisseur en plan, tour complet en révolution. */
function ep(p, x) { return p.type === 'AXI' ? 2 * Math.PI * x : (p.type === 'DP' ? 1 : p.t); }

/** Ce qui peut bouger : liste de phrases (vide si la pièce est bien tenue). blocages et ressorts : { n, d } (d : 0 = x, 1 = y). */
export function mouvements(p) {
  var b = (p.blocages || []).concat(p.ressorts || []), N = p.maillage.noeuds, t = [];
  if (p.type === 'AXI') return b.some(function (q) { return q.d === 1; }) ? [] : ['La pièce peut monter ou descendre : bloque le déplacement vertical d\'un point ou d\'un côté.'];
  // rang des trois mouvements d'ensemble (u, v, rotation) vus par les blocages
  var x0 = 0, y0 = 0, L = 1e-9;
  b.forEach(function (q) { x0 += N[q.n].x / b.length; y0 += N[q.n].y / b.length; });
  b.forEach(function (q) { L = Math.max(L, Math.abs(N[q.n].x - x0), Math.abs(N[q.n].y - y0)); });
  var g = b.map(function (q) { return q.d === 0 ? [1, 0, -(N[q.n].y - y0) / L] : [0, 1, (N[q.n].x - x0) / L]; }), S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  g.forEach(function (r) { for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) S[i][j] += r[i] * r[j]; });
  var e = b.length || 1, fixe = [0, 1, 2].map(function () { return false; }), M = S.map(function (r) { return r.map(function (v) { return v / e; }); });
  // élimination : les directions sans pivot sont libres
  var libres = [], lignes = [0, 1, 2];
  [0, 1, 2].forEach(function (c) {
    var k = lignes.reduce(function (m, r) { return m === null || Math.abs(M[r][c]) > Math.abs(M[m][c]) ? r : m; }, null);
    if (k === null || Math.abs(M[k][c]) < 1e-9) { libres.push(c); return; }
    fixe[c] = true;
    lignes = lignes.filter(function (r) { return r !== k; });
    lignes.forEach(function (r) { var f = M[r][c] / M[k][c]; for (var j = c; j < 3; j++) M[r][j] -= f * M[k][j]; });
  });
  libres.forEach(function (c) { t.push(['La pièce peut glisser à l\'horizontale : bloque le déplacement horizontal d\'un point ou d\'un côté.', 'La pièce peut glisser à la verticale : bloque le déplacement vertical d\'un point ou d\'un côté.', 'La pièce peut tourner : ajoute un blocage.'][c]); });
  return t;
}
/** Température en chaque nœud, régime permanent : imposees [{ n, T }], même matériau partout. Sans température imposée : null. */
export function conduction(p, imposees) {
  if (!imposees.length) return null;
  var m = p.maillage, n = m.noeuds.length, fixe = new Map(), rang = renumeroter(n, m.tri), eq = new Int32Array(n).fill(-1), k = 0, inv = [];
  imposees.forEach(function (q) { fixe.set(q.n, q.T); });
  rang.forEach(function (r, i) { inv[r] = i; });
  inv.forEach(function (i) { if (!fixe.has(i)) eq[i] = k++; });
  var T = new Float64Array(n);
  fixe.forEach(function (v, i) { T[i] = v; });
  if (!k) return T;
  var K = matriceProfil(k, m.tri.map(function (t) { return t.map(function (i) { return eq[i]; }); })), f = new Float64Array(k);
  m.tri.forEach(function (t) {
    var e = [0, 1, 2, 3, 4, 5].map(function () { return [0, 0, 0, 0, 0, 0]; });
    PG.forEach(function (q, g) { var z = enPointEF(m, t, FG[g]), w = q[2] * z.d * ep(p, z.x); for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) e[a][b] += w * (z.gx[a] * z.gx[b] + z.gy[a] * z.gy[b]); });
    for (var a = 0; a < 6; a++) { var r = eq[t[a]]; if (r < 0) continue; for (var b = 0; b < 6; b++) { var c = eq[t[b]]; if (c < 0) f[r] -= e[a][b] * T[t[b]]; else if (c <= r) K.ajouter(r, c, e[a][b]); } }
  });
  if (K.factoriser() >= 0) return null;
  var x = K.resoudre(f);
  eq.forEach(function (r, i) { if (r >= 0) T[i] = x[r]; });
  return T;
}
/** Forces nodales d'un côté du maillage (3 nœuds a, m, b, matière à gauche) : pression p (vers la pièce) ou force répartie (fx, fy).
 *  pression et répartie en MPa en révolution ; répartie en N/mm de longueur en plan. */
export function forcesBord(p, b, o, F) {
  var N = p.maillage.noeuds, A = N[b.a], M = N[b.m], B = N[b.b];
  [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]].forEach(function (g) {
    var s = g[0], f = [s * (s - 1) / 2, 1 - s * s, s * (s + 1) / 2], d = [s - 0.5, -2 * s, s + 0.5], dx = d[0] * A.x + d[1] * M.x + d[2] * B.x, dy = d[0] * A.y + d[1] * M.y + d[2] * B.y, x = f[0] * A.x + f[1] * M.x + f[2] * B.x, J = Math.hypot(dx, dy), q;
    if (o.p !== undefined) q = [-o.p * dy * ep(p, x), o.p * dx * ep(p, x)];
    else { var e = p.type === 'AXI' ? ep(p, x) : 1; q = [(o.fx || 0) * J * e, (o.fy || 0) * J * e]; }
    [b.a, b.m, b.b].forEach(function (n, i) { F[2 * n] += g[1] * f[i] * q[0]; F[2 * n + 1] += g[1] * f[i] * q[1]; });
  });
}
/** Calcul. p : { type, maillage { noeuds, tri }, E, nu, t, rho, alpha, g [gx, gy] (m/s²), omega (rad/s), T (écart de température par nœud),
 *  blocages [{ n, d, v }], ressorts [{ n, d, k }], F (forces nodales) }. */
/** Matériau du triangle k : p.mats[k] s'il existe (pièce en plusieurs matériaux), sinon celui de la pièce. */
function matiere(p, k) { var q = p.mats && p.mats[k]; return q ? q : { E: p.E, nu: p.nu, rho: p.rho || 0, alpha: p.alpha || 0 }; }
export function calculerElasticite(p) {
  var m = p.maillage, n = m.noeuds.length, mv = mouvements(p);
  if (mv.length) return { ok: false, message: mv[0], mouvements: mv };
  var Ds = m.tri.map(function (t, k) { var q = matiere(p, k); return matriceElastique(p.type, q.E, q.nu); }), D = Ds[0], axi = p.type === 'AXI', F = p.F ? Float64Array.from(p.F) : new Float64Array(2 * n), u = new Float64Array(2 * n), fixe = new Uint8Array(2 * n);
  // un même déplacement bloqué deux fois (coin de deux côtés) ne compte qu'une fois
  var blocages = (p.blocages || []).filter(function (b) { var q = 2 * b.n + b.d; if (fixe[q]) return false; fixe[q] = 1; return true; });
  blocages.forEach(function (b) { fixe[2 * b.n + b.d] = 1; u[2 * b.n + b.d] = b.v || 0; });
  var rang = renumeroter(n, m.tri), inv = [], eq = new Int32Array(2 * n).fill(-1), k = 0;
  rang.forEach(function (r, i) { inv[r] = i; });
  inv.forEach(function (i) { for (var d = 0; d < 2; d++) if (!fixe[2 * i + d]) eq[2 * i + d] = k++; });
  var dl = m.tri.map(function (t) { var l = []; t.forEach(function (i) { l.push(2 * i, 2 * i + 1); }); return l; }), K = matriceProfil(k, dl.map(function (l) { return l.map(function (d) { return eq[d]; }); })), f = new Float64Array(k);
  var gx = p.g ? p.g[0] : 0, gy = p.g ? p.g[1] : 0, rho = p.rho || 0, om2 = p.omega ? p.omega * p.omega : 0, al = p.alpha || 0;
  function choisir(k) { var q = matiere(p, k); D = Ds[k]; rho = q.rho || 0; al = q.alpha || 0; }
  function gauss(z) { // B (4 × 12) en colonnes
    var B = [];
    for (var i = 0; i < 6; i++) { B.push([z.gx[i], 0, z.gy[i], axi ? z.N[i] / z.x : 0], [0, z.gy[i], z.gx[i], 0]); }
    return B;
  }
  function dilatation(z, t) { var T = 0; if (!p.T) return 0; for (var i = 0; i < 6; i++) T += z.N[i] * p.T[t[i]]; return al * T; }
  function contrainte(e, e0) { var x = [e[0] - e0, e[1] - e0, e[2], e[3] - e0], s = [0, 0, 0, 0]; for (var i = 0; i < 4; i++) for (var j = 0; j < 4; j++) s[i] += D[i][j] * x[j]; return s; }
  m.tri.forEach(function (t, it) {
    choisir(it);
    var ke = [], l = dl[it], i, j, c;
    for (i = 0; i < 12; i++) ke.push(new Float64Array(12));
    var fe = new Float64Array(12);
    PG.forEach(function (q, g) {
      var z = enPointEF(m, t, FG[g]), w = q[2] * z.d * ep(p, z.x), B = gauss(z), DB = B.map(function (b) { return [0, 1, 2, 3].map(function (r) { return D[r][0] * b[0] + D[r][1] * b[1] + D[r][2] * b[2] + D[r][3] * b[3]; }); });
      for (i = 0; i < 12; i++) for (j = 0; j <= i; j++) ke[i][j] += w * (B[i][0] * DB[j][0] + B[i][1] * DB[j][1] + B[i][2] * DB[j][2] + B[i][3] * DB[j][3]);
      var e0 = dilatation(z, t);
      if (e0) { var s0 = contrainte([0, 0, 0, 0], e0); for (i = 0; i < 12; i++) fe[i] -= w * (B[i][0] * s0[0] + B[i][1] * s0[1] + B[i][2] * s0[2] + B[i][3] * s0[3]); }
      for (i = 0; i < 6; i++) { F[l[2 * i]] += w * z.N[i] * rho * (gx * 1e-9 + om2 * z.x * 1e-12); F[l[2 * i + 1]] += w * z.N[i] * rho * gy * 1e-9; }
    });
    for (i = 0; i < 12; i++) {
      var r = eq[l[i]];
      if (r >= 0) f[r] += fe[i];
      for (j = 0; j <= i; j++) {
        c = eq[l[j]];
        if (r >= 0 && c >= 0) K.ajouter(r, c, ke[i][j]);
        else if (r >= 0) f[r] -= ke[i][j] * u[l[j]];
        else if (c >= 0) f[c] -= ke[i][j] * u[l[i]];
      }
    }
  });
  (p.ressorts || []).forEach(function (q) { var r = eq[2 * q.n + q.d]; if (r >= 0) K.ajouter(r, r, q.k); });
  for (var d = 0; d < 2 * n; d++) if (eq[d] >= 0) f[eq[d]] += F[d];
  if (K.factoriser() >= 0) return { ok: false, message: 'La pièce n\'est pas assez tenue : ajoute des blocages.', mouvements: [] };
  var x = K.resoudre(f);
  for (d = 0; d < 2 * n; d++) if (eq[d] >= 0) u[d] = x[eq[d]];
  // contraintes : points intérieurs prolongés aux sommets, puis moyenne par nœud
  var som = [], R = new Float64Array(2 * n), energie = 0, i, P3 = [[1 / 6, 1 / 6], [2 / 3, 1 / 6], [1 / 6, 2 / 3]].map(function (q) { return forme(q[0], q[1]); }), parElement = [], mesures = [], densites = [];
  for (i = 0; i < n; i++) som.push([0, 0, 0, 0, 0]);
  function def(z, t) { var e = [0, 0, 0, 0]; for (var a = 0; a < 6; a++) { var ux = u[2 * t[a]], uy = u[2 * t[a] + 1]; e[0] += z.gx[a] * ux; e[1] += z.gy[a] * uy; e[2] += z.gy[a] * ux + z.gx[a] * uy; if (axi) e[3] += z.N[a] * ux / z.x; } return e; }
  m.tri.forEach(function (t, it) {
    choisir(it);
    var s = P3.map(function (q) { var z = enPointEF(m, t, q), c = contrainte(def(z, t), dilatation(z, t)); c.push(z.x, z.y); return c; }), v = [0, 1, 2].map(function (a) { return [0, 1, 2, 3].map(function (c) { return (5 * s[a][c] - s[(a + 1) % 3][c] - s[(a + 2) % 3][c]) / 3; }); });
    [v[0], v[1], v[2], moy(v[0], v[1]), moy(v[1], v[2]), moy(v[2], v[0])].forEach(function (q, a) { var z = som[t[a]]; for (var c = 0; c < 4; c++) z[c] += q[c]; z[4] += 1; });
    parElement.push(v); mesures.push(s);
    var e1 = energie, aire = 0;
    PG.forEach(function (q, g) {
      var z = enPointEF(m, t, FG[g]), w = q[2] * z.d * ep(p, z.x), e0 = dilatation(z, t), e = def(z, t), sg = contrainte(e, e0), B = gauss(z);
      aire += w;
      energie += w * (sg[0] * (e[0] - e0) + sg[1] * (e[1] - e0) + sg[2] * e[2] + sg[3] * (e[3] - e0)) / 2;
      for (var a = 0; a < 12; a++) R[2 * t[a >> 1] + (a & 1)] += w * (B[a][0] * sg[0] + B[a][1] * sg[1] + B[a][2] * sg[2] + B[a][3] * sg[3]);
    });
    densites.push([(energie - e1) / aire, aire]);
  });
  var sig = som.map(function (q) { return [q[0] / q[4], q[1] / q[4], q[2] / q[4], q[3] / q[4]]; });
  if (!p.mats) sig = lisser(m, mesures, sig);
  for (d = 0; d < 2 * n; d++) R[d] -= F[d];
  var q2 = erreurs(p, m, sig, parElement), e2 = q2.reduce(function (s, v) { return s + v; }, 0), sortie = { ok: true, type: p.type, u: u, sig: sig, reactions: blocages.map(function (b) { return { n: b.n, d: b.d, R: R[2 * b.n + b.d] }; }).concat((p.ressorts || []).map(function (q) { return { n: q.n, d: q.d, R: -q.k * u[2 * q.n + q.d], ressort: true }; })), F: F, energie: energie, erreur: 0, erreurs: null, noeuds: n, triangles: m.tri.length, inconnues: k };
  sortie.erreurs = q2; sortie.densites = densites; sortie.parElement = parElement; sortie.erreur = energie > 0 ? Math.sqrt(e2 / (energie + e2)) : 0;
  return sortie;
}
/** Contraintes aux nœuds par morceaux (Zienkiewicz-Zhu) : autour de chaque sommet intérieur, un polynôme du second degré
 *  ajusté sur les points intérieurs des triangles voisins. Un nœud hors de tout morceau garde la moyenne simple. */
function lisser(m, mesures, sig) {
  var n = m.noeuds.length, autour = [], bord = new Uint8Array(n), som = [], morceaux = [], i;
  for (i = 0; i < n; i++) { autour.push([]); som.push([0, 0, 0, 0, 0]); }
  (m.bord || []).forEach(function (b) { bord[b.a] = 1; bord[b.b] = 1; });
  m.tri.forEach(function (t, k) { for (var a = 0; a < 3; a++) autour[t[a]].push(k); });
  function base(x, y) { return [1, x, y, x * x, x * y, y * y]; }
  for (i = 0; i < n; i++) {
    if (bord[i] || autour[i].length < 4) continue;
    var c = m.noeuds[i], h = 0, M = [], a, b, k;
    autour[i].forEach(function (q) { m.tri[q].forEach(function (z) { h = Math.max(h, Math.hypot(m.noeuds[z].x - c.x, m.noeuds[z].y - c.y)); }); });
    for (a = 0; a < 6; a++) M.push(new Float64Array(10));
    autour[i].forEach(function (q) { mesures[q].forEach(function (s) { var f = base((s[4] - c.x) / h, (s[5] - c.y) / h); for (a = 0; a < 6; a++) { for (b = 0; b < 6; b++) M[a][b] += f[a] * f[b]; for (k = 0; k < 4; k++) M[a][6 + k] += f[a] * s[k]; } }); });
    var bon = true;
    for (a = 0; a < 6 && bon; a++) {
      var pv = a;
      for (b = a + 1; b < 6; b++) if (Math.abs(M[b][a]) > Math.abs(M[pv][a])) pv = b;
      var tmp = M[a]; M[a] = M[pv]; M[pv] = tmp;
      if (Math.abs(M[a][a]) < 1e-7) { bon = false; break; }
      for (b = 0; b < 6; b++) if (b !== a) { var r = M[b][a] / M[a][a]; for (k = a; k < 10; k++) M[b][k] -= r * M[a][k]; }
    }
    if (!bon) continue;
    morceaux[i] = { c: c, h: h, M: M };
    var vus = new Set();
    autour[i].forEach(function (q) { m.tri[q].forEach(function (z) { vus.add(z); }); });
    vus.forEach(function (z) { evaluer(morceaux[i], z); });
  }
  function evaluer(w, z) {
    var f = base((m.noeuds[z].x - w.c.x) / w.h, (m.noeuds[z].y - w.c.y) / w.h), s = som[z];
    for (var k = 0; k < 4; k++) { var v = 0; for (var a = 0; a < 6; a++) v += f[a] * w.M[a][6 + k] / w.M[a][a]; s[k] += v; }
    s[4] += 1;
  }
  return som.map(function (s, q) { return s[4] ? [s[0] / s[4], s[1] / s[4], s[2] / s[4], s[3] / s[4]] : sig[q]; });
}
function moy(a, b) { return a.map(function (v, i) { return (v + b[i]) / 2; }); }
/** Précision estimée (Zienkiewicz-Zhu) : écart entre les contraintes de chaque triangle et les contraintes moyennées, en énergie. */
function erreurs(p, m, sig, par) {
  var dp = p.type === 'DP';
  return m.tri.map(function (t, k) {
    var e2 = 0, q0 = matiere(p, k), E = q0.E, nu = q0.nu;
    PG.forEach(function (q, g) {
      var z = enPointEF(m, t, FG[g]), w = q[2] * z.d * ep(p, z.x), r = q[0], s = q[1], L = [1 - r - s, r, s], d = [0, 1, 2, 3].map(function (c) { var h = 0, n = 0, a; for (a = 0; a < 3; a++) h += L[a] * par[k][a][c]; for (a = 0; a < 6; a++) n += z.N[a] * sig[t[a]][c]; return n - h; });
      var tt = dp ? nu * (d[0] + d[1]) : d[3];
      e2 += w * ((d[0] * d[0] + d[1] * d[1] + tt * tt - 2 * nu * (d[0] * d[1] + d[1] * tt + tt * d[0])) / E + 2 * (1 + nu) / E * d[2] * d[2]) / 2;
    });
    return e2;
  });
}
/** Maillage plus fin là où l'erreur est grande (au total : vise ; dans les zones très sollicitées : local) : tailles { x, y, s }, ou [] si c'est assez précis. */
export function affiner(m, r, vise, local) {
  if (!r.erreurs || !(r.erreur > 0)) return [];
  var n = m.tri.length, cible = Math.max(1e-300, r.erreurs.reduce(function (s, v) { return s + v; }, 0) * Math.pow(vise / r.erreur, 2) / n), dmax = Math.max.apply(null, r.densites.map(function (d) { return d[0]; })), l = [];
  m.tri.forEach(function (t, k) {
    var d = r.densites[k], c2 = d[0] > 0.2 * dmax && local ? local * local * d[0] * d[1] : Infinity, c = Math.min(r.erreur > vise ? cible : Infinity, c2);
    if (r.erreurs[k] < (c === c2 ? 1 : 2) * c) return;
    var A = m.noeuds[t[0]], B = m.noeuds[t[1]], C = m.noeuds[t[2]], h = Math.sqrt(Math.abs((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)) / 2 * 2.31);
    l.push({ x: (A.x + B.x + C.x) / 3, y: (A.y + B.y + C.y) / 3, s: h * Math.max(0.3, Math.pow(c / r.erreurs[k], 1 / 6)) });
  });
  return l;
}
/** Grandeurs tirées des contraintes d'un nœud : contraintes principales s1 ≥ s2 dans le plan, angle de s1, Von Mises, Tresca. */
export function grandeurs(s) {
  var c = (s[0] + s[1]) / 2, R = Math.hypot((s[0] - s[1]) / 2, s[2]), s1 = c + R, s2 = c - R, s3 = s[3];
  return { sx: s[0], sy: s[1], txy: s[2], sz: s3, s1: s1, s2: s2, angle: Math.atan2(2 * s[2], s[0] - s[1]) / 2, vm: Math.sqrt(((s1 - s2) * (s1 - s2) + (s2 - s3) * (s2 - s3) + (s3 - s1) * (s3 - s1)) / 2), tresca: Math.max(s1, s2, s3) - Math.min(s1, s2, s3) };
}
/** Valeurs en un point (x, y) de la pièce : { u, v, s, T } par les fonctions de forme, ou null hors de la pièce. */
/** Triangle qui contient (x, y) et fonctions de forme en ce point : { k, N }, ou null hors de la pièce. */
export function localiser(m, x, y) {
  for (var k = 0; k < m.tri.length; k++) {
    var t = m.tri[k], A = m.noeuds[t[0]], B = m.noeuds[t[1]], C = m.noeuds[t[2]], h = Math.max(Math.abs(B.x - A.x), Math.abs(C.x - A.x), Math.abs(B.y - A.y), Math.abs(C.y - A.y)), a = null;
    if (Math.abs(x - A.x) > 1.6 * h || Math.abs(y - A.y) > 1.6 * h) continue;
    // Newton sur les coordonnées du triangle (côtés courbes)
    var p = 1 / 3, q = 1 / 3;
    for (var it = 0; it < 12; it++) {
      var f = forme(p, q), xr = 0, xs = 0, yr = 0, ys = 0, X = 0, Y = 0;
      for (var i = 0; i < 6; i++) { var n = m.noeuds[t[i]]; X += f.N[i] * n.x; Y += f.N[i] * n.y; xr += f.r[i] * n.x; xs += f.s[i] * n.x; yr += f.r[i] * n.y; ys += f.s[i] * n.y; }
      var d = xr * ys - xs * yr, dx = x - X, dy = y - Y;
      if (Math.hypot(dx, dy) < 1e-10 * h) { a = f; break; }
      p += (dx * ys - dy * xs) / d; q += (dy * xr - dx * yr) / d;
      if (!isFinite(p) || Math.abs(p) > 5 || Math.abs(q) > 5) break;
    }
    if (!a || p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6) continue;
    return { k: k, N: a.N };
  }
  return null;
}
export function valeurEn(m, r, x, y, T) {
  var z = localiser(m, x, y);
  if (!z) return null;
  var t = m.tri[z.k], o = { u: 0, v: 0, s: [0, 0, 0, 0], T: 0 };
  for (var i = 0; i < 6; i++) { o.u += z.N[i] * r.u[2 * t[i]]; o.v += z.N[i] * r.u[2 * t[i] + 1]; if (T) o.T += z.N[i] * T[t[i]]; for (var c = 0; c < 4; c++) o.s[c] += z.N[i] * r.sig[t[i]][c]; }
  return o;
}
/** Modes propres en élasticité plane ou de révolution (modes de révolution seulement). p : { type, maillage, E, nu, t, rho (kg/m³),
 *  blocages [{ n, d }] }, nb modes. Masse cohérente des triangles à 6 nœuds (mêmes fonctions de forme que la rigidité).
 *  Pièce libre ou mal tenue : décalage spectral (K + s M), puis retiré ; les modes de corps rigide (fréquence nulle) sont signalés.
 *  Retourne { ok, modes [{ w2, f, rigide, u }] } ; u : déplacements du mode, le plus grand vaut 1. */
export function modesElasticite(p, nb) {
  var m = p.maillage, n = m.noeuds.length, axi = p.type === 'AXI', fixe = new Uint8Array(2 * n), i, j, d;
  (p.blocages || []).forEach(function (b) { fixe[2 * b.n + b.d] = 1; });
  var vois = []; for (i = 0; i < n; i++) vois.push([]);
  m.tri.forEach(function (t) { t.forEach(function (a) { t.forEach(function (b) { if (a !== b && vois[a].indexOf(b) < 0) vois[a].push(b); }); }); });
  var rang = new Int32Array(2 * n).fill(-1), k = 0;
  ordonner(n, vois).forEach(function (a) { for (d = 0; d < 2; d++) if (!fixe[2 * a + d]) rang[2 * a + d] = k++; });
  if (!k) return { ok: false, message: 'La pièce est bloquée partout : elle ne peut pas vibrer.' };
  var K = { n: k, els: [], diag: [] }, M = { n: k, els: [], diag: [] };
  m.tri.forEach(function (t, it) {
    var q0 = matiere(p, it), D = matriceElastique(p.type, q0.E, q0.nu), rho = (q0.rho || 0) * 1e-12; // t/mm³ (N, mm, s)
    var ke = [], me = [], rg = [];
    for (i = 0; i < 12; i++) { ke.push(new Float64Array(12)); me.push(new Float64Array(12)); }
    t.forEach(function (a) { rg.push(rang[2 * a], rang[2 * a + 1]); });
    PG.forEach(function (q, g) {
      var z = enPointEF(m, t, FG[g]), w = q[2] * z.d * ep(p, z.x), B = [];
      for (i = 0; i < 6; i++) B.push([z.gx[i], 0, z.gy[i], axi ? z.N[i] / z.x : 0], [0, z.gy[i], z.gx[i], 0]);
      var DB = B.map(function (b) { return [0, 1, 2, 3].map(function (r) { return D[r][0] * b[0] + D[r][1] * b[1] + D[r][2] * b[2] + D[r][3] * b[3]; }); });
      for (i = 0; i < 12; i++) for (j = 0; j < 12; j++) ke[i][j] += w * (B[i][0] * DB[j][0] + B[i][1] * DB[j][1] + B[i][2] * DB[j][2] + B[i][3] * DB[j][3]);
      for (i = 0; i < 6; i++) for (j = 0; j < 6; j++) { var c = w * rho * z.N[i] * z.N[j]; me[2 * i][2 * j] += c; me[2 * i + 1][2 * j + 1] += c; }
    });
    K.els.push({ rg: rg, k: ke }); M.els.push({ rg: rg, k: me });
  });
  var F = factoriserProfil(K), s = 0;
  if (!F) { // pièce libre ou mal tenue
    var kd = 0, md = 0;
    K.els.forEach(function (e, z) { e.rg.forEach(function (a, q) { if (a >= 0) { kd += e.k[q][q]; md += M.els[z].k[q][q]; } }); });
    s = 1e-6 * kd / md;
    F = factoriserProfil(K, s, M);
    if (!F) return { ok: false, message: 'Le calcul des modes a échoué.' };
  }
  var Ks = s ? { n: k, els: K.els.concat(M.els.map(function (e) { return { rg: e.rg, k: e.k.map(function (l) { return l.map(function (v) { return v * s; }); }) }; })), diag: [] } : K;
  var v = sousEspace(F, Ks, M, nb, function (mu) { return mu > 0; });
  if (!v.length) return { ok: false, message: 'Pas de mode propre trouvé.' };
  // masse totale (t) et masses effectives : m_eff = (φᵀ M r)² / (φᵀ M φ), r = translation d'ensemble en x ou en y (degrés libres)
  var masseT = 0;
  M.els.forEach(function (e) { for (i = 0; i < 12; i += 2) for (j = 0; j < 12; j += 2) masseT += e.k[i][j]; });
  function effectives(x) {
    var gx = 0, gy = 0, mm = 0;
    M.els.forEach(function (e) {
      for (i = 0; i < 12; i++) {
        if (e.rg[i] < 0) continue;
        var mi = 0; for (j = 0; j < 12; j++) if (e.rg[j] >= 0) mi += e.k[i][j] * x[e.rg[j]];
        mm += mi * x[e.rg[i]];
        for (j = 0; j < 12; j++) if (e.rg[j] >= 0) { if (j % 2 === 0) gx += e.k[i][j] * x[e.rg[i]]; else gy += e.k[i][j] * x[e.rg[i]]; }
      }
    });
    return mm > 0 ? { mx: gx * gx / mm, my: gy * gy / mm } : { mx: 0, my: 0 };
  }
  return { ok: true, decalage: s, masse: masseT * 1000, modes: v.map(function (q) {
    var eff = effectives(q.x), w2 = 1 / q.mu - s, rigide = !!s && w2 < 1e-3 * s, u = new Float64Array(2 * n), a = 0, g = 0;
    for (i = 0; i < 2 * n; i++) { u[i] = rang[i] >= 0 ? q.x[rang[i]] : 0; if (Math.abs(u[i]) > Math.abs(g)) g = u[i]; }
    for (i = 0; i < n; i++) a = Math.max(a, Math.hypot(u[2 * i], u[2 * i + 1]));
    // signe fixé : la plus grande composante est positive (formes reproductibles)
    for (i = 0; i < 2 * n; i++) u[i] = a ? u[i] / a * (g < 0 ? -1 : 1) : 0;
    return { w2: rigide ? 0 : w2, f: rigide ? 0 : Math.sqrt(Math.max(0, w2)) / (2 * Math.PI), rigide: rigide, u: u, mx: eff.mx * 1000, my: eff.my * 1000 };
  }) };
}
