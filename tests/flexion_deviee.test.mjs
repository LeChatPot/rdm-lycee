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

// Cornière L 60 × 60 × 6 à angles vifs (deux rectangles), repère en G : y vers le haut, z vers la droite.
// Iz, Iy, Iyz par le théorème de Huygens ; la section est donnée comme si elle venait de la page Sections.
function corniere() {
  const R = [[0, 60, 0, 6], [0, 6, 6, 60]]; // [z1, z2, y1, y2] (mm)
  const A = R.reduce((s, [a, b, c, d]) => s + (b - a) * (d - c), 0);
  const zG = R.reduce((s, [a, b, c, d]) => s + (b - a) * (d - c) * (a + b) / 2, 0) / A, yG = R.reduce((s, [a, b, c, d]) => s + (b - a) * (d - c) * (c + d) / 2, 0) / A;
  let Iz = 0, Iy = 0, Iyz = 0;
  R.forEach(([a, b, c, d]) => { const bz = b - a, hy = d - c, Ar = bz * hy, dz = (a + b) / 2 - zG, dy = (c + d) / 2 - yG; Iz += bz * hy ** 3 / 12 + Ar * dy * dy; Iy += hy * bz ** 3 / 12 + Ar * dz * dz; Iyz += Ar * dy * dz; });
  const trace = [[[0, 0], [60, 0], [60, 6], [6, 6], [6, 60], [0, 60]].map(([z, y]) => [z - zG, y - yG])];
  return { A, Iz, Iy, Iyz, yG, def: { type: 'quelconque', nom: 'Cornière 60 × 60 × 6', A: A / 100, Iz: Iz / 1e4, Iy: Iy / 1e4, Iyz: Iyz / 1e4, vsup: 60 - yG, vinf: yG, trace } };
}
// Flexion dissymétrique (axes y, z non principaux) : E·K·(v'', w'') = (M1, M2), K = [[Iz, Iyz], [Iyz, Iy]]
// (énergie ½ ∫ E (Iz v''² + 2 Iyz v'' w'' + Iy w''²) dx). Chaque formule plane reste valable avec K⁻¹ à la place de 1/I :
// console δ = L³/(3E) · K⁻¹ · F, poutre sur deux appuis δ = 5 L⁴/(384 E) · K⁻¹ · p, σ(y, z) = −(y, z) · K⁻¹ · M.
// Calcul indépendant des axes principaux utilisés par le logiciel (vérifie aussi θ et I1, I2 par le cercle de Mohr).
const inverse = (c, F) => { const d = c.Iz * c.Iy - c.Iyz * c.Iyz; return [(c.Iy * F[0] - c.Iyz * F[1]) / d, (-c.Iyz * F[0] + c.Iz * F[1]) / d]; };

