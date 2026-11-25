/* =====================================================================
   Pont thermique – conduction en régime permanent dans une coupe 2D faite
   de rectangles. Éléments finis rectangulaires à 4 nœuds, maillage resserré
   près des changements de matériau, résolution directe (Cholesky bande).
   Le calcul est refait sur un maillage deux fois plus grossier : l'écart
   de flux entre les deux est rendu avec le résultat.
   Blocs (m) : { x, y, l, h, lambda } matériau, ou { x, y, l, h, air, T, Rs }
   zone d'air ; un bloc recouvre ceux qui le précèdent. Là où il n'y a
   rien, la coupe est isolée (flux nul). Sans dépendance ni DOM.
   ===================================================================== */

var EPS = 1e-9;
function lignes(v) {
  v = v.slice().sort(function (a, b) { return a - b; });
  return v.filter(function (x, i) { return i === 0 || x - v[i - 1] > EPS; });
}
/** Découpe chaque intervalle en morceaux plus petits près de ses bouts. */
function subdiviser(b, total, moitie) {
  var poids = [], s = 0, r = [b[0]];
  for (var i = 1; i < b.length; i++) { poids.push(Math.sqrt(b[i] - b[i - 1])); s += poids[i - 1]; }
  poids.forEach(function (p, i) {
    var n = Math.max(6, 2 * Math.round(total * p / s / 2));
    if (moitie) n /= 2;
    for (var k = 1; k <= n; k++) r.push(k === n ? b[i + 1] : b[i] + (b[i + 1] - b[i]) * (1 - Math.cos(Math.PI * k / n)) / 2);
  });
  return r;
}
/** Indice du dernier bloc qui couvre le point, ou −1. */
function blocEn(blocs, x, y) {
  for (var i = blocs.length - 1; i >= 0; i--) {
    var b = blocs[i];
    if (x > b.x && x < b.x + b.l && y > b.y && y < b.y + b.h) return i;
  }
  return -1;
}

