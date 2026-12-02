// Sections en plusieurs matériaux : section homogénéisée, contraintes par matériau, béton armé fissuré.
// Références : calculs à la main (théorème de Huygens, coefficient d'équivalence n = E / E de référence) ;
// béton armé en flexion simple, béton tendu négligé : b x²/2 = n As (d − x), I = b x³/3 + n As (d − x)² (cours de béton armé).
// Tolérance 0,1 %.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homogeneiser, contraintesMixtes, fissurer, verifierMixte, estMixte, MATERIAUX_SECTION } from '../src/section/mixte.js';
import { verifierSection } from '../src/section/geometrie.js';

const pres = (v, ref, nom, tol = 1e-3) => assert.ok(Math.abs(v - ref) <= tol * Math.abs(ref) + 1e-9, `${nom} : ${v} au lieu de ${ref}`);
const rect = (x, y, b, h, mat, trou) => ({ type: 'poly', pts: [[x, y], [x + b, y], [x + b, y + h], [x, y + h]].map(([a, c]) => ({ x: a, y: c, r: 0 })), ...(mat ? { mat } : {}), ...(trou ? { trou: true } : {}) });
const rond = (x, y, D, mat) => ({ type: 'cercle', x, y, r: D / 2, mat });
const E = c => MATERIAUX_SECTION[c].E;

test('bois renforcé d\'un plat d\'acier boulonné sur le côté (poutre moisée)', () => {
  // bois C24 100 × 200, plat S235 10 × 200 contre lui ; n = 210 000 / 11 000
  const s = { contours: [rect(-50, 0, 100, 200, 'C24'), rect(50, 0, 10, 200, 'S235')] };
  assert.equal(verifierSection(s), ''); assert.equal(verifierMixte(s), ''); assert.ok(estMixte(s));
  const h = homogeneiser(s), n = E('S235') / E('C24');
  pres(h.n.S235, n, 'n'); pres(h.A, 100 * 200 + n * 10 * 200, 'A homogénéisée'); pres(h.y, 100, 'yG');
  pres(h.Iz, 100 * 200 ** 3 / 12 + n * 10 * 200 ** 3 / 12, 'Iz homogénéisé'); pres(h.EIz, E('C24') * 100 * 200 ** 3 / 12 + E('S235') * 10 * 200 ** 3 / 12, 'EI');
  pres(h.aires.C24, 20000, 'aire bois'); pres(h.aires.S235, 2000, 'aire acier');
  const M = 20e6, c = contraintesMixtes(s, h, { Mz: M }), b = c.materiaux.find(q => q.mat === 'C24'), a = c.materiaux.find(q => q.mat === 'S235');
  pres(b.max, M * 100 / h.Iz, 'σ bois en bas (traction)'); pres(b.min, -M * 100 / h.Iz, 'σ bois en haut');
  pres(a.max, n * M * 100 / h.Iz, 'σ acier = n × σ homogénéisée');
});

test('plat d\'acier encastré DANS le bois : il remplace le bois (n − 1)', () => {
  const s = { contours: [rect(-60, 0, 120, 240, 'C24'), rect(-5, 20, 10, 200, 'S235')] }, n = E('S235') / E('C24');
  assert.equal(verifierMixte(s), '');
  const h = homogeneiser(s);
  pres(h.A, 120 * 240 + (n - 1) * 2000, 'A'); pres(h.y, (120 * 240 * 120 + (n - 1) * 2000 * 120) / (120 * 240 + (n - 1) * 2000), 'yG');
  pres(h.Iz, 120 * 240 ** 3 / 12 + (n - 1) * 10 * 200 ** 3 / 12, 'Iz'); pres(h.aires.C24, 120 * 240 - 2000, 'aire du bois sans le plat');
});

test('mixte acier-béton : dalle sur un plat vertical, acier pris comme référence', () => {
  // âme S235 20 × 300 (y de 0 à 300) ; dalle C25/30 600 × 100 (y de 300 à 400)
  const s = { contours: [rect(-10, 0, 20, 300, 'S235'), rect(-300, 300, 600, 100, 'C25')] }, n = E('S235') / E('C25');
  const h = homogeneiser(s), Ad = 60000 / n, A = 6000 + Ad, y = (6000 * 150 + Ad * 350) / A;
  pres(h.A, A, 'A'); pres(h.y, y, 'yG');
  pres(h.Iz, 20 * 300 ** 3 / 12 + 6000 * (150 - y) ** 2 + (600 * 100 ** 3 / 12) / n + Ad * (350 - y) ** 2, 'Iz');
  const M = 100e6, c = contraintesMixtes(s, h, { Mz: M }), b = c.materiaux.find(q => q.mat === 'C25');
  pres(b.min, -M * (400 - y) / h.Iz / n, 'σ béton en haut = σ homogénéisée / n');
});

