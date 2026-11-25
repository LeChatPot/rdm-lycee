// Fichiers .por de RDM 7 – Ossatures. Les fichiers de tests/donnees ont été enregistrés par RDM 7.04 (25/11/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lirePor, ecrirePor, estPor, octetsPor } from '../src/ossature/fichier_por.js';
import { resoudreOssature } from '../src/ossature/resolution.js';
import { EXEMPLES_OSSATURE, MODELES_OSSATURE } from '../src/ossature/modeles.js';
import { section } from '../src/moteur/sections.js';
import { tableauPoutres } from '../src/ossature/resolution.js';
import * as E from '../src/ossature/etude.js';

const lire = f => readFileSync(new URL('./donnees/' + f, import.meta.url)).toString('latin1');
const relire = e => lirePor(Buffer.from(octetsPor(ecrirePor(e, 'essai.por', '25/11/2026').texte)).toString('latin1'));
const n0 = (e, i) => e.noeuds[i].id;
const pres = (v, r, n) => assert.ok(Math.abs(v - r) <= 1e-5 * Math.max(1e-9, Math.abs(r)), n + ' : ' + v + ' au lieu de ' + r);

/** Toutes les directions de charge, une section de chaque forme, un appui incliné. */
function ossatureComplete() {
  const m = MODELES_OSSATURE[1].creer({ L: 8, H: 4, F: 5.5, pieds: 'articulation' }), p = m.poutres.map(q => q.id), n = m.noeuds.map(q => q.id);
  [{ type: 'rond', D: 60 }, { type: 'rond_creux', D: 80, t: 5 }, { type: 'I', h: 200, b: 100, tw: 6, tf: 9 }, { type: 'rect_creux', h: 100, b: 50, t: 4 }].forEach((s, i) => E.poserSectionOss(m, s, [p[i]]));
  E.poserLiaisonOss(m, n[4], 'appui_incline', -0.3); E.poserRepartieOss(m, p[1], { dir: 'proj', q1: -1000, q2: -2000 }); E.poserRepartieOss(m, p[1], { dir: 'perp', q1: 300, x1: 1, x2: 2 }); E.poserRepartieOss(m, p[2], { dir: 'perp', q1: 100, q2: 400 }); E.poserRepartieOss(m, p[0], { dir: 'x', q1: 500 }); E.poserTravee(m, p[2], { d: 1, Fx: 10, Fy: -200, Mz: 50, repere: 'local' }); E.poserTravee(m, p[0], { d: 2, Mz: 80 }); E.poserTemperature(m, p[3], 25);
  return m;
}
/** Résultats d'un fichier .o? de RDM 7 : nœuds (u, v, θ), réactions, efforts aux bouts des poutres. */
function resultatsRdm(f) {
  const l = lire(f).split(/\r?\n/).map(q => q.trim()), n = q => q.split(/\s+/).map(Number), de = (a, b) => l.slice(l.indexOf(a) + 1, l.indexOf(b)), el = de('$elements', '$travee').map(n);
  return { noeuds: de('$noeuds', '$elements').map(n).map(q => [q[0], q[1], q[5]]), bouts: el.filter((q, k) => k % 3 < 2), reactions: de('$reactions', '$somme').slice(1).map(n) };
}
/** tol : écart permis (les profilés sont arrondis à 4 chiffres dans la bibliothèque, RDM 7 les recalcule). */
function comparer(e, id, f, tol) {
  const r = resoudreOssature(e, id).res, q = resultatsRdm(f), max = k => Math.max(...q.noeuds.map(v => Math.abs(v[k])));
  q.noeuds.forEach((v, i) => ['u', 'v', 't'].forEach((c, k) => assert.ok(Math.abs(r.noeuds[i][c] - v[k]) <= tol * max(k), f + ' nœud ' + (i + 1) + ' ' + c + ' : ' + r.noeuds[i][c] + ' / ' + v[k])));
  q.reactions.forEach(v => { const z = r.reactions.find(w => w.n === v[0] - 1), m = Math.max(...q.reactions.flatMap(w => w.slice(1, 3)).map(Math.abs)); assert.ok(Math.abs(z.Rx - v[1]) <= tol * m && Math.abs(z.Ry - v[2]) <= tol * m, f + ' réaction ' + v[0]); });
  tableauPoutres(e, r).forEach((p, i) => { const o = q.bouts[2 * i], x = q.bouts[2 * i + 1], m = Math.max(...q.bouts.flatMap(w => [w[0], w[1], w[5]]).map(Math.abs)); [[p.No, -o[0]], [p.To, -o[1]], [p.Mo, -o[5]], [p.Ne, x[0]], [p.Te, x[1]], [p.Me, x[5]]].forEach(([a, b], k) => assert.ok(Math.abs(a - b) <= tol * m, f + ' poutre ' + (i + 1) + ' ' + k + ' : ' + a + ' / ' + b)); });
}
test('mêmes résultats que RDM 7.04 : déplacements, réactions, efforts (fichiers calculés par RDM 7)', () => {
  comparer(ossatureComplete(), undefined, 'rdm7_calcul_tout.o1', 1e-5);
  const e = EXEMPLES_OSSATURE[3].creer(); e.cas.concat(e.combinaisons).forEach((c, i) => comparer(e, c.id, 'rdm7_calcul_versants.o' + (i + 1), 1e-4));
});

