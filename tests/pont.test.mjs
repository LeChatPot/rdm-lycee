// =====================================================================
// Pont thermique 2D : cas 1 et 2 d'ISO 10211 (valeurs publiées par
// QuickField et COMSOL), exercice TS L8 du manuel RDM – Éléments finis,
// coin exact, accord avec la paroi 1D, bilan des flux.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerPont, temperatureEn, paroisCourantes, isotherme, champFlux, surfacesFroides } from '../src/pont/calcul.js';
import * as P from '../src/pont/etude.js';
import { EXEMPLES_PONT } from '../src/pont/exemples.js';
import * as LP from '../src/pont/liaisons.js';
import { etudeThermiqueVide, ajouterCouche } from '../src/thermique/etude.js';
import { calculerParoi } from '../src/thermique/paroi.js';

const pres = (a, b, d, q) => assert.ok(Math.abs(a - b) <= d, `${q} : ${a} au lieu de ${b}`);
const mat = (lambda, x, y, l, h) => ({ lambda, x, y, l, h });
const air = (type, T, Rs, x, y, l, h) => ({ air: type, T, Rs, x, y, l, h });

test('ISO 10211, cas 1 : demi-colonne carrée, 28 températures', () => {
  // valeurs : quickfield.com/advanced/iso_10211_2007_case1.htm, critère de la norme 0,1 K ;
  // et série exacte du carré (un côté à 20 °C, les autres à 0 °C), à 0,1 %
  const ref = { 7: [9.7, 13.4, 14.7, 15.1], 6: [5.3, 8.6, 10.3, 10.8], 5: [3.2, 5.6, 7.0, 7.5], 4: [2.0, 3.6, 4.7, 5.0], 3: [1.3, 2.3, 3.0, 3.2], 2: [0.7, 1.4, 1.8, 1.9], 1: [0.3, 0.6, 0.8, 0.9] };
  const serie = (x, y) => { let s = 0; for (let n = 1; n < 400; n += 2) { const a = n * Math.PI; s += Math.sin(a * x / 8) / n * (Math.exp(a * (y / 8 - 1)) - Math.exp(-a * (y / 8 + 1))) / (1 - Math.exp(-2 * a)); } return 80 / Math.PI * s; };
  const b = [mat(1, 0, 0, 4, 8), air('int', 20, 0, 0, 8, 4, 1), air('ext', 0, 0, -1, 0, 1, 8), air('ext', 0, 0, 0, -1, 4, 1)];
  const r = calculerPont(b);
  for (const y of Object.keys(ref)) ref[y].forEach((v, i) => { const T = temperatureEn(r, b, i + 1, +y); pres(T, v, 0.1, `T(${i + 1}, ${y})`); pres(T, serie(i + 1, +y), 1e-3 * serie(i + 1, +y), `série (${i + 1}, ${y})`); });
});

test('ISO 10211, cas 2 : bois, aluminium, isolant, béton (9 températures et flux)', () => {
  // valeurs : quickfield.com …/iso_10211_2007_case2.htm ; géométrie : COMSOL, Thermal Bridge 2D – Composite Structure
  const b = [mat(0.029, 0, 0, 0.5, 0.0415), mat(230, 0, 0, 0.5, 0.0015), mat(230, 0, 0, 0.0015, 0.0365), mat(230, 0, 0.035, 0.015, 0.0015), mat(0.12, 0, 0.0365, 0.015, 0.005), mat(1.15, 0, 0.0415, 0.5, 0.006),
    air('int', 20, 0.11, 0, -0.1, 0.5, 0.1), air('ext', 0, 0.06, 0, 0.0475, 0.5, 0.1)];
  const r = calculerPont(b);
  pres(r.phi, 9.5, 0.05, 'flux'); pres(r.bilan, 0, 1e-6, 'bilan');
  [[0, 0.0475, 7.1], [0.5, 0.0475, 0.8], [0, 0.0415, 7.9], [0.015, 0.0415, 6.3], [0.5, 0.0415, 0.8], [0, 0.0365, 16.4], [0.015, 0.0365, 16.3], [0, 0, 16.8], [0.5, 0, 18.3]]
    .forEach(([x, y, v]) => pres(temperatureEn(r, b, x, y), v, 0.05, `T(${x}, ${y})`));
});

