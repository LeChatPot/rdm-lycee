/* =====================================================================
   Étude : nœuds, matériau, section droite, liaisons, charges.
   Chaque opération modifie l'étude reçue ou lève une erreur en français
   (l'appelant travaille sur une copie : voir historique.js).
   Module sans accès au DOM. Unités SI.
   ===================================================================== */
import M from '../moteur/index.js';
import { UNITES_DEFAUT, fr, frCourt } from './nombres.js';

export const FORMAT = 'rdm-lycee-flexion';

/** Vocabulaire de RDM 7 – Flexion. groupe : ce que la liaison bloque (v, theta). */
export const LIAISONS = {
  encastrement: { nom: 'Encastrement', groupe: 'vt' },
  appui: { nom: 'Appui simple', groupe: 'v' },
  pente_nulle: { nom: 'Pente nulle', groupe: 't' },
  deplacement: { nom: 'Déplacement imposé', groupe: 'v', grandeur: 'Déplacement v', unite: 'mm', k: 1e-3, regles: {} },
  rotation: { nom: 'Pente imposée', groupe: 't', grandeur: 'Pente θ', unite: '°', k: Math.PI / 180, regles: {} },
  ressort_v: { nom: 'Appui élastique (translation)', groupe: 'v', grandeur: 'Raideur k', unite: 'kN/m', k: 1000, regles: { positif: true } },
  ressort_r: { nom: 'Appui élastique (rotation)', groupe: 't', grandeur: 'Raideur k', unite: 'kN·m/rad', k: 1000, regles: { positif: true } },
  rotule: { nom: 'Rotule', groupe: 'r' }
};
export const CHARGES = {
  force: { nom: 'Force nodale' },
  uniforme: { nom: 'Charge uniformément répartie' },
  lineaire: { nom: 'Charge linéaire' },
  poids_propre: { nom: 'Poids propre' }
};

export function materiauBibliotheque(code) {
  var m = M.MATERIAUX[code];
  if (!m) throw new Error('Matériau inconnu : ' + code);
  return { code: code, nom: m.nom, E: m.E, rho: m.rho, sigmaE: m.fk, source: m.source, indicatif: !!m.indicatif, resistance: m.nomResistance };
}

export function etudeVide() {
  return {
    format: FORMAT, version: 2, titre: '', noeuds: [], materiau: materiauBibliotheque('S235'),
    section: null, troncons: {}, liaisons: [], charges: [], g: 10, unites: Object.assign({}, UNITES_DEFAUT), compteur: 0,
    orientation: 0 // inclinaison de la section (°) : angle de son axe y avec la verticale
  };
}
function nouvelId(e, prefixe) { e.compteur += 1; return prefixe + e.compteur; }

