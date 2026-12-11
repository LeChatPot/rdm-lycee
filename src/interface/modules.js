/* =====================================================================
   Interface – menu « Modules », commun à toutes les pages : ouvre les
   autres pages du logiciel, rangées dans le même dossier (dist/, clé USB,
   Moodle ou GitHub Pages). Liens relatifs : fonctionne hors ligne.
   ===================================================================== */
/** [clé, titre, nom dans dist/, nom renommé « RDM_Lycee_… » (pages déposées une à une)]. */
const PAGES_RDM = [
  ['flexion', 'Flexion – poutre', 'index.html', 'RDM_Lycee_Flexion.html'],
  ['ossature', 'Ossatures 2D', 'ossatures.html', 'RDM_Lycee_Ossatures.html'],
  ['ossature3d', 'Ossatures 3D', 'ossatures_3d.html', 'RDM_Lycee_Ossatures_3D.html'],
  ['section', 'Sections', 'sections.html', 'RDM_Lycee_Sections.html'],
  ['ef', 'Éléments finis plans', 'elements_finis.html', 'RDM_Lycee_Elements_finis.html'],
  ['thermique', 'Thermique – paroi', 'thermique.html', 'RDM_Lycee_Thermique.html'],
  ['pont', 'Thermique – pont thermique', 'pont_thermique.html', 'RDM_Lycee_Pont_thermique.html']
];
/** Adresse relative de chaque page, selon le nommage de la page ouverte (chemin : location.pathname). */
export function adressesModules(chemin) {
  const nom = decodeURIComponent(String(chemin || '').split('/').pop()), renomme = /^RDM_Lycee_/.test(nom);
  return PAGES_RDM.map(([cle, titre, page, autre]) => ({ cle, titre, adresse: renomme ? autre : page }));
}
/**
 * Accueil et visite guidée de la page ouverte : branchés par brancherAccueil (accueil.js),
 * ils ajoutent deux articles en bas du menu « Modules ».
 */
export const AIDE_PAGE = { accueil: null, visite: null };
/**
 * Articles du menu « Modules » : [nom, action, raccourci, coché].
 * La page ouverte est cochée et dite « (page ouverte) » en toutes lettres : la couleur n'est jamais seule.
 */
export function articlesModules(courante) {
  return adressesModules(window.location.pathname).map(p => p.cle === courante
    ? [p.titre + ' (page ouverte)', () => {}, '', true]
    : [p.titre, () => { window.location.href = p.adresse; }])
    .concat(AIDE_PAGE.accueil ? [['Que veux-tu faire ? (accueil)', AIDE_PAGE.accueil]] : [])
    .concat(AIDE_PAGE.visite ? [['Visite guidée de cette page', AIDE_PAGE.visite]] : []);
}
