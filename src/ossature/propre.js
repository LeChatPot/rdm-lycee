/* =====================================================================
   Ossatures planes – flambement eulérien (linéaire) et modes propres.
   Chaque poutre est découpée en petits éléments de Bernoulli (flèche
   cubique, allongement linéaire) ; matrices de masse consistantes ;
   valeurs propres par itération sur sous-espace. Sans DOM. Unités SI.
   ---------------------------------------------------------------------
   Flambement : K·φ = λ·(−Kσ)·φ, Kσ = raideur géométrique ∫ N·w'² (petites
   rotations, dans le plan). λ multiplie les charges appliquées.
   Modes propres : K·φ = ω²·M·φ ; f = ω / 2π.
   Conventions et modèle : voir calcul.js.
   ===================================================================== */
import { valeurPoutre } from './calcul.js';

const GAUSS = [[0.5 - 0.4305681557970263, 0.17392742256872692], [0.5 - 0.16999052179242813, 0.32607257743127305], [0.5 + 0.16999052179242813, 0.32607257743127305], [0.5 + 0.4305681557970263, 0.17392742256872692]];

/* ---------------- découpage ---------------- */
/** Nombre d'éléments par poutre : assez pour 0,1 %, sans ralentir les grandes ossatures. */
export function finesseOssature(nbPoutres) { return nbPoutres <= 12 ? 16 : (nbPoutres <= 40 ? 8 : 4); }
/** Réseau d'éléments. o : { n, barres } ; barres : les poutres articulées aux deux bouts restent des barres droites. */
function reseau(m, res, o) {
  var nd = 3 * m.noeuds.length, els = [], poutres = [];
  function ddl() { nd += 1; return nd - 1; }
  m.poutres.forEach(function (p, ip) {
    var A = m.noeuds[p.a], B = m.noeuds[p.b], L = Math.hypot(B.x - A.x, B.y - A.y), c = (B.x - A.x) / L, s = (B.y - A.y) / L;
    var barre = o.barres && p.rotA && p.rotB, xs = [0, L], k;
    if (!barre) {
      for (k = 1; k < o.n; k++) xs.push(L * k / o.n);
      if (res) res.poutres[ip].morceaux.forEach(function (q) { xs.push(q.x1); });
      xs = xs.sort(function (a, b) { return a - b; }).filter(function (x, i, t) { return i === 0 || x - t[i - 1] > 1e-6 * L; });
      xs[xs.length - 1] = L;
    }
    var g = [3 * p.a, 3 * p.a + 1, barre ? -1 : (p.rotA ? ddl() : 3 * p.a + 2)], fin = [3 * p.b, 3 * p.b + 1, barre ? -1 : (p.rotB ? ddl() : 3 * p.b + 2)], l = [];
    for (k = 0; k + 1 < xs.length; k++) {
      var d = k + 2 === xs.length ? fin : [ddl(), ddl(), ddl()];
      var el = { p: ip, x1: xs[k], L: xs[k + 1] - xs[k], c: c, s: s, idx: g.concat(d), na: k === 0 ? p.a : -1, nb: k + 2 === xs.length ? p.b : -1, barre: barre };
      els.push(el); l.push(el); g = d;
    }
    poutres.push(l);
  });
  return { nd: nd, els: els, poutres: poutres };
}
/** Fonctions de forme : u (linéaire) et w (cubique, ou linéaire pour une barre), et w'. */
function formes(el, t) {
  var L = el.L;
  if (el.barre) return { u: [1 - t, 0, 0, t, 0, 0], w: [0, 1 - t, 0, 0, t, 0], dw: [0, -1 / L, 0, 0, 1 / L, 0] };
  return { u: [1 - t, 0, 0, t, 0, 0], w: [0, 1 - 3 * t * t + 2 * t * t * t, L * (t - 2 * t * t + t * t * t), 0, 3 * t * t - 2 * t * t * t, L * (t * t * t - t * t)],
    dw: [0, (-6 * t + 6 * t * t) / L, 1 - 4 * t + 3 * t * t, 0, (6 * t - 6 * t * t) / L, 3 * t * t - 2 * t] };
}
function vide6() { return [0, 1, 2, 3, 4, 5].map(function () { return [0, 0, 0, 0, 0, 0]; }); }
function raideurEl(el, p) {
  var L = el.L, k = vide6(), a = p.E * p.A / L, d = p.E * p.I;
  k[0][0] = k[3][3] = a; k[0][3] = k[3][0] = -a;
  if (el.barre) return k;
  var k1 = 12 * d / (L * L * L), k2 = 6 * d / (L * L), k3 = 4 * d / L, k4 = 2 * d / L;
  [[1, 1, k1], [1, 2, k2], [1, 4, -k1], [1, 5, k2], [2, 2, k3], [2, 4, -k2], [2, 5, k4], [4, 4, k1], [4, 5, -k2], [5, 5, k3]].forEach(function (q) { k[q[0]][q[1]] = k[q[1]][q[0]] = q[2]; });
  return k;
}
/** Raideur géométrique (N > 0 : traction) et masse, intégrées numériquement. */
function integrer(el, f, champs) {
  var k = vide6();
  GAUSS.forEach(function (g) {
    var s = formes(el, g[0]), v = f(el.x1 + g[0] * el.L) * g[1] * el.L;
    champs.forEach(function (q) { for (var i = 0; i < 6; i++) if (s[q][i]) for (var j = 0; j < 6; j++) k[i][j] += v * s[q][i] * s[q][j]; });
  });
  return k;
}
/** Passe une matrice d'élément en repère global (et dans le repère des appuis inclinés). */
function enGlobal(el, k, angle) {
  var T = vide6();
  [el.na, el.nb].forEach(function (no, b) {
    var al = no >= 0 && angle[no] ? angle[no] : 0, c = el.c * Math.cos(al) + el.s * Math.sin(al), s = el.s * Math.cos(al) - el.c * Math.sin(al), o = 3 * b;
    T[o][o] = c; T[o][o + 1] = s; T[o + 1][o] = -s; T[o + 1][o + 1] = c; T[o + 2][o + 2] = 1;
  });
  var r = vide6();
  for (var i = 0; i < 6; i++) for (var j = 0; j < 6; j++) { var v = 0; for (var a = 0; a < 6; a++) if (T[a][i]) for (var b = 0; b < 6; b++) if (k[a][b]) v += T[a][i] * k[a][b] * T[b][j]; r[i][j] = v; }
  return r;
}

