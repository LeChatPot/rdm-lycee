/* =====================================================================
   Éléments finis – conduction de la chaleur dans une pièce plane
   (épaisseur t) ou de révolution (axe y vertical, x = rayon).
   Triangles à 6 nœuds, matériau isotrope ; conductivité et capacité
   constantes, ou propres à chaque triangle (pièce en plusieurs matériaux). Régime permanent, ou transitoire (méthode θ en temps).
   Conditions : température imposée, flux imposé, convection
   φ = h (Tf − T), rayonnement vers un milieu infini φ = ε σ (T∞⁴ − T⁴)
   (températures absolues), source dans la matière, source en un point.
   Le rayonnement n'est pas linéaire : à chaque passage, il est remplacé
   par une convection équivalente hr = ε σ (T² + T∞²)(T + T∞), calculée
   avec les températures du passage précédent, jusqu'à ce qu'elles ne
   bougent plus (méthode de Picard).
   Unités d'entrée : mm, °C, W/(m·K), W/(m²·K), W/m², W/m³, J/(m³·K), s.
   Convention : chaleur reçue par la pièce positive. Sans DOM.
   ===================================================================== */
import { renumeroter, matriceProfil } from './solveur.js';
import { facteursForme, matriceEchanges } from './cavite.js';
import { PG, FG, enPointEF } from './elasticite.js';

/* 3 points de Gauss sur un côté à 3 nœuds a, m, b (exact au degré 5) */
var PB = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]].map(function (g) { var s = g[0]; return { w: g[1], N: [s * (s - 1) / 2, 1 - s * s, s * (s + 1) / 2], d: [s - 0.5, -2 * s, s + 0.5] }; });
/** Poids d'intégration : épaisseur en plan, tour complet en révolution. */
function poidsTh(p, x) { return p.type === 'THA' ? 2 * Math.PI * x : p.t; }

/** Calcul. p : { type 'TH' ou 'THA', maillage { noeuds, tri, bord }, lambda, t (mm), rhoc (J/(m³·K)), Q (W/m³),
 *  lambdas et rhocs (facultatifs) : valeurs de chaque triangle, à la place de lambda et rhoc,
 *  imposees [{ n, T }], bords [{ b (côté du maillage), h, Tf, q, eps, Tinf (rayonnement) }], sources [{ n, P (W) }],
 *  transitoire { duree (s), pas, theta, Ti (°C) } ou null }.
 *  Retourne { ok, T, histoire [{ t, T }], qx, qy (W/m², par nœud), entrees [{ b, W }] (chaleur reçue par chaque bord), recu (W aux nœuds imposés) }. */