/* ---------------- nœuds ---------------- */
export function longueur(e) { return e.noeuds.length > 1 ? e.noeuds[e.noeuds.length - 1].x - e.noeuds[0].x : 0; }
export function numero(e, id) { return e.noeuds.findIndex(function (n) { return n.id === id; }) + 1; }
export function noeud(e, id) {
  var n = e.noeuds.find(function (q) { return q.id === id; });
  if (!n) throw new Error('Nœud introuvable.');
  return n;
}
function m3(x) { return fr(x) + ' m'; }
function verifierAbscisses(xs) {
  if (xs.length < 2) throw new Error('Il faut au moins 2 nœuds.');
  var t = xs.slice().sort(function (a, b) { return a - b; });
  var L = t[t.length - 1] - t[0];
  if (!(L > 0)) throw new Error('Les nœuds ont la même abscisse : la poutre a une longueur nulle.');
  for (var i = 1; i < t.length; i++) {
    if (t[i] === t[i - 1]) throw new Error('Deux nœuds ont la même abscisse (' + m3(t[i]) + ').');
    // deux nœuds trop proches rendent la résolution numérique peu fiable
    if (t[i] - t[i - 1] < L / 1000) throw new Error('Deux nœuds sont trop proches (' + m3(t[i - 1]) + ' et ' + m3(t[i]) + ') : laisse au moins ' + m3(+(L / 1000).toPrecision(2)) + ' entre eux.');
  }
}
export function creerNoeuds(e, xs) {
  verifierAbscisses(xs);
  for (var i = 1; i < xs.length; i++) if (xs[i] < xs[i - 1]) throw new Error('Les abscisses doivent être croissantes : le nœud ' + (i + 1) + ' est avant le nœud ' + i + '.');
  e.noeuds = xs.map(function (x) { return { id: nouvelId(e, 'n'), x: x }; });
  e.liaisons = []; e.charges = []; e.troncons = {}; delete e.chargement;
}
export function ajouterNoeud(e, x) {
  if (!e.noeuds.length) throw new Error('Commence par Nouvelle étude.');
  verifierAbscisses(e.noeuds.map(function (n) { return n.x; }).concat([x]));
  var n = { id: nouvelId(e, 'n'), x: x };
  e.noeuds.push(n);
  e.noeuds.sort(function (a, b) { return a.x - b.x; });
  // le nouveau nœud coupe un élément : les deux moitiés gardent la même section
  var k = e.noeuds.indexOf(n), t = e.troncons || {};
  if (k > 0 && t[e.noeuds[k - 1].id]) t[n.id] = t[e.noeuds[k - 1].id];
  retirerRotulesExtremes(e);
  return n;
}
export function deplacerNoeud(e, id, x) {
  var i = numero(e, id) - 1, n = noeud(e, id);
  if (i > 0 && x <= e.noeuds[i - 1].x) throw new Error('Le nœud ' + (i + 1) + ' doit rester après le nœud ' + i + ' (' + m3(e.noeuds[i - 1].x) + ').');
  if (i < e.noeuds.length - 1 && x >= e.noeuds[i + 1].x) throw new Error('Le nœud ' + (i + 1) + ' doit rester avant le nœud ' + (i + 2) + ' (' + m3(e.noeuds[i + 1].x) + ').');
  verifierAbscisses(e.noeuds.map(function (q) { return q.id === id ? x : q.x; }));
  n.x = x;
}
/** Remplace toutes les abscisses (même nombre de nœuds, même ordre) ; liaisons et charges suivent leurs nœuds. */
export function modifierAbscisses(e, xs) {
  if (xs.length !== e.noeuds.length) throw new Error('Le nombre d\'abscisses ne correspond pas au nombre de nœuds.');
  for (var i = 1; i < xs.length; i++) if (xs[i] < xs[i - 1]) throw new Error('Les abscisses doivent être croissantes : le nœud ' + (i + 1) + ' est avant le nœud ' + i + '.');
  verifierAbscisses(xs);
  e.noeuds.forEach(function (n, k) { n.x = xs[k]; });
}
/** Supprime un nœud et ce qui y est attaché. Retourne le nombre d'éléments retirés avec lui. */
export function supprimerNoeud(e, id) {
  if (e.noeuds.length <= 2) throw new Error('Il faut garder au moins 2 nœuds.');
  var avant = e.liaisons.length + e.charges.length;
  e.noeuds = e.noeuds.filter(function (n) { return n.id !== id; });
  if (e.troncons) { delete e.troncons[id]; delete e.troncons[e.noeuds[e.noeuds.length - 1].id]; }
  e.liaisons = e.liaisons.filter(function (l) { return l.noeud !== id; });
  e.charges = e.charges.filter(function (c) { return c.noeud !== id && c.origine !== id && c.extremite !== id; });
  retirerRotulesExtremes(e);
  return avant - e.liaisons.length - e.charges.length;
}
function estExtreme(e, id) { var k = numero(e, id); return k === 1 || k === e.noeuds.length; }
function retirerRotulesExtremes(e) {
  e.liaisons = e.liaisons.filter(function (l) { return l.type !== 'rotule' || !estExtreme(e, l.noeud); });
}

