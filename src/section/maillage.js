/* =====================================================================
   Sections dessinées – maillage en triangles à 6 nœuds, plus fin dans les
   parties minces et près des angles rentrants. Triangulation de Delaunay
   (Bowyer-Watson) ; les milieux du bord sont posés sur les arcs.
   Sans DOM. Longueurs en mm.
   ===================================================================== */
import { orienter, pointArete, longueurArete, dansLigne } from './geometrie.js';

/** Distance d'un point à un segment. */
function distSeg(p, a, b) {
  var dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
}
/** Triangulation de Delaunay d'un nuage de points : [[i, j, k]], sens trigonométrique. */
export function delaunay(P) {
  var n = P.length, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  P.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); });
  var d = Math.max(x1 - x0, y1 - y0) || 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, g = 12345;
  // décalage infime, toujours le même : évite quatre points exactement cocycliques
  var Q = P.map(function (p) { g = (g * 16807) % 2147483647; var a = g / 2147483647 - 0.5; g = (g * 16807) % 2147483647; return { x: p.x + a * 1e-7 * d, y: p.y + (g / 2147483647 - 0.5) * 1e-7 * d }; });
  Q.push({ x: cx - 30 * d, y: cy - 10 * d }, { x: cx + 30 * d, y: cy - 10 * d }, { x: cx, y: cy + 40 * d });
  function tri(a, b, c) {
    var A = Q[a], B = Q[b], C = Q[c], bx = B.x - A.x, by = B.y - A.y, ex = C.x - A.x, ey = C.y - A.y, D = 2 * (bx * ey - by * ex), b2 = bx * bx + by * by, c2 = ex * ex + ey * ey, ux = (ey * b2 - by * c2) / D, uy = (bx * c2 - ex * b2) / D;
    return { v: [a, b, c], x: A.x + ux, y: A.y + uy, r2: ux * ux + uy * uy };
  }
  var T = [tri(n, n + 1, n + 2)], ordre = Q.slice(0, n).map(function (q, i) { return i; }).sort(function (a, b) { return Q[a].x - Q[b].x; }), finis = [];
  ordre.forEach(function (i) {
    var p = Q[i], garde = [], bord = {};
    T.forEach(function (t) {
      var dx = p.x - t.x, r = dx * dx + (p.y - t.y) * (p.y - t.y);
      if (r < t.r2) { for (var k = 0; k < 3; k++) { var a = t.v[k], b = t.v[(k + 1) % 3], c = a < b ? a + '_' + b : b + '_' + a; if (bord[c]) bord[c] = null; else bord[c] = [a, b]; } }
      else if (dx > 0 && dx * dx > t.r2) finis.push(t); // plus aucun point à venir ne peut le toucher
      else garde.push(t);
    });
    Object.keys(bord).forEach(function (c) { if (bord[c]) garde.push(tri(bord[c][0], bord[c][1], i)); });
    T = garde;
  });
  return finis.concat(T).map(function (t) { return t.v; }).filter(function (v) { return v[0] < n && v[1] < n && v[2] < n; }).map(function (v) {
    var A = Q[v[0]], B = Q[v[1]], C = Q[v[2]];
    return (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0 ? v : [v[0], v[2], v[1]];
  });
}
/** Triangles aplatis sur un bord droit (trois points alignés) : fondus dans leur voisin. */
export function sansPlats(P, T) {
  for (var tour = 0; tour < 20; tour++) {
    var k = T.findIndex(function (t) { var a = P[t[0]], b = P[t[1]], c = P[t[2]], l = Math.max(Math.hypot(b.x - a.x, b.y - a.y), Math.hypot(c.x - b.x, c.y - b.y), Math.hypot(a.x - c.x, a.y - c.y)); return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) < 1e-5 * l * l; });
    if (k < 0) return T;
    var t = T[k], d = [0, 1, 2].map(function (i) { var a = P[t[i]], b = P[t[(i + 1) % 3]]; return Math.hypot(b.x - a.x, b.y - a.y); }), i = d.indexOf(Math.max(d[0], d[1], d[2])), a = t[i], c = t[(i + 1) % 3], b = t[(i + 2) % 3], w = T.findIndex(function (q, j) { return j !== k && q.indexOf(a) >= 0 && q.indexOf(c) >= 0; });
    var autre = w < 0 ? null : T[w].filter(function (z) { return z !== a && z !== c; })[0];
    T = T.filter(function (q, j) { return j !== k && j !== w; });
    if (autre !== null) [[a, b, autre], [b, c, autre]].forEach(function (q) { var A = P[q[0]], B = P[q[1]], C = P[q[2]]; T.push((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0 ? q : [q[0], q[2], q[1]]); });
  }
  return T;
}
/** Maillage : { noeuds: [{x, y}], tri: [[6 nœuds]], bord: [{ a, m, b, cle }] (matière à gauche, cle « contour-côté ») }.
 *  nb : nombre de triangles visé. o (facultatif) : fixes [{x, y}] nœuds imposés à l'intérieur, raffine [{x, y, coef ou s}] maillage coef fois plus fin, ou de taille s, autour d'un point. */
