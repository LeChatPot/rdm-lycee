/* =====================================================================
   Flexion déviée — module du moteur RDM Lycée (sans DOM, sans dépendance).
   La poutre est calculée deux fois par la méthode des déplacements :
     plan 1 : flexion selon l'axe y de la section (moment autour de z, Iz) ;
     plan 2 : flexion selon l'axe z de la section (moment autour de y, Iy).
   Les deux résultats sont ensuite superposés (principe de superposition,
   valable en élasticité linéaire et petits déplacements).
   Hypothèses : y et z sont les axes principaux de la section (section
   symétrique) ; les charges passent par le centre de cisaillement (pas de
   torsion) ; pas de déversement.
   Repère : Y vertical vers le haut, Z horizontal ; l'axe y de la section
   est incliné de l'angle α par rapport à la verticale (vers +Z).
   ===================================================================== */

/** Composantes d'une charge selon les axes y et z de la section.
 *  dir : 'verticale' (Y), 'horizontale' (Z) ou 'section' (déjà selon y). */
export function composantes(valeur, dir, alphaRad) {
  var c = Math.cos(alphaRad), s = Math.sin(alphaRad);
  if (dir === 'horizontale') return [valeur * s, valeur * c];
  if (dir === 'section') return [valeur, 0];
  return [valeur * c, -valeur * s];
}

/** Retour au repère vertical / horizontal : [vertical, horizontal]. */
export function versGlobal(u1, u2, alphaRad) {
  var c = Math.cos(alphaRad), s = Math.sin(alphaRad);
  return [u1 * c - u2 * s, u1 * s + u2 * c];
}

/** Contraintes normales extrêmes dans la section : σ(y, z) = −M1·y/I1 − M2·z/I2.
 *  M1 : moment de la flexion selon y (autour de z) ; M2 : selon z (autour de y).
 *  bord : { points [[y, z]], cercles [[y, z, R]] } (m). Retourne { max, min, pMax, pMin } (Pa, m). */
export function contraintesSection(bord, M1, M2, I1, I2) {
  var a = -M1 / I1, b = -M2 / I2, r = { max: -Infinity, min: Infinity, pMax: null, pMin: null };
  function voir(y, z) {
    var s = a * y + b * z;
    if (s > r.max) { r.max = s; r.pMax = [y, z]; }
    if (s < r.min) { r.min = s; r.pMin = [y, z]; }
  }
  bord.points.forEach(function (p) { voir(p[0], p[1]); });
  bord.cercles.forEach(function (c) {
    var n = Math.hypot(a, b);
    if (n === 0) { voir(c[0], c[1]); return; }
    voir(c[0] + c[2] * a / n, c[1] + c[2] * b / n);
    voir(c[0] - c[2] * a / n, c[1] - c[2] * b / n);
  });
  return r;
}

/** Inclinaison de l'axe neutre par rapport à l'axe z de la section (degrés, entre −90 et 90).
 *  σ = 0 ⇔ y = −(M2 / I2) / (M1 / I1) · z. Null si la section n'est pas fléchie. */
export function axeNeutre(M1, M2, I1, I2) {
  var a = M1 / I1, b = M2 / I2;
  if (Math.abs(a) < 1e-300 && Math.abs(b) < 1e-300) return null;
  if (Math.abs(a) < 1e-300) return 90;
  return Math.atan(-b / a) * 180 / Math.PI;
}
