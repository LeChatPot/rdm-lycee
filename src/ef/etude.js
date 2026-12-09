/* =====================================================================
   Éléments finis – étude : pièce (contours de la page Sections), matériau,
   liaisons et charges posées sur des côtés ou des points, fichier,
   descriptions, exemples du manuel RDM 7. Chaque opération modifie
   l'étude reçue ou lève une erreur en français. Sans DOM.
   Longueurs en mm, forces en N, contraintes et pressions en MPa.
   Trois familles de calcul : élasticité (CP, DP, AXI), thermique (TH, THA)
   et plaque en flexion (PLA). Températures en °C, flux en W et W/m².
   ---------------------------------------------------------------------
   Repères (« sur ») : « 0-2s » côté qui part du point 2 du contour 0,
   « 0-2a » arrondi du point 2, « 1-0c » cercle, « 0-p2 » point 2,
   « i-3 » point intérieur d'identifiant 3.
   ===================================================================== */
import { MATERIAUX } from '../moteur/materiaux.js';
import { fr, frCourt } from '../modele/nombres.js';
import { aretes, pointArete, longueurArete, ligneBrisee, dansLigne, verifierSection, caracteristiques, anglesVifs } from '../section/geometrie.js';
import { ajouterPoint, modifierPoint, supprimerPoint, supprimerTrou } from '../section/etude.js';
import { mailler } from '../section/maillage.js';
import { calculerElasticite, conduction, forcesBord, grandeurs, affiner, valeurEn, localiser, modesElasticite } from './elasticite.js';
import { calculerThermique, flux } from './thermique.js';
import { verifierZone, maillerZones, proprietesZones, formeZone, aireZone, separerMateriaux, sortiesZones } from './zones.js';
import { calculerFlexion, momentsPrincipaux, modesPlaque } from './plaque.js';
import { CONDUCTIVITES, SOURCE_LAMBDA } from '../thermique/materiaux.js';

export const FORMAT_EF = 'rdm-lycee-plaque', G_EF = 10;
export const TYPES_EF = {
  CP: { nom: 'Plaque mince (contraintes planes)', court: 'contraintes planes', aide: 'Pièce mince chargée dans son plan : gousset, plaque percée, voile.', famille: 'ela' },
  DP: { nom: 'Pièce très longue (déformations planes)', court: 'déformations planes', aide: 'Tranche de 1 mm d\'un ouvrage long : mur, barrage, tunnel.', famille: 'ela' },
  AXI: { nom: 'Pièce de révolution', court: 'révolution', aide: 'Tube, disque, réservoir : dessine la moitié de la coupe, à droite de l\'axe vertical.', famille: 'ela' },
  TH: { nom: 'Thermique, pièce plane', court: 'conduction de la chaleur, pièce plane', aide: 'La chaleur traverse une pièce d\'épaisseur donnée : tranche de mur, angle de mur, ailette. Pour un mur, prends 1000 mm d\'épaisseur (1 m de mur).', famille: 'th' },
  THA: { nom: 'Thermique, pièce de révolution', court: 'conduction de la chaleur, révolution', aide: 'Tube, cylindre, réservoir : dessine la moitié de la coupe, à droite de l\'axe vertical.', famille: 'th' },
  PLA: { nom: 'Plaque en flexion', court: 'plaque mince en flexion (Kirchhoff)', aide: 'Plaque chargée perpendiculairement à son plan, vue de dessus : dalle, plancher, tablette, couvercle.', famille: 'pla' }
};
export const FAMILLES_EF = [['ela', 'Élasticité'], ['th', 'Thermique'], ['pla', 'Plaque en flexion']];
export function familleEf(type) { return TYPES_EF[type].famille; }
export function revolutionEf(type) { return type === 'AXI' || type === 'THA'; }
/** Matériaux pour la thermique : conductivité λ, masse volumique ρ et capacité Cp des Règles Th-Bat, comme la page Thermique. */
export const THERMO_EF = CONDUCTIVITES.map(function (c) { return c.nom; });
export function thermoEf(nom) { var c = CONDUCTIVITES.find(function (q) { return q.nom === nom; }); if (!c) throw new Error('Matériau inconnu : ' + nom); return { code: c.nom, nom: c.nom, lambda: c.lambda, rho: c.rho || 0, cp: c.cp, source: SOURCE_LAMBDA + ', § ' + c.par }; }
/** ν et α : acier NF EN 1993-1-1 § 3.2.6 ; béton (non fissuré) NF EN 1992-1-1 § 3.1.3 (4) et (5) ; aluminium NF EN 1999-1-1 § 3.2.5.
 *  Le bois et les panneaux n'y sont pas : ils ne sont pas isotropes. */
const POISSON_EF = { S235: [0.3, 12], S275: [0.3, 12], S355: [0.3, 12], ALU: [0.3, 23], C25: [0.2, 10] };
export const MATERIAUX_EF = Object.keys(POISSON_EF);
export function materiauEf(code) {
  var m = MATERIAUX[code], q = POISSON_EF[code];
  if (!m || !q) throw new Error('Matériau inconnu : ' + code);
  return { code: code, nom: m.nom, E: m.E / 1e6, nu: q[0], rho: m.rho, alpha: q[1], sigmaE: m.fk / 1e6, resistance: m.nomResistance, source: m.source + ' ; ν et α : ' + { A: 'NF EN 1999-1-1 § 3.2.5', C: 'NF EN 1992-1-1 § 3.1.3', S: 'NF EN 1993-1-1 § 3.2.6' }[code[0]] };
}
export function plaqueVide() {
  return { format: FORMAT_EF, version: 1, titre: '', type: 'CP', epaisseur: 10, materiau: materiauEf('S235'), forme: null, contours: [], points: [], blocages: [], charges: [], poids: false, rotation: 0, T0: 20, dT: 0, snom: null, thermo: thermoEf('Acier'), zones: [], Q: 0, transitoire: null, q: 0, modes: null, finesse: 'normale', reference: null, compteur: 0 };
}
function P(l, trou) { var c = { type: 'poly', pts: l.map(function (p) { return { x: p[0], y: p[1], r: p[2] || 0 }; }) }; if (trou) c.trou = true; return c; }
function R(x, y, b, h) { return P([[x, y], [x + b, y], [x + b, y + h], [x, y + h]]); }
/** params : [clé, libellé, valeur, 0 permis ?]. */
export const FORMES_EF = {
  rectangle: { nom: 'Rectangle', params: [['L', 'Longueur L', 300], ['H', 'Hauteur H', 60]], creer: function (p) { return [R(0, 0, p.L, p.H)]; } },
  percee: { nom: 'Plaque percée', params: [['L', 'Longueur L', 300], ['H', 'Hauteur H', 100], ['D', 'Diamètre du trou D', 40]], creer: function (p) { return [R(0, 0, p.L, p.H), { type: 'cercle', x: p.L / 2, y: p.H / 2, r: p.D / 2, trou: true }]; } },
  quart: { nom: 'Quart de plaque percée', params: [['L', 'Demi-longueur L', 400], ['H', 'Demi-hauteur H', 400], ['R', 'Rayon du trou R', 20]], creer: function (p) { return [P([[p.R, 0], [p.L, 0], [p.L, p.H], [0, p.H], [0, p.R], [p.R, p.R, p.R]])]; } },
  epaulement: { nom: 'Barre à épaulement', params: [['L', 'Longueur L', 200], ['H', 'Grande hauteur H', 80], ['h', 'Petite hauteur h', 50], ['r', 'Rayon du congé r', 8, true]], creer: function (p) { if (p.h >= p.H) throw new Error('La petite hauteur doit être plus petite que la grande.'); return [P([[0, -p.H / 2], [p.L / 2, -p.H / 2], [p.L / 2, -p.h / 2, p.r], [p.L, -p.h / 2], [p.L, p.h / 2], [p.L / 2, p.h / 2, p.r], [p.L / 2, p.H / 2], [0, p.H / 2]])]; } },
  entaille: { nom: 'Plaque à entailles', params: [['L', 'Longueur L', 200], ['H', 'Hauteur H', 80], ['r', 'Rayon des entailles r', 12], ['p', 'Profondeur p', 16]], creer: function (q) { if (q.p < q.r) throw new Error('La profondeur doit être au moins égale au rayon.'); var a = q.L / 2 - q.r, b = q.L / 2 + q.r; return [P([[0, 0], [a, 0], [a, q.p, q.r], [b, q.p, q.r], [b, 0], [q.L, 0], [q.L, q.H], [b, q.H], [b, q.H - q.p, q.r], [a, q.H - q.p, q.r], [a, q.H], [0, q.H]])]; } },
  equerre: { nom: 'Équerre', params: [['a', 'Hauteur a', 200], ['b', 'Largeur b', 150], ['t', 'Largeur d\'une aile t', 50], ['r', 'Rayon intérieur r', 15, true]], creer: function (p) { return [P([[0, 0], [p.b, 0], [p.b, p.t], [p.t, p.t, p.r], [p.t, p.a], [0, p.a]])]; } },
  gousset: { nom: 'Gousset', params: [['L', 'Longueur L', 250], ['H', 'Hauteur H', 250], ['h', 'Hauteur au bout h', 60]], creer: function (p) { if (p.h >= p.H) throw new Error('La hauteur au bout doit être plus petite que H.'); return [P([[0, 0], [p.L, p.H - p.h], [p.L, p.H], [0, p.H]])]; } },
  cadre: { nom: 'Cadre', params: [['L', 'Largeur L', 200], ['H', 'Hauteur H', 200], ['t', 'Épaisseur de paroi t', 30], ['r', 'Rayon intérieur r', 10, true]], creer: function (p) { return [R(0, 0, p.L, p.H), P([[p.t, p.t, p.r], [p.L - p.t, p.t, p.r], [p.L - p.t, p.H - p.t, p.r], [p.t, p.H - p.t, p.r]], true)]; } },
  couronne: { nom: 'Quart de couronne', params: [['Ri', 'Rayon intérieur Ri', 100], ['Re', 'Rayon extérieur Re', 200]], creer: function (p) { if (p.Ri >= p.Re) throw new Error('Ri doit être plus petit que Re.'); return [P([[p.Ri, 0], [p.Re, 0], [p.Re, p.Re, p.Re], [0, p.Re], [0, p.Ri], [p.Ri, p.Ri, p.Ri]])]; } },
  disque: { nom: 'Quart de disque', params: [['R', 'Rayon R', 1000]], creer: function (p) { return [P([[0, 0], [p.R, 0], [p.R, p.R, p.R], [0, p.R]])]; } },
  tube: { nom: 'Coupe d\'un tube ou d\'un disque', params: [['Ri', 'Rayon intérieur Ri', 100, true], ['Re', 'Rayon extérieur Re', 200], ['H', 'Hauteur H', 60]], creer: function (p) { if (p.Ri >= p.Re) throw new Error('Ri doit être plus petit que Re.'); return [R(p.Ri, 0, p.Re - p.Ri, p.H)]; }, type: 'AXI' }
};
const piece = function (m) { return m.replace(/la section/g, 'la pièce').replace(/La section/g, 'La pièce'); };
export function verifierPiece(e) { var m = verifierSection(e); if (m) return piece(m); if (revolutionEf(e.type) && e.contours.some(function (c) { return (c.type === 'cercle' ? [{ x: c.x - c.r }] : c.pts).some(function (p) { return p.x < -1e-9; }); })) return 'Pièce de révolution : tous les points doivent être à droite de l\'axe (x positif).'; return ''; }
export function choisirFormeEf(e, cle, params) {
  var f = FORMES_EF[cle], v = {}, neuve = !e.forme || e.forme.cle !== cle;
  if (!f) throw new Error('Forme inconnue.');
  f.params.forEach(function (q) { var x = params && params[q[0]] !== undefined ? params[q[0]] : q[2]; if (!isFinite(x) || x < 0 || (!q[3] && !(x > 0))) throw new Error(q[1] + ' : la valeur doit être ' + (q[3] ? 'positive ou nulle.' : 'plus grande que 0.')); v[q[0]] = x; });
  var c = f.creer(v), m = verifierSection({ contours: c });
  if (m) throw new Error('Dimensions impossibles. ' + piece(m));
  e.contours = c; e.forme = { cle: cle, params: v };
  if (neuve) { e.blocages = []; e.charges = []; e.points = []; if (f.type) e.type = familleEf(e.type) === 'th' ? 'THA' : f.type; else if (revolutionEf(e.type)) e.type = e.type === 'THA' ? 'TH' : 'CP'; } else nettoyer(e);
}
export function tracerLibreEf(e) { e.contours = [{ type: 'poly', pts: [] }]; e.forme = null; e.blocages = []; e.charges = []; e.points = []; }
/** Liaisons et charges dont le support n'existe plus : retirées. */
function nettoyer(e) { var l = supports(e).map(function (s) { return s.cle; }), ok = function (q) { return l.indexOf(q.sur) >= 0; }; e.points = e.points.filter(function (p) { return dansPiece(e, p.x, p.y); }); l = supports(e).map(function (s) { return s.cle; }); e.blocages = e.blocages.filter(ok); e.charges = e.charges.filter(ok); }
function dansPiece(e, x, y) { var d = false; e.contours.forEach(function (c) { if (dansLigne(ligneBrisee(c, 16), x, y)) d = !c.trou; }); return d; }
/** Renumérote les repères d'un contour : f(indice, genre) → liste de nouveaux indices. */
function renommer(e, k, f) {
  ['blocages', 'charges'].forEach(function (n) {
    e[n] = e[n].reduce(function (l, q) {
      var m = /^(\d+)-(p?)(\d+)([sac]?)$/.exec(q.sur);
      if (!m || +m[1] !== k) return l.concat([q]);
      return l.concat(f(+m[3], m[2] || m[4]).map(function (i, z) { var c = Object.assign({}, q, { sur: k + '-' + (m[2] || '') + i + (m[4] || '') }); if (z) { e.compteur += 1; c.id = e.compteur; } return c; }));
    }, []);
  });
}
export function ajouterPointEf(e, k, x, y, rang) {
  var n = e.contours[k] && e.contours[k].pts ? e.contours[k].pts.length : 0;
  ajouterPoint(e, k, x, y, rang);
  if (rang !== undefined && rang < n + 1 && n >= 3) renommer(e, k, function (i, g) { if (g === 's' && i === rang - 1) return [i, i + 1]; return [i >= rang ? i + 1 : i]; });
}
export function modifierPointEf(e, k, i, v) { modifierPoint(e, k, i, v); nettoyer(e); }
export function supprimerPointEf(e, k, i) {
  var n = e.contours[k].pts ? e.contours[k].pts.length : 0;
  supprimerPoint(e, k, i);
  if (!e.contours[k] || e.contours[k].pts.length !== n - 1) { nettoyer(e); return; }
  renommer(e, k, function (j, g) { if (j === i) return []; void g; return [j > i ? j - 1 : j]; });
  nettoyer(e);
}
export function supprimerTrouEf(e, k) {
  supprimerTrou(e, k);
  ['blocages', 'charges'].forEach(function (n) { e[n] = e[n].filter(function (q) { return !new RegExp('^' + k + '-').test(q.sur); }).map(function (q) { var m = /^(\d+)(-.*)$/.exec(q.sur); return m && +m[1] > k ? Object.assign({}, q, { sur: (+m[1] - 1) + m[2] }) : q; }); });
}
export function ajouterTrouEf(e, genre) {
  if (verifierPiece(e)) throw new Error('Termine d\'abord le contour.');
  var c = caracteristiques(e), t = Math.max(1, Math.round(Math.min(c.haut + c.bas, c.gauche + c.droite) / 5)), x = Math.round(c.x), y = Math.round(c.y);
  if (genre === 'cercle') e.contours.push({ type: 'cercle', x: x, y: y, r: t / 2, trou: true }); else { var q = R(x - t / 2, y - t / 2, t, t); q.trou = true; e.contours.push(q); }
  e.forme = null;
}
export function ajouterPointLibre(e, x, y) {
  if (!dansPiece(e, x, y)) throw new Error('Ce point n\'est pas dans la pièce.');
  e.compteur += 1; e.points.push({ id: e.compteur, x: x, y: y });
  return 'i-' + e.compteur;
}
export function deplacerPointLibre(e, id, v) { var p = e.points.find(function (q) { return q.id === id; }); if (!p) throw new Error('Point introuvable.'); var x = v.x === undefined ? p.x : v.x, y = v.y === undefined ? p.y : v.y; if (!dansPiece(e, x, y)) throw new Error('Ce point n\'est pas dans la pièce.'); p.x = x; p.y = y; }
export function supprimerPointLibre(e, id) { e.points = e.points.filter(function (p) { return p.id !== id; }); nettoyer(e); }

