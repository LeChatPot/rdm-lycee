/* Éléments finis, thermique – rayonnement entre les faces d'une cavité.
   Sources :
   - facteurs de forme en 2D par les cordes croisées de Hottel, et carré long :
     F(côtés voisins) = 1 − √2/2, F(côtés opposés) = √2 − 1
     (F. P. Incropera, D. P. DeWitt et coll., Fundamentals of Heat and Mass Transfer, 7e éd., Wiley 2011, § 13.1.4 et tableau 13.1) ;
   - échange entre deux cylindres longs concentriques gris et diffus (même ouvrage, tableau 13.3) :
     q = σ A1 (T1⁴ − T2⁴) / (1/ε1 + (r1/r2)(1/ε2 − 1)). */
import test from 'node:test';
import assert from 'node:assert/strict';
import { facteursForme, radiosites, matriceEchanges, SIGMA_CAV } from '../src/ef/cavite.js';
import { mailler } from '../src/section/maillage.js';
import { calculerThermique, SIGMA } from '../src/ef/thermique.js';

function pres(v, ref, nom, rel = 1e-3) { assert.ok(Math.abs(v - ref) <= rel * Math.abs(ref) + 1e-12, `${nom} : ${v} au lieu de ${ref} (${((v / ref - 1) * 100).toFixed(4)} %)`); }
const poly = l => ({ type: 'poly', pts: l.map(([x, y, r]) => ({ x, y, r: r || 0 })) }), rect = (x, y, L, H) => poly([[x, y], [x + L, y], [x + L, y + H], [x, y + H]]);
const anneau = (N, r, sens) => Array.from({ length: N }, (_, k) => { const a = sens * 2 * Math.PI * k / N, b = sens * 2 * Math.PI * (k + 1) / N; return { a: { x: r * Math.cos(a), y: r * Math.sin(a) }, b: { x: r * Math.cos(b), y: r * Math.sin(b) } }; });

test('carré long : facteurs de forme exacts, somme 1 et réciprocité', () => {
  const P = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], { F } = facteursForme(P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), 1);
  pres(F[0][1], 1 - Math.SQRT2 / 2, 'côtés voisins'); pres(F[0][2], Math.SQRT2 - 1, 'côtés opposés'); assert.equal(F[0][0], 0);
  // côtés découpés en 3 facettes : somme des F de chaque facette = 1, et L_i F_ij = L_j F_ji
  const f = []; P.forEach((p, i) => { const q = P[(i + 1) % 4]; for (let k = 0; k < 3; k++) f.push({ a: { x: p.x + (q.x - p.x) * k / 3, y: p.y + (q.y - p.y) * k / 3 }, b: { x: p.x + (q.x - p.x) * (k + 1) / 3, y: p.y + (q.y - p.y) * (k + 1) / 3 } }); });
  const r = facteursForme(f, 1);
  r.F.forEach((l, i) => { pres(l.reduce((a, b) => a + b, 0), 1, 'somme ' + i, 1e-9); l.forEach((v, j) => pres(r.L[i] * v + 1e-15, r.L[j] * r.F[j][i] + 1e-15, 'réciprocité', 1e-9)); });
  // matrice des échanges : mêmes flux que les radiosités, et rien ne se perd si toutes les faces sont à la même température
  const eps = [0.3, 0.6, 0.9, 0.5], T = [300, 400, 500, 600], q = radiosites(eps, T, facteursForme(P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), 1).F), R = matriceEchanges(eps, facteursForme(P.map((p, i) => ({ a: p, b: P[(i + 1) % 4] })), 1).F);
  R.forEach((l, i) => { pres(l.reduce((s, v, j) => s + v * SIGMA_CAV * T[j] ** 4, 0), q[i], 'R·σT⁴'); assert.ok(Math.abs(l.reduce((a, b) => a + b, 0)) < 1e-12); });
  pres(q.reduce((s, v) => s + v, 0) + 1, 1, 'bilan du carré', 1e-9);
});

