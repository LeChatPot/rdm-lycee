/* =====================================================================
   Sections dessinées – géométrie : contours faits de segments et d'arcs
   (sommets arrondis, cercles), aire, centre de gravité, moments
   quadratiques, axes principaux, modules de flexion. Sans DOM. Longueurs
   en mm ; x vers la droite, y vers le haut.
   ---------------------------------------------------------------------
   Contour : { type: 'poly', pts: [{ x, y, r }] } ou { type: 'cercle', x, y, r } ;
   trou: true pour un évidement. Section : un contour plein et des trous.
   Intégrales calculées sur le bord (formule de Green) : exactes sur les
   segments, à la précision de la machine sur les arcs.
   ===================================================================== */

/** cle : repère du côté dans le contour : « 2s » part du point 2, « 2a » est l'arrondi du point 2, « 0c » le cercle.
    Arêtes d'un contour : { t: 'l', a, b } ou { t: 'a', c, r, d0, d1 } (arc de centre c, angles d0 à d1). */
export function aretes(ct) {
  if (ct.type === 'cercle') {
    var e = [];
    for (var q = 0; q < 4; q++) { var c4 = arc({ x: ct.x, y: ct.y }, ct.r, q * Math.PI / 2, (q + 1) * Math.PI / 2); c4.cle = '0c'; e.push(c4); }
    return e;
  }
  var p = ct.pts, n = p.length, sommets = p.map(function (s, i) {
    var a = p[(i + n - 1) % n], b = p[(i + 1) % n], r = s.r || 0;
    if (!(r > 0)) return { entree: s, sortie: s, arc: null };
    var ua = unitaire(s, a), ub = unitaire(s, b), cos = ua.x * ub.x + ua.y * ub.y, demi = Math.acos(Math.max(-1, Math.min(1, cos))) / 2, d = r / Math.tan(demi);
    if (!(demi > 1e-6) || demi > Math.PI / 2 - 1e-6) return { entree: s, sortie: s, arc: null };
    var E = { x: s.x + ua.x * d, y: s.y + ua.y * d }, F = { x: s.x + ub.x * d, y: s.y + ub.y * d }, bi = unitaire({ x: 0, y: 0 }, { x: ua.x + ub.x, y: ua.y + ub.y }), h = r / Math.sin(demi), c = { x: s.x + bi.x * h, y: s.y + bi.y * h };
    var d0 = Math.atan2(E.y - c.y, E.x - c.x), d1 = Math.atan2(F.y - c.y, F.x - c.x), dd = d1 - d0;
    while (dd > Math.PI) dd -= 2 * Math.PI;
    while (dd < -Math.PI) dd += 2 * Math.PI;
    return { entree: E, sortie: F, arc: arc(c, r, d0, d0 + dd), d: d };
  });
  var l = [];
  sommets.forEach(function (s, i) {
    if (s.arc) { s.arc.cle = i + 'a'; l.push(s.arc); }
    var t = sommets[(i + 1) % n];
    if (Math.hypot(t.entree.x - s.sortie.x, t.entree.y - s.sortie.y) > 1e-9) l.push({ t: 'l', a: s.sortie, b: t.entree, cle: i + 's' });
  });
  return l;
}
function arc(c, r, d0, d1) { return { t: 'a', c: c, r: r, d0: d0, d1: d1 }; }
function unitaire(a, b) { var L = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / L, y: (b.y - a.y) / L }; }
/** Point d'une arête, t de 0 à 1. */
export function pointArete(e, t) {
  if (e.t === 'l') return { x: e.a.x + (e.b.x - e.a.x) * t, y: e.a.y + (e.b.y - e.a.y) * t };
  var d = e.d0 + (e.d1 - e.d0) * t;
  return { x: e.c.x + e.r * Math.cos(d), y: e.c.y + e.r * Math.sin(d) };
}
export function longueurArete(e) { return e.t === 'l' ? Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) : e.r * Math.abs(e.d1 - e.d0); }
/** Contour en ligne brisée (arcs en n morceaux par quart de tour). */
export function ligneBrisee(ct, n) {
  var l = [];
  aretes(ct).forEach(function (e) { var k = e.t === 'l' ? 1 : Math.max(2, Math.ceil(Math.abs(e.d1 - e.d0) / (Math.PI / 2) * (n || 24))); for (var i = 0; i < k; i++) l.push(pointArete(e, i / k)); });
  return l;
}
function aireSignee(l) { var s = 0; l.forEach(function (p, i) { var q = l[(i + 1) % l.length]; s += p.x * q.y - q.x * p.y; }); return s / 2; }
export function dansLigne(l, x, y) {
  var d = false;
  for (var i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i].y > y) !== (l[j].y > y) && x < (l[j].x - l[i].x) * (y - l[i].y) / (l[j].y - l[i].y) + l[i].x) d = !d;
  return d;
}
function croisent(a, b, c, d) {
  function o(p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); }
  var e = 1e-9 * (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) + Math.abs(d.x - c.x) + Math.abs(d.y - c.y) + 1);
  var x = o(a, b, c), y = o(a, b, d), z = o(c, d, a), w = o(c, d, b);
  return ((x > e && y < -e) || (x < -e && y > e)) && ((z > e && w < -e) || (z < -e && w > e));
}
function surSegment(p, a, b, tol) {
  var dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y) < tol;
}
/** Vérifie la section ; retourne '' ou un message en français. */
export function verifierSection(s) {
  var pleins = s.contours.filter(function (c) { return !c.trou; });
  if (!pleins.length) return 'Dessine le contour de la section.';
  // section en plusieurs matériaux : plusieurs contours pleins (leurs positions sont vérifiées par verifierMixte)
  var mixte = pleins.some(function (c) { return c.mat; });
  if (pleins.length > 1 && !mixte) return 'La section doit être d\'un seul morceau : garde un seul contour plein.';
  for (var i = 0; i < s.contours.length; i++) {
    var c = s.contours[i], nom = c.trou ? 'Trou ' + s.contours.filter(function (q, k) { return q.trou && k <= i; }).length : 'Contour';
    if (c.type === 'cercle') { if (!(c.r > 0)) return nom + ' : le rayon doit être plus grand que 0.'; continue; }
    if (c.pts.length < 3) return nom + ' : il faut au moins trois points.';
    for (var k = 0; k < c.pts.length; k++) {
      var p = c.pts[k], q = c.pts[(k + 1) % c.pts.length];
      if (!isFinite(p.x) || !isFinite(p.y)) return nom + ' : il manque une coordonnée.';
      if (Math.hypot(p.x - q.x, p.y - q.y) < 1e-6) return nom + ' : deux points sont au même endroit.';
    }
    var m = rayonsTropGrands(c);
    if (m) return nom + ' : le rayon du point ' + m + ' est trop grand pour les côtés voisins.';
    var l = ligneBrisee(c, 8);
    var br = ligneBrisee(c, 2), tl = Math.max.apply(null, br.map(function (p) { return Math.abs(p.x) + Math.abs(p.y); })) || 1;
    for (a = 0; a < br.length; a++) for (b = 0; b < br.length; b++) if (b !== a && (b + 1) % br.length !== a && surSegment(br[a], br[b], br[(b + 1) % br.length], 1e-9 * tl)) return nom + ' : le tracé se touche lui-même.';
    if (Math.abs(aireSignee(l)) < 1e-6) return nom + ' : l\'aire est nulle.';
    for (var a = 0; a < l.length; a++) for (var b = a + 2; b < l.length; b++) if (!(a === 0 && b === l.length - 1) && croisent(l[a], l[a + 1], l[b], l[(b + 1) % l.length])) return nom + ' : le tracé se recoupe.';
  }
  if (mixte) return '';
  var ext = ligneBrisee(pleins[0], 8), trous = s.contours.filter(function (c) { return c.trou; });
  for (i = 0; i < trous.length; i++) {
    var t = ligneBrisee(trous[i], 8);
    if (!t.every(function (p) { return dansLigne(ext, p.x, p.y); })) return 'Trou ' + (i + 1) + ' : il doit être entièrement dans le contour.';
    for (k = 0; k < t.length; k++) for (a = 0; a < ext.length; a++) if (croisent(t[k], t[(k + 1) % t.length], ext[a], ext[(a + 1) % ext.length])) return 'Trou ' + (i + 1) + ' : il doit être entièrement dans le contour.';
    for (b = i + 1; b < trous.length; b++) { var u = ligneBrisee(trous[b], 8); if (u.some(function (p) { return dansLigne(t, p.x, p.y); }) || t.some(function (p) { return dansLigne(u, p.x, p.y); })) return 'Les trous ' + (i + 1) + ' et ' + (b + 1) + ' se touchent.'; }
  }
  return '';
}
/** Numéro du premier point dont le congé déborde ; 0 sinon. */
function rayonsTropGrands(c) {
  var p = c.pts, n = p.length, d = p.map(function (s, i) {
    if (!(s.r > 0)) return 0;
    var ua = unitaire(s, p[(i + n - 1) % n]), ub = unitaire(s, p[(i + 1) % n]), demi = Math.acos(Math.max(-1, Math.min(1, ua.x * ub.x + ua.y * ub.y))) / 2;
    return demi > Math.PI / 2 - 1e-6 ? 0 : s.r / Math.tan(demi);
  });
  for (var i = 0; i < n; i++) { var L = Math.hypot(p[(i + 1) % n].x - p[i].x, p[(i + 1) % n].y - p[i].y); if (d[i] + d[(i + 1) % n] > L * (1 + 1e-9)) return d[i] >= d[(i + 1) % n] ? i + 1 : (i + 1) % n + 1; }
  return 0;
}
/** Contours orientés : le plein dans le sens trigonométrique, les trous dans l'autre. */
export function orienter(s) {
  return s.contours.map(function (c) {
    var sens = aireSignee(ligneBrisee(c, 8)) > 0, bon = sens === !c.trou, l = aretes(c);
    if (!bon) l = l.slice().reverse().map(function (e) { var i2 = e.t === 'l' ? { t: 'l', a: e.b, b: e.a } : arc(e.c, e.r, e.d1, e.d0); i2.cle = e.cle; return i2; });
    return { trou: !!c.trou, aretes: l };
  });
}

