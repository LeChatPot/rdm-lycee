/* =====================================================================
   Page Ossatures 3D – l'étude : nœuds (x, y, z en m), poutres, sections,
   matériau, liaisons, charges ; formes de départ, exemples, textes.
   Sans DOM. Les opérations modifient l'étude reçue (historique).
   ===================================================================== */
import { MATERIAUX } from '../moteur/materiaux.js';
import { PROFILES } from '../moteur/sections.js';
import { fr, frCourt } from '../modele/nombres.js';
import { calculerSpatiale, valeurSpatiale } from './calcul.js';
import { sectionSpatiale, SECTIONS_3D } from './sections.js';
import { flambementSpatial, modesSpatiaux } from './propre.js';

export const FORMAT_3D = 'rdm-lycee-ossature-3d';

/* ---------------- matériaux : ν ou G de la norme ---------------- */
// G : acier et aluminium ν = 0,3 (NF EN 1993-1-1 § 3.2.6, NF EN 1999-1-1 § 3.2.5) ; béton ν = 0,2 (NF EN 1992-1-1 § 3.1.3) ;
// bois : module de cisaillement moyen Gmean = 690 MPa (C24, NF EN 338 tab. 1) et Gg,mean = 650 MPa (GL24h, NF EN 14080 tab. 5).
const CISAILLEMENT_3D = { S235: { nu: 0.3 }, S275: { nu: 0.3 }, S355: { nu: 0.3 }, ALU: { nu: 0.3 }, C25: { nu: 0.2 }, C24: { G: 690 }, GL24h: { G: 650 } };
const SOURCE_G = { S: 'ν : NF EN 1993-1-1 § 3.2.6', A: 'ν : NF EN 1999-1-1 § 3.2.5', C25: 'ν : NF EN 1992-1-1 § 3.1.3', C24: 'G : NF EN 338 tab. 1', GL24h: 'G : NF EN 14080 tab. 5' };
export const MATERIAUX_3D = Object.keys(CISAILLEMENT_3D);
export function materiau3d(code) {
  var m = MATERIAUX[code], c = CISAILLEMENT_3D[code];
  if (!m || !c) throw new Error('Matériau inconnu : ' + code);
  var E = m.E / 1e6, G = c.G || E / (2 * (1 + c.nu));
  return { code: code, nom: m.nom, E: E, G: +G.toPrecision(6), rho: m.rho, sigmaE: m.fk / 1e6, resistance: m.nomResistance, indicatif: !!m.indicatif, source: m.source + ' ; ' + (SOURCE_G[code] || SOURCE_G[code[0]]) };
}

/* ---------------- liaisons et charges ---------------- */
// ddl bloqués : u v w (déplacements suivant x, y, z) et x y z (rotations autour de x, y, z)
export const LIAISONS_3D = {
  encastrement: { nom: 'Encastrement', ddl: 'uvwxyz', aide: 'tout est bloqué' },
  rotule: { nom: 'Rotule', ddl: 'uvw', aide: 'le nœud ne se déplace pas mais peut tourner' },
  appui: { nom: 'Appui simple', ddl: 'w', aide: 'seul le déplacement vertical (z) est bloqué' },
  appuiGuide: { nom: 'Appui à rouleau guidé', ddl: 'vw', aide: 'le nœud glisse suivant x seulement' }
};
export const NOMS_DDL = { u: 'déplacement suivant x', v: 'déplacement suivant y', w: 'déplacement suivant z', x: 'rotation autour de x', y: 'rotation autour de y', z: 'rotation autour de z' };
export const CHARGES_3D = {
  force: { nom: 'Force sur un nœud', sur: 'noeud', champs: [['Fx', 'Fx', 'N'], ['Fy', 'Fy', 'N'], ['Fz', 'Fz', 'N'], ['Mx', 'Mx', 'N·m'], ['My', 'My', 'N·m'], ['Mz', 'Mz', 'N·m']], aide: 'Composantes dans le repère x, y, z. Fz négative : vers le bas.' },
  repartie: { nom: 'Charge répartie sur une poutre', sur: 'poutre', champs: [['qx', 'qx', 'N/m'], ['qy', 'qy', 'N/m'], ['qz', 'qz', 'N/m']], aide: 'Par mètre de poutre, sur toute sa longueur. qz négative : vers le bas.' },
  travee: { nom: 'Force sur une poutre', sur: 'poutre', champs: [['d', 'Distance d depuis l\'origine', 'm'], ['Fx', 'Fx', 'N'], ['Fy', 'Fy', 'N'], ['Fz', 'Fz', 'N']], aide: 'Force en un point de la poutre, à la distance d de son nœud d\'origine.' }
};
export const TYPES_3D = { spatiale: { nom: 'Ossature spatiale', aide: 'Les nœuds sont où tu veux dans l\'espace. Six inconnues par nœud : trois déplacements, trois rotations.' }, plancher: { nom: 'Ossature plancher', aide: 'Les poutres sont dans le plan horizontal (z = 0) et les charges sont verticales. Le logiciel bloque tout seul les mouvements dans le plan.' } };

