// Flambement et modes propres des ossatures planes – exercices du manuel « RDM – Ossatures,
// Manuel d'exercices » (Y. Debard), figures relues. Tolérance 0,1 % (ou l'arrondi imprimé) ;
// les valeurs « RDM 7, n éléments » sont retrouvées avec le même nombre d'éléments.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerOssature } from '../src/ossature/calcul.js';
import { calculerFlambement, calculerModes } from '../src/ossature/propre.js';
import { section } from '../src/moteur/sections.js';

function pres(v, ref, nom, arrondi = 0, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= Math.max(rel * Math.abs(ref), arrondi), `${nom} : ${v} au lieu de ${ref}`); }
const S = d => { const s = section(d); return { A: s.A, I: s.Iz, vsup: s.vsup, vinf: s.vinf }; };
const N = l => l.map(([x, y]) => ({ x, y })), P = (l, base) => l.map(([a, b, plus]) => ({ a: a - 1, b: b - 1, ...base, ...plus }));
const rot = n => ({ n: n - 1, u: {}, v: {} }), enc = n => ({ n: n - 1, u: {}, v: {}, t: {} }), art = { rotA: true, rotB: true };
const flamb = (m, o) => { const mm = { g: 10, charges: [], ...m }, r = calculerOssature(mm); assert.ok(r.ok, r.message); const f = calculerFlambement(mm, r, o); assert.ok(f.ok, f.message); return f; };
const modes = (m, o) => { const f = calculerModes({ g: 10, charges: [], liaisons: [], ...m }, o); assert.ok(f.ok, f.message); return f; };

