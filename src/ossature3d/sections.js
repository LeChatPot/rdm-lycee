/* =====================================================================
   Sections droites des ossatures spatiales : en plus de A et Iz (module
   des sections), le moment quadratique Iy (axe faible), la constante de
   torsion J, les coefficients d'aire cisaillée kY, kZ et les distances
   aux fibres extrêmes. Convention de RDM 7 : la hauteur h est portée par
   l'axe local Y, la largeur b par Z ; Iz = b h³/12 pour un rectangle.
   ===================================================================== */
import { section, PROFILES } from '../moteur/sections.js';

/* ------------------------------------------------------------------
   Profilés : Iy (cm⁴, axe faible), J (cm⁴, torsion de Saint-Venant),
   kY, kZ (aire cisaillée / aire), Iω (cm⁶, constante de gauchissement). Relevés le 27/11/2026 dans la
   bibliothèque de RDM 7.04 (bibli/Ipe.pro, Hea.pro, Heb.pro,
   Y. Debard, IUT du Mans), calculés par éléments finis sur les
   dimensions de NF EN 10365 (congés compris), arrondis à 4 chiffres.
   Contrôle : A et Iz de cette bibliothèque égaux à ceux de PROFILES
   à 0,1 % près (test). Les catalogues donnent It par une formule
   approchée, un peu plus grand (IPE 80 : 0,70 au lieu de 0,6727 cm⁴).
   ------------------------------------------------------------------ */
