// =====================================================================
// Flexion déviée : section inclinée (panne de toiture) et charges horizontales.
// Références :
//  - principe de superposition : la flexion déviée est la somme de deux flexions
//    planes selon les axes principaux de la section (cours de RDM classique ;
//    σ = Mz·y/Iz + My·z/Iy, contrainte maximale aux angles : |Mz|/Wz + |My|/Wy) ;
//  - formules de la poutre sur deux appuis (5 p L⁴ / 384 EI, p L² / 8) et de la
//    console (F L³ / 3 EI, F L), mêmes formulaires que le manuel RDM – Flexion ;
//  - Iy des profilés : NF EN 10365 (bibliothèque de RDM 7, bibli.dat).
// Tolérance 0,1 %.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/modele/index.js';
import M from '../src/moteur/index.js';
import { PROFILES_3D } from '../src/ossature3d/sections.js';

const proche = (a, b, q, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b) + 1e-12, q + ' : ' + a + ' au lieu de ' + b);
const bois = { code: '', nom: 'C24', E: 11e9, rho: 420, sigmaE: 24e6 };

test('moment quadratique Iy des sections (flexion autour de l\'axe vertical)', () => {
  proche(M.section({ type: 'rect', b: 100, h: 200 }).Iy, 200 * 100 ** 3 / 12 * 1e-12, 'rectangle h b³ / 12');
  proche(M.section({ type: 'I', h: 300, b: 150, tw: 8, tf: 12 }).Iy, (2 * 12 * 150 ** 3 + 276 * 8 ** 3) / 12 * 1e-12, 'I soudé');
  proche(M.section({ type: 'rect_creux', b: 100, h: 200, t: 5 }).Iy, (200 * 100 ** 3 - 190 * 90 ** 3) / 12 * 1e-12, 'tube rectangulaire');
  // U 100 × 50 (tw 5, tf 8), ouvert vers le haut : âme 50 × 8 + deux ailes 5 × 92 à ± 22,5 mm
  proche(M.section({ type: 'U', h: 100, b: 50, tw: 5, tf: 8 }).Iy, (8 * 50 ** 3 / 12 + 2 * (92 * 5 ** 3 / 12 + 5 * 92 * 22.5 ** 2)) * 1e-12, 'U');
  proche(M.section({ type: 'rond', D: 50 }).Iy, Math.PI * 50 ** 4 / 64 * 1e-12, 'rond');
  // NF EN 10365 : IPE 200 Iz = 142,4 cm⁴, HEA 200 1336 cm⁴, HEB 200 2003 cm⁴ (axe faible, noté Iz dans les catalogues)
  proche(M.section({ type: 'profil', nom: 'IPE 200' }).Iy, 142.4e-8, 'IPE 200');
  proche(M.section({ type: 'profil', nom: 'HEA 200' }).Iy, 1336e-8, 'HEA 200');
  proche(M.section({ type: 'profil', nom: 'HEB 200' }).Iy, 2003e-8, 'HEB 200');
  Object.keys(M.PROFILES).forEach(n => assert.equal(M.PROFILES[n][7], PROFILES_3D[n][0], n + ' : même Iy que la page Ossatures 3D'));
  assert.equal(M.section({ type: 'quelconque', A: 10, Iz: 100, vsup: 50, vinf: 50 }).Iy, null);
});

function panne(alpha, p) {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 2, 4]); e.materiau = bois;
  D.poserSection(e, { type: 'rect', b: 75, h: 225 });
  D.poserLiaison(e, e.noeuds[0].id, 'appui'); D.poserLiaison(e, e.noeuds[2].id, 'appui');
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[2].id, p, p);
  D.poserOrientation(e, alpha);
  return e;
}

