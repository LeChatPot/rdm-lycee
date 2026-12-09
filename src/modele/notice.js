/* =====================================================================
   Notice de calcul, organisée comme celle de RDM 7 – Flexion :
   données, déplacements nodaux, efforts intérieurs, contraintes,
   actions de liaison. Produit une structure (sans DOM) :
   [{ titre, textes: [..], tableau: { entetes, lignes } }]
   ===================================================================== */
import M from '../moteur/index.js';
import { afficheurs, fr, frCourt } from './nombres.js';
import { longueur, decrireLiaison, decrireCharge, partiesSection, etudeAffichee, nomChargement, chargesDuCas, sigleCas } from './etude.js';
import { phrasePrincipale, phraseMateriaux } from './description.js';

export function construireNotice(e, res) {
  var a = afficheurs(e.unites), n = [];
  var partie = function (titre, textes, entetes, lignes, note) {
    n.push({ titre: titre, textes: textes || [], tableau: entetes ? { entetes: entetes, lignes: lignes } : null, note: note || '' });
  };
  // ---------------- données
  partie('Données – Nœuds', ['Longueur de la poutre : ' + a.x.txt(longueur(e))],
    ['Nœud', 'x (' + a.x.nom + ')'], e.noeuds.map(function (q, i) { return [String(i + 1), a.x.val(q.x)]; }));
  var m = e.materiau;
  partie('Données – Matériau', [
    'Nom : ' + m.nom, 'Module de Young E = ' + fr(m.E / 1e6) + ' MPa', 'Masse volumique ρ = ' + fr(m.rho) + ' kg/m³',
    'Limite élastique = ' + fr(m.sigmaE / 1e6) + ' MPa' + (m.resistance ? ' (' + m.resistance + ')' : '')
  ].concat(m.source ? ['Source : ' + m.source] : []).concat(m.indicatif ? ['Valeur indicative, non normative.'] : [])
    .concat(e.sigmaAdm ? ['Contrainte admissible du cahier des charges = ' + fr(e.sigmaAdm / 1e6) + ' MPa'] : [])
    .concat(e.flecheAdm ? ['Flèche admissible du cahier des charges = L/' + fr(e.flecheAdm)] : []));
  partiesSection(e).forEach(function (q, i, l) {
    var s = M.section(q.section);
    partie('Données – Section droite' + (l.length > 1 ? ', du nœud ' + q.a + ' au nœud ' + q.b : ''), [
      s.description.replace(/(\d)\.(\d)/g, '$1,$2'), 'Aire A = ' + frCourt(s.A * 1e4, 5) + ' cm²', 'Moment quadratique Iz = ' + frCourt(s.Iz * 1e8, 5) + ' cm⁴',
      'Fibre supérieure vy = ' + frCourt(s.vsup * 1e3, 4) + ' mm ; fibre inférieure vy = ' + frCourt(s.vinf * 1e3, 4) + ' mm'
    ]);
  });
  partie('Données – Liaisons', e.liaisons.length ? trier(e, e.liaisons).map(function (l) { return decrireLiaison(e, l); }) : ['Aucune liaison.']);
  if (e.chargement) {
    // cas de charges : chaque cas, puis le chargement calculé (cas seul ou combinaison)
    var brute = e;
    partie('Données – Cas de charges', brute.chargement.cas.map(function (k) {
      var l = chargesDuCas(brute, k.id);
      return 'Cas ' + sigleCas(brute, k) + ' (' + k.nom + ') : ' + (l.length ? l.map(function (c) { return decrireCharge(brute, c, a); }).join(' ; ') : 'aucune charge') + '.';
    }));
    e = etudeAffichee(e);
    partie('Données – Chargement calculé : ' + nomChargement(e), e.charges.length ? e.charges.map(function (c) { return decrireCharge(e, c, a); }).concat(['Coefficients de la norme NF EN 1990 (6.10, 6.14b, 6.16b ; ψ du tableau A1.1).']) : ['Aucune charge.']);
  } else partie('Données – Charges', e.charges.length ? e.charges.map(function (c) { return decrireCharge(e, c, a); }) : ['Aucune charge.']);
  if (!res || res.etat !== 'ok') {
    partie('Résultats', [res ? res.message : 'Calcul non effectué.']);
    return n;
  }
  // ---------------- résultats
  var lignes = [];
  res.noeuds.forEach(function (q) {
    if (q.rotule) {
      lignes.push([q.numero + ' (à gauche de la rotule)', a.x.val(q.x), a.fleche.val(q.v), a.pente.val(q.thG)]);
      lignes.push([q.numero + ' (à droite de la rotule)', a.x.val(q.x), a.fleche.val(q.v), a.pente.val(q.thD)]);
    } else lignes.push([String(q.numero), a.x.val(q.x), a.fleche.val(q.v), a.pente.val(q.thD)]);
  });
  partie('Résultats – Déplacements nodaux', [], ['Nœud', 'x (' + a.x.nom + ')', 'Flèche v (mm)', 'Pente θ (' + a.pente.nom + ')'], lignes);
  partie('Résultats – Flèche maximale', [
    'Vers le bas : ' + a.fleche.txt(res.extrema.v.min) + ' à x = ' + a.x.txt(res.extrema.v.xmin),
    'Vers le haut : ' + a.fleche.txt(res.extrema.v.max) + ' à x = ' + a.x.txt(res.extrema.v.xmax)
  ].concat(res.rapport ? ['Rapport : L/' + res.rapport.n + ' (' + res.rapport.type + ' L = ' + a.x.txt(res.rapport.L) + ')'] : []));
  lignes = [];
  for (var i = 0; i < res.noeuds.length - 1; i++) {
    var o = res.noeuds[i], x = res.noeuds[i + 1], t = (i + 1) + ' – ' + (i + 2);
    lignes.push([t, String(i + 1), a.force.val(o.droite.T), a.moment.val(o.droite.Mf)]);
    lignes.push(['', String(i + 2), a.force.val(x.gauche.T), a.moment.val(x.gauche.Mf)]);
  }
  partie('Résultats – Efforts intérieurs', [], ['Tronçon', 'Nœud', 'Ty (' + a.force.nom + ')', 'Mfz (' + a.moment.nom + ')'], lignes);
  var ext = function (nom, k, f) {
    var q = res.extrema[k];
    return [nom, f.txt(q.max), a.x.txt(q.xmax), f.txt(q.min), a.x.txt(q.xmin)];
  };
  var dev = res.deviee;
  // section en plusieurs matériaux : contrainte de chacun
  var avecMateriaux = function (d, l) { return d.materiaux ? l.concat([phraseMateriaux(d.materiaux, function (v) { return a.contrainte.val(v) + ' ' + a.contrainte.nom; })]) : l; };
  partie('Résultats – Valeurs extrêmes', dev ? avecMateriaux(dev, dev.principal ? ['Flexion déviée : les deux flexions, selon les axes principaux 1 et 2 de la section, sont superposées, puis ramenées à ses axes y et z.', phrasePrincipale(dev.principal)] : ['Flexion déviée : les deux flexions, selon les axes y et z de la section, sont superposées.']) : [], ['Grandeur', 'Maximum', 'à x =', 'Minimum', 'à x ='], dev ? [
    ext('Flèche totale f', 'f', a.fleche), ext('Effort tranchant Ty', 'T', a.force), ext('Effort tranchant Tz', 'Tz', a.force),
    ext('Moment fléchissant Mfz', 'Mf', a.moment), ext('Moment fléchissant Mfy', 'My', a.moment), ext('Contrainte maximale |σ|', 'sDev', a.contrainte)
  ] : [
    ext('Effort tranchant Ty', 'T', a.force), ext('Moment fléchissant Mfz', 'Mf', a.moment),
    ext('Contrainte σ, fibre supérieure', 'sSup', a.contrainte), ext('Contrainte σ, fibre inférieure', 'sInf', a.contrainte)
  ]);
  var val = function (v, f) { return v === null || v === undefined ? '—' : f.val(v); };
  lignes = res.noeuds.filter(function (q) { return q.reaction; }).map(function (q) {
    var R = q.reaction;
    return dev ? [String(q.numero), a.x.val(q.x), val(R.Fy, a.force), val(R.Fz, a.force), val(R.Mz, a.moment), val(R.My, a.moment)]
      : [String(q.numero), a.x.val(q.x), val(R.Fy, a.force), val(R.Mz, a.moment)];
  });
  partie('Résultats – Actions de liaison', [], dev ? ['Nœud', 'x (' + a.x.nom + ')', 'Fy verticale (' + a.force.nom + ')', 'Fz horizontale (' + a.force.nom + ')', 'Mz (' + a.moment.nom + ')', 'My (' + a.moment.nom + ')']
    : ['Nœud', 'x (' + a.x.nom + ')', 'Fy (' + a.force.nom + ')', 'Mz (' + a.moment.nom + ')'], lignes);
  var equilibre = function (q, plan) {
    return [plan + 'Σ actions de liaison = ' + a.force.txt(q.sommeReactionsF) + ' ; Σ charges = ' + a.force.txt(q.sommeChargesF) + ' ; somme = ' + a.force.txt(nul(q.sommeF, q.sommeChargesF)),
      plan + 'Σ moments au nœud 1 : liaisons ' + a.moment.txt(q.sommeReactionsM) + ' ; charges ' + a.moment.txt(q.sommeChargesM) + ' ; somme = ' + a.moment.txt(nul(q.sommeM, q.sommeChargesM))];
  };
  partie('Vérification de l\'équilibre', dev ? equilibre(res.equilibre, dev.principal ? 'Selon l’axe principal 1 : ' : 'Selon y de la section : ').concat(equilibre(dev.equilibre2, dev.principal ? 'Selon l’axe principal 2 : ' : 'Selon z de la section : ')) : equilibre(res.equilibre, ''));
  return n;
}
function nul(v, ref) { return Math.abs(v) <= 1e-6 * Math.max(1, Math.abs(ref)) ? 0 : v; }
function trier(e, liste) {
  var rang = {}; e.noeuds.forEach(function (n, i) { rang[n.id] = i; });
  return liste.slice().sort(function (a, b) { return rang[a.noeud] - rang[b.noeud]; });
}
