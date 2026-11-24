/* =====================================================================
   Thermique – conductivités utiles par défaut λ, en W/(m·K), et facteurs
   de résistance à la vapeur μ (valeur « sec » ; pour les résineux et les
   feuillus par essence : classes du § 2.5.1.2). Métaux : μ infini dans le tableau.
   Source unique : Règles « Th-Bat 2020 », version du 29 avril 2026
   (ministère chargé de la construction), fascicule Matériaux ; le
   paragraphe est donné pour chaque valeur. Comparées à l'édition du
   20/12/2017 : seules les valeurs du béton armé ont changé.
   Masse volumique ρ (kg/m³) : milieu de la plage du tableau (OSB : sa
   limite haute) ; capacité thermique massique Cp, en J/(kg·K). Bois par
   essence : le fascicule ne donne pas ρ, il se lit sur la fiche.
   La ouate de cellulose et la laine de bois n'ont pas de valeur par
   défaut dans ce fascicule : λ se lit sur la fiche du produit.
   ===================================================================== */
export const SOURCE_LAMBDA = 'Règles Th-Bat 2020 (29/04/2026), fascicule Matériaux';
export const CONDUCTIVITES = [
  { groupe: 'Structure', nom: 'Béton plein (2300 à 2600 kg/m³)', rho: 2450, cp: 1000, lambda: 2.0, mu: 130, par: '2.2.2.1.1' },
  { groupe: 'Structure', nom: 'Béton armé (1 à 1,5 % d\'acier)', rho: 2450, cp: 1000, lambda: 2.3, mu: 130, par: '2.2.2.1.3' },
  { groupe: 'Structure', nom: 'Béton armé (1,5 à 2 % d\'acier)', rho: 2450, cp: 1000, lambda: 2.4, mu: 130, par: '2.2.2.1.3' },
  { groupe: 'Structure', nom: 'Béton armé (2 à 2,5 % d\'acier)', rho: 2450, cp: 1000, lambda: 2.5, mu: 130, par: '2.2.2.1.3' },
  { groupe: 'Structure', nom: 'Mortier, enduit ciment (1800 à 2000 kg/m³)', rho: 1900, cp: 1000, lambda: 1.3, mu: 10, par: '2.2.9.2' },
  { groupe: 'Structure', nom: 'Terre cuite (1700 à 1800 kg/m³)', rho: 1750, cp: 1000, lambda: 0.69, mu: 16, par: '2.2.4' },
  { groupe: 'Structure', nom: 'Acier', rho: 7800, cp: 450, lambda: 50, par: '2.2.8' },
  { groupe: 'Structure', nom: 'Aluminium', rho: 2700, cp: 880, lambda: 230, par: '2.2.8' },
  { groupe: 'Bois', nom: 'Épicéa, sapin', cp: 1600, lambda: 0.11, mu: 50, par: '2.2.5.1.1' },
  { groupe: 'Bois', nom: 'Douglas, pin, mélèze', cp: 1600, lambda: 0.13, mu: 50, par: '2.2.5.1.1' },
  { groupe: 'Bois', nom: 'Chêne, hêtre, frêne', cp: 1600, lambda: 0.18, mu: 200, par: '2.2.5.1.1' },
  { groupe: 'Bois', nom: 'OSB (≤ 650 kg/m³)', rho: 650, cp: 1700, lambda: 0.13, mu: 50, par: '2.2.5.2.2' },
  { groupe: 'Bois', nom: 'Panneau de particules (500 à 700 kg/m³)', rho: 545, cp: 1700, lambda: 0.15, mu: 50, par: '2.2.5.2.4' },
  { groupe: 'Isolants', nom: 'Laine de verre (20 à 30 kg/m³)', rho: 25, cp: 1030, lambda: 0.041, mu: 1, par: '2.2.6.2.2' },
  { groupe: 'Isolants', nom: 'Laine de roche (40 à 100 kg/m³)', rho: 70, cp: 1030, lambda: 0.042, mu: 1, par: '2.2.6.2.1' },
  { groupe: 'Isolants', nom: 'Polystyrène expansé (15 à 19 kg/m³)', rho: 17, cp: 1450, lambda: 0.044, mu: 60, par: '2.2.6.4.1' },
  { groupe: 'Isolants', nom: 'Polystyrène extrudé (plus de 60 mm)', rho: 34, cp: 1450, lambda: 0.046, mu: 150, par: '2.2.6.4.2.1' },
  { groupe: 'Isolants', nom: 'Polyuréthane (revêtement perméable)', rho: 33.5, cp: 1400, lambda: 0.035, mu: 60, par: '2.2.6.4.3.1' },
  { groupe: 'Finition', nom: 'Plaque de plâtre', rho: 825, cp: 1000, lambda: 0.25, mu: 10, par: '2.2.3.1' },
  { groupe: 'Finition', nom: 'Enduit plâtre courant', rho: 1150, cp: 1000, lambda: 0.57, mu: 10, par: '2.2.3.1' }
];
