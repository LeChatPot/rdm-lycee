/* =====================================================================
   Ossatures spatiales – méthode des déplacements, 6 ddl par nœud
   (u, v, w, θx, θy, θz). Sans dépendance ni DOM. Unités SI.
   ---------------------------------------------------------------------
   Conventions de RDM 7 – Ossatures (Y. Debard, IUT du Mans) :
     - repère global {O; x, y, z}, z vertical vers le haut ;
     - repère local : X de l'origine vers l'extrémité ; Y et Z axes
       principaux de la section. Par défaut, Z est horizontal et Y est
       dans le plan vertical qui contient la poutre (Y vers le haut) ;
       une poutre verticale a Y suivant −x. L'angle φ tourne (Y, Z)
       autour de X (Y vers Z), comme « Orienter une poutre » de RDM 7 ;
     - efforts = action de la partie droite sur la partie gauche :
       dN/dX + qX = 0, dTY/dX + qY = 0, dTZ/dX + qZ = 0,
       dMt/dX = 0, dMfY/dX − TZ = 0, dMfZ/dX + TY = 0 ;
       Mt = G·J·θx', MfY = E·Iy·θy', MfZ = E·Iz·θz' ;
     - contrainte normale : σ = N/A − Y·MfZ/Iz + Z·MfY/Iy.
   Modèle de Bernoulli, ou de Timoshenko si la poutre a des rigidités au
   cisaillement GAkY, GAkZ. Les charges en travée sont traitées
   exactement : la poutre est coupée aux points singuliers, et sur
   chaque morceau efforts et déplacements sont des polynômes.
   Une rotule libère les trois rotations au bout de la poutre (rotule
   sphérique) ; une poutre articulée aux deux bouts ne tient pas la
   torsion (barre de treillis).

   Modèle reçu :
   { noeuds:  [{ x, y, z }],
     poutres: [{ a, b, rotA, rotB, E, G, A, Iy, Iz, J, phi?, GAkY?, GAkZ?,
                 alpha?, rho?, vY?, vZ?, rond? }]
     liaisons:[{ n, u?, v?, w?, tx?, ty?, tz? }]  chacun { impose } ou { k }
     charges: [{ type, ... }]  voir chargeSpatiale
     g }
   ===================================================================== */

/* ---------------- polynômes : tableau de coefficients [c0, c1…] ---------------- */
function val3(p, x) { var s = 0; for (var i = p.length - 1; i >= 0; i--) s = s * x + p[i]; return s; }
function prim3(p, c) { return [c].concat(p.map(function (v, i) { return v / (i + 1); })); }
function plus3(p, q) { var r = []; for (var i = 0; i < Math.max(p.length, q.length); i++) r.push((p[i] || 0) + (q[i] || 0)); return r; }
function fois3(p, k) { return p.map(function (v) { return v * k; }); }
function racines3(p, L) {
  var a = p[2] || 0, b = p[1] || 0, c = p[0] || 0, r = [], m = Math.max(Math.abs(a) * L * L, Math.abs(b) * L, Math.abs(c));
  if (m === 0) return r;
  if (Math.abs(a) * L * L < 1e-12 * m) { if (Math.abs(b) * L > 1e-12 * m) r.push(-c / b); } else {
    var d = b * b - 4 * a * c;
    if (d >= 0) { var q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(d)) / 2; r.push(q / a); if (q) r.push(c / q); }
  }
  return r.filter(function (x) { return x > 1e-9 * L && x < L * (1 - 1e-9); });
}

/* ---------------- géométrie : repère local ---------------- */
function norme3(v) { var l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; }
function vect3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
/** Axes locaux [X, Y, Z] (vecteurs unitaires en repère global) d'une poutre de direction d, tournée de φ. */
export function axesLocaux(d, phi) {
  var X = norme3(d), Y0, Z0;
  if (Math.hypot(X[0], X[1]) < 1e-9) { Y0 = [-1, 0, 0]; Z0 = vect3(X, Y0); } // poutre verticale : Y suivant −x
  else { Z0 = norme3(vect3(X, [0, 0, 1])); Y0 = vect3(Z0, X); }           // Z horizontal, Y vers le haut
  var c = Math.cos(phi || 0), s = Math.sin(phi || 0);
  var Y = [0, 1, 2].map(function (i) { return c * Y0[i] + s * Z0[i]; }), Z = [0, 1, 2].map(function (i) { return -s * Y0[i] + c * Z0[i]; });
  return [X, Y, Z];
}
function versLocal(R, v) { return R.map(function (e) { return e[0] * v[0] + e[1] * v[1] + e[2] * v[2]; }); }
function versGlobal(R, v) { return [0, 1, 2].map(function (i) { return R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]; }); }

