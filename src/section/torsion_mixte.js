/* =====================================================================
   Sections en plusieurs matériaux – torsion de Saint-Venant et
   cisaillement dû à l'effort tranchant. Sans DOM. Longueurs en mm,
   modules en MPa, efforts en N et N·mm.
   ---------------------------------------------------------------------
   Chaque matériau i a son module d'Young Eᵢ et son module de cisaillement
   Gᵢ ; n = E / E de référence, g = G / G de référence.
   Torsion : ∫ g ∇ω·∇v = ∫ g (y ∂v/∂x − x ∂v/∂y) ; J* = ∫ g (x² + y²) − ωᵀKω,
   rigidité de torsion GJ = G de référence × J* ; τ = (Mt / J*) · g · (∇ω + (−y, x)).
   Effort tranchant suivant un axe principal de la section homogénéisée :
   l'équilibre d'une tranche, ∂τ/∂x + ∂τ/∂y = −∂σ/∂z avec σ = n·M·d/I*,
   donne ∫ g ∇φ·∇v = ∫ n (d / I*) v et τ = T · g ∇φ (Jourawski généralisé) ;
   aire cisaillée A* = 1 / ∫ g |∇φ|² (énergie de cisaillement).
   Hypothèses : adhérence parfaite entre les pièces, élasticité linéaire,
   coefficient de Poisson négligé dans le cisaillement d'effort tranchant.
   ===================================================================== */
import { maillerMixte } from './maillage_mixte.js';
import { systeme, enPoint, Q6, SOMMETS } from './torsion.js';
import { MATERIAUX_SECTION } from './mixte.js';

/** Calcul complet d'une section mixte déjà homogénéisée (h = homogeneiser(s)). Retourne null si le maillage échoue. */
export function calculerTorsionMixte(s, h, o) {
  var Atot = 0; Object.keys(h.aires).forEach(function (k) { Atot += h.aires[k]; });
  var m = maillerMixte(s, (o && o.triangles) || 900, Atot);
  if (!m) return null;
  var ref = MATERIAUX_SECTION[h.ref], Gref = ref.G;
  var mat = m.piece.map(function (k) { return s.contours[k].mat; }), g = mat.map(function (c) { return MATERIAUX_SECTION[c].G / Gref; }), n = mat.map(function (c) { return h.n[c]; });
  // repère au centre de gravité de la section homogénéisée
  m.noeuds.forEach(function (p) { p.x -= h.x; p.y -= h.y; });
  var N = m.noeuds.length, K = systeme(m, g), f = new Float64Array(N), fu = new Float64Array(N), fv = new Float64Array(N), ca = Math.cos(h.alpha), sa = Math.sin(h.alpha), Ip = 0;
  m.tri.forEach(function (t, it) {
    Q6.forEach(function (q) {
      var p = enPoint(m, t, q[0], q[1]), w = q[2] * p.d, u = p.x * ca + p.y * sa, v = -p.x * sa + p.y * ca;
      Ip += g[it] * w * (p.x * p.x + p.y * p.y);
      for (var i = 0; i < 6; i++) { f[t[i]] += g[it] * w * (p.y * p.gx[i] - p.x * p.gy[i]); fv[t[i]] += n[it] * w * v / h.I1 * p.N[i]; fu[t[i]] += n[it] * w * u / h.I2 * p.N[i]; }
    });
  });
  var om = K.resoudre(f), pv = K.resoudre(fv), pu = K.resoudre(fu);
  function energie(x) { var y = K.produit(x, new Float64Array(N)), e = 0; for (var i = 0; i < N; i++) e += x[i] * y[i]; return e; }
  var J = Ip - energie(om);
  // centre de torsion : le gauchissement (pondéré par n) n'a pas de moment autour de lui
  var An = 0, So = 0, Ox = 0, Oy = 0;
  function integrer(fn) { m.tri.forEach(function (t, it) { Q6.forEach(function (q) { var p = enPoint(m, t, q[0], q[1]), w = q[2] * p.d * n[it], v = 0; for (var i = 0; i < 6; i++) v += p.N[i] * om[t[i]]; fn(p, w, v); }); }); }
  integrer(function (p, w, v) { An += w; So += w * v; });
  var om0 = So / An;
  integrer(function (p, w, v) { Ox += w * (v - om0) * p.x; Oy += w * (v - om0) * p.y; });
  var D = h.Iy * h.Iz - h.Iyz * h.Iyz, xc = (Ox * h.Iyz - Oy * h.Iy) / D, yc = (Ox * h.Iz - Oy * h.Iyz) / D, L = Math.max(h.haut + h.bas, h.droite + h.gauche);
  if (Math.abs(xc) < 1e-4 * L) xc = 0;
  if (Math.abs(yc) < 1e-4 * L) yc = 0;
  return { ok: true, m: m, mat: mat, g: g, n: n, ref: h.ref, Gref: Gref, J: J, GJ: Gref * J, xc: xc, yc: yc, Av: 1 / energie(pv), Au: 1 / energie(pu), om: om, pu: pu, pv: pv, h: h, triangles: m.tri.length, noeuds: N };
}

