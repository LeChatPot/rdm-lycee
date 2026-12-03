/* =====================================================================
   Sections dessinées – torsion de Saint Venant (constante J, centre de
   torsion, gauchissement), cisaillement dû à l'effort tranchant (aires
   cisaillées), et contraintes. Éléments finis : triangles à 6 nœuds.
   Le coefficient de Poisson est pris nul dans le cisaillement d'effort
   tranchant. Sans DOM. Longueurs en mm, x à droite, y en haut.
   ---------------------------------------------------------------------
   Gauchissement ω : ∫∇ω·∇v = ∫ (y ∂v/∂x − x ∂v/∂y) ; J = Ix + Iy − ωᵀKω.
   Effort tranchant suivant un axe principal : ∫∇φ·∇v = ∫ (d/I) v,
   τ = T·∇φ, aire cisaillée k·A = 1 / ∫|∇φ|².
   ===================================================================== */
import { mailler } from './maillage.js';
import { caracteristiques, anglesVifs } from './geometrie.js';

/* points d'intégration : 6 points, exact au degré 4 */
export var Q6 = [], a1 = 0.445948490915965, b1 = 0.091576213509771, w1 = 0.223381589678011 / 2, w2 = 0.109951743655322 / 2;
[[a1, a1], [1 - 2 * a1, a1], [a1, 1 - 2 * a1]].forEach(function (p) { Q6.push([p[0], p[1], w1]); });
[[b1, b1], [1 - 2 * b1, b1], [b1, 1 - 2 * b1]].forEach(function (p) { Q6.push([p[0], p[1], w2]); });
function forme6(r, s) {
  var t = 1 - r - s;
  return { N: [t * (2 * t - 1), r * (2 * r - 1), s * (2 * s - 1), 4 * r * t, 4 * r * s, 4 * s * t],
    r: [1 - 4 * t, 4 * r - 1, 0, 4 * (t - r), 4 * s, -4 * s], s: [1 - 4 * t, 0, 4 * s - 1, -4 * r, 4 * r, 4 * (t - s)] };
}
/** Fonctions de forme et leurs gradients en un point d'un triangle. */
export function enPoint(m, t, r, s) {
  var f = forme6(r, s), xr = 0, xs = 0, yr = 0, ys = 0, x = 0, y = 0;
  for (var i = 0; i < 6; i++) { var p = m.noeuds[t[i]]; x += f.N[i] * p.x; y += f.N[i] * p.y; xr += f.r[i] * p.x; xs += f.s[i] * p.x; yr += f.r[i] * p.y; ys += f.s[i] * p.y; }
  var d = xr * ys - xs * yr, gx = [], gy = [];
  for (i = 0; i < 6; i++) { gx.push((f.r[i] * ys - f.s[i] * yr) / d); gy.push((f.s[i] * xr - f.r[i] * xs) / d); }
  return { N: f.N, gx: gx, gy: gy, d: d, x: x, y: y };
}
/** Système creux symétrique défini positif (un nœud fixé), gradient conjugué préconditionné.
 *  poids (facultatif) : un coefficient par triangle (module de cisaillement relatif des sections en plusieurs matériaux). */