/* ---------------- sections ---------------- */
/** Section de l'élément i (du nœud i au nœud i + 1). */
/** Section au point x ; a : 0 juste à gauche, 1 juste à droite (aux nœuds). */
export function sectionAuPoint(e, x, a) {
  var k = [];
  for (var i = 0; i + 1 < e.noeuds.length; i++) if (x >= e.noeuds[i].x - 1e-9 && x <= e.noeuds[i + 1].x + 1e-9) k.push(i);
  return k.length ? sectionElement(e, a ? k[k.length - 1] : k[0]) : null;
}
export function sectionElement(e, i) { return (e.troncons && e.troncons[e.noeuds[i].id]) || e.section; }
/** Donne une section à toute la poutre, ou du nœud a au nœud b (comme dans RDM 7 : la première va à toute la poutre). */
export function poserSection(e, section, idA, idB) {
  var i = idA ? numero(e, idA) - 1 : 0, j = idB ? numero(e, idB) - 1 : e.noeuds.length - 1;
  if (i > j) { var t = i; i = j; j = t; }
  if (i < 0 || i === j) throw new Error('Choisis deux nœuds différents pour le tronçon.');
  if (!e.troncons) e.troncons = {};
  if (!e.section || (i === 0 && j === e.noeuds.length - 1)) { e.section = section; e.troncons = {}; return; }
  for (var k = i; k < j; k++) {
    if (JSON.stringify(section) === JSON.stringify(e.section)) delete e.troncons[e.noeuds[k].id];
    else e.troncons[e.noeuds[k].id] = section;
  }
}
/** Parties de poutre de même section : [{ a, b (numéros de nœuds), section }]. */
export function partiesSection(e) {
  var p = [];
  if (!e.section) return p;
  for (var i = 0; i < e.noeuds.length - 1; i++) {
    var s = sectionElement(e, i), d = p[p.length - 1];
    if (d && JSON.stringify(d.section) === JSON.stringify(s)) d.b = i + 2; else p.push({ a: i + 1, b: i + 2, section: s });
  }
  return p;
}

/* ---------------- liaisons ---------------- */
/** Pose une liaison ; celle qui bloquait déjà la même chose au nœud est remplacée. */
export function poserLiaison(e, idNoeud, type, valeur) {
  var def = LIAISONS[type];
  if (!def) throw new Error('Liaison inconnue : ' + type);
  noeud(e, idNoeud);
  if (def.grandeur && !isFinite(valeur)) throw new Error('Il manque une valeur : ' + def.grandeur + '.');
  if (type === 'rotule') {
    if (estExtreme(e, idNoeud)) throw new Error('Une rotule se place sur un nœud intérieur, pas au bout de la poutre.');
    var bloque = e.liaisons.find(function (l) { return l.noeud === idNoeud && /t/.test(LIAISONS[l.type].groupe); });
    if (bloque) throw new Error('Ce nœud a déjà une liaison qui agit sur la rotation (' + LIAISONS[bloque.type].nom.toLowerCase() + ') : supprime-la avant de poser une rotule.');
  }
  if (/t/.test(def.groupe) && e.liaisons.some(function (l) { return l.noeud === idNoeud && l.type === 'rotule'; }))
    throw new Error('Ce nœud porte une rotule : supprime-la avant de poser « ' + def.nom.toLowerCase() + ' ».');
  e.liaisons = e.liaisons.filter(function (l) {
    if (l.noeud !== idNoeud) return true;
    var g = LIAISONS[l.type].groupe;
    for (var k = 0; k < g.length; k++) if (def.groupe.indexOf(g[k]) >= 0) return false;
    return true;
  });
  var l = { id: nouvelId(e, 'l'), type: type, noeud: idNoeud };
  if (def.grandeur) l.valeur = valeur;
  e.liaisons.push(l);
  return l;
}
export function supprimerLiaison(e, id) { e.liaisons = e.liaisons.filter(function (l) { return l.id !== id; }); }
/** Degré d'hyperstaticité de la poutre (flexion plane, efforts horizontaux ignorés).
 *  RDM classique : h = nombre d'inconnues de liaison − nombre d'équations de la statique.
 *  Inconnues : 1 par effort bloqué (v ou θ) ; équations : 2 (forces verticales, moments) + 1 par rotule.
 *  degre < 0 : mécanisme ; 0 : isostatique ; > 0 : hyperstatique. */
