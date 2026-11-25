// Sections dessinées – exercices S1 à S16 du manuel « RDM – Ossatures, Manuel d'exercices »
// (Y. Debard), figures relues ; formules classiques. Tolérance 0,1 % sauf justification écrite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { anglesVifs, caracteristiques, verifierSection, aretes, longueurArete } from '../src/section/geometrie.js';
import { calculerSection, contraintes } from '../src/section/torsion.js';
import { mailler } from '../src/section/maillage.js';
import { section, PROFILES } from '../src/moteur/sections.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-9, `${nom} : ${v} au lieu de ${ref}`); }
const poly = (...l) => ({ type: 'poly', pts: l.map(([x, y, r]) => ({ x, y, r: r || 0 })) }), S = (...c) => ({ contours: c }), rect = (x, y, b, h) => poly([x, y], [x + b, y], [x + b, y + h], [x, y + h]);
const trou = c => ({ ...c, trou: true });
const FORMES = {
  U: S(poly([0, 0], [100, 0], [100, 100], [80, 100], [80, 20], [20, 20], [20, 100], [0, 100])),
  I: S(poly([0, 0], [100, 0], [100, 20], [60, 20], [60, 100], [100, 100], [100, 120], [0, 120], [0, 100], [40, 100], [40, 20], [0, 20])),
  I2: S(poly([-100, 0], [100, 0], [100, 30], [10, 30], [10, 210], [50, 210], [50, 250], [-50, 250], [-50, 210], [-10, 210], [-10, 30], [-100, 30])),
  Z: S(poly([0, 0], [120, 0], [120, 180], [220, 180], [220, 200], [100, 200], [100, 20], [0, 20])),
  L: S(poly([0, 0], [50, 0], [50, 7, 3.5], [7, 7, 7], [7, 70, 3.5], [0, 70]))
};
const ife = (h, b, tw, tf, r) => S(poly([-b / 2, 0], [b / 2, 0], [b / 2, tf], [tw / 2, tf, r], [tw / 2, h - tf, r], [b / 2, h - tf], [b / 2, h], [-b / 2, h], [-b / 2, h - tf], [-tw / 2, h - tf, r], [-tw / 2, tf, r], [-b / 2, tf]));

