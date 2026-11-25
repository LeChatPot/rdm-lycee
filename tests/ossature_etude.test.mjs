// Ossatures planes – étude, modèles tout prêts, cas de charges, fichier, description.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ossature/etude.js';
import { resoudreFlambement, resoudreModes, resoudreOssature, versMoteurOss, tableauPoutres, masseOssature, manqueOssature } from '../src/ossature/resolution.js';
import { MODELES_OSSATURE, EXEMPLES_OSSATURE, modeleOssature } from '../src/ossature/modeles.js';
import * as T from '../src/ossature/description.js';
import { valeurPoutre, reactionNoeud } from '../src/ossature/calcul.js';

const pres = (v, r, nom, tol = 1e-3) => assert.ok(Math.abs(v - r) <= tol * Math.max(1e-12, Math.abs(r)) + 1e-12, `${nom} : ${v} au lieu de ${r}`);
function portique() { const e = E.ossatureVide(), n = [[0, 0], [0, 3], [4, 3], [4, 0]].map(p => E.ajouterNoeudOss(e, ...p).id); [[0, 1], [1, 2], [2, 3]].forEach(([a, b]) => E.ajouterPoutre(e, n[a], n[b])); return { e, n, p: e.poutres.map(q => q.id) }; }
const IPE = { type: 'profil', nom: 'IPE 200' };

test('démarche : chaque manque est annoncé, puis le calcul se fait', () => {
  const e = E.ossatureVide(); assert.match(manqueOssature(e), /Nouvelle étude/);
  const q = portique(); assert.match(manqueOssature(q.e), /section droite des poutres/); E.poserSectionOss(q.e, IPE, [q.p[0]]); assert.match(manqueOssature(q.e), /poutre 2/); E.poserSectionOss(q.e, IPE);
  assert.match(manqueOssature(q.e), /liaisons/); E.poserLiaisonOss(q.e, q.n[0], 'articulation'); E.poserLiaisonOss(q.e, q.n[3], 'appui'); assert.match(manqueOssature(q.e), /charges/);
  E.poserRepartieOss(q.e, q.p[1], { dir: 'y', q1: -6000 }); const r = resoudreOssature(q.e); assert.equal(r.etat, 'ok'); pres(reactionNoeud(r.res, 0).Ry, 12000, 'R'); pres(r.max.M.val, 12000, 'pL²/8'); assert.equal(r.max.M.p, 2);
  E.supprimerLiaisonOss(q.e, q.e.liaisons[0].id); const m = resoudreOssature(q.e); assert.equal(m.etat, 'erreur'); assert.match(m.message, /peut bouger/); assert.equal(m.mecanisme.length, 4);
});

test('nœuds et poutres : coupures, doublons, suppression', () => {
  const { e, n, p } = portique(); assert.throws(() => E.ajouterNoeudOss(e, 0, 0), /déjà un nœud/); assert.throws(() => E.ajouterPoutre(e, n[0], n[0]), /autre nœud/); assert.throws(() => E.ajouterPoutre(e, n[1], n[0]), /déjà reliés/);
  E.poserSectionOss(e, IPE); E.poserRotule(e, p[1], 'b', true); E.poserRepartieOss(e, p[1], { dir: 'y', q1: -1000, q2: -5000 }); E.poserTravee(e, p[1], { d: 3, Fy: -2000 }); E.poserLiaisonOss(e, n[0], 'encastrement'); E.poserLiaisonOss(e, n[3], 'encastrement');
  const avant = resoudreOssature(e).res, M = valeurPoutre(avant, 1, 2.5).M;
  E.ajouterNoeudOss(e, 1, 3); assert.equal(e.poutres.length, 4); assert.equal(e.poutres[1].rotB, false); assert.equal(e.poutres[2].rotB, true);
  const apres = resoudreOssature(e).res; pres(valeurPoutre(apres, 2, 1.5).M, M, 'moment inchangé par la coupure', 1e-9); pres(reactionNoeud(apres, 3).Ry, reactionNoeud(avant, 3).Ry, 'réaction inchangée', 1e-9);
  const c = e.cas[0].charges.filter(q => q.type === 'repartie'); assert.equal(c.length, 2); pres(c[0].q2, -2000, 'q au milieu'); pres(c[1].q1, -2000, 'q au milieu');
  // poutre qui traverse un nœud : coupée
  const d = E.ossatureVide(), m = [[0, 0], [2, 0], [4, 0]].map(q => E.ajouterNoeudOss(d, ...q).id); assert.equal(E.ajouterPoutre(d, m[0], m[2]).length, 2);
  const k = E.supprimerNoeudOss(e, n[0]); assert.equal(k, 2); assert.equal(e.poutres.length, 3);
  const q = E.noeudSurPoutre(d, d.poutres[0].id, 0.5); assert.deepEqual([q.x, q.y], [0.5, 0]); assert.throws(() => E.noeudSurPoutre(d, d.poutres[0].id, 9), /entre 0 et/);
});