/* ---------------- morceau : efforts et déplacements à partir du bout gauche ---------------- */
/** e0 = [N, TY, TZ, Mt, MfY, MfZ] et d0 = [u, v, w, θx, θy, θz] au bout gauche ; q = { X, Y, Z } polynômes. */
function polyMorceau(m, e0, d0) {
  var N = plus3(fois3(prim3(m.q.X, 0), -1), [e0[0]]);
  var TY = plus3(fois3(prim3(m.q.Y, 0), -1), [e0[1]]);
  var TZ = plus3(fois3(prim3(m.q.Z, 0), -1), [e0[2]]);
  var Mt = [e0[3]];
  var MfY = plus3(prim3(TZ, 0), [e0[4]]);
  var MfZ = plus3(fois3(prim3(TY, 0), -1), [e0[5]]);
  var u = prim3(plus3(fois3(N, 1 / m.EA), [m.dilat]), d0[0]);
  var tx = m.GJ ? prim3(fois3(Mt, 1 / m.GJ), d0[3]) : [d0[3]];
  var ty = prim3(fois3(MfY, 1 / m.EIy), d0[4]);
  var tz = prim3(fois3(MfZ, 1 / m.EIz), d0[5]);
  var v = prim3(m.GAkY ? plus3(tz, fois3(TY, 1 / m.GAkY)) : tz, d0[1]);
  var w = prim3(m.GAkZ ? plus3(fois3(ty, -1), fois3(TZ, 1 / m.GAkZ)) : fois3(ty, -1), d0[2]);
  return { N: N, TY: TY, TZ: TZ, Mt: Mt, MfY: MfY, MfZ: MfZ, u: u, v: v, w: w, tx: tx, ty: ty, tz: tz };
}
var DEP3 = ['u', 'v', 'w', 'tx', 'ty', 'tz'], EFF3 = ['N', 'TY', 'TZ', 'Mt', 'MfY', 'MfZ'];
/** Efforts au bout gauche du morceau encastré à ses deux bouts et chargé. */
function encastre3(m) {
  var L = m.L, z = [0, 0, 0, 0, 0, 0], p = polyMorceau(m, z, z), dl = DEP3.map(function (k) { return val3(p[k], L); });
  var C = [0, 1, 2, 3, 4, 5].map(function (j) { var e = z.slice(); e[j] = 1; var q = polyMorceau(Object.assign({}, m, { q: { X: [0], Y: [0], Z: [0] }, dilat: 0 }), e, z); return DEP3.map(function (k) { return val3(q[k], L); }); });
  // C[j][i] : déplacement i au bout droit dû à l'effort unité j ; résoudre Σ_j C[j][i] e_j = −dl_i
  var n = m.GJ ? 6 : 5, idx = m.GJ ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 4, 5], A = idx.map(function (i) { return idx.map(function (j) { return C[j][i]; }); }), b = idx.map(function (i) { return -dl[i]; });
  var x = gauss3(A, b, n), e = z.slice();
  idx.forEach(function (j, k) { e[j] = x[k]; });
  return e;
}
function gauss3(A, b, n) {
  A = A.map(function (r) { return r.slice(); }); b = b.slice();
  for (var k = 0; k < n; k++) {
    var p = k; for (var i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > Math.abs(A[p][k])) p = i;
    var t = A[k]; A[k] = A[p]; A[p] = t; t = b[k]; b[k] = b[p]; b[p] = t;
    for (i = k + 1; i < n; i++) { var f = A[i][k] / A[k][k]; for (var j = k; j < n; j++) A[i][j] -= f * A[k][j]; b[i] -= f * b[k]; }
  }
  var x = new Array(n).fill(0);
  for (i = n - 1; i >= 0; i--) { var s = b[i]; for (j = i + 1; j < n; j++) s -= A[i][j] * x[j]; x[i] = s / A[i][i]; }
  return x;
}
/** Matrice de rigidité locale 12 × 12 (u v w θx θy θz à gauche, puis à droite). */
export function raideur3(m) {
  var L = m.L, K = []; for (var i = 0; i < 12; i++) K.push(new Array(12).fill(0));
  function met(a, b, v) { K[a][b] += v; }
  var a = m.EA / L; met(0, 0, a); met(6, 6, a); met(0, 6, -a); met(6, 0, -a);
  var t = m.GJ / L; met(3, 3, t); met(9, 9, t); met(3, 9, -t); met(9, 3, -t);
  function flexion(EI, GAk, iv, it, sg) { // sg = −1 pour le plan XZ (θ = −θy)
    var f = GAk ? 12 * EI / (GAk * L * L) : 0, d = EI / (1 + f), k1 = 12 * d / (L * L * L), k2 = 6 * d / (L * L), k3 = (4 + f) * d / L, k4 = (2 - f) * d / L;
    var dd = [iv, it, iv + 6, it + 6], s = [1, sg, 1, sg], k = [[k1, k2, -k1, k2], [k2, k3, -k2, k4], [-k1, -k2, k1, -k2], [k2, k4, -k2, k3]];
    for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) met(dd[r], dd[c], s[r] * s[c] * k[r][c]);
  }
  flexion(m.EIz, m.GAkY, 1, 5, 1);
  flexion(m.EIy, m.GAkZ, 2, 4, -1);
  return K;
}

