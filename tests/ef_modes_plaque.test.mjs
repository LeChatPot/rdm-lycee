// Éléments finis, plaques minces (Kirchhoff, triangles DKT) : modes propres, masse concentrée aux nœuds.
// Références :
//  - plaque rectangulaire appuyée sur ses 4 côtés, solution exacte de Navier : ω_mn = π² (m²/a² + n²/b²) √(D / ρt),
//    D = E t³ / (12 (1 − ν²)) (Timoshenko et Woinowsky-Krieger, Theory of Plates and Shells, § vibrations) ;
//  - bande étroite avec ν = 0 (c'est une poutre d'Euler-Bernoulli) : ω = (βL)² √(EI / ρA L⁴), βL = 4,73004 et
//    7,85320 libre-libre, 1,87510 et 4,69409 en console (racines de cos βL ch βL = ±1, formulaires de RDM) ;
//  - manuel RDM – Éléments finis (Y. Debard, IUT du Mans), PLA 2 (plaque carrée encastrée sur un côté :
//    ω = 52,84 ; 128,99 ; 324,25 ; 413,52 ; 470,72 ; 823,71 rad/s, valeurs de Blevins) et PLA 3 (plaque carrée libre :
//    3 modes rigides puis f = 32,90 ; 48,26 ; 59,58 ; 85,41 ; 85,41 ; 150,06 Hz).
// Tolérance 0,1 % sauf mention.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ef/etude.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
function plaque(L, H, nu, rho, finesse) {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L, H }); e.type = 'PLA'; e.finesse = finesse || 'normale'; e.epaisseur = 10;
  e.materiau = { code: '', nom: 'Acier (manuel)', E: 200000, nu, rho, alpha: 12, sigmaE: 235, resistance: 'fy' };
  return e;
}
const modes = (e, nb) => { E.definirModesEf(e, { nb }); const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message); return R; };

test('plaque carrée appuyée sur ses 4 côtés : fréquences exactes de Navier', () => {
  const e = plaque(1000, 1000, 0.3, 8000, 'fine'); ['0-0s', '0-1s', '0-2s', '0-3s'].forEach(s => E.poserBlocage(e, s, 'w'));
  const R = modes(e, 5), D = 200000 * 1000 / (12 * 0.91), f0 = Math.PI ** 2 * Math.sqrt(D / (8000e-12 * 10)) / 1e6 / (2 * Math.PI);
  [2, 5, 5, 8, 10].forEach((k, i) => pres(R.modesP[i].f, k * f0, 'mode ' + (i + 1)));
  assert.ok(R.modesP.every(q => !q.rigide));
});

test('bande étroite, ν = 0 : poutre libre-libre et poutre console (Euler-Bernoulli)', () => {
  const I = 50 * 1000 / 12, c = Math.sqrt(200000 * I / (7800e-12 * 500)) / (2 * Math.PI * 1e6);
  const l = modes(plaque(1000, 50, 0, 7800), 5);
  assert.deepEqual(l.modesP.map(q => q.rigide), [true, true, true, false, false], 'trois mouvements d’ensemble : monter, tourner autour de x et de y');
  pres(l.modesP[3].f, 4.73004 ** 2 * c, 'libre-libre, mode 1'); pres(l.modesP[4].f, 7.85320 ** 2 * c, 'libre-libre, mode 2');
  const e = plaque(1000, 50, 0, 7800); E.poserBlocage(e, '0-3s', 'enc'); const k = modes(e, 2);
  pres(k.modesP[0].f, 1.87510 ** 2 * c, 'console, mode 1'); pres(k.modesP[1].f, 4.69409 ** 2 * c, 'console, mode 2');
});

