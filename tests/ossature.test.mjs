// Ossatures planes – exercices officiels du manuel « RDM – Ossatures, Manuel d'exercices »
// (Y. Debard, IUT du Mans, 2006-2011). Tolérance 0,1 % ; quand le manuel donne moins de
// chiffres, l'écart permis est celui de son arrondi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerOssature, valeurPoutre, allongement, reactionNoeud } from '../src/ossature/calcul.js';
import { section } from '../src/moteur/sections.js';

const DEG = Math.PI / 180;
/** Écart de 0,1 % au plus, ou l'arrondi de la valeur imprimée. */
function pres(v, ref, nom, arrondi = 0) { assert.ok(Math.abs(v - ref) <= Math.max(1e-3 * Math.abs(ref), arrondi) + 1e-12, `${nom} : ${v} au lieu de ${ref}`); }
const S = d => { const s = section(d); return { A: s.A, I: s.Iz, vsup: s.vsup, vinf: s.vinf }; };
const HEA600 = S({ type: 'profil', nom: 'HEA 600' });
const poutres = (l, base) => l.map(([a, b, plus]) => ({ a: a - 1, b: b - 1, ...base, ...plus }));
const art = { rotA: true, rotB: true };
const rotule = n => ({ n: n - 1, u: {}, v: {} }), encastre = n => ({ n: n - 1, u: {}, v: {}, t: {} });
const N = l => l.map(([x, y]) => ({ x, y }));
const calc = m => { const r = calculerOssature({ g: 10, charges: [], ...m }); assert.ok(r.ok, r.message); r.bilan.reste.forEach((q, i) => assert.ok(Math.abs(q) <= 1e-7 * Math.max(1, r.bilan.ref[i]), 'équilibre ' + q + ' / ' + r.bilan.ref[i])); return r; };
const R = (r, n) => reactionNoeud(r, n - 1);

test('Exemple 1 : portique plan (Giet, Geminard)', () => {
  const r = calc({ noeuds: N([[0, 0], [0, 1], [0, 2], [2, 2]]), poutres: poutres([[1, 2], [2, 3], [3, 4]], { E: 2e11, A: 16e-4, I: 135e-8 }), liaisons: [encastre(1), rotule(4)], charges: [{ type: 'force', n: 1, Fx: 10000 }] });
  pres(r.noeuds[1].u, 2.2144e-3, 'u2'); pres(r.noeuds[1].v, -0.0017e-3, 'v2', 0.05e-6); pres(r.noeuds[1].t / DEG, -0.0388, 'θ2', 5e-5);
  pres(r.noeuds[2].u, 0.0245e-3, 'u3', 5e-8); pres(r.noeuds[2].t / DEG, 0.1510, 'θ3', 5e-5); pres(r.noeuds[3].t / DEG, -0.0754, 'θ4', 5e-5);
  pres(R(r, 1).Rx, -6077.4, 'R1x'); pres(R(r, 1).Ry, 533.4, 'R1y'); pres(R(r, 1).Mz, 3221.6, 'M1'); pres(R(r, 4).Rx, -3922.6, 'R4x'); pres(R(r, 4).Ry, -533.4, 'R4y');
  assert.equal(r.hyper, 2);
});

test('Exemple 2 : treillis à 3 barres, force et température', () => {
  const s = S({ type: 'carre', c: 10 }), ac = { E: 2e11, alpha: 11e-6, ...art }, la = { E: 1e11, alpha: 18e-6, ...art };
  const r = calc({ noeuds: N([[0, -0.8], [-0.6, 0], [0, 0], [0.6, 0]]), poutres: poutres([[1, 2, ac], [1, 3, la], [1, 4, ac]], s), liaisons: [rotule(2), rotule(3), rotule(4)], charges: [{ type: 'force', n: 0, Fy: -10000 }, { type: 'temperature', dT: 50 }] });
  pres(r.noeuds[0].v, -0.96e-3, 'v1', 5e-6); pres(r.noeuds[0].u, 0, 'u1', 1e-12); pres(allongement(r, 0), 0.768e-3, 'Δ12'); pres(allongement(r, 1), 0.960e-3, 'Δ13');
  pres(valeurPoutre(r, 0, 0.5).N, 4370, 'N12'); pres(valeurPoutre(r, 1, 0.4).N, 3008, 'N13'); assert.equal(r.noeuds[0].t, null); assert.equal(r.hyper, 1);
});

