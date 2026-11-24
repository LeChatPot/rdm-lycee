/* =====================================================================
   Thermique – page : barres, dessin de la paroi, boîtes, notice.
   Reprend l'allure et les outils de la page Flexion.
   ===================================================================== */
import { $, svg, texteSvg, html } from '../interface/base.js';
import { ouvrirBoite, champ, lire } from '../interface/boite.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, pourChamp } from '../modele/nombres.js';
import { CONDUCTIVITES, SOURCE_LAMBDA } from './materiaux.js';
import { TYPES_PAROI, SOURCE_RS, calculerParoi, ecart } from './paroi.js';
import {
  etudeThermiqueVide, ajouterCouche, modifierCouche, supprimerCouche, deplacerCouche, definirAmbiances, comparer, pourCalcul, lireEtudeThermique
} from './etude.js';

const CLE = 'rdm-lycee-thermique', TEINTES = ['#8fa3b8', '#c9b48a', '#d98f7a', '#7fb3a0', '#b59ac9', '#d6c36a'];
const historique = creerHistorique(etudeThermiqueVide());
let et, res, message = null, garde = true;

function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function modifier(op) {
  historique.modifier(op);
  message = null;
  actualiser();
  garder();
}
function essayer(op) { try { modifier(op); } catch (err) { signaler(err.message, 'erreur'); } }
function garder() {
  if (!et.parois[0].couches.length) return;
  try { stockage().setItem(CLE, JSON.stringify({ date: Date.now(), etude: JSON.stringify(et) })); garde = true; } catch (err) { garde = false; }
}
function relire() { try { const o = JSON.parse(stockage().getItem(CLE)); return o && { date: o.date, etude: lireEtudeThermique(o.etude) }; } catch (err) { return null; } }
function signaler(texte, genre) { message = { texte, genre }; afficherMessage(); }
function actualiser() {
  et = historique.courant();
  res = [0, 1].map(k => calculerParoi(pourCalcul(et, k)));
  afficher();
}
const NOM = k => (et.comparer ? 'Paroi ' + 'AB'[k] : 'Paroi');
const nombreParois = () => (et.comparer ? 2 : 1);

/* ---------------- boîtes ---------------- */
function boiteCouche(k, c) {
  const listeM = html('div', { class: 'bibliotheque' });
  const b = ouvrirBoite({
    id: 'couche', large: true, titre: (c ? 'Modifier la couche' : 'Ajouter une couche') + (et.comparer ? ' – paroi ' + 'AB'[k] : ''),
    corps: [html('div', { class: 'deux' }, listeM, html('div', {},
      champ('nom', 'Nom', c ? c.nom : ''),
      champ('e', 'Épaisseur e', c ? pourChamp(c.e * 1000) : '', 'mm', { autofocus: true }),
      champ('lambda', 'Conductivité λ', c ? pourChamp(c.lambda) : '', 'W/(m·K)'),
      html('p', { class: 'aide', id: 'sourceLambda' }, 'Choisis un matériau à gauche, ou écris le nom et λ lus dans ton dossier ressource.')))],
    valider: bo => {
      const nom = bo.querySelector('[name=nom]').value.trim();
      if (!nom) { const err = new Error('Il manque une valeur : nom de la couche.'); err.champ = bo.querySelector('[name=nom]'); throw err; }
      const e = lire(bo, 'e', 'Épaisseur e', { positif: true }) / 1000, l = lire(bo, 'lambda', 'Conductivité λ', { positif: true });
      modifier(q => { if (c) modifierCouche(q, k, c.id, nom, e, l); else ajouterCouche(q, k, nom, e, l); });
    }
  });
  let groupe = '';
  CONDUCTIVITES.forEach(m => {
    if (m.groupe !== groupe) { groupe = m.groupe; listeM.append(html('strong', {}, groupe)); }
    listeM.append(html('button', {
      type: 'button', 'data-materiau': m.nom, onclick: ev => {
        b.querySelector('[name=nom]').value = m.nom.replace(/ \(.*\)$/, '');
        b.querySelector('[name=lambda]').value = pourChamp(m.lambda);
        $('#sourceLambda').textContent = m.nom + ' : λ = ' + fr(m.lambda) + ' W/(m·K), valeur par défaut. Source : ' + SOURCE_LAMBDA + ', § ' + m.par + '.';
        listeM.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q === ev.currentTarget));
        const e = b.querySelector('[name=e]');
        if (!e.value.trim()) e.focus();
      }
    }, m.nom));
  });
}
function boiteAmbiances() {
  const b = ouvrirBoite({
    id: 'ambiances', titre: 'Ambiances',
    corps: [html('div', { class: 'choixType' }, Object.entries(Object.assign({}, TYPES_PAROI, { perso: { nom: 'Autre (Rsi et Rse à saisir)' } })).map(([c, t]) =>
      html('label', {}, html('input', { type: 'radio', name: 'type', value: c, checked: et.type === c }), ' ' + t.nom))),
    champ('Ti', 'Température intérieure Ti', pourChamp(et.Ti), '°C', { autofocus: true }), champ('Te', 'Température extérieure Te', pourChamp(et.Te), '°C'),
    champ('Rsi', 'Résistance superficielle Rsi', pourChamp(et.Rsi), 'm²·K/W'), champ('Rse', 'Résistance superficielle Rse', pourChamp(et.Rse), 'm²·K/W'),
    html('p', { class: 'aide' }, SOURCE_RS)],
    valider: bo => {
      const v = n => lire(bo, n, { Ti: 'Ti', Te: 'Te', Rsi: 'Rsi', Rse: 'Rse' }[n], n[0] === 'R' ? { min: 0 } : {});
      const Ti = v('Ti'), Te = v('Te'), Rsi = v('Rsi'), Rse = v('Rse');
      let type = bo.querySelector('[name=type]:checked').value;
      if (TYPES_PAROI[type] && (TYPES_PAROI[type].Rsi !== Rsi || TYPES_PAROI[type].Rse !== Rse)) type = 'perso';
      modifier(q => definirAmbiances(q, type, Ti, Te, Rsi, Rse));
    }
  });
  b.querySelectorAll('[name=type]').forEach(r => r.addEventListener('change', () => {
    const t = TYPES_PAROI[r.value];
    if (t) { b.querySelector('[name=Rsi]').value = pourChamp(t.Rsi); b.querySelector('[name=Rse]').value = pourChamp(t.Rse); }
  }));
}
function boiteNouvelle() {
  ouvrirBoite({
    id: 'nouvelle', titre: 'Nouvelle paroi', corps: [champ('titre', 'Nom de l\'étude (facultatif)', '', undefined, { autofocus: true })],
    valider: bo => {
      const t = bo.querySelector('[name=titre]').value.trim();
      modifier(q => { const v = etudeThermiqueVide(); v.titre = t; v.Ti = q.Ti; v.Te = q.Te; v.type = q.type; v.Rsi = q.Rsi; v.Rse = q.Rse; Object.assign(q, v); });
    }
  });
}