test('panne de toiture inclinée de 20° sous charge verticale uniforme', () => {
  const a = 20 * Math.PI / 180, p = -2000, L = 4, E = 11e9, b = 75e-3, h = 225e-3;
  const Iz = b * h ** 3 / 12, Iy = h * b ** 3 / 12, e = panne(20, p), r = D.resoudre(e);
  assert.equal(r.etat, 'ok'); assert.ok(D.estDeviee(e));
  // composantes : p cos α selon y de la section, −p sin α selon z
  const p1 = p * Math.cos(a), p2 = -p * Math.sin(a);
  proche(r.extrema.Mf.max, -p1 * L ** 2 / 8, 'Mz = p cos α L² / 8');
  proche(r.extrema.My.min, -p2 * L ** 2 / 8, 'My = −p sin α L² / 8');
  const v = 5 * p1 * L ** 4 / (384 * E * Iz), w = 5 * p2 * L ** 4 / (384 * E * Iy);
  proche(r.extrema.v.min, v, 'flèche selon y'); proche(r.extrema.w.max, w, 'flèche selon z');
  proche(r.extrema.f.max, Math.hypot(v, w), 'flèche totale'); proche(r.extrema.f.xmax, 2, 'au milieu');
  // contrainte maximale aux angles : |Mz| / Wz + |My| / Wy
  const Wz = b * h ** 2 / 6, Wy = h * b ** 2 / 6;
  proche(r.sigmaMax, Math.abs(p1) * L ** 2 / 8 / Wz + Math.abs(p2) * L ** 2 / 8 / Wy, 'σ max = Mz/Wz + My/Wy');
  // réactions verticales p L / 2, aucune réaction horizontale : la charge est verticale
  r.noeuds.filter(n => n.reaction).forEach(n => { proche(n.reaction.Fy, -p * L / 2, 'réaction verticale'); assert.ok(Math.abs(n.reaction.Fz) < 1e-6, 'réaction horizontale nulle'); });
  // la poutre ne fléchit pas verticalement : elle part vers le côté faible
  const gV = v * Math.cos(a) - w * Math.sin(a), gH = v * Math.sin(a) + w * Math.cos(a);
  proche(r.deviee.fleche.verticale, gV, 'flèche verticale'); proche(r.deviee.fleche.horizontale, gH, 'flèche horizontale');
  assert.ok(r.deviee.fleche.angle > 20, 'la flèche est plus inclinée que la section : ' + r.deviee.fleche.angle);
  // L/f calculé sur la flèche totale
  assert.equal(r.rapport.n, Math.floor(L / Math.hypot(v, w)));
  // axe neutre : tan β = −(My/Iy)/(Mz/Iz)
  proche(r.deviee.axeNeutre.angle, Math.atan(-(-p2 / Iy) / (-p1 / Iz)) * 180 / Math.PI, 'axe neutre');
});

test('console sous force horizontale : flexion autour de l\'axe faible seulement', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1.5]); D.poserSection(e, { type: 'profil', nom: 'IPE 200' });
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[1].id, 0, 0, undefined, 800);
  const r = D.resoudre(e), E = e.materiau.E, Iy = 142.4e-8, L = 1.5, F = 800;
  assert.equal(r.etat, 'ok'); assert.ok(D.estDeviee(e));
  proche(r.extrema.w.max, F * L ** 3 / (3 * E * Iy), 'w = F L³ / 3 E Iy');
  assert.ok(Math.abs(r.extrema.v.max) < 1e-15 && Math.abs(r.extrema.v.min) < 1e-15, 'pas de flèche verticale');
  proche(Math.abs(r.extrema.My.abs.val), F * L, 'My = F L à l\'encastrement');
  proche(r.sigmaMax, F * L / (Iy / 0.05), 'σ = F L / Wy (b / 2 = 50 mm)');
  const n0 = r.noeuds[0];
  proche(n0.reaction.Fz, -F, 'réaction horizontale'); assert.ok(Math.abs(n0.reaction.Fy) < 1e-9);
  proche(Math.abs(n0.reaction.My), F * L, 'moment d\'encastrement horizontal');
});