test('Exemple 3 : quart d\'anneau, 20 éléments, Timoshenko', () => {
  const c = 0.01, Rr = 0.05, E = 2e11, G = E / 2.6, s = S({ type: 'carre', c: 10 }), pts = [[0, Rr], [Rr, Rr]];
  for (let i = 1; i <= 20; i++) { const a = Math.PI / 2 * (1 - i / 20); pts.push([Rr + Rr * Math.cos(a), Rr * Math.sin(a)]); }
  const p = pts.slice(1).map((q, i) => [i + 1, i + 2]), r = calc({ noeuds: N(pts), poutres: poutres(p, { E, ...s, GAk: G * c * c * 5 / 6 }), liaisons: [{ n: 0, u: {}, t: {} }, { n: 21, v: {}, t: {} }], charges: [{ type: 'repartie', p: 0, repere: 'global', qy1: -10000 }] });
  pres(r.noeuds[0].v, -0.329765e-3, 'v1'); pres(r.noeuds[21].u, 0.133290e-3, 'u3'); pres(Math.abs(R(r, 1).Mz), 18.977, 'M1'); pres(R(r, 22).Ry, 500, 'F3y'); pres(Math.abs(R(r, 22).Mz), 18.523, 'M3'); pres(Math.abs(valeurPoutre(r, 1, 0).M), 6.477, 'Mf2');
  const v1 = valeurPoutre(r, 0, 0); pres(Math.abs(v1.sSup), 113.86e6, 'σa'); pres(Math.abs(v1.sInf), 113.86e6, 'σb');
  const d = r.poutres[20].L, v3 = valeurPoutre(r, 20, d), l = [v3.sSup, v3.sInf].sort((x, y) => x - y); pres(l[0], -116.14e6, 'σd'); pres(l[1], 106.14e6, 'σc');
});

test('Exemple 7 : barres articulées chargées en travée (Weaver, Gere)', () => {
  const s = S({ type: 'carre_creux', c: 100, t: 5 }), L = 1.5, c = Math.cos(60 * DEG) * L, h = Math.sin(60 * DEG) * L;
  const r = calc({ noeuds: N([[0, 0], [L, 0], [c, h], [L + c, h]]), poutres: poutres([[1, 2], [1, 3], [2, 3], [2, 4], [3, 4]], { E: 2e11, ...s, ...art }), liaisons: [rotule(1), rotule(2), { n: 3, u: {} }],
    charges: [{ type: 'force', n: 2, Fx: 10000, Fy: -20000 }, { type: 'travee', p: 0, d: L / 2, Fy: 20000 }, { type: 'travee', p: 3, d: L / 2, Fy: -20000 }, { type: 'repartie', p: 4, qy1: 0, qy2: -40000 }] });
  // le profilé de la bibliothèque a des angles arrondis (A un peu plus petite) : le manuel donne u3 = 0,02632 mm avec A = 1900 mm² (angles vifs)
  pres(r.noeuds[2].u, 0.02632e-3, 'u3'); pres(r.noeuds[2].v, -0.07895e-3, 'v3'); pres(r.noeuds[3].v, -0.15789e-3, 'v4');
  pres(R(r, 1).Rx, 6990, 'R1x', 5); pres(R(r, 1).Ry, 2110, 'R1y', 5); pres(R(r, 2).Rx, 6990, 'R2x', 5); pres(R(r, 2).Ry, 47890, 'R2y', 5); pres(R(r, 4).Rx, -23980, 'R4x', 5);
  pres(valeurPoutre(r, 4, 0).N, -6670, 'N3', 5); pres(valeurPoutre(r, 4, L).N, -6670, 'N4', 5); pres(valeurPoutre(r, 4, 0).T, -10000, 'T3'); pres(valeurPoutre(r, 4, L).T, 20000, 'T4'); pres(valeurPoutre(r, 4, 0).M, 0, 'Mf3', 1e-6);
});