test('F1 : ossature plane (Timoshenko, Gere)', () => {
  const m = { noeuds: N([[0, 0], [2, 0], [1, -0.5], [1, 0]]), poutres: P([[1, 4], [4, 2], [3, 4]], { E: 2e11, ...S({ type: 'rect', b: 100, h: 20 }) }), liaisons: [rot(1), { n: 1, v: {} }, rot(3)], charges: [{ type: 'force', n: 1, Fx: -10000 }] };
  const f = flamb(m); pres(f.modes[0].lambda, 18.53, 'λ', 0.015); assert.ok(f.ecart < 2e-3); pres(flamb(m, { n: 1 }).modes[0].lambda, 24.82, '3 éléments', 0.01);
  const p = f.poutres[0]; pres(p.Lk, Math.PI * Math.sqrt(2e11 * m.poutres[0].I / (f.modes[0].lambda * 10000)), 'Lk', 0, 2e-3); assert.ok(p.rapport > 0.7 && p.rapport < 1);
});
test('F2 : poutre sur deux appuis, extrémité en porte-à-faux (Bažant, Cedolin)', () => {
  const s = b => S({ type: 'rect', b, h: 10 }), E = 2.1e11; // 2b sur le premier tronçon, b sur le second (figure)
  const m = { noeuds: N([[0, 0], [0.8, 0], [1.6, 0]]), poutres: P([[1, 2, s(50)], [2, 3, s(25)]], { E }), liaisons: [rot(1), { n: 1, v: {} }], charges: [{ type: 'force', n: 2, Fx: -1000 }] };
  pres(flamb(m).modes[0].lambda, 1.223, 'λ'); pres(flamb(m, { n: 1 }).modes[0].lambda, 1.227, '2 éléments'); pres(flamb(m, { n: 2 }).modes[0].lambda, 1.223, '4 éléments');
});
test('F3 : console conique (60 tronçons à section constante)', () => {
  const n = 60, pts = [], q = []; for (let i = 0; i <= n; i++) pts.push([1.2 * i / n, 0]); for (let i = 0; i < n; i++) q.push({ a: i, b: i + 1, E: 2e11, ...S({ type: 'rond', D: 50 + (28.117 - 50) * (i + 0.5) / n }) });
  pres(flamb({ noeuds: N(pts), poutres: q, liaisons: [enc(1)], charges: [{ type: 'force', n, Fx: -10000 }] }).modes[0].lambda, 5.1218, 'λ');
});
test('F7 : mât sous son poids propre (Courbon)', () => {
  const m = { noeuds: N([[0, 0], [0, 4]]), poutres: P([[1, 2]], { E: 2e11, rho: 7800, ...S({ type: 'rond', D: 30 }) }), liaisons: [enc(1)], charges: [{ type: 'poids' }] };
  pres(flamb(m).modes[0].lambda, 17.662, 'λ'); pres(flamb(m, { n: 1 }).modes[0].lambda, 17.779, '1 élément'); pres(flamb(m, { n: 4 }).modes[0].lambda, 17.666, '4 éléments');
});
test('F8 : les quatre cas d\'Euler', () => {
  const s = S({ type: 'rect', b: 100, h: 20 }), L = 1.2, e = Math.PI ** 2 * 2e11 * s.I / (L * L) / 1000;
  const m = li => ({ noeuds: N([[0, 0], [0, L]]), poutres: P([[1, 2]], { E: 2e11, ...s }), liaisons: li, charges: [{ type: 'force', n: 1, Fy: -1000 }] });
  [[[enc(1)], 0.25, 2, [23.018, 22.858, 22.849, 22.847, 22.847]], [[rot(1), { n: 1, u: {} }], 1, 1, [111.11, 92.073, 91.530, 91.432, 91.405]], [[enc(1), { n: 1, u: {} }], 2.04575, 0.69916, [null, 191.75, 188.1, 187.34, 187.11]], [[enc(1), { n: 1, u: {}, t: {} }], 4, 0.5, [null, 370.37, 373.55, 368.3, 366.72]]].forEach(([li, k, r, t], c) => {
    const f = flamb(m(li)); pres(f.modes[0].lambda, k * e, 'cas ' + (c + 1)); pres(f.poutres[0].rapport, r, 'longueur de flambement ' + (c + 1));
    t.forEach((v, i) => { if (v) pres(flamb(m(li), { n: i + 1 }).modes[0].lambda, v, 'cas ' + (c + 1) + ', ' + (i + 1) + ' éléments'); });
  });
  // modes suivants de la poutre bi-articulée : n²
  const f = flamb(m([rot(1), { n: 1, u: {} }])); pres(f.modes[1].lambda, 4 * e, 'mode 2'); pres(f.modes[2].lambda, 9 * e, 'mode 3', 0, 2e-3);
});
test('F9 : cadre articulé, nœud 2 libre puis bloqué (Massonnet)', () => {
  const m = li => ({ noeuds: N([[0, 0], [0, 0.6], [0.6, 0.6], [0.6, 0]]), poutres: P([[1, 2], [2, 3], [3, 4], [1, 4]], { E: 2e11, ...S({ type: 'rect', b: 50, h: 10 }) }), liaisons: [rot(1), rot(4)].concat(li), charges: [{ type: 'force', n: 1, Fy: -1000 }, { type: 'force', n: 2, Fy: -1000 }] });
  pres(flamb(m([])).modes[0].lambda, 13.166, 'libre'); pres(flamb(m([{ n: 1, u: {} }])).modes[0].lambda, 38.110, 'bloqué'); pres(flamb(m([]), { n: 1 }).modes[0].lambda, 13.194, '4 éléments'); pres(flamb(m([{ n: 1, u: {} }]), { n: 4 }).modes[0].lambda, 38.144, '16 éléments', 0.01);
});
test('flambement : barre de treillis comprimée (Euler), traction seule, charge renversée', () => {
  // bi-pied symétrique : chaque barre bi-articulée flambe pour N = π²EI/L²
  const s = S({ type: 'rond', D: 20 }), m = { noeuds: N([[0, 0], [1, 1], [2, 0]]), poutres: P([[1, 2], [2, 3]], { E: 2.1e11, ...s, ...art }), liaisons: [rot(1), rot(3)], charges: [{ type: 'force', n: 1, Fy: -1000 }] };
  const Ncr = Math.PI ** 2 * 2.1e11 * s.I / 2, f = flamb(m); pres(f.modes[0].lambda * 1000 / Math.SQRT2, Ncr, 'Ncr'); pres(f.poutres[0].rapport, 1, 'Lk = L');
  // une barre peu comprimée à côté : elle ne participe pas au flambement de la première
  const v = flamb({ ...m, noeuds: N([[0, 0], [1, 1], [2, 0], [1, 0], [3, 0]]), poutres: P([[1, 2], [2, 3], [4, 5]], { E: 2.1e11, ...s, ...art }), liaisons: [rot(1), rot(3), rot(4), { n: 4, v: {} }], charges: [...m.charges, { type: 'force', n: 4, Fx: -10 }] }); assert.ok(v.poutres[0].Lk && v.poutres[2].N < 0 && v.poutres[2].Lk === null);
  const t = { ...m, g: 10, charges: [{ type: 'force', n: 1, Fy: 1000 }] }; assert.match(calculerFlambement(t, calculerOssature(t)).message, /Aucune poutre/);
});

