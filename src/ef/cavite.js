/* =====================================================================
   Éléments finis, thermique – rayonnement entre les faces d'une cavité
   (trou de la pièce, lame d'air fermée), pièce plane.
   Les parois de la cavité sont découpées en facettes droites (les côtés
   du maillage). Chaque facette est grise et diffuse, d'émissivité ε, à
   la température T (uniforme sur la facette).
   - Facteurs de forme en 2D (pièce longue) : méthode des cordes croisées
     de Hottel, exacte entre deux segments qui se voient en entier :
       F12 = [(AD + BC) − (AC + BD)] / (2 L1).
     Si une autre facette cache une partie de la vue, F12 est intégré
     numériquement, F12 = (1/L1) ∫∫ cos θ1 cos θ2 / (2 r) ds1 ds2, en
     ne comptant que les couples de points qui se voient.
   - Radiosités (méthode des radiosités, Incropera et DeWitt, chap. 13) :
       Jᵢ = εᵢ σ Tᵢ⁴ + (1 − εᵢ) Σⱼ Fᵢⱼ Jⱼ, flux perdu qᵢ = Jᵢ − Σⱼ Fᵢⱼ Jⱼ.
   Sans DOM. Longueurs en mm, températures en kelvins, flux en W/m².
   ===================================================================== */
export const SIGMA_CAV = 5.67e-8;

function coupeFacette(a, b, c, d) {
  function o(p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); }
  var x = o(a, b, c), y = o(a, b, d), z = o(c, d, a), w = o(c, d, b), e = 1e-12 * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + Math.abs(d.x - c.x) + Math.abs(d.y - c.y) + 1) ** 2;
  return ((x > e && y < -e) || (x < -e && y > e)) && ((z > e && w < -e) || (z < -e && w > e));
}
/** Le segment p–q est-il libre (ne traverse aucune facette, sauf i et j) ? */
function vueLibre(f, p, q, i, j) {
  for (var k = 0; k < f.length; k++) { if (k === i || k === j) continue; if (coupeFacette(p, q, f[k].a, f[k].b)) return false; }
  return true;
}
/** Normale unitaire d'une facette, tournée vers la cavité (à gauche de a → b si sens = 1). */
function normaleFacette(s, sens) { var dx = s.b.x - s.a.x, dy = s.b.y - s.a.y, L = Math.hypot(dx, dy); return { x: -dy / L * sens, y: dx / L * sens }; }
var GAUSS_CAV = [[-0.8611363116, 0.3478548451], [-0.3399810436, 0.6521451549], [0.3399810436, 0.6521451549], [0.8611363116, 0.3478548451]];

/** Facteurs de forme F[i][j] entre facettes { a: {x, y}, b: {x, y} }. sens : 1 si la cavité est à gauche de a → b, −1 sinon.
 *  n : découpage de chaque facette pour l'intégration numérique des couples à moitié cachés. */