/** Côtés et points où poser une liaison ou une charge : { cle, genre: 'cote' ou 'point', nom, arete(s) ou x, y }. */
export function supports(e) {
  var l = [], trou = 0;
  e.contours.forEach(function (c, k) {
    if (c.trou) trou += 1;
    var ou = c.trou ? ' du trou ' + trou : '', par = {};
    if (c.type === 'poly' && c.pts.length < 3) return;
    aretes(c).forEach(function (a) { (par[a.cle] = par[a.cle] || []).push(a); });
    Object.keys(par).forEach(function (q) {
      var i = parseInt(q, 10), g = q[q.length - 1];
      l.push({ cle: k + '-' + q, genre: 'cote', aretes: par[q], L: par[q].reduce(function (s, a) { return s + longueurArete(a); }, 0), nom: g === 'c' ? 'bord' + ou : (g === 'a' ? 'arrondi du point ' + (i + 1) + ou : 'côté ' + (i + 1) + '–' + ((i + 1) % c.pts.length + 1) + ou) });
    });
    if (c.type === 'poly') c.pts.forEach(function (p, i) { if (!(p.r > 0)) l.push({ cle: k + '-p' + i, genre: 'point', x: p.x, y: p.y, nom: 'point ' + (i + 1) + ou }); });
  });
  e.points.forEach(function (p, i) { l.push({ cle: 'i-' + p.id, genre: 'point', x: p.x, y: p.y, nom: 'point intérieur ' + 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[i % 26], interieur: true }); });
  return l;
}
export function supportEf(e, cle) { return supports(e).find(function (s) { return s.cle === cle; }) || null; }
export function nomSupport(e, cle) { var s = supportEf(e, cle); return s ? s.nom : '?'; }

/* ---------------- liaisons et charges ---------------- */
export const BLOCAGES_EF = { x: ['Glissière : bloque l\'horizontale', 'u bloqué', 'ela'], y: ['Glissière : bloque la verticale', 'v bloqué', 'ela'], xy: ['Encastrement : bloque tout', 'encastré', 'ela'], T: ['Température imposée', 'température imposée', 'th'], w: ['Appui simple : flèche nulle', 'appuyé', 'pla'], enc: ['Encastrement : flèche et pentes nulles', 'encastré', 'pla'], sym: ['Symétrie : pente nulle à travers le côté', 'symétrie', 'pla'] };
/** Côté droit horizontal (« y ») ou vertical (« x »), sinon null. */
function axeCote(s) { if (s.genre !== 'cote' || s.aretes.some(function (a) { return a.t !== 'l'; })) return null; var a = s.aretes[0], dx = Math.abs(a.b.x - a.a.x), dy = Math.abs(a.b.y - a.a.y); return dy < 1e-9 * (dx + dy) ? 'y' : (dx < 1e-9 * (dx + dy) ? 'x' : null); }
export const CHARGES_EF = {
  pression: { nom: 'Pression', sur: 'cote', champs: [['p', 'Pression p', 'MPa']], aide: 'Positive : elle pousse sur la pièce. Négative : elle tire.' },
  repartie: { nom: 'Force répartie sur un côté', sur: 'cote', champs: [['Fx', 'Fx sur tout le côté', 'N'], ['Fy', 'Fy sur tout le côté', 'N']], aide: 'Force totale, partagée également le long du côté. Fy négatif : vers le bas.' },
  force: { nom: 'Force en un point', sur: 'point', champs: [['Fx', 'Fx', 'N'], ['Fy', 'Fy', 'N']], aide: 'Fy négatif : vers le bas. Sous une force ponctuelle, la contrainte théorique est infinie.' },
  temperature: { nom: 'Température d\'un côté', sur: 'cote', champs: [['T', 'Température', '°C']], aide: 'La température se calcule dans toute la pièce (régime permanent).' },
  convection: { nom: 'Convection (air)', sur: 'cote', champs: [['h', 'Coefficient d\'échange h', 'W/(m²·K)'], ['Tf', 'Température de l\'air Tf', '°C']], aide: 'φ = h (Tf − T). Mur : h = 7,69 à l\'intérieur et 25 à l\'extérieur (NF EN ISO 6946 : Rsi = 0,13 et Rse = 0,04 m²·K/W).', famille: 'th' },
  cavite: { nom: 'Rayonnement dans un trou', sur: 'cote', champs: [['eps', 'Émissivité ε des parois du trou (0 à 1)', ''], ['d', 'Épaisseur de la lame d\'air dans le sens du flux (0 : air ignoré)', 'mm', 0]], aide: 'Les parois du trou rayonnent les unes vers les autres (surfaces grises et diffuses, facteurs de forme calculés). Avec une épaisseur d, l\'air immobile du trou conduit aussi la chaleur (NF EN ISO 6946, lame d\'air non ventilée, flux horizontal). Se pose d\'un coup sur tous les côtés du trou. Pièce plane seulement.', famille: 'th' },
  rayonnement: { nom: 'Rayonnement', sur: 'cote', champs: [['eps', 'Émissivité ε (0 à 1)', ''], ['Tinf', 'Température du milieu T∞', '°C']], aide: 'φ = ε σ (T∞⁴ − T⁴), températures en kelvins (T + 273,15), σ = 5,67·10⁻⁸ W/(m²·K⁴). Avec une convection sur le même côté, les deux s\'ajoutent. Le calcul se refait jusqu\'à ce que les températures ne bougent plus.', famille: 'th' },
  flux: { nom: 'Flux imposé', sur: 'cote', champs: [['q', 'Densité de flux q', 'W/m²']], aide: 'Positif : la chaleur entre dans la pièce. Un côté sans condition est isolé (flux nul).', famille: 'th' },
  source: { nom: 'Source en un point', sur: 'point', champs: [['P', 'Puissance P', 'W']], aide: 'Pièce plane : pour toute l\'épaisseur. Révolution : pour tout le tour.', famille: 'th' },
  forceZ: { nom: 'Force en un point', sur: 'point', champs: [['Fz', 'Fz', 'N']], aide: 'Négative : vers le bas. Sous une force ponctuelle, le moment théorique est infini.', famille: 'pla' },
  ligneZ: { nom: 'Force répartie sur un côté', sur: 'cote', champs: [['Fz', 'Fz sur tout le côté', 'N']], aide: 'Force totale, partagée également le long du côté. Négative : vers le bas.', famille: 'pla' }
};
Object.keys(CHARGES_EF).forEach(function (k) { CHARGES_EF[k].famille = CHARGES_EF[k].famille || 'ela'; });
/** Pose une liaison ; celle du même support est remplacée. v : déplacement imposé (mm), 0 par défaut. */
/* ---------------- zones d'un autre matériau (thermique) ---------------- */
/** Matériau de zone : nom de la bibliothèque, ou { nom, lambda, rho, cp } tapés. */
function thermoZone(m) {
  if (typeof m === 'string') return thermoEf(m);
  if (!m || !(m.lambda > 0)) throw new Error('La conductivité doit être plus grande que 0.');
  if (m.rho < 0 || m.cp < 0) throw new Error('La valeur doit être positive.');
  return { code: '', nom: String(m.nom || 'Matériau'), lambda: m.lambda, rho: m.rho || 0, cp: m.cp || 0 };
}
/** Matériau élastique de zone : code de la bibliothèque, ou { nom, E, nu, rho, alpha, sigmaE } tapés. */
function elastiqueZone(m) {
  if (typeof m === 'string') return materiauEf(m);
  if (!m || !(m.E > 0)) throw new Error('Le module de Young doit être plus grand que 0.');
  if (!(m.nu >= 0 && m.nu < 0.5)) throw new Error('Le coefficient de Poisson doit être entre 0 et 0,5.');
  if (m.rho < 0 || m.alpha < 0 || m.sigmaE < 0) throw new Error('La valeur doit être positive.');
  return { code: '', nom: String(m.nom || 'Matériau'), E: m.E, nu: m.nu, rho: m.rho || 0, alpha: m.alpha || 0, sigmaE: m.sigmaE || 0, resistance: String(m.resistance || '') };
}
const copieJson = function (o) { return JSON.parse(JSON.stringify(o)); };
const fini = function (v) { return typeof v === 'number' && isFinite(v); };
/** Géométrie d'une zone, vérifiée : rectangle { x, y, b, h }, disque { forme: 'disque', cx, cy, r } ou polygone { forme: 'poly', pts: [{ x, y, r }] }. */
function geometrieZone(z) {
  var f = formeZone(z);
  if (f === 'disque') { if (![z.cx, z.cy, z.r].every(fini)) throw new Error('Il manque une valeur.'); return { forme: 'disque', cx: z.cx, cy: z.cy, r: z.r }; }
  if (f === 'poly') {
    if (!Array.isArray(z.pts) || !z.pts.every(function (p) { return p && fini(p.x) && fini(p.y) && (p.r === undefined || fini(p.r)); })) throw new Error('Il manque une valeur.');
    if (z.pts.some(function (p) { return p.r < 0; })) throw new Error('Le rayon d\'un arrondi doit être positif.');
    return { forme: 'poly', pts: z.pts.map(function (p) { return { x: p.x, y: p.y, r: p.r || 0 }; }) };
  }
  if (![z.x, z.y, z.b, z.h].every(fini)) throw new Error('Il manque une valeur.');
  return { x: z.x, y: z.y, b: z.b, h: z.h };
}
/** Ajoute une zone d'un autre matériau (rectangle, disque ou polygone, en mm) ; retourne son numéro (à partir de 1). */
export function ajouterZoneEf(e, z, materiau) {
  // la zone garde un matériau pour chaque famille : celui qu'on choisit, et pour l'autre celui de la pièce (sans effet)
  var th = familleEf(e.type) === 'th', q = Object.assign({ id: e.compteur + 1 }, geometrieZone(z), { thermo: th ? thermoZone(materiau) : copieJson(e.thermo), materiau: th ? copieJson(e.materiau) : elastiqueZone(materiau) }), m = verifierZone(e, q);
  if (m) throw new Error(m);
  e.compteur = q.id; e.zones.push(q); return e.zones.length;
}
/** Modifie une zone : géométrie (x, y, b, h ; cx, cy, r ; pts), matériau de la bibliothèque (materiau) ou valeur tapée (lambda, rho, cp). */
export function modifierZoneEf(e, id, o) {
  var z = e.zones.find(function (q) { return q.id === id; });
  if (!z) throw new Error('Zone introuvable.');
  var g = Object.assign({}, z);
  ['x', 'y', 'b', 'h', 'cx', 'cy', 'r', 'pts'].forEach(function (k) { if (o[k] !== undefined) g[k] = o[k]; });
  var th = familleEf(e.type) === 'th', n = Object.assign({ id: z.id }, geometrieZone(g), { thermo: Object.assign({}, z.thermo), materiau: Object.assign({}, z.materiau || copieJson(e.materiau)) });
  if (o.materiau) { if (th) n.thermo = thermoEf(o.materiau); else n.materiau = materiauEf(o.materiau); }
  if (!th) ['E', 'nu', 'rho', 'alpha', 'sigmaE'].forEach(function (k) {
    if (o[k] === undefined) return;
    if (typeof o[k] !== 'number' || !isFinite(o[k])) throw new Error('Il manque une valeur.');
    if (k === 'E' && !(o[k] > 0)) throw new Error('Le module de Young doit être plus grand que 0.');
    if (k === 'nu' && !(o[k] >= 0 && o[k] < 0.5)) throw new Error('Le coefficient de Poisson doit être entre 0 et 0,5.');
    if (o[k] < 0) throw new Error('La valeur doit être positive.');
    if (n.materiau.code) n.materiau = { code: '', nom: n.materiau.nom + ' (modifié)', E: n.materiau.E, nu: n.materiau.nu, rho: n.materiau.rho, alpha: n.materiau.alpha, sigmaE: n.materiau.sigmaE, resistance: n.materiau.resistance };
    n.materiau[k] = o[k];
  });
  if (th) ['lambda', 'rho', 'cp'].forEach(function (k) {
    if (o[k] === undefined) return;
    if (typeof o[k] !== 'number' || !isFinite(o[k])) throw new Error('Il manque une valeur.');
    if (k === 'lambda' ? !(o[k] > 0) : o[k] < 0) throw new Error(k === 'lambda' ? 'La conductivité doit être plus grande que 0.' : 'La valeur doit être positive.');
    if (n.thermo.code) n.thermo = { code: '', nom: n.thermo.nom + ' (modifié)', lambda: n.thermo.lambda, rho: n.thermo.rho, cp: n.thermo.cp };
    n.thermo[k] = o[k];
  });
  var m = verifierZone(e, n);
  if (m) throw new Error(m);
  e.zones[e.zones.indexOf(z)] = n;
}
/** Points d'une zone polygonale lus dans un texte : une ligne par point, « x ; y » ou « x ; y ; arrondi » (mm, virgule décimale permise). */
export function lirePointsZone(t) {
  var l = String(t).split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
  return l.map(function (x, i) {
    var v = (x.indexOf(';') >= 0 ? x.split(';') : x.split(/\s+/)).map(function (c) { return c.replace(/[\s  ]/g, '').replace(',', '.'); });
    var n = v.map(Number);
    if ((v.length !== 2 && v.length !== 3) || v.some(function (c) { return c === ''; }) || !n.every(isFinite)) throw new Error('Point ' + (i + 1) + ' : écris « x ; y » ou « x ; y ; arrondi » (en mm).');
    return n.length === 3 && n[2] > 0 ? { x: n[0], y: n[1], r: n[2] } : { x: n[0], y: n[1] };
  });
}
/** Texte des points d'une zone polygonale, une ligne par point (relu par lirePointsZone). */
export function textePointsZone(pts) { return pts.map(function (p) { return [p.x, p.y].concat(p.r > 0 ? [p.r] : []).map(function (v) { return String(+v.toPrecision(9)).replace('.', ','); }).join(' ; '); }).join('\n'); }
export function supprimerZoneEf(e, id) { var k = e.zones.findIndex(function (q) { return q.id === id; }); if (k < 0) throw new Error('Zone introuvable.'); e.zones.splice(k, 1); }
/** Texte d'une zone. */
export function texteZone(e, z) { var th = familleEf(e.type) === 'th', M = z.materiau || e.materiau; return 'Zone ' + (e.zones.indexOf(z) + 1) + ' : ' + (th ? z.thermo.nom + ', λ = ' + fr(z.thermo.lambda) + ' W/(m·K), ' : M.nom + ', E = ' + fr(M.E) + ' MPa, ') + formeTexteZone(z); }
/** Forme et position d'une zone, en mots. */
export function formeTexteZone(z) {
  var f = formeZone(z), pt = function (x, y) { return '(' + mmE(x) + ' ; ' + mmE(y) + ')'; };
  if (f === 'disque') return 'disque de rayon ' + mmE(z.r) + ' mm centré en ' + pt(z.cx, z.cy);
  if (f === 'poly') return 'polygone de ' + z.pts.length + ' points : ' + z.pts.map(function (p) { return pt(p.x, p.y) + (p.r > 0 ? ' arrondi ' + mmE(p.r) : ''); }).join(', ');
  return 'rectangle de ' + mmE(z.b) + ' × ' + mmE(z.h) + ' mm à partir de ' + pt(z.x, z.y);
}
export function poserBlocage(e, sur, d, v) {
  if (!supportEf(e, sur)) throw new Error('Ce côté ou ce point n\'existe pas.');
  if (!BLOCAGES_EF[d]) throw new Error('Liaison inconnue.');
  if (BLOCAGES_EF[d][2] !== familleEf(e.type)) throw new Error('Cette liaison ne va pas avec ce type de problème.');
  if (v !== undefined && !isFinite(v)) throw new Error('Il manque une valeur.');
  if (d === 'sym' && !axeCote(supportEf(e, sur))) throw new Error('Symétrie : choisis un côté droit, horizontal ou vertical.');
  var a = e.blocages.find(function (q) { return q.sur === sur; });
  if (a) { a.d = d; a.v = v || 0; return false; }
  e.compteur += 1; e.blocages.push({ id: e.compteur, sur: sur, d: d, v: v || 0 });
  return true;
}
export function poserCharge(e, type, sur, v) {
  var t = CHARGES_EF[type], s = supportEf(e, sur);
  if (!t) throw new Error('Charge inconnue.');
  if (!s) throw new Error('Ce côté ou ce point n\'existe pas.');
  if (t.famille !== familleEf(e.type)) throw new Error('Cette charge ne va pas avec ce type de problème.');
  if (s.genre !== t.sur) throw new Error(t.sur === 'cote' ? 'Cette charge se pose sur un côté.' : 'Cette charge se pose sur un point.');
  var n = {};
  t.champs.forEach(function (c) { var x = v[c[0]]; if ((x === undefined || x === '') && c[3] !== undefined) x = c[3]; if (typeof x !== 'number' || !isFinite(x)) throw new Error('Il manque une valeur : ' + c[1] + '.'); n[c[0]] = x; });
  if (type !== 'temperature' && Object.keys(n).every(function (k) { return n[k] === 0; })) throw new Error('La charge est nulle : écris une valeur.');
  if (type === 'convection' && !(n.h > 0)) throw new Error('Le coefficient d\'échange h doit être plus grand que 0.');
  if ((type === 'rayonnement' || type === 'cavite') && !(n.eps > 0 && n.eps <= 1)) throw new Error('L\'émissivité ε doit être entre 0 (exclu) et 1.');
  if (type === 'cavite' && !(n.d >= 0)) throw new Error('L\'épaisseur de la lame d\'air ne peut pas être négative (0 : air ignoré).');
  if (type === 'rayonnement' && !(n.Tinf > -273.15)) throw new Error('La température du milieu doit être au-dessus du zéro absolu (−273,15 °C).');
  if (e.type === 'AXI' && (type === 'force' || type === 'repartie') && n.Fx) throw new Error('Pièce de révolution : une force horizontale n\'a pas de sens, utilise une pression.');
  if (type === 'cavite') {
    var kc = +sur.split('-')[0];
    if (!(e.contours[kc] && e.contours[kc].trou)) throw new Error('Le rayonnement dans un trou se pose sur le bord d\'un trou.');
    if (e.type !== 'TH') throw new Error('Le rayonnement dans un trou n\'est prévu que pour une pièce plane.');
    var neuf = false;
    cotesTrou(e, kc).forEach(function (c) {
      var b = e.charges.find(function (q) { return q.sur === c && q.type === type; });
      if (b) Object.assign(b, n); else { neuf = true; e.compteur += 1; e.charges.push(Object.assign({ id: e.compteur, type: type, sur: c }, n)); }
    });
    return neuf;
  }
  var a = e.charges.find(function (q) { return q.sur === sur && q.type === type; });
  if (a) { Object.assign(a, n); return false; }
  e.compteur += 1; e.charges.push(Object.assign({ id: e.compteur, type: type, sur: sur }, n));
  return true;
}
/** Coefficient h_a (W/(m²·K)) de conduction-convection d'une lame d'air non ventilée d'épaisseur d (mm), flux horizontal :
 *  h_a = max(1,25 ; 0,025/d), d en m (NF EN ISO 6946:2017, annexe D, lames d'air non ventilées). 0 si d = 0 ou absent (air ignoré). */