test('coupure d\'une charge partielle : même résultante', () => {
  const { e, n, p } = portique(); E.poserSectionOss(e, IPE); n.slice(0, 1).concat(n[3]).forEach(i => E.poserLiaisonOss(e, i, 'encastrement')); E.poserRepartieOss(e, p[1], { dir: 'y', q1: -1000, q2: -3000, x1: 1, x2: 3 });
  const a = resoudreOssature(e).res, R = reactionNoeud(a, 0).Mz; E.ajouterNoeudOss(e, 1.5, 3); pres(reactionNoeud(resoudreOssature(e).res, 0).Mz, R, 'Mz', 1e-9); E.ajouterNoeudOss(e, 0.5, 3); pres(reactionNoeud(resoudreOssature(e).res, 0).Mz, R, 'Mz', 1e-9); E.ajouterNoeudOss(e, 3.5, 3); pres(reactionNoeud(resoudreOssature(e).res, 0).Mz, R, 'Mz', 1e-9);
});

test('déplacer un nœud garde la position relative des charges', () => {
  const { e, n, p } = portique(); E.poserTravee(e, p[0], { d: 1.5, Fx: 100 }); E.poserRepartieOss(e, p[0], { dir: 'x', q1: 10, x1: 0, x2: 1.5 }); E.deplacerNoeudOss(e, n[1], 0, 6); assert.equal(e.cas[0].charges[0].d, 3); assert.equal(e.cas[0].charges[1].x2, 3); assert.throws(() => E.deplacerNoeudOss(e, n[1], 4, 0), /déjà un nœud/);
});

test('liaisons : remplacement par mouvement bloqué, valeurs', () => {
  const { e, n } = portique(); E.poserLiaisonOss(e, n[0], 'appui'); E.poserLiaisonOss(e, n[0], 'appui_u'); assert.equal(e.liaisons.length, 2); E.poserLiaisonOss(e, n[0], 'articulation'); assert.deepEqual(e.liaisons.map(l => l.type), ['articulation']); E.poserLiaisonOss(e, n[0], 'pente_nulle'); assert.equal(e.liaisons.length, 2); E.poserLiaisonOss(e, n[0], 'encastrement'); assert.equal(e.liaisons.length, 1);
  assert.throws(() => E.poserLiaisonOss(e, n[0], 'ressort_v', 0), /plus grande que 0/); assert.throws(() => E.poserLiaisonOss(e, n[0], 'appui_incline'), /Angle/);
});