// PLA 2 et PLA 3 : les valeurs du manuel sont 0,2 à 1,1 % au-dessus des nôtres. Les nôtres sont convergées (le maillage
// fin les change de moins de 0,5 %, en montant) et la même méthode retrouve à 0,1 % les solutions exactes ci-dessus ;
// celles du manuel viennent d'un maillage grossier de 10 × 10 (valeurs approchées par excès). Tolérance 1,2 %.
test('manuel RDM – Éléments finis, PLA 2 : plaque carrée encastrée sur un côté', () => {
  const ref = [52.84, 128.99, 324.25, 413.52, 470.72, 823.71];
  const fin = plaque(1000, 1000, 0.3, 8000, 'fine'); E.poserBlocage(fin, '0-3s', 'enc'); const R = modes(fin, 6);
  const nor = plaque(1000, 1000, 0.3, 8000); E.poserBlocage(nor, '0-3s', 'enc'); const Rn = modes(nor, 6);
  ref.forEach((w, i) => {
    const om = 2 * Math.PI * R.modesP[i].f;
    pres(om, w, 'ω' + (i + 1), 1.2e-2); assert.ok(om < w, 'ω' + (i + 1) + ' sous la valeur approchée du manuel');
    pres(2 * Math.PI * Rn.modesP[i].f, om, 'ω' + (i + 1) + ' : convergence du maillage', 5e-3);
  });
});

test('manuel RDM – Éléments finis, PLA 3 : plaque carrée libre (3 modes rigides)', () => {
  const R = modes(plaque(1000, 1000, 0.3, 7800, 'fine'), 9), f = R.modesP.map(q => q.f);
  assert.deepEqual(R.modesP.map(q => q.rigide), [true, true, true, false, false, false, false, false, false]);
  [32.90, 48.26, 59.58, 85.41, 85.41, 150.06].forEach((v, i) => pres(f[i + 3], v, 'f' + (i + 1), 1.2e-2));
  pres(f[6], f[7], 'modes 4 et 5 : même fréquence (symétrie du carré)');
});

test('modes : refus, description, fichier, annonce', () => {
  const e = plaque(1000, 1000, 0.3, 0); E.definirModesEf(e, { nb: 6 });
  assert.match(E.manqueEf(e), /masse volumique/);
  assert.throws(() => E.definirModesEf(e, { nb: 0 }), /entier de 1 à 20/); assert.throws(() => E.definirModesEf(e, { nb: 2.5 }), /entier/);
  e.materiau.rho = 7800; assert.equal(E.manqueEf(e), '', 'plaque libre acceptée');
  assert.ok(E.decrirePlaque(e).some(t => t.startsWith('Calcul : modes propres')));
  const f = E.depuisFichierEf(E.versFichierEf(e)); assert.deepEqual(f.modes, { nb: 6 });
  const g = E.depuisFichierEf(E.versFichierEf(e)); E.definirModesEf(g, null); assert.equal(g.modes, null); assert.equal(E.annoncerPlaque(e, g), 'Données modifiées');
  const R = E.resoudrePlaque(e); assert.match(E.phrasePlaque(e, R), /^Mode 4 : 32,\d+ Hz\. 3 modes de corps rigide/);
  E.modeEf(R, 0); assert.match(E.phrasePlaque(e, R), /^Mode 1 : 0 Hz \(corps rigide\)\. Premier mode qui déforme la plaque : 32,/);
  assert.equal(Math.max(...R.champs.w.map(Math.abs)), 1, 'forme normée : la plus grande flèche vaut 1');
});

// Masse effective verticale : plaque appuyée, mode (1,1) w = sin(πx/a) sin(πy/b) :
// m_eff/m = (∫∫ w)² / (aire × ∫∫ w²) = (8/π²)² = 0,65703 (intégrales exactes de la forme de Navier) ;
// les modes (1,2) et (2,1) sont antisymétriques : masse effective nulle.
test('plaque appuyée : masse effective du mode 1 = (8/π²)², nulle pour les modes antisymétriques', () => {
  const e = plaque(1000, 1000, 0.3, 8000, 'fine'); ['0-0s', '0-1s', '0-2s', '0-3s'].forEach(s => E.poserBlocage(e, s, 'w'));
  const R = modes(e, 3), m = 8000 * 1 * 1 * 0.01;
  pres(R.masse, m, 'masse de la plaque (kg)'); pres(R.modesP[0].mz / m, (8 / Math.PI ** 2) ** 2, 'mode 1');
  assert.ok(R.modesP[1].mz + R.modesP[2].mz < 1e-3 * m, 'modes 2 et 3 : masse effective nulle');
  assert.ok(E.lignesPlaque(e, R).some(l => l[0] === 'Masse mise en mouvement par ces modes' && /^65,[67] %$/.test(l[1])));
});
