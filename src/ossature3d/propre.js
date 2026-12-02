/* =====================================================================
   Ossatures spatiales – flambement eulérien (linéaire) et modes propres.
   Chaque poutre est découpée en éléments de Bernoulli à 12 ddl (flèches
   cubiques dans les deux plans, allongement et torsion linéaires) ;
   matrices de masse consistantes, avec l'inertie de rotation et de
   torsion des sections. Valeurs propres : itération sur sous-espace
   (module commun avec les ossatures planes). Sans DOM. Unités SI.
   ---------------------------------------------------------------------
   Flambement : K·φ = λ·(−Kσ)·φ, Kσ = ∫ N·(v'² + w'² + (Iy + Iz)/A·θx'²)
   (petites rotations ; flambement par flexion et par torsion, sans le
   déversement ni le gauchissement). λ multiplie les charges appliquées.
   Modes propres : K·φ = ω²·M·φ ; f = ω / 2π.
   Rotule : les trois rotations du bout de la poutre sont libérées dans
   le repère de la poutre ; une barre (articulée aux deux bouts) garde la
   torsion à son origine. Pour les modes propres, une barre reste droite.
   ===================================================================== */
import { raideur3, axesLocaux, valeurSpatiale } from './calcul.js';
import { ordonner, produit, factoriserProfil, sousEspace } from '../ossature/valeurs_propres.js';

var GAUSS3 = [[0.5 - 0.4305681557970263, 0.17392742256872692], [0.5 - 0.16999052179242813, 0.32607257743127305], [0.5 + 0.16999052179242813, 0.32607257743127305], [0.5 + 0.4305681557970263, 0.17392742256872692]];

/** Nombre d'éléments par poutre : assez pour 0,1 %, sans ralentir les grandes ossatures. */
export function finesseSpatiale(nbPoutres) { return nbPoutres <= 4 ? 20 : (nbPoutres <= 12 ? 12 : (nbPoutres <= 40 ? 8 : 4)); }

/* ---------------- découpage ---------------- */
/** Éléments : { p, x1, L, R, idx (12, 14 avec le gauchissement, ou 6 ddl), local : [vrai si le groupe de 3 ddl est en repère local], barre, gauch }.
 *  Gauchissement (poutre de section Iω > 0) : un ddl θx' à chaque bout d'élément, propre à la poutre (il n'est pas transmis
 *  aux autres poutres du nœud) ; bloqué si le nœud a ses trois rotations bloquées (encastrement), libre sinon. */
function reseau3(m, res, o) {
  var nd = 6 * m.noeuds.length, els = [], poutres = [];
  var encastre = m.noeuds.map(function (q, i) { return m.liaisons.some(function (l) { return l.n === i && l.tx && l.ty && l.tz && !l.tx.k && !l.ty.k && !l.tz.k; }); });
  function ddl() { nd += 1; return nd - 1; }
  function trois(a) { return [a, a + 1, a + 2]; }
  m.poutres.forEach(function (p, ip) {
    var A = m.noeuds[p.a], B = m.noeuds[p.b], d = [B.x - A.x, B.y - A.y, (B.z || 0) - (A.z || 0)], L = Math.hypot(d[0], d[1], d[2]), R = axesLocaux(d, p.phi);
    var art = p.rotA && p.rotB, droite = o.barres && art, xs = [0, L], k, l = [];
    if (droite) {
      var e = { p: ip, x1: 0, L: L, R: R, idx: trois(6 * p.a).concat(trois(6 * p.b)), local: [false, false], barre: true };
      els.push(e); poutres.push([e]); return;
    }
    for (k = 1; k < o.n; k++) xs.push(L * k / o.n);
    if (res) res.poutres[ip].morceaux.forEach(function (q) { xs.push(q.x1); });
    xs = xs.sort(function (a, b) { return a - b; }).filter(function (x, i, t) { return i === 0 || x - t[i - 1] > 1e-6 * L; });
    xs[xs.length - 1] = L;
    // rotations libérées : ddl propres, en repère local ; une barre garde la torsion fixe à son origine
    var rotG = p.rotA ? [art ? -1 : ddl(), ddl(), ddl()] : trois(6 * p.a + 3), rotD = p.rotB ? [ddl(), ddl(), ddl()] : trois(6 * p.b + 3);
    var g = trois(6 * p.a).concat(rotG), locG = !!p.rotA, gauch = (p.Iw || 0) > 0 && !art;
    var wg = gauch ? (encastre[p.a] && !p.rotA ? -1 : ddl()) : null;
    for (k = 0; k + 1 < xs.length; k++) {
      var fin = k + 2 === xs.length, dd = fin ? trois(6 * p.b).concat(rotD) : [ddl(), ddl(), ddl(), ddl(), ddl(), ddl()];
      var wd = gauch ? (fin && encastre[p.b] && !p.rotB ? -1 : ddl()) : null;
      var el = { p: ip, x1: xs[k], L: xs[k + 1] - xs[k], R: R, idx: g.concat(dd, gauch ? [wg, wd] : []), local: [locG, fin && !!p.rotB], gauch: gauch };
      els.push(el); l.push(el); g = dd; locG = false; wg = wd;
    }
    poutres.push(l);
  });
  return { nd: nd, els: els, poutres: poutres };
}
/** Fonctions de forme sur les 12 ddl locaux (u v w θx θy θz à gauche puis à droite), plus θx' aux deux bouts (ddl 12 et 13)
 *  quand la poutre gauchit : la torsion est alors cubique (Hermite). Point t ∈ [0, 1]. */
