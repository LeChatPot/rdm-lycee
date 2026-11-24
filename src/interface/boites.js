/* =====================================================================
   Interface – petites boîtes de dialogue (Entrée = OK, Échap = Annuler).
   Chaque boîte appelle app.modifier(...) : le dessin et le calcul suivent.
   ===================================================================== */
import { $, html } from './base.js';
import { croquisSection } from './dessin.js';

/** Ouvre une boîte. valider(boite) lève une erreur (message affiché) ou laisse la boîte se fermer. */
export function ouvrirBoite({ titre, corps, valider, large, boutons, sansOK, id }) {
  const b = $('#boite');
  b.innerHTML = '';
  b.className = large ? 'large' : '';
  b.dataset.boite = id || '';
  const erreur = html('p', { class: 'erreur', role: 'alert' });
  const ok = () => {
    erreur.textContent = '';
    b.querySelectorAll('.fautif').forEach(q => q.classList.remove('fautif'));
    try { if (valider) valider(b); } catch (err) {
      erreur.textContent = err.message;
      if (err.champ) { err.champ.classList.add('fautif'); err.champ.focus(); err.champ.select && err.champ.select(); }
      return;
    }
    b.close();
  };
  b.append(
    html('h2', {}, titre), html('div', { class: 'corps' }, corps), erreur,
    html('div', { class: 'actions' }, boutons || [],
      sansOK ? html('button', { type: 'button', class: 'principal', 'data-action': 'fermer', onclick: () => b.close() }, 'Fermer')
        : [html('button', { type: 'button', class: 'principal', 'data-action': 'ok', onclick: ok }, 'OK'),
          html('button', { type: 'button', 'data-action': 'annuler', onclick: () => b.close() }, 'Annuler')]));
  b.onkeydown = ev => {
    if (ev.key !== 'Enter' || sansOK) return;
    if (ev.target.dataset && ev.target.dataset.action) return;
    ev.preventDefault();
    if (b.dataset.entree === 'non') { delete b.dataset.entree; return; }
    ok();
  };
  if (!b.open) b.showModal();
  const f = b.querySelector('[autofocus]') || b.querySelector('input:not([type=radio])');
  if (f) { f.focus(); f.select && f.select(); }
  return b;
}

/** Champ numérique ou texte avec son unité. */
export function champ(nom, libelle, valeur, unite, attrs) {
  return html('label', { class: 'champ' }, html('span', {}, libelle),
    html('input', Object.assign({ name: nom, type: 'text', autocomplete: 'off', spellcheck: 'false', value: valeur === undefined ? '' : valeur }, attrs || {})),
    unite !== undefined ? html('span', { class: 'unite' }, unite) : null);
}
/** Lit un champ obligatoire ; en cas d'erreur, le champ est désigné. */
export function lire(b, nom, libelle, regles) {
  const c = b.querySelector(`[name="${nom}"]`);
  try { return D.nombreObligatoire(c.value, libelle, regles); } catch (err) { err.champ = c; throw err; }
}
function liste(nom, libelle, options, valeur) {
  return html('label', { class: 'champ' }, html('span', {}, libelle),
    html('select', { name: nom }, options.map(([v, t]) => html('option', { value: v, selected: v === valeur }, t))));
}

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

