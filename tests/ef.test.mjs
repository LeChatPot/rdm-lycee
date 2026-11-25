// Éléments finis : exercices ELA 1 à 7 du manuel RDM 7 – Éléments finis (Y. Debard, IUT du Mans, 2017), solutions de référence
// analytiques. Déplacements et contraintes : 0,1 % ; tolérance plus large écrite à côté quand la valeur est une contrainte lue au bord
// (le calcul par éléments finis n'y est pas exact ; le critère de la feuille de route est 1 %).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mailler } from '../src/section/maillage.js';
import { caracteristiques } from '../src/section/geometrie.js';
import { calculerElasticite, conduction, forcesBord, grandeurs, valeurEn, mouvements, affiner } from '../src/ef/elasticite.js';
import { matriceProfil, renumeroter } from '../src/ef/solveur.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const poly = l => ({ type: 'poly', pts: l.map(([x, y, r]) => ({ x, y, r: r || 0 })) }), rect = (x, y, L, H) => poly([[x, y], [x + L, y], [x + L, y + H], [x, y + H]]);
const maille = (ct, nb, o) => { const s = { contours: [].concat(ct) }; return mailler(s, nb, caracteristiques(s).A, o); };
const surBord = (m, cle) => [...new Set(m.bord.filter(b => b.cle === cle).flatMap(b => [b.a, b.m, b.b]))];
const bloque = (m, cle, d, v) => surBord(m, cle).map(n => ({ n, d, v: v || 0 }));
const noeud = (m, x, y) => m.noeuds.reduce((k, p, i) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(m.noeuds[k].x - x, m.noeuds[k].y - y) ? i : k), 0);
const bord = (p, cle, o) => { p.F = p.F || new Float64Array(2 * p.maillage.noeuds.length); p.maillage.bord.filter(b => b.cle === cle).forEach(b => forcesBord(p, b, o, p.F)); };