function formes3(el, t) {
  var L = el.L, n = el.gauch ? 14 : 12, z = function () { return new Array(n).fill(0); }, s = { u: z(), v: z(), w: z(), tx: z(), dv: z(), dw: z(), dtx: z(), ddv: z(), ddw: z(), ddtx: z() };
  var H = [1 - 3 * t * t + 2 * t * t * t, L * (t - 2 * t * t + t * t * t), 3 * t * t - 2 * t * t * t, L * (t * t * t - t * t)];
  var dH = [(-6 * t + 6 * t * t) / L, 1 - 4 * t + 3 * t * t, (6 * t - 6 * t * t) / L, 3 * t * t - 2 * t];
  var ddH = [(-6 + 12 * t) / (L * L), (-4 + 6 * t) / L, (6 - 12 * t) / (L * L), (6 * t - 2) / L];
  s.u[0] = 1 - t; s.u[6] = t;
  if (el.gauch) [3, 12, 9, 13].forEach(function (i, j) { s.tx[i] = H[j]; s.dtx[i] = dH[j]; s.ddtx[i] = ddH[j]; });
  else { s.tx[3] = 1 - t; s.tx[9] = t; s.dtx[3] = -1 / L; s.dtx[9] = 1 / L; }
  [[1, 5, 7, 11, 1], [2, 4, 8, 10, -1]].forEach(function (q, j) { // plan XY (v, θz) ; plan XZ (w, θ = −θy)
    var f = j ? s.w : s.v, df = j ? s.dw : s.dv, ddf = j ? s.ddw : s.ddv;
    ddf[q[0]] = ddH[0]; ddf[q[1]] = q[4] * ddH[1]; ddf[q[2]] = ddH[2]; ddf[q[3]] = q[4] * ddH[3];
    f[q[0]] = H[0]; f[q[1]] = q[4] * H[1]; f[q[2]] = H[2]; f[q[3]] = q[4] * H[3];
    df[q[0]] = dH[0]; df[q[1]] = q[4] * dH[1]; df[q[2]] = dH[2]; df[q[3]] = q[4] * dH[3];
  });
  return s;
}
function vide3(n) { var k = []; for (var i = 0; i < n; i++) k.push(new Array(n).fill(0)); return k; }
/** Intègre Σ poids·sᵀs sur l'élément ; f(x) donne [poids par champ]. */
function integrer3(el, f, champs) {
  var n = el.idx.length, k = vide3(n);
  GAUSS3.forEach(function (g) {
    var s = formes3(el, g[0]), w = f(el.x1 + g[0] * el.L);
    champs.forEach(function (q, c) { var v = w[c] * g[1] * el.L; if (!v) return; var a = s[q]; for (var i = 0; i < n; i++) if (a[i]) for (var j = 0; j < n; j++) if (a[j]) k[i][j] += v * a[i] * a[j]; });
  });
  return k;
}
/** Raideur géométrique changée de signe (−Kσ) : effort normal, et couplages flexion-torsion par les
 *  moments (déversement). v(x) donne les efforts { N, TY, TZ, Mt, MfY, MfZ } au point x.
 *  Énergie du second ordre (section bisymétrique, charges au centre de gravité, sans gauchissement) :
 *  ½∫ N (v'² + w'² + (Iy + Iz)/A θx'²) + moments : forme A ∫ (MfY θx v'' + MfZ θx w'') + ½∫ Mt (v' w'' − w' v'') ;
 *  forme B (intégrée par parties) ∫ (−TZ θx v' − MfY θx' v' + TY θx w' − MfZ θx' w') + ½∫ Mt (w' v'' − v' w'').
 *  « Petites rotations » : forme B ; « rotations modérées » : moyenne de A et B (moments semi-tangentiels).
 *  Choix vérifié sur l'exercice F6 du manuel RDM – Ossatures (équerre : 315,79 et 937,84 ; 624,77 et 624,77). */
