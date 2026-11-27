// Ossatures spatiales – exercices officiels du manuel « RDM – Ossatures, Manuel d'exercices »
// (Y. Debard, IUT du Mans, 2011) et formules classiques de la RDM. Tolérance 0,1 % ; quand le
// manuel donne moins de chiffres, l'écart permis est celui de son arrondi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerSpatiale, valeurSpatiale, reactionSpatiale, axesLocaux } from '../src/ossature3d/calcul.js';
import { calculerOssature, reactionNoeud } from '../src/ossature/calcul.js';

function pres(v, ref, nom, arrondi = 0) { assert.ok(Math.abs(v - ref) <= Math.max(1e-3 * Math.abs(ref), arrondi) + 1e-12, `${nom} : ${v} au lieu de ${ref}`); }
const N3 = l => l.map(([x, y, z]) => ({ x, y, z }));
const poutres = (l, base) => l.map(([a, b, plus]) => ({ a: a - 1, b: b - 1, ...base, ...plus }));
const enc = n => ({ n: n - 1, u: {}, v: {}, w: {}, tx: {}, ty: {}, tz: {} }), rot = n => ({ n: n - 1, u: {}, v: {}, w: {} });
const calc = m => { const r = calculerSpatiale({ g: 10, charges: [], ...m }); assert.ok(r.ok, r.message); r.bilan.reste.forEach((q, i) => assert.ok(Math.abs(q) <= 1e-7 * Math.max(1, r.bilan.ref[i]), 'équilibre ' + q + ' / ' + r.bilan.ref[i])); return r; };
const R = (r, n) => reactionSpatiale(r, n - 1);
/** Constante de torsion de Saint-Venant d'un rectangle plein (série exacte, Timoshenko et Goodier, Theory of elasticity, § 109). */
function Jrect(h, b) { const a = Math.max(h, b), t = Math.min(h, b); let s = 0; for (let n = 1; n < 40; n += 2) s += Math.tanh(n * Math.PI * a / (2 * t)) / n ** 5; return a * t ** 3 / 3 * (1 - 192 / Math.PI ** 5 * t / a * s); }

test('repère local par défaut et orientation φ', () => {
  const p = v => v.map(x => Math.round(x * 1e9) / 1e9 + 0);
  assert.deepEqual(axesLocaux([0, 2, 0], 0).map(p), [[0, 1, 0], [0, 0, 1], [1, 0, 0]]);  // poutre horizontale : Y vers le haut
  assert.deepEqual(axesLocaux([3, 0, 0], 0).map(p), [[1, 0, 0], [0, 0, 1], [0, -1, 0]]);
  assert.deepEqual(axesLocaux([0, 0, 4], 0).map(p), [[0, 0, 1], [-1, 0, 0], [0, -1, 0]]); // poutre verticale : Y suivant −x
  assert.deepEqual(axesLocaux([0, 0, 4], Math.PI / 2).map(p), [[0, 0, 1], [0, -1, 0], [1, 0, 0]]);
});

test('console : flexion dans les deux plans, torsion, effort normal (formules classiques)', () => {
  // console encastrée de longueur L : v = F L³/3EI ; θx = Mt L/GJ ; u = N L/EA
  const L = 2, E = 2e11, G = 8e10, s = { E, G, A: 3e-3, Iy: 2e-6, Iz: 8e-6, J: 5e-7 };
  const r = calc({ noeuds: N3([[0, 0, 0], [L, 0, 0]]), poutres: poutres([[1, 2]], s), liaisons: [enc(1)], charges: [{ type: 'force', n: 1, F: [5000, 1000, -2000], M: [300, 0, 0] }] });
  const b = r.noeuds[1];
  pres(b.u, 5000 * L / (E * 3e-3), 'u'); pres(b.w, -2000 * L ** 3 / (3 * E * 8e-6), 'w (Iz : Y vertical)'); pres(b.v, 1000 * L ** 3 / (3 * E * 2e-6), 'v (Iy)');
  pres(b.tx, 300 * L / (G * 5e-7), 'θx'); pres(b.ty, 2000 * L ** 2 / (2 * E * 8e-6), 'θy');
  const o = valeurSpatiale(r, 0, 0);
  pres(o.N, 5000, 'N'); pres(o.TY, -2000, 'TY'); pres(o.TZ, -1000, 'TZ'); pres(o.Mt, 300, 'Mt'); pres(o.MfZ, -4000, 'MfZ'); pres(o.MfY, 2000, 'MfY');
  pres(R(r, 1).F[2], 2000, 'R1z'); pres(R(r, 1).M[1], -4000, 'M1y'); assert.equal(r.hyper, 0);
});