/* ---------------- Matériau ---------------- */
export function boiteMateriau(app) {
  const m0 = app.etude.materiau;
  let code = m0.code || '';
  const source = html('p', { class: 'source' });
  const listeM = html('div', { class: 'bibliotheque', role: 'listbox', 'aria-label': 'Bibliothèque de matériaux' });
  const corps = [html('div', { class: 'deux' }, listeM, html('div', {},
    champ('nom', 'Nom', m0.nom), champ('E', 'Module de Young E', D.pourChamp(m0.E / 1e6), 'MPa'),
    champ('rho', 'Masse volumique ρ', D.pourChamp(m0.rho), 'kg/m³'),
    champ('sigmaE', 'Limite élastique', D.pourChamp(m0.sigmaE / 1e6), 'MPa'), source))];
  const b = ouvrirBoite({
    id: 'materiau', titre: 'Matériau', large: true, corps,
    valider: bo => {
      const E = lire(bo, 'E', 'Module de Young E', { positif: true }) * 1e6, rho = lire(bo, 'rho', 'Masse volumique ρ', { positif: true });
      const s = lire(bo, 'sigmaE', 'Limite élastique', { positif: true }) * 1e6;
      const ref = code && D.materiauBibliotheque(code), pareil = ref && ref.E === E && ref.rho === rho && ref.sigmaE === s;
      const nom = bo.querySelector('[name=nom]').value.trim() || 'Matériau';
      app.modifier(e => { e.materiau = pareil ? ref : { code: '', nom: ref && nom === ref.nom ? nom + ' (modifié)' : nom, E, rho, sigmaE: s }; });
    }
  });
  const majSource = () => {
    const r = code && D.materiauBibliotheque(code);
    source.textContent = r ? 'Source : ' + r.source + (r.resistance && r.resistance !== 'fy' ? '. La limite donnée est ' + r.resistance + '.' : '') + (r.indicatif ? ' Valeur indicative.' : '') : 'Matériau personnel.';
    listeM.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.code === code));
  };
  Object.keys(M.MATERIAUX).forEach(c => listeM.append(html('button', {
    type: 'button', 'data-code': c, onclick: () => {
      code = c;
      const r = D.materiauBibliotheque(c), mettre = (n, v) => { b.querySelector(`[name=${n}]`).value = v; };
      mettre('nom', r.nom); mettre('E', D.pourChamp(r.E / 1e6)); mettre('rho', D.pourChamp(r.rho)); mettre('sigmaE', D.pourChamp(r.sigmaE / 1e6));
      majSource();
    }
  }, M.MATERIAUX[c].nom)));
  majSource();
}