function geom3(el, p, v, rotations) {
  var forme = rotations === 'petites' ? 'B' : 'C';
  var n = el.idx.length, B = vide3(n), r = (p.Iy + p.Iz) / p.A;
  GAUSS3.forEach(function (g) {
    var s = formes3(el, g[0]), e = v(el.x1 + g[0] * el.L), poids = g[1] * el.L, termes = [[e.N, 'dv', 'dv'], [e.N, 'dw', 'dw'], [e.N * r, 'dtx', 'dtx']];
    var a = forme === 'A' ? 1 : (forme === 'B' ? 0 : 0.5), b = 1 - a;
    if (a) termes.push([2 * a * e.MfY, 'tx', 'ddv'], [2 * a * e.MfZ, 'tx', 'ddw'], [a * e.Mt, 'dv', 'ddw'], [-a * e.Mt, 'dw', 'ddv']);
    if (b) termes.push([-2 * b * e.TZ, 'tx', 'dv'], [-2 * b * e.MfY, 'dtx', 'dv'], [2 * b * e.TY, 'tx', 'dw'], [-2 * b * e.MfZ, 'dtx', 'dw'], [b * e.Mt, 'dw', 'ddv'], [-b * e.Mt, 'dv', 'ddw']);
    termes.forEach(function (q) { var c = q[0] * poids, x = s[q[1]], y = s[q[2]]; if (!c) return; for (var i = 0; i < n; i++) if (x[i]) for (var j = 0; j < n; j++) if (y[j]) B[i][j] += c * x[i] * y[j]; });
  });
  // symétrique, et changée de signe : G = −Kσ
  return B.map(function (l, i) { return l.map(function (q, j) { return -(q + B[j][i]) / 2; }); });
}
/** Matrices d'une barre droite (6 ddl de translation, locaux) : raideur, géométrique (N), masse. */
function barre3(el, p, N, rhoA) {
  var L = el.L, k = vide3(6), g = vide3(6), m = vide3(6), a = p.E * p.A / L;
  k[0][0] = k[3][3] = a; k[0][3] = k[3][0] = -a;
  [1, 2].forEach(function (i) { g[i][i] = g[i + 3][i + 3] = N / L; g[i][i + 3] = g[i + 3][i] = -N / L; });
  [0, 1, 2].forEach(function (i) { m[i][i] = m[i + 3][i + 3] = rhoA * L / 3; m[i][i + 3] = m[i + 3][i] = rhoA * L / 6; });
  return { k: k, g: g, m: m };
}
/** Repère global (ou local de la poutre, pour les rotations libérées) : Tᵗ k T par blocs de 3. */
function enGlobal3(el, k) {
  var n = k.length, nb = Math.floor(n / 3), R = el.R, T = []; // ddl 12 et 13 (gauchissement) : scalaires, sans changement de repère
  for (var b = 0; b < nb; b++) T.push(el.barre || b % 2 === 0 || !el.local[b > 1 ? 1 : 0] ? R : null); // null : identité
  var r = vide3(n);
  for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
    if (i >= 3 * nb && j >= 3 * nb) { r[i][j] = k[i][j]; continue; }
    if (i >= 3 * nb || j >= 3 * nb) { // couplage gauchissement – ddl d'un bloc : changement de repère d'un seul côté
      var e = i >= 3 * nb ? j : i, x = i >= 3 * nb ? i : j, be = Math.floor(e / 3), Te = T[be], s2 = 0;
      for (var c2 = 0; c2 < 3; c2++) { var t2 = Te ? Te[c2][e % 3] : (c2 === e % 3 ? 1 : 0); if (t2) s2 += t2 * k[x][3 * be + c2]; }
      r[i][j] = s2; continue;
    }
    var bi = Math.floor(i / 3), bj = Math.floor(j / 3), Ti = T[bi], Tj = T[bj], v = 0;
    for (var a = 0; a < 3; a++) {
      var ta = Ti ? Ti[a][i % 3] : (a === i % 3 ? 1 : 0); if (!ta) continue;
      for (var c = 0; c < 3; c++) { var tc = Tj ? Tj[c][j % 3] : (c === j % 3 ? 1 : 0); if (tc) v += ta * k[3 * bi + a][3 * bj + c] * tc; }
    }
    r[i][j] = v;
  }
  return r;
}

