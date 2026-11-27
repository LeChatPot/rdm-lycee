/* =====================================================================
   Page Ossatures – petites boîtes de dialogue (Entrée = OK, Échap = Annuler).
   ===================================================================== */
import { $, html } from '../interface/base.js';
import { envoyerVersSections } from '../interface/vers_section.js';
import { ouvrirBoite, champ, lire } from '../interface/boite.js';
import { liste, boiteChoixMateriau, boiteChoixSection } from '../interface/choix_section.js';
import { tableauAB } from '../interface/tableau_ab.js';
import {
  ossatureVide, ajouterNoeudOss, deplacerNoeudOss, noeudSurPoutre, poutreOss, longueurPoutre, numNoeud, numPoutre, noeudOss, poserSectionOss, poserMateriauOss, materiauOssature,
  LIAISONS_OSSATURE, poserLiaisonOss, DIRECTIONS, poserForceOss, poserTravee, poserRepartieOss, poserTemperature, ajouterCas, supprimerCas, activerCas, poserCombinaison, supprimerCombinaison, texteCombinaison, casOss
} from './etude.js';
import { MODELES_OSSATURE, EXEMPLES_OSSATURE, CHOIX_PIEDS } from './modeles.js';
import { valeurPoutre, allongement } from './calcul.js';

const uniteLongueur = app => ({ nom: app.etude.unites.longueur, k: D.UNITES.longueur[app.etude.unites.longueur].k });
const uniteForce = app => ({ nom: app.etude.unites.force, k: D.UNITES.force[app.etude.unites.force].k });
function optionnel(b, nom, libelle, k) { return b.querySelector('[name=' + nom + ']').value.trim() === '' ? 0 : lire(b, nom, libelle) * k; }
const net = v => +v.toPrecision(12);

/* ---------------- nouvelle étude ---------------- */
export function boiteNouvelleOss(app) {
  let cle = '';
  const zone = html('div', { class: 'parametres' }), l = html('div', { class: 'bibliotheque', role: 'group', 'aria-label': 'Ossatures toutes prêtes' });
  const b = ouvrirBoite({
    id: 'nouvelle', titre: 'Nouvelle étude', large: true,
    corps: [champ('titre', 'Nom de l\'étude (facultatif)', ''), html('div', { class: 'deux' }, l, zone), html('p', { class: 'aide' }, 'Ossature plane. Pour une ossature spatiale ou un plancher : ', html('a', { href: /^RDM_Lycee_/.test(location.pathname.split('/').pop()) ? 'RDM_Lycee_Ossatures_3D.html' : 'ossatures_3d.html', id: 'lien3d' }, 'page Ossatures 3D'), '.')],
    valider: bo => {
      const titre = bo.querySelector('[name=titre]').value.trim(), m = MODELES_OSSATURE.find(q => q.cle === cle), u = app.etude.unites;
      let v;
      if (m) {
        const p = {};
        m.params.forEach(([k, lib, , unite, regles]) => { p[k] = lire(bo, k, lib, regles || { positif: true }); if (unite === 'm' && p[k] > 1e4) throw new Error(lib + ' : les longueurs sont en mètres.'); });
        if (m.pieds) p.pieds = bo.querySelector('[name=pieds]').value;
        const faux = m.verifier && m.verifier(p);
        if (faux) throw new Error(faux);
        v = m.creer(p);
      } else v = ossatureVide();
      v.titre = titre; v.unites = u; v.reference = app.etude.reference;
      app.remplacer(v);
      if (!m) app.ouvrirPalette('noeuds');
    }
  });
  const montrer = () => {
    l.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.modele === cle));
    const m = MODELES_OSSATURE.find(q => q.cle === cle);
    zone.replaceChildren(...(m ? m.params.map(([k, lib, def, u]) => champ(k, lib, D.pourChamp(def), u)).concat(m.pieds ? [liste('pieds', 'Pieds', Object.entries(CHOIX_PIEDS), 'encastrement')] : [], [html('p', { class: 'aide' }, 'Section d\'exemple : change-la dans l\'étape Sections. Les nœuds et les poutres restent modifiables.')])
      : [html('p', { class: 'aide' }, 'Dessin vide : tu places les nœuds un par un, puis tu les relies.')]));
  };
  [['', 'Dessin vide (je place les nœuds)']].concat(MODELES_OSSATURE.map(m => [m.cle, m.nom])).forEach(([k, n]) => l.append(html('button', { type: 'button', 'data-modele': k, 'data-action': 'modele', onclick: () => { cle = k; montrer(); } }, n)));
  montrer();
  b.querySelector('[data-modele=""]').focus();
}
export function boiteExemplesOss(app) {
  const b = ouvrirBoite({ id: 'exemples', titre: 'Exemples', large: true, sansOK: true, corps: [html('div', { class: 'bibliotheque' }, EXEMPLES_OSSATURE.map((x, i) => html('button', { type: 'button', 'data-exemple': i, onclick: () => { b.close(); app.remplacer(x.creer()); app.signaler(x.attendu, 'info'); } }, html('span', {}, x.nom, html('br'), html('small', {}, x.attendu))))), html('p', { class: 'aide' }, 'L\'exemple remplace l\'étude en cours (Ctrl+Z pour revenir).')] });
}

