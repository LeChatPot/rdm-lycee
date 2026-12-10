# Instructions pour Claude Code — projet RDM Lycée

Tout se fait **en français** : code commenté en français, noms de variables en français quand c'est naturel, documentation, messages d'interface, messages de commit.

## Objectif pédagogique

Logiciel de résistance des matériaux pour la **Terminale STI2D AC** (lycée La Salle, Troyes), puis pour les collègues (autres établissements, BTS). Les élèves passent l'épreuve pratique du bac sur RDM 7 – Flexion : le logiciel apprend la MÊME démarche, avec le même vocabulaire, en plus simple et sans les pièges. Il affiche l'équilibre, les hypothèses et les unités.

Trajectoire : module **Poutre (flexion)** aujourd'hui, puis modules **Ossatures 2D** et **Éléments finis plans** inspirés de RDM 7 (Y. Debard, IUT du Mans). Voir `ROADMAP.md`.

Références utiles : `docs/references-rdm7/` (fiches de pilotage et de vérification RDM 7 : flexion, ossatures, éléments finis, sections).

## Règles NON négociables

1. **Justesse du calcul avant tout.**
   - Tout changement du moteur (`src/moteur/`) doit garder `npm test` vert. Jamais de tolérance relâchée pour faire passer un test.
   - Chaque nouvelle fonction de calcul arrive avec **son test** dans `tests/`, de préférence tiré d'un **exemple chiffré des manuels RDM 7** (Flexion, Ossatures, Éléments finis) ou d'une **formule de RDM classique** (ex. flèche 5pL⁴/384EI) dont la source est citée dans le test. Tolérance 0,1 % sauf justification écrite.
   - Le moteur reste sans dépendance, en modules ES, sans accès au DOM.
2. **Données matériaux et profilés uniquement de sources officielles**, citées en commentaire à côté de la valeur (norme + tableau/article) : NF EN 10365, NF EN 338, NF EN 14080, NF EN 1990, NF EN 1991-1-1, NF EN 1992-1-1, NF EN 1993-1-1/NA, NF EN 1995-1-1, NF EN 1999-1-1… Une valeur non normative (fiche fabricant, valeur moyenne) est marquée `indicatif: true` et signalée à l'écran. Pas de valeur « de mémoire ».
3. **Interface sobre, style « Atelier »** (celui des diaporamas de formation, choisi par l'enseignant en décembre 2026) : organisation de l'écran de RDM 7 – Flexion (menus, barre verticale dans l'ordre de la démarche, barre de résultats, grande zone de dessin bleu nuit), posée sur un fond crème à points en panneaux blancs arrondis à ombre légère ; boutons sans cadre (survol teinté, choix en bleu pâle à texte bleu roi, action principale en bleu roi plein), vues de résultats en un sélecteur arrondi, étapes numérotées dans des pastilles bleues ; typographie simple (Segoe UI / police système). Couleurs dans `src/modele/reglages.js` (COULEURS_INTERFACE) et `src/interface/style.css`. Tout se fait par les barres d'outils et de petites boîtes de dialogue, jamais par un long formulaire. **Pas d'emojis, pas de dégradés**, pas de cartes décoratives (un panneau n'existe que s'il contient un outil ou un résultat), pas d'animations gratuites.
4. **Tout en français, tutoiement de l'élève** (« Choisis un outil », « Ajoute un appui »). Jamais de vouvoiement dans l'interface.
5. **Page autonome hors ligne** : `npm run build` produit un seul fichier `dist/index.html`, sans ressource externe (ni CDN, ni police en ligne, ni bibliothèque). Doit fonctionner sur les PC du lycée (navigateur récent, parfois sans droits d'installation), sur tablette (tactile, écran étroit) et sur Chromebook. Le test `tests/build.test.mjs` vérifie l'autonomie.
6. **Accessibilité : toute nouvelle fonction doit fonctionner en lecture facilitée (200 %, contraste fort, couleur jamais seule, description textuelle, clavier).** Recette : `tests/interface/recette_lecture.mjs`. Aucun nom d'élève ni information personnelle dans le dépôt.

## Défauts de RDM 7 à ne JAMAIS reproduire

- Charge à reposer par un 2e clic sans retour visible, et cumul à chaque clic : comme dans RDM 7, la valeur se saisit d'abord, puis on clique sur le nœud ; mais la consigne et la valeur restent affichées, et un nouveau clic remplace la charge au lieu de la cumuler.
- Outil qui reste actif sans le dire : l'outil actif et ce qu'il attend sont toujours affichés ; Échap ou clic droit le désactive, et un nouvel outil remplace l'ancien.
- Affichage en retard sur les données : les résultats et schémas se mettent à jour à chaque modification.
- Pas d'annulation : Annuler / Rétablir doivent couvrir toute modification.
- Limite du nombre de nœuds : aucune limite arbitraire ; un nœud s'ajoute par clic sur la poutre.
- Pas de bois ni de béton : les matériaux du bâtiment (bois massif, lamellé-collé, panneaux, béton) sont des citoyens de première classe.
- Les vérifications réglementaires (kmod, γM, catégories G/Q, combinaisons ELU/ELS) et le mode « Je calcule d'abord » ne sont PAS sur l'écran principal depuis la v2. Ils ne reviendront, dans un menu Outils, que si l'enseignant le demande.

## Manière de travailler

- **Petites étapes** : une fonctionnalité ou une correction par commit.
- **`npm test` avant chaque commit** (puis `npm run build` et `npm run test:interface` si l'interface change ; regarder les captures de `docs/captures/`).
- **Messages de commit en français**, à l'infinitif ou au présent (« Ajoute la section en T », « Corrige le signe de θ à la rotule »).
- **`CHANGELOG.md` tenu à jour** à chaque modification visible (rubrique « Non publié » puis version).
- Ne pas modifier `dist/` à la main : il est généré.
- Avant une nouvelle grande fonctionnalité, relire `ROADMAP.md` et cocher le critère de validation correspondant une fois atteint.
- Ne jamais ajouter de dépendance npm sans nécessité absolue ; le projet doit rester compréhensible par un enseignant.
