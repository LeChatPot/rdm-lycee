/* =====================================================================
   Interface – cartes en bandes nettes : un triangle où la valeur varie
   linéairement est découpé exactement aux seuils (commun aux pages
   Sections et Éléments finis).
   ===================================================================== */
/** t : triangle [[x, y, v] × 3] ; seuils croissants ; ajouter(rang de bande, contour [[x, y]…]). */
function decouperTriangle(t, seuils, ajouter) {
  const lo = Math.min(t[0][2], t[1][2], t[2][2]), hi = Math.max(t[0][2], t[1][2], t[2][2]);
  for (let i = 0; i <= seuils.length; i++) {
    const a = i ? seuils[i - 1] : -Infinity, b = i < seuils.length ? seuils[i] : Infinity;
    if (hi < a || lo > b || (hi === a && lo < a) || (lo === b && hi > b)) continue;
    let p = t;
    if (lo < a) p = couper(p, a, 1);
    if (hi > b) p = couper(p, b, -1);
    if (p.length > 2) ajouter(i, p);
  }
}
/** Garde la partie du contour où s·(v − seuil) ≥ 0. */
function couper(p, seuil, s) {
  const r = [];
  p.forEach((q, i) => {
    const n = p[(i + 1) % p.length], da = s * (q[2] - seuil), db = s * (n[2] - seuil);
    if (da >= 0) r.push(q);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const k = da / (da - db); r.push([q[0] + (n[0] - q[0]) * k, q[1] + (n[1] - q[1]) * k, seuil]); }
  });
  return r;
}
/** Chemins par bande d'un maillage de triangles à 6 nœuds. points(i) → [x, y, v]. Retourne { rang: 'M…' }. */
export function cheminsBandes(tri, points, seuils) {
  const c = {};
  tri.forEach(t => {
    const Q = t.map(points);
    [[0, 3, 5], [3, 1, 4], [5, 4, 2], [3, 4, 5]].forEach(z => decouperTriangle([Q[z[0]], Q[z[1]], Q[z[2]]], seuils, (i, p) => { (c[i] = c[i] || []).push('M' + p.map(w => w[0].toFixed(1) + ',' + w[1].toFixed(1)).join('L') + 'z'); }));
  });
  Object.keys(c).forEach(k => { c[k] = c[k].join(''); });
  return c;
}
