/* =====================================================================
   Ossatures planes – description en texte : modèle, résultats, tableaux,
   légende, infobulles et annonces au lecteur d'écran. Module sans DOM.
   ===================================================================== */
import { section } from '../moteur/sections.js';
import { fr, frCourt } from '../modele/nombres.js';
import { valeurPoutre, reactionNoeud } from './calcul.js';
import { LIAISONS_OSSATURE, DIRECTIONS, CHARGES_OSSATURE, numNoeud, numPoutre, poutreOss, longueurPoutre, groupes, casOss, chargesAffichees, nomChargement, toutesCharges } from './etude.js';
import { tableauPoutres, sigmaPoutre } from './resolution.js';

function enM(x) { return fr(+x.toFixed(3)) + ' m'; }
function kN(v) { return frCourt(Math.abs(v) / 1000, 3); }
function mmTexte(v) { return frCourt(v * 1000, 3) + ' mm'; }
function vertical(v) { return v < 0 ? 'vers le bas' : 'vers le haut'; }
function horizontal(v) { return v < 0 ? 'vers la gauche' : 'vers la droite'; }
export function nomSectionOss(d) { return d ? section(d).description.replace(/(\d)\.(\d)/g, '$1,$2') : 'à choisir'; }
export function codeLiaisonOss(e, l) { return LIAISONS_OSSATURE[l.type].code + numNoeud(e, l.noeud); }
export function texteLiaisonOss(l) { var d = LIAISONS_OSSATURE[l.type]; return d.nom.toLowerCase() + (d.grandeur ? ' de ' + frCourt(l.valeur / d.k, 5) + ' ' + d.unite : ''); }

