// Éléments finis, flexion des plaques minces (triangles DKT) : exercice PLA 1 du manuel RDM 7 – Éléments finis
// (Y. Debard, IUT du Mans, 2017) et solutions classiques de S. Timoshenko, S. Woinowsky-Krieger, « Theory of plates and shells »
// (plaque circulaire encastrée § 15-16 ; plaque rectangulaire appuyée, série de Navier § 28). Flèches : 0,1 % ;
// moments : 0,1 % aussi, sauf au bord (écrit à côté).
import test from 'node:test';
import assert from 'node:assert/strict';
import { mailler } from '../src/section/maillage.js';
import { caracteristiques } from '../src/section/geometrie.js';
import { calculerFlexion, rigiditeDKT, rigiditePlaque, sousTriangles, momentsPrincipaux } from '../src/ef/plaque.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(4)} %)`); }
const poly = l => ({ type: 'poly', pts: l.map(([x, y, r]) => ({ x, y, r: r || 0 })) }), rect = (x, y, L, H) => poly([[x, y], [x + L, y], [x + L, y + H], [x, y + H]]);
const maille = (ct, nb, o) => { const s = { contours: [].concat(ct) }; return mailler(s, nb, caracteristiques(s).A, o); };
const surBord = (m, cle) => [...new Set(m.bord.filter(b => b.cle === cle).flatMap(b => [b.a, b.m, b.b]))];
const bloque = (m, cle, ds) => surBord(m, cle).flatMap(n => ds.map(d => ({ n, d })));
const noeud = (m, x, y) => m.noeuds.reduce((k, p, i) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(m.noeuds[k].x - x, m.noeuds[k].y - y) ? i : k), 0);
const acier = { E: 200000, nu: 0.3, t: 10 };