/* ---------------- Section droite ---------------- */
const FORMES = {
  rond: ['Rond plein', [['D', 'Diamètre D', 50]]],
  rond_creux: ['Rond creux', [['D', 'Diamètre extérieur D', 60], ['t', 'Épaisseur t', 5]]],
  carre: ['Carré plein', [['c', 'Côté c', 50]]],
  carre_creux: ['Carré creux', [['c', 'Côté c', 60], ['t', 'Épaisseur t', 5]]],
  rect: ['Rectangle plein', [['h', 'Hauteur h (suivant y)', 200], ['b', 'Base b (suivant z)', 75]]],
  rect_creux: ['Rectangle creux', [['h', 'Hauteur h (suivant y)', 100], ['b', 'Base b (suivant z)', 50], ['t', 'Épaisseur t', 4]]],
  I: ['I à ailes égales', [['h', 'Hauteur h', 200], ['b', 'Largeur b', 100], ['tw', 'Épaisseur de l\'âme tw', 6], ['tf', 'Épaisseur des ailes tf', 9]]],
  I_inegales: ['I à ailes inégales', [['h', 'Hauteur h', 200], ['bs', 'Largeur aile sup.', 100], ['tfs', 'Épaisseur aile sup.', 9], ['bi', 'Largeur aile inf.', 140], ['tfi', 'Épaisseur aile inf.', 10], ['tw', 'Épaisseur de l\'âme tw', 6]]],
  T: ['T', [['h', 'Hauteur h', 100], ['b', 'Largeur de l\'aile b', 60], ['tw', 'Épaisseur de l\'âme tw', 10], ['tf', 'Épaisseur de l\'aile tf', 20]]],
  U: ['U (ouvert vers le haut)', [['h', 'Hauteur h', 60], ['b', 'Largeur b', 100], ['tw', 'Épaisseur des ailes tw', 6], ['tf', 'Épaisseur de l\'âme tf', 8]]],
  quelconque: ['Quelconque', [['A', 'Aire A', 10, 'cm²'], ['Iz', 'Moment quadratique Iz', 100, 'cm⁴'], ['vsup', 'Fibre supérieure vy', 50, 'mm'], ['vinf', 'Fibre inférieure vy', 50, 'mm']]]
};
export function boiteSection(app) {
  const s0 = app.etude.section;
  let type = s0 ? s0.type : 'profil', profil = s0 && s0.type === 'profil' ? s0.nom : '', famille = profil ? profil.split(' ')[0] : 'IPE';
  const formes = html('div', { class: 'formes' }), zone = html('div', { class: 'parametres' });
  const croquis = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  croquis.setAttribute('class', 'croquis');
  const car = html('table', { class: 'caracteristiques' });
  function definition(strict) {
    if (type === 'profil') {
      if (!profil) { if (strict) throw new Error('Choisis un profilé dans la liste.'); return null; }
      return { type, nom: profil };
    }
    const d = { type };
    FORMES[type][1].forEach(([k, lib]) => {
      if (strict) d[k] = lire(zone, k, lib, { positif: true });
      else { const v = D.lireNombre(zone.querySelector(`[name="${k}"]`).value); d[k] = v > 0 ? v : NaN; }
    });
    return d;
  }
  function apercu() {
    car.innerHTML = ''; croquis.innerHTML = '';
    let d, s;
    try { d = definition(false); if (!d) return; s = M.section(d); } catch (err) { return; }
    croquisSection(croquis, d, s);
    [['A', D.frCourt(s.A * 1e4, 5) + ' cm²'], ['Iz', D.frCourt(s.Iz * 1e8, 5) + ' cm⁴'], ['vy sup.', D.frCourt(s.vsup * 1e3, 4) + ' mm'], ['vy inf.', D.frCourt(s.vinf * 1e3, 4) + ' mm']]
      .forEach(([a, v]) => car.append(html('tr', {}, html('th', {}, a), html('td', {}, v))));
  }
  function afficher() {
    formes.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.forme === type));
    zone.innerHTML = '';
    if (type === 'profil') {
      const l = html('div', { class: 'bibliotheque profils', role: 'listbox', 'aria-label': 'Profilés' });
      zone.append(html('div', { class: 'choix' }, ['IPE', 'HEA', 'HEB'].map(f => html('label', {},
        html('input', { type: 'radio', name: 'famille', value: f, checked: f === famille, onchange: () => { famille = f; afficher(); } }), f))), l);
      Object.keys(M.PROFILES).filter(n => n.startsWith(famille + ' ')).forEach(n => l.append(html('button', {
        type: 'button', 'data-profil': n, class: n === profil ? 'choisi' : '',
        onclick: () => { profil = n; l.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.profil === n)); apercu(); }
      }, n)));
    } else {
      FORMES[type][1].forEach(([k, lib, def, un]) => {
        const v = s0 && s0.type === type ? s0[k] : def;
        const c = champ(k, lib, D.pourChamp(v), un || 'mm');
        c.querySelector('input').addEventListener('input', apercu);
        zone.append(c);
      });
      const p = zone.querySelector('input'); p.focus(); p.select();
    }
    apercu();
  }
  formes.append(...Object.entries(Object.assign({ profil: ['Bibliothèque'] }, FORMES)).map(([k, v]) =>
    html('button', { type: 'button', 'data-forme': k, onclick: () => { type = k; afficher(); } }, v[0])));
  ouvrirBoite({
    id: 'section', titre: 'Section droite (pour toute la poutre)', large: true,
    corps: [html('div', { class: 'trois' }, formes, zone, html('div', { class: 'apercu' }, croquis, car))],
    valider: () => { const d = definition(true); M.section(d); app.modifier(e => { e.section = d; }); }
  });
  afficher();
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

