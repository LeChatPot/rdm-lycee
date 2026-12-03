/* =====================================================================
   Sections dessinées – étude : contours, formes toutes prêtes, efforts,
   décomposition en rectangles, fichier, descriptions. Chaque opération
   modifie l'étude reçue ou lève une erreur en français. Sans DOM.
   Longueurs en mm ; efforts en N et N·m.
   ===================================================================== */
import { PROFILES } from '../moteur/sections.js';
import { fr, frCourt } from '../modele/nombres.js';
import { verifierSection, caracteristiques, enveloppe, ligneBrisee } from './geometrie.js';

export const FORMAT_SECTION = 'rdm-lycee-section', CLE_SECTIONS = 'rdm-lycee-sections';
export const EFFORTS = { N: ['Effort normal N', 'N'], Mz: ['Moment Mfz (flexion verticale)', 'N·m'], Ty: ['Effort tranchant Ty (vertical)', 'N'], My: ['Moment Mfy (flexion horizontale)', 'N·m'], Tz: ['Effort tranchant Tz (horizontal)', 'N'], Mt: ['Moment de torsion Mt', 'N·m'] };
export function sectionVide() { return { format: FORMAT_SECTION, version: 1, titre: '', forme: null, contours: [], efforts: { N: 0, Mz: 1000, Ty: 0, My: 0, Tz: 0, Mt: 0 }, reference: null }; }
function poly(l, trou) { var c = { type: 'poly', pts: l.map(function (p) { return { x: p[0], y: p[1], r: p[2] || 0 }; }) }; if (trou) c.trou = true; return c; }
function rectangle(x, y, b, h, r, trou) { return poly([[x, y, r], [x + b, y, r], [x + b, y + h, r], [x, y + h, r]], trou); }
function cercle(x, y, r, trou) { var c = { type: 'cercle', x: x, y: y, r: r }; if (trou) c.trou = true; return c; }
function contourI(h, bs, tfs, bi, tfi, tw, r) { return [poly([[-bi / 2, 0], [bi / 2, 0], [bi / 2, tfi], [tw / 2, tfi, r], [tw / 2, h - tfs, r], [bs / 2, h - tfs], [bs / 2, h], [-bs / 2, h], [-bs / 2, h - tfs], [-tw / 2, h - tfs, r], [-tw / 2, tfi, r], [-bi / 2, tfi]])]; }
/** params : [clé, libellé, valeur, 0 permis ?]. */
export const FORMES_SECTION = {
  rect: { nom: 'Rectangle', params: [['b', 'Largeur b', 75], ['h', 'Hauteur h', 200], ['r', 'Rayon des coins', 0, true]], creer: function (p) { return [rectangle(-p.b / 2, 0, p.b, p.h, p.r)]; } },
  rond: { nom: 'Rond', params: [['D', 'Diamètre D', 60]], creer: function (p) { return [cercle(0, p.D / 2, p.D / 2)]; } },
  tube_rond: { nom: 'Tube rond', params: [['D', 'Diamètre extérieur D', 80], ['t', 'Épaisseur t', 5]], creer: function (p) { if (2 * p.t >= p.D) throw new Error('Tube : l\'épaisseur est trop grande.'); return [cercle(0, p.D / 2, p.D / 2), cercle(0, p.D / 2, p.D / 2 - p.t, true)]; } },
  tube: { nom: 'Tube rectangulaire', params: [['b', 'Largeur b', 60], ['h', 'Hauteur h', 100], ['t', 'Épaisseur t', 5], ['r', 'Rayon extérieur', 10, true]], creer: function (p) { if (2 * p.t >= Math.min(p.b, p.h)) throw new Error('Tube : l\'épaisseur est trop grande.'); return [rectangle(-p.b / 2, 0, p.b, p.h, p.r), rectangle(-p.b / 2 + p.t, p.t, p.b - 2 * p.t, p.h - 2 * p.t, Math.max(0, p.r - p.t), true)]; } },
  I: { nom: 'I', params: [['h', 'Hauteur h', 200], ['b', 'Largeur b', 100], ['tw', 'Épaisseur de l\'âme tw', 6], ['tf', 'Épaisseur des ailes tf', 9], ['r', 'Rayon des congés r', 0, true]], creer: function (p) { return contourI(p.h, p.b, p.tf, p.b, p.tf, p.tw, p.r); } },
  I2: { nom: 'I à ailes inégales', params: [['h', 'Hauteur h', 250], ['bs', 'Largeur aile sup.', 100], ['tfs', 'Épaisseur aile sup.', 20], ['bi', 'Largeur aile inf.', 200], ['tfi', 'Épaisseur aile inf.', 20], ['tw', 'Épaisseur de l\'âme tw', 12], ['r', 'Rayon des congés r', 0, true]], creer: function (p) { return contourI(p.h, p.bs, p.tfs, p.bi, p.tfi, p.tw, p.r); } },
  T: { nom: 'T', params: [['h', 'Hauteur h', 150], ['b', 'Largeur de l\'aile b', 100], ['tw', 'Épaisseur de l\'âme tw', 10], ['tf', 'Épaisseur de l\'aile tf', 15], ['r', 'Rayon des congés r', 0, true]], creer: function (p) { return [poly([[-p.tw / 2, 0], [p.tw / 2, 0], [p.tw / 2, p.h - p.tf, p.r], [p.b / 2, p.h - p.tf], [p.b / 2, p.h], [-p.b / 2, p.h], [-p.b / 2, p.h - p.tf], [-p.tw / 2, p.h - p.tf, p.r]])]; } },
  U: { nom: 'U', params: [['h', 'Hauteur h', 100], ['b', 'Largeur b', 100], ['tw', 'Épaisseur des ailes', 20], ['tf', 'Épaisseur du fond', 20], ['r', 'Rayon des congés r', 0, true]], creer: function (p) { return [poly([[-p.b / 2, 0], [p.b / 2, 0], [p.b / 2, p.h], [p.b / 2 - p.tw, p.h], [p.b / 2 - p.tw, p.tf, p.r], [-p.b / 2 + p.tw, p.tf, p.r], [-p.b / 2 + p.tw, p.h], [-p.b / 2, p.h]])]; } },
  L: { nom: 'Cornière (L)', params: [['a', 'Grande aile a', 70], ['b', 'Petite aile b', 50], ['t', 'Épaisseur t', 7], ['r', 'Rayon intérieur r', 7, true], ['r1', 'Rayon des bouts r1', 3.5, true]], creer: function (p) { return [poly([[0, 0], [p.b, 0], [p.b, p.t, p.r1], [p.t, p.t, p.r], [p.t, p.a, p.r1], [0, p.a]])]; } },
  Z: { nom: 'Z', params: [['h', 'Hauteur h', 200], ['b', 'Largeur d\'une aile b', 120], ['t', 'Épaisseur t', 20]], creer: function (p) { return [poly([[0, 0], [p.b, 0], [p.b, p.h - p.t], [2 * p.b - p.t, p.h - p.t], [2 * p.b - p.t, p.h], [p.b - p.t, p.h], [p.b - p.t, p.t], [0, p.t]])]; } },
  triangle: { nom: 'Triangle', params: [['b', 'Base b', 100], ['h', 'Hauteur h', 120]], creer: function (p) { return [poly([[-p.b / 2, 0], [p.b / 2, 0], [0, p.h]])]; } }
};
/** Section d'un profilé du commerce, avec ses congés. */
export function contoursProfil(nom) { var p = PROFILES[nom]; if (!p) throw new Error('Profilé inconnu : ' + nom); return contourI(p[0], p[1], p[3], p[1], p[3], p[2], p[4]); }
export function choisirForme(e, cle, params) {
  var f = FORMES_SECTION[cle], v = {};
  if (!f) throw new Error('Forme inconnue.');
  f.params.forEach(function (q) { var x = params && params[q[0]] !== undefined ? params[q[0]] : q[2]; if (!isFinite(x) || x < 0 || (!q[3] && !(x > 0))) throw new Error(q[1] + ' : la valeur doit être ' + (q[3] ? 'positive ou nulle.' : 'plus grande que 0.')); v[q[0]] = x; });
  var c = f.creer(v), m = verifierSection({ contours: c });
  if (m) throw new Error('Dimensions impossibles. ' + m);
  e.contours = c; e.forme = { cle: cle, params: v };
}
export function choisirProfil(e, nom) { e.contours = contoursProfil(nom); e.forme = null; if (!e.titre) e.titre = nom; }
/** Tracé libre : contour vide, les points s'ajoutent un à un. */
export function tracerLibre(e) { e.contours = [{ type: 'poly', pts: [] }]; e.forme = null; }
function contour(e, k) { var c = e.contours[k]; if (!c) throw new Error('Contour introuvable.'); return c; }
function arrondi10(v) { return +(+v).toPrecision(10); }
export function ajouterPoint(e, k, x, y, rang) {
  var c = contour(e, k);
  if (c.type !== 'poly') throw new Error('Un cercle n\'a pas de points : modifie son rayon.');
  if (c.pts.some(function (p) { return Math.hypot(p.x - x, p.y - y) < 1e-6; })) throw new Error('Il y a déjà un point ici.');
  e.forme = null;
  c.pts.splice(rang === undefined ? c.pts.length : rang, 0, { x: arrondi10(x), y: arrondi10(y), r: 0 });
}
export function modifierPoint(e, k, i, v) {
  var c = contour(e, k), p = c.type === 'cercle' ? c : c.pts[i];
  if (!p) throw new Error('Point introuvable.');
  ['x', 'y', 'r'].forEach(function (q) { if (v[q] === undefined) return; if (!isFinite(v[q])) throw new Error('Il manque une valeur.'); if (q === 'r' && (v.r < 0 || (c.type === 'cercle' && !(v.r > 0)))) throw new Error('Rayon : la valeur doit être plus grande que 0.'); p[q] = arrondi10(v[q]); });
  e.forme = null;
}
export function supprimerPoint(e, k, i) { var c = contour(e, k); if (c.pts.length <= 3 && !c.trou) throw new Error('Il faut garder au moins trois points.'); c.pts.splice(i, 1); e.forme = null; if (c.pts.length < 3) e.contours.splice(k, 1); }
/** Trou au milieu de la section, au cinquième de sa taille ; l'élève le place ensuite. */
export function ajouterTrou(e, genre) {
  if (verifierSection(e)) throw new Error('Termine d\'abord le contour.');
  var b = enveloppe(e), d = Math.min(b.x1 - b.x0, b.y1 - b.y0) / 5, c = caracteristiques(e), x = Math.round(c.x), y = Math.round(c.y), t = Math.max(1, Math.round(d));
  e.contours.push(genre === 'cercle' ? cercle(x, y, t / 2, true) : rectangle(x - t / 2, y - t / 2, t, t, 0, true));
  e.forme = null;
}
export function supprimerTrou(e, k) { if (!contour(e, k).trou) throw new Error('Ce n\'est pas un trou.'); e.contours.splice(k, 1); e.forme = null; }
/** Quart de tour (sens trigonométrique) ou symétrie gauche-droite. */
export function transformer(e, genre) {
  if (!e.contours.length) throw new Error('Dessine d\'abord une section.');
  e.contours.forEach(function (c) { (c.type === 'cercle' ? [c] : c.pts).forEach(function (p) { var x = p.x, y = p.y; if (genre === 'tourner') { p.x = arrondi10(-y) || 0; p.y = x; } else if (genre === 'retourner') p.y = arrondi10(-y) || 0; else p.x = arrondi10(-x) || 0; }); });
  e.forme = null;
}
export function definirEffort(e, k, v) { if (!EFFORTS[k]) throw new Error('Effort inconnu.'); if (typeof v !== 'number' || !isFinite(v)) throw new Error('Il manque une valeur : ' + EFFORTS[k][0] + '.'); e.efforts[k] = v; }
export function garderReferenceSection(e, r) { e.reference = r ? { titre: String(r.titre || 'section A'), A: +r.A, Iz: +r.Iz, Iy: +r.Iy, J: r.J > 0 ? +r.J : null, WelZ: +r.WelZ, masse: null } : null; }

