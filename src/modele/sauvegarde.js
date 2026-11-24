/* =====================================================================
   Sauvegarde automatique de l'étude en cours, dans le navigateur.
   Le stockage est passé en paramètre (localStorage) : module sans DOM.
   Aucune fonction ne lève d'erreur : sans stockage, le logiciel marche.
   ===================================================================== */
import { versFichier, depuisFichier } from './etude.js';

export const CLE_SAUVEGARDE = 'rdm-lycee-flexion';

/** Enregistre l'étude. Retourne true si elle est bien gardée. */
export function sauvegarder(stockage, e, date) {
  try {
    stockage.setItem(CLE_SAUVEGARDE, JSON.stringify({ date: date, etude: versFichier(e) }));
    return true;
  } catch (err) { return false; }
}
/** Dernière étude gardée : { date, etude }, ou null (rien, ou contenu abîmé). */
export function relireSauvegarde(stockage) {
  try {
    var o = JSON.parse(stockage.getItem(CLE_SAUVEGARDE));
    return o ? { date: o.date, etude: depuisFichier(o.etude) } : null;
  } catch (err) { return null; }
}
export function effacerSauvegarde(stockage) {
  try { stockage.removeItem(CLE_SAUVEGARDE); } catch (err) { /* pas de stockage : rien à effacer */ }
}