/** Forces en mots : « force de 5 kN vers le bas et couple de … ». */
function composantes(c) {
  return [c.Fx ? kN(c.Fx) + ' kN ' + horizontal(c.Fx) : '', c.Fy ? kN(c.Fy) + ' kN ' + vertical(c.Fy) : ''].filter(Boolean).join(' et ').replace(/^(.)/, 'force de $1') + (c.Mz ? (c.Fx || c.Fy ? ', ' : '') + 'couple de ' + kN(c.Mz) + ' kN·m dans le sens ' + (c.Mz > 0 ? 'trigonométrique' : 'horaire') : '');
}
/** Une charge, en une phrase sans point final. */
export function phraseChargeOss(e, c) {
  if (c.type === 'force') return 'Au nœud ' + numNoeud(e, c.noeud) + ', ' + composantes(c);
  if (c.type === 'travee') return 'Sur la poutre ' + numPoutre(e, c.poutre) + ', à ' + enM(c.d) + ' du nœud ' + numNoeud(e, poutreOss(e, c.poutre).a) + ', ' + composantes(c) + (c.repere === 'local' ? ' (dans le repère de la poutre)' : '');
  if (c.type === 'poids') return 'Poids propre des poutres, g = ' + fr(e.g) + ' m/s²';
  if (c.type === 'temperature') return 'Température ' + (c.dT > 0 ? '+' : '') + fr(c.dT) + ' °C ' + (c.poutre ? 'sur la poutre ' + numPoutre(e, c.poutre) : 'sur toute l\'ossature');
  var sens = function (q) { return c.dir === 'x' ? horizontal(q) : (c.dir === 'perp' ? (q < 0 ? 'vers −Y' : 'vers +Y') : vertical(q)); };
  var v = c.q1 === c.q2 ? kN(c.q1) + ' kN/m ' + sens(c.q1) : 'de ' + kN(c.q1) + ' kN/m' + (c.q1 ? ' ' + sens(c.q1) : '') + ' à ' + kN(c.q2) + ' kN/m' + (c.q2 ? ' ' + sens(c.q2) : '');
  return 'Sur la poutre ' + numPoutre(e, c.poutre) + ', charge répartie ' + DIRECTIONS[c.dir].court + ' ' + v + (c.x1 === null ? '' : ', de ' + enM(c.x1) + ' à ' + enM(c.x2));
}
export function phraseNoeud(e, n) {
  var l = e.liaisons.filter(function (q) { return q.noeud === n.id; }).map(texteLiaisonOss);
  return 'Nœud ' + numNoeud(e, n.id) + ' en x = ' + enM(n.x) + ', y = ' + enM(n.y) + (l.length ? ' : ' + l.join(', ') : '');
}
export function phrasePoutre(e, p) {
  var r = p.rotA && p.rotB ? ', articulée aux deux bouts' : (p.rotA ? ', rotule au nœud ' + numNoeud(e, p.a) : (p.rotB ? ', rotule au nœud ' + numNoeud(e, p.b) : ''));
  return 'Poutre ' + numPoutre(e, p.id) + ', du nœud ' + numNoeud(e, p.a) + ' au nœud ' + numNoeud(e, p.b) + ', longueur ' + enM(longueurPoutre(e, p)) + r;
}
/** Description complète du modèle : une phrase par élément. */
export function decrireOssature(e) {
  if (!e.noeuds.length) return ['Aucune étude ouverte.'];
  var t = ['Ossature de ' + e.noeuds.length + ' nœuds et ' + e.poutres.length + ' poutres.'];
  e.noeuds.forEach(function (n) { t.push(phraseNoeud(e, n) + '.'); });
  e.poutres.forEach(function (p) { t.push(phrasePoutre(e, p) + '.'); });
  if (e.poutres.length) {
    groupes(e, 'section').forEach(function (g) { t.push('Section : ' + nomSectionOss(g.valeur) + (g.poutres.length < e.poutres.length ? ' (poutres ' + g.poutres.join(', ') + ')' : '') + '.'); });
    groupes(e, 'materiau').forEach(function (g) { t.push('Matériau : ' + g.valeur.nom + (g.poutres.length < e.poutres.length ? ' (poutres ' + g.poutres.join(', ') + ')' : '') + '.'); });
  }
  if (e.cas.length > 1 || e.combinaisons.length) t.push('Chargement affiché : ' + nomChargement(e) + '.');
  chargesAffichees(e).forEach(function (q) { t.push(phraseChargeOss(e, q.charge) + (q.coef !== 1 ? ', multiplié par ' + fr(q.coef) : '') + '.'); });
  e.masses.forEach(function (q) { t.push(phraseMasse(e, q) + '.'); });
  return t;
}
export function phraseMasse(e, q) { return q.noeud ? 'Masse de ' + frCourt(q.valeur, 5) + ' kg au nœud ' + numNoeud(e, q.noeud) : 'Masse répartie de ' + frCourt(q.valeur, 5) + ' kg/m sur la poutre ' + numPoutre(e, q.poutre); }

