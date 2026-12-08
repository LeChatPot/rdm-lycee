/* =====================================================================
   Éléments finis – flexion des plaques minces (Kirchhoff) : triangles
   DKT (« discrete Kirchhoff triangle », J.-L. Batoz, 1980), 3 inconnues
   par nœud : flèche w et pentes βx = ∂w/∂x, βy = ∂w/∂y.
   Chaque triangle à 6 nœuds du maillage est coupé en 4 triangles DKT.
   Unités : mm, N, MPa. Moments par unité de largeur en N·mm/mm (= N),
   signe de RDM 7 : M = −D (courbures) ; sous une charge vers le bas,
   le moment est négatif au milieu d'une plaque appuyée. Sans DOM.
   ===================================================================== */
import { renumeroter, matriceProfil } from './solveur.js';
import { ordonner, factoriserProfil, sousEspace } from '../ossature/valeurs_propres.js';

/** Les 4 triangles DKT d'un triangle à 6 nœuds (sommets 0, 1, 2 ; milieux 3 = 01, 4 = 12, 5 = 20). */
export function sousTriangles(tri) { var l = []; tri.forEach(function (t) { l.push([t[0], t[3], t[5]], [t[3], t[1], t[4]], [t[5], t[4], t[2]], [t[3], t[4], t[5]]); }); return l; }
/** Pentes aux 6 points du triangle (3 sommets, milieux des côtés 01, 12, 20) en fonction des 9 inconnues : matrice 12 × 9.
 *  Au milieu d'un côté, la flèche est cubique le long du côté et la pente normale linéaire (hypothèses de Kirchhoff discrètes). */
function pentes(P) {
  var T = [], i;
  for (i = 0; i < 12; i++) T.push(new Float64Array(9));
  for (i = 0; i < 3; i++) { T[2 * i][3 * i + 1] = 1; T[2 * i + 1][3 * i + 2] = 1; }
  [[0, 1], [1, 2], [2, 0]].forEach(function (c, k) {
    var a = c[0], b = c[1], dx = P[b].x - P[a].x, dy = P[b].y - P[a].y, l = Math.hypot(dx, dy), s = [dx / l, dy / l], n = [s[1], -s[0]], r = 2 * (3 + k);
    // β = 3/(2l) (wb − wa) s + (nnᵀ/2 − ssᵀ/4)(βa + βb)
    for (var u = 0; u < 2; u++) {
      T[r + u][3 * a] -= 1.5 / l * s[u]; T[r + u][3 * b] += 1.5 / l * s[u];
      for (var v = 0; v < 2; v++) { var M = n[u] * n[v] / 2 - s[u] * s[v] / 4; T[r + u][3 * a + 1 + v] += M; T[r + u][3 * b + 1 + v] += M; }
    }
  });
  return T;
}
/** Courbures [κxx, κyy, 2κxy] en (r, s) (coordonnées du triangle) : matrice 3 × 9. */
function courbures(P, T, r, s) {
  // fonctions de forme du triangle à 6 nœuds : sommets t, r, s ; milieux 4rt (côté 01), 4rs (côté 12), 4st (côté 20)
  var t = 1 - r - s, dr = [1 - 4 * t, 4 * r - 1, 0, 4 * (t - r), 4 * s, -4 * s], ds = [1 - 4 * t, 0, 4 * s - 1, -4 * r, 4 * r, 4 * (t - s)];
  var xr = P[1].x - P[0].x, xs = P[2].x - P[0].x, yr = P[1].y - P[0].y, ys = P[2].y - P[0].y, d = xr * ys - xs * yr, gx = [], gy = [], i, j;
  for (i = 0; i < 6; i++) { gx.push((dr[i] * ys - ds[i] * yr) / d); gy.push((ds[i] * xr - dr[i] * xs) / d); }
  var B = [new Float64Array(9), new Float64Array(9), new Float64Array(9)];
  for (i = 0; i < 6; i++) for (j = 0; j < 9; j++) { var bx = T[2 * i][j], by = T[2 * i + 1][j]; B[0][j] += gx[i] * bx; B[1][j] += gy[i] * by; B[2][j] += gy[i] * bx + gx[i] * by; }
  return { B: B, aire: d / 2 };
}
var PT3 = [[1 / 6, 1 / 6], [2 / 3, 1 / 6], [1 / 6, 2 / 3]];
/** Matrice de rigidité d'un triangle DKT (9 × 9) : intégration exacte (courbures linéaires). */
export function rigiditeDKT(P, Db) {
  var T = pentes(P), K = [], i, j;
  for (i = 0; i < 9; i++) K.push(new Float64Array(9));
  PT3.forEach(function (q) {
    var c = courbures(P, T, q[0], q[1]), w = c.aire / 3, DB = [0, 1, 2].map(function (a) { var l = new Float64Array(9); for (j = 0; j < 9; j++) l[j] = Db[a][0] * c.B[0][j] + Db[a][1] * c.B[1][j] + Db[a][2] * c.B[2][j]; return l; });
    for (i = 0; i < 9; i++) for (j = 0; j < 9; j++) K[i][j] += w * (c.B[0][i] * DB[0][j] + c.B[1][i] * DB[1][j] + c.B[2][i] * DB[2][j]);
  });
  return K;
}
export function rigiditePlaque(E, nu, t) { var D = E * t * t * t / (12 * (1 - nu * nu)); return { D: D, Db: [[D, D * nu, 0], [D * nu, D, 0], [0, 0, D * (1 - nu) / 2]] }; }