/** Décomposition d'un contour à côtés horizontaux et verticaux en rectangles (de bas en haut) ; null sinon. */
export function rectanglesDe(s) {
  var L = [];
  for (var k = 0; k < s.contours.length; k++) {
    var c = s.contours[k];
    if (c.type !== 'poly') return null;
    for (var i = 0; i < c.pts.length; i++) { var p = c.pts[i], q = c.pts[(i + 1) % c.pts.length]; if (p.r > 0 || (Math.abs(p.x - q.x) > 1e-9 && Math.abs(p.y - q.y) > 1e-9)) return null; if (Math.abs(p.x - q.x) < 1e-9) L.push({ x: p.x, y0: Math.min(p.y, q.y), y1: Math.max(p.y, q.y) }); }
  }
  var ys = [];
  s.contours.forEach(function (c) { c.pts.forEach(function (p) { ys.push(p.y); }); });
  ys = ys.sort(function (a, b) { return a - b; }).filter(function (v, i, t) { return i === 0 || v - t[i - 1] > 1e-9; });
  var r = [];
  for (i = 0; i + 1 < ys.length; i++) {
    var m = (ys[i] + ys[i + 1]) / 2, xs = L.filter(function (v) { return v.y0 < m && v.y1 > m; }).map(function (v) { return v.x; }).sort(function (a, b) { return a - b; });
    for (var j = 0; j + 1 < xs.length; j += 2) {
      var d = r.find(function (z) { return Math.abs(z.x - xs[j]) < 1e-9 && Math.abs(z.b - (xs[j + 1] - xs[j])) < 1e-9 && Math.abs(z.y + z.h - ys[i]) < 1e-9; });
      if (d) d.h = arrondi10(ys[i + 1] - d.y); else r.push({ x: xs[j], y: ys[i], b: arrondi10(xs[j + 1] - xs[j]), h: arrondi10(ys[i + 1] - ys[i]) });
    }
  }
  return r;
}
/** Section utilisable par Flexion et Ossatures (flexion verticale). contours : le tracé exact, pour y revenir.
    trace : contours en lignes brisées autour de G (mm), pour le croquis des autres pages. */
