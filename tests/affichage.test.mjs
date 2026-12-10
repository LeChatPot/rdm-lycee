// =====================================================================
// Accessibilité : réglages d'affichage, contrastes, placement des
// étiquettes, description en texte, annonces et lecture à voix haute.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/modele/index.js';
import * as R from '../src/modele/reglages.js';
import * as P from '../src/modele/placement.js';
import * as T from '../src/modele/description.js';
import { pourVoix } from '../src/modele/texte_voix.js';

const sansNbsp = l => [].concat(l).join(' ').replace(/[  ]/g, ' ');
function poutre(L, profil, p) {
  const e = D.etudeVide();
  D.creerNoeuds(e, [0, L]);
  e.section = { type: 'profil', nom: profil };
  e.noeuds.forEach(n => D.poserLiaison(e, n.id, 'appui'));
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[1].id, p);
  return e;
}
function memoire() { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; }, removeItem: k => { delete m[k]; } }; }

test('réglages : adresse, préréglage, valeurs inconnues ignorées', () => {
  assert.deepEqual(R.lireAdresse('?mode=facile'), R.reglagesFaciles());
  assert.equal(R.lireAdresse('?volet=A'), null); assert.equal(R.lireAdresse(''), null);
  const r = R.lireAdresse('?taille=150&contraste=fort&fond=clair');
  assert.deepEqual([r.facile, r.taille, r.contraste, r.fond], [false, 150, 'fort', 'clair']);
  const f = R.lireAdresse('?mode=facile&taille=200&fond=sombre&info=une&quadrillage=oui&description=non');
  assert.deepEqual([f.facile, f.taille, f.fond, f.info, f.quadrillage, f.description], [true, 200, 'sombre', 'une', true, false]);
  assert.deepEqual(R.lireAdresse('?taille=137&contraste=x&fond=rose'), R.reglagesDefaut());
  assert.deepEqual(R.validerReglages({ taille: '200', facile: 'oui', autre: 1 }), Object.assign(R.reglagesDefaut(), { taille: 200 }));
  for (const a of ['?mode=facile', '?mode=facile&taille=200&fond=sombre', '?taille=125&quadrillage=non', '']) assert.equal(R.ecrireAdresse(R.lireAdresse(a) || R.reglagesDefaut()), a);
});

test('réglages : mémoire du navigateur, adresse prioritaire, stockage interdit', () => {
  const s = memoire(), r = R.reglagesFaciles();
  assert.deepEqual(R.lireReglages('', s), R.reglagesDefaut());
  assert.equal(R.garderReglages(s, r), true); assert.deepEqual(R.lireReglages('', s), r);
  assert.equal(R.lireReglages('?taille=125', s).taille, 125); assert.equal(R.lireReglages('?taille=125', s).facile, false);
  R.oublierReglages(s); assert.deepEqual(R.lireReglages('', s), R.reglagesDefaut());
  const interdit = { getItem() { throw new Error('non'); }, setItem() { throw new Error('non'); }, removeItem() { throw new Error('non'); } };
  assert.deepEqual(R.lireReglages('', interdit), R.reglagesDefaut()); assert.equal(R.garderReglages(interdit, r), false); R.oublierReglages(interdit);
  assert.deepEqual(R.lireReglages('', null), R.reglagesDefaut());
  s.setItem(R.CLE_REGLAGES, '{abîmé'); assert.deepEqual(R.lireReglages('', s), R.reglagesDefaut());
});

test('réglages : tailles de texte (21 px au moins en lecture facilitée, 28 px à 200 %)', () => {
  const t = o => R.tailleTexte(Object.assign(R.reglagesDefaut(), o));
  assert.deepEqual([t({}), t({ taille: 125 }), t({ taille: 150 }), t({ taille: 200 })], [14, 17.5, 21, 28]);
  assert.deepEqual([t({ facile: true }), t({ facile: true, taille: 125 }), t({ facile: true, taille: 200 })], [21, 21, 28]);
  assert.equal(R.echelle(R.reglagesFaciles()), 1.5);
});