test('cornière en console sous une force verticale : elle fléchit de travers', () => {
  const c = corniere(), mm4 = 1e-12, K = { Iz: c.Iz * mm4, Iy: c.Iy * mm4, Iyz: c.Iyz * mm4 }, E = 210e9, L = 2, F = -1000;
  // cornière à ailes égales : Iz = Iy, axes principaux à 45°, I1,2 = Iz ± |Iyz| (cercle de Mohr)
  proche(c.Iz, c.Iy, 'Iz = Iy'); assert.ok(c.Iyz < 0);
  const ap = M.axesPrincipaux(K.Iz, K.Iy, K.Iyz);
  proche(ap.theta, -Math.PI / 4, 'θ = −45°'); proche(ap.I1, K.Iz - K.Iyz, 'I1'); proche(ap.I2, K.Iz + K.Iyz, 'I2');
  proche(M.inertiesTournees(K.Iz, K.Iy, K.Iyz, ap.theta).I12 + 1, 1, 'produit d\'inertie nul dans les axes principaux');
  const e = D.etudeVide(); D.creerNoeuds(e, [0, L]); D.poserSection(e, c.def);
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[1].id, F, 0);
  assert.ok(D.estDeviee(e), 'cornière : flexion déviée même sans inclinaison ni charge horizontale');
  const r = D.resoudre(e); assert.equal(r.etat, 'ok');
  const d = inverse(K, [F, 0]).map(k => k * L ** 3 / (3 * E)), o = r.valeur(L);
  proche(o.v, d[0], 'v en bout'); proche(o.w, d[1], 'w en bout (de côté)'); proche(r.extrema.f.max, Math.hypot(d[0], d[1]), 'flèche totale');
  proche(r.deviee.fleche.angle, Math.atan2(d[1], -d[0]) * 180 / Math.PI, 'angle de la flèche');
  proche(r.deviee.principal.theta, -45, 'θ affiché');
  // contrainte à l'encastrement, aux sommets du contour
  const m = inverse(K, [F * L, 0]), s = Math.max(...c.def.trace[0].map(([z, y]) => Math.abs(y * 1e-3 * m[0] + z * 1e-3 * m[1])));
  proche(r.sigmaMax, s, 'σ maximale');
  // équilibre : la force verticale est reprise verticalement, rien à l'horizontale
  const R = r.noeuds[0].reaction; proche(R.Fy, -F, 'Fy'); proche(R.Mz * Math.sign(R.Mz), -F * L, '|Mz| = F L'); assert.ok(Math.abs(R.Fz) < 1e-6 && Math.abs(R.My) < 1e-6, 'ni Fz ni My');
  // axe neutre : perpendiculaire à K⁻¹·M dans le plan (y, z) : y·m0 + z·m1 = 0, angle compté depuis z
  proche(r.deviee.axeNeutre.angle, Math.atan(-m[1] / m[0]) * 180 / Math.PI, 'axe neutre');
  // comparaison avec le calcul plan de RDM 7 – Flexion (Iz seul) : F L³ / 3 E Iz
  proche(r.deviee.plane.fleche, -F * L ** 3 / (3 * E * K.Iz), 'flèche plane avec Iz seul');
  assert.ok(r.extrema.f.max > 1.5 * r.deviee.plane.fleche, 'la cornière fléchit bien plus que ne le dit le calcul plan');
});

test('exemple « Console en cornière » : mêmes résultats que la cornière tracée à la main', () => {
  const e = D.EXEMPLES.find(q => q.nom.startsWith('Console en cornière')).creer(), r = D.resoudre(e), c = corniere();
  assert.equal(r.etat, 'ok'); ['A', 'Iz', 'Iy', 'Iyz'].forEach(k => proche(e.section[k], c.def[k], k));
  const K = { Iz: c.Iz * 1e-12, Iy: c.Iy * 1e-12, Iyz: c.Iyz * 1e-12 }, d = inverse(K, [-500, 0]).map(k => k / (3 * 210e9));
  proche(r.extrema.f.max, Math.hypot(d[0], d[1]), 'flèche totale');
  assert.ok(/fois plus grande/.test(D.decrireResultat(e, r, 'f').join(' ')), 'description : comparaison avec le calcul plan');
});

test('cornière inclinée de 30° sur deux appuis, charge verticale uniforme', () => {
  const c = corniere(), mm4 = 1e-12, K = { Iz: c.Iz * mm4, Iy: c.Iy * mm4, Iyz: c.Iyz * mm4 }, E = 210e9, L = 4, p = -500, a = 30 * Math.PI / 180;
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 2, 4]); D.poserSection(e, c.def);
  D.poserLiaison(e, e.noeuds[0].id, 'appui'); D.poserLiaison(e, e.noeuds[2].id, 'appui');
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[2].id, p, p); D.poserOrientation(e, 30);
  const r = D.resoudre(e); assert.equal(r.etat, 'ok');
  const d = inverse(K, [p * Math.cos(a), -p * Math.sin(a)]).map(k => 5 * k * L ** 4 / (384 * E)), o = r.valeur(2);
  proche(o.v, d[0], 'v au milieu'); proche(o.w, d[1], 'w au milieu');
  proche(o.Mf, -p * Math.cos(a) * L * L / 8, 'Mz au milieu (pL²/8, axe y)'); proche(o.My, p * Math.sin(a) * L * L / 8, 'My au milieu (axe z)');
  proche(r.extrema.v.min, d[0], 'extrême de v'); proche(r.noeuds[1].w, d[1], 'w au nœud 2');
  [0, 2].forEach(i => { proche(r.noeuds[i].reaction.Fy, -p * L / 2, 'Fy appui ' + (i + 1)); assert.ok(Math.abs(r.noeuds[i].reaction.Fz) < 1e-6); });
});