export function versDefinition(e, c) {
  var trace = e.contours.map(function (q) { return ligneBrisee(q, 6).map(function (p) { return [+(p.x - c.x).toFixed(2), +(p.y - c.y).toFixed(2)]; }); });
  return { type: 'quelconque', nom: e.titre || 'Section dessinée', A: arrondi10(c.A / 100), Iz: arrondi10(c.Iz / 1e4), Iy: arrondi10(c.Iy / 1e4), Iyz: arrondi10((c.Iyz || 0) / 1e4), vsup: arrondi10(c.haut), vinf: arrondi10(c.bas), trace: trace, contours: JSON.parse(JSON.stringify(e.contours)) };
}

/** Étude de section tirée d'une définition de Flexion ou d'Ossatures. */
export function depuisDefinition(d) {
  var e = sectionVide(), t = d && d.type;
  if (t === 'profil') choisirProfil(e, d.nom);
  else if (t === 'rect') choisirForme(e, 'rect', { b: d.b, h: d.h, r: 0 });
  else if (t === 'carre') choisirForme(e, 'rect', { b: d.c, h: d.c, r: 0 });
  else if (t === 'rond') choisirForme(e, 'rond', { D: d.D });
  else if (t === 'rond_creux') choisirForme(e, 'tube_rond', { D: d.D, t: d.t });
  else if (t === 'rect_creux') choisirForme(e, 'tube', { b: d.b, h: d.h, t: d.t, r: 0 });
  else if (t === 'carre_creux') choisirForme(e, 'tube', { b: d.c, h: d.c, t: d.t, r: 0 });
  else if (t === 'I') choisirForme(e, 'I', { h: d.h, b: d.b, tw: d.tw, tf: d.tf, r: 0 });
  else if (t === 'I_inegales') choisirForme(e, 'I2', { h: d.h, bs: d.bs, tfs: d.tfs, bi: d.bi, tfi: d.tfi, tw: d.tw, r: 0 });
  else if (t === 'T') { choisirForme(e, 'T', { h: d.h, b: d.b, tw: d.tw, tf: d.tf, r: 0 }); if (d.aile === 'bas') transformer(e, 'retourner'); }
  else if (t === 'U') choisirForme(e, 'U', { h: d.h, b: d.b, tw: d.tw, tf: d.tf, r: 0 });
  else if (t === 'quelconque' && Array.isArray(d.contours)) { e = depuisFichierSection(JSON.stringify({ format: FORMAT_SECTION, titre: d.nom || '', contours: d.contours })); var m = verifierSection(e); if (m) throw new Error(m); }
  else if (t === 'quelconque') throw new Error('Cette section n\'est connue que par A et Iz : sa forme n\'est pas dessinée.');
  else throw new Error('Section inconnue.');
  return e;
}
/** Efforts d'une poutre (Flexion, Ossatures) repris dans une étude : section, N et Ty en N, Mz en N·m, origine en clair. */
export function reprendreEfforts(o) {
  var e = depuisDefinition(o.section);
  ['N', 'Ty', 'Mz'].forEach(function (k) { var v = o.efforts[k]; definirEffort(e, k, typeof v === 'number' ? +v.toPrecision(7) : v); });
  if (typeof o.origine === 'string') e.origine = o.origine.slice(0, 120);
  return e;
}