export function ossature3dVide() {
  return { format: FORMAT_3D, version: 1, titre: '', type: 'spatiale', noeuds: [], poutres: [], liaisons: [], charges: [], masses: [], poids: false, timoshenko: false, rotations: 'moderees', section: { type: 'profil', nom: 'IPE 200' }, materiau: materiau3d('S235'), compteur: 0 };
}
function nouvelId(e, p) { e.compteur += 1; return p + e.compteur; }
export function noeud3d(e, id) { var n = e.noeuds.find(function (q) { return q.id === id; }); if (!n) throw new Error('Nœud introuvable.'); return n; }
export function poutre3d(e, id) { var p = e.poutres.find(function (q) { return q.id === id; }); if (!p) throw new Error('Poutre introuvable.'); return p; }
export function numN(e, id) { return e.noeuds.findIndex(function (n) { return n.id === id; }) + 1; }
export function numP(e, id) { return e.poutres.findIndex(function (n) { return n.id === id; }) + 1; }
export function nomPoutre(e, p) { return numN(e, p.a) + '-' + numN(e, p.b); }
export function longueur3d(e, p) { var a = noeud3d(e, p.a), b = noeud3d(e, p.b); return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); }
var arr3 = function (v) { return +(+v).toPrecision(10); };

/* ---------------- nœuds et poutres ---------------- */
export function ajouterNoeud3d(e, x, y, z) {
  [x, y, z].forEach(function (v) { if (!isFinite(v)) throw new Error('Coordonnée invalide.'); });
  if (e.type === 'plancher') z = 0;
  var d = e.noeuds.find(function (n) { return Math.hypot(n.x - x, n.y - y, n.z - z) < 1e-6; });
  if (d) throw new Error('Il y a déjà le nœud ' + numN(e, d.id) + ' à cet endroit.');
  var n = { id: nouvelId(e, 'n'), x: arr3(x), y: arr3(y), z: arr3(z) };
  e.noeuds.push(n);
  return n.id;
}
export function deplacerNoeud3d(e, id, o) {
  var n = noeud3d(e, id), x = o.x === undefined ? n.x : o.x, y = o.y === undefined ? n.y : o.y, z = o.z === undefined ? n.z : o.z;
  if (e.type === 'plancher' && z !== 0) throw new Error('Ossature plancher : tous les nœuds sont à z = 0.');
  var d = e.noeuds.find(function (q) { return q.id !== id && Math.hypot(q.x - x, q.y - y, q.z - z) < 1e-6; });
  if (d) throw new Error('Il y a déjà le nœud ' + numN(e, d.id) + ' à cet endroit.');
  n.x = arr3(x); n.y = arr3(y); n.z = arr3(z);
}
export function supprimerNoeud3d(e, id) {
  noeud3d(e, id);
  var poutres = e.poutres.filter(function (p) { return p.a === id || p.b === id; }).map(function (p) { return p.id; });
  e.poutres = e.poutres.filter(function (p) { return poutres.indexOf(p.id) < 0; });
  e.noeuds = e.noeuds.filter(function (n) { return n.id !== id; });
  e.liaisons = e.liaisons.filter(function (l) { return l.noeud !== id; });
  e.charges = e.charges.filter(function (c) { return c.noeud !== id && poutres.indexOf(c.poutre) < 0; });
  e.masses = (e.masses || []).filter(function (c) { return c.noeud !== id && poutres.indexOf(c.poutre) < 0; });
}
export function ajouterPoutre3d(e, a, b, o) {
  noeud3d(e, a); noeud3d(e, b);
  if (a === b) throw new Error('Une poutre relie deux nœuds différents.');
  var d = e.poutres.find(function (p) { return (p.a === a && p.b === b) || (p.a === b && p.b === a); });
  if (d) throw new Error('La poutre ' + nomPoutre(e, d) + ' existe déjà.');
  var p = Object.assign({ id: nouvelId(e, 'p'), a: a, b: b, section: JSON.parse(JSON.stringify(e.section)), phi: 0, rotA: false, rotB: false }, o || {});
  e.poutres.push(p);
  return p.id;
}
export function supprimerPoutre3d(e, id) { poutre3d(e, id); e.poutres = e.poutres.filter(function (p) { return p.id !== id; }); e.charges = e.charges.filter(function (c) { return c.poutre !== id; }); e.masses = (e.masses || []).filter(function (c) { return c.poutre !== id; }); }
/** Coupe une poutre en son milieu : un nœud de plus, deux poutres de mêmes caractéristiques. */
export function couperPoutre3d(e, id) {
  var p = poutre3d(e, id), A = noeud3d(e, p.a), B = noeud3d(e, p.b), L = longueur3d(e, p);
  var m = ajouterNoeud3d(e, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2), q = Object.assign({}, JSON.parse(JSON.stringify(p)), { id: nouvelId(e, 'p'), a: m, rotA: false });
  p.b = m; p.rotB = false;
  e.poutres.splice(e.poutres.indexOf(p) + 1, 0, q);
  e.charges.forEach(function (c) {
    if (c.poutre !== id) return;
    if (c.type === 'repartie') e.charges.push(Object.assign({}, c, { id: nouvelId(e, 'c'), poutre: q.id }));
    else if (c.type === 'travee' && c.d > L / 2) { c.poutre = q.id; c.d = arr3(c.d - L / 2); }
  });
  (e.masses || []).forEach(function (c) { if (c.poutre === id) e.masses.push(Object.assign({}, c, { id: nouvelId(e, 'm'), poutre: q.id })); });
  return m;
}
export function modifierPoutre3d(e, id, o) {
  var p = poutre3d(e, id);
  if (o.section) sectionSpatiale(o.section);
  if (o.phi !== undefined && !isFinite(o.phi)) throw new Error('Angle invalide.');
  Object.assign(p, JSON.parse(JSON.stringify(o)));
}
/** Section pour une liste de poutres (toutes si ids est absent) ; devient la section des nouvelles poutres. */
export function definirSection3d(e, def, ids) {
  sectionSpatiale(def);
  e.section = JSON.parse(JSON.stringify(def));
  e.poutres.forEach(function (p) { if (!ids || ids.indexOf(p.id) >= 0) p.section = JSON.parse(JSON.stringify(def)); });
}
export function definirMateriau3d(e, cle, v) {
  var m = e.materiau;
  if (cle === 'code') { e.materiau = materiau3d(v); return; }
  if (!(v > 0)) throw new Error('La valeur doit être positive.');
  m[cle] = v; m.code = null; m.nom = 'Matériau personnalisé'; m.source = null;
}
export function definirType3d(e, t) {
  if (!TYPES_3D[t]) throw new Error('Type inconnu.');
  if (t === 'plancher' && e.noeuds.some(function (n) { return n.z !== 0; })) throw new Error('Pour une ossature plancher, tous les nœuds doivent être à z = 0.');
  e.type = t;
}