export const PROFILES_3D = {
  'IPE 80': [8.489, 0.6727, 0.3804, 0.5771, 115.1],
  'IPE 100': [15.92, 1.153, 0.3853, 0.5721, 342.1],
  'IPE 120': [27.67, 1.689, 0.3859, 0.5625, 872],
  'IPE 140': [44.92, 2.401, 0.3855, 0.5563, 1951],
  'IPE 160': [68.31, 3.53, 0.3865, 0.5567, 3889],
  'IPE 180': [100.9, 4.723, 0.3856, 0.553, 7322],
  'IPE 200': [142.4, 6.846, 0.3849, 0.5572, 12750],
  'IPE 220': [204.9, 8.982, 0.3796, 0.5579, 22310],
  'IPE 240': [283.6, 12.74, 0.3747, 0.5645, 36680],
  'IPE 270': [419.9, 15.71, 0.3799, 0.5548, 69470],
  'IPE 300': [603.8, 19.75, 0.3857, 0.546, 124300],
  'IPE 330': [788.1, 27.59, 0.3878, 0.5464, 196100],
  'IPE 360': [1043, 37.08, 0.3875, 0.5454, 309400],
  'IPE 400': [1318, 50.41, 0.4, 0.5364, 482900],
  'IPE 450': [1676, 66.05, 0.4186, 0.5192, 781000],
  'IPE 500': [2142, 88.62, 0.4305, 0.508, 1235000],
  'IPE 550': [2668, 121.8, 0.4436, 0.4986, 1862000],
  'IPE 600': [3387, 164.6, 0.4499, 0.4928, 2815000],
  'HEA 100': [133.8, 5.199, 0.2253, 0.7016, 2475],
  'HEA 120': [230.9, 5.957, 0.2203, 0.6924, 6285],
  'HEA 140': [389.3, 8.032, 0.2238, 0.6825, 14730],
  'HEA 160': [615.6, 11.84, 0.2286, 0.6787, 30610],
  'HEA 180': [924.6, 14.66, 0.2193, 0.6809, 59010],
  'HEA 200': [1336, 20.43, 0.2238, 0.6776, 105600],
  'HEA 220': [1955, 28.09, 0.2209, 0.6776, 189600],
  'HEA 240': [2769, 41.04, 0.2192, 0.6803, 321600],
  'HEA 260': [3668, 52, 0.2136, 0.6843, 505000],
  'HEA 280': [4763, 61.39, 0.2174, 0.6789, 770100],
  'HEA 300': [6310, 84.24, 0.216, 0.681, 1175000],
  'HEA 320': [6985, 108.8, 0.2212, 0.6786, 1483000],
  'HEA 340': [7436, 128.7, 0.2311, 0.6714, 1790000],
  'HEA 360': [7887, 151, 0.2409, 0.6643, 2138000],
  'HEA 400': [8564, 191.4, 0.2641, 0.6463, 2894000],
  'HEA 450': [9465, 249.1, 0.2785, 0.6349, 4087000],
  'HEA 500': [10370, 317.7, 0.2918, 0.6241, 5569000],
  'HEA 550': [10820, 360.6, 0.3122, 0.6069, 7103000],
  'HEA 600': [11270, 407.5, 0.3314, 0.5907, 8880000],
  'HEA 650': [11720, 458.6, 0.3495, 0.5753, 10920000],
  'HEA 700': [12180, 522.8, 0.3745, 0.5546, 13220000],
  'HEA 800': [12640, 609.6, 0.4053, 0.5293, 18110000],
  'HEA 900': [13550, 751, 0.4334, 0.5051, 24750000],
  'HEA 1000': [14000, 837.3, 0.4589, 0.4823, 31830000],
  'HEB 100': [167.3, 9.309, 0.2281, 0.7078, 3233],
  'HEB 120': [317.5, 13.94, 0.2226, 0.7008, 9125],
  'HEB 140': [549.7, 20.2, 0.2186, 0.6963, 21970],
  'HEB 160': [889.2, 31.24, 0.2274, 0.6908, 46670],
  'HEB 180': [1363, 42.24, 0.224, 0.6883, 91730],
  'HEB 200': [2003, 59.59, 0.2227, 0.69, 167100],
  'HEB 220': [2843, 77.02, 0.2201, 0.6883, 289500],
  'HEB 240': [3923, 103.6, 0.2191, 0.6899, 476300],
  'HEB 260': [5135, 125.7, 0.2149, 0.6926, 736300],
  'HEB 280': [6595, 145.3, 0.2172, 0.6877, 1107000],
  'HEB 300': [8563, 187.4, 0.2163, 0.689, 1651000],
  'HEB 320': [9239, 229.2, 0.223, 0.6846, 2026000],
  'HEB 340': [9690, 262, 0.2331, 0.6769, 2406000],
  'HEB 360': [10140, 297.9, 0.243, 0.6693, 2829000],
  'HEB 400': [10820, 361.1, 0.2656, 0.6514, 3751000],
  'HEB 450': [11720, 448.9, 0.2815, 0.6381, 5178000],
  'HEB 500': [12620, 549.9, 0.2961, 0.626, 6921000],
  'HEB 550': [13080, 612.3, 0.3164, 0.6087, 8744000],
  'HEB 600': [13530, 679.6, 0.3354, 0.5923, 10840000],
  'HEB 650': [13980, 752, 0.3535, 0.5769, 13220000],
  'HEB 700': [14440, 841.7, 0.3772, 0.5572, 15900000],
  'HEB 800': [14900, 962.1, 0.408, 0.5317, 21620000],
  'HEB 900': [15820, 1154, 0.436, 0.5074, 29200000],
  'HEB 1000': [16280, 1272, 0.4613, 0.4845, 37340000],
};

/** Constante de torsion d'un rectangle plein a × t (série exacte, Timoshenko et Goodier, Theory of elasticity, § 109). */
export function torsionRectangle(h, b) {
  var a = Math.max(h, b), t = Math.min(h, b), s = 0;
  for (var n = 1; n < 40; n += 2) s += Math.tanh(n * Math.PI * a / (2 * t)) / Math.pow(n, 5);
  return a * t * t * t / 3 * (1 - 192 / Math.pow(Math.PI, 5) * t / a * s);
}

/** Types de section proposés en 3D (ceux dont on connaît J sans calcul de section). */
export const SECTIONS_3D = {
  rect: { nom: 'Rectangle plein', champs: [['h', 'Hauteur h (suivant Y)'], ['b', 'Largeur b (suivant Z)']] },
  carre: { nom: 'Carré plein', champs: [['c', 'Côté c']] },
  rond: { nom: 'Rond plein', champs: [['D', 'Diamètre D']] },
  rond_creux: { nom: 'Tube rond', champs: [['D', 'Diamètre extérieur D'], ['t', 'Épaisseur t']] },
  rect_creux: { nom: 'Tube rectangulaire', champs: [['h', 'Hauteur h (suivant Y)'], ['b', 'Largeur b (suivant Z)'], ['t', 'Épaisseur t']] },
  carre_creux: { nom: 'Tube carré', champs: [['c', 'Côté c'], ['t', 'Épaisseur t']] },
  profil: { nom: 'Profilé IPE, HEA, HEB', champs: [] },
  quelconque3d: { nom: 'Section quelconque', champs: [['A', 'Aire A', 'cm²'], ['Iy', 'Moment quadratique Iy', 'cm⁴'], ['Iz', 'Moment quadratique Iz', 'cm⁴'], ['J', 'Constante de torsion J', 'cm⁴'], ['Iw', 'Gauchissement Iω (0 si inconnu)', 'cm⁶']] }
};

