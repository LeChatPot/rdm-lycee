/* =====================================================================
   Thermique – confort d'été : paroi soumise à une température extérieure
   qui varie en sinusoïde sur 24 h. Matrices de transfert (méthode de
   NF EN ISO 13786 pour les couches planes homogènes) : déphasage, facteur
   d'amortissement, capacité thermique côté intérieur. Contrôlé sur les
   exemples des Règles Th-Bat 2020 (29/04/2026), § 6.3.1bis.3. Ce n'est pas
   un calcul de confort du logement (soleil, ventilation, occupation).
   Sans dépendance ni DOM. Unités SI.
   ===================================================================== */
export const SOURCE_CONFORT = 'Régime périodique de 24 h, en section courante (NF EN ISO 13786, reprise par les Règles Th-Bat, § 6.3.1bis) ; ce n\'est pas un calcul de confort du logement. Capacité intérieure sans Rsi ni Rse, comme pour la RE2020. ρ et Cp : Règles Th-Bat (ρ au milieu de la plage donnée).';
export const PERIODE = 86400;

// nombres complexes [réel, imaginaire] et matrices 2 × 2 [[a, b], [c, d]]
function plus(a, b) { return [a[0] + b[0], a[1] + b[1]]; }
function fois(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
function sur(a, b) { var d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
function module(a) { return Math.hypot(a[0], a[1]); }
function angle(a) { return Math.atan2(a[1], a[0]); }
function produit(m, n) {
  return [0, 1].map(function (i) { return [0, 1].map(function (j) { return plus(fois(m[i][0], n[0][j]), fois(m[i][1], n[1][j])); }); });
}
function resistancePure(R) { return [[[1, 0], [-R, 0]], [[0, 0], [1, 0]]]; }
/** Matrice d'une couche homogène ; c = ρ·Cp en J/(m³·K). */
function matriceCouche(e, lambda, c) {
  var d = Math.sqrt(lambda * PERIODE / (Math.PI * c)), x = e / d;
  var ch = Math.cosh(x), sh = Math.sinh(x), co = Math.cos(x), si = Math.sin(x);
  var z11 = [ch * co, sh * si];
  return [
    [z11, [-d / (2 * lambda) * (sh * co + ch * si), -d / (2 * lambda) * (ch * si - sh * co)]],
    [[-lambda / d * (sh * co - ch * si), -lambda / d * (sh * co + ch * si)], z11]
  ];
}
/** Profondeur de pénétration (m) d'une oscillation de 24 h. */
export function profondeur(lambda, rho, cp) { return Math.sqrt(lambda * PERIODE / (Math.PI * rho * cp)); }

/** Couche sans masse : membrane (négligée) ou lame d'air donnée par R. */
function sansMasse(c) { return !!c.membrane || c.R > 0; }
/** Matrice de toute la paroi, de l'intérieur vers l'extérieur ; k : part de l'inertie prise en compte. */
function matriceParoi(p, k) {
  var z = resistancePure(p.Rsi);
  p.couches.forEach(function (c) {
    if (c.membrane) return;
    z = produit(c.R > 0 ? resistancePure(c.R) : matriceCouche(c.e, c.lambda, c.rho * c.cp * k), z);
  });
  return produit(resistancePure(p.Rse), z);
}

/** Capacité thermique surfacique intérieure, J/(m²·K) : |Y11 − Y12| / ω. */
function capacite(z) { return PERIODE / (2 * Math.PI) * module(sur(plus(z[0][0], [-1, 0]), z[0][1])); }

/** p = { couches: [{ e, lambda, rho, cp } ou { R } ou { membrane }], Rsi, Rse } */
export function calculerConfort(p) {
  if (!p.couches.length) return { ok: false, message: 'Ajoute au moins une couche.' };
  var manque = p.couches.findIndex(function (c) { return !sansMasse(c) && !(c.rho > 0 && c.cp > 0); });
  if (manque >= 0) return { ok: false, message: 'Il manque ρ ou Cp pour la couche ' + (manque + 1) + ' (' + p.couches[manque].nom + ').' };
  var U = 1 / (p.Rsi + p.Rse + p.couches.reduce(function (s, c) { return s + (c.membrane ? 0 : (c.R > 0 ? c.R : c.e / c.lambda)); }, 0));
  // le déphasage est suivi pas à pas en augmentant l'inertie, pour ne pas
  // perdre de tour quand il dépasse 12 h
  var N = 200, phase = 0, avant = 0, z;
  for (var i = 1; i <= N; i++) {
    z = matriceParoi(p, Math.pow(i / N, 2));
    var a = angle([-z[0][1][0], -z[0][1][1]]), d = a - avant;
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    phase += d; avant = a;
  }
  var Z12 = z[0][1], Y12 = 1 / module(Z12), Y11 = sur([-z[0][0][0], -z[0][0][1]], Z12), Y22 = sur([-z[1][1][0], -z[1][1][1]], Z12);
  var heures = PERIODE / 3600 / (2 * Math.PI);
  return {
    ok: true, U: U, Y12: Y12, f: Y12 / U, dephasage: phase * heures,
    Y11: module(Y11), avance11: angle(Y11) * heures, Y22: module(Y22), avance22: angle(Y22) * heures,
    kappa: capacite(z), // avec Rsi et Rse (exemples de la norme)
    chi: capacite(matriceParoi({ couches: p.couches, Rsi: 0, Rse: 0 }, 1)) // sans (RT2012, RE2020 : § 6.3.1bis.1.5.1)
  };
}
