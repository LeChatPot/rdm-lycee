/* =====================================================================
   Ossatures planes – étude : nœuds, poutres, rotules, matériaux, sections,
   liaisons, cas de charges et combinaisons. Chaque opération modifie
   l'étude reçue ou lève une erreur en français (voir historique.js).
   Vocabulaire de RDM 7 – Ossatures. Module sans DOM. Unités SI.
   ===================================================================== */
import { MATERIAUX } from '../moteur/materiaux.js';
import { section } from '../moteur/sections.js';
import { UNITES_DEFAUT, fr } from '../modele/nombres.js';

export const FORMAT_OSSATURE = 'rdm-lycee-ossature';
const RAD = Math.PI / 180;

/** bloque : mouvements concernés (u horizontal, v vertical, t rotation) ; code : lettre de l'étiquette. */
export const LIAISONS_OSSATURE = {
  encastrement: { nom: 'Encastrement', bloque: 'uvt', code: 'E' },
  articulation: { nom: 'Articulation', bloque: 'uv', code: 'R' },
  appui: { nom: 'Appui simple (glisse à l\'horizontale)', bloque: 'v', code: 'A' },
  appui_u: { nom: 'Appui simple (glisse à la verticale)', bloque: 'u', code: 'B' },
  appui_incline: { nom: 'Appui simple incliné', bloque: 'uv', code: 'I', grandeur: 'Angle du plan d\'appui avec l\'horizontale', unite: '°', k: RAD, regles: {} },
  pente_nulle: { nom: 'Rotation bloquée', bloque: 't', code: 'P' },
  dep_u: { nom: 'Déplacement horizontal imposé', bloque: 'u', code: 'D', grandeur: 'Déplacement u', unite: 'mm', k: 1e-3, regles: {} },
  dep_v: { nom: 'Déplacement vertical imposé', bloque: 'v', code: 'D', grandeur: 'Déplacement v', unite: 'mm', k: 1e-3, regles: {} },
  rotation: { nom: 'Rotation imposée', bloque: 't', code: 'O', grandeur: 'Rotation θ', unite: '°', k: RAD, regles: {} },
  ressort_u: { nom: 'Appui élastique horizontal', bloque: 'u', code: 'K', grandeur: 'Raideur k', unite: 'kN/m', k: 1000, regles: { positif: true } },
  ressort_v: { nom: 'Appui élastique vertical', bloque: 'v', code: 'K', grandeur: 'Raideur k', unite: 'kN/m', k: 1000, regles: { positif: true } },
  ressort_r: { nom: 'Appui élastique en rotation', bloque: 't', code: 'C', grandeur: 'Raideur k', unite: 'kN·m/rad', k: 1000, regles: { positif: true } }
};
export const CHARGES_OSSATURE = {
  force: 'Force sur un nœud', travee: 'Force sur une poutre', repartie: 'Charge répartie sur une poutre', poids: 'Poids propre', temperature: 'Variation de température'
};
/** Directions d'une charge répartie (positive vers le haut, vers la droite, ou suivant Y local). */
export const DIRECTIONS = {
  y: { nom: 'Verticale, par mètre de poutre', court: 'verticale' },
  proj: { nom: 'Verticale, par mètre horizontal (neige)', court: 'verticale, par mètre horizontal' },
  x: { nom: 'Horizontale (vent)', court: 'horizontale' },
  perp: { nom: 'Perpendiculaire à la poutre', court: 'perpendiculaire à la poutre' }
};
/** Dilatation thermique (1/K) : acier NF EN 1993-1-1 § 3.2.6 ; béton NF EN 1992-1-1 § 3.1.3(5) ;
 *  aluminium NF EN 1999-1-1 § 3.2.5. Pas de valeur normative retenue pour le bois et les panneaux. */
const DILATATIONS = { S235: 12e-6, S275: 12e-6, S355: 12e-6, C25: 10e-6, ALU: 23e-6 };

