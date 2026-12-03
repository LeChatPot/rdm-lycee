/* =====================================================================
   Sections en plusieurs matériaux – maillage commun à toutes les pièces.
   Les bords de toutes les pièces forment un seul réseau de segments :
   un côté commun à deux pièces (lamelles collées, plat contre le bois)
   n'est maillé qu'une fois, et le bord d'un insert (armature dans le
   béton) devient une ligne intérieure du maillage. Chaque triangle porte
   le matériau de la pièce où il se trouve. Triangles à 6 nœuds ; les
   milieux des côtés courbes sont posés sur l'arc. Sans DOM, longueurs en mm.
   ===================================================================== */
import { orienter, pointArete, longueurArete, ligneBrisee, dansLigne } from './geometrie.js';
import { delaunay, sansPlats } from './maillage.js';

function distSegMixte(p, a, b) {
  var dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
}
function aireMixte(l) { var s = 0; l.forEach(function (p, i) { var q = l[(i + 1) % l.length]; s += p.x * q.y - q.x * p.y; }); return Math.abs(s / 2); }

/** Maillage : { noeuds: [{x, y}], tri: [[6 nœuds]], piece: [indice du contour plein de chaque triangle], bord: [{ a, m, b, cle « contour-côté » }] } ou null.
 *  nb : nombre de triangles visé ; A : aire réelle de la section. */
