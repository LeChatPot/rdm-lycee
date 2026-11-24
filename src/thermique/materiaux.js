/* =====================================================================
   Thermique – conductivités utiles par défaut λ, en W/(m·K), et facteurs
   de résistance à la vapeur μ (valeur « sec » ; pour les résineux et les
   feuillus par essence : classes du § 2.5.1.2). Métaux : μ non donné.
   Source unique : Règles Th-bat – Fascicule matériaux, publié le
   20 décembre 2017 (ministère chargé de la construction) ; le paragraphe
   est donné pour chaque valeur. Une version plus récente des règles
   existe (2026) : à contrôler avant un calcul réglementaire.
   La ouate de cellulose et la laine de bois n'ont pas de valeur par
   défaut dans ce fascicule : λ se lit sur la fiche du produit.
   ===================================================================== */
export const SOURCE_LAMBDA = 'Règles Th-bat, fascicule matériaux (20/12/2017)';
export const CONDUCTIVITES = [
  { groupe: 'Structure', nom: 'Béton plein (2300 à 2600 kg/m³)', lambda: 2.0, mu: 130, par: '2.2.1.1' },
  { groupe: 'Structure', nom: 'Béton armé (1 à 2 % d\'acier)', lambda: 2.3, mu: 130, par: '2.2.1.3' },
  { groupe: 'Structure', nom: 'Mortier, enduit ciment (1800 à 2000 kg/m³)', lambda: 1.3, mu: 10, par: '2.9.2' },
  { groupe: 'Structure', nom: 'Terre cuite (1700 à 1800 kg/m³)', lambda: 0.69, mu: 16, par: '2.4' },
  { groupe: 'Structure', nom: 'Acier', lambda: 50, par: '2.8' },
  { groupe: 'Structure', nom: 'Aluminium', lambda: 230, par: '2.8' },
  { groupe: 'Bois', nom: 'Épicéa, sapin', lambda: 0.11, mu: 50, par: '2.5.1.1' },
  { groupe: 'Bois', nom: 'Douglas, pin, mélèze', lambda: 0.13, mu: 50, par: '2.5.1.1' },
  { groupe: 'Bois', nom: 'Chêne, hêtre, frêne', lambda: 0.18, mu: 200, par: '2.5.1.1' },
  { groupe: 'Bois', nom: 'OSB (≤ 650 kg/m³)', lambda: 0.13, mu: 50, par: '2.5.2.2' },
  { groupe: 'Bois', nom: 'Panneau de particules (500 à 700 kg/m³)', lambda: 0.15, mu: 50, par: '2.5.2.4' },
  { groupe: 'Isolants', nom: 'Laine de verre (20 à 30 kg/m³)', lambda: 0.041, mu: 1, par: '2.6.2.2' },
  { groupe: 'Isolants', nom: 'Laine de roche (40 à 100 kg/m³)', lambda: 0.042, mu: 1, par: '2.6.2.1' },
  { groupe: 'Isolants', nom: 'Polystyrène expansé (15 à 19 kg/m³)', lambda: 0.044, mu: 60, par: '2.6.4.1' },
  { groupe: 'Isolants', nom: 'Polystyrène extrudé (plus de 60 mm)', lambda: 0.046, mu: 150, par: '2.6.4.2.1' },
  { groupe: 'Isolants', nom: 'Polyuréthane (revêtement perméable)', lambda: 0.035, mu: 60, par: '2.6.4.5.1' },
  { groupe: 'Finition', nom: 'Plaque de plâtre', lambda: 0.25, mu: 10, par: '2.3.1' },
  { groupe: 'Finition', nom: 'Enduit plâtre courant', lambda: 0.57, mu: 10, par: '2.3.1' }
];
