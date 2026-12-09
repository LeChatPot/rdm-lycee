// =====================================================================
// Cas de charges (G, Q) et combinaisons d'actions (menu Outils).
// Sources :
//  - NF EN 1990, 6.4.3.2, expression (6.10), et tableau A1.2(B) avec
//    NF EN 1990/NA : γG,sup = 1,35 ; γQ = 1,5 ;
//  - NF EN 1990, 6.5.3, expressions (6.14b) (ELS caractéristique) et
//    (6.16b) (ELS quasi-permanente) ;
//  - NF EN 1990, annexe A1, tableau A1.1 : ψ0 = 0,7 et ψ2 = 0,3 pour la
//    catégorie A (habitation) ;
//  - poutre sur deux appuis sous charge uniforme p : flèche 5pL⁴/(384EI),
//    moment maximal pL²/8 (formules classiques de RDM ; RDM 7 – Flexion,
//    fiche de vérification « poutre sur deux appuis »).
// Exemple de validation : TP 3 (solive bois C24, 4,20 m, 75 × 175 mm,
// G = 360 N/m, Q = 900 N/m) : flèche ELS 13,855 mm, sous G 3,959 mm,
// sous Q 9,897 mm, σ ELU 10,58 MPa pour 1 836 N/m. Tolérance 0,1 %.
// =====================================================================
import { test } from 'node:test';
import assert from 'node:assert/strict';
import M from '../src/moteur/index.js';
import D from '../src/modele/index.js';