export function systeme(m, poids) {
  var n = m.noeuds.length, L = [];
  for (var i = 0; i < n; i++) L.push(new Map());
  m.tri.forEach(function (t, it) {
    var k = [0, 1, 2, 3, 4, 5].map(function () { return [0, 0, 0, 0, 0, 0]; }), g = poids ? poids[it] : 1;
    Q6.forEach(function (q) { var p = enPoint(m, t, q[0], q[1]), w = g * q[2] * p.d; for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) k[a][b] += w * (p.gx[a] * p.gx[b] + p.gy[a] * p.gy[b]); });
    for (var a = 0; a < 6; a++) for (var b = 0; b < 6; b++) L[t[a]].set(t[b], (L[t[a]].get(t[b]) || 0) + k[a][b]);
  });
  var col = L.map(function (q) { return Int32Array.from(q.keys()); }), val = L.map(function (q) { return Float64Array.from(q.values()); }), diag = L.map(function (q, j) { return q.get(j); });
  function produit(x, y) { for (var r = 0; r < n; r++) { var s = 0, c = col[r], v = val[r]; for (var k = 0; k < c.length; k++) s += v[k] * x[c[k]]; y[r] = s; } return y; }
  // préconditionneur : Gauss-Seidel symétrique
  function precond(r) {
    var z = new Float64Array(n), k, s, c, v;
    for (var i2 = 0; i2 < n; i2++) { s = r[i2]; c = col[i2]; v = val[i2]; for (k = 0; k < c.length; k++) if (c[k] < i2) s -= v[k] * z[c[k]]; z[i2] = s / diag[i2]; }
    for (i2 = 0; i2 < n; i2++) z[i2] *= diag[i2];
    for (i2 = n - 1; i2 >= 0; i2--) { s = z[i2]; c = col[i2]; v = val[i2]; for (k = 0; k < c.length; k++) if (c[k] > i2) s -= v[k] * z[c[k]]; z[i2] = s / diag[i2]; }
    return z;
  }
  function pt(a, b) { var s = 0; for (var q = 0; q < n; q++) s += a[q] * b[q]; return s; }
  return {
    produit: produit,
    /** Résout K·x = f (f d'intégrale nulle : solution à une constante près). */
    resoudre: function (f) {
      var moy = 0, x = new Float64Array(n), r = Float64Array.from(f);
      for (var q = 0; q < n; q++) moy += r[q];
      for (q = 0; q < n; q++) r[q] -= moy / n;
      var z = precond(r), p = z.slice(), rz = pt(r, z), r0 = Math.sqrt(pt(r, r)) || 1, Kp = new Float64Array(n);
      for (var it = 0; it < 4000 && Math.sqrt(pt(r, r)) > 1e-11 * r0; it++) {
        produit(p, Kp);
        var al = rz / pt(p, Kp);
        for (q = 0; q < n; q++) { x[q] += al * p[q]; r[q] -= al * Kp[q]; }
        z = precond(r); var rn = pt(r, z), be = rn / rz; rz = rn;
        for (q = 0; q < n; q++) p[q] = z[q] + be * p[q];
      }
      return x;
    }
  };
}
/** Calcul complet : caractéristiques géométriques, torsion, cisaillement. Retourne null si la section n'est pas valable. */
export function calculerSection(s, o) {
  var c = caracteristiques(s);
  if (!c) return null;
  var m = mailler(s, (o && o.triangles) || 700, c.A);
  if (!m) return { c: c, ok: false, message: 'Le maillage n\'a pas abouti : simplifie le contour.' };
  // repère centré au centre de gravité
  m.noeuds.forEach(function (p) { p.x -= c.x; p.y -= c.y; });
  var n = m.noeuds.length, K = systeme(m), f = new Float64Array(n), fu = new Float64Array(n), fv = new Float64Array(n), ca = Math.cos(c.alpha), sa = Math.sin(c.alpha);
  // axes principaux : u (angle alpha), v à +90° ; Iu = ∫v² = I1 (le plus grand), Iv = ∫u² = I2
  m.tri.forEach(function (t) {
    Q6.forEach(function (q) {
      var p = enPoint(m, t, q[0], q[1]), w = q[2] * p.d, u = p.x * ca + p.y * sa, v = -p.x * sa + p.y * ca;
      for (var i = 0; i < 6; i++) { f[t[i]] += w * (p.y * p.gx[i] - p.x * p.gy[i]); fv[t[i]] += w * v / c.I1 * p.N[i]; fu[t[i]] += w * u / c.I2 * p.N[i]; }
    });
  });
  var om = K.resoudre(f), pv = K.resoudre(fv), pu = K.resoudre(fu);
  function energie(x) { var y = K.produit(x, new Float64Array(n)), e = 0; for (var i = 0; i < n; i++) e += x[i] * y[i]; return e; }
  var J = c.Iz + c.Iy - energie(om), A = 0, So = 0, Ox = 0, Oy = 0;
  function integrer(g) { m.tri.forEach(function (t) { Q6.forEach(function (q) { var p = enPoint(m, t, q[0], q[1]), w = q[2] * p.d, v = 0; for (var i = 0; i < 6; i++) v += p.N[i] * om[t[i]]; g(p, w, v); }); }); }
  integrer(function (p, w, v) { A += w; So += w * v; });
  for (var i = 0; i < n; i++) om[i] -= So / A;
  integrer(function (p, w, v) { Ox += w * v * p.x; Oy += w * v * p.y; });
  // centre de torsion : le gauchissement n'a pas de moment autour de lui
  var D = c.Iy * c.Iz - c.Iyz * c.Iyz, xc = (Ox * c.Iyz - Oy * c.Iy) / D, yc = (Ox * c.Iz - Oy * c.Iyz) / D, oc = om.map(function (v, k) { return v - yc * m.noeuds[k].x + xc * m.noeuds[k].y; }), Iw = 0;
  om = oc;
  integrer(function (p, w, v) { Iw += w * v * v; });
  var L2 = Math.max(c.haut + c.bas, c.droite + c.gauche);
  if (Math.abs(xc) < 1e-4 * L2) xc = 0;
  if (Math.abs(yc) < 1e-4 * L2) yc = 0;
  return { ok: true, vifs: anglesVifs(s), c: c, m: m, J: J, xc: xc, yc: yc, Iw: Iw, kv: 1 / (c.A * energie(pv)), ku: 1 / (c.A * energie(pu)), om: om, pu: pu, pv: pv, aireMaillee: A, triangles: m.tri.length, noeuds: n, tauTorsion: tauMaxTorsion(m, om, xc, yc) };
}
/** Contrainte de torsion maximale pour Mt/J = 1 : Wt = J / valeur. */
function tauMaxTorsion(m, om, xc, yc) {
  var t = champNoeuds(m, function (p, tr) { var gx = 0, gy = 0; for (var i = 0; i < 6; i++) { gx += p.gx[i] * om[tr[i]]; gy += p.gy[i] * om[tr[i]]; } return [gx - (p.y - yc), gy + (p.x - xc)]; });
  return Math.max.apply(null, t.map(function (v) { return Math.hypot(v[0], v[1]); }));
}
export var SOMMETS = [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]];
/** Moyenne aux nœuds d'un champ vectoriel calculé dans chaque triangle. */
function champNoeuds(m, g) {
  var s = m.noeuds.map(function () { return [0, 0, 0]; });
  m.tri.forEach(function (t) { SOMMETS.forEach(function (q, k) { var v = g(enPoint(m, t, q[0], q[1]), t), z = s[t[k]]; z[0] += v[0]; z[1] += v[1]; z[2] += 1; }); });
  return s.map(function (z) { return [z[0] / z[2], z[1] / z[2]]; });
}
/** Contraintes aux nœuds (MPa) pour des efforts : N (N), My et Mz (N·mm), Ty et Tz (N), Mt (N·mm).
 *  Mz fléchit dans le plan vertical (σ = −y·Mz/Iz en section symétrique), My dans le plan horizontal ; Ty vertical, Tz horizontal.
 *  Retourne { s, tx, ty, vm, extremes }. */