test('Exemple 1 refait dans l\'espace : même résultat que le moteur plan', () => {
  // portique plan de l'exemple 1, posé dans le plan xz ; P suivant x
  const s = { E: 2e11, G: 8e10, A: 16e-4, Iz: 135e-8, Iy: 135e-8, J: 2e-7 };
  const r = calc({ noeuds: N3([[0, 0, 0], [0, 0, 1], [0, 0, 2], [2, 0, 2]]), poutres: poutres([[1, 2], [2, 3], [3, 4]], s), liaisons: [enc(1), rot(4)], charges: [{ type: 'force', n: 1, F: [10000, 0, 0] }] });
  const p = calculerOssature({ g: 10, noeuds: [{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 2, y: 2 }], poutres: [[0, 1], [1, 2], [2, 3]].map(([a, b]) => ({ a, b, E: 2e11, A: 16e-4, I: 135e-8 })), liaisons: [{ n: 0, u: {}, v: {}, t: {} }, { n: 3, u: {}, v: {} }], charges: [{ type: 'force', n: 1, Fx: 10000 }] });
  pres(r.noeuds[1].u, 2.2144e-3, 'u2 (manuel)'); pres(R(r, 1).F[0], -6077.4, 'R1x'); pres(R(r, 1).F[2], 533.4, 'R1z'); pres(R(r, 4).F[0], -3922.6, 'R4x');
  [0, 1, 2, 3].forEach(i => { pres(r.noeuds[i].u, p.noeuds[i].u, 'u' + i, 1e-12); pres(r.noeuds[i].w, p.noeuds[i].v, 'w' + i, 1e-12); assert.ok(Math.abs(r.noeuds[i].v) < 1e-15); });
  pres(R(r, 1).M[1], -reactionNoeud(p, 0).Mz, 'M1');
});

test('Exemple 4 : ossature plancher (Weaver et Gere)', () => {
  // plancher : nœuds dans le plan xy, charges suivant z ; u, v, θz bloqués partout
  const E = 2e11, s = { E, G: E / 2.5, A: 100e-4, J: 2e5 * 1e-8, Iz: 1e5 * 1e-8, Iy: 1e5 * 1e-8 };
  const pl = n => ({ n: n - 1, u: {}, v: {}, tz: {} });
  const r = calc({
    noeuds: N3([[0, 0, 0], [6, 0, 0], [10, 0, 0], [6, 4, 0], [2, 4, 0], [6, 8, 0]]), poutres: poutres([[1, 2], [2, 3], [2, 4], [4, 6], [5, 4]], s),
    liaisons: [enc(1), enc(3), enc(5), enc(6), pl(2), pl(4)],
    charges: [{ type: 'force', n: 1, F: [0, 0, 50000], M: [0, 100000, 0] }, { type: 'travee', p: 0, d: 3, F: [0, 0, -150000] }, { type: 'repartie', p: 4, q1: [0, 0, -75000] }]
  });
  pres(r.noeuds[1].w, -1.2182e-3, 'w2'); pres(r.noeuds[1].tx, -0.35599e-3, 'θ2x'); pres(r.noeuds[1].ty, -0.14976e-3, 'θ2y');
  pres(r.noeuds[3].w, -2.0993e-3, 'w4'); pres(r.noeuds[3].tx, 0.28856e-3, 'θ4x'); pres(r.noeuds[3].ty, 0.18376e-3, 'θ4y');
  const att = { 1: [93.528, 9.493, -163.092], 3: [34.452, 14.240, 76.393], 5: [214.940, -11.543, -239.068], 6: [57.080, -128.588, -7.351] };
  Object.entries(att).forEach(([n, [f, mx, my]]) => { pres(R(r, +n).F[2] / 1e3, f, 'F' + n + 'z'); pres(R(r, +n).M[0] / 1e3, mx, 'M' + n + 'x'); pres(R(r, +n).M[1] / 1e3, my, 'M' + n + 'y'); });
});