export function maillerMixte(s, nb, A) {
  var ct = orienter(s), h0 = Math.sqrt(A / nb * 2.31);
  // pièce la plus intérieure qui contient un point (−1 : dehors ou dans un trou)
  var lignes = s.contours.map(function (c, k) { var l = ligneBrisee(c, 24); return { k: k, trou: !!c.trou, l: l, a: aireMixte(l) }; }).sort(function (u, v) { return u.a - v.a; });
  function piece(x, y) { for (var i = 0; i < lignes.length; i++) if (dansLigne(lignes[i].l, x, y)) return lignes[i].trou ? -1 : lignes[i].k; return -1; }
  // 1. segments élémentaires de tous les bords (arêtes droites entières, arcs en petits morceaux)
  var V = [], brut = [], X0 = Infinity, X1 = -Infinity;
  ct.forEach(function (c) { c.aretes.forEach(function (e) { var p = pointArete(e, 0); X0 = Math.min(X0, p.x, p.y); X1 = Math.max(X1, p.x, p.y); }); });
  var tol = 1e-7 * Math.max(1, X1 - X0);
  function sommet(p) { for (var i = 0; i < V.length; i++) if (Math.abs(V[i].x - p.x) < tol && Math.abs(V[i].y - p.y) < tol) return i; V.push({ x: p.x, y: p.y }); return V.length - 1; }
  ct.forEach(function (c, ic) {
    c.aretes.forEach(function (e) {
      var m = e.t === 'l' ? 1 : Math.max(2, Math.ceil(Math.abs(e.d1 - e.d0) / (Math.PI / 2) * 6));
      for (var i = 0; i < m; i++) brut.push({ a: sommet(pointArete(e, i / m)), b: sommet(pointArete(e, (i + 1) / m)), e: e, k: ic, ta: i / m, tb: (i + 1) / m });
    });
  });
  // 2. un segment droit qui porte le sommet d'une autre pièce est coupé là ; les segments en double ne comptent qu'une fois
  var segs = [], vus = {};
  brut.forEach(function (g) {
    var a = V[g.a], b = V[g.b], L2 = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y), coupes = [];
    if (g.e.t === 'l') V.forEach(function (p, i) { if (i === g.a || i === g.b) return; var t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2; if (t > 1e-9 && t < 1 - 1e-9 && distSegMixte(p, a, b) < tol) coupes.push({ i: i, t: t }); });
    coupes.sort(function (u, v) { return u.t - v.t; });
    var suite = [{ i: g.a, t: 0 }].concat(coupes, [{ i: g.b, t: 1 }]);
    for (var k = 0; k + 1 < suite.length; k++) {
      var u = suite[k], v = suite[k + 1], cle = Math.min(u.i, v.i) + '_' + Math.max(u.i, v.i);
      if (vus[cle]) continue; vus[cle] = true;
      segs.push({ a: u.i, b: v.i, e: g.e, k: g.k, ta: g.ta + (g.tb - g.ta) * u.t, tb: g.ta + (g.tb - g.ta) * v.t });
    }
  });
  // 3. points sur chaque segment, espacés selon l'épaisseur de matière voisine (au plus h0)
  function lieu(g, t) { return pointArete(g.e, g.ta + (g.tb - g.ta) * t); }
  function taille(g) {
    var d = Infinity;
    [0.25, 0.5, 0.75].forEach(function (t) { var p = lieu(g, t); segs.forEach(function (o) { if (o === g || o.a === g.a || o.a === g.b || o.b === g.a || o.b === g.b) return; d = Math.min(d, distSegMixte(p, V[o.a], V[o.b])); }); });
    var v = Math.min(h0, 0.62 * d);
    if (g.e.t === 'a') v = Math.min(v, g.e.r * 0.45);
    return Math.max(v, h0 / 40);
  }
  var pts = V.map(function (p) { return { x: p.x, y: p.y }; }), bord = [];
  segs.forEach(function (g) {
    var L = longueurArete(g.e) * Math.abs(g.tb - g.ta);
    var n = Math.max(1, Math.ceil(L / taille(g) - 1e-6)), prec = g.a;
    for (var i = 1; i <= n; i++) {
      var j = i === n ? g.b : pts.length;
      if (i < n) { var q = lieu(g, i / n); pts.push({ x: q.x, y: q.y }); }
      bord.push({ a: prec, b: j, e: g.e, k: g.k, ta: g.ta + (g.tb - g.ta) * (i - 1) / n, tb: g.ta + (g.tb - g.ta) * i / n }); prec = j;
    }
  });
  for (var essai = 0; essai < 12; essai++) {
    var nb0 = pts.length, B = pts.map(function (p) { return { x: p.x, y: p.y, s: 0 }; });
    bord.forEach(function (q) { var d = Math.hypot(pts[q.a].x - pts[q.b].x, pts[q.a].y - pts[q.b].y); B[q.a].s = Math.max(B[q.a].s, d); B[q.b].s = Math.max(B[q.b].s, d); });
    var tailleEn = function (x, y) { var v = h0; B.forEach(function (b) { var q = b.s + 0.28 * Math.hypot(b.x - x, b.y - y); if (q < v) v = q; }); return v; };
    var loin = function (x, y, v) { return bord.every(function (q) { return distSegMixte({ x: x, y: y }, pts[q.a], pts[q.b]) > v; }); };
    // points intérieurs : arbre de cellules, un point par feuille
    var xs = pts.map(function (p) { return p.x; }), ys = pts.map(function (p) { return p.y; }), x0 = Math.min.apply(null, xs), y0 = Math.min.apply(null, ys), cote = Math.max(Math.max.apply(null, xs) - x0, Math.max.apply(null, ys) - y0), int = [], pile = [[x0, y0, cote, 0]];
    while (pile.length) {
      var c = pile.pop(), mx = c[0] + c[2] / 2, my = c[1] + c[2] / 2, v2 = tailleEn(mx, my);
      if (c[2] > v2 * 1.02 && c[3] < 12) { var dm = c[2] / 2; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(function (q) { pile.push([c[0] + q[0] * dm, c[1] + q[1] * dm, dm, c[3] + 1]); }); continue; }
      if (piece(mx, my) >= 0 && loin(mx, my, 0.55 * v2)) int.push({ x: mx, y: my });
    }
    var P = pts.concat(int), T;
    var garder = function (t) { return piece((P[t[0]].x + P[t[1]].x + P[t[2]].x) / 3, (P[t[0]].y + P[t[1]].y + P[t[2]].y) / 3) >= 0; };
    for (var lisse = 0; lisse < 4; lisse++) {
      T = delaunay(P).filter(garder);
      if (lisse === 3) break;
      var som = P.map(function () { return [0, 0, 0]; });
      T.forEach(function (t) { for (var k2 = 0; k2 < 3; k2++) { var a = t[k2], b = t[(k2 + 1) % 3]; som[a][0] += P[b].x; som[a][1] += P[b].y; som[a][2] += 1; som[b][0] += P[a].x; som[b][1] += P[a].y; som[b][2] += 1; } });
      P = P.map(function (p, i) { if (i < nb0 || !som[i][2]) return p; var q = { x: som[i][0] / som[i][2], y: som[i][1] / som[i][2] }; return piece(q.x, q.y) === piece(p.x, p.y) && loin(q.x, q.y, 1e-3 * h0) ? q : p; });
    }
    T = sansPlats(P, T);
    // chaque segment de bord (et d'interface) doit être une arête du maillage
    var ar = {};
    T.forEach(function (t) { for (var z = 0; z < 3; z++) ar[Math.min(t[z], t[(z + 1) % 3]) + '_' + Math.max(t[z], t[(z + 1) % 3])] = true; });
    var manque = bord.filter(function (q) { return !ar[Math.min(q.a, q.b) + '_' + Math.max(q.a, q.b)]; });
    if (!manque.length) return finirMixte(P, T, bord, piece);
    // sinon on coupe ces segments en deux et on recommence
    var nouveau = [];
    bord.forEach(function (q) {
      if (manque.indexOf(q) < 0) { nouveau.push(q); return; }
      var tm = (q.ta + q.tb) / 2, p = pointArete(q.e, tm), j = pts.length; pts.push({ x: p.x, y: p.y });
      nouveau.push({ a: q.a, b: j, e: q.e, k: q.k, ta: q.ta, tb: tm }, { a: j, b: q.b, e: q.e, k: q.k, ta: tm, tb: q.tb });
    });
    bord = nouveau;
  }
  return null;
}
/** Triangles à 6 nœuds ; milieux des côtés courbes sur l'arc ; pièce de chaque triangle. */
function finirMixte(P, T, bord, piece) {
  var noeuds = P.map(function (p) { return { x: p.x, y: p.y }; }), mil = {}, surBord = {};
  bord.forEach(function (q) { surBord[Math.min(q.a, q.b) + '_' + Math.max(q.a, q.b)] = q; });
  function milieu(a, b) {
    var c = Math.min(a, b) + '_' + Math.max(a, b);
    if (mil[c] === undefined) {
      var q = surBord[c], m = q && q.e.t === 'a' ? pointArete(q.e, (q.ta + q.tb) / 2) : { x: (noeuds[a].x + noeuds[b].x) / 2, y: (noeuds[a].y + noeuds[b].y) / 2 };
      mil[c] = noeuds.length; noeuds.push({ x: m.x, y: m.y });
    }
    return mil[c];
  }
  var tri = T.map(function (t) { return [t[0], t[1], t[2], milieu(t[0], t[1]), milieu(t[1], t[2]), milieu(t[2], t[0])]; });
  var pieces = T.map(function (t) { return piece((P[t[0]].x + P[t[1]].x + P[t[2]].x) / 3, (P[t[0]].y + P[t[1]].y + P[t[2]].y) / 3); });
  var num = {}, l = [];
  tri = tri.map(function (t) { return t.map(function (i) { if (num[i] === undefined) { num[i] = l.length; l.push(noeuds[i]); } return num[i]; }); });
  // côtés du bord et des interfaces (sommets et milieu), pour corriger le cisaillement au bord
  var cotes = bord.map(function (q) { return { a: num[q.a], m: num[mil[Math.min(q.a, q.b) + '_' + Math.max(q.a, q.b)]], b: num[q.b], cle: q.k + '-' + q.e.cle }; }).filter(function (c) { return c.a !== undefined && c.b !== undefined && c.m !== undefined; });
  return { noeuds: l, tri: tri, piece: pieces, bord: cotes };
}