test('cylindres concentriques (polygones de 64 côtés) : chaleur échangée du tableau 13.3', () => {
  const N = 64, f = anneau(N, 2, 1).concat(anneau(N, 1, -1)), { F, L } = facteursForme(f, 1, 4);
  const e1 = 0.8, e2 = 0.5, eps = f.map((_, i) => i < N ? e2 : e1), T = f.map((_, i) => i < N ? 300 : 600), q = radiosites(eps, T, F);
  const P1 = N * L[N], P2 = N * L[0], Q1 = q[N] * P1;
  pres(Q1, SIGMA_CAV * P1 * (600 ** 4 - 300 ** 4) / (1 / e1 + P1 / P2 * (1 / e2 - 1)), 'chaleur cédée par le cylindre intérieur');
  pres(-q[0] * P2, Q1, 'chaleur reçue par le cylindre extérieur');
  // les facettes de l'intérieur ne se voient pas entre elles ; celles de l'extérieur voient le cylindre intérieur
  assert.equal(F[N][N + 5], 0); pres(F[N].reduce((a, b) => a + b, 0), 1, 'somme intérieur', 1e-4);
});

test('pièce plane : disque chauffé dans un trou, ne perdant sa chaleur que par rayonnement', () => {
  // carré 200 × 200 mm percé d'un trou de r2 = 60 mm, paroi du trou à 20 °C ; disque r1 = 30 mm au centre, source Q
  const s = { contours: [rect(-100, -100, 200, 200), { type: 'cercle', x: 0, y: 0, r: 60, trou: true }, { type: 'cercle', x: 0, y: 0, r: 30 }] };
  const m = mailler(s, 1200, 40000 - Math.PI * 2700), e1 = 0.8, e2 = 0.5, T2 = 20, Q = 1e5, r1 = 30, r2 = 60;
  const trou = m.bord.filter(b => b.cle.startsWith('1-')), disque = m.bord.filter(b => b.cle.startsWith('2-'));
  const imposees = [...new Set(trou.flatMap(b => [b.a, b.m, b.b]))].map(n => ({ n, T: T2 }));
  const r = calculerThermique({ type: 'TH', maillage: m, lambda: 50, t: 1, Q, imposees, bords: trou.map(b => ({ b, eps: e2, cavite: true })).concat(disque.map(b => ({ b, eps: e1, cavite: true }))) });
  assert.ok(r.ok, r.message);
  // P = Q π r1² t = σ 2π r1 t (T1⁴ − T2⁴) / (1/ε1 + (r1/r2)(1/ε2 − 1))
  const P = Q * Math.PI * r1 * r1 * 1e-9, A1 = 2 * Math.PI * r1 * 1e-6, T1 = Math.pow((T2 + 273.15) ** 4 + P / (SIGMA * A1) * (1 / e1 + r1 / r2 * (1 / e2 - 1)), 0.25) - 273.15;
  const n1 = [...new Set(disque.flatMap(b => [b.a, b.b]))];
  pres(n1.reduce((a, n) => a + r.T[n], 0) / n1.length, T1, 'température de surface du disque');
  // le disque rend par rayonnement ce que produit sa source
  pres(-r.entrees.filter(e => e.b.cle.startsWith('2-')).reduce((a, e) => a + e.W, 0), P, 'chaleur rayonnée par le disque', 2e-3);
});

