/* =====================================================================
   Optimiser la section droite (menu Optimiser de RDM 7) : plus petite
   dimension, ou profilé le plus léger, qui respecte les limites de
   contrainte, de flèche et de pente. Sans DOM.
   ===================================================================== */
import M from '../moteur/index.js';
import { resoudre, massePoutre } from './resolution.js';

/** Types proposés : dimension cherchée, autres dimensions gardées fixes. */
export const TYPES_OPTIMISER = {
  IPE: { nom: 'IPE', profil: true }, HEA: { nom: 'HEA', profil: true }, HEB: { nom: 'HEB', profil: true },
  rond: { nom: 'Rond plein', cherche: 'D', libelle: 'Diamètre D', fixes: [] }, carre: { nom: 'Carré plein', cherche: 'c', libelle: 'Côté c', fixes: [] },
  rect: { nom: 'Rectangle plein', cherche: 'h', libelle: 'Hauteur h', fixes: [['b', 'Base b (fixée)', 75]] },
  rond_creux: { nom: 'Rond creux', cherche: 'D', libelle: 'Diamètre extérieur D', fixes: [['t', 'Épaisseur t (fixée)', 5]], mini: function (f) { return 2 * f.t * 1.0001; } },
  carre_creux: { nom: 'Carré creux', cherche: 'c', libelle: 'Côté c', fixes: [['t', 'Épaisseur t (fixée)', 5]], mini: function (f) { return 2 * f.t * 1.0001; } }
};
export const CRITERES_OPTIMISER = { sigma: 'contrainte', fleche: 'flèche', pente: 'pente' };

function essai(e, section) {
  var c = JSON.parse(JSON.stringify(e));
  c.section = section; c.troncons = {};
  var r = resoudre(c);
  if (r.etat !== 'ok') throw new Error(r.message);
  var x = r.extrema;
  return { res: r, masse: massePoutre(c), sigma: r.sigmaMax, fleche: Math.max(Math.abs(x.v.max), Math.abs(x.v.min)), pente: Math.max(Math.abs(x.th.max), Math.abs(x.th.min)) };
}
/** Critères non respectés par une section. */
function depasse(q, limites) { return Object.keys(CRITERES_OPTIMISER).filter(function (k) { return limites[k] > 0 && q[k] > limites[k] * (1 + 1e-12); }); }

/** limites : { sigma (Pa), fleche (m), pente (rad) }, 0 ou absent = pas de limite.
 *  Retourne { section, exacte, valeurs, parCritere, precedent } (dimensions en mm). */
export function optimiser(e, type, limites, fixes) {
  var t = TYPES_OPTIMISER[type];
  if (!t) throw new Error('Choisis un type de section.');
  if (!Object.keys(CRITERES_OPTIMISER).some(function (k) { return limites[k] > 0; })) throw new Error('Donne au moins une limite : contrainte, flèche ou pente.');
  if (t.profil) {
    var l = Object.keys(M.PROFILES).filter(function (n) { return n.indexOf(type + ' ') === 0; }).map(function (n) { return { nom: n, A: M.section({ type: 'profil', nom: n }).A }; }).sort(function (a, b) { return a.A - b.A; });
    var refus = null;
    for (var i = 0; i < l.length; i++) {
      var s = { type: 'profil', nom: l[i].nom }, q = essai(e, s), d = depasse(q, limites);
      if (!d.length) return { section: s, exacte: null, valeurs: q, parCritere: {}, precedent: refus };
      refus = { nom: l[i].nom, depasse: d, valeurs: q };
    }
    throw new Error('Aucun profilé ' + type + ' de la bibliothèque ne convient (' + refus.depasse.map(function (k) { return CRITERES_OPTIMISER[k]; }).join(', ') + ' dépassée pour ' + refus.nom + ').');
  }
  var base = { type: type }, f = fixes || {};
  t.fixes.forEach(function (q) { if (!(f[q[0]] > 0)) throw new Error(q[1] + ' : la valeur doit être plus grande que 0.'); base[q[0]] = f[q[0]]; });
  function avec(v) { var s = Object.assign({}, base); s[t.cherche] = v; return s; }
  /** Plus petite dimension qui respecte les critères donnés (mm), par dichotomie. */
  function chercher(lim) {
    var bon = function (v) { return !depasse(essai(e, avec(v)), lim).length; };
    var bas = t.mini ? t.mini(f) : 1, haut = Math.max(2 * bas, 10);
    if (bon(bas)) return bas;
    while (!bon(haut)) { bas = haut; haut *= 2; if (haut > 20000) throw new Error('Aucune dimension ne convient : vérifie les limites et les charges.'); }
    for (var k = 0; k < 60 && haut - bas > 1e-6; k++) { var m = (bas + haut) / 2; if (bon(m)) haut = m; else bas = m; }
    return haut;
  }
  var par = {};
  Object.keys(CRITERES_OPTIMISER).forEach(function (k) { if (limites[k] > 0) { var seul = {}; seul[k] = limites[k]; par[k] = chercher(seul); } });
  var exacte = Math.max.apply(null, Object.keys(par).map(function (k) { return par[k]; }));
  var arrondie = Math.ceil(exacte - 1e-6);
  if (depasse(essai(e, avec(arrondie)), limites).length) arrondie = chercher(limites);
  return { section: avec(arrondie), exacte: exacte, valeurs: essai(e, avec(arrondie)), parCritere: par, precedent: null };
}
