/* =====================================================================
   Sections en plusieurs matériaux : section homogénéisée (coefficient
   d'équivalence n = E / E de référence), contraintes dans chaque
   matériau, béton armé fissuré (béton tendu négligé). Sans DOM.
   Longueurs en mm, modules en MPa, efforts en N et N·mm.
   ---------------------------------------------------------------------
   Chaque contour plein porte un matériau (c.mat). Un contour plein posé
   DANS un autre (armature dans le béton, plat d'acier encastré dans le
   bois) remplace la matière du dessous : il compte pour (E − E du
   dessous). Un trou retire la matière du contour qui le contient.
   Hypothèses : sections planes (Navier-Bernoulli), adhérence parfaite
   entre les matériaux, comportement élastique linéaire.
   ===================================================================== */
import { ligneBrisee, dansLigne, integralesContour } from './geometrie.js';

/* ---------------- matériaux (E en MPa, f : résistance caractéristique en MPa) ---------------- */
export const MATERIAUX_SECTION = {
  // E = 210 000 MPa : NF EN 1993-1-1 § 3.2.6 ; fy (t ≤ 40 mm) : NF EN 1993-1-1 tableau 3.1
  S235: { nom: 'Acier S235', nature: 'acier', E: 210000, f: 235, nomF: 'fy', source: 'NF EN 1993-1-1 (§ 3.2.6, tab. 3.1)' },
  S355: { nom: 'Acier S355', nature: 'acier', E: 210000, f: 355, nomF: 'fy', source: 'NF EN 1993-1-1 (§ 3.2.6, tab. 3.1)' },
  // Es = 200 000 MPa : NF EN 1992-1-1 § 3.2.7 (4) ; fyk = 500 MPa : nuance B500 (NF EN 1992-1-1 annexe C, NF EN 10080)
  B500: { nom: 'Armature B500', nature: 'acier', E: 200000, f: 500, nomF: 'fyk', source: 'NF EN 1992-1-1 (§ 3.2.7, annexe C)' },
  // Ecm et fck : NF EN 1992-1-1 tableau 3.1
  C25: { nom: 'Béton C25/30', nature: 'beton', E: 31000, f: 25, nomF: 'fck', source: 'NF EN 1992-1-1 (tab. 3.1)' },
  C30_37: { nom: 'Béton C30/37', nature: 'beton', E: 33000, f: 30, nomF: 'fck', source: 'NF EN 1992-1-1 (tab. 3.1)' },
  // E0,mean et fm,k : NF EN 338 tableau 1
  C24: { nom: 'Bois massif C24', nature: 'bois', E: 11000, f: 24, nomF: 'fm,k', source: 'NF EN 338 (tab. 1)' },
  C30: { nom: 'Bois massif C30', nature: 'bois', E: 12000, f: 30, nomF: 'fm,k', source: 'NF EN 338 (tab. 1)' },
  // E0,g,mean et fm,g,k : NF EN 14080 tableau 5
  GL24h: { nom: 'Lamellé-collé GL24h', nature: 'bois', E: 11500, f: 24, nomF: 'fm,g,k', source: 'NF EN 14080 (tab. 5)' },
  GL28h: { nom: 'Lamellé-collé GL28h', nature: 'bois', E: 12600, f: 28, nomF: 'fm,g,k', source: 'NF EN 14080 (tab. 5)' },
  // E : NF EN 1999-1-1 § 3.2.5 ; f0 indicative (profilé filé 6060 T6)
  ALU: { nom: 'Aluminium 6060 T6', nature: 'alu', E: 70000, f: 140, nomF: 'f0', indicatif: true, source: 'NF EN 1999-1-1 (§ 3.2.5, tab. 3.2b) — f0 indicative' }
};
/* Module de cisaillement G (MPa), pour la torsion et l'effort tranchant (comme la page Ossatures 3D) :
   acier, armatures et aluminium G = E / (2(1 + ν)) avec ν = 0,3 (NF EN 1993-1-1 § 3.2.6, NF EN 1999-1-1 § 3.2.5) ;
   béton non fissuré ν = 0,2 (NF EN 1992-1-1 § 3.1.3 (4)) ;
   bois : Gmean = 690 MPa pour C24 (NF EN 338 tab. 1), Gg,mean = 650 MPa pour GL24h (NF EN 14080 tab. 5).
   C30 et GL28h : valeurs à relire dans la norme, marquées indicatives. */