/** Condensation statique des rotations libérées (repère local) : raideur et forces vues par les nœuds. */
function condenser(mo) {
  var k = mo.k, f0 = mo.f0, L = mo.lib;
  if (!L.length) return { k: k, f0: f0 };
  var c = [], r, j;
  for (var i = 0; i < 12; i++) if (L.indexOf(i) < 0) c.push(i);
  // X = k_rr⁻¹ [k_rc | f0_r]
  var Krr = L.map(function (a) { return L.map(function (b) { return k[a][b]; }); });
  var cols = c.map(function (q) { return gauss3(Krr, L.map(function (a) { return k[a][q]; }), L.length); }), xf = gauss3(Krr, L.map(function (a) { return f0[a]; }), L.length);
  var kc = k.map(function (l) { return l.slice(); }), fc = f0.slice();
  c.forEach(function (a) {
    c.forEach(function (b, jb) { var s = 0; for (r = 0; r < L.length; r++) s += k[a][L[r]] * cols[jb][r]; kc[a][b] -= s; });
    for (r = 0; r < L.length; r++) fc[a] -= k[a][L[r]] * xf[r];
  });
  L.forEach(function (a) { for (j = 0; j < 12; j++) { kc[a][j] = 0; kc[j][a] = 0; } fc[a] = 0; });
  return { k: kc, f0: fc };
}