test('charges : remplacement sans cumul, refus clairs, température sans α', () => {
  const { e, n, p } = portique(); assert.equal(E.poserForceOss(e, n[1], { Fx: 10 }), false); assert.equal(E.poserForceOss(e, n[1], { Fx: 20 }), true); assert.equal(e.cas[0].charges.length, 1); assert.throws(() => E.poserForceOss(e, n[1], {}), /nulle/);
  E.poserRepartieOss(e, p[1], { dir: 'y', q1: -1 }); E.poserRepartieOss(e, p[1], { dir: 'y', q1: -2 }); E.poserRepartieOss(e, p[1], { dir: 'x', q1: -2 }); assert.equal(e.cas[0].charges.length, 3); assert.throws(() => E.poserRepartieOss(e, p[0], { dir: 'proj', q1: -1 }), /verticale/); assert.throws(() => E.poserRepartieOss(e, p[1], { dir: 'y', q1: -1, x1: 3, x2: 9 }), /longueur/); assert.throws(() => E.poserTravee(e, p[1], { d: 5, Fy: 1 }), /entre 0 et 4/);
  E.poserPoids(e); assert.throws(() => E.poserPoids(e), /déjà/); E.poserTemperature(e, null, 20); E.poserMateriauOss(e, E.materiauOssature('C24'), [p[0]]); assert.throws(() => E.poserTemperature(e, p[0], 20), /dilatation/);
});

test('cas de charges et combinaison : superposition exacte', () => {
  const { e, n, p } = portique(); E.poserSectionOss(e, IPE); [0, 3].forEach(i => E.poserLiaisonOss(e, n[i], 'encastrement')); E.poserRepartieOss(e, p[1], { dir: 'y', q1: -4000 }); const g = e.casActif; E.ajouterCas(e, 'Vent'); E.poserForceOss(e, n[1], { Fx: 3000 }); const v = e.casActif;
  const M = id => valeurPoutre(resoudreOssature(e, id).res, 0, 0).M, c = E.poserCombinaison(e, 'ELU', { [g]: 1.35, [v]: 1.5 }); pres(M(c.id), 1.35 * M(g) + 1.5 * M(v), 'superposition', 1e-9); assert.equal(e.affiche, c.id); assert.equal(E.texteCombinaison(e, c), '1,35 × Cas 1 + 1,5 × Vent');
  assert.throws(() => E.poserCombinaison(e, 'x', { [g]: 0 }), /non nul/); E.supprimerCas(e, v); assert.deepEqual(Object.keys(c.coefs), [g]); assert.throws(() => E.supprimerCas(e, g), /au moins un cas/); E.afficherChargement(e, g); assert.equal(e.casActif, g);
});

test('modèles tout prêts : corrects et calculables', () => {
  for (const m of MODELES_OSSATURE) {
    const v = { pieds: 'articulation' }; m.params.forEach(p => { v[p[0]] = p[2]; }); const e = m.creer(v); assert.ok(e.noeuds.length > 2, m.nom); E.poserForceOss(e, e.noeuds[Math.floor(e.noeuds.length / 2)].id, { Fy: -1000, Fx: 200 }); const r = resoudreOssature(e); assert.equal(r.etat, 'ok', m.nom + ' : ' + r.message); r.res.bilan.reste.forEach(q => assert.ok(Math.abs(q) < 1e-4, m.nom + ' équilibre ' + q));
  }
  // treillis isostatiques : effort dans la membrure de la poutre en N = M / H (méthode des sections, Ritter)
  const e = modeleOssature('pratt').creer({ L: 12, H: 1.5, n: 6 }); for (let i = 7; i < 14; i++) E.poserForceOss(e, e.noeuds[i].id, { Fy: i === 7 || i === 13 ? -5000 : -10000 }); const r = resoudreOssature(e); assert.equal(r.res.hyper, 0);
  const M3 = 25000 * 6 - 10000 * (4 + 2); pres(valeurPoutre(r.res, 8, 1).N, -M3 / 1.5, 'membrure haute au milieu', 1e-6); // moments au nœud bas du milieu
  assert.equal(resoudreOssature(modeleOssature('warren').creer({ L: 12, H: 1.5, n: 6 })).etat, 'incomplet');
});