export function degreHyperstatique(e) {
  var inconnues = 0, rotules = 0;
  e.liaisons.forEach(function (l) {
    var g = LIAISONS[l.type].groupe;
    if (g === 'r') rotules += 1; else inconnues += g.length;
  });
  var equations = 2 + rotules;
  return { inconnues: inconnues, equations: equations, degre: inconnues - equations };
}
/** Texte court pour la barre d'état. */
export function texteHyperstatique(h) {
  var d = h.inconnues + ' inconnue' + (h.inconnues > 1 ? 's' : '') + ', ' + h.equations + ' équations';
  if (h.degre < 0) return 'mécanisme (' + d + ')';
  if (h.degre === 0) return 'isostatique (' + d + ')';
  return 'hyperstatique de degré ' + h.degre + ' (' + d + ')';
}
/** Contrainte admissible fixée par le cahier des charges (Pa) ; null ou vide : on compare à la limite du matériau. */
export function poserContrainteAdmissible(e, s) {
  if (s === null || s === undefined || s === '') { delete e.sigmaAdm; return; }
  if (!(isFinite(s) && s > 0)) throw new Error('La contrainte admissible doit être un nombre positif.');
  e.sigmaAdm = +s;
}
/** Flèche admissible du cahier des charges, en L/n (ex. 300 pour L/300) ; null ou vide : pas de critère. */
export function poserFlecheAdmissible(e, n) {
  if (n === null || n === undefined || n === '') { delete e.flecheAdm; return; }
  if (!(isFinite(n) && n > 0)) throw new Error('La flèche admissible doit être un nombre positif (300 pour L/300).');
  e.flecheAdm = +n;
}
/** Contrainte à laquelle on compare : admissible si elle est fixée, sinon limite du matériau. */
export function contrainteLimite(e) {
  return e.sigmaAdm > 0 ? { valeur: e.sigmaAdm, nom: 'contrainte admissible' } : { valeur: e.materiau.sigmaE, nom: 'limite élastique' };
}

/* ---------------- charges ---------------- */
/** Charge déjà présente au même endroit (elle sera modifiée, jamais doublée en cachette).
 *  Avec des cas de charges : dans le cas k (le cas actif par défaut). */