/* ---------------- ddl libres ---------------- */
function preparer3(m, r) {
  var fixe = new Uint8Array(r.nd), utile = new Uint8Array(r.nd), ressorts = [], NOMS = ['u', 'v', 'w', 'tx', 'ty', 'tz'];
  r.els.forEach(function (el) { el.idx.forEach(function (d) { if (d >= 0) utile[d] = 1; }); });
  m.liaisons.forEach(function (l) {
    NOMS.forEach(function (q, j) { var w = l[q], d = 6 * l.n + j; if (!w || !utile[d]) return; if (w.k) ressorts.push([d, w.k]); else fixe[d] = 1; });
  });
  // ossature plancher : u, v et θz bloqués partout, aussi aux points de découpage des poutres
  // (θz global = θY local pour une rotation libérée d'une poutre horizontale)
  if (m.plancher) r.els.forEach(function (el) { (el.barre ? [0, 1, 3, 4] : [0, 1, 6, 7, el.local[0] ? 4 : 5, el.local[1] ? 10 : 11]).forEach(function (i) { if (el.idx[i] >= 0) fixe[el.idx[i]] = 1; }); });
  var rang = new Int32Array(r.nd).fill(-1), libres = [];
  for (var d = 0; d < r.nd; d++) if (utile[d] && !fixe[d]) libres.push(d);
  var num = {};
  libres.forEach(function (q, i) { num[q] = i; });
  var ens = libres.map(function () { return new Set(); });
  r.els.forEach(function (el) { var l = el.idx.filter(function (q) { return num[q] !== undefined; }).map(function (q) { return num[q]; }); l.forEach(function (a) { l.forEach(function (b) { if (a !== b) ens[a].add(b); }); }); });
  ordonner(libres.length, ens.map(function (e) { return Array.from(e); })).forEach(function (q, i) { rang[libres[q]] = i; });
  return { n: libres.length, rang: rang, ressorts: ressorts };
}
function matrice3(pr, r, parEl) {
  var M = { n: pr.n, els: [], diag: [] };
  r.els.forEach(function (el) { M.els.push({ rg: el.idx.map(function (d) { return d < 0 ? -1 : pr.rang[d]; }), k: enGlobal3(el, parEl(el)) }); });
  return M;
}
function raideurs3(m, pr, r) {
  var K = matrice3(pr, r, function (el) {
    var p = m.poutres[el.p];
    if (el.barre) return barre3(el, p, 0, 0).k;
    if (!el.gauch) return raideur3({ L: el.L, EA: p.E * p.A, EIy: p.E * p.Iy, EIz: p.E * p.Iz, GJ: p.G * p.J });
    // torsion non uniforme (Vlasov) : ∫ G·J θx'² + E·Iω θx''², θx cubique
    var k12 = raideur3({ L: el.L, EA: p.E * p.A, EIy: p.E * p.Iy, EIz: p.E * p.Iz, GJ: 0 }), k = vide3(14), t = integrer3(el, function () { return [p.G * p.J, p.E * p.Iw]; }, ['dtx', 'ddtx']);
    for (var i = 0; i < 14; i++) for (var j = 0; j < 14; j++) k[i][j] = (i < 12 && j < 12 ? k12[i][j] : 0) + t[i][j];
    return k;
  });
  K.diag = pr.ressorts.filter(function (q) { return pr.rang[q[0]] >= 0; }).map(function (q) { return [pr.rang[q[0]], q[1]]; });
  return K;
}

