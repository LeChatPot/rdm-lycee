// Éléments finis, thermique avec rayonnement vers un milieu infini : φ = ε σ (T∞⁴ − T⁴), températures absolues,
// σ = 5,67·10⁻⁸ W/(m²·K⁴) (valeur usuelle, celle de RDM 7).
// Références : manuel RDM – Éléments finis (Y. Debard, IUT du Mans), exercices non linéaires :
//  - TS NL1 : plaque L = 300, H = 50, t = 20 mm, λ = 1 ; convection h = 30, Tf = 20 °C sur un bout, rayonnement
//    ε = 0,8, T∞ = 500 °C sur l'autre ; résultats publiés T1 = 66,288 ; T2 = 482,880 °C ; φ = 1388,64 W/m² ;
//  - TS NL2 : tube R1 = 200, R2 = 400 mm, λ = 40 ; convection h = 120, Tf = 20 °C en R1, rayonnement ε = 0,6,
//    T∞ = 500 °C en R2 ; T1 = 180,854 ; T2 = 247,752 °C ;
//  - TS NL3 : sphère creuse R1 = 300, R2 = 400 mm (quart de couronne tourné autour de l'axe), λ = 40 ; convection
//    h = 140, Tf = −20 °C en R1, rayonnement ε = 0,6, T∞ = 500 °C en R2 ; T1 = 119,664 ; T2 = 156,326 °C
//    (aussi vérifiées par la solution exacte : résistance de la sphère (1/R1 − 1/R2)/(4πλ) en série) ;
//  - TT NL1 et TT NL2 : régime transitoire, comparés à la référence « pièce isotherme » publiée dans le manuel,
//    ρ cp V dT/dt = Q V + Σ ε σ S (T∞⁴ − T⁴) + h S (Tf − T).
// Tolérance 0,1 % sauf mention.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ef/etude.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const mat = (lambda, rho, cp) => ({ code: '', nom: 'Matériau du manuel', lambda, rho: rho || 0, cp: cp || 0 });
const A45 = Math.SQRT1_2;
/** Température à l'instant t (s) au point (x, y). */
function aInstant(R, t, x, y) { const k = R.r.histoire.findIndex(q => Math.abs(q.t - t) < 1e-6); E.instantEf(R, k); return E.valeursPiece(R, x, y).T; }

function tsnl1() {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L: 300, H: 50 }); e.type = 'TH'; e.epaisseur = 20; e.thermo = mat(1);
  E.poserCharge(e, 'convection', '0-3s', { h: 30, Tf: 20 }); E.poserCharge(e, 'rayonnement', '0-1s', { eps: 0.8, Tinf: 500 });
  return e;
}

test('manuel RDM – Éléments finis, TS NL1 : plaque, convection d’un côté, rayonnement de l’autre', () => {
  const R = E.resoudrePlaque(tsnl1()); assert.ok(R.ok, R.message);
  pres(E.valeursPiece(R, 0, 25).T, 66.288, 'T1'); pres(E.valeursPiece(R, 300, 25).T, 482.880, 'T2');
  const ray = R.entrees.find(z => z.sur === '0-1s'), conv = R.entrees.find(z => z.sur === '0-3s');
  pres(ray.W / ray.S, 1388.64, 'φ reçu par rayonnement'); pres(-conv.W / conv.S, 1388.64, 'φ cédé à l’air');
  // contrôle direct de la loi : φ = ε σ (T∞⁴ − T2⁴) avec T2 calculée
  const T2 = E.valeursPiece(R, 300, 25).T + 273.15; pres(ray.W / ray.S, 0.8 * 5.67e-8 * (773.15 ** 4 - T2 ** 4), 'φ = ε σ (T∞⁴ − T⁴)');
});

test('manuel RDM – Éléments finis, TS NL2 : tube, rayonnement sur la face extérieure', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'tube', { Ri: 200, Re: 400, H: 10 }); e.type = 'THA'; e.thermo = mat(40);
  E.poserCharge(e, 'convection', '0-3s', { h: 120, Tf: 20 }); E.poserCharge(e, 'rayonnement', '0-1s', { eps: 0.6, Tinf: 500 });
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  pres(E.valeursPiece(R, 200, 5).T, 180.854, 'T1'); pres(E.valeursPiece(R, 400, 5).T, 247.752, 'T2');
});

