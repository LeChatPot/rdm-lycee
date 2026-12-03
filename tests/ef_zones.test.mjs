// Éléments finis, thermique en plusieurs matériaux (zones d'un autre matériau dans la pièce).
// Références :
//  - manuel RDM – Éléments finis (Y. Debard, IUT du Mans), exercice TS L2 : paroi cylindrique en deux couches,
//    Ri = 100, interface 250, Re = 300 mm, λ1 = 100 et λ2 = 50 W/(m·K), convection hi = 120 W/(m²·K) à 100 °C
//    et he = 50 W/(m²·K) à 20 °C ; résultats publiés Ti = 59,052 ; Tm = 54,550 ; Te = 52,758 °C ; φri = 4913,72 W/m²
//    (ce sont aussi les valeurs exactes : résistances en série ln(r2/r1)/(2πλ) d'une paroi cylindrique) ;
//  - mur plan en couches, températures imposées : T affine par couche, φ = ΔT / Σ(e/λ) (RDM thermique classique) ;
//  - exercice TS L8 du même manuel (mur brique, plâtre, isolant ; référence 17,5 W/m²) : le flux exact est
//    entre les bornes rigoureuses de la résistance (plans isothermes et adiabatiques), 17,18 et 17,46 W/m²
//    (voir tests/pont.test.mjs, même cas calculé par la page Pont thermique).
// Tolérance 0,1 % sauf mention.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ef/etude.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const mat = (nom, lambda, rho, cp) => ({ nom, lambda, rho: rho || 0, cp: cp || 0 });

function tsl2() {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'tube', { Ri: 100, Re: 300, H: 20 }); e.type = 'THA'; e.thermo = Object.assign({ code: '' }, mat('Couche 1', 100));
  E.ajouterZoneEf(e, { x: 250, y: 0, b: 50, h: 20 }, mat('Couche 2', 50));
  E.poserCharge(e, 'convection', '0-3s', { h: 120, Tf: 100 }); E.poserCharge(e, 'convection', '0-1s', { h: 50, Tf: 20 });
  return e;
}

test('manuel RDM – Éléments finis, TS L2 : paroi cylindrique en deux couches', () => {
  const R = E.resoudrePlaque(tsl2()), T = x => E.valeursPiece(R, x, 10).T;
  assert.ok(R.ok, R.message);
  pres(T(100), 59.052, 'Ti'); pres(T(250), 54.550, 'Tm (interface)'); pres(T(300), 52.758, 'Te');
  const ent = R.entrees.find(z => z.sur === '0-3s'); pres(ent.W / ent.S, 4913.72, 'φri');
  // valeurs exactes (résistances en série, par radian et par mètre de hauteur)
  const Rt = 1 / (120 * 0.1) + Math.log(2.5) / 100 + Math.log(1.2) / 50 + 1 / (50 * 0.3), q = 80 / Rt;
  pres(T(100), 100 - q / 12, 'Ti exacte'); pres(T(250), 100 - q / 12 - q * Math.log(2.5) / 100, 'Tm exacte');
});

test('mur plan en trois couches, températures imposées : T affine par couche, φ = ΔT / Σ(e/λ)', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L: 300, H: 100 }); e.type = 'TH'; e.epaisseur = 1000; e.thermo = Object.assign({ code: '' }, mat('Béton', 2));
  E.ajouterZoneEf(e, { x: 200, y: 0, b: 80, h: 100 }, mat('Isolant', 0.04)); E.ajouterZoneEf(e, { x: 280, y: 0, b: 20, h: 100 }, mat('Plâtre', 0.4));
  E.poserBlocage(e, '0-3s', 'T', 20); E.poserBlocage(e, '0-1s', 'T', -5);
  const R = E.resoudrePlaque(e), Rs = 0.2 / 2 + 0.08 / 0.04 + 0.02 / 0.4, phi = 25 / Rs, T = x => E.valeursPiece(R, x, 50).T;
  pres(T(200), 20 - phi * 0.1, 'T entre béton et isolant'); pres(T(280), 20 - phi * (0.1 + 2), 'T entre isolant et plâtre');
  pres(T(100), 20 - phi * 0.05, 'T au milieu du béton'); pres(T(240), 20 - phi * (0.1 + 1), 'T au milieu de l’isolant');
  const ent = R.entrees.find(z => z.sur === '0-3s'); pres(ent.W / ent.S, phi, 'densité de flux');
});