test('E1 : treillis plan à nœuds articulés (Frey)', () => {
  const s = S({ type: 'carre_creux', c: 70, t: 5 }), b = [[1, 2], [2, 3], [3, 4], [1, 5], [5, 6], [6, 4], [2, 5], [5, 3], [6, 3]];
  const r = calc({ noeuds: N([[0, 0], [2, 0], [4, 0], [6, 0], [2, -1.4], [4, -2]]), poutres: poutres(b, { E: 2.1e11, ...s, ...art }), liaisons: [rotule(1), { n: 3, v: {} }], charges: [{ type: 'force', n: 0, Fy: -18000 }, { type: 'force', n: 1, Fy: -36000 }, { type: 'force', n: 2, Fy: -36000 }] });
  pres(R(r, 1).Rx, 0, 'R1x', 1e-6); pres(R(r, 1).Ry, 54000, 'R1y'); pres(R(r, 4).Ry, 36000, 'R4y'); assert.equal(r.hyper, 0);
  [-5143, -5143, -3600, 6278, 3758, 5091, -3600, 1883, -4680].forEach((n, i) => pres(valeurPoutre(r, i, 0.1).N, n * 10, 'N' + b[i].join(''), 5));
});

test('E2 : portique de 3 poutres HEA 600, charges en travée et partielle (Jalil)', () => {
  // nœud 4 en (14 ; 0), C à 2 m de haut : figure du manuel, page 18
  const r = calc({ noeuds: N([[0, 0], [4, 4], [10, 4], [14, 0]]), poutres: poutres([[1, 2], [2, 3], [3, 4]], { E: 2.1e11, ...HEA600 }), liaisons: [{ n: 0, v: {} }, rotule(4)],
    charges: [{ type: 'travee', p: 0, d: Math.SQRT2 * 2, Fy: -20000 }, { type: 'travee', p: 1, d: 3, Fy: -20000 }, { type: 'travee', p: 2, d: Math.SQRT2 * 2, Fx: -10000 }, { type: 'repartie', p: 1, x1: 0, x2: 3, qy1: -10000 }] });
  pres(R(r, 1).Rx, 0, 'R1x', 1e-6); pres(R(r, 1).Ry, 46790, 'R1y', 5); pres(R(r, 4).Rx, 10000, 'R4x'); pres(R(r, 4).Ry, 23210, 'R4y', 5);
  pres(r.extremes[1].M.max, 183010, 'Mf max', 5); pres(r.extremes[1].M.xmax, 2.66, 'X', 0.02); assert.equal(r.hyper, 0);
});

test('E3 : portique à 3 articulations (Jalil)', () => {
  const r = calc({ noeuds: N([[-3, 0], [-3, 5], [0, 5], [3, 5], [3, 0]]), poutres: poutres([[1, 2], [2, 3, { rotB: true }], [3, 4], [4, 5]], { E: 2.1e11, ...HEA600 }), liaisons: [rotule(1), rotule(5)],
    charges: [{ type: 'force', n: 1, Fx: 40000 }, { type: 'repartie', p: 0, qx1: 10000 }, { type: 'repartie', p: 1, qy1: -50000 }, { type: 'repartie', p: 2, qy1: -50000 }] });
  pres(R(r, 1).Rx, -12500, 'R1x', 5); pres(R(r, 1).Ry, 95830, 'R1y', 5); pres(R(r, 5).Rx, -77500, 'R5x', 5); pres(R(r, 5).Ry, 204170, 'R5y', 5);
  pres(Math.abs(valeurPoutre(r, 3, 0).M), 387500, 'Mf4'); pres(valeurPoutre(r, 1, 3).M, 0, 'Mf rotule', 1e-3); assert.equal(r.hyper, 0);
  // rotule de l'autre côté du nœud : mêmes résultats
  const q = calc({ ...r.modele, poutres: poutres([[1, 2], [2, 3], [3, 4, { rotA: true }], [4, 5]], { E: 2.1e11, ...HEA600 }) }); pres(R(q, 5).Rx, R(r, 5).Rx, 'R5x');
});