export function haLame(d) { return d > 0 ? Math.max(1.25, 0.025 / (d * 1e-3)) : 0; }
/** Clés des côtés du contour k. */
function cotesTrou(e, k) { return supports(e).filter(function (q) { return q.genre === 'cote' && q.cle.split('-')[0] === String(k); }).map(function (q) { return q.cle; }); }
export function supprimerCharge(e, id) {
  var c = e.charges.find(function (q) { return q.id === id; });
  if (c && c.type === 'cavite') { var k = c.sur.split('-')[0]; e.charges = e.charges.filter(function (q) { return !(q.type === 'cavite' && q.sur.split('-')[0] === k); }); return; }
  e.charges = e.charges.filter(function (q) { return q.id !== id; }); e.blocages = e.blocages.filter(function (q) { return q.id !== id; }); }
export function definirEf(e, k, v) {
  if (k === 'type') {
    if (!TYPES_EF[v]) throw new Error('Type inconnu.');
    e.type = v;
    e.blocages = e.blocages.filter(function (q) { return BLOCAGES_EF[q.d][2] === TYPES_EF[v].famille; }); e.charges = e.charges.filter(function (q) { return CHARGES_EF[q.type].famille === TYPES_EF[v].famille; });
    if (v === 'AXI') e.charges = e.charges.filter(function (q) { return !q.Fx; }); else e.rotation = 0;
    return;
  }
  if (typeof v !== 'number' || !isFinite(v)) throw new Error('Il manque une valeur.');
  if (k === 'epaisseur' && !(v > 0)) throw new Error('L\'épaisseur doit être plus grande que 0.');
  if (['E', 'rho', 'nu', 'alpha', 'sigmaE'].indexOf(k) >= 0) {
    if (k === 'E' && !(v > 0)) throw new Error('E doit être plus grand que 0.');
    if (k === 'nu' && !(v >= 0 && v < 0.499)) throw new Error('Le coefficient de Poisson doit être entre 0 et 0,49.');
    if (v < 0) throw new Error('La valeur doit être positive.');
    if (e.materiau.code) e.materiau = { code: '', nom: e.materiau.nom + ' (modifié)', E: e.materiau.E, nu: e.materiau.nu, rho: e.materiau.rho, alpha: e.materiau.alpha, sigmaE: e.materiau.sigmaE, resistance: e.materiau.resistance };
    e.materiau[k] = v; return;
  }
  if (k === 'lambda' || k === 'rhoTh' || k === 'cp') {
    if (k === 'lambda' ? !(v > 0) : v < 0) throw new Error(k === 'lambda' ? 'La conductivité doit être plus grande que 0.' : 'La valeur doit être positive.');
    if (e.thermo.code) e.thermo = { code: '', nom: e.thermo.nom + ' (modifié)', lambda: e.thermo.lambda, rho: e.thermo.rho, cp: e.thermo.cp };
    e.thermo[k === 'rhoTh' ? 'rho' : k] = v; return;
  }
  if (k === 'Q' || k === 'q') { e[k] = v; return; }
  if (k === 'snom') { if (!(v > 0)) throw new Error('La contrainte nominale doit être plus grande que 0.'); e.snom = v; return; }
  if (['epaisseur', 'rotation', 'T0', 'dT'].indexOf(k) < 0) throw new Error('Donnée inconnue.');
  e[k] = v;
}
/** Régime transitoire : { duree (s), pas, Ti (°C) }, ou null pour le régime permanent. */
export function definirTransitoire(e, o) {
  if (!o) { e.transitoire = null; return; }
  var t = Object.assign({ duree: 600, pas: 60, Ti: 20 }, e.transitoire || {}, o);
  if (!(t.duree > 0)) throw new Error('La durée doit être plus grande que 0.');
  if (!(t.pas >= 1 && t.pas <= 1000 && Math.round(t.pas) === t.pas)) throw new Error('Le nombre de pas de temps doit être un entier de 1 à 1000.');
  if (!isFinite(t.Ti)) throw new Error('Il manque la température de départ.');
  e.transitoire = { duree: t.duree, pas: t.pas, Ti: t.Ti };
}
/** Élasticité ou plaque : modes propres (o : { nb }) au lieu du calcul sous les charges ; null pour y revenir. */
export function definirModesEf(e, o) {
  if (!o) { e.modes = null; return; }
  if (familleEf(e.type) === 'th') throw new Error('Les modes propres ne concernent pas la thermique.');
  var nb = o.nb === undefined ? (e.modes ? e.modes.nb : 6) : o.nb;
  if (!(nb >= 1 && nb <= 20 && Math.round(nb) === nb)) throw new Error('Le nombre de modes doit être un entier de 1 à 20.');
  e.modes = { nb: nb };
}
export function garderReferenceEf(e, r) { e.reference = r ? { titre: String(r.titre || 'pièce A'), vm: +r.vm, dep: +r.dep, masse: +r.masse, sigmaE: r.sigmaE > 0 ? +r.sigmaE : null } : null; }

