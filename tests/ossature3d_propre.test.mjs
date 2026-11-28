// Ossatures spatiales – flambement et modes propres : exercices F7, F8, D3, D5, D6 du manuel
// « RDM – Ossatures, Manuel d'exercices » (Y. Debard, IUT du Mans, 2011). Tolérance 0,1 % ;
// quand le manuel donne moins de chiffres, l'écart permis est celui de son arrondi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerSpatiale } from '../src/ossature3d/calcul.js';
import { flambementSpatial, modesSpatiaux } from '../src/ossature3d/propre.js';

function pres(v, ref, nom, arrondi = 0) { assert.ok(Math.abs(v - ref) <= Math.max(1e-3 * Math.abs(ref), arrondi) + 1e-12, `${nom} : ${v} au lieu de ${ref}`); }
const N3 = l => l.map(([x, y, z]) => ({ x, y, z }));
const lie = (n, s) => { const o = { n: n - 1 }; s.split(' ').forEach(k => { o[k] = {}; }); return o; };
const rect = (h, b, E, nu, rho) => ({ E, G: E / 2 / (1 + nu), A: h * b, Iz: b * h ** 3 / 12, Iy: h * b ** 3 / 12, J: torsion(h, b), rho });
function torsion(h, b) { const a = Math.max(h, b), t = Math.min(h, b); let s = 0; for (let n = 1; n < 40; n += 2) s += Math.tanh(n * Math.PI * a / (2 * t)) / n ** 5; return a * t ** 3 / 3 * (1 - 192 / Math.PI ** 5 * t / a * s); }

test('F8 : flambement d\'une poutre droite, quatre conditions aux limites', () => {
  // poteau de 1,2 m suivant z, rectangle 20 × 100 mm, E = 200 000 MPa, P = −1000 N en tête
  const s = rect(0.1, 0.02, 2e11, 0.3, 0), haut = { u: 'u v', ...{} };
  const cas = [['u v w tx ty tz', '', 22.846], ['u v w tz', 'u v', 91.385], ['u v w tx ty tz', 'u v', 186.95], ['u v w tx ty tz', 'u v tx ty', 365.54]];
  cas.forEach(([bas, tete, ref], i) => {
    const m = { g: 10, noeuds: N3([[0, 0, 0], [0, 0, 1.2]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, bas)].concat(tete ? [lie(2, tete)] : []), charges: [{ type: 'force', n: 1, F: [0, 0, -1000] }] };
    const r = calculerSpatiale(m); assert.ok(r.ok, r.message);
    const f = flambementSpatial(m, r); assert.ok(f.ok, f.message);
    pres(f.modes[0].lambda, ref, 'cas ' + (i + 1));
  });
  void haut;
});

test('F7 : mât vertical sous son poids propre', () => {
  // H = 4 m, rond plein Ø 30 mm, E = 200 000 MPa, ρ = 7800 kg/m³, g = 10 : λ = 17,662
  const D = 0.03, A = Math.PI * D * D / 4, I = Math.PI * D ** 4 / 64;
  const m = { g: 10, noeuds: N3([[0, 0, 0], [0, 0, 4]]), poutres: [{ a: 0, b: 1, E: 2e11, G: 2e11 / 2.6, A, Iy: I, Iz: I, J: 2 * I, rho: 7800 }], liaisons: [lie(1, 'u v w tx ty tz')], charges: [{ type: 'poids' }] };
  const r = calculerSpatiale(m), f = flambementSpatial(m, r);
  assert.ok(f.ok, f.message); pres(f.modes[0].lambda, 17.662, 'λ');
  assert.ok(f.ecart < 1e-3, 'maillage convergé : ' + f.ecart);
});

test('flambement : longueur de flambement et message sans compression', () => {
  const s = rect(0.1, 0.02, 2e11, 0.3, 0), m = { g: 10, noeuds: N3([[0, 0, 0], [0, 0, 1.2]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, 'u v w tx ty tz')], charges: [{ type: 'force', n: 1, F: [0, 0, -1000] }] };
  const f = flambementSpatial(m, calculerSpatiale(m));
  pres(f.poutres[0].rapport, 2, 'Lk = 2 L pour une console'); assert.equal(f.poutres[0].axe, 'Y'); // flambe autour de l'axe faible
  m.charges[0].F[2] = 1000; const g = flambementSpatial(m, calculerSpatiale(m)); assert.ok(!g.ok && /comprimée/.test(g.message));
});

test('D3 : poutre bi-encastrée, deux plans de flexion', () => {
  // carré 10 mm, L = 1 m, E = 210 000 MPa, ρ = 7800 : 53,33 Hz (RDM 7, 20 éléments) dans chacun des deux plans
  const m = { noeuds: N3([[0, 0, 0], [1, 0, 0]]), poutres: [{ a: 0, b: 1, ...rect(0.01, 0.01, 2.1e11, 0.3, 7800) }], liaisons: [lie(1, 'u v w tx ty tz'), lie(2, 'u v w tx ty tz')] };
  const r = modesSpatiaux(m, { n: 20, nb: 4 }); assert.ok(r.ok, r.message);
  pres(r.modes[0].f, 53.33, 'mode 1', 0.006); pres(r.modes[1].f, 53.33, 'mode 2 (autre plan)', 0.006); pres(r.modes[2].f, 147.00, 'mode 3', 0.006); pres(r.modes[3].f, 147.00, 'mode 4', 0.006);
});

