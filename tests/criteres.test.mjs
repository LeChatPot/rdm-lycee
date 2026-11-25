// =====================================================================
// Comparaison A / B : meilleur par critère, égalité, données manquantes.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparerCriteres, texteEcart, bilanCriteres } from '../src/modele/criteres.js';
import D from '../src/modele/index.js';
import * as P from '../src/pont/etude.js';

const t = String;
test('meilleur par critère, dans le bon sens, en valeur absolue ou avec le signe', () => {
  const l = comparerCriteres([{ nom: 'Flèche', a: -4.9, b: -2.4, sens: 'min', texte: t, mieux: 'plus rigide' }, { nom: 'R', a: 3, b: 2, sens: 'max', texte: t }, { nom: 'T', a: -5, b: 1, sens: 'max', texte: t, signe: true },
    { nom: 'Mf', a: 1, b: 2, sens: null, texte: t }, { nom: 'x', a: 100, b: 101.5, sens: 'min', texte: t }, { nom: 'y', a: null, b: 2, sens: 'min', texte: t }, { nom: 'z', a: NaN, b: 2, sens: 'min', texte: t }, { nom: 'c', a: -3, b: 2, sens: 'min', texte: t, signe: true }]);
  assert.deepEqual(l.map(q => q.meilleur), ['B', 'A', 'B', null, '=', null, null, 'A']);
  assert.equal(l[5].texteA, '—'); assert.equal(l[2].difference, '+6'); assert.equal(texteEcart(l[0].ecart), '−51 %'); assert.equal(texteEcart(l[3].ecart), '+100 %'); assert.equal(texteEcart(null), ''); assert.equal(texteEcart(Infinity), 'nouveau'); assert.equal(texteEcart(0), '0 %');
});
test('bilan : pas de gagnant global quand les critères se contredisent', () => {
  const c = (a, b) => comparerCriteres([{ nom: 'Flèche', a: a[0], b: b[0], sens: 'min', texte: t, mieux: 'plus rigide' }, { nom: 'Masse', a: a[1], b: b[1], sens: 'min', texte: t, mieux: 'plus légère' }]);
  assert.equal(bilanCriteres(c([4, 10], [2, 14]), 'A', 'B'), 'A : mieux pour masse (plus légère). B : mieux pour flèche (plus rigide). À toi de choisir selon ce qui compte le plus.');
  assert.equal(bilanCriteres(c([4, 10], [2, 8]), 'A', 'B'), 'B : meilleur choix pour flèche (plus rigide), masse (plus légère).');
  assert.equal(bilanCriteres(c([4, 10], [2, 10]), 'A', 'B'), 'B : meilleur choix pour flèche (plus rigide). Presque égal sur le reste.');
  assert.equal(bilanCriteres(c([4, 10], [4, 10]), 'A', 'B'), 'Mêmes résultats sur les critères comparés.'); assert.equal(bilanCriteres([], 'A', 'B'), 'Rien à comparer pour l\'instant.');
});
test('masse de la poutre : IPE 200 de 4 m, A = 28,48 cm² (NF EN 10365), ρ = 7850 kg/m³', () => {
  assert.ok(Math.abs(D.massePoutre(D.EXEMPLES[0].creer()) - 28.48e-4 * 7850 * 4) < 0.01 * 28.48e-4 * 7850 * 4);
});
test('pont thermique : référence A gardée dans le fichier', () => {
  const e = P.etudePontVide(); P.garderReference(e, { titre: 'ITI', phi: 34.6, psi: 0.889, Tmin: 10.8, fRsi: 0.66, autre: 1 });
  assert.deepEqual(P.lireEtudePont(JSON.stringify(e)).reference, { titre: 'ITI', phi: 34.6, psi: 0.889, Tmin: 10.8, fRsi: 0.66 });
  P.garderReference(e, { phi: 'x' }); assert.equal(e.reference.phi, null); P.garderReference(e, null); assert.equal(e.reference, null);
});
