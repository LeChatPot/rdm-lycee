/* =====================================================================
   Éléments finis, thermique – zones d'un autre matériau dans la pièce
   (mur en couches : brique, plâtre, isolant ; tube en deux couches ;
   gaine autour d'un conducteur ; insert de forme quelconque).
   Une zone a sa forme et son propre matériau ; ailleurs, c'est le
   matériau de la pièce. Trois formes :
     - rectangle { x, y, b, h } (coin en bas à gauche, largeur, hauteur) ;
     - disque { forme: 'disque', cx, cy, r } ;
     - polygone { forme: 'poly', pts: [{ x, y, r }] }, sommets arrondis
       permis (r > 0), comme le contour de la pièce.
   Comme les « lignes intérieures » de RDM 7, le bord de chaque zone
   devient une ligne du maillage : chaque triangle est d'un seul matériau.
   Une zone posée dans une autre la remplace. Sans DOM, longueurs en mm.
   ===================================================================== */
import { ligneBrisee, dansLigne, verifierSection, integralesContour } from '../section/geometrie.js';
import { maillerMixte } from '../section/maillage_mixte.js';

/** Forme d'une zone : 'rect' (zones des anciens fichiers), 'disque' ou 'poly'. */
export function formeZone(z) { return z.forme === 'disque' || z.forme === 'poly' ? z.forme : 'rect'; }
/** Contour d'une zone, au format des contours de la pièce. */
export function contourZone(z) {
  var f = formeZone(z);
  if (f === 'disque') return { type: 'cercle', x: z.cx, y: z.cy, r: z.r };
  if (f === 'poly') return { type: 'poly', pts: z.pts.map(function (p) { return { x: p.x, y: p.y, r: p.r || 0 }; }) };
  return { type: 'poly', pts: [[z.x, z.y], [z.x + z.b, z.y], [z.x + z.b, z.y + z.h], [z.x, z.y + z.h]].map(function (p) { return { x: p[0], y: p[1], r: 0 }; }) };
}
/** Ligne brisée du bord d'une zone : la même que celle du maillage (6 morceaux par quart de tour). */
function ligneZone(z) { return ligneBrisee(contourZone(z), 6); }
/** Aire (mm²) et moments statiques Sx = ∫x dA et Sy = ∫y dA (mm³) d'une zone, valeurs exactes. */
export function aireZone(z) { var r = integralesContour(contourZone(z)); return { A: r.A, Sx: r.Sx, Sy: r.Sy }; }
/** Le point (x, y) est-il dans la matière de la pièce ? */
function dansMatiere(e, x, y) { var d = false; e.contours.forEach(function (c) { if (dansLigne(ligneBrisee(c, 16), x, y)) d = !c.trou; }); return d; }
/** Message si la zone est mal dessinée ou n'est pas entièrement dans la matière de la pièce, sinon ''. */
export function verifierZone(e, z) {
  var f = formeZone(z);
  if (f === 'rect' && !(z.b > 0 && z.h > 0)) return 'La largeur et la hauteur de la zone doivent être plus grandes que 0.';
  if (f === 'disque' && !(z.r > 0)) return 'Le rayon de la zone doit être plus grand que 0.';
  if (f === 'poly') {
    if (!Array.isArray(z.pts) || z.pts.length < 3) return 'La zone : il faut au moins trois points.';
    var m = verifierSection({ contours: [contourZone(z)] });
    if (m) return m.replace(/^Contour/, 'La zone');
  }
  // points d'essai : une grille dans la zone, et chaque point du bord rapproché du centre d'un millionième
  // (un bord commun avec la pièce est permis)
  var l = ligneZone(z), x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, ok = true, gx = 0, gy = 0;
  l.forEach(function (p) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); gx += p.x / l.length; gy += p.y / l.length; });
  var essais = [], n = 12;
  for (var i = 0; i <= n; i++) for (var j = 0; j <= n; j++) essais.push({ x: x0 + (x1 - x0) * (1e-6 + (1 - 2e-6) * i / n), y: y0 + (y1 - y0) * (1e-6 + (1 - 2e-6) * j / n) });
  l.forEach(function (p, k) { var q = l[(k + 1) % l.length]; [p, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }].forEach(function (s) { essais.push({ x: s.x + (gx - s.x) * 1e-6, y: s.y + (gy - s.y) * 1e-6 }); }); });
  essais.forEach(function (s) { if (ok && dansLigne(l, s.x, s.y) && !dansMatiere(e, s.x, s.y)) ok = false; });
  return ok ? '' : 'La zone doit être entièrement dans la pièce (et pas dans un trou).';
}
/** Numéro de la zone (la dernière posée l'emporte) qui contient le point, ou −1. */
export function zoneEn(e, x, y) {
  for (var k = (e.zones || []).length - 1; k >= 0; k--) {
    var z = e.zones[k];
    if (formeZone(z) === 'rect') { if (x >= z.x - 1e-9 && x <= z.x + z.b + 1e-9 && y >= z.y - 1e-9 && y <= z.y + z.h + 1e-9) return k; }
    else if (dansLigne(ligneZone(z), x, y)) return k;
  }
  return -1;
}
/** Maillage commun à la pièce et à ses zones : { noeuds, tri, bord [{ a, m, b, cle }], zone [numéro de zone ou −1 par triangle] } ou null.
 *  Seuls les côtés de la pièce gardent leur repère (cle « contour-côté ») : le bord des zones est une ligne intérieure. */
