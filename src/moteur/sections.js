/* =====================================================================
   Profilés du commerce et caractéristiques des sections droites
   Module du moteur RDM Lycée (calcul de poutres en flexion plane).
   Unités internes : SI (m, N, Pa, rad, kg/m³).
   ===================================================================== */

/* ------------------------------------------------------------------
   2. PROFILÉS DU COMMERCE
   Dimensions h, b, tw, tf, r (mm) ; A (cm²) ; Iz (cm⁴, axe fort ; noté
   Iy dans les catalogues Eurocode) ; Iy (cm⁴, axe faible ; noté Iz dans
   les catalogues), même source (bibli.dat de RDM 7, NF EN 10365).
   Source : NF EN 10365 / OTUA « Produits sidérurgiques », reprises dans
   la bibliothèque de RDM 7 (bibli.dat, Y. Debard, contrôle < 0,1 %).
   IPE 330 à 600, HEA 320 à 1000 et HEB : relevés dans bibli.dat (RDM 7.04),
   arrondis à 4 chiffres ; recalculés par les tests à partir de h, b, tw, tf, r.
   Recoupement (24/11/2026) : IPE 80 à 600, tableau EurocodeApplied
   (NF EN 10365) ; HEA et HEB 100 à 340, tableaux EngineeringToolbox, sauf
   HEA 180 (2410 cm⁴ dans ce tableau, 2510 ici et par le calcul des
   dimensions). HEA et HEB au-delà de 340 : bibli.dat et calcul seulement.
   ------------------------------------------------------------------ */
