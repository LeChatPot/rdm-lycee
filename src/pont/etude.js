/* =====================================================================
   Pont thermique – étude : liste de blocs rectangulaires (matériaux et
   zones d'air). Un bloc recouvre ceux qui le précèdent. Chaque opération
   modifie l'étude reçue ou lève une erreur en français. Unités SI.
   Module sans accès au DOM.
   ===================================================================== */
export const FORMAT_PONT = 'rdm-lycee-pont';
export function etudePontVide() { return { format: FORMAT_PONT, version: 1, titre: '', blocs: [], compteur: 0, reference: null }; }
/** Garde les résultats d'une coupe comme référence A ; null pour l'oublier. */
export function garderReference(et, r) {
  if (!r) { et.reference = null; return; }
  var v = { titre: String(r.titre || 'coupe de référence') };
  ['phi', 'psi', 'Tmin', 'fRsi'].forEach(function (k) { v[k] = typeof r[k] === 'number' && isFinite(r[k]) ? r[k] : null; });
  et.reference = v;
}

function verifierBloc(b) {
  var v = { nom: String(b.nom || '').trim() };
  if (!v.nom) throw new Error('Il manque une valeur : nom.');
  if (!isFinite(b.x) || !isFinite(b.y) || b.x === null || b.y === null) throw new Error('Il manque la position x ou y.');
  if (!(b.l > 0)) throw new Error('Largeur : la valeur doit être plus grande que 0.');
  if (!(b.h > 0)) throw new Error('Hauteur : la valeur doit être plus grande que 0.');
  v.x = +b.x; v.y = +b.y; v.l = +b.l; v.h = +b.h;
  if (b.air) {
    if (b.air !== 'int' && b.air !== 'ext') throw new Error('Zone d\'air : intérieur ou extérieur.');
    if (typeof b.T !== 'number' || !isFinite(b.T)) throw new Error('Il manque la température de l\'air.');
    if (!(b.Rs >= 0)) throw new Error('Rs ne peut pas être négative.');
    v.air = b.air; v.T = b.T; v.Rs = b.Rs;
  } else {
    if (!(b.lambda > 0)) throw new Error('Conductivité λ : la valeur doit être plus grande que 0.');
    v.lambda = +b.lambda;
  }
  return v;
}
function rangBloc(et, id) {
  var i = et.blocs.findIndex(function (b) { return b.id === id; });
  if (i < 0) throw new Error('Bloc introuvable.');
  return i;
}
export function ajouterBloc(et, bloc) {
  var b = verifierBloc(bloc);
  et.compteur += 1; b.id = 'b' + et.compteur;
  et.blocs.push(b);
  return b;
}
export function modifierBloc(et, id, bloc) { var i = rangBloc(et, id), b = verifierBloc(bloc); b.id = id; et.blocs[i] = b; }
export function supprimerBloc(et, id) { et.blocs.splice(rangBloc(et, id), 1); }
/** sens = +1 : le bloc passe devant le suivant ; −1 : derrière le précédent. */
export function ordonnerBloc(et, id, sens) {
  var i = rangBloc(et, id), j = i + sens;
  if (j < 0 || j >= et.blocs.length) throw new Error(sens > 0 ? 'Ce bloc est déjà devant les autres.' : 'Ce bloc est déjà derrière les autres.');
  var b = et.blocs[i]; et.blocs[i] = et.blocs[j]; et.blocs[j] = b;
}
export function lireEtudePont(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_PONT || !Array.isArray(o.blocs)) throw new Error('Ce fichier n\'est pas une étude Pont thermique de RDM Lycée.');
  var e = etudePontVide();
  e.titre = String(o.titre || '');
  if (o.reference) garderReference(e, o.reference);
  try { o.blocs.forEach(function (b) { ajouterBloc(e, b); }); } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  return e;
}