export function materiauOssature(code) {
  var m = MATERIAUX[code];
  if (!m) throw new Error('Matériau inconnu : ' + code);
  return { code: code, nom: m.nom, E: m.E, rho: m.rho, sigmaE: m.fk, source: m.source, indicatif: !!m.indicatif, resistance: m.nomResistance, alpha: DILATATIONS[code] === undefined ? null : DILATATIONS[code] };
}
export function ossatureVide() {
  return {
    format: FORMAT_OSSATURE, version: 1, titre: '', noeuds: [], poutres: [], liaisons: [],
    masses: [], cas: [{ id: 'k1', nom: 'Cas 1', charges: [] }], casActif: 'k1', combinaisons: [], affiche: 'k1',
    defaut: { section: null, materiau: materiauOssature('S235') }, g: 10, unites: Object.assign({}, UNITES_DEFAUT), reference: null, compteur: 0
  };
}
function nouvelIdOss(e, p) { e.compteur += 1; return p + e.compteur; }
export function noeudOss(e, id) { var n = e.noeuds.find(function (q) { return q.id === id; }); if (!n) throw new Error('Nœud introuvable.'); return n; }
export function poutreOss(e, id) { var p = e.poutres.find(function (q) { return q.id === id; }); if (!p) throw new Error('Poutre introuvable.'); return p; }
export function numNoeud(e, id) { return e.noeuds.findIndex(function (n) { return n.id === id; }) + 1; }
export function numPoutre(e, id) { return e.poutres.findIndex(function (p) { return p.id === id; }) + 1; }
export function longueurPoutre(e, p) { var a = noeudOss(e, p.a), b = noeudOss(e, p.b); return Math.hypot(b.x - a.x, b.y - a.y); }
/** Dimension de l'ossature (pour les tolérances). */
export function tailleOssature(e) {
  if (!e.noeuds.length) return 1;
  var xs = e.noeuds.map(function (n) { return n.x; }), ys = e.noeuds.map(function (n) { return n.y; });
  return Math.max(Math.max.apply(null, xs) - Math.min.apply(null, xs), Math.max.apply(null, ys) - Math.min.apply(null, ys)) || 1;
}
export function casOss(e, id) { var c = e.cas.find(function (q) { return q.id === (id || e.casActif); }); if (!c) throw new Error('Cas de charges introuvable.'); return c; }
export function toutesCharges(e) { return e.cas.reduce(function (l, c) { return l.concat(c.charges); }, []); }

