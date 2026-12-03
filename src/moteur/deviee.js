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

/* ---------- sections à axes principaux inclinés (cornières) ----------
   Repère de la section : y, z passant par G ; Iz = ∫y² dA, Iy = ∫z² dA, Iyz = ∫y·z dA.
   Axe principal 1 : y' = y·cos θ + z·sin θ, avec tan 2θ = 2·Iyz / (Iz − Iy) ;
   I1 = ∫y'² dA (le plus grand), I2 = ∫z'² dA, et ∫y'·z' dA = 0 (cercle de Mohr des moments quadratiques). */

/** Moments quadratiques selon les axes tournés de θ (rad) : { I1 = ∫y'², I2 = ∫z'², I12 = ∫y'z' }. */
export function inertiesTournees(Iz, Iy, Iyz, theta) {
  var c = Math.cos(theta), s = Math.sin(theta);
  return {
    I1: Iz * c * c + 2 * Iyz * s * c + Iy * s * s,
    I2: Iz * s * s - 2 * Iyz * s * c + Iy * c * c,
    I12: (Iy - Iz) * s * c + Iyz * (c * c - s * s)
  };
}

/** Axes principaux : { theta (rad, entre −90° et 90°), I1, I2 }. Section symétrique (Iyz nul) : θ = 0, I1 = Iz, I2 = Iy. */
export function axesPrincipaux(Iz, Iy, Iyz) {
  if (!Iyz || Math.abs(Iyz) <= 1e-9 * Math.max(Math.abs(Iz), Math.abs(Iy))) return { theta: 0, I1: Iz, I2: Iy };
  var theta = 0.5 * Math.atan2(2 * Iyz, Iz - Iy), t = inertiesTournees(Iz, Iy, Iyz, theta);
  return { theta: theta, I1: t.I1, I2: t.I2 };
}

/** Bord de la section exprimé dans les axes tournés de θ : (y, z) → (y', z'). */
export function tournerBord(bord, theta) {
  var c = Math.cos(theta), s = Math.sin(theta);
  function t(p) { return [p[0] * c + p[1] * s, -p[0] * s + p[1] * c].concat(p.slice(2)); }
  return { points: bord.points.map(t), cercles: bord.cercles.map(t) };
}

/** Composantes selon les axes principaux (u1 selon y', u2 selon z') ramenées aux axes y, z de la section. */
export function versSection(u1, u2, theta) {
  var c = Math.cos(theta), s = Math.sin(theta);
  return [u1 * c - u2 * s, u1 * s + u2 * c];
}