var CISAILLEMENT = { S235: { nu: 0.3 }, S355: { nu: 0.3 }, B500: { nu: 0.3 }, ALU: { nu: 0.3 }, C25: { nu: 0.2 }, C30_37: { nu: 0.2 },
  C24: { G: 690, source: 'NF EN 338 (tab. 1)' }, GL24h: { G: 650, source: 'NF EN 14080 (tab. 5)' },
  C30: { G: 750, indicatif: true, source: 'NF EN 338 (tab. 1), valeur à relire' }, GL28h: { G: 650, indicatif: true, source: 'NF EN 14080 (tab. 5), valeur à relire' } };
Object.keys(CISAILLEMENT).forEach(function (k) {
  var c = CISAILLEMENT[k], m = MATERIAUX_SECTION[k];
  m.G = c.G || +(m.E / (2 * (1 + c.nu))).toPrecision(6);
  m.sourceG = c.source || (c.nu === 0.2 ? 'NF EN 1992-1-1 (§ 3.1.3), ν = 0,2' : (m.nature === 'alu' ? 'NF EN 1999-1-1 (§ 3.2.5)' : 'NF EN 1993-1-1 (§ 3.2.6)') + ', ν = 0,3');
  m.indicatifG = !!c.indicatif;
});
export function materiauSection(code) { var m = MATERIAUX_SECTION[code]; if (!m) throw new Error('Matériau inconnu : ' + code); return m; }
/** Vrai si la section a des matériaux (au moins un contour plein porte c.mat). */
export function estMixte(s) { return s.contours.some(function (c) { return !c.trou && c.mat; }); }

/* ---------------- géométrie : qui est dans qui ---------------- */
function polyM(c) { return ligneBrisee(c, 12); }
function aire(l) { var s = 0; l.forEach(function (p, i) { var q = l[(i + 1) % l.length]; s += p.x * q.y - q.x * p.y; }); return Math.abs(s / 2); }
/** Pour chaque contour : le plein le plus petit qui le contient (−1 si aucun). */
function parents(s) {
  var L = s.contours.map(polyM), a = L.map(aire);
  return s.contours.map(function (c, k) {
    var best = -1, p = L[k];
    // point de test : milieu d'un côté, un peu à l'intérieur n'est pas utile : tous les points du contour doivent être dedans
    s.contours.forEach(function (d, j) { if (j === k || d.trou || a[j] <= a[k]) return; if (p.every(function (q) { return dansLigne(L[j], q.x, q.y) || surBord(L[j], q); }) && (best < 0 || a[j] < a[best])) best = j; });
    return best;
  });
}
function surBord(l, p) {
  for (var i = 0; i < l.length; i++) { var a = l[i], b = l[(i + 1) % l.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < 1e-6 * (Math.abs(dx) + Math.abs(dy) + 1)) return true; }
  return false;
}
/** Matériau de chaque contour plein et module « vu » par chaque contour (E du plein, ou du plein qui contient le trou). */
function modules(s) {
  var P = parents(s), E = s.contours.map(function (c, k) { return c.trou ? null : materiauSection(c.mat).E; });
  return s.contours.map(function (c, k) {
    var Ep = P[k] >= 0 ? E[P[k]] : 0;
    return { parent: P[k], E: c.trou ? 0 : E[k], poids: c.trou ? -Ep : E[k] - Ep, mat: c.trou ? (P[k] >= 0 ? s.contours[P[k]].mat : null) : c.mat };
  });
}
/** Vérifie une section mixte : chaque plein a un matériau ; deux pleins sont côte à côte ou l'un dans l'autre ; chaque trou est dans un plein. */
export function verifierMixte(s) {
  var pleins = s.contours.filter(function (c) { return !c.trou; });
  if (pleins.some(function (c) { return !c.mat || !MATERIAUX_SECTION[c.mat]; })) return 'Donne un matériau à chaque contour plein.';
  var L = s.contours.map(polyM), P = parents(s);
  for (var i = 0; i < s.contours.length; i++) {
    if (s.contours[i].trou && P[i] < 0) return 'Trou : il doit être entièrement dans une matière.';
    for (var j = i + 1; j < s.contours.length; j++) {
      if (P[i] === j || P[j] === i) continue;
      // ni l'un dans l'autre : ils ne doivent pas se recouvrir
      var dedans = L[i].some(function (q) { return dansLigne(L[j], q.x, q.y) && !surBord(L[j], q); }) || L[j].some(function (q) { return dansLigne(L[i], q.x, q.y) && !surBord(L[i], q); });
      if (dedans && !(s.contours[i].trou || s.contours[j].trou)) return 'Deux matières se recouvrent en partie : place-les côte à côte, ou l\'une entièrement dans l\'autre.';
    }
  }
  return '';
}

