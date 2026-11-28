/* =====================================================================
   Valeurs propres des ossatures (planes et spatiales) : matrices creuses
   symétriques stockées en profil (ordre de Cuthill-McKee inverse),
   factorisation LDLᵗ, itération sur sous-espace, Jacobi. Sans DOM.
   Une matrice = { n, els: [{ rg: rangs des ddl (−1 : bloqué), k }], diag }.
   ===================================================================== */
/* ---------------- matrice creuse symétrique, profil ---------------- */
/** Ordre de Cuthill-McKee inverse. */
export function ordonner(n, voisins) {
  var vu = new Uint8Array(n), ordre = [], deg = voisins.map(function (v) { return v.length; });
  var departs = Array.from({ length: n }, function (q, i) { return i; }).sort(function (a, b) { return deg[a] - deg[b]; });
  departs.forEach(function (d) {
    if (vu[d]) return;
    var file = [d]; vu[d] = 1;
    for (var k = 0; k < file.length; k++) { var x = file[k]; ordre.push(x); voisins[x].filter(function (y) { return !vu[y]; }).sort(function (a, b) { return deg[a] - deg[b]; }).forEach(function (y) { vu[y] = 1; file.push(y); }); }
  });
  return ordre.reverse();
}
export function produit(M, x) {
  var y = new Float64Array(M.n);
  M.els.forEach(function (e) { var t = e.rg.length; for (var i = 0; i < t; i++) { var a = e.rg[i]; if (a < 0) continue; var s = 0; for (var j = 0; j < t; j++) if (e.rg[j] >= 0) s += e.k[i][j] * x[e.rg[j]]; y[a] += s; } });
  M.diag.forEach(function (q) { y[q[0]] += q[1] * x[q[0]]; });
  return y;
}
/** Factorisation LDLᵗ en profil de K + s·M. Retourne null si la matrice n'est pas définie positive. */
export function factoriserProfil(K, s, M) {
  var n = K.n, prem = new Int32Array(n), i, j;
  for (i = 0; i < n; i++) prem[i] = i;
  [K, M].forEach(function (Q) { if (Q) Q.els.forEach(function (e) { e.rg.forEach(function (a) { if (a >= 0) e.rg.forEach(function (b) { if (b >= 0 && b < a && b < prem[a]) prem[a] = b; }); }); }); });
  var L = [];
  for (i = 0; i < n; i++) L.push(new Float64Array(i - prem[i] + 1));
  function ajouter(Q, f) {
    Q.els.forEach(function (e) { var t = e.rg.length; for (var a = 0; a < t; a++) for (var b = 0; b < t; b++) { var x = e.rg[a], y = e.rg[b]; if (x >= 0 && y >= 0 && y <= x) L[x][y - prem[x]] += f * e.k[a][b]; } });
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
export function resoudreProfil(F, b) {
  var x = Float64Array.from(b), i, k;
  for (i = 0; i < F.n; i++) { var l = F.L[i], p = F.prem[i], s = x[i]; for (k = p; k < i; k++) s -= l[k - p] * x[k]; x[i] = s; }
  for (i = 0; i < F.n; i++) x[i] /= F.D[i];
  for (i = F.n - 1; i >= 0; i--) { var l2 = F.L[i], p2 = F.prem[i], v = x[i]; for (k = p2; k < i; k++) x[k] -= l2[k - p2] * v; }
  return x;
}

/* ---------------- valeurs propres ---------------- */
/** Jacobi : valeurs et vecteurs propres d'une petite matrice symétrique. */
export function jacobi(A) {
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
export function sousEspace(F, K, B, nb, retenir) {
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
