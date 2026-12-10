// =====================================================================
// Menu « Modules » (src/interface/modules.js) : adresses relatives des
// sept pages, nommage de dist/ ou nommage renommé « RDM_Lycee_… ».
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { adressesModules } from '../src/interface/modules.js';

test('menu Modules : sept pages, adresses de dist/ (GitHub Pages, clé USB)', () => {
  for (const chemin of ['/rdm-lycee/', '/rdm-lycee/index.html', '/C:/cle/dist/thermique.html', '']) {
    const a = adressesModules(chemin);
    assert.equal(a.length, 7);
    assert.deepEqual(a.map(p => p.adresse), ['index.html', 'ossatures.html', 'ossatures_3d.html', 'sections.html', 'elements_finis.html', 'thermique.html', 'pont_thermique.html']);
  }
});
test('menu Modules : une page renommée « RDM_Lycee_… » mène aux autres pages renommées', () => {
  const a = adressesModules('/moodle/RDM_Lycee_Ossatures.html');
  assert.equal(a.find(p => p.cle === 'section').adresse, 'RDM_Lycee_Sections.html'); // même nom que vers_section.js
  assert.equal(a.find(p => p.cle === 'ossature3d').adresse, 'RDM_Lycee_Ossatures_3D.html'); // même nom que ossature/boites.js
  assert.ok(a.every(p => /^RDM_Lycee_\w+\.html$/.test(p.adresse)));
});