/* ---------------- dessin ---------------- */
function dessiner() {
  const s = $('#dessin');
  s.innerHTML = '';
  const cw = Math.max(1, s.clientWidth), ch = Math.max(1, s.clientHeight), n = nombreParois();
  const z = Math.max(1, 330 * n / cw, 330 / ch), W = cw * z, H = ch * z;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  for (let k = 0; k < n; k++) paroi(s, k, W * k / n, W / n, H);
  if (n === 2) svg('line', { x1: W / 2, y1: 10, x2: W / 2, y2: H - 10, class: 'separateur' }, s);
}
/** Un matériau (nom et λ) garde la même teinte dans les deux parois. */
function teinte(c) {
  const cles = [...new Set(et.parois.flatMap(p => p.couches).map(q => q.nom + q.lambda))];
  return TEINTES[cles.indexOf(c.nom + c.lambda) % TEINTES.length];
}
function paroi(s, k, x0, L, H) {
  const g = svg('g', { class: 'paroi', 'data-paroi': k }, s), p = et.parois[k].couches, r = res[k];
  texteSvg(g, x0 + L / 2, 26, NOM(k), { class: 'titreDiagramme', 'text-anchor': 'middle' });
  if (!p.length) {
    texteSvg(g, x0 + L / 2, H / 2, 'Clique sur « Ajouter une couche ».', { class: 'grand', 'text-anchor': 'middle' });
    texteSvg(g, x0 + L / 2, H / 2 + 26, 'De l\'intérieur vers l\'extérieur.', { class: 'discret', 'text-anchor': 'middle' });
    return;
  }
  // largeurs : proportionnelles à l'épaisseur, jamais sous 22 px
  const mx = Math.max(60, L * 0.14), dispo = L - 2 * mx, mini = Math.min(22, dispo / p.length);
  const libre = dispo - mini * p.length, xs = [x0 + mx];
  p.forEach((c, i) => xs.push(xs[i] + mini + libre * c.e / r.epaisseur));
  const y0 = 64, y1 = H - 96;
  p.forEach((c, i) => {
    const q = svg('g', { class: 'objet couche', 'data-couche': c.id, 'data-paroi': k }, g);
    svg('rect', { x: xs[i], y: y0, width: xs[i + 1] - xs[i], height: y1 - y0, fill: teinte(c), class: 'remplissage' }, q);
    svg('circle', { cx: (xs[i] + xs[i + 1]) / 2, cy: y0 - 14, r: 10, class: 'pastille' }, q);
    texteSvg(q, (xs[i] + xs[i + 1]) / 2, y0 - 9.5, i + 1, { class: 'numero', 'text-anchor': 'middle' });
    if (xs[i + 1] - xs[i] > 40) texteSvg(q, (xs[i] + xs[i + 1]) / 2, y1 - 10, fr(c.e * 1000) + ' mm', { class: 'epaisseur', 'text-anchor': 'middle' });
  });
  // températures
  const tmin = Math.min(et.Ti, et.Te), tmax = Math.max(et.Ti, et.Te), amp = tmax - tmin || 1;
  const Y = t => y1 - 34 - (y1 - y0 - 60) * (t - tmin) / amp;
  const pts = [[x0 + 8, et.Ti], [xs[0] - Math.min(26, mx / 2), et.Ti]].concat(r.T.map((t, i) => [xs[i], t]), [[xs[xs.length - 1] + Math.min(26, mx / 2), et.Te], [x0 + L - 8, et.Te]]);
  svg('path', { d: pts.map(([x, t], i) => (i ? 'L' : 'M') + x.toFixed(1) + ',' + Y(t).toFixed(1)).join(''), class: 'courbe chaud' }, g);
  const ligne = [[], [], []];
  r.T.forEach((t, i) => {
    svg('circle', { cx: xs[i], cy: Y(t), r: 4, class: 'extreme' }, g);
    const u = fr(t, 1) + ' °C', l = u.length * 3.6 + 5;
    const j = ligne.findIndex(q => !q.some(([a, b]) => xs[i] - l < b && xs[i] + l > a));
    if (j < 0) return;
    ligne[j].push([xs[i] - l, xs[i] + l]);
    svg('line', { x1: xs[i], y1: y1, x2: xs[i], y2: y1 + 8 + 16 * j, class: 'rappel' }, g);
    texteSvg(g, xs[i], y1 + 20 + 16 * j, u, { class: 'valeurExtreme temperature', 'text-anchor': 'middle' });
  });
  texteSvg(g, x0 + 10, Y(et.Ti) - 10, 'Intérieur', { class: 'discret' }); texteSvg(g, x0 + 10, Y(et.Ti) + 18, fr(et.Ti) + ' °C');
  texteSvg(g, x0 + L - 10, Y(et.Te) - 10, 'Extérieur', { class: 'discret', 'text-anchor': 'end' }); texteSvg(g, x0 + L - 10, Y(et.Te) + 18, fr(et.Te) + ' °C', { 'text-anchor': 'end' });
  texteSvg(g, x0 + L / 2, H - 14, 'R = ' + fr(r.RT, 2) + ' m²·K/W  |  U = ' + fr(r.U, 3) + ' W/(m²·K)  |  φ = ' + fr(r.phi, 2) + ' W/m²', { class: 'resume', 'text-anchor': 'middle' });
}

