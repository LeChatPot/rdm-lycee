/* =====================================================================
   Pont thermique – exemples prêts à ouvrir. Conductivités de la
   bibliothèque Th-Bat ; dimensions d'exemple.
   ===================================================================== */
import { TYPES_PAROI } from '../thermique/paroi.js';
import { etudePontVide, choisirLiaison, remplacerParoi, comparerVariante } from './etude.js';
import { coucheBiblio } from './liaisons.js';

export function zoneAir(type, x, y, l, h, T) {
  var i = type === 'int';
  return { nom: i ? 'Air intérieur' : 'Air extérieur', air: type, T: T === undefined ? (i ? 19 : -5) : T, Rs: i ? TYPES_PAROI.mur.Rsi : TYPES_PAROI.mur.Rse, x: x, y: y, l: l, h: h };
}
function exemple(titre, type, mur, deux) {
  var e = etudePontVide();
  e.titre = titre;
  choisirLiaison(e, type);
  remplacerParoi(e, 0, 'mur', mur.map(function (c) { return coucheBiblio(c[0], c[1]); }));
  if (deux) comparerVariante(e, true);
  return e;
}
var ITI = [['Laine de roche', 0.14], ['Béton plein', 0.2]], ITE = [['Béton plein', 0.2], ['Laine de roche', 0.14]];
export const EXEMPLES_PONT = [
  { nom: 'Plancher, mur isolé par l\'intérieur', etude: function () { return exemple('Plancher, isolation intérieure', 'plancher', ITI); } },
  { nom: 'Plancher, mur isolé par l\'extérieur', etude: function () { return exemple('Plancher, isolation extérieure', 'plancher', ITE); } },
  { nom: 'Plancher : intérieur ou extérieur (A / B)', etude: function () { return exemple('Isolation intérieure ou extérieure', 'plancher', ITI, true); } },
  { nom: 'Angle de mur isolé par l\'intérieur', etude: function () { return exemple('Angle de mur', 'angle', ITI); } },
  { nom: 'Plancher bas : intérieur ou extérieur (A / B)', etude: function () { return exemple('Plancher bas', 'bas', ITI, true); } }
];