/* ---------------- formes des modes ---------------- */
/** Par poutre, points [x, ux, uy, uz, θx] (déplacement global et rotation de la section), plus grand déplacement ramené à 1. */
function formeMode3(r, pr, x) {
  function val(d) { return d < 0 ? 0 : (pr.rang[d] >= 0 ? x[pr.rang[d]] : 0); }
  var mx = 0, l = r.poutres.map(function (els) {
    var t = [];
    els.forEach(function (el, k) {
      var q = el.idx.map(val), R = el.R, lo;
      if (el.barre) lo = [0, 1].map(function (b) { var v = q.slice(3 * b, 3 * b + 3); return R.map(function (e) { return e[0] * v[0] + e[1] * v[1] + e[2] * v[2]; }); });
      else lo = [0, 1, 2, 3].map(function (b) { var v = q.slice(3 * b, 3 * b + 3); return b % 2 && el.local[b > 1 ? 1 : 0] ? v : R.map(function (e) { return e[0] * v[0] + e[1] * v[1] + e[2] * v[2]; }); });
      var w = [].concat.apply([], lo).concat(el.gauch ? q.slice(12) : []);
      for (var i = k ? 1 : 0; i <= 4; i++) {
        var tt = i / 4, loc;
        if (el.barre) loc = [0, 1, 2].map(function (c) { return (1 - tt) * w[c] + tt * w[3 + c]; });
        else { var s = formes3(el, tt); loc = ['u', 'v', 'w'].map(function (c) { var z = 0; for (var j = 0; j < w.length; j++) z += s[c][j] * w[j]; return z; }); }
        var gl = [0, 1, 2].map(function (c) { return R[0][c] * loc[0] + R[1][c] * loc[1] + R[2][c] * loc[2]; });
        // rotation de la section autour de l'axe de la poutre (torsion), pour montrer le déversement
        var phi = 0; if (!el.barre) { var sf = formes3(el, tt); for (var jj = 0; jj < w.length; jj++) phi += sf.tx[jj] * w[jj]; }
        mx = Math.max(mx, Math.hypot(gl[0], gl[1], gl[2])); t.push([el.x1 + el.L * tt].concat(gl, [phi]));
      }
    });
    return t;
  });
  // signe : la plus grande composante du plus grand déplacement est positive
  var s = 1, b = 0;
  l.forEach(function (t) { t.forEach(function (g) { var d = Math.hypot(g[1], g[2], g[3]); if (d > b + 1e-9 * mx) { b = d; var c = [g[1], g[2], g[3]].reduce(function (a, v) { return Math.abs(v) > Math.abs(a) ? v : a; }, 0); s = c < 0 ? -1 : 1; } }); });
  return l.map(function (t) { return t.map(function (g) { return [g[0]].concat(g.slice(1).map(function (v) { return mx ? s * v / mx : 0; })); }); });
}