/* ---------------- nœuds ---------------- */
function nombreFini(v, nom) { if (typeof v !== 'number' || !isFinite(v)) throw new Error('Il manque une valeur : ' + nom + '.'); }
function verifierPlace(e, x, y, sauf) {
  nombreFini(x, 'x'); nombreFini(y, 'y');
  var d = Math.max(tailleOssature(e), 1e-3) / 1000;
  e.noeuds.forEach(function (n, i) { if (n.id !== sauf && Math.hypot(n.x - x, n.y - y) < d) throw new Error('Il y a déjà un nœud ici (nœud ' + (i + 1) + ').'); });
}
/** Position (0 à 1) d'un point sur une poutre, ou null s'il n'est pas dessus. */
function surPoutre(e, p, x, y) {
  var a = noeudOss(e, p.a), b = noeudOss(e, p.b), dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  var t = ((x - a.x) * dx + (y - a.y) * dy) / L2, ecart = Math.abs((x - a.x) * dy - (y - a.y) * dx) / Math.sqrt(L2);
  return t > 1e-6 && t < 1 - 1e-6 && ecart < 1e-6 * Math.max(1e-3, tailleOssature(e)) ? t : null;
}
/** Ajoute un nœud ; s'il tombe sur une poutre, elle est coupée en deux. */
export function ajouterNoeudOss(e, x, y) {
  verifierPlace(e, x, y);
  var n = { id: nouvelIdOss(e, 'n'), x: x, y: y };
  e.noeuds.push(n);
  e.poutres.slice().forEach(function (p) { if (surPoutre(e, p, x, y) !== null) couperPoutre(e, p, n); });
  return n;
}
/** Nœud sur une poutre, à la distance d de son origine. */
export function noeudSurPoutre(e, idPoutre, d) {
  var p = poutreOss(e, idPoutre), L = longueurPoutre(e, p), a = noeudOss(e, p.a), b = noeudOss(e, p.b);
  if (!(d > 0 && d < L)) throw new Error('La distance doit être entre 0 et ' + fr(+L.toFixed(3)) + ' m.');
  var x = +(a.x + (b.x - a.x) * d / L).toPrecision(12), y = +(a.y + (b.y - a.y) * d / L).toPrecision(12);
  verifierPlace(e, x, y);
  var n = { id: nouvelIdOss(e, 'n'), x: x, y: y };
  e.noeuds.push(n);
  couperPoutre(e, p, n);
  return n;
}
/** Coupe une poutre au nœud n ; section, matériau, rotules et charges suivent. */
function couperPoutre(e, p, n) {
  var L = longueurPoutre(e, p), a = noeudOss(e, p.a), t = Math.hypot(n.x - a.x, n.y - a.y), fin = p.b;
  var q = Object.assign({}, p, { id: nouvelIdOss(e, 'p'), a: n.id, b: fin, rotA: false, rotB: p.rotB });
  p.b = n.id; p.rotB = false;
  e.masses.slice().forEach(function (h) { if (h.poutre === p.id) e.masses.push(Object.assign({}, h, { id: nouvelIdOss(e, 'w'), poutre: q.id })); });
  e.poutres.splice(e.poutres.indexOf(p) + 1, 0, q);
  e.cas.forEach(function (c) {
    c.charges.slice().forEach(function (h) {
      if (h.poutre !== p.id) return;
      if (h.type === 'travee') { if (h.d > t) { h.poutre = q.id; h.d = h.d - t; } return; }
      if (h.type === 'temperature') { c.charges.push(Object.assign({}, h, { id: nouvelIdOss(e, 'c'), poutre: q.id })); return; }
      var x1 = h.x1 === null ? 0 : h.x1, x2 = h.x2 === null ? L : h.x2, at = function (x) { return h.q1 + (h.q2 - h.q1) * (x - x1) / (x2 - x1); };
      var copie = Object.assign({}, h, { id: nouvelIdOss(e, 'c'), poutre: q.id }), garde = x1 < t - 1e-9, suite = x2 > t + 1e-9, m = at(t), q2 = h.q2;
      if (suite) {
        copie.q1 = garde ? m : h.q1; copie.q2 = q2; copie.x1 = garde ? 0 : x1 - t; copie.x2 = x2 - t;
        if (copie.x1 < 1e-9 && copie.x2 > L - t - 1e-9) copie.x1 = copie.x2 = null;
        c.charges.push(copie);
      }
      if (garde) { if (suite) { h.q2 = m; h.x1 = x1; h.x2 = t; } if (h.x1 !== null && h.x1 < 1e-9 && h.x2 > t - 1e-9) h.x1 = h.x2 = null; } else c.charges.splice(c.charges.indexOf(h), 1);
    });
  });
}
export function deplacerNoeudOss(e, id, x, y) {
  var n = noeudOss(e, id);
  verifierPlace(e, x, y, id);
  var liees = e.poutres.filter(function (p) { return p.a === id || p.b === id; }), avant = liees.map(function (p) { return longueurPoutre(e, p); });
  n.x = x; n.y = y;
  liees.forEach(function (p, i) { // les charges gardent leur position relative
    var k = longueurPoutre(e, p) / avant[i];
    toutesCharges(e).forEach(function (c) { if (c.poutre !== p.id) return; if (c.d !== undefined) c.d *= k; if (c.x1 !== undefined && c.x1 !== null) { c.x1 *= k; c.x2 *= k; } });
  });
}
/** Supprime un nœud, ses poutres et ce qui y est attaché. Retourne le nombre d'éléments retirés avec lui. */
export function supprimerNoeudOss(e, id) {
  noeudOss(e, id);
  var n0 = e.poutres.length + e.liaisons.length + toutesCharges(e).length;
  e.poutres.filter(function (p) { return p.a === id || p.b === id; }).forEach(function (p) { supprimerPoutre(e, p.id); });
  e.liaisons = e.liaisons.filter(function (l) { return l.noeud !== id; });
  e.cas.forEach(function (c) { c.charges = c.charges.filter(function (q) { return q.noeud !== id; }); });
  e.masses = e.masses.filter(function (q) { return q.noeud !== id; });
  e.noeuds = e.noeuds.filter(function (n) { return n.id !== id; });
  return n0 - e.poutres.length - e.liaisons.length - toutesCharges(e).length;
}