test('manuel RDM – Éléments finis, TS NL3 : sphère creuse, rayonnement sur la face extérieure', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'couronne', { Ri: 300, Re: 400 }); e.type = 'THA'; e.thermo = mat(40);
  E.poserCharge(e, 'convection', '0-5a', { h: 140, Tf: -20 }); E.poserCharge(e, 'rayonnement', '0-2a', { eps: 0.6, Tinf: 500 });
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const T1 = E.valeursPiece(R, 300.001 * A45, 300.001 * A45).T, T2 = E.valeursPiece(R, 399.999 * A45, 399.999 * A45).T;
  pres(T1, 119.664, 'T1'); pres(T2, 156.326, 'T2');
  // solution exacte : chaleur P = ε σ (T∞⁴ − T2⁴) 4π R2² = (T2 − T1) / Rs = h (T1 − Tf) 4π R1²
  const Rs = (1 / 0.3 - 1 / 0.4) / (4 * Math.PI * 40), P = 0.6 * 5.67e-8 * (773.15 ** 4 - (T2 + 273.15) ** 4) * 4 * Math.PI * 0.16;
  pres(T2 - T1, P * Rs, 'T2 − T1 = P × résistance de la sphère', 2e-3); pres(140 * (T1 + 20) * 4 * Math.PI * 0.09, P, 'chaleur cédée à l’air = chaleur reçue');
});

test('manuel RDM – Éléments finis, TT NL1 : plaque chauffée dans la masse, rayonnement aux deux bouts (transitoire)', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L: 20, H: 2 }); e.type = 'TH'; e.epaisseur = 1; e.thermo = mat(800, 8000, 450); e.Q = 400000;
  E.poserCharge(e, 'rayonnement', '0-1s', { eps: 0.8, Tinf: 500 }); E.poserCharge(e, 'rayonnement', '0-3s', { eps: 0.8, Tinf: 500 });
  E.definirTransitoire(e, { duree: 2000, pas: 100, Ti: 20 });
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  // référence du manuel : pièce isotherme. La pièce calculée ne l'est pas tout à fait (les bouts chauffent avant
  // le milieu) : au milieu, à 20 s, l'écart vaut 0,13 % ; ensuite moins de 0,1 %. Tolérance 0,15 % à 20 s.
  pres(aInstant(R, 20, 10, 1), 31.03, 'T à 20 s', 1.5e-3);
  [[100, 74.78], [500, 276.19], [1000, 445.23], [2000, 536.29]].forEach(([t, v]) => pres(aInstant(R, t, 10, 1), v, 'T à ' + t + ' s'));
});

test('manuel RDM – Éléments finis, TT NL2 : cylindre plein, rayonnement et convection sur la même face (transitoire)', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'tube', { Ri: 0, Re: 10, H: 1 }); e.type = 'THA'; e.thermo = mat(800, 8000, 400);
  E.poserCharge(e, 'rayonnement', '0-1s', { eps: 0.8, Tinf: 500 }); E.poserCharge(e, 'convection', '0-1s', { h: 100, Tf: 60 });
  assert.deepEqual(e.charges.map(c => c.type), ['rayonnement', 'convection'], 'les deux échanges se cumulent sur la même face');
  E.definirTransitoire(e, { duree: 1000, pas: 100, Ti: 20 });
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  // référence isotherme du manuel ; à 100 s, en pleine montée, le centre a 0,2 % de retard sur la moyenne : tolérance 0,25 %
  pres(aInstant(R, 100, 5, 0.5), 110.65, 'T à 100 s', 2.5e-3);
  pres(aInstant(R, 500, 5, 0.5), 194.73, 'T à 500 s'); pres(aInstant(R, 1000, 5, 0.5), 199.34, 'T à 1000 s');
});

test('rayonnement : refus clairs, rayonnement seul suffisant, description et fichier', () => {
  const e = tsnl1();
  assert.throws(() => E.poserCharge(e, 'rayonnement', '0-0s', { eps: 0, Tinf: 20 }), /émissivité/);
  assert.throws(() => E.poserCharge(e, 'rayonnement', '0-0s', { eps: 1.2, Tinf: 20 }), /émissivité/);
  assert.throws(() => E.poserCharge(e, 'rayonnement', '0-0s', { eps: 0.5, Tinf: -300 }), /zéro absolu/);
  const f = E.depuisFichierEf(E.versFichierEf(e)); assert.deepEqual(f.charges.find(c => c.type === 'rayonnement'), e.charges.find(c => c.type === 'rayonnement'));
  assert.ok(E.decrirePlaque(e).some(t => /Rayonnement ε = 0,8, milieu à 500 °C/.test(t)), E.decrirePlaque(e).join(' | '));
  // le rayonnement seul fixe la température : à l'équilibre, la pièce prend la température du milieu
  const g = E.plaqueVide(); E.choisirFormeEf(g, 'rectangle', { L: 100, H: 50 }); g.type = 'TH'; g.thermo = mat(1); E.poserCharge(g, 'rayonnement', '0-1s', { eps: 0.9, Tinf: 150 });
  assert.equal(E.manqueEf(g), ''); const R = E.resoudrePlaque(g); assert.ok(R.ok, R.message); pres(E.valeursPiece(R, 50, 25).T, 150, 'T = T∞');
});