test('pièce plane : disque chauffé dans un trou, rayonnement et air immobile (lame d’air NF EN ISO 6946)', () => {
  // même pièce ; l'air du trou échange 2·h_a avec chaque paroi, à la température Ta qui équilibre l'air :
  // conductance de l'air G = 1 / (1/(2 h_a A1) + 1/(2 h_a A2)) en parallèle du rayonnement (Incropera, tableau 13.3)
  const s = { contours: [rect(-100, -100, 200, 200), { type: 'cercle', x: 0, y: 0, r: 60, trou: true }, { type: 'cercle', x: 0, y: 0, r: 30 }] };
  const m = mailler(s, 1200, 40000 - Math.PI * 2700), e1 = 0.8, e2 = 0.5, T2 = 20, Q = 1e5, r1 = 30, r2 = 60, ha = 2.5;
  const trou = m.bord.filter(b => b.cle.startsWith('1-')), disque = m.bord.filter(b => b.cle.startsWith('2-'));
  const imposees = [...new Set(trou.flatMap(b => [b.a, b.m, b.b]))].map(n => ({ n, T: T2 }));
  const r = calculerThermique({ type: 'TH', maillage: m, lambda: 50, t: 1, Q, imposees, bords: trou.map(b => ({ b, eps: e2, cavite: true, ha })).concat(disque.map(b => ({ b, eps: e1, cavite: true, ha }))) });
  assert.ok(r.ok, r.message);
  const P = Q * Math.PI * r1 * r1 * 1e-9, A1 = 2 * Math.PI * r1 * 1e-6, A2 = 2 * Math.PI * r2 * 1e-6, G = 1 / (1 / (2 * ha * A1) + 1 / (2 * ha * A2));
  const sortie = T1 => SIGMA * A1 * ((T1 + 273.15) ** 4 - (T2 + 273.15) ** 4) / (1 / e1 + r1 / r2 * (1 / e2 - 1)) + G * (T1 - T2);
  let a = T2, b = T2 + 500; for (let i = 0; i < 200; i++) { const c = (a + b) / 2; if (sortie(c) > P) b = c; else a = c; }
  const T1 = (a + b) / 2, n1 = [...new Set(disque.flatMap(b => [b.a, b.b]))];
  pres(n1.reduce((s, n) => s + r.T[n], 0) / n1.length, T1, 'température de surface du disque');
  pres(-r.entrees.filter(e => e.b.cle.startsWith('2-')).reduce((s, e) => s + e.W, 0), P, 'chaleur cédée par le disque', 2e-3);
  // l'air ne garde rien : la paroi du trou reçoit ce que cède le disque
  pres(r.entrees.filter(e => e.b.cle.startsWith('1-')).reduce((s, e) => s + e.W, 0), P, 'chaleur reçue par la paroi du trou', 2e-3);
});

test('cavité : refusée en révolution, et ne fixe pas la température à elle seule', () => {
  const s = { contours: [rect(0, 0, 100, 100), Object.assign(rect(30, 30, 40, 40), { trou: true })] }, m = mailler(s, 200, 8400);
  const cav = m.bord.filter(b => b.cle.startsWith('1-')).map(b => ({ b, eps: 0.9, cavite: true }));
  assert.equal(calculerThermique({ type: 'THA', maillage: m, lambda: 1, bords: cav }).ok, false);
  assert.equal(calculerThermique({ type: 'TH', maillage: m, lambda: 1, t: 1, bords: cav }).ok, false);
  // un mur chaud à gauche, froid à droite : la cavité laisse passer de la chaleur en plus de la conduction
  const imposees = [...new Set(m.bord.filter(b => b.cle === '0-3s').flatMap(b => [b.a, b.m, b.b]))].map(n => ({ n, T: 200 })).concat([...new Set(m.bord.filter(b => b.cle === '0-1s').flatMap(b => [b.a, b.m, b.b]))].map(n => ({ n, T: 0 })));
  const sans = calculerThermique({ type: 'TH', maillage: m, lambda: 0.05, t: 1, imposees }), avec = calculerThermique({ type: 'TH', maillage: m, lambda: 0.05, t: 1, imposees, bords: cav });
  assert.ok(sans.ok && avec.ok, avec.message);
  const recu = r => { let s = 0; imposees.forEach(q => { if (q.T === 200) s += r.recu[q.n]; }); return s; };
  assert.ok(recu(avec) > recu(sans) * 1.05, `${recu(avec)} contre ${recu(sans)}`);
  // les faces de la cavité se renvoient ce qu'elles reçoivent : leur bilan est nul
  // (à 1e-4 près du flux échangé)
  const net = avec.entrees.reduce((a, e) => a + e.W, 0), brut = avec.entrees.reduce((a, e) => a + Math.abs(e.W), 0);
  assert.ok(brut > 0 && Math.abs(net) < 1e-4 * brut, 'bilan de la cavité : ' + net + ' sur ' + brut);
});

