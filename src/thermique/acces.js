/* =====================================================================
   Pages Thermique – paroi et Pont thermique : objet D attendu par les
   modules communs de l'interface (boîtes, réglages d'affichage, voix).
   Le dessin y reste sur fond sombre, quel que soit le réglage « Fond » :
   les couleurs des températures (bleu froid, orange chaud) et des
   matériaux sont choisies pour lui. Le réglage s'applique au reste de
   l'écran en contraste fort. Sans DOM.
   ===================================================================== */
import { nombreObligatoire } from '../modele/nombres.js';
import { pourVoix } from '../modele/texte_voix.js';
import {
  TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse, lireReglages, garderReglages, oublierReglages,
  tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs
} from '../modele/reglages.js';

/** Couleurs du dessin : toujours celles du fond sombre (normal ou fort). */
export function couleursDessinThermique(r) { return couleursDessin(Object.assign({}, r, { fond: 'sombre' })); }
export const D = {
  nombreObligatoire, pourVoix, TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse,
  lireReglages, garderReglages, oublierReglages, tailleTexte, echelle, couleursDessin: couleursDessinThermique, couleursInterface, nomsCouleurs,
  noteFond: 'Sur cette page, le dessin reste sur fond sombre : les couleurs des températures sont choisies pour lui.'
};
