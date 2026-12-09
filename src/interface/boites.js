/* =====================================================================
   Interface – petites boîtes de dialogue (Entrée = OK, Échap = Annuler).
   Chaque boîte appelle app.modifier(...) : le dessin et le calcul suivent.
   ===================================================================== */
import { $, html } from './base.js';
import { envoyerVersSections } from './vers_section.js';
import { ouvrirBoite, champ, lire } from './boite.js';
import { liste, boiteChoixMateriau, boiteChoixSection } from './choix_section.js';

/* ---------------- Nouvelle étude, abscisses ---------------- */
function tableauAbscisses(b, n, valeurs, unite) {
  const z = b.querySelector('#abscisses');
  z.innerHTML = '';
  for (let i = 0; i < n; i++) z.append(champ('x' + i, 'Nœud ' + (i + 1), valeurs[i], unite));
}
function choixUnite(u) {
  return html('div', { class: 'choix' }, html('span', {}, 'Abscisses en'),
    ['m', 'cm', 'mm'].map(k => html('label', {}, html('input', { type: 'radio', name: 'unite', value: k, checked: k === u }), k)));
}
export function boiteNouvelleEtude(app) {
  const u0 = app.etude.unites.longueur;
  const corps = [
    champ('titre', 'Nom de l\'étude (facultatif)', ''),
    champ('nombre', 'Nombre de nœuds', '2', undefined, { autofocus: true, inputmode: 'numeric' }),
    choixUnite(u0), html('div', { id: 'abscisses' })
  ];
  const b = ouvrirBoite({
    id: 'nouvelle', titre: 'Nouvelle étude', corps,
    valider: bo => {
      const n = lire(bo, 'nombre', 'Nombre de nœuds', { entier: true, min: 2, max: 200 });
      const u = bo.querySelector('[name=unite]:checked').value, k = D.UNITES.longueur[u].k, xs = [];
      for (let i = 0; i < n; i++) xs.push(nettoyer(lire(bo, 'x' + i, 'abscisse du nœud ' + (i + 1)) * k));
      const titre = bo.querySelector('[name=titre]').value.trim();
      app.modifier(e => {
        const v = D.etudeVide();
        v.unites = Object.assign({}, e.unites, { longueur: u });
        v.titre = titre;
        D.creerNoeuds(v, xs);
        Object.assign(e, v);
      });
      app.montrerVue('modele'); app.choisirOutil(null); app.fermerPalette();
    }
  });
  const nb = b.querySelector('[name=nombre]');
  const valeurs = () => Array.from(b.querySelectorAll('#abscisses input')).map(c => c.value);
  const unite = () => b.querySelector('[name=unite]:checked').value;
  const maj = () => {
    const n = D.lireNombre(nb.value);
    if (n >= 2 && n <= 200 && Math.round(n) === n) { const v = valeurs(); if (!v.length) v[0] = '0'; tableauAbscisses(b, n, v, unite()); }
  };
  nb.addEventListener('input', maj);
  b.querySelectorAll('[name=unite]').forEach(r => r.addEventListener('change', maj));
  // Entrée dans « Nombre de nœuds » : passer à la première abscisse vide
  nb.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter') return;
    const vide = Array.from(b.querySelectorAll('#abscisses input')).find(c => c.value.trim() === '');
    if (vide) { b.dataset.entree = 'non'; vide.focus(); }
  });
  maj();
}
function nettoyer(x) { return +x.toPrecision(12); }

export function boiteAbscisses(app) {
  const e = app.etude, u = e.unites.longueur, k = D.UNITES.longueur[u].k;
  const b = ouvrirBoite({
    id: 'abscisses', titre: 'Abscisses des nœuds', corps: [html('div', { id: 'abscisses' })],
    valider: bo => {
      const xs = e.noeuds.map((n, i) => nettoyer(lire(bo, 'x' + i, 'abscisse du nœud ' + (i + 1)) * k));
      app.modifier(q => D.modifierAbscisses(q, xs));
    }
  });
  tableauAbscisses(b, e.noeuds.length, e.noeuds.map(n => D.pourChamp(n.x / k)), u);
  b.querySelector('input').focus();
}
/** Ajouter un nœud (abscisse proposée) ou modifier l'abscisse d'un nœud. */
export function boiteNoeud(app, { id, x }) {
  const u = app.etude.unites.longueur, k = D.UNITES.longueur[u].k;
  ouvrirBoite({
    id: 'noeud', titre: id ? 'Modifier le nœud ' + D.numero(app.etude, id) : 'Ajouter un nœud',
    corps: [champ('x', 'Abscisse', D.pourChamp(x / k), u, { autofocus: true })],
    valider: bo => {
      const v = nettoyer(lire(bo, 'x', 'abscisse') * k);
      app.modifier(e => { if (id) D.deplacerNoeud(e, id, v); else D.ajouterNoeud(e, v); });
    }
  });
}

