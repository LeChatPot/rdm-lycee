/* =====================================================================
   Page Ossatures – objets utilisés par l'interface : D (modèle) et M
   (moteur), comme sur la page Flexion. Les modules d'affichage, de voix,
   de loupe et de description sont les mêmes pour les deux pages.
   ===================================================================== */
import { MATERIAUX } from '../moteur/materiaux.js';
import { PROFILES, section } from '../moteur/sections.js';
import { lireNombre, nombreObligatoire, fr, frCourt, pourChamp, afficheurs, UNITES } from '../modele/nombres.js';
import { creerHistorique } from '../modele/historique.js';
import { comparerCriteres, texteEcart, bilanCriteres } from '../modele/criteres.js';
import { pourVoix } from '../modele/texte_voix.js';
import { creerPlan, positionsAutour, traitRappel } from '../modele/placement.js';
import {
  TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse, lireReglages, garderReglages, oublierReglages,
  tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs
} from '../modele/reglages.js';
import { materiauOssature } from './etude.js';
import { sectionDuFichier } from '../section/etude.js';
import { decrireOssature, decrireResultatOss, tableauxOssature, legendeOssature } from './description.js';

export const M = { MATERIAUX, PROFILES, section };
export const D = {
  lireNombre, nombreObligatoire, fr, frCourt, pourChamp, afficheurs, UNITES, creerHistorique, comparerCriteres, texteEcart, bilanCriteres, pourVoix,
  creerPlan, positionsAutour, traitRappel, TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse, lireReglages,
  garderReglages, oublierReglages, tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs,
  materiauBibliotheque: materiauOssature, sectionDuFichier, decrireModele: decrireOssature, legende: legendeOssature,
  // le panneau de description est commun : l'étude d'une ossature est « ouverte » dès son premier nœud
  decrireResultat: function (e, r, vue) { return decrireResultatOss(e, r, vue); },
  tableauxResultat: function (e, r, vue) { return tableauxOssature(e, r, vue); }
};
