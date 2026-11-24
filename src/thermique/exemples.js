/* =====================================================================
   Thermique – exemples prêts à ouvrir. Matériaux de la bibliothèque
   (Th-bat) ; les épaisseurs et le Sd du pare-vapeur sont des valeurs
   d'exemple, à remplacer par celles du dossier.
   ===================================================================== */
import { CONDUCTIVITES } from './materiaux.js';
import { etudeThermiqueVide, ajouterCouche, definirAmbiances, comparer } from './etude.js';

function lib(nom, e, plus) {
  var m = CONDUCTIVITES.find(function (q) { return q.nom.indexOf(nom) === 0; });
  var c = { nom: m.nom.replace(/ \(.*\)$/, ''), e: e, lambda: m.lambda };
  ['mu', 'rho', 'cp'].forEach(function (k) { if (m[k]) c[k] = m[k]; });
  return Object.assign(c, plus || {});
}
function etude(titre, A, B) {
  var e = etudeThermiqueVide();
  e.titre = titre;
  definirAmbiances(e, 'mur', 19, -5, 0.13, 0.04, 0.5, 0.8);
  A.forEach(function (c) { ajouterCouche(e, 0, c); });
  if (B) { B.forEach(function (c) { ajouterCouche(e, 1, c); }); comparer(e, true); }
  return e;
}
var platre = function () { return lib('Plaque de plâtre', 0.013); }, beton = function () { return lib('Béton plein', 0.2); };
var laine = function (plus) { return lib('Laine de roche', 0.14, plus); }, enduit = function () { return lib('Mortier, enduit ciment', 0.015); };
var ossature = function () { return laine({ montant: { lambda: 0.13, largeur: 0.045, entraxe: 0.6 } }); };
var parement = function () { return lib('OSB', 0.012); };

export const EXEMPLES_THERMIQUE = [
  { nom: 'Mur béton isolé par l\'intérieur', etude: function () { return etude('Mur béton, isolation intérieure', [platre(), laine(), beton()]); } },
  { nom: 'Isolation intérieure ou extérieure (A / B)', etude: function () { return etude('Isolation intérieure ou extérieure', [platre(), laine(), beton()], [beton(), laine(), enduit()]); } },
  { nom: 'Mur à ossature bois, sans et avec pare-vapeur (A / B)', etude: function () {
    return etude('Ossature bois et pare-vapeur', [platre(), ossature(), parement()], [platre(), { nom: 'Pare-vapeur', membrane: true, sd: 18 }, ossature(), parement()]);
  } }
];