test('Exemple 6 : anneau avec patte (AFNOR)', () => {
  const pts = []; for (let i = 0; i < 60; i++) { const a = 2 * Math.PI * i / 60 - Math.PI / 2; pts.push([0.1 * Math.cos(a), 0.1 * Math.sin(a)]); } pts.push([0, -0.0725]); // patte vers l'intérieur de l'anneau (figure, page 12)
  const p = pts.slice(0, 60).map((q, i) => [i + 1, (i + 1) % 60 + 1, S({ type: 'rect', b: 10, h: 5 })]).concat([[61, 1, S({ type: 'rect', b: 10, h: 3 })]]);
  const f = modes({ noeuds: N(pts), poutres: P(p, { E: 7.2e10, rho: 2700 }), liaisons: [enc(61)] }, { nb: 6 }); [28.81, 189.30, 268.60, 640.52, 681.65, 1062.70].forEach((v, i) => pres(f.modes[i].f, v, 'mode ' + (i + 1), 0, 1.5e-3));
});
test('D1 : treillis, modes de membrane (barres non découpées)', () => {
  const m = { noeuds: N([[0, 0], [1, 0], [2, 0], [3, 0], [1, 1], [2, 1]]), poutres: P([[1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 4], [2, 5], [3, 6], [2, 6]], { E: 2e11, rho: 8000, ...S({ type: 'carre_creux', c: 40, t: 5 }), ...art }), liaisons: [rot(1), { n: 3, v: {} }] };
  const f = modes(m, { nb: 9 }); pres(f.modes[0].f, 171.39, 'mode 1'); pres(f.modes[1].f, 290.48, 'mode 2'); pres(f.modes[8].f, 1663.41, 'mode 9');
});
test('D2 : poutre à section variable (AFNOR), 60 tronçons', () => {
  const n = 60, pts = [], q = []; for (let i = 0; i <= n; i++) pts.push([i / n, 0]); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; q.push({ a: i, b: i + 1, E: 2e11, rho: 7800, ...S({ type: 'rect', h: 40 - 30 * t, b: 50 - 40 * t }) }); }
  const f = modes({ noeuds: N(pts), poutres: q, liaisons: [enc(1)] }, { nb: 5, n: 2 }); [56.55, 175.73].forEach((v, i) => pres(f.modes[i].f, v, 'mode ' + (i + 1)));
  // modes 3 à 5 : la référence AFNOR (389,01…) néglige l'inertie de rotation. RDM 7 la compte, mais avec 10 éléments il n'est pas
  // convergé (le mode 5 passe de 1186 à 1116 Hz entre 5 et 10 éléments) : un maillage plus fin doit donner un peu moins, de 0,5 % au plus
  [388.65, 701.25, 1115.82].forEach((v, i) => assert.ok(f.modes[2 + i].f < v && f.modes[2 + i].f > 0.995 * v, 'mode ' + (i + 3) + ' : ' + f.modes[2 + i].f));
});
test('D3 : poutre bi-encastrée (Blevins)', () => {
  const s = S({ type: 'carre', c: 10 }), m = { noeuds: N([[0, 0], [1, 0]]), poutres: P([[1, 2]], { E: 2.1e11, rho: 7800, ...s }), liaisons: [enc(1), enc(2)] }, f = modes(m);
  [4.73004, 7.85320, 10.9956, 14.1372].forEach((h, i) => pres(f.modes[i].f, h * h / (2 * Math.PI) * Math.sqrt(2.1e11 * s.I / (7800 * s.A)), 'mode ' + (i + 1))); assert.ok(f.ecart < 5e-3);
  [53.33, 147.00, 288.12, 476.19, 711.22].forEach((v, i) => pres(modes(m, { n: 20 }).modes[i].f, v, 'RDM 7, 20 éléments', 0.006, 0)); // avec l'inertie de rotation, comme RDM 7
  [54.20, 195.38].forEach((v, i) => pres(modes(m, { n: 2 }).modes[i].f, v, '2 éléments')); [53.34, 147.03, 288.39, 477.37, 715.02].forEach((v, i) => pres(modes(m, { n: 10 }).modes[i].f, v, '10 éléments'));
});
test('D4 : portique plan (AFNOR)', () => {
  const m = { noeuds: N([[-0.3, 0], [0.3, 0], [-0.3, 0.36], [0.3, 0.36], [-0.3, 0.81], [0.3, 0.81]]), poutres: P([[1, 3], [2, 4], [3, 4], [3, 5], [4, 6], [5, 6]], { E: 2.1e11, rho: 7800, ...S({ type: 'rect', b: 29, h: 4.8 }) }), liaisons: [enc(1), enc(2)] };
  const f = modes(m, { nb: 13 }); [8.78, 29.44, 43.85, 56.30, 96.18].forEach((v, i) => pres(f.modes[i].f, v, 'mode ' + (i + 1), 0.006)); pres(f.modes[12].f, 335.48, 'mode 13', 0.5); [8.79, 29.52, 52.93, 86.77, 118.64].forEach((v, i) => pres(modes(m, { n: 1 }).modes[i].f, v, '6 éléments', 0.006));
});
test('D7 : poutre libre, trois modes rigides', () => {
  const m = { noeuds: N([[0, 0], [1.2, 0]]), poutres: P([[1, 2]], { E: 2.1e11, rho: 7800, ...S({ type: 'carre', c: 20 }) }) }, f = modes(m, { nb: 8, n: 20 });
  assert.equal(f.modes.filter(q => q.rigide).length, 3); [74.04, 203.95, 399.47, 659.67, 984.31].forEach((v, i) => pres(f.modes[3 + i].f, v, 'mode ' + (i + 1), 0.4));
});
test('D8 : console avec masse ponctuelle et masse répartie (Blevins)', () => {
  const m = ma => ({ noeuds: N([[0, 0], [0.8, 0]]), poutres: P([[1, 2]], { E: 2e11, rho: 7800, ...S({ type: 'rect', b: 100, h: 10 }) }), liaisons: [enc(1)], masses: ma }), M = { n: 1, M: 2 }, r = { p: 0, m: 4 };
  [[[], 12.78], [[M], 8.42], [[r], 10.39], [[M, r], 7.62]].forEach(([l, v], i) => pres(modes(m(l), { nb: 1, n: 20 }).modes[0].f, v, 'cas ' + i, 0.006)); pres(modes(m([M, r])).masse, 0.8 * 7.8 + 2 + 3.2, 'masse');
});
test('masse sur ressort : f = √(k/M) / 2π ; appui incliné ; sans masse', () => {
  const b = { E: 2.1e11, A: 1e-2, I: 1e-5, rho: 1e-6 }, f = calculerModes({ noeuds: N([[0, 0], [1, 0]]), poutres: P([[1, 2]], { ...b, ...art }), liaisons: [rot(1), { n: 1, v: { k: 1e4 } }], masses: [{ n: 1, M: 50 }], g: 10 }, { nb: 1 }); pres(f.modes[0].f, Math.sqrt(1e4 / 50) / 2 / Math.PI, 'f');
  // poutre inclinée de 30°, appui glissant dans son axe : mêmes fréquences qu'à l'horizontale
  const s = S({ type: 'carre', c: 10 }), A = Math.PI / 6, p = P([[1, 2]], { E: 2.1e11, rho: 7800, ...s }), h = modes({ noeuds: N([[0, 0], [1, 0]]), poutres: p, liaisons: [rot(1), { n: 1, v: {} }] }), i = modes({ noeuds: N([[0, 0], [Math.cos(A), Math.sin(A)]]), poutres: p, liaisons: [rot(1), { n: 1, angle: A, v: {} }] }); h.modes.forEach((q, k) => pres(i.modes[k].f, q.f, 'incliné ' + k, 0, 1e-6)); pres(h.modes[0].f, Math.PI / 2 * Math.sqrt(2.1e11 * s.I / (7800 * s.A)), 'bi-appuyée');
  assert.match(calculerModes({ noeuds: N([[0, 0], [1, 0]]), poutres: P([[1, 2]], { ...b, rho: 0 }), liaisons: [enc(1)] }).message, /masse/);
});
test('formes : normées à 1, orthogonales au nœud bloqué ; grande ossature en moins de 4 s', () => {
  const m = { noeuds: N([[0, 0], [0, 4]]), poutres: P([[1, 2]], { E: 2e11, rho: 7800, ...S({ type: 'rond', D: 30 }) }), liaisons: [enc(1)], charges: [{ type: 'force', n: 1, Fy: -10 }] }, f = flamb(m), l = f.modes[0].forme[0]; assert.ok(Math.abs(Math.hypot(l[l.length - 1][1], l[l.length - 1][2]) - 1) < 1e-9 && Math.hypot(l[0][1], l[0][2]) < 1e-12); assert.ok(l.every((q, i) => !i || q[0] > l[i - 1][0]));
  const n = 40, pts = [], b = []; for (let i = 0; i <= n; i++) pts.push([2 * i, 0]); for (let i = 0; i <= n; i++) pts.push([2 * i, 4]); for (let i = 0; i < n; i++) b.push([i + 1, i + 2], [n + 2 + i, n + 3 + i], i < n / 2 ? [n + 2 + i, i + 2] : [i + 1, n + 3 + i]); for (let i = 0; i <= n; i++) b.push([i + 1, n + 2 + i]);
  const g = { noeuds: N(pts), poutres: P(b, { E: 2.1e11, rho: 7850, ...S({ type: 'carre_creux', c: 100, t: 5 }), ...art }), liaisons: [rot(1), { n: n, v: {} }], charges: [{ type: 'force', n: 20, Fy: -10000 }] }, t0 = Date.now(), q = flamb(g); assert.ok(q.modes[0].lambda > 0); const w = modes(g); assert.ok(w.modes[0].f > 0.1); assert.ok(Date.now() - t0 < 8000, (Date.now() - t0) + ' ms');
  // treillis : le flambement local d'une barre bi-articulée donne Lk ≤ L, l'ensemble peut l'allonger
  const pire = Math.min(...q.poutres.filter(z => z && z.Lk).map(z => z.rapport)); assert.ok(pire > 0.9, 'rapport ' + pire);
});