test('manuel RDM – Éléments finis, TS L1 : températures imposées', () => {
  // références du manuel (AFNOR 1990) : TC 6,667 ; TB 9,009 ; TG 5,495 °C
  const b = [mat(1, 0, 0.4, 0.8, 0.4), mat(1, 0.4, 0, 0.4, 0.4), air('int', 10, 0, 0, 0.8, 0.8, 0.1), air('ext', 0, 0, 0.4, -0.1, 0.4, 0.1)];
  const r = calculerPont(b), T = (x, y) => temperatureEn(r, b, x, y);
  pres(T(0.4, 0.4), 6.667, 6.667e-3, 'TC'); pres(T(0, 0.4), 9.009, 9.009e-3, 'TB'); pres(T(0.8, 0.4), 5.495, 5.495e-3, 'TG');
});

test('manuel RDM – Éléments finis, TS L8 : mur brique, plâtre, isolant', () => {
  // Référence du manuel (Cengel) : 17,5 W/m². RDM 7 y affiche 17,72 : c'est plus que la borne
  // rigoureuse 30/1,71809 = 17,46 (plans isothermes), donc cette valeur n'est pas retenue.
  // Le flux exact est entre les limites basse et haute de la résistance (calcul indépendant, paroi.js).
  const b = [mat(0.026, 0, 0, 0.03, 0.25), mat(0.22, 0.03, 0, 0.2, 0.25), mat(0.72, 0.05, 0.015, 0.16, 0.22), air('int', 20, 0.1, -0.1, 0, 0.1, 0.25), air('ext', -10, 0.04, 0.23, 0, 0.1, 0.25)];
  const r = calculerPont(b), q = r.phi / 0.25;
  const p = calculerParoi({ Ti: 20, Te: -10, Rsi: 0.1, Rse: 0.04, couches: [{ e: 0.03, lambda: 0.026 }, { e: 0.02, lambda: 0.22 }, { e: 0.16, lambda: 0.72, montant: { lambda: 0.22, largeur: 0.03, entraxe: 0.25 } }, { e: 0.02, lambda: 0.22 }] });
  pres(30 / p.basse, 17.5, 0.05, 'référence'); assert.ok(q > 30 / p.haute && q < 30 / p.basse, q + ' entre ' + 30 / p.haute + ' et ' + 30 / p.basse);
  pres(q, 17.5, 0.005 * 17.5, 'densité (0,5 % : la référence est elle-même approchée)'); assert.ok(r.ecartMaillage < 0.001);
});

test('coin de mur homogène à faces isothermes : 0,5587 λ de plus que les deux murs', () => {
  // valeur exacte (transformation conforme) : 1 − 2 ln 2 / π ; bras de 4 épaisseurs
  const b = [mat(1, 0, 0, 5, 1), mat(1, 0, 0, 1, 5), air('int', 1, 0, 1, 1, 4, 4), air('ext', 0, 0, -1, -1, 6, 1), air('ext', 0, 0, -1, 0, 1, 5)];
  const r = calculerPont(b, 120), exact = 8 + 1 - 2 * Math.log(2) / Math.PI;
  pres(r.L2D, exact, 1e-3 * exact, 'L2D'); pres(r.psi, 1 - 2 * Math.log(2) / Math.PI, 0.005, 'ψ');
  assert.deepEqual(r.parois.map(p => [p.bord, +p.l.toFixed(6), +p.U.toFixed(6)]), [['droite', 4, 1], ['haut', 4, 1]]);
});