test('solveur en profil : système aléatoire symétrique', () => {
  const n = 30, A = [], el = [[0, 1, 2], [2, 3, 4]]; let g = 7; const alea = () => (g = (g * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let i = 0; i < n; i++) { A.push(new Array(n).fill(0)); for (let j = Math.max(0, i - 5); j < i; j++) A[i][j] = alea(); A[i][i] = 8; }
  const K = matriceProfil(n, A.map((r, i) => [i, Math.max(0, i - 5)])); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) if (A[i][j]) K.ajouter(i, j, A[i][j]);
  assert.equal(K.factoriser(), -1); const x0 = A.map(() => alea()), f = A.map((r, i) => x0.reduce((s, v, j) => s + v * (j <= i ? A[i][j] : A[j][i]), 0)), x = K.resoudre(f); x.forEach((v, i) => assert.ok(Math.abs(v - x0[i]) < 1e-12));
  assert.deepEqual([...renumeroter(5, el)].sort(), [0, 1, 2, 3, 4]);
});
test('maillage : côtés repérés, nœuds imposés, raffinement local', () => {
  const m = maille(rect(0, 0, 100, 50), 200, { fixes: [{ x: 33.3, y: 21.7 }] }), q = m.noeuds[noeud(m, 33.3, 21.7)];
  assert.ok(Math.hypot(q.x - 33.3, q.y - 21.7) < 1e-9); surBord(m, '0-0s').forEach(i => assert.ok(Math.abs(m.noeuds[i].y) < 1e-9)); surBord(m, '0-1s').forEach(i => assert.ok(Math.abs(m.noeuds[i].x - 100) < 1e-9));
  const f = maille(rect(0, 0, 100, 50), 200, { raffine: [{ x: 0, y: 0, coef: 8 }] }); const cote = q => Math.min(...q.bord.filter(b => b.cle === '0-0s').map(b => Math.hypot(q.noeuds[b.a].x - q.noeuds[b.b].x, q.noeuds[b.a].y - q.noeuds[b.b].y))); assert.ok(cote(f) < 0.3 * cote(m), cote(f) + ' / ' + cote(m));
  const t = maille([rect(0, 0, 100, 50), { type: 'cercle', x: 50, y: 25, r: 10, trou: true }], 300); surBord(t, '1-0c').forEach(i => assert.ok(Math.abs(Math.hypot(t.noeuds[i].x - 50, t.noeuds[i].y - 25) - 10) < 1e-9));
});
test('champ linéaire : traction et cisaillement uniformes exacts (contraintes planes et déformations planes)', () => {
  for (const type of ['CP', 'DP']) {
    const m = maille(rect(0, 0, 100, 50), 60), p = { type, maillage: m, E: 210000, nu: 0.3, t: 10, blocages: bloque(m, '0-3s', 0).concat([{ n: noeud(m, 0, 0), d: 1, v: 0 }]) };
    bord(p, '0-1s', { p: -100 }); const r = calculerElasticite(p), B = noeud(m, 100, 50), c = type === 'CP' ? 1 : 1 - 0.09, nu = type === 'CP' ? 0.3 : 0.3 / 0.7;
    pres(r.u[2 * B], 100 * c / 210000 * 100, 'u', 1e-9); pres(r.u[2 * B + 1], -nu * c * 100 / 210000 * 50, 'v', 1e-9); r.sig.forEach(s => { pres(s[0], 100, 'σxx', 1e-8); assert.ok(Math.abs(s[1]) + Math.abs(s[2]) < 1e-6); pres(s[3] + 1, (type === 'DP' ? 30 : 0) + 1, 'σzz', 1e-8); });
    const Rx = r.reactions.filter(q => q.d === 0).reduce((s, q) => s + q.R, 0); pres(Rx, -100 * 50 * (type === 'CP' ? 10 : 1), 'ΣR', 1e-9); assert.ok(r.erreur < 1e-6);
  }
});
/** Calcul avec maillage affiné là où c'est utile. donnees(m) → p */
function affine(ct, nb, vise, donnees, o) {
  let raffine = [], m, p, r;
  for (let k = 0; k < 5; k++) { m = maille(ct, nb, { raffine: raffine.concat((o && o.raffine) || []) }); p = donnees(m); r = calculerElasticite(p); const l = affiner(m, r, vise, 0.003); if (!l.length) break; raffine = raffine.concat(l); }
  return { m, p, r };
}
test('ELA 1 : plaque percée en traction (concentration de contraintes)', () => {
  const plaque = L => affine(poly([[20, 0], [L, 0], [L, L], [0, L], [0, 20], [20, 20, 20]]), 400, 2e-4, m => { const p = { type: 'CP', maillage: m, E: 210000, nu: 0.27, t: 10, blocages: bloque(m, '0-0s', 1).concat(bloque(m, '0-3s', 0)) }; bord(p, '0-1s', { p: -10 }); return p; }, { raffine: [{ x: 20, y: 0, s: 1 }, { x: 0, y: 20, s: 1 }] });
  // plaque du manuel (R/L = 1/20, donc finie) : 3σ = 30 à 1 % ; −σ = −10 à 2 % (RDM 7 : 29,97 et −10,08)
  const a = plaque(400); pres(a.r.sig[noeud(a.m, 0, 20)][0], 30, 'σxx(A)', 0.01); pres(a.r.sig[noeud(a.m, 20, 0)][1], -10, 'σyy(B)', 0.02); assert.ok(a.m.tri.length < 4000);
  // plaque cinq fois plus grande : la solution de la plaque infinie (Kirsch) est retrouvée à 0,5 %
  const b = plaque(2000); pres(b.r.sig[noeud(b.m, 0, 20)][0], 30, 'σxx(A), grande plaque', 5e-3); pres(b.r.sig[noeud(b.m, 20, 0)][1], -10, 'σyy(B), grande plaque', 5e-3);
});
test('ELA 2 : plaque sous son poids (Timoshenko et Goodier)', () => {
  const m = maille(poly([[-500, 0], [0, 0], [500, 0], [500, 3000], [0, 3000], [-500, 3000]]), 200, { fixes: [{ x: 0, y: 1500 }] }), A = noeud(m, 0, 3000), B = noeud(m, 0, 0), M = noeud(m, 0, 1500), p = { type: 'CP', maillage: m, E: 200000, nu: 0.3, t: 100, rho: 7800, g: [0, -10], blocages: [{ n: A, d: 0 }, { n: A, d: 1 }, { n: B, d: 0 }] };
  bord(p, '0-3s', { p: -0.234 }); bord(p, '0-4s', { p: -0.234 }); const r = calculerElasticite(p);
  pres(r.u[2 * B + 1], -1.755e-3, 'v(B)', 1e-4); pres(r.u[2 * noeud(m, 500, 0) + 1], -1.7404e-3, 'v(C)', 1e-4); pres(Math.abs(r.u[2 * noeud(m, 500, 3000)]), 0.1755e-3, 'u(D)', 1e-4); pres(r.sig[M][1], 0.117, 'σyy(M)', 1e-4); pres(r.sig[A][1], 0.234, 'σyy(A)', 1e-4);
  const Ry = r.reactions.filter(q => q.d === 1).reduce((s, q) => s + q.R, 0); assert.ok(Math.abs(Ry) < 1e-3, 'poids repris par la traction du haut : ' + Ry);
});
test('ELA 3 : disque en rotation', () => {
  const m = maille(rect(10, 0, 90, 10), 400, { raffine: [{ x: 10, y: 0, coef: 4 }, { x: 10, y: 10, coef: 4 }] }), p = { type: 'AXI', maillage: m, E: 200000, nu: 0.3, rho: 7800, omega: 2 * Math.PI * 3000 / 60, blocages: bloque(m, '0-0s', 1) }, r = calculerElasticite(p), A = noeud(m, 10, 0), B = noeud(m, 100, 0);
  // référence : disque mince en contraintes planes ; ici épaisseur 20 pour un rayon de 100 (RDM 7 : 3,186e-4 ; 6,43 ; 7,076e-4) : 0,5 % et 1,3 % permis
  pres(r.u[2 * A], 3.186e-4, 'u(A), RDM 7', 2e-3); pres(r.u[2 * B], 7.076e-4, 'u(B), RDM 7', 2e-3); pres(r.u[2 * B], 7.054e-4, 'u(B)', 5e-3); pres(r.sig[A][3], 6.36, 'σθθ(A)', 5e-3); pres(r.sig[B][3], 1.41, 'σθθ(B)', 5e-3);
  const om = p.omega, c = 7800e-12 * om * om, smax = Math.max(...r.sig.map(s => s[0])); pres(smax, 2.58, 'σrr max, RDM 7', 5e-3); assert.ok(c > 0);
});
test('ELA 4 : tube épais sous gradient de température', () => {
  const m = maille(rect(20, 0, 60, 20), 500, { raffine: [{ x: 20, y: 0, coef: 5 }, { x: 20, y: 20, coef: 5 }, { x: 20, y: 10, coef: 5 }] }), p = { type: 'AXI', maillage: m, E: 1e5, nu: 0.3, alpha: 1e-5, blocages: bloque(m, '0-0s', 1).concat(bloque(m, '0-2s', 1)) };
  p.T = conduction(p, surBord(m, '0-3s').map(n => ({ n, T: 100 })).concat(surBord(m, '0-1s').map(n => ({ n, T: 0 })))); const k = noeud(m, 40, 10); pres(p.T[k], 100 * Math.log(80 / m.noeuds[k].x) / Math.log(4), 'T(r)', 1e-3);
  const r = calculerElasticite(p), i = noeud(m, 20, 10), e = noeud(m, 80, 10);
  pres(r.sig[i][3], -100.86, 'σθθ(Ri)', 2e-3); pres(r.sig[i][1], -130.26, 'σzz(Ri)', 2e-3); pres(r.u[2 * i], 7.644e-3, 'u(Ri)'); pres(r.sig[e][3], 42, 'σθθ(Re)'); pres(r.sig[e][1], 12.6, 'σzz(Re)', 2e-3); pres(r.u[2 * e], 30.6e-3, 'u(Re)'); // σ au bord : 0,2 % permis (RDM 7 : 3 %)
});
const quart = maille(poly([[100, 0], [200, 0], [200, 200, 200], [0, 200], [0, 100], [100, 100, 100]]), 700, { raffine: [{ x: 100, y: 0, coef: 4 }, { x: 70.7, y: 70.7, coef: 3 }] });
test('ELA 5 : sphère épaisse, pression intérieure puis gradient de température', () => {
  const m = quart, b = bloque(m, '0-0s', 1).concat(bloque(m, '0-3s', 0)), p = { type: 'AXI', maillage: m, E: 2e5, nu: 0.3, blocages: b }, i = noeud(m, 100, 0), e = noeud(m, 200, 0);
  bord(p, '0-5a', { p: 100 }); const r = calculerElasticite(p); pres(r.u[2 * i], 0.04, 'u(Ri)'); pres(r.u[2 * e], 0.015, 'u(Re)'); pres(r.sig[i][0], -100, 'σrr(Ri)', 5e-3); pres(r.sig[i][3], 71.43, 'σθθ(Ri)', 2e-3); pres(r.sig[e][3], 21.43, 'σθθ(Re)', 2e-3);
  const q = { type: 'AXI', maillage: m, E: 2e5, nu: 0.3, alpha: 12e-6, blocages: b }; q.T = conduction(q, surBord(m, '0-5a').map(n => ({ n, T: 100 })).concat(surBord(m, '0-2a').map(n => ({ n, T: 0 }))));
  const s = calculerElasticite(q); pres(s.u[2 * i], 0.0343, 'u(Ri), RDM 7', 2e-3); pres(s.u[2 * e], 0.0686, 'u(Re), RDM 7'); pres(s.sig[i][3], -244.9, 'σθθ(Ri)', 2e-3); pres(s.sig[e][3], 97.96, 'σθθ(Re)', 2e-3); pres(Math.min(...s.sig.map(z => z[0]).filter((v, k) => Math.abs(m.noeuds[k].y) < 1e-6)), -55.27, 'σrr mini', 5e-3);
});
test('ELA 6 : cylindre sous pression (Lamé)', () => {
  // le manuel annonce 100 MPa, mais toutes ses valeurs (σrr(Ri) = −90 MPa…) sont celles de 90 MPa
  const m = maille(rect(100, 0, 100, 10), 400), p = { type: 'AXI', maillage: m, E: 2e5, nu: 0.3, blocages: [{ n: noeud(m, 100, 0), d: 1 }] }, i = noeud(m, 100, 0), e = noeud(m, 200, 0);
  bord(p, '0-3s', { p: 90 }); const r = calculerElasticite(p); pres(r.u[2 * i], 0.0885, 'u(Ri)', 1e-3); pres(r.u[2 * e], 0.06, 'u(Re)'); pres(r.sig[e][3], 60, 'σθθ(Re)'); pres(r.sig[i][3], 150, 'σθθ(Ri)'); const M = valeurEn(m, r, 150, 5); pres(M.s[0], 90 / 3 * (1 - 40000 / 22500), 'σrr(150)');
  const p2 = { type: 'AXI', maillage: m, E: 2e5, nu: 0.3, blocages: p.blocages }; bord(p2, '0-1s', { p: 90 }); const s = calculerElasticite(p2); pres(s.u[2 * i], -0.12, 'u(Ri)'); pres(s.u[2 * e], -0.123, 'u(Re)', 1e-3); pres(s.sig[i][3], -240, 'σθθ(Ri)'); pres(s.sig[e][3], -150, 'σθθ(Re)'); pres(Math.max(...m.noeuds.map((z, k) => s.u[2 * k])), -0.1145, 'u maximal', 1e-3);
});
test('ELA 7 : poutre chauffée, libre puis bloquée au bout', () => {
  const m = maille(poly([[0, -15], [300, -15], [300, 0], [300, 15], [0, 15], [0, 0]]), 600), O = noeud(m, 0, 0), Mb = noeud(m, 300, 0), b = bloque(m, '0-4s', 0).concat(bloque(m, '0-5s', 0), [{ n: O, d: 1 }]), p = { type: 'CP', maillage: m, E: 210000, nu: 0.3, t: 10, alpha: 13e-6, blocages: b };
  p.T = conduction(p, surBord(m, '0-3s').map(n => ({ n, T: 50 })).concat(surBord(m, '0-0s').map(n => ({ n, T: 30 })))).map(t => t - 40);
  const r = calculerElasticite(p); pres(r.u[2 * Mb + 1], -0.39, 'vM', 1e-4);
  const q = { ...p, blocages: b.concat([{ n: Mb, d: 1 }]) }, s = calculerElasticite(q), F = s.reactions.find(z => z.n === Mb && z.d === 1).R; pres(F, 203, 'FyM, RDM 7', 1e-3); pres(F, 203.17, 'FyM, théorie des poutres', 2e-3); pres(s.sig[noeud(m, 0, 15)][0], -40.63, 'σxx(B)', 0.01); // σ : théorie des poutres, RDM 7 : −40,94 (coin : 1 % permis)
});
test('console : flèche de Timoshenko, convergence, précision estimée', () => {
  // console 200 × 20 × 10, force répartie au bout ; v = PL³/3EI + PL/(GA·5/6)
  const calc = nb => { const m = maille(poly([[0, 0], [200, 0], [200, 20], [0, 20], [0, 10]]), nb), p = { type: 'CP', maillage: m, E: 210000, nu: 0, t: 10, blocages: bloque(m, '0-3s', 0).concat(bloque(m, '0-4s', 0), bloque(m, '0-3s', 1), bloque(m, '0-4s', 1)) }; bord(p, '0-1s', { fx: 0, fy: -50 }); const r = calculerElasticite(p); return { v: r.u[2 * noeud(m, 200, 10) + 1], e: r.erreur, R: r.reactions.filter(q => q.d === 1).reduce((s, q) => s + q.R, 0) }; };
  const a = calc(100), b = calc(800), I = 10 * 8000 / 12, v = -1000 * 8e6 / (3 * 210000 * I) - 1000 * 200 / (105000 * 200 * 5 / 6); pres(b.v, v, 'flèche', 2e-3); assert.ok(b.e < a.e, 'plus de triangles : plus précis'); pres(b.R, 1000, 'ΣR', 1e-9); // 0,2 % : Timoshenko est approché près de l'encastrement
});
test('ce qui peut bouger', () => {
  const m = maille(rect(0, 0, 10, 10), 20), c = noeud(m, 0, 0), q = b => mouvements({ type: 'CP', maillage: m, blocages: b }).join(' ');
  assert.match(q([]), /horizontale.*verticale.*tourner/s); assert.match(q([{ n: c, d: 0 }, { n: c, d: 1 }]), /^La pièce peut tourner/); assert.match(q(bloque(m, '0-0s', 1)), /^La pièce peut glisser à l'horizontale[^.]*\.$/); assert.equal(q(bloque(m, '0-0s', 1).concat([{ n: c, d: 0 }])), '');
  assert.match(mouvements({ type: 'AXI', maillage: m, blocages: [] })[0], /monter/); assert.equal(calculerElasticite({ type: 'CP', maillage: m, E: 1, nu: 0, t: 1, blocages: [] }).ok, false);
  const r = calculerElasticite({ type: 'CP', maillage: m, E: 1000, nu: 0.3, t: 1, rho: 1e9, g: [0, -10], blocages: [{ n: c, d: 0 }], ressorts: [{ n: c, d: 1, k: 50 }, { n: noeud(m, 10, 0), d: 1, k: 50 }] }); pres(r.reactions.filter(z => z.ressort).reduce((s, z) => s + z.R, 0), 1000, 'ressorts', 1e-9);
});
test('contraintes principales et Von Mises', () => {
  const g = grandeurs([60, 20, 15, 0]); pres(g.s1, 65, 's1', 1e-12); pres(g.s2, 15, 's2', 1e-12); pres(g.vm, Math.sqrt(65 * 65 - 65 * 15 + 15 * 15), 'vm', 1e-12); pres(g.tresca, 65, 'tresca', 1e-12); pres(Math.tan(2 * g.angle), 0.75, 'angle', 1e-12);
});