/* ---------------- calcul ---------------- */
export function manqueEf(e) {
  if (!e.contours.length || (e.contours[0].pts && !e.contours[0].pts.length)) return 'Choisis une forme.';
  var m = verifierPiece(e), fa = familleEf(e.type);
  if (m) return m;
  if (fa === 'th') {
    if (!e.blocages.length && !e.charges.some(function (c) { return c.type === 'convection' || c.type === 'rayonnement'; }) && !e.transitoire) return 'Impose une température, ou pose une convection ou un rayonnement sur un côté.';
    if (!(e.thermo.lambda > 0)) return 'Donne la conductivité λ du matériau.';
    var trous = e.charges.filter(function (c) { return c.type === 'cavite'; }).map(function (c) { return c.sur.split('-')[0]; }).filter(function (k, i, l) { return l.indexOf(k) === i; });
    if (trous.length && e.type !== 'TH') return 'Le rayonnement dans un trou ne va qu\'avec une pièce plane : enlève-le ou change le type.';
    for (var it = 0; it < trous.length; it++) if (cotesTrou(e, trous[it]).some(function (c) { return !e.charges.some(function (q) { return q.type === 'cavite' && q.sur === c; }); })) return 'Le rayonnement dans le trou doit couvrir tous ses côtés : pose-le à nouveau sur le trou.';
    if (e.transitoire && !(e.thermo.rho > 0 && e.thermo.cp > 0)) return 'Régime transitoire : donne la masse volumique et la capacité thermique du matériau.';
    for (var iz = 0; iz < e.zones.length; iz++) {
      var mz = verifierZone(e, e.zones[iz]);
      if (mz) return 'Zone ' + (iz + 1) + ' : ' + mz.charAt(0).toLowerCase() + mz.slice(1);
      if (e.transitoire && !(e.zones[iz].thermo.rho > 0 && e.zones[iz].thermo.cp > 0)) return 'Régime transitoire : donne la masse volumique et la capacité thermique de la zone ' + (iz + 1) + '.';
    }
    return '';
  }
  if (fa === 'ela' && e.zones.length) {
    if (e.points.length) return 'Les points intérieurs ne vont pas encore avec les zones d\'un autre matériau : retire les points ou les zones.';
    for (var jz = 0; jz < e.zones.length; jz++) {
      var mj = verifierZone(e, e.zones[jz]);
      if (mj) return 'Zone ' + (jz + 1) + ' : ' + mj.charAt(0).toLowerCase() + mj.slice(1);
      if (e.modes && !(e.zones[jz].materiau.rho > 0)) return 'Donne la masse volumique ρ de la zone ' + (jz + 1) + ' : elle fixe les fréquences.';
      if ((e.dT || e.charges.some(function (c) { return c.type === 'temperature'; })) && !(e.zones[jz].materiau.alpha > 0) && !(e.materiau.alpha > 0)) return 'Donne la dilatation α des matériaux.';
    }
  }
  if (e.modes) return e.materiau.rho > 0 ? '' : 'Donne la masse volumique ρ du matériau : elle fixe les fréquences.';
  if (fa === 'pla') { if (!e.blocages.length) return 'Pose un appui sur un côté ou un point.'; if (!e.charges.length && !e.q && !e.poids) return 'Pose une charge.'; return ''; }
  if (!e.blocages.length) return 'Pose une liaison sur un côté ou un point.';
  if (!e.charges.length && !e.poids && !e.rotation && !e.dT && !e.blocages.some(function (b) { return b.v; })) return 'Pose une charge ou un déplacement imposé.';
  if ((e.dT || e.charges.some(function (c) { return c.type === 'temperature'; })) && !(e.materiau.alpha > 0)) return 'Donne la dilatation α du matériau.';
  return '';
}
/** Points où la contrainte théorique est infinie : force ou appui ponctuel, angle rentrant vif, bout d'un encastrement. */
export function singularites(e) {
  var l = anglesVifs(e).map(function (p) { return { x: p.x, y: p.y, nom: 'angle rentrant vif' }; });
  e.charges.forEach(function (c) { if (c.type === 'force' || c.type === 'forceZ' || c.type === 'source') { var s = supportEf(e, c.sur); if (s) l.push({ x: s.x, y: s.y, nom: c.type === 'source' ? 'source ponctuelle' : 'force ponctuelle' }); } });
  e.blocages.forEach(function (b) {
    var s = supportEf(e, b.sur);
    if (!s) return;
    if (s.genre === 'point') l.push({ x: s.x, y: s.y, nom: 'appui ponctuel' });
    else if (familleEf(e.type) === 'th') return;
    else if ((b.d === 'xy' || b.d === 'enc') && s.cle[s.cle.length - 1] !== 'c') { var a = s.aretes[0], z = s.aretes[s.aretes.length - 1]; [pointArete(a, 0), pointArete(z, 1)].forEach(function (p) { l.push({ x: p.x, y: p.y, nom: 'bout d\'encastrement' }); }); }
  });
  if (familleEf(e.type) === 'ela') sortiesZones(e).forEach(function (p) { l.push({ x: p.x, y: p.y, nom: 'bout du collage de deux matériaux' }); });
  return l;
}
function surCote(m, cle) { var s = new Set(); m.bord.forEach(function (b) { if (b.cle === cle) { s.add(b.a); s.add(b.m); s.add(b.b); } }); return Array.from(s); }
function plusPres(m, x, y) { var k = 0, d = Infinity; m.noeuds.forEach(function (p, i) { var q = Math.hypot(p.x - x, p.y - y); if (q < d) { d = q; k = i; } }); return k; }
/** Données du calcul sur un maillage. */
function donnees(e, m) {
  var M = e.materiau, n = m.noeuds.length, p = { type: e.type, maillage: m, E: M.E, nu: M.nu, t: e.epaisseur, rho: M.rho, alpha: (M.alpha || 0) * 1e-6, g: e.poids ? [0, -G_EF] : null, omega: e.type === 'AXI' ? 2 * Math.PI * (e.rotation || 0) / 60 : 0, blocages: [], F: new Float64Array(2 * n) }, imposees = [];
  e.blocages.forEach(function (b) {
    var s = supportEf(e, b.sur), l = s.genre === 'cote' ? surCote(m, b.sur) : [plusPres(m, s.x, s.y)];
    l.forEach(function (i) { if (b.d !== 'y') p.blocages.push({ n: i, d: 0, v: b.v || 0, id: b.id }); if (b.d !== 'x') p.blocages.push({ n: i, d: 1, v: b.d === 'y' ? b.v || 0 : 0, id: b.id }); });
  });
  if (e.type === 'AXI') m.noeuds.forEach(function (q, i) { if (Math.abs(q.x) < 1e-9) p.blocages.push({ n: i, d: 0, v: 0, id: 'axe' }); });
  e.charges.forEach(function (c) {
    var s = supportEf(e, c.sur);
    if (c.type === 'force') { var k = plusPres(m, s.x, s.y); p.F[2 * k] += c.Fx; p.F[2 * k + 1] += c.Fy; return; }
    if (c.type === 'temperature') { surCote(m, c.sur).forEach(function (i) { imposees.push({ n: i, T: c.T }); }); return; }
    var bords = m.bord.filter(function (b) { return b.cle === c.sur; }), o = { p: c.p };
    if (c.type === 'repartie') {
      if (e.type === 'AXI') { var S = 0; bords.forEach(function (b) { var A = m.noeuds[b.a], B = m.noeuds[b.b]; S += 2 * Math.PI * (A.x + B.x) / 2 * Math.hypot(B.x - A.x, B.y - A.y); }); o = { fx: 0, fy: c.Fy / S }; } else o = { fx: c.Fx / s.L, fy: c.Fy / s.L };
    }
    bords.forEach(function (b) { forcesBord(p, b, o, p.F); });
  });
  if (imposees.length) { var T = conduction(p, imposees); p.temperatures = T; p.T = Array.from(T, function (t) { return t - e.T0; }); }
  if (e.dT) p.T = Array.from({ length: n }, function (q, i) { return (p.T ? p.T[i] : 0) + e.dT; });
  return p;
}
/** Matériau élastique de chaque triangle d'un maillage de zones (null : celui de la pièce). */
function matsZones(e, m) { return m.zone.map(function (k) { if (k < 0) return null; var q = e.zones[k].materiau || e.materiau; return { E: q.E, nu: q.nu, rho: q.rho || 0, alpha: (q.alpha || 0) * 1e-6 }; }); }
/** Masse (kg) d'une pièce élastique dont des zones sont d'un autre matériau (zones qui ne se chevauchent pas). */
function masseZonesEla(e, base) {
  var mt = base;
  e.zones.forEach(function (z) { var a = aireZone(z), v = e.type === 'AXI' ? 2 * Math.PI * a.Sx : a.A * (e.type === 'DP' ? 1 : e.epaisseur); mt += v * (((z.materiau || e.materiau).rho || 0) - (e.materiau.rho || 0)) * 1e-9; });
  return mt;
}
export const FINESSES = { rapide: ['Rapide', 250, 0.05, 0.1, 1], normale: ['Normale', 400, 0.01, 0.015, 3], fine: ['Fine', 700, 0.003, 0.006, 4] };
/** Maillage, calcul, maillage affiné là où c'est utile. Retourne { ok, message } ou { ok, m, r, p, T, reactions, extremes, hors… }. */
export function resoudrePlaque(e) {
  var q = manqueEf(e);
  if (q) return { ok: false, manque: true, message: q };
  if (familleEf(e.type) === 'th') return resoudreTh(e);
  if (familleEf(e.type) === 'pla') return resoudrePla(e);
  if (e.modes) return resoudreModesEla(e);
  var f = FINESSES[e.finesse] || FINESSES.normale, c = caracteristiques(e), sing = singularites(e), rayon = 0.35 * Math.min(2 * c.A / c.perimetre, Math.sqrt(c.A)), raffine = [], m, p, r, h0 = Math.sqrt(c.A / f[1] * 2.31);
  var zones = e.zones.length > 0, matNoeud = null;
  if (zones) { // pièce en plusieurs matériaux : maillage commun plus fin, sans raffinement (le bord des zones est une ligne du maillage)
    m = maillerZones(e, 2 * f[1], c.A);
    if (!m) return { ok: false, message: 'Le maillage n\'a pas abouti : simplifie la forme ou les zones.' };
    p = donnees(e, m); p.mats = matsZones(e, m); r = calculerElasticite(p);
    if (!r.ok) return { ok: false, message: r.message, mouvements: r.mouvements, maillage: m };
    var sep = separerMateriaux(m, r);
    m = sep.m; r = sep.r; matNoeud = sep.zoneNoeud;
    if (p.temperatures) p = Object.assign({}, p, { temperatures: sep.orig.map(function (i) { return p.temperatures[i]; }) });
  }
  for (var k = 0; !zones && k <= f[4]; k++) {
    var m2 = mailler(e, f[1], c.A, { fixes: e.points, raffine: raffine });
    if (!m2) { if (m) break; return { ok: false, message: 'Le maillage n\'a pas abouti : simplifie la forme.' }; }
    var p2 = donnees(e, m2), r2 = calculerElasticite(p2);
    if (!r2.ok) { if (m && !r2.mouvements.length) break; return { ok: false, message: r2.message, mouvements: r2.mouvements, maillage: m2 }; }
    m = m2; p = p2; r = r2;
    if (m.tri.length > 2500 || contrainteNulle(e, m, r, c)) break;
    var l = affiner(m, r, f[2], f[3]).filter(function (z) { return sing.every(function (s) { return Math.hypot(s.x - z.x, s.y - z.y) > rayon / 2; }); }).map(function (z) { return { x: z.x, y: z.y, s: Math.max(z.s, h0 / 40) }; });
    if (!l.length) break;
    raffine = raffine.concat(l);
  }
  var G = r.sig.map(grandeurs), loin = m.noeuds.map(function (n) { return sing.every(function (s) { return Math.hypot(n.x - s.x, n.y - s.y) > rayon; }); }), champs = {}, T = p.temperatures || null;
  ['vm', 'sx', 'sy', 'txy', 'sz', 's1', 's2', 'tresca'].forEach(function (g) { champs[g] = G.map(function (z) { return z[g]; }); });
  champs.u = m.noeuds.map(function (n, i) { return r.u[2 * i]; }); champs.v = m.noeuds.map(function (n, i) { return r.u[2 * i + 1]; }); champs.dep = champs.u.map(function (v, i) { return Math.hypot(v, champs.v[i]); });
  if (T) champs.T = Array.from(T);
  var ext = {}, hors = {};
  Object.keys(champs).forEach(function (g) {
    var un = function (bon) { var a = -1, b = -1; champs[g].forEach(function (v, i) { if (!bon(i)) return; if (a < 0 || v > champs[g][a]) a = i; if (b < 0 || v < champs[g][b]) b = i; }); return a < 0 ? null : { max: champs[g][a], min: champs[g][b], imax: a, imin: b }; };
    ext[g] = un(function () { return true; }); hors[g] = (sing.length && un(function (i) { return loin[i]; })) || ext[g];
  });
  // actions de liaison, par liaison
  var par = {};
  r.reactions.forEach(function (z) { var b = p.blocages.find(function (w) { return w.n === z.n && w.d === z.d; }), o = (par[b.id] = par[b.id] || [0, 0]); o[z.d] += z.R; });
  var F = [0, 0], S = [0, 0];
  for (var i = 0; 2 * i < r.F.length; i++) { F[0] += r.F[2 * i]; F[1] += r.F[2 * i + 1]; }
  r.reactions.forEach(function (z) { if (e.type !== 'AXI' || z.d === 1) S[z.d] += z.R; });
  var vol = e.type === 'AXI' ? 2 * Math.PI * c.A * c.x : c.A * (e.type === 'DP' ? 1 : e.epaisseur);
  return { ok: true, m: m, r: r, p: p, T: T, champs: champs, ext: ext, hors: hors, sing: sing, rayon: rayon, reactions: e.blocages.map(function (b) { return { id: b.id, sur: b.sur, Rx: (par[b.id] || [0, 0])[0], Ry: (par[b.id] || [0, 0])[1] }; }), somme: { Fx: F[0], Fy: F[1], Rx: S[0], Ry: S[1] }, masse: masseZonesEla(e, vol * e.materiau.rho * 1e-9), matNoeud: matNoeud, c: c, precision: zones ? null : r.erreur, nulle: contrainteNulle(e, m, r, c) };
}
/** Plus grande et plus petite valeur de chaque champ, partout (ext) et loin des points singuliers (hors). */
function extremes(champs, loin, partout) {
  var ext = {}, hors = {};
  Object.keys(champs).forEach(function (g) {
    var un = function (bon) { var a = -1, b = -1; champs[g].forEach(function (v, i) { if (!bon(i)) return; if (a < 0 || v > champs[g][a]) a = i; if (b < 0 || v < champs[g][b]) b = i; }); return a < 0 ? null : { max: champs[g][a], min: champs[g][b], imax: a, imin: b }; };
    ext[g] = un(function () { return true; }); hors[g] = (partout.indexOf(g) < 0 && un(function (i) { return loin[i]; })) || ext[g];
  });
  return { ext: ext, hors: hors };
}
function loinDe(m, sing, rayon) { return m.noeuds.map(function (n) { return sing.every(function (s) { return Math.hypot(n.x - s.x, n.y - s.y) > rayon; }); }); }
function noeudsDe(e, m, cle) { var s = supportEf(e, cle); return s.genre === 'cote' ? surCote(m, cle) : [plusPres(m, s.x, s.y)]; }
/** Thermique : maillage (sans affinage automatique), températures, flux, chaleur reçue par chaque côté. */
function resoudreTh(e) {
  var f = FINESSES[e.finesse] || FINESSES.normale, c = caracteristiques(e), sing = singularites(e), rayon = 0.35 * Math.min(2 * c.A / c.perimetre, Math.sqrt(c.A));
  var zones = e.zones.length > 0, m = zones ? maillerZones(e, 2 * f[1], c.A) : mailler(e, 2 * f[1], c.A, { fixes: e.points, raffine: sing.map(function (s) { return { x: s.x, y: s.y, coef: 4 }; }) });
  if (!m) return { ok: false, message: 'Le maillage n\'a pas abouti : simplifie la forme.' };
  var T = e.thermo, p = { type: e.type, maillage: m, lambda: T.lambda, t: e.epaisseur, rhoc: (T.rho || 0) * (T.cp || 0), Q: e.Q || 0, imposees: [], bords: [], sources: [], transitoire: e.transitoire ? { duree: e.transitoire.duree, pas: e.transitoire.pas, Ti: e.transitoire.Ti } : null };
  if (zones) { var pz = proprietesZones(e, m); p.lambdas = pz.lambdas; p.rhocs = pz.rhocs; }
  e.blocages.forEach(function (b) { noeudsDe(e, m, b.sur).forEach(function (i) { p.imposees.push({ n: i, T: b.v || 0 }); }); });
  e.charges.forEach(function (q) {
    if (q.type === 'source') { p.sources.push({ n: noeudsDe(e, m, q.sur)[0], P: q.P }); return; }
    m.bord.forEach(function (b) { if (b.cle === q.sur) p.bords.push(q.type === 'cavite' ? { b: b, eps: q.eps, cavite: true, enceinte: +q.sur.split('-')[0], ha: haLame(q.d) } : q.type === 'rayonnement' ? { b: b, eps: q.eps, Tinf: q.Tinf } : { b: b, h: q.type === 'convection' ? q.h : 0, Tf: q.type === 'convection' ? q.Tf : 0, q: q.type === 'flux' ? q.q : 0 }); });
  });
  var r = calculerThermique(p);
  if (!r.ok) return { ok: false, message: r.message, mouvements: [] };
  // chaleur reçue par chaque côté (W) et par m² de côté
  var par = {}, parAir = {}, vu = new Set(), N = m.noeuds;
  r.entrees.forEach(function (z) { par[z.b.cle] = (par[z.b.cle] || 0) + z.W; if (z.air) parAir[z.b.cle] = (parAir[z.b.cle] || 0) + z.W; });
  if (r.recu) e.blocages.forEach(function (b) { var W = 0; noeudsDe(e, m, b.sur).forEach(function (i) { if (!vu.has(i)) { vu.add(i); W += r.recu[i]; } }); par[b.sur] = (par[b.sur] || 0) + W; });
  var aire = function (cle) { var S = 0; m.bord.forEach(function (b) { if (b.cle !== cle) return; var A = N[b.a], B = N[b.b], l = Math.hypot(B.x - A.x, B.y - A.y) * 1e-3; S += l * (e.type === 'THA' ? 2 * Math.PI * (A.x + B.x) / 2 * 1e-3 : e.epaisseur * 1e-3); }); return S; };
  var entrees = Object.keys(par).map(function (k) { var s = supportEf(e, k); return { sur: k, W: par[k], S: s && s.genre === 'cote' ? aire(k) : 0, cavite: e.charges.some(function (q) { return q.type === 'cavite' && q.sur === k; }), Wair: parAir[k] || 0 }; });
  var R0 = { ok: true, famille: 'th', m: m, p: p, r: r, sing: sing, rayon: rayon, c: c, entrees: entrees, source: r.source, instants: r.histoire.map(function (h) { return h.t; }), instant: r.histoire.length - 1, nulle: false, precision: null };
  instantEf(R0, R0.instant);
  var vol = e.type === 'THA' ? 2 * Math.PI * c.A * c.x : c.A * e.epaisseur;
  R0.masse = vol * (T.rho || 0) * 1e-9;
  // zones : leur matériau remplace celui de la pièce (zones qui ne se chevauchent pas)
  e.zones.forEach(function (z) { var a = aireZone(z), v = e.type === 'THA' ? 2 * Math.PI * a.Sx : a.A * e.epaisseur; R0.masse += v * ((z.thermo.rho || 0) - (T.rho || 0)) * 1e-9; });
  return R0;
}
/** Thermique transitoire : résultats à l'instant numéro k. */
export function instantEf(R0, k) {
  var h = R0.r.histoire[Math.max(0, Math.min(R0.r.histoire.length - 1, k))], fl = flux(R0.p, R0.m, h.T), champs = { T: Array.from(h.T), q: Array.from(fl.qx, function (v, i) { return Math.hypot(v, fl.qy[i]); }), qx: Array.from(fl.qx), qy: Array.from(fl.qy) }, x = extremes(champs, loinDe(R0.m, R0.sing, R0.rayon), ['T']);
  R0.instant = R0.r.histoire.indexOf(h); R0.temps = h.t; R0.champs = champs; R0.ext = x.ext; R0.hors = x.hors; R0.T = h.T;
  return R0;
}
/** Plaque : modes propres (fréquences et formes). */
function resoudreModesPla(e, m, c) {
  var M = e.materiau, p = { maillage: m, E: M.E, nu: M.nu, t: e.epaisseur, rho: M.rho, blocages: [] };
  e.blocages.forEach(function (b) { var s = supportEf(e, b.sur), ds = b.d === 'w' ? [0] : (b.d === 'enc' ? [0, 1, 2] : [axeCote(s) === 'x' ? 1 : 2]); noeudsDe(e, m, b.sur).forEach(function (i) { ds.forEach(function (d) { p.blocages.push({ n: i, d: d }); }); }); });
  var r = modesPlaque(p, e.modes.nb);
  if (!r.ok) return { ok: false, message: r.message };
  var R0 = { ok: true, famille: 'pla', modal: true, m: m, p: p, modesP: r.modes, sing: [], rayon: 0, c: c, reactions: [], somme: { Fz: 0, Rz: 0 }, masse: c.A * e.epaisseur * (M.rho || 0) * 1e-9, D: rigiditeD(M, e.epaisseur), nulle: false, precision: null };
  var k = r.modes.findIndex(function (q) { return !q.rigide; });
  return modeEf(R0, k < 0 ? 0 : k);
}
function rigiditeD(M, t) { return M.E * t * t * t / (12 * (1 - M.nu * M.nu)); }
/** Élasticité : modes propres (fréquences et formes), sans affinage du maillage ; les charges ne comptent pas. */
function resoudreModesEla(e) {
  var f = FINESSES[e.finesse] || FINESSES.normale, c = caracteristiques(e), M = e.materiau, m = e.zones.length ? maillerZones(e, f[1], c.A) : mailler(e, f[1], c.A, { fixes: e.points });
  if (!m) return { ok: false, message: 'Le maillage n\'a pas abouti : simplifie la forme.' };
  var p = { type: e.type, maillage: m, E: M.E, nu: M.nu, t: e.epaisseur, rho: M.rho, blocages: [] };
  if (e.zones.length) p.mats = matsZones(e, m);
  e.blocages.forEach(function (b) { noeudsDe(e, m, b.sur).forEach(function (i) { if (b.d !== 'y') p.blocages.push({ n: i, d: 0 }); if (b.d !== 'x') p.blocages.push({ n: i, d: 1 }); }); });
  if (e.type === 'AXI') m.noeuds.forEach(function (q, i) { if (Math.abs(q.x) < 1e-9) p.blocages.push({ n: i, d: 0 }); });
  var r = modesElasticite(p, e.modes.nb);
  if (!r.ok) return { ok: false, message: r.message, mouvements: [] };
  var vol = e.type === 'AXI' ? 2 * Math.PI * c.A * c.x : c.A * (e.type === 'DP' ? 1 : e.epaisseur);
  var R0 = { ok: true, famille: 'ela', modal: true, m: m, p: p, modesP: r.modes, sing: [], rayon: 0, c: c, reactions: [], somme: { Fx: 0, Fy: 0, Rx: 0, Ry: 0 }, masse: masseZonesEla(e, vol * (M.rho || 0) * 1e-9), nulle: false, precision: null, T: null };
  var k = r.modes.findIndex(function (q) { return !q.rigide; });
  return modeEf(R0, k < 0 ? 0 : k);
}
/** Modes propres : forme du mode numéro k (plaque : flèche relative ; élasticité : déplacement relatif ; le plus grand vaut 1). */
export function modeEf(R0, k) {
  var q = R0.modesP[Math.max(0, Math.min(R0.modesP.length - 1, k))], champs = q.u ? { dep: [], u: [], v: [] } : { w: Array.from(q.w) };
  if (q.u) R0.m.noeuds.forEach(function (z, i) { var u = q.u[2 * i], v = q.u[2 * i + 1]; champs.u.push(u); champs.v.push(v); champs.dep.push(Math.hypot(u, v)); });
  var x = extremes(champs, R0.m.noeuds.map(function () { return true; }), Object.keys(champs));
  R0.mode = R0.modesP.indexOf(q); R0.champs = champs; R0.ext = x.ext; R0.hors = x.hors;
  return R0;
}
/** Plaque en flexion : maillage resserré sous les forces ponctuelles, flèche, moments, réactions. */
function resoudrePla(e) {
  var f = FINESSES[e.finesse] || FINESSES.normale, c = caracteristiques(e), sing = e.modes ? [] : singularites(e), rayon = 0.35 * Math.min(2 * c.A / c.perimetre, Math.sqrt(c.A)), M = e.materiau;
  var m = mailler(e, f[1], c.A, { fixes: e.points, raffine: sing.filter(function (s) { return s.nom !== 'angle rentrant vif'; }).map(function (s) { return { x: s.x, y: s.y, coef: 4 }; }) });
  if (!m) return { ok: false, message: 'Le maillage n\'a pas abouti : simplifie la forme.' };
  if (e.modes) return resoudreModesPla(e, m, c);
  var n = m.noeuds.length, p = { maillage: m, E: M.E, nu: M.nu, t: e.epaisseur, q: (e.q || 0) * 1e-3 - (e.poids ? (M.rho || 0) * G_EF * e.epaisseur * 1e-9 : 0), F: new Float64Array(3 * n), blocages: [] };
  e.blocages.forEach(function (b) {
    var s = supportEf(e, b.sur), ds = b.d === 'w' ? [0] : (b.d === 'enc' ? [0, 1, 2] : [axeCote(s) === 'x' ? 1 : 2]);
    noeudsDe(e, m, b.sur).forEach(function (i) { ds.forEach(function (d) { p.blocages.push({ n: i, d: d, id: b.id }); }); });
  });
  e.charges.forEach(function (q) {
    if (q.type === 'forceZ') { p.F[3 * noeudsDe(e, m, q.sur)[0]] += q.Fz; return; }
    var s = supportEf(e, q.sur), fl = q.Fz / s.L;
    m.bord.forEach(function (b) { if (b.cle !== q.sur) return; [[b.a, b.m], [b.m, b.b]].forEach(function (z) { var l = Math.hypot(m.noeuds[z[1]].x - m.noeuds[z[0]].x, m.noeuds[z[1]].y - m.noeuds[z[0]].y); p.F[3 * z[0]] += fl * l / 2; p.F[3 * z[1]] += fl * l / 2; }); });
  });
  var r = calculerFlexion(p);
  if (!r.ok) return { ok: false, message: r.message, mouvements: [] };
  var pr = r.M.map(momentsPrincipaux), champs = { w: Array.from(r.w), s: pr.map(function (z) { return 6 * Math.max(Math.abs(z.M1), Math.abs(z.M2)) / (e.epaisseur * e.epaisseur); }), Mxx: r.M.map(function (z) { return z[0]; }), Myy: r.M.map(function (z) { return z[1]; }), Mxy: r.M.map(function (z) { return z[2]; }), M1: pr.map(function (z) { return z.M1; }), M2: pr.map(function (z) { return z.M2; }) };
  var x = extremes(champs, loinDe(m, sing, rayon), ['w']), par = {}, Fz = 0, Rz = 0;
  // un nœud commun à deux appuis (coin) : sa réaction est partagée entre eux
  var qui = {};
  p.blocages.forEach(function (q) { if (q.d === 0) (qui[q.n] = qui[q.n] || []).push(q.id); });
  r.reactions.forEach(function (z) { if (z.d !== 0) return; qui[z.n].forEach(function (id) { par[id] = (par[id] || 0) + z.R / qui[z.n].length; }); Rz += z.R; });
  for (var i = 0; i < n; i++) Fz += r.F[3 * i];
  return { ok: true, famille: 'pla', m: m, p: p, r: r, champs: champs, ext: x.ext, hors: x.hors, sing: sing, rayon: rayon, c: c, reactions: e.blocages.map(function (b) { return { id: b.id, sur: b.sur, Rz: par[b.id] || 0 }; }), somme: { Fz: Fz, Rz: Rz }, masse: c.A * e.epaisseur * (M.rho || 0) * 1e-9, D: r.D, nulle: false, precision: null };
}
/** Pièce libre de se déformer (dilatation) : les contraintes ne sont que des arrondis de calcul. */
function contrainteNulle(e, m, r, c) { var d = 0, s = 0; r.u.forEach(function (v) { d = Math.max(d, Math.abs(v)); }); r.sig.forEach(function (q) { s = Math.max(s, Math.abs(q[0]), Math.abs(q[1]), Math.abs(q[2]), Math.abs(q[3])); }); return s < 1e-6 * e.materiau.E * d / Math.sqrt(c.A); }
/** Grandeurs affichables. En révolution, x devient r (rayon) et la direction perpendiculaire θ. */
export function grandeursEf(e, T) {
  if (familleEf(e.type) === 'th') { var r = e.type === 'THA'; return { T: ['Température', '°C'], q: ['Densité de flux', 'W/m²'], qx: [r ? 'Flux radial φr' : 'Flux horizontal φx', 'W/m²'], qy: ['Flux vertical φy', 'W/m²'] }; }
  if (familleEf(e.type) === 'pla' && e.modes) return { w: ['Forme du mode (flèche relative)', ''] };
  if (e.modes) return { dep: ['Forme du mode (déplacement relatif)', ''], u: [e.type === 'AXI' ? 'Déplacement radial relatif u' : 'Déplacement horizontal relatif u', ''], v: ['Déplacement vertical relatif v', ''] };
  if (familleEf(e.type) === 'pla') return { w: ['Flèche w', 'mm'], s: ['Contrainte en surface σ', 'MPa'], Mxx: ['Moment Mxx', 'N·mm/mm'], Myy: ['Moment Myy', 'N·mm/mm'], Mxy: ['Moment de torsion Mxy', 'N·mm/mm'], M1: ['Moment principal M1', 'N·mm/mm'], M2: ['Moment principal M2', 'N·mm/mm'] };
  var a = e.type === 'AXI', l = { vm: ['Von Mises', 'MPa'], s1: ['Contrainte principale σ1', 'MPa'], s2: ['Contrainte principale σ2', 'MPa'], sx: [a ? 'σrr (radiale)' : 'σxx (horizontale)', 'MPa'], sy: [a ? 'σzz (verticale)' : 'σyy (verticale)', 'MPa'], txy: [a ? 'τrz (cisaillement)' : 'τxy (cisaillement)', 'MPa'] };
  if (e.type !== 'CP') l.sz = [a ? 'σθθ (tour)' : 'σzz (dans la longueur)', 'MPa'];
  l.dep = ['Déplacement', 'mm']; l.u = [a ? 'Déplacement radial u' : 'Déplacement horizontal u', 'mm']; l.v = ['Déplacement vertical v', 'mm'];
  if (T) l.T = ['Température', '°C'];
  return l;
}
/** Grandeur en un point, null hors de la pièce. */
export function valeursPiece(R0, x, y) {
  if (R0.famille) { var z = localiser(R0.m, x, y); if (!z) return null; var t = R0.m.tri[z.k], v = {}; Object.keys(R0.champs).forEach(function (k) { var s = 0; for (var i = 0; i < 6; i++) s += z.N[i] * R0.champs[k][t[i]]; v[k] = s; }); return v; }
  var o = valeurEn(R0.m, R0.r, x, y, R0.T); if (!o) return null; var g = grandeurs(o.s); g.u = o.u; g.v = o.v; g.dep = Math.hypot(o.u, o.v); if (R0.T) g.T = o.T; return g; }