/* ---------------- liaisons et charges : un nouveau clic remplace ---------------- */
export function poserLiaison3d(e, noeud, type, ddl) {
  noeud3d(e, noeud);
  var d = type === 'perso' ? ddl : (LIAISONS_3D[type] || {}).ddl;
  if (!d || !/^[uvwxyz]+$/.test(d)) throw new Error('Choisis au moins un mouvement à bloquer.');
  var ancien = e.liaisons.find(function (l) { return l.noeud === noeud; });
  e.liaisons = e.liaisons.filter(function (l) { return l.noeud !== noeud; });
  e.liaisons.push({ id: nouvelId(e, 'l'), noeud: noeud, type: type, ddl: 'uvwxyz'.split('').filter(function (k) { return d.indexOf(k) >= 0; }).join('') });
  return !ancien;
}
export function supprimer3d(e, id) { e.liaisons = e.liaisons.filter(function (l) { return l.id !== id; }); e.charges = e.charges.filter(function (c) { return c.id !== id; }); e.masses = (e.masses || []).filter(function (c) { return c.id !== id; }); }
/* ---------------- masses ajoutées (pour les modes propres seulement) ---------------- */
export const MASSES_3D = { noeud: { nom: 'Masse sur un nœud', unite: 'kg', aide: 'Une machine, un réservoir… posé sur un nœud.' }, poutre: { nom: 'Masse répartie sur une poutre', unite: 'kg/m', aide: 'Un plancher, une cloison… portés par la poutre, par mètre.' } };
/** Pose une masse ; un nouveau clic au même endroit la remplace. Retourne vrai si elle est nouvelle. */
export function poserMasse3d(e, genre, cible, valeur) {
  if (!MASSES_3D[genre]) throw new Error('Masse inconnue.');
  if (!(valeur > 0)) throw new Error('La masse doit être positive.');
  if (genre === 'noeud') noeud3d(e, cible); else poutre3d(e, cible);
  e.masses = e.masses || [];
  var o = { id: null, genre: genre, valeur: valeur }; o[genre] = cible;
  var ancien = e.masses.find(function (c) { return c[genre] === cible; });
  if (ancien) { o.id = ancien.id; e.masses[e.masses.indexOf(ancien)] = o; } else { o.id = nouvelId(e, 'm'); e.masses.push(o); }
  return !ancien;
}
export function texteMasse3d(e, c) { return c.genre === 'noeud' ? 'Masse de ' + frCourt(c.valeur, 5) + ' kg au nœud ' + numN(e, c.noeud) : 'Masse de ' + frCourt(c.valeur, 5) + ' kg/m sur la poutre ' + nomPoutre(e, poutre3d(e, c.poutre)); }
export function poserCharge3d(e, type, cible, v) {
  var o = { id: null, type: type }, d = CHARGES_3D[type];
  if (!d) throw new Error('Charge inconnue.');
  if (d.sur === 'noeud') { noeud3d(e, cible); o.noeud = cible; } else { poutre3d(e, cible); o.poutre = cible; }
  d.champs.forEach(function (c) { var x = v[c[0]] === undefined ? 0 : +v[c[0]]; if (!isFinite(x)) throw new Error(c[1] + ' : écris un nombre.'); o[c[0]] = x; });
  if (type === 'travee') { var L = longueur3d(e, poutre3d(e, cible)); if (!(o.d >= 0 && o.d <= L + 1e-9)) throw new Error('La distance d doit être comprise entre 0 et ' + fr(+L.toPrecision(6)) + ' m.'); }
  if (!d.champs.some(function (c) { return c[0] !== 'd' && o[c[0]]; })) throw new Error('Toutes les composantes sont nulles : la charge ne ferait rien.');
  if (e.type === 'plancher' && (o.Fx || o.Fy || o.Mz || o.qx || o.qy)) throw new Error('Ossature plancher : seules Fz, Mx, My (ou qz) sont possibles.');
  var ancien = e.charges.find(function (c) { return c.type === type && (d.sur === 'noeud' ? c.noeud === cible : c.poutre === cible); });
  if (ancien) { o.id = ancien.id; e.charges[e.charges.indexOf(ancien)] = o; } else { o.id = nouvelId(e, 'c'); e.charges.push(o); }
  return !ancien;
}

