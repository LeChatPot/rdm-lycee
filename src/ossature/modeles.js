/* =====================================================================
   Ossatures planes – ossatures toutes prêtes (bibliothèque paramétrée,
   comme RDM 7) et exemples. Module sans DOM. Unités SI.
   ===================================================================== */
import { ossatureVide, ajouterNoeudOss, ajouterPoutre, toutArticuler, poserRotule, poserLiaisonOss, poserSectionOss, poserMateriauOss, materiauOssature, poserForceOss, poserTravee, poserRepartieOss, poserPoids, ajouterCas, poserCombinaison, poserMasse } from './etude.js';

function batir(points, barres, o) {
  var e = ossatureVide(), n = points.map(function (p) { return ajouterNoeudOss(e, +p[0].toPrecision(12), +p[1].toPrecision(12)).id; });
  barres.forEach(function (b) { ajouterPoutre(e, n[b[0]], n[b[1]]); });
  if (o.treillis) toutArticuler(e, true);
  Object.keys(o.liaisons || {}).forEach(function (k) { poserLiaisonOss(e, n[k], o.liaisons[k]); });
  if (o.section) poserSectionOss(e, o.section);
  return e;
}
const PIEDS = { encastrement: 'encastrés', articulation: 'articulés' };
const IPE200 = { type: 'profil', nom: 'IPE 200' }, TUBE = { type: 'carre_creux', c: 60, t: 4 };
/** Panneaux d'une poutre treillis : nœuds bas 0 à n, nœuds hauts au-dessus des nœuds bas. */
function treillisMontants(L, H, n, diagonale) {
  var pts = [], b = [], i, a = L / n;
  for (i = 0; i <= n; i++) pts.push([i * a, 0]);
  for (i = 0; i <= n; i++) pts.push([i * a, H]);
  for (i = 0; i < n; i++) b.push([i, i + 1]);
  for (i = 0; i < n; i++) b.push([n + 1 + i, n + 2 + i]);
  for (i = 0; i <= n; i++) b.push([i, n + 1 + i]);
  for (i = 0; i < n; i++) b.push(diagonale(i, n) ? [n + 1 + i, i + 1] : [i, n + 2 + i]);
  return { pts: pts, b: b, fin: n };
}
/** params : [clé, libellé, valeur par défaut, unité]. pieds : choix encastrés ou articulés. */
export const MODELES_OSSATURE = [
  { cle: 'portique', nom: 'Portique', params: [['L', 'Largeur L', 4, 'm'], ['H', 'Hauteur H', 3, 'm']], pieds: true,
    creer: function (p) { return batir([[0, 0], [0, p.H], [p.L, p.H], [p.L, 0]], [[0, 1], [1, 2], [2, 3]], { liaisons: { 0: p.pieds, 3: p.pieds }, section: IPE200 }); } },
  { cle: 'versants', nom: 'Portique à deux versants', params: [['L', 'Largeur L', 8, 'm'], ['H', 'Hauteur des poteaux H', 4, 'm'], ['F', 'Hauteur du faîtage', 5.5, 'm']], pieds: true, verifier: function (p) { return p.F > p.H ? '' : 'Le faîtage doit être plus haut que les poteaux.'; },
    creer: function (p) { return batir([[0, 0], [0, p.H], [p.L / 2, p.F], [p.L, p.H], [p.L, 0]], [[0, 1], [1, 2], [2, 3], [3, 4]], { liaisons: { 0: p.pieds, 4: p.pieds }, section: IPE200 }); } },
  { cle: 'potence', nom: 'Potence', params: [['L', 'Longueur de la console L', 1.5, 'm'], ['H', 'Hauteur H', 3, 'm']],
    creer: function (p) { return batir([[0, 0], [0, p.H], [p.L, p.H]], [[0, 1], [1, 2]], { liaisons: { 0: 'encastrement' }, section: IPE200 }); } },
  { cle: 'cadre', nom: 'Cadre contreventé (barres articulées)', params: [['L', 'Largeur L', 4, 'm'], ['H', 'Hauteur H', 3, 'm']],
    creer: function (p) { return batir([[0, 0], [0, p.H], [p.L, p.H], [p.L, 0]], [[0, 1], [1, 2], [2, 3], [0, 2]], { treillis: true, liaisons: { 0: 'articulation', 3: 'articulation' }, section: TUBE }); } },
  { cle: 'ferme', nom: 'Ferme à deux versants', params: [['L', 'Portée L', 8, 'm'], ['H', 'Hauteur H', 2, 'm']],
    creer: function (p) { return batir([[0, 0], [p.L / 4, 0], [p.L / 2, 0], [3 * p.L / 4, 0], [p.L, 0], [p.L / 4, p.H / 2], [p.L / 2, p.H], [3 * p.L / 4, p.H / 2]], [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 4], [1, 5], [5, 2], [2, 6], [2, 7], [3, 7]], { treillis: true, liaisons: { 0: 'articulation', 4: 'appui' }, section: TUBE }); } },
  { cle: 'pratt', nom: 'Poutre treillis en N', params: [['L', 'Portée L', 12, 'm'], ['H', 'Hauteur H', 1.5, 'm'], ['n', 'Nombre de panneaux', 6, '', { entier: true, min: 2, max: 60 }]],
    creer: function (p) { var t = treillisMontants(p.L, p.H, p.n, function (i, n) { return i < n / 2; }); return batir(t.pts, t.b, { treillis: true, liaisons: { 0: 'articulation', [t.fin]: 'appui' }, section: TUBE }); } },
  { cle: 'warren', nom: 'Poutre treillis en V', params: [['L', 'Portée L', 12, 'm'], ['H', 'Hauteur H', 1.5, 'm'], ['n', 'Nombre de panneaux', 6, '', { entier: true, min: 1, max: 60 }]],
    creer: function (p) {
      var pts = [], b = [], a = p.L / p.n, i;
      for (i = 0; i <= p.n; i++) pts.push([i * a, 0]);
      for (i = 0; i < p.n; i++) pts.push([(i + 0.5) * a, p.H]);
      for (i = 0; i < p.n; i++) b.push([i, i + 1]);
      for (i = 0; i < p.n - 1; i++) b.push([p.n + 1 + i, p.n + 2 + i]);
      for (i = 0; i < p.n; i++) b.push([i, p.n + 1 + i], [p.n + 1 + i, i + 1]);
      return batir(pts, b, { treillis: true, liaisons: { 0: 'articulation', [p.n]: 'appui' }, section: TUBE });
    } },
  { cle: 'arc', nom: 'Arc (parabole)', params: [['L', 'Portée L', 10, 'm'], ['F', 'Flèche de l\'arc', 2.5, 'm'], ['n', 'Nombre de tronçons', 12, '', { entier: true, min: 4, max: 60 }]], pieds: true,
    creer: function (p) {
      var pts = [], b = [], i;
      for (i = 0; i <= p.n; i++) { var t = i / p.n; pts.push([p.L * t, 4 * p.F * t * (1 - t)]); if (i) b.push([i - 1, i]); }
      return batir(pts, b, { liaisons: { 0: p.pieds, [p.n]: p.pieds }, section: IPE200 });
    } }
];
export const CHOIX_PIEDS = PIEDS;
export function modeleOssature(cle) { return MODELES_OSSATURE.find(function (m) { return m.cle === cle; }); }

