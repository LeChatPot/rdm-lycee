// Torsion et cisaillement des sections en plusieurs matériaux (éléments finis, chaque matériau avec son E et son G).
// Références :
//  - arbre composite (cœur plein dans un tube collé) : les sections restent planes, GJ = G1·J1 + G2·J2 et
//    τ = Mt·G·r / GJ dans chaque matériau (RDM classique, torsion des arbres circulaires composites ;
//    Timoshenko, « Résistance des matériaux », torsion des arbres creux et pleins) ;
//  - rectangle coupé en deux pièces du même matériau : mêmes J, τ et aire cisaillée que le rectangle d'une
//    seule pièce (J = 7899,51 cm⁴ et τ = 124,75 MPa pour 100 kN·m sur 100 × 300 : exemple de la page Sections,
//    déjà comparé à RDM 7 dans section.test.mjs ; aire cisaillée k·A avec k = 5/6) ;
//  - poutre bois sur plat d'acier, couches sur toute la largeur : cisaillement de Jourawski généralisé à la
//    section homogénéisée, τ = T·S*/(Iz*·b), maximal à l'axe neutre ; aire cisaillée 1/A* = ∫ (S*/(Iz*·b))² b/g dy
//    (énergie de cisaillement, intégrée finement à part).
// Tolérance 0,1 %.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homogeneiser, MATERIAUX_SECTION as M } from '../src/section/mixte.js';
import { calculerTorsionMixte, cisaillementMixte } from '../src/section/torsion_mixte.js';
import { EXEMPLES_MIXTES } from '../src/section/etude_mixte.js';

const pres = (v, ref, nom, tol = 1e-3) => assert.ok(Math.abs(v - ref) <= tol * Math.abs(ref) + 1e-9, `${nom} : ${v} au lieu de ${ref}`);
const rect = (x, y, b, h, mat) => ({ type: 'poly', mat, pts: [[x, y], [x + b, y], [x + b, y + h], [x, y + h]].map(([a, c]) => ({ x: a, y: c, r: 0 })) });

test('modules de cisaillement des matériaux : G = E / 2(1 + ν) ou valeur de la norme bois', () => {
  pres(M.S235.G, 210000 / 2.6, 'acier ν = 0,3'); pres(M.C25.G, 31000 / 2.4, 'béton ν = 0,2'); assert.equal(M.C24.G, 690); assert.equal(M.GL24h.G, 650);
  Object.values(M).forEach(m => assert.ok(m.G > 0 && m.sourceG, m.nom + ' : G et sa source'));
});

test('arbre composite : cœur en acier collé dans un tube en aluminium', () => {
  const s = { contours: [{ type: 'cercle', x: 0, y: 0, r: 20, mat: 'ALU' }, { type: 'cercle', x: 0, y: 0, r: 10, mat: 'S235' }] }, h = homogeneiser(s, 'ALU'), r = calculerTorsionMixte(s, h);
  const GJ = M.ALU.G * Math.PI / 2 * (20 ** 4 - 10 ** 4) + M.S235.G * Math.PI / 2 * 10 ** 4;
  pres(r.GJ, GJ, 'GJ = G1·J1 + G2·J2'); pres(r.J, GJ / M.ALU.G, 'J* en aluminium'); assert.equal(r.xc, 0); assert.equal(r.yc, 0);
  const c = cisaillementMixte(r, { Mt: 1e6 }), alu = c.materiaux.find(q => q.mat === 'ALU'), acier = c.materiaux.find(q => q.mat === 'S235');
  pres(alu.tauMax, 1e6 * M.ALU.G * 20 / GJ, 'τ au bord du tube'); pres(acier.tauMax, 1e6 * M.S235.G * 10 / GJ, 'τ au bord du cœur');
});

test('rectangle en deux pièces du même bois : comme une seule pièce', () => {
  const s = { contours: [rect(0, 0, 100, 150, 'C24'), rect(0, 150, 100, 150, 'C24')] }, r = calculerTorsionMixte(s, homogeneiser(s));
  pres(r.J / 1e4, 7899.51, 'J'); pres(cisaillementMixte(r, { Mt: 1e8 }).tauMax.val, 124.75, 'τ max pour 100 kN·m');
  pres(r.Av, 5 / 6 * 30000, 'aire cisaillée verticale'); pres(r.Au, 5 / 6 * 30000, 'aire cisaillée horizontale');
});

test('bois C24 100 × 200 sur un plat S235 100 × 10 : Jourawski sur la section homogénéisée', () => {
  const s = { contours: [rect(0, 0, 100, 10, 'S235'), rect(0, 10, 100, 200, 'C24')] }, h = homogeneiser(s, 'C24'), r = calculerTorsionMixte(s, h), T = 10000;
  const c = cisaillementMixte(r, { Ty: T }), bois = c.materiaux.find(q => q.mat === 'C24'), acier = c.materiaux.find(q => q.mat === 'S235');
  assert.ok(h.y > 10, 'axe neutre dans le bois');
  pres(bois.tauMax, T * 100 * (210 - h.y) ** 2 / 2 / (h.Iz * 100), 'τ max du bois, à l\'axe neutre'); assert.ok(Math.abs(bois.y - h.y) < 3, 'maximum au nœud le plus proche de l\'axe neutre (maille de 6 mm environ)');
  pres(acier.tauMax, T * h.n.S235 * 100 * 10 * (h.y - 5) / (h.Iz * 100), 'τ de l\'acier, au contact du bois');
  // aire cisaillée en bois (g = G / G du bois) : intégrale 1D par la règle du point milieu
  const g = y => (y < 10 ? M.S235.G / M.C24.G : 1), n = y => (y < 10 ? h.n.S235 : 1), N = 200000, dy = 210 / N;
  let I = 0, S = 0; for (let i = N - 1; i >= 0; i--) { const y = (i + 0.5) * dy; S += n(y) * (y - h.y) * 100 * dy; I += (S / (h.Iz * 100)) ** 2 * 100 / g(y) * dy; }
  pres(r.Av, 1 / I, 'aire cisaillée');
});

test('les quatre exemples de la page Sections se maillent et se calculent', () => {
  EXEMPLES_MIXTES.forEach(q => {
    const e = q.creer(), h = homogeneiser(e, e.materiauRef), r = calculerTorsionMixte(e, h);
    assert.ok(r && r.J > 0 && r.Av > 0 && r.Au > 0, q.nom);
    const c = cisaillementMixte(r, { Ty: 1000 });
    assert.equal(c.materiaux.length, new Set(e.contours.map(k => k.mat)).size, q.nom + ' : un τ par matériau');
  });
});
