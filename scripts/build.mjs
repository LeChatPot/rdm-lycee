// =====================================================================
// Construction de dist/index.html : un seul fichier autonome, hors ligne.
//  1. regroupe les modules ES de src/moteur/, src/modele/ et
//     src/interface/ (aucune dépendance externe) ;
//  2. les insère dans src/interface/index.html avec la feuille de style.
// dist/ est servable tel quel par GitHub Pages.
// Usage : node scripts/build.mjs   (ou npm run build)
// =====================================================================
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (...p) => readFileSync(join(racine, ...p), 'utf8');

// Ordre des modules : chaque module ne dépend que des précédents.
const MODULES = {
  moteur: ['outils.js', 'materiaux.js', 'sections.js', 'calcul.js', 'deviee.js', 'combinaisons.js', 'index.js'],
  modele: ['nombres.js', 'etude.js', 'alternance.js', 'historique.js', 'resolution.js', 'optimiser.js', 'verifications.js', '../section/geometrie.js', '../section/etude.js', 'notice.js', 'sauvegarde.js', 'fichier_rdm7.js', 'exemples.js', 'reglages.js', 'placement.js', 'description.js', 'texte_voix.js', 'criteres.js', 'index.js'],
  interface: ['base.js', 'boite.js', 'affichage.js', 'dessin.js', 'croquis.js', 'choix_section.js', 'vers_section.js', 'boites.js', 'tableau_ab.js', 'comparaison.js', 'voix.js', 'loupe.js', 'panneau.js', 'aide_clavier.js', 'clavier.js', 'modules.js', 'visites.js', 'visite.js', 'accueil.js', 'app.js']
};