/* ---------------- formes de départ (ossatures paramétrées) ---------------- */
function grille3(e, pts, barres, art) {
  var ids = pts.map(function (p) { return ajouterNoeud3d(e, p[0], p[1], p[2]); });
  barres.forEach(function (b) { ajouterPoutre3d(e, ids[b[0]], ids[b[1]], art || b[2] ? { rotA: true, rotB: true } : null); });
  return ids;
}
export const FORMES_3D = {
  portique: { nom: 'Portique spatial', params: [['Lx', 'Longueur suivant x', 6], ['Ly', 'Largeur suivant y', 4], ['H', 'Hauteur', 3]], creer: function (e, p) {
    var pts = [], b = [];
    [[0, 0], [p.Lx, 0], [p.Lx, p.Ly], [0, p.Ly]].forEach(function (q) { pts.push([q[0], q[1], 0], [q[0], q[1], p.H]); });
    [0, 1, 2, 3].forEach(function (i) { b.push([2 * i, 2 * i + 1], [2 * i + 1, 2 * ((i + 1) % 4) + 1]); });
    grille3(e, pts, b);
  } },
  plancher: { nom: 'Plancher (grille de poutres)', type: 'plancher', params: [['Lx', 'Longueur suivant x', 4], ['Ly', 'Largeur suivant y', 3], ['N', 'Travées suivant x', 2], ['M', 'Travées suivant y', 3]], creer: function (e, p) {
    var N = Math.round(p.N), M = Math.round(p.M), pts = [], b = [], k = function (i, j) { return i * (M + 1) + j; };
    if (!(N >= 1 && M >= 1 && N * M <= 400)) throw new Error('Nombre de travées : de 1 à 20 dans chaque sens.');
    for (var i = 0; i <= N; i++) for (var j = 0; j <= M; j++) { pts.push([p.Lx * i / N, p.Ly * j / M, 0]); if (i) b.push([k(i - 1, j), k(i, j)]); if (j) b.push([k(i, j - 1), k(i, j)]); }
    grille3(e, pts, b);
  } },
  equerre: { nom: 'Équerre (console en L)', params: [['L', 'Longueur suivant x', 0.5], ['H', 'Retour suivant y', 0.4]], creer: function (e, p) { grille3(e, [[0, 0, 0], [p.L, 0, 0], [p.L, p.H, 0]], [[0, 1], [1, 2]]); } },
  tour: { nom: 'Tour en treillis', params: [['L', 'Côté de la base', 2], ['H', 'Hauteur d\'un étage', 2], ['N', 'Nombre d\'étages', 3]], creer: function (e, p) {
    var N = Math.round(p.N), pts = [], b = [], c = [[0, 0], [p.L, 0], [p.L, p.L], [0, p.L]];
    if (!(N >= 1 && N <= 20)) throw new Error('Nombre d\'étages : de 1 à 20.');
    for (var i = 0; i <= N; i++) c.forEach(function (q) { pts.push([q[0], q[1], i * p.H]); });
    for (i = 1; i <= N; i++) for (var j = 0; j < 4; j++) { var a = 4 * i + j, s = 4 * i + (j + 1) % 4; b.push([a - 4, a, 1], [a, s, 1], [a - 4, s, 1]); }
    grille3(e, pts, b, true);
  } },
  tripode: { nom: 'Trépied (trois barres)', params: [['R', 'Rayon au sol', 1.5], ['H', 'Hauteur', 2]], creer: function (e, p) {
    var pts = [0, 1, 2].map(function (i) { var a = 2 * Math.PI * i / 3; return [arr3(p.R * Math.cos(a)), arr3(p.R * Math.sin(a)), 0]; }).concat([[0, 0, p.H]]);
    grille3(e, pts, [[0, 3], [1, 3], [2, 3]], true);
  } }
};
export function choisirForme3d(e, cle, params) {
  var f = FORMES_3D[cle], p = {};
  f.params.forEach(function (q) { p[q[0]] = params && params[q[0]] !== undefined ? params[q[0]] : q[2]; if (!(p[q[0]] > 0)) throw new Error(q[1] + ' : la valeur doit être positive.'); });
  var garde = { titre: e.titre, section: e.section, materiau: e.materiau, compteur: e.compteur };
  Object.assign(e, ossature3dVide(), garde, { type: f.type || 'spatiale' });
  f.creer(e, p);
  e.forme = { cle: cle, params: p };
}

