/* =====================================================================
   Thermique – paroi plane multicouche en régime permanent (1D).
   R = e/λ pour chaque couche ; RT = Rsi + ΣR + Rse ; U = 1/RT ;
   φ = U·(Ti − Te). Les couches vont de l'intérieur vers l'extérieur.
   Unités SI (m, W/(m·K), m²·K/W, °C, W/m²). Sans dépendance ni DOM.
   ===================================================================== */

/** Types de paroi : résistances superficielles (sens du flux). */
export const TYPES_PAROI = {
  mur: { nom: 'Mur (flux horizontal)', Rsi: 0.13, Rse: 0.04 },
  plafond: { nom: 'Plafond, toiture (flux vers le haut)', Rsi: 0.10, Rse: 0.04 },
  plancher: { nom: 'Plancher bas (flux vers le bas)', Rsi: 0.17, Rse: 0.04 }
};
// VALEURS INDICATIVES : usuelles pour NF EN ISO 6946, relevées dans une
// source secondaire (Knauf) et cohérentes avec les h des TP (7,7 ; 10 ; 25).
export const SOURCE_RS = 'Rsi et Rse : valeurs usuelles (NF EN ISO 6946), indicatives. Vérifie-les dans ton dossier ressource.';

/** paroi = { couches: [{ e, lambda }], Rsi, Rse, Ti, Te } */
export function calculerParoi(p) {
  if (!p.couches.length) return { ok: false, message: 'Ajoute au moins une couche.' };
  var R = p.couches.map(function (c) { return c.e / c.lambda; });
  var somme = R.reduce(function (a, b) { return a + b; }, 0);
  var RT = p.Rsi + somme + p.Rse, U = 1 / RT, phi = U * (p.Ti - p.Te);
  // températures : face intérieure, interfaces, face extérieure
  var T = [p.Ti - phi * p.Rsi], x = [0];
  p.couches.forEach(function (c, i) { T.push(T[i] - phi * R[i]); x.push(x[i] + c.e); });
  return { ok: true, R: R, somme: somme, RT: RT, U: U, phi: phi, T: T, x: x, epaisseur: x[x.length - 1], Tsi: T[0], Tse: T[T.length - 1] };
}

/** Écart relatif de b par rapport à a (−0,25 = 25 % de moins). */
export function ecart(a, b) { return a === 0 ? 0 : b / a - 1; }