/* ---------------- flambement ---------------- */
function flambement3(m, res, n, nb, forme) {
  var r = reseau3(m, res, { n: n }), pr = preparer3(m, r);
  if (!pr.n) return null;
  var K = raideurs3(m, pr, r);
  var G = matrice3(pr, r, function (el) {
    var p = m.poutres[el.p], Nf = function (x) { return -valeurSpatiale(res, el.p, x, x > el.x1 + el.L / 2 ? 'g' : 'd').N; };
    if (el.barre) return barre3(el, p, Nf(el.L / 2), 0).g;
    return geom3(el, p, function (x) { return valeurSpatiale(res, el.p, x, x > el.x1 + el.L / 2 ? 'g' : 'd'); }, forme);
  });
  var F = factoriserProfil(K);
  if (!F) return { mecanisme: true };
  var v = sousEspace(F, K, G, nb, function (mu, ref) { return mu > 1e-9 * Math.abs(ref); });
  // part de chaque poutre (et de chaque plan) dans le travail des efforts normaux
  function parts(x) {
    var t = m.poutres.map(function () { return [0, 0]; }), s = 0;
    r.els.forEach(function (el, k) {
      var e = G.els[k], w = 0;
      for (var i = 0; i < e.rg.length; i++) if (e.rg[i] >= 0) for (var j = 0; j < e.rg.length; j++) if (e.rg[j] >= 0) w += x[e.rg[i]] * e.k[i][j] * x[e.rg[j]];
      // plan : comparaison des flèches locales v et w dans le mode
      var q = el.idx.map(function (d) { return d < 0 || pr.rang[d] < 0 ? 0 : x[pr.rang[d]]; }), R = el.R, a = 0, b = 0;
      [0, el.barre ? 3 : 6].forEach(function (o) { var g = q.slice(o, o + 3); a += Math.abs(R[1][0] * g[0] + R[1][1] * g[1] + R[1][2] * g[2]); b += Math.abs(R[2][0] * g[0] + R[2][1] * g[1] + R[2][2] * g[2]); });
      t[el.p][0] += w; t[el.p][1] += w * (b > a ? 1 : -1); s += w;
    });
    return t.map(function (q) { return { part: q[0] / s, planZ: q[1] > 0 }; });
  }
  return { r: r, pr: pr, modes: v.map(function (q) { return { lambda: 1 / q.mu, x: q.x }; }), parts: v.length ? parts(v[0].x) : [] };
}
/** Flambement sous le chargement de res (calculerSpatiale). Retourne { ok, message?, modes: [{ lambda, forme }], ecart, poutres }. */
export function flambementSpatial(m, res, o) {
  o = o || {};
  var nb = o.nb || 3, N = res.extremes.map(function (e) { return Math.min(0, e.N.min); }), nmax = Math.max.apply(null, res.extremes.map(function (e) { return Math.max(Math.abs(e.N.max), Math.abs(e.N.min)); }));
  // instabilité possible s'il y a une compression, ou des moments (déversement, torsion)
  var mmax = Math.max.apply(null, res.extremes.map(function (e) { return Math.max(Math.abs(e.MfY.max), Math.abs(e.MfY.min), Math.abs(e.MfZ.max), Math.abs(e.MfZ.min), Math.abs(e.Mt.max), Math.abs(e.Mt.min)); }));
  var ref = Math.max.apply(null, res.bilan.ref.concat([1e-30]));
  if (!(Math.min.apply(null, N) < -1e-9 * Math.max(nmax, 1e-9)) && !(mmax > 1e-9 * ref)) return { ok: false, message: 'Aucune poutre n\'est comprimée ni fléchie : il n\'y a pas de flambement sous ce chargement.' };
  var n = o.n || finesseSpatiale(m.poutres.length), a = flambement3(m, res, n, nb, o.rotations);
  if (a && a.mecanisme) return { ok: false, message: 'Une poutre peut tourner librement sur elle-même ou autour d\'une rotule : bloque la rotation de la poutre (liaison) pour calculer le flambement.' };
  if (!a || !a.modes.length) return { ok: false, message: 'Pas de charge critique trouvée pour ce chargement.' };
  var b = o.n ? null : flambement3(m, res, Math.max(2, Math.round(n / 2)), 1, o.rotations), l1 = a.modes[0].lambda;
  return {
    ok: true, n: n, ecart: b && b.modes && b.modes.length ? Math.abs(b.modes[0].lambda / l1 - 1) : 0,
    modes: a.modes.map(function (q) { return { lambda: q.lambda, forme: formeMode3(a.r, a.pr, q.x) }; }),
    poutres: m.poutres.map(function (p, i) {
      if (!(N[i] < -1e-6 * nmax)) return null;
      var Ncr = -N[i] * l1, q = a.parts[i] || { part: 0 };
      if (q.part < 0.02) return { N: N[i], Ncr: null, Lk: null, part: q.part };
      var I = q.planZ ? p.Iy : p.Iz, Lk = Math.PI * Math.sqrt(p.E * I / Ncr);
      return { N: N[i], Ncr: Ncr, Lk: Lk, rapport: Lk / res.poutres[i].L, elancement: Lk / Math.sqrt(I / p.A), axe: q.planZ ? 'Y' : 'Z', part: q.part };
    })
  };
}