/* ---------------- exemples ---------------- */
function exemple3(o) {
  var e = ossature3dVide();
  e.titre = o.titre; e.type = o.type || 'spatiale'; if (o.vue) e.vue = o.vue; e.materiau = o.materiau || materiau3d('S235'); e.timoshenko = !!o.timoshenko; e.poids = !!o.poids;
  var ids = o.noeuds.map(function (q) { return ajouterNoeud3d(e, q[0], q[1], q[2] || 0); });
  o.poutres.forEach(function (q) { var id = ajouterPoutre3d(e, ids[q[0] - 1], ids[q[1] - 1]); modifierPoutre3d(e, id, Object.assign({ section: q[2] || o.section }, q[3] || {})); });
  e.section = JSON.parse(JSON.stringify(o.section));
  (o.liaisons || []).forEach(function (l) { poserLiaison3d(e, ids[l[0] - 1], l[1], l[2]); });
  (o.charges || []).forEach(function (c) { poserCharge3d(e, c[0], c[0] === 'force' ? ids[c[1] - 1] : e.poutres[c[1] - 1].id, c[2]); });
  return e;
}
var perso3 = function (E, G, nom, source, rho) { return { code: null, nom: nom, E: E, G: G, rho: rho || 7850, sigmaE: null, resistance: null, source: source }; };
export const EXEMPLES_3D = [
  { nom: 'Portique de hangar', aide: 'quatre poteaux HEA 200, traverses IPE 300, neige sur deux traverses et vent', creer: function () {
    return exemple3({ titre: 'Portique de hangar', section: { type: 'profil', nom: 'HEA 200' }, poids: true,
      noeuds: [[0, 0, 0], [0, 0, 4], [6, 0, 0], [6, 0, 4], [6, 5, 0], [6, 5, 4], [0, 5, 0], [0, 5, 4]],
      poutres: [[1, 2], [3, 4], [5, 6], [7, 8], [2, 4, { type: 'profil', nom: 'IPE 300' }], [4, 6, { type: 'profil', nom: 'IPE 300' }], [6, 8, { type: 'profil', nom: 'IPE 300' }], [8, 2, { type: 'profil', nom: 'IPE 300' }]],
      liaisons: [[1, 'encastrement'], [3, 'encastrement'], [5, 'encastrement'], [7, 'encastrement']],
      charges: [['repartie', 5, { qz: -4500 }], ['repartie', 7, { qz: -4500 }], ['force', 2, { Fy: 3000 }], ['force', 4, { Fy: 3000 }]] });
  } },
  { nom: 'Mezzanine en bois', aide: 'cinq solives C24 sur deux poutres, appuis aux quatre coins, 1,5 kN/m²', creer: function () {
    // solives 75 × 200 tous les 0,6 m, portée 3 m ; poutres porteuses 100 × 220 ; charge d'exploitation
    // d'un logement qk = 1,5 kN/m² (NF EN 1991-1-1/NA, tableau 6.2, catégorie A) : 1500 N/m² × largeur reprise
    var n = [], p = [], c = [], porteuse = { type: 'rect', h: 220, b: 100 };
    for (var i = 0; i <= 4; i++) {
      n.push([i * 0.6, 0], [i * 0.6, 3]); p.push([2 * i + 1, 2 * i + 2]);
      c.push(['repartie', p.length, { qz: -1500 * (i === 0 || i === 4 ? 0.3 : 0.6) }]);
      if (i < 4) p.push([2 * i + 1, 2 * i + 3, porteuse], [2 * i + 2, 2 * i + 4, porteuse]);
    }
    return exemple3({ titre: 'Mezzanine en bois', type: 'plancher', section: { type: 'rect', h: 200, b: 75 }, materiau: materiau3d('C24'), noeuds: n, poutres: p, liaisons: [[1, 'appui'], [2, 'appui'], [9, 'appui'], [10, 'appui']], charges: c });
  } },
  { nom: 'Équerre de balcon', aide: 'console en L, flexion et torsion (S11 du manuel)', creer: function () {
    return exemple3({ titre: 'Équerre (S11)', section: { type: 'carre', c: 40 }, materiau: perso3(200000, 200000 / 2.6, 'Acier du manuel S11', 'manuel d\'exercices RDM – Ossatures, S11'),
      noeuds: [[0, 0, 0], [0.5, 0, 0], [0.5, 0.4, 0]], poutres: [[1, 2], [2, 3]], liaisons: [[1, 'encastrement']], charges: [['force', 3, { Fz: -3000 }]] });
  } },
  { nom: 'Ossature spatiale (Ex. 5)', aide: 'exemple 5 du manuel RDM 7, rectangles pleins, Timoshenko', creer: function () {
    var r = function (h) { return { type: 'rect', h: h, b: 300 }; };
    return exemple3({ titre: 'Ossature spatiale (exemple 5 du manuel)', section: r(600), timoshenko: true, materiau: perso3(100000, +(100000 / 2 / 1.2987).toPrecision(6), 'Matériau de l’exemple 5', 'manuel d\'exercices RDM – Ossatures, exemple 5'),
      noeuds: [[0, 0, 0], [0, 0, 4], [0, 8, 4], [0, 11, 4], [3, 8, 4], [3, 8, 0]], poutres: [[1, 2, r(600), { phi: 90 }], [2, 3], [3, 4], [3, 5, r(500)], [5, 6, r(800)]],
      liaisons: [[1, 'encastrement'], [6, 'encastrement']], charges: [['force', 4, { Fz: -10000 }]] });
  } },
  { nom: 'Plancher (Ex. 4)', aide: 'exemple 4 du manuel RDM 7 (Weaver et Gere), ossature plancher', creer: function () {
    return exemple3({ titre: 'Plancher (exemple 4 du manuel)', type: 'plancher', section: { type: 'quelconque3d', A: 100, Iy: 1e5, Iz: 1e5, J: 2e5 }, materiau: perso3(200000, 80000, 'Matériau de l’exemple 4', 'manuel d\'exercices RDM – Ossatures, exemple 4'),
      noeuds: [[0, 0], [6, 0], [10, 0], [6, 4], [2, 4], [6, 8]], poutres: [[1, 2], [2, 3], [2, 4], [4, 6], [5, 4]],
      liaisons: [[1, 'encastrement'], [3, 'encastrement'], [5, 'encastrement'], [6, 'encastrement']],
      charges: [['force', 2, { Fz: 50000, My: 100000 }], ['travee', 1, { d: 3, Fz: -150000 }], ['repartie', 5, { qz: -75000 }]] });
  } },
  { nom: 'Treillis spatial (E10)', aide: 'exercice E10 du manuel RDM 7, neuf barres articulées', creer: function () {
    var pet = { type: 'quelconque3d', A: 100, Iy: 1e4, Iz: 1e4, J: 1e4 }, gros = { type: 'quelconque3d', A: 200, Iy: 2e4, Iz: 2e4, J: 2e4 }, art = { rotA: true, rotB: true };
    return exemple3({ titre: 'Treillis spatial (E10 du manuel)', vue: { az: 125, el: 25 }, section: gros, materiau: perso3(80000, +(80000 / 2.6).toPrecision(6), 'Matériau de l’exercice E10', 'manuel d\'exercices RDM – Ossatures, E10'),
      noeuds: [[3, 0, 0], [0, 0, 3], [-3, 0, 0], [3, 5, 0], [-3, 5, 0], [0, 5, -3]],
      poutres: [[4, 5, pet, art], [4, 6, pet, art], [5, 6, pet, art], [1, 4, gros, art], [1, 6, gros, art], [3, 5, gros, art], [3, 6, gros, art], [2, 4, gros, art], [2, 5, gros, art]],
      liaisons: [[1, 'rotule'], [2, 'rotule'], [3, 'rotule']], charges: [['force', 6, { Fx: 48000, Fy: 24000, Fz: -24000 }], ['travee', 4, { d: 2.5, Fz: -24000 }], ['repartie', 1, { qz: 24000 }]] });
  } },
  { nom: 'Console mince qui déverse (F4)', aide: 'exercice F4 du manuel RDM 7 : une lame de 100 × 6 mm se couche et tourne (onglet Flambement)', creer: function () {
    return exemple3({ titre: 'Déversement d’une console (F4 du manuel)', vue: { az: 25, el: 50 }, section: { type: 'rect', h: 100, b: 6 }, materiau: perso3(200000, +(200000 / 2.6).toPrecision(6), 'Acier du manuel F4', 'manuel d\'exercices RDM – Ossatures, F4'),
      noeuds: [[0, 0, 0], [0, 1.2, 0]], poutres: [[1, 2]], liaisons: [[1, 'encastrement']], charges: [['force', 2, { Fz: -100 }]] });
  } },
  { nom: 'Console et masses (D8)', aide: 'exercice D8 du manuel RDM 7 : masse de 2 kg au bout et 4 kg/m le long (onglet Modes propres)', creer: function () {
    var e = exemple3({ titre: 'Console avec masses (D8 du manuel)', poids: true, section: { type: 'rect', h: 10, b: 100 }, materiau: perso3(200000, +(200000 / 2.6).toPrecision(6), 'Acier du manuel D8', 'manuel d\'exercices RDM – Ossatures, D8', 7800),
      noeuds: [[0, 0, 0], [0.8, 0, 0]], poutres: [[1, 2]], liaisons: [[1, 'encastrement']] });
    poserMasse3d(e, 'noeud', e.noeuds[1].id, 2); poserMasse3d(e, 'poutre', e.poutres[0].id, 4);
    return e;
  } }
];