/* ---------------- Matériau, section droite ---------------- */
export function boiteMateriau(app) {
  // contrainte admissible du cahier des charges (ex. 200 MPa) : facultative, gardée si on change de matériau
  const adm = html('div', { class: 'admissible' }, champ('sigmaAdm', 'Contrainte admissible (facultatif)', app.etude.sigmaAdm ? D.pourChamp(app.etude.sigmaAdm / 1e6) : '', 'MPa'),
    html('p', { class: 'aide' }, 'Valeur du cahier des charges. Si elle est remplie, la barre de résultats compare la contrainte à cette valeur au lieu de la limite du matériau.'),
    champ('flecheAdm', 'Flèche admissible (facultatif) : L /', app.etude.flecheAdm ? D.pourChamp(app.etude.flecheAdm) : '', ''),
    html('p', { class: 'aide' }, 'Par exemple 300 pour L/300. La barre de résultats compare la flèche de chaque travée à sa portée divisée par ce nombre.'));
  boiteChoixMateriau({ materiau: app.etude.materiau, apres: adm, valider: (m, bo) => {
    const s = bo.querySelector('[name=sigmaAdm]').value.trim() === '' ? null : lire(bo, 'sigmaAdm', 'Contrainte admissible', { positif: true }) * 1e6;
    const n = bo.querySelector('[name=flecheAdm]').value.trim() === '' ? null : lire(bo, 'flecheAdm', 'Flèche admissible', { positif: true });
    app.modifier(e => { e.materiau = m; D.poserContrainteAdmissible(e, s); D.poserFlecheAdmissible(e, n); });
  } });
}
export function boiteSection(app) {
  const s0 = app.etude.section, nd = app.etude.noeuds, choixNoeuds = nd.map((q, i) => [q.id, 'nœud ' + (i + 1) + '  (x = ' + app.aff.x.txt(q.x) + ')']);
  // comme dans RDM 7 : la première section va à toute la poutre, les suivantes du nœud origine au nœud extrémité
  const portee = nd.length > 2 && s0 ? html('div', { class: 'portee' }, liste('de', 'Du', choixNoeuds, nd[0].id), liste('a', 'au', choixNoeuds, nd[nd.length - 1].id)) : null;
  // flexion déviée : inclinaison de la section par rapport à la verticale (panne de toiture)
  const incl = html('div', { class: 'inclinaison' }, champ('alpha', 'Inclinaison de la section α', D.pourChamp(app.etude.orientation || 0), '°'),
    html('p', { class: 'aide' }, 'α = 0 : la section est droite. Panne de toiture : α = pente du toit. Si α n\'est pas nul, la flexion est déviée : la poutre est calculée selon les deux axes de la section.'));
  boiteChoixSection({ section: s0, avant: portee, apres: incl, valider: (d, bo) => {
    const v = n => (portee ? bo.querySelector('[name=' + n + ']').value : undefined), a = lire(bo, 'alpha', 'Inclinaison α');
    if (a < -90 || a > 90) { const err = new Error('L\'inclinaison doit être comprise entre −90° et 90°.'); err.champ = bo.querySelector('[name=alpha]'); throw err; }
    app.modifier(e => { D.poserSection(e, d, v('de'), v('a')); D.poserOrientation(e, a); });
  } });
}

