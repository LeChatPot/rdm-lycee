// Charge variable placée travée par travée (cas de charges alternés) sur poutre continue.
// Références :
//  - équation des trois moments (Clapeyron), travées égales, EI constant, appuis simples :
//    M(i−1)·L + 4·M(i)·L + M(i+1)·L = −(w(i) + w(i+1))·L³/4, M = 0 aux appuis de rive ;
//    moment en travée M(x) = Mg + (Md − Mg)·x/L + w·x(L − x)/2 ; le test essaie les 2ⁿ dispositions ;
//  - coefficients des tables classiques de RDM (poutres continues à travées égales sous charge uniforme) :
//    2 travées : −qL²/8 sur appui, 49/512 qL² = 0,0957 qL² en travée (une seule travée chargée) ;
//    3 travées : −7/60 qL² = −0,1167 qL² sur appui (deux travées voisines chargées), 0,10125 qL² en travée
//    de rive (travées 1 et 3), 0,075 qL² en travée centrale (travée 2 seule).
// Tolérance 0,1 %. Convention du logiciel : charge vers le bas négative, Mf positif quand le bas est tendu.
import test from 'node:test';
import assert from 'node:assert/strict';
import D from '../src/modele/index.js';
import { travees } from '../src/modele/alternance.js';

const pres = (v, ref, nom, tol = 1e-3) => assert.ok(Math.abs(v - ref) <= tol * Math.abs(ref) + 1e-9, `${nom} : ${v} au lieu de ${ref}`);

/** Poutre continue de n travées de L m, appuis simples, sans poids propre ; g permanente et q variable (N/m, < 0 vers le bas). */
function continue_(n, L, g, q) {
  const e = D.etudeVide(); D.creerNoeuds(e, Array.from({ length: n + 1 }, (v, i) => i * L)); e.section = { type: 'rect', h: 200, b: 100 }; e.materiau.rho = 0;
  e.noeuds.forEach(x => D.poserLiaison(e, x.id, 'appui'));
  if (g) D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[n].id, g);
  D.poserAlternance(e, q); return e;
}
/** Trois moments : moments sur appuis pour des charges w (vers le bas, positives) par travée. */
function clapeyron(w, L) {
  const n = w.length, m = n - 1; if (!m) return [0, 0];
  const A = Array.from({ length: m }, () => Array(m).fill(0)), b = Array(m).fill(0);
  for (let i = 0; i < m; i++) { A[i][i] = 4; if (i > 0) A[i][i - 1] = 1; if (i < m - 1) A[i][i + 1] = 1; b[i] = -(w[i] + w[i + 1]) * L * L / 4; }
  for (let i = 0; i < m; i++) for (let k = i + 1; k < m; k++) { const f = A[k][i] / A[i][i]; for (let j = i; j < m; j++) A[k][j] -= f * A[i][j]; b[k] -= f * b[i]; }
  const M = Array(m).fill(0); for (let i = m - 1; i >= 0; i--) { let s = b[i]; for (let j = i + 1; j < m; j++) s -= A[i][j] * M[j]; M[i] = s / A[i][i]; }
  return [0, ...M, 0];
}
/** Enveloppe par essais des 2ⁿ dispositions : moment maximal de chaque travée, moment minimal de chaque appui. */
function toutesDispositions(n, L, g, q) {
  const trav = Array(n).fill(-Infinity), app = Array(n + 1).fill(Infinity);
  for (let d = 0; d < 2 ** n; d++) {
    const w = Array.from({ length: n }, (v, i) => -(g + ((d >> i) & 1 ? q : 0))), M = clapeyron(w, L);
    M.forEach((v, i) => { app[i] = Math.min(app[i], v); });
    for (let i = 0; i < n; i++) for (let k = 0; k <= 2000; k++) { const x = L * k / 2000; trav[i] = Math.max(trav[i], M[i] + (M[i + 1] - M[i]) * x / L + w[i] * x * (L - x) / 2); }
  }
  return { trav, app };
}

test('travées : entre appuis, et consoles aux bouts', () => {
  const e = D.etudeVide(); D.creerNoeuds(e, [0, 1, 5, 9, 10]); [1, 2, 3].forEach(i => D.poserLiaison(e, e.noeuds[i].id, 'appui'));
  assert.deepEqual(travees(e).map(t => [t.x1, t.x2, t.console]), [[0, 1, true], [1, 5, false], [5, 9, false], [9, 10, true]]);
});

test('deux travées égales : coefficients des tables', () => {
  const L = 5, q = -4000, r = D.resoudre(continue_(2, L, 0, q)), s = r.alternance.resume, w = 4000;
  pres(s.appuis[0].MfMin.val, -w * L * L / 8, 'appui central, deux travées chargées'); assert.deepEqual(s.appuis[0].MfMin.chargees, [1, 2]);
  pres(s.travees[0].MfMax.val, 49 / 512 * w * L * L, 'travée 1, seule chargée'); assert.deepEqual(s.travees[0].MfMax.chargees, [1]);
  pres(r.extrema.Mf.min, -w * L * L / 8, 'résultats affichés : q sur toutes les travées');
});

test('trois travées égales : coefficients des tables', () => {
  const L = 4, w = 1000, s = D.resoudre(continue_(3, L, 0, -w)).alternance.resume;
  pres(s.travees[0].MfMax.val, 0.10125 * w * L * L, 'travée de rive'); assert.deepEqual(s.travees[0].MfMax.chargees, [1, 3]);
  pres(s.travees[1].MfMax.val, 0.075 * w * L * L, 'travée centrale'); assert.deepEqual(s.travees[1].MfMax.chargees, [2]);
  pres(s.appuis[0].MfMin.val, -7 / 60 * w * L * L, 'appui 2'); assert.deepEqual(s.appuis[0].MfMin.chargees, [1, 2]);
  pres(s.appuis[1].MfMin.val, -7 / 60 * w * L * L, 'appui 3'); assert.deepEqual(s.appuis[1].MfMin.chargees, [2, 3]);
});

test('quatre travées, charge permanente g et variable q : comme les 2ⁿ dispositions des trois moments', () => {
  const n = 4, L = 3.5, g = -1500, q = -2500, s = D.resoudre(continue_(n, L, g, q)).alternance.resume, ref = toutesDispositions(n, L, g, q);
  s.travees.forEach((t, i) => pres(t.MfMax.val, ref.trav[i], 'travée ' + (i + 1)));
  s.appuis.forEach((a, i) => pres(a.MfMin.val, ref.app[i + 1], 'appui ' + (i + 2)));
});

test('poser, retirer, fichier, flexion déviée', () => {
  const e = continue_(2, 4, 0, -1000);
  assert.throws(() => D.poserAlternance(e, 0)); assert.throws(() => D.poserAlternance(e, NaN));
  const f = D.depuisFichier(D.versFichier(e)); assert.equal(f.alternance.q, -1000);
  D.retirerAlternance(e); assert.equal(e.alternance, undefined); assert.equal(D.resoudre(e).etat, 'incomplet');
  const d = continue_(2, 4, -500, -1000); D.poserOrientation(d, 20); const r = D.resoudre(d); assert.equal(r.etat, 'ok'); assert.ok(r.alternanceRefusee);
});

test('enregistrement pour RDM 7 refusé avec un message', () => {
  assert.throws(() => D.ecrireFle(continue_(2, 4, -500, -1000), 'essai.fle', '01/01/2027'), /n’existe pas dans RDM 7/);
});