test('béton armé fissuré : rectangle 300 × 500, 3 HA 20 à d = 450', () => {
  const As = 3 * Math.PI * 100, s = { contours: [rect(-150, 0, 300, 500, 'C25'), rond(-100, 50, 20, 'B500'), rond(0, 50, 20, 'B500'), rond(100, 50, 20, 'B500')] };
  assert.equal(verifierMixte(s), '');
  const h = homogeneiser(s), n = E('B500') / E('C25'), M = 100e6, d = 450;
  // b x² / 2 = n As (d − x)
  const b = 300, x = (-n * As + Math.sqrt((n * As) ** 2 + 2 * b * n * As * d)) / b, I = b * x ** 3 / 3 + n * As * (d - x) ** 2;
  const f = fissurer(s, h, M);
  pres(f.x, x, 'hauteur comprimée x'); pres(f.y0, 500 - x, 'axe neutre'); pres(f.Ifiss, I, 'inertie fissurée');
  const be = f.materiaux.find(q => q.mat === 'C25'), ac = f.materiaux.find(q => q.mat === 'B500');
  pres(be.min, -M * x / I, 'σ béton en haut'); assert.equal(be.max, 0, 'béton tendu : 0');
  // contrainte au centre des barres : n M (d − x) / I ; le bord du rond est 10 mm plus bas
  pres(f.sigma(0, 50, 'B500'), n * M * (d - x) / I, 'σ acier au centre des barres'); pres(ac.max, n * M * (d - x + 10) / I, 'σ acier au bas des barres');
  // moment négatif : c'est le bas qui est comprimé
  const g = fissurer(s, h, -M); assert.ok(g.y0 < 250);
});

test('lamellé-collé panaché : lamelles GL28h dehors, GL24h dedans', () => {
  const s = { contours: [rect(-70, 0, 140, 100, 'GL28h'), rect(-70, 100, 140, 400, 'GL24h'), rect(-70, 500, 140, 100, 'GL28h')] };
  assert.equal(verifierMixte(s), '');
  const h = homogeneiser(s, 'GL24h'), n = E('GL28h') / E('GL24h');
  pres(h.y, 300, 'yG'); pres(h.Iz, 140 * 400 ** 3 / 12 + 2 * n * (140 * 100 ** 3 / 12 + 14000 * 250 ** 2), 'Iz');
  const c = contraintesMixtes(s, h, { Mz: 50e6 }), dehors = c.materiaux.find(q => q.mat === 'GL28h'), dedans = c.materiaux.find(q => q.mat === 'GL24h');
  pres(dehors.max, n * 50e6 * 300 / h.Iz, 'σ GL28h au bord'); pres(dedans.max, 50e6 * 200 / h.Iz, 'σ GL24h au bord de sa zone');
});

test('vérifications : matériau manquant, recouvrement partiel, une seule matière inchangée', () => {
  assert.match(verifierMixte({ contours: [rect(0, 0, 100, 100, 'C24'), rect(50, 50, 100, 100, 'S235')] }), /recouvrent/);
  assert.match(verifierMixte({ contours: [rect(0, 0, 100, 100, 'C24'), rect(200, 0, 10, 100)] }), /matériau/);
  const s = { contours: [rect(0, 0, 100, 100)] }; assert.ok(!estMixte(s));
  assert.match(verifierSection({ contours: [rect(0, 0, 100, 100), rect(200, 0, 10, 100)] }), /un seul morceau/);
  // trou dans le bois d'une section mixte
  const t = { contours: [rect(-50, 0, 100, 200, 'C24'), rect(50, 0, 10, 200, 'S235'), rect(-10, 90, 20, 20, null, true)] };
  assert.equal(verifierMixte(t), ''); pres(homogeneiser(t).aires.C24, 20000 - 400, 'aire du bois percé');
});
