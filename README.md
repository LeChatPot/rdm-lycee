# RDM Lycée — calcul de poutres en flexion

Logiciel pédagogique de résistance des matériaux pour la **Terminale STI2D Architecture et Construction** (AC). Il calcule une poutre droite en flexion plane avec **la même organisation d'écran, la même démarche et le même vocabulaire que RDM 7 – Flexion** (Y. Debard, IUT du Mans), utilisé à l'épreuve pratique du bac, mais sans ses pièges d'ergonomie.

C'est **une seule page web autonome** : elle fonctionne hors ligne, sans installation, sur les PC du lycée, les tablettes et les Chromebooks.

## Ce que fait la version 2

- Démarche de RDM 7 : Nouvelle étude, nœuds, matériau, section droite, liaisons, charges, résultats.
- Sections paramétrées (ronds, carrés, rectangles, I, T, U, quelconque) et bibliothèque IPE, HEA, HEB.
- Matériaux : aciers S235, S275, S355, bois C24, lamellé-collé GL24h, panneaux, aluminium, béton C25/30, ou valeurs saisies.
- Liaisons : appui simple, encastrement, rotule, pente nulle, appuis élastiques, déplacement et pente imposés.
- Charges : force nodale (et couple), uniformément répartie, linéaire, poids propre (g = 10 m/s² comme RDM 7).
- **Flexion déviée** : section inclinée (panne de toiture), cornière (axes principaux inclinés), forces et charges horizontales (vent) ; flèche totale et sa direction, Mfz et Mfy, contrainte maximale, axe neutre.
- **Charge variable travée par travée** (poutre continue) : enveloppe de Mf, T et flèche en tirets, travées à charger pour chaque maximum.
- **Cas de charges et combinaisons** (menu Outils) : cas G et Q, puis ELU 1,35 G + 1,5 Q, ELS G + Q ou ELS quasi-permanente G + ψ2·Q (NF EN 1990) affichés sans ressaisir les charges (liste Chargement dans la barre) ; flèche finale du bois (fluage, NF EN 1995-1-1) ; comparaison de sections sous les mêmes charges.
- Résultats : déformée, pente, T, Mf, contraintes, valeur en un point, extrêmes marqués sur le graphe, rapport L/flèche, notice imprimable.
- Sections par tronçon, menu **Optimiser**, carte des contraintes, export PNG du dessin.
- Exemples prêts à ouvrir et, en option, deux études côte à côte.
- **Lecture facilitée** (menu Affichage, ou `index.html?mode=facile`) : gros caractères, contraste fort, description en texte, lecture à voix haute, loupe, clavier.
- Page **Thermique** à part (`dist/thermique.html`) : paroi multicouche, humidité, confort d'été, carbone et, en option, deux parois comparées côte à côte.
- Page **Ossatures** à part (`dist/ossatures.html`) : portiques, treillis, fermes, cas de charges et combinaisons, N, T, Mf, σ, flambement, modes propres, fichiers `.por` de RDM 7.
- Page **Ossatures 3D** à part (`dist/ossatures_3d.html`) : ossature spatiale ou plancher, vue en perspective que l'on tourne, déformée, diagrammes des six efforts (N, TY, TZ, Mt, MfY, MfZ), contrainte normale, réactions, flambement, modes propres.
- Page **Sections** à part (`dist/sections.html`) : section dessinée (contour, rayons, trous), caractéristiques, torsion, cartes de contraintes, calcul de Iz à la main ; sections en plusieurs matériaux (bois-acier, acier-béton, béton armé fissuré, lamellé-collé panaché), avec leur torsion et leur cisaillement (G de chaque matériau, τ dans chaque matériau) ; la section sert ensuite dans Flexion et Ossatures, et leurs efforts N, Ty, Mfz arrivent d'un clic dans la page Sections.
- Page **Éléments finis** à part (`dist/elements_finis.html`) : plaques, pièces longues, pièces de révolution ; déformée, cartes de contraintes, coupe, concentration de contraintes (Kt), directions principales, cercle de Mohr, température, modes propres ; thermique (convection, rayonnement, flux, sources, transitoire, pièce en plusieurs matériaux, zones rectangle, disque ou polygone, rayonnement et air immobile entre les parois d'un trou) ; élasticité en plusieurs matériaux (bilame) ; plaques en flexion (flèche, moments, modes propres).
- Page **Pont thermique** à part (`dist/pont_thermique.html`) : liaison type à choisir, épaisseurs dans la liste, solutions A / B côte à côte, isothermes, flux, condensation, calcul de ψ pas à pas. Dessin libre possible.
- Fichiers de RDM 7 (.fle) : ouverture et enregistrement, vérifiés dans les deux sens.
- Corrigé par rapport à RDM 7 : charge visible dès le clic et jamais doublée, outil actif toujours affiché, calcul et dessin à jour en permanence, Annuler / Rétablir, pas de limite de nœuds, virgule acceptée, messages clairs.

## Captures

| Poutre de 4 m : charge appliquée | Déformée |
|---|---|
| ![Charge](docs/captures/06_charge_appliquee.png) | ![Déformée](docs/captures/07_deformee.png) |

| Exemple 1 du manuel : Mf | Toutes les liaisons et charges |
|---|---|
| ![Mf](docs/captures/26_ex1_Mf.png) | ![Liaisons et charges](docs/captures/36_toutes_liaisons_et_charges.png) |

## Utiliser le logiciel

- **Sans rien installer** : ouvre `dist/index.html` (après construction) ou la page publiée sur GitHub Pages. Un double-clic sur le fichier suffit ; on peut aussi le copier sur une clé USB ou le déposer sur Moodle.

## Lancer le projet sur ton ordinateur (développement)

Prérequis : [Node.js](https://nodejs.org/fr) version 20 ou plus récente (version LTS conseillée). La seule dépendance, `playwright-core`, sert au test d'interface.

```bash
npm test          # valide le moteur sur les 8 exemples du manuel RDM – Flexion (tolérance 0,1 %)
npm run build     # produit dist/index.html (un seul fichier, hors ligne)
npm run dev       # construit puis ouvre un petit serveur local : http://localhost:8080
```

Test d'interface (facultatif, il faut Chrome ; lance `npm install` une première fois) :

```bash
npm run test:interface   # rejoue la recette comme un élève et régénère docs/captures/
```

## Organisation du dépôt

```
src/moteur/      moteur de calcul (modules ES, sans dépendance)
  materiaux.js   matériaux et sources normatives
  sections.js    profilés du commerce et caractéristiques des sections
  outils.js      tolérances, pondération des charges
  calcul.js      méthode des déplacements (éléments poutre d'Euler-Bernoulli)
  index.js       point d'entrée (objet MoteurRDM)
src/modele/      étude, annuler / rétablir, passage au moteur, notice (sans écran)
src/thermique/   page Thermique : moteur paroi, conductivités, interface
src/ossature/    page Ossatures : calcul, étude, dessin, interface
src/ossature3d/  page Ossatures 3D : calcul (6 ddl par nœud), flambement et modes propres, sections, étude, interface
src/section/     page Sections : géométrie, maillage, torsion, dessin, interface
src/ef/          page Éléments finis : solveur, élasticité, thermique, plaques (DKT), étude, interface
src/pont/        page Pont thermique : calcul 2D, interface
src/interface/   page HTML, feuille de style, dessin, boîtes de dialogue, application
scripts/         build.mjs (construction de dist/) et serveur.mjs (serveur local)
tests/           validation du moteur (node --test) et recette d'interface (Playwright)
docs/            captures d'écran et fiches de référence RDM 7
dist/            page construite, publiée sur GitHub Pages (non versionnée)
```

## Publier sur GitHub Pages, pas à pas

Une fois publié, le logiciel est accessible par une adresse du type `https://ton-identifiant.github.io/rdm-lycee/`, à donner aux élèves ou à mettre dans Moodle.

1. **Crée un compte** sur [github.com](https://github.com) si tu n'en as pas.
2. **Crée un dépôt vide** : bouton « New repository », nom `rdm-lycee`, visibilité « Public » (GitHub Pages gratuit exige un dépôt public), **ne coche rien** (pas de README, pas de licence : ils existent déjà).
3. **Envoie le projet** depuis le dossier `rdm-lycee` (terminal ou Git Bash sous Windows) :
   ```bash
   git remote add origin https://github.com/TON-IDENTIFIANT/rdm-lycee.git
   git push -u origin main
   ```
   GitHub demande de s'identifier : le plus simple est d'installer [GitHub CLI](https://cli.github.com/) puis de taper `gh auth login` une fois.
4. **Active GitHub Pages** : dans le dépôt, onglet **Settings** → **Pages** → rubrique « Build and deployment » → **Source : GitHub Actions**.
5. **Lance la publication** : onglet **Actions** → « Publier sur GitHub Pages » → « Run workflow » (ou envoie simplement un nouveau commit sur `main`). Le robot lance les tests, construit la page et la publie. Une coche verte = c'est en ligne ; l'adresse s'affiche dans Settings → Pages.
6. **Ensuite**, chaque `git push` sur `main` republie automatiquement. Si un test échoue, rien n'est publié et l'ancienne version reste en ligne.

## Sources

Calcul et exemples de validation :
- Y. Debard, *RDM – Flexion*, manuel d'exercices du logiciel RDM 7, IUT du Mans, Université du Mans — exemples 1 à 8 (§6) utilisés pour les tests : <https://iut.univ-lemans.fr/ydlogi/> (site des logiciels et cours de Y. Debard).

Données matériaux, profilés et charges (citées aussi dans le code, à côté de chaque valeur) :
- NF EN 10365 — profilés en acier laminés à chaud en I et H : dimensions, masses et caractéristiques (IPE, HEA, HEB).
- NF EN 1993-1-1 et son annexe nationale NF EN 1993-1-1/NA — calcul des structures en acier (E, fy, γM0).
- NF EN 338 — bois de structure, classes de résistance (C24).
- NF EN 14080 — bois lamellé-collé (GL24h).
- NF EN 1995-1-1 — calcul des structures en bois (kmod, γM ; kdef pour la v1.1).
- NF EN 12369-1, NF EN 312, NF EN 622-5 — panneaux à base de bois (valeurs indicatives).
- NF EN 1999-1-1 — calcul des structures en aluminium.
- NF EN 1992-1-1 — calcul des structures en béton (C25/30).
- ISO 10211 (cas 1 et 2) et ISO 13786 (mur de béton), valeurs publiées par QuickField : <https://quickfield.com/advanced/iso_10211_2007_case2.htm> ; géométrie du cas 2 : documentation COMSOL.
- Y. Debard, *RDM – Éléments finis*, exercices TS L1, TS L2, TS L8, TT L1 et PLA 1.
- Y. Debard, *RDM – Ossatures, manuel d'exercices* (2011) : exemples 4 (plancher), 5 (ossature spatiale), E10 (treillis spatial), S10, S11, F4, F6, F7, F8, D3, D5, D6 et D8 ; bibliothèque de profilés de RDM 7.04 (Iy, J, coefficients d'aire cisaillée des IPE, HEA, HEB).
- S. Timoshenko, J. N. Goodier, *Theory of elasticity*, § 109 : torsion du rectangle (constante J).
- S. Timoshenko, J. Gere, *Theory of elastic stability*, chap. 6 : déversement d'une poutre en I sous moment constant (torsion de Vlasov, gauchissement).
- J.-L. Batoz, K.-J. Bathe, L.-W. Ho, « A study of three-node triangular plate bending elements », *Int. J. Numer. Meth. Eng.* 15 (1980) : élément DKT.
- S. Timoshenko, S. Woinowsky-Krieger, *Theory of plates and shells* : plaque circulaire encastrée, série de Navier.
- Règles Th-Bat 2020, version du 29 avril 2026 (ministère chargé de la construction) — λ, μ, ρ, Cp, Rsi, Rse, lames d'air, exemples d'inertie, valeurs repères de ψ.
- NF EN 1990 et NF EN 1991-1-1 — bases de calcul (combinaisons ELU / ELS), poids volumiques et charges d'exploitation.

Les normes NF EN sont publiées par l'AFNOR : <https://www.boutique.afnor.org>.

## Licence

Code sous licence MIT (voir `LICENSE`). Le logiciel RDM 7 et ses manuels restent la propriété de leur auteur (IUT du Mans) ; ce projet n'en reprend aucun code.