export function chargeExistante(e, type, a, b, dir, k) {
  if (k === undefined && e.chargement) k = e.chargement.actif;
  return e.charges.find(function (c) {
    if (c.type !== type || c.cas !== k) return false;
    if (type === 'force') return c.noeud === a;
    if (type === 'poids_propre') return true;
    return c.origine === a && c.extremite === b && (c.dir || 'verticale') === (dir || 'verticale');
  });
}
function poser(e, c, idRemplace) {
  var remplacees = e.charges.filter(function (q) { return q.id === idRemplace; });
  e.charges = e.charges.filter(function (q) { return q.id !== idRemplace; });
  // cas de charges : la charge va dans le cas actif (ou reste dans le sien si on la modifie),
  // et ce cas devient le chargement affiché : l'élève voit ce qu'il vient de poser
  if (e.chargement) { c.cas = remplacees.length && remplacees[0].cas ? remplacees[0].cas : e.chargement.actif; e.chargement.actif = c.cas; e.chargement.affiche = c.cas; }
  var meme = chargeExistante(e, c.type, c.noeud || c.origine, c.extremite, c.dir, c.cas);
  if (meme) e.charges = e.charges.filter(function (q) { return q.id !== meme.id; });
  c.id = (remplacees[0] || meme || {}).id || nouvelId(e, 'c');
  e.charges.push(c);
  return c;
}
/** Fz : force horizontale, perpendiculaire au plan du dessin (flexion déviée ; 0 par défaut). */
export function poserForce(e, idNoeud, Fy, Mz, idRemplace, Fz) {
  noeud(e, idNoeud);
  Fz = Fz === undefined ? 0 : Fz;
  if (!isFinite(Fy) || !isFinite(Mz) || !isFinite(Fz)) throw new Error('Il manque une valeur : Fy, Fz ou Mz.');
  if (Fy === 0 && Mz === 0 && Fz === 0) throw new Error('La force et le couple sont nuls : écris au moins une valeur.');
  var c = { type: 'force', noeud: idNoeud, Fy: Fy, Mz: Mz };
  if (Fz) c.Fz = Fz;
  return poser(e, c, idRemplace);
}
/** dir : 'verticale' (défaut), 'horizontale' ou 'section' (selon l'axe y de la section inclinée). */
export function poserRepartie(e, type, idOrigine, idExtremite, p1, p2, idRemplace, dir) {
  if (type !== 'uniforme' && type !== 'lineaire') throw new Error('Charge inconnue : ' + type);
  var a = numero(e, idOrigine), b = numero(e, idExtremite);
  if (!a || !b) throw new Error('Nœud introuvable.');
  if (a === b) throw new Error('L\'origine et l\'extrémité de la charge doivent être deux nœuds différents.');
  if (type === 'uniforme') p2 = p1;
  if (!isFinite(p1) || !isFinite(p2)) throw new Error('Il manque une valeur de charge répartie.');
  if (p1 === 0 && p2 === 0) throw new Error('La charge répartie est nulle : écris une valeur.');
  if (a > b) { var t = idOrigine; idOrigine = idExtremite; idExtremite = t; t = p1; p1 = p2; p2 = t; }
  var c = { type: type, origine: idOrigine, extremite: idExtremite, p1: p1, p2: p2 };
  if (dir && dir !== 'verticale') { if (!DIRECTIONS[dir]) throw new Error('Direction de charge inconnue : ' + dir); c.dir = dir; }
  return poser(e, c, idRemplace);
}
/** Inclinaison de la section (°), comptée de la verticale vers +z, entre −90° et 90°. */
export function poserOrientation(e, deg) {
  if (!isFinite(deg) || deg < -90 || deg > 90) throw new Error('L\'inclinaison de la section doit être comprise entre −90° et 90°.');
  e.orientation = +deg;
}
/** Directions possibles d'une charge répartie. */
export const DIRECTIONS = {
  verticale: { nom: 'verticale', p: 'py' },
  horizontale: { nom: 'horizontale (perpendiculaire au plan du dessin)', p: 'pz' },
  section: { nom: 'selon l\'axe y de la section (perpendiculaire au versant)', p: 'pn' }
};
/** Charge variable uniforme q (N/m, verticale, négative vers le bas) placée travée par travée : l'enveloppe des dispositions est calculée. */
export function poserAlternance(e, q) {
  if (e.chargement) throw new Error('La charge variable travée par travée ne se combine pas avec les cas de charges : retire les cas (menu Outils) pour l’utiliser.');
  if (!isFinite(q) || q === null) throw new Error('Il manque la valeur de la charge variable q.');
  if (q === 0) throw new Error('La charge variable est nulle : écris une valeur.');
  e.alternance = { q: +q };
}
export function retirerAlternance(e) { delete e.alternance; }
export function poserPoidsPropre(e) { return poser(e, { type: 'poids_propre' }); }
export function supprimerCharge(e, id) { if (id === 'alternance') { retirerAlternance(e); return; } e.charges = e.charges.filter(function (c) { return c.id !== id; }); }

/* ---------------- cas de charges et combinaisons (menu Outils) ----------------
   e.chargement (absent : un seul chargement, comme dans RDM 7) :
   { cas: [{ id, nom, nature: 'G' | 'Q', categorie }], actif, affiche, combinaisons: [{ id, type, nom, coefs }] }
   Chaque charge porte le cas qui la contient (c.cas). Les combinaisons de la norme
   (NF EN 1990) sont recalculées dès que les cas changent. */
