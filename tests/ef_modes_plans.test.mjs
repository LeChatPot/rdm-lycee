// Éléments finis, élasticité plane et de révolution (triangles à 6 nœuds) : modes propres, masse cohérente.
// Références (formules classiques de dynamique des milieux continus et de RDM) :
//  - barre dont les bouts sont bloqués en long et les côtés glissent (déplacement normal nul) : le mode n est une onde
//    de compression u = sin(nπx/L), f_n = n c / (2L), c = √(E' / ρ) avec E' = E/(1 − ν²) en contraintes planes,
//    E(1 − ν)/((1 + ν)(1 − 2ν)) en déformations planes et en révolution (S. Timoshenko, D. H. Young, W. Weaver,
//    Vibration Problems in Engineering, § vibrations longitudinales des barres ; module de l'onde de compression) ;
//  - poutre console élancée avec ν = 0 : f1 = (1,87510)² / (2π L²) · √(E I / ρ A) (Euler-Bernoulli, racine de
//    cos βL · ch βL = −1, formulaires de RDM) ; poutre libre-libre : βL = 4,73004 (cos βL · ch βL = 1).
// Tolérance 0,1 % sauf mention écrite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mailler } from '../src/section/maillage.js';
import { caracteristiques } from '../src/section/geometrie.js';
import { modesElasticite } from '../src/ef/elasticite.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const poly = l => ({ type: 'poly', pts: l.map(([x, y]) => ({ x, y, r: 0 })) }), rect = (x, y, L, H) => poly([[x, y], [x + L, y], [x + L, y + H], [x, y + H]]);
const maille = (ct, nb) => { const s = { contours: [ct] }; return mailler(s, nb, caracteristiques(s).A); };
const surBord = (m, cle) => [...new Set(m.bord.filter(b => b.cle === cle).flatMap(b => [b.a, b.m, b.b]))];
const bl = (m, cle, d) => surBord(m, cle).map(n => ({ n, d }));
const E = 200000, rho = 7800, nu = 0.3;

test('barre en compression-traction : ondes longitudinales exactes (contraintes planes, déformations planes)', () => {
  const m = maille(rect(0, 0, 1000, 50), 200), b = bl(m, '0-0s', 1).concat(bl(m, '0-2s', 1), bl(m, '0-1s', 0), bl(m, '0-3s', 0));
  [['CP', E / (1 - nu * nu)], ['DP', E * (1 - nu) / ((1 + nu) * (1 - 2 * nu))]].forEach(([type, Ee]) => {
    const r = modesElasticite({ type, maillage: m, E, nu, t: 10, rho, blocages: b }, 3), c = Math.sqrt(Ee / (rho * 1e-12));
    assert.ok(r.ok); r.modes.forEach((q, i) => { pres(q.f, (i + 1) * c / 2000, type + ', mode ' + (i + 1)); assert.ok(!q.rigide); });
    // forme : u = sin(πx/L), v = 0
    const u = r.modes[0].u; m.noeuds.forEach((p, i) => { assert.ok(Math.abs(u[2 * i] - Math.sin(Math.PI * p.x / 1000)) < 1e-3); assert.ok(Math.abs(u[2 * i + 1]) < 1e-6); });
  });
});

test('révolution : tige dont le côté glisse, onde longitudinale exacte', () => {
  const m = maille(rect(0, 0, 40, 1000), 200), b = bl(m, '0-1s', 0).concat(bl(m, '0-3s', 0), bl(m, '0-0s', 1), bl(m, '0-2s', 1));
  const r = modesElasticite({ type: 'AXI', maillage: m, E, nu, rho, blocages: b }, 2), c = Math.sqrt(E * (1 - nu) / ((1 + nu) * (1 - 2 * nu)) / (rho * 1e-12));
  pres(r.modes[0].f, c / 2000, 'mode 1'); pres(r.modes[1].f, c / 1000, 'mode 2');
});

test('poutre élancée (ν = 0) : console et poutre libre (Euler-Bernoulli)', () => {
  const m = maille(rect(0, 0, 1000, 20), 400), I = 10 * 20 ** 3 / 12, c = Math.sqrt(E * I / (rho * 1e-12 * 200)) / (2 * Math.PI * 1e6);
  const k = modesElasticite({ type: 'CP', maillage: m, E, nu: 0, t: 10, rho, blocages: bl(m, '0-3s', 0).concat(bl(m, '0-3s', 1)) }, 2);
  pres(k.modes[0].f, 1.87510 ** 2 * c, 'console, mode 1');
  // poutre libre : 3 mouvements d'ensemble (glisser en x, en y, tourner), puis la flexion. Euler néglige le cisaillement et
  // l'inertie de rotation, que l'élasticité plane prend en compte : à h/L = 1/50, f est 0,13 % plus basse (correction de
  // Timoshenko, de l'ordre de (βL)² h²/L²). Tolérance 0,2 %, et le résultat doit être sous la valeur d'Euler.
  const l = modesElasticite({ type: 'CP', maillage: m, E, nu: 0, t: 10, rho, blocages: [] }, 4);
  assert.deepEqual(l.modes.map(q => q.rigide), [true, true, true, false]);
  pres(l.modes[3].f, 4.73004 ** 2 * c, 'libre-libre, mode 1', 2e-3); assert.ok(l.modes[3].f < 4.73004 ** 2 * c);
});

