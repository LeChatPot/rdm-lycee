// =====================================================================
// Sections différentes selon les tronçons, et menu Optimiser.
// Références : intégration analytique par tronçons ; exemple 8 du manuel
// RDM – Flexion (D = 32,00 mm et 107,49 mm) ; NF EN 10365 (profilés).
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/modele/index.js';
import M from '../src/moteur/index.js';

const proche = (a, b, q, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), q + ' : ' + a + ' au lieu de ' + b);
const R = (h, b) => ({ type: 'rect', h, b });
const I = (h, b) => b * h ** 3 / 12 * 1e-12;

test('console à deux tronçons : flèche et pente analytiques', () => {
  // encastrée en 0 ; EI1 sur L1 = 1,2 m, EI2 sur L2 = 0,8 m ; P au bout
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1.2, 2]); e.materiau = { code: '', nom: 'x', E: 2e11, rho: 7850, sigmaE: 235e6 };
  D.poserSection(e, R(100, 50)); D.poserSection(e, R(60, 50), e.noeuds[1].id, e.noeuds[2].id);
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[2].id, -1500, 0);
  const r = D.resoudre(e), P = 1500, L = 2, L2 = 0.8, E = 2e11, I1 = I(100, 50), I2 = I(60, 50);
  proche(r.extrema.v.min, -P * ((L ** 3 - L2 ** 3) / (3 * E * I1) + L2 ** 3 / (3 * E * I2)), 'flèche', 1e-9);
  proche(r.extrema.th.min, -P * ((L ** 2 - L2 ** 2) / (2 * E * I1) + L2 ** 2 / (2 * E * I2)), 'pente', 1e-9);
  // contraintes : P·L/W1 à l'encastrement, P·L2/W2 au changement de section (plus grande ici)
  const W1 = 50 * 100 ** 2 / 6 * 1e-9, W2 = 50 * 60 ** 2 / 6 * 1e-9, s1 = P * L / W1, s2 = P * L2 / W2;
  proche(r.sigmaMax, Math.max(s1, s2), 'contrainte', 1e-9); assert.ok(s2 > s1); proche(r.extrema.sSup.xmax, 1.2, 'position', 1e-9);
  const v = D.valeursEnUnPoint(r, 1.2); assert.equal(v.length, 2); proche(v[0].v.sSup, P * L2 / W1, 'σ à gauche', 1e-9); proche(v[1].v.sSup, s2, 'σ à droite', 1e-9);
  proche(r.equilibre.sommeReactionsF, P, 'réaction', 1e-12);
});

test('poutre sur deux appuis renforcée au milieu : flèche par intégration, masse, poids propre', () => {
  // L = 4 m, renfort EI2 = 2 EI1 entre 1 et 3 m, P au milieu : v = P/(24 E)·[…] par travaux virtuels
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1, 2, 3, 4]); D.poserSection(e, R(200, 100)); const h2 = 200 * 2 ** (1 / 3);
  D.poserSection(e, R(h2, 100), e.noeuds[3].id, e.noeuds[1].id); // ordre inversé accepté
  D.poserLiaison(e, e.noeuds[0].id, 'appui'); D.poserLiaison(e, e.noeuds[4].id, 'appui'); D.poserForce(e, e.noeuds[2].id, -10000, 0);
  const E = e.materiau.E, I1 = I(200, 100), P = 10000;
  // δ = 2∫ (Px/2)(x/2)/EI dx = P/(2E)·[x³/3]₀¹/I1 + P/(2E)·[x³/3]₁²/(2 I1)
  proche(D.resoudre(e).extrema.v.min, -(P / (2 * E * I1)) * (1 / 3 + (8 - 1) / 6), 'flèche', 1e-9);
  proche(D.massePoutre(e), e.materiau.rho * (0.02 * 2 + 0.1 * h2 / 1000 * 2), 'masse', 1e-9);
  e.charges = []; D.poserPoidsPropre(e); const r = D.resoudre(e);
  proche(r.equilibre.sommeReactionsF, D.massePoutre(e) * e.g, 'poids', 1e-9);
  // Mf au milieu (symétrie) : R·2 − poids des deux parties
  const p1 = 0.02 * e.materiau.rho * e.g, p2 = 0.1 * h2 / 1000 * e.materiau.rho * e.g; proche(r.extrema.Mf.max, (p1 + p2) * 2 - p1 * 1.5 - p2 * 0.5, 'Mf', 1e-6);
});

test('sans tronçon, ou tronçons de même section : mêmes résultats qu\'avant', () => {
  const e = D.EXEMPLES.find(x => /manuel/.test(x.nom)).creer(), a = D.resoudre(e), m = D.versMoteur(e);
  assert.deepEqual(m.troncons, []);
  const s = M.section(e.section), r = M.calculer(Object.assign({}, m, { troncons: [{ x1: 0, x2: 1.4, Iz: s.Iz, A: s.A, vsup: s.vsup, vinf: s.vinf }] }));
  proche(r.extrema.v.min, a.extrema.v.min, 'flèche', 1e-12); proche(r.extrema.sAbs, a.sigmaMax, 'contrainte', 1e-9); assert.deepEqual(r.reactions.map(q => q.Fy.toFixed(6)), a.moteur.reactions.map(q => q.Fy.toFixed(6)));
  assert.match(M.calculer(Object.assign({}, m, { troncons: [{ x1: 0, x2: 1, Iz: 0 }] })).erreurs[0], /tronçon/);
});

