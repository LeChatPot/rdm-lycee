/* =====================================================================
   Pont thermique – étude : liste de blocs rectangulaires (matériaux et
   zones d'air). Un bloc recouvre ceux qui le précèdent. Chaque opération
   modifie l'étude reçue ou lève une erreur en français. Unités SI.
   Module sans accès au DOM. Deux modes : « liaison » (liaison type dont on
   règle les couches, avec une variante B facultative) et « libre » (blocs).
   ===================================================================== */
import { fr } from '../modele/nombres.js';
import { LIAISONS_PONT, paroisLiaison } from './liaisons.js';
import { lireLiaison, liaisonNeuve, blocsLiaison, coucheValide, placerIsolant, positionIsolant, rupteurNeuf, RUPTEUR_MAX } from './liaisons.js';

export const FORMAT_PONT = 'rdm-lycee-pont';
/** Description textuelle de la coupe (lecture facilitée, voix) : une phrase par ligne. */
export function decrireEtudePont(et) {
  var l = ['Air intérieur ' + fr(et.amb.Ti) + ' °C et ' + fr(et.amb.HRi * 100) + ' % d\'humidité ; air extérieur ' + fr(et.amb.Te) + ' °C.'];
  if (et.mode === 'libre') {
    l.unshift('Dessin libre : ' + et.blocs.length + ' bloc' + (et.blocs.length > 1 ? 's' : '') + '.');
    et.blocs.forEach(function (b, i) { l.push('Bloc ' + (i + 1) + ', ' + b.nom + ' : ' + fr(b.l * 1000) + ' × ' + fr(b.h * 1000) + ' mm' + (b.air ? ', air à ' + fr(b.T) + ' °C.' : ', λ ' + fr(b.lambda) + ' W/(m·K).')); });
    return l;
  }
  if (!et.liaison) return ['Aucune liaison choisie.'];
  l.unshift(LIAISONS_PONT[et.liaison.type].nom + ', vue en coupe : l\'extérieur est à gauche.');
  [et.liaison, et.variante].filter(Boolean).forEach(function (s, k) {
    var P = paroisLiaison(s), n = 0;
    Object.keys(P).forEach(function (p) {
      l.push((et.variante ? 'Solution ' + 'AB'[k] + ', ' : '') + P[p] + (p === 'mur' ? ', de l\'intérieur vers l\'extérieur' : '') + ' : ' +
        s[p].map(function (c) { n += 1; return n + '. ' + c.nom + ', ' + fr(c.e * 1000) + ' mm, λ ' + fr(c.lambda) + ' W/(m·K)'; }).join(' ; ') + '.');
    });
  });
  return l;
}
export function etudePontVide() { return { format: FORMAT_PONT, version: 2, titre: '', mode: 'liaison', liaison: null, variante: null, amb: { Ti: 19, Te: -5, HRi: 0.5 }, blocs: [], compteur: 0, reference: null }; }
/** Garde les résultats d'une coupe comme référence A ; null pour l'oublier. */
export function garderReference(et, r) {
  if (!r) { et.reference = null; return; }
  var v = { titre: String(r.titre || 'coupe de référence') };
  ['phi', 'psi', 'Tmin', 'fRsi'].forEach(function (k) { v[k] = typeof r[k] === 'number' && isFinite(r[k]) ? r[k] : null; });
  et.reference = v;
}