export const SIGMA = 5.67e-8, ZERO_ABSOLU = 273.15;
export function calculerThermique(p) {
  var m = p.maillage, n = m.noeuds.length, k0 = p.lambda * 1e-3, Q = (p.Q || 0) * 1e-9, rc0 = (p.rhoc || 0) * 1e-9, rc = rc0, tr = p.transitoire || null;
  var fixe = new Map(), Tf = new Float64Array(n);
  (p.imposees || []).forEach(function (q) { if (!fixe.has(q.n)) { fixe.set(q.n, q.T); Tf[q.n] = q.T; } });
  if (!fixe.size && !(p.bords || []).some(function (b) { return b.h > 0 || (b.eps > 0 && !b.cavite); }) && !tr) return { ok: false, message: 'La température n\'est fixée nulle part : impose une température ou pose une convection.' };
  if (tr && !(p.rhocs ? p.rhocs.every(function (v) { return v > 0; }) : rc > 0)) return { ok: false, message: 'Régime transitoire : donne la masse volumique et la capacité thermique du matériau.' };
  // matrices élémentaires : conduction K, capacité C, second membre F
  var el = m.tri.map(function (t, it) {
    var K = [], C = [], F = new Float64Array(6), a, b, k = p.lambdas ? p.lambdas[it] * 1e-3 : k0, rc = p.rhocs ? p.rhocs[it] * 1e-9 : rc0;
    for (a = 0; a < 6; a++) { K.push(new Float64Array(6)); C.push(new Float64Array(6)); }
    PG.forEach(function (q, g) {
      var z = enPointEF(m, t, FG[g]), w = q[2] * z.d * poidsTh(p, z.x);
      for (a = 0; a < 6; a++) { F[a] += w * Q * z.N[a]; for (b = 0; b < 6; b++) { K[a][b] += w * k * (z.gx[a] * z.gx[b] + z.gy[a] * z.gy[b]); C[a][b] += w * rc * z.N[a] * z.N[b]; } }
    });
    return { t: t, K: K, C: C, F: F };
  });
  /** Côté à 3 nœuds : h(T au point de Gauss) en W/(m²·K), apport fixe f (W/m²). */
  function elementBord(o, hDe, fDe) {
    var b = o.b, l = [b.a, b.m, b.b], K = [], F = new Float64Array(3), N = m.noeuds;
    for (var a = 0; a < 3; a++) K.push(new Float64Array(3));
    PB.forEach(function (g) {
      var dx = 0, dy = 0, x = 0;
      for (var i = 0; i < 3; i++) { dx += g.d[i] * N[l[i]].x; dy += g.d[i] * N[l[i]].y; x += g.N[i] * N[l[i]].x; }
      var w = g.w * Math.hypot(dx, dy) * poidsTh(p, x), h = hDe(g, l) * 1e-6, f = fDe(h);
      for (i = 0; i < 3; i++) { F[i] += w * f * g.N[i]; for (var j = 0; j < 3; j++) K[i][j] += w * h * g.N[i] * g.N[j]; }
    });
    return { t: l, K: K, C: null, F: F, bord: o };
  }
  (p.bords || []).forEach(function (o) {
    if (o.eps > 0) return;
    el.push(elementBord(o, function () { return o.h || 0; }, function (h) { return (o.q || 0) * 1e-6 + h * (o.Tf || 0); }));
  });
  var base = el, rayons = (p.bords || []).filter(function (o) { return o.eps > 0 && !o.cavite; }), Fn;
  // rayonnement entre les faces d'une cavité : une enceinte par trou, facettes = cordes des côtés (cavité à droite de a → b)
  var cav = (p.bords || []).filter(function (o) { return o.cavite; }), enceintes = [];
  if (cav.length && p.type === 'THA') return { ok: false, message: 'Le rayonnement dans une cavité n\'est prévu que pour une pièce plane.' };
  cav.forEach(function (o) {
    var g = o.enceinte || 0, E = enceintes.find(function (x) { return x.g === g; });
    if (!E) { E = { g: g, o: [] }; enceintes.push(E); }
    E.o.push(o);
  });
  enceintes.forEach(function (E) {
    var N = m.noeuds, fa = E.o.map(function (o) { return { a: N[o.b.b], b: N[o.b.a] }; });
    E.F = facteursForme(fa, 1, 4).F; E.R = matriceEchanges(E.o.map(function (o) { return o.eps; }), E.F);
  });
  var nonLin = rayons.length > 0 || cav.length > 0;
  /** Éléments de rayonnement avec les températures Tc (convection équivalente), puis second membre. */
  function elementsRayon(Tc) {
    return rayons.map(function (o) {
      var Ti = o.Tinf + ZERO_ABSOLU;
      return elementBord(o, function (g, l) { var Tg = ZERO_ABSOLU; for (var i = 0; i < 3; i++) Tg += g.N[i] * Tc[l[i]]; Tg = Math.max(Tg, 0); return o.eps * SIGMA * (Tg * Tg + Ti * Ti) * (Tg + Ti); }, function (h) { return h * o.Tinf; });
    }).concat(elementsCavite(Tc));
  }
  /** Cavité : q_k = Σ R_kj σ T_j⁴ = R_kk σ (T_k⁴ − T*_k⁴), avec T*_k⁴ = −Σ_{j≠k} R_kj T_j⁴ / R_kk (milieu vu par la facette k),
   *  traité comme le rayonnement vers un milieu à T*_k ; T*_k est remis à jour à chaque passage. */
  function elementsCavite(Tc) {
    var l = [];
    enceintes.forEach(function (E) {
      var T4 = E.o.map(function (o) { var t = (Tc[o.b.a] + 4 * Tc[o.b.m] + Tc[o.b.b]) / 6 + ZERO_ABSOLU; t = Math.max(t, 0); return t * t * t * t; });
      E.o.forEach(function (o, k) {
        var r = E.R[k], d = r[k], s = 0;
        if (!(d > 0)) return;
        for (var j = 0; j < r.length; j++) if (j !== k) s -= r[j] * T4[j];
        var Ti = Math.pow(Math.max(s / d, 0), 0.25), Tic = Ti - ZERO_ABSOLU;
        // h constant sur le côté, pris à sa température moyenne : à convergence, le côté perd exactement R_kk σ L (T_k⁴ − T*_k⁴)
        var Tk = Math.pow(T4[k], 0.25), hk = d * SIGMA * (Tk * Tk + Ti * Ti) * (Tk + Ti);
        l.push(elementBord(o, function () { return hk; }, function (h) { return h * Tic; }));
      });
      // air immobile du trou (NF EN ISO 6946, lame d'air non ventilée) : chaque côté échange avec l'air à Ta sous 2·h_a,
      // ce qui met h_a entre deux faces égales ; Ta = moyenne des côtés pondérée par leur longueur, si bien que l'air
      // ne garde rien : Σ 2 h_a L_k (T_k − Ta) = 0
      var ha = E.o.filter(function (o) { return o.ha > 0; });
      if (!ha.length) return;
      var Lt = 0, Ta = 0;
      ha.forEach(function (o) {
        var l = [o.b.a, o.b.m, o.b.b], N = m.noeuds;
        PB.forEach(function (g) {
          var dx = 0, dy = 0, x = 0, t = 0;
          for (var i = 0; i < 3; i++) { dx += g.d[i] * N[l[i]].x; dy += g.d[i] * N[l[i]].y; x += g.N[i] * N[l[i]].x; t += g.N[i] * Tc[l[i]]; }
          var w = o.ha * g.w * Math.hypot(dx, dy) * poidsTh(p, x); Lt += w; Ta += w * t;
        });
      });
      Ta /= Lt;
      ha.forEach(function (o) { l.push(elementBord(Object.assign({}, o, { air: true }), function () { return 2 * o.ha; }, function (h) { return h * Ta; })); });
    });
    return l;
  }
  /** Chaleur perdue par rayonnement aux nœuds, Σ (K·x − F), avec les éléments l (températures x). */
  function perteRayon(l, x) {
    var y = new Float64Array(n);
    l.forEach(function (e) { e.t.forEach(function (i, a) { var s = -e.F[a]; e.t.forEach(function (j, b) { s += e.K[a][b] * x[j]; }); y[i] += s; }); });
    return y;
  }
  function avecRayonnement(Tc) {
    el = base.concat(elementsRayon(Tc));
    Fn = new Float64Array(n);
    el.forEach(function (e) { e.t.forEach(function (i, a) { Fn[i] += e.F[a]; }); });
    (p.sources || []).forEach(function (s) { Fn[s.n] += s.P; });
  }
  avecRayonnement(new Float64Array(n));
  // numérotation des inconnues
  var rang = renumeroter(n, m.tri), inv = [], eq = new Int32Array(n).fill(-1), ne = 0;
  rang.forEach(function (r, i) { inv[r] = i; });
  inv.forEach(function (i) { if (!fixe.has(i)) eq[i] = ne++; });
  /** Matrice cK·K + cC·C sur les inconnues, et sa part due aux températures imposées. */
  function assembler(cK, cC) {
    var A = matriceProfil(ne, el.map(function (e) { return e.t.map(function (i) { return eq[i]; }); })), g = new Float64Array(ne);
    el.forEach(function (e) {
      e.t.forEach(function (i, a) {
        var r = eq[i]; if (r < 0) return;
        e.t.forEach(function (j, b) { var v = cK * e.K[a][b] + (e.C ? cC * e.C[a][b] : 0), c = eq[j]; if (c < 0) g[r] += v * Tf[j]; else if (c <= r) A.ajouter(r, c, v); });
      });
    });
    return A.factoriser() >= 0 ? null : { A: A, g: g };
  }
  /** y = (cK·K + cC·C) x, sur tous les nœuds. */
  function produit(cK, cC, x) {
    var y = new Float64Array(n);
    el.forEach(function (e) { e.t.forEach(function (i, a) { var s = 0; e.t.forEach(function (j, b) { s += (cK * e.K[a][b] + (e.C ? cC * e.C[a][b] : 0)) * x[j]; }); y[i] += s; }); });
    return y;
  }
  var T = new Float64Array(n), histoire = [], i;
  var passages = 0;
  if (!tr) {
    // départ : moyenne des températures données (air, milieu, températures imposées)
    var connues = rayons.map(function (o) { return o.Tinf; }).concat((p.bords || []).filter(function (o) { return o.h > 0; }).map(function (o) { return o.Tf; }), Array.from(fixe.values()));
    T.fill(connues.length ? connues.reduce(function (s, v) { return s + v; }, 0) / connues.length : 0);
    for (passages = 1; passages <= 200; passages++) {
      if (nonLin) avecRayonnement(T);
      var S = assembler(1, 0);
      if (!S) return { ok: false, message: 'La température n\'est fixée nulle part : impose une température ou pose une convection.' };
      var f = new Float64Array(ne);
      for (i = 0; i < n; i++) if (eq[i] >= 0) f[eq[i]] = Fn[i];
      for (i = 0; i < ne; i++) f[i] -= S.g[i];
      var x = S.A.resoudre(f), T2 = new Float64Array(n), ecart = 0, ampl = 0;
      for (i = 0; i < n; i++) { T2[i] = eq[i] >= 0 ? x[eq[i]] : Tf[i]; ecart = Math.max(ecart, Math.abs(T2[i] - T[i])); ampl = Math.max(ampl, Math.abs(T2[i]) + ZERO_ABSOLU); }
      T = T2;
      if (!nonLin || ecart < 1e-10 * ampl) break;
    }
    if (nonLin) { if (passages > 200) return { ok: false, message: 'Le calcul avec rayonnement ne converge pas : vérifie les températures et les émissivités.' }; avecRayonnement(T); }
    histoire.push({ t: 0, T: T });
  } else {
    // départ de Rannacher : les deux premiers pas en quatre demi-pas implicites (θ = 1), qui amortissent le choc du départ ;
    // ensuite, méthode θ (0,5 : Crank-Nicolson, précise au second ordre)
    var dt = tr.duree / tr.pas, th = tr.theta === undefined ? 0.5 : tr.theta, U = assembler(th, 1 / dt), U1 = th < 1 && tr.pas >= 2 ? assembler(1, 2 / dt) : null;
    if (!U || (th < 1 && tr.pas >= 2 && !U1)) return { ok: false, message: 'Le calcul transitoire a échoué.' };
    for (i = 0; i < n; i++) T[i] = fixe.has(i) ? Tf[i] : tr.Ti;
    histoire.push({ t: 0, T: Float64Array.from(T) });
    var un = function (S, t2, c, d) {
      var y = produit(-(1 - t2), c, T), r = new Float64Array(ne);
      for (i = 0; i < n; i++) if (eq[i] >= 0) r[eq[i]] = y[i] + Fn[i] + (d ? d[i] : 0);
      for (i = 0; i < ne; i++) r[i] -= S.g[i];
      var z = S.A.resoudre(r), N2 = new Float64Array(n);
      for (i = 0; i < n; i++) N2[i] = eq[i] >= 0 ? z[eq[i]] : Tf[i];
      return N2;
    };
    var pasDe = function (S, t2, c) {
      if (!nonLin) { T = un(S, t2, c); return; }
      // rayonnement : méthode θ appliquée à la perte vraie ε σ (T⁴ − T∞⁴) : θ × (perte en fin de pas, hr de fin de pas,
      // refait jusqu'à ce que T ne bouge plus) + (1 − θ) × (perte en début de pas, hr de début de pas)
      var G = T, P0 = t2 < 1 ? perteRayon(elementsRayon(T), T) : null;
      for (var k = 0; k < 50; k++) {
        avecRayonnement(G);
        var d = null;
        if (P0) { var PG = perteRayon(el.slice(base.length), T); d = new Float64Array(n); for (i = 0; i < n; i++) d[i] = (1 - t2) * (PG[i] - P0[i]); }
        var A2 = assembler(t2, c), N2 = un(A2, t2, c, d), ecart = 0, ampl = 0;
        for (i = 0; i < n; i++) { ecart = Math.max(ecart, Math.abs(N2[i] - G[i])); ampl = Math.max(ampl, Math.abs(N2[i]) + ZERO_ABSOLU); }
        G = N2; passages++;
        if (ecart < 1e-9 * ampl) break;
      }
      T = G;
    };
    for (var s = 1; s <= tr.pas; s++) {
      if (U1 && s <= 2) { pasDe(U1, 1, 2 / dt); pasDe(U1, 1, 2 / dt); } else pasDe(U, th, 1 / dt);
      histoire.push({ t: s * dt, T: T });
    }
    if (nonLin) avecRayonnement(T);
  }
  // chaleur reçue aux nœuds imposés (régime permanent) : K·T − F
  var recu = null;
  if (!tr) { var KT = produit(1, 0, T); recu = new Float64Array(n); fixe.forEach(function (v, j) { recu[j] = KT[j] - Fn[j]; }); }
  var entrees = el.filter(function (e) { return e.bord; }).map(function (e) { var W = 0; e.t.forEach(function (j, a) { var s = e.F[a]; e.t.forEach(function (q, b) { s -= e.K[a][b] * T[q]; }); W += s; }); return e.bord.air ? { b: e.bord.b, W: W, air: true } : { b: e.bord.b, W: W }; });
  var fl = flux(p, m, T);
  return { ok: true, type: p.type, T: T, histoire: histoire, passages: passages, qx: fl.qx, qy: fl.qy, entrees: entrees, recu: recu, source: el.reduce(function (a, e) { return e.bord ? a : a + e.F.reduce(function (s, v) { return s + v; }, 0); }, 0) + (p.sources || []).reduce(function (a, s) { return a + s.P; }, 0), noeuds: n, triangles: m.tri.length };
}
/** Densité de flux −λ grad T (W/m²) par nœud : moyenne des triangles voisins (chacun avec sa conductivité). */
export function flux(p, m, T) {
  var n = m.noeuds.length, qx = new Float64Array(n), qy = new Float64Array(n), c = new Float64Array(n), L = [[0, 0], [1, 0], [0, 1], [0.5, 0], [0.5, 0.5], [0, 0.5]];
  m.tri.forEach(function (t, it) {
    var lam = p.lambdas ? p.lambdas[it] : p.lambda;
    L.forEach(function (q, a) {
      var r = q[0], s = q[1], u = 1 - r - s, f = { N: null, r: [1 - 4 * u, 4 * r - 1, 0, 4 * (u - r), 4 * s, -4 * s], s: [1 - 4 * u, 0, 4 * s - 1, -4 * r, 4 * r, 4 * (u - s)] }, xr = 0, xs = 0, yr = 0, ys = 0, i, N = m.noeuds;
      for (i = 0; i < 6; i++) { xr += f.r[i] * N[t[i]].x; xs += f.s[i] * N[t[i]].x; yr += f.r[i] * N[t[i]].y; ys += f.s[i] * N[t[i]].y; }
      var d = xr * ys - xs * yr, gx = 0, gy = 0;
      for (i = 0; i < 6; i++) { gx += (f.r[i] * ys - f.s[i] * yr) / d * T[t[i]]; gy += (f.s[i] * xr - f.r[i] * xs) / d * T[t[i]]; }
      qx[t[a]] -= lam * gx * 1e3; qy[t[a]] -= lam * gy * 1e3; c[t[a]] += 1;
    });
  });
  for (var i = 0; i < n; i++) { qx[i] /= c[i]; qy[i] /= c[i]; }
  return { qx: qx, qy: qy };
}