/* ---------------- cotes ---------------- */
/** Cotes du dessin : { axe : 'x' ou 'y', a, b, sur, cote, texte } ; cote vide : sur place ; axe 'texte' : { x, y, texte }. */
export function cotesSection(e) {
  var l = [], v = enveloppe(e), f = e.forme && e.forme.cle, p = f ? e.forme.params : {};
  var c = function (axe, a, b, sur, cote, nom) { l.push({ axe: axe, a: a, b: b, sur: sur, cote: cote, texte: (nom ? nom + ' = ' : '') + mm(b - a) }); };
  var large = function (nom, cote) { c('x', v.x0, v.x1, cote === 'haut' ? v.y1 : v.y0, cote || 'bas', nom); }, haut = function (nom) { c('y', v.y0, v.y1, v.x0, 'gauche', nom); };
  if (f === 'rond') large('D');
  else if (f === 'tube_rond') { large('D'); c('x', p.D / 2 - p.t, p.D / 2, p.D / 2, '', 't'); }
  else if (f === 'tube') { large('b'); haut('h'); c('x', p.b / 2 - p.t, p.b / 2, 0.25 * p.h, '', 't'); }
  else if (f === 'I') { large('b'); haut('h'); c('x', -p.tw / 2, p.tw / 2, 0.3 * p.h, '', 'tw'); c('y', p.h - p.tf, p.h, p.b / 2, 'droite', 'tf'); }
  else if (f === 'I2') { haut('h'); c('x', -p.bs / 2, p.bs / 2, p.h, 'haut', 'bs'); c('x', -p.bi / 2, p.bi / 2, 0, 'bas', 'bi'); c('x', -p.tw / 2, p.tw / 2, 0.3 * p.h, '', 'tw'); c('y', p.h - p.tfs, p.h, p.bs / 2, 'droite', 'tfs'); c('y', 0, p.tfi, p.bi / 2, 'droite', 'tfi'); }
  else if (f === 'T') { haut('h'); large('b', 'haut'); c('x', -p.tw / 2, p.tw / 2, 0, 'bas', 'tw'); c('y', p.h - p.tf, p.h, p.b / 2, 'droite', 'tf'); }
  else if (f === 'U') { large('b'); haut('h'); c('x', p.b / 2 - p.tw, p.b / 2, p.h, 'haut', 'tw'); c('y', 0, p.tf, -p.b / 4, '', 'tf'); }
  else if (f === 'L') { large('b'); haut('a'); c('y', 0, p.t, p.b, 'droite', 't'); }
  else if (f === 'Z') { c('x', 0, p.b, 0, 'bas', 'b'); haut('h'); c('y', p.h - p.t, p.h, 2 * p.b - p.t, 'droite', 't'); }
  else { large(f ? 'b' : ''); haut(f ? 'h' : ''); }
  var vus = [];
  e.contours.forEach(function (q) {
    if (q.type === 'cercle') { if (q.trou && !f) l.push({ axe: 'texte', x: q.x, y: q.y + q.r, texte: 'Ø ' + mm(2 * q.r) }); return; }
    q.pts.forEach(function (z) { if (!(z.r > 0) || vus.indexOf(z.r) >= 0 || vus.length >= 4) return; vus.push(z.r); l.push({ axe: 'texte', x: z.x, y: z.y, texte: 'r = ' + mm(z.r) }); });
  });
  return l;
}