/* ---------------- poutres ---------------- */
/** Poutre entre deux nœuds ; les nœuds qu'elle traverse la coupent. Retourne les poutres créées. */
export function ajouterPoutre(e, a, b) {
  if (a === b) throw new Error('L\'extrémité doit être un autre nœud que l\'origine.');
  var A = noeudOss(e, a), B = noeudOss(e, b), L2 = (B.x - A.x) * (B.x - A.x) + (B.y - A.y) * (B.y - A.y), bout = { a: a, b: b };
  var sur = e.noeuds.filter(function (n) { return n.id !== a && n.id !== b && surPoutre(e, bout, n.x, n.y) !== null; })
    .map(function (n) { return { id: n.id, t: ((n.x - A.x) * (B.x - A.x) + (n.y - A.y) * (B.y - A.y)) / L2 }; }).sort(function (p, q) { return p.t - q.t; }).map(function (q) { return q.id; });
  var suite = [a].concat(sur, [b]), faites = [];
  for (var i = 0; i + 1 < suite.length; i++) {
    if (e.poutres.some(function (p) { return (p.a === suite[i] && p.b === suite[i + 1]) || (p.b === suite[i] && p.a === suite[i + 1]); })) continue;
    var p = { id: nouvelIdOss(e, 'p'), a: suite[i], b: suite[i + 1], rotA: false, rotB: false, section: e.defaut.section, materiau: Object.assign({}, e.defaut.materiau) };
    e.poutres.push(p); faites.push(p);
  }
  if (!faites.length) throw new Error('Ces deux nœuds sont déjà reliés par une poutre.');
  return faites;
}
export function supprimerPoutre(e, id) {
  poutreOss(e, id);
  e.poutres = e.poutres.filter(function (p) { return p.id !== id; });
  e.cas.forEach(function (c) { c.charges = c.charges.filter(function (q) { return q.poutre !== id; }); });
  e.masses = e.masses.filter(function (q) { return q.poutre !== id; });
}
/** bout : 'a', 'b' ou 'ab' ; met ou retire la rotule. */
export function poserRotule(e, id, bout, oui) {
  var p = poutreOss(e, id);
  if (bout.indexOf('a') >= 0) p.rotA = oui;
  if (bout.indexOf('b') >= 0) p.rotB = oui;
}
/** Toutes les poutres articulées (treillis) ou toutes encastrées entre elles. */
export function toutArticuler(e, oui) { e.poutres.forEach(function (p) { p.rotA = oui; p.rotB = oui; }); }
/** Rotule au nœud : toutes les poutres sauf la première y sont articulées (le nœud garde une rotation). */
export function articulerNoeud(e, id) {
  var l = e.poutres.filter(function (p) { return p.a === id || p.b === id; });
  if (l.length < 2) throw new Error('Une rotule demande au moins deux poutres sur ce nœud.');
  l.forEach(function (p, i) { if (i) { if (p.a === id) p.rotA = true; else p.rotB = true; } });
}
function choisies(e, ids) { return ids ? ids.map(function (i) { return poutreOss(e, i); }) : e.poutres; }
export function poserSectionOss(e, def, ids) {
  section(def);
  choisies(e, ids).forEach(function (p) { p.section = Object.assign({}, def); });
  if (!ids || !e.defaut.section) e.defaut.section = Object.assign({}, def);
}
export function poserMateriauOss(e, m, ids) {
  choisies(e, ids).forEach(function (p) { p.materiau = Object.assign({}, m); });
  if (!ids) e.defaut.materiau = Object.assign({}, m);
}
/** Groupes de poutres de même section (ou de même matériau) : [{ valeur, poutres: [numéros] }]. */
export function groupes(e, champ) {
  var l = [];
  e.poutres.forEach(function (p, i) {
    var t = JSON.stringify(p[champ]), g = l.find(function (q) { return q.cle === t; });
    if (!g) { g = { cle: t, valeur: p[champ], poutres: [] }; l.push(g); }
    g.poutres.push(i + 1);
  });
  return l;
}

