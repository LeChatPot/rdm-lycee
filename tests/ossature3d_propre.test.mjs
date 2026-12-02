// Ossatures spatiales – flambement et modes propres : exercices F7, F8, D3, D5, D6 du manuel
// « RDM – Ossatures, Manuel d'exercices » (Y. Debard, IUT du Mans, 2011). Tolérance 0,1 % ;
// quand le manuel donne moins de chiffres, l'écart permis est celui de son arrondi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculerSpatiale } from '../src/ossature3d/calcul.js';
import { flambementSpatial, modesSpatiaux } from '../src/ossature3d/propre.js';

function pres(v, ref, nom, arrondi = 0) { assert.ok(Math.abs(v - ref) <= Math.max(1e-3 * Math.abs(ref), arrondi) + 1e-12, `${nom} : ${v} au lieu de ${ref}`); }
const N3 = l => l.map(([x, y, z]) => ({ x, y, z }));
const lie = (n, s) => { const o = { n: n - 1 }; s.split(' ').forEach(k => { o[k] = {}; }); return o; };
const rect = (h, b, E, nu, rho) => ({ E, G: E / 2 / (1 + nu), A: h * b, Iz: b * h ** 3 / 12, Iy: h * b ** 3 / 12, J: torsion(h, b), rho });
function torsion(h, b) { const a = Math.max(h, b), t = Math.min(h, b); let s = 0; for (let n = 1; n < 40; n += 2) s += Math.tanh(n * Math.PI * a / (2 * t)) / n ** 5; return a * t ** 3 / 3 * (1 - 192 / Math.PI ** 5 * t / a * s); }

test('F8 : flambement d\'une poutre droite, quatre conditions aux limites', () => {
  // poteau de 1,2 m suivant z, rectangle 20 × 100 mm, E = 200 000 MPa, P = −1000 N en tête
  const s = rect(0.1, 0.02, 2e11, 0.3, 0), haut = { u: 'u v', ...{} };
  const cas = [['u v w tx ty tz', '', 22.846], ['u v w tz', 'u v', 91.385], ['u v w tx ty tz', 'u v', 186.95], ['u v w tx ty tz', 'u v tx ty', 365.54]];
  cas.forEach(([bas, tete, ref], i) => {
    const m = { g: 10, noeuds: N3([[0, 0, 0], [0, 0, 1.2]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, bas)].concat(tete ? [lie(2, tete)] : []), charges: [{ type: 'force', n: 1, F: [0, 0, -1000] }] };
    const r = calculerSpatiale(m); assert.ok(r.ok, r.message);
    const f = flambementSpatial(m, r); assert.ok(f.ok, f.message);
    pres(f.modes[0].lambda, ref, 'cas ' + (i + 1));
  });
  void haut;
});

test('F7 : mât vertical sous son poids propre', () => {
  // H = 4 m, rond plein Ø 30 mm, E = 200 000 MPa, ρ = 7800 kg/m³, g = 10 : λ = 17,662
  const D = 0.03, A = Math.PI * D * D / 4, I = Math.PI * D ** 4 / 64;
  const m = { g: 10, noeuds: N3([[0, 0, 0], [0, 0, 4]]), poutres: [{ a: 0, b: 1, E: 2e11, G: 2e11 / 2.6, A, Iy: I, Iz: I, J: 2 * I, rho: 7800 }], liaisons: [lie(1, 'u v w tx ty tz')], charges: [{ type: 'poids' }] };
  const r = calculerSpatiale(m), f = flambementSpatial(m, r);
  assert.ok(f.ok, f.message); pres(f.modes[0].lambda, 17.662, 'λ');
  assert.ok(f.ecart < 1e-3, 'maillage convergé : ' + f.ecart);
});

test('flambement : longueur de flambement et message sans compression', () => {
  const s = rect(0.1, 0.02, 2e11, 0.3, 0), m = { g: 10, noeuds: N3([[0, 0, 0], [0, 0, 1.2]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, 'u v w tx ty tz')], charges: [{ type: 'force', n: 1, F: [0, 0, -1000] }] };
  const f = flambementSpatial(m, calculerSpatiale(m));
  pres(f.poutres[0].rapport, 2, 'Lk = 2 L pour une console'); assert.equal(f.poutres[0].axe, 'Y'); // flambe autour de l'axe faible
  m.charges[0].F[2] = 1000; const g = flambementSpatial(m, calculerSpatiale(m)); assert.ok(!g.ok && /comprimée/.test(g.message));
});