/* ---------------- affichage ---------------- */
function tableauCouches(k) {
  const r = res[k], l = et.parois[k].couches;
  return html('table', { class: 'couches' }, html('caption', {}, NOM(k)),
    html('tbody', {}, l.map((c, i) => html('tr', { tabindex: 0, 'data-couche': c.id, 'data-paroi': k, title: 'Modifier ou supprimer' },
      html('td', {}, String(i + 1)), html('td', {}, c.nom), html('td', {}, fr(c.e * 1000) + ' mm'), html('td', {}, 'λ ' + fr(c.lambda)), html('td', {}, 'R ' + fr(r.R[i], 3))))));
}
function afficher() {
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Thermique';
  $('#titre').textContent = et.titre;
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  $('#b-comparer').classList.toggle('actif', et.comparer);
  $('#b-comparer').setAttribute('aria-pressed', et.comparer);
  const z = $('#listes');
  z.innerHTML = '';
  for (let k = 0; k < nombreParois(); k++) {
    z.append(html('button', { type: 'button', class: 'ajouter', id: 'ajouter-' + 'AB'[k], onclick: () => boiteCouche(k) }, 'Ajouter une couche' + (et.comparer ? ' (' + 'AB'[k] + ')' : '')));
    if (et.parois[k].couches.length) z.append(tableauCouches(k));
  }
  const e = $('#etat');
  e.innerHTML = '';
  [['Type', et.type === 'perso' ? 'autre' : TYPES_PAROI[et.type].nom], ['Ti', fr(et.Ti) + ' °C'], ['Te', fr(et.Te) + ' °C'], ['Rsi', fr(et.Rsi) + ' m²·K/W'], ['Rse', fr(et.Rse) + ' m²·K/W']]
    .forEach(([a, b]) => e.append(html('span', {}, html('em', {}, a + ' : '), b)));
  afficherMessage();
  dessiner();
}
function pourcent(a, b) { const v = ecart(a, b) * 100; return (v > 0 ? '+' : '') + fr(v, 0) + ' %'; }
function afficherMessage() {
  const m = $('#message'), [a, b] = res;
  let texte, genre;
  m.innerHTML = '';
  if (message) { texte = message.texte; genre = message.genre; }
  else if (!et.parois[0].couches.length) { texte = 'Ajoute les couches de la paroi, de l\'intérieur vers l\'extérieur.'; genre = 'info'; }
  else if (et.comparer && b.ok && a.ok) {
    texte = 'De A vers B :  résistance ' + pourcent(a.RT, b.RT) + '   |   flux ' + (a.phi ? pourcent(a.phi, b.phi) : '—') + '   |   épaisseur ' + fr((b.epaisseur - a.epaisseur) * 1000) + ' mm' +
      (Math.abs(a.U - b.U) < 1e-9 ? '   |   mêmes performances.' : '   |   la plus isolante : paroi ' + (b.U < a.U ? 'B' : 'A') + '.');
    genre = 'ok';
  } else if (et.comparer) { texte = 'Ajoute les couches de la paroi ' + (a.ok ? 'B' : 'A') + ' pour comparer.'; genre = 'info'; }
  else { texte = 'Calcul à jour.  R = ' + fr(a.RT, 2) + ' m²·K/W   |   U = ' + fr(a.U, 3) + ' W/(m²·K)   |   Densité de flux φ = ' + fr(a.phi, 2) + ' W/m²   |   Face intérieure : ' + fr(a.Tsi, 1) + ' °C'; genre = 'ok'; }
  m.textContent = texte;
  m.className = genre;
  const s = !message && !et.parois[0].couches.length && relire();
  if (s) {
    const d = new Date(s.date);
    m.append('  Étude gardée : ' + (s.etude.titre || 'sans nom') + ' (' + d.toLocaleDateString('fr-FR') + '). ',
      html('button', { type: 'button', id: 'reprendre', onclick: () => remplacer(s.etude) }, 'Reprendre'), ' ',
      html('button', { type: 'button', id: 'oublier', onclick: () => { try { stockage().removeItem(CLE); } catch (err) { /* rien */ } afficher(); } }, 'Effacer'));
  }
}
function remplacer(e) { modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); }); }