/* ---------------- nœuds ---------------- */
export function boiteNoeudOss(app, id) {
  const u = uniteLongueur(app), n = id && noeudOss(app.etude, id);
  ouvrirBoite({
    id: 'noeud', titre: id ? 'Modifier le nœud ' + numNoeud(app.etude, id) : 'Ajouter un nœud', corps: [champ('x', 'x (vers la droite)', n ? D.pourChamp(n.x / u.k) : '', u.nom, { autofocus: true }), champ('y', 'y (vers le haut)', n ? D.pourChamp(n.y / u.k) : '', u.nom)],
    valider: bo => { const x = net(lire(bo, 'x', 'x') * u.k), y = net(lire(bo, 'y', 'y') * u.k); app.modifier(e => { if (id) deplacerNoeudOss(e, id, x, y); else ajouterNoeudOss(e, x, y); }); }
  });
}
export function boiteNoeudSurPoutre(app, idPoutre) {
  const u = uniteLongueur(app), p = poutreOss(app.etude, idPoutre), L = longueurPoutre(app.etude, p);
  ouvrirBoite({ id: 'noeudSurPoutre', titre: 'Nœud sur la poutre ' + numPoutre(app.etude, idPoutre), corps: [champ('d', 'Distance au nœud ' + numNoeud(app.etude, p.a), D.pourChamp(+(L / 2 / u.k).toPrecision(6)), u.nom, { autofocus: true }), html('p', { class: 'aide' }, 'Longueur de la poutre : ' + app.aff.x.txt(L) + '.')],
    valider: bo => { const d = net(lire(bo, 'd', 'distance') * u.k); app.modifier(e => noeudSurPoutre(e, idPoutre, d)); } });
}

/* ---------------- sections, matériaux ---------------- */
/** Lit « 1, 3-5 » ; retourne null pour toutes les poutres. */
export function lirePoutres(t, n) {
  t = t.trim().toLowerCase();
  if (!t || t === 'toutes') return null;
  const l = [];
  t.split(/[,;\s]+/).filter(Boolean).forEach(q => {
    const m = /^(\d+)(?:-(\d+))?$/.exec(q), a = m && +m[1], b = m && +(m[2] || m[1]);
    if (!m || a < 1 || b > n || a > b) throw new Error('Poutres : écris « toutes », ou des numéros entre 1 et ' + n + ', comme 1, 3-5.');
    for (let i = a; i <= b; i++) if (!l.includes(i)) l.push(i);
  });
  return l;
}
function champPoutres(app, ids) { return champ('poutres', 'Poutres concernées (« toutes », ou 1, 3-5)', ids ? ids.map(i => numPoutre(app.etude, i)).join(', ') : 'toutes'); }
function poutresLues(app, bo) {
  const c = bo.querySelector('[name=poutres]');
  try { const l = lirePoutres(c.value, app.etude.poutres.length); return l && l.map(i => app.etude.poutres[i - 1].id); } catch (err) { err.champ = c; throw err; }
}
export function boiteSectionOss(app, ids) {
  const p = ids ? poutreOss(app.etude, ids[0]) : app.etude.poutres[0];
  boiteChoixSection({ section: p && p.section, avant: champPoutres(app, ids), valider: (d, bo) => { const q = poutresLues(app, bo); app.modifier(e => poserSectionOss(e, d, q)); } });
}
export function boiteMateriauOss(app, ids) {
  const p = ids ? poutreOss(app.etude, ids[0]) : app.etude.poutres[0];
  boiteChoixMateriau({ materiau: p ? p.materiau : app.etude.defaut.materiau, biblio: materiauOssature, alpha: true, avant: champPoutres(app, ids), valider: (m, bo) => { const q = poutresLues(app, bo); app.modifier(e => poserMateriauOss(e, m, q)); } });
}