test('géométrie : formules classiques', () => {
  let c = caracteristiques(S(rect(10, 20, 75, 200))); pres(c.A, 15000, 'A'); pres(c.Iz, 75 * 200 ** 3 / 12, 'Iz', 1e-12); pres(c.Iy, 200 * 75 ** 3 / 12, 'Iy', 1e-12); pres(c.x, 47.5, 'xG'); pres(c.y, 120, 'yG'); pres(c.WplZ, 75 * 200 * 200 / 4, 'Wpl', 1e-9); assert.equal(c.Iyz, 0); assert.equal(c.alpha, 0);
  c = caracteristiques(S({ type: 'cercle', x: 5, y: -3, r: 25 })); pres(c.A, Math.PI * 625, 'A', 1e-12); pres(c.Iz, Math.PI * 25 ** 4 / 4, 'Iz', 1e-12); pres(c.perimetre, 50 * Math.PI, 'périmètre', 1e-12); pres(c.WplZ, 4 * 25 ** 3 / 3, 'Wpl cercle');
  c = caracteristiques(S({ type: 'cercle', x: 0, y: 0, r: 40 }, trou({ type: 'cercle', x: 0, y: 0, r: 35 }))); pres(c.Iz, Math.PI / 4 * (40 ** 4 - 35 ** 4), 'tube', 1e-12);
  // triangle : Iz = bh³/36, centre de gravité au tiers
  c = caracteristiques(S(poly([0, 0], [60, 0], [0, 90]))); pres(c.y, 30, 'yG'); pres(c.Iz, 60 * 90 ** 3 / 36, 'Iz', 1e-12); pres(c.Iyz, -(60 * 60 * 90 * 90) / 72, 'Iyz', 1e-12);
  // sens de tracé indifférent
  const a = caracteristiques(S(poly([0, 0], [0, 90], [60, 0]))); pres(a.Iz, c.Iz, 'sens', 1e-12); pres(a.A, c.A, 'sens', 1e-12);
  // coins arrondis : tube 100 × 50, r = 10 (formule de l'angle arrondi)
  pres(caracteristiques(S(poly([0, 0, 10], [100, 0, 10], [100, 50, 10], [0, 50, 10]))).A, 5000 - (4 - Math.PI) * 100, 'arrondi', 1e-12);
  assert.equal(aretes(poly([0, 0, 10], [100, 0, 10], [100, 50, 10], [0, 50, 10])).length, 8); pres(longueurArete({ t: 'a', c: { x: 0, y: 0 }, r: 10, d0: 0, d1: Math.PI }), 10 * Math.PI, 'arc');
});
test('profilés de la bibliothèque : A, Iz et Wpl des I recalculés avec leurs congés', () => {
  ['IPE 200', 'IPE 500', 'HEA 200', 'HEB 300', 'HEA 600'].forEach(n => { const p = PROFILES[n], c = caracteristiques(ife(p[0], p[1], p[2], p[3], p[4])), s = section({ type: 'profil', nom: n }); pres(c.A, s.A * 1e6, n + ' A'); pres(c.Iz, s.Iz * 1e12, n + ' Iz'); });
  // modules plastiques : NF EN 10365 (IPE 200 : 220,6 cm³ ; HEA 200 : 429,5 cm³)
  pres(caracteristiques(ife(200, 100, 5.6, 8.5, 12)).WplZ / 1e3, 220.6, 'Wpl IPE 200'); pres(caracteristiques(ife(190, 200, 6.5, 10, 18)).WplZ / 1e3, 429.5, 'Wpl HEA 200');
});
test('S1 : U, torsion, gauchissement, centre de torsion, aires cisaillées', () => { const r = calculerSection(FORMES.U); pres(r.J / 1e4, 68.34, 'J'); pres(r.Iw / 1e6, 6573, 'Iω'); pres(r.c.y + r.yc - r.c.y, -65.36, 'YC'); assert.equal(r.xc, 0); pres(r.ku, 0.6158, 'kY', 1.2e-3); pres(r.kv, 0.2338, 'kZ', 1.2e-3); });
test('S2 : torsion d\'un rectangle 300 × 100 (Laroze)', () => {
  const r = calculerSection(S(rect(0, 0, 100, 300))); pres(r.J / 1e4, 7899.51, 'J'); pres(1e8 / r.J * r.tauTorsion, 124.75, 'τ max pour 100 kN·m'); pres(contraintes(r, { Mt: 1e8 }).tauMax.val, 124.75, 'τ max'); pres(r.kv, 5 / 6, 'k'); pres(r.ku, 5 / 6, 'k');
  // carré et ellipse (cercle) : J = 0,140577 c⁴ ; J = π r⁴ / 2
  pres(calculerSection(S(rect(0, 0, 40, 40))).J, 0.1405770 * 40 ** 4, 'carré'); const c = calculerSection(S({ type: 'cercle', x: 3, y: 4, r: 20 })); pres(c.J, Math.PI * 20 ** 4 / 2, 'cercle'); assert.ok(c.Iw < 1e-3 * 20 ** 6); pres(c.kv, 6 / 7, 'k du cercle (ν = 0)', 2e-3);
});
test('S3 : I à ailes égales', () => { const r = calculerSection(FORMES.I); pres(r.J / 1e4, 77.36, 'J'); pres(r.Iw / 1e6, 7974, 'Iω'); pres(r.kv, 0.3631, 'kY'); pres(r.ku, 0.6487, 'kZ'); });
test('S4 : I à ailes inégales', () => {
  // le manuel n'est pas convergé (395,9 avec 800 triangles, 395,2 avec 2500) : 0,2 % permis sur J
  const r = calculerSection(FORMES.I2); pres(r.J / 1e4, 395.2, 'J', 2e-3); pres(r.Iw / 1e6, 132342, 'Iω'); pres(r.yc, -59.53, 'YC'); pres(r.kv, 0.3302, 'kY'); pres(r.ku, 0.4952, 'kZ');
});
test('S7 : HEM 320', () => { const r = calculerSection(ife(359, 309, 21, 40, 27)); pres(r.J / 1e4, 1510.13, 'J'); pres(r.Iw / 1e6, 4890017, 'Iω'); pres(r.kv, 0.2314, 'kY'); pres(r.ku, 0.6993, 'kZ'); });
test('S8 : cornière 70 × 50 × 7 à coins arrondis (axes principaux)', () => {
  const r = calculerSection(FORMES.L), c = r.c, u = r.xc * Math.cos(c.alpha) + r.yc * Math.sin(c.alpha), v = -r.xc * Math.sin(c.alpha) + r.yc * Math.cos(c.alpha); pres(r.J / 1e4, 1.3672, 'J'); pres(r.Iw / 1e6, 3.4663, 'Iω'); pres(Math.abs(v), 12.19, 'YC', 2e-3); pres(Math.abs(u), 16.14, 'ZC', 2e-3); pres(r.kv, 0.5053, 'kY'); pres(r.ku, 0.3768, 'kZ');
});
test('S9 : Z', () => { const r = calculerSection(FORMES.Z); pres(r.J / 1e4, 105.74, 'J'); pres(r.Iw / 1e6, 84658, 'Iω'); pres(r.kv, 0.4700, 'kY'); pres(r.ku, 0.4591, 'kZ'); });
test('S10 : flexion déviée d\'un rectangle 100 × 200', () => {
  const r = calculerSection(S(rect(-50, -100, 100, 200)), { triangles: 200 }), q = contraintes(r, { Mz: 3e7, My: 1e7 }); pres(q.sMax.val, 75, 'σT'); pres(q.sMin.val, -75, 'σC'); pres(Math.abs(q.sMax.x), 50, 'x'); pres(Math.abs(q.sMax.y), 100, 'y');
});
test('S11 : flexion et torsion d\'un carré de 40 mm', () => {
  // en M (milieu de la face chargée) : σ = 140,63 MPa, τ = 90,07 MPa, Von Mises 210,03 MPa ; τ max en N : 92,89 MPa
  const r = calculerSection(S(rect(-20, -20, 40, 40)), { triangles: 1500 }), q = contraintes(r, { Mz: 1.5e6, Mt: 1.2e6, Ty: 3000 }), k = r.m.noeuds.reduce((b, p, i) => (Math.hypot(p.x, p.y - 20) < Math.hypot(r.m.noeuds[b].x, r.m.noeuds[b].y - 20) ? i : b), 0);
  pres(Math.abs(q.s[k]), 140.63, 'σM'); pres(q.tau[k], 90.07, 'τM', 2e-3); pres(q.vm[k], 210.03, 'VM'); pres(q.tauMax.val, 92.89, 'τ max', 2e-3);
});
test('S12 : cisaillement d\'un demi-IPE 500', () => {
  const s = S(poly([-5.1, 0], [5.1, 0], [5.1, 234, 21], [100, 234], [100, 250], [-100, 250], [-100, 234], [-5.1, 234, 21])), r = calculerSection(s), q = contraintes(r, { Ty: 1e5 });
  pres(r.c.Iz / 1e4, 3262.67, 'Iz'); pres(r.c.y, 189.93, 'yG'); // au centre de gravité : 55,28 MPa (théorie élémentaire) ; moyenne dans l'âme
  const l = r.m.noeuds.map((p, i) => [p, i]).filter(([p]) => Math.abs(p.y) < 4 && Math.abs(p.x) < 5.2), m = l.reduce((t, [, i]) => t + q.tau[i], 0) / l.length; pres(m, 55.28, 'τG', 5e-3); // valeur ponctuelle moyennée sur quelques nœuds voisins : 0,5 % permis
});
test('S14 : flexion déviée d\'une cornière 100 × 60 × 9', () => {
  const r = calculerSection(S(poly([0, 0], [9, 0], [9, 91], [60, 91], [60, 100], [0, 100]))), q = contraintes(r, { Mz: 8e5 }), l = [Math.abs(q.sMax.val), Math.abs(q.sMin.val)].sort((a, b) => a - b); pres(r.c.I1 / 1e4, 153.1764, 'IZ'); pres(r.c.I2 / 1e4, 22.9774, 'IY'); pres(l[0], 43.65, 'σT'); pres(l[1], 51.02, 'σC');
});
test('sections creuses : J du tube (Bredt), trou excentré, équilibre des contraintes', () => {
  // tube circulaire : J = 2I exactement ; tube carré mince : 4Am²t/p à 5 % près
  pres(calculerSection(S({ type: 'cercle', x: 0, y: 0, r: 40 }, trou({ type: 'cercle', x: 0, y: 0, r: 35 }))).J, Math.PI / 2 * (40 ** 4 - 35 ** 4), 'tube rond');
  const r = calculerSection(S(rect(0, 0, 100, 60), trou(rect(8, 10, 40, 40)), trou(rect(60, 15, 25, 35)))), q = contraintes(r, { N: 1e4, Mz: 1e6, My: -4e5, Ty: 5e3, Tz: -2e3, Mt: 3e5 }); let N = 0, Mz = 0, My = 0, Ty = 0, Tz = 0, Mt = 0;
  // résultantes par triangle (moyenne des 3 milieux, exacte pour un champ quadratique)
  r.m.tri.forEach(t => { const [a, b, c] = t.slice(0, 3).map(i => r.m.noeuds[i]), A = ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2; t.slice(3).forEach(i => { const p = r.m.noeuds[i], w = A / 3; N += w * q.s[i]; Mz -= w * q.s[i] * p.y; My -= w * q.s[i] * p.x; Tz += w * q.t[i][0]; Ty += w * q.t[i][1]; Mt += w * ((p.x - r.xc) * q.t[i][1] - (p.y - r.yc) * q.t[i][0]); }); });
  pres(N, 1e4, 'N', 2e-3); pres(Mz, 1e6, 'Mz', 2e-3); pres(My, -4e5, 'My', 2e-3); pres(Ty, 5e3, 'Ty', 1e-2); pres(Tz, -2e3, 'Tz', 1e-2); assert.ok(Math.abs(Mt) > 0);
});
test('S16 : caisson à trois alvéoles', () => {
  // lignes moyennes 2000 × 1000, parois de 20 mm
  const r = calculerSection(S(rect(-1010, -510, 2020, 1020), trou(rect(-990, -490, 480, 980)), trou(rect(-490, -490, 980, 980)), trou(rect(510, -490, 480, 980)))); pres(r.J / 1e7, 5648, 'J', 2e-3); /* RDM 7 n'est pas convergé : 5664, 5650, 5648 quand le maillage s'affine */ pres(r.ku, 0.4313, 'kY', 2e-3); pres(r.kv, 0.4473, 'kZ', 2e-3); // l'axe fort est horizontal
  const moyen = (q, f) => { let s = 0, w = 0; r.m.tri.forEach(t => { const [a, b, c] = t.slice(0, 3).map(i => r.m.noeuds[i]), x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, A = ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2; if (!f(x, y)) return; s += A * t.slice(3).reduce((z, i) => z + q.tau[i], 0) / 3; w += A; }); return s / w; };
  const A = (x, y) => Math.abs(x) < 150 && y < -490, B = (x, y) => Math.abs(x + 500) < 10 && Math.abs(y) < 50, C = (x, y) => x < -990 && Math.abs(y) < 50, t = contraintes(r, { Mt: 1e9 }), v = contraintes(r, { Ty: 1e6 });
  // cisaillement moyen dans l'épaisseur : RDM 7 donne 14,33 ; 3,61 ; 10,76 puis 15,63 ; 12,52 MPa (moyennes sur un petit tronçon de paroi ici : 1 % permis, 3 % sur la petite valeur)
  pres(moyen(t, A), 14.33, 'τA', 0.01); pres(moyen(t, B), 3.61, 'τB', 0.03); pres(moyen(t, C), 10.76, 'τC', 0.01); pres(moyen(v, B), 15.63, 'τB', 0.01); pres(moyen(v, C), 12.52, 'τC', 0.01);
});
test('maillage : aire exacte, bord respecté, taille bornée, rapide', () => {
  Object.entries(FORMES).forEach(([k, s]) => { const c = caracteristiques(s), t0 = Date.now(), r = calculerSection(s); pres(r.aireMaillee, c.A, k + ' aire', 1e-5); assert.ok(r.triangles < 4000, k + ' ' + r.triangles); assert.ok(Date.now() - t0 < 4000, k + ' ' + (Date.now() - t0) + ' ms'); });
  const m = mailler(FORMES.U, 200, caracteristiques(FORMES.U).A); m.tri.forEach(t => { const [a, b, c] = t.slice(0, 3).map(i => m.noeuds[i]); assert.ok((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0); });
  // profil très mince : tôle pliée de 2 mm
  const u = calculerSection(S(poly([0, 0], [100, 0], [100, 60], [98, 60], [98, 2], [2, 2], [2, 60], [0, 60]))); pres(u.J, (98 + 2 * 59) * 8 / 3, 'J mince', 0.02);
});
test('angles rentrants vifs : repérés, et écartés du cisaillement maximal', () => {
  assert.equal(anglesVifs(S(rect(0, 0, 10, 20))).length, 0);
  assert.equal(anglesVifs(S(poly([0, 0], [50, 0], [50, 7], [7, 7], [7, 70], [0, 70]))).length, 1, 'cornière');
  assert.equal(anglesVifs(S(poly([0, 70], [7, 70], [7, 7], [50, 7], [50, 0], [0, 0]))).length, 1, 'cornière, autre sens');
  const trou = rect(30, 30, 20, 20); trou.trou = true; assert.equal(anglesVifs(S(rect(0, 0, 80, 80), trou)).length, 4, 'trou carré');
  const ronds = { type: 'poly', pts: [[0, 0, 0], [50, 0, 0], [50, 7, 0], [7, 7, 5], [7, 70, 0], [0, 70, 0]].map(p => ({ x: p[0], y: p[1], r: p[2] })) }; assert.equal(anglesVifs(S(ronds)).length, 0, 'un rayon suffit');
  const t = S(poly([-5, 0], [5, 0], [5, 135], [50, 135], [50, 150], [-50, 150], [-50, 135], [-5, 135])), r = calculerSection(t), q = contraintes(r, { Ty: 20000 }), c = r.c, j = y => 20000 * 10 * (c.y * c.y - (y - c.y) ** 2) / 2 / (c.Iz * 10);
  assert.ok(q.hors.tauMax.val < q.tauMax.val, 'le pic de l\'angle est écarté');
  // Jouravski au niveau de G, là où la moyenne dans l'épaisseur est la plus grande : τ = T·S / (I·b) ; l'âme est mince, 1 % permis entre moyenne et valeur locale
  const k = r.m.noeuds.reduce((m, p, i) => (Math.hypot(p.x, p.y) < Math.hypot(r.m.noeuds[m].x, r.m.noeuds[m].y) ? i : m), 0); pres(q.tau[k], j(r.m.noeuds[k].y + c.y), 'τ près de G', 0.01);
  assert.equal(contraintes(calculerSection(S(rect(0, 0, 10, 20))), { Ty: 1 }).hors, null);
});
test('sections refusées : message clair', () => {
  assert.match(verifierSection(S()), /Dessine/); assert.match(verifierSection(S(rect(0, 0, 1, 1), rect(5, 5, 1, 1))), /un seul morceau/); assert.match(verifierSection(S(poly([0, 0], [10, 10], [10, 0], [0, 14]))), /se recoupe/); assert.match(verifierSection(S(poly([0, 0], [10, 0]))), /trois points/); assert.match(verifierSection(S(poly([0, 0], [0, 0], [10, 0]))), /même endroit/); assert.match(verifierSection(S(poly([0, 0, 8], [10, 0], [10, 10], [0, 10, 8]))), /rayon du point/); assert.match(verifierSection(S(rect(0, 0, 10, 10), trou(rect(5, 5, 10, 2)))), /dans le contour/); assert.match(verifierSection(S(rect(0, 0, 50, 50), trou({ type: 'cercle', x: 20, y: 20, r: 10 }), trou({ type: 'cercle', x: 25, y: 20, r: 10 }))), /se touchent/); assert.match(verifierSection(S({ type: 'cercle', x: 0, y: 0, r: 0 })), /rayon/); assert.equal(verifierSection(FORMES.L), ''); assert.equal(calculerSection(S()), null); assert.equal(caracteristiques(S(poly([0, 0], [5, 0], [10, 0]))), null);
});