/* ---------------- système symétrique : LDLᵗ, matrice pleine ---------------- */
function factoriser3(K, n) {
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
function resoudre3(K, n, b) {
  var x = Float64Array.from(b), i, k;
  for (i = 0; i < n; i++) for (k = 0; k < i; k++) x[i] -= K[i * n + k] * x[k];
  for (i = 0; i < n; i++) x[i] /= K[i * n + i];
  for (i = n - 1; i >= 0; i--) for (k = i + 1; k < n; k++) x[i] -= K[k * n + i] * x[k];
  return x;
}
function mouvement3(K, n, j) {
  var x = new Float64Array(n);
  x[j] = 1;
  for (var i = j - 1; i >= 0; i--) { var s = 0; for (var k = i + 1; k <= j; k++) s += K[k * n + i] * x[k]; x[i] = -s; }
  return x;
}

/* ---------------- charges ---------------- */
/** Range une charge. Types :
 *  force    { n, F: [Fx, Fy, Fz], M: [Mx, My, Mz] }      sur un nœud (repère global)
 *  travee   { p, d, F, M, repere }                       à la distance d de l'origine
 *  repartie { p, x1?, x2?, q1: [qx, qy, qz], q2?, repere : global | local }
 *  poids    {}                                           poids propre (ρ·g·A, suivant −z)
 *  temperature { p?, dT }                                toutes les poutres si p est absent
 *  coef : coefficient de la combinaison. */
function chargeSpatiale(m, P, noeud, c) {
  var k = c.coef === undefined ? 1 : c.coef, z3 = [0, 0, 0];
  function loc(p, v) { v = (v || z3).map(function (a) { return k * (a || 0); }); return c.repere === 'local' ? v : versLocal(p.R, v); }
  if (c.type === 'force') { noeud(c.n, (c.F || z3).map(function (a) { return k * (a || 0); }), (c.M || z3).map(function (a) { return k * (a || 0); })); return; }
  if (c.type === 'travee') {
    var p = P[c.p];
    if (!(c.d >= 0 && c.d <= p.L * (1 + 1e-9))) throw new Error('Charge en travée hors de la poutre ' + (c.p + 1) + '.');
    p.points.push({ x: Math.min(c.d, p.L), F: loc(p, c.F), M: loc(p, c.M) });
    return;
  }
  if (c.type === 'repartie') {
    var q = P[c.p], x1 = c.x1 === undefined ? 0 : c.x1, x2 = c.x2 === undefined ? q.L : c.x2;
    if (!(x1 >= 0 && x2 > x1 && x2 <= q.L * (1 + 1e-9))) throw new Error('Charge répartie hors de la poutre ' + (c.p + 1) + '.');
    q.repart.push({ x1: x1, x2: Math.min(x2, q.L), a: loc(q, c.q1), b: loc(q, c.q2 || c.q1) });
    return;
  }
  if (c.type === 'poids') {
    P.forEach(function (r) { var w = versLocal(r.R, [0, 0, -k * (r.rho || 0) * m.g * r.A]); r.repart.push({ x1: 0, x2: r.L, a: w, b: w }); });
    return;
  }
  if (c.type === 'temperature') { P.forEach(function (r, i) { if (c.p === undefined || c.p === i) r.dT += k * c.dT; }); return; }
  throw new Error('Charge inconnue : ' + c.type);
}

/** Calcul complet. Retourne { ok, message, ... } ; si l'ossature peut bouger : { ok: false, mecanisme: [{u, v, w}] }. */
export function calculerSpatiale(m) {
  var nb = m.noeuds.length, D = 6;
  var P = m.poutres.map(function (p) {
    var A = m.noeuds[p.a], B = m.noeuds[p.b], d = [B.x - A.x, B.y - A.y, (B.z || 0) - (A.z || 0)], L = Math.hypot(d[0], d[1], d[2]);
    return Object.assign({}, p, { L: L, R: L > 0 ? axesLocaux(d, p.phi) : null, points: [], repart: [], dT: 0, barre: !!(p.rotA && p.rotB) });
  });
  if (P.some(function (p) { return !(p.L > 0); })) return { ok: false, message: 'Une poutre a une longueur nulle.' };
  var Fn = m.noeuds.map(function () { return [0, 0, 0, 0, 0, 0]; });
  (m.charges || []).forEach(function (c) { chargeSpatiale(m, P, function (n, F, M) { for (var j = 0; j < 3; j++) { Fn[n][j] += F[j]; Fn[n][j + 3] += M[j]; } }, c); });

  // un nœud tient les rotations si une poutre y est attachée sans rotule, ou s'il a un ressort en rotation
  var tient = m.noeuds.map(function () { return false; });
  P.forEach(function (p) { if (!p.rotA) tient[p.a] = true; if (!p.rotB) tient[p.b] = true; });
  m.liaisons.forEach(function (l) { ['tx', 'ty', 'tz'].forEach(function (q) { if (l[q] && l[q].k) tient[l.n] = true; }); });
  var n = D * nb;
  function ddl() { n += 1; return n - 1; }
  function bout(no) { return [0, 1, 2, 3, 4, 5].map(function (j) { return D * no + j; }); }
  var pieces = [];
  P.forEach(function (p, ip) {
    var xs = [0, p.L];
    p.points.forEach(function (q) { xs.push(q.x); });
    p.repart.forEach(function (q) { xs.push(q.x1, q.x2); });
    xs = xs.sort(function (a, b) { return a - b; }).filter(function (x, i, t) { return i === 0 || x - t[i - 1] > 1e-9 * p.L; });
    xs[xs.length - 1] = p.L;
    var g = bout(p.a), fin = bout(p.b);
    p.morceaux = []; p.force = [];
    for (var i = 0; i + 1 < xs.length; i++) {
      var d = i + 2 === xs.length ? fin : [ddl(), ddl(), ddl(), ddl(), ddl(), ddl()], x1 = xs[i], x2 = xs[i + 1], L = x2 - x1, q = { X: [0, 0], Y: [0, 0], Z: [0, 0] };
      p.repart.forEach(function (r) {
        if (r.x1 > x1 + 1e-9 * p.L || r.x2 < x2 - 1e-9 * p.L) return;
        var h = r.x2 - r.x1;
        ['X', 'Y', 'Z'].forEach(function (k, j) { var at = function (x) { return r.a[j] + (r.b[j] - r.a[j]) * (x - r.x1) / h; }; q[k][0] += at(x1); q[k][1] += (at(x2) - at(x1)) / L; });
      });
      var mo = { p: ip, x1: x1, x2: x2, L: L, g: g, d: d, q: q, EA: p.E * p.A, EIy: p.E * p.Iy, EIz: p.E * p.Iz, GJ: p.G * p.J, GAkY: p.GAkY || 0, GAkZ: p.GAkZ || 0, dilat: (p.alpha || 0) * p.dT };
      // rotations libérées en repère local : rotule sphérique ; une barre garde la torsion à un bout
      mo.lib = (i === 0 && p.rotA ? [3, 4, 5] : []).concat(i + 2 === xs.length && p.rotB ? (p.barre ? [10, 11] : [9, 10, 11]) : []);
      p.morceaux.push(mo); pieces.push(mo);
      g = d;
    }
    p.points.forEach(function (q) {
      var mo = p.morceaux.find(function (w) { return Math.abs(w.x1 - q.x) <= 1e-9 * p.L; });
      p.force.push({ d: mo ? mo.g : fin, f: q.F.concat(q.M) });
    });
  });

  // assemblage en repère global
  var K = new Float64Array(n * n), F = new Float64Array(n);
  function tourne6(R, v) { return versGlobal(R, v.slice(0, 3)).concat(versGlobal(R, v.slice(3, 6))); }
  pieces.forEach(function (mo) {
    var p = P[mo.p], R = p.R, i, j, a, b;
    mo.enc = encastre3(mo);
    var pl = polyMorceau(mo, mo.enc, [0, 0, 0, 0, 0, 0]);
    mo.f0 = mo.enc.map(function (v) { return -v; }).concat(EFF3.map(function (q) { return val3(pl[q], mo.L); })); // forces des nœuds sur le morceau encastré
    mo.k = raideur3(mo);
    var c = condenser(mo), k = c.k, idx = mo.g.concat(mo.d);
    // kg = Tᵗ k T, T = diag(R, R, R, R)
    var kt = []; // k T
    for (i = 0; i < 12; i++) { kt.push(new Array(12).fill(0)); for (j = 0; j < 12; j++) { var bj = j - j % 3, s = 0; for (a = 0; a < 3; a++) s += k[i][bj + a] * R[a][j % 3]; kt[i][j] = s; } }
    for (i = 0; i < 12; i++) { var bi = i - i % 3; for (j = 0; j < 12; j++) { s = 0; for (b = 0; b < 3; b++) s += R[b][i % 3] * kt[bi + b][j]; K[idx[i] * n + idx[j]] += s; } }
    var fg = tourne6(R, c.f0.slice(0, 6)), fd = tourne6(R, c.f0.slice(6));
    for (i = 0; i < 6; i++) { F[mo.g[i]] -= fg[i]; F[mo.d[i]] -= fd[i]; }
  });
  P.forEach(function (p) { p.force.forEach(function (w) { var f = tourne6(p.R, w.f); for (var i = 0; i < 6; i++) F[w.d[i]] += f[i]; }); });
  Fn.forEach(function (f, i) { for (var j = 0; j < 6; j++) F[D * i + j] += f[j]; });
  for (var i = 0; i < nb; i++) if (!tient[i] && Fn[i].slice(3).some(function (v) { return Math.abs(v) > 0; })) return { ok: false, message: 'Le couple au nœud ' + (i + 1) + ' ne peut pas être repris : toutes les poutres y sont articulées.' };

  // liaisons et ddl sans raideur
  var fixe = new Array(n).fill(false), impose = new Float64Array(n), isoles = [];
  for (i = 0; i < nb; i++) {
    if (!P.some(function (p) { return p.a === i || p.b === i; })) { isoles.push(i); for (var j = 0; j < 3; j++) fixe[D * i + j] = true; }
    if (!tient[i]) for (j = 3; j < 6; j++) fixe[D * i + j] = true;
  }
  var K0 = K.slice(), F0 = F.slice();
  m.liaisons.forEach(function (l) {
    DEP3.forEach(function (q, j) {
      var w = l[q], d = D * l.n + j;
      if (!w || (j > 2 && !tient[l.n])) return;
      if (w.k) K[d * n + d] += w.k; else { fixe[d] = true; impose[d] = w.impose || 0; }
    });
  });
  var libres = [];
  for (i = 0; i < n; i++) if (!fixe[i]) libres.push(i);
  var N = libres.length, Kr = new Float64Array(N * N), Fr = new Float64Array(N);
  libres.forEach(function (a, i2) {
    var s = F[a];
    for (var j2 = 0; j2 < n; j2++) if (fixe[j2] && impose[j2]) s -= K[a * n + j2] * impose[j2];
    Fr[i2] = s;
    libres.forEach(function (b, j3) { Kr[i2 * N + j3] = K[a * n + b]; });
  });
  function vers(x) { var U = Float64Array.from(impose); libres.forEach(function (a, i2) { U[a] = x[i2]; }); return U; }
  var nul = N ? factoriser3(Kr, N) : -1;
  if (nul >= 0) {
    var ox = vers(mouvement3(Kr, N, nul)), mm = 0;
    for (i = 0; i < nb; i++) for (j = 0; j < 3; j++) mm = Math.max(mm, Math.abs(ox[D * i + j]));
    return { ok: false, message: messageMecanisme3(ox, nb), mecanisme: m.noeuds.map(function (q, i2) { return { u: mm ? ox[D * i2] / mm : 0, v: mm ? ox[D * i2 + 1] / mm : 0, w: mm ? ox[D * i2 + 2] / mm : 0 }; }) };
  }
  var U = vers(N ? resoudre3(Kr, N, Fr) : new Float64Array(0));

  // réactions : K·U − F aux ddl des liaisons
  var lies = {}; m.liaisons.forEach(function (l) { lies[l.n] = true; });
  var reactions = Object.keys(lies).map(Number).sort(function (a, b) { return a - b; }).map(function (no) {
    var R = DEP3.map(function (q, j) {
      var d = D * no + j, r = 0;
      if (!m.liaisons.some(function (l) { return l.n === no && l[q]; }) || (j > 2 && !tient[no])) return 0;
      for (var c = 0; c < n; c++) r += K0[d * n + c] * U[c];
      return r - F0[d];
    });
    return { n: no, F: R.slice(0, 3), M: R.slice(3) };
  });

  // morceaux : efforts et déplacements en polynômes (repère local)
  pieces.forEach(function (mo) {
    var R = P[mo.p].R;
    function loc6(d) { return versLocal(R, [U[d[0]], U[d[1]], U[d[2]]]).concat(versLocal(R, [U[d[3]], U[d[4]], U[d[5]]])); }
    var w = loc6(mo.g).concat(loc6(mo.d)), k = mo.k;
    if (mo.lib.length) { // rotations libérées : k_rr w_r = −(k_rc w_c + f0_r)
      mo.lib.forEach(function (r) { w[r] = 0; });
      var wr = gauss3(mo.lib.map(function (r) { return mo.lib.map(function (q) { return k[r][q]; }); }), mo.lib.map(function (r) { var s = mo.f0[r]; for (var j2 = 0; j2 < 12; j2++) s += k[r][j2] * w[j2]; return -s; }), mo.lib.length);
      mo.lib.forEach(function (r, i2) { w[r] = wr[i2]; });
    }
    var f = [0, 1, 2, 3, 4, 5].map(function (i2) { var s = 0; for (var j2 = 0; j2 < 12; j2++) s += k[i2][j2] * w[j2]; return s; });
    mo.poly = polyMorceau(mo, mo.enc.map(function (v, i2) { return v - f[i2]; }), w.slice(0, 6));
  });

  var res = {
    ok: true, modele: m, poutres: P, reactions: reactions, isoles: isoles,
    noeuds: m.noeuds.map(function (q, i2) { var b = D * i2; return { u: U[b], v: U[b + 1], w: U[b + 2], tx: tient[i2] ? U[b + 3] : null, ty: tient[i2] ? U[b + 4] : null, tz: tient[i2] ? U[b + 5] : null }; }),
    hyper: m.plancher ? hyperPlancher(m, P, tient) : hyperSpatiale(m, P, tient)
  };
  res.bilan = bilanSpatial(m, P, Fn, reactions);
  res.extremes = P.map(function (p, i2) { return extremesSpatiaux(res, i2); });
  return res;
}

/** Message à partir du mouvement libre : le nœud qui bouge le plus (translation d'abord, sinon rotation). */
function messageMecanisme3(ox, nb) {
  var best = -1, d = -1, i, j;
  for (j = 0; j < 6 && best <= 0; j += 3) for (i = 0; i < nb; i++) { var a = Math.hypot(ox[6 * i + j], ox[6 * i + j + 1], ox[6 * i + j + 2]); if (a > best * (1 + 1e-9)) { best = a; d = 6 * i + j + [0, 1, 2].reduce(function (k, q) { return Math.abs(ox[6 * i + j + q]) > Math.abs(ox[6 * i + j + k]) ? q : k; }, 0); } }
  if (best > 1e-12) {
    var no = Math.floor(d / 6) + 1, t = ['se déplacer suivant x', 'se déplacer suivant y', 'se déplacer suivant z', 'tourner autour de x', 'tourner autour de y', 'tourner autour de z'][d % 6];
    return 'L\'ossature peut bouger : le nœud ' + no + ' peut ' + t + '. Ajoute une liaison, une poutre, ou retire une rotule.';
  }
  return 'L\'ossature peut bouger : une poutre articulée peut tourner sur elle-même ou autour d\'un bout. Ajoute une liaison ou une poutre.';
}
/** Degré d'hyperstaticité : inconnues de liaison + 6 par poutre − efforts libérés − équations d'équilibre des nœuds. */
function hyperSpatiale(m, P, tient) {
  var inc = 0, eq = 0;
  P.forEach(function (p) { inc += 6 - 3 * ((p.rotA ? 1 : 0) + (p.rotB ? 1 : 0)) + (p.barre ? 1 : 0); });
  m.noeuds.forEach(function (q, i) { if (P.some(function (p) { return p.a === i || p.b === i; })) eq += tient[i] ? 6 : 3; });
  m.liaisons.forEach(function (l) { DEP3.forEach(function (q, j) { if (l[q] && (j < 3 || tient[l.n])) inc += 1; }); });
  return inc - eq;
}
/** Ossature plancher : 3 inconnues par nœud (w, θx, θy), 3 efforts par poutre (TZ, Mt, Mf) ; une rotule libère les deux moments. */
function hyperPlancher(m, P, tient) {
  var inc = 0, eq = 0;
  P.forEach(function (p) { inc += 3 - 2 * ((p.rotA ? 1 : 0) + (p.rotB ? 1 : 0)) + (p.barre ? 1 : 0); });
  m.noeuds.forEach(function (q, i) { if (P.some(function (p) { return p.a === i || p.b === i; })) eq += tient[i] ? 3 : 1; });
  m.liaisons.forEach(function (l) { ['w', 'tx', 'ty'].forEach(function (q, j) { if (l[q] && (j === 0 || tient[l.n])) inc += 1; }); });
  return inc - eq;
}
/** Somme des charges et des réactions, forces et moments en O (doit être nulle). */
function bilanSpatial(m, P, Fn, reactions) {
  var s = [0, 0, 0, 0, 0, 0], a = [0, 0, 0, 0, 0, 0];
  function plus(o, f, mo) { var c = vect3(o, f), t = f.concat([mo[0] + c[0], mo[1] + c[1], mo[2] + c[2]]); for (var i = 0; i < 6; i++) { s[i] += t[i]; a[i] += Math.abs(t[i]); } }
  function pos(i) { var q = m.noeuds[i]; return [q.x, q.y, q.z || 0]; }
  Fn.forEach(function (f, i) { plus(pos(i), f.slice(0, 3), f.slice(3)); });
  P.forEach(function (p) {
    var o = pos(p.a);
    function pt(x, f, mo) { plus([0, 1, 2].map(function (j) { return o[j] + p.R[0][j] * x; }), versGlobal(p.R, f), versGlobal(p.R, mo)); }
    p.points.forEach(function (q) { pt(q.x, q.F, q.M); });
    p.repart.forEach(function (q) { var h = q.x2 - q.x1; pt(q.x1 + h / 3, q.a.map(function (v) { return v * h / 2; }), [0, 0, 0]); pt(q.x1 + 2 * h / 3, q.b.map(function (v) { return v * h / 2; }), [0, 0, 0]); });
  });
  var charges = s.slice();
  reactions.forEach(function (r) { plus(pos(r.n), r.F, r.M); });
  return { charges: charges, reste: s, ref: a };
}

/** Valeurs dans la poutre i à la distance x de l'origine (cote 'g' ou 'd' à une discontinuité). */
export function valeurSpatiale(res, i, x, cote) {
  var p = res.poutres[i], l = p.morceaux, k = l.findIndex(function (q) { return x < q.x2 + (cote === 'g' ? 1e-9 : -1e-9) * p.L; });
  if (k < 0) k = l.length - 1;
  var mo = l[k], t = Math.max(0, Math.min(mo.L, x - mo.x1)), v = {};
  EFF3.concat(DEP3).forEach(function (q) { v[q] = val3(mo.poly[q], t); });
  var g = versGlobal(p.R, [v.u, v.v, v.w]);
  v.ug = g[0]; v.vg = g[1]; v.wg = g[2];
  v.sN = v.N / p.A;
  v.sMax = contrainteMax(p, v.N, v.MfY, v.MfZ, 1); v.sMin = contrainteMax(p, v.N, v.MfY, v.MfZ, -1);
  return v;
}
/** Plus grande (s = 1) ou plus petite (s = −1) contrainte normale dans la section. */
function contrainteMax(p, N, MfY, MfZ, s) {
  if (p.rond) return N / p.A + s * Math.hypot(MfY, MfZ) * p.rond / p.Iz;
  return N / p.A + s * ((p.vY ? Math.abs(MfZ) * p.vY / p.Iz : 0) + (p.vZ ? Math.abs(MfY) * p.vZ / p.Iy : 0));
}
/** Extrêmes de N, TY, TZ, Mt, MfY, MfZ (exacts) et des contraintes (recherche fine). */
function extremesSpatiaux(res, i) {
  var p = res.poutres[i], e = {};
  function voir(q, v, x) { var r = e[q]; if (!r) { e[q] = { max: v, xmax: x, min: v, xmin: x }; return; } if (v > r.max) { r.max = v; r.xmax = x; } if (v < r.min) { r.min = v; r.xmin = x; } }
  p.morceaux.forEach(function (mo) {
    var d = { N: fois3(mo.q.X, -1), TY: fois3(mo.q.Y, -1), TZ: fois3(mo.q.Z, -1), Mt: [0], MfY: mo.poly.TZ, MfZ: fois3(mo.poly.TY, -1) };
    EFF3.forEach(function (q) { racines3(d[q], mo.L).concat([0, mo.L]).forEach(function (t) { voir(q, val3(mo.poly[q], t), mo.x1 + t); }); });
  });
  function chercher(f, cle, s) {
    var best = { d: -Infinity, x: 0 }, pas = p.L / 60;
    for (var k = 0; k <= 60; k++) { var q = s * f(k * pas); if (q > best.d) best = { d: q, x: k * pas }; }
    var lo = Math.max(0, best.x - pas), hi = Math.min(p.L, best.x + pas);
    for (k = 0; k < 40; k++) { var a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3; if (s * f(a) < s * f(b)) lo = a; else hi = b; }
    var xm = (lo + hi) / 2, vm = s * f(xm), r = vm > best.d ? { v: s * vm, x: xm } : { v: s * best.d, x: best.x };
    e[cle] = e[cle] || {}; e[cle][s > 0 ? 'max' : 'min'] = r.v; e[cle][s > 0 ? 'xmax' : 'xmin'] = r.x;
  }
  if (p.vY || p.vZ || p.rond) { chercher(function (x) { return valeurSpatiale(res, i, x).sMax; }, 'sigma', 1); chercher(function (x) { return valeurSpatiale(res, i, x).sMin; }, 'sigma', -1); }
  chercher(function (x) { var v = valeurSpatiale(res, i, x); return Math.hypot(v.u, v.v, v.w); }, 'd', 1);
  return e;
}
/** Réaction au nœud n, ou null. */
export function reactionSpatiale(res, n) { return res.reactions.find(function (r) { return r.n === n; }) || null; }