/** Valeurs le long d'un segment : [{ d, x, y, g }] (g null hors de la pièce). */
export function coupeEf(R0, a, b, n) { var l = [], L = Math.hypot(b.x - a.x, b.y - a.y); for (var i = 0; i <= n; i++) { var t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t; l.push({ d: t * L, x: x, y: y, g: valeursPiece(R0, x, y) || valeursPiece(R0, x + (0.5 - t) * 1e-5 * (b.x - a.x), y + (0.5 - t) * 1e-5 * (b.y - a.y)) }); } return l; }

/** Cercle de Mohr d'un état de contraintes (grandeurs d'un point) : centre, rayon, contraintes principales,
 *  angle de σ1 avec l'axe x (degrés, de −90 à 90), cisaillement maximal dans le plan et dans l'espace. */
export function mohrEf(g) {
  var c = (g.sx + g.sy) / 2, R = Math.hypot((g.sx - g.sy) / 2, g.txy), l = [c + R, c - R, g.sz].sort(function (a, b) { return b - a; });
  return { c: c, R: R, s1: c + R, s2: c - R, s3: g.sz, theta: g.angle * 180 / Math.PI, tPlan: R, tMax: (l[0] - l[2]) / 2, extremes: l };
}
/** Contrainte nominale proposée : la plus grande pression posée, ou la part de la force répartie perpendiculaire au côté, divisée par la section du côté (plaque mince).
 *  Une force le long du côté (cisaillement, flexion) ne donne rien : la contrainte nominale se calcule alors à la main. */
export function snomAuto(e) {
  var l = e.charges.map(function (c) { if (c.type === 'pression') return Math.abs(c.p); if (c.type === 'repartie' && e.type === 'CP') { var s = supportEf(e, c.sur); if (!s || s.aretes.length !== 1 || s.aretes[0].t !== 'l') return 0; var a = s.aretes[0], dx = a.b.x - a.a.x, dy = a.b.y - a.a.y, L = Math.hypot(dx, dy); return Math.abs(((c.Fx || 0) * dy - (c.Fy || 0) * dx) / L) / (s.L * e.epaisseur); } return 0; });
  var m = Math.max.apply(null, l.concat([0]));
  return m > 0 ? m : null;
}
/** Coefficient de concentration de contraintes : Kt = plus grande contrainte principale (en valeur absolue, hors points singuliers) / contrainte nominale. */
export function ktEf(e, R0) {
  if (!R0 || !R0.ok || R0.nulle || R0.famille) return null;
  var snom = e.snom || snomAuto(e), a = R0.hors.s1, b = R0.hors.s2, t = Math.abs(a.max) >= Math.abs(b.min), smax = t ? a.max : b.min, i = t ? a.imax : b.imin;
  if (!snom) return { kt: null, smax: smax, i: i, snom: null, auto: !e.snom };
  return { kt: Math.abs(smax) / snom, smax: smax, i: i, snom: snom, auto: !e.snom };
}
/** Directions principales sur une grille de pas « pas » (mm) : [{ x, y, s1, s2, angle (rad) }]. */
export function directionsEf(R0, pas, cadre) {
  var l = [];
  for (var x = cadre.x0 + pas / 2; x < cadre.x1; x += pas) for (var y = cadre.y0 + pas / 2; y < cadre.y1; y += pas) { var g = valeursPiece(R0, x, y); if (g) l.push({ x: x, y: y, s1: g.s1, s2: g.s2, angle: g.angle }); }
  return l;
}
export function texteMohr(e, g) {
  var m = mohrEf(g), f = function (v) { return frCourt(Math.abs(v) < 1e-9 * (Math.abs(m.c) + m.R + 1e-12) ? 0 : v, 4); }, x = e.type === 'AXI' ? 'r' : 'x';
  return 'Cercle de Mohr : centre ' + f(m.c) + ' MPa, rayon ' + f(m.R) + ' MPa. σ1 = ' + f(m.s1) + ' MPa, à ' + frCourt(m.theta, 3) + ' ° de l\'axe ' + x + ' ; σ2 = ' + f(m.s2) + ' MPa, perpendiculaire. Cisaillement maximal dans le plan : ' + f(m.tPlan) + ' MPa' + (e.type === 'CP' ? '.' : ' ; avec la troisième direction (' + f(m.s3) + ' MPa) : ' + f(m.tMax) + ' MPa.');
}