test('sections d\'orientations différentes sur une même poutre : refus expliqué', () => {
  const c = corniere(), e = D.etudeVide(); D.creerNoeuds(e, [0, 2, 4]); D.poserSection(e, c.def);
  // un rectangle a ses axes principaux selon y et z, la cornière à 45° : les deux calculs plans ne se séparent plus
  D.poserSection(e, { type: 'rect', b: 50, h: 80 }, e.noeuds[1].id, e.noeuds[2].id);
  D.poserLiaison(e, e.noeuds[0].id, 'appui'); D.poserLiaison(e, e.noeuds[2].id, 'appui'); D.poserForce(e, e.noeuds[1].id, -100, 0);
  const r = D.resoudre(e); assert.equal(r.etat, 'erreur'); assert.match(r.message, /axes principaux/);
});

test('enregistrement pour RDM 7 refusé en flexion déviée (RDM 7 – Flexion est plane)', () => {
  const e = D.EXEMPLES.find(q => q.nom.startsWith('Panne')).creer();
  assert.throws(() => D.ecrireFle(e, 'panne.fle', '01/01/2027'), /flexion déviée/);
});

// Section en plusieurs matériaux : poutre en bois C24 100 × 200 renforcée d'un plat d'acier S235 10 × 200 boulonné sur le côté.
// Section homogénéisée en bois (n = 210 000 / 11 000, NF EN 1993-1-1 et NF EN 338) par Huygens ; contrainte de l'acier = n × σ homogénéisée.
test('section bois et acier (page Sections) en flexion déviée : contrainte de chaque matériau', async () => {
  const { homogeneiser } = await import('../src/section/mixte.js');
  const { versDefinitionMixte } = await import('../src/section/etude_mixte.js');
  const rect = (x, y, b, h, mat) => ({ type: 'poly', mat, pts: [[x, y], [x + b, y], [x + b, y + h], [x, y + h]].map(([a, c]) => ({ x: a, y: c, r: 0 })) });
  const s = { contours: [rect(-50, 0, 100, 200, 'C24'), rect(50, 0, 10, 200, 'S235')] }, h = homogeneiser(s), def = versDefinitionMixte(s, h, 'Bois et plat');
  const n = 210000 / 11000, Ah = 20000 + n * 2000, zG = n * 2000 * 55 / Ah;
  const Iz = (100 * 200 ** 3 + n * 10 * 200 ** 3) / 12, Iy = 200 * 100 ** 3 / 12 + 20000 * zG ** 2 + n * (200 * 10 ** 3 / 12 + 2000 * (55 - zG) ** 2);
  proche(def.Iz * 1e4, Iz, 'Iz homogénéisé'); proche(def.Iy * 1e4, Iy, 'Iy homogénéisé'); assert.equal(def.Iyz, 0);
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 2]); e.materiau = bois; D.poserSection(e, def);
  D.poserLiaison(e, e.noeuds[0].id, 'encastrement'); D.poserForce(e, e.noeuds[1].id, -1000, 0, undefined, 500);
  const r = D.resoudre(e), L = 2, E = 11e9, mm4 = 1e-12; assert.equal(r.etat, 'ok');
  proche(r.valeur(L).v, -1000 * L ** 3 / (3 * E * Iz * mm4), 'v = F L³ / 3 E Iz*'); proche(r.valeur(L).w, 500 * L ** 3 / (3 * E * Iy * mm4), 'w = F L³ / 3 E Iy*');
  // |σ| à l'encastrement = L·|Fy·y/Iz + Fz·z/Iy| aux sommets de chaque matériau
  const sig = (zs, k) => k * Math.max(...[-100, 100].flatMap(y => zs.map(z => Math.abs(L * (-1000 * y * 1e-3 / (Iz * mm4) + 500 * (z - zG) * 1e-3 / (Iy * mm4))))));
  const sb = sig([-50, 50], 1), sa = sig([50, 60], n), m = r.deviee.materiaux;
  proche(m.find(q => /Bois/.test(q.nom)).max, sb, 'σ bois'); proche(m.find(q => /Acier/.test(q.nom)).max, sa, 'σ acier = n × σ homogénéisée');
  proche(r.sigmaMax, Math.max(sa, sb), 'contrainte maximale');
  assert.equal(m.find(q => /Acier/.test(q.nom)).f, 235e6, 'limite de l\'acier : fy');
});
