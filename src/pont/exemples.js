/* =====================================================================
   Pont thermique – exemples prêts à ouvrir. Conductivités de la
   bibliothèque Th-bat ; dimensions d'exemple.
   ===================================================================== */
import { CONDUCTIVITES } from '../thermique/materiaux.js';
import { TYPES_PAROI } from '../thermique/paroi.js';
import { etudePontVide, ajouterBloc } from './etude.js';

function etudeBlocs(titre, liste) {
  var e = etudePontVide();
  e.titre = titre;
  liste.forEach(function (b) { ajouterBloc(e, b); });
  return e;
}
function matiere(nom, x, y, l, h) {
  var m = CONDUCTIVITES.find(function (q) { return q.nom.indexOf(nom) === 0; });
  return { nom: m.nom.replace(/ \(.*\)$/, ''), lambda: m.lambda, x: x, y: y, l: l, h: h };
}
export function zoneAir(type, x, y, l, h, T) {
  var i = type === 'int';
  return { nom: i ? 'Air intérieur' : 'Air extérieur', air: type, T: T === undefined ? (i ? 19 : -5) : T, Rs: i ? TYPES_PAROI.mur.Rsi : TYPES_PAROI.mur.Rse, x: x, y: y, l: l, h: h };
}
var autour = function () { return [zoneAir('ext', -0.2, 0, 0.2, 2.2), zoneAir('int', 0.34, 0, 1.06, 1), zoneAir('int', 0.34, 1.2, 1.06, 1)]; };

export const EXEMPLES_PONT = [
  { nom: 'Plancher, mur isolé par l\'intérieur', etude: function () {
    return etudeBlocs('Plancher, isolation intérieure', [matiere('Béton plein', 0, 0, 0.2, 2.2), matiere('Laine de roche', 0.2, 0, 0.14, 2.2), matiere('Béton plein', 0.2, 1, 1.2, 0.2)].concat(autour()));
  } },
  { nom: 'Plancher, mur isolé par l\'extérieur', etude: function () {
    return etudeBlocs('Plancher, isolation extérieure', [matiere('Laine de roche', 0, 0, 0.14, 2.2), matiere('Béton plein', 0.14, 0, 0.2, 2.2), matiere('Béton plein', 0.34, 1, 1.06, 0.2)].concat(autour()));
  } },
  { nom: 'Angle de mur isolé par l\'intérieur', etude: function () {
    return etudeBlocs('Angle de mur', [matiere('Béton plein', 0, 0, 1.4, 1.4), matiere('Laine de roche', 0.2, 0.2, 1.2, 1.2), zoneAir('int', 0.34, 0.34, 1.06, 1.06), zoneAir('ext', -0.2, -0.2, 0.2, 1.6), zoneAir('ext', 0, -0.2, 1.4, 0.2)]);
  } }
];
