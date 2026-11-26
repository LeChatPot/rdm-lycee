/* =====================================================================
   Éléments finis – étude : pièce (contours de la page Sections), matériau,
   liaisons et charges posées sur des côtés ou des points, fichier,
   descriptions, exemples du manuel RDM 7. Chaque opération modifie
   l'étude reçue ou lève une erreur en français. Sans DOM.
   Longueurs en mm, forces en N, contraintes et pressions en MPa.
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
import { calculerElasticite, conduction, forcesBord, grandeurs, affiner, valeurEn } from './elasticite.js';

export const FORMAT_EF = 'rdm-lycee-plaque', G_EF = 10;
export const TYPES_EF = {
  CP: { nom: 'Plaque mince (contraintes planes)', court: 'contraintes planes', aide: 'Pièce mince chargée dans son plan : gousset, plaque percée, voile.' },
  DP: { nom: 'Pièce très longue (déformations planes)', court: 'déformations planes', aide: 'Tranche de 1 mm d\'un ouvrage long : mur, barrage, tunnel.' },
  AXI: { nom: 'Pièce de révolution', court: 'révolution', aide: 'Tube, disque, réservoir : dessine la moitié de la coupe, à droite de l\'axe vertical.' }
};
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
  return { format: FORMAT_EF, version: 1, titre: '', type: 'CP', epaisseur: 10, materiau: materiauEf('S235'), forme: null, contours: [], points: [], blocages: [], charges: [], poids: false, rotation: 0, T0: 20, dT: 0, snom: null, finesse: 'normale', reference: null, compteur: 0 };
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
  tube: { nom: 'Coupe d\'un tube ou d\'un disque', params: [['Ri', 'Rayon intérieur Ri', 100, true], ['Re', 'Rayon extérieur Re', 200], ['H', 'Hauteur H', 60]], creer: function (p) { if (p.Ri >= p.Re) throw new Error('Ri doit être plus petit que Re.'); return [R(p.Ri, 0, p.Re - p.Ri, p.H)]; }, type: 'AXI' }
};
const piece = function (m) { return m.replace(/la section/g, 'la pièce').replace(/La section/g, 'La pièce'); };
export function verifierPiece(e) { var m = verifierSection(e); if (m) return piece(m); if (e.type === 'AXI' && e.contours.some(function (c) { return (c.type === 'cercle' ? [{ x: c.x - c.r }] : c.pts).some(function (p) { return p.x < -1e-9; }); })) return 'Pièce de révolution : tous les points doivent être à droite de l\'axe (x positif).'; return ''; }
export function choisirFormeEf(e, cle, params) {
  var f = FORMES_EF[cle], v = {}, neuve = !e.forme || e.forme.cle !== cle;
  if (!f) throw new Error('Forme inconnue.');
  f.params.forEach(function (q) { var x = params && params[q[0]] !== undefined ? params[q[0]] : q[2]; if (!isFinite(x) || x < 0 || (!q[3] && !(x > 0))) throw new Error(q[1] + ' : la valeur doit être ' + (q[3] ? 'positive ou nulle.' : 'plus grande que 0.')); v[q[0]] = x; });
  var c = f.creer(v), m = verifierSection({ contours: c });
  if (m) throw new Error('Dimensions impossibles. ' + piece(m));
  e.contours = c; e.forme = { cle: cle, params: v };
  if (neuve) { e.blocages = []; e.charges = []; e.points = []; e.type = f.type || 'CP'; } else nettoyer(e);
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
export const BLOCAGES_EF = { x: ['Glissière : bloque l\'horizontale', 'u bloqué'], y: ['Glissière : bloque la verticale', 'v bloqué'], xy: ['Encastrement : bloque tout', 'encastré'] };
export const CHARGES_EF = {
  pression: { nom: 'Pression', sur: 'cote', champs: [['p', 'Pression p', 'MPa']], aide: 'Positive : elle pousse sur la pièce. Négative : elle tire.' },
  repartie: { nom: 'Force répartie sur un côté', sur: 'cote', champs: [['Fx', 'Fx sur tout le côté', 'N'], ['Fy', 'Fy sur tout le côté', 'N']], aide: 'Force totale, partagée également le long du côté. Fy négatif : vers le bas.' },
  force: { nom: 'Force en un point', sur: 'point', champs: [['Fx', 'Fx', 'N'], ['Fy', 'Fy', 'N']], aide: 'Fy négatif : vers le bas. Sous une force ponctuelle, la contrainte théorique est infinie.' },
  temperature: { nom: 'Température d\'un côté', sur: 'cote', champs: [['T', 'Température', '°C']], aide: 'La température se calcule dans toute la pièce (régime permanent).' }
};
/** Pose une liaison ; celle du même support est remplacée. v : déplacement imposé (mm), 0 par défaut. */
export function poserBlocage(e, sur, d, v) {
  if (!supportEf(e, sur)) throw new Error('Ce côté ou ce point n\'existe pas.');
  if (!BLOCAGES_EF[d]) throw new Error('Liaison inconnue.');
  if (v !== undefined && !isFinite(v)) throw new Error('Il manque une valeur.');
  var a = e.blocages.find(function (q) { return q.sur === sur; });
  if (a) { a.d = d; a.v = v || 0; return false; }
  e.compteur += 1; e.blocages.push({ id: e.compteur, sur: sur, d: d, v: v || 0 });
  return true;
}
export function poserCharge(e, type, sur, v) {
  var t = CHARGES_EF[type], s = supportEf(e, sur);
  if (!t) throw new Error('Charge inconnue.');
  if (!s) throw new Error('Ce côté ou ce point n\'existe pas.');
  if (s.genre !== t.sur) throw new Error(t.sur === 'cote' ? 'Cette charge se pose sur un côté.' : 'Cette charge se pose sur un point.');
  var n = {};
  t.champs.forEach(function (c) { var x = v[c[0]]; if (typeof x !== 'number' || !isFinite(x)) throw new Error('Il manque une valeur : ' + c[1] + '.'); n[c[0]] = x; });
  if (type !== 'temperature' && Object.keys(n).every(function (k) { return n[k] === 0; })) throw new Error('La charge est nulle : écris une valeur.');
  if (e.type === 'AXI' && (type === 'force' || type === 'repartie') && n.Fx) throw new Error('Pièce de révolution : une force horizontale n\'a pas de sens, utilise une pression.');
  var a = e.charges.find(function (q) { return q.sur === sur && q.type === type; });
  if (a) { Object.assign(a, n); return false; }
  e.compteur += 1; e.charges.push(Object.assign({ id: e.compteur, type: type, sur: sur }, n));
  return true;
}
export function supprimerCharge(e, id) { e.charges = e.charges.filter(function (q) { return q.id !== id; }); e.blocages = e.blocages.filter(function (q) { return q.id !== id; }); }
export function definirEf(e, k, v) {
  if (k === 'type') { if (!TYPES_EF[v]) throw new Error('Type inconnu.'); e.type = v; if (v === 'AXI') e.charges = e.charges.filter(function (q) { return !q.Fx; }); else e.rotation = 0; return; }
  if (typeof v !== 'number' || !isFinite(v)) throw new Error('Il manque une valeur.');
  if (k === 'epaisseur' && !(v > 0)) throw new Error('L\'épaisseur doit être plus grande que 0.');
  if (['E', 'rho', 'nu', 'alpha', 'sigmaE'].indexOf(k) >= 0) {
    if (k === 'E' && !(v > 0)) throw new Error('E doit être plus grand que 0.');
    if (k === 'nu' && !(v >= 0 && v < 0.499)) throw new Error('Le coefficient de Poisson doit être entre 0 et 0,49.');
    if (v < 0) throw new Error('La valeur doit être positive.');
    if (e.materiau.code) e.materiau = { code: '', nom: e.materiau.nom + ' (modifié)', E: e.materiau.E, nu: e.materiau.nu, rho: e.materiau.rho, alpha: e.materiau.alpha, sigmaE: e.materiau.sigmaE, resistance: e.materiau.resistance };
    e.materiau[k] = v; return;
  }
  if (k === 'snom') { if (!(v > 0)) throw new Error('La contrainte nominale doit être plus grande que 0.'); e.snom = v; return; }
  if (['epaisseur', 'rotation', 'T0', 'dT'].indexOf(k) < 0) throw new Error('Donnée inconnue.');
  e[k] = v;
}
export function garderReferenceEf(e, r) { e.reference = r ? { titre: String(r.titre || 'pièce A'), vm: +r.vm, dep: +r.dep, masse: +r.masse, sigmaE: r.sigmaE > 0 ? +r.sigmaE : null } : null; }