/** Caractéristiques SI d'une section : { A, Iy, Iz, J, Iw, kY, kZ, vY, vZ, rond, description }. Iw : gauchissement des profilés en I (0 sinon : sections pleines, tubes). */
export function sectionSpatiale(def) {
  var mm = 1e-3, cm4 = 1e-8, t = def.type, r;
  if (t === 'quelconque3d') {
    ['A', 'Iy', 'Iz', 'J'].forEach(function (k) { if (!(def[k] > 0)) throw new Error('Section quelconque : ' + k + ' doit être positif.'); });
    if (def.Iw !== undefined && !(def.Iw >= 0)) throw new Error('Section quelconque : Iω ne peut pas être négatif.');
    return { A: def.A * 1e-4, Iy: def.Iy * cm4, Iz: def.Iz * cm4, J: def.J * cm4, Iw: (def.Iw || 0) * 1e-12, kY: 0, kZ: 0, vY: 0, vZ: 0, rond: 0, description: (def.nom || 'Section quelconque') + ' (A = ' + def.A + ' cm², Iy = ' + def.Iy + ' cm⁴, Iz = ' + def.Iz + ' cm⁴, J = ' + def.J + ' cm⁴)' };
  }
  if (!SECTIONS_3D[t]) throw new Error('Cette section n\'est pas proposée pour une ossature spatiale.');
  var s = section(def);
  r = { A: s.A, Iz: s.Iz, description: s.description, kY: 0, kZ: 0, rond: 0, Iw: 0 };
  if (t === 'rect') {
    r.Iy = def.h * Math.pow(def.b, 3) / 12 * Math.pow(mm, 4); r.J = torsionRectangle(def.h * mm, def.b * mm); r.vY = def.h * mm / 2; r.vZ = def.b * mm / 2; r.kY = r.kZ = 5 / 6;
    r.description = 'Rectangle h × b = ' + def.h + ' × ' + def.b + ' mm';
  } else if (t === 'carre') {
    r.Iy = s.Iz; r.J = torsionRectangle(def.c * mm, def.c * mm); r.vY = r.vZ = def.c * mm / 2; r.kY = r.kZ = 5 / 6;
  } else if (t === 'rond' || t === 'rond_creux') {
    r.Iy = s.Iz; r.J = 2 * s.Iz; r.rond = def.D * mm / 2; r.vY = r.vZ = r.rond;
  } else if (t === 'rect_creux' || t === 'carre_creux') {
    var h = (t === 'rect_creux' ? def.h : def.c) * mm, b = (t === 'rect_creux' ? def.b : def.c) * mm, e = def.t * mm;
    r.Iy = (h * b * b * b - (h - 2 * e) * Math.pow(b - 2 * e, 3)) / 12;
    // tube mince fermé : formule de Bredt, J = 4 Am² e / périmètre moyen
    r.J = 4 * Math.pow((h - e) * (b - e), 2) * e / (2 * (h - e + b - e)); r.vY = h / 2; r.vZ = b / 2;
    if (t === 'rect_creux') r.description = 'Tube rectangulaire h × b × t = ' + def.h + ' × ' + def.b + ' × ' + def.t + ' mm (angles vifs)';
  } else if (t === 'profil') {
    var p = PROFILES_3D[def.nom], d = PROFILES[def.nom];
    if (!p) throw new Error('Profilé inconnu : ' + def.nom);
    r.Iy = p[0] * cm4; r.J = p[1] * cm4; r.kY = p[2]; r.kZ = p[3]; r.Iw = p[4] * 1e-12; r.vY = d[0] * mm / 2; r.vZ = d[1] * mm / 2;
  }
  return r;
}
