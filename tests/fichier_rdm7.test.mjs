// =====================================================================
// Fichiers de RDM 7 – Flexion (.fle). Les fichiers de tests/donnees/ ont
// été enregistrés par RDM 7.04 ; les résultats attendus viennent de sa
// notice (24/11/2026). Tolérance 0,1 %.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import D from '../src/modele/index.js';

const fle = nom => new TextDecoder('windows-1252').decode(readFileSync(new URL('donnees/' + nom, import.meta.url)));
const proche = (a, b, quoi) => assert.ok(Math.abs(a - b) <= 1e-3 * Math.abs(b), `${quoi} : ${a} au lieu de ${b}`);

test('étude RDM 7 avec toutes les liaisons et charges : mêmes résultats que sa notice', () => {
  const { etude: e, avertissements } = D.lireFle(fle('toutes_liaisons.fle'));
  assert.deepEqual(avertissements, []);
  assert.equal(e.noeuds.length, 9); assert.equal(e.liaisons.length, 8); assert.equal(e.charges.length, 4); assert.equal(e.materiau.rho, 8000);
  assert.deepEqual(e.liaisons.map(l => l.type).sort(), ['appui', 'deplacement', 'encastrement', 'pente_nulle', 'ressort_r', 'ressort_v', 'rotation', 'rotule']);
  const r = D.resoudre(e); assert.equal(r.etat, 'ok', r.message);
  [[1, 'Fy', -417.66], [1, 'Mz', -497.66], [3, 'Fy', 1111.29], [4, 'Fy', 5699.67], [5, 'Mz', 18309.91], [6, 'Fy', 11231.70], [7, 'Mz', 4721.81], [9, 'Mz', 11287.17]]
    .forEach(([k, g, v]) => proche(r.noeuds[k - 1].reaction[g], v, 'nœud ' + k + ' ' + g));
  proche(r.extrema.Mf.max, 11774.17, 'Mf max'); proche(r.extrema.Mf.min, -14840.65, 'Mf min');
  proche(r.extrema.v.min, -0.1265, 'flèche min'); proche(r.sigmaMax, 623.31e6, 'contrainte max');
  proche(r.noeuds[6].gauche.Mf, 3244.32, 'Mf 7 gauche'); proche(r.noeuds[6].droite.Mf, -1477.49, 'Mf 7 droite');
});

test('exemple 1 enregistré par RDM 7 : section et réactions', () => {
  const { etude: e } = D.lireFle(fle('exemple1.fle')), r = D.resoudre(e);
  assert.deepEqual(e.section, { type: 'rect', h: 60, b: 50 });
  proche(r.noeuds[1].reaction.Fy, 15133.93, 'F2y'); proche(r.noeuds[5].reaction.Mz, -613.02, 'M6z');
});

test('écriture : relue à l\'identique, au format exact de RDM 7', () => {
  for (const nom of ['toutes_liaisons.fle', 'exemple1.fle']) {
    const a = D.lireFle(fle(nom)).etude, t = D.ecrireFle(a, nom, '24/11/2026'), b = D.lireFle(t).etude;
    const simple = q => JSON.stringify([q.noeuds.map(n => n.x), q.section, q.materiau, q.g, q.liaisons.map(l => [l.type, D.numero(q, l.noeud), l.valeur]).sort(), q.charges.map(c => [c.type, c.Fy, c.Mz, c.p1, c.p2])]);
    assert.equal(simple(b), simple(a));
    // les blocs nœuds, matériau, charges sont mot pour mot ceux de RDM 7
    const bloc = (x, d, f) => x.replace(/\r/g, '').split(d)[1].split(f)[0];
    for (const [d, f] of [['$materiau', '$noeuds'], ['$noeuds', '$sections'], ['$gpesanteur', '$fin']]) assert.equal(bloc(t, d, f), bloc(fle(nom), d, f), nom + ' ' + d);
    const tri = x => bloc(x, '$liaisons', '$gpesanteur').trim().split('\n').sort(); assert.deepEqual(tri(t), tri(fle(nom)));
  }
  assert.equal(D.octetsFle('é')[0], 0xE9);
});

test('charges cumulées par RDM 7 : additionnées, avec un avertissement', () => {
  const t = fle('exemple1.fle').replace(/(nodale 5 .*)/, '$1\n$1').replace(/(trapeze 1 3 .*)/, '$1\n$1');
  const { etude: e, avertissements: a } = D.lireFle(t);
  assert.equal(a.length, 2); assert.match(a[0], /additionnées/);
  assert.equal(e.charges.find(c => c.type === 'force').Fy, -10000); assert.equal(e.charges.find(c => c.type === 'uniforme').p1, -40000);
});

test('fichiers refusés avec un message clair', () => {
  const t = fle('exemple1.fle');
  assert.throws(() => D.lireFle('bonjour'), /pas une étude de RDM 7/);
  assert.throws(() => D.lireFle(t.replace('$sections\r\n1', '$sections\r\n2')), /plusieurs sections/);
  assert.throws(() => D.lireFle(t.replace('sup 2 2', 'xyz 2 2')), /liaison que ce logiciel/);
  assert.throws(() => D.lireFle(t.replace('nodale 5', 'inconnue 5')), /charge que ce logiciel/);
  assert.throws(() => D.lireFle(t.replace('$SI unites', '$autre')), /unités SI/);
  assert.throws(() => D.lireFle(t.replace('mod 2.0', 'mod x')), /illisible/);
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1]); assert.throws(() => D.ecrireFle(e, 'a.fle', ''), /section droite/);
  D.creerNoeuds(e, Array.from({ length: 16 }, (_, i) => i)); assert.throws(() => D.ecrireFle(e, 'a.fle', ''), /15 nœuds/);
});
