/* =====================================================================
   Ossatures planes – de l'étude au calcul : ce qui manque, modèle du
   moteur, résultats utiles à l'affichage. Module sans DOM. Unités SI.
   ===================================================================== */
import { section } from '../moteur/sections.js';
import { calculerOssature, valeurPoutre, allongement } from './calcul.js';
import { calculerFlambement, calculerModes } from './propre.js';
import { LIAISONS_OSSATURE, numNoeud, numPoutre, longueurPoutre, chargesAffichees, nomChargement } from './etude.js';

/** Ce qui manque avant de calculer, en une phrase ; '' si tout y est. */
export function manqueOssature(e) {
  if (!e.noeuds.length) return 'Commence par Nouvelle étude.';
  if (!e.poutres.length) return 'Relie les nœuds par des poutres.';
  var s = e.poutres.findIndex(function (p) { return !p.section; });
  if (s >= 0) return 'Choisis la section droite ' + (e.poutres.every(function (p) { return !p.section; }) ? 'des poutres.' : 'de la poutre ' + (s + 1) + '.');
  if (!e.liaisons.length) return 'Ajoute les liaisons avec l\'extérieur.';
  var id = chargesAffichees(e);
  if (!id.length && !e.liaisons.some(function (l) { return ['dep_u', 'dep_v', 'rotation'].indexOf(l.type) >= 0; })) return 'Ajoute des charges' + (e.cas.length > 1 ? ' au ' + nomChargement(e) : '') + '.';
  return '';
}
/** Modèle du moteur pour un cas ou une combinaison. */
export function versMoteurOss(e, idChargement) {
  var kn = function (id) { return numNoeud(e, id) - 1; }, kp = function (id) { return numPoutre(e, id) - 1; };
  return {
    g: e.g,
    masses: e.masses.map(function (q) { return q.noeud ? { n: kn(q.noeud), M: q.valeur } : { p: kp(q.poutre), m: q.valeur }; }),
    noeuds: e.noeuds.map(function (n) { return { x: n.x, y: n.y }; }),
    poutres: e.poutres.map(function (p) {
      var s = section(p.section);
      return { a: kn(p.a), b: kn(p.b), rotA: p.rotA, rotB: p.rotB, E: p.materiau.E, A: s.A, I: s.Iz, vsup: s.vsup, vinf: s.vinf, rho: p.materiau.rho, alpha: p.materiau.alpha || 0 };
    }),
    liaisons: e.liaisons.map(function (l) {
      var n = kn(l.noeud), v = l.valeur;
      switch (l.type) {
        case 'encastrement': return { n: n, u: {}, v: {}, t: {} };
        case 'articulation': return { n: n, u: {}, v: {} };
        case 'appui': return { n: n, v: {} };
        case 'appui_u': return { n: n, u: {} };
        case 'appui_incline': return { n: n, angle: v, v: {} };
        case 'pente_nulle': return { n: n, t: {} };
        case 'dep_u': return { n: n, u: { impose: v } };
        case 'dep_v': return { n: n, v: { impose: v } };
        case 'rotation': return { n: n, t: { impose: v } };
        case 'ressort_u': return { n: n, u: { k: v } };
        case 'ressort_v': return { n: n, v: { k: v } };
        default: return { n: n, t: { k: v } };
      }
    }),
    charges: chargesAffichees(e, idChargement).map(function (q) {
      var c = q.charge;
      if (c.type === 'force') return { type: 'force', n: kn(c.noeud), Fx: c.Fx, Fy: c.Fy, Mz: c.Mz, coef: q.coef };
      if (c.type === 'travee') return { type: 'travee', p: kp(c.poutre), d: c.d, Fx: c.Fx, Fy: c.Fy, Mz: c.Mz, repere: c.repere, coef: q.coef };
      if (c.type === 'poids') return { type: 'poids', coef: q.coef };
      if (c.type === 'temperature') return c.poutre ? { type: 'temperature', p: kp(c.poutre), dT: c.dT, coef: q.coef } : { type: 'temperature', dT: c.dT, coef: q.coef };
      var h = { type: 'repartie', p: kp(c.poutre), coef: q.coef, repere: c.dir === 'perp' ? 'local' : (c.dir === 'proj' ? 'projete' : 'global') };
      if (c.dir === 'x') { h.qx1 = c.q1; h.qx2 = c.q2; } else { h.qy1 = c.q1; h.qy2 = c.q2; }
      if (c.x1 !== null) { h.x1 = c.x1; h.x2 = c.x2; }
      return h;
    })
  };
}
/** Masse de l'ossature (kg). */
export function masseOssature(e) {
  return e.poutres.reduce(function (s, p) { return s + (p.section ? section(p.section).A * longueurPoutre(e, p) * p.materiau.rho : 0); }, 0);
}
/** Résultats : { etat: 'vide' | 'incomplet' | 'erreur' | 'ok', message, mecanisme?, res?, max? }. */
export function resoudreOssature(e, idChargement) {
  var m = manqueOssature(e);
  if (m) return { etat: e.noeuds.length ? 'incomplet' : 'vide', message: m };
  var r;
  try { r = calculerOssature(versMoteurOss(e, idChargement)); } catch (err) { return { etat: 'erreur', message: err.message }; }
  if (!r.ok) return { etat: 'erreur', message: r.message, mecanisme: r.mecanisme };
  return { etat: 'ok', message: '', res: r, max: maxima(e, r) };
}
/** Flambement sous le chargement affiché : { ok, message?, modes, poutres, ecart }. r : résultat de resoudreOssature. */
export function resoudreFlambement(e, r) {
  if (r.etat !== 'ok') return { ok: false, message: r.message };
  return calculerFlambement(r.res.modele, r.res, { nb: 4 });
}
/** Modes propres : les liaisons et les masses suffisent, les charges ne comptent pas. o.barres : barres articulées non découpées. */
export function resoudreModes(e, o) {
  if (!e.poutres.length) return { ok: false, message: e.noeuds.length ? 'Relie les nœuds par des poutres.' : 'Commence par Nouvelle étude.' };
  if (e.poutres.some(function (p) { return !p.section; })) return { ok: false, message: 'Choisis la section droite des poutres.' };
  var m = versMoteurOss(e);
  m.charges = [];
  return calculerModes(m, { nb: 6, barres: !o || o.barres !== false });
}
/** Plus grandes valeurs de l'ossature, avec la poutre (numéro) et l'abscisse. */
function maxima(e, r) {
  var t = { d: { val: -1 }, N: { val: 0 }, T: { val: 0 }, M: { val: 0 }, sigma: { val: 0 }, taux: { val: 0 } };
  r.extremes.forEach(function (x, i) {
    if (x.d.max > t.d.val) t.d = { val: x.d.max, x: x.d.xmax, p: i + 1 };
    ['N', 'T', 'M'].forEach(function (q) {
      [['max', 'xmax'], ['min', 'xmin']].forEach(function (c) { if (Math.abs(x[q][c[0]]) > Math.abs(t[q].val) || !t[q].p) t[q] = { val: x[q][c[0]], x: x[q][c[1]], p: i + 1 }; });
    });
    var s = sigmaPoutre(r, i);
    if (s.val > t.sigma.val || !t.sigma.p) t.sigma = { val: s.val, x: s.x, p: i + 1, signe: s.signe, fibre: s.fibre };
    var k = s.val / e.poutres[i].materiau.sigmaE;
    if (k > t.taux.val || !t.taux.p) t.taux = { val: k, p: i + 1 };
  });
  t.masse = masseOssature(e);
  return t;
}
/** Plus grande contrainte (valeur absolue) d'une poutre : { val, signe, x, fibre }. */
export function sigmaPoutre(r, i) {
  var x = r.extremes[i], b = { val: -1 };
  ['sSup', 'sInf'].forEach(function (f) { [['max', 'xmax'], ['min', 'xmin']].forEach(function (c) { var v = x[f][c[0]]; if (Math.abs(v) > b.val) b = { val: Math.abs(v), signe: v < 0 ? -1 : 1, x: x[f][c[1]], fibre: f }; }); });
  return b;
}
/** Tableau par poutre, pour la notice et la description. */
export function tableauPoutres(e, r) {
  return e.poutres.map(function (p, i) {
    var x = r.extremes[i], a = valeurPoutre(r, i, 0, 'd'), b = valeurPoutre(r, i, r.poutres[i].L, 'g'), s = sigmaPoutre(r, i);
    return { num: i + 1, a: numNoeud(e, p.a), b: numNoeud(e, p.b), No: a.N, Ne: b.N, To: a.T, Te: b.T, Mo: a.M, Me: b.M, N: Math.abs(x.N.max) > Math.abs(x.N.min) ? x.N.max : x.N.min, M: Math.abs(x.M.max) > Math.abs(x.M.min) ? x.M.max : x.M.min, sigma: s.val * s.signe, taux: s.val / p.materiau.sigmaE, allongement: allongement(r, i) };
  });
}
/** Le nœud porte-t-il une liaison ? */
export function estLie(e, id) { return e.liaisons.some(function (l) { return l.noeud === id && LIAISONS_OSSATURE[l.type]; }); }