/* ---------------- Optimiser ---------------- */
export function boiteOptimiser(app) {
  const e = app.etude, a = app.aff, L = D.longueur(e), T = D.TYPES_OPTIMISER;
  let type = e.section && e.section.type === 'profil' ? e.section.nom.split(' ')[0] : (e.section && T[e.section.type] ? e.section.type : 'IPE'), trouve = null;
  const types = html('div', { class: 'bibliotheque', role: 'group', 'aria-label': 'Type de section' }), fixes = html('div', {}), sortie = html('div', { id: 'resultatOptimiser', role: 'status' });
  const b = ouvrirBoite({
    id: 'optimiser', titre: 'Optimiser la section droite', large: true,
    corps: [html('div', { class: 'deux' }, types, html('div', {},
      champ('sigma', 'Contrainte maximale admise', D.pourChamp(e.materiau.sigmaE / 1e6), 'MPa'), champ('fleche', 'Flèche maximale admise (facultatif)', '', 'mm'), champ('pente', 'Pente maximale admise (facultatif)', '', a.pente.nom), fixes,
      html('p', { class: 'aide' }, 'Repère : L/300 = ' + D.frCourt(L / 300 * 1000, 4) + ' mm. La section trouvée est la plus petite qui respecte toutes les limites, pour toute la poutre.'), sortie))],
    boutons: [html('button', { type: 'button', 'data-action': 'calculer', onclick: () => calculer() }, 'Calculer')],
    valider: () => { if (!trouve) calculer(); if (!trouve) throw new Error('Aucune section trouvée.'); app.modifier(q => D.poserSection(q, trouve.section)); }
  });
  b.querySelector('[data-action=ok]').textContent = 'Appliquer';
  const nombre = (n, lib, k) => (b.querySelector('[name=' + n + ']').value.trim() === '' ? 0 : lire(b, n, lib, { positif: true }) * k);
  function calculer() {
    trouve = null; sortie.replaceChildren();
    try {
      const lim = { sigma: nombre('sigma', 'Contrainte', 1e6), fleche: nombre('fleche', 'Flèche', 1e-3), pente: nombre('pente', 'Pente', a.pente.k) }, f = {};
      T[type].fixes && T[type].fixes.forEach(([k, lib]) => { f[k] = lire(b, k, lib, { positif: true }); });
      trouve = D.optimiser(e, type, lim, f);
      const s = M.section(trouve.section), v = trouve.valeurs, l = [['Section trouvée', s.description.replace(/(\d)\.(\d)/g, '$1,$2')], ['Contrainte', a.contrainte.txt(v.sigma)], ['Flèche', D.frCourt(v.fleche * 1000, 4) + ' mm'], ['Masse', D.frCourt(v.masse, 3) + ' kg']];
      Object.keys(trouve.parCritere).forEach(k => l.push([T[type].libelle + ' pour la ' + D.CRITERES_OPTIMISER[k], D.fr(trouve.parCritere[k], 2) + ' mm']));
      if (trouve.precedent) l.push([trouve.precedent.nom + ' ne convient pas', trouve.precedent.depasse.map(k => D.CRITERES_OPTIMISER[k]).join(', ') + ' dépassée']);
      sortie.append(html('table', { class: 'caracteristiques' }, l.map(q => html('tr', {}, html('th', {}, q[0]), html('td', {}, q[1])))));
    } catch (err) { sortie.append(html('p', { class: 'erreur' }, err.message)); if (err.champ) err.champ.focus(); }
  }
  function afficherType() {
    types.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.type === type));
    fixes.replaceChildren(...(T[type].fixes || []).map(([k, lib, d]) => champ(k, lib, D.pourChamp(e.section && e.section.type === type ? e.section[k] : d), 'mm')));
    trouve = null; sortie.replaceChildren();
  }
  Object.keys(T).forEach(k => types.append(html('button', { type: 'button', 'data-type': k, onclick: () => { type = k; afficherType(); } }, T[k].nom)));
  afficherType();
  b.querySelector('[name=sigma]').focus(); b.querySelector('[name=sigma]').select();
}

/* ---------------- Liaison avec une valeur ---------------- */
export function boiteLiaison(app, type, idNoeud, valeur) {
  const d = D.LIAISONS[type];
  ouvrirBoite({
    id: 'liaison', titre: d.nom + ' au nœud ' + D.numero(app.etude, idNoeud),
    corps: [champ('valeur', d.grandeur, valeur === undefined ? '' : D.pourChamp(valeur / d.k), d.unite, { autofocus: true }),
      type === 'deplacement' ? html('p', { class: 'aide' }, 'Négatif vers le bas.') : null,
      type === 'rotation' ? html('p', { class: 'aide' }, 'Positif dans le sens trigonométrique.') : null],
    valider: bo => { const v = lire(bo, 'valeur', d.grandeur, d.regles) * d.k; app.modifier(e => D.poserLiaison(e, idNoeud, type, v)); }
  });
}