export function mailler(s, nb, A, o) {
  var fixes = (o && o.fixes) || [], ct = orienter(s), h0 = Math.sqrt(A / nb * 2.31);
  // tous les petits segments du bord, avec leur arête
  var segs = [], na = 0;
  ct.forEach(function (c, kc) { c.aretes.forEach(function (e, k) { e.contour = kc; var m = e.t === 'l' ? 1 : 8; for (var i = 0; i < m; i++) segs.push({ a: pointArete(e, i / m), b: pointArete(e, (i + 1) / m), ar: na }); e.id = na; e.av = na; na += 1; void k; }); });
  ct.forEach(function (c) { var n = c.aretes.length; c.aretes.forEach(function (e, k) { e.voisins = [c.aretes[(k + n - 1) % n].id, c.aretes[(k + 1) % n].id, e.id]; }); });
  /** Taille locale sur une arête : la moitié de l'épaisseur de matière, au plus h0. */
  function taille(e, t) {
    var p = pointArete(e, t), L = longueurArete(e), d = Infinity;
    segs.forEach(function (g) { if (e.voisins.indexOf(g.ar) >= 0) return; var q = distSeg(p, g.a, g.b); if (q < d) d = q; });
    var v = Math.min(h0, 0.62 * d);
    if (e.t === 'a') v = Math.min(v, e.r * 0.45);
    return Math.max(v, h0 / 40, L / 200);
  }
  // angles rentrants : plus fin
  var sources = [];
  ct.forEach(function (c) {
    c.aretes.forEach(function (e, k) {
      var f = c.aretes[(k + 1) % c.aretes.length], p = pointArete(e, 1), a = pointArete(e, 0.999), b = pointArete(f, 0.001), x = (p.x - a.x) * (b.y - p.y) - (p.y - a.y) * (b.x - p.x), n = Math.hypot(p.x - a.x, p.y - a.y) * Math.hypot(b.x - p.x, b.y - p.y);
      if (x < -0.05 * n) sources.push({ x: p.x, y: p.y, s: Math.min(taille(e, 0.9), taille(f, 0.1)) / 7 });
    });
  });
  var locales = ((o && o.raffine) || []).map(function (q) { return { x: q.x, y: q.y, s: q.s || h0 / q.coef }; });
  sources = sources.concat(locales);
  function champ(x, y, v) { sources.forEach(function (q) { v = Math.min(v, q.s + 0.28 * Math.hypot(q.x - x, q.y - y)); }); return v; }
  // points du bord, espacés selon la taille locale
  var pts = [], bord = [];
  ct.forEach(function (c) {
    var debut = pts.length;
    c.aretes.forEach(function (e) {
      var L = longueurArete(e), m = o ? 1500 : 200, cum = [0], f = [], i;
      for (i = 0; i <= m; i++) { var p = pointArete(e, i / m); f.push(1 / champ(p.x, p.y, taille(e, i / m))); }
      for (i = 0; i < m; i++) cum.push(cum[i] + (f[i] + f[i + 1]) / 2 * L / m);
      var n = Math.max(e.t === 'a' ? 2 : 1, Math.ceil(cum[m] - 1e-6)), j = 0;
      for (i = 0; i < n; i++) { var v = cum[m] * i / n; while (cum[j + 1] < v) j++; var t = (j + (v - cum[j]) / (cum[j + 1] - cum[j] || 1)) / m; var q = pointArete(e, t); pts.push({ x: q.x, y: q.y, e: e, t: t }); }
    });
    for (var k = debut; k < pts.length; k++) bord.push([k, k + 1 < pts.length ? k + 1 : debut]);
  });
  for (var essai = 0; essai < 12; essai++) {
    var B = pts.map(function (p, i) { return { x: p.x, y: p.y, s: 0, i: i }; });
    bord.forEach(function (q) { var d = Math.hypot(pts[q[0]].x - pts[q[1]].x, pts[q[0]].y - pts[q[1]].y); B[q[0]].s = Math.max(B[q[0]].s, d); B[q[1]].s = Math.max(B[q[1]].s, d); });
    var tailleEn = function (x, y) { var v = h0; B.forEach(function (b) { var q = b.s + 0.28 * Math.hypot(b.x - x, b.y - y); if (q < v) v = q; }); locales.forEach(function (b) { var q = b.s + 0.28 * Math.hypot(b.x - x, b.y - y); if (q < v) v = q; }); return v; };
    // le bord tel qu'il est découpé : un triangle entre deux points d'un arc creux est bien dehors
    var lignes = s.contours.map(function (c, k) { return { trou: !!c.trou, l: pts.filter(function (p) { return p.e.contour === k; }) }; });
    var dedans = function (x, y) { var d = false; lignes.forEach(function (c) { if (dansLigne(c.l, x, y)) d = !c.trou && !d ? true : false; }); return d; };
    var loin = function (x, y, v) { return bord.every(function (q) { return distSeg({ x: x, y: y }, pts[q[0]], pts[q[1]]) > v; }); };
    // points intérieurs : arbre de cellules, un point par feuille
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; }), X0 = Math.min.apply(null, xs), Y0 = Math.min.apply(null, ys), cote = Math.max(Math.max.apply(null, xs) - X0, Math.max.apply(null, ys) - Y0), int = [];
    var pile = [[X0, Y0, cote, 0]];
    while (pile.length) {
      var c = pile.pop(), mx = c[0] + c[2] / 2, my = c[1] + c[2] / 2, v2 = tailleEn(mx, my);
      if (c[2] > v2 * 1.02 && c[3] < 12) { var dm = c[2] / 2; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (q) { pile.push([c[0] + q[0] * dm, c[1] + q[1] * dm, dm, c[3] + 1]); }); continue; }
      if (dedans(mx, my) && loin(mx, my, 0.55 * v2) && fixes.every(function (q) { return Math.hypot(q.x - mx, q.y - my) > 0.55 * v2; })) int.push({ x: mx, y: my });
    }
    var P = pts.map(function (p) { return { x: p.x, y: p.y }; }).concat(fixes.map(function (q) { return { x: q.x, y: q.y }; }), int), T, k2;
    for (var lisse = 0; lisse < 4; lisse++) {
      T = delaunay(P).filter(function (t) { return dedans((P[t[0]].x + P[t[1]].x + P[t[2]].x) / 3, (P[t[0]].y + P[t[1]].y + P[t[2]].y) / 3); });
      if (lisse === 3) break;
      var som = P.map(function () { return [0, 0, 0]; });
      T.forEach(function (t) { for (k2 = 0; k2 < 3; k2++) { var a = t[k2], b = t[(k2 + 1) % 3]; [[a, b], [b, a]].forEach(function (q) { som[q[0]][0] += P[q[1]].x; som[q[0]][1] += P[q[1]].y; som[q[0]][2] += 1; }); } });
      P = P.map(function (p, i) { if (i < pts.length + fixes.length || !som[i][2]) return p; var q = { x: som[i][0] / som[i][2], y: som[i][1] / som[i][2] }; return dedans(q.x, q.y) && loin(q.x, q.y, 1e-3 * h0) ? q : p; });
    }
    T = sansPlats(P, T);
    // chaque segment du bord doit être une arête du maillage
    var ar = {};
    T.forEach(function (t) { for (var z = 0; z < 3; z++) ar[Math.min(t[z], t[(z + 1) % 3]) + '_' + Math.max(t[z], t[(z + 1) % 3])] = true; });
    var manque = bord.filter(function (q) { return !ar[Math.min(q[0], q[1]) + '_' + Math.max(q[0], q[1])]; });
    if (!manque.length) return finir(P, T, pts, bord);
    // sinon on coupe ces segments en deux
    var neuf = [], nb2 = [], rang = {};
    ct.forEach(function () { });
    var suite = {}; bord.forEach(function (q) { suite[q[0]] = q[1]; });
    var coupe = {}; manque.forEach(function (q) { coupe[q[0]] = true; });
    var vus = {};
    pts.forEach(function (p, i) {
      if (vus[i]) return;
      var d0 = neuf.length, j = i;
      do { vus[j] = true; rang[j] = neuf.length; neuf.push(pts[j]); var s2 = suite[j]; if (coupe[j]) { var e = pts[j].e, t1 = pts[s2].e === e && pts[s2].t > pts[j].t ? pts[s2].t : 1, tm = (pts[j].t + t1) / 2, m2 = pointArete(e, tm); neuf.push({ x: m2.x, y: m2.y, e: e, t: tm }); } j = s2; } while (j !== i);
      for (var w = d0; w < neuf.length; w++) nb2.push([w, w + 1 < neuf.length ? w + 1 : d0]);
    });
    pts = neuf; bord = nb2;
  }
  return null;
}
/** Passe aux triangles à 6 nœuds ; les milieux du bord courbe sont mis sur l'arc. */
function finir(P, T, pts, bord) {
  var noeuds = P.map(function (p) { return { x: p.x, y: p.y }; }), mil = {}, surBord = {};
  bord.forEach(function (q) { surBord[Math.min(q[0], q[1]) + '_' + Math.max(q[0], q[1])] = q; });
  function milieu(a, b) {
    var c = Math.min(a, b) + '_' + Math.max(a, b);
    if (mil[c] === undefined) {
      var m = { x: (noeuds[a].x + noeuds[b].x) / 2, y: (noeuds[a].y + noeuds[b].y) / 2 }, q = surBord[c];
      if (q && pts[q[0]].e.t === 'a') { var e = pts[q[0]].e, t1 = pts[q[1]].e === e && pts[q[1]].t > pts[q[0]].t ? pts[q[1]].t : 1; m = pointArete(e, (pts[q[0]].t + t1) / 2); }
      mil[c] = noeuds.length; noeuds.push({ x: m.x, y: m.y });
    }
    return mil[c];
  }
  var tri = T.map(function (t) { return [t[0], t[1], t[2], milieu(t[0], t[1]), milieu(t[1], t[2]), milieu(t[2], t[0])]; });
  // seulement les nœuds utilisés
  var num = {}, l = [];
  tri = tri.map(function (t) { return t.map(function (i) { if (num[i] === undefined) { num[i] = l.length; l.push(noeuds[i]); } return num[i]; }); });
  var cotes = bord.map(function (q) { return { a: num[q[0]], m: num[mil[Math.min(q[0], q[1]) + '_' + Math.max(q[0], q[1])]], b: num[q[1]], cle: pts[q[0]].e.contour + '-' + pts[q[0]].e.cle }; });
  return { noeuds: l, tri: tri, bord: cotes, sommets: new Set(T.reduce(function (s, t) { return s.concat(t); }, [])).size };
}
