/* =====================================================================
   Interface – boîtes « Matériau » et « Section droite », communes aux
   pages Flexion et Ossatures. D = modèle, M = moteur.
   ===================================================================== */
import { html } from './base.js';
import { ouvrirBoite, champ, lire } from './boite.js';
import { croquisSection } from './croquis.js';

/** Liste déroulante avec son libellé. */
export function liste(nom, libelle, options, valeur) {
  return html('label', { class: 'champ' }, html('span', {}, libelle),
    html('select', { name: nom }, options.map(([v, t]) => html('option', { value: v, selected: v === valeur }, t))));
}

/* ---------------- Matériau ---------------- */
/** o : { materiau, avant, alpha, biblio(code), valider(materiau, boite) }. */
export function boiteChoixMateriau(o) {
  const m0 = o.materiau, biblio = o.biblio || D.materiauBibliotheque;
  let code = m0.code || '';
  const source = html('p', { class: 'source' });
  const listeM = html('div', { class: 'bibliotheque', role: 'group', 'aria-label': 'Bibliothèque de matériaux' });
  const corps = [o.avant || null, html('div', { class: 'deux' }, listeM, html('div', {},
    champ('nom', 'Nom', m0.nom), champ('E', 'Module de Young E', D.pourChamp(m0.E / 1e6), 'MPa'),
    champ('rho', 'Masse volumique ρ', D.pourChamp(m0.rho), 'kg/m³'),
    champ('sigmaE', 'Limite élastique', D.pourChamp(m0.sigmaE / 1e6), 'MPa'),
    o.alpha ? champ('alpha', 'Dilatation α (facultatif)', m0.alpha ? D.pourChamp(m0.alpha * 1e6) : '', '10⁻⁶/K') : null, source, o.apres || null))];
  const b = ouvrirBoite({
    id: 'materiau', titre: 'Matériau', large: true, corps,
    valider: bo => {
      const E = lire(bo, 'E', 'Module de Young E', { positif: true }) * 1e6, rho = lire(bo, 'rho', 'Masse volumique ρ', { positif: true });
      const s = lire(bo, 'sigmaE', 'Limite élastique', { positif: true }) * 1e6;
      const ref = code && biblio(code), pareil = ref && ref.E === E && ref.rho === rho && ref.sigmaE === s;
      const nom = bo.querySelector('[name=nom]').value.trim() || 'Matériau';
      const v = pareil ? ref : { code: '', nom: ref && nom === ref.nom ? nom + ' (modifié)' : nom, E, rho, sigmaE: s };
      if (o.alpha) v.alpha = bo.querySelector('[name=alpha]').value.trim() === '' ? null : lire(bo, 'alpha', 'Dilatation α', { positif: true }) * 1e-6;
      o.valider(v, bo);
    }
  });
  const majSource = () => {
    const r = code && biblio(code);
    source.textContent = r ? 'Source : ' + r.source + (r.resistance && r.resistance !== 'fy' ? '. La limite donnée est ' + r.resistance + '.' : '') + (r.indicatif ? ' Valeur indicative.' : '') : 'Matériau personnel.';
    listeM.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.code === code));
  };
  Object.keys(M.MATERIAUX).forEach(c => listeM.append(html('button', {
    type: 'button', 'data-code': c, onclick: () => {
      code = c;
      const r = biblio(c), mettre = (n, v) => { b.querySelector(`[name=${n}]`).value = v; };
      mettre('nom', r.nom); mettre('E', D.pourChamp(r.E / 1e6)); mettre('rho', D.pourChamp(r.rho)); mettre('sigmaE', D.pourChamp(r.sigmaE / 1e6)); if (o.alpha) mettre('alpha', r.alpha ? D.pourChamp(r.alpha * 1e6) : '');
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
/** Sections envoyées par la page Sections (navigateur). */
function mesSectionsGardees() {
  try { const l = JSON.parse(window.localStorage.getItem('rdm-lycee-sections')); return Array.isArray(l) ? l.filter(q => { try { return q.type === 'quelconque' && q.nom && M.section(q).A > 0; } catch (err) { return false; } }) : []; } catch (err) { return []; }
}
/** o : { section, avant, valider(definition, boite) }. */
export function boiteChoixSection(o) {
  const s0 = o.section;
  const perso = mesSectionsGardees();
  let choisie = s0 && s0.type === 'quelconque' ? s0.nom || '' : '', type = s0 ? (choisie ? 'perso' : s0.type) : 'profil', profil = s0 && s0.type === 'profil' ? s0.nom : '', famille = profil ? profil.split(' ')[0] : 'IPE';
  if (choisie && !perso.some(q => q.nom === choisie)) perso.push(Object.assign({}, s0));
  const formes = html('div', { class: 'formes' }), zone = html('div', { class: 'parametres' });
  const croquis = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  croquis.setAttribute('class', 'croquis');
  croquis.setAttribute('role', 'img'); croquis.setAttribute('aria-label', 'Croquis de la section droite');
  const car = html('table', { class: 'caracteristiques' });
  /** Fichier enregistré par la page Sections : ses caractéristiques sont recalculées. */
  function ouvrirFichierSection() {
    const f = html('input', { type: 'file', accept: '.json', onchange: () => f.files[0] && f.files[0].text().then(t => { const q = D.sectionDuFichier(t); const k = perso.findIndex(z => z.nom === q.nom); if (k >= 0) perso.splice(k, 1); perso.push(q); choisie = q.nom; afficher(); }).catch(err => { document.querySelector('#boite .erreur').textContent = err.message; }) });
    f.click();
  }
  function definition(strict) {
    if (type === 'profil') {
      if (!profil) { if (strict) throw new Error('Choisis un profilé dans la liste.'); return null; }
      return { type, nom: profil };
    }
    if (type === 'perso') {
      const q = perso.find(z => z.nom === choisie);
      if (!q) { if (strict) throw new Error('Choisis une de tes sections dans la liste.'); return null; }
      return Object.assign({}, q);
    }
    const d = { type };
    const rot = zone.querySelector('[name=rot]');
    if (rot) d.aile = rot.checked ? 'haut' : 'bas';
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
      const l = html('div', { class: 'bibliotheque profils', role: 'group', 'aria-label': 'Profilés' });
      zone.append(html('div', { class: 'choix' }, ['IPE', 'HEA', 'HEB'].map(f => html('label', {},
        html('input', { type: 'radio', name: 'famille', value: f, checked: f === famille, onchange: () => { famille = f; afficher(); } }), f))), l);
      Object.keys(M.PROFILES).filter(n => n.startsWith(famille + ' ')).forEach(n => l.append(html('button', {
        type: 'button', 'data-profil': n, class: n === profil ? 'choisi' : '',
        onclick: () => { profil = n; l.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q.dataset.profil === n)); apercu(); }
      }, n)));
    } else if (type === 'perso') {
      const l = html('div', { class: 'bibliotheque', role: 'group', 'aria-label': 'Mes sections' });
      zone.append(l, html('p', { class: 'aide' }, perso.length ? 'Sections de la page Sections, gardées sur cet ordinateur.' : 'Aucune section gardée : dessine-la dans la page Sections, puis clique sur « Utiliser ». Tu peux aussi ouvrir un fichier de section.'), html('button', { type: 'button', 'data-action': 'fichierSection', onclick: () => ouvrirFichierSection() }, 'Ouvrir un fichier de section'));
      perso.forEach(q => l.append(html('button', { type: 'button', 'data-perso': q.nom, class: q.nom === choisie ? 'choisi' : '', onclick: () => { choisie = q.nom; l.querySelectorAll('button').forEach(z => z.classList.toggle('choisi', z.dataset.perso === q.nom)); apercu(); } }, q.nom + (q.mixte ? ' (plusieurs matériaux, en ' + q.mixte.nomRef + ')' : ''))));
      if (perso.some(q => q.mixte)) zone.append(html('p', { class: 'aide', id: 'noteMixte' }, 'Section en plusieurs matériaux : elle est homogénéisée dans le matériau indiqué entre parenthèses. Donne ce même matériau à la poutre, sinon la flèche sera fausse ; les contraintes affichées sont celles de ce matériau.'));
    } else {
      FORMES[type][1].forEach(([k, lib, def, un]) => {
        const v = s0 && s0.type === type ? s0[k] : def;
        const c = champ(k, lib, D.pourChamp(v), un || 'mm');
        c.querySelector('input').addEventListener('input', apercu);
        zone.append(c);
      });
      if (type === 'T') zone.append(html('label', { class: 'champ' }, html('span', {}, 'Rotation = 180° (aile en haut)'), html('input', { type: 'checkbox', name: 'rot', checked: !!(s0 && s0.type === 'T' && s0.aile !== 'bas'), onchange: () => apercu() })));
      const p = zone.querySelector('input'); p.focus(); p.select();
    }
    apercu();
  }
  formes.append(...Object.entries(Object.assign({ profil: ['Bibliothèque'], perso: ['Mes sections'] }, FORMES)).map(([k, v]) =>
    html('button', { type: 'button', 'data-forme': k, onclick: () => { type = k; afficher(); } }, v[0])));
  ouvrirBoite({
    id: 'section', titre: 'Section droite', large: true,
    corps: [o.avant || null, html('div', { class: 'trois' }, formes, zone, html('div', { class: 'apercu' }, croquis, car)), o.apres || null],
    valider: bo => {
      const d = definition(true);
      M.section(d);
      o.valider(d, bo);
    }
  });
  afficher();
}
