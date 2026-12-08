// Éléments finis, élasticité : pièce en plusieurs matériaux (zones d'un autre matériau).
// Références (RDM classique, ν = 0 pour que la théorie des barres et des poutres soit exacte en contraintes planes) :
//  - barre en deux tronçons en série sous effort normal N : σ = N / A dans chacun, allongement Σ N Lᵢ / (Eᵢ A) ;
//  - deux couches en parallèle, allongement imposé δ : σᵢ = Eᵢ δ / L (la contrainte saute à l'interface),
//    effort total N = Σ Eᵢ Aᵢ δ / L ;
//  - bilame chauffé de ΔT (S. Timoshenko, « Analysis of bi-metal thermostats », J. Opt. Soc. Am. 11, 1925) :
//    κ = 6 Δα ΔT (1 + m)² / (h [3 (1 + m)² + (1 + m n)(m² + 1/(m n))]), m = h1/h2, n = E1/E2, h = h1 + h2.
// Tolérance 0,1 % sauf mention.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ef/etude.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-9, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const acier = { nom: 'Acier (ν = 0)', E: 200000, nu: 0, rho: 7850, alpha: 12, sigmaE: 235 }, alu = { nom: 'Aluminium (ν = 0)', E: 70000, nu: 0, rho: 2700, alpha: 23, sigmaE: 200 };
function barre(L, H) { const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L, H }); e.type = 'CP'; e.epaisseur = 10; e.materiau = Object.assign({ code: '', resistance: 'fy' }, acier); return e; }

test('barre acier puis aluminium en série : σ = N/A, allongement Σ N L / (E A)', () => {
  const e = barre(400, 20); E.ajouterZoneEf(e, { x: 200, y: 0, b: 200, h: 20 }, alu);
  E.poserBlocage(e, '0-3s', 'x'); E.poserBlocage(e, '0-p0', 'y'); E.poserCharge(e, 'repartie', '0-1s', { Fx: 10000, Fy: 0 });
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const v = (x, y) => E.valeursPiece(R, x, y);
  pres(v(100, 10).sx, 50, 'σx dans l’acier'); pres(v(300, 10).sx, 50, 'σx dans l’aluminium'); pres(v(200, 10).sx, 50, 'σx à l’interface');
  pres(v(400, 10).u, 50 * 200 / 200000 + 50 * 200 / 70000, 'allongement');
  const parts = E.partsLimite(e, R); assert.equal(parts.length, 2); pres(parts[1].vm, 50, 'von Mises de la zone'); assert.equal(parts[1].part, 25);
  assert.ok(E.lignesPlaque(e, R).some(l => l[0] === 'Von Mises, zone 1 (Aluminium (ν = 0))' && l[1].includes('25 % de 200 MPa')));
});

test('deux couches en parallèle : la contrainte saute à l’interface, N = Σ E A δ / L', () => {
  const e = barre(400, 20); E.ajouterZoneEf(e, { x: 0, y: 10, b: 400, h: 10 }, alu);
  E.poserBlocage(e, '0-3s', 'x'); E.poserBlocage(e, '0-p0', 'y'); E.poserBlocage(e, '0-1s', 'x', 0.1);
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const v = (x, y) => E.valeursPiece(R, x, y);
  pres(v(200, 5).sx, 50, 'σx acier'); pres(v(200, 15).sx, 17.5, 'σx aluminium');
  pres(v(200, 10 - 0.01).sx, 50, 'σx acier, au ras de l’interface'); pres(v(200, 10 + 0.01).sx, 17.5, 'σx aluminium, au ras de l’interface');
  pres(R.reactions.find(q => q.sur === '0-1s').Rx, (50 + 17.5) * 100, 'effort total (la liaison tire la pièce)');
  pres(R.masse, 400 * 10 * 10 * (7850 + 2700) * 1e-9, 'masse');
});

test('bilame acier-aluminium chauffé : courbure de Timoshenko', () => {
  const e = barre(1000, 20); E.ajouterZoneEf(e, { x: 0, y: 10, b: 1000, h: 10 }, alu);
  E.poserBlocage(e, '0-p0', 'xy'); E.poserBlocage(e, '0-p1', 'y'); e.dT = 50; e.finesse = 'fine';
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const w = x => E.valeursPiece(R, x, 10).v, k = -(w(300) - 2 * w(500) + w(700)) / 200 ** 2;
  const m = 1, n = 200000 / 70000, h = 20, kT = 6 * 11e-6 * 50 * (1 + m) ** 2 / (h * (3 * (1 + m) ** 2 + (1 + m * n) * (m * m + 1 / (m * n))));
  pres(Math.abs(k), kT, 'courbure (milieu de la lame)');
});

test('zones en élasticité : même matériau sans effet, modes, fichier, refus', () => {
  const a = barre(400, 40), b = barre(400, 40); E.ajouterZoneEf(b, { forme: 'disque', cx: 200, cy: 20, r: 10 }, Object.assign({}, acier));
  [a, b].forEach(q => { E.poserBlocage(q, '0-3s', 'xy'); E.poserCharge(q, 'repartie', '0-1s', { Fx: 0, Fy: -1000 }); });
  const ra = E.resoudrePlaque(a), rb = E.resoudrePlaque(b);
  pres(E.valeursPiece(rb, 400, 20).v, E.valeursPiece(ra, 400, 20).v, 'flèche du bout', 2e-3); // maillages différents : 0,2 %
  E.definirModesEf(a, { nb: 1 }); E.definirModesEf(b, { nb: 1 });
  pres(E.resoudrePlaque(b).modesP[0].f, E.resoudrePlaque(a).modesP[0].f, 'mode 1', 2e-3);
  const c = barre(400, 40); E.ajouterZoneEf(c, { x: 0, y: 0, b: 400, h: 20 }, 'ALU'); assert.equal(c.zones[0].materiau.code, 'ALU'); assert.equal(c.zones[0].thermo.nom, c.thermo.nom, 'matériau thermique : celui de la pièce');
  E.modifierZoneEf(c, c.zones[0].id, { E: 69000 }); assert.match(c.zones[0].materiau.nom, /modifié/); assert.equal(c.zones[0].materiau.E, 69000);
  assert.throws(() => E.modifierZoneEf(c, c.zones[0].id, { nu: 0.6 }), /Poisson/);
  const f = E.depuisFichierEf(E.versFichierEf(c)); assert.equal(f.zones[0].materiau.E, 69000); assert.equal(f.zones[0].thermo.nom, c.thermo.nom);
  assert.ok(E.decrirePlaque(c).some(t => t.startsWith('Autres matériaux : Zone 1 : ') && /E = 69\s000 MPa/.test(t)));
  E.ajouterPointLibre(c, 100, 30); E.poserBlocage(c, '0-3s', 'xy'); E.poserCharge(c, 'repartie', '0-1s', { Fx: 0, Fy: -1000 });
  assert.match(E.manqueEf(c), /points intérieurs/);
});

test('bout du collage de deux matériaux sur un bord libre : point singulier ; exemple du bilame', () => {
  const e = E.EXEMPLES_EF.find(q => q.nom === 'Bilame acier-aluminium chauffé').creer();
  const s = E.singularites(e).filter(p => p.nom === 'bout du collage de deux matériaux').map(p => [p.x, p.y]);
  assert.deepEqual(s, [[0, 10], [1000, 10]], 'seulement là où le collage atteint le bord');
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  assert.ok(R.hors.vm.max < R.ext.vm.max, 'le pic au bout du collage n’est pas compté');
  assert.match(E.phrasePlaque(e, R), /bout du collage/);
});