export const PROFILES = {
  'IPE 80':  [80, 46, 3.8, 5.2, 5, 7.643, 80.14, 8.489],
  'IPE 100': [100, 55, 4.1, 5.7, 7, 10.32, 171.0, 15.92],
  'IPE 120': [120, 64, 4.4, 6.3, 7, 13.21, 317.8, 27.67],
  'IPE 140': [140, 73, 4.7, 6.9, 7, 16.43, 541.2, 44.92],
  'IPE 160': [160, 82, 5.0, 7.4, 9, 20.09, 869.3, 68.31],
  'IPE 180': [180, 91, 5.3, 8.0, 9, 23.95, 1317, 100.9],
  'IPE 200': [200, 100, 5.6, 8.5, 12, 28.48, 1943, 142.4],
  'IPE 220': [220, 110, 5.9, 9.2, 12, 33.37, 2772, 204.9],
  'IPE 240': [240, 120, 6.2, 9.8, 15, 39.12, 3892, 283.6],
  'IPE 270': [270, 135, 6.6, 10.2, 15, 45.95, 5790, 419.9],
  'IPE 300': [300, 150, 7.1, 10.7, 15, 53.81, 8356, 603.8],
  'IPE 330': [330, 160, 7.5, 11.5, 18, 62.61, 11770, 788.1],
  'IPE 360': [360, 170, 8, 12.7, 18, 72.73, 16270, 1043],
  'IPE 400': [400, 180, 8.6, 13.5, 21, 84.46, 23130, 1318],
  'IPE 450': [450, 190, 9.4, 14.6, 21, 98.82, 33740, 1676],
  'IPE 500': [500, 200, 10.2, 16, 21, 115.5, 48200, 2142],
  'IPE 550': [550, 210, 11.1, 17.2, 24, 134.4, 67120, 2668],
  'IPE 600': [600, 220, 12, 19, 24, 156, 92080, 3387],
  'HEA 100': [96, 100, 5.0, 8.0, 12, 21.24, 349.2, 133.8],
  'HEA 120': [114, 120, 5.0, 8.0, 12, 25.34, 606.2, 230.9],
  'HEA 140': [133, 140, 5.5, 8.5, 12, 31.42, 1033, 389.3],
  'HEA 160': [152, 160, 6.0, 9.0, 15, 38.77, 1673, 615.6],
  'HEA 180': [171, 180, 6.0, 9.5, 15, 45.25, 2510, 924.6],
  'HEA 200': [190, 200, 6.5, 10.0, 18, 53.83, 3692, 1336],
  'HEA 220': [210, 220, 7.0, 11.0, 18, 64.34, 5410, 1955],
  'HEA 240': [230, 240, 7.5, 12.0, 21, 76.84, 7763, 2769],
  'HEA 260': [250, 260, 7.5, 12.5, 24, 86.82, 10450, 3668],
  'HEA 280': [270, 280, 8.0, 13.0, 24, 97.26, 13670, 4763],
  'HEA 300': [290, 300, 8.5, 14.0, 27, 112.5, 18260, 6310],
  'HEA 320': [310, 300, 9, 15.5, 27, 124.4, 22930, 6985],
  'HEA 340': [330, 300, 9.5, 16.5, 27, 133.5, 27690, 7436],
  'HEA 360': [350, 300, 10, 17.5, 27, 142.8, 33090, 7887],
  'HEA 400': [390, 300, 11, 19, 27, 159, 45070, 8564],
  'HEA 450': [440, 300, 11.5, 21, 27, 178, 63720, 9465],
  'HEA 500': [490, 300, 12, 23, 27, 197.5, 86970, 10370],
  'HEA 550': [540, 300, 12.5, 24, 27, 211.8, 111900, 10820],
  'HEA 600': [590, 300, 13, 25, 27, 226.5, 141200, 11270],
  'HEA 650': [640, 300, 13.5, 26, 27, 241.6, 175200, 11720],
  'HEA 700': [690, 300, 14.5, 27, 27, 260.5, 215300, 12180],
  'HEA 800': [790, 300, 15, 28, 30, 285.8, 303400, 12640],
  'HEA 900': [890, 300, 16, 30, 30, 320.5, 422100, 13550],
  'HEA 1000': [990, 300, 16.5, 31, 30, 346.8, 553800, 14000],
  'HEB 100': [100, 100, 6, 10, 12, 26.04, 449.5, 167.3],
  'HEB 120': [120, 120, 6.5, 11, 12, 34.01, 864.4, 317.5],
  'HEB 140': [140, 140, 7, 12, 12, 42.96, 1509, 549.7],
  'HEB 160': [160, 160, 8, 13, 15, 54.25, 2492, 889.2],
  'HEB 180': [180, 180, 8.5, 14, 15, 65.25, 3831, 1363],
  'HEB 200': [200, 200, 9, 15, 18, 78.08, 5696, 2003],
  'HEB 220': [220, 220, 9.5, 16, 18, 91.04, 8091, 2843],
  'HEB 240': [240, 240, 10, 17, 21, 106, 11260, 3923],
  'HEB 260': [260, 260, 10, 17.5, 24, 118.4, 14920, 5135],
  'HEB 280': [280, 280, 10.5, 18, 24, 131.4, 19270, 6595],
  'HEB 300': [300, 300, 11, 19, 27, 149.1, 25170, 8563],
  'HEB 320': [320, 300, 11.5, 20.5, 27, 161.3, 30820, 9239],
  'HEB 340': [340, 300, 12, 21.5, 27, 170.9, 36660, 9690],
  'HEB 360': [360, 300, 12.5, 22.5, 27, 180.6, 43190, 10140],
  'HEB 400': [400, 300, 13.5, 24, 27, 197.8, 57680, 10820],
  'HEB 450': [450, 300, 14, 26, 27, 218, 79890, 11720],
  'HEB 500': [500, 300, 14.5, 28, 27, 238.6, 107200, 12620],
  'HEB 550': [550, 300, 15, 29, 27, 254.1, 136700, 13080],
  'HEB 600': [600, 300, 15.5, 30, 27, 270, 171000, 13530],
  'HEB 650': [650, 300, 16, 31, 27, 286.3, 210600, 13980],
  'HEB 700': [700, 300, 17, 32, 27, 306.4, 256900, 14440],
  'HEB 800': [800, 300, 17.5, 33, 30, 334.2, 359100, 14900],
  'HEB 900': [900, 300, 18.5, 35, 30, 371.3, 494100, 15820],
  'HEB 1000': [1000, 300, 19, 36, 30, 400, 644700, 16280]
};

/* ------------------------------------------------------------------
   3. SECTIONS DROITES
   def = { type, ...dimensions en mm }  →  caractéristiques SI
   { A (m²), Iz (m⁴), vsup, vinf (m, distances aux fibres extrêmes),
     h (m), Wel (m³), description,
     Iy (m⁴, flexion autour de l'axe vertical y ; null si inconnu),
     bord : { points [[y, z]], cercles [[y, z, R]] } (m, repère en G, y vers le haut,
            z vers la droite de la coupe) : contour extérieur, pour la flexion déviée }
   ------------------------------------------------------------------ */