export function maillerZones(e, nb, A) {
  var nc = e.contours.length, s = { contours: e.contours.concat(e.zones.map(contourZone)) }, m = maillerMixte(s, nb, A);
  if (!m) return null;
  var lignes = e.zones.map(function (z) { return formeZone(z) === 'rect' ? null : ligneZone(z); });
  var zone = m.tri.map(function (t) {
    var N = m.noeuds, x = (N[t[0]].x + N[t[1]].x + N[t[2]].x) / 3, y = (N[t[0]].y + N[t[1]].y + N[t[2]].y) / 3;
    for (var k = e.zones.length - 1; k >= 0; k--) {
      var z = e.zones[k];
      if (lignes[k] ? dansLigne(lignes[k], x, y) : (x >= z.x - 1e-9 && x <= z.x + z.b + 1e-9 && y >= z.y - 1e-9 && y <= z.y + z.h + 1e-9)) return k;
    }
    return -1;
  });
  // côtés du bord de la pièce seulement (ceux des zones qui sont sur le bord de la pièce ont gardé le repère de la pièce)
  var bord = m.bord.filter(function (b) { return +b.cle.split('-')[0] < nc; });
  return { noeuds: m.noeuds, tri: m.tri, bord: bord, zone: zone };
}
/** Conductivité λ (W/(m·K)) et ρ·Cp (J/(m³·K)) de chaque triangle. */
export function proprietesZones(e, m) {
  var mat = function (k) { return k < 0 ? e.thermo : e.zones[k].thermo; };
  return {
    lambdas: m.zone.map(function (k) { return mat(k).lambda; }),
    rhocs: m.zone.map(function (k) { var q = mat(k); return (q.rho || 0) * (q.cp || 0); })
  };
}

/** Pièce élastique en plusieurs matériaux : la contrainte saute d'un matériau à l'autre. Chaque nœud du bord d'une
 *  zone est dédoublé (un exemplaire par matériau, même déplacement) et la contrainte de chaque exemplaire est la
 *  moyenne des seuls triangles de son matériau. Retourne { m (nouveau maillage), r (résultats sur ce maillage),
 *  orig (nœud d'origine de chaque nœud), zoneNoeud (numéro de zone de chaque nœud, −1 : pièce) }. */
export function separerMateriaux(m, r) {
  var cle = {}, orig = [], zoneNoeud = [], noeuds = [];
  function nouveau(i, z) { var c = i + '|' + z; if (cle[c] === undefined) { cle[c] = orig.length; orig.push(i); zoneNoeud.push(z); noeuds.push(m.noeuds[i]); } return cle[c]; }
  var tri = m.tri.map(function (t, k) { return t.map(function (i) { return nouveau(i, m.zone[k]); }); });
  var n = orig.length, som = [], u = new Float64Array(2 * n), i;
  for (i = 0; i < n; i++) { som.push([0, 0, 0, 0, 0]); u[2 * i] = r.u[2 * orig[i]]; u[2 * i + 1] = r.u[2 * orig[i] + 1]; }
  var moy = function (a, b) { return a.map(function (v, c) { return (v + b[c]) / 2; }); };
  tri.forEach(function (t, k) {
    var v = r.parElement[k];
    [v[0], v[1], v[2], moy(v[0], v[1]), moy(v[1], v[2]), moy(v[2], v[0])].forEach(function (q, a) { var z = som[t[a]]; for (var c = 0; c < 4; c++) z[c] += q[c]; z[4] += 1; });
  });
  var sig = som.map(function (q) { return [q[0] / q[4], q[1] / q[4], q[2] / q[4], q[3] / q[4]]; });
  // côtés du bord : exemplaire du matériau du triangle qui les porte
  var parNoeud = m.noeuds.map(function () { return []; });
  m.tri.forEach(function (t, k) { for (var a = 0; a < 3; a++) parNoeud[t[a]].push(k); });
  var bord = (m.bord || []).map(function (b) {
    var k = parNoeud[b.a].find(function (q) { return m.tri[q].indexOf(b.b) >= 0; }), z = k === undefined ? -1 : m.zone[k];
    return Object.assign({}, b, { a: nouveau(b.a, z), m: nouveau(b.m, z), b: nouveau(b.b, z) });
  });
  return { m: { noeuds: noeuds, tri: tri, bord: bord, zone: m.zone }, r: Object.assign({}, r, { u: u, sig: sig }), orig: orig, zoneNoeud: zoneNoeud };
}

/** Points où le bord d'une zone quitte le bord de la pièce (pièce élastique) : entre deux matériaux collés, au ras
 *  d'un bord libre, la contrainte théorique est infinie (singularité de bord libre, D. B. Bogy, 1968). */
export function sortiesZones(e) {
  var lignes = e.contours.map(function (c) { return ligneBrisee(c, 6); }), l = [], tol = 1e-6;
  lignes.forEach(function (q) { q.forEach(function (p) { tol = Math.max(tol, 1e-7 * (Math.abs(p.x) + Math.abs(p.y))); }); });
  function surBord(x, y) {
    return lignes.some(function (q) { for (var i = 0; i < q.length; i++) { var a = q[i], b = q[(i + 1) % q.length], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(a.x + t * dx - x, a.y + t * dy - y) < tol * 10) return true; } return false; });
  }
  (e.zones || []).forEach(function (z) {
    var q = ligneZone(z), n = q.length;
    q.forEach(function (p, i) {
      if (!surBord(p.x, p.y)) return;
      var av = q[(i + n - 1) % n], ap = q[(i + 1) % n];
      if (!surBord((p.x + av.x) / 2, (p.y + av.y) / 2) || !surBord((p.x + ap.x) / 2, (p.y + ap.y) / 2)) l.push({ x: p.x, y: p.y });
    });
  });
  return l;
}