/* ---------------- résultats ---------------- */
function sensEffort(v) { return Math.abs(v) < 1e-9 ? 'nul' : (v > 0 ? 'traction' : 'compression'); }
export function decrireResultatOss(e, r, vue) {
  if (vue === 'modes') return decrireModes(r.propre && r.propre.modes);
  if (vue === 'flambement') return decrireFlambement(e, r.propre && r.propre.flambement);
  var m = r.max, res = r.res, nom = e.cas.length > 1 || e.combinaisons.length ? ' (' + nomChargement(e) + ')' : '', t = [];
  if (vue === 'N') {
    t.push('Effort normal' + nom + ' : le plus grand est ' + kN(m.N.val) + ' kN (' + sensEffort(m.N.val) + ') dans la poutre ' + m.N.p + '.');
    tableauPoutres(e, res).forEach(function (q) { t.push('Poutre ' + q.num + ' : ' + (Math.abs(q.N) < 1e-6 * Math.max(1, Math.abs(m.N.val)) ? 'effort normal nul' : kN(q.N) + ' kN, ' + sensEffort(q.N)) + '.'); });
  } else if (vue === 'T' || vue === 'M') {
    var n = vue === 'T' ? 'Effort tranchant' : 'Moment fléchissant', u = vue === 'T' ? ' kN' : ' kN·m';
    t.push(n + nom + ' : la plus grande valeur est ' + frCourt(m[vue].val / 1000, 3) + u + ' dans la poutre ' + m[vue].p + ', à ' + enM(m[vue].x) + ' du nœud ' + numNoeud(e, e.poutres[m[vue].p - 1].a) + '.');
    tableauPoutres(e, res).forEach(function (q) { t.push('Poutre ' + q.num + ' : ' + frCourt(q[vue + 'o'] / 1000, 3) + u + ' au nœud ' + q.a + ', ' + frCourt(q[vue + 'e'] / 1000, 3) + u + ' au nœud ' + q.b + (vue === 'M' && Math.abs(q.M) > 1.001 * Math.max(Math.abs(q.Mo), Math.abs(q.Me)) ? ', extrême ' + frCourt(q.M / 1000, 3) + u : '') + '.'); });
  } else if (vue === 'sigma') {
    t.push('Contrainte normale' + nom + ' : la plus grande est ' + frCourt(m.sigma.val / 1e6, 3) + ' MPa (' + (m.sigma.signe < 0 ? 'compression' : 'traction') + ') dans la poutre ' + m.sigma.p + '.');
    res.poutres.forEach(function (p, i) { var s = sigmaPoutre(res, i); t.push('Poutre ' + (i + 1) + ' : ' + frCourt(s.val / 1e6, 3) + ' MPa, soit ' + fr(100 * s.val / e.poutres[i].materiau.sigmaE, 0) + ' % de la limite.'); });
  } else if (vue === 'reactions') {
    t.push('Actions de liaison' + nom + ' :');
    res.reactions.forEach(function (q) { t.push(phraseReaction(q) + '.'); });
  } else {
    t.push('Déformée' + nom + ' : le plus grand déplacement est ' + mmTexte(m.d.val) + ' dans la poutre ' + m.d.p + ', à ' + enM(m.d.x) + ' du nœud ' + numNoeud(e, e.poutres[m.d.p - 1].a) + '.');
    res.noeuds.forEach(function (q, i) { if (Math.hypot(q.u, q.v) > 1e-9) t.push('Nœud ' + (i + 1) + ' : u = ' + mmTexte(q.u) + ', v = ' + mmTexte(q.v) + '.'); });
  }
  return t;
}
/** Ce que veut dire le coefficient critique. */
export function phraseFlambement(f) {
  var l = f.modes[0].lambda;
  return 'Coefficient critique λ = ' + frCourt(l, 4) + ' : ' + (l < 1 ? 'l\'ossature flambe sous ces charges.' : 'l\'ossature flambe si les charges sont multipliées par ' + frCourt(l, 4) + '.') +
    (l >= 1 && l < 10 ? ' La marge est faible (λ < 10) : pour une ossature en acier dont les nœuds se déplacent, NF EN 1993-1-1 (§ 5.2.1) demande de compter les effets du second ordre.' : '') + ' Flambement dans le plan du dessin seulement.';
}
function decrireFlambement(e, f) {
  if (!f || !f.ok) return [f ? f.message : 'Flambement non calculé.'];
  var t = [phraseFlambement(f)];
  f.modes.slice(1).forEach(function (q, i) { t.push('Mode ' + (i + 2) + ' : λ = ' + frCourt(q.lambda, 4) + '.'); });
  f.poutres.forEach(function (q, i) { if (q && !q.Lk) t.push('Poutre ' + (i + 1) + ' : compression ' + kN(q.N) + ' kN, elle ne participe pas à ce flambement.'); else if (q) t.push('Poutre ' + (i + 1) + ' : compression ' + kN(q.N) + ' kN, effort critique ' + kN(q.Ncr) + ' kN, longueur de flambement ' + enM(+q.Lk.toPrecision(4)) + ' (' + frCourt(q.rapport, 3) + ' fois sa longueur).'); });
  return t;
}
function decrireModes(f) {
  if (!f || !f.ok) return [f ? f.message : 'Modes propres non calculés.'];
  var r = f.modes.filter(function (q) { return q.rigide; }).length, k = f.modes.find(function (q) { return !q.rigide; });
  return [(k ? 'Première fréquence propre : ' + frCourt(k.f, 4) + ' Hz (période ' + frCourt(1 / k.f, 3) + ' s).' : 'Aucune vibration propre trouvée.') + (r ? ' L\'ossature peut bouger librement de ' + r + ' façon' + (r > 1 ? 's' : '') + '.' : '')]
    .concat(f.modes.map(function (q, i) { return 'Mode ' + (i + 1) + ' : ' + (q.rigide ? 'mouvement libre, sans vibration' : frCourt(q.f, 4) + ' Hz') + '.'; }));
}
export function phraseReaction(q) {
  var t = [Math.abs(q.Rx) > 1e-6 ? kN(q.Rx) + ' kN ' + horizontal(q.Rx) : '', Math.abs(q.Ry) > 1e-6 ? kN(q.Ry) + ' kN ' + vertical(q.Ry) : '', Math.abs(q.Mz) > 1e-6 ? 'moment ' + kN(q.Mz) + ' kN·m ' + (q.Mz > 0 ? 'trigonométrique' : 'horaire') : ''].filter(Boolean);
  return 'Nœud ' + (q.n + 1) + ' : ' + (t.join(', ') || 'aucune action');
}
/** Tableaux de résultats : [{ titre, entetes, lignes }]. */
export function tableauxOssature(e, r, vue) {
  var p = r.propre || {}, c = function (v, n) { return frCourt(v, n || 4); };
  if (vue === 'modes') return p.modes && p.modes.ok ? [{ titre: 'Modes propres', entetes: ['Mode', 'f (Hz)', 'T (s)'], lignes: p.modes.modes.map(function (q, i) { return [String(i + 1), q.rigide ? 'libre' : c(q.f), q.rigide ? '—' : c(1 / q.f)]; }) }] : [];
  if (vue === 'flambement') return p.flambement && p.flambement.ok ? [{ titre: 'Coefficients critiques', entetes: ['Mode', 'λ'], lignes: p.flambement.modes.map(function (q, i) { return [String(i + 1), c(q.lambda)]; }) },
    { titre: 'Poutres comprimées', entetes: ['Poutre', 'N (kN)', 'Ncr (kN)', 'Lk (m)', 'Lk / L', 'Élancement'], lignes: p.flambement.poutres.map(function (q, i) { return q && [String(i + 1), c(q.N / 1000)].concat(q.Lk ? [c(q.Ncr / 1000), c(q.Lk), c(q.rapport, 3), c(q.elancement, 3)] : ['—', '—', '—', '—']); }).filter(Boolean) }] : [];
  if (r.etat !== 'ok') return [];
  var f = function (v, k) { return frCourt(Math.abs(v) < 1e-9 ? 0 : v / k, 4); };
  return [
    { titre: 'Actions de liaison', entetes: ['Nœud', 'Rx (kN)', 'Ry (kN)', 'Mz (kN·m)'], lignes: r.res.reactions.map(function (q) { return [String(q.n + 1), f(q.Rx, 1000), f(q.Ry, 1000), f(q.Mz, 1000)]; }) },
    { titre: 'Poutres', entetes: ['Poutre', 'N (kN)', 'Mf max (kN·m)', 'σ (MPa)'], lignes: tableauPoutres(e, r.res).map(function (q) { return [q.num + ' (' + q.a + '-' + q.b + ')', f(q.N, 1000), f(q.M, 1000), f(q.sigma, 1e6)]; }) },
    { titre: 'Déplacements des nœuds', entetes: ['Nœud', 'u (mm)', 'v (mm)', 'θ (°)'], lignes: r.res.noeuds.map(function (q, i) { return [String(i + 1), f(q.u, 1e-3), f(q.v, 1e-3), q.t === null ? 'articulé' : f(q.t * 180 / Math.PI, 1)]; }) }
  ];
}
/** Légende : couleurs et formes, en mots. */
export function legendeOssature(noms, vue) {
  var t = ['Trait épais ' + noms.poutre + ' : une poutre ; petit rond creux au bout : une rotule.', 'Point ' + noms.noeud + ' numéroté : un nœud. Numéro dans un carré : une poutre.', 'Symbole ' + noms.liaison + ' : une liaison (E encastrement, R articulation, A ou B appui simple, I appui incliné).', 'Flèche ' + noms.charge + ' : une charge.'];
  if (vue === 'flambement' || vue === 'modes') t.push('Trait ' + noms.courbe + ' : la forme ' + (vue === 'modes' ? 'de la vibration' : 'du flambement') + ', agrandie ; seule l\'allure compte, pas la grandeur.');
  else if (vue === 'deformee') t.push('Trait ' + noms.courbe + ' : la déformée, agrandie ; trait fin : l\'ossature au repos.');
  else if (vue === 'reactions') t.push('Flèche ' + noms.liaison + ' : une action de liaison.');
  else if (vue === 'N') t.push('Treillis : trait plein, traction (T) ; tirets, compression (C). Sinon, courbe ' + noms.courbe + ' le long de chaque poutre.');
  else if (vue !== 'modele') t.push('Courbe ' + noms.courbe + ' le long de chaque poutre : la valeur ; le signe + ou − est écrit.');
  return t;
}

