/* =====================================================================
   Thermique – vapeur d'eau dans la paroi (diagramme de Glaser), en régime
   permanent, en section courante. INDICATIF : ce n'est pas un bilan sur
   l'année, et les textes officiels de la méthode n'ont pas été relus.
   Sans dépendance ni DOM.
   ===================================================================== */
export const SOURCE_HUMIDITE = 'Diagramme de Glaser en régime permanent, pour ces paramètres seulement : indicatif, ce n\'est pas un bilan sur l\'année. μ : Règles Th-Bat (valeur « sec »).';
export const DELTA0 = 2e-10; // perméabilité de l'air à la vapeur, kg/(m·s·Pa) (valeur usuelle)

/** Pression de vapeur saturante (Pa), formule de Magnus-Tetens, eau ou glace. */
export function pressionSaturante(t) {
  return t >= 0 ? 610.5 * Math.exp(17.269 * t / (237.3 + t)) : 610.5 * Math.exp(21.875 * t / (265.5 + t));
}
/** Température de rosée (°C) pour une pression de vapeur p. */
export function pointDeRosee(p) {
  var l = Math.log(p / 610.5);
  return p >= 610.5 ? 237.3 * l / (17.269 - l) : 265.5 * l / (21.875 - l);
}
/** Épaisseur d'air équivalente Sd (m) ; NaN si elle n'est pas connue.
 *  Métal (λ ≥ 15 W/(m·K)) : étanche à la vapeur (μ infini, Règles Th-Bat § 2.2.8), pris égal à 1 000 000. */
export const MU_METAL = 1e6;
export function sdCouche(c) {
  if (c.sd > 0) return c.sd;
  var mu = c.mu > 0 ? c.mu : (c.lambda >= 15 ? MU_METAL : NaN);
  return mu * c.e;
}

/** p = { couches, Ti, Te, HRi, HRe (0 à 1) } ; r = résultat de calculerParoi(p). */
export function calculerHumidite(p, r) {
  if (!r.ok) return { ok: false, message: r.message };
  var sd = p.couches.map(sdCouche), manque = p.couches.findIndex(function (c, i) { return !(sd[i] > 0); });
  if (manque >= 0) return { ok: false, message: 'Il manque μ ou Sd pour la couche ' + (manque + 1) + ' (' + p.couches[manque].nom + ').' };
  var pi = p.HRi * pressionSaturante(p.Ti), pe = p.HRe * pressionSaturante(p.Te);
  // points : chaque couche est subdivisée, car psat n'est pas linéaire
  var pts = [], s = 0, N = 40;
  p.couches.forEach(function (c, i) {
    for (var k = i ? 1 : 0; k <= N; k++) {
      var f = k / N;
      pts.push({ couche: i, f: f, x: r.x[i] + c.e * f, s: s + sd[i] * f, T: r.T[i] + (r.T[i + 1] - r.T[i]) * f });
    }
    s += sd[i];
  });
  pts.forEach(function (q) { q.psat = pressionSaturante(q.T); });
  var Sd = s;
  // corde tendue sous psat : enveloppe convexe inférieure des points
  var ob = [{ s: 0, p: Math.min(pi, pts[0].psat), q: null }];
  pts.forEach(function (q, i) { if (i > 0 && i < pts.length - 1) ob.push({ s: q.s, p: q.psat, q: q }); });
  ob.push({ s: Sd, p: Math.min(pe, pts[pts.length - 1].psat), q: null });
  var h = [];
  ob.forEach(function (o) {
    while (h.length >= 2) {
      var a = h[h.length - 2], b = h[h.length - 1];
      if ((b.p - a.p) * (o.s - a.s) >= (o.p - a.p) * (b.s - a.s)) h.pop(); else break;
    }
    h.push(o);
  });
  pts.forEach(function (q) {
    var k = 1;
    while (k < h.length - 1 && h[k].s < q.s) k++;
    var a = h[k - 1], b = h[k];
    q.pv = b.s > a.s ? a.p + (b.p - a.p) * (q.s - a.s) / (b.s - a.s) : a.p;
  });
  // débit condensé (kg/(m²·s)) : vapeur qui arrive moins vapeur qui repart
  var zones = [], total = 0;
  for (var k = 1; k < h.length - 1; k++) {
    var g = DELTA0 * ((h[k - 1].p - h[k].p) / (h[k].s - h[k - 1].s) - (h[k].p - h[k + 1].p) / (h[k + 1].s - h[k].s));
    total += g;
    zones.push({ x: h[k].q.x, couche: h[k].q.couche, T: h[k].q.T, g: g });
  }
  return {
    ok: true, pi: pi, pe: pe, Sd: Sd, sd: sd, points: pts, condense: zones.length > 0, zones: zones,
    debit: total * 86400 * 1000, // g/(m²·jour)
    x0: zones.length ? zones[0].x : null, x1: zones.length ? zones[zones.length - 1].x : null,
    rosee: pointDeRosee(pi), surface: pi > pts[0].psat
  };
}