test('exemples : résultats du manuel RDM 7', () => {
  const r = EXEMPLES_OSSATURE.map(x => { const e = x.creer(), q = resoudreOssature(e); assert.equal(q.etat, 'ok', x.nom + ' ' + q.message); return [e, q]; });
  pres(r[0][1].res.noeuds[1].u, 2.2144e-3, 'ex. 1'); pres(reactionNoeud(r[1][1].res, 0).Ry, 54000, 'E1'); pres(r[2][1].max.M.val < 0 ? -r[2][1].max.M.val : r[2][1].max.M.val, 387500, 'E3'); pres(Math.abs(valeurPoutre(r[r.length - 1][1].res, 0, 0).M), 7500, 'potence'); pres(resoudreFlambement(...r[5]).modes[0].lambda, 22.846, 'F8'); pres(resoudreModes(r[6][0]).modes[0].f, 8.78, 'D4'); pres(resoudreModes(r[7][0]).modes[0].f, 7.62, 'D8');
  const [e, q] = r[3]; assert.equal(e.cas.length, 3); assert.equal(E.nomChargement(e), '1,35 G + 1,5 N'); assert.ok(q.max.taux.val < 1, 'portique correct');
});

test('fichier : aller et retour, contenu abîmé', () => {
  for (const x of EXEMPLES_OSSATURE) { const e = x.creer(), f = E.depuisFichierOss(E.versFichierOss(e)), a = resoudreOssature(e), b = resoudreOssature(f); pres(b.max.M.val || 1, a.max.M.val || 1, x.nom, 1e-12); pres(b.max.d.val, a.max.d.val, x.nom, 1e-9); assert.equal(f.titre, e.titre); assert.equal(E.nomChargement(f), E.nomChargement(e)); assert.deepEqual(f.unites, e.unites); }
  assert.throws(() => E.depuisFichierOss('{'), /lisible/); assert.throws(() => E.depuisFichierOss('{"format":"autre"}'), /Ossatures/); const e = EXEMPLES_OSSATURE[0].creer(), o = JSON.parse(E.versFichierOss(e)); o.poutres[0].b = 'zz'; assert.throws(() => E.depuisFichierOss(JSON.stringify(o)), /abîmé/); const p = JSON.parse(E.versFichierOss(e)); p.noeuds[1].x = 'a'; assert.throws(() => E.depuisFichierOss(JSON.stringify(p)), /abîmé/);
});

test('rotules, treillis, groupes, masse', () => {
  const { e, n, p } = portique(); E.poserSectionOss(e, IPE); E.articulerNoeud(e, n[1]); assert.equal(e.poutres[1].rotA, true); assert.equal(e.poutres[0].rotB, false); assert.throws(() => E.articulerNoeud(e, n[0]), /deux poutres/); E.toutArticuler(e, true); assert.ok(e.poutres.every(q => q.rotA && q.rotB)); E.toutArticuler(e, false);
  E.poserSectionOss(e, { type: 'profil', nom: 'HEA 200' }, [p[1]]); const g = E.groupes(e, 'section'); assert.deepEqual(g.map(q => q.poutres), [[1, 3], [2]]); pres(masseOssature(e), 7850 * (28.48e-4 * 6 + 53.83e-4 * 4), 'masse');
  const t = tableauPoutres; assert.equal(typeof t, 'function'); assert.equal(versMoteurOss(Object.assign(e)).poutres.length, 3);
});