/** Contraintes de cisaillement (MPa) pour des efforts Ty, Tz (N) et Mt (N·mm) : Ty vertical, Tz horizontal.
 *  Le cisaillement saute d'un matériau à l'autre : il est moyenné aux nœuds matériau par matériau.
 *  Retourne { materiaux: [{ mat, nom, G, tauMax, x, y }], tauMax: { val, mat, x, y } } (x, y dans le repère du dessin). */
export function cisaillementMixte(r, e) {
  var h = r.h, ca = Math.cos(h.alpha), sa = Math.sin(h.alpha), Ty = e.Ty || 0, Tz = e.Tz || 0;
  var Tu = Tz * ca + Ty * sa, Tv = -Tz * sa + Ty * ca, kt = (e.Mt || 0) / r.J, somme = {};
  // τ aux nœuds : moyenne des triangles du même matériau qui touchent le nœud (τ saute d'un matériau à l'autre)
  r.m.tri.forEach(function (t, it) {
    var c = r.mat[it], s = somme[c] || (somme[c] = new Map());
    SOMMETS.forEach(function (z, k) {
      var p = enPoint(r.m, t, z[0], z[1]), gx = 0, gy = 0;
      for (var i = 0; i < 6; i++) { var w = Tu * r.pu[t[i]] + Tv * r.pv[t[i]] + kt * r.om[t[i]]; gx += p.gx[i] * w; gy += p.gy[i] * w; }
      var q = s.get(t[k]) || [0, 0, 0]; q[0] += r.g[it] * (gx - kt * p.y); q[1] += r.g[it] * (gy + kt * p.x); q[2] += 1; s.set(t[k], q);
    });
  });
  corrigerBord(r, somme);
  var tout = { val: 0 }, materiaux = Object.keys(somme).map(function (c) {
    var m = MATERIAUX_SECTION[c], o = { mat: c, nom: m.nom, G: m.G, indicatifG: m.indicatifG, tauMax: 0, x: 0, y: 0 };
    somme[c].forEach(function (q, k) {
      var tau = Math.hypot(q[0], q[1]) / q[2], p = r.m.noeuds[k];
      if (tau > o.tauMax) { o.tauMax = tau; o.x = p.x + h.x; o.y = p.y + h.y; }
      if (tau > tout.val) tout = { val: tau, mat: c, x: p.x + h.x, y: p.y + h.y };
    });
    return o;
  });
  return { materiaux: materiaux, tauMax: tout };
}

/** Conditions exactes au bord, qui corrigent la moyenne aux nœuds (l'erreur d'un matériau très raide en cisaillement
 *  y est multipliée par g) : au bord libre, τ est parallèle au bord ; à l'interface de deux matériaux, la composante
 *  normale de τ est la même des deux côtés : on prend celle du matériau le plus souple (g le plus petit), la plus juste. */
function corrigerBord(r, somme) {
  var m = r.m, cote = {}, cle = function (a, b) { return Math.min(a, b) + '_' + Math.max(a, b); };
  m.tri.forEach(function (t, it) { [[0, 1], [1, 2], [2, 0]].forEach(function (e) { var k = cle(t[e[0]], t[e[1]]); (cote[k] || (cote[k] = [])).push(it); }); });
  var normales = {};
  m.bord.forEach(function (c) {
    var l = cote[cle(c.a, c.b)] || [], A = m.noeuds[c.a], B = m.noeuds[c.b], L = Math.hypot(B.x - A.x, B.y - A.y) || 1, n = [-(B.y - A.y) / L, (B.x - A.x) / L];
    var libre = l.length === 1, inter = l.length === 2 && r.mat[l[0]] !== r.mat[l[1]];
    if (!libre && !inter) return;
    [c.a, c.m, c.b].forEach(function (k) { (normales[k] || (normales[k] = [])).push({ n: n, libre: libre }); });
  });
  Object.keys(normales).forEach(function (k) {
    k = +k;
    var mats = Object.keys(somme).filter(function (c) { return somme[c].has(k); }), vec = {};
    mats.forEach(function (c) { var q = somme[c].get(k); vec[c] = [q[0] / q[2], q[1] / q[2]]; });
    // bords libres d'abord : on retire la composante normale
    var oter = function (v, n) { var p = v[0] * n[0] + v[1] * n[1]; v[0] -= p * n[0]; v[1] -= p * n[1]; };
    var libres = normales[k].filter(function (o) { return o.libre; });
    mats.forEach(function (c) { libres.forEach(function (o) { oter(vec[c], o.n); }); if (libres.length > 1) { var a = libres[0].n, b = libres[libres.length - 1].n; if (Math.abs(a[0] * b[1] - a[1] * b[0]) > 0.1) vec[c] = [0, 0]; } });
    // interfaces : composante normale du matériau le plus souple
    if (mats.length > 1) {
      var mou = mats.reduce(function (a, c) { return MATERIAUX_SECTION[c].G < MATERIAUX_SECTION[a].G ? c : a; });
      normales[k].forEach(function (o) {
        if (o.libre) return;
        var p0 = vec[mou][0] * o.n[0] + vec[mou][1] * o.n[1];
        mats.forEach(function (c) { if (c === mou) return; var p = vec[c][0] * o.n[0] + vec[c][1] * o.n[1]; vec[c][0] += (p0 - p) * o.n[0]; vec[c][1] += (p0 - p) * o.n[1]; });
      });
    }
    mats.forEach(function (c) { somme[c].set(k, [vec[c][0], vec[c][1], 1]); });
  });
}