test('D3 : poutre bi-encastrée, deux plans de flexion', () => {
  // carré 10 mm, L = 1 m, E = 210 000 MPa, ρ = 7800 : 53,33 Hz (RDM 7, 20 éléments) dans chacun des deux plans
  const m = { noeuds: N3([[0, 0, 0], [1, 0, 0]]), poutres: [{ a: 0, b: 1, ...rect(0.01, 0.01, 2.1e11, 0.3, 7800) }], liaisons: [lie(1, 'u v w tx ty tz'), lie(2, 'u v w tx ty tz')] };
  const r = modesSpatiaux(m, { n: 20, nb: 4 }); assert.ok(r.ok, r.message);
  pres(r.modes[0].f, 53.33, 'mode 1', 0.006); pres(r.modes[1].f, 53.33, 'mode 2 (autre plan)', 0.006); pres(r.modes[2].f, 147.00, 'mode 3', 0.006); pres(r.modes[3].f, 147.00, 'mode 4', 0.006);
});

test('D5 : ossature spatiale à deux étages, dix premiers modes', () => {
  // poteaux carrés 50 mm, poutres horizontales 150 × 50 (h = 50 vertical) ; E = 219 900 MPa, ν = 0,3, ρ = 7900 ; L = 1 m ; encastrée à la base
  const E = 2.199e11, pot = rect(0.05, 0.05, E, 0.3, 7900), hor = rect(0.05, 0.15, E, 0.3, 7900), c = [[0, 0], [1, 0], [1, 1], [0, 1]], pts = [], P = [];
  [0, 1, 2].forEach(z => c.forEach(q => pts.push([q[0], q[1], z])));
  for (let e = 0; e < 2; e++) for (let k = 0; k < 4; k++) { P.push({ a: 4 * e + k, b: 4 * (e + 1) + k, ...pot }); P.push({ a: 4 * (e + 1) + k, b: 4 * (e + 1) + (k + 1) % 4, ...hor }); }
  const r = modesSpatiaux({ noeuds: N3(pts), poutres: P, liaisons: [1, 2, 3, 4].map(n => lie(n, 'u v w tx ty tz')) }, { n: 8, nb: 10 });
  assert.ok(r.ok, r.message);
  // colonne « 128 éléments » du manuel (8 éléments par poutre), arrondie à 0,01 Hz
  [[0, 11.81], [2, 15.38], [3, 34.11], [5, 43.24], [6, 121.56], [9, 152.75]].forEach(([i, f]) => pres(r.modes[i].f, f, 'mode ' + (i + 1), 0.006));
  pres(r.modes[1].f, r.modes[0].f, 'modes 1 et 2 symétriques', 1e-6);
  // maillages grossiers : mêmes valeurs que RDM 7 (même formulation), colonnes « 16 » et « 32 éléments »
  const grossier = n => modesSpatiaux({ noeuds: N3(pts), poutres: P, liaisons: [1, 2, 3, 4].map(q => lie(q, 'u v w tx ty tz')) }, { n, nb: 10 }).modes;
  const g1 = grossier(1), g2 = grossier(2);
  pres(g1[6].f, 134.76, '16 éléments, mode 7', 0.006); pres(g1[9].f, 178.04, '16 éléments, mode 10', 0.006); pres(g2[6].f, 122.05, '32 éléments, mode 7', 0.006); pres(g2[9].f, 153.70, '32 éléments, mode 10', 0.006);
});

test('D6 : ossature plancher, grille de 40 poutres', () => {
  // grille 0,8 × 0,4 m, 4 × 4 travées, ronds Ø 10 mm, E = 200 000 MPa, ν = 0,3, ρ = 8000 ; nœuds extérieurs sur appui simple
  const d = 0.01, A = Math.PI * d * d / 4, I = Math.PI * d ** 4 / 64, s = { E: 2e11, G: 2e11 / 2.6, A, Iy: I, Iz: I, J: 2 * I, rho: 8000 }, pts = [], P = [], L = [];
  const k = (i, j) => i * 5 + j;
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { pts.push([0.2 * i, 0.1 * j, 0]); if (i) P.push({ a: k(i - 1, j), b: k(i, j), ...s }); if (j) P.push({ a: k(i, j - 1), b: k(i, j), ...s }); L.push({ n: k(i, j), u: {}, v: {}, tz: {}, ...(i % 4 === 0 || j % 4 === 0 ? { w: {} } : {}) }); }
  assert.equal(P.length, 40);
  const r = modesSpatiaux({ noeuds: N3(pts), poutres: P, liaisons: L }, { n: 8, nb: 6 }); assert.ok(r.ok, r.message);
  // colonne « 320 éléments » du manuel (8 éléments par poutre), en Hz entiers
  [96, 165, 275, 300, 361, 452].forEach((f, i) => pres(r.modes[i].f, f, 'mode ' + (i + 1), 0.5));
});

