/* =====================================================================
   Description en texte de l'étude et des résultats : ce qui est dessiné,
   dans l'ordre, en unités lisibles (m, mm, kN, kN·m, MPa). Annonces pour
   le lecteur d'écran et texte pour la lecture à voix haute. Sans DOM.
   ===================================================================== */
import M from '../moteur/index.js';
import { fr, frCourt } from './nombres.js';
import { LIAISONS, CHARGES, longueur, numero, partiesSection, etudeAffichee, nomChargement } from './etude.js';
import { travees } from './alternance.js';

/** Lettre de chaque liaison ; le numéro est celui du nœud (A1 = appui du nœud 1). */
export const LETTRES = { appui: 'A', encastrement: 'E', rotule: 'R', pente_nulle: 'P', deplacement: 'D', rotation: 'O', ressort_v: 'K', ressort_r: 'C' };
export function codeLiaison(e, l) { return LETTRES[l.type] + numero(e, l.noeud); }
export function nomLiaison(e, l) { return codeLiaison(e, l) + ' ' + LIAISONS[l.type].nom.toLowerCase(); }

function enMetres(x) { return fr(+x.toFixed(3)) + ' m'; }
function enMetresCourt(x) { return fr(+x.toFixed(2)) + ' m'; }
/** Abscisse d'un résultat : exacte sur un nœud, au centimètre ailleurs. */
function enX(e, x) { return e.noeuds.some(function (n) { return Math.abs(n.x - x) < 1e-6; }) ? enMetres(x) : enMetresCourt(x); }
function enKN(v) { return frCourt(Math.abs(v) / 1000, 3); }
function versOu(v, dir) {
  if (dir === 'horizontale') return v < 0 ? 'horizontale vers −z (en s\'éloignant de toi)' : 'horizontale vers +z (vers toi)';
  if (dir === 'section') return 'selon l\'axe y de la section, ' + (v < 0 ? 'vers le bas' : 'vers le haut');
  return v < 0 ? 'vers le bas' : 'vers le haut';
}
function enMm(v) { return frCourt(Math.abs(v) * 1000, 3) + ' mm'; }
function valeurDeLiaison(l) { var d = LIAISONS[l.type]; return d.grandeur ? ' de ' + frCourt(l.valeur / d.k, 5) + ' ' + d.unite : ''; }
function nomDe(s) { return M.section(s).description.replace(/(\d)\.(\d)/g, '$1,$2'); }
/** Section de la poutre, ou de chaque partie si elle change. */
function nomSection(e) {
  var p = partiesSection(e);
  return p.length === 1 ? nomDe(p[0].section) : p.map(function (q) { return 'du nœud ' + q.a + ' au nœud ' + q.b + ', ' + nomDe(q.section); }).join(' ; ');
}