/* ---------------- matrice creuse symétrique, profil ---------------- */
/** Ordre de Cuthill-McKee inverse. */
function ordonner(n, voisins) {
  var vu = new Uint8Array(n), ordre = [], deg = voisins.map(function (v) { return v.length; });
  var departs = Array.from({ length: n }, function (q, i) { return i; }).sort(function (a, b) { return deg[a] - deg[b]; });
  departs.forEach(function (d) {
    if (vu[d]) return;
    var file = [d]; vu[d] = 1;
    for (var k = 0; k < file.length; k++) { var x = file[k]; ordre.push(x); voisins[x].filter(function (y) { return !vu[y]; }).sort(function (a, b) { return deg[a] - deg[b]; }).forEach(function (y) { vu[y] = 1; file.push(y); }); }
  });
  return ordre.reverse();
}
/** Assemble les ddl libres : retourne { n, libre (ddl → rang ou −1), lignes : [rangs, matrice] par élément }. */
function preparer(m, r, o) {
  var fixe = new Uint8Array(r.nd), tient = m.noeuds.map(function () { return false; }), utile = new Uint8Array(r.nd), angle = {}, ressorts = [];
  r.els.forEach(function (el) { el.idx.forEach(function (d) { if (d >= 0) utile[d] = 1; }); if (el.na >= 0 && el.idx[2] === 3 * el.na + 2) tient[el.na] = true; if (el.nb >= 0 && el.idx[5] === 3 * el.nb + 2) tient[el.nb] = true; });
  m.liaisons.forEach(function (l) {
    if (l.angle) angle[l.n] = l.angle;
    ['u', 'v', 't'].forEach(function (q, j) { var w = l[q], d = 3 * l.n + j; if (!w) return; if (w.k) { if (utile[d] || j === 2) { ressorts.push([d, w.k]); utile[d] = 1; } } else fixe[d] = 1; });
  });
  var rang = new Int32Array(r.nd).fill(-1), libres = [];
  for (var d = 0; d < r.nd; d++) if (utile[d] && !fixe[d]) libres.push(d);
  var n = libres.length, num = {};
  libres.forEach(function (q, i) { num[q] = i; });
  var ens = libres.map(function () { return new Set(); });
  r.els.forEach(function (el) { var l = el.idx.filter(function (q) { return num[q] !== undefined; }).map(function (q) { return num[q]; }); l.forEach(function (a) { l.forEach(function (b) { if (a !== b) ens[a].add(b); }); }); });
  ordonner(n, ens.map(function (e) { return Array.from(e); })).forEach(function (q, i) { rang[libres[q]] = i; });
  void o;
  return { n: n, rang: rang, angle: angle, ressorts: ressorts };
}
/** Somme de matrices d'éléments : listes pour le produit, profil pour la factorisation. */
function matrice(pr, r, parEl) {
  var M = { n: pr.n, els: [] };
  r.els.forEach(function (el) {
    var k = enGlobal(el, parEl(el), pr.angle), rg = el.idx.map(function (d) { return d < 0 ? -1 : pr.rang[d]; });
    M.els.push({ rg: rg, k: k });
  });
  M.diag = [];
  return M;
}
function produit(M, x) {
  var y = new Float64Array(M.n);
  M.els.forEach(function (e) { for (var i = 0; i < 6; i++) { var a = e.rg[i]; if (a < 0) continue; var s = 0; for (var j = 0; j < 6; j++) if (e.rg[j] >= 0) s += e.k[i][j] * x[e.rg[j]]; y[a] += s; } });
  M.diag.forEach(function (q) { y[q[0]] += q[1] * x[q[0]]; });
  return y;
}
/** Factorisation LDLᵗ en profil de K + s·M. Retourne null si la matrice n'est pas définie positive. */
function factoriserProfil(K, s, M) {
  var n = K.n, prem = new Int32Array(n), i, j;
  for (i = 0; i < n; i++) prem[i] = i;
  [K, M].forEach(function (Q) { if (Q) Q.els.forEach(function (e) { e.rg.forEach(function (a) { if (a >= 0) e.rg.forEach(function (b) { if (b >= 0 && b < a && b < prem[a]) prem[a] = b; }); }); }); });
  var L = [];
  for (i = 0; i < n; i++) L.push(new Float64Array(i - prem[i] + 1));
  function ajouter(Q, f) {
    Q.els.forEach(function (e) { for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) { var x = e.rg[a], y = e.rg[b]; if (x >= 0 && y >= 0 && y <= x) L[x][y - prem[x]] += f * e.k[a][b]; } });
    Q.diag.forEach(function (q) { L[q[0]][q[0] - prem[q[0]]] += f * q[1]; });
  }
  ajouter(K, 1); if (M && s) ajouter(M, s);
  var D = new Float64Array(n);
  for (i = 0; i < n; i++) {
    var li = L[i], pi = prem[i], d0 = Math.abs(li[i - pi]);
    for (j = pi; j < i; j++) {
      var lj = L[j], pj = prem[j], k0 = Math.max(pi, pj), t = li[j - pi];
      for (var k = k0; k < j; k++) t -= li[k - pi] * lj[k - pj];
      li[j - pi] = t;
    }
    var dd = li[i - pi];
    for (j = pi; j < i; j++) { var v = li[j - pi], w = v / D[j]; dd -= v * w; li[j - pi] = w; }
    if (!(dd > 1e-11 * d0)) return null;
    D[i] = dd;
  }
  return { n: n, L: L, prem: prem, D: D };
}
function resoudreProfil(F, b) {
  var x = Float64Array.from(b), i, k;
  for (i = 0; i < F.n; i++) { var l = F.L[i], p = F.prem[i], s = x[i]; for (k = p; k < i; k++) s -= l[k - p] * x[k]; x[i] = s; }
  for (i = 0; i < F.n; i++) x[i] /= F.D[i];
  for (i = F.n - 1; i >= 0; i--) { var l2 = F.L[i], p2 = F.prem[i], v = x[i]; for (k = p2; k < i; k++) x[k] -= l2[k - p2] * v; }
  return x;
}

