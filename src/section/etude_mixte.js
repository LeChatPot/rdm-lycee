/* =====================================================================
   Sections en plusieurs matériaux – opérations de la page Sections :
   matériau d'un contour, pièces ajoutées (plat, lamelle, armature),
   matériau de référence, béton fissuré, exemples, textes, passage vers
   Flexion et Ossatures. Sans DOM. Longueurs en mm.
   ===================================================================== */
import { fr, frCourt } from '../modele/nombres.js';
import { integralesContour, enveloppe, ligneBrisee } from './geometrie.js';
import { MATERIAUX_SECTION, estMixte, homogeneiser, contraintesMixtes, fissurer, verifierMixte, bordsParMateriau } from './mixte.js';
import { sectionVide } from './etude.js';
import { calculerTorsionMixte, cisaillementMixte } from './torsion_mixte.js';

var arr = function (v) { return +(+v).toPrecision(10); };
function rectM(x, y, b, h, mat) { return { type: 'poly', mat: mat, pts: [[x, y], [x + b, y], [x + b, y + h], [x, y + h]].map(function (p) { return { x: arr(p[0]), y: arr(p[1]), r: 0 }; }) }; }
function rondM(x, y, D, mat) { return { type: 'cercle', x: arr(x), y: arr(y), r: arr(D / 2), mat: mat }; }

/** Matériau d'un contour plein. La première fois, tous les contours pleins en reçoivent un (celui-ci par défaut). */
export function definirMateriauContour(e, k, mat) {
  var c = e.contours[k];
  if (!c || c.trou) throw new Error('Choisis un contour plein.');
  if (!MATERIAUX_SECTION[mat]) throw new Error('Matériau inconnu.');
  e.contours.forEach(function (q) { if (!q.trou && !q.mat) q.mat = mat; });
  c.mat = mat; e.forme = null;
}
/** Revenir à une section d'un seul matériau (possible s'il n'y a qu'un contour plein). */
export function retirerMateriaux(e) {
  if (e.contours.filter(function (c) { return !c.trou; }).length > 1) throw new Error('Supprime d\'abord les pièces ajoutées : il ne doit rester qu\'un contour plein.');
  e.contours.forEach(function (c) { delete c.mat; }); delete e.materiauRef; delete e.fissure;
}
export const PIECES = {
  plat: { nom: 'Plat, lamelle ou dalle (rectangle)', params: [['b', 'Largeur b', 100], ['h', 'Hauteur h', 20], ['x', 'Centre en x', 0], ['y', 'Bas en y', 0]] },
  rond: { nom: 'Armature ou rond plein', params: [['D', 'Diamètre', 12], ['x', 'Centre en x', 0], ['y', 'Centre en y', 40]] }
};
/** Ajoute une pièce pleine d'un matériau. Par défaut, un plat posé sur le dessus de la section. */
export function ajouterPiece(e, genre, mat, p) {
  if (!PIECES[genre]) throw new Error('Pièce inconnue.');
  if (!MATERIAUX_SECTION[mat]) throw new Error('Choisis le matériau de la pièce.');
  if (!e.contours.length) throw new Error('Dessine d\'abord la section.');
  e.contours.forEach(function (c) { if (!c.trou && !c.mat) c.mat = 'S235'; });
  var b = enveloppe(e), v = {};
  PIECES[genre].params.forEach(function (q) { v[q[0]] = p && p[q[0]] !== undefined ? p[q[0]] : (q[0] === 'y' ? (genre === 'plat' ? b.y1 : b.y0 + 40) : q[2]); if (!isFinite(v[q[0]])) throw new Error(q[1] + ' : écris un nombre.'); });
  if (genre === 'plat') { if (!(v.b > 0 && v.h > 0)) throw new Error('Largeur et hauteur : plus grandes que 0.'); e.contours.push(rectM(v.x - v.b / 2, v.y, v.b, v.h, mat)); }
  else { if (!(v.D > 0)) throw new Error('Diamètre : plus grand que 0.'); e.contours.push(rondM(v.x, v.y, v.D, mat)); }
  e.forme = null;
}
export function supprimerPiece(e, k) {
  if (e.contours.filter(function (c) { return !c.trou; }).length <= 1) throw new Error('Il faut garder au moins un contour plein.');
  e.contours.splice(k, 1); e.forme = null;
}
export function definirReference(e, mat) { if (!MATERIAUX_SECTION[mat]) throw new Error('Matériau inconnu.'); e.materiauRef = mat; }