/** Ce qui est posé sur un nœud, en une phrase sans point final. */
export function decrireNoeud(e, n) {
  var l = e.liaisons.filter(function (q) { return q.noeud === n.id; }).map(function (q) { return LIAISONS[q.type].nom.toLowerCase() + valeurDeLiaison(q); });
  var f = e.charges.filter(function (c) { return c.type === 'force' && c.noeud === n.id; }).map(phraseForce);
  var tout = l.concat(f);
  return 'Nœud ' + numero(e, n.id) + ' à x = ' + enMetres(n.x) + (tout.length ? ' : ' + tout.join(', ') : '');
}
function phraseForce(c) {
  return [c.Fy ? 'force de ' + enKN(c.Fy) + ' kN ' + versOu(c.Fy) : '', c.Fz ? 'force de ' + enKN(c.Fz) + ' kN ' + versOu(c.Fz, 'horizontale') : '', c.Mz ? 'couple de ' + enKN(c.Mz) + ' kN·m dans le sens ' + (c.Mz > 0 ? 'trigonométrique' : 'horaire') : ''].filter(Boolean).join(' et ');
}
/** Une charge, en une phrase sans point final. */
export function phraseCharge(e, c) {
  if (c.type === 'force') return 'Au nœud ' + numero(e, c.noeud) + ', ' + phraseForce(c);
  if (c.type === 'poids_propre') return 'Poids propre de la poutre, g = ' + fr(e.g) + ' m/s²';
  var a = numero(e, c.origine), b = numero(e, c.extremite);
  var ou = a === 1 && b === e.noeuds.length ? 'sur toute la poutre' : 'du nœud ' + a + ' au nœud ' + b;
  if (c.type === 'uniforme') return 'Charge répartie de ' + enKN(c.p1) + ' kN/m ' + versOu(c.p1, c.dir) + ' ' + ou;
  function bout(p) { return p ? enKN(p) + ' kN/m ' + versOu(p, c.dir) : '0 kN/m'; }
  return 'Charge linéaire ' + ou + ', de ' + bout(c.p1) + ' à ' + bout(c.p2);
}
/** Description complète du modèle : une phrase par élément, de gauche à droite. */
export function decrireModele(e) {
  if (e.noeuds.length < 2) return ['Aucune étude ouverte.'];
  e = etudeAffichee(e); // cas de charges : les charges du cas ou de la combinaison affichés
  var t = ['Poutre de ' + enMetres(longueur(e)) + '.'];
  if (e.chargement) t.push('Chargement affiché : ' + nomChargement(e) + '.');
  e.noeuds.forEach(function (n) { t.push(decrireNoeud(e, n) + '.'); });
  e.charges.filter(function (c) { return c.type !== 'force'; }).forEach(function (c) { t.push(phraseCharge(e, c) + '.'); });
  t.push('Matériau : ' + e.materiau.nom + '. Section : ' + (e.section ? nomSection(e) : 'à choisir') + '.');
  if (e.alternance) t.push(phraseModeleAlternance(e));
  if (e.orientation) t.push('La section est inclinée de ' + fr(e.orientation) + '° : son axe y fait cet angle avec la verticale (flexion déviée).');
  if (e.section) {
    var s = M.section(e.section), ap = M.axesPrincipaux(s.Iz, s.Iy || s.Iz, s.Iyz || 0);
    if (ap.theta) t.push('Les axes principaux de la section sont inclinés de ' + frCourt(Math.abs(ap.theta * 180 / Math.PI), 3) + '° (comme une cornière) : la poutre est calculée en flexion déviée.');
  }
  return t;
}

/* ---------------- charge variable, travée par travée ---------------- */
function liste(l) { return l.length < 2 ? String(l[0]) : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1]; }
function chargees(l) { return !l.length ? 'aucune travée chargée' : (l.length === 1 ? 'travée ' + l[0] + ' chargée seule' : 'travées ' + liste(l) + ' chargées'); }
export function phraseModeleAlternance(e) {
  var n = travees(e).length;
  return 'Charge variable q = ' + frCourt(e.alternance.q / 1000, 4) + ' kN/m, verticale, placée ou non sur chacune des ' + n + ' travée' + (n > 1 ? 's' : '') + ' (cas de charges alternés) : les diagrammes montrent l’enveloppe en tirets.';
}
/** Enveloppe : moment le plus grand de chaque travée, le plus petit sur chaque appui, et les travées à charger. */
export function phrasesAlternance(e, res, vue) {
  var s = res.alternance && res.alternance.resume, t = [];
  if (!s) return t;
  var kNm = function (v) { return (v < 0 ? '−' : '') + frCourt(Math.abs(v) / 1000, 4) + ' kN·m'; }, kN = function (v) { return (v < 0 ? '−' : '') + frCourt(Math.abs(v) / 1000, 4) + ' kN'; };
  if (vue === 'T') {
    t.push('Enveloppe, q placée travée par travée : effort tranchant de ' + kN(s.TMin.val) + ' (' + chargees(s.TMin.chargees) + ') à ' + kN(s.TMax.val) + ' (' + chargees(s.TMax.chargees) + ').');
    return t;
  }
  t.push('Enveloppe, q placée travée par travée (tirets) :');
  s.travees.forEach(function (q) { if (q.MfMax && q.MfMax.val > 1e-9) t.push((q.console ? 'Console ' : 'Travée ') + q.numero + ' : moment le plus grand ' + kNm(q.MfMax.val) + ' à x = ' + enX(e, q.MfMax.x) + ', ' + chargees(q.MfMax.chargees) + '.'); });
  s.appuis.forEach(function (a) { t.push('Appui au nœud ' + a.numero + ' : moment le plus petit ' + kNm(a.MfMin.val) + ', ' + chargees(a.MfMin.chargees) + '.'); });
  return t;
}
/** Une ligne pour la barre de résultats. */
export function resumeAlternance(res, aff) {
  var s = res.alternance && res.alternance.resume;
  if (!s) return '';
  var f = Math.abs(s.vMin.val) > Math.abs(s.vMax.val) ? s.vMin.val : s.vMax.val;
  if (aff) return 'Enveloppe q travée par travée : Mf de ' + aff.moment.txt(s.MfMin.val) + ' à ' + aff.moment.txt(s.MfMax.val) + ' ; flèche jusqu’à ' + aff.fleche.txt(f);
  return 'Enveloppe q travée par travée : Mf de ' + frCourt(s.MfMin.val / 1000, 4) + ' à ' + frCourt(s.MfMax.val / 1000, 4) + ' kN·m ; flèche jusqu’à ' + enMm(f);
}