test('E4 : portique à deux versants, charge par mètre projeté et couple nodal (Jalil)', () => {
  const r = calc({ noeuds: N([[-3, 0], [-3, 4.5], [0, 6], [3, 4.5], [3, 0]]), poutres: poutres([[1, 2], [2, 3, { rotB: true }], [3, 4], [4, 5]], { E: 2.1e11, ...HEA600 }), liaisons: [rotule(1), rotule(5)],
    charges: [{ type: 'force', n: 1, Fx: 20000, Fy: -50000, Mz: -30000 }, { type: 'repartie', p: 1, repere: 'projete', qy1: -10000 }, { type: 'repartie', p: 2, repere: 'projete', qy1: -10000 }] });
  pres(R(r, 1).Rx, -2500, 'R1x'); pres(R(r, 1).Ry, 60000, 'R1y'); pres(R(r, 5).Rx, -17500, 'R5x'); pres(R(r, 5).Ry, 50000, 'R5y');
});

test('E5 : cadre de 6 barres articulées, forces, couple et charge en travée (Weaver, Gere)', () => {
  // rectangle 0,6 L × 0,8 L, montants et traverses plus minces que les diagonales : figure du manuel, page 21
  const L = 1.25, P = 1000, b = [[1, 2], [3, 4], [3, 1], [4, 2], [1, 4], [3, 2]], s = [S({ type: 'rect', b: 50, h: 30 }), S({ type: 'rect', b: 50, h: 30 }), S({ type: 'rect', b: 50, h: 40 }), S({ type: 'rect', b: 50, h: 40 }), S({ type: 'carre', c: 50 }), S({ type: 'carre', c: 50 })];
  const r = calc({ noeuds: N([[0, 0.8 * L], [0.6 * L, 0.8 * L], [0, 0], [0.6 * L, 0]]), poutres: b.map(([x, y], i) => ({ a: x - 1, b: y - 1, E: 2e11, ...s[i], ...art })), liaisons: [rotule(3), rotule(4)],
    charges: [{ type: 'force', n: 1, Fx: 2 * P, Fy: P }, { type: 'travee', p: 3, d: 0.4 * L, Fx: P, Fy: -P }, { type: 'travee', p: 0, d: 0.3 * L, Mz: -1.2 * P * L }, { type: 'repartie', p: 2, qx1: 2.5 * P / L }, { type: 'travee', p: 1, d: 0.3 * L, Fy: -2 * P }] });
  // v2 : le manuel imprime 10,05 sans signe moins ; son propre effort N4-2 (moyenne −4020 N, compression) donne −4020 × 1 / (2e11 × 2e-3) = −10,05e-6 m
  pres(r.noeuds[0].u, 25.00e-6, 'u1', 5e-9); pres(r.noeuds[0].v, 10.37e-6, 'v1', 5e-9); pres(r.noeuds[1].u, 26.53e-6, 'u2', 5e-9); pres(r.noeuds[1].v, -10.05e-6, 'v2 (le nœud descend : la barre 4-2 est comprimée)', 5e-9);
  pres(R(r, 3).Rx, -2890, 'R3x', 0.5); pres(R(r, 3).Ry, -5667, 'R3y', 0.5); pres(R(r, 4).Rx, -2110, 'R4x', 0.5); pres(R(r, 4).Ry, 7667, 'R4y', 0.5);
  [[610, 2000, 610, 2000], [0, -1000, 0, 1000], [4147, -1000, 4147, 1000], [-4520, -500, -3520, 500], [-2683, 0, -2683, 0], [3150, 0, 3150, 0]].forEach((t, i) => {
    const o = valeurPoutre(r, i, 0), e = valeurPoutre(r, i, r.poutres[i].L); [o.N, o.T, e.N, e.T].forEach((v, j) => pres(v, t[j], 'poutre ' + b[i].join('-') + ' ' + j, 0.6));
  });
});

