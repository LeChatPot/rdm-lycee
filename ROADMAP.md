# Feuille de route — RDM Lycée

Chaque étape n'est considérée comme terminée que lorsque **tous ses critères de validation** sont atteints et que `npm test` est vert. Les références « RDM 7 » renvoient aux manuels de Y. Debard (IUT du Mans).

## v1.0 — Poutre en flexion (faite)

- [x] Moteur par la méthode des déplacements, 8 exemples du manuel RDM – Flexion validés à 0,1 %.
- [x] Interface autonome hors ligne, Annuler / Rétablir, outils explicites, mode « Je calcule d'abord », compte rendu imprimable.

## v2.0 — Interface calquée sur RDM 7 – Flexion

- [x] Même structure d'écran, même démarche et même vocabulaire que RDM 7 – Flexion, sans ses pièges (voir CLAUDE.md).
  Critère : test Playwright vert — solive de référence vérifiée dans RDM 7, en moins de 10 clics après « Nouvelle étude » ; exemple 1 du manuel (réactions identiques).

## Accessibilité

- [x] **Lecture facilitée** de la page Flexion (tailles, contraste, motifs, description, voix, loupe, clavier).
  Critère : `recette_lecture.mjs` verte dans 5 configurations et 2 résolutions (daltonisme simulé compris), scénario entièrement au clavier.
- [ ] Écoute réelle de la voix et essai avec un lecteur d'écran (NVDA) sur un PC du lycée.
- [x] Lecture facilitée des pages Thermique et Pont thermique.
- [x] **Prise en main** : écran d'accueil « Que veux-tu faire ? » et visite guidée de chaque page (clavier, lecture facilitée, voix).

## Module Thermique

- [x] **A. Paroi multicouche** (R, U, φ, températures), comparaison de deux parois.
  Critère : calcul à la main et flux de RDM 7 Éléments finis (1,37533508 W/m²) retrouvés à 0,1 %.
- [x] **Ossature et humidité** (indicatif, textes officiels des méthodes à relire).
  Critère : limites haute et basse à la main ; calcul 2D indépendant à 2 % ; débit condensé d'un cas à deux couches à 0,1 %.