/* ---------------- résultats ---------------- */
const GRANDEURS = {
  deformee: { cle: 'v', nom: 'Déformée', k: 1e-3, unite: 'mm' }, pente: { cle: 'th', nom: 'Pente', k: Math.PI / 180, unite: '°' },
  T: { cle: 'T', nom: 'Effort tranchant', k: 1000, unite: 'kN' }, Mf: { cle: 'Mf', nom: 'Moment fléchissant', k: 1000, unite: 'kN·m' },
  iso: { cle: 'sInf', nom: 'Carte des contraintes', k: 1e6, unite: 'MPa' },
  sSup: { cle: 'sSup', nom: 'Contrainte, fibre supérieure', k: 1e6, unite: 'MPa' }, sInf: { cle: 'sInf', nom: 'Contrainte, fibre inférieure', k: 1e6, unite: 'MPa' },
  // flexion déviée
  w: { cle: 'w', nom: 'Déformée selon z', k: 1e-3, unite: 'mm' }, f: { cle: 'f', nom: 'Flèche totale', k: 1e-3, unite: 'mm' },
  Tz: { cle: 'Tz', nom: 'Effort tranchant selon z', k: 1000, unite: 'kN' }, My: { cle: 'My', nom: 'Moment fléchissant autour de y', k: 1000, unite: 'kN·m' },
  sDev: { cle: 'sDev', nom: 'Contrainte maximale dans la section', k: 1e6, unite: 'MPa' }
};
/** Où se trouve x sur la poutre, en mots. */
export function situer(e, x) {
  var L = longueur(e), x0 = e.noeuds[0].x, i = e.noeuds.findIndex(function (n) { return Math.abs(n.x - x) < 1e-3 * L; });
  if (i === 0) return 'à l\'extrémité gauche';
  if (i === e.noeuds.length - 1) return 'à l\'extrémité droite';
  if (Math.abs(x - x0 - L / 2) < 0.01 * L) return 'au milieu' + (i > 0 ? ', au nœud ' + (i + 1) : '');
  if (i > 0) return 'au nœud ' + (i + 1);
  var k = e.noeuds.findIndex(function (n) { return n.x > x; });
  return 'entre les nœuds ' + k + ' et ' + (k + 1);
}
/** Intervalles où la grandeur est positive ou négative : [{ signe, a, b }]. */
export function zonesDeSigne(ech, cle, max, min) {
  var ref = Math.max(Math.abs(max), Math.abs(min)) * 1e-4, z = [], xs = ech.x, ys = ech[cle];
  for (var i = 0; i < xs.length; i++) {
    var s = ys[i] > ref ? 1 : (ys[i] < -ref ? -1 : 0), d = z[z.length - 1];
    if (!s) continue;
    if (d && d.signe === s) { d.b = xs[i]; continue; }
    var lim = d ? (d.b + xs[i]) / 2 : xs[i];
    if (d) d.b = lim;
    z.push({ signe: s, a: lim, b: xs[i] });
  }
  // bouts : la grandeur part souvent de zéro, la zone commence alors au bout
  var L = xs[xs.length - 1] - xs[0];
  if (z.length && z[0].a - xs[0] < 0.02 * L) z[0].a = xs[0];
  if (z.length && xs[xs.length - 1] - z[z.length - 1].b < 0.02 * L) z[z.length - 1].b = xs[xs.length - 1];
  return z.filter(function (q) { return q.b > q.a; });
}
function avecUnite(g, v) { return (v < 0 ? '−' : '') + frCourt(Math.abs(v) / g.k, 3) + ' ' + g.unite; }
/** Phrases décrivant le résultat affiché. */
export function decrireResultat(e, res, vue) {
  var g = GRANDEURS[vue];
  if (!g) return [];
  if (!res || res.etat !== 'ok') return [res ? res.message : 'Calcul non effectué.'];
  var x = res.extrema[g.cle], ref = Math.max(Math.abs(x.max), Math.abs(x.min));
  if (ref <= 1e-12) return [g.nom + ' : nulle sur toute la poutre.'];
  var r = [];
  if (vue === 'deformee') {
    var f = x.abs;
    r.push('Déformée : la poutre ' + (f.val < 0 ? 'descend' : 'monte') + ', flèche maximale ' + enMm(f.val) + ' à x = ' + enX(e, f.x) + ', ' + situer(e, f.x) + '.');
    if (res.deviee) return ['Déformée selon l’axe y de la section : ' + (f.val < 0 ? 'vers le bas' : 'vers le haut') + ', au plus ' + enMm(f.val) + ' à x = ' + enX(e, f.x) + ', ' + situer(e, f.x) + '. La flèche totale est dans la vue Flèche totale.'];
    if (res.rapport) r.push('Rapport : L/' + res.rapport.n + ', avec L = ' + enMetres(res.rapport.L) + '.');
    var autre = f.val < 0 ? { v: x.max, x: x.xmax } : { v: x.min, x: x.xmin };
    if (Math.abs(autre.v) > 0.01 * ref) r.push('Elle ' + (autre.v > 0 ? 'monte' : 'descend') + ' aussi de ' + enMm(autre.v) + ' à x = ' + enX(e, autre.x) + ', ' + situer(e, autre.x) + '.');
    return r;
  }
  if (vue === 'iso') return decrireCarte(e, res);
  if (res.alternance && (vue === 'Mf' || vue === 'T')) r.push('Avec q sur toutes les travées :');
  if (vue === 'f' || vue === 'sDev') return decrireDeviee(e, res, vue);
  function dire(nom, v, p) { return nom + ' ' + avecUnite(g, v) + ' à x = ' + enX(e, p) + ', ' + situer(e, p); }
  var b = [];
  if (x.max > 1e-4 * ref) b.push(dire('maximum', x.max, x.xmax));
  if (x.min < -1e-4 * ref) b.push(dire('minimum', x.min, x.xmin));
  r.push(g.nom + ' : ' + b.join(' ; ') + '.');
  var z = zonesDeSigne(res.echantillons, g.cle, x.max, x.min);
  if (res.alternance && (vue === 'Mf' || vue === 'T')) { if (z.length && z.length <= 12) r.push('Signe : ' + z.map(function (q) { return (q.signe > 0 ? 'positif' : 'négatif') + ' de ' + enX(e, q.a) + ' à ' + enX(e, q.b); }).join(', puis ') + '.'); return r.concat(phrasesAlternance(e, res, vue)); }
  if (z.length && z.length <= 12) r.push('Signe : ' + z.map(function (q) { return (q.signe > 0 ? 'positif' : 'négatif') + ' de ' + enX(e, q.a) + ' à ' + enX(e, q.b); }).join(', puis ') + '.');
  return r;
}
/** Flexion déviée : flèche totale et sa direction, contrainte maximale et axe neutre. */
/** Section en plusieurs matériaux : contrainte maximale de chacun, comparée à sa résistance.
 *  m : [{ nom, max (Pa), f (Pa), nomF, x }] ; txt : écriture d'une contrainte. */