/* ---------------- menu d'une couche, menus ---------------- */
function menu(articles, x, y) {
  const m = $('#menu');
  m.innerHTML = '';
  articles.forEach(([t, f]) => m.append(html('button', { type: 'button', onclick: () => { m.hidden = true; f(); } }, t)));
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
}
function menuCouche(ev) {
  const t = ev.target.closest && ev.target.closest('[data-couche]');
  if (!t) return;
  ev.stopPropagation();
  const k = +t.dataset.paroi, l = et.parois[k].couches, i = l.findIndex(c => c.id === t.dataset.couche), c = l[i];
  const a = [['Modifier : ' + c.nom, () => boiteCouche(k, c)]];
  if (i > 0) a.push(['Déplacer vers l\'intérieur', () => essayer(q => deplacerCouche(q, k, c.id, -1))]);
  if (i < l.length - 1) a.push(['Déplacer vers l\'extérieur', () => essayer(q => deplacerCouche(q, k, c.id, 1))]);
  a.push(['Supprimer : ' + c.nom, () => essayer(q => supprimerCouche(q, k, c.id))]);
  const r = t.getBoundingClientRect();
  menu(a, (ev.clientX || r.left) + 4, (ev.clientY || r.bottom) + 4);
}

/* ---------------- fichier, notice ---------------- */
function enregistrer() {
  if (!et.parois[0].couches.length) { signaler('Ajoute une couche avant d\'enregistrer.', 'info'); return; }
  const nom = ((et.titre || 'paroi').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'paroi') + '-thermique.json';
  const url = URL.createObjectURL(new Blob([JSON.stringify(et, null, 2)], { type: 'application/json' })), a = html('a', { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  signaler('Étude enregistrée : ' + nom + ' (dossier Téléchargements).', 'info');
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function contenuNotice() {
  const z = html('div', { class: 'notice' }, html('h1', {}, 'Notice de calcul – Thermique'),
    html('p', {}, (et.titre ? 'Étude : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Régime permanent, paroi plane sans pont thermique.'),
    html('section', {}, html('h2', {}, 'Données – Ambiances'), html('p', {}, 'Ti = ' + fr(et.Ti) + ' °C ; Te = ' + fr(et.Te) + ' °C ; Rsi = ' + fr(et.Rsi) + ' ; Rse = ' + fr(et.Rse) + ' m²·K/W'), html('p', { class: 'aide' }, SOURCE_RS)));
  for (let k = 0; k < nombreParois(); k++) {
    const r = res[k];
    if (!r.ok) continue;
    const ligne = (a, t) => html(t || 'td', {}, a);
    z.append(html('section', {}, html('h2', {}, NOM(k)), html('table', {},
      html('thead', {}, html('tr', {}, ['Couche', 'e (mm)', 'λ (W/(m·K))', 'R = e/λ (m²·K/W)', 'T côté int. (°C)', 'T côté ext. (°C)'].map(t => ligne(t, 'th')))),
      html('tbody', {}, et.parois[k].couches.map((c, i) => html('tr', {}, [(i + 1) + '. ' + c.nom, fr(c.e * 1000), fr(c.lambda), fr(r.R[i], 3), fr(r.T[i], 2), fr(r.T[i + 1], 2)].map(t => ligne(t)))))),
    html('p', {}, 'RT = Rsi + ΣR + Rse = ' + fr(et.Rsi) + ' + ' + fr(r.somme, 3) + ' + ' + fr(et.Rse) + ' = ' + fr(r.RT, 3) + ' m²·K/W'),
    html('p', {}, 'U = 1 / RT = ' + fr(r.U, 3) + ' W/(m²·K)'),
    html('p', {}, 'φ = U × (Ti − Te) = ' + fr(r.U, 3) + ' × (' + fr(et.Ti) + ' − ' + (et.Te < 0 ? '(' + fr(et.Te) + ')' : fr(et.Te)) + ') = ' + fr(r.phi, 2) + ' W/m²')));
  }
  z.append(html('p', { class: 'aide' }, 'Les conductivités choisies dans la bibliothèque viennent de : ' + SOURCE_LAMBDA + '. Les autres ont été saisies.'));
  return z;
}
function imprimer(...c) { const z = $('#impression'); z.innerHTML = ''; z.append(...c); window.print(); }
function copie() { const c = $('#dessin').cloneNode(true); c.removeAttribute('id'); return c; }
function editer() {
  if (!res[0].ok) { signaler(res[0].message, 'info'); return; }
  ouvrirBoite({ id: 'notice', titre: 'Notice de calcul', large: true, sansOK: true, corps: [contenuNotice()],
    boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => imprimer(copie(), contenuNotice()) }, 'Imprimer la notice')] });
}
function annuler() { if (historique.peutAnnuler()) { historique.annuler(); message = null; actualiser(); garder(); } }
function retablir() { if (historique.peutRetablir()) { historique.retablir(); message = null; actualiser(); garder(); } }

/* ---------------- démarrage ---------------- */
const BARRE = [['nouvelle', 'Nouvelle paroi', boiteNouvelle], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler], ['retablir', 'Rétablir', retablir], null,
  ['ambiances', 'Ambiances', boiteAmbiances], ['comparer', 'Comparer deux parois', () => essayer(q => comparer(q, !q.comparer))]];
BARRE.forEach(b => $('#barre').append(b ? html('button', { type: 'button', id: 'b-' + b[0], onclick: b[2] }, b[1]) : html('span', { class: 'sep' })));
$('#dessin').addEventListener('click', menuCouche);
$('#listes').addEventListener('click', menuCouche);
$('#listes').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('tr')) menuCouche(ev); });
document.addEventListener('click', ev => { if (!ev.target.closest('#menu')) $('#menu').hidden = true; });
document.addEventListener('keydown', ev => {
  if ($('#boite').open) return;
  if (ev.key === 'Escape') { $('#menu').hidden = true; return; }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const k = ev.key.toLowerCase(), f = k === 'z' && !ev.shiftKey ? annuler : (k === 'y' || k === 'z' ? retablir : { s: enregistrer, o: ouvrir }[k]);
  if (f) { ev.preventDefault(); f(); }
});
$('#fichier').addEventListener('change', () => {
  const f = $('#fichier').files[0];
  if (f) f.text().then(t => remplacer(lireEtudeThermique(t))).catch(err => signaler(err.message, 'erreur'));
});
window.addEventListener('resize', dessiner);
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
actualiser();
