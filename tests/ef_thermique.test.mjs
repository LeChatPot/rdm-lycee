// Éléments finis, thermique : exercices TS L1 et TT L1 du manuel RDM 7 – Éléments finis (Y. Debard, IUT du Mans, 2017)
// et solutions exactes de la conduction (paroi plane, cylindre, source interne ; J. Taine, J.-P. Petit, « Transferts thermiques », Dunod).
// Tolérance 0,1 % ; « exact » (1e-9) quand la solution est un polynôme du second degré, que les triangles à 6 nœuds reproduisent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mailler } from '../src/section/maillage.js';
import { caracteristiques } from '../src/section/geometrie.js';
import { localiser } from '../src/ef/elasticite.js';
import { calculerThermique } from '../src/ef/thermique.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(4)} %)`); }
const poly = l => ({ type: 'poly', pts: l.map(([x, y, r]) => ({ x, y, r: r || 0 })) }), rect = (x, y, L, H) => poly([[x, y], [x + L, y], [x + L, y + H], [x, y + H]]);
const maille = (ct, nb) => { const s = { contours: [].concat(ct) }; return mailler(s, nb, caracteristiques(s).A); };
const surBord = (m, cle) => [...new Set(m.bord.filter(b => b.cle === cle).flatMap(b => [b.a, b.m, b.b]))];
const impose = (m, cle, T) => surBord(m, cle).map(n => ({ n, T }));
const bords = (m, cle, o) => m.bord.filter(b => b.cle === cle).map(b => Object.assign({ b }, o));
const en = (m, T, x, y) => { const z = localiser(m, x, y); return z.N.reduce((s, v, i) => s + v * T[m.tri[z.k][i]], 0); };
const recu = (r, cle) => r.entrees.filter(e => e.b.cle === cle).reduce((s, e) => s + e.W, 0);

