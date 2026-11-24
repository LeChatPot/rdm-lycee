// =====================================================================
// Pont thermique 2D : cas 1 et 2 d'ISO 10211 (valeurs publiées par
// QuickField et COMSOL), exercice TS L8 du manuel RDM – Éléments finis,
// coin exact, accord avec la paroi 1D, bilan des flux.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerPont, temperatureEn, paroisCourantes, isotherme } from '../src/pont/calcul.js';
import * as P from '../src/pont/etude.js';
import { EXEMPLES_PONT } from '../src/pont/exemples.js';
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
  EXEMPLES_PONT.forEach(x => { const r = calculerPont(x.etude().blocs); assert.ok(r.ok && r.psi !== undefined && r.ecartMaillage < 0.01, x.nom + ' ' + r.ecartMaillage); });
});