test('couleurs : contraste fort à 7:1 partout, dessin normal aussi, pas d\'opposition rouge / vert', () => {
  for (const fond of ['sombre', 'clair']) for (const c of ['normal', 'fort']) {
    const p = R.COULEURS[fond][c];
    Object.keys(p).filter(k => k !== 'nuit').forEach(k => assert.ok(R.contraste(p[k], p.nuit) >= 7, `${fond} ${c} ${k} : ${R.contraste(p[k], p.nuit)}`));
    Object.values(p).forEach(v => { // aucune couleur franchement verte
      const [r, g, b] = [1, 3, 5].map(i => parseInt(v.substr(i, 2), 16));
      assert.ok(!(g > r * 1.15 && g > b * 1.15), 'vert : ' + v);
    });
  }
  for (const k of ['clair', 'sombre']) {
    const p = R.COULEURS_INTERFACE[k];
    for (const t of ['texte', 'gris', 'inactif']) for (const f of ['fond', 'surface', 'surface2', 'accentClair', 'consigne', 'neutre', 'ok', 'info', 'attention']) assert.ok(R.contraste(p[t], p[f]) >= 7, `${k} ${t} sur ${f} : ${R.contraste(p[t], p[f])}`);
    assert.ok(R.contraste(p.accent, p.accentTexte) >= 7 && R.contraste(p.erreur, p.erreurFond) >= 7 && R.contraste(p.erreur, p.surface) >= 7 && R.contraste(p.focus, p.surface) >= 7);
  }
  assert.ok(Math.abs(R.contraste('#000000', '#ffffff') - 21) < 1e-9);
});

test('couleurs : style « Atelier » de l\'affichage normal au niveau AA (WCAG 2.1, 1.4.3 : 4,5:1)', () => {
  const p = R.COULEURS_INTERFACE.normal;
  for (const t of ['texte', 'gris']) for (const f of ['fond', 'surface', 'surface2', 'accentClair', 'consigne', 'neutre', 'ok', 'info', 'attention']) assert.ok(R.contraste(p[t], p[f]) >= 4.5, `${t} sur ${f} : ${R.contraste(p[t], p[f])}`);
  assert.ok(R.contraste(p.accentTexte, p.accent) >= 4.5, 'bouton principal');
  assert.ok(R.contraste(p.fonce, p.accentClair) >= 4.5 && R.contraste(p.fonce, p.surface) >= 4.5, 'bouton choisi');
  assert.ok(R.contraste(p.erreur, p.erreurFond) >= 4.5 && R.contraste(p.focus, p.surface) >= 3, 'erreur et focus');
  for (const k of ['normal', 'clair', 'sombre']) assert.deepEqual(Object.keys(R.COULEURS_INTERFACE[k]).sort(), Object.keys(p).sort(), k + ' : mêmes noms de couleurs');
});

test('étiquettes : jamais l\'une sur l\'autre ni sur un trait, rappels qui ne croisent rien', () => {
  assert.equal(P.segmentTouche([0, 0, 10, 10], [-5, 5, 15, 5]), true); assert.equal(P.segmentTouche([0, 0, 10, 10], [-5, 11, 15, 11]), false); assert.equal(P.segmentTouche([0, 0, 10, 10], [2, 2, 3, 3]), true);
  let g = 12345; const alea = () => { g = (g * 1103515245 + 12345) % 2147483648; return g / 2147483648; };
  let posees = 0;
  for (let k = 0; k < 60; k++) {
    const p = P.creerPlan([2, 2, 600, 300], 2);
    p.segment(40, 150, 560, 150, 8);
    const n = 3 + Math.floor(alea() * 8), xs = Array.from({ length: n }, () => 50 + alea() * 500);
    xs.forEach(x => p.rect([x - 15, 152, x + 15, 185]));
    const rappels = [];
    xs.forEach(x => { const l = 40 + alea() * 120, z = [x - 15, 152, x + 15, 185], q = p.placer(l, 17, P.positionsAutour(x, 165, l, 17, 20, 'dgbh', 8, 12), r => P.traitRappel(z, r, 14)); if (q) { posees++; if (q.trait) rappels.push(q.trait); } });
    p.posees.forEach((a, i) => {
      assert.ok(a[0] >= 2 && a[1] >= 2 && a[2] <= 600 && a[3] <= 300, 'dans le cadre');
      p.posees.slice(i + 1).forEach(b => assert.ok(!P.rectTouche(a, b), 'recouvrement'));
      p.rects.forEach(b => assert.ok(!P.rectTouche(a, b), 'sur un symbole'));
      assert.ok(!P.segmentTouche(a, [40, 150, 560, 150]), 'sur la poutre');
      rappels.forEach(t => assert.ok(!P.segmentTouche([a[0] + 1, a[1] + 1, a[2] - 1, a[3] - 1], t), 'rappel sur une étiquette'));
    });
  }
  assert.ok(posees > 250, posees + ' étiquettes posées');
  assert.equal(P.creerPlan([0, 0, 50, 50], 2).placer(80, 10, [[0, 0]]), null);
  assert.equal(P.traitRappel([0, 0, 10, 10], [15, 0, 30, 10], 14), null); assert.deepEqual(P.traitRappel([0, 0, 10, 10], [40, 0, 60, 10], 14), [10, 5, 40, 5]);
});