/* ---------------- valeurs propres ---------------- */
/** Jacobi : valeurs et vecteurs propres d'une petite matrice symétrique. */
function jacobi(A) {
  var n = A.length, V = A.map(function (q, i) { return A.map(function (z, j) { return i === j ? 1 : 0; }); });
  for (var t = 0; t < 60; t++) {
    var h = 0, dg = 0, i, j, k;
    for (i = 0; i < n; i++) { dg += A[i][i] * A[i][i]; for (j = 0; j < i; j++) h += A[i][j] * A[i][j]; }
    if (h <= 1e-30 * (dg || 1)) break;
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      if (Math.abs(A[i][j]) < 1e-300) continue;
      var th = (A[j][j] - A[i][i]) / (2 * A[i][j]), tt = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(tt * tt + 1), s = tt * c;
      for (k = 0; k < n; k++) { var a = A[k][i], b = A[k][j]; A[k][i] = c * a - s * b; A[k][j] = s * a + c * b; }
      for (k = 0; k < n; k++) { a = A[i][k]; b = A[j][k]; A[i][k] = c * a - s * b; A[j][k] = s * a + c * b; }
      for (k = 0; k < n; k++) { a = V[k][i]; b = V[k][j]; V[k][i] = c * a - s * b; V[k][j] = s * a + c * b; }
    }
  }
  return { d: A.map(function (q, i) { return q[i]; }), V: V };
}
/** Plus grandes |μ| de B·x = μ·K·x (K factorisée). retenir(μ) : modes cherchés. Retourne [{ mu, x }]. */
function sousEspace(F, K, B, nb, retenir) {
  var n = F.n, p = Math.min(n, Math.max(2 * nb + 8, 16)), X = [], g = 1, i, j, k, prec = null, sortie = [];
  function alea() { g = (g * 16807) % 2147483647; return g / 2147483647 - 0.5; } // toujours le même départ
  for (i = 0; i < p; i++) { var v = new Float64Array(n); for (k = 0; k < n; k++) v[k] = alea(); X.push(v); }
  for (var it = 0; it < 120; it++) {
    var Y = X.map(function (x) { return resoudreProfil(F, produit(B, x)); });
    var KY = Y.map(function (y) { return produit(K, y); }), BY = Y.map(function (y) { return produit(B, y); });
    // échelle : chaque vecteur a une énergie 1
    var e = Y.map(function (y, q) { var s = 0; for (k = 0; k < n; k++) s += y[k] * KY[q][k]; return s; }), emax = Math.max.apply(null, e), bons = [];
    e.forEach(function (q, z) { if (q > 1e-28 * emax && q > 0) bons.push(z); });
    Y = bons.map(function (z) { var s = 1 / Math.sqrt(e[z]); return Y[z].map(function (q) { return q * s; }); });
    KY = bons.map(function (z) { var s = 1 / Math.sqrt(e[z]); return KY[z].map(function (q) { return q * s; }); });
    BY = bons.map(function (z) { var s = 1 / Math.sqrt(e[z]); return BY[z].map(function (q) { return q * s; }); });
    var m = Y.length;
    if (!m) return [];
    var pt = function (a, b) { var s = 0; for (var z = 0; z < n; z++) s += a[z] * b[z]; return s; }, Kr = [], Br = [];
    for (i = 0; i < m; i++) { Kr.push([]); Br.push([]); for (j = 0; j < m; j++) { Kr[i].push(j < i ? Kr[j][i] : pt(Y[i], KY[j])); Br[i].push(j < i ? Br[j][i] : pt(Y[i], BY[j])); } }
    // Kr = base orthonormée par Jacobi (directions presque dépendantes écartées)
    var jk = jacobi(Kr.map(function (l) { return l.slice(); })), kmax = Math.max.apply(null, jk.d), g2 = [];
    jk.d.forEach(function (d, z) { if (d > 1e-13 * kmax) g2.push([z, 1 / Math.sqrt(d)]); });
    var W = g2.map(function (q) { return jk.V.map(function (l) { return l[q[0]] * q[1]; }); }); // colonnes
    var R = W.map(function (a) { return W.map(function (b) { var s = 0; for (i = 0; i < m; i++) if (a[i]) for (j = 0; j < m; j++) s += a[i] * Br[i][j] * b[j]; return s; }); });
    var jr = jacobi(R), rg = jr.d.map(function (d, z) { return z; }).sort(function (a, b) { return Math.abs(jr.d[b]) - Math.abs(jr.d[a]); });
    X = rg.map(function (z) {
      var co = new Float64Array(m);
      W.forEach(function (w, q) { for (i = 0; i < m; i++) co[i] += w[i] * jr.V[q][z]; });
      var x = new Float64Array(n);
      for (i = 0; i < m; i++) if (co[i]) for (k = 0; k < n; k++) x[k] += co[i] * Y[i][k];
      return x;
    });
    sortie = rg.map(function (z, q) { return { mu: jr.d[z], x: X[q] }; });
    while (X.length < p) { var w2 = new Float64Array(n); for (k = 0; k < n; k++) w2[k] = alea() * 1e-3; X.push(w2); }
    var utiles = sortie.filter(function (q) { return retenir(q.mu, sortie[0].mu); }).slice(0, nb).map(function (q) { return q.mu; });
    if (prec && prec.length === utiles.length && utiles.length && utiles.every(function (q, z) { return Math.abs(q - prec[z]) <= 1e-9 * Math.abs(q); }) && it > 3) break;
    prec = utiles;
  }
  return sortie.filter(function (q) { return retenir(q.mu, sortie[0].mu); }).slice(0, nb);
}
/** Déformée d'un vecteur propre : par poutre, [x, u, v] en repère global, plus grand déplacement ramené à 1. */
function formeMode(m, r, pr, x) {
  function val(d) { return d < 0 ? 0 : (pr.rang[d] >= 0 ? x[pr.rang[d]] : 0); }
  var mx = 0, l = r.poutres.map(function (els) {
    var t = [];
    els.forEach(function (el, k) {
      var q = el.idx.map(val);
      [[el.na, 0], [el.nb, 3]].forEach(function (z) { var al = z[0] >= 0 && pr.angle[z[0]]; if (al) { var a = q[z[1]], b = q[z[1] + 1]; q[z[1]] = Math.cos(al) * a - Math.sin(al) * b; q[z[1] + 1] = Math.sin(al) * a + Math.cos(al) * b; } });
      var lo = [q[0] * el.c + q[1] * el.s, -q[0] * el.s + q[1] * el.c, q[2], q[3] * el.c + q[4] * el.s, -q[3] * el.s + q[4] * el.c, q[5]];
      for (var i = k ? 1 : 0; i <= 3; i++) {
        var f = formes(el, i / 3), u = 0, w = 0;
        for (var j = 0; j < 6; j++) { u += f.u[j] * lo[j]; w += f.w[j] * lo[j]; }
        var g = [el.x1 + el.L * i / 3, u * el.c - w * el.s, u * el.s + w * el.c];
        mx = Math.max(mx, Math.hypot(g[1], g[2])); t.push(g);
      }
    });
    return t;
  });
  // signe : le plus grand déplacement va vers la droite, ou vers le haut
  var s = 1, b = 0;
  l.forEach(function (t) { t.forEach(function (g) { var d = Math.hypot(g[1], g[2]); if (d > b + 1e-9 * mx) { b = d; var q = Math.abs(g[1]) > 1e-6 * d ? g[1] : g[2]; s = q < 0 ? -1 : 1; } }); });
  return l.map(function (t) { return t.map(function (g) { return [g[0], mx ? s * g[1] / mx : 0, mx ? s * g[2] / mx : 0]; }); });
}

