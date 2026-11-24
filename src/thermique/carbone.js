/* =====================================================================
   Thermique – impact carbone de la paroi : somme des valeurs saisies pour
   chaque couche (kg CO₂ éq. par m² de paroi), lues sur les fiches INIES.
   Aucune valeur par défaut : elle dépend du produit et de sa fiche.
   Sans dépendance ni DOM.
   ===================================================================== */
export const SOURCE_CARBONE = 'Valeurs saisies, à lire sur la fiche du produit (base INIES, FDES) pour cette épaisseur et 1 m² de paroi : compare des fiches de même durée de vie et de mêmes étapes.';

export function calculerCarbone(couches) {
  if (!couches.length) return { ok: false, message: 'Ajoute au moins une couche.' };
  var manque = couches.findIndex(function (c) { return typeof c.carbone !== 'number'; });
  var r = { valeurs: couches.map(function (c) { return typeof c.carbone === 'number' ? c.carbone : null; }) };
  r.ok = manque < 0;
  r.total = r.valeurs.reduce(function (s, v) { return s + (v || 0); }, 0);
  if (!r.ok) r.message = 'Il manque l\'impact carbone de la couche ' + (manque + 1) + ' (' + couches[manque].nom + ').';
  return r;
}