/** Angles rentrants vifs (sans rayon) : la contrainte de cisaillement théorique y est infinie. */
export function anglesVifs(s) {
  var l = [];
  s.contours.forEach(function (c) {
    if (c.type !== 'poly' || c.pts.length < 3) return;
    var sens = (aireSignee(ligneBrisee(c, 8)) > 0 ? 1 : -1) * (c.trou ? -1 : 1), n = c.pts.length;
    c.pts.forEach(function (p, i) {
      if (p.r > 0) return;
      var a = c.pts[(i + n - 1) % n], b = c.pts[(i + 1) % n], ux = p.x - a.x, uy = p.y - a.y, vx = b.x - p.x, vy = b.y - p.y, sinus = (ux * vy - uy * vx) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
      if (sens * sinus < -0.05) l.push({ x: p.x, y: p.y });
    });
  });
  return l;
}

/* ---------------- intégrales ---------------- */
var G5 = [[0.04691007703066800, 0.11846344252809454], [0.23076534494715845, 0.23931433524968324], [0.5, 0.28444444444444444], [0.76923465505284155, 0.23931433524968324], [0.95308992296933200, 0.11846344252809454]];
/** Caractéristiques géométriques (mm) ; null si la section n'est pas valable. */
export function caracteristiques(s) {
  if (verifierSection(s)) return null;
  var A = 0, Sx = 0, Sy = 0, Ixx = 0, Iyy = 0, Ixy = 0, P = 0, Pe = 0; // S et I par rapport à l'origine ; Ixx = ∫x²
  orienter(s).forEach(function (c) {
    c.aretes.forEach(function (e) {
      var n = e.t === 'l' ? 1 : Math.max(1, Math.ceil(Math.abs(e.d1 - e.d0) / (Math.PI / 8)));
      P += longueurArete(e); if (!c.trou) Pe += longueurArete(e);
      for (var k = 0; k < n; k++) G5.forEach(function (g) {
        var t = (k + g[0]) / n, w = g[1] / n, p = pointArete(e, t), d = e.t === 'l' ? { x: e.b.x - e.a.x, y: e.b.y - e.a.y } : { x: -e.r * Math.sin(e.d0 + (e.d1 - e.d0) * t) * (e.d1 - e.d0), y: e.r * Math.cos(e.d0 + (e.d1 - e.d0) * t) * (e.d1 - e.d0) };
        var v = (p.x * d.y - p.y * d.x) * w; // champ radial : ∫ f homogène de degré m = 1/(m+2) ∮ f (x dy − y dx)
        A += v / 2; Sx += p.x * v / 3; Sy += p.y * v / 3; Ixx += p.x * p.x * v / 4; Iyy += p.y * p.y * v / 4; Ixy += p.x * p.y * v / 4;
      });
    });
  });
  var x = Sx / A, y = Sy / A, Iz = Iyy - A * y * y, Iy = Ixx - A * x * x, Iyz = Ixy - A * x * y; // Iz = ∫(y−yG)² : flexion verticale
  var l = [];
  s.contours.filter(function (c) { return !c.trou; }).forEach(function (c) { aretes(c).forEach(function (e) { var m = e.t === 'l' ? 1 : 64; for (var k = 0; k <= m; k++) l.push(pointArete(e, k / m)); }); });
  function ext(f) { return Math.max.apply(null, l.map(f)); }
  // axes principaux : u fait l'angle alpha avec l'horizontale ; I1 ≥ I2
  var moy = (Iz + Iy) / 2, dem = Math.hypot((Iz - Iy) / 2, Iyz), alpha = dem < 1e-9 * moy ? 0 : 0.5 * Math.atan2(-2 * Iyz, Iz - Iy);
  if (Math.abs(alpha) < 1e-9) alpha = 0;
  var r = { A: A, x: x, y: y, Iz: Iz, Iy: Iy, Iyz: Math.abs(Iyz) < 1e-9 * moy ? 0 : Iyz, I1: moy + dem, I2: moy - dem, alpha: alpha, perimetre: Pe, perimetreTotal: P,
    haut: ext(function (p) { return p.y; }) - y, bas: ext(function (p) { return -p.y; }) + y, droite: ext(function (p) { return p.x; }) - x, gauche: ext(function (p) { return -p.x; }) + x };
  r.WelZ = Iz / Math.max(r.haut, r.bas); r.WelY = Iy / Math.max(r.droite, r.gauche);
  r.iz = Math.sqrt(Iz / A); r.iy = Math.sqrt(Iy / A);
  var pz = plastique(s, 0, 1, A), py = plastique(s, 1, 0, A);
  r.WplZ = pz.W; r.WplY = py.W; r.yPlastique = pz.d; r.xPlastique = py.d;
  return r;
}
/** Intégrales d'un seul contour, compté positif quel que soit son sens : { A, Sx = ∫x, Sy = ∫y, Ixx = ∫x², Iyy = ∫y², Ixy = ∫xy } (mm). */
export function integralesContour(ct) {
  var sens = aireSignee(ligneBrisee(ct, 8)) > 0 ? 1 : -1, r = { A: 0, Sx: 0, Sy: 0, Ixx: 0, Iyy: 0, Ixy: 0 };
  aretes(ct).forEach(function (e) {
    var n = e.t === 'l' ? 1 : Math.max(1, Math.ceil(Math.abs(e.d1 - e.d0) / (Math.PI / 8)));
    for (var k = 0; k < n; k++) G5.forEach(function (g) {
      var t = (k + g[0]) / n, w = g[1] / n, p = pointArete(e, t), d = e.t === 'l' ? { x: e.b.x - e.a.x, y: e.b.y - e.a.y } : { x: -e.r * Math.sin(e.d0 + (e.d1 - e.d0) * t) * (e.d1 - e.d0), y: e.r * Math.cos(e.d0 + (e.d1 - e.d0) * t) * (e.d1 - e.d0) };
      var v = sens * (p.x * d.y - p.y * d.x) * w;
      r.A += v / 2; r.Sx += p.x * v / 3; r.Sy += p.y * v / 3; r.Ixx += p.x * p.x * v / 4; r.Iyy += p.y * p.y * v / 4; r.Ixy += p.x * p.y * v / 4;
    });
  });
  return r;
}
/** Aire et moment statique de la partie où x·ux + y·uy > d (lignes brisées fines). */
function partie(lignes, ux, uy, d) {
  var A = 0, S = 0;
  lignes.forEach(function (c) {
    var r = [], l = c.l;
    l.forEach(function (p, i) { var q = l[(i + 1) % l.length], a = p.x * ux + p.y * uy - d, b = q.x * ux + q.y * uy - d; if (a >= 0) r.push(p); if ((a >= 0) !== (b >= 0)) { var t = a / (a - b); r.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }); } });
    if (r.length < 3) return;
    var sg = aireSignee(l) > 0 === !c.trou ? 1 : -1;
    r.forEach(function (p, i) { var q = r[(i + 1) % r.length], k = (p.x * q.y - q.x * p.y) * sg; A += k / 2; S += k / 6 * ((p.x + q.x) * ux + (p.y + q.y) * uy - 3 * d); });
  });
  return { A: A, S: S };
}
/** Module plastique : axe qui partage l'aire en deux, puis somme des moments statiques. */
function plastique(s, ux, uy, A) {
  var L = s.contours.map(function (c) { return { trou: !!c.trou, l: ligneBrisee(c, 90) }; }), v = [];
  L.forEach(function (c) { c.l.forEach(function (p) { v.push(p.x * ux + p.y * uy); }); });
  var a = Math.min.apply(null, v), b = Math.max.apply(null, v), tot = partie(L, ux, uy, a - 1), B = tot.A;
  for (var k = 0; k < 80; k++) { var m = (a + b) / 2; if (partie(L, ux, uy, m).A > B / 2) a = m; else b = m; }
  var d = (a + b) / 2, h = partie(L, ux, uy, d), t = partie(L, ux, uy, d - 0), bas = partie(L, -ux, -uy, -d);
  void A; void t;
  return { W: h.S + bas.S, d: d };
}
/** Module de Wel dans une direction quelconque n'est pas donné : les axes principaux suffisent au calcul. */
export function enveloppe(s) {
  var l = [];
  s.contours.forEach(function (c) { if (!c.trou) ligneBrisee(c, 16).forEach(function (p) { l.push(p); }); });
  var f = function (g) { return l.map(g); };
  return { x0: Math.min.apply(null, f(function (p) { return p.x; })), x1: Math.max.apply(null, f(function (p) { return p.x; })), y0: Math.min.apply(null, f(function (p) { return p.y; })), y1: Math.max.apply(null, f(function (p) { return p.y; })) };
}