test('fichier enregistré par RDM 7 : chaque liaison et chaque charge', () => {
  const t = lire('rdm7_charges.por'); assert.ok(estPor(t)); const { etude: e } = lirePor(t);
  assert.equal(e.noeuds.length, 6); assert.deepEqual(e.poutres.map(p => [p.rotA, p.rotB]), [[false, false], [false, true], [true, false], [true, true], [false, false]]);
  assert.deepEqual(e.liaisons.map(l => [E.numNoeud(e, l.noeud), l.type, l.valeur]), [[1, 'encastrement', undefined], [4, 'articulation', undefined], [6, 'appui', undefined], [2, 'ressort_u', 5000], [5, 'dep_v', -0.001], [6, 'ressort_r', 1000]]);
  const c = e.cas[0].charges.map(q => { const r = { ...q }; delete r.id; if (r.noeud) r.noeud = E.numNoeud(e, r.noeud); if (r.poutre) r.poutre = E.numPoutre(e, r.poutre); return r; });
  assert.deepEqual(c, [
    { type: 'force', noeud: 2, Fx: 1000, Fy: -2000, Mz: 300 }, { type: 'travee', poutre: 5, d: 1, Fx: 0, Fy: -700, Mz: 0, repere: 'global' }, { type: 'repartie', poutre: 2, dir: 'y', q1: -1000, q2: -1000, x1: null, x2: null },
    { type: 'repartie', poutre: 1, dir: 'x', q1: -200, q2: -400, x1: 0.5, x2: 2 }, { type: 'repartie', poutre: 5, dir: 'proj', q1: -800, q2: -800, x1: null, x2: null }, { type: 'poids' }, { type: 'temperature', poutre: null, dT: 20 }, { type: 'temperature', poutre: 3, dT: 30 }]);
  assert.equal(e.poutres[0].materiau.E, 2.1e11); assert.equal(e.poutres[0].materiau.alpha, 1.2e-5); assert.equal(e.g, 10);
});

test('fichier enregistré par RDM 7 : sections, cas, combinaison, repère incliné', () => {
  const { etude: e } = lirePor(lire('rdm7_g.por')); assert.deepEqual(e.poutres.map(p => p.section.type), ['quelconque', 'rect', 'profil', 'carre_creux', 'quelconque']); assert.deepEqual(e.poutres[1].section, { type: 'rect', h: 200, b: 75 }); assert.equal(e.poutres[2].section.nom, 'HEA 600'); assert.deepEqual(e.poutres[3].section, { type: 'carre_creux', c: 70, t: 5 });
  assert.deepEqual(e.cas.map(c => c.nom), ['Permanentes', 'Vent']); assert.equal(E.texteCombinaison(e, e.combinaisons[0]), '1,35 × Permanentes + 1,5 × Vent'); const l = e.liaisons.find(q => q.type === 'appui_incline'); pres(l.valeur, Math.PI / 6, 'angle'); assert.equal(E.numNoeud(e, l.noeud), 6); assert.equal(resoudreOssature(e).etat, 'ok');
  assert.equal(lirePor(lire('rdm7_portique.por')).etude.poutres[0].section, null); assert.match(lirePor(lire('rdm7_portique.por')).avertissements.join(), /section/);
});

test('écriture puis relecture : mêmes résultats pour tous les exemples', () => {
  for (const x of EXEMPLES_OSSATURE) { const e = x.creer(), f = relire(e).etude, ch = e.cas.concat(e.combinaisons), cf = f.cas.concat(f.combinaisons); assert.equal(cf.length, ch.length); ch.forEach((c, i) => { const a = resoudreOssature(e, c.id), b = resoudreOssature(f, cf[i].id); pres(b.max.M.val || 1, a.max.M.val || 1, x.nom); pres(b.max.N.val || 1, a.max.N.val || 1, x.nom); pres(b.max.d.val, a.max.d.val, x.nom); }); }
  const m = ossatureComplete();
  E.poserMasse(m, { noeud: n0(m, 2), valeur: 30 }); E.poserMasse(m, { poutre: m.poutres[1].id, valeur: 12 }); const ma = relire(m).etude.masses.map(q => q.valeur); assert.deepEqual(ma, [30, 12]);
  const a = resoudreOssature(m), f = relire(m).etude, b = resoudreOssature(f); pres(b.max.M.val, a.max.M.val, 'M'); pres(b.max.d.val, a.max.d.val, 'd'); pres(b.res.noeuds[4].u, a.res.noeuds[4].u, 'u5'); assert.deepEqual(f.poutres.map(q => q.section), m.poutres.map(q => q.section));
  const t = MODELES_OSSATURE[0].creer({ L: 4, H: 3, pieds: 'encastrement' }); E.poserSectionOss(t, { type: 'T', h: 100, b: 60, tw: 10, tf: 20 }); assert.match(ecrirePor(t, 'a.por', '').avertissements[0], /quelconque/); pres(section(relire(t).etude.poutres[0].section).Iz, section({ type: 'T', h: 100, b: 60, tw: 10, tf: 20 }).Iz, 'Iz');
});

test('fichiers refusés : message clair', () => {
  assert.throws(() => lirePor('abc'), /n'est pas une étude de RDM 7/); const t = lire('rdm7_g.por'); assert.throws(() => lirePor(t.replace('\nplane', '\nspatiale')), /n'est pas plane/); assert.throws(() => lirePor(t.replace('RIRO', 'PYRI')), /PYRI/); assert.throws(() => lirePor(t.replace('$SI unites', '$autre')), /unités SI/); assert.throws(() => lirePor(t.replace('encastrement 1', 'encastrement 9')), /nœud 9/); assert.throws(() => lirePor(t.replace('rotule 4', 'bidule 2 4')), /ne connaît/);
  assert.match(lirePor(t.replace('poids', 'crep 1 1 1 1')).avertissements.join(), /crep/); const e = E.ossatureVide(); assert.throws(() => ecrirePor(e, 'a', 'b'), /Relie/);
});