export function phraseMateriaux(m, txt) {
  return 'Section en plusieurs matériaux, contrainte de chacun (n × σ de la section homogénéisée) : ' + m.map(function (q) {
    return q.nom + ' : ' + txt(q.max) + ' (' + q.nomF + ' = ' + fr(q.f / 1e6) + ' MPa' + (q.max > q.f ? ', dépassée' : '') + ')';
  }).join(' ; ') + '.';
}
/** Axes principaux inclinés (cornière) : phrase d'explication (p : { theta en degrés, I1, I2 en m⁴ }). */
export function phrasePrincipale(p) {
  return 'Les axes principaux de la section sont inclinés de ' + frCourt(Math.abs(p.theta), 3) + '° par rapport à ses axes y et z (produit d\'inertie Iyz non nul, comme une cornière) : la poutre fléchit de travers, même sous une charge verticale. I1 = ' + frCourt(p.I1 * 1e8, 4) + ' cm⁴, I2 = ' + frCourt(p.I2 * 1e8, 4) + ' cm⁴.';
}
export function decrireDeviee(e, res, vue) {
  var d = res.deviee, x = res.extrema, t = [];
  if (!d) return [];
  if (vue === 'f') {
    t.push('Flèche totale maximale ' + enMm(x.f.max) + ' à x = ' + enX(e, x.f.xmax) + ', ' + situer(e, x.f.xmax) + ' : f = √(v² + w²).');
    if (res.rapport) t.push('Rapport : L/' + res.rapport.n + ', avec L = ' + enMetres(res.rapport.L) + '.');
    if (d.fleche.angle !== null) t.push('En ce point, la poutre se déplace de ' + enMm(d.fleche.verticale) + ' ' + versOu(d.fleche.verticale) + ' et de ' + enMm(d.fleche.horizontale) + ' ' + (d.fleche.horizontale < 0 ? 'vers −z' : 'vers +z') + ' : la flèche est inclinée de ' + frCourt(Math.abs(d.fleche.angle), 3) + '° par rapport à la verticale.');
    if (d.principal) t.push(phrasePrincipale(d.principal));
    if (d.plane && d.plane.fleche > 1e-12) t.push('Avec Iz seul, comme le calcul plan de RDM 7 – Flexion, on trouverait ' + enMm(d.plane.fleche) + ' : la flèche réelle est ' + frCourt(x.f.max / d.plane.fleche, 2) + ' fois plus grande.');
    if (!d.principal && d.alpha && d.fleche.angle !== null) t.push('La section n\'est inclinée que de ' + fr(Math.abs(d.alpha)) + '° : la poutre fléchit de travers, vers son côté le moins raide.');
    return t;
  }
  t.push('Contrainte maximale ' + avecUnite(GRANDEURS.sDev, x.sDev.max) + ' à x = ' + enX(e, x.sDev.xmax) + ', ' + situer(e, x.sDev.xmax) + ', dans un angle de la section.');
  if (d.materiaux) t.push(phraseMateriaux(d.materiaux, function (v) { return avecUnite(GRANDEURS.sDev, v); }));
  if (d.principal) t.push('Elle additionne les deux flexions selon les axes principaux 1 et 2 de la section : σ = M1·y1/I1 + M2·y2/I2, au sommet le plus éloigné de l\'axe neutre.');
  else t.push('Elle additionne les deux flexions : σ = Mz·y/Iz + My·z/Iy (en valeur absolue, aux angles : |Mz|/Wz + |My|/Wy pour un rectangle ou un I).');
  if (d.axeNeutre.angle !== null) t.push('En ce point, l\'axe neutre est incliné de ' + frCourt(Math.abs(d.axeNeutre.angle), 3) + '° par rapport à l\'axe z de la section.');
  return t;
}
/** Carte des contraintes en texte : traction et compression maximales, fibre et position. */
function decrireCarte(e, res) {
  var t = [], s = res.extrema;
  [['traction', 'max', 1], ['compression', 'min', -1]].forEach(function (q) {
    var a = s.sSup[q[1]] * q[2] >= s.sInf[q[1]] * q[2] ? ['supérieure', s.sSup] : ['inférieure', s.sInf], v = a[1][q[1]];
    if (v * q[2] > 0) t.push('Plus forte ' + q[0] + ' : ' + avecUnite(GRANDEURS.sSup, v) + ', fibre ' + a[0] + ', à x\u00a0=\u00a0' + enX(e, a[1]['x' + q[1]]) + ', ' + situer(e, a[1]['x' + q[1]]) + '.');
  });
  t.push('Au niveau du centre de gravité, la contrainte est nulle : c\'est la fibre neutre.');
  return t;
}
/** Tableaux en unités lisibles : valeurs extrêmes de la grandeur, puis actions de liaison. */
export function tableauxResultat(e, res, vue) {
  if (!res || res.etat !== 'ok') return [];
  var g = GRANDEURS[vue], t = [];
  function u(v, k) { var q = Math.abs(v) < 1e-9 * k ? 0 : v; return (q < 0 ? '−' : '') + frCourt(Math.abs(q) / k, 4); }
  if (g) {
    var x = vue === 'iso' ? { max: Math.max(res.extrema.sSup.max, res.extrema.sInf.max), min: Math.min(res.extrema.sSup.min, res.extrema.sInf.min) } : res.extrema[g.cle];
    if (vue === 'iso') { x.xmax = x.max === res.extrema.sSup.max ? res.extrema.sSup.xmax : res.extrema.sInf.xmax; x.xmin = x.min === res.extrema.sSup.min ? res.extrema.sSup.xmin : res.extrema.sInf.xmin; }
    t.push({ titre: g.nom + ' (' + g.unite + ')', entetes: ['Valeur extrême', g.unite, 'à x ='], lignes: [['maximum', u(x.max, g.k), enX(e, x.xmax)], ['minimum', u(x.min, g.k), enX(e, x.xmin)]] });
  }
  var dev = !!res.deviee, a = res.noeuds.filter(function (q) { return q.reaction; }).map(function (q) {
    var R = q.reaction, l = ['Nœud ' + q.numero, R.Fy === null ? '—' : u(R.Fy, 1000)];
    if (dev) l.push(R.Fz === null ? '—' : u(R.Fz, 1000));
    l.push(R.Mz === null ? '—' : u(R.Mz, 1000));
    if (dev) l.push(R.My === null ? '—' : u(R.My, 1000));
    return l;
  });
  if (a.length) t.push({ titre: 'Actions de liaison', entetes: dev ? ['Où', 'Fy verticale (kN)', 'Fz horizontale (kN)', 'Mz (kN·m)', 'My (kN·m)'] : ['Où', 'Fy (kN)', 'Mz (kN·m)'], lignes: a });
  return t;
}