export function facteursForme(f, sens, n) {
  var N = f.length, F = [], i, j, L = f.map(function (s) { return Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y); }), nn = f.map(function (s) { return normaleFacette(s, sens); }), m = n || 4;
  for (i = 0; i < N; i++) F.push(new Float64Array(N));
  var pt = function (s, t) { return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; };
  for (i = 0; i < N; i++) for (j = i + 1; j < N; j++) {
    var A = f[i], B = f[j], ni = nn[i], nj = nn[j];
    // les deux facettes doivent être devant l'autre (au moins en partie)
    var devant = function (s, n2, q) { return (q.x - s.a.x) * n2.x + (q.y - s.a.y) * n2.y; };
    var di = Math.max(devant(A, ni, B.a), devant(A, ni, B.b)), dj = Math.max(devant(B, nj, A.a), devant(B, nj, A.b)), tol = 1e-9 * (L[i] + L[j]);
    if (!(di > tol && dj > tol)) continue;
    var v;
    var toutVu = devant(A, ni, B.a) >= -tol && devant(A, ni, B.b) >= -tol && devant(B, nj, A.a) >= -tol && devant(B, nj, A.b) >= -tol;
    // cordes : extrémités rapprochées d'un millionième vers le centre de la facette, pour ne pas toucher les voisines
    var r = function (s, t) { return pt(s, t); }, a1 = r(A, 1e-6), a2 = r(A, 1 - 1e-6), b1 = r(B, 1e-6), b2 = r(B, 1 - 1e-6);
    if (toutVu && vueLibre(f, a1, b1, i, j) && vueLibre(f, a1, b2, i, j) && vueLibre(f, a2, b1, i, j) && vueLibre(f, a2, b2, i, j)) {
      var d = function (p, q) { return Math.hypot(p.x - q.x, p.y - q.y); };
      v = Math.abs(d(A.a, B.a) + d(A.b, B.b) - d(A.a, B.b) - d(A.b, B.a)) / 2; // = L_i F_ij
    } else {
      v = 0;
      for (var p = 0; p < m; p++) for (var gi = 0; gi < 4; gi++) {
        var ti = (p + (GAUSS_CAV[gi][0] + 1) / 2) / m, P = pt(A, ti), wi = GAUSS_CAV[gi][1] / 2 / m * L[i];
        for (var q = 0; q < m; q++) for (var gj = 0; gj < 4; gj++) {
          var tj = (q + (GAUSS_CAV[gj][0] + 1) / 2) / m, Q = pt(B, tj), wj = GAUSS_CAV[gj][1] / 2 / m * L[j], dx = Q.x - P.x, dy = Q.y - P.y, rr = Math.hypot(dx, dy);
          var c1 = (dx * ni.x + dy * ni.y) / rr, c2 = -(dx * nj.x + dy * nj.y) / rr;
          if (c1 <= 0 || c2 <= 0 || !vueLibre(f, P, Q, i, j)) continue;
          v += wi * wj * c1 * c2 / (2 * rr);
        }
      }
    }
    F[i][j] = v / L[i]; F[j][i] = v / L[j];
  }
  return { F: F, L: L };
}
/** Radiosités : facettes avec ε et T (K), facteurs F. Retourne q (W/m², chaleur perdue par chaque facette). */
export function radiosites(eps, T, F) {
  var N = eps.length, M = [], b = new Float64Array(N), i, j, k;
  for (i = 0; i < N; i++) { var l = new Float64Array(N + 1); for (j = 0; j < N; j++) l[j] = (i === j ? 1 : 0) - (1 - eps[i]) * F[i][j]; l[N] = eps[i] * SIGMA_CAV * Math.pow(T[i], 4); M.push(l); }
  // élimination de Gauss avec pivot partiel
  for (k = 0; k < N; k++) {
    var pv = k; for (i = k + 1; i < N; i++) if (Math.abs(M[i][k]) > Math.abs(M[pv][k])) pv = i;
    var tmp = M[k]; M[k] = M[pv]; M[pv] = tmp;
    for (i = k + 1; i < N; i++) { var c = M[i][k] / M[k][k]; if (c) for (j = k; j <= N; j++) M[i][j] -= c * M[k][j]; }
  }
  var J = new Float64Array(N);
  for (i = N - 1; i >= 0; i--) { var s = M[i][N]; for (j = i + 1; j < N; j++) s -= M[i][j] * J[j]; J[i] = s / M[i][i]; }
  for (i = 0; i < N; i++) { var G = 0; for (j = 0; j < N; j++) G += F[i][j] * J[j]; b[i] = J[i] - G; }
  return b;
}
/** Matrice des échanges R : chaleur perdue q = R · (σ T⁴), pour des facettes d'émissivités eps et de facteurs F.
 *  R = (I − F) (I − (1 − ε) F)⁻¹ diag(ε). Si les F de chaque ligne font 1 (cavité fermée), chaque ligne de R a une somme nulle. */
export function matriceEchanges(eps, F) {
  var N = eps.length, M = [], i, j, k;
  for (i = 0; i < N; i++) { var l = new Float64Array(2 * N); for (j = 0; j < N; j++) l[j] = (i === j ? 1 : 0) - (1 - eps[i]) * F[i][j]; l[N + i] = eps[i]; M.push(l); }
  // Gauss-Jordan avec pivot partiel : à droite, (I − (1 − ε) F)⁻¹ diag(ε)
  for (k = 0; k < N; k++) {
    var pv = k; for (i = k + 1; i < N; i++) if (Math.abs(M[i][k]) > Math.abs(M[pv][k])) pv = i;
    var tmp = M[k]; M[k] = M[pv]; M[pv] = tmp;
    var d = M[k][k]; for (j = 0; j < 2 * N; j++) M[k][j] /= d;
    for (i = 0; i < N; i++) { if (i === k) continue; var c = M[i][k]; if (c) for (j = 0; j < 2 * N; j++) M[i][j] -= c * M[k][j]; }
  }
  var R = [];
  for (i = 0; i < N; i++) {
    var r = new Float64Array(N);
    for (j = 0; j < N; j++) { var s = M[i][N + j]; for (k = 0; k < N; k++) s -= F[i][k] * M[k][N + j]; r[j] = s; }
    R.push(r);
  }
  return R;
}