/* ---------------- liaisons ---------------- */
/** Pose une liaison ; elle remplace celles qui bloquent le même mouvement du nœud. */
export function poserLiaisonOss(e, idNoeud, type, valeur) {
  var d = LIAISONS_OSSATURE[type];
  if (!d) throw new Error('Liaison inconnue.');
  noeudOss(e, idNoeud);
  if (d.grandeur) { nombreFini(valeur, d.grandeur); if (d.regles.positif && !(valeur > 0)) throw new Error(d.grandeur + ' : la valeur doit être plus grande que 0.'); }
  e.liaisons = e.liaisons.filter(function (l) { return l.noeud !== idNoeud || !LIAISONS_OSSATURE[l.type].bloque.split('').some(function (q) { return d.bloque.indexOf(q) >= 0; }); });
  var l = { id: nouvelIdOss(e, 'l'), noeud: idNoeud, type: type };
  if (d.grandeur) l.valeur = valeur;
  e.liaisons.push(l);
  return l;
}
export function supprimerLiaisonOss(e, id) { e.liaisons = e.liaisons.filter(function (l) { return l.id !== id; }); }

/* ---------------- charges ---------------- */
function remplacer(c, nouvelle, memes) {
  var ancienne = c.charges.find(memes);
  if (ancienne) { nouvelle.id = ancienne.id; c.charges[c.charges.indexOf(ancienne)] = nouvelle; } else c.charges.push(nouvelle);
  return !!ancienne;
}
/** Chaque pose remplace la charge de même genre au même endroit (pas de cumul). Retourne vrai si elle en remplace une. */
export function poserForceOss(e, idNoeud, f) {
  noeudOss(e, idNoeud);
  if (!f.Fx && !f.Fy && !f.Mz) throw new Error('La force est nulle : écris au moins une composante.');
  return remplacer(casOss(e), { id: nouvelIdOss(e, 'c'), type: 'force', noeud: idNoeud, Fx: f.Fx || 0, Fy: f.Fy || 0, Mz: f.Mz || 0 }, function (c) { return c.type === 'force' && c.noeud === idNoeud; });
}
export function poserTravee(e, idPoutre, f, idCharge) {
  var L = longueurPoutre(e, poutreOss(e, idPoutre));
  if (!f.Fx && !f.Fy && !f.Mz) throw new Error('La force est nulle : écris au moins une composante.');
  if (!(f.d >= 0 && f.d <= L * (1 + 1e-9))) throw new Error('La distance doit être entre 0 et ' + fr(+L.toFixed(3)) + ' m (longueur de la poutre).');
  return remplacer(casOss(e), { id: nouvelIdOss(e, 'c'), type: 'travee', poutre: idPoutre, d: f.d, Fx: f.Fx || 0, Fy: f.Fy || 0, Mz: f.Mz || 0, repere: f.repere || 'global' },
    function (c) { return idCharge ? c.id === idCharge : c.type === 'travee' && c.poutre === idPoutre && Math.abs(c.d - f.d) < 1e-9 * L; });
}
export function poserRepartieOss(e, idPoutre, f, idCharge) {
  var L = longueurPoutre(e, poutreOss(e, idPoutre)), q2 = f.q2 === null || f.q2 === undefined ? f.q1 : f.q2, partie = f.x1 !== null && f.x1 !== undefined;
  if (!f.q1 && !q2) throw new Error('La charge est nulle.');
  if (!DIRECTIONS[f.dir]) throw new Error('Choisis la direction de la charge.');
  if (partie && !(f.x1 >= 0 && f.x2 > f.x1 && f.x2 <= L * (1 + 1e-9))) throw new Error('La partie chargée doit être entre 0 et ' + fr(+L.toFixed(3)) + ' m (longueur de la poutre).');
  if (f.dir === 'proj' && Math.abs(noeudOss(e, poutreOss(e, idPoutre).a).x - noeudOss(e, poutreOss(e, idPoutre).b).x) < 1e-9 * L) throw new Error('Cette poutre est verticale : une charge par mètre horizontal n\'a pas d\'effet.');
  var entiere = partie && f.x1 < 1e-9 && f.x2 > L - 1e-9;
  return remplacer(casOss(e), { id: nouvelIdOss(e, 'c'), type: 'repartie', poutre: idPoutre, dir: f.dir, q1: f.q1, q2: q2, x1: partie && !entiere ? f.x1 : null, x2: partie && !entiere ? f.x2 : null },
    function (c) { return idCharge ? c.id === idCharge : c.type === 'repartie' && c.poutre === idPoutre && c.dir === f.dir && (c.x1 === null) === !(partie && !entiere) && (c.x1 === null || c.x1 === f.x1); });
}
export function poserPoids(e) {
  var c = casOss(e);
  if (c.charges.some(function (q) { return q.type === 'poids'; })) throw new Error('Le poids propre est déjà dans ce cas de charges.');
  c.charges.push({ id: nouvelIdOss(e, 'c'), type: 'poids' });
}
/** Température de toute l'ossature (idPoutre null) ou d'une poutre. */
export function poserTemperature(e, idPoutre, dT) {
  nombreFini(dT, 'variation de température');
  if (!dT) throw new Error('La variation de température est nulle.');
  (idPoutre ? [poutreOss(e, idPoutre)] : e.poutres).forEach(function (p) { if (!(p.materiau.alpha > 0)) throw new Error('Le matériau « ' + p.materiau.nom + ' » n\'a pas de coefficient de dilatation α : donne-le dans l\'étape Matériaux.'); });
  return remplacer(casOss(e), { id: nouvelIdOss(e, 'c'), type: 'temperature', poutre: idPoutre || null, dT: dT }, function (c) { return c.type === 'temperature' && (c.poutre || null) === (idPoutre || null); });
}
export function supprimerChargeOss(e, id) { e.cas.forEach(function (c) { c.charges = c.charges.filter(function (q) { return q.id !== id; }); }); }
export function chargeOss(e, id) { return toutesCharges(e).find(function (c) { return c.id === id; }) || null; }