test('mur sans pont thermique : même flux et mêmes températures qu\'en 1D, ψ = 0', () => {
  const b = [mat(0.25, 0, 0, 0.013, 1), mat(0.042, 0.013, 0, 0.14, 1), mat(2, 0.153, 0, 0.2, 1), air('int', 19, 0.13, -0.2, 0, 0.2, 1), air('ext', -5, 0.04, 0.353, 0, 0.2, 1)];
  const r = calculerPont(b), m = calculerParoi({ Ti: 19, Te: -5, Rsi: 0.13, Rse: 0.04, couches: [{ e: 0.013, lambda: 0.25 }, { e: 0.14, lambda: 0.042 }, { e: 0.2, lambda: 2 }] });
  pres(r.phi, m.phi, 1e-8, 'φ'); pres(r.psi, 0, 1e-9, 'ψ'); pres(r.Tmin, m.Tsi, 1e-8, 'Tsi'); m.T.forEach((t, i) => pres(temperatureEn(r, b, m.x[i], 0.4), t, 1e-8, 'T' + i));
  assert.equal(r.parois.length, 1);
  const iso = isotherme(r, b, 10); assert.ok(iso.length > 5 && iso.every(s => Math.abs(s[0] - iso[0][0]) < 1e-9), 'isothermes verticales');
});

test('plancher dans un mur isolé par l\'intérieur ou par l\'extérieur', () => {
  // béton 20 cm, laine 14 cm, plancher 20 cm ; l'ordre attendu est physique : ITI >> ITE
  const mur = (iti) => {
    const b = iti ? [mat(2, 0, 0, 0.2, 2.2), mat(0.042, 0.2, 0, 0.14, 2.2), mat(2, 0.2, 1, 1.2, 0.2)] : [mat(0.042, 0, 0, 0.14, 2.2), mat(2, 0.14, 0, 0.2, 2.2), mat(2, 0.34, 1, 1.06, 0.2)];
    return b.concat([air('ext', 0, 0.04, -0.2, 0, 0.2, 2.2), air('int', 20, 0.13, 0.34, 0, 1.06, 1), air('int', 20, 0.13, 0.34, 1.2, 1.06, 1)]);
  };
  const iti = calculerPont(mur(true)), ite = calculerPont(mur(false));
  assert.ok(iti.psi > 0.5 && iti.psi < 1.2, 'ITI ' + iti.psi); assert.ok(ite.psi > 0 && ite.psi < 0.15, 'ITE ' + ite.psi);
  assert.ok(iti.Tmin < ite.Tmin); assert.deepEqual(iti.parois.map(p => p.bord), ['bas', 'haut']); iti.parois.forEach(p => pres(p.l, 1, 1e-9, 'l'));
  [iti, ite].forEach(r => { pres(r.bilan, 0, 1e-7, 'bilan'); assert.ok(r.ecartMaillage < 0.01, 'maillage ' + r.ecartMaillage); });
  // Règles Th-Bat 2020, § 5.3.1.4, ligne 22 : valeurs par défaut « défavorables » 1,14 et 0,11
  assert.ok(iti.psi < 1.14 && ite.psi < 0.11);
  // symétrie haut / bas
  pres(temperatureEn(iti, mur(true), 0.25, 0.9), temperatureEn(iti, mur(true), 0.25, 1.3), 1e-8, 'symétrie');
});