/* ---------------- textes ---------------- */
function mmE(v) { return fr(+v.toPrecision(6)); }
export function texteCharge(e, c) {
  var ou = nomSupport(e, c.sur);
  if (c.type === 'pression') return 'Pression ' + fr(c.p) + ' MPa, ' + ou;
  if (c.type === 'temperature') return 'Température ' + fr(c.T) + ' °C, ' + ou;
  if (c.type === 'convection') return 'Convection h = ' + fr(c.h) + ' W/(m²·K), air à ' + fr(c.Tf) + ' °C, ' + ou;
  if (c.type === 'flux') return 'Flux ' + fr(c.q) + ' W/m², ' + ou;
  if (c.type === 'cavite') return 'Rayonnement dans le ' + nomTrou(e, c.sur) + ', parois d\'émissivité ε = ' + fr(c.eps) + (c.d > 0 ? ', lame d\'air de ' + fr(c.d) + ' mm (h_a = ' + frCourt(haLame(c.d), 3) + ' W/(m²·K))' : ', air ignoré');
  if (c.type === 'rayonnement') return 'Rayonnement ε = ' + fr(c.eps) + ', milieu à ' + fr(c.Tinf) + ' °C, ' + ou;
  if (c.type === 'source') return 'Source ' + fr(c.P) + ' W, ' + ou;
  if (c.type === 'forceZ' || c.type === 'ligneZ') return (c.type === 'forceZ' ? 'Force ' : 'Force répartie ') + 'Fz = ' + fr(c.Fz) + ' N, ' + ou;
  return (c.type === 'force' ? 'Force ' : 'Force répartie ') + [c.Fx ? 'Fx = ' + fr(c.Fx) + ' N' : '', c.Fy ? 'Fy = ' + fr(c.Fy) + ' N' : ''].filter(Boolean).join(', ') + ', ' + ou;
}
/** « trou N » pour le côté sur d'un trou. */
function nomTrou(e, sur) { var k = +String(sur).split('-')[0]; return 'trou ' + e.contours.slice(0, k + 1).filter(function (c) { return c.trou; }).length; }
/** Charges à montrer : celles d'un même trou (rayonnement dans le trou) ne comptent qu'une fois. */
export function chargesVues(e) { var vu = {}; return e.charges.filter(function (c) { if (c.type !== 'cavite') return true; var k = c.sur.split('-')[0]; if (vu[k]) return false; vu[k] = true; return true; }); }
export function texteBlocage(e, b) { if (b.d === 'T') return nomSupport(e, b.sur) + ' : température imposée ' + fr(b.v || 0) + ' °C'; return nomSupport(e, b.sur) + ' : ' + BLOCAGES_EF[b.d][1] + (b.v ? ', déplacement imposé ' + fr(b.v) + ' mm' : ''); }
export function decrirePlaque(e) {
  if (!e.contours.length || (e.contours[0].pts && !e.contours[0].pts.length)) return ['Aucune pièce dessinée.'];
  var fa = familleEf(e.type), th = e.thermo, t = [TYPES_EF[e.type].nom + (e.type === 'CP' || e.type === 'TH' || e.type === 'PLA' ? ', épaisseur ' + fr(e.epaisseur) + ' mm' : '') + '. Matériau : ' + (fa === 'th' ? th.nom + ', λ = ' + fr(th.lambda) + ' W/(m·K)' + (e.transitoire ? ', ρ = ' + fr(th.rho) + ' kg/m³, Cp = ' + fr(th.cp) + ' J/(kg·K)' : '') : e.materiau.nom + ', E = ' + fr(e.materiau.E) + ' MPa, ν = ' + fr(e.materiau.nu)) + '.'];
  if (e.forme) t.push(FORMES_EF[e.forme.cle].nom + ' : ' + FORMES_EF[e.forme.cle].params.map(function (q) { return q[1].replace(/ [a-zA-Z]\w?$/, '').toLowerCase() + ' ' + mmE(e.forme.params[q[0]]) + ' mm'; }).join(', ') + '.');
  else e.contours.forEach(function (c, k) { var nom = c.trou ? 'Trou ' + e.contours.slice(0, k + 1).filter(function (q) { return q.trou; }).length : 'Contour'; t.push(c.type === 'cercle' ? nom + ' : cercle de rayon ' + mmE(c.r) + ' mm, centre en (' + mmE(c.x) + ' ; ' + mmE(c.y) + ').' : nom + ' : ' + c.pts.length + ' points, ' + c.pts.map(function (p, i) { return (i + 1) + ' (' + mmE(p.x) + ' ; ' + mmE(p.y) + (p.r ? ', rayon ' + mmE(p.r) : '') + ')'; }).join(', ') + '.'); });
  if (fa !== 'pla' && e.zones.length) t.push('Autres matériaux : ' + e.zones.map(function (z) { return texteZone(e, z); }).join(' ; ') + '.');
  if (e.points.length) t.push('Points intérieurs : ' + e.points.map(function (p) { return nomSupport(e, 'i-' + p.id).slice(-1) + ' (' + mmE(p.x) + ' ; ' + mmE(p.y) + ')'; }).join(', ') + '.');
  var nl = { ela: ['Liaisons', 'Aucune liaison.'], th: ['Températures imposées', 'Aucune température imposée.'], pla: ['Appuis', 'Aucun appui.'] }[fa];
  t.push(e.blocages.length ? nl[0] + ' : ' + e.blocages.map(function (b) { return texteBlocage(e, b); }).join(' ; ') + '.' : nl[1]);
  var ch = chargesVues(e).map(function (c) { return texteCharge(e, c); });
  if (fa === 'th' && e.Q) ch.push('source dans la matière ' + fr(e.Q) + ' W/m³');
  if (fa === 'pla' && e.q && !e.modes) ch.push('charge sur toute la plaque ' + fr(e.q) + ' kN/m²');
  if (fa === 'th') ch.push(e.transitoire ? 'régime transitoire : ' + fr(e.transitoire.duree) + ' s en ' + fr(e.transitoire.pas) + ' pas, départ à ' + fr(e.transitoire.Ti) + ' °C' : 'régime permanent');
  if (e.poids) ch.push('poids propre (g = 10 m/s²)');
  if (e.rotation) ch.push('rotation ' + fr(e.rotation) + ' tr/min');
  if (e.dT) ch.push('échauffement uniforme ' + fr(e.dT) + ' °C');
  if (e.modes) t.push('Calcul : modes propres (vibrations libres), ' + fr(e.modes.nb) + ' mode' + (e.modes.nb > 1 ? 's' : '') + ' ; les charges ne comptent pas.');
  else t.push(ch.length ? (fa === 'th' ? 'Échanges : ' : 'Charges : ') + ch.join(' ; ') + '.' : 'Aucune charge.');
  return t;
}
/** Pièce en plusieurs matériaux : von Mises maximale de chaque matériau (loin des points singuliers) et part de sa limite. */
export function partsLimite(e, R0) {
  var mats = [{ k: -1, M: e.materiau, nom: 'pièce' }].concat(e.zones.map(function (z, k) { return { k: k, M: z.materiau || e.materiau, nom: 'zone ' + (k + 1) }; })), loin = R0.m.noeuds.map(function (n) { return R0.sing.every(function (s) { return Math.hypot(n.x - s.x, n.y - s.y) > R0.rayon; }); });
  return mats.map(function (q) {
    var i0 = -1; R0.champs.vm.forEach(function (v, i) { if (R0.matNoeud[i] === q.k && (loin[i] || !R0.sing.length) && (i0 < 0 || v > R0.champs.vm[i0])) i0 = i; });
    if (i0 < 0) return null;
    var v = R0.champs.vm[i0], S = q.M.sigmaE, part = S > 0 ? Math.round(100 * v / S) : null;
    return { k: q.k, vm: v, part: part, ligne: ['Von Mises, ' + q.nom + ' (' + q.M.nom + ')', frCourt(v, 4) + ' MPa' + (part !== null ? ', ' + fr(part) + ' % de ' + fr(S) + ' MPa' : ''), 'au point ' + oui(e, R0, i0) + (part === null ? '' : part <= 100 ? ', reste élastique' : ', limite dépassée')] };
  }).filter(Boolean);
}
function oui(e, R0, i) { var n = R0.m.noeuds[i]; void e; return '(' + mmE(+n.x.toFixed(2)) + ' ; ' + mmE(+n.y.toFixed(2)) + ')'; }
/** Résultats : [nom, valeur, aide]. */
export function lignesPlaque(e, R0) {
  if (R0.famille === 'th') return lignesTh(e, R0);
  if (R0.famille === 'pla') return lignesPla(e, R0);
  if (R0.modal) return lignesModes(e, R0);
  if (R0.nulle) return [['Contraintes', 'nulles', 'la pièce se déforme librement'], ['Déplacement maximal', frCourt(R0.ext.dep.max, 4) + ' mm', 'au point ' + oui(e, R0, R0.ext.dep.imax)]].concat(R0.T ? [['Température', frCourt(R0.ext.T.min, 4) + ' à ' + frCourt(R0.ext.T.max, 4) + ' °C', '']] : [], [['Masse', frCourt(R0.masse, 4) + ' kg', ''], ['Maillage', fr(R0.m.tri.length) + ' triangles, ' + fr(R0.m.noeuds.length) + ' nœuds', 'triangles à 6 nœuds']]);
  var h = R0.hors.vm, M = e.materiau, g = grandeursEf(e, R0.T), n4 = function (v) { return frCourt(v, 4); }, l = [['Von Mises maximale', n4(h.max) + ' MPa', 'au point ' + oui(e, R0, h.imax)]];
  if (R0.matNoeud) partsLimite(e, R0).forEach(function (q) { l.push(q.ligne); });
  else if (M.sigmaE > 0) l.push(['Part de la limite (' + fr(M.sigmaE) + ' MPa)', fr(Math.round(100 * h.max / M.sigmaE)) + ' %', h.max <= M.sigmaE ? 'la matière reste élastique' : 'la limite est dépassée']);
  l.push(['Déplacement maximal', n4(R0.ext.dep.max) + ' mm', 'au point ' + oui(e, R0, R0.ext.dep.imax)]);
  ['sx', 'sy', 'txy'].concat(e.type === 'CP' ? [] : ['sz'], ['s1', 's2']).forEach(function (k) { var z = R0.hors[k]; l.push([g[k][0], n4(z.min) + ' à ' + n4(z.max) + ' MPa', 'maximum au point ' + oui(e, R0, z.imax)]); });
  if (R0.T) l.push(['Température', n4(R0.ext.T.min) + ' à ' + n4(R0.ext.T.max) + ' °C', '']);
  R0.reactions.forEach(function (q) { l.push(['Action de liaison, ' + nomSupport(e, q.sur), (e.type === 'AXI' ? '' : 'Rx = ' + n4(zero(q.Rx, R0)) + ' N ; ') + 'Ry = ' + n4(zero(q.Ry, R0)) + ' N', 'sur la pièce']); });
  l.push(['Masse', n4(R0.masse) + ' kg', e.type === 'DP' ? 'pour une tranche de 1 mm' : '']);
  l.push(['Maillage', fr(R0.m.tri.length) + ' triangles, ' + fr(R0.m.noeuds.length) + ' nœuds', 'triangles à 6 nœuds']);
  if (R0.precision !== null) l.push(['Précision estimée', frCourt(100 * R0.precision, 2) + ' %', 'en énergie (Zienkiewicz et Zhu)']);
  return l;
}
function zero(v, R0) {
  // échelle des forces : charges, réactions, et force que porteraient les contraintes de la pièce (dilatation gênée sans charge)
  var s = Math.abs(R0.somme.Fx) + Math.abs(R0.somme.Fy) + Math.max.apply(null, R0.reactions.map(function (q) { return Math.abs(q.Rx) + Math.abs(q.Ry); }).concat([0]));
  if (R0.ext && R0.ext.vm && R0.c) s = Math.max(s, R0.ext.vm.max * Math.sqrt(R0.c.A) * ((R0.p && R0.p.t) || 1));
  return Math.abs(v) < 1e-7 * s ? 0 : v;
}
function wm2(W, S) { return S > 0 ? frCourt(W / S, 4) + ' W/m²' : ''; }
/** Chaleur rayonnée d'une paroi à l'autre dans chaque trou : somme de ce que reçoivent ses côtés (W). */
function rayonTrous(e, R0) {
  var par = {};
  R0.entrees.forEach(function (z) {
    if (!z.cavite) return; var k = z.sur.split('-')[0], t = par[k] || (par[k] = { W: 0, ray: 0, air: 0 });
    t.W += Math.max(z.W, 0); t.ray += Math.max(z.W - z.Wair, 0); t.air += Math.max(z.Wair, 0);
  });
  // air : la chaleur que l'air prend aux côtés chauds, rendue aux côtés froids (rayonnement de même)
  return Object.keys(par).map(function (k) { var air = e.charges.some(function (q) { return q.type === 'cavite' && q.sur.split('-')[0] === k && q.d > 0; }); return { k: k, W: par[k].W, ray: par[k].ray, air: air ? par[k].air : 0, avecAir: air, nom: nomTrou(e, k) }; });
}
function lignesTh(e, R0) {
  var x = R0.ext, n4 = function (v) { return frCourt(Math.abs(v) < 1e-9 * (Math.abs(x.T.max) + Math.abs(x.T.min) + 1) ? 0 : v, 4); }, l = [];
  if (e.transitoire) l.push(['Instant', fr(+R0.temps.toPrecision(6)) + ' s', 'sur ' + fr(e.transitoire.duree) + ' s']);
  l.push(['Température', n4(x.T.min) + ' à ' + n4(x.T.max) + ' °C', 'minimum au point ' + oui(e, R0, x.T.imin) + ', maximum au point ' + oui(e, R0, x.T.imax)]);
  l.push(['Densité de flux maximale', n4(R0.hors.q.max) + ' W/m²', 'au point ' + oui(e, R0, R0.hors.q.imax)]);
  if (!e.transitoire) {
    var tot = 0;
    R0.entrees.forEach(function (z) { if (z.cavite) return; tot += z.W; l.push(['Chaleur reçue, ' + nomSupport(e, z.sur), n4(z.W) + ' W', z.S > 0 ? wm2(z.W, z.S) + (z.W < 0 ? ' (elle sort)' : '') : (z.W < 0 ? 'elle sort' : '')]); });
    rayonTrous(e, R0).forEach(function (z) {
      if (!z.avecAir) { l.push(['Rayonnement à travers le ' + z.nom, n4(z.W) + ' W', 'd\'une paroi du trou à l\'autre ; le trou n\'en garde rien']); return; }
      l.push(['Chaleur à travers le ' + z.nom, n4(z.W) + ' W', 'd\'une paroi du trou à l\'autre ; le trou n\'en garde rien']);
      l.push(['dont rayonnement', n4(z.ray) + ' W', frCourt(100 * z.ray / (z.ray + z.air), 3) + ' %']);
      l.push(['dont air de la lame', n4(z.air) + ' W', frCourt(100 * z.air / (z.ray + z.air), 3) + ' %, air immobile (NF EN ISO 6946)']);
    });
    if (R0.source) { tot += R0.source; l.push(['Chaleur produite dans la pièce', n4(R0.source) + ' W', '']); }
    l.push(['Bilan', n4(Math.abs(tot) < 1e-7 * (Math.abs(R0.source) + R0.entrees.reduce(function (s, z) { return s + Math.abs(z.W); }, 0)) ? 0 : tot) + ' W', 'régime permanent : ce qui entre ressort']);
  }
  l.push(['Maillage', fr(R0.m.tri.length) + ' triangles, ' + fr(R0.m.noeuds.length) + ' nœuds', 'triangles à 6 nœuds']);
  return l;
}
/** Direction où le mode bouge le plus (pièce plane ou de révolution) : comparaison de Σu² et Σv² sur les nœuds. */
export function directionMode(e, q) {
  if (!q || !q.u || q.rigide) return '';
  var sx = 0, sy = 0; for (var i = 0; i < q.u.length; i += 2) { sx += q.u[i] * q.u[i]; sy += q.u[i + 1] * q.u[i + 1]; }
  var h = e.type === 'AXI' ? 'radial' : 'horizontal', v = e.type === 'AXI' ? 'le long de l\'axe' : 'vertical';
  return sx > 4 * sy ? 'déplacement surtout ' + h : sy > 4 * sx ? 'déplacement surtout ' + v : 'déplacement dans les deux directions';
}
/** Part de la masse (%) mise en mouvement par un mode : en x et en y, ou le long de l'axe seulement en révolution. */
function texteMasseMode(e, R0, z) {
  if (z.mz !== undefined && R0.masse > 0) return 'masse effective ' + fr(Math.round(1000 * z.mz / R0.masse) / 10) + ' %';
  if (z.mx === undefined || !(R0.masse > 0)) return '';
  var p = function (v) { return fr(Math.round(1000 * v / R0.masse) / 10) + ' %'; };
  return e.type === 'AXI' ? 'masse effective le long de l\'axe ' + p(z.my) : 'masse effective ' + p(z.mx) + ' en x, ' + p(z.my) + ' en y';
}
function texteFrequence(q) { return q.rigide ? '0 Hz (corps rigide)' : frCourt(q.f, 4) + ' Hz'; }
function lignesModes(e, R0) {
  var q = R0.modesP[R0.mode], l = [['Mode affiché', 'mode ' + (R0.mode + 1) + ' sur ' + R0.modesP.length, q.rigide ? 'mouvement d\'ensemble, sans déformation' : 'ω = ' + frCourt(2 * Math.PI * q.f, 4) + ' rad/s, période ' + frCourt(1 / q.f, 4) + ' s']];
  if (q.u && !q.rigide) l[0][2] += ', ' + directionMode(e, q);
  R0.modesP.forEach(function (z, i) { l.push(['Fréquence du mode ' + (i + 1), texteFrequence(z), z.rigide ? '' : ['ω = ' + frCourt(2 * Math.PI * z.f, 4) + ' rad/s', texteMasseMode(e, R0, z)].filter(Boolean).join(' ; ')]); });
  if (R0.modesP.length && R0.modesP[0].mz !== undefined && R0.masse > 0) l.push(['Masse mise en mouvement par ces modes', fr(Math.round(1000 * R0.modesP.filter(function (z) { return !z.rigide; }).reduce(function (a, z) { return a + z.mz; }, 0) / R0.masse) / 10) + ' %', 'part de la masse de la plaque, verticalement ; on cherche d\'habitude au moins 90 % (NF EN 1998-1, 4.3.3.3.1)']);
  if (R0.modesP.length && R0.modesP[0].mx !== undefined && R0.masse > 0) {
    var dep = R0.modesP.filter(function (z) { return !z.rigide; }), sx = dep.reduce(function (a, z) { return a + z.mx; }, 0), sy = dep.reduce(function (a, z) { return a + z.my; }, 0), pc = function (v) { return fr(Math.round(1000 * v / R0.masse) / 10) + ' %'; };
    l.push(['Masse mise en mouvement par ces modes', e.type === 'AXI' ? pc(sy) + ' le long de l\'axe' : pc(sx) + ' en x, ' + pc(sy) + ' en y', 'part de la masse totale ; on cherche d\'habitude au moins 90 % (NF EN 1998-1, 4.3.3.3.1)']);
  }
  var nr = R0.modesP.filter(function (z) { return z.rigide; }).length;
  var pla = R0.famille === 'pla';
  if (nr) l.push(['Modes de corps rigide', fr(nr), (pla ? 'la plaque' : 'la pièce') + ' n\'est pas tenue : elle bouge sans se déformer']);
  if (!pla) return l.concat([['Masse', frCourt(R0.masse, 4) + ' kg', e.type === 'DP' ? 'pour une tranche de 1 mm' : 'répartie dans la matière'], ['Maillage', fr(R0.m.tri.length) + ' triangles, ' + fr(R0.m.noeuds.length) + ' nœuds', 'triangles à 6 nœuds']]);
  l.push(['Rigidité de plaque D', frCourt(R0.D * 1e-6, 4) + ' kN·m', 'D = E t³ / (12 (1 − ν²))']);
  l.push(['Masse', frCourt(R0.masse, 4) + ' kg', 'concentrée aux nœuds']);
  l.push(['Maillage', fr(4 * R0.m.tri.length) + ' triangles DKT, ' + fr(R0.m.noeuds.length) + ' nœuds', 'Kirchhoff : plaque mince']);
  return l;
}
function lignesPla(e, R0) {
  if (R0.modal) return lignesModes(e, R0);
  var x = R0.hors, M = e.materiau, n4 = function (v) { return frCourt(v, 4); }, w = Math.abs(R0.ext.w.min) >= Math.abs(R0.ext.w.max) ? R0.ext.w.imin : R0.ext.w.imax, l = [['Flèche maximale', n4(R0.champs.w[w]) + ' mm', 'au point ' + oui(e, R0, w)]];
  l.push(['Contrainte en surface maximale', n4(x.s.max) + ' MPa', 'σ = 6 M / t², au point ' + oui(e, R0, x.s.imax)]);
  if (M.sigmaE > 0) l.push(['Part de la limite (' + fr(M.sigmaE) + ' MPa)', fr(Math.round(100 * x.s.max / M.sigmaE)) + ' %', x.s.max <= M.sigmaE ? 'la matière reste élastique' : 'la limite est dépassée']);
  ['Mxx', 'Myy', 'Mxy'].forEach(function (k) { l.push([grandeursEf(e)[k][0], n4(x[k].min) + ' à ' + n4(x[k].max) + ' N·mm/mm', '']); });
  var s = Math.abs(R0.somme.Fz) + 1e-12;
  R0.reactions.forEach(function (q) { l.push(['Appui, ' + nomSupport(e, q.sur), 'Rz = ' + n4(Math.abs(q.Rz) < 1e-7 * s ? 0 : q.Rz) + ' N', 'sur la plaque']); });
  l.push(['Équilibre vertical', 'charges ' + n4(R0.somme.Fz) + ' N, appuis ' + n4(R0.somme.Rz) + ' N', '']);
  l.push(['Rigidité de plaque D', n4(R0.D * 1e-6) + ' kN·m', 'D = E t³ / (12 (1 − ν²))']);
  l.push(['Masse', n4(R0.masse) + ' kg', '']);
  l.push(['Maillage', fr(4 * R0.m.tri.length) + ' triangles DKT, ' + fr(R0.m.noeuds.length) + ' nœuds', 'Kirchhoff : plaque mince']);
  return l;
}
export function phrasePlaque(e, R0) {
  if (R0.famille === 'th') {
    var x = R0.ext, f = function (v) { return frCourt(v, 4); }, t = (e.transitoire ? 'À ' + fr(+R0.temps.toPrecision(6)) + ' s : t' : 'T') + 'empérature de ' + f(x.T.min) + ' à ' + f(x.T.max) + ' °C.', ent = R0.entrees.filter(function (z) { return z.W > 0 && !z.cavite; }).reduce(function (s, z) { return s + z.W; }, 0), tr = rayonTrous(e, R0);
    if (!e.transitoire && ent > 0) t += ' Chaleur qui traverse la pièce : ' + f(ent) + ' W' + (tr.length ? ', dont ' + f(tr.reduce(function (a, z) { return a + z.W; }, 0)) + (tr.some(function (z) { return z.avecAir; }) ? ' W à travers ' + (tr.length > 1 ? 'les trous' : 'le trou') + ' (rayonnement et air)' : ' W rayonnés à travers ' + (tr.length > 1 ? 'les trous' : 'le trou')) : '') + '.';
    return t;
  }
  if (R0.modal) {
    var mo = R0.modesP[R0.mode], nr = R0.modesP.filter(function (z) { return z.rigide; }).length, pr = R0.modesP.find(function (z) { return !z.rigide; }), qui = R0.famille === 'pla' ? 'plaque' : 'pièce';
    return 'Mode ' + (R0.mode + 1) + ' : ' + texteFrequence(mo) + '.' + (pr && pr !== mo ? ' Premier mode qui déforme la ' + qui + ' : ' + texteFrequence(pr) + '.' : '') + (nr ? ' ' + fr(nr) + ' mode' + (nr > 1 ? 's' : '') + ' de corps rigide (' + qui + ' pas tenue).' : '');
  }
  if (R0.famille === 'pla') {
    var w = Math.abs(R0.ext.w.min) >= Math.abs(R0.ext.w.max) ? R0.ext.w.imin : R0.ext.w.imax, h = R0.hors.s, t2 = 'Flèche maximale ' + frCourt(R0.champs.w[w], 4) + ' mm au point ' + oui(e, R0, w) + '. Contrainte en surface ' + frCourt(h.max, 4) + ' MPa' + (e.materiau.sigmaE > 0 ? ', ' + fr(Math.round(100 * h.max / e.materiau.sigmaE)) + ' % de la limite' : '') + '.';
    if (R0.ext.s.max > 1.02 * h.max) t2 += ' Sous une force ou un appui ponctuel, le moment grimpe sans limite : non compté.';
    return t2;
  }
  if (R0.nulle) return 'La pièce se déforme librement : contraintes nulles. Déplacement maximal ' + frCourt(R0.ext.dep.max, 4) + ' mm.';
  var h = R0.hors.vm, pl = R0.matNoeud ? partsLimite(e, R0).filter(function (q) { return q.part !== null; }).sort(function (a, b) { return b.part - a.part; })[0] : null, t = 'Von Mises maximale ' + frCourt(h.max, 4) + ' MPa au point ' + oui(e, R0, h.imax) + (pl ? ', ' + fr(pl.part) + ' % de la limite au plus (' + (pl.k < 0 ? 'pièce' : 'zone ' + (pl.k + 1)) + ')' : (e.materiau.sigmaE > 0 ? ', ' + fr(Math.round(100 * h.max / e.materiau.sigmaE)) + ' % de la limite' : '')) + '. Déplacement maximal ' + frCourt(R0.ext.dep.max, 4) + ' mm.';
  if (R0.ext.vm.max > 1.02 * h.max) { var n = R0.m.noeuds[R0.ext.vm.imax], s = R0.sing.slice().sort(function (a, b) { return Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y); })[0]; t += ' Près d\'un point singulier (' + s.nom + '), la contrainte grimpe sans limite : non comptée.'; }
  return t;
}
export function annoncerPlaque(a, b) {
  if (JSON.stringify(a.contours) !== JSON.stringify(b.contours)) return 'Pièce modifiée';
  var t = [];
  b.blocages.forEach(function (q) { var o = a.blocages.find(function (z) { return z.id === q.id; }); if (!o) t.push('Liaison posée : ' + texteBlocage(b, q)); else if (JSON.stringify(o) !== JSON.stringify(q)) t.push('Liaison modifiée : ' + texteBlocage(b, q)); });
  b.charges.forEach(function (q) { var o = a.charges.find(function (z) { return z.id === q.id; }); if (!o) t.push('Charge posée : ' + texteCharge(b, q)); else if (JSON.stringify(o) !== JSON.stringify(q)) t.push('Charge modifiée : ' + texteCharge(b, q)); });
  if (b.blocages.length < a.blocages.length) t.push('Liaison supprimée');
  if (b.charges.length < a.charges.length) t.push('Charge supprimée');
  if (a.materiau.nom !== b.materiau.nom || a.epaisseur !== b.epaisseur || a.type !== b.type || a.thermo.nom !== b.thermo.nom || JSON.stringify(a.zones) !== JSON.stringify(b.zones) || JSON.stringify(a.transitoire) !== JSON.stringify(b.transitoire) || a.Q !== b.Q || a.q !== b.q || JSON.stringify(a.modes) !== JSON.stringify(b.modes)) t.push('Données modifiées');
  return t.join('. ');
}