/* ---------------- masses (modes propres) ---------------- */
/** Masse ponctuelle (kg) sur un nœud, ou répartie (kg/m) sur une poutre ; remplace celle qui y est. */
export function poserMasse(e, o) {
  var surNoeud = !!o.noeud;
  if (surNoeud) noeudOss(e, o.noeud); else poutreOss(e, o.poutre);
  if (!(o.valeur > 0)) throw new Error('Masse : la valeur doit être plus grande que 0.');
  var v = surNoeud ? { noeud: o.noeud, valeur: o.valeur } : { poutre: o.poutre, valeur: o.valeur }, d = e.masses.find(function (q) { return surNoeud ? q.noeud === o.noeud : q.poutre === o.poutre; });
  if (d) { d.valeur = o.valeur; return true; }
  v.id = nouvelIdOss(e, 'w'); e.masses.push(v);
  return false;
}
export function supprimerMasse(e, id) { e.masses = e.masses.filter(function (q) { return q.id !== id; }); }
export function masseOss(e, id) { return e.masses.find(function (q) { return q.id === id; }) || null; }

/* ---------------- cas de charges et combinaisons ---------------- */
export function ajouterCas(e, nom) {
  var c = { id: nouvelIdOss(e, 'k'), nom: String(nom || '').trim() || 'Cas ' + (e.cas.length + 1), charges: [] };
  e.cas.push(c); e.casActif = c.id; e.affiche = c.id;
  return c;
}
export function supprimerCas(e, id) {
  if (e.cas.length < 2) throw new Error('Il faut garder au moins un cas de charges.');
  e.cas = e.cas.filter(function (c) { return c.id !== id; });
  e.combinaisons.forEach(function (c) { delete c.coefs[id]; });
  e.combinaisons = e.combinaisons.filter(function (c) { return Object.keys(c.coefs).length; });
  if (e.casActif === id) e.casActif = e.cas[0].id;
  if (!e.cas.concat(e.combinaisons).some(function (c) { return c.id === e.affiche; })) e.affiche = e.casActif;
}
export function activerCas(e, id) { casOss(e, id); e.casActif = id; e.affiche = id; }
export function afficherChargement(e, id) {
  if (!e.cas.concat(e.combinaisons).some(function (c) { return c.id === id; })) throw new Error('Cas de charges introuvable.');
  e.affiche = id;
  if (e.cas.some(function (c) { return c.id === id; })) e.casActif = id;
}
/** coefs : { idCas: coefficient } ; les coefficients nuls sont retirés. */
export function poserCombinaison(e, nom, coefs, id) {
  var v = {};
  Object.keys(coefs).forEach(function (k) { casOss(e, k); nombreFini(coefs[k], 'coefficient'); if (coefs[k]) v[k] = coefs[k]; });
  if (!Object.keys(v).length) throw new Error('Donne au moins un coefficient non nul.');
  var c = id && e.combinaisons.find(function (q) { return q.id === id; });
  if (!c) { c = { id: nouvelIdOss(e, 'm') }; e.combinaisons.push(c); }
  c.nom = String(nom || '').trim() || 'Combinaison ' + e.combinaisons.length; c.coefs = v;
  e.affiche = c.id;
  return c;
}
export function supprimerCombinaison(e, id) { e.combinaisons = e.combinaisons.filter(function (c) { return c.id !== id; }); if (e.affiche === id) e.affiche = e.casActif; }
/** Nom du chargement affiché. */
export function nomChargement(e, id) { var c = e.cas.concat(e.combinaisons).find(function (q) { return q.id === (id || e.affiche); }); return c ? c.nom : ''; }
export function texteCombinaison(e, c) { return Object.keys(c.coefs).map(function (k) { return fr(c.coefs[k]) + ' × ' + casOss(e, k).nom; }).join(' + ').replace(/\+ −/g, '− '); }
/** Charges du chargement affiché, avec leur coefficient : [{ charge, coef }]. */
export function chargesAffichees(e, id) {
  id = id || e.affiche;
  var k = e.combinaisons.find(function (c) { return c.id === id; });
  if (!k) return casOss(e, id).charges.map(function (c) { return { charge: c, coef: 1 }; });
  return Object.keys(k.coefs).reduce(function (l, q) { return l.concat(casOss(e, q).charges.map(function (c) { return { charge: c, coef: k.coefs[q] }; })); }, []);
}

