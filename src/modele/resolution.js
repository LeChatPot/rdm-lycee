/* =====================================================================
   Passage de l'étude au moteur de calcul, et lecture des résultats aux
   nœuds de l'étude. Le moteur n'est pas modifié. Module sans DOM.
   ===================================================================== */
import M from '../moteur/index.js';
import { longueur, numero, noeud, sectionElement, LIAISONS } from './etude.js';

/** Ce qu'il reste à faire avant de pouvoir calculer (dans l'ordre de la démarche). */
export function manques(e) {
  var r = [];
  if (e.noeuds.length < 2) return ['les nœuds (Nouvelle étude)'];
  if (!e.section) r.push('la section droite');
  if (!e.liaisons.some(function (l) { return l.type !== 'rotule'; })) r.push('les liaisons');
  var charge = e.charges.length || e.liaisons.some(function (l) { return (l.type === 'deplacement' || l.type === 'rotation') && l.valeur; });
  if (!charge) r.push('les charges');
  return r;
}

/** Modèle du moteur (abscisses ramenées à 0). */
export function versMoteur(e) {
  var s = M.section(e.section), x0 = e.noeuds[0].x;
  var pos = function (id) { return noeud(e, id).x - x0; };
  var charges = [];
  e.charges.forEach(function (c) {
    if (c.type === 'force') {
      if (c.Fy) charges.push({ type: 'force', x: pos(c.noeud), F: c.Fy });
      if (c.Mz) charges.push({ type: 'couple', x: pos(c.noeud), M: c.Mz });
    } else if (c.type === 'poids_propre') charges.push({ type: 'poids_propre' });
    else charges.push({ type: 'repartie', x1: pos(c.origine), x2: pos(c.extremite), p1: c.p1, p2: c.p2 });
  });
  var troncons = [];
  for (var i = 0; i < e.noeuds.length - 1; i++) {
    var q = sectionElement(e, i);
    if (q === e.section) continue;
    var t = M.section(q);
    troncons.push({ x1: e.noeuds[i].x - x0, x2: e.noeuds[i + 1].x - x0, Iz: t.Iz, A: t.A, vsup: t.vsup, vinf: t.vinf });
  }
  return {
    troncons: troncons, L: longueur(e), E: e.materiau.E, rho: e.materiau.rho, g: e.g,
    Iz: s.Iz, A: s.A, vsup: s.vsup, vinf: s.vinf,
    appuis: e.liaisons.map(function (l) { return { type: l.type, x: pos(l.noeud), valeur: l.valeur }; }),
    charges: charges
  };
}

/** La poutre, supposée indéformable, peut-elle bouger ? (statique pure, sans raideur)
 *  Inconnues : v et pente de chaque tronçon entre rotules. */
export function estMecanisme(e) {
  var L = longueur(e), x0 = e.noeuds[0].x;
  var rot = e.liaisons.filter(function (l) { return l.type === 'rotule'; }).map(function (l) { return (noeud(e, l.noeud).x - x0) / L; })
    .sort(function (a, b) { return a - b; });
  var nt = rot.length + 1, n = 2 * nt, eq = [];
  function ligne() { return new Array(n).fill(0); }
  rot.forEach(function (x, i) { var q = ligne(); q[2 * i] = 1; q[2 * i + 1] = x; q[2 * i + 2] = -1; q[2 * i + 3] = -x; eq.push(q); });
  e.liaisons.forEach(function (l) {
    var g = LIAISONS[l.type].groupe, x = (noeud(e, l.noeud).x - x0) / L;
    if (g === 'r') return;
    var t = rot.filter(function (r) { return r < x - 1e-12; }).length;
    var q;
    if (/v/.test(g)) { q = ligne(); q[2 * t] = 1; q[2 * t + 1] = x; eq.push(q); }
    if (/t/.test(g)) { q = ligne(); q[2 * t + 1] = 1; eq.push(q); }
  });
  var rang = 0;
  for (var c = 0; c < n; c++) {
    var p = -1, best = 1e-9;
    for (var i = rang; i < eq.length; i++) if (Math.abs(eq[i][c]) > best) { best = Math.abs(eq[i][c]); p = i; }
    if (p < 0) continue;
    var tmp = eq[p]; eq[p] = eq[rang]; eq[rang] = tmp;
    for (i = rang + 1; i < eq.length; i++) {
      var f = eq[i][c] / eq[rang][c];
      for (var j = c; j < n; j++) eq[i][j] -= f * eq[rang][j];
    }
    rang += 1;
  }
  return rang < n;
}

