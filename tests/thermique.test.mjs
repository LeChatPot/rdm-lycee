// =====================================================================
// Thermique – paroi multicouche : formules R = e/λ, U = 1/RT, φ = U·ΔT,
// et comparaison à RDM 7 Éléments finis (calculs du 24/11/2026).
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerParoi, ecart, TYPES_PAROI } from '../src/thermique/paroi.js';
import { CONDUCTIVITES } from '../src/thermique/materiaux.js';
import * as E from '../src/thermique/etude.js';

const proche = (a, b, q, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${q} : ${a} au lieu de ${b}`);

test('mur béton 20 cm + laine de roche 14 cm + plâtre : calcul à la main', () => {
  const r = calculerParoi({ Ti: 19, Te: -5, Rsi: 0.13, Rse: 0.04, couches: [{ e: 0.013, lambda: 0.25 }, { e: 0.14, lambda: 0.042 }, { e: 0.2, lambda: 2 }] });
  // R = 0,052 + 3,33333 + 0,1 ; RT = 3,65533 ; U = 0,27357 ; φ = 6,56575
  proche(r.somme, 3.4853333, 'ΣR', 1e-6); proche(r.RT, 3.6553333, 'RT', 1e-6); proche(r.U, 0.2735729, 'U', 1e-6); proche(r.phi, 6.5657487, 'φ', 1e-6);
  proche(r.Tsi, 19 - 6.5657487 * 0.13, 'Tsi', 1e-6); proche(r.Tse, -5 + 6.5657487 * 0.04, 'Tse', 1e-6);
  assert.equal(r.T.length, 4); proche(r.epaisseur, 0.353, 'épaisseur', 1e-9);
});

test('toiture isolée : même flux que RDM 7 Éléments finis (1,37533508 W/m²)', () => {
  // cellulose 37,3 cm, λ = 0,038 ; 292,15 K et 278,65 K imposés aux faces
  const r = calculerParoi({ Ti: 292.15, Te: 278.65, Rsi: 0, Rse: 0, couches: [{ e: 0.373, lambda: 0.038 }] });
  proche(r.phi, 1.37533508401, 'φ', 1e-6);
});

test('l\'ordre des couches change les températures, pas U', () => {
  const p = { Ti: 20, Te: 0, Rsi: 0.13, Rse: 0.04 }, b = { e: 0.2, lambda: 2 }, i = { e: 0.1, lambda: 0.04 };
  const iti = calculerParoi({ ...p, couches: [i, b] }), ite = calculerParoi({ ...p, couches: [b, i] });
  proche(iti.U, ite.U, 'U', 1e-12); assert.ok(ite.T[1] > iti.T[1] + 10, 'béton chaud en ITE, froid en ITI');
  assert.equal(calculerParoi({ ...p, couches: [] }).ok, false); proche(ecart(2, 1), -0.5, 'écart', 1e-12);
});

test('bibliothèque : valeurs positives, paragraphe de la source, pas de doublon', () => {
  CONDUCTIVITES.forEach(m => assert.ok(m.lambda > 0 && /^2\.\d/.test(m.par) && m.groupe, m.nom));
  assert.equal(new Set(CONDUCTIVITES.map(m => m.nom)).size, CONDUCTIVITES.length);
  assert.deepEqual([TYPES_PAROI.mur.Rsi, TYPES_PAROI.plafond.Rsi, TYPES_PAROI.plancher.Rsi], [0.13, 0.1, 0.17]);
});

test('étude : couches, ordre, comparaison, fichier', () => {
  const e = E.etudeThermiqueVide();
  const a = E.ajouterCouche(e, 0, 'Plâtre', 0.013, 0.25), b = E.ajouterCouche(e, 0, 'Laine', 0.14, 0.042);
  E.deplacerCouche(e, 0, b.id, -1); assert.deepEqual(e.parois[0].couches.map(c => c.nom), ['Laine', 'Plâtre']);
  assert.throws(() => E.deplacerCouche(e, 0, b.id, -1), /au bord/);
  E.comparer(e, true); assert.equal(e.parois[1].couches.length, 2); assert.notEqual(e.parois[1].couches[0].id, b.id);
  E.modifierCouche(e, 1, e.parois[1].couches[0].id, 'Laine', 0.2, 0.042);
  proche(e.parois[0].couches[0].e, 0.14, 'A inchangée', 1e-12);
  E.definirAmbiances(e, 'mur', 19, -5, 0.13, 0.04);
  const f = E.lireEtudeThermique(JSON.stringify(e));
  assert.equal(calculerParoi(E.pourCalcul(f, 1)).U, calculerParoi(E.pourCalcul(e, 1)).U); assert.equal(f.comparer, true);
  E.supprimerCouche(e, 0, a.id); assert.equal(e.parois[0].couches.length, 1);
  assert.throws(() => E.ajouterCouche(e, 0, '', 0.1, 1), /nom de la couche/); assert.throws(() => E.ajouterCouche(e, 0, 'x', 0, 1), /plus grande que 0/); assert.throws(() => E.ajouterCouche(e, 0, 'x', 1, NaN), /λ/);
  assert.throws(() => E.lireEtudeThermique('x'), /lisible/); assert.throws(() => E.lireEtudeThermique('{}'), /Thermique/);
  assert.throws(() => E.lireEtudeThermique(JSON.stringify({ ...e, Ti: 'a' })), /abîmé/);
});