/* ---------------- section homogénéisée ---------------- */
/** Caractéristiques homogénéisées (dans le matériau de référence) : mêmes champs que caracteristiques(), plus
 *  { ref, Eref, n : { code: n }, parts : [{ k, mat, poids }], EA, EIz, EIy } ; ref : code du matériau de référence (le premier par défaut). */
export function homogeneiser(s, ref) {
  var M = modules(s), refCode = ref && MATERIAUX_SECTION[ref] ? ref : s.contours.find(function (c) { return !c.trou; }).mat, Er = MATERIAUX_SECTION[refCode].E;
  var t = { A: 0, Sx: 0, Sy: 0, Ixx: 0, Iyy: 0, Ixy: 0 };
  s.contours.forEach(function (c, k) { var w = M[k].poids / Er, g = integralesContour(c); Object.keys(t).forEach(function (q) { t[q] += w * g[q]; }); });
  var x = t.Sx / t.A, y = t.Sy / t.A, Iz = t.Iyy - t.A * y * y, Iy = t.Ixx - t.A * x * x, Iyz = t.Ixy - t.A * x * y;
  var moy = (Iz + Iy) / 2, dem = Math.hypot((Iz - Iy) / 2, Iyz), alpha = dem < 1e-9 * moy ? 0 : 0.5 * Math.atan2(-2 * Iyz, Iz - Iy);
  var pts = []; s.contours.forEach(function (c) { if (!c.trou) polyM(c).forEach(function (p) { pts.push(p); }); });
  var ext = function (f) { return Math.max.apply(null, pts.map(f)); }, n = {};
  s.contours.forEach(function (c) { if (!c.trou) n[c.mat] = MATERIAUX_SECTION[c.mat].E / Er; });
  var r = { mixte: true, ref: refCode, Eref: Er, n: n, A: t.A, x: x, y: y, Iz: Iz, Iy: Iy, Iyz: Math.abs(Iyz) < 1e-9 * moy ? 0 : Iyz, I1: moy + dem, I2: moy - dem, alpha: Math.abs(alpha) < 1e-9 ? 0 : alpha,
    haut: ext(function (p) { return p.y; }) - y, bas: ext(function (p) { return -p.y; }) + y, droite: ext(function (p) { return p.x; }) - x, gauche: ext(function (p) { return -p.x; }) + x, modules: M };
  r.WelZ = Iz / Math.max(r.haut, r.bas); r.WelY = Iy / Math.max(r.droite, r.gauche); r.iz = Math.sqrt(Iz / t.A); r.iy = Math.sqrt(Iy / t.A);
  r.EA = Er * t.A; r.EIz = Er * Iz; r.EIy = Er * Iy;
  // aire réelle de chaque matériau (sans les inserts ni les trous qu'il contient)
  r.aires = {}; s.contours.forEach(function (c, k) { if (c.trou) return; var a = integralesContour(c).A; s.contours.forEach(function (d, j) { if (M[j].parent === k) a -= integralesContour(d).A; }); r.aires[c.mat] = (r.aires[c.mat] || 0) + a; });
  return r;
}
/** Points du bord de la matière d'un contour plein k : son contour, et ceux qu'il contient directement (inserts, trous). */
function bordMatiere(s, h, k) {
  var l = polyM(s.contours[k]).slice();
  s.contours.forEach(function (c, j) { if (h.modules[j].parent === k) polyM(c).forEach(function (p) { l.push(p); }); });
  return l;
}
/** Bord de chaque matériau (pour ses contraintes) : [{ mat, nom, n, f, nomF, pts: [{x, y}] }], un élément par matériau. */
export function bordsParMateriau(s, h) {
  var parMat = {};
  s.contours.forEach(function (c, k) {
    if (c.trou) return;
    var m = MATERIAUX_SECTION[c.mat], q = parMat[c.mat] || (parMat[c.mat] = { mat: c.mat, nom: m.nom, n: h.n[c.mat], f: m.f, nomF: m.nomF, pts: [] });
    bordMatiere(s, h, k).forEach(function (p) { q.pts.push(p); });
  });
  return Object.keys(parMat).map(function (k) { return parMat[k]; });
}
/** Contraintes normales (MPa) de la section homogénéisée : efforts { N (N), Mz, My (N·mm) }, mêmes conventions que la page
 *  (σ = N/A − y·Mz/Iz en section symétrique). Retourne par matériau { mat, nom, n, max, min, ou } et la fonction sigma(x, y, mat). */