export const NATURES = { G: 'Charges permanentes', Q: 'Charges d’exploitation' };
function casDeCharges(e, id) {
  var k = e.chargement && e.chargement.cas.find(function (c) { return c.id === id; });
  if (!k) throw new Error('Cas de charges introuvable.');
  return k;
}
/** Sigle du cas dans les combinaisons : G, Q, ou G1, G2… s'il y en a plusieurs de même nature. */
export function sigleCas(e, k) {
  var memes = e.chargement.cas.filter(function (c) { return c.nature === k.nature; });
  return k.nature + (memes.length > 1 ? memes.indexOf(k) + 1 : '');
}
function majCombinaisons(e) {
  var ch = e.chargement;
  ch.combinaisons = M.combinaisonsNorme(ch.cas.map(function (k) { return { id: k.id, nature: k.nature, categorie: k.categorie, sigle: sigleCas(e, k) }; }));
  if (!ch.cas.concat(ch.combinaisons).some(function (c) { return c.id === ch.affiche; })) ch.affiche = ch.actif;
}
/** Sépare les charges en cas : toutes les charges posées vont dans G ; un cas Q vide est ajouté. */
export function creerCasDeCharges(e, categorie) {
  if (e.chargement) throw new Error('Les cas de charges sont déjà en place.');
  if (e.alternance) throw new Error('Retire d’abord la charge variable travée par travée (palette Charges) : elle ne se combine pas avec les cas de charges.');
  if (!M.CATEGORIES_Q[categorie || 'A']) throw new Error('Catégorie de charge variable inconnue.');
  var g = { id: nouvelId(e, 'k'), nom: NATURES.G, nature: 'G' }, q = { id: nouvelId(e, 'k'), nom: NATURES.Q, nature: 'Q', categorie: categorie || 'A' };
  e.chargement = { cas: [g, q], actif: g.id, affiche: g.id, combinaisons: [] };
  e.charges.forEach(function (c) { c.cas = g.id; });
  majCombinaisons(e);
  return e.chargement;
}
/** Revient à un seul chargement : toutes les charges, additionnées sans coefficient. */
export function retirerCasDeCharges(e) {
  if (!e.chargement) return;
  var groupes = e.chargement.cas.map(function (k) { return { coef: 1, charges: e.charges.filter(function (c) { return c.cas === k.id; }) }; });
  e.charges = M.combinerCharges(groupes).map(function (c) { if (c.type === 'poids_propre') delete c.coef; return c; });
  delete e.chargement;
}
export function ajouterCasDeCharges(e, nature, categorie) {
  if (!e.chargement) creerCasDeCharges(e);
  if (!NATURES[nature]) throw new Error('Nature de cas inconnue : ' + nature + '.');
  if (nature === 'Q' && !M.CATEGORIES_Q[categorie || 'A']) throw new Error('Catégorie de charge variable inconnue.');
  var n = e.chargement.cas.filter(function (c) { return c.nature === nature; }).length;
  var k = { id: nouvelId(e, 'k'), nom: NATURES[nature] + ' ' + (n + 1), nature: nature };
  if (nature === 'Q') k.categorie = categorie || 'A';
  e.chargement.cas.push(k);
  e.chargement.actif = k.id; e.chargement.affiche = k.id;
  majCombinaisons(e);
  return k;
}
/** Supprime un cas et ses charges. Retourne le nombre de charges retirées. */
export function supprimerCasDeCharges(e, id) {
  var k = casDeCharges(e, id), ch = e.chargement;
  if (ch.cas.length < 2) throw new Error('Il faut garder au moins un cas de charges.');
  var n = e.charges.filter(function (c) { return c.cas === id; }).length;
  e.charges = e.charges.filter(function (c) { return c.cas !== id; });
  ch.cas = ch.cas.filter(function (c) { return c !== k; });
  if (ch.actif === id) ch.actif = ch.cas[0].id;
  majCombinaisons(e);
  return n;
}
/** Change le nom, la nature ou la catégorie d'un cas. */
export function modifierCasDeCharges(e, id, v) {
  var k = casDeCharges(e, id);
  if (v.nom !== undefined) { var nom = String(v.nom).trim(); if (!nom) throw new Error('Donne un nom au cas de charges.'); k.nom = nom; }
  if (v.nature !== undefined) { if (!NATURES[v.nature]) throw new Error('Nature de cas inconnue.'); k.nature = v.nature; }
  if (k.nature === 'Q') { var cat = v.categorie || k.categorie || 'A'; if (!M.CATEGORIES_Q[cat]) throw new Error('Catégorie de charge variable inconnue.'); k.categorie = cat; } else delete k.categorie;
  majCombinaisons(e);
}
/** Le cas où vont les prochaines charges ; il devient aussi le chargement affiché. */
export function choisirCasActif(e, id) { casDeCharges(e, id); e.chargement.actif = id; e.chargement.affiche = id; }
/** Cas ou combinaison à afficher et à calculer. */
export function afficherChargement(e, id) {
  var ch = e.chargement;
  if (!ch) throw new Error('Il n’y a pas de cas de charges.');
  if (!ch.cas.concat(ch.combinaisons).some(function (c) { return c.id === id; })) throw new Error('Cas de charges introuvable.');
  ch.affiche = id;
  if (ch.cas.some(function (c) { return c.id === id; })) ch.actif = id;
}
/** Combinaison affichée, ou null (un cas, ou pas de cas). */
export function combinaisonAffichee(e) {
  return e.chargement ? e.chargement.combinaisons.find(function (c) { return c.id === e.chargement.affiche; }) || null : null;
}
/** Nom de ce qui est affiché : « Charges permanentes (G) » ou « ELU : 1,35 G + 1,5 Q ». */
export function nomChargement(e, id) {
  if (!e.chargement) return '';
  id = id || e.chargement.affiche;
  var k = e.chargement.cas.find(function (c) { return c.id === id; });
  if (k) return 'cas ' + sigleCas(e, k) + ' : ' + k.nom;
  var m = e.chargement.combinaisons.find(function (c) { return c.id === id; });
  return m ? m.nom : '';
}
/** Charges d'un cas (du cas actif par défaut). */
export function chargesDuCas(e, id) {
  if (!e.chargement) return e.charges;
  id = id || e.chargement.actif;
  return e.charges.filter(function (c) { return c.cas === id; });
}
/** Étude telle qu'elle est affichée et calculée : les charges du cas affiché,
 *  ou celles de la combinaison affichée (cas multipliés par leur coefficient et additionnés).
 *  Sans cas de charges, l'étude elle-même. L'étude reçue n'est pas modifiée. */