/* ---------------- infobulles et annonces ---------------- */
export function bulleNoeudOss(e, n, r) {
  var t = phraseNoeud(e, n), q = r && r.etat === 'ok' ? r.res.noeuds[numNoeud(e, n.id) - 1] : null;
  if (q) t += '. u = ' + mmTexte(q.u) + ', v = ' + mmTexte(q.v);
  var a = r && r.etat === 'ok' ? reactionNoeud(r.res, numNoeud(e, n.id) - 1) : null;
  return t + (a ? '. ' + phraseReaction(a).replace(/^.*?: /, 'Action de liaison : ') : '');
}
export function bullePoutre(e, p, r) {
  var t = phrasePoutre(e, p) + '. ' + nomSectionOss(p.section), i = numPoutre(e, p.id) - 1;
  if (r && r.etat === 'ok') { var v = valeurPoutre(r.res, i, r.res.poutres[i].L / 2), s = sigmaPoutre(r.res, i); t += '. Au milieu : N = ' + frCourt(v.N / 1000, 3) + ' kN, Mf = ' + frCourt(v.M / 1000, 3) + ' kN·m. σ max = ' + frCourt(s.val / 1e6, 3) + ' MPa'; }
  return t;
}
/** Ce qui a changé entre deux états, en phrases courtes. */
export function annoncerOssature(a, b) {
  var t = [], ids = function (l) { return l.map(function (q) { return q.id; }); };
  function diff(la, lb, dire, perdu) {
    var ia = ids(la), ib = ids(lb);
    lb.forEach(function (q) { if (ia.indexOf(q.id) < 0) t.push(dire(b, q) + ', ajouté'); else { var v = la[ia.indexOf(q.id)]; if (JSON.stringify(v) !== JSON.stringify(q)) t.push(dire(b, q) + ', modifié'); } });
    la.forEach(function (q) { if (ib.indexOf(q.id) < 0) t.push(perdu(a, q) + ', supprimé'); });
  }
  diff(a.noeuds, b.noeuds, phraseNoeud, phraseNoeud);
  diff(a.poutres, b.poutres, phrasePoutre, phrasePoutre);
  var dl = function (e, l) { return 'Nœud ' + numNoeud(e, l.noeud) + ', ' + texteLiaisonOss(l); };
  diff(a.liaisons, b.liaisons, dl, dl);
  diff(toutesCharges(a), toutesCharges(b), phraseChargeOss, phraseChargeOss);
  diff(a.masses, b.masses, phraseMasse, phraseMasse);
  return t.length > 4 ? [t.length + ' éléments modifiés'] : t;
}
export const ETAPES_OSSATURE = ['noeuds', 'poutres', 'rotules', 'sections', 'liaisons', 'charges', 'resultats'];
export function etapeOssature(e, ouverte, vue) {
  if (ouverte) return ouverte;
  if (vue !== 'modele') return 'resultats';
  if (!e.noeuds.length) return 'noeuds';
  if (!e.poutres.length) return e.noeuds.length < 2 ? 'noeuds' : 'poutres';
  if (e.poutres.some(function (p) { return !p.section; })) return 'sections';
  if (!e.liaisons.length) return 'liaisons';
  if (!casOss(e).charges.length) return 'charges';
  return 'resultats';
}
export function nomCharge(c) { return CHARGES_OSSATURE[c.type]; }
