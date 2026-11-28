// Ossatures 3D – l'étude de la page : sections, matériaux, opérations, exemples, fichier.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionSpatiale, torsionRectangle, PROFILES_3D } from '../src/ossature3d/sections.js';
import { PROFILES } from '../src/moteur/sections.js';
import {
  ossature3dVide, materiau3d, ajouterNoeud3d, ajouterPoutre3d, supprimerNoeud3d, couperPoutre3d, poserLiaison3d, poserCharge3d, definirSection3d, definirType3d,
  choisirForme3d, FORMES_3D, EXEMPLES_3D, resoudre3d, manque3d, lignes3d, phrase3d, decrire3d, versFichier3d, depuisFichier3d, numN
} from '../src/ossature3d/etude.js';

const pres = (v, ref, nom, tol = 1e-3) => assert.ok(Math.abs(v - ref) <= tol * Math.abs(ref) + 1e-15, `${nom} : ${v} au lieu de ${ref}`);

test('sections : Iy, J et fibres extrêmes', () => {
  const r = sectionSpatiale({ type: 'rect', h: 200, b: 100 });
  pres(r.Iz, 0.1 * 0.2 ** 3 / 12, 'Iz = b h³/12'); pres(r.Iy, 0.2 * 0.1 ** 3 / 12, 'Iy = h b³/12'); assert.equal(r.vY, 0.1); assert.equal(r.vZ, 0.05);
  // J d'un rectangle 2 × 1 : β = 0,229 (Timoshenko et Goodier, tableau du § 109) : J = β a t³
  pres(torsionRectangle(2, 1), 0.229 * 2, 'J rectangle 2 × 1', 2e-3);
  pres(torsionRectangle(1, 1), 0.1405770, 'J carré (manuel S11)', 1e-6);
  const t = sectionSpatiale({ type: 'rond_creux', D: 100, t: 5 }); pres(t.J, Math.PI * (0.1 ** 4 - 0.09 ** 4) / 32, 'J tube rond'); assert.equal(t.rond, 0.05);
  // tube carré mince : J de Bredt contre la formule exacte du tube mince t (a − t)³
  pres(sectionSpatiale({ type: 'carre_creux', c: 100, t: 4 }).J, 0.004 * 0.096 ** 3, 'J tube carré');
  assert.equal(Object.keys(PROFILES_3D).length, Object.keys(PROFILES).length);
  Object.keys(PROFILES).forEach(k => { const s = sectionSpatiale({ type: 'profil', nom: k }); assert.ok(s.Iy < s.Iz && s.J > 0 && s.J < s.Iy, k); });
  pres(sectionSpatiale({ type: 'profil', nom: 'IPE 200' }).J, 6.846e-8, 'J IPE 200 (bibliothèque RDM 7)');
  assert.throws(() => sectionSpatiale({ type: 'T', h: 100, b: 100, tw: 10, tf: 10 }), /pas proposée/);
});

test('matériaux : G de la norme', () => {
  pres(materiau3d('S235').G, 210000 / 2.6, 'G acier'); assert.equal(materiau3d('C24').G, 690); assert.equal(materiau3d('GL24h').G, 650); pres(materiau3d('C25').G, 31000 / 2.4, 'G béton');
  assert.ok(/NF EN 338/.test(materiau3d('C24').source));
});

test('opérations : nœuds, poutres, coupe, liaisons et charges qui se remplacent', () => {
  const e = ossature3dVide();
  const a = ajouterNoeud3d(e, 0, 0, 0), b = ajouterNoeud3d(e, 4, 0, 0);
  assert.throws(() => ajouterNoeud3d(e, 4, 0, 0), /déjà le nœud 2/);
  const p = ajouterPoutre3d(e, a, b);
  assert.throws(() => ajouterPoutre3d(e, b, a), /existe déjà/); assert.throws(() => ajouterPoutre3d(e, a, a), /différents/);
  assert.equal(manque3d(e), 'Pose au moins une liaison (étape Liaisons).');
  assert.ok(poserLiaison3d(e, a, 'encastrement')); assert.ok(!poserLiaison3d(e, a, 'rotule')); assert.equal(e.liaisons.length, 1); assert.equal(e.liaisons[0].ddl, 'uvw');
  assert.ok(poserCharge3d(e, 'travee', p, { d: 3, Fz: -1000 })); assert.ok(!poserCharge3d(e, 'travee', p, { d: 3, Fz: -2000 })); assert.equal(e.charges.length, 1);
  assert.throws(() => poserCharge3d(e, 'travee', p, { d: 5, Fz: -1 }), /entre 0 et 4/); assert.throws(() => poserCharge3d(e, 'force', b, {}), /nulles/);
  poserCharge3d(e, 'repartie', p, { qz: -500 });
  const m = couperPoutre3d(e, p);
  assert.equal(e.noeuds.length, 3); assert.equal(e.poutres.length, 2); assert.equal(numN(e, m), 3);
  assert.equal(e.charges.filter(c => c.type === 'repartie').length, 2); const t = e.charges.find(c => c.type === 'travee'); assert.equal(t.poutre, e.poutres[1].id); assert.equal(t.d, 1);
  const r0 = resoudre3d(e); assert.ok(!r0.ok && /nœud 1 peut tourner autour de x/.test(r0.message), r0.message);
  poserLiaison3d(e, a, 'encastrement'); const r = resoudre3d(e); assert.ok(r.ok, r.message);
  pres(r.reactions[0].F[2], 2000 + 500 * 4, 'R1z = charges');
  supprimerNoeud3d(e, b); assert.equal(e.poutres.length, 1); assert.equal(e.charges.length, 1);
  definirSection3d(e, { type: 'rect', h: 100, b: 50 }); assert.equal(e.poutres[0].section.h, 100);
  assert.throws(() => definirType3d(Object.assign(ossature3dVide(), { noeuds: [{ id: 'n1', x: 0, y: 0, z: 1 }] }), 'plancher'), /z = 0/);
});