/* ---------------- valeur d'abord, nœud ensuite (ordre de RDM 7) ---------------- */
export function boiteValeurLiaison(type, suite) {
  const d = D.LIAISONS[type];
  ouvrirBoite({
    id: 'liaison', titre: d.nom, corps: [champ('valeur', d.grandeur, '', d.unite, { autofocus: true }),
      html('p', { class: 'aide' }, (type === 'deplacement' ? 'Négatif vers le bas. ' : '') + 'Après OK, clique sur le nœud.')],
    valider: bo => suite(lire(bo, 'valeur', d.grandeur, d.regles) * d.k)
  });
}
export function boiteValeurForce(app, suite) {
  const u = app.aff;
  ouvrirBoite({
    id: 'force', titre: 'Force nodale', corps: [champ('Fy', 'Force Fy', '', u.force.nom, { autofocus: true }), champ('Fz', 'Force Fz (horizontale)', '0', u.force.nom), champ('Mz', 'Couple Mz', '0', u.moment.nom),
      html('p', { class: 'aide' }, AIDE_FORCE + ' Après OK, clique sur le nœud.')],
    valider: bo => {
      const v = lireForce(bo, u);
      if (!v.Fy && !v.Mz && !v.Fz) throw new Error('La force et le couple sont nuls : écris au moins une valeur.');
      suite(v);
    }
  });
}
const AIDE_FORCE = 'Fy négatif : vers le bas. Fz : force horizontale, perpendiculaire au dessin, positive vers toi (flexion déviée). Mz positif : sens trigonométrique.';
function lireForce(bo, u) {
  const f = bo.querySelector('[name=Fy]'), m = bo.querySelector('[name=Mz]'), z = bo.querySelector('[name=Fz]');
  const Mz = m.value.trim() === '' ? 0 : lire(bo, 'Mz', 'Couple Mz') * u.moment.k;
  const Fz = !z || z.value.trim() === '' ? 0 : lire(bo, 'Fz', 'Force Fz') * u.force.k;
  const Fy = f.value.trim() === '' && (Mz !== 0 || Fz !== 0) ? 0 : lire(bo, 'Fy', 'Force Fy') * u.force.k;
  return { Fy, Mz, Fz };
}
/** Direction d'une charge répartie ; le nom de la charge (py, pz, pn) suit le choix. */
function choixDirection(dir) {
  const l = liste('dir', 'Direction', Object.entries(D.DIRECTIONS).map(([k, d]) => [k, d.nom.charAt(0).toUpperCase() + d.nom.slice(1) + ' (' + d.p + ')']), dir || 'verticale');
  l.querySelector('select').addEventListener('change', ev => {
    const p = D.DIRECTIONS[ev.target.value].p, b = ev.target.closest('dialog');
    b.querySelectorAll('[name=p1], [name=p2]').forEach(c => { const s = c.parentNode.querySelector('span'); s.textContent = s.textContent.replace(/p[yzn]/, p); });
  });
  return l;
}
const AIDE_REPARTIE = 'Négatif : vers le bas (ou vers −z pour une charge horizontale).';
function nomP(dir) { return D.DIRECTIONS[dir || 'verticale'].p; }
export function boiteValeurRepartie(app, type, suite) {
  const u = app.aff.repartie, uni = type === 'uniforme';
  ouvrirBoite({
    id: 'repartie', titre: D.CHARGES[type].nom, corps: [champ('p1', uni ? 'Charge py' : 'py à l\'origine', '', u.nom, { autofocus: true }), uni ? null : champ('p2', 'py à l\'extrémité', '', u.nom),
      choixDirection('verticale'),
      html('p', { class: 'aide' }, AIDE_REPARTIE + ' Après OK, clique sur le nœud d\'origine puis sur le nœud d\'extrémité.')],
    valider: bo => {
      const p1 = lire(bo, 'p1', uni ? 'Charge' : 'Charge à l\'origine') * u.k, p2 = uni ? p1 : lire(bo, 'p2', 'Charge à l\'extrémité') * u.k;
      if (!p1 && !p2) throw new Error('La charge répartie est nulle : écris une valeur.');
      suite({ p1, p2, dir: bo.querySelector('[name=dir]').value });
    }
  });
}

/* ---------------- Charges ---------------- */
export function boiteForce(app, idNoeud, charge) {
  const e = app.etude, u = app.aff, c = charge || D.chargeExistante(e, 'force', idNoeud);
  ouvrirBoite({
    id: 'force', titre: (c ? 'Modifier la force nodale' : 'Force nodale') + ' au nœud ' + D.numero(e, idNoeud),
    corps: [champ('Fy', 'Force Fy', c ? D.pourChamp(c.Fy / u.force.k) : '', u.force.nom, { autofocus: true }),
      champ('Fz', 'Force Fz (horizontale)', c && c.Fz ? D.pourChamp(c.Fz / u.force.k) : '0', u.force.nom),
      champ('Mz', 'Couple Mz', c ? D.pourChamp(c.Mz / u.moment.k) : '0', u.moment.nom),
      html('p', { class: 'aide' }, AIDE_FORCE)],
    valider: bo => {
      const v = lireForce(bo, u);
      app.modifier(q => D.poserForce(q, idNoeud, v.Fy, v.Mz, c && c.id, v.Fz));
    }
  });
}
export function boiteRepartie(app, type, idOrigine, charge) {
  const e = app.etude, u = app.aff.repartie, n = e.noeuds;
  let i = n.findIndex(q => q.id === idOrigine), j = i + 1;
  if (!charge && i === n.length - 1) { j = i; i = i - 1; }
  const c = charge || D.chargeExistante(e, type, n[i].id, n[j].id), p = nomP(c && c.dir);
  const a = charge ? charge.origine : n[i].id, z = charge ? charge.extremite : n[j].id;
  const options = n.map((q, k) => [q.id, 'nœud ' + (k + 1) + '  (x = ' + app.aff.x.txt(q.x) + ')']);
  const uni = type === 'uniforme';
  ouvrirBoite({
    id: 'repartie', titre: (c ? 'Modifier : ' : '') + (c ? D.CHARGES[type].nom.toLowerCase() : D.CHARGES[type].nom),
    corps: [liste('origine', 'Origine', options, a), liste('extremite', 'Extrémité', options, z),
      champ('p1', uni ? 'Charge ' + p : p + ' à l\'origine', c ? D.pourChamp(c.p1 / u.k) : '', u.nom, { autofocus: true }),
      uni ? null : champ('p2', p + ' à l\'extrémité', c ? D.pourChamp(c.p2 / u.k) : '', u.nom),
      choixDirection(c && c.dir), html('p', { class: 'aide' }, AIDE_REPARTIE)],
    valider: bo => {
      const p1 = lire(bo, 'p1', uni ? 'Charge' : 'Charge à l\'origine') * u.k, p2 = uni ? p1 : lire(bo, 'p2', 'Charge à l\'extrémité') * u.k;
      const o = bo.querySelector('[name=origine]').value, x = bo.querySelector('[name=extremite]').value, dir = bo.querySelector('[name=dir]').value;
      app.modifier(q => D.poserRepartie(q, type, o, x, p1, p2, charge && charge.id, dir));
    }
  });
}
export function boitePesanteur(app) {
  ouvrirBoite({
    id: 'pesanteur', titre: 'Poids propre', corps: [champ('g', 'Pesanteur g', D.pourChamp(app.etude.g), 'm/s²', { autofocus: true }),
      html('p', { class: 'aide' }, 'RDM 7 utilise g = 10 m/s².')],
    valider: bo => { const g = lire(bo, 'g', 'Pesanteur g', { positif: true }); app.modifier(e => { e.g = g; }); }
  });
}

