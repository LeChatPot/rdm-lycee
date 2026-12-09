/* =====================================================================
   Outils de vérification (menu Outils) : flèche finale du bois (fluage)
   et comparaison de sections sous les mêmes charges. Sans DOM.
   Ces calculs ne modifient jamais l'étude : ils travaillent sur une copie.
   ===================================================================== */
import M from '../moteur/index.js';
import { resoudre, massePoutre, longueurReference } from './resolution.js';

function copie(e) { return JSON.parse(JSON.stringify(e)); }
/** Résultats de l'étude sous un cas ou une combinaison donnés (l'étude reçue n'est pas touchée). */
function sous(e, id) { var c = copie(e); c.chargement.affiche = id; return resoudre(c); }
function flecheMax(r) { return Math.abs(r.extrema.v.abs.val); }
function rapportEn(e, f, x) { var ref = longueurReference(e, x); return ref && f > 1e-12 ? Math.floor(ref.L / f) : null; }

/** Coefficient de fluage du matériau de l'étude, ou null s'il n'est pas donné par la norme. */
export function kdefMateriau(e) {
  var m = e.materiau && M.MATERIAUX[e.materiau.code];
  return m && m.kdef !== undefined ? m.kdef : null;
}

/** Flèche finale (fluage du bois) : wfin = f(ELS caractéristique) + kdef · f(ELS quasi-permanente),
 *  point par point le long de la poutre (NF EN 1995-1-1, 2.2.3). Avec plusieurs cas Q, chaque
 *  combinaison ELS est essayée et la plus défavorable est retenue.
 *  Retourne { disponible: false, raison } ou { disponible: true, kdef, fInst, fQp, wfin, x, rapport, nomEls }. */
export function flecheFinale(e) {
  var ch = e.chargement;
  if (!ch) return { disponible: false, raison: 'Crée d’abord les cas G et Q.' };
  var kdef = kdefMateriau(e);
  if (kdef === null) return { disponible: false, raison: 'Le coefficient de fluage kdef n’est donné ici que pour le bois massif et le lamellé-collé de la bibliothèque (NF EN 1995-1-1, tableau 3.2).' };
  var qp = ch.combinaisons.find(function (m) { return m.type === 'ELS-qp'; });
  if (!qp) return { disponible: false, raison: 'Il faut au moins un cas Q pour la combinaison quasi-permanente.' };
  var rq = sous(e, qp.id);
  if (rq.etat !== 'ok') return { disponible: false, raison: rq.message };
  var pire = null;
  ch.combinaisons.filter(function (m) { return m.type === 'ELS'; }).forEach(function (m) {
    var r = sous(e, m.id);
    if (r.etat !== 'ok') return;
    var v = r.echantillons.v, w = rq.echantillons.v, xs = r.echantillons.x;
    for (var i = 0; i < v.length; i++) {
      var f = Math.abs(M.flecheFinaleBois(v[i], w[i], kdef));
      if (!pire || f > pire.wfin) pire = { wfin: f, x: xs[i], fInst: flecheMax(r), nomEls: m.nom };
    }
  });
  if (!pire) return { disponible: false, raison: 'La combinaison ELS ne se calcule pas.' };
  return { disponible: true, kdef: kdef, fInst: pire.fInst, fQp: flecheMax(rq), wfin: pire.wfin, x: pire.x, rapport: rapportEn(e, pire.wfin, pire.x), nomEls: pire.nomEls };
}

/** Une section sous les charges de l'étude. Avec des cas de charges : flèche à l'ELS (la plus forte),
 *  contrainte à l'ELU (la plus forte) et flèche finale si le bois le permet ; sans cas : le chargement unique.
 *  Retourne { nom, Iz (m⁴), masse (kg), fleche (m), rapport, sigma (Pa), wfin (m ou null), etat, message }. */
export function essaiSection(e, section) {
  var c = copie(e), s = M.section(section);
  c.section = section; c.troncons = {};
  var ligne = { section: section, nom: s.description.replace(/(\d)\.(\d)/g, '$1,$2'), Iz: s.Iz, masse: massePoutre(c), wfin: null, etat: 'ok' };
  var pire = function (type, lire) {
    var ids = type ? c.chargement.combinaisons.filter(function (m) { return m.type === type; }).map(function (m) { return m.id; }) : [null];
    var best = null;
    ids.forEach(function (id) { var r = id ? sous(c, id) : resoudre(c); if (r.etat !== 'ok') { ligne.etat = r.etat; ligne.message = r.message; return; } var q = lire(r); if (!best || q.val > best.val) best = q; });
    return best;
  };
  var avecCas = !!(c.chargement && c.chargement.combinaisons.length);
  var f = pire(avecCas ? 'ELS' : null, function (r) { return { val: flecheMax(r), x: r.extrema.v.abs.x }; });
  var sg = pire(avecCas ? 'ELU' : null, function (r) { return { val: r.sigmaMax }; });
  if (ligne.etat !== 'ok' || !f || !sg) return ligne;
  ligne.fleche = f.val; ligne.rapport = rapportEn(c, f.val, f.x); ligne.sigma = sg.val;
  if (avecCas) { var w = flecheFinale(c); if (w.disponible) ligne.wfin = w.wfin; }
  return ligne;
}