/* ---------------- fichier ---------------- */
export function versFichierOss(e) { return JSON.stringify(e, null, 1); }
/** Relit un fichier en rejouant chaque opération : rien d'incohérent n'entre. */
export function depuisFichierOss(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_OSSATURE || !Array.isArray(o.noeuds) || !Array.isArray(o.poutres)) throw new Error('Ce fichier n\'est pas une étude Ossatures de RDM Lycée.');
  var e = ossatureVide(), idn = {}, idp = {}, idk = {};
  try {
    e.titre = String(o.titre || '');
    if (o.unites) ['longueur', 'force', 'pente'].forEach(function (k) { if (typeof o.unites[k] === 'string') e.unites[k] = o.unites[k]; });
    if (o.g > 0) e.g = +o.g;
    o.noeuds.forEach(function (n) { verifierPlace(e, n.x, n.y); var v = { id: nouvelIdOss(e, 'n'), x: n.x, y: n.y }; e.noeuds.push(v); idn[n.id] = v.id; });
    o.poutres.forEach(function (p) {
      var v = { id: nouvelIdOss(e, 'p'), a: noeudOss(e, idn[p.a]).id, b: noeudOss(e, idn[p.b]).id, rotA: !!p.rotA, rotB: !!p.rotB, section: p.section || null, materiau: materiauLu(p.materiau) };
      if (v.a === v.b) throw new Error('poutre de longueur nulle');
      if (v.section) section(v.section);
      e.poutres.push(v); idp[p.id] = v.id;
    });
    if (o.defaut && o.defaut.section) { section(o.defaut.section); e.defaut.section = o.defaut.section; }
    if (o.defaut && o.defaut.materiau) e.defaut.materiau = materiauLu(o.defaut.materiau);
    (o.liaisons || []).forEach(function (l) { poserLiaisonOss(e, idn[l.noeud], l.type, l.valeur); });
    (o.masses || []).forEach(function (q) { poserMasse(e, q.noeud ? { noeud: idn[q.noeud], valeur: q.valeur } : { poutre: idp[q.poutre], valeur: q.valeur }); });
    e.cas = [];
    o.cas.forEach(function (c) {
      var k = ajouterCas(e, c.nom); idk[c.id] = k.id;
      c.charges.forEach(function (q) {
        if (q.type === 'force') poserForceOss(e, idn[q.noeud], q);
        else if (q.type === 'travee') poserTravee(e, idp[q.poutre], q);
        else if (q.type === 'repartie') poserRepartieOss(e, idp[q.poutre], q);
        else if (q.type === 'poids') poserPoids(e);
        else if (q.type === 'temperature') poserTemperature(e, q.poutre ? idp[q.poutre] : null, q.dT);
        else throw new Error('charge inconnue');
      });
    });
    if (!e.cas.length) ajouterCas(e);
    (o.combinaisons || []).forEach(function (c) { var v = {}; Object.keys(c.coefs).forEach(function (k) { v[idk[k]] = c.coefs[k]; }); idk[c.id] = poserCombinaison(e, c.nom, v).id; });
    e.casActif = idk[o.casActif] && e.cas.some(function (c) { return c.id === idk[o.casActif]; }) ? idk[o.casActif] : e.cas[0].id;
    e.affiche = idk[o.affiche] || e.casActif;
    if (o.reference) garderReferenceOss(e, o.reference);
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
  return e;
}
function materiauLu(m) {
  if (!m || !(m.E > 0) || !(m.rho >= 0) || !(m.sigmaE > 0)) throw new Error('matériau illisible');
  if (m.code && MATERIAUX[m.code]) { var r = materiauOssature(m.code); if (r.E === m.E && r.sigmaE === m.sigmaE && r.rho === m.rho) return Object.assign(r, { alpha: m.alpha > 0 ? m.alpha : r.alpha }); }
  return { code: '', nom: String(m.nom || 'Matériau'), E: +m.E, rho: +m.rho, sigmaE: +m.sigmaE, alpha: m.alpha > 0 ? +m.alpha : null };
}
/** Résultats gardés comme solution A (null pour l'oublier). */
export function garderReferenceOss(e, r) {
  if (!r) { e.reference = null; return; }
  var v = { titre: String(r.titre || 'solution A') };
  ['d', 'N', 'M', 'sigma', 'taux', 'masse'].forEach(function (k) { v[k] = typeof r[k] === 'number' && isFinite(r[k]) ? r[k] : null; });
  e.reference = v;
}