test('messages : pas de matière, pas d\'air, morceau isolé', () => {
  assert.match(calculerPont([]).message, /bloc de matériau/); assert.match(calculerPont([mat(1, 0, 0, 1, 1)]).message, /zone d'air/);
  assert.match(calculerPont([mat(1, 0, 0, 1, 1), mat(1, 5, 5, 1, 1), air('int', 20, 0.13, -1, 0, 1, 1)]).message, /ne touche aucune/);
  assert.equal(paroisCourantes([]).length, 0);
});

test('étude : blocs, ordre, fichier, exemples', () => {
  const e = P.etudePontVide(), a = P.ajouterBloc(e, { nom: 'A', lambda: 1, x: 0, y: 0, l: 1, h: 1 }), b = P.ajouterBloc(e, { nom: 'B', air: 'int', T: 20, Rs: 0.13, x: 1, y: 0, l: 1, h: 1 });
  P.ordonnerBloc(e, a.id, 1); assert.deepEqual(e.blocs.map(q => q.nom), ['B', 'A']); assert.throws(() => P.ordonnerBloc(e, a.id, 1), /déjà devant/);
  P.modifierBloc(e, b.id, { nom: 'B', air: 'ext', T: 0, Rs: 0, x: 1, y: 0, l: 1, h: 2 }); assert.equal(e.blocs[0].h, 2);
  assert.deepEqual(P.lireEtudePont(JSON.stringify(e)).blocs.map(({ id, ...q }) => q), e.blocs.map(({ id, ...q }) => q));
  P.supprimerBloc(e, a.id); assert.equal(e.blocs.length, 1); assert.throws(() => P.supprimerBloc(e, 'x'), /introuvable/);
  [[{ nom: '', lambda: 1, x: 0, y: 0, l: 1, h: 1 }, /nom/], [{ nom: 'a', lambda: 0, x: 0, y: 0, l: 1, h: 1 }, /λ/], [{ nom: 'a', lambda: 1, x: 0, y: 0, l: 0, h: 1 }, /Largeur/], [{ nom: 'a', air: 'int', Rs: 0.1, x: 0, y: 0, l: 1, h: 1 }, /température/]].forEach(([q, m]) => assert.throws(() => P.ajouterBloc(e, q), m));
  assert.throws(() => P.lireEtudePont('x'), /lisible/); assert.throws(() => P.lireEtudePont('{}'), /Pont thermique/);
  EXEMPLES_PONT.forEach(x => P.solutionsPont(x.etude()).forEach(s => { const r = calculerPont(s.blocs); assert.ok(r.ok && r.psi !== undefined && r.ecartMaillage < 0.01, x.nom + ' ' + r.ecartMaillage); }));
});

test('liaisons types : mêmes coupes que les blocs posés à la main (ψ identiques)', () => {
  // coupes dessinées à la main et contrôlées plus haut (version 1) : 0,889 ; 0,056 ; 0,022 W/(m·K)
  const b = [mat(2, 0, 0, 0.2, 2.2), mat(0.042, 0.2, 0, 0.14, 2.2), mat(2, 0.2, 1, 1.2, 0.2), air('ext', -5, 0.04, -0.2, 0, 0.2, 2.2), air('int', 19, 0.13, 0.34, 0, 1.06, 1), air('int', 19, 0.13, 0.34, 1.2, 1.06, 1)];
  const main = calculerPont(b), psi = i => calculerPont(P.solutionsPont(EXEMPLES_PONT[i].etude())[0].blocs).psi;
  pres(psi(0), main.psi, 1e-9, 'plancher ITI'); pres(psi(0), 0.889, 0.0005, 'ITI'); pres(psi(1), 0.056, 0.0005, 'ITE'); pres(psi(3), 0.022, 0.0005, 'angle');
  const ab = P.solutionsPont(EXEMPLES_PONT[2].etude()); pres(calculerPont(ab[0].blocs).psi, psi(0), 1e-9, 'A'); pres(calculerPont(ab[1].blocs).psi, psi(1), 1e-9, 'B');
});

test('liaisons types : toutes se calculent, bilan nul, bras d\'au moins 1 m, U du mur comme en 1D', () => {
  const mur = LP.mursTypes()[0].couches, m = calculerParoi({ Ti: 19, Te: -5, Rsi: 0.13, Rse: 0.04, couches: mur });
  for (const type of Object.keys(LP.LIAISONS_PONT)) {
    const l = LP.liaisonNeuve(type), bl = LP.blocsLiaison(l, { Ti: 19, Te: -5 }), r = calculerPont(bl);
    assert.ok(r.ok, type + ' : ' + r.message); pres(r.bilan, 0, 1e-6, type + ' bilan'); assert.ok(r.ecartMaillage < 0.015, type + ' maillage ' + r.ecartMaillage); assert.ok(r.psi !== undefined, type + ' ψ');
    assert.ok(r.parois.every(p => p.l >= 1 - 1e-9), type + ' ' + JSON.stringify(r.parois.map(p => p.l)));
    assert.ok(r.parois.some(p => Math.abs(p.U - m.U) < 1e-9), type + ' U du mur ' + r.parois.map(p => p.U)); assert.ok(r.Tmin > -5 && r.Tmin < 19);
    const c = LP.cadreLiaison(l); assert.ok(c[0] < c[1] && c[2] < c[3]); assert.ok(bl.every(b => b.l > 0 && b.h > 0));
  }
  // toiture : plancher bas retourné, Rsi 0,10 au lieu de 0,17 ; un U calculé à la main pour chacun
  const d = LP.liaisonNeuve('bas').dalle, R = d.reduce((s, c) => s + c.e / c.lambda, 0);
  for (const [type, Rsi] of [['bas', 0.17], ['toiture', 0.10]]) { const r = calculerPont(LP.blocsLiaison(LP.liaisonNeuve(type), { Ti: 19, Te: -5 })); assert.ok(r.parois.some(p => Math.abs(p.U - 1 / (Rsi + R + 0.04)) < 1e-9), type + ' ' + r.parois.map(p => p.U)); }
  // angle rentrant : moins de pertes intérieures que les deux murs comptés par l'intérieur (ψ négatif)
  assert.ok(calculerPont(LP.blocsLiaison(LP.liaisonNeuve('rentrant'), { Ti: 19, Te: -5 })).psi < 0);
});

test('isolant : reconnu, déplacé d\'un côté à l\'autre ; mur repris de la page Thermique', () => {
  const m = LP.mursTypes()[0].couches; assert.equal(LP.positionIsolant(m), 'int'); const x = LP.placerIsolant(m, 'ext');
  assert.deepEqual(x.map(c => c.nom), ['Plaque de plâtre', 'Béton plein', 'Laine de roche']); assert.equal(LP.positionIsolant(x), 'ext'); assert.deepEqual(LP.placerIsolant(x, 'int').map(c => c.nom), m.map(c => c.nom));
  assert.equal(LP.positionIsolant([{ lambda: 2, e: 0.2 }]), 'aucun'); assert.equal(LP.placerIsolant([{ lambda: 0.04, e: 0.1 }], 'ext').length, 1);
  const e = etudeThermiqueVide(); ajouterCouche(e, 0, { nom: 'Plâtre', e: 0.013, lambda: 0.25 }); ajouterCouche(e, 0, { nom: 'Pare-vapeur', membrane: true, sd: 18 }); ajouterCouche(e, 0, { nom: 'Air', e: 0.02, R: 0.175 }); ajouterCouche(e, 0, { nom: 'Laine', e: 0.14, lambda: 0.042, montant: { lambda: 0.13, largeur: 0.045, entraxe: 0.6 } });
  const r = LP.depuisThermique(e.parois[0].couches); assert.deepEqual(r.couches.map(c => c.nom), ['Plâtre', 'Air', 'Laine']); pres(r.couches[1].e / r.couches[1].lambda, 0.175, 1e-12, 'R'); assert.match(r.avertissements[0], /montants/);
  assert.throws(() => LP.depuisThermique([]), /pas de couche/);
});

test('étude par liaison : couches, variante, ambiances, fichier, dessin libre', () => {
  const e = P.etudePontVide(); assert.throws(() => P.ajouterCouchePont(e, 0, 'mur', { nom: 'x', e: 1, lambda: 1 }), /liaison/);
  P.choisirLiaison(e, 'plancher'); P.modifierCouchePont(e, 0, 'mur', 1, { nom: 'Laine de roche', e: 0.2, lambda: 0.042 }); P.ajouterCouchePont(e, 0, 'mur', { nom: 'Enduit', e: 0.015, lambda: 1.3 }); P.deplacerCouchePont(e, 0, 'mur', 3, -1); assert.equal(e.liaison.mur[2].nom, 'Enduit');
  P.supprimerCouchePont(e, 0, 'mur', 2); assert.throws(() => P.supprimerCouchePont(e, 0, 'dalle', 0), /au moins une couche/); assert.throws(() => P.modifierCouchePont(e, 0, 'mur', 0, { nom: 'x', e: 0, lambda: 1 }), /Épaisseur/);
  P.comparerVariante(e, true); assert.equal(LP.positionIsolant(e.variante.mur), 'ext'); P.modifierCouchePont(e, 1, 'mur', 0, { nom: 'x', e: 0.02, lambda: 1 }); assert.notEqual(e.liaison.mur[0].nom, 'x');
  P.definirAmbiancesPont(e, 20, 0, 0.6); assert.throws(() => P.definirAmbiancesPont(e, 20, 0, 2), /entre 1 et 100/);
  const f = P.lireEtudePont(JSON.stringify(e)); assert.deepEqual([f.mode, f.liaison, f.variante, f.amb], [e.mode, e.liaison, e.variante, e.amb]);
  const a = calculerPont(P.solutionsPont(e)[0].blocs); P.passerEnLibre(e); assert.equal(e.mode, 'libre'); pres(calculerPont(P.solutionsPont(e)[0].blocs).psi, a.psi, 1e-12, 'ψ gardé'); assert.equal(P.lireEtudePont(JSON.stringify(e)).blocs.length, e.blocs.length);
  assert.throws(() => P.lireEtudePont(JSON.stringify({ format: P.FORMAT_PONT, mode: 'liaison', liaison: { type: 'plancher', mur: [] }, blocs: [] })), /abîmé/);
});

test('flux et surfaces froides', () => {
  // mur simple : flux uniforme, dirigé vers l'extérieur ; face intérieure à 18,1 °C
  const b = [mat(0.042, 0.2, 0, 0.14, 1), mat(2, 0, 0, 0.2, 1), air('ext', -5, 0.04, -0.2, 0, 0.2, 1), air('int', 19, 0.13, 0.34, 0, 0.2, 1)], r = calculerPont(b), f = champFlux(r, b, [0, 0.34, 0, 1], 12);
  assert.ok(f.length > 20); f.forEach(q => { pres(q.q, r.phi, 1e-6 * r.phi, 'q'); assert.ok(q.qx < 0); });
  assert.equal(surfacesFroides(r, b, 10).longueur, 0); pres(surfacesFroides(r, b, 18.5).longueur, 1, 1e-9, 'toute la face');
  const p = P.solutionsPont(EXEMPLES_PONT[0].etude())[0].blocs, q = calculerPont(p), s = surfacesFroides(q, p, 14); assert.ok(s.longueur > 0.02 && s.longueur < 0.6, 'autour de la liaison ' + s.longueur); s.segments.forEach(g => assert.ok(temperatureEn(q, p, (g[0] + g[2]) / 2, (g[1] + g[3]) / 2) <= 14 + 1e-6));
});

test('rupteur de pont thermique dans un plancher intermédiaire', () => {
  const amb = { Ti: 19, Te: -5 }, l = LP.liaisonNeuve('plancher'), sans = LP.blocsLiaison(l, amb), r0 = calculerPont(sans);
  // rupteur de même λ que la dalle : la coupe est physiquement la même, ψ identique
  l.rupteur = [{ nom: 'Béton plein', e: 0.14, lambda: 2 }]; pres(calculerPont(LP.blocsLiaison(l, amb)).psi, r0.psi, 1e-9, 'rupteur en béton');
  // rupteur idéal (l'isolant du mur prolongé) = dalle arrêtée à la face intérieure de l'isolant, posée à la main
  l.rupteur = LP.rupteurNeuf(l.mur); assert.deepEqual(l.rupteur, [{ nom: 'Laine de roche', e: 0.14, lambda: 0.042 }]);
  const main = sans.map(b => b.role === 'dalle' ? Object.assign({}, b, { x: 0.34, l: b.x + b.l - 0.34 }) : b), r1 = calculerPont(LP.blocsLiaison(l, amb));
  pres(r1.psi, calculerPont(main).psi, 1e-9, 'rupteur idéal'); pres(r1.bilan, 0, 1e-7, 'bilan');
  // ordre physique : l'isolation intérieure avec rupteur idéal rejoint l'isolation extérieure (0,057, voir plus haut)
  assert.ok(r1.psi < 0.1 && r1.psi < r0.psi / 10 && r1.Tmin > r0.Tmin, r1.psi + ' ' + r1.Tmin);
  // un rupteur plus conducteur fait un pont plus fort
  l.rupteur = [{ nom: 'Rupteur', e: 0.08, lambda: 0.2 }]; const r2 = calculerPont(LP.blocsLiaison(l, amb)); assert.ok(r2.psi > r1.psi && r2.psi < r0.psi);
  // étude : pose, retrait, fichier, limites
  const e = P.etudePontVide(); P.choisirLiaison(e, 'plancher'); P.definirRupteur(e, 0, true); assert.equal(e.liaison.rupteur[0].e, 0.14);
  assert.deepEqual(Object.keys(LP.paroisLiaison(e.liaison)), ['mur', 'dalle', 'rupteur']);
  assert.throws(() => P.modifierCouchePont(e, 0, 'rupteur', 0, { nom: 'x', e: 0.6, lambda: 0.1 }), /500 mm au plus/);
  P.modifierCouchePont(e, 0, 'rupteur', 0, { nom: 'Rupteur', e: 0.08, lambda: 0.2 }); assert.deepEqual(P.lireEtudePont(JSON.stringify(e)).liaison.rupteur, e.liaison.rupteur);
  P.definirRupteur(e, 0, false); assert.equal(e.liaison.rupteur, undefined); assert.deepEqual(Object.keys(LP.paroisLiaison(e.liaison)), ['mur', 'dalle']);
  P.choisirLiaison(e, 'angle'); assert.throws(() => P.definirRupteur(e, 0, true), /plancher intermédiaire/);
  P.choisirLiaison(e, 'plancher'); P.remplacerParoi(e, 0, 'mur', [{ nom: 'Béton plein', e: 0.2, lambda: 2 }]); assert.throws(() => P.definirRupteur(e, 0, true), /pas d'isolant/);
});

test('description textuelle de la coupe (lecture facilitée)', () => {
  const l = P.decrireEtudePont(EXEMPLES_PONT[2].etude());
  assert.equal(l[0], 'Plancher intermédiaire et mur, vue en coupe : l\'extérieur est à gauche.');
  assert.ok(l.includes('Solution B, Plancher : 3. Béton plein, 200 mm, λ 2 W/(m·K).'));
  const et = P.etudePontVide ? P.etudePontVide() : null;
  if (et) assert.ok(P.decrireEtudePont(et).length >= 1);
});

test('le titre d\'exemple suit le côté de l\'isolant', () => {
  const et = EXEMPLES_PONT[0].etude();
  assert.equal(et.titre, 'Plancher, isolation intérieure');
  P.isolerDe(et, 0, 'ext'); assert.equal(et.titre, 'Plancher, isolation extérieure');
  P.isolerDe(et, 0, 'int'); assert.equal(et.titre, 'Plancher, isolation intérieure');
  et.titre = 'Mon étude'; P.isolerDe(et, 0, 'ext'); assert.equal(et.titre, 'Mon étude');
});