test('Exemple 5 : ossature spatiale, Timoshenko (Barrau et Laroze)', () => {
  // rectangles pleins h × b (h suivant Y) ; J par la série exacte ; aire cisaillée 5/6 de A,
  // comme RDM 7 pour un rectangle (exemple 3 du manuel : même coefficient pour le carré).
  const E = 1e11, G = E / 2 / 1.2987, sec = (h, b) => ({ E, G, A: h * b, Iz: b * h ** 3 / 12, Iy: h * b ** 3 / 12, J: Jrect(h, b), GAkY: G * h * b * 5 / 6, GAkZ: G * h * b * 5 / 6 });
  const r = calc({
    noeuds: N3([[0, 0, 0], [0, 0, 4], [0, 8, 4], [0, 11, 4], [3, 8, 4], [3, 8, 0]]),
    poutres: poutres([[1, 2, { ...sec(0.6, 0.3), phi: Math.PI / 2 }], [2, 3, sec(0.6, 0.3)], [3, 4, sec(0.6, 0.3)], [3, 5, sec(0.5, 0.3)], [5, 6, sec(0.8, 0.3)]], {}),
    liaisons: [enc(1), enc(6)], charges: [{ type: 'force', n: 3, F: [0, 0, -10000] }]
  });
  const M = (i, x) => { const v = valeurSpatiale(r, i, x === 'e' ? r.poutres[i].L : 0); return [v.Mt, v.MfY, v.MfZ].map(q => q / 10); }; // daN·m
  // moments aux extrémités, colonne « RDM – Ossatures » du manuel (4 chiffres)
  const t = (v, ref, nom) => pres(v, ref, nom, 0.05 + 1e-9);
  [[0, 'o', [-5.6, 271.5, -389.7]], [0, 'e', [-5.64, 322.8, -101.2]], [1, 'o', [-322.8, -5.6, -101.2]], [1, 'e', [-323.1, 97.04, -2511]], [2, 'o', [0, 0, -3000]]].forEach(([i, b, l]) => {
    const v = M(i, b);
    t(v[1], l[1], 'MfY ' + i + b); t(v[2], l[2], 'MfZ ' + i + b);
    // Mt : RDM 7 imprime deux valeurs un peu différentes aux deux bouts d'une poutre non chargée (−322,8 et −323,1),
    // alors que Mt y est constant ; on admet l'écart entre ces deux valeurs imprimées.
    pres(v[0], l[0], 'Mt ' + i + b, 0.35);
  });
  // poutres 3-5 et 5-6 : le tableau du manuel nomme Y l'axe que la figure appelle Z (les valeurs
  // correspondent à MfY ↔ MfZ échangés au signe près) ; on compare donc les valeurs absolues.
  const a = (v, ref, nom) => pres(Math.abs(v), ref, nom, 0.05 + 1e-9);
  const m35o = M(3, 'o'), m35e = M(3, 'e'), m56o = M(4, 'o'), m56e = M(4, 'e');
  a(m35o[0], 488.6, 'Mt 3-5'); a(m35o[2], 322.8, 'Mf 3-5 o'); a(m35o[1], 97.04, 'Mf 3-5 o'); a(m35e[2], 3581, 'Mf 3-5 e'); a(m35e[1], 119.4, 'Mf 3-5 e');
  pres(Math.abs(m56o[0]), 119.4, 'Mt 5-6', 0.15); a(m56o[2], 3581, 'Mf 5-6 o'); a(m56o[1], 488.6, 'Mf 5-6 o'); a(m56e[2], 3632, 'Mf 5-6 e'); a(m56e[1], 200.1, 'Mf 5-6 e');
});

test('E10 : treillis spatial, poutres articulées chargées en travée (Weaver et Gere)', () => {
  const E = 8e10, G = E / 2.6, pet = { A: 100e-4, Iy: 1e-4, Iz: 1e-4, J: 1e-4 }, gros = { A: 200e-4, Iy: 2e-4, Iz: 2e-4, J: 2e-4 };
  const r = calc({
    noeuds: N3([[3, 0, 0], [0, 0, 3], [-3, 0, 0], [3, 5, 0], [-3, 5, 0], [0, 5, -3]]),
    poutres: poutres([[4, 5, pet], [4, 6, pet], [5, 6, pet], [1, 4, gros], [1, 6, gros], [3, 5, gros], [3, 6, gros], [2, 4, gros], [2, 5, gros]], { E, G, rotA: true, rotB: true }),
    liaisons: [rot(1), rot(2), rot(3)],
    charges: [{ type: 'force', n: 5, F: [48000, 24000, -24000] }, { type: 'travee', p: 3, d: Math.hypot(0, 5, 0) / 2, F: [0, 0, -24000] }, { type: 'repartie', p: 0, q1: [0, 0, 24000] }]
  });
  const d = { 4: [0.44359, 0.30312, 2.08842], 5: [0.02059, 0.33437, 1.79382], 6: [0.41121, 1.34562, 2.10171] };
  Object.entries(d).forEach(([n, l]) => ['u', 'v', 'w'].forEach((k, j) => pres(r.noeuds[n - 1][k] * 1e3, l[j], k + n, 5e-6)));
  const f = { 1: [-13.8, -74, -1.8], 2: [-6, 204, -122.4], 3: [-28.2, -154, 28.2] };
  Object.entries(f).forEach(([n, l]) => l.forEach((v, j) => pres(R(r, +n).F[j] / 1e3, v, 'R' + n + 'xyz'[j], 0.05)));
  assert.equal(r.noeuds[3].tx, null);
});

