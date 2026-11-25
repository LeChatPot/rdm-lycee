/* =====================================================================
   Page Sections – objets utilisés par les modules communs de l'interface :
   D (réglages d'affichage, placement, voix) et M (profilés).
   ===================================================================== */
import { PROFILES } from '../moteur/sections.js';
import { nombreObligatoire, pourChamp, fr } from '../modele/nombres.js';
import { pourVoix } from '../modele/texte_voix.js';
import { creerPlan, positionsAutour, traitRappel } from '../modele/placement.js';
import {
  TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse, lireReglages, garderReglages, oublierReglages,
  tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs
} from '../modele/reglages.js';

export const M = { PROFILES };
export const D = {
  nombreObligatoire, pourChamp, fr, pourVoix, creerPlan, positionsAutour, traitRappel, TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse,
  lireReglages, garderReglages, oublierReglages, tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs
};