test('modes : treillis à barres droites et message sans masse', () => {
  const s = { E: 2e11, G: 8e10, A: 1e-4, Iy: 1e-9, Iz: 1e-9, J: 2e-9, rho: 7850, rotA: true, rotB: true };
  // barre tendue entre deux rotules, masse au milieu ? non : barre seule sur deux appuis, mode axial f = (1/2L)·√(E/ρ)
  const m = { noeuds: N3([[0, 0, 0], [1, 0, 0]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, 'u v w'), lie(2, 'v w')] };
  const r = modesSpatiaux(m, { nb: 1 }); assert.ok(r.ok, r.message);
  // une barre droite à masse consistante : f = √3 / (2π) · √(E/ρ) / L (un seul élément)
  pres(r.modes[0].f, Math.sqrt(3) / (2 * Math.PI) * Math.sqrt(2e11 / 7850), 'mode axial d\'une barre');
  const z = modesSpatiaux({ ...m, poutres: [{ a: 0, b: 1, ...s, rho: 0 }] }); assert.ok(!z.ok && /masse/.test(z.message));
});

// ---------------- déversement (flexion-torsion) ----------------
const f4 = (charge, rotations, n) => {
  // F4 : console 1,2 m suivant y, rectangle b = 100 mm (vertical, Y) × t = 6 mm ; E = 200 000 MPa, ν = 0,3 ; J = 0,6928 cm⁴ (manuel)
  const E = 2e11, b = 0.1, t = 0.006, m = { g: 10, noeuds: N3([[0, 0, 0], [0, 1.2, 0]]), poutres: [{ a: 0, b: 1, E, G: E / 2.6, A: b * t, Iz: t * b ** 3 / 12, Iy: b * t ** 3 / 12, J: 0.6928e-8 }], liaisons: [lie(1, 'u v w tx ty tz')], charges: [charge] };
  const f = flambementSpatial(m, calculerSpatiale(m), { rotations, n }); assert.ok(f.ok, f.message); return f.modes[0].lambda;
};
test('F4 : déversement d\'une console (force, charge répartie, couple), deux hypothèses', () => {
  const P = { type: 'force', n: 1, F: [0, 0, -100] }, q = { type: 'repartie', p: 0, q1: [0, 0, -100] }, M = { type: 'force', n: 1, M: [100, 0, 0] };
  // lignes « 10 » et « 20 éléments » du manuel : mêmes valeurs que RDM 7
  [[10, 12.24, 32.75, 5.739, 11.514], [20, 12.21, 32.62, 5.735, 11.479]].forEach(([n, c1, c2, c3, c4]) => {
    pres(f4(P, 'moderees', n), c1, n + ' él., force', 0.006); pres(f4(P, 'petites', n), c1, n + ' él., force (petites)', 0.006);
    pres(f4(q, 'moderees', n), c2, n + ' él., charge répartie', 0.006);
    pres(f4(M, 'petites', n), c3, n + ' él., couple, petites rotations', 6e-4); pres(f4(M, 'moderees', n), c4, n + ' él., couple, rotations modérées', 6e-4);
  });
  // solutions analytiques (maillage fin) : 4,0126 √(EIy GJ)/L² ; π √(EIy GJ)/(2L) et π √(EIy GJ)/L
  pres(f4(P, 'moderees', 40), 12.21, 'Fc = 1221 N', 0.006); pres(f4(M, 'petites', 80), 5.734, 'petites rotations'); pres(f4(M, 'moderees', 80), 11.467, 'rotations modérées');
});
test('F6 : lame équerre, couples aux deux bouts et force au sommet', () => {
  // V renversé dans le plan yz, deux poutres de 240 mm à 45°, rectangle 30 × 0,6 mm (30 dans le plan) ; E = 71 240 MPa, ν = 0,31
  const E = 7.124e10, b = 0.03, t = 0.0006, s = { E, G: E / 2.62, A: b * t, Iz: t * b ** 3 / 12, Iy: b * t ** 3 / 12, J: b * t ** 3 / 3 }, c = 0.24 / Math.SQRT2;
  const m = (ch, rotations, n) => { const o = { g: 10, noeuds: N3([[0, 0, 0], [0, c, c], [0, 2 * c, 0]]), poutres: [{ a: 0, b: 1, ...s }, { a: 1, b: 2, ...s }], liaisons: [lie(1, 'u v w ty tz'), lie(3, 'u w ty tz')], charges: ch }; const f = flambementSpatial(o, calculerSpatiale(o), { rotations, n }); assert.ok(f.ok, f.message); return f.modes[0].lambda; };
  const couples = M => [{ type: 'force', n: 0, M: [-M, 0, 0] }, { type: 'force', n: 2, M: [M, 0, 0] }], force = P => [{ type: 'force', n: 1, F: [0, 0, P] }];
  // référence « 2 × 10 éléments » du manuel (M = ±1 N·mm, P = ±1 N)
  pres(m(couples(1e-3), 'petites', 10), 315.79, 'M > 0, petites'); pres(m(couples(-1e-3), 'petites', 10), 937.84, 'M < 0, petites');
  pres(m(couples(1e-3), 'moderees', 10), 624.77, 'M > 0, modérées'); pres(m(couples(-1e-3), 'moderees', 10), 624.77, 'M < 0, modérées');
  // P > 0, petites rotations : le manuel donne 19,326, que l'on retrouve comme premier mode SYMÉTRIQUE ; le calcul trouve
  // aussi, plus bas, un mode antisymétrique à 14,91 que la référence (Argyris et al., 1979) ne cite pas. On vérifie les deux.
  const modes = (() => { const o = { g: 10, noeuds: N3([[0, 0, 0], [0, c, c], [0, 2 * c, 0]]), poutres: [{ a: 0, b: 1, ...s }, { a: 1, b: 2, ...s }], liaisons: [lie(1, 'u v w ty tz'), lie(3, 'u w ty tz')], charges: force(1) }; return flambementSpatial(o, calculerSpatiale(o), { rotations: 'petites', n: 10, nb: 3 }).modes; })();
  pres(modes[1].lambda, 19.326, 'P > 0, petites, mode symétrique'); assert.ok(modes[0].lambda > 14.8 && modes[0].lambda < 15, 'mode antisymétrique ' + modes[0].lambda); pres(m(force(-1), 'petites', 10), 2.419, 'P < 0, petites', 6e-4);
  pres(m(force(1), 'moderees', 10), 11.744, 'P > 0, modérées'); pres(m(force(-1), 'moderees', 10), 3.947, 'P < 0, modérées');
  // ligne « 2 × 20 » : convergence vers π √(EIy GJ)/L = 622,21 N·mm
  pres(m(couples(1e-3), 'moderees', 20), 622.85, '2 × 20 éléments, modérées');
});

