// =====================================================================
// Modèle d'étude (src/modele/) : saisies, nœuds, liaisons, charges,
// annuler / rétablir, passage au moteur, notice, fichier.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/modele/index.js';

const proche = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} au lieu de ${b}`);

/** Solive de référence (valeurs vérifiées dans RDM 7). */
function solive() {
  const e = D.etudeVide();
  D.creerNoeuds(e, [0, 5.905]);
  e.section = { type: 'profil', nom: 'IPE 240' };
  e.noeuds.forEach(n => D.poserLiaison(e, n.id, 'appui'));
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[1].id, -8112);
  return e;
}
/** Exemple 1 du manuel RDM – Flexion (§6), 6 nœuds. */
function exemple1() {
  const e = D.etudeVide();
  D.creerNoeuds(e, [0, 0.7, 1.4, 2.1, 2.45, 2.8]);
  e.materiau = { code: '', nom: 'Acier', E: 200000e6, rho: 8000, sigmaE: 250e6 };
  e.section = { type: 'rect', b: 50, h: 60 };
  const id = k => e.noeuds[k - 1].id;
  D.poserLiaison(e, id(1), 'encastrement'); [2, 3, 4].forEach(k => D.poserLiaison(e, id(k), 'appui')); D.poserLiaison(e, id(6), 'encastrement');
  D.poserRepartie(e, 'uniforme', id(1), id(3), -20000);
  D.poserForce(e, id(5), -5000, 0);
  return e;
}

test('saisie : virgule, point, espaces, signe moins typographique', () => {
  assert.equal(D.lireNombre('5,905'), 5.905); assert.equal(D.lireNombre('5.905'), 5.905);
  assert.equal(D.lireNombre(' −8 112 '), -8112); assert.equal(D.lireNombre('2e3'), 2000);
  assert.equal(D.lireNombre(''), null); assert.ok(Number.isNaN(D.lireNombre('abc'))); assert.ok(Number.isNaN(D.lireNombre('1,2,3')));
  assert.throws(() => D.nombreObligatoire('', 'abscisse du nœud 2'), /Il manque une valeur : abscisse du nœud 2/);
  assert.throws(() => D.nombreObligatoire('abc', 'E'), /n'est pas un nombre/);
  assert.throws(() => D.nombreObligatoire('-3', 'E', { positif: true }), /plus grande que 0/);
  assert.throws(() => D.nombreObligatoire('2,5', 'Nombre', { entier: true }), /entier/);
});

test('affichage : unités lisibles en français', () => {
  const a = D.afficheurs({ force: 'kN' });
  assert.equal(a.fleche.txt(-0.0157128), '−15,713 mm'); assert.equal(a.x.txt(2.9525), '2,953 m');
  assert.equal(a.x.txt(0.7), '0,70 m'); assert.equal(a.moment.txt(35357.19), '35,357 kN·m');
  assert.equal(D.fr(-8112, 0), '−8 112'); assert.equal(D.fr(0.00001, 2), '0,00'); assert.equal(D.pourChamp(5.905), '5,905');
  assert.equal(D.fr(210000), '210\u202f000');
  assert.equal(D.frCourt(39.12, 5), '39,12'); assert.equal(D.frCourt(166.66667, 5), '166,67'); assert.equal(D.frCourt(109234.4, 4), '109\u202f200');
  assert.equal(a.repartie.donnee(-8112), '−8,112\u00a0kN/m'); assert.equal(D.afficheurs().force.donnee(-5000), '−5\u202f000\u00a0N');
});

test('solive de référence : 15,71 mm à 2,95 m (RDM 7) et 5pL⁴/384EI', () => {
  const r = D.resoudre(solive());
  assert.equal(r.etat, 'ok');
  proche(r.extrema.v.min, -15.71e-3); proche(r.extrema.v.xmin, 2.9525, 1e-4);
  proche(r.extrema.v.min, -5 * 8112 * 5.905 ** 4 / (384 * 210000e6 * 3892e-8), 1e-6);
  proche(r.extrema.Mf.max, 8112 * 5.905 ** 2 / 8, 1e-9);
  proche(r.noeuds[0].reaction.Fy, 8112 * 5.905 / 2, 1e-9);
});

test('exemple 1 du manuel : réactions, flèches et contraintes identiques', () => {
  const r = D.resoudre(exemple1()), N = r.noeuds;
  [[1, 6716.52], [2, 15133.93], [3, 6531.25], [4, 1366.07], [6, 3252.23]].forEach(([k, F]) => proche(N[k - 1].reaction.Fy, F, 1e-5));
  proche(N[0].reaction.Mz, 750.52, 1e-5); proche(N[5].reaction.Mz, -613.02, 1e-5);
  assert.equal(N[4].reaction, null); assert.equal(N[1].reaction.Mz, null);
  proche(N[4].v, -0.079487e-3); proche(N[4].thD * 180 / Math.PI, 0.004889);
  proche(r.extrema.Mf.max, 591.77); proche(r.extrema.Mf.min, -948.96); proche(r.sigmaMax, 31.63e6);
  proche(r.extrema.sSup.max, 31.63e6); proche(r.extrema.sSup.xmax, 0.7);
});

test('plus de 15 nœuds, et abscisse de départ différente de 0', () => {
  const e = D.etudeVide();
  D.creerNoeuds(e, Array.from({ length: 31 }, (_, i) => 1 + i * 0.2));
  e.section = { type: 'profil', nom: 'IPE 240' };
  D.poserLiaison(e, e.noeuds[0].id, 'appui'); D.poserLiaison(e, e.noeuds[30].id, 'appui');
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[30].id, -1000);
  const r = D.resoudre(e);
  proche(r.extrema.v.min, -5 * 1000 * 6 ** 4 / (384 * 210000e6 * 3892e-8), 1e-6); proche(r.extrema.v.xmin, 4, 1e-4);
  proche(r.noeuds[15].v, r.extrema.v.min, 1e-6);
});

test('nœuds : ajouter, déplacer, supprimer, messages', () => {
  const e = exemple1();
  D.ajouterNoeud(e, 1.05); assert.equal(e.noeuds.length, 7); assert.equal(D.numero(e, e.noeuds[2].id), 3);
  proche(D.resoudre(e).noeuds[2].v, -0.125743e-3);
  assert.throws(() => D.ajouterNoeud(e, 1.05), /même abscisse/);
  assert.throws(() => D.ajouterNoeud(e, 1.0501), /trop proches/);
  assert.throws(() => D.deplacerNoeud(e, e.noeuds[2].id, 3), /avant le nœud 4/);
  D.deplacerNoeud(e, e.noeuds[2].id, 1.1); assert.equal(e.noeuds[2].x, 1.1);
  D.modifierAbscisses(e, e.noeuds.map(q => q.x * 2)); assert.equal(e.noeuds[6].x, 5.6); assert.equal(e.liaisons.length, 5);
  assert.throws(() => D.modifierAbscisses(e, [0, 1]), /nombre d'abscisses/);
  const n = e.noeuds[0].id, avant = e.charges.length;
  assert.equal(D.supprimerNoeud(e, n), 2); assert.equal(e.charges.length, avant - 1);
  const p = solive(); assert.throws(() => D.supprimerNoeud(p, p.noeuds[0].id), /au moins 2 nœuds/);
  assert.throws(() => D.creerNoeuds(D.etudeVide(), [0, 2, 1]), /croissantes/);
  assert.throws(() => D.creerNoeuds(D.etudeVide(), [0, 0]), /longueur nulle/);
});

test('liaisons : remplacement, rotule, valeurs', () => {
  const e = exemple1(), id = k => e.noeuds[k - 1].id, en = k => e.liaisons.filter(l => l.noeud === id(k)).map(l => l.type);
  D.poserLiaison(e, id(1), 'appui'); assert.deepEqual(en(1), ['appui']);
  D.poserLiaison(e, id(1), 'ressort_r', 5e4); assert.deepEqual(en(1), ['appui', 'ressort_r']);
  D.poserLiaison(e, id(1), 'encastrement'); assert.deepEqual(en(1), ['encastrement']);
  assert.throws(() => D.poserLiaison(e, id(6), 'rotule'), /nœud intérieur/);
  D.poserLiaison(e, id(2), 'rotule'); assert.deepEqual(en(2), ['appui', 'rotule']);
  assert.throws(() => D.poserLiaison(e, id(2), 'encastrement'), /rotule/);
  assert.throws(() => D.poserLiaison(e, id(3), 'deplacement', NaN), /manque/);
});

test('charges : jamais doublées en cachette, modifiables', () => {
  const e = solive(), [a, b] = e.noeuds.map(n => n.id);
  D.poserRepartie(e, 'uniforme', a, b, -8112); assert.equal(e.charges.length, 1, 'même charge reposée : pas de cumul');
  const c = D.poserRepartie(e, 'lineaire', b, a, -1, -2); assert.equal(c.origine, a); assert.equal(c.p1, -2);
  D.poserForce(e, a, -10, 0); D.poserForce(e, a, -20, 0);
  assert.deepEqual(e.charges.filter(q => q.type === 'force').map(q => q.Fy), [-20]);
  const f = e.charges.find(q => q.type === 'force'); D.poserForce(e, b, -30, 0, f.id);
  assert.equal(e.charges.filter(q => q.type === 'force').length, 1);
  assert.throws(() => D.poserForce(e, a, 0, 0), /nuls/); assert.throws(() => D.poserRepartie(e, 'uniforme', a, a, -1), /différents/);
  D.poserPoidsPropre(e); D.poserPoidsPropre(e); assert.equal(e.charges.filter(q => q.type === 'poids_propre').length, 1);
});

test('poids propre : g = 10 m/s² comme RDM 7 (exemple 8 du manuel)', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 10]);
  e.materiau = { code: '', nom: 'Acier', E: 200000e6, rho: 8000, sigmaE: 250e6 }; e.section = { type: 'rond', D: 32 };
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserLiaison(e, e.noeuds[1].id, 'appui'); D.poserPoidsPropre(e);
  proche(D.resoudre(e).sigmaMax, 250e6);
});

test('messages : étude incomplète, poutre qui peut bouger, vraie ou fausse', () => {
  const v = D.etudeVide(); assert.match(D.resoudre(v).message, /nœuds/);
  const e = solive(); e.section = null; assert.match(D.resoudre(e).message, /la section droite/);
  const m = solive(); D.supprimerLiaison(m, m.liaisons[1].id);
  const r = D.resoudre(m); assert.equal(r.etat, 'mecanisme'); assert.match(r.message, /La poutre peut bouger/);
  assert.equal(D.estMecanisme(m), true); assert.equal(D.estMecanisme(solive()), false);
  const h = exemple1(); // rotules : une de trop rend le tronçon mobile
  h.liaisons = []; const id = k => h.noeuds[k - 1].id;
  D.poserLiaison(h, id(1), 'appui'); D.poserLiaison(h, id(6), 'appui'); D.poserLiaison(h, id(3), 'rotule');
  assert.equal(D.estMecanisme(h), true); assert.equal(D.resoudre(h).etat, 'mecanisme');
  D.poserLiaison(h, id(1), 'encastrement'); assert.equal(D.estMecanisme(h), false); assert.equal(D.resoudre(h).etat, 'ok');
  const p = solive(); p.noeuds.splice(1, 0, { id: 'proche', x: 0.001 }); D.poserForce(p, 'proche', -1, 0);
  assert.match(D.resoudre(p).message, /trop proches/, 'pas de faux message « la poutre peut bouger »');
});

test('déplacement imposé seul : calcul possible sans charge', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 0.05, 0.1]); e.section = { type: 'rect', b: 10, h: 1 };
  e.materiau = { code: '', nom: 'x', E: 100000e6, rho: 1, sigmaE: 1e8 };
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserLiaison(e, e.noeuds[1].id, 'appui'); D.poserLiaison(e, e.noeuds[2].id, 'deplacement', -1e-3);
  proche(D.resoudre(e).noeuds[2].reaction.Fy, -1.142857); // exemple 5 du manuel
});

test('valeur en un point : deux valeurs au droit d\'un appui', () => {
  const r = D.resoudre(exemple1());
  const p = D.valeursEnUnPoint(r, 0.7); assert.equal(p.length, 2);
  proche(p[1].v.T - p[0].v.T, -15133.93); assert.equal(D.valeursEnUnPoint(r, 1).length, 1);
});

test('annuler / rétablir ; une erreur ne change rien', () => {
  const h = D.creerHistorique(solive());
  h.modifier(e => D.ajouterNoeud(e, 2)); assert.equal(h.courant().noeuds.length, 3);
  assert.throws(() => h.modifier(e => D.ajouterNoeud(e, 2))); assert.equal(h.courant().noeuds.length, 3);
  assert.equal(h.annuler().noeuds.length, 2); assert.equal(h.peutAnnuler(), false); assert.equal(h.retablir().noeuds.length, 3);
  h.annuler(); h.modifier(e => D.poserPoidsPropre(e)); assert.equal(h.peutRetablir(), false);
});

test('fichier : aller-retour, fichiers abîmés refusés', () => {
  const e = exemple1(), f = D.depuisFichier(D.versFichier(e));
  proche(D.resoudre(f).noeuds[1].reaction.Fy, 15133.93, 1e-5); assert.equal(f.materiau.E, 200000e6);
  assert.throws(() => D.depuisFichier('bonjour'), /lisible/); assert.throws(() => D.depuisFichier('{}'), /n'est pas une étude/);
  assert.throws(() => D.depuisFichier(JSON.stringify(Object.assign({}, e, { noeuds: [{ id: 'a', x: 0 }] }))), /abîmé/);
});

test('sauvegarde automatique : aller-retour, absence, contenu abîmé, stockage refusé', () => {
  const boite = new Map();
  const stockage = { getItem: k => (boite.has(k) ? boite.get(k) : null), setItem: (k, v) => boite.set(k, v), removeItem: k => boite.delete(k) };
  assert.equal(D.relireSauvegarde(stockage), null);
  const e = exemple1(); e.titre = 'Exemple 1';
  assert.equal(D.sauvegarder(stockage, e, 1795540000000), true);
  const r = D.relireSauvegarde(stockage);
  assert.equal(r.date, 1795540000000); assert.equal(r.etude.titre, 'Exemple 1');
  proche(D.resoudre(r.etude).noeuds[1].reaction.Fy, 15133.93, 1e-5);
  boite.set([...boite.keys()][0], '{abîmé'); assert.equal(D.relireSauvegarde(stockage), null);
  D.sauvegarder(stockage, e, 1); D.effacerSauvegarde(stockage); assert.equal(D.relireSauvegarde(stockage), null);
  const refus = { getItem() { throw new Error('refus'); }, setItem() { throw new Error('plein'); }, removeItem() { throw new Error('refus'); } };
  assert.equal(D.sauvegarder(refus, e, 1), false); assert.equal(D.relireSauvegarde(refus), null); D.effacerSauvegarde(refus);
});

test('notice : parties dans l\'ordre de RDM 7 et réactions de l\'exemple 1', () => {
  const e = exemple1(), n = D.construireNotice(e, D.resoudre(e)), titres = n.map(p => p.titre);
  const ordre = ['Nœuds', 'Matériau', 'Section', 'Liaisons', 'Charges', 'Déplacements nodaux', 'Efforts', 'Actions de liaison'];
  let k = -1; ordre.forEach(o => { const i = titres.findIndex(t => t.includes(o)); assert.ok(i > k, o); k = i; });
  const actions = n.find(p => p.titre.includes('Actions de liaison')).tableau.lignes;
  assert.deepEqual(actions[0], ['1', '0,00', '6 716,52', '750,52']); assert.deepEqual(actions[4], ['6', '2,80', '3 252,23', '−613,02']);
  assert.match(D.construireNotice(D.etudeVide(), D.resoudre(D.etudeVide())).at(-1).textes[0], /manque/);
});

test('rapport L/flèche : travée, poutre continue, console', () => {
  const s = D.resoudre(solive()); assert.equal(s.rapport.type, 'travée'); assert.equal(s.rapport.n, Math.floor(5.905 / 0.0157128)); proche(s.rapport.L, 5.905, 1e-9);
  const c = D.resoudre(exemple1()); assert.equal(c.rapport.type, 'travée'); proche(c.rapport.L, 0.7, 1e-9);
  const e = D.EXEMPLES[2].creer(), r = D.resoudre(e); assert.equal(r.rapport.type, 'console'); proche(r.rapport.L, 2.5, 1e-9); assert.equal(r.rapport.n, 239);
  assert.ok(D.construireNotice(e, r).some(p => p.textes.some(x => x.includes('L/239'))));
});

test('exemples : tous calculables, aucune solive de référence', () => {
  assert.equal(D.EXEMPLES.length, 8);
  D.EXEMPLES.forEach(x => { const e = x.creer(); assert.equal(D.resoudre(e).etat, 'ok', x.nom); assert.notEqual(D.longueur(e), 5.905); });
});

// Degré d'hyperstaticité (RDM classique : h = inconnues de liaison − équations de la statique ;
// poutre plane, efforts horizontaux ignorés : 2 équations, + 1 par rotule).
test('degré d\'hyperstaticité : cas classiques', () => {
  const poutre = (xs, liaisons) => {
    const e = D.etudeVide(); D.creerNoeuds(e, xs);
    liaisons.forEach(([k, t]) => D.poserLiaison(e, e.noeuds[k].id, t));
    return D.degreHyperstatique(e);
  };
  assert.deepEqual(poutre([0, 4], [[0, 'appui'], [1, 'appui']]), { inconnues: 2, equations: 2, degre: 0 }); // deux appuis simples
  assert.equal(poutre([0, 4], [[0, 'encastrement']]).degre, 0); // console
  assert.equal(poutre([0, 4, 8], [[0, 'appui'], [1, 'appui'], [2, 'appui']]).degre, 1); // poutre continue, deux travées
  assert.equal(poutre([0, 0.7, 2.7, 4.7, 5], [[0, 'encastrement'], [4, 'encastrement']]).degre, 2); // bi-encastrée
  assert.equal(poutre([0, 2, 4], [[0, 'encastrement'], [1, 'rotule'], [2, 'appui']]).degre, 0); // poutre Gerber
  assert.equal(poutre([0, 4], [[0, 'appui']]).degre, -1); // mécanisme
  assert.equal(D.texteHyperstatique({ inconnues: 3, equations: 2, degre: 1 }), 'hyperstatique de degré 1 (3 inconnues, 2 équations)');
});
test('flèche admissible L/n : solive sur deux appuis, 5pL⁴/384EI', () => {
  // f = 5pL⁴/384EI (formule classique, flèche au milieu d'une poutre sur deux appuis sous charge uniforme)
  // IPE 240 : Iz = 3 892 cm⁴ (NF EN 10365) ; E = 210 000 MPa ; p = 8 112 N/m ; L = 5,905 m
  const e = solive(), L = 5.905, f = 5 * 8112 * L ** 4 / (384 * 210000e6 * 3892e-8);
  assert.equal(D.verifierFleche(e, D.resoudre(e)), null);
  D.poserFlecheAdmissible(e, 300);
  let v = D.verifierFleche(e, D.resoudre(e));
  proche(v.fleche, f); proche(v.admissible, L / 300); proche(v.x, L / 2, 1e-2);
  assert.equal(v.rapport, Math.floor(L / f)); assert.equal(v.ok, true); assert.equal(v.type, 'travée');
  D.poserFlecheAdmissible(e, 400);
  assert.equal(D.verifierFleche(e, D.resoudre(e)).ok, false); // L/f ≈ 375,8 < 400
  assert.equal(D.depuisFichier(D.versFichier(e)).flecheAdm, 400);
  assert.throws(() => D.poserFlecheAdmissible(e, 0), /positif/);
  D.poserFlecheAdmissible(e, '');
  assert.equal(e.flecheAdm, undefined);
});
test('flèche admissible : travées et console comptées chacune avec sa longueur', () => {
  const e = D.etudeVide();
  D.creerNoeuds(e, [0, 4, 6, 7]);
  [0, 1, 2].forEach(k => D.poserLiaison(e, e.noeuds[k].id, 'appui'));
  const s = D.segmentsFlecheAdmissible(e, 200);
  assert.deepEqual(s.map(q => [q.x0, q.x1, q.type]), [[0, 4, 'travée'], [4, 6, 'travée'], [6, 7, 'console']]);
  proche(s[0].admissible, 0.02); proche(s[2].admissible, 0.005);
});
test('contrainte admissible : saisie, comparaison et fichier', () => {
  const e = solive();
  assert.deepEqual(D.contrainteLimite(e), { valeur: 235e6, nom: 'limite élastique' });
  D.poserContrainteAdmissible(e, 200e6);
  assert.deepEqual(D.contrainteLimite(e), { valeur: 200e6, nom: 'contrainte admissible' });
  assert.equal(D.depuisFichier(D.versFichier(e)).sigmaAdm, 200e6);
  assert.throws(() => D.poserContrainteAdmissible(e, -5), /positif/);
  D.poserContrainteAdmissible(e, null);
  assert.equal(e.sigmaAdm, undefined);
});
