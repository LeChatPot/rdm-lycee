// =====================================================================
// Thermique – paroi multicouche : formules R = e/λ, U = 1/RT, φ = U·ΔT,
// et comparaison à RDM 7 Éléments finis (calculs du 24/11/2026).
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculerParoi, ecart, TYPES_PAROI, resistanceLame } from '../src/thermique/paroi.js';
import { pressionSaturante, pointDeRosee, calculerHumidite, DELTA0 } from '../src/thermique/humidite.js';
import { calculerConfort, profondeur, PERIODE } from '../src/thermique/confort.js';
import { calculerCarbone } from '../src/thermique/carbone.js';
import { EXEMPLES_THERMIQUE } from '../src/thermique/exemples.js';
import { CONDUCTIVITES } from '../src/thermique/materiaux.js';
import * as E from '../src/thermique/etude.js';

const proche = (a, b, q, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${q} : ${a} au lieu de ${b}`);

test('mur béton 20 cm + laine de roche 14 cm + plâtre : calcul à la main', () => {
  const r = calculerParoi({ Ti: 19, Te: -5, Rsi: 0.13, Rse: 0.04, couches: [{ e: 0.013, lambda: 0.25 }, { e: 0.14, lambda: 0.042 }, { e: 0.2, lambda: 2 }] });
  // R = 0,052 + 3,33333 + 0,1 ; RT = 3,65533 ; U = 0,27357 ; φ = 6,56575
  proche(r.somme, 3.4853333, 'ΣR', 1e-6); proche(r.RT, 3.6553333, 'RT', 1e-6); proche(r.U, 0.2735729, 'U', 1e-6); proche(r.phi, 6.5657487, 'φ', 1e-6);
  proche(r.Tsi, 19 - 6.5657487 * 0.13, 'Tsi', 1e-6); proche(r.Tse, -5 + 6.5657487 * 0.04, 'Tse', 1e-6);
  assert.equal(r.T.length, 4); proche(r.epaisseur, 0.353, 'épaisseur', 1e-9);
});

test('toiture isolée : même flux que RDM 7 Éléments finis (1,37533508 W/m²)', () => {
  // cellulose 37,3 cm, λ = 0,038 ; 292,15 K et 278,65 K imposés aux faces
  const r = calculerParoi({ Ti: 292.15, Te: 278.65, Rsi: 0, Rse: 0, couches: [{ e: 0.373, lambda: 0.038 }] });
  proche(r.phi, 1.37533508401, 'φ', 1e-6);
});

test('l\'ordre des couches change les températures, pas U', () => {
  const p = { Ti: 20, Te: 0, Rsi: 0.13, Rse: 0.04 }, b = { e: 0.2, lambda: 2 }, i = { e: 0.1, lambda: 0.04 };
  const iti = calculerParoi({ ...p, couches: [i, b] }), ite = calculerParoi({ ...p, couches: [b, i] });
  proche(iti.U, ite.U, 'U', 1e-12); assert.ok(ite.T[1] > iti.T[1] + 10, 'béton chaud en ITE, froid en ITI');
  assert.equal(calculerParoi({ ...p, couches: [] }).ok, false); proche(ecart(2, 1), -0.5, 'écart', 1e-12);
});

test('bibliothèque : valeurs positives, paragraphe de la source, pas de doublon', () => {
  CONDUCTIVITES.forEach(m => assert.ok(m.lambda > 0 && /^2\.\d/.test(m.par) && m.groupe, m.nom));
  assert.equal(new Set(CONDUCTIVITES.map(m => m.nom)).size, CONDUCTIVITES.length);
  assert.deepEqual([TYPES_PAROI.mur.Rsi, TYPES_PAROI.plafond.Rsi, TYPES_PAROI.plancher.Rsi], [0.13, 0.1, 0.17]);
});

test('étude : couches, ordre, comparaison, fichier', () => {
  const e = E.etudeThermiqueVide();
  const a = E.ajouterCouche(e, 0, { nom: 'Plâtre', e: 0.013, lambda: 0.25, mu: 10 }), b = E.ajouterCouche(e, 0, { nom: 'Laine', e: 0.14, lambda: 0.042, montant: { lambda: 0.13, largeur: 0.045, entraxe: 0.6 } });
  E.deplacerCouche(e, 0, b.id, -1); assert.deepEqual(e.parois[0].couches.map(c => c.nom), ['Laine', 'Plâtre']);
  assert.throws(() => E.deplacerCouche(e, 0, b.id, -1), /au bord/);
  E.comparer(e, true); assert.equal(e.parois[1].couches.length, 2); assert.notEqual(e.parois[1].couches[0].id, b.id);
  E.modifierCouche(e, 1, e.parois[1].couches[0].id, { nom: 'Laine', e: 0.2, lambda: 0.042 });
  proche(e.parois[0].couches[0].e, 0.14, 'A inchangée', 1e-12);
  E.definirAmbiances(e, 'mur', 19, -5, 0.13, 0.04, 0.5, 0.8);
  const f = E.lireEtudeThermique(JSON.stringify(e));
  assert.equal(calculerParoi(E.pourCalcul(f, 1)).U, calculerParoi(E.pourCalcul(e, 1)).U); assert.equal(f.comparer, true);
  E.supprimerCouche(e, 0, a.id); assert.equal(e.parois[0].couches.length, 1);
  assert.throws(() => E.ajouterCouche(e, 0, { nom: '', e: 0.1, lambda: 1 }), /nom de la couche/); assert.throws(() => E.ajouterCouche(e, 0, { nom: 'x', e: 0, lambda: 1 }), /plus grande que 0/); assert.throws(() => E.ajouterCouche(e, 0, { nom: 'x', e: 1, lambda: NaN }), /λ/);
  assert.throws(() => E.lireEtudeThermique('x'), /lisible/); assert.throws(() => E.lireEtudeThermique('{}'), /Thermique/);
  assert.throws(() => E.lireEtudeThermique(JSON.stringify({ ...e, Ti: 'a' })), /abîmé/);
});

test('ossature bois : limites haute et basse calculées à la main', () => {
  // laine 14 cm (λ 0,042) entre montants 45 mm (λ 0,13) tous les 60 cm, plâtre 13 mm
  const p = { Ti: 20, Te: 0, Rsi: 0.13, Rse: 0.04, couches: [{ e: 0.013, lambda: 0.25 }, { e: 0.14, lambda: 0.042, montant: { lambda: 0.13, largeur: 0.045, entraxe: 0.6 } }] };
  const r = calculerParoi(p), f = 0.075, ra = 0.17 + 0.052 + 0.14 / 0.042, rb = 0.17 + 0.052 + 0.14 / 0.13;
  proche(r.haute, 1 / ((1 - f) / ra + f / rb), 'limite haute', 1e-9);
  proche(r.basse, 0.17 + 0.052 + 0.14 / (0.925 * 0.042 + 0.075 * 0.13), 'limite basse', 1e-9);
  proche(r.RT, (r.haute + r.basse) / 2, 'RT', 1e-9); proche(r.U, 0.3225, 'U', 2e-2);
  assert.ok(r.U > r.Ucourant && r.valable && r.Tmontant[2] > 0 && r.T.length === 3);
  const acier = calculerParoi({ ...p, couches: [{ e: 0.14, lambda: 0.042, montant: { lambda: 50, largeur: 0.0015, entraxe: 0.6 } }] });
  assert.equal(acier.valable, false, 'montants en acier : méthode refusée');
});

test('ossature : un calcul 2D indépendant tombe entre les deux limites', () => {
  // différences finies sur une demi-période (symétrie), convection des deux côtés
  const couches = [{ e: 0.013, lambda: 0.25 }, { e: 0.14, lambda: 0.042, montant: { lambda: 0.13, largeur: 0.045, entraxe: 0.6 } }, { e: 0.012, lambda: 0.13 }];
  const r = calculerParoi({ Ti: 1, Te: 0, Rsi: 0.13, Rse: 0.04, couches });
  const dx = 0.0005 * 5, dy = 0.0025, nx = Math.round(0.165 / dx), ny = Math.round(0.3 / dy);
  const k = (i, j) => { const x = (i + 0.5) * dx; return x < 0.013 ? 0.25 : (x < 0.153 ? ((j + 0.5) * dy < 0.0225 ? 0.13 : 0.042) : 0.13); };
  const T = new Float64Array(nx * ny).fill(0.5), id = (i, j) => i * ny + j;
  const gx = (i, j) => dy / (dx / 2 / k(i, j) + dx / 2 / k(i + 1, j)), gy = (i, j) => dx / (dy / 2 / k(i, j) + dy / 2 / k(i, j + 1));
  for (let it = 0; it < 6000; it++) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    let a = 0, b = 0, g;
    if (i > 0) { g = gx(i - 1, j); a += g; b += g * T[id(i - 1, j)]; } else { g = dy / (0.13 + dx / 2 / k(0, j)); a += g; b += g; }
    if (i < nx - 1) { g = gx(i, j); a += g; b += g * T[id(i + 1, j)]; } else a += dy / (0.04 + dx / 2 / k(nx - 1, j));
    if (j > 0) { g = gy(i, j - 1); a += g; b += g * T[id(i, j - 1)]; }
    if (j < ny - 1) { g = gy(i, j); a += g; b += g * T[id(i, j + 1)]; }
    T[id(i, j)] += 1.9 * (b / a - T[id(i, j)]);
  }
  let q = 0, s = 0;
  for (let j = 0; j < ny; j++) { q += dy / (0.13 + dx / 2 / k(0, j)) * (1 - T[id(0, j)]); s += dy / (0.04 + dx / 2 / k(nx - 1, j)) * T[id(nx - 1, j)]; }
  proche(q, s, 'flux entrant = flux sortant', 1e-4);
  const R2D = 0.3 / q;
  // la limite haute n'est dépassée d'aucune façon par le calcul 2D ; marge 1 % pour le maillage (couche de 13 mm coupée à 12,5)
  assert.ok(R2D < r.haute * 1.01 && R2D > r.basse * 0.99, `R 2D = ${R2D}, limites ${r.basse} et ${r.haute}`);
  proche(r.RT, R2D, 'moyenne des limites et calcul 2D', 0.02);
});

test('vapeur d\'eau : pressions saturantes et point de rosée', () => {
  proche(pressionSaturante(20), 2337, 'psat 20 °C', 2e-3); proche(pressionSaturante(0), 610.5, 'psat 0 °C', 1e-9); 
  // tables : 259,9 Pa ; la formule approchée donne 259,33 Pa, écart connu de 0,23 % sur la glace
  proche(pressionSaturante(-10), 259.9, 'psat −10 °C', 3e-3);
  for (const t of [-8, 5, 18]) proche(pointDeRosee(pressionSaturante(t)), t, 'rosée', 1e-9);
});

test('Glaser : condensation sous un béton isolé par l\'intérieur (calcul à la main)', () => {
  const p = { Ti: 20, Te: -5, HRi: 0.5, HRe: 0.8, Rsi: 0.13, Rse: 0.04, couches: [{ nom: 'isolant', e: 0.1, lambda: 0.04, mu: 1 }, { nom: 'béton', e: 0.2, lambda: 2, mu: 80 }] };
  const r = calculerParoi(p), h = calculerHumidite(p, r);
  const pc = pressionSaturante(r.T[1]), g = DELTA0 * ((h.pi - pc) / 0.1 - (pc - h.pe) / 16);
  assert.equal(h.condense, true); proche(h.x0, 0.1, 'position', 1e-9); proche(h.debit, g * 86400 * 1000, 'débit', 1e-9); proche(h.debit, 124.6, 'débit (g/m²/jour)', 1e-2);
  h.points.forEach(q => assert.ok(q.pv <= q.psat * (1 + 1e-9), 'jamais au-dessus de la saturation'));
  // isolé par l'extérieur : pas de condensation
  const o = { ...p, couches: [p.couches[1], p.couches[0]] }, ho = calculerHumidite(o, calculerParoi(o)); assert.equal(ho.condense, false);
  proche(ho.points.at(-1).pv, ho.pe, 'pression extérieure', 1e-9);
  // un pare-vapeur côté intérieur supprime la condensation
  const v = { ...p, couches: [{ nom: 'pare-vapeur', membrane: true, e: 0.0002, lambda: 1, sd: 100 }, ...p.couches] }, rv = calculerParoi(v);
  proche(rv.U, r.U, 'membrane sans résistance thermique', 1e-12); assert.equal(calculerHumidite(v, rv).condense, false);
  const chanvre = [{ nom: 'Chanvre', e: 0.1, lambda: 0.039 }];
  assert.match(calculerHumidite({ ...p, couches: chanvre }, calculerParoi({ ...p, couches: chanvre })).message, /manque μ ou Sd pour la couche 1 \(Chanvre\)/);
  const tole = [...p.couches, { nom: 'Acier', e: 0.0008, lambda: 50 }], ht = calculerHumidite({ ...p, couches: tole }, calculerParoi({ ...p, couches: tole }));
  assert.equal(ht.ok, true, 'métal étanche sans μ saisi'); proche(ht.sd[2], 800, 'Sd du métal', 1e-9);
});

test('étude : montants, membrane, humidité contrôlés', () => {
  const e = E.etudeThermiqueVide();
  assert.throws(() => E.ajouterCouche(e, 0, { nom: 'x', e: 0.1, lambda: 1, montant: { lambda: 0.13, largeur: 0.6, entraxe: 0.6 } }), /entraxe/);
  assert.throws(() => E.ajouterCouche(e, 0, { nom: 'pv', membrane: true }), /Sd/);
  assert.equal(E.ajouterCouche(e, 0, { nom: 'pv', membrane: true, sd: 18 }).sd, 18);
  assert.throws(() => E.definirAmbiances(e, 'mur', 20, 0, 0.13, 0.04, 0, 0.8), /Humidité/);
  const f = E.lireEtudeThermique(JSON.stringify(e)); assert.equal(f.parois[0].couches[0].membrane, true); assert.equal(f.HRe, 0.8);
});

test('parois des TP : mêmes R et U que les dossiers (lame ventilée, R donnée)', () => {
  const V = TYPES_PAROI.ventile, N = TYPES_PAROI.mur, P = { e: 0.0125, lambda: 0.25 }, BA = { e: 0.2, lambda: 2.3 }, L = e => ({ e, lambda: 0.04 });
  const U = (t, couches) => calculerParoi({ Ti: 19, Te: 5.5, Rsi: t.Rsi, Rse: t.Rse, couches });
  proche(U(V, [P, BA, L(0.24)]).RT, 6.397, 'A', 1e-3); proche(U(V, [P, { e: 0.14, lambda: 0.07 }, L(0.1)]).U, 0.2079, 'B', 1e-3); proche(U(V, [P, L(0.16), BA]).U, 0.2274, 'C', 1e-3);
  const lame = U(N, [{ e: 0.013, lambda: 0.325 }, { e: 0.015, R: 0.16 }, { e: 0.2, lambda: 0.039 }, { e: 0.04, lambda: 0.042 }, { e: 0.015, lambda: 1.15 }]);
  proche(lame.RT, 0.17 + 0.04 + 0.16 + 0.2 / 0.039 + 0.04 / 0.042 + 0.015 / 1.15, 'lame d\'air', 1e-9);
  const e = E.etudeThermiqueVide(); assert.equal(E.ajouterCouche(e, 0, { nom: 'Lame', e: 0.015, R: 0.16 }).R, 0.16); assert.throws(() => E.ajouterCouche(e, 0, { nom: 'Lame', e: 0.015, R: 0 }), /Résistance R/);
});

test('confort d\'été : mur de béton de 20 cm, valeurs d\'ISO 13786 citées par QuickField', () => {
  // quickfield.com/advanced/iso_13786_2007_case_d1.htm : δ 0,144 m ; U 3,56 ; Y11 5,70 (0,95 h) ; Y22 11,59 (1,87 h) ; Y12 1,83 (−5,68 h)
  // tolérance : la moitié du dernier chiffre publié
  const r = calculerConfort({ Rsi: 0.13, Rse: 0.04, couches: [{ nom: 'Béton', e: 0.2, lambda: 1.8, rho: 2400, cp: 1000 }] });
  const a = (v, w, d, q) => assert.ok(Math.abs(v - w) <= d, q + ' : ' + v + ' au lieu de ' + w);
  a(profondeur(1.8, 2400, 1000), 0.144, 0.0005, 'δ'); a(r.U, 3.56, 0.005, 'U'); a(r.Y11, 5.70, 0.005, 'Y11'); a(r.avance11, 0.95, 0.005, 'avance Y11');
  a(r.Y22, 11.59, 0.005, 'Y22'); a(r.avance22, 1.87, 0.005, 'avance Y22'); a(r.Y12, 1.83, 0.005, 'Y12'); a(r.dephasage, 5.68, 0.005, 'déphasage');
});

test('confort d\'été : calcul pas à pas dans le temps (différences finies), trois couches', () => {
  // calcul indépendant de la méthode des matrices ; tolérance 1 % (maillage de 2,5 mm, pas de 30 s)
  const couches = [{ nom: 'Plâtre', e: 0.0125, lambda: 0.25, rho: 825, cp: 1000 }, { nom: 'Laine', e: 0.14, lambda: 0.042, rho: 70, cp: 1030 }, { nom: 'Béton', e: 0.2, lambda: 2, rho: 2450, cp: 1000 }];
  for (const ordre of [couches, [...couches].reverse()]) {
    const Rsi = 0.13, Rse = 0.04, dx = 0.0025, dt = 30, r = calculerConfort({ Rsi, Rse, couches: ordre });
    const k = [], C = []; ordre.forEach(c => { for (let i = 0; i < Math.round(c.e / dx); i++) { k.push(c.lambda); C.push(c.rho * c.cp * dx); } });
    const n = k.length, G = [1 / (Rsi + dx / 2 / k[0])]; for (let i = 1; i < n; i++) G.push(1 / (dx / 2 / k[i - 1] + dx / 2 / k[i])); G.push(1 / (Rse + dx / 2 / k[n - 1]));
    let T = new Float64Array(n), re = 0, im = 0; const w = 2 * Math.PI / PERIODE, N = PERIODE / dt, jours = 12, cp = new Float64Array(n), d = new Float64Array(n);
    for (let j = 1; j <= jours * N; j++) { // Crank-Nicolson, dedans à 0, dehors cos(ωt)
      const Te = (Math.cos(w * (j - 1) * dt) + Math.cos(w * j * dt)) / 2;
      for (let i = 0; i < n; i++) {
        const ga = G[i] / 2, gb = G[i + 1] / 2, s = C[i] / dt;
        const g = (i ? T[i - 1] : 0), h = (i < n - 1 ? T[i + 1] : 0);
        let b = s * T[i] + ga * (g - T[i]) + gb * (h - T[i]); if (i === n - 1) b += 2 * gb * Te;
        const A = i ? -ga : 0, B = s + ga + gb, D = B - A * (i ? cp[i - 1] : 0);
        cp[i] = i < n - 1 ? -gb / D : 0; d[i] = (b - A * (i ? d[i - 1] : 0)) / D;
      }
      for (let i = n - 1; i >= 0; i--) T[i] = d[i] - (i < n - 1 ? cp[i] * T[i + 1] : 0);
      if (j > (jours - 1) * N) { const q = G[0] * T[0], t = j * dt; re += q * Math.cos(w * t) * 2 / N; im += q * Math.sin(w * t) * 2 / N; }
    }
    proche(Math.hypot(re, im), r.Y12, 'Y12', 0.01);
    proche(((Math.atan2(im, re) + 2 * Math.PI) % (2 * Math.PI)) / w / 3600, r.dephasage % 24, 'déphasage', 0.01);
  }
});

test('confort d\'été : cas limites', () => {
  // sans masse : f = 1, pas de déphasage ; paroi très épaisse : déphasage ≈ e/δ (au-delà de 24 h, sans perdre un tour)
  const l = calculerConfort({ Rsi: 0.13, Rse: 0.04, couches: [{ nom: 'Air', e: 0.02, R: 0.16, lambda: 0.125 }] });
  proche(l.f, 1, 'f', 1e-9); assert.ok(Math.abs(l.dephasage) < 1e-9);
  const b = { nom: 'Béton', lambda: 1.8, rho: 2400, cp: 1000 }, g = e => calculerConfort({ Rsi: 0.13, Rse: 0.04, couches: [{ ...b, e }] }).dephasage;
  proche(g(1.5) - g(1.2), 0.3 / profondeur(1.8, 2400, 1000) * 24 / (2 * Math.PI), 'retard par mètre', 1e-3); assert.ok(g(1.5) > 24);
  // isolation extérieure : plus d'inertie côté intérieur, même U
  const p = { Rsi: 0.13, Rse: 0.04 }, i = { nom: 'Laine', e: 0.14, lambda: 0.042, rho: 70, cp: 1030 }, m = { nom: 'Béton', e: 0.2, lambda: 2, rho: 2450, cp: 1000 };
  const iti = calculerConfort({ ...p, couches: [i, m] }), ite = calculerConfort({ ...p, couches: [m, i] });
  proche(iti.U, ite.U, 'U', 1e-12); assert.ok(ite.kappa > 5 * iti.kappa);
  assert.match(calculerConfort({ ...p, couches: [{ nom: 'Bois', e: 0.1, lambda: 0.13, cp: 1600 }] }).message, /ρ ou Cp pour la couche 1/);
});

test('carbone : somme des couches, valeur manquante, valeur négative admise', () => {
  const c = calculerCarbone([{ nom: 'a', carbone: 12.5 }, { nom: 'b', carbone: -4 }]); assert.equal(c.ok, true); proche(c.total, 8.5, 'total', 1e-12);
  const m = calculerCarbone([{ nom: 'a', carbone: 12.5 }, { nom: 'b' }]); assert.equal(m.ok, false); assert.match(m.message, /couche 2 \(b\)/);
  const e = E.etudeThermiqueVide(); E.ajouterCouche(e, 0, { nom: 'x', e: 0.1, lambda: 1, rho: 1000, cp: 1000, carbone: 0 });
  const f = E.lireEtudeThermique(JSON.stringify(e)); assert.deepEqual([f.parois[0].couches[0].carbone, f.parois[0].couches[0].rho], [0, 1000]);
  assert.throws(() => E.ajouterCouche(e, 0, { nom: 'x', e: 0.1, lambda: 1, carbone: 'a' }), /nombre/); assert.throws(() => E.ajouterCouche(e, 0, { nom: 'x', e: 0.1, lambda: 1, rho: 0 }), /plus grande que 0/);
});

test('exemples : ils se calculent et se relisent', () => {
  assert.equal(EXEMPLES_THERMIQUE.length, 3);
  EXEMPLES_THERMIQUE.forEach(x => { const e = x.etude(), f = E.lireEtudeThermique(JSON.stringify(e)); [0, 1].slice(0, e.comparer ? 2 : 1).forEach(k => { const r = calculerParoi(E.pourCalcul(f, k)); assert.ok(r.ok && calculerHumidite(E.pourCalcul(f, k), r).ok && calculerConfort(E.pourCalcul(f, k)).ok, x.nom); }); });
  CONDUCTIVITES.forEach(m => assert.ok(m.cp >= 450 && m.cp <= 1700, m.nom));
});

test('Règles Th-Bat 2020, § 6.3.1bis.3 : exemples 1, 2 et 4 (inertie quotidienne)', () => {
  // tolérance : la moitié du dernier chiffre publié (colonne « Calcul matriciel NF EN ISO 13786 : 2017 »)
  const a = (v, w, d, q) => assert.ok(Math.abs(v - w) <= d, q + ' : ' + v + ' au lieu de ' + w);
  const beton = { nom: 'Béton', e: 0.2, lambda: 1.8, rho: 2400, cp: 1000 }, iso = { nom: 'Isolant', e: 0.1, lambda: 0.04, rho: 30, cp: 1400 };
  const cas = [
    [{ Rsi: 0.13, Rse: 0.04, couches: [beton] }, 5.70, 1.83, 0.95, 5.68, 86],
    [{ Rsi: 0.13, Rse: 0.04, couches: [beton, iso, { nom: 'Crépi', e: 0.005, lambda: 1, rho: 1200, cp: 1500 }] }, 5.94, 0.06, 0.85, 8.11, 82],
    [{ Rsi: 0, Rse: 0, couches: [{ nom: 'Plâtre', e: 0.0125, lambda: 0.25, rho: 825, cp: 1000 }, { nom: 'Air', e: 0.02, lambda: 0.109, rho: 1.23, cp: 1008 }, iso, beton] }, 0.91, 0.19, 4.36, 5.84, 15]];
  cas.forEach(([p, y11, y12, dy, df, chi], i) => {
    const r = calculerConfort(p), n = 'exemple ' + [1, 2, 4][i] + ' ';
    a(r.Y11, y11, 0.005, n + 'Y11'); a(r.Y12, y12, 0.005, n + 'Y12'); a(r.avance11, dy, 0.005, n + 'Δty'); if (i < 2) a(r.dephasage, df, 0.005, n + 'Δtf');
    // exemple 4 : 5,84 h par matrices dans le document, [5,82 ; 5,84] par simulation ; un calcul pas à pas
    // indépendant (trois maillages, 24/11/2026) donne 5,8314 h : la plage officielle est retenue, et cette valeur à 0,1 %
    else { assert.ok(r.dephasage >= 5.82 && r.dephasage <= 5.84, n + 'Δtf ' + r.dephasage); proche(r.dephasage, 5.8314, n + 'Δtf (pas à pas)'); }
    a(r.kappa / 1000, chi, 0.5, n + 'χ1');
  });
  // la capacité affichée est celle sans résistances superficielles
  const s = calculerConfort({ Rsi: 0.13, Rse: 0.04, couches: cas[2][0].couches }); a(s.chi / 1000, 15, 0.5, 'χ1 sans Rs');
});

test('lame d\'air non ventilée : Règles Th-Bat 2020, tableau 57', () => {
  [[0.005, 'mur', 0.11], [0.015, 'mur', 0.17], [0.025, 'plafond', 0.16], [0.05, 'plancher', 0.21], [0.3, 'plancher', 0.23], [0.02, 'mur', 0.175], [0.006, 'perso', 0.12]].forEach(([e, s, R]) => proche(resistanceLame(e, s), R, e + ' ' + s, 1e-9));
  assert.equal(resistanceLame(0.31, 'mur'), null); assert.equal(resistanceLame(0, 'mur'), null);
});

test('Règles Th-Bat 2020 : béton armé (tableau modifié le 29/04/2026), Rsi et Rse (tableau 1)', () => {
  assert.deepEqual(CONDUCTIVITES.filter(m => /^Béton armé/.test(m.nom)).map(m => m.lambda), [2.3, 2.4, 2.5]);
  assert.deepEqual(['mur', 'plafond', 'plancher'].map(k => [TYPES_PAROI[k].Rsi, TYPES_PAROI[k].Rse]), [[0.13, 0.04], [0.1, 0.04], [0.17, 0.04]]);
  CONDUCTIVITES.forEach(m => assert.match(m.par, /^2\.2\.\d/, m.nom));
});

test('description textuelle de l\'étude (lecture facilitée)', async () => {
  const { decrireEtudeThermique } = await import('../src/thermique/etude.js');
  const { pourVoix } = await import('../src/modele/texte_voix.js');
  const l = decrireEtudeThermique(EXEMPLES_THERMIQUE[2].etude());
  assert.equal(l.length, 3);
  assert.match(l[0], /^Mur \(flux horizontal\)\. Air intérieur 19 °C et 50 % d'humidité/);
  assert.match(l[2], /^Paroi B, de l'intérieur vers l'extérieur : 1\. Plaque de plâtre, 13 mm, λ 0,25 W\/\(m·K\) ; 2\. Pare-vapeur, membrane, Sd 18 m/);
  // unités dites en toutes lettres
  assert.equal(pourVoix('U = 0,274 W/(m²·K) ; R = 3,66 m²·K/W ; ψ = 0,889 W/(m·K)'), 'U égale 0,274 watts par mètre carré et par kelvin ; R égale 3,66 mètres carrés kelvin par watt ; psi égale 0,889 watts par mètre et par kelvin');
});
