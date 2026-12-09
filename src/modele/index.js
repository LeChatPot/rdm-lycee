/* =====================================================================
   ModeleRDM — point d'entrée du modèle d'étude (démarche de RDM 7 –
   Flexion). Regroupé par scripts/build.mjs, testé par tests/.
   ===================================================================== */
import { lireNombre, nombreObligatoire, fr, frCourt, pourChamp, afficheurs, UNITES } from './nombres.js';
import {
  LIAISONS, CHARGES, etudeVide, materiauBibliotheque, longueur, numero, noeud, creerNoeuds, ajouterNoeud, deplacerNoeud, modifierAbscisses,
  sectionElement, sectionAuPoint, poserSection, partiesSection, supprimerNoeud, poserLiaison, supprimerLiaison, chargeExistante, poserForce, poserRepartie, poserPoidsPropre,
  supprimerCharge, decrireLiaison, decrireCharge, versFichier, depuisFichier, poserOrientation, DIRECTIONS, poserAlternance, retirerAlternance,
  NATURES, sigleCas, creerCasDeCharges, retirerCasDeCharges, ajouterCasDeCharges, supprimerCasDeCharges, modifierCasDeCharges, choisirCasActif, afficherChargement,
  combinaisonAffichee, nomChargement, chargesDuCas, etudeAffichee, degreHyperstatique, texteHyperstatique, poserContrainteAdmissible, contrainteLimite, poserFlecheAdmissible
} from './etude.js';
import { creerHistorique } from './historique.js';
import { EXEMPLES } from './exemples.js';
import { manques, versMoteur, estMecanisme, estDeviee, resoudre, massePoutre, longueurReference, valeursEnUnPoint, segmentsFlecheAdmissible, verifierFleche } from './resolution.js';
import { optimiser, TYPES_OPTIMISER, CRITERES_OPTIMISER } from './optimiser.js';
import { flecheFinale, essaiSection, kdefMateriau } from './verifications.js';
import { construireNotice } from './notice.js';
import { estFle, lireFle, ecrireFle, octetsFle } from './fichier_rdm7.js';
import {
  TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse, lireReglages, garderReglages, oublierReglages,
  tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs
} from './reglages.js';
import { sectionDuFichier } from '../section/etude.js';
import { comparerCriteres, texteEcart, bilanCriteres } from './criteres.js';
import { creerPlan, positionsAutour, traitRappel } from './placement.js';
import {
  nomLiaison, codeLiaison, decrireNoeud, decrireModele, decrireResultat, tableauxResultat, zonesDeSigne, legende, phraseCharge,
  bulleLiaison, bulleCharge, bulleNoeud, bulleCourbe, annoncer, ETAPES, etapeEnCours, phrasesAlternance, resumeAlternance, phraseModeleAlternance
} from './description.js';
import { pourVoix } from './texte_voix.js';
import { travees } from './alternance.js';
import { sauvegarder, relireSauvegarde, effacerSauvegarde } from './sauvegarde.js';

const ModeleRDM = {
  lireNombre, nombreObligatoire, fr, frCourt, pourChamp, afficheurs, UNITES,
  LIAISONS, CHARGES, etudeVide, materiauBibliotheque, longueur, numero, noeud, creerNoeuds, ajouterNoeud, deplacerNoeud, modifierAbscisses,
  sectionElement, sectionAuPoint, poserSection, partiesSection, supprimerNoeud, poserLiaison, supprimerLiaison, chargeExistante, poserForce, poserRepartie, poserPoidsPropre,
  supprimerCharge, decrireLiaison, decrireCharge, versFichier, depuisFichier,
  NATURES, sigleCas, creerCasDeCharges, retirerCasDeCharges, ajouterCasDeCharges, supprimerCasDeCharges, modifierCasDeCharges, choisirCasActif, afficherChargement,
  combinaisonAffichee, nomChargement, chargesDuCas, etudeAffichee, degreHyperstatique, texteHyperstatique, poserContrainteAdmissible, contrainteLimite, poserFlecheAdmissible, segmentsFlecheAdmissible, verifierFleche,
  creerHistorique, manques, versMoteur, estMecanisme, estDeviee, resoudre, massePoutre, valeursEnUnPoint, construireNotice,
  poserOrientation, DIRECTIONS, poserAlternance, retirerAlternance, travees, phrasesAlternance, resumeAlternance, phraseModeleAlternance,
  estFle, lireFle, ecrireFle, octetsFle, sauvegarder, relireSauvegarde, effacerSauvegarde, longueurReference, EXEMPLES,
  TAILLES, CLE_REGLAGES, reglagesDefaut, reglagesFaciles, validerReglages, lireAdresse, ecrireAdresse, lireReglages, garderReglages, oublierReglages,
  tailleTexte, echelle, couleursDessin, couleursInterface, nomsCouleurs, creerPlan, positionsAutour, traitRappel,
  nomLiaison, codeLiaison, decrireNoeud, decrireModele, decrireResultat, tableauxResultat, zonesDeSigne, legende, phraseCharge,
  bulleLiaison, bulleCharge, bulleNoeud, bulleCourbe, annoncer, ETAPES, etapeEnCours, pourVoix,
  sectionDuFichier, comparerCriteres, texteEcart, bilanCriteres, optimiser, TYPES_OPTIMISER, CRITERES_OPTIMISER,
  flecheFinale, essaiSection, kdefMateriau
};
export default ModeleRDM;