/* ---------------- charge variable, travée par travée ---------------- */
export function boiteAlternance(app) {
  const e = app.etude, u = app.aff.repartie, t = D.travees(e), c = e.alternance;
  ouvrirBoite({
    id: 'alternance', titre: c ? 'Modifier : charge variable, travée par travée' : 'Charge variable, travée par travée',
    corps: [champ('q', 'Charge variable q (verticale)', c ? D.pourChamp(c.q / u.k) : '', u.nom, { autofocus: true }),
      html('p', { class: 'aide' }, 'La charge d’exploitation q peut être là, ou pas, sur chacune des ' + t.length + ' travées (entre deux appuis, et les consoles). Le logiciel cherche, en chaque point, les travées à charger pour le moment le plus grand et le plus petit : c’est l’enveloppe, en tirets sur les diagrammes. Les autres résultats sont calculés avec q sur toutes les travées. Négatif : vers le bas.'),
      t.length < 2 ? html('p', { class: 'aide' }, 'Une seule travée pour l’instant : ajoute des appuis pour que l’alternance change quelque chose.') : null],
    valider: bo => { const q = lire(bo, 'q', 'Charge variable q') * u.k; app.modifier(x => D.poserAlternance(x, q)); }
  });
}

/* ---------------- Valeur en un point ---------------- */
export function boiteValeur(app) {
  const a = app.aff, e = app.etude, k = a.x.k, sortie = html('div', { id: 'valeurs' });
  const x0 = e.noeuds[0].x, x1 = e.noeuds[e.noeuds.length - 1].x;
  const b = ouvrirBoite({
    id: 'valeur', titre: 'Valeur en un point', sansOK: true,
    corps: [champ('x', 'Abscisse x', D.pourChamp((x0 + x1) / 2 / k), a.x.nom, { autofocus: true }), sortie]
  });
  const maj = () => {
    sortie.innerHTML = '';
    try {
      const x = lire(b, 'x', 'abscisse') * k;
      if (x < x0 - 1e-9 || x > x1 + 1e-9) throw new Error('Ce point n\'est pas sur la poutre : x doit être entre ' + a.x.txt(x0) + ' et ' + a.x.txt(x1) + '.');
      const v = D.valeursEnUnPoint(app.res, x);
      const lignes = app.res.deviee
        ? [['Flèche v (selon y)', 'v', a.fleche], ['Flèche w (selon z)', 'w', a.fleche], ['Flèche totale f', 'f', a.fleche], ['Pente θ', 'th', a.pente],
          ['Effort tranchant Ty', 'T', a.force], ['Effort tranchant Tz', 'Tz', a.force], ['Moment fléchissant Mfz', 'Mf', a.moment], ['Moment fléchissant Mfy', 'My', a.moment],
          ['Contrainte maximale |σ|', 'sDev', a.contrainte]]
        : [['Flèche v', 'v', a.fleche], ['Pente θ', 'th', a.pente], ['Effort tranchant Ty', 'T', a.force], ['Moment fléchissant Mfz', 'Mf', a.moment],
          ['Contrainte σ, fibre sup.', 'sSup', a.contrainte], ['Contrainte σ, fibre inf.', 'sInf', a.contrainte]];
      sortie.append(html('table', { class: 'caracteristiques' },
        v.length > 1 ? html('tr', {}, html('th', {}), v.map(q => html('th', {}, q.cote))) : null,
        lignes.map(([nom, c, f]) => html('tr', {}, html('th', {}, nom), v.map(q => html('td', {}, f.txt(q.v[c])))))));
      if (!app.res.deviee) sortie.append(html('p', {}, v.map((q, i) => html('button', { type: 'button', 'data-action': 'versSections', onclick: () => {
        b.close();
        envoyerVersSections({ section: D.sectionAuPoint(e, x, i), efforts: { N: 0, Ty: q.v.T, Mz: q.v.Mf }, origine: 'Flexion' + (e.titre ? ', ' + e.titre : '') + ', x = ' + a.x.txt(x) + (v.length > 1 ? ' (' + q.cote + ')' : '') }, app.signaler);
      } }, 'Contraintes dans la section' + (v.length > 1 ? ' (' + q.cote + ')' : '')))));
    } catch (err) { sortie.append(html('p', { class: 'erreur' }, err.message)); }
  };
  b.querySelector('[name=x]').addEventListener('input', maj);
  maj();
}