/* ---------------- fichier ---------------- */
export function versFichierEf(e) { return JSON.stringify(e, null, 1); }
export function depuisFichierEf(t) {
  var o;
  try { o = JSON.parse(t); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_EF || !Array.isArray(o.contours)) throw new Error('Ce fichier n\'est pas une étude d\'éléments finis de RDM Lycée.');
  var e = plaqueVide(), num = function (v) { if (typeof v !== 'number' || !isFinite(v)) throw new Error('nombre illisible'); return v; };
  try {
    e.titre = String(o.titre || '');
    if (TYPES_EF[o.type]) e.type = o.type;
    e.contours = o.contours.map(function (c) { var q = c.type === 'cercle' ? { type: 'cercle', x: num(c.x), y: num(c.y), r: num(c.r) } : { type: 'poly', pts: c.pts.map(function (p) { return { x: num(p.x), y: num(p.y), r: p.r > 0 ? num(p.r) : 0 }; }) }; if (c.trou) q.trou = true; return q; });
    e.epaisseur = num(o.epaisseur);
    if (!(e.epaisseur > 0)) throw new Error('épaisseur nulle');
    var M = o.materiau;
    if (M.code && POISSON_EF[M.code]) e.materiau = materiauEf(M.code);
    else { e.materiau = { code: '', nom: String(M.nom || 'Matériau'), E: 1, nu: 0, rho: 0, alpha: 0, sigmaE: 0, resistance: String(M.resistance || '') }; ['E', 'nu', 'rho', 'alpha', 'sigmaE'].forEach(function (k) { definirEf(e, k, num(M[k] || 0)); }); }
    var Th = o.thermo;
    if (Th && Th.code && THERMO_EF.indexOf(Th.code) >= 0) e.thermo = thermoEf(Th.code);
    else if (Th) { e.thermo = { code: '', nom: String(Th.nom || 'Matériau'), lambda: 1, rho: 0, cp: 0 }; definirEf(e, 'lambda', num(Th.lambda)); definirEf(e, 'rhoTh', num(Th.rho || 0)); definirEf(e, 'cp', num(Th.cp || 0)); }
    (o.zones || []).forEach(function (z) {
      var f = formeZone(z), g = f === 'disque' ? { forme: f, cx: num(z.cx), cy: num(z.cy), r: num(z.r) } : f === 'poly' ? { forme: f, pts: (z.pts || []).map(function (p) { return { x: num(p.x), y: num(p.y), r: num(p.r || 0) }; }) } : { x: num(z.x), y: num(z.y), b: num(z.b), h: num(z.h) };
      var Tz = z.thermo || {}, th = Tz.code && THERMO_EF.indexOf(Tz.code) >= 0 ? thermoEf(Tz.code) : thermoZone({ nom: Tz.nom, lambda: num(Tz.lambda), rho: num(Tz.rho || 0), cp: num(Tz.cp || 0) });
      var Mz = z.materiau, el = !Mz ? copieJson(e.materiau) : Mz.code && MATERIAUX_EF.indexOf(Mz.code) >= 0 ? materiauEf(Mz.code) : elastiqueZone({ nom: Mz.nom, E: num(Mz.E), nu: num(Mz.nu), rho: num(Mz.rho || 0), alpha: num(Mz.alpha || 0), sigmaE: num(Mz.sigmaE || 0), resistance: Mz.resistance });
      ajouterZoneEf(e, g, familleEf(e.type) === 'th' ? th : el);
      var q = e.zones[e.zones.length - 1]; q.thermo = th; q.materiau = el;
    });
    e.Q = num(o.Q || 0); e.q = num(o.q || 0);
    if (o.modes) definirModesEf(e, { nb: num(o.modes.nb) });
    if (o.transitoire) definirTransitoire(e, { duree: num(o.transitoire.duree), pas: num(o.transitoire.pas), Ti: num(o.transitoire.Ti) });
    if (o.forme && FORMES_EF[o.forme.cle]) { var f = plaqueVide(); f.type = e.type; choisirFormeEf(f, o.forme.cle, o.forme.params); if (JSON.stringify(f.contours) === JSON.stringify(e.contours)) e.forme = f.forme; }
    (o.points || []).forEach(function (p) { e.points.push({ id: num(p.id), x: num(p.x), y: num(p.y) }); e.compteur = Math.max(e.compteur, p.id); });
    (o.blocages || []).forEach(function (b) { poserBlocage(e, String(b.sur), b.d, num(b.v || 0)); });
    (o.charges || []).forEach(function (c) { poserCharge(e, c.type, String(c.sur), c); });
    e.poids = !!o.poids; e.rotation = num(o.rotation || 0); e.T0 = num(o.T0 === undefined ? 20 : o.T0); e.dT = num(o.dT || 0);
    if (FINESSES[o.finesse]) e.finesse = o.finesse;
    if (o.snom !== null && o.snom !== undefined) definirEf(e, 'snom', num(o.snom));
    if (o.reference) garderReferenceEf(e, o.reference);
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  return e;
}

/* ---------------- exemples ---------------- */
function exemple(titre, forme, params, suite) { return function () { var e = plaqueVide(); choisirFormeEf(e, forme, params); e.titre = titre; suite(e); return e; }; }
function thermo(e, nom, lambda, rho, cp) { e.thermo = { code: '', nom: nom, lambda: lambda, rho: rho || 0, cp: cp || 0 }; }
function mat(e, E, nu, rho, alpha) { e.materiau = { code: '', nom: 'Matériau du manuel', E: E, nu: nu, rho: rho || 7800, alpha: alpha || 12, sigmaE: 235, resistance: 'fy' }; }
export const EXEMPLES_EF = [
  { nom: 'Poutre console', aide: 'Comparer avec la théorie des poutres : σ = M·v / I.', creer: exemple('Poutre console', 'rectangle', { L: 300, H: 40 }, function (e) { poserBlocage(e, '0-3s', 'xy'); poserCharge(e, 'repartie', '0-1s', { Fx: 0, Fy: -1000 }); }) },
  { nom: 'Plaque percée en traction', aide: 'Manuel RDM 7, ELA 1 : concentration de contraintes.', creer: exemple('Plaque percée (ELA 1)', 'quart', {}, function (e) { mat(e, 210000, 0.27); poserBlocage(e, '0-0s', 'y'); poserBlocage(e, '0-3s', 'x'); poserCharge(e, 'pression', '0-1s', { p: -10 }); }) },
  { nom: 'Équerre chargée', aide: 'Le congé intérieur est la zone la plus sollicitée.', creer: exemple('Équerre', 'equerre', {}, function (e) { poserBlocage(e, '0-4s', 'xy'); poserCharge(e, 'repartie', '0-1s', { Fx: 0, Fy: -4000 }); }) },
  { nom: 'Plaque sous son poids', aide: 'Manuel RDM 7, ELA 2.', creer: exemple('Plaque sous son poids (ELA 2)', 'rectangle', { L: 1000, H: 3000 }, function (e) { mat(e, 200000, 0.3); e.epaisseur = 100; ajouterPointEf(e, 0, 500, 0, 1); ajouterPointEf(e, 0, 500, 3000, 4); poserBlocage(e, '0-p4', 'xy'); poserBlocage(e, '0-p1', 'x'); e.poids = true; poserCharge(e, 'pression', '0-3s', { p: -0.234 }); poserCharge(e, 'pression', '0-4s', { p: -0.234 }); }) },
  { nom: 'Barre à épaulement', aide: 'Plus le congé est petit, plus la contrainte monte.', creer: exemple('Barre à épaulement', 'epaulement', {}, function (e) { poserBlocage(e, '0-7s', 'x'); poserBlocage(e, '0-p0', 'xy'); poserCharge(e, 'pression', '0-3s', { p: -100 }); }) },
  { nom: 'Disque en rotation', aide: 'Manuel RDM 7, ELA 3 (révolution).', creer: exemple('Disque en rotation (ELA 3)', 'tube', { Ri: 10, Re: 100, H: 10 }, function (e) { mat(e, 200000, 0.3); poserBlocage(e, '0-0s', 'y'); e.rotation = 3000; }) },
  { nom: 'Tube sous gradient de température', aide: 'Manuel RDM 7, ELA 4 (révolution).', creer: exemple('Tube chauffé (ELA 4)', 'tube', { Ri: 20, Re: 80, H: 20 }, function (e) { mat(e, 100000, 0.3, 7800, 10); e.T0 = 0; poserBlocage(e, '0-0s', 'y'); poserBlocage(e, '0-2s', 'y'); poserCharge(e, 'temperature', '0-3s', { T: 100 }); poserCharge(e, 'temperature', '0-1s', { T: 0 }); }) },
  { nom: 'Réservoir sphérique sous pression', aide: 'Manuel RDM 7, ELA 5 (révolution).', creer: exemple('Réservoir sphérique (ELA 5)', 'couronne', {}, function (e) { e.type = 'AXI'; mat(e, 200000, 0.3); poserBlocage(e, '0-0s', 'y'); poserCharge(e, 'pression', '0-5a', { p: 100 }); }) },
  { nom: 'Poutre chauffée', aide: 'Manuel RDM 7, ELA 7 : elle se courbe sans contrainte.', creer: exemple('Poutre chauffée (ELA 7)', 'rectangle', { L: 300, H: 30 }, function (e) { mat(e, 210000, 0.3, 7800, 13); e.T0 = 40; ajouterPointEf(e, 0, 0, 15, 4); poserBlocage(e, '0-3s', 'x'); poserBlocage(e, '0-4s', 'x'); poserBlocage(e, '0-p4', 'xy'); poserCharge(e, 'temperature', '0-2s', { T: 50 }); poserCharge(e, 'temperature', '0-0s', { T: 30 }); }) },
  { nom: 'Angle de mur en béton', aide: 'Thermique : au coin intérieur, le mur est plus froid (pont thermique).', famille: 'th', creer: exemple('Angle de mur en béton', 'equerre', { a: 1200, b: 1200, t: 200, r: 0 }, function (e) { e.type = 'TH'; e.epaisseur = 1000; e.thermo = thermoEf('Béton plein (2300 à 2600 kg/m³)'); poserCharge(e, 'convection', '0-2s', { h: 7.69, Tf: 20 }); poserCharge(e, 'convection', '0-3s', { h: 7.69, Tf: 20 }); poserCharge(e, 'convection', '0-0s', { h: 25, Tf: 0 }); poserCharge(e, 'convection', '0-5s', { h: 25, Tf: 0 }); }) },
  { nom: 'Pièce en L, températures imposées', aide: 'Manuel RDM 7, TS L1 : 10 °C sur le grand côté, 0 °C au bout.', famille: 'th', creer: exemple('Pièce en L (TS L1)', 'equerre', { a: 800, b: 800, t: 400, r: 0 }, function (e) { e.type = 'TH'; e.epaisseur = 1; thermo(e, 'Matériau du manuel', 1); poserBlocage(e, '0-0s', 'T', 10); poserBlocage(e, '0-4s', 'T', 0); }) },
  { nom: 'Tube chauffé, convection', aide: 'Comme TS L2 du manuel RDM 7, avec une seule couche (révolution).', famille: 'th', creer: exemple('Tube et convection (TS L2, une couche)', 'tube', { Ri: 100, Re: 300, H: 20 }, function (e) { e.type = 'THA'; thermo(e, 'Matériau du manuel', 100); poserCharge(e, 'convection', '0-3s', { h: 120, Tf: 100 }); poserCharge(e, 'convection', '0-1s', { h: 50, Tf: 20 }); }) },
  { nom: 'Choc thermique', aide: 'Manuel RDM 7, TT L1 : plaque d\'acier de 50 mm dont les faces passent à 100 °C.', famille: 'th', creer: exemple('Choc thermique (TT L1)', 'rectangle', { L: 50, H: 2 }, function (e) { e.type = 'TH'; e.epaisseur = 1; thermo(e, 'Acier (valeurs de RDM 7)', 50, 7800, 450); poserBlocage(e, '0-3s', 'T', 100); poserBlocage(e, '0-1s', 'T', 100); definirTransitoire(e, { duree: 60, pas: 60, Ti: 20 }); }) },
  { nom: 'Plaque circulaire encastrée', aide: 'Manuel RDM 7, PLA 1 : un quart de plaque, deux symétries.', famille: 'pla', creer: exemple('Plaque circulaire encastrée (PLA 1)', 'disque', { R: 1000 }, function (e) { e.type = 'PLA'; mat(e, 200000, 0.3); e.epaisseur = 10; poserBlocage(e, '0-0s', 'sym'); poserBlocage(e, '0-3s', 'sym'); poserBlocage(e, '0-2a', 'enc'); e.q = -1; }) },
  { nom: 'Dalle carrée appuyée', aide: 'Dalle en béton de 4 m × 4 m, 16 cm, appuyée sur ses quatre côtés.', famille: 'pla', creer: exemple('Dalle carrée appuyée', 'rectangle', { L: 4000, H: 4000 }, function (e) { e.type = 'PLA'; e.materiau = materiauEf('C25'); e.epaisseur = 160; ['0-0s', '0-1s', '0-2s', '0-3s'].forEach(function (s) { poserBlocage(e, s, 'w'); }); e.q = -2.5; e.poids = true; }) },
  { nom: 'Tube en deux couches', aide: 'Manuel RDM 7, TS L2 : deux matériaux, convection dedans et dehors (révolution).', famille: 'th', creer: exemple('Tube en deux couches (TS L2)', 'tube', { Ri: 100, Re: 300, H: 20 }, function (e) { e.type = 'THA'; thermo(e, 'Couche intérieure (manuel)', 100); ajouterZoneEf(e, { x: 250, y: 0, b: 50, h: 20 }, { nom: 'Couche extérieure (manuel)', lambda: 50 }); poserCharge(e, 'convection', '0-3s', { h: 120, Tf: 100 }); poserCharge(e, 'convection', '0-1s', { h: 50, Tf: 20 }); }) },
  { nom: 'Mur brique, plâtre, isolant', aide: 'Manuel RDM 7, TS L8 : tranche de mur en trois matériaux, 20 °C dedans, −10 °C dehors.', famille: 'th', creer: exemple('Mur brique, plâtre, isolant (TS L8)', 'rectangle', { L: 230, H: 250 }, function (e) { e.type = 'TH'; e.epaisseur = 1000; thermo(e, 'Plâtre (manuel)', 0.22); ajouterZoneEf(e, { x: 0, y: 0, b: 30, h: 250 }, { nom: 'Isolant (manuel)', lambda: 0.026 }); ajouterZoneEf(e, { x: 50, y: 15, b: 160, h: 220 }, { nom: 'Brique (manuel)', lambda: 0.72 }); poserCharge(e, 'convection', '0-3s', { h: 10, Tf: 20 }); poserCharge(e, 'convection', '0-1s', { h: 25, Tf: -10 }); }) },
  { nom: 'Plaque entre l\'air et un four', aide: 'Manuel RDM 7, TS NL1 : un bout dans l\'air à 20 °C, l\'autre reçoit le rayonnement d\'un four à 500 °C.', famille: 'th', creer: exemple('Plaque entre l\'air et un four (TS NL1)', 'rectangle', { L: 300, H: 50 }, function (e) { e.type = 'TH'; e.epaisseur = 20; thermo(e, 'Matériau du manuel', 1); poserCharge(e, 'convection', '0-3s', { h: 30, Tf: 20 }); poserCharge(e, 'rayonnement', '0-1s', { eps: 0.8, Tinf: 500 }); }) },
  { nom: 'Barreau qui chauffe dans un four', aide: 'Manuel RDM 7, TT NL2 : cylindre plein, rayonnement du four et convection sur la même face, 1000 s.', famille: 'th', creer: exemple('Barreau qui chauffe dans un four (TT NL2)', 'tube', { Ri: 0, Re: 10, H: 1 }, function (e) { e.type = 'THA'; thermo(e, 'Matériau du manuel', 800, 8000, 400); poserCharge(e, 'rayonnement', '0-1s', { eps: 0.8, Tinf: 500 }); poserCharge(e, 'convection', '0-1s', { h: 100, Tf: 60 }); definirTransitoire(e, { duree: 1000, pas: 100, Ti: 20 }); }) },
  { nom: 'Plaque en console qui vibre', aide: 'Manuel RDM 7, PLA 2 : plaque carrée d\'acier de 1 m, 10 mm, encastrée sur un côté, 6 modes.', famille: 'pla', creer: exemple('Plaque en console qui vibre (PLA 2)', 'rectangle', { L: 1000, H: 1000 }, function (e) { e.type = 'PLA'; mat(e, 200000, 0.3, 8000); e.epaisseur = 10; poserBlocage(e, '0-3s', 'enc'); definirModesEf(e, { nb: 6 }); }) },
  { nom: 'Plaque libre qui vibre', aide: 'Manuel RDM 7, PLA 3 : la même plaque sans appui, 3 modes de corps rigide puis 6 modes.', famille: 'pla', creer: exemple('Plaque libre qui vibre (PLA 3)', 'rectangle', { L: 1000, H: 1000 }, function (e) { e.type = 'PLA'; mat(e, 200000, 0.3, 7800); e.epaisseur = 10; definirModesEf(e, { nb: 9 }); }) },
  { nom: 'Console qui vibre dans son plan', aide: 'Poutre d’acier S235 de 1 m × 100 mm, encastrée à gauche : deux modes de flexion, puis un mode de traction-compression.', creer: exemple('Console qui vibre dans son plan', 'rectangle', { L: 1000, H: 100 }, function (e) { poserBlocage(e, '0-3s', 'xy'); definirModesEf(e, { nb: 4 }); }) },
  { nom: 'Cylindre chauffé en deux matériaux', aide: 'Quart de cylindre plein de 1 m de rayon : cœur arrondi de 400 mm (λ = 10), gaine (λ = 1), chaleur produite dans toute la matière, bord à 0 °C. Solution exacte : 214 °C au centre.', famille: 'th', creer: exemple('Cylindre chauffé en deux matériaux', 'disque', { R: 1000 }, function (e) { e.type = 'TH'; e.epaisseur = 1000; thermo(e, 'Gaine', 1); e.Q = 1000; ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400, r: 400 }, { x: 0, y: 400 }] }, { nom: 'Cœur', lambda: 10 }); poserBlocage(e, '0-2a', 'T', 0); }) },
  { nom: 'Bilame acier-aluminium chauffé', aide: 'Lame de 1 m : 10 mm d’acier dessous, 10 mm d’aluminium dessus, chauffée de 50 °C. L’aluminium se dilate plus : la lame se courbe (formule de Timoshenko).', creer: exemple('Bilame acier-aluminium chauffé', 'rectangle', { L: 1000, H: 20 }, function (e) { e.materiau = materiauEf('S235'); ajouterZoneEf(e, { x: 0, y: 10, b: 1000, h: 10 }, 'ALU'); poserBlocage(e, '0-p0', 'xy'); poserBlocage(e, '0-p1', 'y'); e.dT = 50; }) },
  { nom: 'Bloc creux : lame d\'air qui rayonne et conduit', aide: 'Alvéole de 160 × 80 mm dans de la terre cuite (λ = 0,69 W/(m·K), Th-Bat 2020, fascicule Matériaux, § 2.2.4), 20 °C dedans, 0 °C dehors (NF EN ISO 6946 : Rsi = 0,13, Rse = 0,04 m²·K/W). Les parois de l\'alvéole rayonnent entre elles, ε = 0,9 (valeur indicative des matériaux de construction courants), et l\'air immobile conduit : lame de 160 mm dans le sens du flux, h_a = 1,25 W/(m²·K) (NF EN ISO 6946, annexe D). Mets d = 0 pour voir la part de l\'air.', famille: 'th', creer: exemple('Bloc creux : lame d\'air qui rayonne et conduit', 'cadre', { L: 200, H: 120, t: 20, r: 0 }, function (e) { e.type = 'TH'; e.epaisseur = 1000; thermo(e, 'Terre cuite (1700 à 1800 kg/m³)', 0.69); poserCharge(e, 'convection', '0-3s', { h: 7.69, Tf: 20 }); poserCharge(e, 'convection', '0-1s', { h: 25, Tf: 0 }); poserCharge(e, 'cavite', '1-0s', { eps: 0.9, d: 160 }); }) },
];