test('D5 : ossature spatiale à deux étages, dix premiers modes', () => {
  // poteaux carrés 50 mm, poutres horizontales 150 × 50 (h = 50 vertical) ; E = 219 900 MPa, ν = 0,3, ρ = 7900 ; L = 1 m ; encastrée à la base
  const E = 2.199e11, pot = rect(0.05, 0.05, E, 0.3, 7900), hor = rect(0.05, 0.15, E, 0.3, 7900), c = [[0, 0], [1, 0], [1, 1], [0, 1]], pts = [], P = [];
  [0, 1, 2].forEach(z => c.forEach(q => pts.push([q[0], q[1], z])));
  for (let e = 0; e < 2; e++) for (let k = 0; k < 4; k++) { P.push({ a: 4 * e + k, b: 4 * (e + 1) + k, ...pot }); P.push({ a: 4 * (e + 1) + k, b: 4 * (e + 1) + (k + 1) % 4, ...hor }); }
  const r = modesSpatiaux({ noeuds: N3(pts), poutres: P, liaisons: [1, 2, 3, 4].map(n => lie(n, 'u v w tx ty tz')) }, { n: 8, nb: 10 });
  assert.ok(r.ok, r.message);
  // colonne « 128 éléments » du manuel (8 éléments par poutre), arrondie à 0,01 Hz
  [[0, 11.81], [2, 15.38], [3, 34.11], [5, 43.24], [6, 121.56], [9, 152.75]].forEach(([i, f]) => pres(r.modes[i].f, f, 'mode ' + (i + 1), 0.006));
  pres(r.modes[1].f, r.modes[0].f, 'modes 1 et 2 symétriques', 1e-6);
  // maillages grossiers : mêmes valeurs que RDM 7 (même formulation), colonnes « 16 » et « 32 éléments »
  const grossier = n => modesSpatiaux({ noeuds: N3(pts), poutres: P, liaisons: [1, 2, 3, 4].map(q => lie(q, 'u v w tx ty tz')) }, { n, nb: 10 }).modes;
  const g1 = grossier(1), g2 = grossier(2);
  pres(g1[6].f, 134.76, '16 éléments, mode 7', 0.006); pres(g1[9].f, 178.04, '16 éléments, mode 10', 0.006); pres(g2[6].f, 122.05, '32 éléments, mode 7', 0.006); pres(g2[9].f, 153.70, '32 éléments, mode 10', 0.006);
});

test('D6 : ossature plancher, grille de 40 poutres', () => {
  // grille 0,8 × 0,4 m, 4 × 4 travées, ronds Ø 10 mm, E = 200 000 MPa, ν = 0,3, ρ = 8000 ; nœuds extérieurs sur appui simple
  const d = 0.01, A = Math.PI * d * d / 4, I = Math.PI * d ** 4 / 64, s = { E: 2e11, G: 2e11 / 2.6, A, Iy: I, Iz: I, J: 2 * I, rho: 8000 }, pts = [], P = [], L = [];
  const k = (i, j) => i * 5 + j;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { pts.push([0.2 * i, 0.1 * j, 0]); if (i) P.push({ a: k(i - 1, j), b: k(i, j), ...s }); if (j) P.push({ a: k(i, j - 1), b: k(i, j), ...s }); L.push({ n: k(i, j), u: {}, v: {}, tz: {}, ...(i % 4 === 0 || j % 4 === 0 ? { w: {} } : {}) }); }
  assert.equal(P.length, 40);
  const r = modesSpatiaux({ noeuds: N3(pts), poutres: P, liaisons: L }, { n: 8, nb: 6 }); assert.ok(r.ok, r.message);
  // colonne « 320 éléments » du manuel (8 éléments par poutre), en Hz entiers
  [96, 165, 275, 300, 361, 452].forEach((f, i) => pres(r.modes[i].f, f, 'mode ' + (i + 1), 0.5));
});

test('modes : treillis à barres droites et message sans masse', () => {
  const s = { E: 2e11, G: 8e10, A: 1e-4, Iy: 1e-9, Iz: 1e-9, J: 2e-9, rho: 7850, rotA: true, rotB: true };
  // barre tendue entre deux rotules, masse au milieu ? non : barre seule sur deux appuis, mode axial f = (1/2L)·√(E/ρ)
  const m = { noeuds: N3([[0, 0, 0], [1, 0, 0]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, 'u v w'), lie(2, 'v w')] };
  const r = modesSpatiaux(m, { nb: 1 }); assert.ok(r.ok, r.message);
  // une barre droite à masse consistante : f = √3 / (2π) · √(E/ρ) / L (un seul élément)
  pres(r.modes[0].f, Math.sqrt(3) / (2 * Math.PI) * Math.sqrt(2e11 / 7850), 'mode axial d\'une barre');
  const z = modesSpatiaux({ ...m, poutres: [{ a: 0, b: 1, ...s, rho: 0 }] }); assert.ok(!z.ok && /masse/.test(z.message));
});