/* ---------------- fichier ---------------- */
export function versFichierSection(e) { return JSON.stringify(e, null, 1); }
export function depuisFichierSection(t) {
  var o;
  try { o = JSON.parse(t); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_SECTION || !Array.isArray(o.contours)) throw new Error('Ce fichier n\'est pas une section de RDM Lycée.');
  var e = sectionVide();
  e.titre = String(o.titre || '');
  try {
    e.contours = o.contours.map(function (c) {
      var num = function (v) { if (typeof v !== 'number' || !isFinite(v)) throw new Error('coordonnée illisible'); return v; };
      var q = c.type === 'cercle' ? { type: 'cercle', x: num(c.x), y: num(c.y), r: num(c.r) } : { type: 'poly', pts: c.pts.map(function (p) { return { x: num(p.x), y: num(p.y), r: p.r > 0 ? num(p.r) : 0 }; }) };
      if (c.trou) q.trou = true;
      if (!c.trou && typeof c.mat === 'string' && /^[A-Za-z0-9_]{1,12}$/.test(c.mat)) q.mat = c.mat; // section en plusieurs matériaux
      return q;
    });
    if (o.forme && FORMES_SECTION[o.forme.cle]) { var f = sectionVide(); choisirForme(f, o.forme.cle, o.forme.params); if (JSON.stringify(f.contours) === JSON.stringify(e.contours)) e.forme = f.forme; }
    if (o.efforts) Object.keys(EFFORTS).forEach(function (k) { if (o.efforts[k] !== undefined) definirEffort(e, k, o.efforts[k]); });
    if (typeof o.origine === 'string') e.origine = o.origine.slice(0, 120);
    if (o.reference) garderReferenceSection(e, o.reference);
    if (typeof o.materiauRef === 'string' && /^[A-Za-z0-9_]{1,12}$/.test(o.materiauRef)) e.materiauRef = o.materiauRef;
    if (o.fissure) e.fissure = true;
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  return e;
}

/** Définition de section tirée d'un fichier de la page Sections (pour Flexion et Ossatures). */
export function sectionDuFichier(t) {
  var e = depuisFichierSection(t), m = verifierSection(e);
  if (m) throw new Error(m);
  if (e.contours.some(function (c) { return c.mat; })) throw new Error('Section en plusieurs matériaux : ouvre-la dans la page Sections, puis clique sur « Utiliser ».');
  return versDefinition(e, caracteristiques(e));
}

/* ---------------- descriptions ---------------- */
function mm(v) { return fr(+v.toPrecision(5)); }
export function decrireSection(e) {
  if (!e.contours.length || (e.contours[0].pts && !e.contours[0].pts.length)) return ['Aucune section dessinée.'];
  var t = [];
  if (e.forme) t.push(FORMES_SECTION[e.forme.cle].nom + ' : ' + FORMES_SECTION[e.forme.cle].params.map(function (q) { return q[1].replace(/ [a-zA-Z]\w?$/, '').toLowerCase() + ' ' + mm(e.forme.params[q[0]]) + ' mm'; }).join(', ') + '.');
  e.contours.forEach(function (c, k) {
    var nom = c.trou ? 'Trou ' + e.contours.slice(0, k + 1).filter(function (q) { return q.trou; }).length : 'Contour';
    if (c.type === 'cercle') t.push(nom + ' : cercle de rayon ' + mm(c.r) + ' mm, centre en (' + mm(c.x) + ' ; ' + mm(c.y) + ').');
    else t.push(nom + ' : ' + c.pts.length + ' points, ' + c.pts.map(function (p, i) { return (i + 1) + ' (' + mm(p.x) + ' ; ' + mm(p.y) + (p.r ? ', rayon ' + mm(p.r) : '') + ')'; }).join(', ') + '.');
  });
  return t;
}
/** Résultats : [nom, symbole, valeur texte, sens]. r : calculerSection (ou null tant que la torsion n'est pas calculée). */
export function lignesResultats(c, r) {
  var f = function (v, n) { return frCourt(Math.abs(v) < 1e-9 ? 0 : v, n || 5); }, deg = c.alpha * 180 / Math.PI, l = [
    ['Aire', 'A', f(c.A / 100) + ' cm²', 'surface de matière'],
    ['Centre de gravité', 'G', '(' + f(c.x) + ' ; ' + f(c.y) + ') mm', 'dans le repère du dessin'],
    ['Moment quadratique, flexion verticale', 'Iz', f(c.Iz / 1e4) + ' cm⁴', 'autour de l\'axe horizontal passant par G'],
    ['Moment quadratique, flexion horizontale', 'Iy', f(c.Iy / 1e4) + ' cm⁴', 'autour de l\'axe vertical passant par G'],
    ['Fibres extrêmes, haut et bas', 'v', f(c.haut) + ' / ' + f(c.bas) + ' mm', 'distances à G'],
    ['Fibres extrêmes, gauche et droite', 'v', f(c.gauche) + ' / ' + f(c.droite) + ' mm', 'distances à G'],
    ['Modules de flexion élastiques', 'Wel', f(c.WelZ / 1e3) + ' / ' + f(c.WelY / 1e3) + ' cm³', 'Iz / v et Iy / v'],
    ['Modules de flexion plastiques', 'Wpl', f(c.WplZ / 1e3) + ' / ' + f(c.WplY / 1e3) + ' cm³', 'flexion verticale et horizontale'],
    ['Rayons de giration', 'i', f(c.iz) + ' / ' + f(c.iy) + ' mm', '√(I / A), pour le flambement'],
    ['Périmètre extérieur', 'P', f(c.perimetre) + ' mm', 'pour peindre ou protéger']];
  if (c.Iyz) l.push(['Produit d\'inertie', 'Iyz', f(c.Iyz / 1e4) + ' cm⁴', 'non nul : les axes principaux sont inclinés'], ['Axes principaux', 'α', f(deg, 4) + ' °', 'I1 = ' + f(c.I1 / 1e4) + ' cm⁴, I2 = ' + f(c.I2 / 1e4) + ' cm⁴']);
  if (!r) return l;
  if (!r.ok) return l.concat([['Torsion', 'J', r.message, '']]);
  var droit = Math.abs(Math.abs(c.alpha) - Math.PI / 2) < 1e-3, aligne = droit || Math.abs(c.alpha) < 1e-3, kv = droit ? r.ku : r.kv, kh = droit ? r.kv : r.ku;
  return l.concat([
    ['Constante de torsion', 'J', f(r.J / 1e4) + ' cm⁴', 'Saint Venant'],
    ['Module de torsion', 'Wt', f(r.J / r.tauTorsion / 1e3) + ' cm³', 'τ max = Mt / Wt' + (r.vifs && r.vifs.length ? ' (indicatif : angle rentrant vif)' : '')],
    ['Centre de torsion', 'C', '(' + f(c.x + r.xc) + ' ; ' + f(c.y + r.yc) + ') mm', 'une charge qui passe par C ne tord pas la poutre'],
    ['Constante de gauchissement', 'Iω', f(r.Iw / 1e6) + ' cm⁶', ''],
    ['Aires cisaillées', 'k', f(kv, 4) + ' / ' + f(kh, 4), aligne ? 'verticale et horizontale, × A' : 'suivant les axes principaux, × A']]);
}
export function phraseContraintes(q) {
  var h = q.hors || q, t = 'Contrainte normale de ' + frCourt(q.sMin.val, 4) + ' à ' + frCourt(q.sMax.val, 4) + ' MPa ; cisaillement maximal ' + frCourt(h.tauMax.val, 4) + ' MPa ; Von Mises maximale ' + frCourt(h.vmMax.val, 4) + ' MPa, au point (' + mm(h.vmMax.x) + ' ; ' + mm(h.vmMax.y) + ').';
  if (q.hors && q.tauMax.val > 1.02 * h.tauMax.val) t += ' Dans un angle rentrant vif, le cisaillement grimpe sans limite (non compté) : mets un rayon.';
  return t;
}
/** Ce qui a changé, en une phrase courte (lecteur d'écran). */
export function annoncerSection(a, b) {
  if (JSON.stringify(a.contours) !== JSON.stringify(b.contours)) { var c = caracteristiques(b); return c ? 'Section modifiée. A = ' + frCourt(c.A / 100, 4) + ' cm², Iz = ' + frCourt(c.Iz / 1e4, 4) + ' cm⁴' : verifierSection(b); }
  if (JSON.stringify(a.efforts) !== JSON.stringify(b.efforts)) return 'Efforts modifiés';
  return '';
}
/** Point du contour le plus proche d'un endroit : où insérer un nouveau point. */
export function ouInserer(e, x, y) {
  var m = null;
  e.contours.forEach(function (c, k) {
    if (c.type !== 'poly' || c.pts.length < 2) return;
    c.pts.forEach(function (p, i) {
      var q = c.pts[(i + 1) % c.pts.length], dx = q.x - p.x, dy = q.y - p.y, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(p.x + t * dx - x, p.y + t * dy - y);
      if (!m || d < m.d) m = { k: k, rang: i + 1, d: d, x: p.x + t * dx, y: p.y + t * dy };
    });
  });
  return m;
}
export function pointsDe(e) { return e.contours.reduce(function (l, c, k) { return l.concat(c.type === 'cercle' ? [{ k: k, i: 0, x: c.x, y: c.y, cercle: true }] : c.pts.map(function (p, i) { return { k: k, i: i, x: p.x, y: p.y }; })); }, []); }