test('DKT : un triangle a 3 mouvements de corps rigide et reproduit une courbure constante', () => {
  const P = [{ x: 0, y: 0 }, { x: 40, y: 5 }, { x: 12, y: 30 }], R = rigiditePlaque(1, 0.3, 1), K = rigiditeDKT(P, R.Db);
  const champ = f => P.flatMap(p => f(p.x, p.y)), Ku = u => K.map(l => l.reduce((s, v, j) => s + v * u[j], 0));
  [champ(() => [1, 0, 0]), champ(x => [x, 1, 0]), champ((x, y) => [y, 0, 1])].forEach((u, i) => assert.ok(Ku(u).every(v => Math.abs(v) < 1e-9), 'corps rigide ' + i));
  // énergie de w = x²/2 + xy + 3y²/2 : courbures (1, 3, 2) constantes, énergie = aire × κᵀ Db κ / 2
  const u = champ((x, y) => [x * x / 2 + x * y + 1.5 * y * y, x + y, x + 3 * y]), k = [1, 3, 2], aire = (40 * 30 - 12 * 5) / 2;
  const e = u.reduce((s, v, i) => s + v * Ku(u)[i], 0) / 2, ex = aire * k.reduce((s, a, i) => s + a * R.Db[i].reduce((q, b, j) => q + b * k[j], 0), 0) / 2;
  pres(e, ex, 'énergie', 1e-12);
});
test('plaque : courbure constante imposée au bord, retrouvée partout (test du « patch »)', () => {
  const m = maille(rect(0, 0, 100, 60), 60), w = (x, y) => [1e-3 * (x * x - 2 * x * y + 0.5 * y * y), 1e-3 * (2 * x - 2 * y), 1e-3 * (-2 * x + y)];
  const b = []; ['0-0s', '0-1s', '0-2s', '0-3s'].forEach(c => surBord(m, c).forEach(n => w(m.noeuds[n].x, m.noeuds[n].y).forEach((v, d) => b.push({ n, d, v }))));
  const r = calculerFlexion(Object.assign({ maillage: m, blocages: b }, acier)), D = r.D;
  m.noeuds.forEach((p, i) => pres(r.w[i], w(p.x, p.y)[0] || 1e-30, 'w', 1e-9));
  const M = r.M[noeud(m, 50, 30)]; pres(M[0], -D * 1e-3 * (2 + 0.3 * 1), 'Mxx', 1e-9); pres(M[2], -D * 0.7 / 2 * 1e-3 * -4, 'Mxy', 1e-9);
});
test('manuel RDM – Éléments finis, PLA 1 : plaque circulaire encastrée (un quart, symétries)', () => {
  // R = 1 m, t = 10 mm, E = 200000 MPa, ν = 0,3. Cas 2 : q = −0,001 MPa : w(O) = q R⁴ / (64 D) = −0,8531 mm ;
  // Mrr = −81,25 N au centre, 125 N au bord. Cas 1 : P = −5000 N au centre (−1250 N sur le quart) : w(O) = P R² / (16 π D) = −5,431 mm.
  const R = 1000, m = maille(poly([[0, 0], [R, 0], [R, R, R], [0, R]]), 1500, { raffine: [{ x: 0, y: 0, coef: 5 }] }), cles = [...new Set(m.bord.map(b => b.cle))];
  const arc = cles.find(c => /a$/.test(c)), b = bloque(m, '0-0s', [2]).concat(bloque(m, cles.find(c => c !== '0-0s' && !/a$/.test(c) && surBord(m, c).every(n => Math.abs(m.noeuds[n].x) < 1e-9)), [1]), bloque(m, arc, [0, 1, 2]));
  const D = rigiditePlaque(acier.E, acier.nu, acier.t).D, O = noeud(m, 0, 0), A = noeud(m, R, 0);
  const r2 = calculerFlexion(Object.assign({ maillage: m, blocages: b, q: -0.001 }, acier));
  pres(r2.w[O], -0.001 * R ** 4 / (64 * D), 'w(O), pression'); pres(-0.001 * R ** 4 / (64 * D), -0.8531, 'référence du manuel', 1e-4);
  pres(r2.M[O][0], -81.25, 'Mxx(O)'); pres(r2.M[A][0], 125, 'Mxx(A) au bord encastré (moment moyenné sur les seuls triangles intérieurs : 0,5 %)', 5e-3);
  const F = new Float64Array(3 * m.noeuds.length); F[3 * O] = -1250;
  const r1 = calculerFlexion(Object.assign({ maillage: m, blocages: b, F }, acier));
  pres(r1.w[O], -5000 * R * R / (16 * Math.PI * D), 'w(O), force au centre (maillage resserré sous la force)');
  const Rz = r2.reactions.filter(z => z.d === 0).reduce((s, z) => s + z.R, 0), Fz = r2.F.filter((v, i) => i % 3 === 0).reduce((s, v) => s + v, 0);
  pres(Rz, -Fz, 'les appuis reprennent la charge', 1e-9); pres(-Fz, 0.001 * Math.PI * R * R / 4, 'charge totale (le bord courbe est fait de petites cordes : 0,01 %)', 1e-4);
});
test('plaque carrée appuyée sur ses 4 côtés, pression : série de Navier', () => {
  const a = 1000, q = -0.001, m = maille(rect(0, 0, a, a), 1200), b = ['0-0s', '0-1s', '0-2s', '0-3s'].flatMap(c => bloque(m, c, [0]));
  const r = calculerFlexion(Object.assign({ maillage: m, blocages: b, q }, acier)), D = r.D, C = noeud(m, a / 2, a / 2);
  let w = 0, M = 0;
  for (let i = 1; i < 200; i += 2) for (let j = 1; j < 200; j += 2) { const s = Math.sin(i * Math.PI / 2) * Math.sin(j * Math.PI / 2), W = 16 * q * a ** 4 / (Math.PI ** 6 * D) * s / (i * j * (i * i + j * j) ** 2); w += W; M += D * (Math.PI / a) ** 2 * (i * i + 0.3 * j * j) * W; }
  pres(w, 0.00406 * q * a ** 4 / D, 'série (coefficient 0,00406 des tables)', 2e-3);
  pres(r.w[C], w, 'flèche au centre'); pres(r.M[C][0], M, 'Mxx au centre');
  const p = momentsPrincipaux(r.M[C]); pres(p.M2, M, 'au centre, M1 = M2 = Mxx'); pres(p.M1, M, 'M1');
});
test('plaque mal tenue : message', () => {
  const m = maille(rect(0, 0, 100, 50), 40), r = calculerFlexion(Object.assign({ maillage: m, blocages: bloque(m, '0-0s', [0]), q: -1 }, acier));
  assert.equal(r.ok, false); assert.match(r.message, /pas assez tenue/);
  assert.equal(sousTriangles(m.tri).length, 4 * m.tri.length);
});
