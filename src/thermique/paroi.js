/* =====================================================================
   Thermique – paroi plane multicouche en régime permanent (1D).
   R = e/λ pour chaque couche ; RT = Rsi + ΣR + Rse ; U = 1/RT ;
   φ = U·(Ti − Te). Une couche peut contenir des montants (ossature). Les couches vont de l'intérieur vers l'extérieur.
   Unités SI (m, W/(m·K), m²·K/W, °C, W/m²). Sans dépendance ni DOM.
   ===================================================================== */

/** Types de paroi : résistances superficielles (sens du flux). */
export const TYPES_PAROI = {
  mur: { nom: 'Mur (flux horizontal)', Rsi: 0.13, Rse: 0.04 },
  ventile: { nom: 'Mur avec lame d\'air fortement ventilée', Rsi: 0.13, Rse: 0.13 },
  plafond: { nom: 'Plafond, toiture (flux vers le haut)', Rsi: 0.10, Rse: 0.04 },
  plancher: { nom: 'Plancher bas (flux vers le bas)', Rsi: 0.17, Rse: 0.04 }
};
// VALEURS INDICATIVES : usuelles pour NF EN ISO 6946, relevées dans une
// source secondaire (Knauf) et cohérentes avec les h des TP (7,7 ; 10 ; 25).
export const SOURCE_RS = 'Rsi et Rse : valeurs usuelles (NF EN ISO 6946), indicatives. Vérifie-les dans ton dossier ressource.';

export const SOURCE_OSSATURE = 'Couche avec montants : moyenne des limites haute et basse de la résistance (méthode de NF EN ISO 6946), indicatif.';

/** Part de la surface occupée par les montants d'une couche (0 si aucun). */
export function fractionMontant(c) { return c.montant ? c.montant.largeur / c.montant.entraxe : 0; }

/** Limite haute : la paroi est découpée en bandes où la chaleur va tout droit.
 *  Plusieurs couches à montants : toutes les combinaisons, proportions multipliées. */
function limiteHaute(p) {
  var bandes = [{ f: 1, R: p.Rsi + p.Rse }];
  p.couches.forEach(function (c) {
    var f = fractionMontant(c), suite = [];
    bandes.forEach(function (b) {
      suite.push({ f: b.f * (1 - f), R: b.R + resistance(c) });
      if (f > 0) suite.push({ f: b.f * f, R: b.R + c.e / c.montant.lambda });
    });
    bandes = suite;
  });
  return 1 / bandes.reduce(function (s, b) { return s + b.f / b.R; }, 0);
}
/** Membrane : négligée. Couche donnée par son R (lame d'air) : R. Sinon e/λ. */
function resistance(c) { return c.membrane ? 0 : (c.R > 0 ? c.R : c.e / c.lambda); }
/** Résistance d'une couche homogénéisée (isolant et montants en parallèle). */
function resistanceMoyenne(c) {
  var f = fractionMontant(c);
  return f > 0 ? c.e / ((1 - f) * c.lambda + f * c.montant.lambda) : resistance(c);
}

/** paroi = { couches: [{ e, lambda, membrane?, montant?: { lambda, largeur, entraxe } }], Rsi, Rse, Ti, Te } */
export function calculerParoi(p) {
  if (!p.couches.length) return { ok: false, message: 'Ajoute au moins une couche.' };
  var R = p.couches.map(resistance);
  var somme = R.reduce(function (a, b) { return a + b; }, 0);
  var courante = p.Rsi + somme + p.Rse; // section courante : sans les montants
  var ossature = p.couches.some(function (c) { return c.montant; });
  var haute = courante, basse = courante;
  if (ossature) {
    haute = limiteHaute(p);
    basse = p.Rsi + p.Rse + p.couches.reduce(function (s, c) { return s + resistanceMoyenne(c); }, 0);
  }
  var RT = (haute + basse) / 2, U = 1 / RT, phi = U * (p.Ti - p.Te);
  // températures en section courante : face intérieure, interfaces, face extérieure
  function profil(r, total) {
    var q = (p.Ti - p.Te) / total, T = [p.Ti - q * p.Rsi];
    r.forEach(function (v, i) { T.push(T[i] - q * v); });
    return T;
  }
  var T = profil(R, courante), x = [0];
  p.couches.forEach(function (c, i) { x.push(x[i] + c.e); });
  var res = {
    ok: true, R: R, somme: somme, RT: RT, U: U, phi: phi, T: T, x: x, epaisseur: x[x.length - 1], Tsi: T[0], Tse: T[T.length - 1],
    ossature: ossature, haute: haute, basse: basse, courante: courante, Ucourant: 1 / courante
  };
  if (ossature) {
    var Rm = p.couches.map(function (c) { return c.montant ? c.e / c.montant.lambda : resistance(c); });
    res.Tmontant = profil(Rm, p.Rsi + p.Rse + Rm.reduce(function (a, b) { return a + b; }, 0));
    // au-delà de 1,5, les deux limites sont trop éloignées pour que la moyenne ait un sens
    res.valable = haute / basse <= 1.5;
    res.erreurMax = (haute - basse) / (2 * RT);
  }
  return res;
}

/** Écart relatif de b par rapport à a (−0,25 = 25 % de moins). */
export function ecart(a, b) { return a === 0 ? 0 : b / a - 1; }