function resoudre(blocs, total, moitie) {
  var bx = [], by = [];
  blocs.forEach(function (b) { bx.push(b.x, b.x + b.l); by.push(b.y, b.y + b.h); });
  var X = subdiviser(lignes(bx), total, moitie), Y = subdiviser(lignes(by), total, moitie);
  var nx = X.length, ny = Y.length, mx = nx - 1, my = ny - 1, i, j, k;
  var cel = new Int32Array(mx * my).fill(-1);
  for (j = 0; j < my; j++) for (i = 0; i < mx; i++) cel[j * mx + i] = blocEn(blocs, (X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2);
  var solide = function (i, j) { var c = i < 0 || j < 0 || i >= mx || j >= my ? -1 : cel[j * mx + i]; return c >= 0 && !blocs[c].air; };
  var air = function (i, j) { var c = i < 0 || j < 0 || i >= mx || j >= my ? -1 : cel[j * mx + i]; return c >= 0 && blocs[c].air ? c : -1; };
  // numérotation des nœuds utiles, le long de la direction la plus courte
  var num = new Int32Array(nx * ny).fill(-1), n = 0;
  function numeroter(i, j) { if (solide(i - 1, j - 1) || solide(i, j - 1) || solide(i - 1, j) || solide(i, j)) num[j * nx + i] = n++; }
  if (nx <= ny) { for (j = 0; j < ny; j++) for (i = 0; i < nx; i++) numeroter(i, j); } else for (i = 0; i < nx; i++) for (j = 0; j < ny; j++) numeroter(i, j);
  if (!n) return { ok: false, message: 'Ajoute un bloc de matériau.' };
  var nd = function (i, j) { return num[j * nx + i]; };
  var bande = 0;
  for (j = 0; j < my; j++) for (i = 0; i < mx; i++) if (solide(i, j)) {
    var q = [nd(i, j), nd(i + 1, j), nd(i + 1, j + 1), nd(i, j + 1)];
    bande = Math.max(bande, Math.max.apply(null, q) - Math.min.apply(null, q));
  }
  var W = bande + 1, K = new Float64Array(n * W), F = new Float64Array(n);
  function ajouter(a, b, v) { if (a >= b) K[a * W + a - b] += v; }
  // conduction
  for (j = 0; j < my; j++) for (i = 0; i < mx; i++) if (solide(i, j)) {
    var a = X[i + 1] - X[i], b = Y[j + 1] - Y[j], la = blocs[cel[j * mx + i]].lambda, kx = la * b / a / 6, ky = la * a / b / 6;
    var e = [nd(i, j), nd(i + 1, j), nd(i + 1, j + 1), nd(i, j + 1)];
    var A = [[2, -2, -1, 1], [-2, 2, 1, -1], [-1, 1, 2, -2], [1, -1, -2, 2]], B = [[2, 1, -1, -2], [1, 2, -2, -1], [-1, -2, 2, 1], [-2, -1, 1, 2]];
    for (var r = 0; r < 4; r++) for (var s = 0; s < 4; s++) ajouter(e[r], e[s], kx * A[r][s] + ky * B[r][s]);
  }
  // bords au contact de l'air
  var bords = [], impose = {};
  function bord(zone, p, q, long, i, j) {
    bords.push({ zone: zone, a: p, b: q, l: long, i: i, j: j });
    if (blocs[zone].Rs > 0) {
      var h = long / blocs[zone].Rs;
      ajouter(p, p, h / 3); ajouter(q, q, h / 3); ajouter(Math.max(p, q), Math.min(p, q), h / 6);
      F[p] += h * blocs[zone].T / 2; F[q] += h * blocs[zone].T / 2;
    } else [p, q].forEach(function (m) { (impose[m] = impose[m] || []).push(blocs[zone].T); });
  }
  for (j = 0; j < my; j++) for (i = 0; i < mx; i++) if (solide(i, j)) {
    if ((k = air(i - 1, j)) >= 0) bord(k, nd(i, j), nd(i, j + 1), Y[j + 1] - Y[j], i, j);
    if ((k = air(i + 1, j)) >= 0) bord(k, nd(i + 1, j), nd(i + 1, j + 1), Y[j + 1] - Y[j], i + 1, j);
    if ((k = air(i, j - 1)) >= 0) bord(k, nd(i, j), nd(i + 1, j), X[i + 1] - X[i], i, j);
    if ((k = air(i, j + 1)) >= 0) bord(k, nd(i, j + 1), nd(i + 1, j + 1), X[i + 1] - X[i], i, j + 1);
  }
  // chaque morceau de matière doit toucher l'air
  var pere = new Int32Array(n); for (i = 0; i < n; i++) pere[i] = i;
  function racine(m) { while (pere[m] !== m) { pere[m] = pere[pere[m]]; m = pere[m]; } return m; }
  for (j = 0; j < my; j++) for (i = 0; i < mx; i++) if (solide(i, j)) { var o = racine(nd(i, j)); pere[racine(nd(i + 1, j))] = o; pere[racine(nd(i, j + 1))] = o; pere[racine(nd(i + 1, j + 1))] = o; }
  var touche = {}; bords.forEach(function (c) { touche[racine(c.a)] = true; });
  for (i = 0; i < n; i++) if (!touche[racine(i)]) return { ok: false, message: bords.length ? 'Un bloc ne touche aucune zone d\'air, même à travers d\'autres blocs : sa température est inconnue.' : 'Ajoute une zone d\'air intérieur et une zone d\'air extérieur contre les blocs.' };
  // températures imposées (Rs = 0) ; la matrice d'origine sert à retrouver le flux
  var K0 = null, F0 = null, imposes = Object.keys(impose).map(Number);
  if (imposes.length) {
    K0 = K.slice(); F0 = F.slice();
    imposes.forEach(function (m) {
      var v = impose[m].reduce(function (x, y) { return x + y; }, 0) / impose[m].length;
      for (var c = Math.max(0, m - bande); c <= Math.min(n - 1, m + bande); c++) {
        var t = c <= m ? m * W + m - c : c * W + c - m;
        if (c !== m && impose[c] === undefined) F[c] -= K[t] * v;
        K[t] = c === m ? 1 : 0;
      }
      F[m] = v;
    });
  }
  // Cholesky bande : K = L·Lt
  for (i = 0; i < n; i++) {
    for (j = Math.max(0, i - bande); j <= i; j++) {
      var som = K[i * W + i - j];
      for (k = Math.max(0, i - bande, j - bande); k < j; k++) som -= K[i * W + i - k] * K[j * W + j - k];
      if (i === j) { if (!(som > 0)) return { ok: false, message: 'Le calcul est impossible : vérifie les blocs.' }; K[i * W] = Math.sqrt(som); } else K[i * W + i - j] = som / K[j * W];
    }
  }
  var T = F;
  for (i = 0; i < n; i++) { for (k = Math.max(0, i - bande); k < i; k++) T[i] -= K[i * W + i - k] * T[k]; T[i] /= K[i * W]; }
  for (i = n - 1; i >= 0; i--) { for (k = i + 1; k <= Math.min(n - 1, i + bande); k++) T[i] -= K[k * W + k - i] * T[k]; T[i] /= K[i * W]; }
  // flux reçu par la matière depuis chaque zone (W par mètre de profondeur)
  var flux = {}; blocs.forEach(function (c, i) { if (c.air) flux[i] = 0; });
  bords.forEach(function (c) { var z = blocs[c.zone]; if (z.Rs > 0) flux[c.zone] += c.l / z.Rs * (z.T - (T[c.a] + T[c.b]) / 2); });
  if (K0) {
    var zoneDe = {}; bords.forEach(function (c) { if (!(blocs[c.zone].Rs > 0)) { zoneDe[c.a] = c.zone; zoneDe[c.b] = c.zone; } });
    imposes.forEach(function (m) {
      var v = -F0[m];
      for (var c = Math.max(0, m - bande); c <= Math.min(n - 1, m + bande); c++) v += K0[c <= m ? m * W + m - c : c * W + c - m] * T[c];
      flux[zoneDe[m]] += v;
    });
  }
  return { ok: true, X: X, Y: Y, nx: nx, ny: ny, cel: cel, num: num, T: T, bords: bords, flux: flux, noeuds: n };
}

/** Température en un point de la matière (null dehors). */
export function temperatureEn(r, blocs, x, y) {
  var i = r.X.findIndex(function (v, k) { return k < r.nx - 1 && x >= v - EPS && x <= r.X[k + 1] + EPS; });
  var j = r.Y.findIndex(function (v, k) { return k < r.ny - 1 && y >= v - EPS && y <= r.Y[k + 1] + EPS; });
  if (i < 0 || j < 0) return null;
  // sur une ligne du maillage, la cellule voisine convient aussi
  for (var b = j; b <= Math.min(j + 1, r.ny - 2); b++) for (var a = i; a <= Math.min(i + 1, r.nx - 2); a++) {
    var c = r.cel[b * (r.nx - 1) + a];
    if (c < 0 || blocs[c].air || x < r.X[a] - EPS || y < r.Y[b] - EPS) continue;
    var u = (x - r.X[a]) / (r.X[a + 1] - r.X[a]), v = (y - r.Y[b]) / (r.Y[b + 1] - r.Y[b]);
    var t = function (p, q) { return r.T[r.num[(b + q) * r.nx + a + p]]; };
    return (1 - u) * (1 - v) * t(0, 0) + u * (1 - v) * t(1, 0) + u * v * t(1, 1) + (1 - u) * v * t(0, 1);
  }
  return null;
}

/** Parois courantes aux bords de la coupe : U à une dimension et longueur
 *  intérieure (du bord de coupe jusqu'au bout de la face intérieure plane). */
export function paroisCourantes(blocs) {
  var sol = blocs.filter(function (b) { return !b.air; }), r = [];
  if (!sol.length) return r;
  var m = function (f, t) { return f.apply(null, sol.map(t)); };
  var x0 = m(Math.min, function (b) { return b.x; }), x1 = m(Math.max, function (b) { return b.x + b.l; });
  var y0 = m(Math.min, function (b) { return b.y; }), y1 = m(Math.max, function (b) { return b.y + b.h; });
  var bx = [], by = []; blocs.forEach(function (b) { bx.push(b.x, b.x + b.l); by.push(b.y, b.y + b.h); });
  var LX = lignes(bx), LY = lignes(by);
  // vertical : la coupe est une droite y = constante (bord bas ou haut) et on traverse selon x
  [['gauche', false, x0, 1], ['droite', false, x1, -1], ['bas', true, y0, 1], ['haut', true, y1, -1]].forEach(function (d) {
    var sv = d[1], lt = sv ? LX : LY, ln = sv ? LY : LX; // lt : traversée ; ln : le long de la paroi
    var en = function (t, s) { return sv ? blocEn(blocs, t, s) : blocEn(blocs, s, t); };
    // première bande contre le bord de coupe
    var k0 = ln.findIndex(function (v) { return Math.abs(v - d[2]) < EPS; }), k = d[3] > 0 ? k0 : k0 - 1;
    if (k < 0 || k >= ln.length - 1) return;
    var s = (ln[k] + ln[k + 1]) / 2, suite = [];
    for (var i = 0; i < lt.length - 1; i++) suite.push({ c: en((lt[i] + lt[i + 1]) / 2, s), e: lt[i + 1] - lt[i], a: lt[i], b: lt[i + 1] });
    for (i = 0; i < suite.length; i++) {
      if (suite[i].c < 0 || blocs[suite[i].c].air) continue;
      var j = i, R = 0;
      while (j < suite.length && suite[j].c >= 0 && !blocs[suite[j].c].air) { R += suite[j].e / blocs[suite[j].c].lambda; j++; }
      var z1 = i > 0 ? blocs[suite[i - 1].c] : null, z2 = j < suite.length ? blocs[suite[j].c] : null;
      if (z1 && z2 && z1.air && z2.air && z1.air !== z2.air) {
        // face intérieure : on la suit tant que l'air est intérieur d'un côté et la matière de l'autre
        var dedans = z1.air === 'int', long = 0, q = k, ta, tm;
        ta = dedans ? suite[i - 1] : suite[j]; tm = dedans ? suite[i] : suite[j - 1];
        while (q >= 0 && q < ln.length - 1) {
          var v = (ln[q] + ln[q + 1]) / 2, ca = en((ta.a + ta.b) / 2, v), cm = en((tm.a + tm.b) / 2, v);
          if (ca < 0 || blocs[ca].air !== 'int' || cm < 0 || blocs[cm].air) break;
          long += ln[q + 1] - ln[q]; q += d[3];
        }
        r.push({ bord: d[0], U: 1 / (z1.Rs + R + z2.Rs), R: R, Rs1: z1.Rs, Rs2: z2.Rs, l: long, entier: q < 0 || q >= ln.length - 1 || Math.abs(ln[d[3] > 0 ? q : q + 1] - (sv ? (d[3] > 0 ? y1 : y0) : (d[3] > 0 ? x1 : x0))) < EPS });
      }
      i = j;
    }
  });
  // une paroi qui va d'un bord à l'autre sans obstacle ne compte qu'une fois
  return r.filter(function (p, i) {
    var oppose = { droite: 'gauche', haut: 'bas' }[p.bord];
    return !(p.entier && oppose && r.some(function (q) { return q.bord === oppose && q.entier && Math.abs(q.l - p.l) < EPS && Math.abs(q.U - p.U) < EPS; }));
  });
}

/** Calcul complet : températures, flux, L2D, ψ, température minimale de la face intérieure. */
export function calculerPont(blocs, finesse) {
  if (!blocs.some(function (b) { return !b.air; })) return { ok: false, message: 'Ajoute un bloc de matériau.' };
  if (!blocs.some(function (b) { return b.air; })) return { ok: false, message: 'Ajoute une zone d\'air intérieur et une zone d\'air extérieur contre les blocs.' };
  var N = finesse || 144, r = resoudre(blocs, N, false);
  if (!r.ok) return r;
  var g = resoudre(blocs, N, true);
  var entrant = function (q) { return Object.keys(q.flux).reduce(function (s, k) { return s + Math.max(0, q.flux[k]); }, 0); };
  r.phi = entrant(r);
  r.bilan = Object.keys(r.flux).reduce(function (s, k) { return s + r.flux[k]; }, 0);
  r.ecartMaillage = r.phi > 0 ? Math.abs(entrant(g) / r.phi - 1) : 0;
  var utiles = {}; r.bords.forEach(function (b) { utiles[b.zone] = true; });
  var zones = Object.keys(utiles).map(function (k) { return blocs[k]; });
  var Ti = lignes(zones.filter(function (z) { return z.air === 'int'; }).map(function (z) { return z.T; }));
  var Te = lignes(zones.filter(function (z) { return z.air === 'ext'; }).map(function (z) { return z.T; }));
  if (Ti.length === 1 && Te.length === 1 && Ti[0] !== Te[0]) {
    r.Ti = Ti[0]; r.Te = Te[0];
    r.phiInt = Object.keys(r.flux).reduce(function (s, k) { return s + (blocs[k].air === 'int' ? r.flux[k] : 0); }, 0);
    r.L2D = r.phiInt / (r.Ti - r.Te);
    r.parois = paroisCourantes(blocs);
    if (r.parois.length) r.psi = r.L2D - r.parois.reduce(function (s, p) { return s + p.U * p.l; }, 0);
    // face intérieure la plus froide
    r.bords.forEach(function (b) {
      if (blocs[b.zone].air !== 'int') return;
      [b.a, b.b].forEach(function (m) { if (r.Tmin === undefined || r.T[m] < r.Tmin) { r.Tmin = r.T[m]; r.noeudMin = m; } });
    });
    var ou = r.num.indexOf(r.noeudMin);
    r.xMin = r.X[ou % r.nx]; r.yMin = r.Y[Math.floor(ou / r.nx)];
    r.fRsi = (r.Tmin - r.Te) / (r.Ti - r.Te);
  }
  return r;
}

/** Densité de flux (W/m²) sur une grille de points de la matière : [{ x, y, qx, qy, q }]. cadre = [x0, x1, y0, y1]. */
export function champFlux(r, blocs, cadre, nb) {
  var p = [], pas = Math.max(cadre[1] - cadre[0], cadre[3] - cadre[2]) / nb, h = pas / 50;
  for (var x = cadre[0] + pas / 2; x < cadre[1]; x += pas) for (var y = cadre[2] + pas / 2; y < cadre[3]; y += pas) {
    var k = blocEn(blocs, x, y);
    if (k < 0 || blocs[k].air) continue;
    var a = temperatureEn(r, blocs, x - h, y), b = temperatureEn(r, blocs, x + h, y), c = temperatureEn(r, blocs, x, y - h), d = temperatureEn(r, blocs, x, y + h);
    if (a === null || b === null || c === null || d === null) continue;
    var qx = -blocs[k].lambda * (b - a) / (2 * h), qy = -blocs[k].lambda * (d - c) / (2 * h);
    p.push({ x: x, y: y, qx: qx, qy: qy, q: Math.hypot(qx, qy) });
  }
  return p;
}
/** Parties de la face intérieure plus froides qu'une température : segments [x1, y1, x2, y2], et longueur totale. */
export function surfacesFroides(r, blocs, seuil) {
  var ou = {}, S = [], L = 0;
  r.num.forEach(function (n, i) { if (n >= 0) ou[n] = [r.X[i % r.nx], r.Y[Math.floor(i / r.nx)]]; });
  r.bords.forEach(function (b) {
    if (blocs[b.zone].air !== 'int') return;
    var ta = r.T[b.a], tb = r.T[b.b], p = ou[b.a], q = ou[b.b];
    if (ta >= seuil && tb >= seuil) return;
    var f = ta === tb ? 1 : (seuil - ta) / (tb - ta), m = [p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1])];
    var s = ta < seuil && tb < seuil ? [p, q] : (ta < seuil ? [p, m] : [m, q]);
    S.push([s[0][0], s[0][1], s[1][0], s[1][1]]);
    L += Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
  });
  return { segments: S, longueur: L };
}

/** Isotherme T = t : segments [x1, y1, x2, y2], cellule par cellule. */
export function isotherme(r, blocs, t) {
  var S = [], mx = r.nx - 1;
  for (var j = 0; j < r.ny - 1; j++) for (var i = 0; i < mx; i++) {
    var c = r.cel[j * mx + i];
    if (c < 0 || blocs[c].air) continue;
    var co = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(function (p) { return [r.X[p[0]], r.Y[p[1]], r.T[r.num[p[1] * r.nx + p[0]]] - t]; }), pts = [];
    for (var k = 0; k < 4; k++) {
      var a = co[k], b = co[(k + 1) % 4];
      if ((a[2] < 0) !== (b[2] < 0)) { var f = a[2] / (a[2] - b[2]); pts.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); }
    }
    for (k = 0; k + 1 < pts.length; k += 2) S.push([pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]]);
  }
  return S;
}