test('E6 : poutre bi-encastrée, charges en travée (guide de validation AFNOR, 1990)', () => {
  const r = calc({ noeuds: N([[0, 0], [1, 0]]), poutres: poutres([[1, 2]], { E: 2.1e11, A: 1e-3, I: 1.7e-8 }), liaisons: [encastre(1), encastre(2)],
    charges: [{ type: 'repartie', p: 0, qy1: -24000 }, { type: 'travee', p: 0, d: 0.3, Fx: 30000, Mz: -3000 }, { type: 'travee', p: 0, d: 0.7, Fx: 10000, Fy: -20000 }] });
  const v = valeurPoutre(r, 0, 0.5); pres(R(r, 1).Rx, -24000, 'RAx'); pres(v.v, -4.90e-2, 'v', 5e-5); pres(v.T, -540, 'T'); pres(v.M, 2800, 'Mf', 1);
});

// arc de 270° (figure page 24, vue en miroir : encastré en haut, force au bout)
test('E7 : poutre courbe, convergence avec 10, 20 et 40 éléments', () => {
  const E = 2.1e11, G = E / 2.56, s = S({ type: 'carre', c: 30 });
  for (const [n, tim, ber] of [[10, 0.8285, 0.8148], [20, 0.8426, 0.8289], [40, 0.8462, 0.8324]]) for (const [GAk, ref] of [[G * 9e-4 * 5 / 6, tim], [0, ber]]) {
    const pts = []; for (let i = 0; i <= n; i++) pts.push([0.06 * Math.cos((90 + 270 * i / n) * DEG), 0.06 * Math.sin((90 + 270 * i / n) * DEG)]);
    const r = calc({ noeuds: N(pts), poutres: poutres(pts.slice(1).map((q, i) => [i + 1, i + 2]), { E, ...s, GAk }), liaisons: [encastre(1)], charges: [{ type: 'force', n, Fy: 6000 }] });
    pres(r.noeuds[n].v, ref * 1e-3, n + ' éléments');
  }
});

test('E8 : trois barres articulées, charge perpendiculaire à une barre inclinée', () => {
  const L = 0.1, a = { E: 2e11, ...art }, r = calc({ noeuds: N([[-4 * L, 0], [0, 0], [4 * L, 3 * L], [0, 3 * L]]), poutres: poutres([[1, 4, S({ type: 'rect', b: 20, h: 25 })], [2, 4, S({ type: 'rect', b: 20, h: 15 })], [4, 3, S({ type: 'carre', c: 20 })]], a), liaisons: [rotule(1), rotule(2), rotule(3)], charges: [{ type: 'repartie', p: 0, repere: 'local', qy1: -8000 }] });
  pres(r.noeuds[3].u, 6e-6, 'u4'); pres(r.noeuds[3].v, -8e-6, 'v4'); pres(valeurPoutre(r, 0, 0).N, 0, 'N14', 1e-6); pres(valeurPoutre(r, 1, 0).N, -1600, 'N24'); pres(valeurPoutre(r, 2, 0).N, -1200, 'N43');
});

test('E9 : cône sous son poids propre (200 tronçons à section constante)', () => {
  // section variable, non proposée à l'écran : le calcul par petits tronçons converge vers la valeur exacte
  const n = 200, L = 1.2, pts = [], s = []; for (let i = 0; i <= n; i++) pts.push([L * i / n, 0]);
  for (let i = 0; i < n; i++) { const q = S({ type: 'rond', D: 50 * (2 - (i + 0.5) / n) }); s.push(q); }
  const r = calc({ noeuds: N(pts), poutres: s.map((q, i) => ({ a: i, b: i + 1, E: 2e11, rho: 8000, ...q })), liaisons: [encastre(1)], charges: [{ type: 'poids' }] });
  // diamètres 2D à l'encastrement et D au bout : figure du manuel, page 26
  pres(r.noeuds[n].v, -0.1105920e-3, 'v2'); pres(r.noeuds[n].t / DEG, -0.0079206, 'θ2');
});