test('poids propre, température et message de mécanisme', () => {
  // poutre bi-appuyée de 4 m suivant y, poids propre : flèche 5 q L⁴/384 EI
  const E = 2.1e11, A = 0.01, I = 1e-5, rho = 7850, q = rho * 10 * A, L = 4;
  const r = calc({ noeuds: N3([[0, 0, 0], [0, L, 0]]), poutres: poutres([[1, 2]], { E, G: 8e10, A, Iy: I, Iz: I, J: 2e-5, rho }), liaisons: [enc(1)], charges: [{ type: 'poids' }] });
  pres(r.noeuds[1].w, -q * L ** 4 / (8 * E * I), 'console : qL⁴/8EI');
  const s = calc({ noeuds: N3([[0, 0, 0], [0, L, 0]]), poutres: poutres([[1, 2]], { E, G: 8e10, A, Iy: I, Iz: I, J: 2e-5, rho, alpha: 12e-6 }), liaisons: [{ n: 0, u: {}, v: {}, w: {}, ty: {} }, { n: 1, u: {}, w: {} }], charges: [{ type: 'poids' }, { type: 'temperature', dT: 30 }] });
  pres(valeurSpatiale(s, 0, L / 2).wg, -5 * q * L ** 4 / (384 * E * I), 'flèche 5qL⁴/384EI'); pres(s.noeuds[1].v, 12e-6 * 30 * L, 'allongement α ΔT L');
  const t = calculerSpatiale({ g: 10, noeuds: N3([[0, 0, 0], [2, 0, 0]]), poutres: poutres([[1, 2]], { E, G: 8e10, A, Iy: I, Iz: I, J: 2e-5 }), liaisons: [rot(1)], charges: [{ type: 'force', n: 1, F: [0, 0, -100] }] });
  assert.ok(!t.ok && /peut bouger/.test(t.message), t.message);
});

test('S10 : flexion déviée d\'une console, contrainte à l\'encastrement (solution analytique)', () => {
  // console de 1 m suivant y, rectangle 2a × a (a = 100 mm, 2a suivant Y), force (P, 0, 3P) au bout, P = −10 000 N : σ = ±75 MPa
  const a = 0.1, s = { E: 2e11, G: 8e10, A: 2 * a * a, Iz: 2 * a ** 4 / 3, Iy: a ** 4 / 6, J: Jrect(2 * a, a), vY: a, vZ: a / 2 };
  const r = calc({ noeuds: N3([[0, 0, 0], [0, 1, 0]]), poutres: poutres([[1, 2]], s), liaisons: [enc(1)], charges: [{ type: 'force', n: 1, F: [-10000, 0, -30000] }] });
  const v = valeurSpatiale(r, 0, 0);
  pres(Math.abs(v.MfY), 10000, 'MfY = PL'); pres(Math.abs(v.MfZ), 30000, 'MfZ = 3PL');
  pres(v.sMax / 1e6, 75, 'σ traction'); pres(v.sMin / 1e6, -75, 'σ compression');
  pres(r.extremes[0].sigma.max / 1e6, 75, 'σ max sur la poutre'); assert.ok(r.extremes[0].sigma.xmax < 1e-6);
});

test('S11 : équerre en flexion-torsion, Bernoulli et Timoshenko (solution analytique)', () => {
  // carré c = 40 mm, J = 0,1405770 c⁴ (manuel), kY = 5/6 ; L = 0,5 m, H = 0,4 m, P = −3000 N au nœud 3
  const c = 0.04, E = 2e11, G = E / 2.6, base = { E, G, A: c * c, Iz: c ** 4 / 12, Iy: c ** 4 / 12, J: 0.1405770 * c ** 4 };
  pres(Jrect(c, c), 0.1405770 * c ** 4, 'J du carré par la série');
  const m = t => calc({ noeuds: N3([[0, 0, 0], [0.5, 0, 0], [0.5, 0.4, 0]]), poutres: poutres([[1, 2], [2, 3]], t ? { ...base, GAkY: G * c * c * 5 / 6, GAkZ: G * c * c * 5 / 6 } : base), liaisons: [enc(1)], charges: [{ type: 'force', n: 2, F: [0, 0, -3000] }] });
  const b = m(false), t = m(true);
  pres(b.noeuds[1].w * 1e3, -2.92969, 'w2 Bernoulli'); pres(b.noeuds[2].w * 1e3, -13.09931, 'w3 Bernoulli');
  pres(t.noeuds[1].w * 1e3, -2.94431, 'w2 Timoshenko'); pres(t.noeuds[2].w * 1e3, -13.12564, 'w3 Timoshenko');
  const v = valeurSpatiale(t, 0, 0);
  pres(Math.abs(v.Mt), 3000 * 0.4, 'Mt = P H'); pres(Math.abs(v.MfZ), 3000 * 0.5, 'Mf = P L');
});