/* ---------------- exemples (un par cas) ---------------- */
export const EXEMPLES_MIXTES = [
  { nom: 'Poutre bois renforcée d\'un plat d\'acier', aide: 'moisage : deux bois C24 75 × 225 et un plat S235 10 × 200 boulonnés', creer: function () {
    var e = sectionVide(); e.titre = 'Poutre bois moisée sur plat acier';
    e.contours = [rectM(-80, 0, 75, 225, 'C24'), rectM(-5, 12.5, 10, 200, 'S235'), rectM(5, 0, 75, 225, 'C24')]; e.materiauRef = 'C24'; e.efforts.Mz = 30000; return e;
  } },
  { nom: 'Plancher mixte acier-béton', aide: 'IPE 300 en S235 sous une dalle C25/30 de 1,5 m × 12 cm (béton non fissuré, comprimé)', creer: function () {
    var e = sectionVide(); e.titre = 'Poutre mixte acier-béton'; var h = 300, b = 150, tw = 7.1, tf = 10.7;
    e.contours = [{ type: 'poly', mat: 'S235', pts: [[-b / 2, 0], [b / 2, 0], [b / 2, tf], [tw / 2, tf], [tw / 2, h - tf], [b / 2, h - tf], [b / 2, h], [-b / 2, h], [-b / 2, h - tf], [-tw / 2, h - tf], [-tw / 2, tf], [-b / 2, tf]].map(function (p) { return { x: p[0], y: p[1], r: 0 }; }) }, rectM(-750, 300, 1500, 120, 'C25')];
    e.materiauRef = 'S235'; e.efforts.Mz = 200000; return e;
  } },
  { nom: 'Poutre en béton armé', aide: 'béton C25/30 de 25 × 50 cm, 3 HA 16 en bas et 2 HA 10 en haut ; béton tendu négligé', creer: function () {
    var e = sectionVide(); e.titre = 'Poutre en béton armé'; e.contours = [rectM(-125, 0, 250, 500, 'C25'), rondM(-85, 45, 16, 'B500'), rondM(0, 45, 16, 'B500'), rondM(85, 45, 16, 'B500'), rondM(-85, 460, 10, 'B500'), rondM(85, 460, 10, 'B500')];
    e.materiauRef = 'C25'; e.fissure = true; e.efforts.Mz = 80000; return e;
  } },
  { nom: 'Lamellé-collé panaché', aide: 'poutre 140 × 600 : lamelles GL28h dehors (2 × 120 mm), GL24h au milieu', creer: function () {
    var e = sectionVide(); e.titre = 'Lamellé-collé panaché'; e.contours = [rectM(-70, 0, 140, 120, 'GL28h'), rectM(-70, 120, 140, 360, 'GL24h'), rectM(-70, 480, 140, 120, 'GL28h')];
    e.materiauRef = 'GL24h'; e.efforts.Mz = 60000; return e;
  } }
];