export function contraintesMixtes(s, h, e) {
  var D = h.Iy * h.Iz - h.Iyz * h.Iyz, Mz = e.Mz || 0, My = e.My || 0, b = (-Mz * h.Iy + My * h.Iyz) / D, a = (-My * h.Iz + Mz * h.Iyz) / D, N0 = (e.N || 0) / h.A;
  var sh = function (x, y) { return N0 + a * (x - h.x) + b * (y - h.y); }, parMat = {};
  s.contours.forEach(function (c, k) {
    if (c.trou) return;
    var n = h.n[c.mat], q = parMat[c.mat] || (parMat[c.mat] = { mat: c.mat, nom: MATERIAUX_SECTION[c.mat].nom, n: n, max: -Infinity, min: Infinity });
    bordMatiere(s, h, k).forEach(function (p) { var v = n * sh(p.x, p.y); if (v > q.max) { q.max = v; q.ouMax = p; } if (v < q.min) { q.min = v; q.ouMin = p; } });
  });
  return { materiaux: Object.keys(parMat).map(function (k) { return parMat[k]; }), sigma: function (x, y, mat) { return h.n[mat] * sh(x, y); } };
}

/* ---------------- béton armé fissuré ---------------- */
/** Partie d'un polygone où (y − y0)·sens > 0 : aire, ∫(y − y0), ∫(y − y0)². */
function demiPlan(l, y0, sens) {
  var r = [];
  l.forEach(function (p, i) { var q = l[(i + 1) % l.length], a = (p.y - y0) * sens, b = (q.y - y0) * sens; if (a >= 0) r.push(p); if ((a >= 0) !== (b >= 0)) { var t = a / (a - b); r.push({ x: p.x + (q.x - p.x) * t, y: y0 }); } });
  var A = 0, S = 0, I = 0;
  r.forEach(function (p, i) { var q = r[(i + 1) % r.length], c = p.x * q.y - q.x * p.y, y1 = p.y - y0, y2 = q.y - y0, cc = p.x * y2 - q.x * y1; A += c / 2; S += cc * (y1 + y2) / 6; I += cc * (y1 * y1 + y1 * y2 + y2 * y2) / 12; });
  var sg = A < 0 ? -1 : 1;
  return { A: sg * A, S: sg * S, I: sg * I };
}
/** Intégrales d'un contour du côté (y − y0)·sens > 0 : A, S = ∫(y − y0), I = ∫(y − y0)² ; exactes si le contour est tout d'un côté. */
function partieM(c, y0, sens) {
  var l = polyM(c), ys = l.map(function (p) { return (p.y - y0) * sens; });
  if (Math.min.apply(null, ys) >= 0) { var g = integralesContour(c); return { A: g.A, S: g.Sy - y0 * g.A, I: g.Iyy - 2 * y0 * g.Sy + y0 * y0 * g.A }; }
  if (Math.max.apply(null, ys) <= 0) return { A: 0, S: 0, I: 0 };
  return demiPlan(ligneBrisee(c, 90), y0, sens);
}
/** Flexion simple (moment Mz, N = 0) d'une section avec béton : le béton tendu ne compte pas.
 *  Retourne { y0 (axe neutre), x (hauteur comprimée), EI, Ifiss (dans le matériau de référence), sigma(x, y, mat), materiaux }. */