/* ---------------- flambement ---------------- */
function flambementUn(m, res, n, nb) {
  var r = reseau(m, res, { n: n }), pr = preparer(m, r), K = matrice(pr, r, function (el) { return raideurEl(el, m.poutres[el.p]); });
  K.diag = pr.ressorts.filter(function (q) { return pr.rang[q[0]] >= 0; }).map(function (q) { return [pr.rang[q[0]], q[1]]; });
  var G = matrice(pr, r, function (el) { return integrer(el, function (x) { return -valeurPoutre(res, el.p, x, x > el.x1 + el.L / 2 ? 'g' : 'd').N; }, ['dw']); });
  var F = factoriserProfil(K);
  if (!F) return null;
  var v = sousEspace(F, K, G, nb, function (mu, ref) { return mu > 1e-9 * Math.abs(ref); });
  return { r: r, pr: pr, modes: v.map(function (q) { return { lambda: 1 / q.mu, x: q.x }; }), parts: m.poutres.map(function (p, i) { return v.length ? Math.max.apply(null, v.filter(function (q) { return v[0].mu / q.mu < 1.02; }).map(function (q) { return (q.part = q.part || parts(q.x))[i]; })) : 0; }) };
  // part de chaque poutre dans le travail des efforts normaux ; des poutres identiques flambent ensemble :
  // on regarde tous les modes à moins de 2 % du premier
  function parts(x) {
    var t = m.poutres.map(function () { return 0; }), s = 0;
    G.els.forEach(function (e, k) { var w = 0; for (var i = 0; i < 6; i++) if (e.rg[i] >= 0) for (var j = 0; j < 6; j++) if (e.rg[j] >= 0) w += x[e.rg[i]] * e.k[i][j] * x[e.rg[j]]; t[r.els[k].p] += w; s += w; });
    return t.map(function (w) { return w / s; });
  }
}
/** Flambement sous le chargement de res. Retourne { ok, message?, modes: [{ lambda, forme }], ecart, poutres: [longueurs de flambement] }. */
export function calculerFlambement(m, res, o) {
  o = o || {};
  var nb = o.nb || 3, N = res.extremes.map(function (e) { return Math.min(0, e.N.min); }), nmax = Math.max.apply(null, res.extremes.map(function (e) { return Math.max(Math.abs(e.N.max), Math.abs(e.N.min)); }));
  if (!(Math.min.apply(null, N) < -1e-9 * Math.max(nmax, 1e-9))) return { ok: false, message: 'Aucune poutre n\'est comprimée : il n\'y a pas de flambement sous ce chargement.' };
  var n = o.n || finesseOssature(m.poutres.length), a = flambementUn(m, res, n, nb);
  if (!a || !a.modes.length) return { ok: false, message: 'Pas de charge critique trouvée pour ce chargement.' };
  var b = o.n ? null : flambementUn(m, res, Math.max(2, Math.round(n / 2)), 1), l1 = a.modes[0].lambda;
  return {
    ok: true, n: n, ecart: b && b.modes.length ? Math.abs(b.modes[0].lambda / l1 - 1) : 0,
    modes: a.modes.map(function (q) { return { lambda: q.lambda, forme: formeMode(m, a.r, a.pr, q.x) }; }),
    poutres: m.poutres.map(function (p, i) {
      if (!(N[i] < -1e-6 * nmax)) return null;
      var Ncr = -N[i] * l1, Lk = Math.PI * Math.sqrt(p.E * p.I / Ncr), L = res.poutres[i].L;
      // la longueur de flambement n'a de sens que pour une poutre qui participe au mode
      if (a.parts[i] < 0.02) return { N: N[i], Ncr: null, Lk: null, rapport: null, elancement: null, part: a.parts[i] };
      return { N: N[i], Ncr: Ncr, Lk: Lk, rapport: Lk / L, elancement: Lk / Math.sqrt(p.I / p.A), part: a.parts[i] };
    })
  };
}