test('paroi plane, convection des deux côtés : flux exact', () => {
  // q = (Tfi − Tfe) / (1/hi + e/λ + 1/he) = 30 / (0,1 + 0,2 + 0,04) W/m² ; profil linéaire
  const m = maille(rect(0, 0, 200, 100), 120), r = calculerThermique({ type: 'TH', maillage: m, lambda: 1, t: 1000, bords: bords(m, '0-3s', { h: 10, Tf: 20 }).concat(bords(m, '0-1s', { h: 25, Tf: -10 })) });
  const q = 30 / 0.34;
  assert.ok(r.ok);
  pres(en(m, r.T, 0, 50), 20 - q / 10, 'Tsi', 1e-9); pres(en(m, r.T, 200, 50), -10 + q / 25, 'Tse', 1e-9); pres(en(m, r.T, 100, 30), (20 - q / 10 + -10 + q / 25) / 2, 'milieu', 1e-9);
  pres(recu(r, '0-3s'), q * 0.1 * 1, 'chaleur reçue côté chaud (W)', 1e-9); pres(recu(r, '0-1s'), -q * 0.1, 'chaleur perdue côté froid', 1e-9);
  pres(r.qx[m.noeuds.findIndex(p => Math.abs(p.x - 100) < 30)], q, 'densité de flux', 1e-9);
});
test('manuel RDM – Éléments finis, TS L1 : températures imposées sur un L', () => {
  // L de 800 mm, branches de 400 ; 10 °C sur le grand côté, 0 °C au bout de la branche. Réf. TC 6,667 ; TB 9,009 ; TG 5,495 °C
  const m = maille(poly([[0, 0], [800, 0], [800, 400], [400, 400], [400, 800], [0, 800]]), 2500), r = calculerThermique({ type: 'TH', maillage: m, lambda: 1, t: 1, imposees: impose(m, '0-0s', 10).concat(impose(m, '0-4s', 0)) });
  pres(en(m, r.T, 400, 400), 6.667, 'TC'); pres(en(m, r.T, 800, 400), 9.009, 'TB'); pres(en(m, r.T, 0, 400), 5.495, 'TG');
  const entre = surBord(m, '0-0s').reduce((s, n) => s + r.recu[n], 0), sort = surBord(m, '0-4s').reduce((s, n) => s + r.recu[n], 0);
  assert.ok(entre > 0 && Math.abs(entre + sort) < 1e-9 * entre, 'ce qui entre ressort : ' + entre + ' / ' + sort);
});
test('source de chaleur dans une plaque à faces imposées : parabole exacte', () => {
  // T = T0 + Q x (L − x) / (2 λ) ; maximum Q L² / (8 λ) au milieu
  const m = maille(rect(0, 0, 140, 40), 80), r = calculerThermique({ type: 'TH', maillage: m, lambda: 50, t: 10, Q: 2e5, imposees: impose(m, '0-3s', 20).concat(impose(m, '0-1s', 20)) });
  pres(en(m, r.T, 70, 20), 20 + 2e5 * 0.14 * 0.14 / 400, 'Tmax', 1e-9); pres(en(m, r.T, 35, 7), 20 + 2e5 * 0.035 * 0.105 / 100, 'T au quart', 1e-9);
  pres(r.source, 2e5 * 0.14 * 0.04 * 0.01, 'source totale (W)', 1e-9); pres(r.recu.reduce((s, v) => s + v, 0), -r.source, 'tout part par les faces', 1e-9);
});
test('cylindre plein avec source et convection (révolution) : solution exacte', () => {
  // T(r) = Tf + Q R / (2 h) + Q (R² − r²) / (4 λ)
  const R = 50, Q = 1e6, h = 100, l = 20, m = maille(rect(0, 0, R, 60), 150), r = calculerThermique({ type: 'THA', maillage: m, lambda: l, Q, bords: bords(m, '0-1s', { h, Tf: 30 }) });
  const T = x => 30 + Q * R * 1e-3 / (2 * h) + Q * (R * R - x * x) * 1e-6 / (4 * l);
  pres(en(m, r.T, 0, 30), T(0), 'T sur l\'axe', 1e-9); pres(en(m, r.T, R, 30), T(R), 'T en surface', 1e-9); pres(en(m, r.T, 20, 10), T(20), 'T à 20 mm', 1e-9);
  pres(-recu(r, '0-1s'), Q * Math.PI * (R * 1e-3) ** 2 * 0.06, 'chaleur évacuée = chaleur produite', 1e-9);
});
test('tube, convection dedans et dehors (révolution, comme TS L2 avec une seule couche)', () => {
  // flux par mètre : 2π (Tfi − Tfe) / (1/(Ri hi) + ln(Re/Ri)/λ + 1/(Re he)) ; φ(Ri) = flux / (2π Ri)
  const m = maille(rect(100, 0, 200, 20), 900), r = calculerThermique({ type: 'THA', maillage: m, lambda: 100, bords: bords(m, '0-3s', { h: 120, Tf: 100 }).concat(bords(m, '0-1s', { h: 50, Tf: 20 })) });
  const Rt = 1 / (0.1 * 120) + Math.log(3) / 100 + 1 / (0.3 * 50), phi = 80 / Rt / 0.1, Ti = 100 - phi / 120;
  pres(en(m, r.T, 100, 10), Ti, 'T paroi intérieure'); pres(en(m, r.T, 300, 10), 20 + 80 / Rt / 0.3 / 50, 'T paroi extérieure');
  pres(recu(r, '0-3s') / (2 * Math.PI * 0.1 * 0.02), phi, 'densité de flux reçue à l\'intérieur');
});
test('manuel RDM – Éléments finis, TT L1 : choc thermique sur une plaque d\'acier', () => {
  // plaque de 50 mm, faces portées à 100 °C, départ à 20 °C ; acier λ 50, ρ 7800, c 450 (valeurs par défaut de RDM 7).
  // Réf. du manuel : centre 66,92 °C à 20 s, 96,51 °C à 60 s (solution exacte en série de Fourier, retrouvée ici).
  // 60 pas de Crank-Nicolson, les deux premiers amortis (départ de Rannacher) : aucune température hors de [20 ; 100].
  const m = maille(rect(0, 0, 50, 2), 60), base = { type: 'TH', maillage: m, lambda: 50, t: 1, rhoc: 7800 * 450, imposees: impose(m, '0-3s', 100).concat(impose(m, '0-1s', 100)) };
  const a = 50 / (7800 * 450), L = 0.025, exact = t => { let s = 0; for (let k = 0; k < 50; k++) { const c = 2 * k + 1; s += 4 * (k % 2 ? -1 : 1) / (c * Math.PI) * Math.exp(-c * c * Math.PI * Math.PI * a * t / (4 * L * L)); } return 100 - 80 * s; };
  const r = calculerThermique(Object.assign({ transitoire: { duree: 60, pas: 60, Ti: 20 } }, base)), T = t => en(m, r.histoire.find(h => Math.abs(h.t - t) < 1e-9).T, 25, 1);
  pres(T(20), 66.92, 'manuel, 20 s'); pres(T(60), 96.51, 'manuel, 60 s');
  r.histoire.forEach(h => h.T.forEach(v => assert.ok(v > 20 - 1e-9 && v < 100 + 1e-9, 'sans oscillation : ' + v)));
  const f = calculerThermique(Object.assign({ transitoire: { duree: 20, pas: 400, theta: 0.5, Ti: 20 } }, base));
  pres(en(m, f.histoire[400].T, 25, 1), exact(20), 'série de Fourier, 20 s (pas fins)'); pres(exact(20), 66.92, 'la série redonne le manuel', 2e-4);
  assert.equal(r.histoire.length, 61); assert.equal(r.histoire[0].T[m.noeuds.findIndex(p => p.x > 10 && p.x < 40)], 20, 'départ');
});
test('thermique : messages', () => {
  const m = maille(rect(0, 0, 100, 50), 40);
  assert.equal(calculerThermique({ type: 'TH', maillage: m, lambda: 1, t: 1, bords: bords(m, '0-0s', { q: 100 }) }).ok, false);
  assert.match(calculerThermique({ type: 'TH', maillage: m, lambda: 1, t: 1, transitoire: { duree: 10, pas: 2, Ti: 0 } }).message, /capacité/);
});