/* ---------------- couleurs en mots ---------------- */
const FEMININ = { blanc: 'blanche', noir: 'noire', jaune: 'jaune', violet: 'violette', orange: 'orange', brun: 'brune', bleu: 'bleue' };
/** Adjectif accordé : courbe bleue, flèches orange… */
export function accorder(nom, genre, pluriel) {
  var r = genre === 'f' ? FEMININ[nom] : nom;
  return pluriel && nom !== 'orange' ? r + 's' : r;
}
/** Forme du symbole de chaque liaison, son genre et son nombre. */
export const FORMES_LIAISONS = {
  appui: ['triangle', 'm'], encastrement: ['hachures', 'f', true], rotule: ['cercle', 'm'], pente_nulle: ['deux barres', 'f', true],
  deplacement: ['triangle', 'm'], rotation: ['deux barres', 'f', true], ressort_v: ['ressort', 'm'], ressort_r: ['spirale', 'f']
};
export function bulleLiaison(e, l, noms) {
  var f = FORMES_LIAISONS[l.type];
  return f[0] + ' ' + accorder(noms.liaison, f[1], f[2]) + ' : ' + nomLiaison(e, l) + ' au nœud ' + numero(e, l.noeud) + valeurDeLiaison(l);
}
export function bulleCharge(e, c, noms) {
  if (c.type === 'poids_propre') return 'texte ' + accorder(noms.charge, 'm') + ' : poids propre';
  var p = phraseCharge(e, c);
  return 'flèches ' + accorder(noms.charge, 'f', true) + ' : ' + p.charAt(0).toLowerCase() + p.slice(1);
}
export function bulleNoeud(e, n, noms) { return 'point ' + accorder(noms.noeud, 'm') + ' : ' + decrireNoeud(e, n).replace(/^N/, 'n'); }
export const MOTIFS = { iso: 'bandes nommées', deformee: 'trait plein', pente: 'tirets et points', T: 'tirets', Mf: 'pointillés', sSup: 'longs tirets', sInf: 'tirets et deux points',
  w: 'tirets courts', f: 'longs et courts tirets', Tz: 'tirets serrés', My: 'points espacés', sDev: 'très longs tirets' };