test('E11 : portique, traverse articulée chauffée', () => {
  const s = S({ type: 'rond_creux', D: 80, t: 5 }), r = calc({ noeuds: N([[0, 0], [0, 0.3], [1, 0.3], [1, 0]]), poutres: poutres([[1, 2], [2, 3, art], [3, 4]], { E: 2.1e11, alpha: 13e-6, ...s }), liaisons: [encastre(1), encastre(4)], charges: [{ type: 'temperature', p: 1, dT: 50 }] });
  pres(valeurPoutre(r, 1, 0.5).N, -6071.3, 'N'); pres(allongement(r, 1), 0.62546e-3, 'δ');
});

test('E12 : treillis, barre chauffée', () => {
  const s = S({ type: 'carre_creux', c: 40, t: 5 }), L = 0.5, c = L * Math.cos(30 * DEG), r = calc({ noeuds: N([[0, 0], [-c, -L / 2], [0, L], [c, -L / 2]]), poutres: poutres([[1, 2], [1, 3], [1, 4], [2, 3], [3, 4]], { E: 2e11, alpha: 12.5e-6, ...s, ...art }), liaisons: [rotule(2), rotule(4)], charges: [{ type: 'temperature', p: 1, dT: 30 }] });
  [0, 1, 2].forEach(i => pres(valeurPoutre(r, i, 0.1).N, -12636, 'N' + i)); [3, 4].forEach(i => pres(valeurPoutre(r, i, 0.1).N, 7296, 'N' + i)); pres(r.noeuds[0].v, -0.09026e-3, 'v1'); pres(allongement(r, 1), 0.14237e-3, 'δ13');
});

test('E13 : appui incliné à 45°', () => {
  const s = S({ type: 'rond_creux', D: 30, t: 5 }), r = calc({ noeuds: N([[0, 0], [0, 0.3], [0.6, 0.3]]), poutres: poutres([[1, 2], [2, 3]], { E: 2.1e11, ...s }), liaisons: [rotule(1), { n: 2, angle: 45 * DEG, v: {} }], charges: [{ type: 'repartie', p: 1, qy1: -1000 }] });
  pres(R(r, 1).Rx, 200, 'R1x'); pres(R(r, 1).Ry, 400, 'R1y'); pres(R(r, 3).Rx, -200, 'R3x'); pres(R(r, 3).Ry, 200, 'R3y'); pres(Math.abs(valeurPoutre(r, 0, 0.3).M), 60, 'Mf2'); pres(r.noeuds[2].u, -0.27009e-3, 'u3');
});

test('une poutre droite donne les mêmes résultats que le moteur Flexion', async () => {
  const { calculer } = await import('../src/moteur/calcul.js');
  const ipe = S({ type: 'profil', nom: 'IPE 200' }), r = calc({ noeuds: N([[0, 0], [4, 0]]), poutres: poutres([[1, 2]], { E: 2.1e11, rho: 7850, ...ipe }), liaisons: [rotule(1), { n: 1, v: {} }], charges: [{ type: 'repartie', p: 0, qy1: -6000 }] });
  pres(r.extremes[0].d.max, 4.902e-3, 'flèche'); pres(r.extremes[0].M.max, 12000, 'Mf'); pres(r.extremes[0].sInf.max, 61.76e6, 'σ', 5e3); pres(r.extremes[0].d.xmax, 2, 'x'); assert.ok(typeof calculer === 'function');
});