test('manuel RDM – Éléments finis, TS L8 : mur brique, plâtre, isolant', () => {
  const e = E.EXEMPLES_EF.find(q => q.nom.startsWith('Mur brique')).creer(), R = E.resoudrePlaque(e);
  const q = R.entrees.find(z => z.sur === '0-3s').W / 0.25;
  assert.ok(q > 17.18 && q < 17.46, q + ' W/m² entre les bornes rigoureuses');
  pres(q, 17.5, 'référence (0,5 % : elle est elle-même approchée)', 5e-3);
  pres(q, 17.4234, 'même valeur que la page Pont thermique (17,42 W/m²)', 1e-3);
});

test('une zone du même matériau ne change rien ; zones et régime transitoire', () => {
  const base = () => { const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L: 200, H: 100 }); e.type = 'TH'; e.epaisseur = 1000; e.thermo = Object.assign({ code: '' }, mat('Béton', 1.75, 2300, 1000)); E.poserCharge(e, 'convection', '0-3s', { h: 7.7, Tf: 20 }); E.poserBlocage(e, '0-1s', 'T', 0); return e; };
  const a = base(), b = base(); E.ajouterZoneEf(b, { x: 50, y: 20, b: 60, h: 50 }, mat('Béton', 1.75, 2300, 1000));
  const ra = E.resoudrePlaque(a), rb = E.resoudrePlaque(b);
  pres(rb.entrees.find(z => z.sur === '0-3s').W, ra.entrees.find(z => z.sur === '0-3s').W, 'chaleur reçue'); pres(rb.masse, ra.masse, 'masse');
  E.definirTransitoire(a, { duree: 3600, pas: 20, Ti: 10 }); E.definirTransitoire(b, { duree: 3600, pas: 20, Ti: 10 });
  pres(E.valeursPiece(E.resoudrePlaque(b), 100, 50).T, E.valeursPiece(E.resoudrePlaque(a), 100, 50).T, 'transitoire : T au centre après 1 h');
  E.modifierZoneEf(b, b.zones[0].id, { rho: 0 }); assert.match(E.manqueEf(b), /zone 1/);
});

test('zones : refus clairs, modification, suppression, fichier, description, masse', () => {
  const e = tsl2();
  assert.throws(() => E.ajouterZoneEf(e, { x: 250, y: 0, b: 80, h: 20 }, mat('Trop large', 1)), /entièrement dans la pièce/);
  assert.throws(() => E.ajouterZoneEf(e, { x: 120, y: 0, b: 0, h: 20 }, mat('Vide', 1)), /plus grandes que 0/);
  assert.throws(() => E.ajouterZoneEf(e, { x: 120, y: 0, b: 10, h: 20 }, mat('Sans λ', 0)), /conductivité/);
  assert.throws(() => E.ajouterZoneEf(e, { x: 120, y: 0, b: 10, h: NaN }, mat('Trou', 1)), /manque/);
  const id = e.zones[0].id;
  assert.throws(() => E.modifierZoneEf(e, id, { b: 60 }), /entièrement/); assert.equal(e.zones[0].b, 50, 'zone inchangée après un refus');
  E.modifierZoneEf(e, id, { materiau: E.THERMO_EF[0] }); assert.equal(e.zones[0].thermo.code, E.THERMO_EF[0]);
  E.modifierZoneEf(e, id, { lambda: 50 }); assert.match(e.zones[0].thermo.nom, /modifié/);
  const f = E.depuisFichierEf(E.versFichierEf(e)); assert.deepEqual(f.zones.map(z => [z.x, z.y, z.b, z.h, z.thermo.lambda]), [[250, 0, 50, 20, 50]]);
  assert.ok(E.decrirePlaque(e).some(t => t.startsWith('Autres matériaux : Zone 1 : ')));
  assert.match(E.annoncerPlaque(f, e) || 'rien', /rien/); const g = E.depuisFichierEf(E.versFichierEf(e)); E.supprimerZoneEf(g, g.zones[0].id); assert.equal(E.annoncerPlaque(e, g), 'Données modifiées');
  // masse d'une pièce plane : 200 × 100 × 10 mm de ρ = 1000, dont 50 × 40 de ρ = 3000
  const p = E.plaqueVide(); E.choisirFormeEf(p, 'rectangle', { L: 200, H: 100 }); p.type = 'TH'; p.thermo = Object.assign({ code: '' }, mat('A', 1, 1000, 1)); E.ajouterZoneEf(p, { x: 0, y: 0, b: 50, h: 40 }, mat('B', 1, 3000, 1)); E.poserBlocage(p, '0-3s', 'T', 0); E.poserBlocage(p, '0-1s', 'T', 1);
  pres(E.resoudrePlaque(p).masse, (200 * 100 * 1000 + 50 * 40 * 2000) * 10 * 1e-9, 'masse');
});