test('description : poutre, nœuds, charges (exemple de la demande)', () => {
  const e = poutre(5.905, 'IPE 240', -8112);
  assert.equal(sansNbsp(T.decrireModele(e).slice(0, 4)), 'Poutre de 5,905 m. Nœud 1 à x = 0 m : appui simple. Nœud 2 à x = 5,905 m : appui simple. Charge répartie de 8,11 kN/m vers le bas sur toute la poutre.');
  assert.match(sansNbsp(T.decrireModele(e)), /Matériau : Acier S235\. Section : IPE 240/);
  assert.deepEqual(T.decrireModele(D.etudeVide()), ['Aucune étude ouverte.']);
  const q = D.etudeVide(); D.creerNoeuds(q, [0, 1, 3]);
  D.poserLiaison(q, q.noeuds[0].id, 'encastrement'); D.poserLiaison(q, q.noeuds[2].id, 'ressort_v', 500000);
  D.poserForce(q, q.noeuds[1].id, 2000, -300); D.poserRepartie(q, 'lineaire', q.noeuds[0].id, q.noeuds[1].id, 0, -1500); D.poserPoidsPropre(q);
  const t = sansNbsp(T.decrireModele(q));
  ['Nœud 1 à x = 0 m : encastrement.', 'Nœud 2 à x = 1 m : force de 2 kN vers le haut et couple de 0,3 kN·m dans le sens horaire.', 'Nœud 3 à x = 3 m : appui élastique (translation) de 500 kN/m.',
    'Charge linéaire du nœud 1 au nœud 2, de 0 kN/m à 1,5 kN/m vers le bas.', 'Poids propre de la poutre, g = 10 m/s².', 'Section : à choisir.'].forEach(s => assert.ok(t.includes(s), s + ' dans ' + t));
});

