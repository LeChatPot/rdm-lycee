# Journal des modifications

Ce journal suit le format « Keep a Changelog » ; les versions suivent la numérotation sémantique (majeure.mineure.correctif).

## [Non publié]

### Ajouté
- Éléments finis, thermique : **pièce en plusieurs matériaux**. Une zone rectangulaire d’un autre matériau (couche d’isolant, brique, enduit) se pose par la boîte « Ajouter une zone » de l’étape Matériau ; matériau de la bibliothèque des Règles Th-Bat ou valeurs tapées, position et dimensions modifiables, suppression, Annuler. Le bord de chaque zone devient une ligne du maillage (comme les lignes intérieures de RDM 7). Zones dessinées avec couleur, motif, numéro et légende écrite ; bords en tirets sur la carte ; description en texte. Contrôles : exercice TS L2 du manuel (tube en deux couches, valeurs du manuel retrouvées), mur plan en trois couches (solution exacte), TS L8 (17,42 W/m², entre les bornes rigoureuses, comme la page Pont thermique). Deux exemples : tube en deux couches, mur brique, plâtre, isolant.
- Flexion : **charge variable placée travée par travée** (cas de charges alternés) sur poutre continue. Une charge d’exploitation q, posée par la palette Charges, est essayée présente ou absente sur chaque travée : le logiciel trace en tirets l’enveloppe de Mf, de T et de la flèche (le plus grand et le plus petit sur toutes les dispositions), et la description dit, pour chaque travée et chaque appui, la valeur extrême et les travées à charger. Les autres résultats sont donnés avec q sur toutes les travées. Contrôles : coefficients des tables classiques pour 2 et 3 travées égales (−qL²/8, 49/512 qL², −7/60 qL², 0,10125 et 0,075 qL²) et essai des 2ⁿ dispositions par l’équation des trois moments pour 4 travées, à 0,1 %. Nouvel exemple : poutre continue à 3 travées. La charge ne s’enregistre pas en .fle (RDM 7 – Flexion ne la connaît pas).
- Sections : **torsion et cisaillement des sections en plusieurs matériaux**. Chaque matériau a son module de cisaillement G, cité à côté de sa source (acier et aluminium ν = 0,3, béton non fissuré ν = 0,2, bois Gmean de NF EN 338 et NF EN 14080 ; C30 et GL28h marqués indicatifs). Résultats : constante de torsion homogénéisée J*, rigidité de torsion GJ, rigidités au cisaillement G·Ay et G·Az, centre de torsion, et cisaillement maximal τ de chaque matériau sous Ty, Tz et Mt (onglet Contraintes, message, notice, lecture à voix haute). Calcul par éléments finis sur un maillage commun à toutes les pièces, avec les conditions exactes au bord et aux interfaces. Contrôles : arbre composite (GJ = G1·J1 + G2·J2), rectangle en deux pièces, bois sur plat d'acier (Jourawski sur la section homogénéisée), à 0,1 %.
- Flexion : **flexion déviée des sections en plusieurs matériaux** dessinées dans la page Sections (bois renforcé d'acier, mixte acier-béton…). La page Sections transmet Iy et Iyz homogénéisés et le bord de chaque matériau ; la contrainte de chaque matériau vaut n × σ de la section homogénéisée et est comparée à sa propre résistance (fy, fm,k, fck). Message, description et notice donnent une ligne par matériau.
- Flexion : **flexion déviée des cornières** et des sections dont les axes principaux sont inclinés (Iyz non nul, section dessinée dans la page Sections). Le calcul se fait selon les axes principaux, puis les résultats sont ramenés aux axes y et z de la section ; une cornière fléchit de travers même sous une charge verticale. L'encart Coupe montre les axes principaux 1 et 2 ; la description compare avec le calcul plan avec Iz seul (celui de RDM 7 – Flexion). Exemple : console en cornière L 60 × 60 × 6 (6,09 mm au lieu de 3,40 mm avec Iz seul). Des sections d'orientations différentes sur une même poutre sont refusées avec un message.
- Flexion : **flexion déviée**. Inclinaison α de la section dans la boîte Section (panne de toiture), force horizontale Fz, charge répartie verticale, horizontale ou selon l'axe de la section (vent sur une lisse de bardage). La poutre est calculée dans les deux plans de la section puis les résultats sont superposés : flèche totale et sa direction, Ty et Tz, Mfz et Mfy, contrainte maximale σ = Mz·y/Iz + My·z/Iy, axe neutre, actions de liaison Fy, Fz, Mz, My. Encart « Coupe » qui montre la section inclinée et la direction de la flèche ; description en texte ; notice. Iy des profilés IPE, HEA, HEB (NF EN 10365) et des sections dessinées dans la page Sections. Deux exemples : panne de toiture inclinée de 20°, lisse de bardage sous le vent. Une cornière (axes principaux inclinés) est refusée avec un message ; une étude en flexion déviée ne s'enregistre pas en .fle (RDM 7 – Flexion ne la calcule pas).
- Sections : **sections en plusieurs matériaux** (bois renforcé d'acier, mixte acier-béton, béton armé, lamellé-collé panaché). Un matériau par pièce, pièces ajoutées (plat, lamelle, dalle, armature), une pièce posée dans une autre la remplace. Coefficient d'équivalence n, section homogénéisée (A*, Iz*, EI), contraintes dans chaque matériau comparées à sa résistance, diagramme σ discontinu, calcul à la main pièce par pièce ; béton armé fissuré (béton tendu négligé, axe neutre, inertie fissurée). Matières dessinées avec couleur et motif. La section passe dans Flexion et Ossatures, homogénéisée dans le matériau choisi, avec un rappel dans « Mes sections ». Quatre exemples.
- Ossatures 3D : **gauchissement des profilés en I** (torsion de Vlasov) dans le flambement et les modes propres ; Iω des IPE, HEA, HEB repris de la bibliothèque de RDM 7, champ Iω pour une section quelconque. Le déversement des profilés en I n'est plus sous-estimé (hangar : λ = 9,12 au lieu de 7,53). Contrôles : formule de Vlasov du déversement sous moment constant, vibrations de torsion, même résultat quelle que soit la direction de la poutre.
- Ossatures 3D : **déversement** dans le flambement (les moments fléchissants et de torsion comptent), avec l'hypothèse « rotations modérées » ou « petites rotations » comme dans RDM 7 ; exercices F4 et F6 du manuel retrouvés maillage par maillage. **Masses ajoutées** sur un nœud ou le long d'une poutre, pour les modes propres (D8 du manuel). Deux exemples : console mince qui déverse (F4), console avec masses (D8).
- Ossatures 3D : **flambement** (coefficients critiques, formes, effort normal critique et longueur de flambement de chaque poutre comprimée) et **modes propres** (fréquences, périodes, formes ; calculés même sans charge). Formes animées seulement à la demande. Exercices F7, F8, D3, D5 et D6 du manuel RDM – Ossatures retrouvés ; pour D5 et D6, mêmes fréquences que RDM 7 avec chaque maillage.

### Corrigé
- Flexion : A et Iz d'une section dessinée s'affichent avec 5 chiffres (et non « 719,3181818 cm² »).
- Toutes les pages : les boutons enfoncés sont annoncés au lecteur d'écran (`aria-pressed` vaut maintenant « true » ou « false », au lieu d'être vide ou absent).
- Ossatures 3D : pour une ossature plancher, l'onglet Flambement explique pourquoi il n'y a pas d'instabilité. Les formes des modes montrent la rotation des sections (ruban). L'amplification de la déformée et des formes ne change plus quand la vue tourne.
- Ossatures 3D : une grandeur nulle partout n'est plus dessinée en grand ; les nœuds suivent la déformée ; un seul cercle par nœud de treillis ; le treillis E10 s'ouvre sous un angle lisible ; plancher : plus de faux modes de vibration dans le plan.
- Page **Ossatures 3D** (`dist/ossatures_3d.html`) : ossature spatiale ou plancher ; nœuds par coordonnées, poutres en cliquant deux nœuds, nœud au milieu d'une poutre, rotules ; sections (rectangle, rond, tubes, IPE, HEA, HEB, section quelconque) et orientation φ ; acier, aluminium, béton, bois C24 et GL24h (G de la norme) ; encastrement, rotule, appuis, liaison au choix ; forces et couples sur un nœud, forces et charges réparties sur une poutre, poids propre ; effort tranchant compté au choix (Timoshenko). Vue en perspective que l'on tourne (souris, Maj + flèches, vues de dessus, de face, de côté) ; déformée ; diagrammes de N, TY, TZ, Mt, MfY, MfZ et de la contrainte ; valeurs en un point d'une poutre ; réactions, équilibre, degré d'hyperstaticité ; notice ; lecture facilitée et clavier. Formes toutes faites (portique, plancher, équerre, tour en treillis, trépied) et six exemples, dont les exercices 4, 5 et E10 du manuel RDM – Ossatures. Lien depuis la boîte Nouvelle étude de la page Ossatures.
- Éléments finis, **thermique** (pièce plane ou de révolution) : températures imposées, convection, flux, source dans la matière ou en un point ; régime permanent ou transitoire avec curseur du temps ; chaleur reçue par chaque côté et bilan ; carte du froid au chaud et sens de la chaleur. Matériaux des Règles Th-Bat.
- Éléments finis, **plaque en flexion** (Kirchhoff) : appui simple, encastrement, symétrie ; charge sur toute la plaque, forces en un point ou le long d'un côté, poids propre ; flèche, moments, contrainte en surface, réactions d'appui. Forme « quart de disque ».
- Six exemples : angle de mur en béton, TS L1, tube et convection, choc thermique TT L1, plaque circulaire PLA 1, dalle carrée appuyée.
- Éléments finis : coefficient de concentration Kt (contrainte nominale proposée ou tapée), directions principales, cercle de Mohr et facettes principales au point cliqué, décrits en texte.
- Page **Éléments finis** (`dist/elements_finis.html`) : pièce plane ou de révolution, liaisons et charges posées sur les côtés, pression, poids propre, rotation, température ; maillage resserré tout seul, déformée, cartes, coupe, précision estimée ; exercices ELA 1 à 7 du manuel RDM 7.
- Sections : dessin coté ; depuis Flexion (Valeur en un point) et Ossatures (clic sur une poutre), le bouton « Contraintes dans la section » ouvre la page Sections avec la section, N, Ty et Mfz.
- Page **Sections** (`dist/sections.html`) : forme toute prête, profilé du commerce ou tracé libre ; points, rayons et trous à la souris ou dans la liste ; A, G, Iz, Iy, axes principaux, Wel, Wpl, torsion, gauchissement, aires cisaillées ; cartes de σ, τ et Von Mises ; calcul de Iz à la main (Huygens) ; comparaison A / B. Dans Flexion et Ossatures : « Mes sections ».
- Page **Ossatures** (`dist/ossatures.html`) : portiques, treillis, arcs ; nœuds sur grille ou par coordonnées, rotules, sections et matériaux par poutre, appuis inclinés et élastiques, forces, charges réparties (verticales, par mètre horizontal, horizontales, perpendiculaires, partielles), température, poids propre, cas de charges et combinaisons ; déformée, actions de liaison, N, T, Mf, σ, résultats d'une poutre, notice, comparaison A / B, mouvement possible d'un mécanisme, lecture facilitée. **Flambement** (coefficients critiques, formes, longueurs de flambement) et **modes propres** (fréquences, formes animées à la demande, masses ajoutées). Fichiers `.por` de RDM 7 ouverts et enregistrés. Moteur contrôlé sur 29 exercices officiels du manuel RDM – Ossatures (statique, flambement, modes propres) et sur 5 calculs refaits dans RDM 7.04.
- Pont thermique, page refaite : choix d'une liaison type (plancher, plancher bas, toiture, angles, refend, fenêtre), épaisseurs tapées dans la liste avec mise à jour immédiate, mur repris de la page Thermique, deux solutions A / B côte à côte, flèches du flux, zone de condensation, calcul de ψ pas à pas. Le dessin libre reste disponible ; les anciens fichiers s'ouvrent.
- Flexion : sections différentes selon les tronçons, menu Optimiser (contrainte, flèche, pente), carte des contraintes, export du dessin en PNG.
- Comparaison A / B sur les trois pages : tableau par critère, meilleure valeur encadrée et écrite, bilan en une phrase (Pont thermique : coupe de référence A).
- Flexion : menu Affichage, préréglage « Lecture facilitée » (texte d'au moins 21 px, traits épais, contraste 7:1, motifs et noms en toutes lettres, étapes numérotées) et réglages détaillés (taille, contraste, fond, traits de repère, une seule information à la fois), mémorisés ou donnés dans l'adresse (`?mode=facile`).
- Flexion : panneau Description (modèle, résultats et tableaux en texte), lecture à voix haute avec les voix installées, loupe ×3, infobulles, tout au clavier et annonces pour le lecteur d'écran.
- Page `lecture_facilitee.html`, qui ouvre le logiciel déjà réglé.
- Page Thermique (`dist/thermique.html`) : paroi multicouche (R, U, densité de flux, températures), bibliothèque de conductivités Th-bat, comparaison de deux parois en option.
- Thermique : couches à ossature (montants) et onglet Humidité (diagramme de Glaser, pare-vapeur), indicatifs.
- Thermique : couche donnée par son R, mur à lame d'air ventilée, alerte si l'épaisseur semble en mètres, métaux étanches à la vapeur, aucun R affiché quand des montants trop conducteurs le rendraient faux.
- Thermique : onglets Confort d'été (déphasage, amortissement ; indicatif) et Carbone (valeurs saisies depuis INIES), exemples prêts à ouvrir.
- Page Pont thermique (`dist/pont_thermique.html`) : coupe 2D faite de rectangles, isothermes, flux, ψ, température minimale de la face intérieure ; indicatif.
- Ouverture et enregistrement des fichiers de RDM 7 – Flexion (.fle).
- Flexion : rapport L/flèche, exemples prêts à ouvrir, section en T avec l'aile en bas ou en haut, comparaison de deux études côte à côte.

### Modifié
- Sections : bandes des cartes nettes ; maillage corrigé près des arcs creux quand il est très fin.
- Flexion : couleurs du dessin sans opposition rouge / vert, étiquettes écartées avec un trait de rappel, diagramme seul quand l'écran est bas.
- Thermique : données reprises des Règles Th-Bat 2020 (version du 29/04/2026) ; Rsi, Rse et lames d'air ne sont plus indicatifs, R des lames d'air proposée d'après l'épaisseur, béton armé en trois classes d'acier, capacité intérieure sans résistances superficielles.
- Pont thermique : alerte si la coupe est à moins de 1 m de la liaison.
- Flexion : charges et liaisons à valeur dans l'ordre des clics de RDM 7 (la valeur, puis le nœud), sans cumul.
- Section en T : aile en bas par défaut, comme dans RDM 7 ; les études déjà enregistrées gardent l'aile en haut.
- README et captures : une poutre de démonstration remplace la solive de référence, réservée aux tests.

## [2.0.0] — 2026-11-24

### Modifié
- Interface v2 : organisation de l'écran, démarche et vocabulaire de RDM 7 – Flexion ; charge appliquée dès OK, outil actif affiché, recalcul automatique, Annuler / Rétablir, notice.
- kmod, γM, catégories G/Q, combinaisons ELU/ELS et « Je calcule d'abord » retirés de l'écran principal.
- g = 10 m/s² par défaut (RDM 7) au lieu de 9,81.

### Ajouté
- Sauvegarde automatique de l'étude dans le navigateur ; à l'ouverture, proposition de la reprendre ou de l'effacer.
- Étiquettes du dessin placées sans se recouvrir.
- Sections T, U, carrées, I inégales ; IPE, HEA et HEB complets ; aciers S275 et S355.
- Barres resserrées et dessin réduit d'un bloc dans les petites fenêtres.
- Bouton « Arrêter » pour l'outil actif et palette adaptée aux écrans étroits (tablette, téléphone).
- Modèle d'étude testé (`src/modele/`) et recette Playwright (`npm run test:interface`).

## [1.0.0] — 2026-11-24

### Ajouté
- Module **Poutre** : calcul de poutres droites en flexion plane par la méthode des déplacements (éléments poutre d'Euler-Bernoulli).
- Liaisons : appui simple, encastrement, rotule intérieure, pente nulle, déplacement imposé, appuis élastiques en translation et en rotation.
- Charges : force, couple, répartie uniforme ou trapézoïdale, poids propre ; catégories G et Q.
- Sections (rectangle, rond, tubes, I soudé, IPE, HEA, quelconque) et matériaux (S235, C24, GL24h, panneaux, aluminium, béton C25/30) avec sources normatives.
- Vérifications ELU / ELS, équilibre affiché, mode « Je calcule d'abord », animation, Annuler / Rétablir, enregistrement .json, compte rendu imprimable.
- Moteur découpé en modules ES (`src/moteur/`), interface séparée (`src/interface/`), construction d'une page autonome `dist/index.html`.
- Tests : 8 exemples du manuel RDM – Flexion (57 valeurs, tolérance 0,1 %), cohérence du moteur embarqué, autonomie de la page ; test d'interface facultatif.
- Publication automatique sur GitHub Pages (tests obligatoires avant déploiement).

### Modifié
- Textes de l'interface passés au tutoiement de l'élève.