/* ---------------- modes propres ---------------- */
function modesUn(m, n, nb, barres) {
  var r = reseau(m, null, { n: n, barres: barres }), pr = preparer(m, r), K = matrice(pr, r, function (el) { return raideurEl(el, m.poutres[el.p]); });
  K.diag = pr.ressorts.filter(function (q) { return pr.rang[q[0]] >= 0; }).map(function (q) { return [pr.rang[q[0]], q[1]]; });
  var lin = m.poutres.map(function (p) { return (p.rho || 0) * p.A; }), M = null;
  (m.masses || []).forEach(function (q) { if (q.p !== undefined) lin[q.p] += q.m; });
  M = matrice(pr, r, function (el) { // avec l'inertie de rotation des sections, comme RDM 7
    var k = integrer(el, function () { return lin[el.p]; }, ['u', 'w']), p = m.poutres[el.p];
    if (el.barre) return k;
    var q = integrer(el, function () { return (p.rho || 0) * p.I; }, ['dw']);
    return k.map(function (l, i) { return l.map(function (v, j) { return v + q[i][j]; }); });
  });
  (m.masses || []).forEach(function (q) { if (q.n !== undefined) [0, 1].forEach(function (j) { var k = pr.rang[3 * q.n + j]; if (k >= 0) M.diag.push([k, q.M]); }); });
  if (!pr.n) return null;
  var F = factoriserProfil(K), s = 0;
  if (!F) { // ossature libre ou mécanisme : décalage spectral, puis on le retire
    var kd = 0, md = 0;
    K.els.forEach(function (e) { e.rg.forEach(function (a, i) { if (a >= 0 && i % 3 < 2) kd += e.k[i][i]; }); });
    M.els.forEach(function (e) { e.rg.forEach(function (a, i) { if (a >= 0 && i % 3 < 2) md += e.k[i][i]; }); });
    s = 1e-6 * kd / md;
    F = factoriserProfil(K, s, M);
    if (!F) return null;
  }
  var Ks = s ? { n: K.n, els: K.els.concat(M.els.map(function (e) { return { rg: e.rg, k: e.k.map(function (l) { return l.map(function (v) { return v * s; }); }) }; })), diag: K.diag.concat(M.diag.map(function (q) { return [q[0], q[1] * s]; })) } : K;
  var v = sousEspace(F, Ks, M, nb, function (mu) { return mu > 0; });
  return { r: r, pr: pr, modes: v.map(function (q) { var w2 = 1 / q.mu - s; return { w2: w2, rigide: !!s && w2 < 1e-3 * s + 1e-9, x: q.x }; }) };
}
/** Modes propres. o : { nb, barres (défaut vrai : barres articulées non découpées), n }.
 *  Retourne { ok, message?, modes: [{ f, rigide, forme }], ecart, masse }. */