export function etudeAffichee(e) {
  if (!e.chargement || e.estAffichee) return e;
  var m = combinaisonAffichee(e), v = Object.assign({}, e, { estAffichee: true });
  if (!m) v.charges = chargesDuCas(e, e.chargement.affiche);
  else v.charges = M.combinerCharges(Object.keys(m.coefs).map(function (k) { return { coef: m.coefs[k], charges: chargesDuCas(e, k) }; }))
    .map(function (c) { c.id = 'combinaison-' + c.id; return c; });
  return v;
}

/* ---------------- libellés ---------------- */
export function decrireLiaison(e, l) {
  var d = LIAISONS[l.type];
  return d.nom + ' au nœud ' + numero(e, l.noeud) + (d.grandeur ? ' (' + frCourt(l.valeur / d.k, 5) + ' ' + d.unite + ')' : '');
}
export function decrireCharge(e, c, aff) {
  var t = CHARGES[c.type].nom;
  if (c.type === 'force') {
    return t + ' au nœud ' + numero(e, c.noeud) + ' : ' + [c.Fy ? 'Fy = ' + aff.force.donnee(c.Fy) : '', c.Fz ? 'Fz = ' + aff.force.donnee(c.Fz) : '', c.Mz ? 'Mz = ' + aff.moment.donnee(c.Mz) : ''].filter(Boolean).join(' ; ');
  }
  if (c.type === 'poids_propre') return t + (c.coef !== undefined && c.coef !== 1 ? ' × ' + fr(c.coef) : '') + ' (g = ' + fr(e.g) + ' m/s²)';
  var ou = ' du nœud ' + numero(e, c.origine) + ' au nœud ' + numero(e, c.extremite) + ' : ';
  var d = DIRECTIONS[c.dir || 'verticale'], p = d.p;
  return t + (c.dir ? ' ' + d.nom : '') + ou + (c.type === 'uniforme' ? p + ' = ' + aff.repartie.donnee(c.p1) : p + ' de ' + aff.repartie.donnee(c.p1) + ' à ' + aff.repartie.donnee(c.p2));
}