test('étude : tronçons, nœud ajouté ou supprimé, fichier, parties', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1, 2, 3]); const A = { type: 'profil', nom: 'IPE 200' }, B = { type: 'profil', nom: 'IPE 240' };
  D.poserSection(e, A, e.noeuds[0].id, e.noeuds[1].id); assert.equal(D.partiesSection(e).length, 1, 'la première va à toute la poutre');
  D.poserSection(e, B, e.noeuds[1].id, e.noeuds[3].id); assert.deepEqual(D.partiesSection(e).map(p => [p.a, p.b, p.section.nom]), [[1, 2, 'IPE 200'], [2, 4, 'IPE 240']]);
  D.ajouterNoeud(e, 2.5); assert.deepEqual(D.partiesSection(e).map(p => [p.a, p.b]), [[1, 2], [2, 5]]);
  const f = D.depuisFichier(D.versFichier(e)); assert.deepEqual(D.partiesSection(f), D.partiesSection(e));
  D.supprimerNoeud(e, e.noeuds[4].id); assert.deepEqual(D.partiesSection(e).map(p => [p.a, p.b]), [[1, 2], [2, 4]]); assert.ok(Object.keys(e.troncons).every(k => e.noeuds.slice(0, -1).some(n => n.id === k)));
  D.supprimerNoeud(e, e.noeuds[1].id); D.poserSection(e, A); assert.deepEqual([D.partiesSection(e).length, Object.keys(e.troncons).length], [1, 0]);
  assert.throws(() => D.poserSection(e, B, e.noeuds[0].id, e.noeuds[0].id), /deux nœuds différents/);
  const ancien = JSON.parse(D.versFichier(e)); delete ancien.troncons; assert.equal(D.partiesSection(D.depuisFichier(JSON.stringify(ancien))).length, 1, 'ancien fichier');
});

test('optimiser : exemple 8 du manuel, D = 32,00 mm (contrainte) et 107,49 mm (flèche)', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 10]); e.materiau = { code: '', nom: 'Acier', E: 200000e6, rho: 8000, sigmaE: 250e6 }; e.section = { type: 'rond', D: 50 };
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserLiaison(e, e.noeuds[1].id, 'appui'); D.poserPoidsPropre(e);
  const o = D.optimiser(e, 'rond', { sigma: 250e6, fleche: 0.03 });
  proche(o.parCritere.sigma, 32.00, 'D contrainte'); proche(o.parCritere.fleche, 107.49, 'D flèche'); proche(o.exacte, 107.49, 'D');
  assert.equal(o.section.D, 108); assert.ok(o.valeurs.fleche <= 0.03 && o.valeurs.sigma <= 250e6); assert.equal(e.section.D, 50, 'l\'étude n\'est pas modifiée');
});

test('optimiser : profilé le plus léger, le précédent ne convient pas ; formules bh²/6 et πD³/32', () => {
  const e = D.EXEMPLES[0].creer(); // 4 m, 6000 N/m : Mf = 12 000 N·m
  const o = D.optimiser(e, 'IPE', { sigma: 100e6 }); // W ≥ 120 cm³ : IPE 180 (146 cm³), IPE 160 = 108,7 cm³ (NF EN 10365)
  assert.equal(o.section.nom, 'IPE 180'); assert.equal(o.precedent.nom, 'IPE 160'); assert.deepEqual(o.precedent.depasse, ['sigma']);
  proche(D.optimiser(e, 'rect', { sigma: 10e6 }, { b: 100 }).exacte, Math.sqrt(6 * 12000 / (0.1 * 10e6)) * 1000, 'h', 1e-6);
  proche(D.optimiser(e, 'rond', { sigma: 100e6 }).exacte, (32 * 12000 / (Math.PI * 100e6)) ** (1 / 3) * 1000, 'D', 1e-6);
  const f = D.optimiser(e, 'carre', { fleche: 0.01 }); proche(f.exacte, (12 * 5 * 6000 * 4 ** 4 / (384 * 210e9 * 0.01)) ** 0.25 * 1000, 'c', 1e-6);
  const c = D.optimiser(e, 'carre_creux', { sigma: 100e6 }, { t: 5 }); assert.ok(c.valeurs.sigma <= 100e6 && c.section.c === Math.ceil(c.exacte - 1e-6));
  proche(D.optimiser(e, 'carre', { pente: 0.005 }).exacte, (12 * 6000 * 64 / (24 * 210e9 * 0.005)) ** 0.25 * 1000, 'c pente', 1e-6);
  assert.throws(() => D.optimiser(e, 'IPE', { sigma: 1e3 }), /Aucun profilé IPE/); assert.throws(() => D.optimiser(e, 'IPE', {}), /au moins une limite/); assert.throws(() => D.optimiser(e, 'rect', { sigma: 1e7 }, {}), /Base b/);
  const v = D.etudeVide(); D.creerNoeuds(v, [0, 1]); assert.throws(() => D.optimiser(v, 'rond', { sigma: 1e7 }), /il manque/);
});