/** Assemble les modules ES d'un dossier de src/ (imports et exports retirés). */
function assembler(dossier) {
  // tous les modules partagent une seule portée : deux noms de premier niveau identiques
  // s'écraseraient sans bruit (une fonction en remplace une autre), d'où le refus
  const vus = new Map();
  return MODULES[dossier].map(nom => {
    const brut = lire('src', dossier, nom).replace(/\r\n/g, '\n');
    for (const m of brut.matchAll(/^(?:export\s+)?(?:function\s+(\w+)|(?:const|let|var|class)\s+(\w+))/gm)) {
      const n = m[1] || m[2];
      if (vus.has(n) && vus.get(n) !== nom) throw new Error(`Nom « ${n} » déclaré dans ${vus.get(n)} et dans ${nom} (page ${dossier}) : renomme l'un des deux.`);
      vus.set(n, nom);
    }
    const code = brut
      .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')   // imports internes
      .replace(/^export\s+\{[^}]*\};?\s*$/gm, '')                      // réexportations
      .replace(/^export\s+default\s+\w+;?\s*$/gm, '')                  // export par défaut
      .replace(/^export\s+(const|let|var|function|class)\s/gm, '$1 ');  // export nommé
    if (/^\s*(import|export)\s/m.test(code)) throw new Error(`Syntaxe import/export non gérée dans ${nom}`);
    return `// ---- src/${dossier}/${nom}\n${code}`;
  }).join('\n');
}
/** Moteur de calcul : objet global MoteurRDM. */
export function regrouperMoteur() {
  return `var MoteurRDM = (function () {\n'use strict';\n${assembler('moteur')}\nreturn MoteurRDM;\n})();\n`;
}
/** Modèle d'étude : objet global ModeleRDM (utilise MoteurRDM). */
export function regrouperModele() {
  return `var ModeleRDM = (function (M) {\n'use strict';\n${assembler('modele')}\nreturn ModeleRDM;\n})(MoteurRDM);\n`;
}
/** Interface (utilise ModeleRDM, noté D, et MoteurRDM, noté M). */
function regrouperInterface() {
  return `(function (D, M) {\n'use strict';\n${assembler('interface')}\n})(ModeleRDM, MoteurRDM);\n`;
}
/** Page Thermique : tout dans une seule fonction (sans le moteur des poutres). */
function regrouperThermique() {
  MODULES.thermique = ['../modele/nombres.js', '../modele/criteres.js', '../modele/historique.js', '../modele/reglages.js', '../modele/texte_voix.js', 'acces.js', 'materiaux.js', 'paroi.js', 'humidite.js', 'confort.js', 'carbone.js', 'etude.js', 'exemples.js', '../interface/base.js', '../interface/boite.js', '../interface/affichage.js', '../interface/voix.js', '../interface/tableau_ab.js', '../interface/modules.js', '../interface/visites.js', '../interface/visite.js', '../interface/accueil.js', 'app.js'];
  return `(function () {\n'use strict';\n${assembler('thermique')}\n})();\n`;
}
/** Produit la page Thermique autonome (dist/thermique.html). */
export function construireThermique() {
  const code = regrouperThermique(), css = lire('src', 'interface', 'style.css') + lire('src', 'thermique', 'style.css');
  if (/<\/script/i.test(code)) throw new Error('« </script » interdit dans le code thermique');
  return lire('src', 'thermique', 'index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}</style>`)
    .replace('<script id="thermique" src="thermique.bundle.js"></script>', () => `<script id="thermique">\n${code}</script>`);
}
/** Produit la page Ossatures autonome (dist/ossatures.html). */
export function construireOssatures() {
  MODULES.ossature = ['../modele/nombres.js', '../modele/criteres.js', '../modele/historique.js', '../modele/reglages.js', '../modele/placement.js', '../modele/texte_voix.js', '../moteur/materiaux.js', '../moteur/sections.js', '../section/geometrie.js', '../section/etude.js', 'calcul.js', 'valeurs_propres.js', 'propre.js', 'etude.js', 'resolution.js', 'modeles.js', 'description.js', 'notice.js', 'fichier_por.js', 'index.js', '../interface/base.js', '../interface/boite.js', '../interface/affichage.js', '../interface/croquis.js', '../interface/choix_section.js', '../interface/vers_section.js', '../interface/tableau_ab.js', '../interface/voix.js', '../interface/loupe.js', '../interface/panneau.js', '../interface/aide_clavier.js', 'dessin.js', 'boites.js', '../interface/modules.js', '../interface/visites.js', '../interface/visite.js', '../interface/accueil.js', 'app.js'];
  const code = `(function () {\n'use strict';\n${assembler('ossature')}\n})();\n`;
  if (/<\/script/i.test(code)) throw new Error('« </script » interdit dans le code ossature');
  return lire('src', 'ossature', 'index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${lire('src', 'interface', 'style.css') + lire('src', 'ossature', 'style.css')}</style>`)
    .replace('<script id="ossature" src="ossature.bundle.js"></script>', () => `<script id="ossature">\n${code}</script>`);
}
/** Produit la page Sections autonome (dist/sections.html). */
export function construireSections() {
  MODULES.section = ['../modele/nombres.js', '../modele/criteres.js', '../modele/historique.js', '../modele/reglages.js', '../modele/placement.js', '../modele/texte_voix.js', '../moteur/sections.js', 'geometrie.js', 'maillage.js', 'maillage_mixte.js', 'torsion.js', 'etude.js', 'mixte.js', 'torsion_mixte.js', 'etude_mixte.js', 'index.js', '../interface/base.js', '../interface/boite.js', '../interface/affichage.js', '../interface/bandes.js', '../interface/tableau_ab.js', '../interface/voix.js', '../interface/loupe.js', '../interface/aide_clavier.js', '../interface/modules.js', '../interface/visites.js', '../interface/visite.js', '../interface/accueil.js', 'app.js'];
  const code = `(function () {\n'use strict';\n${assembler('section')}\n})();\n`;
  if (/<\/script/i.test(code)) throw new Error('« </script » interdit dans le code section');
  return lire('src', 'section', 'index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${lire('src', 'interface', 'style.css') + lire('src', 'section', 'style.css')}</style>`)
    .replace('<script id="section" src="section.bundle.js"></script>', () => `<script id="section">\n${code}</script>`);
}
/** Produit la page Éléments finis autonome (dist/elements_finis.html). */
export function construireEf() {
  MODULES.ef = ['../modele/nombres.js', '../modele/criteres.js', '../modele/historique.js', '../modele/reglages.js', '../modele/placement.js', '../modele/texte_voix.js', '../moteur/materiaux.js', '../moteur/sections.js', '../section/geometrie.js', '../section/maillage.js', '../section/maillage_mixte.js', '../section/etude.js', '../thermique/materiaux.js', 'solveur.js', 'elasticite.js', 'cavite.js', 'thermique.js', '../ossature/valeurs_propres.js', 'plaque.js', 'zones.js', 'etude.js', 'index.js', '../interface/base.js', '../interface/boite.js', '../interface/affichage.js', '../interface/bandes.js', '../interface/tableau_ab.js', '../interface/voix.js', '../interface/loupe.js', '../interface/aide_clavier.js', '../interface/modules.js', '../interface/visites.js', '../interface/visite.js', '../interface/accueil.js', 'app.js'];
  const code = `(function () {\n'use strict';\n${assembler('ef')}\n})();\n`;
  if (/<\/script/i.test(code)) throw new Error('« </script » interdit dans le code éléments finis');
  return lire('src', 'ef', 'index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${lire('src', 'interface', 'style.css') + lire('src', 'section', 'style.css') + lire('src', 'ef', 'style.css')}</style>`)
    .replace('<script id="ef" src="ef.bundle.js"></script>', () => `<script id="ef">\n${code}</script>`);
}
/** Produit la page Ossatures 3D autonome (dist/ossatures_3d.html). */
export function construireOss3d() {
  MODULES.ossature3d = ['../modele/nombres.js', '../modele/historique.js', '../modele/reglages.js', '../modele/placement.js', '../modele/texte_voix.js', '../moteur/materiaux.js', '../moteur/sections.js', 'calcul.js', '../ossature/valeurs_propres.js', 'propre.js', 'sections.js', 'etude.js', 'index.js', '../interface/base.js', '../interface/boite.js', '../interface/affichage.js', '../interface/voix.js', '../interface/loupe.js', '../interface/aide_clavier.js', '../interface/modules.js', '../interface/visites.js', '../interface/visite.js', '../interface/accueil.js', 'app.js'];
  const code = `(function () {\n'use strict';\n${assembler('ossature3d')}\n})();\n`;
  if (/<\/script/i.test(code)) throw new Error('« </script » interdit dans le code ossature 3D');
  return lire('src', 'ossature3d', 'index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${lire('src', 'interface', 'style.css') + lire('src', 'section', 'style.css') + lire('src', 'ossature3d', 'style.css')}</style>`)
    .replace('<script id="oss3d" src="oss3d.bundle.js"></script>', () => `<script id="oss3d">\n${code}</script>`);
}
/** Produit la page Pont thermique autonome (dist/pont_thermique.html). */
export function construirePont() {
  MODULES.pont = ['../modele/nombres.js', '../modele/criteres.js', '../modele/historique.js', '../modele/reglages.js', '../modele/texte_voix.js', '../thermique/acces.js', '../thermique/materiaux.js', '../thermique/paroi.js', '../thermique/humidite.js', '../thermique/etude.js', 'calcul.js', 'liaisons.js', 'etude.js', 'exemples.js', '../interface/base.js', '../interface/boite.js', '../interface/affichage.js', '../interface/voix.js', '../interface/tableau_ab.js', '../interface/modules.js', '../interface/visites.js', '../interface/visite.js', '../interface/accueil.js', 'app.js'];
  const code = `(function () {\n'use strict';\n${assembler('pont')}\n})();\n`;
  const css = lire('src', 'interface', 'style.css') + lire('src', 'thermique', 'style.css') + lire('src', 'pont', 'style.css');
  if (/<\/script/i.test(code)) throw new Error('« </script » interdit dans le code pont');
  return lire('src', 'pont', 'index.html')
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>\n${css}</style>`)
    .replace('<script id="pont" src="pont.bundle.js"></script>', () => `<script id="pont">\n${code}</script>`);
}
/** Page qui ouvre directement la lecture facilitée (dist/lecture_facilitee.html). */
export function construireOuverture(cible) {
  const a = cible + '?mode=facile';
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<title>RDM Lycée – lecture facilitée</title>
<meta http-equiv="refresh" content="0; url=${a}">
</head>
<body style="font: 24px/1.5 Arial, sans-serif">
<p><a href="${a}">Ouvrir RDM Lycée en lecture facilitée</a></p>
</body>
</html>
`;
}
/** Produit le HTML autonome complet. */
export function construire() {
  let html = lire('src', 'interface', 'index.html');
  const css = lire('src', 'interface', 'style.css');
  const app = regrouperInterface();
  const moteur = regrouperMoteur();
  const modele = regrouperModele();
  for (const [nom, code] of [['moteur', moteur], ['modele', modele], ['interface', app]]) {
    if (/<\/script/i.test(code)) throw new Error(`« </script » interdit dans le code ${nom}`);
  }
  const remplacer = (motif, par) => {
    if (!motif.test(html)) throw new Error('Marqueur absent de index.html : ' + motif);
    html = html.replace(motif, () => par);
  };
  remplacer(/<link rel="stylesheet" href="style\.css">/, `<style>\n${css}</style>`);
  remplacer(/<script id="moteur" src="moteur\.bundle\.js"><\/script>/, `<script id="moteur">\n${moteur}</script>`);
  remplacer(/<script id="modele" src="modele\.bundle\.js"><\/script>/, `<script id="modele">\n${modele}</script>`);
  remplacer(/<script id="interface" src="interface\.bundle\.js"><\/script>/, `<script id="interface">\n${app}</script>`);
  return html;
}

// Exécution directe : écrit dist/index.html
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const html = construire();
  mkdirSync(join(racine, 'dist'), { recursive: true });
  writeFileSync(join(racine, 'dist', 'index.html'), html);
  writeFileSync(join(racine, 'dist', '.nojekyll'), '');
  writeFileSync(join(racine, 'dist', 'thermique.html'), construireThermique());
  writeFileSync(join(racine, 'dist', 'pont_thermique.html'), construirePont());
  writeFileSync(join(racine, 'dist', 'ossatures.html'), construireOssatures());
  writeFileSync(join(racine, 'dist', 'sections.html'), construireSections());
  writeFileSync(join(racine, 'dist', 'elements_finis.html'), construireEf());
  writeFileSync(join(racine, 'dist', 'ossatures_3d.html'), construireOss3d());
  writeFileSync(join(racine, 'dist', 'lecture_facilitee.html'), construireOuverture('index.html'));
  console.log(`dist/index.html généré (${(html.length / 1024).toFixed(0)} Ko, autonome, hors ligne) dist/ossatures.html, dist/ossatures_3d.html, dist/sections.html, dist/elements_finis.html, dist/thermique.html et dist/pont_thermique.html`);
}