const proche = (a, b, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${a} au lieu de ${b}`);

const L = 4.2, E = 11000e6, b = 0.075, h = 0.175, I = b * h ** 3 / 12, W = b * h ** 2 / 6, G = -360, Q = -900;
const fleche = p => 5 * Math.abs(p) * L ** 4 / (384 * E * I);
const sigma = p => Math.abs(p) * L ** 2 / 8 / W;

/** Solive du TP 3 avec ses deux cas de charges. */
function solive() {
  const e = D.etudeVide();
  D.creerNoeuds(e, [0, L]);
  e.materiau = D.materiauBibliotheque('C24');
  e.section = { type: 'rect', b: 75, h: 175 };
  e.noeuds.forEach(n => D.poserLiaison(e, n.id, 'appui'));
  const [a, z] = e.noeuds.map(n => n.id);
  D.creerCasDeCharges(e, 'A');
  const [kG, kQ] = e.chargement.cas.map(k => k.id);
  D.choisirCasActif(e, kG); D.poserRepartie(e, 'uniforme', a, z, G);
  D.choisirCasActif(e, kQ); D.poserRepartie(e, 'uniforme', a, z, Q);
  return { e, kG, kQ };
}
const resultat = (e, id) => { D.afficherChargement(e, id); const r = D.resoudre(D.etudeAffichee(e)); assert.equal(r.etat, 'ok', r.message); return r; };

test('coefficients de la norme : 6.10, 6.14b, 6.16b et tableau A1.1', () => {
  assert.equal(M.GAMMA.G, 1.35); assert.equal(M.GAMMA.Q, 1.5);
  assert.equal(M.CATEGORIES_Q.A.psi0, 0.7); assert.equal(M.CATEGORIES_Q.A.psi2, 0.3);
  assert.equal(M.CATEGORIES_Q.E.psi2, 0.8); assert.equal(M.CATEGORIES_Q.neige.psi2, 0);
  const c = M.combinaisonsNorme([{ id: 'g', nature: 'G' }, { id: 'q', nature: 'Q', categorie: 'A' }]);
  assert.deepEqual(c.map(x => x.id), ['ELU', 'ELS', 'ELS-qp']);
  assert.deepEqual(c[0].coefs, { g: 1.35, q: 1.5 }); assert.equal(c[0].nom, 'ELU : 1,35 G + 1,5 Q');
  assert.deepEqual(c[1].coefs, { g: 1, q: 1 }); assert.equal(c[1].nom, 'ELS caractéristique : G + Q');
  assert.deepEqual(c[2].coefs, { g: 1, q: 0.3 }); assert.equal(c[2].nom, 'ELS quasi-permanente : G + 0,3 Q');
  // deux actions variables : chacune devient à son tour dominante, l'autre prend ψ0
  const d = M.combinaisonsNorme([{ id: 'g', nature: 'G' }, { id: 'q', nature: 'Q', categorie: 'A', sigle: 'Q1' }, { id: 'n', nature: 'Q', categorie: 'neige', sigle: 'Q2' }]);
  assert.deepEqual(d.map(x => x.id), ['ELU-1', 'ELU-2', 'ELS-1', 'ELS-2', 'ELS-qp']);
  assert.deepEqual(d[0].coefs, { g: 1.35, q: 1.5, n: 0.75 }); assert.deepEqual(d[1].coefs, { g: 1.35, q: 1.05, n: 1.5 });
  assert.deepEqual(d[4].coefs, { g: 1, q: 0.3, n: 0 });
});

test('le moteur additionne les cas pondérés : une charge par endroit', () => {
  const c = M.combinerCharges([{ coef: 1.35, charges: [{ id: 'a', cas: 'g', type: 'repartie', x1: 0, x2: L, p1: G, p2: G }, { type: 'poids_propre' }] },
    { coef: 1.5, charges: [{ id: 'b', cas: 'q', type: 'repartie', x1: 0, x2: L, p1: Q, p2: Q }, { type: 'force', x: 1, F: -1000 }] }]);
  assert.equal(c.length, 3);
  proche(c[0].p1, -1836); proche(c[0].p2, -1836); assert.equal(c[0].id, 'a'); assert.equal(c[0].cas, undefined);
  assert.equal(c[1].coef, 1.35); proche(c[2].F, -1500);
  // calcul du moteur sous la combinaison ELU = calcul sous 1 836 N/m
  const mod = { L, E, Iz: I, A: b * h, rho: 420, g: 10, vsup: h / 2, vinf: h / 2, appuis: [{ type: 'appui', x: 0 }, { type: 'appui', x: L }] };
  const r = M.calculer(Object.assign({}, mod, { charges: c.slice(0, 1) }));
  proche(Math.abs(r.extrema.Mf.max), 1836 * L ** 2 / 8);
  // poids propre multiplié par son coefficient
  const pp = M.calculer(Object.assign({}, mod, { charges: [{ type: 'poids_propre', coef: 1.35 }] })), pp1 = M.calculer(Object.assign({}, mod, { charges: [{ type: 'poids_propre' }] }));
  proche(pp.extrema.Mf.max, 1.35 * pp1.extrema.Mf.max);
  // un coefficient nul retire la charge
  assert.equal(M.combinerCharges([{ coef: 0, charges: [{ type: 'force', x: 1, F: -1000 }] }]).length, 0);
});

test('TP 3 : solive C24, flèches par cas et par combinaison, σ à l’ELU', () => {
  const { e, kG, kQ } = solive();
  proche(fleche(G + Q) * 1000, 13.855); proche(fleche(G) * 1000, 3.959); proche(fleche(Q) * 1000, 9.897); proche(sigma(1836) / 1e6, 10.58, 2e-3);
  proche(Math.abs(resultat(e, kG).extrema.v.abs.val), fleche(G));
  proche(Math.abs(resultat(e, kQ).extrema.v.abs.val), fleche(Q));
  proche(Math.abs(resultat(e, 'ELS').extrema.v.abs.val), fleche(G + Q));
  proche(Math.abs(resultat(e, 'ELS-qp').extrema.v.abs.val), fleche(G + 0.3 * Q));
  const elu = resultat(e, 'ELU');
  proche(elu.sigmaMax, sigma(1.35 * G + 1.5 * Q));
  proche(Math.abs(elu.extrema.Mf.abs.val), 1836 * L ** 2 / 8);
  // la combinaison affichée ne contient qu'une charge : 1 836 N/m, comme dans le TP
  const v = D.etudeAffichee(e);
  assert.equal(v.charges.length, 1); proche(v.charges[0].p1, -1836);
  assert.equal(D.nomChargement(e), 'ELU : 1,35 G + 1,5 Q');
  assert.equal(e.charges.length, 2, 'l’étude garde les charges de chaque cas');
});

test('cas actif : la charge va dans son cas, sans remplacer celle d’un autre cas', () => {
  const { e, kG, kQ } = solive();
  D.afficherChargement(e, 'ELU');
  D.choisirCasActif(e, kG);
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[1].id, -400);
  assert.equal(e.charges.length, 2);
  assert.equal(D.chargesDuCas(e, kG)[0].p1, -400); assert.equal(D.chargesDuCas(e, kQ)[0].p1, Q);
  assert.equal(e.chargement.affiche, kG, 'poser une charge affiche son cas');
  // modifier une charge du cas Q depuis le cas G : elle reste dans Q
  D.poserRepartie(e, 'uniforme', e.noeuds[0].id, e.noeuds[1].id, -1000, undefined, D.chargesDuCas(e, kQ)[0].id);
  assert.equal(D.chargesDuCas(e, kQ)[0].p1, -1000); assert.equal(D.chargesDuCas(e, kG)[0].p1, -400);
  // poids propre : un par cas
  D.choisirCasActif(e, kG); D.poserPoidsPropre(e); D.poserPoidsPropre(e);
  assert.equal(D.chargesDuCas(e, kG).filter(c => c.type === 'poids_propre').length, 1);
  // la charge variable travée par travée ne se mêle pas aux cas
  assert.throws(() => D.poserAlternance(e, -1000), /cas de charges/);
});

test('ajouter, modifier, supprimer un cas ; revenir à un seul chargement', () => {
  const { e, kQ } = solive();
  const n = D.ajouterCasDeCharges(e, 'Q', 'neige');
  assert.deepEqual(e.chargement.combinaisons.map(c => c.id), ['ELU-1', 'ELU-2', 'ELS-1', 'ELS-2', 'ELS-qp']);
  assert.equal(e.chargement.combinaisons[0].nom, 'ELU : 1,35 G + 1,5 Q1 + 0,75 Q2');
  D.modifierCasDeCharges(e, kQ, { categorie: 'C' });
  assert.equal(e.chargement.combinaisons.find(c => c.id === 'ELS-qp').coefs[kQ], 0.6);
  assert.equal(D.supprimerCasDeCharges(e, n.id), 0);
  assert.deepEqual(e.chargement.combinaisons.map(c => c.id), ['ELU', 'ELS', 'ELS-qp']);
  D.retirerCasDeCharges(e);
  assert.equal(e.chargement, undefined);
  assert.equal(e.charges.length, 1); proche(e.charges[0].p1, G + Q); assert.equal(e.charges[0].cas, undefined);
});

test('fichier : cas et combinaisons conservés ; un ancien fichier s’ouvre toujours', () => {
  const { e, kQ } = solive();
  D.afficherChargement(e, 'ELS-qp');
  const f = D.depuisFichier(D.versFichier(e));
  assert.deepEqual(f.chargement.cas.map(k => [k.nom, k.nature, k.categorie]), e.chargement.cas.map(k => [k.nom, k.nature, k.categorie]));
  assert.deepEqual(f.chargement.combinaisons.map(c => [c.id, c.nom]), e.chargement.combinaisons.map(c => [c.id, c.nom]));
  assert.equal(f.chargement.affiche, 'ELS-qp');
  assert.equal(D.chargesDuCas(f, f.chargement.cas[1].id)[0].p1, Q);
  proche(Math.abs(D.resoudre(D.etudeAffichee(f)).extrema.v.abs.val), fleche(G + 0.3 * Q));
  // ancien fichier, sans cas de charges : un seul chargement, comme avant
  const ancien = JSON.parse(D.versFichier(e)); delete ancien.chargement; ancien.charges.forEach(c => delete c.cas);
  const a = D.depuisFichier(JSON.stringify(ancien));
  // (deux charges au même endroit sans cas : la seconde remplace la première, comme toujours)
  assert.equal(a.chargement, undefined); assert.equal(a.charges.length, 1); assert.equal(a.charges[0].p1, Q);
  assert.equal(D.etudeAffichee(a), a);
  // un cas inconnu est refusé clairement
  const abime = JSON.parse(D.versFichier(e)); abime.charges[0].cas = 'zz';
  assert.throws(() => D.depuisFichier(JSON.stringify(abime)), /abîmé/);
  void kQ;
});

test('annuler / rétablir couvrent les cas de charges', () => {
  const { e } = solive();
  const h = D.creerHistorique(e);
  h.modifier(q => D.afficherChargement(q, 'ELU'));
  h.modifier(q => D.ajouterCasDeCharges(q, 'G'));
  assert.equal(h.courant().chargement.cas.length, 3);
  assert.equal(h.annuler().chargement.cas.length, 2);
  assert.equal(h.annuler().chargement.affiche, e.chargement.affiche);
  assert.equal(h.retablir().chargement.affiche, 'ELU');
});

test('export RDM 7 : la combinaison affichée est écrite', () => {
  const { e } = solive();
  D.afficherChargement(e, 'ELU');
  const t = D.ecrireFle(D.etudeAffichee(e), 'solive.fle', '01/01/2027');
  const l = t.split('\r\n').filter(x => /^trapeze/.test(x));
  assert.equal(l.length, 1);
  const p = l[0].trim().split(/\s+/).slice(3).map(Number);
  proche(p[0], -1836); proche(p[1], -1836);
  // poids propre pondéré : RDM 7 n'a qu'un g, multiplié par le coefficient
  D.choisirCasActif(e, e.chargement.cas[0].id); D.poserPoidsPropre(e); D.afficherChargement(e, 'ELU');
  const g = D.ecrireFle(D.etudeAffichee(e), 'solive.fle', '01/01/2027').split('\r\n');
  assert.equal(g[g.indexOf('$gpesanteur') + 1], (10 * 1.35).toFixed(3));
});

// ---------------------------------------------------------------------
// Flèche finale du bois (fluage) et comparaison de sections (menu Outils).
// Source : NF EN 1995-1-1, 2.2.3, expressions (2.2) à (2.5) :
//   wfin = winst,G (1 + kdef) + winst,Q (1 + ψ2 kdef) ; kdef = 0,6 (bois massif,
//   classe de service 1, tableau 3.2) ; ψ2 = 0,3 (NF EN 1990, tableau A1.1, cat. A).
// Flèches instantanées : 5pL⁴/(384EI) (formule classique, voir en tête).
// ---------------------------------------------------------------------
test('flèche finale du bois : wG(1 + kdef) + wQ(1 + ψ2·kdef), au même endroit', () => {
  assert.equal(M.MATERIAUX.C24.kdef, 0.6); assert.equal(M.MATERIAUX.GL24h.kdef, 0.6);
  assert.equal(M.flecheFinaleBois(10, 4, 0.6), 12.4);
  const { e } = solive(), w = D.flecheFinale(e), wG = fleche(G), wQ = fleche(Q);
  assert.ok(w.disponible, w.raison);
  proche(w.wfin, wG * 1.6 + wQ * (1 + 0.3 * 0.6));   // 18,0 mm pour la 75 × 175
  proche(w.fInst, wG + wQ); proche(w.fQp, wG + 0.3 * wQ); proche(w.x, L / 2);
  assert.equal(w.rapport, Math.floor(L / w.wfin));
  assert.equal(e.chargement.affiche, e.chargement.cas[1].id, 'l’étude n’est pas modifiée');
  // acier : pas de kdef dans la norme bois, rien n'est inventé
  const a = solive().e; a.materiau = D.materiauBibliotheque('S235');
  assert.equal(D.flecheFinale(a).disponible, false);
  const s = D.etudeVide(); assert.equal(D.flecheFinale(s).disponible, false);
});

test('comparer des sections : flèche ELS, contrainte ELU, flèche finale, masse', () => {
  const { e } = solive();
  const r = D.essaiSection(e, { type: 'rect', b: 75, h: 200 }), I2 = 0.075 * 0.2 ** 3 / 12, W2 = 0.075 * 0.2 ** 2 / 6;
  assert.equal(r.etat, 'ok', r.message);
  proche(r.Iz, I2); proche(r.masse, 0.075 * 0.2 * 420 * L);
  proche(r.fleche, 5 * 1260 * L ** 4 / (384 * E * I2));          // 9,28 mm
  proche(r.sigma, 1836 * L ** 2 / 8 / W2);                        // 8,10 MPa
  proche(r.wfin, 5 * L ** 4 / (384 * E * I2) * (360 * 1.6 + 900 * 1.18)); // 12,1 mm
  assert.equal(e.section.h, 175, 'l’étude garde sa section');
  // sans cas de charges : le chargement unique
  const u = D.etudeVide(); D.creerNoeuds(u, [0, L]); u.materiau = D.materiauBibliotheque('C24'); u.section = { type: 'rect', b: 75, h: 175 };
  u.noeuds.forEach(n => D.poserLiaison(u, n.id, 'appui')); D.poserRepartie(u, 'uniforme', u.noeuds[0].id, u.noeuds[1].id, -1260);
  const v = D.essaiSection(u, { type: 'rect', b: 75, h: 175 });
  proche(v.fleche, fleche(-1260)); proche(v.sigma, sigma(-1260)); assert.equal(v.wfin, null);
});
