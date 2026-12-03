/* =====================================================================
   Charge variable placée travée par travée (cas de charges alternés).
   Une charge d'exploitation uniforme q peut être présente ou absente sur
   chaque travée. Le calcul est linéaire : un calcul avec les charges
   permanentes seules, puis un calcul par travée chargée seule ; en chaque
   abscisse, la valeur la plus grande est obtenue en chargeant les travées
   dont l'effet y est positif, la plus petite en chargeant celles dont
   l'effet est négatif (enveloppe exacte des 2ⁿ dispositions possibles).
   Sans DOM.
   ===================================================================== */
import { LIAISONS, noeud } from './etude.js';

/** Nœuds qui portent la poutre verticalement (appui, encastrement, appui élastique, déplacement imposé). */
export function noeudsPorteurs(e) {
  return e.noeuds.filter(function (n) { return e.liaisons.some(function (l) { return l.noeud === n.id && LIAISONS[l.type].groupe.indexOf('v') >= 0; }); });
}
/** Travées : entre deux appuis successifs, et les consoles avant le premier et après le dernier. [{ a, b, x1, x2, console }]. */
export function travees(e) {
  if (e.noeuds.length < 2) return [];
  var p = noeudsPorteurs(e), bornes = [e.noeuds[0]].concat(p, [e.noeuds[e.noeuds.length - 1]]), t = [];
  for (var i = 0; i + 1 < bornes.length; i++) {
    var a = bornes[i], b = bornes[i + 1];
    if (b.x - a.x <= 1e-9) continue;
    t.push({ a: a.id, b: b.id, x1: a.x, x2: b.x, console: !p.some(function (n) { return n.id === a.id; }) || !p.some(function (n) { return n.id === b.id; }) });
  }
  return t;
}
/** Ajoute au modèle du moteur un nœud de calcul à chaque nœud de l'étude (mêmes abscisses dans tous les calculs). */
export function avecNoeuds(e, mod) {
  var x0 = e.noeuds[0].x;
  e.noeuds.forEach(function (n) { mod.charges.push({ type: 'force', x: n.x - x0, F: 0 }); });
  return mod;
}
/** Modèle du moteur avec la charge q sur les travées choisies (indices). */
export function avecCharge(e, mod, liste, q) {
  var x0 = e.noeuds[0].x, t = travees(e), m = JSON.parse(JSON.stringify(mod));
  liste.forEach(function (k) { m.charges.push({ type: 'repartie', x1: t[k].x1 - x0, x2: t[k].x2 - x0, p1: q, p2: q }); });
  return m;
}
var GRANDEURS_ALT = ['Mf', 'T', 'v'];
/** Enveloppe : calculer(mod) donne un résultat du moteur. base : modèle avec les charges permanentes seulement.
 *  Retourne { travees, x, max: { Mf, T, v }, min: {…}, part: [contribution de chaque travée] } ou null si un calcul échoue. */
export function enveloppeAlternance(e, base, q, calculer) {
  var t = travees(e), r0 = calculer(base);
  if (!r0) return null;
  var x0 = e.noeuds[0].x, E = r0.echantillons, parts = [];
  for (var k = 0; k < t.length; k++) {
    var rk = calculer(avecCharge(e, base, [k], q));
    if (!rk || rk.echantillons.x.length !== E.x.length) return null;
    var d = {}; GRANDEURS_ALT.forEach(function (g) { d[g] = rk.echantillons[g].map(function (v, i) { return v - E[g][i]; }); });
    parts.push(d);
  }
  var max = {}, min = {};
  GRANDEURS_ALT.forEach(function (g) {
    max[g] = E[g].map(function (v, i) { return parts.reduce(function (s, d) { return s + Math.max(0, d[g][i]); }, v); });
    min[g] = E[g].map(function (v, i) { return parts.reduce(function (s, d) { return s + Math.min(0, d[g][i]); }, v); });
  });
  return { travees: t, q: q, x: E.x.map(function (x) { return x + x0; }), max: max, min: min, part: parts, permanent: E };
}
/** Travées à charger pour obtenir le maximum (sens > 0) ou le minimum (sens < 0) de g à l'échantillon i (numéros à partir de 1). */
export function traveesChargees(env, g, i, sens) {
  var l = [], echelle = Math.max(1e-12, Math.abs(env.max[g][i]) + Math.abs(env.min[g][i]));
  env.part.forEach(function (d, k) { if (sens * d[g][i] > 1e-9 * echelle) l.push(k + 1); });
  return l;
}
/** Résumé : moment maximal de chaque travée (positif), moment minimal sur chaque appui intermédiaire, extrêmes de flèche et d'effort tranchant. */
export function resumeEnveloppe(e, env) {
  var X = env.x, res = { travees: [], appuis: [] };
  function extreme(g, sens, x1, x2) {
    var k = -1;
    X.forEach(function (x, i) { if (x < x1 - 1e-9 || x > x2 + 1e-9) return; var v = sens > 0 ? env.max[g][i] : env.min[g][i]; if (k < 0 || sens * v > sens * (sens > 0 ? env.max[g][k] : env.min[g][k])) k = i; });
    return k < 0 ? null : { val: sens > 0 ? env.max[g][k] : env.min[g][k], x: X[k], chargees: traveesChargees(env, g, k, sens), i: k };
  }
  env.travees.forEach(function (t, k) { res.travees.push({ numero: k + 1, console: t.console, x1: t.x1, x2: t.x2, MfMax: extreme('Mf', 1, t.x1, t.x2), MfMin: extreme('Mf', -1, t.x1, t.x2) }); });
  noeudsPorteurs(e).forEach(function (n) {
    if (n.id === e.noeuds[0].id && !e.liaisons.some(function (l) { return l.noeud === n.id && l.type === 'encastrement'; })) return;
    if (n.id === e.noeuds[e.noeuds.length - 1].id && !e.liaisons.some(function (l) { return l.noeud === n.id && l.type === 'encastrement'; })) return;
    var m = extreme('Mf', -1, n.x, n.x);
    if (m) res.appuis.push({ id: n.id, numero: e.noeuds.indexOf(noeud(e, n.id)) + 1, x: n.x, MfMin: m });
  });
  res.MfMax = extreme('Mf', 1, -Infinity, Infinity); res.MfMin = extreme('Mf', -1, -Infinity, Infinity);
  res.vMin = extreme('v', -1, -Infinity, Infinity); res.vMax = extreme('v', 1, -Infinity, Infinity);
  res.TMax = extreme('T', 1, -Infinity, Infinity); res.TMin = extreme('T', -1, -Infinity, Infinity);
  return res;
}
