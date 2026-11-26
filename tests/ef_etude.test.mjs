// Éléments finis : étude (pièce, liaisons, charges), exemples, fichier, textes.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ef/etude.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const neuve = (f, p) => { const e = E.plaqueVide(); E.choisirFormeEf(e, f, p); return e; }, ex = n => E.EXEMPLES_EF.find(q => q.nom.startsWith(n)).creer();
const val = (R, x, y) => E.valeursPiece(R, x, y);

test('formes : toutes valables, côtés nommés, dimensions impossibles refusées', () => {
  Object.keys(E.FORMES_EF).forEach(k => { const e = neuve(k); assert.equal(E.verifierPiece(e), '', k); const s = E.supports(e); assert.ok(s.filter(q => q.genre === 'cote').length >= 4, k); assert.equal(new Set(s.map(q => q.cle)).size, s.length); s.forEach(q => assert.ok(q.nom)); });
  assert.throws(() => neuve('quart', { R: 500 }), /Dimensions impossibles/); assert.throws(() => neuve('rectangle', { L: 0 }), /plus grande que 0/); assert.throws(() => neuve('epaulement', { h: 90 }), /plus petite/);
  const p = neuve('percee'); assert.equal(E.nomSupport(p, '1-0c'), 'bord du trou 1'); assert.equal(E.nomSupport(p, '0-1s'), 'côté 2–3'); assert.equal(E.nomSupport(neuve('equerre'), '0-3a'), 'arrondi du point 4');
});
test('liaisons et charges : remplacées, jamais cumulées ; refus clairs', () => {
  const e = neuve('rectangle'); assert.equal(E.manqueEf(e), 'Pose une liaison sur un côté ou un point.');
  assert.equal(E.poserBlocage(e, '0-3s', 'x'), true); assert.equal(E.poserBlocage(e, '0-3s', 'xy'), false); assert.equal(e.blocages.length, 1); assert.equal(e.blocages[0].d, 'xy'); assert.equal(E.manqueEf(e), 'Pose une charge.');
  assert.equal(E.poserCharge(e, 'pression', '0-1s', { p: 5 }), true); assert.equal(E.poserCharge(e, 'pression', '0-1s', { p: 8 }), false); assert.equal(e.charges.length, 1); assert.equal(e.charges[0].p, 8);
  assert.throws(() => E.poserCharge(e, 'pression', '0-p1', { p: 5 }), /sur un côté/); assert.throws(() => E.poserCharge(e, 'force', '0-1s', { Fx: 1, Fy: 0 }), /sur un point/); assert.throws(() => E.poserCharge(e, 'force', '0-p1', { Fx: 0, Fy: 0 }), /nulle/); assert.throws(() => E.poserCharge(e, 'force', '0-p1', { Fx: 1 }), /manque/); assert.throws(() => E.poserBlocage(e, '9-9s', 'x'), /n'existe pas/);
  E.supprimerCharge(e, e.charges[0].id); assert.equal(e.charges.length, 0); E.definirEf(e, 'type', 'AXI'); assert.throws(() => E.poserCharge(e, 'force', '0-p1', { Fx: 1, Fy: 0 }), /révolution/);
  assert.throws(() => E.definirEf(e, 'nu', 0.5), /Poisson/); assert.throws(() => E.definirEf(e, 'epaisseur', 0), /épaisseur/); assert.throws(() => E.definirEf(e, 'E', NaN), /manque/); E.definirEf(e, 'E', 70000); assert.match(e.materiau.nom, /modifié/); assert.equal(e.materiau.code, '');
});
test('matériaux : valeurs des Eurocodes, isotropes seulement', () => {
  const s = E.materiauEf('S235'); assert.deepEqual([s.E, s.nu, s.rho, s.alpha, s.sigmaE], [210000, 0.3, 7850, 12, 235]); assert.equal(E.materiauEf('C25').nu, 0.2); assert.match(E.materiauEf('ALU').source, /1999/); assert.throws(() => E.materiauEf('C24'), /inconnu/);
});
test('points ajoutés et supprimés : liaisons et charges suivent leur côté', () => {
  const e = neuve('rectangle'); E.poserBlocage(e, '0-3s', 'xy'); E.poserCharge(e, 'pression', '0-0s', { p: 1 }); E.poserCharge(e, 'pression', '0-2s', { p: 2 }); E.poserCharge(e, 'force', '0-p2', { Fx: 0, Fy: -1 });
  E.ajouterPointEf(e, 0, 150, 0, 1); assert.deepEqual(e.charges.map(c => c.sur).sort(), ['0-0s', '0-1s', '0-3s', '0-p3']); assert.equal(e.blocages[0].sur, '0-4s'); assert.equal(new Set(e.charges.map(c => c.id)).size, 4);
  E.supprimerPointEf(e, 0, 1); assert.deepEqual(e.charges.map(c => c.sur).sort(), ['0-0s', '0-2s', '0-p2']); assert.equal(e.blocages[0].sur, '0-3s');
  E.ajouterTrouEf(e, 'cercle'); E.ajouterTrouEf(e, 'cercle'); e.contours[1].x = 60; E.poserCharge(e, 'pression', '2-0c', { p: 3 }); E.supprimerTrouEf(e, 1); assert.ok(e.charges.some(c => c.sur === '1-0c'));
  const i = E.ajouterPointLibre(e, 30, 20); E.poserCharge(e, 'force', i, { Fx: 1, Fy: 0 }); E.deplacerPointLibre(e, e.points[0].id, { x: 35 }); assert.throws(() => E.deplacerPointLibre(e, e.points[0].id, { x: 3500 }), /dans la pièce/); E.supprimerPointLibre(e, e.points[0].id); assert.ok(!e.charges.some(c => c.sur === i)); assert.throws(() => E.ajouterPointLibre(e, -5, 0), /dans la pièce/);
  const q = neuve('equerre'); E.poserCharge(q, 'pression', '0-3a', { p: 1 }); E.choisirFormeEf(q, 'equerre', { ...q.forme.params, r: 0 }); assert.equal(q.charges.length, 0, 'arrondi disparu');
});
test('poutre console : σ = M·v / I à 2 % et flèche de la théorie des poutres (critère de la feuille de route)', () => {
  const e = ex('Poutre console'), R = E.resoudrePlaque(e); assert.ok(R.ok, R.message); const I = 10 * 40 ** 3 / 12;
  pres(val(R, 100, 40).sx, 1000 * 200 * 20 / I, 'σ fibre haute', 0.02); pres(val(R, 100, 0).sx, -1000 * 200 * 20 / I, 'σ fibre basse', 0.02); pres(val(R, 150, 20).txy, -1.5 * 1000 / 400, 'τ au milieu', 0.02);
  pres(val(R, 300, 20).v, -1000 * 300 ** 3 / (3 * 210000 * I) - 1000 * 300 / (210000 / 2.6 * 400 * 5 / 6), 'flèche', 0.01);
  const b = R.reactions[0]; pres(b.Ry, 1000, 'Ry', 1e-6); assert.ok(Math.abs(b.Rx) < 1e-3); pres(R.somme.Ry + 1000, 1000 + 1000, 'ΣR', 1e-6); pres(R.masse, 300 * 40 * 10 * 7850e-9, 'masse', 1e-9);
});
test('exemples du manuel RDM 7 ouverts depuis le menu', () => {
  let R = E.resoudrePlaque(ex('Plaque percée')); pres(val(R, 0, 20).sx, 30, 'ELA 1 σxx(A)', 0.015); // plaque finie (30,21 en maillage convergé)
  R = E.resoudrePlaque(ex('Plaque sous')); pres(val(R, 500, 0).v, -1.755e-3, 'ELA 2 v(B)'); pres(val(R, 500, 1500).sy, 0.117, 'ELA 2 σyy(M)');
  R = E.resoudrePlaque(ex('Disque')); pres(val(R, 100, 0).u, 7.076e-4, 'ELA 3 u(B)', 2e-3); pres(val(R, 10, 0).sz, 6.36, 'ELA 3 σθθ(A)', 0.02); // au bord du trou, maillage normal
  R = E.resoudrePlaque(ex('Tube')); pres(val(R, 80, 10).u, 30.6e-3, 'ELA 4 u(Re)'); pres(val(R, 20, 10).sz, -100.86, 'ELA 4 σθθ(Ri)', 0.02); assert.ok(R.T);
  R = E.resoudrePlaque(ex('Réservoir')); pres(val(R, 100, 0).u, 0.04, 'ELA 5 u(Ri)'); pres(val(R, 100, 0).sz, 71.43, 'ELA 5 σθθ(Ri)', 0.01);
  R = E.resoudrePlaque(ex('Poutre chauffée')); pres(val(R, 300, 15).v, -0.39, 'ELA 7 vM'); assert.equal(R.nulle, true); assert.match(E.phrasePlaque(ex('Poutre chauffée'), R), /nulles/); assert.ok(E.lignesPlaque(ex('Poutre chauffée'), R).length >= 4);
  E.EXEMPLES_EF.forEach(q => { const S = E.resoudrePlaque(q.creer()); assert.ok(S.ok, q.nom + ' : ' + S.message); assert.ok(S.m.tri.length < 4000, q.nom); });
});
test('zones singulières : écartées et signalées', () => {
  const e = neuve('rectangle'); E.poserBlocage(e, '0-3s', 'xy'); E.poserCharge(e, 'force', '0-p2', { Fx: 0, Fy: -1000 }); const R = E.resoudrePlaque(e);
  assert.ok(R.sing.some(s => s.nom === 'force ponctuelle') && R.sing.some(s => s.nom === 'bout d\'encastrement')); assert.ok(R.ext.vm.max > R.hors.vm.max); assert.match(E.phrasePlaque(e, R), /sans limite/);
  assert.equal(E.singularites(neuve('equerre', { r: 0 })).length, 1); assert.equal(E.singularites(neuve('equerre')).length, 0);
});
test('ce qui manque ou bouge : message clair', () => {
  const e = E.plaqueVide(); assert.equal(E.resoudrePlaque(e).message, 'Choisis une forme.'); E.choisirFormeEf(e, 'rectangle'); E.poserBlocage(e, '0-0s', 'y'); E.poserCharge(e, 'pression', '0-2s', { p: 1 }); const R = E.resoudrePlaque(e); assert.equal(R.ok, false); assert.match(R.message, /glisser à l'horizontale/);
  E.definirEf(e, 'type', 'AXI'); assert.ok(E.resoudrePlaque(e).ok); e.contours[0].pts[0].x = -5; assert.match(E.verifierPiece(e), /axe/);
  const f = neuve('rectangle'); E.poserBlocage(f, '0-3s', 'xy'); E.poserCharge(f, 'temperature', '0-1s', { T: 50 }); E.definirEf(f, 'alpha', 0); assert.match(E.manqueEf(f), /α/);
});
test('déplacement imposé, échauffement uniforme, force répartie en révolution', () => {
  const e = neuve('rectangle', { L: 100, H: 50 }); E.definirEf(e, 'nu', 0); E.poserBlocage(e, '0-3s', 'x'); E.poserBlocage(e, '0-1s', 'x', 0.1); E.poserBlocage(e, '0-p0', 'xy'); E.poserCharge(e, 'force', '0-p2', { Fx: 0, Fy: 1e-9 }); let R = E.resoudrePlaque(e); pres(val(R, 50, 25).sx, 210, 'σ = E·ε', 1e-6);
  const f = neuve('rectangle', { L: 100, H: 50 }); E.poserBlocage(f, '0-3s', 'x'); E.poserBlocage(f, '0-1s', 'x'); E.poserBlocage(f, '0-p0', 'xy'); f.dT = 30; R = E.resoudrePlaque(f); pres(val(R, 50, 25).sx, -210000 * 12e-6 * 30, 'σ = −E·α·ΔT', 1e-6);
  const t = neuve('tube'); E.poserBlocage(t, '0-0s', 'y'); E.poserCharge(t, 'repartie', '0-2s', { Fx: 0, Fy: -1e6 }); R = E.resoudrePlaque(t); pres(R.reactions[0].Ry, 1e6, 'Ry', 1e-6);
});
test('cercle de Mohr : centre, rayon, directions principales', () => {
  let m = E.mohrEf({ sx: 60, sy: 20, txy: 15, sz: 0, angle: Math.atan2(30, 40) / 2 }); pres(m.c, 40, 'centre', 1e-12); pres(m.R, 25, 'rayon', 1e-12); pres(m.s1, 65, 'σ1', 1e-12); pres(m.s2, 15, 'σ2', 1e-12); pres(m.theta, 18.4349488, 'θ', 1e-8); pres(m.tMax, 32.5, 'τmax', 1e-12);
  m = E.mohrEf({ sx: 0, sy: 0, txy: -10, sz: 0, angle: Math.atan2(-20, 0) / 2 }); pres(m.s1, 10, 'cisaillement pur σ1', 1e-12); pres(m.theta, -45, 'θ', 1e-12);
  const g = { sx: 100, sy: 0, txy: 0, sz: 30, angle: 0 }; assert.match(E.texteMohr({ type: 'DP' }, g), /troisième direction \(30 MPa\) : 50 MPa/); assert.doesNotMatch(E.texteMohr({ type: 'CP' }, g), /troisième/);
});
test('Kt : plaque percée (Kirsch : 3) et contrainte nominale', () => {
  const e = ex('Plaque percée'); E.choisirFormeEf(e, 'quart', { L: 2000, H: 2000, R: 20 }); e.finesse = 'fine'; const R = E.resoudrePlaque(e), k = E.ktEf(e, R);
  assert.equal(k.snom, 10); assert.equal(k.auto, true); pres(k.kt, 3, 'Kt', 5e-3); const n = R.m.noeuds[k.i]; assert.ok(Math.hypot(n.x, n.y - 20) < 1, 'au bord du trou, sur l\'axe');
  E.definirEf(e, 'snom', 20); pres(E.ktEf(e, R).kt, 1.5, 'σnom donnée', 5e-3); assert.throws(() => E.definirEf(e, 'snom', 0), /nominale/); assert.equal(E.depuisFichierEf(E.versFichierEf(e)).snom, 20);
  const c = ex('Poutre console'); assert.equal(E.snomAuto(c), null, 'effort tranchant : pas de contrainte nominale proposée'); E.poserCharge(c, 'repartie', '0-1s', { Fx: 2000, Fy: -1000 }); pres(E.snomAuto(c), 2000 / (40 * 10), 'traction sur la section du côté', 1e-12); assert.equal(E.snomAuto(ex('Disque')), null); assert.equal(E.ktEf(ex('Disque'), E.resoudrePlaque(ex('Disque'))).kt, null);
  const d = E.directionsEf(R, 200, { x0: 0, x1: 2000, y0: 0, y1: 2000 }); assert.ok(d.length > 80 && d.every(q => isFinite(q.s1))); const loin = d.find(q => q.x > 1500 && q.y > 1500); pres(loin.s1, 10, 'loin du trou : σ1 = σ', 0.01); assert.ok(Math.abs(Math.sin(loin.angle)) < 0.05, 'σ1 horizontale loin du trou');
});
test('coupe, fichier, textes', () => {
  const e = ex('Poutre console'), R = E.resoudrePlaque(e), c = E.coupeEf(R, { x: 150, y: -10 }, { x: 150, y: 50 }, 60); assert.equal(c[0].g, null); assert.ok(c[30].g); pres(c[30].y, 20, 'milieu', 1e-9); assert.ok(E.coupeEf(R, { x: 150, y: 0 }, { x: 150, y: 40 }, 20).every(q => q.g), 'les bords sont dans la coupe');
  E.EXEMPLES_EF.forEach(q => { const a = q.creer(), b = E.depuisFichierEf(E.versFichierEf(a)), s = z => JSON.stringify({ ...z, compteur: 0, blocages: z.blocages.map(w => ({ ...w, id: 0 })), charges: z.charges.map(w => ({ ...w, id: 0 })) }); assert.equal(s(b), s(a), q.nom); });
  assert.throws(() => E.depuisFichierEf('{}'), /éléments finis/); assert.throws(() => E.depuisFichierEf('zz'), /lisible/); const f = JSON.parse(E.versFichierEf(e)); f.epaisseur = -1; assert.throws(() => E.depuisFichierEf(JSON.stringify(f)), /abîmé/);
  assert.ok(E.decrirePlaque(e).some(t => /encastré/.test(t)) && E.decrirePlaque(e).some(t => /Fy = −1 000 N/.test(t.replace(/[  ]/g, ' ')))); const l = E.lignesPlaque(e, R); assert.ok(l.some(q => /Action de liaison/.test(q[0]))); l.forEach(q => assert.ok(q.length === 3 && !/undefined|NaN/.test(q.join(' ')), q.join(' ')));
  const g = JSON.parse(JSON.stringify(e)); E.poserCharge(g, 'pression', '0-2s', { p: 1 }); assert.match(E.annoncerPlaque(e, g), /Charge posée : Pression/); assert.ok(!('sz' in E.grandeursEf(e)) && E.grandeursEf(ex('Tube')).sz);
});
