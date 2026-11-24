/* =====================================================================
   Thermique – étude : ambiances et une ou deux parois (A, B).
   Chaque opération modifie l'étude reçue ou lève une erreur en français.
   Module sans accès au DOM. Unités SI.
   ===================================================================== */
import { TYPES_PAROI } from './paroi.js';

export const FORMAT_THERMIQUE = 'rdm-lycee-thermique';
export function etudeThermiqueVide() {
  return {
    format: FORMAT_THERMIQUE, version: 1, titre: '', type: 'mur', Ti: 19, Te: 0,
    Rsi: TYPES_PAROI.mur.Rsi, Rse: TYPES_PAROI.mur.Rse,
    parois: [{ couches: [] }, { couches: [] }], comparer: false, compteur: 0
  };
}
function verifier(nom, e, lambda) {
  if (!String(nom).trim()) throw new Error('Il manque une valeur : nom de la couche.');
  if (!(e > 0)) throw new Error('Épaisseur : la valeur doit être plus grande que 0.');
  if (!(lambda > 0)) throw new Error('Conductivité λ : la valeur doit être plus grande que 0.');
}
export function ajouterCouche(et, k, nom, e, lambda) {
  verifier(nom, e, lambda);
  et.compteur += 1;
  var c = { id: 'c' + et.compteur, nom: String(nom).trim(), e: e, lambda: lambda };
  et.parois[k].couches.push(c);
  return c;
}
function rang(et, k, id) {
  var i = et.parois[k].couches.findIndex(function (c) { return c.id === id; });
  if (i < 0) throw new Error('Couche introuvable.');
  return i;
}
export function modifierCouche(et, k, id, nom, e, lambda) {
  verifier(nom, e, lambda);
  Object.assign(et.parois[k].couches[rang(et, k, id)], { nom: String(nom).trim(), e: e, lambda: lambda });
}
export function supprimerCouche(et, k, id) { et.parois[k].couches.splice(rang(et, k, id), 1); }
/** sens = −1 (vers l'intérieur) ou +1 (vers l'extérieur). */
export function deplacerCouche(et, k, id, sens) {
  var l = et.parois[k].couches, i = rang(et, k, id), j = i + sens;
  if (j < 0 || j >= l.length) throw new Error('Cette couche est déjà au bord de la paroi.');
  var c = l[i]; l[i] = l[j]; l[j] = c;
}
export function definirAmbiances(et, type, Ti, Te, Rsi, Rse) {
  if (!isFinite(Ti) || !isFinite(Te)) throw new Error('Il manque une température.');
  if (Rsi < 0 || Rse < 0) throw new Error('Rsi et Rse ne peuvent pas être négatives.');
  Object.assign(et, { type: type, Ti: Ti, Te: Te, Rsi: Rsi, Rse: Rse });
}
/** Active ou non la comparaison ; la paroi B vide reçoit une copie de A. */
export function comparer(et, actif) {
  et.comparer = actif;
  if (actif && !et.parois[1].couches.length) {
    et.parois[1].couches = et.parois[0].couches.map(function (c) {
      et.compteur += 1;
      return Object.assign({}, c, { id: 'c' + et.compteur });
    });
  }
}
export function pourCalcul(et, k) { return { couches: et.parois[k].couches, Rsi: et.Rsi, Rse: et.Rse, Ti: et.Ti, Te: et.Te }; }

/** Relit un fichier d'étude thermique. */
export function lireEtudeThermique(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_THERMIQUE) throw new Error('Ce fichier n\'est pas une étude Thermique de RDM Lycée.');
  try {
    var e = etudeThermiqueVide();
    e.titre = String(o.titre || '');
    definirAmbiances(e, TYPES_PAROI[o.type] ? o.type : 'perso', +o.Ti, +o.Te, +o.Rsi, +o.Rse);
    if (!isFinite(e.Rsi) || !isFinite(e.Rse)) throw new Error('résistances superficielles');
    o.parois.slice(0, 2).forEach(function (p, k) { p.couches.forEach(function (c) { ajouterCouche(e, k, c.nom, +c.e, +c.lambda); }); });
    e.comparer = !!o.comparer;
    return e;
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
}