/** Calcul. p : { maillage (triangles à 6 nœuds), E, nu, t, q (pression, MPa, positive vers +z), F (Float64Array 3n : forces Fz sur w),
 *  blocages [{ n, d (0 : w, 1 : βx, 2 : βy), v }] }. Retourne { ok, w, M [Mxx, Myy, Mxy] par nœud, reactions, F, D }. */
export function calculerFlexion(p) {
  var m = p.maillage, n = m.noeuds.length, N = m.noeuds, el = sousTriangles(m.tri), R = rigiditePlaque(p.E, p.nu, p.t), F = p.F ? Float64Array.from(p.F) : new Float64Array(3 * n), u = new Float64Array(3 * n), fixe = new Uint8Array(3 * n);
  var blocages = (p.blocages || []).filter(function (b) { var q = 3 * b.n + b.d; if (fixe[q]) return false; fixe[q] = 1; u[q] = b.v || 0; return true; });
  // pression : un tiers de la force de chaque triangle à chacun de ses sommets
  if (p.q) el.forEach(function (t) { var A = N[t[0]], B = N[t[1]], C = N[t[2]], a = ((B.x - A.x) * (C.y - A.y) - (C.x - A.x) * (B.y - A.y)) / 2; t.forEach(function (i) { F[3 * i] += p.q * a / 3; }); });
  var rang = renumeroter(n, el), inv = [], eq = new Int32Array(3 * n).fill(-1), k = 0;
  rang.forEach(function (r, i) { inv[r] = i; });
  inv.forEach(function (i) { for (var d = 0; d < 3; d++) if (!fixe[3 * i + d]) eq[3 * i + d] = k++; });
  var dl = el.map(function (t) { var l = []; t.forEach(function (i) { l.push(3 * i, 3 * i + 1, 3 * i + 2); }); return l; }), K = matriceProfil(k, dl.map(function (l) { return l.map(function (d) { return eq[d]; }); })), f = new Float64Array(k), Ke = [];
  el.forEach(function (t, it) {
    var ke = rigiditeDKT([N[t[0]], N[t[1]], N[t[2]]], R.Db), l = dl[it];
    Ke.push(ke);
    for (var i = 0; i < 9; i++) {
      var r = eq[l[i]];
      for (var j = 0; j <= i; j++) {
        var c = eq[l[j]];
        if (r >= 0 && c >= 0) K.ajouter(r, c, ke[i][j]);
        else if (r >= 0) f[r] -= ke[i][j] * u[l[j]];
        else if (c >= 0) f[c] -= ke[i][j] * u[l[i]];
      }
    }
  });
  for (var d = 0; d < 3 * n; d++) if (eq[d] >= 0) f[eq[d]] += F[d];
  if (K.factoriser() >= 0) return { ok: false, message: 'La plaque n\'est pas assez tenue : ajoute des appuis (au moins trois points qui ne sont pas alignés, ou un côté encastré).' };
  var x = K.resoudre(f);
  for (d = 0; d < 3 * n; d++) if (eq[d] >= 0) u[d] = x[eq[d]];
  // moments aux sommets de chaque triangle (courbures linéaires), puis moyenne par nœud ; réactions K u − F
  var som = [], Rn = new Float64Array(3 * n), i;
  for (i = 0; i < n; i++) som.push([0, 0, 0, 0]);
  el.forEach(function (t, it) {
    var P = [N[t[0]], N[t[1]], N[t[2]]], T = pentes(P), l = dl[it], ke = Ke[it];
    [[0, 0], [1, 0], [0, 1]].forEach(function (q, a) {
      var c = courbures(P, T, q[0], q[1]), kap = [0, 0, 0];
      for (var j = 0; j < 9; j++) { kap[0] += c.B[0][j] * u[l[j]]; kap[1] += c.B[1][j] * u[l[j]]; kap[2] += c.B[2][j] * u[l[j]]; }
      var z = som[t[a]];
      for (var r = 0; r < 3; r++) z[r] -= R.Db[r][0] * kap[0] + R.Db[r][1] * kap[1] + R.Db[r][2] * kap[2];
      z[3] += 1;
    });
    for (var a = 0; a < 9; a++) { var s = 0; for (var b = 0; b < 9; b++) s += ke[a][b] * u[l[b]]; Rn[l[a]] += s; }
  });
  for (d = 0; d < 3 * n; d++) Rn[d] -= F[d];
  var w = new Float64Array(n);
  for (i = 0; i < n; i++) w[i] = u[3 * i];
  return { ok: true, u: u, w: w, M: som.map(function (z) { return [z[0] / z[3], z[1] / z[3], z[2] / z[3]]; }), reactions: blocages.map(function (b) { return { n: b.n, d: b.d, R: Rn[3 * b.n + b.d] }; }), F: F, D: R.D, noeuds: n, triangles: el.length, inconnues: k };
}
/** Moments principaux et angle de M1 (rad) à partir de [Mxx, Myy, Mxy]. */
export function momentsPrincipaux(M) { var c = (M[0] + M[1]) / 2, r = Math.hypot((M[0] - M[1]) / 2, M[2]); return { M1: c + r, M2: c - r, angle: Math.atan2(2 * M[2], M[0] - M[1]) / 2 }; }