export function contraintes(r, e) {
  var c = r.c, D = c.Iy * c.Iz - c.Iyz * c.Iyz, ca = Math.cos(c.alpha), sa = Math.sin(c.alpha), Mz = e.Mz || 0, My = e.My || 0;
  var Tu = (e.Tz || 0) * ca + (e.Ty || 0) * sa, Tv = -(e.Tz || 0) * sa + (e.Ty || 0) * ca, kt = (e.Mt || 0) / r.J;
  // σ = N/A + a·x + b·y avec ∫σ·y = −Mz et ∫σ·x = −My
  var b = (-Mz * c.Iy + My * c.Iyz) / D, a = (-My * c.Iz + Mz * c.Iyz) / D;
  var s = r.m.noeuds.map(function (p) { return (e.N || 0) / c.A + a * p.x + b * p.y; });
  var t = champNoeuds(r.m, function (p, tr) {
    var q = [0, 0];
    for (var i = 0; i < 6; i++) { var g = Tu * r.pu[tr[i]] + Tv * r.pv[tr[i]] + kt * r.om[tr[i]]; q[0] += p.gx[i] * g; q[1] += p.gy[i] * g; }
    return [q[0] - kt * (p.y - r.yc), q[1] + kt * (p.x - r.xc)];
  });
  var tau = t.map(function (v) { return Math.hypot(v[0], v[1]); }), vm = s.map(function (v, i) { return Math.sqrt(v * v + 3 * tau[i] * tau[i]); });
  function ou(l, f) { var k = 0; l.forEach(function (v, i) { if (f(v, l[k])) k = i; }); return { val: l[k], x: r.m.noeuds[k].x + c.x, y: r.m.noeuds[k].y + c.y }; }
  var plus = function (u, v) { return u > v; };
  // maxima hors des angles rentrants vifs (à plus du tiers de l'épaisseur moyenne de la matière)
  var vifs = r.vifs || [], rayon = 2 * c.A / c.perimetre / 3, hors = null;
  if (vifs.length) {
    var loin = r.m.noeuds.map(function (p) { return vifs.every(function (q) { return Math.hypot(p.x + c.x - q.x, p.y + c.y - q.y) > rayon; }); }), sur = function (l) { return ou(l.map(function (v, i) { return loin[i] ? v : -1; }), plus); };
    hors = { tauMax: sur(tau), vmMax: sur(vm), rayon: rayon };
  }
  return { s: s, t: t, tau: tau, vm: vm, hors: hors, sMax: ou(s, plus), sMin: ou(s, function (u, v) { return u < v; }), tauMax: ou(tau, plus), vmMax: ou(vm, plus) };
}