/* ---------------- calcul ---------------- */
/** Ce qui manque pour calculer, ou ''. */
export function manque3d(e) {
  if (e.noeuds.length < 2) return 'Ajoute au moins deux nœuds.';
  if (!e.poutres.length) return 'Ajoute au moins une poutre entre deux nœuds.';
  if (!e.liaisons.length) return 'Pose au moins une liaison (étape Liaisons).';
  if (!e.charges.length && !e.poids) return 'Pose au moins une charge, ou coche le poids propre.';
  return '';
}
/** Modèle du moteur (unités SI) et calcul. */
/** Modèle du moteur (unités SI), sans le calcul. */
export function modele3d(e) {
  var idx = {}; e.noeuds.forEach(function (n, i) { idx[n.id] = i; });
  var mat = e.materiau, P = e.poutres.map(function (p) {
    var s = sectionSpatiale(p.section), G = mat.G * 1e6;
    var t = e.timoshenko && s.kY ? { GAkY: G * s.A * s.kY, GAkZ: G * s.A * s.kZ } : {};
    return Object.assign({ a: idx[p.a], b: idx[p.b], rotA: p.rotA, rotB: p.rotB, phi: (p.phi || 0) * Math.PI / 180, E: mat.E * 1e6, G: G, A: s.A, Iy: s.Iy, Iz: s.Iz, J: s.J, Iw: s.Iw, rho: mat.rho, vY: s.vY, vZ: s.vZ, rond: s.rond }, t);
  });
  var L = e.liaisons.map(function (l) { var o = { n: idx[l.noeud] }; l.ddl.split('').forEach(function (k) { o[{ u: 'u', v: 'v', w: 'w', x: 'tx', y: 'ty', z: 'tz' }[k]] = {}; }); return o; });
  if (e.type === 'plancher') e.noeuds.forEach(function (n, i) { var o = L.find(function (q) { return q.n === i; }); if (!o) { o = { n: i }; L.push(o); } o.u = {}; o.v = {}; o.tz = {}; });
  var C = e.charges.map(function (c) {
    if (c.type === 'force') return { type: 'force', n: idx[c.noeud], F: [c.Fx, c.Fy, c.Fz], M: [c.Mx, c.My, c.Mz] };
    var ip = e.poutres.findIndex(function (p) { return p.id === c.poutre; });
    if (c.type === 'repartie') return { type: 'repartie', p: ip, q1: [c.qx, c.qy, c.qz] };
    return { type: 'travee', p: ip, d: c.d, F: [c.Fx, c.Fy, c.Fz] };
  });
  if (e.poids) C.push({ type: 'poids' });
  var Ms = (e.masses || []).map(function (c) { return c.genre === 'noeud' ? { n: idx[c.noeud], M: c.valeur } : { p: e.poutres.findIndex(function (p) { return p.id === c.poutre; }), m: c.valeur }; });
  return { g: 10, plancher: e.type === 'plancher', idx: idx, noeuds: e.noeuds.map(function (n) { return { x: n.x, y: n.y, z: n.z }; }), poutres: P, liaisons: L, charges: C, masses: Ms };
}
export function resoudre3d(e) {
  var m = manque3d(e);
  if (m) return { ok: false, message: m, manque: true };
  var mo = modele3d(e), idx = mo.idx, r = calculerSpatiale(mo);
  if (!r.ok) return r;
  // plancher : seules les liaisons posées par l'élève donnent une réaction (les blocages dans le plan sont automatiques)
  if (e.type === 'plancher') r.reactions = r.reactions.filter(function (q) { return e.liaisons.some(function (l) { return idx[l.noeud] === q.n; }); });
  r.timoshenkoPartiel = e.timoshenko && e.poutres.some(function (p) { return !sectionSpatiale(p.section).kY; });
  r.dMax = maxDeplacement(e, r); r.sMax = maxContrainte(e, r);
  return r;
}
/** Flambement sous les charges de l'étude (r : résultat de resoudre3d). */
export function flambement3d(e, r) {
  if (!r || !r.ok) return { ok: false, message: r ? r.message : 'Calcul impossible.' };
  if (e.type === 'plancher') return { ok: false, message: 'Ossature plancher : les poutres ne peuvent pas bouger dans le plan horizontal, elles ne peuvent donc ni flamber ni déverser. Passe en ossature spatiale pour l\'étudier.' };
  return flambementSpatial(modele3d(e), r, { nb: 3, rotations: e.rotations === 'petites' ? 'petites' : 'moderees' });
}
/** Modes propres : il suffit des poutres et des liaisons (les charges ne comptent pas). */
export function modes3d(e) {
  var m = manque3d(e);
  if (m && !/charge/.test(m)) return { ok: false, message: m };
  return modesSpatiaux(modele3d(e), { nb: 6 });
}
export function phraseFlambement3d(f) {
  var l = f.modes[0].lambda;
  return 'Coefficient critique λ = ' + frCourt(l, 4) + ' : l\'ossature flambe si toutes les charges sont multipliées par ' + frCourt(l, 4) + '.' + (l < 1 ? ' Elle flambe déjà sous les charges posées !' : '');
}
export function phraseModes3d(r) {
  var q = r.modes.find(function (x) { return !x.rigide; });
  return q ? 'Première fréquence propre : ' + frCourt(q.f, 4) + ' Hz (période ' + frCourt(1 / q.f, 3) + ' s).' : 'L\'ossature peut bouger sans se déformer : pas de fréquence propre.';
}
function maxDeplacement(e, r) {
  var b = { d: -1 };
  r.poutres.forEach(function (p, i) { var x = r.extremes[i].d; if (x.max > b.d) b = { d: x.max, poutre: e.poutres[i].id, x: x.xmax }; });
  r.noeuds.forEach(function (n, i) { var d = Math.hypot(n.u, n.v, n.w); if (d >= b.d - 1e-15) b = { d: d, noeud: e.noeuds[i].id }; });
  return b;
}
function maxContrainte(e, r) {
  var b = null;
  r.extremes.forEach(function (x, i) { if (!x.sigma) return; [['max', 'xmax'], ['min', 'xmin']].forEach(function (k) { var v = x.sigma[k[0]]; if (!b || Math.abs(v) > Math.abs(b.s)) b = { s: v, poutre: e.poutres[i].id, x: x.sigma[k[1]] }; }); });
  return b;
}