function verifierBloc(b) {
  var v = { nom: String(b.nom || '').trim() };
  if (!v.nom) throw new Error('Il manque une valeur : nom.');
  if (!isFinite(b.x) || !isFinite(b.y) || b.x === null || b.y === null) throw new Error('Il manque la position x ou y.');
  if (!(b.l > 0)) throw new Error('Largeur : la valeur doit être plus grande que 0.');
  if (!(b.h > 0)) throw new Error('Hauteur : la valeur doit être plus grande que 0.');
  v.x = +b.x; v.y = +b.y; v.l = +b.l; v.h = +b.h;
  if (b.air) {
    if (b.air !== 'int' && b.air !== 'ext') throw new Error('Zone d\'air : intérieur ou extérieur.');
    if (typeof b.T !== 'number' || !isFinite(b.T)) throw new Error('Il manque la température de l\'air.');
    if (!(b.Rs >= 0)) throw new Error('Rs ne peut pas être négative.');
    v.air = b.air; v.T = b.T; v.Rs = b.Rs;
  } else {
    if (!(b.lambda > 0)) throw new Error('Conductivité λ : la valeur doit être plus grande que 0.');
    v.lambda = +b.lambda;
  }
  return v;
}
function rangBloc(et, id) {
  var i = et.blocs.findIndex(function (b) { return b.id === id; });
  if (i < 0) throw new Error('Bloc introuvable.');
  return i;
}
export function ajouterBloc(et, bloc) {
  var b = verifierBloc(bloc);
  et.compteur += 1; b.id = 'b' + et.compteur;
  et.blocs.push(b);
  return b;
}
export function modifierBloc(et, id, bloc) { var i = rangBloc(et, id), b = verifierBloc(bloc); b.id = id; et.blocs[i] = b; }
export function supprimerBloc(et, id) { et.blocs.splice(rangBloc(et, id), 1); }
/** sens = +1 : le bloc passe devant le suivant ; −1 : derrière le précédent. */
export function ordonnerBloc(et, id, sens) {
  var i = rangBloc(et, id), j = i + sens;
  if (j < 0 || j >= et.blocs.length) throw new Error(sens > 0 ? 'Ce bloc est déjà devant les autres.' : 'Ce bloc est déjà derrière les autres.');
  var b = et.blocs[i]; et.blocs[i] = et.blocs[j]; et.blocs[j] = b;
}
/* ---------------- liaison type ---------------- */
function solution(et, k) { var l = k ? et.variante : et.liaison; if (!l) throw new Error('Choisis d\'abord une liaison.'); return l; }
export function choisirLiaison(et, type) { et.mode = 'liaison'; et.liaison = liaisonNeuve(type); et.variante = null; et.blocs = []; }
export function modifierCouchePont(et, k, paroi, i, couche) {
  var c = coucheValide(couche);
  if (paroi === 'rupteur' && c.e > RUPTEUR_MAX + 1e-12) throw new Error('Rupteur : ' + Math.round(RUPTEUR_MAX * 1000) + ' mm au plus (il coupe la dalle, il ne la remplace pas).');
  solution(et, k)[paroi][i] = c;
}
/** Pose (actif) ou retire le rupteur d'un plancher intermédiaire. */
export function definirRupteur(et, k, actif) {
  var l = solution(et, k);
  if (!actif) { delete l.rupteur; return; }
  if (l.type !== 'plancher') throw new Error('Le rupteur se pose dans un plancher intermédiaire.');
  l.rupteur = rupteurNeuf(l.mur);
}
export function ajouterCouchePont(et, k, paroi, couche) { solution(et, k)[paroi].push(coucheValide(couche)); }
export function supprimerCouchePont(et, k, paroi, i) { var l = solution(et, k)[paroi]; if (l.length < 2) throw new Error('Il faut garder au moins une couche.'); l.splice(i, 1); }
export function deplacerCouchePont(et, k, paroi, i, sens) {
  var l = solution(et, k)[paroi], j = i + sens;
  if (j < 0 || j >= l.length) throw new Error('Cette couche est déjà au bord.');
  var c = l[i]; l[i] = l[j]; l[j] = c;
}
export function remplacerParoi(et, k, paroi, couches) { if (!couches.length) throw new Error('La paroi est vide.'); solution(et, k)[paroi] = couches.map(coucheValide); }
export function isolerDe(et, k, cote) {
  var l = solution(et, k);
  l.mur = placerIsolant(l.mur, cote);
  // un titre d'exemple qui nomme le côté de l'isolant suit le changement (sinon il dirait le contraire de la coupe)
  var mot = { int: 'isolation intérieure', ext: 'isolation extérieure' }[cote];
  if (mot && !et.variante && et.titre) et.titre = et.titre.replace(/isolation (intérieure|extérieure)/, mot);
}
export function definirRetrait(et, k, v) { if (!(v >= 0)) throw new Error('Retrait : écris un nombre positif ou nul.'); solution(et, k).retrait = v; }
/** Variante B : copie de A, isolant du mur passé de l'autre côté. */
export function comparerVariante(et, actif) {
  et.variante = actif ? JSON.parse(JSON.stringify(solution(et, 0))) : null;
  if (actif) et.variante.mur = placerIsolant(et.variante.mur, positionIsolant(et.variante.mur) === 'ext' ? 'int' : 'ext');
}
export function definirAmbiancesPont(et, Ti, Te, HRi) {
  if (!isFinite(Ti) || !isFinite(Te)) throw new Error('Il manque une température.');
  if (!(HRi > 0 && HRi <= 1)) throw new Error('Humidité relative : écris une valeur entre 1 et 100 %.');
  et.amb = { Ti: Ti, Te: Te, HRi: HRi };
}
/** Passe au dessin libre en gardant la coupe A sous forme de blocs. */
export function passerEnLibre(et) {
  if (et.liaison) { et.blocs = []; blocsLiaison(et.liaison, et.amb).forEach(function (b) { ajouterBloc(et, b); }); }
  et.mode = 'libre'; et.liaison = null; et.variante = null;
}
/** Solutions à calculer : [{ nom, blocs, liaison }]. */
export function solutionsPont(et) {
  if (et.mode === 'libre') return [{ nom: et.titre || 'coupe', blocs: et.blocs, liaison: null }];
  return [et.liaison, et.variante].filter(Boolean).map(function (l, i) { return { nom: 'AB'[i], blocs: blocsLiaison(l, et.amb), liaison: l }; });
}

export function lireEtudePont(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_PONT || !Array.isArray(o.blocs)) throw new Error('Ce fichier n\'est pas une étude Pont thermique de RDM Lycée.');
  var e = etudePontVide();
  e.titre = String(o.titre || '');
  if (o.reference) garderReference(e, o.reference);
  e.mode = o.mode === 'liaison' ? 'liaison' : 'libre'; // fichiers de la version 1 : blocs libres
  try {
    if (o.amb) definirAmbiancesPont(e, +o.amb.Ti, +o.amb.Te, +o.amb.HRi);
    if (e.mode === 'liaison' && o.liaison) { e.liaison = lireLiaison(o.liaison); if (o.variante) e.variante = lireLiaison(o.variante); }
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  try { o.blocs.forEach(function (b) { ajouterBloc(e, b); }); } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  return e;
}