export function fissurer(s, h, Mz) {
  if (!s.contours.some(function (c) { return !c.trou && MATERIAUX_SECTION[c.mat].nature === 'beton'; })) throw new Error('Il n’y a pas de béton dans cette section.');
  if (!Mz) throw new Error('Donne un moment de flexion Mfz pour trouver l’axe neutre.');
  var M = h.modules, sens = Mz > 0 ? 1 : -1; // Mz > 0 comprime le haut (σ = −y·Mz/I)
  // module effectif d'une matière d'un côté de l'axe : 0 pour le béton tendu
  var Eeff = function (mat, comprime) { if (!mat) return 0; var m = MATERIAUX_SECTION[mat]; return m.nature === 'beton' && !comprime ? 0 : m.E; };
  function somme(y0, cle) {
    var t = 0;
    s.contours.forEach(function (c, k) {
      var p = M[k].parent, mp = p >= 0 ? s.contours[p].mat : null;
      [true, false].forEach(function (comp) {
        var w = (c.trou ? 0 : Eeff(c.mat, comp)) - Eeff(mp, comp);
        if (w) t += w * partieM(c, y0, comp ? sens : -sens)[cle];
      });
    });
    return t;
  }
  var ys = []; s.contours.forEach(function (c) { polyM(c).forEach(function (p) { ys.push(p.y); }); });
  var lo = Math.min.apply(null, ys), hi = Math.max.apply(null, ys), f = function (y0) { return somme(y0, 'S'); };
  // f décroît quand l'axe monte (sens = 1) : on cherche f = 0
  var a = lo, b = hi, fa = f(a);
  for (var k = 0; k < 100; k++) { var m = (a + b) / 2, fm = f(m); if ((fm > 0) === (fa > 0)) { a = m; fa = fm; } else b = m; }
  var y0 = (a + b) / 2, EI = somme(y0, 'I'), Er = h.Eref;
  var sigma = function (x, y, mat) { var mm = MATERIAUX_SECTION[mat], v = -Mz * mm.E * (y - y0) / EI; return mm.nature === 'beton' && v > 0 ? 0 : v; };
  var parMat = {};
  s.contours.forEach(function (c, k) {
    if (c.trou) return;
    var q = parMat[c.mat] || (parMat[c.mat] = { mat: c.mat, nom: MATERIAUX_SECTION[c.mat].nom, n: MATERIAUX_SECTION[c.mat].E / Er, max: -Infinity, min: Infinity });
    bordMatiere(s, h, k).forEach(function (p) { var v = sigma(p.x, p.y, c.mat); if (v > q.max) { q.max = v; q.ouMax = p; } if (v < q.min) { q.min = v; q.ouMin = p; } });
  });
  return { y0: y0, x: sens > 0 ? hi - y0 : y0 - lo, EI: EI, Ifiss: EI / Er, sigma: sigma, materiaux: Object.keys(parMat).map(function (q) { return parMat[q]; }) };
}