/* ---------------- fichier ---------------- */
export function versFichier(e) { return JSON.stringify(e, null, 2); }
/** Relit un fichier d'étude ; toute incohérence donne un message clair. */
export function depuisFichier(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT) throw new Error('Ce fichier n\'est pas une étude de RDM Lycée – Flexion (version 2).');
  var e = etudeVide();
  try {
    e.titre = String(o.titre || '');
    e.g = isFinite(o.g) && o.g > 0 ? +o.g : 10;
    if (o.orientation) poserOrientation(e, +o.orientation);
    ['longueur', 'force', 'pente'].forEach(function (k) { if (o.unites && typeof o.unites[k] === 'string') e.unites[k] = o.unites[k]; });
    var ids = {};
    creerNoeuds(e, o.noeuds.map(function (n) { return +n.x; }));
    o.noeuds.forEach(function (n, i) { ids[n.id] = e.noeuds[i].id; });
    var m = o.materiau;
    if (!(m.E > 0) || !(m.rho >= 0) || !(m.sigmaE > 0)) throw new Error('matériau incorrect');
    e.materiau = M.MATERIAUX[m.code] ? materiauBibliotheque(m.code)
      : { code: '', nom: String(m.nom || 'Matériau'), E: +m.E, rho: +m.rho, sigmaE: +m.sigmaE };
    if (o.section) { M.section(o.section); e.section = o.section; }
    Object.keys(o.troncons || {}).forEach(function (k) { if (!ids[k]) throw new Error('tronçon inconnu'); M.section(o.troncons[k]); e.troncons[ids[k]] = o.troncons[k]; });
    (o.liaisons || []).forEach(function (l) { poserLiaison(e, ids[l.noeud], l.type, +l.valeur); });
    // cas de charges (fichiers récents) ; un ancien fichier n'en a pas : un seul chargement
    var idk = {}, ch = o.chargement;
    if (ch) {
      if (!Array.isArray(ch.cas) || !ch.cas.length) throw new Error('cas de charges incorrects');
      e.chargement = { cas: [], actif: '', affiche: '', combinaisons: [] };
      ch.cas.forEach(function (k) {
        if (!NATURES[k.nature]) throw new Error('nature de cas inconnue');
        if (k.nature === 'Q' && !M.CATEGORIES_Q[k.categorie]) throw new Error('catégorie de charge variable inconnue');
        var q = { id: nouvelId(e, 'k'), nom: String(k.nom || NATURES[k.nature]), nature: k.nature };
        if (k.nature === 'Q') q.categorie = k.categorie;
        idk[k.id] = q.id; e.chargement.cas.push(q);
      });
      e.chargement.actif = e.chargement.cas[0].id;
      majCombinaisons(e);
    }
    (o.charges || []).forEach(function (c) {
      if (ch) { if (!idk[c.cas]) throw new Error('charge hors des cas de charges'); e.chargement.actif = idk[c.cas]; }
      if (c.type === 'force') poserForce(e, ids[c.noeud], +c.Fy, +c.Mz, undefined, c.Fz ? +c.Fz : 0);
      else if (c.type === 'poids_propre') poserPoidsPropre(e);
      else poserRepartie(e, c.type, ids[c.origine], ids[c.extremite], +c.p1, +c.p2, undefined, c.dir);
    });
    if (ch) {
      var r = e.chargement;
      r.actif = idk[ch.actif] || r.cas[0].id;
      r.affiche = idk[ch.affiche] || (r.combinaisons.some(function (m) { return m.id === ch.affiche; }) ? ch.affiche : r.actif);
    }
    if (o.alternance) poserAlternance(e, +o.alternance.q);
    if (o.sigmaAdm) poserContrainteAdmissible(e, +o.sigmaAdm);
    if (o.flecheAdm) poserFlecheAdmissible(e, +o.flecheAdm);
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  return e;
}
