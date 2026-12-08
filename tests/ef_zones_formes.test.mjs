// Éléments finis, thermique : zones d'un autre matériau de forme quelconque (disque, polygone à sommets arrondis).
// Références :
//  - cylindre plein en deux matériaux avec source uniforme Q (RDM thermique classique, conduction radiale) :
//    dans la couche extérieure (λ2, r1 < r < R), T(r) = Te + Q (R² − r²) / (4 λ2) ;
//    dans le cœur (λ1, r < r1), T(r) = T(r1) + Q (r1² − r²) / (4 λ1).
//    Avec R = 1 m, r1 = 0,4 m, Q = 1000 W/m³, λ1 = 10, λ2 = 1 W/(m·K), Te = 0 °C : T(r1) = 210 °C, T(0) = 214 °C ;
//    chaleur sortie par le bord = Q × aire (bilan).
//  - mur plan en couches, températures imposées : T affine par couche, φ = ΔT / Σ(e/λ) ;
//  - masse d'une zone : aire exacte, et volume de révolution 2π × Sx (théorème de Guldin).
// Tolérance 0,1 % sauf mention.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/ef/etude.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-9, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(3)} %)`); }
const mat = (nom, lambda, rho, cp) => ({ nom, lambda, rho: rho || 0, cp: cp || 0 });
const Tex = r => (r >= 400 ? 1000 * (1 - (r / 1000) ** 2) / 4 : 210 + 1000 * (0.16 - (r / 1000) ** 2) / 40);

test('cylindre plein en deux matériaux, source uniforme : quart de disque et zone polygonale arrondie', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'disque', { R: 1000 }); e.type = 'TH'; e.epaisseur = 1000; e.thermo = Object.assign({ code: '' }, mat('Gaine', 1));
  E.definirEf(e, 'Q', 1000);
  E.ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 400, r: 400 }, { x: 0, y: 400 }] }, mat('Cœur', 10));
  E.poserBlocage(e, '0-2a', 'T', 0);
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const T = (x, y) => E.valeursPiece(R, x, y).T;
  pres(T(0, 0), Tex(0), 'T au centre'); pres(T(400, 0), Tex(400), 'T à l’interface'); pres(T(200 * Math.SQRT2, 200 * Math.SQRT2), Tex(400), 'T à l’interface, à 45°');
  pres(T(700, 0), Tex(700), 'T dans la gaine'); pres(T(0, 200), Tex(200), 'T dans le cœur');
  const sortie = R.entrees.find(z => z.sur === '0-2a').W; pres(-sortie, 1000 * Math.PI / 4, 'chaleur sortie = Q × aire (W par mètre de longueur)');
});

test('cylindre plein en deux matériaux : disque entier et zone en disque', () => {
  const e = E.plaqueVide(); e.contours = [{ type: 'cercle', x: 0, y: 0, r: 1000 }]; e.type = 'TH'; e.epaisseur = 1000; e.thermo = Object.assign({ code: '' }, mat('Gaine', 1));
  E.definirEf(e, 'Q', 1000);
  E.ajouterZoneEf(e, { forme: 'disque', cx: 0, cy: 0, r: 400 }, mat('Cœur', 10));
  E.poserBlocage(e, '0-0c', 'T', 0);
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const T = (x, y) => E.valeursPiece(R, x, y).T;
  pres(T(0, 0), Tex(0), 'T au centre'); pres(T(-400, 0), Tex(400), 'T à l’interface'); pres(T(0, -600), Tex(600), 'T dans la gaine');
  assert.match(E.decrirePlaque(e).find(t => t.startsWith('Autres matériaux')), /disque de rayon 400 mm centré en \(0 ; 0\)/);
});

test('une couche d’isolant tracée en polygone donne le mur en couches exact', () => {
  const mur = () => { const e = E.plaqueVide(); E.choisirFormeEf(e, 'rectangle', { L: 300, H: 100 }); e.type = 'TH'; e.epaisseur = 1000; e.thermo = Object.assign({ code: '' }, mat('Béton', 2)); E.poserBlocage(e, '0-3s', 'T', 20); E.poserBlocage(e, '0-1s', 'T', -5); return e; };
  const e = mur();
  E.ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 200, y: 0 }, { x: 280, y: 0 }, { x: 280, y: 50 }, { x: 280, y: 100 }, { x: 200, y: 100 }] }, mat('Isolant', 0.04));
  const R = E.resoudrePlaque(e), phi = 25 / (0.2 / 2 + 0.08 / 0.04 + 0.02 / 2), T = x => E.valeursPiece(R, x, 50).T;
  pres(T(200), 20 - phi * 0.1, 'T entre béton et isolant'); pres(T(240), 20 - phi * 1.1, 'T au milieu de l’isolant');
  const ent = R.entrees.find(z => z.sur === '0-3s'); pres(ent.W / ent.S, phi, 'densité de flux');
});