/* ---------------- Charges ---------------- */
export function boiteForce(app, idNoeud, charge) {
  const e = app.etude, u = app.aff, c = charge || D.chargeExistante(e, 'force', idNoeud);
  ouvrirBoite({
    id: 'force', titre: (c ? 'Modifier la force nodale' : 'Force nodale') + ' au nœud ' + D.numero(e, idNoeud),
    corps: [champ('Fy', 'Force Fy', c ? D.pourChamp(c.Fy / u.force.k) : '', u.force.nom, { autofocus: true }),
      champ('Mz', 'Couple Mz', c ? D.pourChamp(c.Mz / u.moment.k) : '0', u.moment.nom),
      html('p', { class: 'aide' }, 'Fy négatif : vers le bas. Mz positif : sens trigonométrique.')],
    valider: bo => {
      const f = bo.querySelector('[name=Fy]'), m = bo.querySelector('[name=Mz]');
      const Mz = m.value.trim() === '' ? 0 : lire(bo, 'Mz', 'Couple Mz') * u.moment.k;
      const Fy = f.value.trim() === '' && Mz !== 0 ? 0 : lire(bo, 'Fy', 'Force Fy') * u.force.k;
      app.modifier(q => D.poserForce(q, idNoeud, Fy, Mz, c && c.id));
    }
  });
}
export function boiteRepartie(app, type, idOrigine, charge) {
  const e = app.etude, u = app.aff.repartie, n = e.noeuds;
  let i = n.findIndex(q => q.id === idOrigine), j = i + 1;
  if (!charge && i === n.length - 1) { j = i; i = i - 1; }
  const c = charge || D.chargeExistante(e, type, n[i].id, n[j].id);
  const a = charge ? charge.origine : n[i].id, z = charge ? charge.extremite : n[j].id;
  const options = n.map((q, k) => [q.id, 'nœud ' + (k + 1) + '  (x = ' + app.aff.x.txt(q.x) + ')']);
  const uni = type === 'uniforme';
  ouvrirBoite({
    id: 'repartie', titre: (c ? 'Modifier : ' : '') + (c ? D.CHARGES[type].nom.toLowerCase() : D.CHARGES[type].nom),
    corps: [liste('origine', 'Origine', options, a), liste('extremite', 'Extrémité', options, z),
      champ('p1', uni ? 'Charge py' : 'py à l\'origine', c ? D.pourChamp(c.p1 / u.k) : '', u.nom, { autofocus: true }),
      uni ? null : champ('p2', 'py à l\'extrémité', c ? D.pourChamp(c.p2 / u.k) : '', u.nom),
      html('p', { class: 'aide' }, 'py négatif : vers le bas.')],
    valider: bo => {
      const p1 = lire(bo, 'p1', uni ? 'Charge py' : 'py à l\'origine') * u.k, p2 = uni ? p1 : lire(bo, 'p2', 'py à l\'extrémité') * u.k;
      const o = bo.querySelector('[name=origine]').value, x = bo.querySelector('[name=extremite]').value;
      app.modifier(q => D.poserRepartie(q, type, o, x, p1, p2, charge && charge.id));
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
      const lignes = [['Flèche v', 'v', a.fleche], ['Pente θ', 'th', a.pente], ['Effort tranchant Ty', 'T', a.force], ['Moment fléchissant Mfz', 'Mf', a.moment],
        ['Contrainte σ, fibre sup.', 'sSup', a.contrainte], ['Contrainte σ, fibre inf.', 'sInf', a.contrainte]];
      sortie.append(html('table', { class: 'caracteristiques' },
        v.length > 1 ? html('tr', {}, html('th', {}), v.map(q => html('th', {}, q.cote))) : null,
        lignes.map(([nom, c, f]) => html('tr', {}, html('th', {}, nom), v.map(q => html('td', {}, f.txt(q.v[c])))))));
    } catch (err) { sortie.append(html('p', { class: 'erreur' }, err.message)); }
  };
  b.querySelector('[name=x]').addEventListener('input', maj);
  maj();
}