/* ---------------- liaisons, charges ---------------- */
/** Liaison à valeur : la valeur d'abord, comme dans RDM 7. */
export function boiteValeurLiaisonOss(type, suite, v0) {
  const d = LIAISONS_OSSATURE[type];
  ouvrirBoite({ id: 'valeurLiaison', titre: d.nom, corps: [champ('v', d.grandeur, v0 === undefined ? '' : D.pourChamp(+(v0 / d.k).toPrecision(9)), d.unite, { autofocus: true })], valider: bo => suite(lire(bo, 'v', d.grandeur, d.regles) * d.k) });
}
export function boiteModifierLiaison(app, l) { boiteValeurLiaisonOss(l.type, v => app.modifier(e => poserLiaisonOss(e, l.noeud, l.type, v)), l.valeur); }
function champsForce(app, c, local) {
  const f = uniteForce(app), v = k => (c && c[k] ? D.pourChamp(c[k] / f.k) : '');
  return [champ('Fx', local ? 'Fx (vers la droite, ou X)' : 'Fx (vers la droite)', v('Fx'), f.nom, { autofocus: true }), champ('Fy', local ? 'Fy (vers le haut, ou Y)' : 'Fy (vers le haut)', v('Fy'), f.nom), champ('Mz', 'Couple Mz (sens trigonométrique)', v('Mz'), f.nom + '·m')];
}
function lireForce(app, bo) {
  const f = uniteForce(app), v = { Fx: optionnel(bo, 'Fx', 'Fx', f.k), Fy: optionnel(bo, 'Fy', 'Fy', f.k), Mz: optionnel(bo, 'Mz', 'Mz', f.k) };
  if (!v.Fx && !v.Fy && !v.Mz) { const err = new Error('Écris au moins une composante.'); err.champ = bo.querySelector('[name=Fx]'); throw err; }
  return v;
}
const AIDE_FORCE = 'Laisse vide une composante nulle. Vers le bas : Fy négatif.';
export function boiteForceOss(app, suite, c) { ouvrirBoite({ id: 'force', titre: 'Force sur un nœud', corps: champsForce(app, c).concat(html('p', { class: 'aide' }, AIDE_FORCE)), valider: bo => suite(lireForce(app, bo)) }); }
export function boiteModifierForce(app, c) { boiteForceOss(app, v => app.modifier(e => { activerCas(e, casDe(e, c.id)); poserForceOss(e, c.noeud, v); }), c); }
function casDe(e, id) { return e.cas.find(k => k.charges.some(q => q.id === id)).id; }
export function boiteTravee(app, suite, c) {
  const u = uniteLongueur(app);
  ouvrirBoite({ id: 'travee', titre: 'Force sur une poutre', corps: champsForce(app, c, true).concat([liste('repere', 'Repère', [['global', 'x, y (celui du dessin)'], ['local', 'X, Y de la poutre']], c ? c.repere : 'global'), champ('d', 'Distance à l\'origine de la poutre', c ? D.pourChamp(+(c.d / u.k).toPrecision(9)) : '', u.nom), html('p', { class: 'aide' }, 'L\'origine d\'une poutre est son premier nœud. Laisse la distance vide pour le milieu. ' + AIDE_FORCE)]),
    valider: bo => suite(Object.assign(lireForce(app, bo), { repere: bo.querySelector('[name=repere]').value, d: bo.querySelector('[name=d]').value.trim() === '' ? null : lire(bo, 'd', 'distance', { min: 0 }) * u.k })) });
}
export function boiteRepartieOss(app, suite, c) {
  const u = uniteLongueur(app), f = uniteForce(app), v = k => (c && c[k] !== null ? D.pourChamp(+(c[k] / (k[0] === 'q' ? f.k : u.k)).toPrecision(9)) : '');
  ouvrirBoite({
    id: 'repartie', titre: 'Charge répartie sur une poutre', corps: [champ('q1', 'Valeur à l\'origine', v('q1'), f.nom + '/m', { autofocus: true }), champ('q2', 'Valeur à l\'extrémité (vide : uniforme)', c && c.q2 !== c.q1 ? v('q2') : '', f.nom + '/m'),
      liste('dir', 'Direction', Object.entries(DIRECTIONS).map(([k, d]) => [k, d.nom]), c ? c.dir : 'y'),
      html('details', { class: 'montants', open: !!(c && c.x1 !== null) }, html('summary', {}, 'Sur une partie de la poutre'), champ('x1', 'Début (depuis l\'origine)', c ? v('x1') : '', u.nom), champ('x2', 'Fin', c ? v('x2') : '', u.nom)),
      html('p', { class: 'aide' }, 'Vers le bas ou vers la gauche : valeur négative.')],
    valider: bo => {
      const q1 = lire(bo, 'q1', 'valeur à l\'origine') * f.k, t = n => bo.querySelector('[name=' + n + ']').value.trim() !== '', q2 = t('q2') ? lire(bo, 'q2', 'valeur à l\'extrémité') * f.k : q1;
      if (t('x1') !== t('x2')) { const err = new Error('Donne le début et la fin de la partie chargée.'); err.champ = bo.querySelector(t('x1') ? '[name=x2]' : '[name=x1]'); throw err; }
      if (!q1 && !q2) { const err = new Error('La charge est nulle.'); err.champ = bo.querySelector('[name=q1]'); throw err; }
      suite({ q1, q2, dir: bo.querySelector('[name=dir]').value, x1: t('x1') ? lire(bo, 'x1', 'début', { min: 0 }) * u.k : null, x2: t('x2') ? lire(bo, 'x2', 'fin', { positif: true }) * u.k : null });
    }
  });
}
export function boiteModifierCharge(app, c) {
  if (c.type === 'force') boiteModifierForce(app, c);
  else if (c.type === 'travee') boiteTravee(app, v => app.modifier(e => { activerCas(e, casDe(e, c.id)); poserTravee(e, c.poutre, Object.assign(v, { d: v.d === null ? longueurPoutre(e, poutreOss(e, c.poutre)) / 2 : v.d }), c.id); }), c);
  else if (c.type === 'repartie') boiteRepartieOss(app, v => app.modifier(e => { activerCas(e, casDe(e, c.id)); poserRepartieOss(e, c.poutre, v, c.id); }), c);
  else if (c.type === 'temperature') boiteTemperature(app, v => app.modifier(e => { activerCas(e, casDe(e, c.id)); poserTemperature(e, c.poutre, v); }), c);
  else boitePesanteurOss(app);
}
export function boiteTemperature(app, suite, c) { ouvrirBoite({ id: 'temperature', titre: 'Variation de température', corps: [champ('dT', 'Variation ΔT', c ? D.pourChamp(c.dT) : '', '°C', { autofocus: true })], valider: bo => suite(lire(bo, 'dT', 'ΔT', { nonNul: true })) }); }
export function boitePesanteurOss(app) { ouvrirBoite({ id: 'pesanteur', titre: 'Poids propre', corps: [champ('g', 'Pesanteur g', D.pourChamp(app.etude.g), 'm/s²', { autofocus: true }), html('p', { class: 'aide' }, 'RDM 7 prend g = 10 m/s² par défaut.')], valider: bo => { const g = lire(bo, 'g', 'g', { positif: true }); app.modifier(e => { e.g = g; }); } }); }