test('D8 : console avec masse en bout et masse répartie', () => {
  // L = 0,8 m, rectangle b = 100 × h = 10 mm (h vertical), E = 200 000 MPa, ρ = 7800 ; M = 2 kg, m = 4 kg/m ; colonne « 20 éléments »
  // (avec un seul élément RDM 7 donne 8,95 Hz pour la masse répartie seule : il la reporte aux nœuds ; ici elle est répartie
  //  comme celle de la poutre, ce qui donne 10,44 Hz ; les deux tendent vers 10,39 Hz)
  const b = 0.1, h = 0.01, E = 2e11, s = { E, G: E / 2.6, A: b * h, Iz: b * h ** 3 / 12, Iy: h * b ** 3 / 12, J: 3.2e-9, rho: 7800 };
  const f = (M, m2) => modesSpatiaux({ noeuds: N3([[0, 0, 0], [0.8, 0, 0]]), poutres: [{ a: 0, b: 1, ...s }], liaisons: [lie(1, 'u v w tx ty tz')], masses: [M ? { n: 1, M } : null, m2 ? { p: 0, m: m2 } : null].filter(Boolean) }, { n: 20, nb: 1 }).modes[0].f;
  pres(f(0, 0), 12.78, 'sans masse', 0.006); pres(f(2, 0), 8.42, 'M = 2 kg', 0.006); pres(f(0, 4), 10.39, 'm = 4 kg/m', 0.006); pres(f(2, 4), 7.62, 'M et m', 0.006);
});