test('modes : pièce bloquée partout, déplacement du mode normé à 1', () => {
  const m = maille(rect(0, 0, 100, 50), 60), tout = m.noeuds.flatMap((p, n) => [{ n, d: 0 }, { n, d: 1 }]);
  assert.equal(modesElasticite({ type: 'CP', maillage: m, E, nu, t: 10, rho, blocages: tout }, 2).ok, false);
  const r = modesElasticite({ type: 'CP', maillage: m, E, nu, t: 10, rho, blocages: bl(m, '0-3s', 0).concat(bl(m, '0-3s', 1)) }, 2), u = r.modes[0].u;
  pres(Math.max(...m.noeuds.map((p, i) => Math.hypot(u[2 * i], u[2 * i + 1]))), 1, 'plus grand déplacement');
});

import * as Et from '../src/ef/etude.js';
test('étude : console qui vibre dans son plan (exemple), modes de flexion puis de traction-compression', () => {
  const e = Et.EXEMPLES_EF.find(q => q.nom === 'Console qui vibre dans son plan').creer(), R = Et.resoudrePlaque(e);
  assert.ok(R.ok && R.modal && R.famille === 'ela', R.message);
  assert.equal(R.modesP.length, 4); assert.ok(R.modesP.every(q => !q.rigide));
  // mode 3 : la poutre s'allonge, v presque nul ; f ≈ c / (4L), c = √(E/ρ) (barre console, Timoshenko-Young-Weaver).
  // L'encastrement empêche la contraction latérale au bout (ν = 0,3) : la barre y est un peu plus raide. Tolérance 1 %.
  Et.modeEf(R, 2); const u = R.champs.u.reduce((m, v) => Math.max(m, Math.abs(v)), 0), v = R.champs.v.reduce((m, q) => Math.max(m, Math.abs(q)), 0);
  assert.ok(u > 0.99 && v < 0.2, 'mode 3 de traction-compression : u ' + u + ', v ' + v);
  pres(R.modesP[2].f, Math.sqrt(210000 / (7850e-12)) / 4000, 'mode 3, c / 4L', 1e-2);
  const l = Et.lignesPlaque(e, R), d = Et.decrirePlaque(e).join(' ');
  assert.ok(l.some(q => q[0] === 'Fréquence du mode 4') && !l.some(q => q[0] === 'Précision estimée'));
  assert.match(d, /Calcul : modes propres \(vibrations libres\), 4 modes/); assert.match(Et.phrasePlaque(e, R), /^Mode 3 : 1.295 Hz\. Premier mode qui déforme la pièce : 83,01 Hz\.$/);
  assert.deepEqual(Object.keys(Et.grandeursEf(e)), ['dep', 'u', 'v']);
  // fichier : les modes sont relus
  const f = Et.depuisFichierEf(Et.versFichierEf(e)); assert.deepEqual(f.modes, { nb: 4 });
});

test('étude : pièce libre (3 mouvements d’ensemble), révolution, refus', () => {
  const e = Et.plaqueVide(); Et.choisirFormeEf(e, 'rectangle', { L: 200, H: 100 }); Et.definirModesEf(e, { nb: 4 });
  const R = Et.resoudrePlaque(e); assert.ok(R.ok, R.message); assert.deepEqual(R.modesP.map(q => q.rigide), [true, true, true, false]);
  assert.match(Et.phrasePlaque(e, R), /3 modes de corps rigide \(pièce pas tenue\)/);
  e.type = 'AXI'; const A = Et.resoudrePlaque(e); assert.ok(A.ok); assert.deepEqual(A.modesP.map(q => q.rigide), [true, false, false, false], 'révolution : seul le glissement vertical est libre');
  e.materiau = { ...e.materiau, rho: 0 }; assert.match(Et.manqueEf(e), /masse volumique/);
  e.type = 'TH'; assert.throws(() => Et.definirModesEf(e, { nb: 2 }), /thermique/);
});

// Masses effectives (masses modales participantes) : m_eff = (φᵀ M r)² / (φᵀ M φ), r = translation d'ensemble.
// Références : barre encastrée-libre en vibration longitudinale, mode 1 u = sin(πx/2L) : m_eff/m = 8/π² = 0,81057 ;
// poutre console d'Euler-Bernoulli : m_eff/m = 0,61308 (mode 1) et 0,18830 (mode 2), valeurs obtenues par
// intégration de la déformée exacte cos βx − ch βx − σ (sin βx − sh βx) (A. K. Chopra, Dynamics of Structures,
// tableau des masses modales effectives de la console : 0,613 ; 0,188).
test('masses effectives : barre encastrée-libre (8/π²) et console d’Euler (0,6131 ; 0,1883)', () => {
  const m = maille(rect(0, 0, 1000, 50), 200), b = bl(m, '0-3s', 0).concat(bl(m, '0-0s', 1), bl(m, '0-2s', 1));
  const r = modesElasticite({ type: 'CP', maillage: m, E, nu, t: 10, rho, blocages: b }, 2), masse = rho * 1000 * 50 * 10 * 1e-9;
  pres(r.masse, masse, 'masse de la barre (kg)'); pres(r.modes[0].mx / masse, 8 / Math.PI ** 2, 'barre, mode 1'); pres(r.modes[1].mx / masse, 8 / (9 * Math.PI ** 2), 'barre, mode 2 (8/9π²)');
  assert.ok(r.modes[0].my < 1e-9 * masse, 'aucune masse en y');
  const c = maille(rect(0, 0, 1000, 20), 400), cb = bl(c, '0-3s', 0).concat(bl(c, '0-3s', 1));
  const q = modesElasticite({ type: 'CP', maillage: c, E, nu: 0, t: 10, rho, blocages: cb }, 2), mc = rho * 1000 * 20 * 10 * 1e-9;
  pres(q.modes[0].my / mc, 0.61308, 'console, mode 1'); pres(q.modes[1].my / mc, 0.18830, 'console, mode 2');
});