/* ---------------- modes propres ---------------- */
function modes3(m, n, nb, barres) {
  var r = reseau3(m, null, { n: n, barres: barres }), pr = preparer3(m, r);
  if (!pr.n) return null;
  var K = raideurs3(m, pr, r);
  var lin = m.poutres.map(function (p) { return (p.rho || 0) * p.A; });
  (m.masses || []).forEach(function (q) { if (q.p !== undefined) lin[q.p] += q.m; });
  var M = matrice3(pr, r, function (el) {
    var p = m.poutres[el.p], rho = p.rho || 0;
    if (el.barre) return barre3(el, p, 0, lin[el.p]).m;
    return integrer3(el, function () { return [lin[el.p], lin[el.p], lin[el.p], rho * (p.Iy + p.Iz), rho * p.Iz, rho * p.Iy, rho * (p.Iw || 0)]; }, ['u', 'v', 'w', 'tx', 'dv', 'dw', 'dtx']);
  });
  (m.masses || []).forEach(function (q) { if (q.n !== undefined) [0, 1, 2].forEach(function (j) { var k = pr.rang[6 * q.n + j]; if (k >= 0) M.diag.push([k, q.M]); }); });
  var F = factoriserProfil(K), s = 0;
  if (!F) { // ossature libre ou mécanisme : décalage spectral, puis on le retire
    var kd = 0, md = 0;
    K.els.forEach(function (e) { e.rg.forEach(function (a, i) { if (a >= 0) kd += e.k[i][i]; }); });
    M.els.forEach(function (e) { e.rg.forEach(function (a, i) { if (a >= 0) md += e.k[i][i]; }); });
    s = 1e-6 * kd / md;
    F = factoriserProfil(K, s, M);
    if (!F) return null;
  }
  var Ks = s ? { n: K.n, els: K.els.concat(M.els.map(function (e) { return { rg: e.rg, k: e.k.map(function (l) { return l.map(function (v) { return v * s; }); }) }; })), diag: K.diag.concat(M.diag.map(function (q) { return [q[0], q[1] * s]; })) } : K;
  var v = sousEspace(F, Ks, M, nb, function (mu) { return mu > 0; });
  return { r: r, pr: pr, modes: v.map(function (q) { var w2 = 1 / q.mu - s; return { w2: w2, rigide: !!s && w2 < 1e-3 * s + 1e-9, x: q.x }; }) };
}
/** Modes propres. o : { nb, barres (défaut vrai), n }. Retourne { ok, message?, modes: [{ f, rigide, forme }], ecart, masse }. */
export function modesSpatiaux(m, o) {
  o = o || {};
  var nb = o.nb || 6, barres = o.barres !== false, masse = 0, Lp = function (p) { var A = m.noeuds[p.a], B = m.noeuds[p.b]; return Math.hypot(B.x - A.x, B.y - A.y, (B.z || 0) - (A.z || 0)); };
  m.poutres.forEach(function (p) { masse += (p.rho || 0) * p.A * Lp(p); });
  (m.masses || []).forEach(function (q) { masse += q.n !== undefined ? q.M : q.m * Lp(m.poutres[q.p]); });
  if (!(masse > 0)) return { ok: false, message: 'Les poutres n\'ont pas de masse : donne une masse volumique.' };
  var n = o.n || finesseSpatiale(m.poutres.length), a = modes3(m, n, nb, barres);
  if (!a || !a.modes.length) return { ok: false, message: 'Pas de mode propre trouvé.' };
  var f = function (w2) { return Math.sqrt(Math.max(0, w2)) / (2 * Math.PI); }, b = o.n ? null : modes3(m, Math.max(2, Math.round(n / 2)), nb, barres), k = a.modes.findIndex(function (q) { return !q.rigide; });
  return {
    ok: true, n: n, masse: masse, ecart: b && k >= 0 && b.modes[k] ? Math.abs(f(b.modes[k].w2) / f(a.modes[k].w2) - 1) : 0,
    modes: a.modes.map(function (q) { return { f: q.rigide ? 0 : f(q.w2), rigide: q.rigide, forme: formeMode3(a.r, a.pr, q.x) }; })
  };
}