export function boiteMasse(app, surNoeud, suite, v0) { ouvrirBoite({ id: 'masse', titre: surNoeud ? 'Masse sur un nœud' : 'Masse répartie sur une poutre', corps: [champ('m', surNoeud ? 'Masse' : 'Masse par mètre', v0 ? D.pourChamp(v0) : '', surNoeud ? 'kg' : 'kg/m', { autofocus: true }), html('p', { class: 'aide' }, 'Les masses ne servent qu\'aux modes propres. La masse des poutres est toujours comptée.')], valider: bo => suite(lire(bo, 'm', 'masse', { positif: true })) }); }

/* ---------------- cas de charges et combinaisons ---------------- */
export function boiteCas(app) {
  const b = ouvrirBoite({ id: 'cas', titre: 'Cas de charges et combinaisons', large: true, sansOK: true, corps: [html('div', { id: 'listeCas' })] });
  const refaire = f => { try { app.modifier(f); remplir(); } catch (err) { b.querySelector('.erreur').textContent = err.message; } };
  function remplir() {
    const e = app.etude, z = b.querySelector('#listeCas');
    b.querySelector('.erreur').textContent = '';
    z.replaceChildren(
      html('table', { class: 'tableCas' }, html('caption', {}, 'Cas de charges'), html('tbody', {}, e.cas.map(c => html('tr', {},
        html('td', {}, html('label', {}, html('input', { type: 'radio', name: 'actif', value: c.id, checked: c.id === e.casActif, onchange: () => refaire(q => activerCas(q, c.id)) }), ' actif')),
        html('td', {}, html('input', { value: c.nom, 'aria-label': 'Nom du cas', 'data-cas': c.id, onchange: ev => { const v = ev.currentTarget.value.trim(); if (v) refaire(q => { casOss(q, c.id).nom = v; }); } })),
        html('td', {}, c.charges.length + (c.charges.length > 1 ? ' charges' : ' charge')), html('td', {}, html('button', { type: 'button', disabled: e.cas.length < 2, onclick: () => refaire(q => supprimerCas(q, c.id)) }, 'Supprimer')))))),
      html('button', { type: 'button', id: 'ajouterCas', onclick: () => refaire(q => ajouterCas(q)) }, 'Ajouter un cas de charges'),
      html('table', { class: 'tableCas' }, html('caption', {}, 'Combinaisons'), html('tbody', {}, e.combinaisons.map(c => html('tr', {}, html('td', {}, c.nom), html('td', {}, texteCombinaison(e, c)), html('td', {}, html('button', { type: 'button', onclick: () => boiteCombinaison(app, c) }, 'Modifier')), html('td', {}, html('button', { type: 'button', onclick: () => refaire(q => supprimerCombinaison(q, c.id)) }, 'Supprimer')))))),
      html('button', { type: 'button', id: 'ajouterCombinaison', onclick: () => boiteCombinaison(app) }, 'Ajouter une combinaison'),
      html('p', { class: 'aide' }, 'Les charges que tu poses vont dans le cas actif. Une combinaison additionne des cas avec des coefficients, par exemple 1,35 × permanentes + 1,5 × exploitation.'));
  }
  remplir();
}
export function boiteCombinaison(app, c) {
  const e = app.etude;
  ouvrirBoite({ id: 'combinaison', titre: c ? 'Modifier la combinaison' : 'Nouvelle combinaison', corps: [champ('nom', 'Nom (facultatif)', c ? c.nom : '')].concat(e.cas.map((k, i) => champ('c' + i, 'Coefficient de « ' + k.nom + ' »', c && c.coefs[k.id] ? D.pourChamp(c.coefs[k.id]) : '', '×', i ? {} : { autofocus: true }))),
    valider: bo => { const v = {}; e.cas.forEach((k, i) => { v[k.id] = optionnel(bo, 'c' + i, 'coefficient', 1); }); app.modifier(q => poserCombinaison(q, bo.querySelector('[name=nom]').value, v, c && c.id)); } });
}