test('description des résultats : déformée, efforts, signes, tableaux en mm, kN, kN·m, MPa', () => {
  const e = poutre(5.905, 'IPE 240', -8112), r = D.resoudre(e), d = v => sansNbsp(T.decrireResultat(e, r, v));
  assert.match(d('deformee'), /^Déformée : la poutre descend, flèche maximale 15,7 mm à x = 2,95 m, au milieu\. Rapport : L\/375, avec L = 5,905 m\.$/);
  assert.match(d('Mf'), /^Moment fléchissant : maximum 35,4 kN·m à x = 2,95 m, au milieu\. Signe : positif de 0 m à 5,905 m\.$/);
  assert.match(d('T'), /maximum 24 kN à x = 5,905 m, à l'extrémité droite ; minimum −24 kN à x = 0 m, à l'extrémité gauche\. Signe : négatif de 0 m à 2,95 m, puis positif de 2,95 m à 5,905 m\./);
  assert.match(d('sInf'), /maximum 109 MPa/); assert.match(d('pente'), /0,488 °/); assert.deepEqual(T.decrireResultat(e, r, 'modele'), []);
  const t = T.tableauxResultat(e, r, 'Mf');
  assert.deepEqual(t[0].lignes.map(l => sansNbsp(l.join('|'))), ['maximum|35,36|2,95 m', 'minimum|0|0 m']);
  assert.deepEqual(t[1].lignes, [['Nœud 1', '23,95', '—'], ['Nœud 2', '23,95', '—']]);
  assert.deepEqual(T.tableauxResultat(e, D.resoudre(D.etudeVide()), 'Mf'), []);
  // console : flèche au bout ; poutre qui peut bouger : le message, pas de faux résultat
  const c = D.EXEMPLES.find(x => /Console/.test(x.nom)).creer(); assert.match(sansNbsp(T.decrireResultat(c, D.resoudre(c), 'deformee')), /flèche maximale 10,4 mm à x = 2,5 m, à l'extrémité droite/);
  const m = D.etudeVide(); D.creerNoeuds(m, [0, 2]); m.section = { type: 'profil', nom: 'IPE 200' }; D.poserLiaison(m, m.noeuds[0].id, 'appui'); D.poserForce(m, m.noeuds[1].id, -1000, 0);
  assert.match(T.decrireResultat(m, D.resoudre(m), 'deformee')[0], /La poutre peut bouger/);
  // exemple 1 du manuel : la poutre monte aussi ailleurs, alternance des signes de Mf
  const x = D.EXEMPLES.find(q => /manuel/.test(q.nom)).creer(), rx = D.resoudre(x);
  assert.match(sansNbsp(T.decrireResultat(x, rx, 'deformee')), /flèche maximale 0,127 mm à x = 1,08 m, entre les nœuds 2 et 3\. .* Elle monte aussi/);
  const z = T.zonesDeSigne(rx.echantillons, 'Mf', rx.extrema.Mf.max, rx.extrema.Mf.min);
  assert.ok(z.length === 7 && z.every((q, i) => q.b > q.a && (!i || (q.signe === -z[i - 1].signe && Math.abs(q.a - z[i - 1].b) < 1e-9))), JSON.stringify(z));
});

test('noms, couleurs en mots, légende', () => {
  const e = poutre(4, 'IPE 200', -6000), noms = R.nomsCouleurs(R.reglagesFaciles());
  assert.deepEqual(e.liaisons.map(l => T.nomLiaison(e, l)), ['A1 appui simple', 'A2 appui simple']);
  assert.equal(T.bulleCourbe('Mf', noms), 'courbe bleue (pointillés) : moment fléchissant');
  assert.equal(T.bulleCourbe('deformee', noms), 'courbe bleue (trait plein) : déformée');
  assert.equal(sansNbsp(T.bulleLiaison(e, e.liaisons[0], noms)), 'triangle violet : A1 appui simple au nœud 1');
  assert.equal(sansNbsp(T.bulleCharge(e, e.charges[0], noms)), 'flèches brunes : charge répartie de 6 kN/m vers le bas sur toute la poutre');
  assert.equal(sansNbsp(T.bulleNoeud(e, e.noeuds[0], R.nomsCouleurs(R.reglagesDefaut()))), 'point jaune : nœud 1 à x = 0 m : appui simple');
  assert.equal(T.accorder('orange', 'f', true), 'orange'); assert.equal(T.accorder('violet', 'f', true), 'violettes');
  assert.equal(new Set(Object.values(T.MOTIFS)).size, 12); assert.ok(T.legende(noms, 'T').some(t => t.includes('tirets')));
  Object.keys(D.LIAISONS).forEach(k => assert.ok(T.LETTRES[k] && T.FORMES_LIAISONS[k], k));
  assert.equal(new Set(Object.values(T.LETTRES)).size, Object.keys(D.LIAISONS).length);
});

test('annonces : ce qui change, en une phrase', () => {
  const a = D.etudeVide(), b = JSON.parse(JSON.stringify(a)); D.creerNoeuds(b, [0, 4]);
  const suite = (f) => { const c = JSON.parse(JSON.stringify(b)); f(c); return sansNbsp(T.annoncer(b, c).join('. ')); };
  assert.equal(sansNbsp(T.annoncer(a, b)), 'Étude ouverte : poutre de 4 m, 2 nœuds');
  assert.equal(suite(c => D.poserLiaison(c, c.noeuds[0].id, 'appui')), 'Appui simple ajouté au nœud 1');
  assert.equal(suite(c => D.poserLiaison(c, c.noeuds[1].id, 'pente_nulle')), 'Pente nulle ajoutée au nœud 2');
  assert.equal(suite(c => D.poserRepartie(c, 'uniforme', c.noeuds[0].id, c.noeuds[1].id, -6000)), 'Charge répartie de 6 kN/m vers le bas sur toute la poutre : charge ajoutée');
  assert.equal(suite(c => D.ajouterNoeud(c, 1)), 'Nœud ajouté, la poutre a 3 nœuds');
  assert.equal(suite(c => { c.section = { type: 'profil', nom: 'IPE 200' }; }).slice(0, 17), 'Section : IPE 200'); assert.equal(suite(() => {}), '');
  const p = poutre(4, 'IPE 200', -6000), q = JSON.parse(JSON.stringify(p)); D.supprimerLiaison(q, q.liaisons[0].id); D.supprimerCharge(q, q.charges[0].id);
  assert.equal(T.annoncer(p, q).join('. '), 'Appui simple supprimé au nœud 1. Charge uniformément répartie : charge supprimée');
});

test('étapes et lecture à voix haute', () => {
  const e = D.etudeVide(); assert.equal(T.etapeEnCours(e, null, 'modele'), 'noeuds');
  const p = poutre(4, 'IPE 200', -6000); assert.equal(T.etapeEnCours(p, null, 'modele'), 'resultats'); assert.equal(T.etapeEnCours(p, 'charges', 'modele'), 'charges');
  p.charges = []; assert.equal(T.etapeEnCours(p, null, 'modele'), 'charges'); p.liaisons = []; assert.equal(T.etapeEnCours(p, null, 'modele'), 'liaisons'); p.section = null; assert.equal(T.etapeEnCours(p, null, 'modele'), 'section');
  assert.equal(pourVoix('Charge répartie de 8,11 kN/m vers le bas.'), 'Charge répartie de 8,11 kilonewtons par mètre vers le bas.');
  assert.equal(pourVoix('minimum −24 kN à x = 0 m'), 'minimum moins 24 kilonewtons à x égale 0 mètres');
  assert.equal(pourVoix('35 357,19 N·m et 15,7 mm, 109 MPa, L/375, 0,488 °'), '35357,19 newtons mètres et 15,7 millimètres, 109 mégapascals, L sur 375, 0,488 degrés');
});
