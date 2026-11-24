// =====================================================================
// Sections droites et profilés ajoutés en v2.
//  - formes : formules classiques (Huygens) et exemple 7 du manuel
//    RDM – Flexion (T 100 × 60 × 10 × 20 : Iz = 166,67 cm⁴, v = 30 / 70 mm) ;
//  - profilés : A et Iz recalculés à partir de h, b, tw, tf et du congé r.
// Tolérance : 0,1 %.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import M from '../src/moteur/index.js';

const proche = (a, b, quoi) => assert.ok(Math.abs(a - b) <= 1e-3 * Math.abs(b), `${quoi} : ${a} au lieu de ${b}`);

test('T de l\'exemple 7 du manuel : Iz, vsup, vinf', () => {
  const s = M.section({ type: 'T', h: 100, b: 60, tw: 10, tf: 20 });
  proche(s.A, 20e-4, 'A'); proche(s.Iz, 166.6667e-8, 'Iz'); proche(s.vsup, 0.03, 'vsup'); proche(s.vinf, 0.07, 'vinf');
});

test('T aile en bas : fibres échangées (RDM 7 : vys 70 mm, vyi 30 mm)', () => {
  const s = M.section({ type: 'T', h: 100, b: 60, tw: 10, tf: 20, aile: 'bas' });
  proche(s.Iz, 166.6667e-8, 'Iz'); proche(s.vsup, 0.07, 'vsup'); proche(s.vinf, 0.03, 'vinf');
  assert.throws(() => M.section({ type: 'T', h: 20, b: 60, tw: 10, tf: 20, aile: 'bas' }));
});

test('U ouvert vers le haut = T retourné d\'âme double (même Iz)', () => {
  const u = M.section({ type: 'U', h: 100, b: 60, tw: 5, tf: 20 });
  proche(u.Iz, 166.6667e-8, 'Iz'); proche(u.vsup, 0.07, 'vsup'); proche(u.vinf, 0.03, 'vinf');
});

test('I à ailes inégales : redonne le I à ailes égales et le T', () => {
  const i = M.section({ type: 'I', h: 120, b: 100, tw: 5, tf: 6 });
  const j = M.section({ type: 'I_inegales', h: 120, bs: 100, tfs: 6, bi: 100, tfi: 6, tw: 5 });
  proche(j.A, i.A, 'A'); proche(j.Iz, i.Iz, 'Iz'); proche(j.vsup, i.vsup, 'vsup');
  const t = M.section({ type: 'I_inegales', h: 100, bs: 60, tfs: 20, bi: 10, tfi: 5, tw: 10 });
  proche(t.Iz, 166.6667e-8, 'Iz du T');
});

test('carré plein et carré creux : c⁴/12', () => {
  proche(M.section({ type: 'carre', c: 60 }).Iz, 60 ** 4 / 12 * 1e-12, 'plein');
  const s = M.section({ type: 'carre_creux', c: 60, t: 5 });
  proche(s.Iz, (60 ** 4 - 50 ** 4) / 12 * 1e-12, 'creux'); proche(s.A, 1100e-6, 'A');
});

test('dimensions impossibles refusées', () => {
  assert.throws(() => M.section({ type: 'U', h: 100, b: 10, tw: 5, tf: 20 }));
  assert.throws(() => M.section({ type: 'T', h: 20, b: 60, tw: 10, tf: 20 }));
  assert.throws(() => M.section({ type: 'carre_creux', c: 60, t: 30 }));
});

test('profilés IPE, HEA, HEB : A et Iz recalculés avec les congés', () => {
  let n = 0;
  for (const [nom, [h, b, tw, tf, r, A, Iz]] of Object.entries(M.PROFILES)) {
    const a = (1 - Math.PI / 4) * r * r;                 // aire d'un congé
    const e = r * (10 - 3 * Math.PI) / (12 - 3 * Math.PI); // distance du centre du congé à l'aile
    const i0 = r ** 4 * (1 - 5 * Math.PI / 16) - a * e * e; // inertie propre : r⁴(1 − 5π/16) par rapport à l'aile, puis Huygens
    const d = h / 2 - tf - e;
    proche(A * 100, 2 * b * tf + (h - 2 * tf) * tw + 4 * a, nom + ' A');
    proche(Iz * 1e4, (b * h ** 3 - (b - tw) * (h - 2 * tf) ** 3) / 12 + 4 * (i0 + a * d * d), nom + ' Iz');
    n++;
  }
  assert.ok(n > 60, 'nombre de profilés : ' + n);
});

test('matériaux : une source et des valeurs positives pour chacun', () => {
  for (const [code, m] of Object.entries(M.MATERIAUX)) {
    assert.ok(m.source && m.E > 0 && m.rho > 0 && m.fk > 0, code);
  }
  assert.equal(M.MATERIAUX.S235.fk, 235e6); assert.equal(M.MATERIAUX.S355.fk, 355e6);
});