/* ---------------- calcul et textes ---------------- */
/** Calcul de la page : { h (homogénéisée), defaut } ; s'il y a du béton et e.fissure, le béton tendu est négligé sous Mz. */
export function calculerMixte(e) {
  var m = verifierMixte(e);
  if (m) return { defaut: m };
  var h = homogeneiser(e, e.materiauRef);
  return { h: h };
}
export function aDuBeton(e) { return e.contours.some(function (c) { return !c.trou && c.mat && MATERIAUX_SECTION[c.mat].nature === 'beton'; }); }
/** Contraintes par matériau (efforts de la page : N en N, Mz et My en N·m). */
export function contraintesPage(e, h) {
  var ef = e.efforts;
  if (e.fissure && aDuBeton(e) && ef.Mz) { var f = fissurer(e, h, ef.Mz * 1000); f.fissure = true; return f; }
  return contraintesMixtes(e, h, { N: ef.N, Mz: ef.Mz * 1000, My: ef.My * 1000 });
}
var f5 = function (v) { return frCourt(Math.abs(v) < 1e-9 ? 0 : v, 5); };
export function lignesMixtes(e, h) {
  var r = MATERIAUX_SECTION[h.ref], l = [['Matériau de référence', '', r.nom + ', E = ' + fr(r.E) + ' MPa', 'les autres matériaux comptent n fois leur aire']];
  Object.keys(h.n).forEach(function (k) { l.push([MATERIAUX_SECTION[k].nom, 'n', frCourt(h.n[k], 4) + ' ; ' + f5(h.aires[k] / 100) + ' cm²', 'n = E / E de référence ; aire réelle']); });
  l.push(['Aire homogénéisée', 'A*', f5(h.A / 100) + ' cm²', 'Σ n·A'], ['Centre de gravité', 'G', '(' + f5(h.x) + ' ; ' + f5(h.y) + ') mm', 'pondéré par n'],
    ['Moment quadratique homogénéisé', 'Iz*', f5(h.Iz / 1e4) + ' cm⁴', 'flexion verticale, en ' + r.nom], ['Moment quadratique homogénéisé', 'Iy*', f5(h.Iy / 1e4) + ' cm⁴', 'flexion horizontale'],
    ['Rigidité en flexion', 'EIz', f5(h.EIz / 1e9) + ' kN·m²', 'E·I de toute la section'], ['Rigidité en traction', 'EA', f5(h.EA / 1e3) + ' kN', ''],
    ['Fibres extrêmes, haut et bas', 'v', f5(h.haut) + ' / ' + f5(h.bas) + ' mm', 'distances à G']);
  if (h.Iyz) l.push(['Produit d\'inertie', 'Iyz*', f5(h.Iyz / 1e4) + ' cm⁴', 'non nul : axes principaux inclinés']);
  return l;
}
export function phraseMixte(e, q) {
  return (q.fissure ? 'Béton tendu négligé : axe neutre à ' + frCourt(q.x, 4) + ' mm du bord comprimé. ' : '') + q.materiaux.map(function (m) { var r = MATERIAUX_SECTION[m.mat]; return m.nom + ' : ' + frCourt(m.min, 4) + ' à ' + frCourt(m.max, 4) + ' MPa (' + r.nomF + ' = ' + fr(r.f) + ' MPa)'; }).join(' ; ') + '.';
}
export function decrireMixte(e) {
  var t = [];
  e.contours.forEach(function (c, k) {
    if (c.trou) return;
    var b = integralesContour(c);
    t.push('Pièce ' + (k + 1) + ' : ' + MATERIAUX_SECTION[c.mat].nom + ', ' + (c.type === 'cercle' ? 'rond de ' + fr(+(2 * c.r).toPrecision(5)) + ' mm de diamètre, centre (' + fr(c.x) + ' ; ' + fr(c.y) + ')' : 'aire ' + fr(+(b.A / 100).toPrecision(5)) + ' cm², centre (' + fr(+(b.Sx / b.A).toPrecision(5)) + ' ; ' + fr(+(b.Sy / b.A).toPrecision(5)) + ')') + '.');
  });
  if (e.fissure && aDuBeton(e)) t.push('Béton tendu négligé (béton armé fissuré).');
  return t;
}
/** Tableau du calcul à la main : une ligne par contour, poids w = n (ou n − n du dessous pour une pièce posée dans une autre). */
export function tableauHomogene(e, h) {
  var lignes = e.contours.map(function (c, k) {
    var g = integralesContour(c), w = h.modules[k].poids / h.Eref, y = g.Sy / g.A, Ip = g.Iyy - g.A * y * y, d = y - h.y;
    return { k: k, mat: c.trou ? 'trou' : MATERIAUX_SECTION[c.mat].nom, w: w, A: g.A, y: y, Ip: Ip, d: d };
  });
  return { lignes: lignes, A: lignes.reduce(function (s, q) { return s + q.w * q.A; }, 0), S: lignes.reduce(function (s, q) { return s + q.w * q.A * q.y; }, 0), Io: lignes.reduce(function (s, q) { return s + q.w * q.Ip; }, 0), Id: lignes.reduce(function (s, q) { return s + q.w * q.A * q.d * q.d; }, 0) };
}
/** Section envoyée à Flexion et Ossatures : homogénéisée dans le matériau qu'on y choisira. */
export function versDefinitionMixte(e, h, nom) {
  var r = MATERIAUX_SECTION[h.ref], trace = e.contours.map(function (q) { return ligneBrisee(q, 6).map(function (p) { return [+(p.x - h.x).toFixed(2), +(p.y - h.y).toFixed(2)]; }); });
  // Iy, Iyz homogénéisés et bord de chaque matériau (repère en G) : flexion déviée, contrainte de chaque matériau = n × σ homogénéisée
  var parts = bordsParMateriau(e, h).map(function (q) { return { mat: q.mat, nom: q.nom, n: arr(q.n), f: q.f, nomF: q.nomF, points: q.pts.map(function (p) { return [+(p.x - h.x).toFixed(2), +(p.y - h.y).toFixed(2)]; }) }; });
  return { type: 'quelconque', nom: nom, A: arr(h.A / 100), Iz: arr(h.Iz / 1e4), Iy: arr(h.Iy / 1e4), Iyz: arr((h.Iyz || 0) / 1e4), vsup: arr(h.haut), vinf: arr(h.bas), trace: trace, contours: JSON.parse(JSON.stringify(e.contours)),
    mixte: { ref: h.ref, nomRef: r.nom, Eref: r.E, texte: 'section en plusieurs matériaux, homogénéisée en ' + r.nom + ' (E = ' + fr(r.E) + ' MPa)', parts: parts } };
}
/* ---------------- torsion et cisaillement ---------------- */
/** Torsion et cisaillement d'une section mixte (béton toujours non fissuré ici). */
export function torsionMixte(e, h) { return calculerTorsionMixte(e, h); }
/** Contraintes de cisaillement sous les efforts de la page (Ty, Tz en N ; Mt en N·m). */
export function cisaillementPage(e, r) { var f = e.efforts; return cisaillementMixte(r, { Ty: f.Ty, Tz: f.Tz, Mt: (f.Mt || 0) * 1000 }); }
/** Lignes du tableau Torsion et cisaillement : [nom, symbole, valeur, aide]. */
export function lignesTorsionMixte(r) {
  var ref = MATERIAUX_SECTION[r.ref], l = [['Constante de torsion homogénéisée', 'J*', f5(r.J / 1e4) + ' cm⁴', 'chaque matériau compte g = G / G de référence fois, en ' + ref.nom + ' (G = ' + fr(ref.G) + ' MPa)'],
    ['Rigidité de torsion', 'GJ', f5(r.GJ / 1e9) + ' kN·m²', 'G de référence × J*'],
    ['Rigidité au cisaillement ' + (r.h.alpha ? 'selon l’axe principal 1' : 'vertical'), 'G·Ay', f5(r.Gref * r.Av / 1e3) + ' kN', 'effort tranchant ' + (r.h.alpha ? 'perpendiculaire à l’axe 1' : 'Ty') + ' ; aire cisaillée tirée de l’énergie de cisaillement'],
    ['Rigidité au cisaillement ' + (r.h.alpha ? 'selon l’axe principal 2' : 'horizontal'), 'G·Az', f5(r.Gref * r.Au / 1e3) + ' kN', 'effort tranchant ' + (r.h.alpha ? 'perpendiculaire à l’axe 2' : 'Tz')]];
  if (r.xc || r.yc) l.push(['Centre de torsion', 'C', '(' + f5(r.xc + r.h.x) + ' ; ' + f5(r.yc + r.h.y) + ') mm', 'Ty et Tz doivent passer par C pour ne pas tordre la section']);
  return l;
}
/** Phrase des contraintes de cisaillement, matériau par matériau. */
export function phraseCisaillement(c) {
  return 'Cisaillement maximal (τ) : ' + c.materiaux.map(function (m) { return m.nom + ' ' + frCourt(m.tauMax, 4) + ' MPa'; }).join(' ; ') + '.';
}
/** Sources des modules de cisaillement des matériaux de la section. */
export function sourcesG(e) {
  return [...new Set(e.contours.filter(function (c) { return !c.trou; }).map(function (c) { var m = MATERIAUX_SECTION[c.mat]; return m.nom + ' G = ' + fr(m.G) + ' MPa (' + m.sourceG + (m.indicatifG ? ', valeur indicative' : '') + ')'; }))].join(' ; ');
}
export { estMixte, MATERIAUX_SECTION };