/* ---------------- cas de charges et combinaisons (menu Outils) ---------------- */
const categoriesQ = () => Object.entries(M.CATEGORIES_Q).map(([k, c]) => [k, c.nom + ' (ψ0 = ' + D.fr(c.psi0) + ', ψ2 = ' + D.fr(c.psi2) + ')']);
const AIDE_CAS = 'Les charges que tu poses vont dans le cas actif. Choisis ensuite le chargement à afficher : un cas seul, ou une combinaison. Coefficients de la norme NF EN 1990 : ELU 1,35 G + 1,5 Q (6.10), ELS G + Q (6.14b), ELS quasi-permanente G + ψ2·Q (6.16b), ψ du tableau A1.1 selon la catégorie. Les charges permanentes sont comptées défavorables.';
export function boiteCas(app) {
  const b = ouvrirBoite({ id: 'cas', titre: 'Cas de charges et combinaisons', large: true, sansOK: true, corps: [html('div', { id: 'listeCas' })] });
  const erreur = b.querySelector('.erreur');
  // chaque action passe par app.modifier : Annuler / Rétablir la couvrent ; le focus revient au même contrôle
  const refaire = (f, info) => {
    const cle = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.cle : null;
    erreur.textContent = '';
    try { const r = app.modifier(f); remplir(); if (info) erreur.textContent = info(r); } catch (err) { erreur.textContent = err.message; }
    // le contrôle a disparu (cas créés, retirés, supprimés) : le focus va au cas actif
    const q = (cle && b.querySelector('[data-cle="' + cle + '"]')) || b.querySelector('[name=actif]:checked') || b.querySelector('#creerCas');
    if (q && b.open) q.focus();
  };
  function remplir() {
    const e = app.etude, ch = e.chargement, z = b.querySelector('#listeCas');
    if (!ch) {
      // replaceChildren écrirait « null » en toutes lettres : on retire les éléments absents
      z.replaceChildren(...[
        html('p', {}, 'Pour l’instant, toutes les charges forment un seul chargement. Tu peux les séparer en deux cas : charges permanentes G et charges d’exploitation Q. Les charges déjà posées vont dans G.'),
        liste('categorie', 'Catégorie des charges d’exploitation Q', categoriesQ(), 'A'),
        html('p', {}, html('button', { type: 'button', id: 'creerCas', 'data-cle': 'creer', onclick: () => refaire(q => D.creerCasDeCharges(q, b.querySelector('[name=categorie]').value)) }, 'Créer les cas G et Q')),
        e.alternance ? html('p', { class: 'aide' }, 'Retire d’abord la charge variable, travée par travée (palette Charges) : elle ne se combine pas avec les cas.') : null,
        html('p', { class: 'aide' }, AIDE_CAS)].filter(Boolean));
      return;
    }
    const nb = k => { const n = D.chargesDuCas(e, k.id).length; return n + (n > 1 ? ' charges' : ' charge'); };
    const lignesCas = ch.cas.map(k => html('tr', {},
      html('td', {}, html('label', {}, html('input', { type: 'radio', name: 'actif', value: k.id, 'data-cle': 'actif-' + k.id, checked: k.id === ch.actif, onchange: () => refaire(q => D.choisirCasActif(q, k.id)) }), ' actif')),
      html('th', { scope: 'row' }, D.sigleCas(e, k)),
      html('td', {}, html('input', { value: k.nom, 'aria-label': 'Nom du cas ' + D.sigleCas(e, k), 'data-cle': 'nom-' + k.id, onchange: ev => refaire(q => D.modifierCasDeCharges(q, k.id, { nom: ev.currentTarget.value })) })),
      html('td', {}, k.nature === 'Q'
        ? html('select', { 'aria-label': 'Catégorie du cas ' + D.sigleCas(e, k), 'data-cle': 'cat-' + k.id, onchange: ev => refaire(q => D.modifierCasDeCharges(q, k.id, { categorie: ev.currentTarget.value })) },
          categoriesQ().map(([v, t]) => html('option', { value: v, selected: v === k.categorie }, t)))
        : 'permanentes'),
      html('td', {}, nb(k)),
      html('td', {}, html('button', { type: 'button', 'data-cle': 'suppr-' + k.id, disabled: ch.cas.length < 2, 'aria-label': 'Supprimer le cas ' + D.sigleCas(e, k) + ' et ses charges',
        onclick: () => refaire(q => D.supprimerCasDeCharges(q, k.id), n => 'Cas supprimé' + (n ? ', avec ' + n + (n > 1 ? ' charges' : ' charge') : '') + '. Ctrl+Z pour revenir en arrière.') }, 'Supprimer'))));
    const choix = (id, texte) => html('label', { class: 'ligneChoix' }, html('input', { type: 'radio', name: 'affiche', value: id, 'data-cle': 'aff-' + id, checked: id === ch.affiche, onchange: () => refaire(q => D.afficherChargement(q, id)) }), ' ' + texte);
    z.replaceChildren(
      html('div', { class: 'defile' }, html('table', { class: 'tableCas' }, html('caption', {}, 'Cas de charges'),
        html('thead', {}, html('tr', {}, ['Cas actif', 'Sigle', 'Nom', 'Catégorie', 'Charges', 'Action'].map(t => html('th', { scope: 'col' }, t)))), html('tbody', {}, lignesCas))),
      html('p', { class: 'boutonsCas' }, html('button', { type: 'button', id: 'ajouterG', 'data-cle': 'ajG', onclick: () => refaire(q => D.ajouterCasDeCharges(q, 'G')) }, 'Ajouter un cas G'), ' ',
        html('button', { type: 'button', id: 'ajouterQ', 'data-cle': 'ajQ', onclick: () => refaire(q => D.ajouterCasDeCharges(q, 'Q', 'A')) }, 'Ajouter un cas Q')),
      html('fieldset', { class: 'chargementAffiche' }, html('legend', {}, 'Chargement affiché et calculé'),
        ch.cas.map(k => choix(k.id, 'Cas ' + D.sigleCas(e, k) + ' seul : ' + k.nom)), ch.combinaisons.map(m => choix(m.id, m.nom))),
      detailsFluage(app),
      html('p', {}, html('button', { type: 'button', id: 'retirerCas', 'data-cle': 'retirer', onclick: () => refaire(q => D.retirerCasDeCharges(q), () => 'Les charges de tous les cas sont réunies en un seul chargement. Ctrl+Z pour revenir en arrière.') }, 'Revenir à un seul chargement')),
      html('p', { class: 'aide' }, AIDE_CAS));
  }
  remplir();
  // premier contrôle utile : créer les cas, sinon le cas actif
  const premier = b.querySelector('#creerCas') || b.querySelector('[name=actif]:checked');
  if (premier) premier.focus();
}

