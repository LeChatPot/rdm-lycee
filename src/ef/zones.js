/* =====================================================================
   Éléments finis, thermique – zones d'un autre matériau dans la pièce
   (mur en couches : brique, plâtre, isolant ; tube en deux couches).
   Une zone est un rectangle { x, y, b, h } posé dans la pièce, avec son
   propre matériau ; ailleurs, c'est le matériau de la pièce. Comme les
   « lignes intérieures » de RDM 7, le bord de chaque zone devient une
   ligne du maillage : chaque triangle est d'un seul matériau.
   Une zone posée dans une autre la remplace. Sans DOM, longueurs en mm.
   ===================================================================== */
import { ligneBrisee, dansLigne } from '../section/geometrie.js';
import { maillerMixte } from '../section/maillage_mixte.js';

/** Contour (rectangle) d'une zone, au format des contours de la pièce. */
export function contourZone(z) {
  return { type: 'poly', pts: [[z.x, z.y], [z.x + z.b, z.y], [z.x + z.b, z.y + z.h], [z.x, z.y + z.h]].map(function (p) { return { x: p[0], y: p[1], r: 0 }; }) };
}
/** Le point (x, y) est-il dans la matière de la pièce ? */
function dansMatiere(e, x, y) { var d = false; e.contours.forEach(function (c) { if (dansLigne(ligneBrisee(c, 16), x, y)) d = !c.trou; }); return d; }
/** Message si la zone n'est pas entièrement dans la matière de la pièce, sinon ''. */
export function verifierZone(e, z) {
  if (!(z.b > 0 && z.h > 0)) return 'La largeur et la hauteur de la zone doivent être plus grandes que 0.';
  var n = 8, ok = true;
  // points pris très légèrement à l'intérieur du rectangle : un bord commun avec la pièce est permis
  for (var i = 0; i <= n && ok; i++) for (var j = 0; j <= n && ok; j++) {
    var x = z.x + z.b * (1e-6 + (1 - 2e-6) * i / n), y = z.y + z.h * (1e-6 + (1 - 2e-6) * j / n);
    if (!dansMatiere(e, x, y)) ok = false;
  }
  return ok ? '' : 'La zone doit être entièrement dans la pièce (et pas dans un trou).';
}
/** Numéro de la zone (la dernière posée l'emporte) qui contient le point, ou −1. */
export function zoneEn(e, x, y) {
  for (var k = (e.zones || []).length - 1; k >= 0; k--) { var z = e.zones[k]; if (x >= z.x - 1e-9 && x <= z.x + z.b + 1e-9 && y >= z.y - 1e-9 && y <= z.y + z.h + 1e-9) return k; }
  return -1;
}
/** Maillage commun à la pièce et à ses zones : { noeuds, tri, bord [{ a, m, b, cle }], zone [numéro de zone ou −1 par triangle] } ou null.
 *  Seuls les côtés de la pièce gardent leur repère (cle « contour-côté ») : le bord des zones est une ligne intérieure. */
export function maillerZones(e, nb, A) {
  var nc = e.contours.length, s = { contours: e.contours.concat(e.zones.map(contourZone)) }, m = maillerMixte(s, nb, A);
  if (!m) return null;
  var zone = m.tri.map(function (t) {
    var N = m.noeuds, x = (N[t[0]].x + N[t[1]].x + N[t[2]].x) / 3, y = (N[t[0]].y + N[t[1]].y + N[t[2]].y) / 3;
    return zoneEn(e, x, y);
  });
  // côtés du bord de la pièce seulement (ceux des zones qui sont sur le bord de la pièce ont gardé le repère de la pièce)
  var bord = m.bord.filter(function (b) { return +b.cle.split('-')[0] < nc; });
  return { noeuds: m.noeuds, tri: m.tri, bord: bord, zone: zone };
}
/** Conductivité λ (W/(m·K)) et ρ·Cp (J/(m³·K)) de chaque triangle. */
export function proprietesZones(e, m) {
  var mat = function (k) { return k < 0 ? e.thermo : e.zones[k].thermo; };
  return {
    lambdas: m.zone.map(function (k) { return mat(k).lambda; }),
    rhocs: m.zone.map(function (k) { var q = mat(k); return (q.rho || 0) * (q.cp || 0); })
  };
}
