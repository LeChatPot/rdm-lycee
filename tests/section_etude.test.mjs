// Sections dessinées – étude : formes, points, trous, décomposition, fichier, envoi vers Flexion et Ossatures.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/section/etude.js';
import { caracteristiques, verifierSection } from '../src/section/geometrie.js';
import { calculerSection, contraintes } from '../src/section/torsion.js';
import { section, PROFILES } from '../src/moteur/sections.js';
import D from '../src/modele/index.js';

const pres = (v, r, n, t = 1e-9) => assert.ok(Math.abs(v - r) <= t * Math.abs(r) + 1e-12, `${n} : ${v} au lieu de ${r}`);

test('formes toutes prêtes : valables, et égales aux formules du moteur', () => {
  const e = E.sectionVide(); Object.keys(E.FORMES_SECTION).forEach(k => { E.choisirForme(e, k); assert.equal(verifierSection(e), '', k); assert.ok(caracteristiques(e).Iz > 0); });
  const meme = (k, p, d) => { E.choisirForme(e, k, p); const c = caracteristiques(e), s = section(d); pres(c.A, s.A * 1e6, k + ' A'); pres(c.Iz, s.Iz * 1e12, k + ' Iz'); pres(c.haut, s.vsup * 1e3, k + ' vsup'); pres(c.bas, s.vinf * 1e3, k + ' vinf'); };
  meme('rect', { b: 75, h: 200, r: 0 }, { type: 'rect', b: 75, h: 200 }); meme('rond', { D: 60 }, { type: 'rond', D: 60 }); meme('tube_rond', { D: 80, t: 5 }, { type: 'rond_creux', D: 80, t: 5 }); meme('tube', { b: 60, h: 100, t: 5, r: 0 }, { type: 'rect_creux', b: 60, h: 100, t: 5 }); meme('I', { h: 200, b: 100, tw: 6, tf: 9, r: 0 }, { type: 'I', h: 200, b: 100, tw: 6, tf: 9 }); meme('T', { h: 150, b: 100, tw: 10, tf: 15, r: 0 }, { type: 'T', h: 150, b: 100, tw: 10, tf: 15 }); meme('U', { h: 60, b: 100, tw: 6, tf: 8, r: 0 }, { type: 'U', h: 60, b: 100, tw: 6, tf: 8 }); meme('I2', { h: 200, bs: 100, tfs: 9, bi: 140, tfi: 10, tw: 6, r: 0 }, { type: 'I_inegales', h: 200, bs: 100, tfs: 9, bi: 140, tfi: 10, tw: 6 });
  Object.keys(PROFILES).forEach(n => { E.choisirProfil(e, n); assert.equal(verifierSection(e), '', n); pres(caracteristiques(e).A, PROFILES[n][5] * 100, n, 1e-3); pres(caracteristiques(e).Iz, PROFILES[n][6] * 1e4, n, 1.5e-3); });
  assert.throws(() => E.choisirForme(e, 'rect', { b: 0, h: 1 }), /plus grande que 0/); assert.throws(() => E.choisirForme(e, 'tube', { b: 10, h: 10, t: 6, r: 0 }), /épaisseur/); assert.throws(() => E.choisirForme(e, 'I', { h: 20, b: 100, tw: 6, tf: 15, r: 0 }), /impossibles/);
});
test('points, trous, transformations', () => {
  const e = E.sectionVide(); assert.throws(() => E.ajouterTrou(e, 'cercle'), /contour/); E.tracerLibre(e); [[0, 0], [100, 0], [100, 60], [0, 60]].forEach(p => E.ajouterPoint(e, 0, ...p)); assert.throws(() => E.ajouterPoint(e, 0, 0, 0), /déjà un point/); pres(caracteristiques(e).A, 6000, 'A');
  const o = E.ouInserer(e, 52, -3); assert.deepEqual([o.k, o.rang, o.x, o.y], [0, 1, 52, 0]); E.ajouterPoint(e, 0, 50, -20, 1); pres(caracteristiques(e).A, 7000, 'A'); E.modifierPoint(e, 0, 1, { y: -40 }); pres(caracteristiques(e).A, 8000, 'A'); E.modifierPoint(e, 0, 0, { r: 5 }); assert.ok(caracteristiques(e).A < 8000); E.supprimerPoint(e, 0, 1);
  E.ajouterTrou(e, 'cercle'); E.ajouterTrou(e, 'rect'); assert.match(verifierSection(e), /se touchent/); E.modifierPoint(e, 1, 0, { x: 20, y: 30, r: 8 }); assert.equal(verifierSection(e), ''); assert.throws(() => E.modifierPoint(e, 1, 0, { r: 0 }), /Rayon/); assert.equal(E.pointsDe(e).length, 9); E.supprimerTrou(e, 2); assert.throws(() => E.supprimerTrou(e, 0), /trou/);
  const a = caracteristiques(e); E.transformer(e, 'tourner'); const b = caracteristiques(e); pres(b.Iz, a.Iy, 'tourner', 1e-9); E.transformer(e, 'miroir'); E.transformer(e, 'retourner'); pres(caracteristiques(e).A, a.A, 'A');
  E.choisirForme(e, 'rect'); assert.ok(e.forme); E.modifierPoint(e, 0, 0, { x: -40 }); assert.equal(e.forme, null);
});
test('décomposition en rectangles : théorème de Huygens', () => {
  const e = E.sectionVide(); E.choisirForme(e, 'T', { h: 150, b: 100, tw: 10, tf: 15, r: 0 }); const r = E.rectanglesDe(e); assert.deepEqual(r.map(q => [q.b, q.h]), [[10, 135], [100, 15]]);
  const A = r.reduce((s, q) => s + q.b * q.h, 0), y = r.reduce((s, q) => s + q.b * q.h * (q.y + q.h / 2), 0) / A, I = r.reduce((s, q) => s + q.b * q.h ** 3 / 12 + q.b * q.h * (q.y + q.h / 2 - y) ** 2, 0); pres(I, caracteristiques(e).Iz, 'Huygens');
  E.choisirForme(e, 'I'); assert.equal(E.rectanglesDe(e).length, 3); E.choisirForme(e, 'tube', { b: 60, h: 100, t: 5, r: 0 }); assert.equal(E.rectanglesDe(e).length, 4); E.choisirForme(e, 'rond'); assert.equal(E.rectanglesDe(e), null); E.choisirForme(e, 'triangle'); assert.equal(E.rectanglesDe(e), null);
});
test('fichier, référence, définition pour Flexion et Ossatures', () => {
  const e = E.sectionVide(); e.titre = 'Profil maison'; E.choisirForme(e, 'U'); E.definirEffort(e, 'Mt', 50); const f = E.depuisFichierSection(E.versFichierSection(e)); assert.deepEqual(f, e); E.ajouterTrou(e, 'cercle'); E.modifierPoint(e, 1, 0, { x: 0, y: 10, r: 4 }); assert.deepEqual(E.depuisFichierSection(E.versFichierSection(e)).contours, e.contours);
  assert.throws(() => E.depuisFichierSection('x'), /lisible/); assert.throws(() => E.depuisFichierSection('{}'), /section/); assert.throws(() => E.depuisFichierSection('{"format":"rdm-lycee-section","contours":[{"type":"poly","pts":[{"x":"a"}]}]}'), /abîmé/); assert.throws(() => E.definirEffort(e, 'N', NaN), /Il manque/);
  E.choisirForme(e, 'T', { h: 150, b: 100, tw: 10, tf: 15, r: 0 }); const c = caracteristiques(e), d = E.versDefinition(e, c), s = section(d), t = section({ type: 'T', h: 150, b: 100, tw: 10, tf: 15 }); pres(s.Iz, t.Iz, 'Iz', 1e-8); pres(s.vsup, t.vsup, 'vsup', 1e-8); assert.match(s.description, /Profil maison/); E.garderReferenceSection(e, { titre: 'A', A: 1, Iz: 2, Iy: 3, J: 4, WelZ: 5 }); assert.equal(E.depuisFichierSection(E.versFichierSection(e)).reference.Iz, 2);
});
test('fichier de section lu par Flexion et Ossatures', () => {
  const e = E.sectionVide(); e.titre = 'Ma section'; E.choisirForme(e, 'U'); const d = E.sectionDuFichier(E.versFichierSection(e)); assert.equal(d.nom, 'Ma section'); pres(d.Iz, caracteristiques(e).Iz / 1e4, 'Iz', 1e-8); E.ajouterTrou(e, 'cercle'); assert.throws(() => E.sectionDuFichier(E.versFichierSection(e)), /Trou 1/); assert.throws(() => E.sectionDuFichier('{}'), /section/);
});
test('section de Flexion ou d\'Ossatures reprise par la page Sections : même aire, même Iz', () => {
  const defs = [{ type: 'rect', b: 75, h: 200 }, { type: 'carre', c: 60 }, { type: 'rond', D: 50 }, { type: 'rond_creux', D: 60, t: 5 }, { type: 'rect_creux', b: 50, h: 100, t: 4 }, { type: 'carre_creux', c: 60, t: 5 }, { type: 'I', h: 200, b: 100, tw: 6, tf: 9 }, { type: 'I_inegales', h: 200, bs: 100, tfs: 9, bi: 140, tfi: 10, tw: 6 }, { type: 'T', h: 100, b: 60, tw: 10, tf: 20, aile: 'bas' }, { type: 'T', h: 100, b: 60, tw: 10, tf: 20, aile: 'haut' }, { type: 'U', h: 60, b: 100, tw: 6, tf: 8 }];
  defs.forEach(d => { const c = caracteristiques(E.depuisDefinition(d)), s = section(d); pres(c.A, s.A * 1e6, d.type + ' A', 1e-9); pres(c.Iz, s.Iz * 1e12, d.type + ' Iz', 1e-9); pres(c.haut, s.vsup * 1e3, d.type + ' fibre', 1e-9); });
  // profilés : valeurs de la norme arrondies (4 chiffres), recalculées ici sur la forme exacte
  ['IPE 200', 'HEA 200', 'HEB 300'].forEach(n => pres(caracteristiques(E.depuisDefinition({ type: 'profil', nom: n })).Iz, section({ type: 'profil', nom: n }).Iz * 1e12, n, 1e-3));
  const e = E.sectionVide(); e.titre = 'Mon L'; E.choisirForme(e, 'L'); const d = E.versDefinition(e, caracteristiques(e)), f = E.depuisDefinition(d); assert.equal(f.titre, 'Mon L'); pres(caracteristiques(f).Iz, caracteristiques(e).Iz, 'L', 1e-12);
  assert.throws(() => E.depuisDefinition({ type: 'quelconque', A: 1, Iz: 1, vsup: 1, vinf: 1 }), /forme/); assert.throws(() => E.depuisDefinition(null), /inconnue/);
});
test('efforts repris : σ identique à celle de Flexion', () => {
  const x = D.EXEMPLES[0].creer(), v = D.valeursEnUnPoint(D.resoudre(x), 1)[0].v, e = E.reprendreEfforts({ section: D.sectionAuPoint(x, 1, 0), efforts: { N: 0, Ty: v.T, Mz: v.Mf }, origine: 'Flexion, x = 1 m' });
  const q = contraintes(calculerSection(e), { Ty: e.efforts.Ty, Mz: e.efforts.Mz * 1000 }); pres(q.sMax.val, v.sInf / 1e6, 'σ inf', 1e-3); pres(q.sMin.val, v.sSup / 1e6, 'σ sup', 1e-3); // 0,1 % : Iz de la norme arrondi, ici Iz de la forme exacte
  assert.equal(e.origine, 'Flexion, x = 1 m'); assert.equal(E.depuisFichierSection(E.versFichierSection(e)).origine, e.origine); assert.throws(() => E.reprendreEfforts({ section: { type: 'rond', D: 50 }, efforts: {} }), /manque/);
});
test('section au point : gauche et droite d\'un changement de section', () => {
  const n = [0, 2, 4].map((x, i) => ({ id: 'n' + i, x })), e = { noeuds: n, section: { type: 'rond', D: 50 }, troncons: { n1: { type: 'carre', c: 40 } } };
  assert.equal(D.sectionAuPoint(e, 2, 0).type, 'rond'); assert.equal(D.sectionAuPoint(e, 2, 1).type, 'carre'); assert.equal(D.sectionAuPoint(e, 1, 1).type, 'rond'); assert.equal(D.sectionAuPoint(e, 4, 1).type, 'carre'); assert.equal(D.sectionAuPoint(e, 5, 0), null);
});
test('cotes : les dimensions de chaque forme', () => {
  Object.keys(E.FORMES_SECTION).forEach(k => {
    const e = E.sectionVide(); E.choisirForme(e, k); const l = E.cotesSection(e);
    E.FORMES_SECTION[k].params.filter(p => !/^r/.test(p[0])).forEach(p => { const c = l.find(q => q.texte.startsWith(p[0] + ' = ')); assert.ok(c, k + ' : ' + p[0]); pres(c.b - c.a, e.forme.params[p[0]], k + ' ' + p[0], 1e-9); });
  });
  const e = E.sectionVide(); E.choisirForme(e, 'rect'); e.forme = null; E.ajouterTrou(e, 'cercle'); const t = E.cotesSection(e).map(q => q.texte); assert.ok(t.includes('75') && t.includes('200') && t.some(q => q.startsWith('Ø ')), t.join());
  E.choisirForme(e, 'L'); assert.deepEqual(E.cotesSection(e).filter(q => q.axe === 'texte').map(q => q.texte), ['r = 3,5', 'r = 7']);
});
test('descriptions', () => {
  const e = E.sectionVide(); assert.deepEqual(E.decrireSection(e), ['Aucune section dessinée.']); E.choisirForme(e, 'L'); const d = E.decrireSection(e); assert.match(d[0], /^Cornière \(L\) : grande aile 70 mm/); assert.match(d[1], /Contour : 6 points, 1 \(0 ; 0\)/); const c = caracteristiques(e), r = calculerSection(e), l = E.lignesResultats(c, r); assert.ok(l.some(q => q[1] === 'Iyz')); assert.ok(l.some(q => q[1] === 'J' && q[2] === '1,3674 cm⁴')); assert.equal(E.lignesResultats(c, null).some(q => q[1] === 'J'), false); assert.match(E.phraseContraintes(contraintes(r, { Mz: 1e5 })), /Von Mises maximale/);
  const a = JSON.parse(JSON.stringify(e)); E.choisirForme(e, 'rect'); assert.match(E.annoncerSection(a, e), /A = 150 cm²/);
});