test('masse d’une zone de forme quelconque : aire exacte, et 2π × Sx en révolution', () => {
  const p = E.plaqueVide(); E.choisirFormeEf(p, 'rectangle', { L: 200, H: 100 }); p.type = 'TH'; p.thermo = Object.assign({ code: '' }, mat('A', 1, 1000, 1));
  E.ajouterZoneEf(p, { forme: 'poly', pts: [{ x: 20, y: 10 }, { x: 140, y: 10 }, { x: 20, y: 70 }] }, mat('B', 1, 3000, 1));
  E.ajouterZoneEf(p, { forme: 'disque', cx: 170, cy: 50, r: 20 }, mat('C', 1, 0, 1));
  E.poserBlocage(p, '0-3s', 'T', 0); E.poserBlocage(p, '0-1s', 'T', 1);
  pres(E.resoudrePlaque(p).masse, (200 * 100 * 1000 + 3600 * 2000 - Math.PI * 400 * 1000) * 10 * 1e-9, 'masse, pièce plane');
  const a = E.plaqueVide(); E.choisirFormeEf(a, 'tube', { Ri: 100, Re: 300, H: 50 }); a.type = 'THA'; a.thermo = Object.assign({ code: '' }, mat('A', 1, 1000, 1));
  E.ajouterZoneEf(a, { forme: 'poly', pts: [{ x: 150, y: 0 }, { x: 240, y: 0 }, { x: 150, y: 30 }] }, mat('B', 1, 4000, 1));
  E.poserBlocage(a, '0-3s', 'T', 0); E.poserBlocage(a, '0-1s', 'T', 1);
  const V = Math.PI * (300 ** 2 - 100 ** 2) * 50, Vz = 2 * Math.PI * 1350 * 180;   // triangle : aire 1350 mm², centre à x = 180 mm
  pres(E.resoudrePlaque(a).masse, (V * 1000 + Vz * 3000) * 1e-9, 'masse, révolution');
});

test('zones de forme quelconque : refus clairs, modification, fichier', () => {
  const e = E.plaqueVide(); E.choisirFormeEf(e, 'percee', { L: 300, H: 100, D: 40 }); e.type = 'TH'; e.thermo = Object.assign({ code: '' }, mat('A', 1));
  assert.throws(() => E.ajouterZoneEf(e, { forme: 'disque', cx: 20, cy: 50, r: 30 }, mat('Dehors', 1)), /entièrement dans la pièce/);
  assert.throws(() => E.ajouterZoneEf(e, { forme: 'disque', cx: 150, cy: 50, r: 30 }, mat('Sur le trou', 1)), /pas dans un trou/);
  assert.throws(() => E.ajouterZoneEf(e, { forme: 'disque', cx: 50, cy: 50, r: 0 }, mat('Vide', 1)), /rayon/);
  assert.throws(() => E.ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 10, y: 10 }, { x: 90, y: 60 }, { x: 90, y: 10 }, { x: 10, y: 40 }] }, mat('Croisé', 1)), /se recoupe/);
  assert.throws(() => E.ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 10, y: 10 }, { x: 60, y: 10 }] }, mat('Deux points', 1)), /trois points/);
  assert.throws(() => E.ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 10, y: 10 }, { x: 60, y: NaN }, { x: 10, y: 60 }] }, mat('Trou', 1)), /manque/);
  E.ajouterZoneEf(e, { forme: 'disque', cx: 50, cy: 50, r: 20 }, mat('Disque', 2));
  E.ajouterZoneEf(e, { forme: 'poly', pts: [{ x: 200, y: 10 }, { x: 290, y: 10, r: 10 }, { x: 290, y: 90 }, { x: 200, y: 90 }] }, mat('Poly', 3));
  const [d, q] = e.zones;
  assert.throws(() => E.modifierZoneEf(e, d.id, { r: 60 }), /entièrement/); assert.equal(e.zones[0].r, 20, 'zone inchangée après un refus');
  E.modifierZoneEf(e, d.id, { cx: 60 }); assert.equal(e.zones[0].cx, 60); assert.equal(e.zones[0].forme, 'disque');
  E.modifierZoneEf(e, q.id, { lambda: 4 }); assert.equal(e.zones[1].thermo.lambda, 4); assert.equal(e.zones[1].pts[1].r, 10);
  const f = E.depuisFichierEf(E.versFichierEf(e));
  assert.deepEqual(f.zones.map(z => [z.forme, z.cx, z.r, z.pts && z.pts.length]), [['disque', 60, 20, undefined], ['poly', undefined, undefined, 4]]);
  assert.equal(f.zones[1].pts[1].r, 10);
  assert.match(E.texteZone(e, e.zones[1]), /polygone de 4 points : \(200 ; 10\), \(290 ; 10\) arrondi 10/);
});

test('exemple « Cylindre chauffé en deux matériaux » : 214 °C au centre, 210 °C à l’interface', () => {
  const e = E.EXEMPLES_EF.find(q => q.nom === 'Cylindre chauffé en deux matériaux').creer(), R = E.resoudrePlaque(e);
  assert.ok(R.ok, R.message);
  pres(E.valeursPiece(R, 0, 0).T, 214, 'T au centre'); pres(E.valeursPiece(R, 400, 0).T, 210, 'T à l’interface');
  assert.equal(E.depuisFichierEf(E.versFichierEf(e)).zones[0].forme, 'poly');
});