/* ---------------- exemples ---------------- */
/** Exercices tirés du manuel d'exercices RDM – Ossatures (Y. Debard, IUT du Mans), avec leurs résultats. */
export const EXEMPLES_OSSATURE = [
  { nom: 'Portique plan (manuel RDM 7, exemple 1)', attendu: 'Attendu : u2 = 2,2144 mm ; M1 = 3221,6 N·m ; R4 = (−3922,6 ; −533,4) N.',
    creer: function () {
      var e = batir([[0, 0], [0, 1], [0, 2], [2, 2]], [[0, 1], [1, 2], [2, 3]], { liaisons: { 0: 'encastrement', 3: 'articulation' }, section: { type: 'quelconque', A: 16, Iz: 135, vsup: 50, vinf: 50 } });
      poserMateriauOss(e, { code: '', nom: 'Acier (énoncé)', E: 2e11, rho: 7800, sigmaE: 250e6, alpha: null });
      poserForceOss(e, e.noeuds[1].id, { Fx: 10000 });
      e.titre = 'Portique plan (exemple 1)';
      return e;
    } },
  { nom: 'Treillis de 9 barres (manuel RDM 7, E1)', attendu: 'Attendu : R1 = 5400 daN, R4 = 3600 daN ; N1-5 = 6278 daN ; N6-3 = −4680 daN.',
    creer: function () {
      var e = batir([[0, 0], [2, 0], [4, 0], [6, 0], [2, -1.4], [4, -2]], [[0, 1], [1, 2], [2, 3], [0, 4], [4, 5], [5, 3], [1, 4], [4, 2], [5, 2]], { treillis: true, liaisons: { 0: 'articulation', 3: 'appui' }, section: { type: 'carre_creux', c: 70, t: 5 } });
      poserForceOss(e, e.noeuds[0].id, { Fy: -18000 }); poserForceOss(e, e.noeuds[1].id, { Fy: -36000 }); poserForceOss(e, e.noeuds[2].id, { Fy: -36000 });
      e.unites.force = 'daN'; e.titre = 'Treillis de 9 barres (E1)';
      return e;
    } },
  { nom: 'Portique à trois articulations (manuel RDM 7, E3)', attendu: 'Attendu : R1 = (−1250 ; 9583) daN ; R5 = (−7750 ; 20417) daN ; Mf maximal 38750 daN·m au nœud 4.',
    creer: function () {
      var e = batir([[-3, 0], [-3, 5], [0, 5], [3, 5], [3, 0]], [[0, 1], [1, 2], [2, 3], [3, 4]], { liaisons: { 0: 'articulation', 4: 'articulation' }, section: { type: 'profil', nom: 'HEA 600' } });
      poserRotule(e, e.poutres[1].id, 'b', true);
      poserForceOss(e, e.noeuds[1].id, { Fx: 40000 });
      poserRepartieOss(e, e.poutres[0].id, { dir: 'x', q1: 10000 }); poserRepartieOss(e, e.poutres[1].id, { dir: 'y', q1: -50000 }); poserRepartieOss(e, e.poutres[2].id, { dir: 'y', q1: -50000 });
      e.unites.force = 'daN'; e.titre = 'Portique à trois articulations (E3)';
      return e;
    } },
  { nom: 'Portique à deux versants : permanentes, neige, vent et combinaison',
    attendu: 'Trois cas de charges et une combinaison 1,35 G + 1,5 N, à comparer. Charges d\'exemple.',
    creer: function () {
      var e = modeleOssature('versants').creer({ L: 8, H: 4, F: 5.5, pieds: 'articulation' }), p = e.poutres.map(function (q) { return q.id; });
      poserSectionOss(e, { type: 'profil', nom: 'IPE 270' });
      e.cas[0].nom = 'Permanentes G'; poserPoids(e); [1, 2].forEach(function (i) { poserRepartieOss(e, p[i], { dir: 'y', q1: -1500 }); });
      var g = e.casActif; ajouterCas(e, 'Neige N'); [1, 2].forEach(function (i) { poserRepartieOss(e, p[i], { dir: 'proj', q1: -2000 }); });
      var n = e.casActif; ajouterCas(e, 'Vent V'); poserRepartieOss(e, p[0], { dir: 'x', q1: 1500 }); poserRepartieOss(e, p[2], { dir: 'perp', q1: 800 });
      poserCombinaison(e, '1,35 G + 1,5 N', { [g]: 1.35, [n]: 1.5 });
      e.unites.force = 'kN'; e.titre = 'Portique à deux versants';
      return e;
    } },
  { nom: 'Ferme de toiture', attendu: 'Cherche les barres tendues, comprimées et celles qui ne travaillent pas.',
    creer: function () {
      var e = modeleOssature('ferme').creer({ L: 8, H: 2 });
      poserMateriauOss(e, materiauOssature('C24')); poserSectionOss(e, { type: 'rect', b: 75, h: 150 });
      [4, 7].forEach(function (i) { poserForceOss(e, e.noeuds[i].id, { Fy: -3000 }); });
      [5, 7].forEach(function (i) { poserForceOss(e, e.noeuds[i].id, { Fy: -6000 }); }); poserForceOss(e, e.noeuds[6].id, { Fy: -6000 });
      poserForceOss(e, e.noeuds[0].id, { Fy: -3000 }); poserForceOss(e, e.noeuds[4].id, { Fy: -3000 });
      e.unites.force = 'kN'; e.titre = 'Ferme de toiture';
      return e;
    } },
  { nom: 'Flambement d\'un poteau (Euler, manuel RDM 7, F8)', attendu: 'Attendu, bouton λ : 22,85 (encastré en bas, libre en haut ; Lk = 2 L). Bloque ensuite le haut : 187 avec u = 0, 365,5 avec la rotation en plus.',
    creer: function () { var e = batir([[0, 0], [0, 1.2]], [[0, 1]], { liaisons: { 0: 'encastrement' }, section: { type: 'rect', b: 100, h: 20 } }); poserMateriauOss(e, { code: '', nom: 'Acier (énoncé)', E: 2e11, rho: 7800, sigmaE: 235e6, alpha: null }); poserForceOss(e, e.noeuds[1].id, { Fy: -1000 }); e.titre = 'Poteau (F8)'; return e; } },
  { nom: 'Vibrations d\'un portique (manuel RDM 7, D4)', attendu: 'Attendu, bouton Modes : 8,78 ; 29,44 ; 43,85 ; 56,30 ; 96,18 Hz.',
    creer: function () { var e = batir([[-0.3, 0], [0.3, 0], [-0.3, 0.36], [0.3, 0.36], [-0.3, 0.81], [0.3, 0.81]], [[0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 5]], { liaisons: { 0: 'encastrement', 1: 'encastrement' }, section: { type: 'rect', b: 29, h: 4.8 } }); poserMateriauOss(e, { code: '', nom: 'Acier (énoncé)', E: 2.1e11, rho: 7800, sigmaE: 235e6, alpha: null }); poserPoids(e); e.titre = 'Portique vibrant (D4)'; return e; } },
  { nom: 'Console avec masses (manuel RDM 7, D8)', attendu: 'Attendu, bouton Modes : 7,62 Hz (2 kg au bout et 4 kg/m).',
    creer: function () { var e = batir([[0, 0], [0.8, 0]], [[0, 1]], { liaisons: { 0: 'encastrement' }, section: { type: 'rect', b: 100, h: 10 } }); poserMateriauOss(e, { code: '', nom: 'Acier (énoncé)', E: 2e11, rho: 7800, sigmaE: 235e6, alpha: null }); poserMasse(e, { noeud: e.noeuds[1].id, valeur: 2 }); poserMasse(e, { poutre: e.poutres[0].id, valeur: 4 }); poserPoids(e); e.titre = 'Console avec masses (D8)'; return e; } },
  { nom: 'Potence chargée au bout', attendu: 'Mf à l\'encastrement : P × L = 5 kN × 1,5 m = 7,5 kN·m.',
    creer: function () { var e = modeleOssature('potence').creer({ L: 1.5, H: 3 }); poserTravee(e, e.poutres[1].id, { d: 1.5, Fy: -5000 }); e.unites.force = 'kN'; e.titre = 'Potence'; return e; } }
];