/** Flèche finale du bois (fluage), repliée par défaut : l'élève fait d'abord le calcul. */
let fluageOuvert = false;
function detailsFluage(app) {
  const w = D.flecheFinale(app.etude), a = app.aff;
  const corps = !w.disponible ? [html('p', {}, w.raison)] : [
    html('p', {}, 'Flèche instantanée, ' + w.nomEls + ' : f = ' + a.fleche.txt(w.fInst) + '.'),
    html('p', {}, 'Flèche sous l’ELS quasi-permanente (la part de la charge qui reste des années) : f_qp = ' + a.fleche.txt(w.fQp) + '.'),
    html('p', {}, 'Coefficient de fluage du matériau : k_def = ' + D.fr(w.kdef) + ' (classe de service 1).'),
    html('p', { id: 'resultatFluage' }, html('strong', {}, 'Flèche finale : w_fin = f + k_def × f_qp = ' + a.fleche.txt(w.wfin)), ' à x = ' + a.x.txt(w.x) + (w.rapport ? ' (L/' + w.rapport + ')' : '') + '.')];
  return html('details', { class: 'fluage', id: 'fluage', open: fluageOuvert, ontoggle: ev => { fluageOuvert = ev.currentTarget.open; } }, html('summary', {}, 'Flèche finale du bois (fluage)'), corps,
    html('p', { class: 'aide' }, 'NF EN 1995-1-1, 2.2.3 : w_fin = w_G (1 + k_def) + w_Q (1 + ψ2·k_def), c’est-à-dire f(G + Q) + k_def · f(G + ψ2·Q). k_def : tableau 3.2. Pour un autre matériau, la norme ne donne pas ce coefficient ici.'));
}