export function calculerModes(m, o) {
  o = o || {};
  var nb = o.nb || 5, barres = o.barres !== false, masse = 0;
  m.poutres.forEach(function (p) { masse += (p.rho || 0) * p.A * Math.hypot(m.noeuds[p.b].x - m.noeuds[p.a].x, m.noeuds[p.b].y - m.noeuds[p.a].y); });
  (m.masses || []).forEach(function (q) { masse += q.n !== undefined ? q.M : q.m * Math.hypot(m.noeuds[m.poutres[q.p].b].x - m.noeuds[m.poutres[q.p].a].x, m.noeuds[m.poutres[q.p].b].y - m.noeuds[m.poutres[q.p].a].y); });
  if (!(masse > 0)) return { ok: false, message: 'Les poutres n\'ont pas de masse : donne une masse volumique ou ajoute des masses.' };
  var n = o.n || finesseOssature(m.poutres.length), a = modesUn(m, n, nb, barres);
  if (!a || !a.modes.length) return { ok: false, message: 'Pas de mode propre trouvé.' };
  var f = function (w2) { return Math.sqrt(Math.max(0, w2)) / (2 * Math.PI); }, b = o.n ? null : modesUn(m, Math.max(2, Math.round(n / 2)), nb, barres), k = a.modes.findIndex(function (q) { return !q.rigide; });
  return {
    ok: true, n: n, masse: masse, ecart: b && k >= 0 && b.modes[k] ? Math.abs(f(b.modes[k].w2) / f(a.modes[k].w2) - 1) : 0,
    modes: a.modes.map(function (q) { return { f: q.rigide ? 0 : f(q.w2), rigide: q.rigide, forme: formeMode(m, a.r, a.pr, q.x) }; })
  };
}