test('rond plein : contrainte maximale √(Mz² + My²) / W, et T : point le plus tendu', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1]); D.poserSection(e, { type: 'rond', D: 40 });
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[1].id, -300, 0, undefined, 400);
  const r = D.resoudre(e), W = Math.PI * 0.04 ** 3 / 32;
  proche(r.sigmaMax, 500 * 1 / W, 'σ = √(300² + 400²) × L / W');
  proche(r.extrema.f.max, 500 * 1 / (3 * e.materiau.E * Math.PI * 0.04 ** 4 / 64), 'flèche totale = 500 L³ / 3EI');
  // T 100 × 80 (tw 6, tf 10), aile en haut ; console de 1 m, P = −200 N (vers le bas) et H = +100 N (vers +z)
  const s = M.section({ type: 'T', h: 100, b: 80, tw: 6, tf: 10 });
  const c = M.contraintesSection(s.bord, -200, 100, s.Iz, s.Iy);
  // encastrement : Mz = −200 N·m (haut tendu), My = +100 N·m (côté −z tendu) → le plus tendu : bout d'aile en haut, côté −z
  const yH = s.vsup, attendu = 200 * yH / s.Iz + 100 * 0.04 / s.Iy;
  proche(c.max, attendu, 'σ au bout d\'aile'); proche(c.pMax[0], yH, 'en haut'); proche(c.pMax[1], -0.04, 'côté −z');
  const en = D.etudeVide(); D.creerNoeuds(en, [0, 1]); D.poserSection(en, { type: 'T', h: 100, b: 80, tw: 6, tf: 10 });
  D.poserLiaison(en, en.noeuds[0].id, 'encastrement'); D.poserForce(en, en.noeuds[1].id, -200, 0, undefined, 100);
  const rt = D.resoudre(en);
  proche(rt.valeur(0).Mf, -200, 'Mz à l\'encastrement'); proche(rt.valeur(0).My, 100, 'My à l\'encastrement');
  // le bas de l'âme (comprimé, plus loin de G) donne |σ| encore plus grand
  proche(rt.sigmaMax, Math.max(Math.abs(c.max), Math.abs(c.min)), 'σ max de la poutre');
});

test('flexion plane inchangée, fichier relu avec inclinaison et charges horizontales', () => {
  const e = panne(0, -2000);
  assert.ok(!D.estDeviee(e)); assert.equal(D.resoudre(e).deviee, undefined);
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[2].id, 500, 500, undefined, 'horizontale');
  assert.equal(e.charges.length, 2, 'une charge verticale et une horizontale sur la même travée');
  D.poserOrientation(e, 15); D.poserForce(e, e.noeuds[1].id, -100, 0, undefined, 50);
  const f = D.depuisFichier(D.versFichier(e));
  assert.equal(f.orientation, 15); assert.equal(f.charges.find(c => c.type === 'force').Fz, 50); assert.equal(f.charges.find(c => c.dir).dir, 'horizontale');
  proche(D.resoudre(f).sigmaMax, D.resoudre(e).sigmaMax, 'même résultat après relecture', 1e-12);
  assert.throws(() => D.poserOrientation(e, 120), /entre −90° et 90°/);
  // charge selon l'axe de la section : toute en plan 1, même si la section est inclinée
  const g = panne(30, 0.0001); g.charges = []; D.poserRepartie(g, 'uniforme', g.noeuds[0].id, g.noeuds[2].id, -1000, -1000, undefined, 'section');
  const rg = D.resoudre(g); proche(rg.extrema.Mf.max, 1000 * 16 / 8, 'pn L² / 8'); assert.ok(Math.abs(rg.extrema.My.abs.val) < 1e-9);
});

test('section quelconque sans Iy : message clair', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 3]); D.poserSection(e, { type: 'quelconque', A: 20, Iz: 500, vsup: 60, vinf: 60 });
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[1].id, -100, 0, undefined, 10);
  const r = D.resoudre(e); assert.equal(r.etat, 'erreur'); assert.match(r.message, /Iy/);
  // avec Iy et le contour (section venue de la page Sections), le calcul se fait
  D.poserSection(e, { type: 'quelconque', A: 20, Iz: 500, Iy: 200, vsup: 60, vinf: 60, trace: [[[-30, -60], [30, -60], [30, 60], [-30, 60]]] });
  const r2 = D.resoudre(e); assert.equal(r2.etat, 'ok');
  proche(r2.sigmaMax, 100 * 3 * 0.06 / 500e-8 + 10 * 3 * 0.03 / 200e-8, 'σ aux angles');
});

test('section dessinée avec Iyz non nul (cornière) : refus expliqué', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 2]);
  D.poserSection(e, { type: 'quelconque', A: 9.4, Iz: 35, Iy: 35, Iyz: -20, vsup: 40, vinf: 20, trace: [[[-20, -20], [40, -20], [40, -14], [-14, -14], [-14, 40], [-20, 40]]] });
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[1].id, -100, 0, undefined, 10);
  const r = D.resoudre(e); assert.equal(r.etat, 'erreur'); assert.match(r.message, /cornière/);
});

test('enregistrement pour RDM 7 refusé en flexion déviée (RDM 7 – Flexion est plane)', () => {
  const e = D.EXEMPLES.find(q => q.nom.startsWith('Panne')).creer();
  assert.throws(() => D.ecrireFle(e, 'panne.fle', '01/01/2027'), /flexion déviée/);
});