/* ---------------- comparer des sections (menu Outils) ---------------- */
/** Sections gardées pour la comparaison : en mémoire, le temps de la séance (pas dans le fichier). */
const sectionsGardees = [];
const cleSection = s => JSON.stringify(s);
export function boiteComparerSections(app) {
  const b = ouvrirBoite({ id: 'comparer', titre: 'Comparer des sections', large: true, sansOK: true, corps: [html('div', { id: 'listeSections' })] });
  const erreur = b.querySelector('.erreur');
  function remplir() {
    const e = app.etude, a = app.aff, z = b.querySelector('#listeSections'), actuelle = e.section && !Object.keys(e.troncons || {}).length ? e.section : null;
    const avecCas = !!(e.chargement && e.chargement.combinaisons.length);
    const lignes = (actuelle && !sectionsGardees.some(s => cleSection(s) === cleSection(actuelle)) ? [actuelle] : []).concat(sectionsGardees);
    const essais = lignes.map(s => D.essaiSection(e, s));
    const fluage = essais.some(r => r.wfin !== null);
    const entetes = ['Section', 'I (cm⁴)', 'Masse (kg)', avecCas ? 'Flèche ELS' : 'Flèche', 'L/f', avecCas ? 'σ ELU' : 'σ max'].concat(fluage ? ['Flèche finale'] : []).concat(['Action']);
    const ligne = (r, i) => {
      const s = lignes[i], estActuelle = actuelle && cleSection(s) === cleSection(actuelle), gardee = sectionsGardees.some(q => cleSection(q) === cleSection(s));
      const action = [];
      if (!estActuelle) action.push(html('button', { type: 'button', 'data-cle': 'utiliser-' + i, onclick: () => { erreur.textContent = ''; try { app.modifier(q => D.poserSection(q, s)); remplir(); } catch (err) { erreur.textContent = err.message; } } }, 'Utiliser'), ' ');
      if (gardee) action.push(html('button', { type: 'button', 'data-cle': 'retirer-' + i, 'aria-label': 'Retirer ' + r.nom + ' de la liste', onclick: () => { sectionsGardees.splice(sectionsGardees.findIndex(q => cleSection(q) === cleSection(s)), 1); remplir(); } }, 'Retirer'));
      const v = r.etat === 'ok';
      return html('tr', { class: estActuelle ? 'actuelle' : '' },
        html('th', { scope: 'row' }, r.nom + (estActuelle ? ' (section actuelle)' : '')),
        html('td', {}, D.frCourt(r.Iz * 1e8, 5)), html('td', {}, D.frCourt(r.masse, 3)),
        html('td', {}, v ? a.fleche.txt(r.fleche) : '–'), html('td', {}, v && r.rapport ? 'L/' + r.rapport : '–'), html('td', {}, v ? a.contrainte.txt(r.sigma) : '–'),
        fluage ? html('td', {}, r.wfin !== null ? a.fleche.txt(r.wfin) : '–') : null,
        html('td', {}, action));
    };
    const peutGarder = actuelle && !sectionsGardees.some(s => cleSection(s) === cleSection(actuelle));
    z.replaceChildren(...[
      html('p', {}, 'Les charges, les appuis et le matériau restent ceux de l’étude ; seule la section change. ' + (avecCas ? 'Flèche : la plus forte des combinaisons ELS ; contrainte : la plus forte des combinaisons ELU.' : 'Les valeurs sont celles du chargement de l’étude.')),
      lignes.length ? html('div', { class: 'defile' }, html('table', { class: 'tableCas', id: 'tableSections' }, html('caption', {}, 'Sections comparées'),
        html('thead', {}, html('tr', {}, entetes.map(t => html('th', { scope: 'col' }, t)))), html('tbody', {}, essais.map(ligne))))
        : html('p', {}, 'Choisis d’abord une section droite (une seule pour toute la poutre).'),
      html('p', {}, html('button', { type: 'button', id: 'garderSection', disabled: !peutGarder, onclick: () => { sectionsGardees.push(actuelle); remplir(); b.querySelector('#garderSection').focus(); } }, 'Garder la section actuelle dans la liste')),
      essais.some(r => r.etat !== 'ok') ? html('p', { class: 'aide' }, essais.find(r => r.etat !== 'ok').message) : null,
      html('p', { class: 'aide' }, 'Pour ajouter une section : garde la section actuelle, ferme, change la section (étape Section), puis rouvre Outils, Comparer des sections. « Utiliser » remet une section sur la poutre (Ctrl+Z pour revenir en arrière).')
    ].filter(Boolean));
  }
  remplir();
  const p = b.querySelector('#garderSection:not([disabled])') || b.querySelector('[data-action=fermer]');
  if (p) p.focus();
}