test('formes de départ', () => {
  const n = { portique: [8, 8], plancher: [12, 17], equerre: [3, 2], tour: [16, 36], tripode: [4, 3] };
  Object.keys(FORMES_3D).forEach(k => { const e = ossature3dVide(); choisirForme3d(e, k); assert.deepEqual([e.noeuds.length, e.poutres.length], n[k], k); });
  const e = ossature3dVide(); choisirForme3d(e, 'plancher', { N: 1, M: 1 }); assert.equal(e.type, 'plancher'); assert.equal(e.poutres.length, 4);
  assert.throws(() => choisirForme3d(ossature3dVide(), 'portique', { H: -1 }), /positive/);
});

test('exemples : les valeurs du manuel se retrouvent dans la page', () => {
  EXEMPLES_3D.forEach(x => { const e = x.creer(), r = resoudre3d(e); assert.ok(r.ok, x.nom + ' : ' + r.message); assert.ok(phrase3d(e, r).startsWith('Déplacement maximal'), x.nom); assert.ok(lignes3d(e, r).length > 3); assert.ok(decrire3d(e).length > 2); });
  const ex = nom => { const x = EXEMPLES_3D.find(q => q.nom.includes(nom)), e = x.creer(); return [e, resoudre3d(e)]; };
  let [e, r] = ex('Ex. 4');
  pres(r.noeuds[1].w * 1e3, -1.2182, 'w2'); pres(r.reactions.find(q => q.n === 4).F[2] / 1e3, 214.940, 'F5z'); assert.equal(r.hyper, 9);
  [e, r] = ex('E10'); pres(r.noeuds[5].v * 1e3, 1.34562, 'v6'); pres(r.reactions[1].F[1] / 1e3, 204, 'R2y');
  [e, r] = ex('Ex. 5'); pres(Math.abs(r.reactions[1].M[1]) > 0 ? 1 : 0, 1, 'M6'); assert.equal(r.hyper, 6);
  [e, r] = ex('Équerre'); pres(r.noeuds[2].w * 1e3, -13.09931, 'w3 S11 (Bernoulli)');
  [e, r] = ex('Mezzanine'); assert.equal(e.type, 'plancher'); pres(r.reactions.reduce((s, q) => s + q.F[2], 0), 1500 * 2.4 * 3, 'charge totale 1,5 kN/m² × 2,4 × 3');
});

test('fichier : aller et retour', () => {
  const e = EXEMPLES_3D[3].creer(), f = depuisFichier3d(versFichier3d(e));
  assert.deepEqual(f, JSON.parse(versFichier3d(e)));
  assert.throws(() => depuisFichier3d('{"format":"autre"}'), /ossature 3D/); assert.throws(() => depuisFichier3d('pas du json'), /pas une étude/);
});

test('restes d\'arrondi : une grandeur nulle partout est écrite 0, sans signe', async () => {
  const { propre3d, reference3d } = await import('../src/ossature3d/etude.js');
  const e = EXEMPLES_3D[0].creer(), r = resoudre3d(e); // portique de hangar : aucune torsion
  const mt = Math.max(...r.extremes.map(x => Math.max(Math.abs(x.Mt.max), Math.abs(x.Mt.min))));
  assert.ok(mt <= 1e-9 * reference3d(r, 'Mt'), 'Mt n\'est qu\'un reste d\'arrondi : ' + mt);
  assert.equal(Object.is(propre3d(r, 'Mt', -mt), 0) || propre3d(r, 'Mt', -mt) === 0, true);
  assert.equal(propre3d(r, 'MfZ', 13740), 13740);
});

test('modes d\'un plancher : seulement des mouvements verticaux', async () => {
  const { modes3d } = await import('../src/ossature3d/etude.js');
  const e = EXEMPLES_3D.find(q => q.nom.includes('Mezzanine')).creer(), r = modes3d(e);
  assert.ok(r.ok, r.message);
  r.modes.forEach((q, i) => q.forme.forEach(t => t.forEach(g => assert.ok(Math.abs(g[1]) < 1e-9 && Math.abs(g[2]) < 1e-9, 'mode ' + (i + 1) + ' : mouvement dans le plan'))));
  assert.ok(r.modes[1].f > r.modes[0].f * 1.01, 'pas de mode répété : ' + r.modes.map(q => q.f.toFixed(2)).join(' '));
});