test('page Éléments finis : rayonnement dans un trou, posé sur tout le trou, exemple du bloc creux', async () => {
  const E = await import('../src/ef/etude.js');
  const k = E.EXEMPLES_EF.findIndex(x => x.nom.startsWith('Bloc creux')), e = E.EXEMPLES_EF[k].creer();
  assert.ok(!E.manqueEf(e));
  assert.equal(e.charges.filter(c => c.type === 'cavite').length, 4);
  const R = E.resoudrePlaque(e); assert.ok(R.ok, R.message);
  const sans = E.EXEMPLES_EF[k].creer(); E.supprimerCharge(sans, sans.charges.find(c => c.type === 'cavite').id);
  assert.equal(sans.charges.filter(c => c.type === 'cavite').length, 0, 'une suppression enlève tout le trou');
  const R2 = E.resoudrePlaque(sans), W = r => r.entrees.find(z => z.sur === '0-3s').W;
  // avec le rayonnement de l'alvéole, il passe nettement plus de chaleur que par la seule terre cuite
  assert.ok(W(R) > 1.5 * W(R2), W(R) + ' contre ' + W(R2));
  const l = E.lignesPlaque(e, R);
  assert.ok(l.some(x => x[0] === 'Chaleur à travers le trou 1'));
  const ray = l.find(x => x[0] === 'dont rayonnement'), air = l.find(x => x[0] === 'dont air de la lame');
  assert.ok(ray && air, 'part du rayonnement et part de l’air');
  assert.ok(!l.some(x => x[0].startsWith('Chaleur reçue, côté 1–2 du trou')));
  assert.match(E.phrasePlaque(e, R), /dont .* W à travers le trou \(rayonnement et air\)/);
  // une seule ligne par trou dans la description, qui donne h_a
  const d = E.decrirePlaque(e).join(' ');
  assert.equal(d.split('Rayonnement dans le trou 1').length, 2, d);
  assert.match(d, /lame d'air de 160 mm \(h_a = 1,25 W/);
  // sans l'air (d = 0), il passe moins de chaleur et le texte reprend « rayonnés »
  const sansAir = E.EXEMPLES_EF[k].creer(); E.poserCharge(sansAir, 'cavite', '1-0s', { eps: 0.9, d: 0 });
  const R3 = E.resoudrePlaque(sansAir); assert.ok(W(R3) < W(R) && W(R3) > W(R2));
  assert.ok(E.lignesPlaque(sansAir, R3).some(x => x[0] === 'Rayonnement à travers le trou 1'));
  assert.match(E.phrasePlaque(sansAir, R3), /dont .* W rayonnés à travers le trou/);
  assert.throws(() => E.poserCharge(sansAir, 'cavite', '1-0s', { eps: 0.9, d: -5 }), /négative/);
  // h_a de NF EN ISO 6946 (flux horizontal) : max(1,25 ; 0,025/d)
  assert.equal(E.haLame(0), 0); assert.equal(E.haLame(160), 1.25); assert.ok(Math.abs(E.haLame(10) - 2.5) < 1e-12);
  // refus : bord extérieur, révolution, trou laissé ouvert
  assert.throws(() => E.poserCharge(sans, 'cavite', '0-0s', { eps: 0.9 }), /bord d'un trou/);
  assert.throws(() => E.poserCharge(sans, 'cavite', '1-0s', { eps: 1.2 }), /émissivité/);
  const f = E.depuisFichierEf(E.versFichierEf(e)); assert.equal(f.charges.filter(c => c.type === 'cavite').length, 4);
  e.charges = e.charges.filter(c => c.sur !== '1-2s'); assert.match(E.manqueEf(e), /tous ses côtés/);
  E.poserCharge(e, 'cavite', '1-1s', { eps: 0.5 }); assert.ok(!E.manqueEf(e));
  assert.ok(e.charges.filter(c => c.type === 'cavite').every(c => c.eps === 0.5));
  E.definirEf(e, 'type', 'THA'); assert.match(E.manqueEf(e) || '', /pièce plane/);
});