test('masses : pose, coupure, suppression, fichier ; flambement et modes décrits', () => {
  const e = EXEMPLES_OSSATURE[7].creer(), f0 = resoudreModes(e).modes[0].f; assert.equal(E.poserMasse(e, { noeud: e.noeuds[1].id, valeur: 2 }), true); assert.equal(e.masses.length, 2); assert.throws(() => E.poserMasse(e, { noeud: e.noeuds[1].id, valeur: 0 }), /plus grande que 0/);
  E.ajouterNoeudOss(e, 0.3, 0); assert.equal(e.masses.length, 3); pres(resoudreModes(e).modes[0].f, f0, 'fréquence inchangée par la coupure', 1e-4); const g = E.depuisFichierOss(E.versFichierOss(e)); pres(resoudreModes(g).modes[0].f, f0, 'fichier', 1e-4); assert.ok(T.decrireOssature(e).includes('Masse de 2 kg au nœud 2.')); E.supprimerNoeudOss(e, e.noeuds[1].id); assert.equal(e.masses.length, 1); E.supprimerMasse(e, e.masses[0].id); assert.equal(e.masses.length, 0);
  const p = EXEMPLES_OSSATURE[5].creer(), r = resoudreOssature(p); r.propre = { flambement: resoudreFlambement(p, r), modes: resoudreModes(p) }; assert.match(T.decrireResultatOss(p, r, 'flambement')[0], /multipliées par 22,85/); assert.match(T.decrireResultatOss(p, r, 'flambement').join(' '), /longueur de flambement 2,4 m \(2 fois/); assert.match(T.decrireResultatOss(p, r, 'modes')[0], /Hz/); assert.equal(T.tableauxOssature(p, r, 'flambement').length, 2); E.poserForceOss(p, p.noeuds[1].id, { Fy: -50000 }); const q = resoudreOssature(p); assert.match(T.phraseFlambement(resoudreFlambement(p, q)), /flambe sous ces charges/); assert.match(T.phraseFlambement({ modes: [{ lambda: 5 }] }), /second ordre/);
  E.poserForceOss(p, p.noeuds[1].id, { Fy: 1000 }); const z = resoudreOssature(p); assert.match(resoudreFlambement(p, z).message, /Aucune poutre/); const l = E.ossatureVide(); assert.match(resoudreModes(l).message, /Nouvelle étude/); const li = modeleOssature('potence').creer({ L: 1, H: 2 }); li.liaisons = []; assert.equal(resoudreModes(li).modes.filter(m => m.rigide).length, 3);
});

test('description et annonces', () => {
  const e = EXEMPLES_OSSATURE[2].creer(), r = resoudreOssature(e), d = T.decrireOssature(e); assert.equal(d[0], 'Ossature de 5 nœuds et 4 poutres.'); assert.ok(d.includes('Nœud 1 en x = −3 m, y = 0 m : articulation.')); assert.ok(d.includes('Poutre 2, du nœud 2 au nœud 3, longueur 3 m, rotule au nœud 3.')); assert.ok(d.includes('Au nœud 2, force de 40 kN vers la droite.')); assert.ok(d.includes('Sur la poutre 1, charge répartie horizontale 10 kN/m vers la droite.'));
  assert.match(T.decrireResultatOss(e, r, 'M')[0], /Moment fléchissant : la plus grande valeur est −38[78] kN·m dans la poutre/); assert.match(T.decrireResultatOss(e, r, 'reactions')[1], /Nœud 1 : 12,5 kN vers la gauche, 95,8 kN vers le haut/); assert.match(T.decrireResultatOss(e, r, 'N').join(' '), /compression/); ['deformee', 'T', 'sigma'].forEach(v => assert.ok(T.decrireResultatOss(e, r, v).length > 1)); assert.equal(T.tableauxOssature(e, r).length, 3);
  const f = E.depuisFichierOss(E.versFichierOss(e)); E.poserForceOss(f, f.noeuds[2].id, { Mz: -2000 }); const a = T.annoncerOssature(E.depuisFichierOss(E.versFichierOss(e)), f); assert.deepEqual(a, ['Au nœud 3, couple de 2 kN·m dans le sens horaire, ajouté']);
  assert.equal(T.etapeOssature(E.ossatureVide(), null, 'modele'), 'noeuds'); assert.equal(T.etapeOssature(e, null, 'modele'), 'resultats'); assert.ok(T.legendeOssature({ poutre: 'blanc', noeud: 'jaune', liaison: 'violet', charge: 'orange', courbe: 'bleu' }, 'M').length === 5); assert.match(T.bullePoutre(e, e.poutres[0], r), /σ max/); assert.match(T.bulleNoeudOss(e, e.noeuds[0], r), /Action de liaison/);
});
