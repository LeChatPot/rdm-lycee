/* =====================================================================
   Interface – textes de la visite guidée de chaque page.
   Une étape : { cible, titre, texte, absente, secours }. cible est un sélecteur CSS
   (ou une liste : la visite éclaire l'ensemble) ; sans cible, la bulle est
   au centre. absente : phrase dite quand la cible n'est pas à l'écran ;
   secours : zone entourée à sa place.
   Tutoiement, mots de RDM 7, une idée par étape.
   ===================================================================== */
const ETAPE_AFFICHAGE = {
  cible: '[data-menu="Affichage"]', titre: 'Affichage',
  texte: 'Lecture facilitée : texte plus grand, contraste fort, description du dessin en texte et lecture à voix haute.'
};
const ETAPE_MODULES = {
  cible: '[data-menu="Modules"]', titre: 'Modules',
  texte: 'Les autres pages du logiciel. Tu y retrouves aussi l\'écran d\'accueil et cette visite. Bon travail !'
};
const ETAPE_ANNULER = {
  cible: ['#b-annuler', '#b-retablir'], titre: 'Annuler, Rétablir',
  texte: 'Toute modification s\'annule (Ctrl + Z) et se rétablit (Ctrl + Y). Tu peux essayer sans crainte.'
};

export const VISITES = {
  flexion: [
    { titre: 'Bienvenue dans Flexion – poutre', texte: 'Cette visite te montre la démarche de RDM 7 – Flexion, dans le même ordre et avec les mêmes mots. Suivant (ou flèche droite) pour avancer, Échap pour quitter.' },
    { cible: '#b-nouvelle', titre: 'Nouvelle étude', texte: 'Tout commence ici : tu donnes le nombre de nœuds et leurs abscisses. Pour essayer sans rien saisir, ouvre un exemple : menu Fichier, Exemples.' },
    { cible: '#gauche', titre: 'Les étapes de la démarche', texte: 'Les cinq étapes de RDM 7, de haut en bas : 1 Nœuds, 2 Matériau, 3 Section, 4 Liaisons, 5 Charges. La pastille se remplit quand l\'étape est faite. En lecture facilitée, une 6e étape montre les résultats.' },
    { cible: '#g-noeuds', titre: '1 Nœuds', texte: 'Il faut un nœud à chaque appui, à chaque charge ponctuelle, au début et à la fin de chaque charge répartie. Un clic sur la poutre ajoute un nœud.' },
    { cible: '#g-materiau', titre: '2 Matériau', texte: 'Choisis le matériau : acier, bois massif, lamellé-collé, panneaux, béton… Les valeurs viennent des normes.' },
    { cible: '#g-section', titre: '3 Section', texte: 'Choisis la forme de la section droite et ses dimensions, ou un profilé du commerce (IPE, HEA…).' },
    { cible: '#g-liaisons', titre: '4 Liaisons', texte: 'Choisis la liaison (appui simple, encastrement…), puis clique sur le nœud.' },
    { cible: '#g-charges', titre: '5 Charges', texte: 'Saisis d\'abord la valeur, puis clique sur le nœud (pour une charge répartie : l\'origine, puis l\'extrémité). Un nouveau clic remplace la charge : il ne l\'ajoute pas.' },
    { cible: '#outil', titre: 'L\'outil actif', texte: 'Cette ligne dit toujours quel outil est actif et ce qu\'il attend de toi. Échap ou un clic droit le désactive.' },
    { cible: ['#b-vue-deformee', '#b-voir'], titre: 'Calculer / Déformée', texte: 'Ce bouton lance le calcul et montre la déformée (en lecture facilitée, il est dans le bouton Voir). Ensuite, les résultats se mettent à jour à chaque modification.' },
    { cible: ['.groupeVues', '#b-voir', '#b-valeur'], titre: 'Les résultats', texte: 'Choisis la courbe à voir : pente, effort tranchant T, moment fléchissant Mf, contraintes σ. « Valeur en un point » donne la valeur à l\'abscisse que tu choisis.' },
    { cible: '#message', titre: 'La barre de résultats', texte: 'Elle résume le calcul : flèche maximale et son abscisse, Mf maximal, contrainte maximale comparée à la limite du matériau.', absente: 'Elle s\'affiche après le calcul.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ],
  ossature: [
    { titre: 'Bienvenue dans Ossatures 2D', texte: 'Portiques, treillis, poutres continues : des ossatures dans un plan. La démarche est celle de RDM 7 – Ossatures. Échap pour quitter la visite.' },
    { cible: '#b-nouvelle', titre: 'Nouvelle étude', texte: 'Pars d\'une ossature toute prête, ou place tes nœuds un par un. Les exemples du manuel RDM 7 sont dans le menu Fichier, Exemples.' },
    { cible: '#gauche', titre: 'Les étapes de la démarche', texte: 'Six étapes, de haut en bas : 1 Nœuds, 2 Poutres, 3 Rotules, 4 Sections, 5 Liaisons, 6 Charges.' },
    { cible: ['#g-noeuds', '#g-poutres'], titre: '1 Nœuds et 2 Poutres', texte: 'Pose les nœuds sur la grille (appuis, angles, points de charge), puis relie-les deux à deux par des poutres.' },
    { cible: ['#g-rotules', '#g-sections'], titre: '3 Rotules et 4 Sections', texte: 'Une rotule libère la rotation au bout d\'une poutre. Choisis ensuite la section droite des poutres.' },
    { cible: ['#g-liaisons', '#g-charges'], titre: '5 Liaisons et 6 Charges', texte: 'Comme en flexion : choisis la liaison ou la charge, puis clique sur le nœud ou la poutre. Un nouveau clic remplace la charge.' },
    { cible: ['#b-vue-deformee', '#b-voir'], titre: 'Calculer / Déformée', texte: 'Ce bouton lance le calcul et montre la déformée (en lecture facilitée, il est dans le bouton Voir). Ensuite, tout se met à jour à chaque modification.' },
    { cible: ['.groupeVues', '#b-voir'], titre: 'Les résultats', texte: 'Réactions, effort normal N, effort tranchant T, moment fléchissant Mf, contrainte σ, flambement λ et modes propres.' },
    { cible: '#b-comparer', titre: 'Garder A', texte: 'Garde cette ossature comme solution A, modifie-la, puis compare les deux solutions.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ],
  ossature3d: [
    { titre: 'Bienvenue dans Ossatures 3D', texte: 'Des ossatures dans l\'espace : portiques spatiaux, planchers, tours en treillis. Le calcul se fait tout seul. Échap pour quitter la visite.' },
    { cible: '#galerie', titre: 'Commence par une forme', texte: 'Choisis une forme toute faite, un exemple prêt à calculer, ou place les nœuds un par un.', secours: ['#b-nouvelle', '#b-exemples'], absente: 'Cette liste s\'affiche quand l\'étude est vide (bouton Nouvelle étude).' },
    { cible: '#listes', titre: 'Les étapes', texte: 'Le panneau de gauche suit les étapes : 1 Nœuds, 2 Poutres, 3 Sections, 4 Matériau, 5 Liaisons, 6 Charges. Il montre la liste de l\'étape en cours.' },
    { cible: ['#b-perspective', '#b-tourner'], titre: 'Points de vue', texte: 'Regarde la structure en perspective, de dessus, de face ou de côté. Tu peux aussi glisser dans le dessin pour tourner la vue.' },
    { cible: ['#b-zoomplus', '#b-tout'], titre: 'Zoom', texte: 'Zoom +, Zoom − et Tout voir pour cadrer la structure.' },
    { cible: '[data-menu="Résultats"]', titre: 'Résultats', texte: 'Déformée, efforts, flambement et modes propres. Le résumé s\'affiche sous le dessin.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ],
  section: [
    { titre: 'Bienvenue dans Sections', texte: 'Cette page calcule les caractéristiques d\'une section droite : aire, centre de gravité, moments quadratiques, modules de flexion. Échap pour quitter la visite.' },
    { cible: '#galerie', titre: 'Choisis une forme', texte: 'Rectangle, tube, I, T, U, cornière, profilé du commerce, ou tracé libre point par point. Il y a aussi des sections en plusieurs matériaux.', secours: '#b-nouvelle', absente: 'Cette liste s\'affiche quand la section est vide (bouton Nouvelle section).' },
    { cible: '#listes', titre: 'Matériau et dimensions', texte: 'Le panneau de gauche donne le matériau et les dimensions. Change une valeur : le dessin et les résultats suivent.' },
    { cible: ['#b-point', '#b-tourner'], titre: 'Modifier la forme', texte: 'Ajoute un point, perce un trou rond ou rectangulaire, tourne la section d\'un quart de tour.' },
    { cible: '#resultats', titre: 'Résultats', texte: 'Aire A, centre de gravité G, moments quadratiques Iz et Iy, fibres extrêmes v, modules de flexion W.', absente: 'Ils s\'affichent dès qu\'une forme est choisie.' },
    { cible: '#b-envoyer', titre: 'Utiliser', texte: 'Envoie cette section vers les pages Flexion et Ossatures.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ],
  ef: [
    { titre: 'Bienvenue dans Éléments finis plans', texte: 'Une pièce plane est découpée en petits triangles pour calculer ses contraintes et ses déplacements. Le calcul se fait tout seul. Échap pour quitter la visite.' },
    { cible: '#galerie', titre: 'Choisis une forme', texte: 'Plaque percée, barre à épaulement, équerre, gousset… ou un exemple prêt à calculer.', secours: ['#b-nouvelle', '#b-exemples'], absente: 'Cette liste s\'affiche quand l\'étude est vide (bouton Nouvelle étude).' },
    { cible: '#listes', titre: 'Les étapes', texte: 'Le panneau de gauche suit les étapes : 1 Forme, 2 Matériau, 3 Liaisons, 4 Charges, 5 Maillage.' },
    { cible: '[data-menu="Résultats"]', titre: 'Résultats', texte: 'Déformée, carte des contraintes (Von Mises), coupe le long d\'une ligne, comparaison de deux pièces.' },
    { cible: '#resultats', titre: 'Le résumé', texte: 'Contrainte maximale et part de la limite du matériau, déplacement maximal.', absente: 'Il s\'affiche dès que la pièce est calculée.' },
    { cible: '#b-comparer', titre: 'Garder A', texte: 'Garde cette pièce comme pièce A, modifie-la, puis compare les deux.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ],
  thermique: [
    { titre: 'Bienvenue dans Thermique – paroi', texte: 'Cette page calcule la résistance thermique R et le coefficient U d\'une paroi, couche par couche. Échap pour quitter la visite.' },
    { cible: ['#b-nouvelle', '#b-exemples'], titre: 'Nouvelle paroi, Exemples', texte: 'Pars d\'une paroi vide, ou d\'un exemple : mur, toiture, plancher.' },
    { cible: '#listes', titre: 'Les couches', texte: 'Ajoute les couches de l\'intérieur vers l\'extérieur. Pour chacune : le matériau et l\'épaisseur ; λ et R s\'affichent.' },
    { cible: '#b-ambiances', titre: 'Paramètres', texte: 'Le type de paroi, les températures intérieure et extérieure, les résistances superficielles et l\'humidité de l\'air.' },
    { cible: '#onglets', titre: 'Les vues', texte: 'Température dans la paroi, humidité (risque de condensation), confort d\'été et carbone.' },
    { cible: '#message', titre: 'Les résultats', texte: 'R, U, densité de flux et température de la face intérieure.', absente: 'Ils s\'affichent dès que la paroi a une couche.' },
    { cible: '#b-comparer', titre: 'Comparer deux parois', texte: 'Compare deux solutions côte à côte.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ],
  pont: [
    { titre: 'Bienvenue dans Thermique – pont thermique', texte: 'Cette page calcule la chaleur perdue à la jonction de deux parois : le coefficient ψ. Échap pour quitter la visite.' },
    { cible: '#galerie', titre: 'Choisis une liaison', texte: 'Plancher et mur, toiture-terrasse, angle, refend, fenêtre… ou ouvre un exemple.', secours: ['#b-nouvelle', '#b-exemples'], absente: 'Cette liste s\'affiche quand l\'étude est vide (bouton Nouvelle étude).' },
    { cible: '#listes', titre: 'Les parois', texte: 'Les couches de chaque paroi, de l\'intérieur vers l\'extérieur, et la place de l\'isolant. Tape une épaisseur : la coupe et ψ suivent.' },
    { cible: ['#onglets', '#dessin'], titre: 'La coupe et ses onglets', texte: 'La coupe montre les parois (l\'extérieur est à gauche). Les onglets montrent aussi les isothermes, où la chaleur fuit, l\'humidité et le calcul de ψ.', absente: 'Elle s\'affiche dès qu\'une liaison est choisie.' },
    { cible: '#message', titre: 'Les résultats', texte: 'Flux total, part due au pont thermique, ψ et température de la face intérieure la plus froide.', absente: 'Ils s\'affichent dès qu\'une liaison est choisie.' },
    { cible: '#b-comparer', titre: 'Comparer deux solutions', texte: 'Compare la liaison avec une autre solution, par exemple avec un rupteur.' },
    ETAPE_ANNULER, ETAPE_AFFICHAGE, ETAPE_MODULES
  ]
};
