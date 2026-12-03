/* =====================================================================
   Exemples prêts à ouvrir (menu Fichier). Aucun sujet d'évaluation ici.
   ===================================================================== */
import { etudeVide, materiauBibliotheque, creerNoeuds, poserLiaison, poserForce, poserRepartie, poserPoidsPropre, poserOrientation, poserAlternance } from './etude.js';

export const EXEMPLES = [
  { nom: 'Poutre sur deux appuis (IPE 200, 4 m)', creer: function () {
    var e = etudeVide(); e.titre = 'Poutre sur deux appuis'; creerNoeuds(e, [0, 4]); e.section = { type: 'profil', nom: 'IPE 200' };
    e.noeuds.forEach(function (n) { poserLiaison(e, n.id, 'appui'); });
    poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[1].id, -6000); return e;
  } },
  { nom: 'Poutre continue (exemple 1 du manuel RDM – Flexion)', creer: function () {
    var e = etudeVide(); e.titre = 'Exemple 1 du manuel'; creerNoeuds(e, [0, 0.7, 1.4, 2.1, 2.45, 2.8]);
    e.materiau = { code: '', nom: 'Acier', E: 200000e6, rho: 8000, sigmaE: 250e6 }; e.section = { type: 'rect', h: 60, b: 50 };
    var id = e.noeuds.map(function (n) { return n.id; });
    poserLiaison(e, id[0], 'encastrement'); [1, 2, 3].forEach(function (k) { poserLiaison(e, id[k], 'appui'); }); poserLiaison(e, id[5], 'encastrement');
    poserRepartie(e, 'uniforme', id[0], id[2], -20000); poserForce(e, id[4], -5000, 0); return e;
  } },
  { nom: 'Console en bois C24 (2,5 m)', creer: function () {
    var e = etudeVide(); e.titre = 'Console en bois'; creerNoeuds(e, [0, 2.5]); e.materiau = materiauBibliotheque('C24'); e.section = { type: 'rect', h: 225, b: 75 };
    poserLiaison(e, e.noeuds[0].id, 'encastrement'); poserForce(e, e.noeuds[1].id, -1500, 0); poserPoidsPropre(e); return e;
  } },
  { nom: 'Étagère en panneau de particules (0,9 m)', creer: function () {
    var e = etudeVide(); e.titre = 'Étagère'; creerNoeuds(e, [0, 0.9]); e.materiau = materiauBibliotheque('PP'); e.section = { type: 'rect', h: 16, b: 300 };
    e.noeuds.forEach(function (n) { poserLiaison(e, n.id, 'appui'); });
    poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[1].id, -150); poserPoidsPropre(e); return e;
  } },
  // flexion déviée : la charge verticale n'est pas dans le plan de la section
  { nom: 'Panne de toiture inclinée de 20° (bois C24, flexion déviée)', creer: function () {
    var e = etudeVide(); e.titre = 'Panne de toiture'; creerNoeuds(e, [0, 2, 4]); e.materiau = materiauBibliotheque('C24'); e.section = { type: 'rect', h: 225, b: 75 };
    poserLiaison(e, e.noeuds[0].id, 'appui'); poserLiaison(e, e.noeuds[2].id, 'appui'); poserOrientation(e, 20);
    poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[2].id, -1500); poserPoidsPropre(e); return e;
  } },
  { nom: 'Lisse de bardage sous le vent (IPE 120 couché, flexion déviée)', creer: function () {
    var e = etudeVide(); e.titre = 'Lisse de bardage'; creerNoeuds(e, [0, 2.5, 5]); e.section = { type: 'profil', nom: 'IPE 120' };
    poserLiaison(e, e.noeuds[0].id, 'appui'); poserLiaison(e, e.noeuds[2].id, 'appui'); poserOrientation(e, 90);
    poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[2].id, 800, 800, undefined, 'horizontale'); poserPoidsPropre(e); return e;
  } },
  { nom: 'Console en cornière (L 60 × 60 × 6, flexion déviée sous charge verticale)', creer: function () {
    var e = etudeVide(); e.titre = 'Console en cornière'; creerNoeuds(e, [0, 1]); e.section = corniereAnglesVifs(60, 6);
    poserLiaison(e, e.noeuds[0].id, 'encastrement'); poserForce(e, e.noeuds[1].id, -500, 0); return e;
  } },
  // charge d'exploitation placée travée par travée : enveloppe des moments
  { nom: 'Plancher sur 3 travées (IPE 160, charge d’exploitation travée par travée)', creer: function () {
    var e = etudeVide(); e.titre = 'Poutre continue de plancher'; creerNoeuds(e, [0, 4, 8, 12]); e.section = { type: 'profil', nom: 'IPE 160' };
    e.noeuds.forEach(function (n) { poserLiaison(e, n.id, 'appui'); });
    poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[3].id, -3000); poserAlternance(e, -5000); return e;
  } }
];

/** Cornière à ailes égales a × a × t (mm) à angles vifs, sans congés : deux rectangles, caractéristiques
 *  calculées par le théorème de Huygens (comme la page Sections), repère en G, y vers le haut, z vers la droite.
 *  Valeurs géométriques, pas celles d'un catalogue (les congés de laminage sont négligés). */
function corniereAnglesVifs(a, t) {
  var R = [[0, a, 0, t], [0, t, t, a]], A = 0, Sz = 0, Sy = 0, Iz = 0, Iy = 0, Iyz = 0;
  R.forEach(function (r) { var s = (r[1] - r[0]) * (r[3] - r[2]); A += s; Sz += s * (r[0] + r[1]) / 2; Sy += s * (r[2] + r[3]) / 2; });
  var zG = Sz / A, yG = Sy / A;
  R.forEach(function (r) {
    var b = r[1] - r[0], h = r[3] - r[2], s = b * h, dz = (r[0] + r[1]) / 2 - zG, dy = (r[2] + r[3]) / 2 - yG;
    Iz += b * h * h * h / 12 + s * dy * dy; Iy += h * b * b * b / 12 + s * dz * dz; Iyz += s * dy * dz;
  });
  var trace = [[[0, 0], [a, 0], [a, t], [t, t], [t, a], [0, a]].map(function (p) { return [p[0] - zG, p[1] - yG]; })];
  var arr = function (v) { return Math.round(v * 1e4) / 1e4; };
  return { type: 'quelconque', nom: 'Cornière ' + a + ' × ' + a + ' × ' + t + ' (angles vifs)', A: arr(A / 100), Iz: arr(Iz / 1e4), Iy: arr(Iy / 1e4), Iyz: arr(Iyz / 1e4), vsup: a - yG, vinf: yG, trace: trace };
}