function coins(b, h) { return [[h / 2, -b / 2], [h / 2, b / 2], [-h / 2, b / 2], [-h / 2, -b / 2]]; }
export function section(def) {
  var mm = 1e-3, s = {};
  var t = def.type;
  if (t === 'rect') {
    var b = def.b, h = def.h;
    s.A = b * h; s.Iz = b * h * h * h / 12; s.h = h; s.Iy = h * b * b * b / 12; s.points = coins(b, h);
    s.description = 'Rectangle ' + b + ' × ' + h + ' mm (b × h)';
  } else if (t === 'rond') {
    var D = def.D;
    s.A = Math.PI * D * D / 4; s.Iz = Math.PI * Math.pow(D, 4) / 64; s.h = D; s.Iy = s.Iz; s.cercles = [[0, 0, D / 2]];
    s.description = 'Rond plein Ø ' + D + ' mm';
  } else if (t === 'rond_creux') {
    var De = def.D, d = def.D - 2 * def.t;
    if (d < 0) throw new Error('Rond creux : l\'épaisseur doit être inférieure au rayon.');
    s.A = Math.PI * (De * De - d * d) / 4;
    s.Iz = Math.PI * (Math.pow(De, 4) - Math.pow(d, 4)) / 64; s.h = De; s.Iy = s.Iz; s.cercles = [[0, 0, De / 2]];
    s.description = 'Tube rond Ø ' + De + ' × ' + def.t + ' mm';
  } else if (t === 'rect_creux') {
    var B = def.b, H = def.h, e = def.t;
    if (2 * e >= Math.min(B, H)) throw new Error('Tube rectangulaire : épaisseur trop grande.');
    s.A = B * H - (B - 2 * e) * (H - 2 * e);
    s.Iz = (B * H * H * H - (B - 2 * e) * Math.pow(H - 2 * e, 3)) / 12; s.h = H;
    s.Iy = (H * B * B * B - (H - 2 * e) * Math.pow(B - 2 * e, 3)) / 12; s.points = coins(B, H);
    s.description = 'Tube rectangulaire ' + B + ' × ' + H + ' × ' + e + ' mm (angles vifs)';
  } else if (t === 'I') {
    // I à ailes égales sans congés (paramétré comme dans RDM)
    var Hi = def.h, Bi = def.b, tw = def.tw, tf = def.tf;
    s.A = 2 * Bi * tf + (Hi - 2 * tf) * tw;
    s.Iz = (Bi * Math.pow(Hi, 3) - (Bi - tw) * Math.pow(Hi - 2 * tf, 3)) / 12; s.h = Hi;
    s.Iy = (2 * tf * Math.pow(Bi, 3) + (Hi - 2 * tf) * Math.pow(tw, 3)) / 12; s.points = coins(Bi, Hi);
    s.description = 'I soudé ' + Hi + ' × ' + Bi + ' (tw ' + tw + ', tf ' + tf + ') mm';
  } else if (t === 'profil') {
    var p = PROFILES[def.nom];
    if (!p) throw new Error('Profilé inconnu : ' + def.nom);
    s.A = p[5] * 100; s.Iz = p[6] * 1e4; s.h = p[0]; s.Iy = p[7] * 1e4; s.points = coins(p[1], p[0]);
    s.description = def.nom + ' (h = ' + p[0] + ' mm, b = ' + p[1] + ' mm)';
    s.profil = { h: p[0], b: p[1], tw: p[2], tf: p[3], r: p[4] };
  } else if (t === 'carre') {
    s.A = def.c * def.c; s.Iz = Math.pow(def.c, 4) / 12; s.h = def.c; s.Iy = s.Iz; s.points = coins(def.c, def.c);
    s.description = 'Carré plein ' + def.c + ' × ' + def.c + ' mm';
  } else if (t === 'carre_creux') {
    var ci = def.c - 2 * def.t;
    if (!(ci > 0)) throw new Error('Carré creux : épaisseur trop grande.');
    s.A = def.c * def.c - ci * ci; s.Iz = (Math.pow(def.c, 4) - Math.pow(ci, 4)) / 12; s.h = def.c; s.Iy = s.Iz; s.points = coins(def.c, def.c);
    s.description = 'Carré creux ' + def.c + ' × ' + def.c + ' × ' + def.t + ' mm (angles vifs)';
  } else if (t === 'I_inegales' || t === 'T' || t === 'U') {
    // Sections composées de rectangles superposés de bas en haut
    // [largeur (z), hauteur (y)] ; centre de gravité, puis théorème de Huygens.
    var couches;
    if (t === 'I_inegales') {
      couches = [[def.bi, def.tfi], [def.tw, def.h - def.tfi - def.tfs], [def.bs, def.tfs]];
      s.description = 'I à ailes inégales, h = ' + def.h + ' (aile sup. ' + def.bs + ' × ' + def.tfs +
        ', aile inf. ' + def.bi + ' × ' + def.tfi + ', âme ' + def.tw + ') mm';
    } else if (t === 'T') { // aile en haut ; def.aile = 'bas' : retourné, comme RDM 7 par défaut
      couches = [[def.tw, def.h - def.tf], [def.b, def.tf]];
      if (def.aile === 'bas') couches.reverse();
      s.description = 'T ' + def.h + ' × ' + def.b + ' (tw ' + def.tw + ', tf ' + def.tf + ') mm, aile en ' + (def.aile === 'bas' ? 'bas' : 'haut');
    } else {                // U ouvert vers le haut : âme en bas, deux ailes verticales
      if (!(def.b > 2 * def.tw)) throw new Error('U : les ailes sont trop épaisses pour la largeur.');
      couches = [[def.b, def.tf], [2 * def.tw, def.h - def.tf]];
      s.description = 'U ' + def.h + ' × ' + def.b + ' (tw ' + def.tw + ', tf ' + def.tf + ') mm, ouvert vers le haut';
    }
    var Ac = 0, Sc = 0, base = 0, Ic = 0;
    couches.forEach(function (k) {
      if (!(k[0] > 0) || !(k[1] > 0)) throw new Error('Section : dimensions invalides.');
      Ac += k[0] * k[1]; Sc += k[0] * k[1] * (base + k[1] / 2); base += k[1];
    });
    var yG = Sc / Ac, Iyc = 0; base = 0; s.points = [];
    couches.forEach(function (k, i) {
      Ic += k[0] * Math.pow(k[1], 3) / 12 + k[0] * k[1] * Math.pow(base + k[1] / 2 - yG, 2);
      // flexion autour de y : couches centrées sur l'axe, sauf les deux ailes du U, à ± (b − tw) / 2
      if (t === 'U' && i === 1) Iyc += 2 * (k[1] * Math.pow(def.tw, 3) / 12 + def.tw * k[1] * Math.pow((def.b - def.tw) / 2, 2));
      else Iyc += k[1] * Math.pow(k[0], 3) / 12;
      var l = t === 'U' ? def.b : k[0];
      s.points.push([base - yG, -l / 2], [base - yG, l / 2], [base + k[1] - yG, -l / 2], [base + k[1] - yG, l / 2]);
      base += k[1];
    });
    s.Iy = Iyc;
    s.A = Ac; s.Iz = Ic; s.h = base; s.vinf = yG; s.vsup = base - yG;
  } else if (t === 'quelconque') {
    // A en cm², Iz en cm⁴, vsup et vinf en mm
    s.A = def.A * 100; s.Iz = def.Iz * 1e4;
    s.vsup = def.vsup; s.vinf = def.vinf; s.h = def.vsup + def.vinf;
    // Iy (cm⁴) et contour (mm, repère en G) : connus si la section vient de la page Sections
    if (def.Iy > 0) s.Iy = def.Iy * 1e4;
    if (def.Iyz) s.Iyz = def.Iyz * 1e4;
    if (Array.isArray(def.trace)) s.points = [].concat.apply([], def.trace.map(function (l) { return l.map(function (p) { return [p[1], p[0]]; }); }));
    // section en plusieurs matériaux (page Sections) : bord de chaque matériau et coefficient n = E / E de référence
    if (def.mixte && Array.isArray(def.mixte.parts)) s.matieres = def.mixte.parts.map(function (q) { return { nom: q.nom, n: q.n, f: q.f, nomF: q.nomF, points: q.points.map(function (p) { return [p[1], p[0]]; }) }; });
    s.description = (def.nom || 'Section quelconque') + ' (A = ' + +(+def.A).toPrecision(5) + ' cm², Iz = ' + +(+def.Iz).toPrecision(5) + ' cm⁴)';
  } else {
    throw new Error('Type de section inconnu : ' + t);
  }
  if (s.vsup === undefined) { s.vsup = s.h / 2; s.vinf = s.h / 2; }
  if (!(s.A > 0) || !(s.Iz > 0)) throw new Error('Section : dimensions invalides.');
  // passage en SI
  var r = {
    A: s.A * mm * mm, Iz: s.Iz * Math.pow(mm, 4), h: s.h * mm,
    vsup: s.vsup * mm, vinf: s.vinf * mm, description: s.description, profil: s.profil,
    Iy: s.Iy > 0 ? s.Iy * Math.pow(mm, 4) : null, Iyz: (s.Iyz || 0) * Math.pow(mm, 4),
    matieres: s.matieres ? s.matieres.map(function (q) { return { nom: q.nom, n: q.n, f: q.f * 1e6, nomF: q.nomF, points: q.points.map(function (p) { return [p[0] * mm, p[1] * mm]; }) }; }) : null,
    bord: (s.points || s.cercles) ? {
      points: (s.points || []).map(function (p) { return [p[0] * mm, p[1] * mm]; }),
      cercles: (s.cercles || []).map(function (c) { return [c[0] * mm, c[1] * mm, c[2] * mm]; })
    } : null
  };
  r.Wel = r.Iz / Math.max(r.vsup, r.vinf);
  return r;
}

