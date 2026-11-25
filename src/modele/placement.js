/* =====================================================================
   Placement des étiquettes du dessin : aucune n'en recouvre une autre ni
   ne touche un trait. On essaie des positions de plus en plus éloignées
   du point désigné ; si l'étiquette est loin, un trait de rappel la relie.
   Module sans DOM.
   ===================================================================== */

/** Le segment [x1, y1, x2, y2] traverse-t-il le rectangle [x0, y0, x1, y1] ? (Liang-Barsky) */
export function segmentTouche(r, s) {
  var dx = s[2] - s[0], dy = s[3] - s[1], a = 0, b = 1;
  var p = [-dx, dx, -dy, dy], q = [s[0] - r[0], r[2] - s[0], s[1] - r[1], r[3] - s[1]];
  for (var i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; } else {
      var t = q[i] / p[i];
      if (p[i] < 0) { if (t > b) return false; if (t > a) a = t; } else { if (t < a) return false; if (t < b) b = t; }
    }
  }
  return true;
}
export function rectTouche(a, b) { return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }

/** Deux segments se croisent-ils ? */
function croise(a, b) {
  function cote(s, x, y) { return (s[2] - s[0]) * (y - s[1]) - (s[3] - s[1]) * (x - s[0]); }
  return cote(a, b[0], b[1]) * cote(a, b[2], b[3]) < 0 && cote(b, a[0], a[1]) * cote(b, a[2], a[3]) < 0;
}

/** Plan d'un dessin. bornes : zone permise [x0, y0, x1, y1] ; marge entre deux étiquettes. */
export function creerPlan(bornes, marge) {
  var rects = [], segments = [], posees = [];
  function dedans(r) { return r[0] >= bornes[0] && r[1] >= bornes[1] && r[2] <= bornes[2] && r[3] <= bornes[3]; }
  function libre(r) {
    var m = [r[0] - marge, r[1] - marge, r[2] + marge, r[3] + marge];
    return !posees.some(function (p) { return rectTouche(m, p); }) && !rects.some(function (p) { return rectTouche(r, p); }) && !segments.some(function (s) { return segmentTouche(r, s); });
  }
  return {
    posees: posees, rects: rects, segments: segments,
    rect: function (r) { rects.push(r); },
    /** ep : épaisseur du trait. */
    segment: function (x1, y1, x2, y2, ep) {
      var n = Math.hypot(x2 - x1, y2 - y1) || 1, k = (ep || 2) / 2, ux = -(y2 - y1) / n * k, uy = (x2 - x1) / n * k;
      segments.push([x1 + ux, y1 + uy, x2 + ux, y2 + uy], [x1 - ux, y1 - uy, x2 - ux, y2 - uy]);
    },
    /** Place un rectangle l × h. candidats : coins haut gauche [x, y], du meilleur au moins bon.
     *  rappel(r) : trait de rappel de l'étiquette (ou null) ; il ne doit traverser aucun texte ni symbole.
     *  Retourne { x, y, rang } ou null si rien n'est libre. */
    placer: function (l, h, candidats, rappel) {
      for (var i = 0; i < candidats.length; i++) {
        var c = candidats[i], r = [c[0], c[1], c[0] + l, c[1] + h];
        if (!dedans(r) || !libre(r)) continue;
        var t = rappel ? rappel(r) : null;
        if (t && posees.concat(rects).some(function (p) { return segmentTouche([p[0] + 1, p[1] + 1, p[2] - 1, p[3] - 1], t); })) continue;
        if (t && segments.some(function (s) { return croise(s, t); })) continue;
        posees.push(r);
        if (t) segments.push(t);
        return { x: c[0], y: c[1], rang: i, trait: t };
      }
      return null;
    }
  };
}

/** Coins haut gauche possibles autour d'un point (px, py), de plus en plus loin.
 *  cotes : directions à essayer, dans l'ordre (d droite, g gauche, h haut, b bas). */
export function positionsAutour(px, py, l, h, ecart, cotes, pas, nb) {
  var c = [];
  for (var k = 0; k < (nb || 8); k++) {
    var e = ecart + k * (pas || 10);
    (cotes || 'dghb').split('').forEach(function (d) {
      if (d === 'd') [0, -0.7, 0.7, 1.4, -1.4].forEach(function (t) { c.push([px + e, py - h / 2 + t * h]); });
      if (d === 'g') [0, -0.7, 0.7, 1.4, -1.4].forEach(function (t) { c.push([px - e - l, py - h / 2 + t * h]); });
      if (d === 'h') [0, 0.35, -0.35, 0.5, -0.5].forEach(function (t) { c.push([px - l / 2 + t * l, py - e - h]); });
      if (d === 'b') [0, 0.35, -0.35, 0.5, -0.5].forEach(function (t) { c.push([px - l / 2 + t * l, py + e]); });
    });
  }
  return c;
}

/** Trait de rappel entre le symbole (rectangle z) et l'étiquette r, de bord à bord ; null s'ils sont tout près. */
export function traitRappel(z, r, seuil) {
  function proche(a0, a1, b0, b1) { if (a1 < b0) return [a1, b0]; if (b1 < a0) return [a0, b1]; var m = (Math.max(a0, b0) + Math.min(a1, b1)) / 2; return [m, m]; }
  var x = proche(z[0], z[2], r[0], r[2]), y = proche(z[1], z[3], r[1], r[3]);
  return Math.hypot(x[1] - x[0], y[1] - y[0]) > seuil ? [x[0], y[0], x[1], y[1]] : null;
}