// ---------------- gauchissement (torsion de Vlasov) ----------------
// IPE 300 : A, Iz (fort) de NF EN 10365 ; Iy (faible), J, Iω de la bibliothèque de RDM 7 (bibli/Ipe.pro)
const IPE300 = { E: 2.1e11, G: 2.1e11 / 2.6, A: 53.81e-4, Iz: 8356e-8, Iy: 603.8e-8, J: 19.75e-8, Iw: 124300e-12, rho: 7850 };
test('déversement d\'un IPE 300 sous moment constant, appuis à fourche : formule de Vlasov', () => {
  // Mcr = π/L √(E·Iy·G·J) √(1 + π² E·Iω / (L² G·J)) ; appuis à fourche : flèche, flèche latérale et torsion bloquées, gauchissement libre
  for (const L of [3, 6, 10]) {
    const p = IPE300, M = 1000, m = { g: 10, noeuds: N3([[0, 0, 0], [L, 0, 0]]), poutres: [{ a: 0, b: 1, ...p }], liaisons: [lie(1, 'u v w tx'), lie(2, 'v w tx')], charges: [{ type: 'force', n: 0, M: [0, M, 0] }, { type: 'force', n: 1, M: [0, -M, 0] }] };
    const r = calculerSpatiale(m), Mcr = Math.PI / L * Math.sqrt(p.E * p.Iy * p.G * p.J * (1 + Math.PI ** 2 * p.E * p.Iw / (L * L * p.G * p.J)));
    // 20 éléments : écart de l'ordre de 10⁻⁶ avec la formule (torsion et flexion cubiques)
    const f = flambementSpatial(m, r, { n: 20 }); assert.ok(f.ok, f.message);
    pres(f.modes[0].lambda * M, Mcr, 'L = ' + L + ' m', 1e-5 * Mcr);
    assert.ok(Math.abs(f.modes[0].lambda * M / Mcr - 1) < 1e-5, 'L = ' + L + ' m : ' + (f.modes[0].lambda * M / Mcr - 1));
    // sans gauchissement, la charge critique serait plus basse (de 15 % à 6 m)
    const s = flambementSpatial({ ...m, poutres: [{ a: 0, b: 1, ...p, Iw: 0 }] }, r, { n: 40 });
    pres(s.modes[0].lambda * M, Math.PI / L * Math.sqrt(p.E * p.Iy * p.G * p.J), 'L = ' + L + ' m, sans gauchissement');
  }
});
test('vibrations de torsion d\'un IPE 300 sur appuis à fourche, avec gauchissement', () => {
  // ω² = k² (G·J + E·Iω k²) / (ρ (Iy + Iz) + ρ Iω k²), k = nπ/L (torsion bloquée aux bouts, gauchissement libre)
  const p = { ...IPE300, Iz: 1e3, Iy: 1e3, A: 1e3 }, L = 4; // flexion et allongement très raides : seuls les modes de torsion restent
  const pr = { ...IPE300 }, m = { noeuds: N3([[0, 0, 0], [L, 0, 0]]), poutres: [{ a: 0, b: 1, ...p, rho: 7850, Iy: p.Iy, Iz: p.Iz }], liaisons: [lie(1, 'u v w tx'), lie(2, 'v w tx')] };
  // masse et inertie polaire de l'IPE 300 réel : on garde ρ·(Iy + Iz) réel en divisant ρ
  m.poutres[0].rho = 7850 * (pr.Iy + pr.Iz) / (p.Iy + p.Iz); m.poutres[0].Iw = pr.Iw * (p.Iy + p.Iz) / (pr.Iy + pr.Iz);
  const r = modesSpatiaux(m, { n: 20, nb: 2 }); assert.ok(r.ok, r.message);
  [1, 2].forEach((n, i) => { const k = n * Math.PI / L, rho = m.poutres[0].rho, w2 = k * k * (pr.G * pr.J + pr.E * m.poutres[0].Iw * k * k) / (rho * (p.Iy + p.Iz) + rho * m.poutres[0].Iw * k * k); pres(r.modes[i].f, Math.sqrt(w2) / (2 * Math.PI), 'mode de torsion ' + n); });
});
test('gauchissement : le résultat ne dépend pas de la direction de la poutre', () => {
  // même console IPE 300 de 4 m encastrée (gauchissement bloqué), force au bout perpendiculaire à l'âme, posée suivant x, y, z et en biais
  const L = 4, cas = [[[1, 0, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, -1]], [[0, 0, 1], [1, 0, 0]], [[0.6, 0.8, 0], [0, 0, -1]]];
  const res = cas.map(([d, F]) => {
    const m = { g: 10, noeuds: N3([[0, 0, 0], d.map(v => v * L)]), poutres: [{ a: 0, b: 1, ...IPE300 }], liaisons: [lie(1, 'u v w tx ty tz')], charges: [{ type: 'force', n: 1, F: F.map(v => v * 1000) }] };
    const f = flambementSpatial(m, calculerSpatiale(m), { n: 16 }), o = modesSpatiaux(m, { n: 8, nb: 3 }); assert.ok(f.ok && o.ok);
    return [f.modes[0].lambda, ...o.modes.map(q => q.f)];
  });
  res.slice(1).forEach((r, i) => r.forEach((v, j) => pres(v, res[0][j], 'direction ' + (i + 2) + ', valeur ' + (j + 1), 1e-9)));
});