/* ---------------- grandeurs et textes ---------------- */
// [nom, unité, facteur d'affichage, axe local du dessin]
export const GRANDEURS_3D = { N: ['Effort normal N', 'N', 1, 'Y'], TY: ['Effort tranchant TY', 'N', 1, 'Y'], TZ: ['Effort tranchant TZ', 'N', 1, 'Z'], Mt: ['Moment de torsion Mt', 'N·m', 1, 'Y'], MfY: ['Moment fléchissant MfY', 'N·m', 1, 'Z'], MfZ: ['Moment fléchissant MfZ', 'N·m', 1, 'Y'], sigma: ['Contrainte normale maximale', 'MPa', 1e-6, 'Y'] };
/** Ordre de grandeur des forces (N) ou des moments (N·m) du calcul : sert à effacer les restes d'arrondi. */
export function reference3d(r, g) {
  var b = r.bilan.ref, f = Math.max(b[0], b[1], b[2], 1e-30);
  if (g === 'N' || g === 'TY' || g === 'TZ' || g === 'F') return f;
  if (g === 'sigma') return Math.max(1e-30, Math.abs(r.sMax ? r.sMax.s : 0));
  return Math.max(b[3], b[4], b[5], 1e-30);
}
/** Valeur nettoyée : un reste d'arrondi (moins d'un milliardième de l'ordre de grandeur) devient 0, sans signe. */
export function propre3d(r, g, v) { return Math.abs(v) <= 1e-9 * reference3d(r, g) ? 0 : v; }
export function valeur3d(r, i, x, g) { var v = valeurSpatiale(r, i, x); return g === 'sigma' ? (Math.abs(v.sMax) >= Math.abs(v.sMin) ? v.sMax : v.sMin) : v[g]; }
var mm3 = function (v) { return frCourt(v * 1e3, 4) + ' mm'; };
var ou3 = function (e, b) { return b.noeud ? 'au nœud ' + numN(e, b.noeud) : 'sur la poutre ' + nomPoutre(e, poutre3d(e, b.poutre)) + ' à ' + frCourt(b.x, 3) + ' m de ' + numN(e, poutre3d(e, b.poutre).a); };
export function phrase3d(e, r) {
  var t = 'Déplacement maximal ' + mm3(r.dMax.d) + ' ' + ou3(e, r.dMax) + '.';
  if (r.sMax) t += ' Contrainte maximale ' + frCourt(r.sMax.s / 1e6, 4) + ' MPa ' + ou3(e, r.sMax) + (e.materiau.sigmaE ? ' (limite ' + fr(e.materiau.sigmaE) + ' MPa)' : '') + '.';
  return t;
}
export function texteReaction3d(e, q, r) {
  var p = function (g) { return function (v) { return frCourt(r ? propre3d(r, g, v) : (Math.abs(v) < 1e-9 ? 0 : v), 5); }; }, t = 'F = (' + q.F.map(p('F')).join(' ; ') + ') N';
  if (q.M.some(function (v) { return (r ? propre3d(r, 'M', v) : v) && Math.abs(v) > 1e-6; })) t += ', M = (' + q.M.map(p('M')).join(' ; ') + ') N·m';
  return t;
}
export function lignes3d(e, r) {
  var l = [['Déplacement maximal', mm3(r.dMax.d), ou3(e, r.dMax)]];
  if (r.sMax) l.push(['Contrainte maximale', frCourt(r.sMax.s / 1e6, 4) + ' MPa', ou3(e, r.sMax)]);
  r.reactions.forEach(function (q) { l.push(['Réaction au nœud ' + (q.n + 1), texteReaction3d(e, q, r), '']); });
  var b = r.bilan, petit = 1e-6 * Math.max.apply(null, b.ref.concat([1]));
  l.push(['Équilibre', b.reste.slice(0, 3).every(function (v) { return Math.abs(v) <= petit; }) ? 'charges et réactions s\'équilibrent' : 'écart ' + b.reste.slice(0, 3).map(function (v) { return frCourt(v, 3); }).join(' ; ') + ' N', 'somme des forces ' + b.charges.slice(0, 3).map(function (v) { return frCourt(Math.abs(v) < petit ? 0 : v, 5); }).join(' ; ') + ' N']);
  l.push(['Degré d\'hyperstaticité', String(r.hyper), r.hyper === 0 ? 'isostatique' : (r.hyper > 0 ? 'hyperstatique' : '')]);
  return l;
}
export function texteLiaison3d(l) {
  var d = LIAISONS_3D[l.type];
  return (d ? d.nom : 'Liaison') + ' (bloque : ' + l.ddl.split('').map(function (k) { return { u: 'u', v: 'v', w: 'w', x: 'θx', y: 'θy', z: 'θz' }[k]; }).join(', ') + ')';
}
export function texteCharge3d(e, c) {
  var d = CHARGES_3D[c.type], comp = d.champs.filter(function (q) { return q[0] !== 'd' && c[q[0]]; }).map(function (q) { return q[1] + ' = ' + frCourt(c[q[0]], 5) + ' ' + q[2]; }).join(', ');
  if (c.type === 'force') return 'Force au nœud ' + numN(e, c.noeud) + ' : ' + comp;
  var p = poutre3d(e, c.poutre);
  return (c.type === 'repartie' ? 'Charge répartie sur la poutre ' : 'Force sur la poutre ') + nomPoutre(e, p) + (c.type === 'travee' ? ' à ' + frCourt(c.d, 4) + ' m' : '') + ' : ' + comp;
}
export function decrire3d(e) {
  var t = [TYPES_3D[e.type].nom + ' : ' + e.noeuds.length + ' nœuds, ' + e.poutres.length + ' poutres. Matériau : ' + e.materiau.nom + ' (E = ' + frCourt(e.materiau.E, 6) + ' MPa, G = ' + frCourt(e.materiau.G, 5) + ' MPa).'];
  e.poutres.forEach(function (p) {
    var s; try { s = sectionSpatiale(p.section).description; } catch (err) { s = 'section à revoir'; }
    t.push('Poutre ' + nomPoutre(e, p) + ' : ' + frCourt(longueur3d(e, p), 4) + ' m, ' + s + (p.phi ? ', tournée de ' + fr(p.phi) + '°' : '') + (p.rotA || p.rotB ? ', rotule ' + (p.rotA && p.rotB ? 'aux deux bouts' : (p.rotA ? 'au départ' : 'à l\'arrivée')) : '') + '.');
  });
  e.liaisons.forEach(function (l) { t.push('Nœud ' + numN(e, l.noeud) + ' : ' + texteLiaison3d(l).toLowerCase() + '.'); });
  e.charges.forEach(function (c) { t.push(texteCharge3d(e, c) + '.'); });
  if (e.poids) t.push('Poids propre compté (g = 10 m/s²).');
  (e.masses || []).forEach(function (c) { t.push(texteMasse3d(e, c) + ' (modes propres seulement).'); });
  return t;
}
/** Phrase à annoncer après une modification. */
export function annoncer3d(avant, apres) {
  var d = function (k, a, b) { return apres[k].length - avant[k].length === 1 ? a : (avant[k].length - apres[k].length === 1 ? b : ''); };
  return d('noeuds', 'Nœud ' + apres.noeuds.length + ' ajouté.', 'Nœud supprimé.') || d('poutres', 'Poutre ' + (apres.poutres.length ? nomPoutre(apres, apres.poutres[apres.poutres.length - 1]) : '') + ' ajoutée.', 'Poutre supprimée.') || d('liaisons', 'Liaison posée.', 'Liaison supprimée.') || d('charges', 'Charge posée.', 'Charge supprimée.') || '';
}

/* ---------------- fichier ---------------- */
export function versFichier3d(e) { return JSON.stringify(Object.assign({}, e, { format: FORMAT_3D, version: 1 }), null, 1); }
export function depuisFichier3d(t) {
  var o; try { o = typeof t === 'string' ? JSON.parse(t) : t; } catch (err) { throw new Error('Ce fichier n\'est pas une étude RDM Lycée.'); }
  if (!o || o.format !== FORMAT_3D) throw new Error('Ce fichier n\'est pas une ossature 3D de RDM Lycée.');
  var e = Object.assign(ossature3dVide(), o);
  e.noeuds.forEach(function (n) { ['x', 'y', 'z'].forEach(function (k) { if (!isFinite(n[k])) throw new Error('Fichier abîmé : coordonnée invalide.'); }); });
  e.poutres.forEach(function (p) { noeud3d(e, p.a); noeud3d(e, p.b); sectionSpatiale(p.section); });
  return e;
}
export { SECTIONS_3D, PROFILES };