/* ---------------- résultats ---------------- */
export function boiteResultatPoutre(app, idPoutre) {
  const e = app.etude, i = numPoutre(e, idPoutre) - 1, r = app.res.res, L = r.poutres[i].L, u = uniteLongueur(app), a = app.aff, x = r.extremes[i], p = poutreOss(e, idPoutre);
  const zone = html('tbody', {}), n = D.frCourt;
  const ligne = (nom, xx, cote) => { const v = valeurPoutre(r, i, xx, cote); return html('tr', {}, [nom, a.x.txt(xx), a.force.txt(v.N), a.force.txt(v.T), a.moment.txt(v.M), a.contrainte.txt(v.sSup), a.contrainte.txt(v.sInf), n(v.ug * 1000, 4) + ' mm', n(v.vg * 1000, 4) + ' mm'].map((t, k) => html(k ? 'td' : 'th', {}, t))); };
  const b = ouvrirBoite({ id: 'resultatPoutre', titre: 'Résultats de la poutre ' + (i + 1) + ' (nœuds ' + numNoeud(e, p.a) + ' à ' + numNoeud(e, p.b) + ')', large: true, sansOK: true,
    corps: [html('div', { class: 'defile' }, html('table', { class: 'resultatsPoutre' }, html('thead', {}, html('tr', {}, ['', 'X', 'N', 'Ty', 'Mfz', 'σ sup', 'σ inf', 'u', 'v'].map(t => html('th', { scope: 'col' }, t)))), zone)),
      champ('x', 'Valeur en un point, à la distance X de l\'origine', '', u.nom, { autofocus: true }), html('p', { class: 'aide' }, 'N positif : traction. Allongement : ' + n(allongement(r, i) * 1000, 4) + ' mm.')] });
  // section étudiée : au point écrit, sinon là où la contrainte est la plus grande
  function lieu() {
    const v = D.lireNombre(b.querySelector('[name=x]').value);
    if (v !== null && v * u.k >= 0 && v * u.k <= L * (1 + 1e-9)) return Math.min(v * u.k, L);
    const s = q => { const z = valeurPoutre(r, i, q); return Math.max(Math.abs(z.sSup), Math.abs(z.sInf)); };
    return [0, L, x.M.xmax, x.M.xmin].reduce((m, q) => (s(q) > s(m) * (1 + 1e-9) ? q : m));
  }
  const bouton = html('button', { type: 'button', 'data-action': 'versSections', onclick: () => { const q = lieu(), v = valeurPoutre(r, i, q); b.close(); envoyerVersSections({ section: p.section, efforts: { N: v.N, Ty: v.T, Mz: v.M }, origine: 'Ossatures' + (e.titre ? ', ' + e.titre : '') + ', poutre ' + (i + 1) + ', X = ' + a.x.txt(q) }, app.signaler); } });
  b.querySelector('.corps').append(html('p', {}, bouton));
  function remplir() {
    bouton.textContent = 'Contraintes dans la section (X = ' + a.x.txt(lieu()) + ')';
    const l = [ligne('Origine', 0, 'd'), ligne('Extrémité', L, 'g')], mi = [['Mf maximal', x.M.max, x.M.xmax], ['Mf minimal', x.M.min, x.M.xmin]].filter(q => q[2] > 1e-6 * L && q[2] < L * (1 - 1e-6)).map(q => ligne(q[0], q[2]));
    const v = D.lireNombre(b.querySelector('[name=x]').value);
    zone.replaceChildren(...l.slice(0, 1), ...mi, ...l.slice(1), ...(v !== null && v * u.k >= 0 && v * u.k <= L * (1 + 1e-9) ? [ligne('Point', Math.min(v * u.k, L))] : []));
  }
  b.querySelector('[name=x]').addEventListener('input', remplir);
  remplir();
}
export function boiteComparaisonOss(app, lignes, noms) {
  ouvrirBoite({ id: 'comparaison', titre: 'Comparaison A / B', large: true, sansOK: true, corps: [tableauAB(lignes, noms[0], noms[1], D.texteEcart, false), html('p', { class: 'bilanAB' }, D.bilanCriteres(lignes, 'A', 'B')), html('p', { class: 'aide' }, 'Pour chaque critère, la meilleure valeur est encadrée. Écart de moins de 2 % : presque égal.')] });
  if (!$('#boite').open) app.signaler('', 'info');
}