/** Résout l'étude. Retourne { etat: 'incomplet' | 'mecanisme' | 'erreur' | 'ok', message, ... } */
export function resoudre(e) {
  var m = manques(e);
  if (m.length) return { etat: 'incomplet', manques: m, message: 'Pour calculer, il manque : ' + m.join(', ') + '.' };
  var r;
  try { r = M.calculer(versMoteur(e)); } catch (err) { return { etat: 'erreur', message: err.message }; }
  if (!r.ok) {
    if (r.hypostatique && !estMecanisme(e)) {
      return { etat: 'erreur', message: 'Le calcul est impossible : deux nœuds sont trop proches ou un appui élastique est beaucoup trop raide. Écarte les nœuds ou diminue la raideur.' };
    }
    return { etat: r.hypostatique ? 'mecanisme' : 'erreur', message: r.erreurs.join(' ') };
  }
  var x0 = e.noeuds[0].x, L = longueur(e);
  function valeur(x, cote) { var o = r.valeurEn(x - x0, cote); o.x = x; return o; }
  function pres(a, b) { return Math.abs(a - b) <= 2e-7; }
  var noeuds = e.noeuds.map(function (n, i) {
    var g = valeur(n.x, 'g'), d = valeur(n.x, 'd');
    if (i === 0) g = d;
    if (i === e.noeuds.length - 1) d = g;
    var rea = r.reactions.find(function (q) { return pres(q.x, n.x - x0); });
    return {
      id: n.id, numero: i + 1, x: n.x, v: d.v, thG: g.th, thD: d.th,
      rotule: e.liaisons.some(function (l) { return l.noeud === n.id && l.type === 'rotule'; }),
      gauche: i > 0 ? g : null, droite: i < e.noeuds.length - 1 ? d : null,
      reaction: rea ? { Fy: rea.porteV ? rea.Fy : null, Mz: rea.porteT ? rea.Mz : null } : null
    };
  });
  var ext = {};
  ['v', 'th', 'T', 'Mf'].forEach(function (k) {
    var q = r.extrema[k];
    ext[k] = { max: q.max, xmax: q.xmax + x0, min: q.min, xmin: q.xmin + x0 };
  });
  // σsup = −vsup·Mf/Iz ; σinf = vinf·Mf/Iz : mêmes positions que les extrêmes de Mf
  var mod = versMoteur(e);
  var sig = function (Mf, v) { return Mf * v / mod.Iz; };
  ext.sSup = { max: sig(-ext.Mf.min, mod.vsup), xmax: ext.Mf.xmin, min: sig(-ext.Mf.max, mod.vsup), xmin: ext.Mf.xmax };
  ext.sInf = { max: sig(ext.Mf.max, mod.vinf), xmax: ext.Mf.xmax, min: sig(ext.Mf.min, mod.vinf), xmin: ext.Mf.xmin };
  // sections différentes : les extrêmes de contrainte ne sont plus forcément à ceux de Mf
  if (mod.troncons.length) ['sSup', 'sInf'].forEach(function (k) { var z = r.extrema[k]; ext[k] = { max: z.max, xmax: z.xmax + x0, min: z.min, xmin: z.xmin + x0 }; });
  function abs(q) { return Math.abs(q.max) >= Math.abs(q.min) ? { val: q.max, x: q.xmax } : { val: q.min, x: q.xmin }; }
  ['v', 'th', 'T', 'Mf', 'sSup', 'sInf'].forEach(function (k) { ext[k].abs = abs(ext[k]); });
  var ech = Object.assign({}, r.echantillons, { x: r.echantillons.x.map(function (x) { return x + x0; }) });
  var f = ext.v.abs, ref = longueurReference(e, f.x), rapport = null;
  // arrondi à l'entier inférieur : L/299,6 s'affiche L/299 et non L/300
  if (ref && Math.abs(f.val) > 1e-9) rapport = { n: Math.floor(ref.L / Math.abs(f.val)), L: ref.L, type: ref.type };
  return {
    etat: 'ok', message: '', L: L, rapport: rapport, noeuds: noeuds, extrema: ext, echantillons: ech, valeur: valeur,
    equilibre: r.equilibre, avertissements: r.avertissements,
    sigmaMax: Math.max(Math.abs(ext.sSup.abs.val), Math.abs(ext.sInf.abs.val)), moteur: r
  };
}

/** Masse de la poutre (kg). */
export function massePoutre(e) {
  var m = 0;
  for (var i = 0; i < e.noeuds.length - 1; i++) m += M.section(sectionElement(e, i)).A * e.materiau.rho * (e.noeuds[i + 1].x - e.noeuds[i].x);
  return m;
}

/** Longueur de référence de la flèche en x : travée entre deux appuis, ou console. */
export function longueurReference(e, x) {
  var ap = e.noeuds.filter(function (n) { return e.liaisons.some(function (l) { return l.noeud === n.id && /v/.test(LIAISONS[l.type].groupe); }); }).map(function (n) { return n.x; });
  if (!ap.length) return null;
  var x0 = e.noeuds[0].x, x1 = e.noeuds[e.noeuds.length - 1].x;
  if (x < ap[0]) return { L: ap[0] - x0, type: 'console' };
  if (x > ap[ap.length - 1]) return { L: x1 - ap[ap.length - 1], type: 'console' };
  for (var i = 1; i < ap.length; i++) if (x <= ap[i]) return { L: ap[i] - ap[i - 1], type: 'travée' };
  return null;
}

/** Valeurs en un point : une seule ligne, ou deux si une grandeur saute (force, couple, rotule). */
export function valeursEnUnPoint(res, x) {
  var g = res.valeur(x, 'g'), d = res.valeur(x, 'd');
  var saut = ['T', 'Mf', 'th', 'sSup'].some(function (k) {
    var ech = Math.max(Math.abs(res.extrema[k].max), Math.abs(res.extrema[k].min)) || 1;
    return Math.abs(g[k] - d[k]) > 1e-6 * ech;
  });
  return saut ? [{ cote: 'à gauche', v: g }, { cote: 'à droite', v: d }] : [{ cote: '', v: d }];
}