export function bulleCourbe(vue, noms) { return 'courbe ' + accorder(noms.courbe, 'f') + ' (' + MOTIFS[vue] + ') : ' + GRANDEURS[vue].nom.toLowerCase(); }
/** Légende : quelle couleur et quelle forme pour quel élément. */
export function legende(noms, vue) {
  var t = ['Poutre : trait épais ' + noms.poutre + '.', 'Nœuds : points ' + accorder(noms.noeud, 'm', true) + ' et numéros entourés.',
    'Liaisons : dessins ' + accorder(noms.liaison, 'm', true) + ' (appui simple : triangle ; encastrement : hachures ; rotule : cercle).',
    'Charges : flèches ' + accorder(noms.charge, 'f', true) + '.'];
  if (GRANDEURS[vue]) t.push('Résultat : ' + bulleCourbe(vue, noms) + '.');
  return t;
}

/* ---------------- annonces (lecteur d'écran) ---------------- */
function parId(liste) { var o = {}; liste.forEach(function (q) { o[q.id] = q; }); return o; }
function participe(mot, type) { return mot + (/rotule|pente_nulle|rotation/.test(type) ? 'e' : ''); }
/** Ce qui a changé entre deux études, en phrases courtes. */
export function annoncer(avant, apres) {
  var t = [], cle = JSON.stringify, xs = function (e) { return cle(e.noeuds.map(function (n) { return n.x; })); };
  if (xs(avant) !== xs(apres)) {
    var memes = avant.noeuds.some(function (n) { return apres.noeuds.some(function (q) { return q.id === n.id; }); });
    if (!memes) return [apres.noeuds.length ? 'Étude ouverte : poutre de ' + enMetres(longueur(apres)) + ', ' + apres.noeuds.length + ' nœuds' : 'Étude vide'];
    var plus = apres.noeuds.length - avant.noeuds.length;
    t.push(plus > 0 ? 'Nœud ajouté, la poutre a ' + apres.noeuds.length + ' nœuds' : (plus < 0 ? 'Nœud supprimé, la poutre a ' + apres.noeuds.length + ' nœuds' : 'Abscisses modifiées'));
  }
  var la = parId(avant.liaisons), lb = parId(apres.liaisons), ca = parId(avant.charges), cb = parId(apres.charges);
  apres.liaisons.forEach(function (l) {
    if (la[l.id] && cle(la[l.id]) === cle(l)) return;
    t.push(LIAISONS[l.type].nom + ' ' + participe(la[l.id] ? 'modifié' : 'ajouté', l.type) + ' au nœud ' + numero(apres, l.noeud));
  });
  avant.liaisons.forEach(function (l) { if (!lb[l.id]) t.push(LIAISONS[l.type].nom + ' ' + participe('supprimé', l.type) + (numero(avant, l.noeud) ? ' au nœud ' + numero(avant, l.noeud) : '')); });
  apres.charges.forEach(function (c) {
    if (ca[c.id] && cle(ca[c.id]) === cle(c)) return;
    t.push(phraseCharge(apres, c) + ' : charge ' + (ca[c.id] ? 'modifiée' : 'ajoutée'));
  });
  avant.charges.forEach(function (c) { if (!cb[c.id]) t.push(CHARGES[c.type].nom + ' : charge supprimée'); });
  if (cle(avant.materiau) !== cle(apres.materiau)) t.push('Matériau : ' + apres.materiau.nom);
  if (apres.section && (cle(avant.section) !== cle(apres.section) || cle(avant.troncons) !== cle(apres.troncons))) t.push('Section : ' + nomSection(apres));
  if (avant.g !== apres.g) t.push('g = ' + fr(apres.g) + ' m/s²');
  return t;
}

/* ---------------- étapes ---------------- */
export const ETAPES = ['noeuds', 'materiau', 'section', 'liaisons', 'charges', 'resultats'];
/** Étape en cours : celle qui est ouverte, sinon la première qui reste à faire. */
export function etapeEnCours(e, ouverte, vue) {
  if (ouverte) return ouverte;
  if (vue !== 'modele') return 'resultats';
  if (e.noeuds.length < 2) return 'noeuds';
  if (!e.section) return 'section';
  if (!e.liaisons.length) return 'liaisons';
  if (!e.charges.length) return 'charges';
  return 'resultats';
}
