/* =====================================================================
   Ossatures planes – notice de calcul : données, hypothèses, équilibre,
   résultats. Retourne [{ titre, textes, tableau? }]. Module sans DOM.
   ===================================================================== */
import { section } from '../moteur/sections.js';
import { afficheurs, fr, frCourt } from '../modele/nombres.js';
import { LIAISONS_OSSATURE, numNoeud, longueurPoutre, groupes, chargesAffichees, nomChargement, texteCombinaison } from './etude.js';
import { tableauPoutres } from './resolution.js';
import { nomSectionOss, phraseChargeOss } from './description.js';

export function noticeOssature(e, r) {
  var a = afficheurs(e.unites), n = [], L = [];
  var rot = function (p) { return p.rotA && p.rotB ? 'rotule – rotule' : (p.rotA ? 'rotule au nœud ' + numNoeud(e, p.a) : (p.rotB ? 'rotule au nœud ' + numNoeud(e, p.b) : 'rigide – rigide')); };
  n.push({ titre: 'Nœuds', textes: [], tableau: { entetes: ['Nœud', 'x (' + a.x.nom + ')', 'y (' + a.x.nom + ')', 'Liaison'], lignes: e.noeuds.map(function (q, i) {
    return [String(i + 1), a.x.val(q.x), a.x.val(q.y), e.liaisons.filter(function (l) { return l.noeud === q.id; }).map(function (l) { var d = LIAISONS_OSSATURE[l.type]; return d.nom.toLowerCase() + (d.grandeur ? ' ' + frCourt(l.valeur / d.k, 5) + ' ' + d.unite : ''); }).join(', ') || '—'];
  }) } });
  n.push({ titre: 'Poutres', textes: [], tableau: { entetes: ['Poutre', 'Nœuds', 'Longueur', 'Assemblages', 'Section', 'Matériau'], lignes: e.poutres.map(function (p, i) { return [String(i + 1), numNoeud(e, p.a) + ' – ' + numNoeud(e, p.b), a.x.txt(longueurPoutre(e, p)), rot(p), nomSectionOss(p.section).replace(/ \(.*/, ''), p.materiau.nom]; }) } });
  groupes(e, 'section').forEach(function (g) { if (!g.valeur) return; var s = section(g.valeur); L.push(nomSectionOss(g.valeur) + ' : A = ' + frCourt(s.A * 1e4, 5) + ' cm², Iz = ' + frCourt(s.Iz * 1e8, 5) + ' cm⁴, vy = ' + frCourt(s.vsup * 1e3, 4) + ' / ' + frCourt(s.vinf * 1e3, 4) + ' mm (poutres ' + g.poutres.join(', ') + ')'); });
  groupes(e, 'materiau').forEach(function (g) { var m = g.valeur; L.push(m.nom + ' : E = ' + fr(m.E / 1e6) + ' MPa, ρ = ' + fr(m.rho) + ' kg/m³, limite ' + fr(m.sigmaE / 1e6) + ' MPa' + (m.alpha ? ', α = ' + fr(m.alpha * 1e6) + '·10⁻⁶/K' : '') + (m.source ? '. Source : ' + m.source : '') + (m.indicatif ? ' (valeur indicative)' : '')); });
  n.push({ titre: 'Sections et matériaux', textes: L });
  var k = e.combinaisons.find(function (c) { return c.id === e.affiche; });
  n.push({ titre: 'Chargement : ' + nomChargement(e) + (k ? ' (' + texteCombinaison(e, k) + ')' : ''), textes: chargesAffichees(e).map(function (q) { return phraseChargeOss(e, q.charge) + (q.coef !== 1 ? ' (× ' + fr(q.coef) + ')' : '') + '.'; }) });
  if (r.etat !== 'ok') { n.push({ titre: 'Calcul', textes: [r.message] }); return n; }
  var m = r.max, res = r.res, b = res.bilan;
  n.push({ titre: 'Hypothèses', textes: [
    'Petits déplacements, matériaux élastiques, sections planes (modèle de Bernoulli : l\'effet de l\'effort tranchant sur la déformée est négligé). Flambement non vérifié.',
    'Conventions de RDM 7 : X va de l\'origine à l\'extrémité de la poutre ; N positif en traction ; dTy/dX + qY = 0 ; dMfz/dX + Ty = 0 ; σ = N/A − Y·Mfz/Iz.',
    'Degré d\'hyperstaticité : ' + res.hyper + (res.hyper === 0 ? ' (ossature isostatique).' : '.')] });
  n.push({ titre: 'Équilibre', textes: [
    'Charges : ΣFx = ' + a.force.txt(b.charges[0]) + ', ΣFy = ' + a.force.txt(b.charges[1]) + '.',
    'Actions de liaison : ΣRx = ' + a.force.txt(-b.charges[0]) + ', ΣRy = ' + a.force.txt(-b.charges[1]) + '. Reste (charges + actions) : ' + fr(b.reste[0], 3) + ' N, ' + fr(b.reste[1], 3) + ' N, ' + fr(b.reste[2], 3) + ' N·m.'],
  tableau: { entetes: ['Nœud', 'Rx', 'Ry', 'Mz'], lignes: res.reactions.map(function (q) { return [String(q.n + 1), a.force.txt(q.Rx), a.force.txt(q.Ry), a.moment.txt(q.Mz)]; }) } });
  n.push({ titre: 'Déplacements des nœuds', textes: ['Plus grand déplacement : ' + frCourt(m.d.val * 1000, 4) + ' mm, poutre ' + m.d.p + ', à ' + a.x.txt(m.d.x) + ' de son origine.'],
    tableau: { entetes: ['Nœud', 'u (mm)', 'v (mm)', 'θ (' + a.pente.nom + ')'], lignes: res.noeuds.map(function (q, i) { return [String(i + 1), fr(q.u * 1000, 4), fr(q.v * 1000, 4), q.t === null ? 'articulé' : a.pente.val(q.t)]; }) } });
  n.push({ titre: 'Efforts et contraintes dans les poutres', textes: ['Plus grande contrainte : ' + a.contrainte.txt(m.sigma.val) + ', poutre ' + m.sigma.p + ', soit ' + fr(100 * m.taux.val, 0) + ' % de la limite de la poutre ' + m.taux.p + '.'],
    tableau: { entetes: ['Poutre', 'N origine', 'N extrémité', 'Ty origine', 'Ty extrémité', 'Mfz origine', 'Mfz extrémité', 'Mfz extrême', 'σ', 'Taux'], lignes: tableauPoutres(e, res).map(function (q) { return [q.num + ' (' + q.a + '-' + q.b + ')', a.force.txt(q.No), a.force.txt(q.Ne), a.force.txt(q.To), a.force.txt(q.Te), a.moment.txt(q.Mo), a.moment.txt(q.Me), a.moment.txt(q.M), a.contrainte.txt(q.sigma), fr(100 * q.taux, 0) + ' %']; }) } });
  n.push({ titre: 'Masse', textes: [frCourt(m.masse, 4) + ' kg'] });
  return n;
}