/** Modes propres de la plaque. p : { maillage, E, nu, t, rho (kg/m³), blocages [{ n, d }] }, nb modes.
 *  Masse de chaque triangle DKT concentrée en parts égales sur la flèche de ses 3 sommets (inertie de rotation
 *  négligée, comme la théorie de Kirchhoff). Plaque libre ou mal tenue : décalage spectral (K + s M), puis retiré ;
 *  les modes de corps rigide (fréquence nulle) sont signalés. Retourne { ok, modes [{ w2, f, rigide, w }] }. */
export function modesPlaque(p, nb) {
  var m = p.maillage, N = m.noeuds, n = N.length, el = sousTriangles(m.tri), R = rigiditePlaque(p.E, p.nu, p.t), fixe = new Uint8Array(3 * n), i, d;
  (p.blocages || []).forEach(function (b) { fixe[3 * b.n + b.d] = 1; });
  var vois = []; for (i = 0; i < n; i++) vois.push([]);
  el.forEach(function (t) { t.forEach(function (a) { t.forEach(function (b) { if (a !== b && vois[a].indexOf(b) < 0) vois[a].push(b); }); }); });
  var rang = new Int32Array(3 * n).fill(-1), k = 0;
  ordonner(n, vois).forEach(function (j) { for (d = 0; d < 3; d++) if (!fixe[3 * j + d]) rang[3 * j + d] = k++; });
  if (!k) return { ok: false, message: 'La plaque est bloquée partout : elle ne peut pas vibrer.' };
  var K = { n: k, els: [], diag: [] }, M = { n: k, els: [], diag: [] }, mw = new Float64Array(n), mt = (p.rho || 0) * 1e-12 * p.t; // t/mm² (N, mm, s)
  el.forEach(function (t) {
    var P = [N[t[0]], N[t[1]], N[t[2]]], rg = [];
    t.forEach(function (j) { rg.push(rang[3 * j], rang[3 * j + 1], rang[3 * j + 2]); });
    K.els.push({ rg: rg, k: rigiditeDKT(P, R.Db) });
    var A = ((P[1].x - P[0].x) * (P[2].y - P[0].y) - (P[2].x - P[0].x) * (P[1].y - P[0].y)) / 2;
    t.forEach(function (j) { mw[j] += mt * A / 3; });
  });
  for (i = 0; i < n; i++) if (rang[3 * i] >= 0 && mw[i] > 0) M.diag.push([rang[3 * i], mw[i]]);
  // les pentes n'ont pas de masse : leurs « modes » ont une fréquence infinie et ne sont jamais retenus
  var F = factoriserProfil(K), s = 0;
  if (!F) { // plaque libre ou mal tenue
    var kd = 0, md = 0;
    K.els.forEach(function (e) { e.rg.forEach(function (a, j) { if (a >= 0 && j % 3 === 0) kd += e.k[j][j]; }); });
    M.diag.forEach(function (q) { md += q[1]; });
    s = 1e-6 * kd / md;
    F = factoriserProfil(K, s, M);
    if (!F) return { ok: false, message: 'Le calcul des modes a échoué.' };
  }
  var Ks = s ? { n: k, els: K.els, diag: M.diag.map(function (q) { return [q[0], q[1] * s]; }) } : K;
  var v = sousEspace(F, Ks, M, nb, function (mu) { return mu > 0; });
  if (!v.length) return { ok: false, message: 'Pas de mode propre trouvé.' };
  // masse effective verticale (masses aux nœuds) : m_eff = (Σ mᵢ φᵢ)² / Σ mᵢ φᵢ²
  var masseT = 0; for (i = 0; i < n; i++) masseT += mw[i];
  return { ok: true, decalage: s, masse: masseT * 1000, modes: v.map(function (q) {
    var w2 = 1 / q.mu - s, rigide = !!s && w2 < 1e-3 * s, w = new Float64Array(n), a = 0, G = 0, mm = 0;
    M.diag.forEach(function (c) { G += c[1] * q.x[c[0]]; mm += c[1] * q.x[c[0]] * q.x[c[0]]; });
    for (i = 0; i < n; i++) { w[i] = rang[3 * i] >= 0 ? q.x[rang[3 * i]] : 0; if (Math.abs(w[i]) > Math.abs(a)) a = w[i]; }
    for (i = 0; i < n; i++) w[i] = a ? w[i] / a : 0;
    return { w2: rigide ? 0 : w2, f: rigide ? 0 : Math.sqrt(Math.max(0, w2)) / (2 * Math.PI), rigide: rigide, w: w, mz: mm > 0 ? G * G / mm * 1000 : 0 };
  }) };
}