/* ---------------- calcul ---------------- */
export function manqueEf(e) {
  if (!e.contours.length || (e.contours[0].pts && !e.contours[0].pts.length)) return 'Choisis une forme.';
  var m = verifierPiece(e);
  if (m) return m;
  if (!e.blocages.length) return 'Pose une liaison sur un côté ou un point.';
  if (!e.charges.length && !e.poids && !e.rotation && !e.dT) return 'Pose une charge.';
  if ((e.dT || e.charges.some(function (c) { return c.type === 'temperature'; })) && !(e.materiau.alpha > 0)) return 'Donne la dilatation α du matériau.';
  return '';
}
/** Points où la contrainte théorique est infinie : force ou appui ponctuel, angle rentrant vif, bout d'un encastrement. */
export function singularites(e) {
  var l = anglesVifs(e).map(function (p) { return { x: p.x, y: p.y, nom: 'angle rentrant vif' }; });
  e.charges.forEach(function (c) { if (c.type === 'force') { var s = supportEf(e, c.sur); if (s) l.push({ x: s.x, y: s.y, nom: 'force ponctuelle' }); } });
  e.blocages.forEach(function (b) {
    var s = supportEf(e, b.sur);
    if (!s) return;
    if (s.genre === 'point') l.push({ x: s.x, y: s.y, nom: 'appui ponctuel' });
    else if (b.d === 'xy' && s.cle[s.cle.length - 1] !== 'c') { var a = s.aretes[0], z = s.aretes[s.aretes.length - 1]; [pointArete(a, 0), pointArete(z, 1)].forEach(function (p) { l.push({ x: p.x, y: p.y, nom: 'bout d\'encastrement' }); }); }
  });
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
export const FINESSES = { rapide: ['Rapide', 250, 0.05, 0.1, 1], normale: ['Normale', 400, 0.01, 0.015, 3], fine: ['Fine', 700, 0.003, 0.006, 4] };
/** Maillage, calcul, maillage affiné là où c'est utile. Retourne { ok, message } ou { ok, m, r, p, T, reactions, extremes, hors… }. */
export function resoudrePlaque(e) {
  var q = manqueEf(e);
  if (q) return { ok: false, manque: true, message: q };
  var f = FINESSES[e.finesse] || FINESSES.normale, c = caracteristiques(e), sing = singularites(e), rayon = 0.35 * Math.min(2 * c.A / c.perimetre, Math.sqrt(c.A)), raffine = [], m, p, r, h0 = Math.sqrt(c.A / f[1] * 2.31);
  for (var k = 0; k <= f[4]; k++) {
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
  for (var i = 0; i < m.noeuds.length; i++) { F[0] += r.F[2 * i]; F[1] += r.F[2 * i + 1]; }
  r.reactions.forEach(function (z) { if (e.type !== 'AXI' || z.d === 1) S[z.d] += z.R; });
  var vol = e.type === 'AXI' ? 2 * Math.PI * c.A * c.x : c.A * (e.type === 'DP' ? 1 : e.epaisseur);
  return { ok: true, m: m, r: r, p: p, T: T, champs: champs, ext: ext, hors: hors, sing: sing, rayon: rayon, reactions: e.blocages.map(function (b) { return { id: b.id, sur: b.sur, Rx: (par[b.id] || [0, 0])[0], Ry: (par[b.id] || [0, 0])[1] }; }), somme: { Fx: F[0], Fy: F[1], Rx: S[0], Ry: S[1] }, masse: vol * e.materiau.rho * 1e-9, c: c, precision: r.erreur, nulle: contrainteNulle(e, m, r, c) };
}
/** Pièce libre de se déformer (dilatation) : les contraintes ne sont que des arrondis de calcul. */
function contrainteNulle(e, m, r, c) { var d = 0, s = 0; r.u.forEach(function (v) { d = Math.max(d, Math.abs(v)); }); r.sig.forEach(function (q) { s = Math.max(s, Math.abs(q[0]), Math.abs(q[1]), Math.abs(q[2]), Math.abs(q[3])); }); return s < 1e-6 * e.materiau.E * d / Math.sqrt(c.A); }
/** Grandeurs affichables. En révolution, x devient r (rayon) et la direction perpendiculaire θ. */
export function grandeursEf(e, T) {
  var a = e.type === 'AXI', l = { vm: ['Von Mises', 'MPa'], s1: ['Contrainte principale σ1', 'MPa'], s2: ['Contrainte principale σ2', 'MPa'], sx: [a ? 'σrr (radiale)' : 'σxx (horizontale)', 'MPa'], sy: [a ? 'σzz (verticale)' : 'σyy (verticale)', 'MPa'], txy: [a ? 'τrz (cisaillement)' : 'τxy (cisaillement)', 'MPa'] };
  if (e.type !== 'CP') l.sz = [a ? 'σθθ (tour)' : 'σzz (dans la longueur)', 'MPa'];
  l.dep = ['Déplacement', 'mm']; l.u = [a ? 'Déplacement radial u' : 'Déplacement horizontal u', 'mm']; l.v = ['Déplacement vertical v', 'mm'];
  if (T) l.T = ['Température', '°C'];
  return l;
}
/** Grandeur en un point, null hors de la pièce. */
export function valeursPiece(R0, x, y) { var o = valeurEn(R0.m, R0.r, x, y, R0.T); if (!o) return null; var g = grandeurs(o.s); g.u = o.u; g.v = o.v; g.dep = Math.hypot(o.u, o.v); if (R0.T) g.T = o.T; return g; }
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
  if (!R0 || !R0.ok || R0.nulle) return null;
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
  return (c.type === 'force' ? 'Force ' : 'Force répartie ') + [c.Fx ? 'Fx = ' + fr(c.Fx) + ' N' : '', c.Fy ? 'Fy = ' + fr(c.Fy) + ' N' : ''].filter(Boolean).join(', ') + ', ' + ou;
}
export function texteBlocage(e, b) { return nomSupport(e, b.sur) + ' : ' + BLOCAGES_EF[b.d][1] + (b.v ? ', déplacement imposé ' + fr(b.v) + ' mm' : ''); }
export function decrirePlaque(e) {
  if (!e.contours.length || (e.contours[0].pts && !e.contours[0].pts.length)) return ['Aucune pièce dessinée.'];
  var t = [TYPES_EF[e.type].nom + (e.type === 'CP' ? ', épaisseur ' + fr(e.epaisseur) + ' mm' : '') + '. Matériau : ' + e.materiau.nom + ', E = ' + fr(e.materiau.E) + ' MPa, ν = ' + fr(e.materiau.nu) + '.'];
  if (e.forme) t.push(FORMES_EF[e.forme.cle].nom + ' : ' + FORMES_EF[e.forme.cle].params.map(function (q) { return q[1].replace(/ [a-zA-Z]\w?$/, '').toLowerCase() + ' ' + mmE(e.forme.params[q[0]]) + ' mm'; }).join(', ') + '.');
  else e.contours.forEach(function (c, k) { var nom = c.trou ? 'Trou ' + e.contours.slice(0, k + 1).filter(function (q) { return q.trou; }).length : 'Contour'; t.push(c.type === 'cercle' ? nom + ' : cercle de rayon ' + mmE(c.r) + ' mm, centre en (' + mmE(c.x) + ' ; ' + mmE(c.y) + ').' : nom + ' : ' + c.pts.length + ' points, ' + c.pts.map(function (p, i) { return (i + 1) + ' (' + mmE(p.x) + ' ; ' + mmE(p.y) + (p.r ? ', rayon ' + mmE(p.r) : '') + ')'; }).join(', ') + '.'); });
  if (e.points.length) t.push('Points intérieurs : ' + e.points.map(function (p) { return nomSupport(e, 'i-' + p.id).slice(-1) + ' (' + mmE(p.x) + ' ; ' + mmE(p.y) + ')'; }).join(', ') + '.');
  t.push(e.blocages.length ? 'Liaisons : ' + e.blocages.map(function (b) { return texteBlocage(e, b); }).join(' ; ') + '.' : 'Aucune liaison.');
  var ch = e.charges.map(function (c) { return texteCharge(e, c); });
  if (e.poids) ch.push('poids propre (g = 10 m/s²)');
  if (e.rotation) ch.push('rotation ' + fr(e.rotation) + ' tr/min');
  if (e.dT) ch.push('échauffement uniforme ' + fr(e.dT) + ' °C');
  t.push(ch.length ? 'Charges : ' + ch.join(' ; ') + '.' : 'Aucune charge.');
  return t;
}
function oui(e, R0, i) { var n = R0.m.noeuds[i]; void e; return '(' + mmE(+n.x.toFixed(2)) + ' ; ' + mmE(+n.y.toFixed(2)) + ')'; }
/** Résultats : [nom, valeur, aide]. */
export function lignesPlaque(e, R0) {
  if (R0.nulle) return [['Contraintes', 'nulles', 'la pièce se déforme librement'], ['Déplacement maximal', frCourt(R0.ext.dep.max, 4) + ' mm', 'au point ' + oui(e, R0, R0.ext.dep.imax)]].concat(R0.T ? [['Température', frCourt(R0.ext.T.min, 4) + ' à ' + frCourt(R0.ext.T.max, 4) + ' °C', '']] : [], [['Masse', frCourt(R0.masse, 4) + ' kg', ''], ['Maillage', fr(R0.m.tri.length) + ' triangles, ' + fr(R0.m.noeuds.length) + ' nœuds', 'triangles à 6 nœuds']]);
  var h = R0.hors.vm, M = e.materiau, g = grandeursEf(e, R0.T), n4 = function (v) { return frCourt(v, 4); }, l = [['Von Mises maximale', n4(h.max) + ' MPa', 'au point ' + oui(e, R0, h.imax)]];
  if (M.sigmaE > 0) l.push(['Part de la limite (' + fr(M.sigmaE) + ' MPa)', fr(Math.round(100 * h.max / M.sigmaE)) + ' %', h.max <= M.sigmaE ? 'la matière reste élastique' : 'la limite est dépassée']);
  l.push(['Déplacement maximal', n4(R0.ext.dep.max) + ' mm', 'au point ' + oui(e, R0, R0.ext.dep.imax)]);
  ['sx', 'sy', 'txy'].concat(e.type === 'CP' ? [] : ['sz'], ['s1', 's2']).forEach(function (k) { var z = R0.hors[k]; l.push([g[k][0], n4(z.min) + ' à ' + n4(z.max) + ' MPa', 'maximum au point ' + oui(e, R0, z.imax)]); });
  if (R0.T) l.push(['Température', n4(R0.ext.T.min) + ' à ' + n4(R0.ext.T.max) + ' °C', '']);
  R0.reactions.forEach(function (q) { l.push(['Action de liaison, ' + nomSupport(e, q.sur), (e.type === 'AXI' ? '' : 'Rx = ' + n4(zero(q.Rx, R0)) + ' N ; ') + 'Ry = ' + n4(zero(q.Ry, R0)) + ' N', 'sur la pièce']); });
  l.push(['Masse', n4(R0.masse) + ' kg', e.type === 'DP' ? 'pour une tranche de 1 mm' : '']);
  l.push(['Maillage', fr(R0.m.tri.length) + ' triangles, ' + fr(R0.m.noeuds.length) + ' nœuds', 'triangles à 6 nœuds']);
  l.push(['Précision estimée', frCourt(100 * R0.precision, 2) + ' %', 'en énergie (Zienkiewicz et Zhu)']);
  return l;
}
function zero(v, R0) { var s = Math.abs(R0.somme.Fx) + Math.abs(R0.somme.Fy) + Math.max.apply(null, R0.reactions.map(function (q) { return Math.abs(q.Rx) + Math.abs(q.Ry); }).concat([0])); return Math.abs(v) < 1e-7 * s ? 0 : v; }
export function phrasePlaque(e, R0) {
  if (R0.nulle) return 'La pièce se déforme librement : contraintes nulles. Déplacement maximal ' + frCourt(R0.ext.dep.max, 4) + ' mm.';
  var h = R0.hors.vm, t = 'Von Mises maximale ' + frCourt(h.max, 4) + ' MPa au point ' + oui(e, R0, h.imax) + (e.materiau.sigmaE > 0 ? ', ' + fr(Math.round(100 * h.max / e.materiau.sigmaE)) + ' % de la limite' : '') + '. Déplacement maximal ' + frCourt(R0.ext.dep.max, 4) + ' mm.';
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
  if (a.materiau.nom !== b.materiau.nom || a.epaisseur !== b.epaisseur || a.type !== b.type) t.push('Données modifiées');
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
    if (o.forme && FORMES_EF[o.forme.cle]) { var f = plaqueVide(); choisirFormeEf(f, o.forme.cle, o.forme.params); if (JSON.stringify(f.contours) === JSON.stringify(e.contours)) e.forme = f.forme; }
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
  { nom: 'Poutre chauffée', aide: 'Manuel RDM 7, ELA 7 : elle se courbe sans contrainte.', creer: exemple('Poutre chauffée (ELA 7)', 'rectangle', { L: 300, H: 30 }, function (e) { mat(e, 210000, 0.3, 7800, 13); e.T0 = 40; ajouterPointEf(e, 0, 0, 15, 4); poserBlocage(e, '0-3s', 'x'); poserBlocage(e, '0-4s', 'x'); poserBlocage(e, '0-p4', 'xy'); poserCharge(e, 'temperature', '0-2s', { T: 50 }); poserCharge(e, 'temperature', '0-0s', { T: 30 }); }) }
];
