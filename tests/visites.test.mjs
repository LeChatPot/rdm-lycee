// Textes de la visite guidée et de l'accueil : une visite par page, tutoiement, étapes complètes.
// (Pas de calcul ici : ce test garde la règle 4 de CLAUDE.md, « tutoiement de l'élève ».)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { VISITES } from '../src/interface/visites.js';
import { adressesModules } from '../src/interface/modules.js';

const VOUVOIEMENT = /\b(vous|votre|vos|cliquez|choisissez|saisissez|ajoutez|utilisez)\b/i;

test('chaque page du menu Modules a sa visite guidée', () => {
  for (const p of adressesModules('index.html')) assert.ok(Array.isArray(VISITES[p.cle]) && VISITES[p.cle].length >= 6, p.cle);
  assert.deepEqual(Object.keys(VISITES).sort(), adressesModules('index.html').map(p => p.cle).sort());
});

test('les étapes sont complètes, au tutoiement, et la première accueille sans cible', () => {
  for (const [cle, etapes] of Object.entries(VISITES)) {
    assert.ok(!etapes[0].cible && /^Bienvenue/.test(etapes[0].titre), cle + ' : étape d\'accueil');
    etapes.forEach((e, i) => {
      const nom = `${cle}, étape ${i + 1}`;
      assert.ok(e.titre && e.texte, nom + ' : titre et texte');
      assert.match(e.texte, /[.!]$/, nom + ' : phrase terminée');
      assert.ok(!VOUVOIEMENT.test(e.titre + ' ' + e.texte + ' ' + (e.absente || '')), nom + ' : pas de vouvoiement');
      for (const s of [].concat(e.cible || [], e.secours || [])) assert.equal(typeof s, 'string', nom + ' : sélecteur');
      if (e.secours) assert.ok(e.cible && e.absente, nom + ' : une zone de secours va avec une cible et la phrase « absente »');
      assert.ok(e.texte.length <= 260, nom + ' : texte court (' + e.texte.length + ' caractères)');
    });
  }
});