- [x] **Confort d'été et carbone** (indicatif ; carbone : valeurs saisies).
  Critère : exemples 1, 2 et 4 des Règles Th-Bat 2020 (§ 6.3.1bis.3) au dernier chiffre publié (sauf le décalage de l'exemple 4 : plage officielle de simulation, 5,831 h confirmé par un calcul indépendant) ; calcul pas à pas dans le temps à 1 %.
- [x] **B. Pont thermique en 2D** (isothermes, flux, ψ), indicatif.
  Critère : cas 1 et 2 d'ISO 10211 (valeurs publiées par QuickField), TS L1 du manuel à 0,1 %, coin exact, accord avec le 1D, écart de maillage affiché.
  TS L8 : 17,42 W/m², entre les deux bornes rigoureuses (17,18 et 17,46) ; le 17,72 affiché par RDM 7 dans le manuel les dépasse, la référence 17,5 est retrouvée à 0,5 %.
- [ ] Pont thermique : règles de coupe et valeurs de NF EN ISO 10211 à relire dans la norme.
- [ ] **C. Lecture des fichiers `.cal`** de RDM 7.
  Critère : températures de RDM 7 retrouvées nœud par nœud.

## v2.1 — Menu Outils (seulement sur demande)

- [ ] Vérifications ELU / ELS, kmod, γM, catégories G/Q, mode « Je calcule d'abord », rangés hors de l'écran principal.

## v2.2 — Compléments de la poutre

- [x] **Sections variables par tronçon** (Iz et A différents d'un tronçon à l'autre).
  Critère : poutre console à deux tronçons d'inerties différentes — flèche en bout égale à la formule analytique (intégration par tronçons) à 0,1 % ; cas équivalent du manuel RDM – Flexion si disponible.
- [x] **Sections en T et en U** (paramétrées, centre de gravité et vsup ≠ vinf).
  Critère : A, Iz, v de l'exemple 7 (section en T) retrouvés à 0,1 % ; un profilé UPN comparé à NF EN 10365 (A, Iy) à 0,5 %.
- [ ] **Flèche finale du bois avec kdef** (wfin = winst·(1 + kdef), selon NF EN 1995-1-1 §2.3.2.2 et tab. 3.2 ; classes de service 1 à 3).
  Critère : solive C24 calculée à la main (formule 5pL⁴/384EI puis ×(1 + kdef)) retrouvée à 0,1 % ; valeurs kdef citées avec leur tableau.
- [ ] **Vérification au cisaillement** (contrainte de cisaillement maximale : τ = 1,5 T/A pour le rectangle, T/Aâme pour les I ; comparaison à fv,d pour le bois avec kcr, à fy/√3 pour l'acier).
  Critère : deux cas analytiques (rectangle bois, IPE) à 0,1 % ; sources NF EN 1995-1-1 §6.1.7 et NF EN 1993-1-1 §6.2.6 citées.

## v2.3 — Aide au dimensionnement

- [x] **Optimisation automatique de section** (équivalent du menu « Optimiser » de RDM 7) : plus petite section d'une famille (IPE, HEA, rectangle bois de hauteur variable…) vérifiant contrainte et/ou flèche limite.
  Critère : exemple 8 du manuel (D = 32,00 mm pour σ, D = 107,49 mm pour la flèche) retrouvé ; pour une famille de profilés, le résultat est le premier profilé conforme et le précédent est non conforme (test).
- [x] **Cas de charges alternés** (charge d'exploitation placée travée par travée pour obtenir les moments maximaux sur poutre continue).
  Critère : poutre continue à 2 ou 3 travées égales — moments sur appui et en travée conformes aux coefficients des tables classiques de RDM à 0,1 % ; enveloppe des diagrammes affichée.

## v3 — Module Ossatures 2D

- [x] **Portiques plans** (nœuds, barres, liaisons, charges nodales et réparties), méthode des déplacements à 3 ddl par nœud.
  Critère : au moins 3 exemples chiffrés du manuel RDM – Ossatures (fiche `docs/references-rdm7/ossatures.md`) retrouvés à 0,1 % (déplacements et réactions).
- [x] **Treillis** (barres articulées) avec efforts normaux affichés (traction / compression).
  Critère : un treillis isostatique comparé à la méthode des nœuds (calcul manuel) et un exemple du manuel RDM – Ossatures, à 0,1 %.
- [x] **Flambement** (charge critique d'Euler, longueurs de flambement) et modes propres.
  Critère : poutre bi-articulée Fcr = π²EI/L² à 0,1 % ; mode de flambement d'un exemple du manuel RDM – Ossatures retrouvé à 0,5 %.
- [ ] Vérification simplifiée au flambement (Eurocodes).
- [x] **Ossatures 3D** (spatiale et plancher), 6 ddl par nœud, rotules, Timoshenko au choix ; vue tournante, déformée, diagrammes des six efforts.
  Critère : exemples 4, 5 et E10 et sections S10, S11 du manuel RDM – Ossatures retrouvés à 0,1 % (ou à l'arrondi imprimé) ; ossature plane refaite en 3D identique au moteur plan ; recette `recette_ossature3d.mjs` verte.
- [x] Ossatures 3D : **flambement et modes propres**.
  Critère : F7, F8 (4 cas), D3, D5 et D6 du manuel RDM – Ossatures à 0,1 % (ou à l'arrondi imprimé) ; fréquence d'une console calculée à l'écran égale à la formule ; recette verte.
- [x] Ossatures 3D : **déversement** (petites rotations ou rotations modérées) et **masses ajoutées**.
  Critère : F4 (3 chargements, 2 hypothèses) et F6 (couples et force, 2 hypothèses) du manuel RDM – Ossatures avec les valeurs de RDM 7 maillage par maillage ; D8 à 20 éléments ; recette verte.
- [x] Ossatures 3D : **gauchissement des profilés en I** (flambement et modes).
  Critère : déversement d'un IPE 300 sous moment constant sur appuis à fourche égal à la formule de Vlasov (écart < 10⁻⁵ avec 20 éléments) ; vibrations de torsion avec gauchissement égales à la formule ; résultat indépendant de la direction de la poutre (test).
- [ ] Ossatures 3D : gauchissement dans les efforts (bimoment), cas de charges et combinaisons, fichiers `.por` spatiaux de RDM 7, comparaison A / B.
- [x] Ergonomie identique au module Poutre (Annuler, outils explicites, tutoiement).
  Critère : test d'interface dédié vert.

## v3 bis — Sections dessinées

- [x] **Section quelconque** : contour, rayons, trous ; inerties, torsion, centre de torsion, gauchissement, aires cisaillées, contraintes.
  Critère : exercices de sections des manuels RDM 7 retrouvés à 0,1 % (0,2 % sur J quand le maillage du manuel n'est pas convergé, justifié dans le test).
- [x] Section dessinée utilisée dans Flexion et Ossatures.
  Critère : même Iz dans les trois pages ; test d'interface dédié vert.
- [x] **Section en plusieurs matériaux** : bois-acier, acier-béton, béton armé fissuré, lamellé-collé panaché.
  Critère : cinq sections calculées à la main (Huygens avec n, inserts, béton armé b·x²/2 = n·As·(d − x)) retrouvées à 0,1 % ; recette Sections verte.
- [x] **Flexion déviée** dans Flexion : section inclinée (panne), charges horizontales.
  Critère : panne sur deux appuis calculée par plan (5pL⁴/384EI, σ = M/Wz + M/Wy) retrouvée à 0,1 % ; actions de liaison, angle de la flèche et axe neutre vérifiés ; recette flexion déviée verte.
- [x] Flexion déviée des sections à axes principaux inclinés (**cornières**).
  Critère : console et poutre sur deux appuis en cornière comparées à la flexion dissymétrique écrite avec K = [[Iz, Iyz], [Iyz, Iy]] (sans passer par les axes principaux), à 0,1 % ; θ et I1, I2 par le cercle de Mohr ; recette verte.
- [x] Flexion déviée des **sections en plusieurs matériaux**.
  Critère : bois C24 renforcé d'un plat S235 en console sous Fy et Fz : Iz*, Iy* par Huygens avec n, flèches F L³/3EI*, contrainte du bois et de l'acier (n × σ*) à 0,1 % ; recette verte.
- [x] Torsion et cisaillement des sections en plusieurs matériaux.
  Critère : arbre composite (GJ = G1·J1 + G2·J2, τ = Mt·G·r / GJ), rectangle en deux pièces du même bois (J et k = 5/6 du rectangle), bois sur plat d'acier (τ = T·S*/(Iz*·b), aire cisaillée par l'énergie) à 0,1 % ; recette Sections verte.

## v4 — Mode professeur

- [ ] **TP verrouillé partagé par lien** : l'enseignant prépare une étude, fixe les données non modifiables et les questions, et obtient un lien (données encodées dans l'adresse, sans serveur).
  Critère : un lien ouvert dans un autre navigateur restitue exactement l'étude ; les champs verrouillés ne sont pas modifiables ; test d'interface.
- [ ] **Export du compte rendu au gabarit La Salle** (en-tête, cartouche, sources).
  Critère : PDF produit conforme au gabarit (vérification visuelle par l'enseignant) et contenant les résultats chiffrés et la source de chaque donnée.
- [ ] **Intégration Moodle par code résultat** : l'élève obtient un code de contrôle (dépendant de ses résultats) à saisir dans un test Moodle.
  Critère : le code est reproductible, change si un résultat change, et ne se devine pas sans faire le calcul (test).
- [ ] **Puis LTI 1.3** (lancement depuis Moodle et retour de note).
  Critère : lancement et retour de note validés sur une plateforme Moodle de test ; aucune donnée personnelle stockée hors Moodle.

## v5 — Éléments finis plans simplifiés

- [x] Plaques en contraintes planes (triangles à 6 nœuds), déformations planes, révolution ; maillage automatique, iso-contraintes de von Mises.
  Critère : au moins 2 exemples du manuel RDM – Éléments finis (fiche `docs/references-rdm7/elements_finis.md`) retrouvés à 1 % ; convergence vérifiée en raffinant le maillage (test).
- [x] Lecture pédagogique des résultats (zones les plus sollicitées, comparaison avec la théorie des poutres).
  Critère : sur une poutre élancée maillée, contrainte en fibre extrême égale à Mf·v/Iz à 2 %.
- [x] **Thermique 2D** dans la page Éléments finis : températures imposées, convection, flux, sources, régime transitoire ; chaleur reçue par chaque côté.
  Critère : TS L1 et TT L1 du manuel RDM – Éléments finis à 0,1 % ; solutions exactes (paroi, cylindre, source) ; aucune oscillation au début d'un choc thermique.
- [x] **Plaques en flexion** (Kirchhoff, triangles DKT) : appuis, encastrements, symétries, pression, forces ; flèche et moments.
  Critère : PLA 1 du manuel (pression et force au centre) et série de Navier à 0,1 % ; test du « patch ».
- [x] **Thermique en plusieurs matériaux** (zones rectangulaires, mur multicouche TS L2, TS L8).
  Critère : TS L2 du manuel à 0,1 % (Ti, Tm, Te, φri) ; mur plan en couches exact ; TS L8 entre les bornes rigoureuses ; recette verte.
- [x] Rayonnement vers un milieu infini (TS NL1 à NL3, TT NL1, TT NL2).
- [x] Modes propres des plaques (PLA 2, PLA 3).
- [x] Modes propres en élasticité plane et de révolution.
  Critère : barre en vibration longitudinale (solution exacte) et poutre élancée (Euler) à 0,1 % ; recette verte.
- [x] Zones de forme quelconque (disque, polygone à sommets arrondis).
  Critère : cylindre plein en deux matériaux avec source (solution exacte) à 0,1 % ; recette verte.
- [x] Rayonnement entre deux faces de la pièce (facteurs de forme) : parois d'un trou, méthode des radiosités.