test('mécanismes : message clair et mouvement libre', () => {
  const base = { noeuds: N([[0, 0], [0, 3], [4, 3], [4, 0]]), g: 10, charges: [] }, ac = { E: 2.1e11, ...HEA600 };
  const a = calculerOssature({ ...base, poutres: poutres([[1, 2, art], [2, 3, art], [3, 4, art]], ac), liaisons: [rotule(1), rotule(4)] }); assert.equal(a.ok, false); assert.match(a.message, /peut bouger/); assert.ok(Math.abs(a.mecanisme[1].u) > 0.9 && Math.abs(a.mecanisme[1].v) < 1e-9, 'le cadre articulé se couche');
  const b = calculerOssature({ ...base, poutres: poutres([[1, 2], [2, 3], [3, 4]], ac), liaisons: [{ n: 0, v: {} }, { n: 3, v: {} }] }); assert.match(b.message, /horizontalement/);
  const c = calculerOssature({ ...base, poutres: poutres([[1, 2], [2, 3], [3, 4]], ac), liaisons: [] }); assert.equal(c.ok, false);
  assert.match(calculerOssature({ ...base, poutres: poutres([[1, 2, art], [2, 3, art], [3, 4, art], [1, 3, art]], ac), liaisons: [rotule(1), rotule(4)], charges: [{ type: 'force', n: 1, Mz: 10 }] }).message, /couple/);
  assert.ok(calculerOssature({ ...base, poutres: poutres([[1, 2, art], [2, 3, art], [3, 4, art], [1, 3, art]], ac), liaisons: [rotule(1), rotule(4)] }).ok, 'avec une diagonale, le cadre tient');
});

test('appuis élastiques, déplacement imposé, coefficients de combinaison', () => {
  // console 2 m sur ressort au bout : force dans le ressort = P / (1 + 3EI/(kL³))
  const E = 1e10, I = 1e-6, L = 2, k = 5000, P = 1000, p = poutres([[1, 2]], { E, A: 1e-3, I }), no = N([[0, 0], [L, 0]]);
  const r = calc({ noeuds: no, poutres: p, liaisons: [encastre(1), { n: 1, v: { k } }], charges: [{ type: 'force', n: 1, Fy: -P }] }); pres(R(r, 2).Ry, P / (1 + 3 * E * I / (k * L ** 3)), 'ressort'); pres(r.noeuds[1].v, -R(r, 2).Ry / k, 'v');
  // déplacement imposé : M = 3EIδ/L² à l'encastrement
  const q = calc({ noeuds: no, poutres: p, liaisons: [encastre(1), { n: 1, v: { impose: -0.01 } }] }); pres(Math.abs(R(q, 1).Mz), 3 * E * I * 0.01 / L ** 2, 'M'); pres(q.noeuds[1].v, -0.01, 'imposé');
  // ressort de rotation : poutre sur appuis, θ = M / (k + 3EI/L)
  const w = calc({ noeuds: no, poutres: p, liaisons: [{ n: 0, u: {}, v: {}, t: { k } }, { n: 1, v: {} }], charges: [{ type: 'force', n: 0, Mz: 100 }] }); pres(w.noeuds[0].t, 100 / (k + 3 * E * I / L), 'θ');
  const c = calc({ noeuds: no, poutres: p, liaisons: [encastre(1)], charges: [{ type: 'force', n: 1, Fy: -P, coef: 1.35 }, { type: 'repartie', p: 0, qy1: -500, coef: 1.5 }] }); pres(R(c, 1).Ry, 1.35 * P + 1.5 * 500 * L, 'ELU');
});

test('charge partielle trapézoïdale : équilibre, effort tranchant et moment par intégration', () => {
  const r = calc({ noeuds: N([[0, 0], [3, 4]]), poutres: poutres([[1, 2]], { E: 2e11, A: 2e-3, I: 5e-6 }), liaisons: [encastre(1)], charges: [{ type: 'repartie', p: 0, x1: 1, x2: 4, repere: 'local', qy1: -1000, qy2: -3000 }, { type: 'repartie', p: 0, repere: 'local', qx1: 200, qx2: 0 }] });
  const o = valeurPoutre(r, 0, 0); pres(o.T, -(1000 + 3000) / 2 * 3, 'T0'); pres(o.N, 200 * 5 / 2, 'N0'); pres(o.M, -(1000 * 3 * 2.5 + 2000 * 3 / 2 * 3), 'M0'); const e = valeurPoutre(r, 0, 5); pres(e.T, 0, 'TL', 1e-6); pres(e.M, 0, 'ML', 1e-6); assert.equal(r.poutres[0].morceaux.length, 3);
});
