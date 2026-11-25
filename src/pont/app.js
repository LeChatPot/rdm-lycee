/* =====================================================================
   Pont thermique – page : barre, dessin de la coupe, isothermes, notice.
   Reprend l'allure et les outils des pages Flexion et Thermique.
   ===================================================================== */
import { $, svg, texteSvg, html } from '../interface/base.js';
import { ouvrirBoite, champ, lire } from '../interface/boite.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, pourChamp } from '../modele/nombres.js';
import { CONDUCTIVITES, SOURCE_LAMBDA } from '../thermique/materiaux.js';
import { TYPES_PAROI, SOURCE_RS } from '../thermique/paroi.js';
import { calculerPont, temperatureEn, isotherme } from './calcul.js';
import { comparerCriteres, texteEcart, bilanCriteres } from '../modele/criteres.js';
import { tableauAB } from '../interface/tableau_ab.js';
import { etudePontVide, garderReference, ajouterBloc, modifierBloc, supprimerBloc, ordonnerBloc, lireEtudePont } from './etude.js';
import { EXEMPLES_PONT, zoneAir } from './exemples.js';

const CLE = 'rdm-lycee-pont', TEINTES = ['#8fa3b8', '#c9b48a', '#d98f7a', '#7fb3a0', '#b59ac9', '#d6c36a'];
const SOURCE_PONT = 'Conduction 2D en régime permanent, pour 1 m de profondeur. ψ = Φ/ΔT − Σ U·l, dimensions intérieures (Règles Th-Bat 2020 du 29/04/2026, formule 273). Coupe à plus de 1 m de la liaison (figure 142). Indicatif : les règles complètes sont dans NF EN ISO 10211.';
const historique = creerHistorique(etudePontVide());
let et, res, vue = 'coupe', message = null, garde = true, point = null, repere = null;

function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function modifier(op) { historique.modifier(op); message = null; point = null; actualiser(); garder(); }
function essayer(op) { try { modifier(op); } catch (err) { signaler(err.message, 'erreur'); } }
function garder() {
  if (!et.blocs.length) return;
  try { stockage().setItem(CLE, JSON.stringify({ date: Date.now(), etude: JSON.stringify(et) })); garde = true; } catch (err) { garde = false; }
}
function relire() { try { const o = JSON.parse(stockage().getItem(CLE)); return o && { date: o.date, etude: lireEtudePont(o.etude) }; } catch (err) { return null; } }
function signaler(texte, genre) { message = { texte, genre }; afficherMessage(); }
function actualiser() { et = historique.courant(); res = calculerPont(et.blocs); afficher(); }
/** Nouvelle coupe : la référence A est gardée. */
function changerCoupe(e) { e.reference = et.reference; remplacer(e); }
function comparerCoupe() {
  if (et.reference) { modifier(q => garderReference(q, null)); return; }
  if (!res.ok) { signaler(res.message, 'info'); return; }
  modifier(q => garderReference(q, { titre: et.titre, phi: res.phi, psi: res.psi, Tmin: res.Tmin, fRsi: res.fRsi }));
  signaler('Cette coupe est la référence A. Modifie-la, ou ouvre une autre coupe : elle sera B.', 'info');
}
function criteresCoupes() {
  const a = et.reference, l = (nom, k, sens, texte, mieux, signe) => ({ nom, a: a[k], b: res[k], sens, texte, mieux, signe });
  return comparerCriteres([l('Pertes Φ', 'phi', 'min', v => fr(v, 2) + ' W/m', 'moins de pertes'), l('Pont thermique ψ', 'psi', 'min', v => fr(v, 3) + ' W/(m·K)', 'pont plus faible', true), l('Face intérieure la plus froide', 'Tmin', 'max', v => fr(v, 1) + ' °C', 'moins froide', true), l('Facteur f', 'fRsi', 'max', v => fr(v, 2), 'moins de risque d\'humidité', true)]);
}
function afficherComparaison() {
  const z = $('#tableauAB'), vu = vue === 'comparaison';
  z.hidden = !vu; $('#dessin').style.display = vu ? 'none' : '';
  z.replaceChildren();
  if (!vu) return;
  if (!res.ok) { z.textContent = res.message; return; }
  const l = criteresCoupes(), n = ['A : ' + et.reference.titre, 'B : ' + (et.titre || 'coupe actuelle')];
  z.replaceChildren(tableauAB(l, n[0], n[1], texteEcart, false), html('p', { class: 'bilanAB' }, bilanCriteres(l, 'A', 'B')));
}
function remplacer(e) { modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); }); }

/* ---------------- boîtes ---------------- */
function boiteBloc(c, copie) {
  const listeM = html('div', { class: 'bibliotheque' }), d = c || copie;
  let genre = d && d.air ? d.air : 'matiere';
  const mm = v => pourChamp(+(v * 1000).toFixed(6));
  const b = ouvrirBoite({
    id: 'bloc', large: true, titre: c ? 'Modifier le bloc' : 'Ajouter un bloc',
    corps: [html('div', { class: 'deux' }, listeM, html('div', {},
      champ('nom', 'Nom', d ? d.nom : ''),
      champ('lambda', 'Conductivité λ', d && d.lambda ? pourChamp(d.lambda) : '', 'W/(m·K)'),
      champ('T', 'Température de l\'air', d && d.air ? pourChamp(d.T) : '', '°C'),
      champ('Rs', 'Résistance superficielle Rs', d && d.air ? pourChamp(d.Rs) : '', 'm²·K/W'),
      champ('x', 'x du coin bas gauche', d ? mm(d.x) : '0', 'mm'), champ('y', 'y du coin bas gauche', d ? mm(d.y) : '0', 'mm'),
      champ('l', 'Largeur', d ? mm(d.l) : '', 'mm', { autofocus: true }), champ('h', 'Hauteur', d ? mm(d.h) : '', 'mm'),
      html('p', { class: 'aide', id: 'sourceLambda' }, 'Choisis un matériau ou une zone d\'air à gauche, ou écris le nom et λ lus dans ton dossier ressource.')))],
    valider: bo => {
      const nom = bo.querySelector('[name=nom]').value.trim();
      if (!nom) { const err = new Error('Il manque une valeur : nom.'); err.champ = bo.querySelector('[name=nom]'); throw err; }
      const v = { nom };
      if (genre === 'matiere') v.lambda = lire(bo, 'lambda', 'Conductivité λ', { positif: true });
      else { v.air = genre; v.T = lire(bo, 'T', 'Température de l\'air'); v.Rs = lire(bo, 'Rs', 'Rs', { min: 0 }); }
      v.x = lire(bo, 'x', 'x') / 1000; v.y = lire(bo, 'y', 'y') / 1000;
      v.l = lire(bo, 'l', 'Largeur', { positif: true }) / 1000; v.h = lire(bo, 'h', 'Hauteur', { positif: true }) / 1000;
      modifier(q => { if (c) modifierBloc(q, c.id, v); else ajouterBloc(q, v); });
    }
  });
  const montrer = () => {
    const cache = (n, oui) => { b.querySelector('[name=' + n + ']').closest('label').hidden = oui; };
    cache('lambda', genre !== 'matiere'); cache('T', genre === 'matiere'); cache('Rs', genre === 'matiere');
  };
  const choisir = bouton => listeM.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q === bouton));
  const suite = () => { const l = b.querySelector('[name=l]'); if (!l.value.trim()) l.focus(); };
  listeM.append(html('strong', {}, 'Air'));
  [['int', 'Zone d\'air intérieur'], ['ext', 'Zone d\'air extérieur']].forEach(([a, t]) => listeM.append(html('button', {
    type: 'button', 'data-materiau': a, onclick: ev => {
      genre = a; montrer(); choisir(ev.currentTarget);
      const z = zoneAir(a, 0, 0, 1, 1);
      b.querySelector('[name=nom]').value = z.nom; b.querySelector('[name=T]').value = pourChamp(z.T); b.querySelector('[name=Rs]').value = pourChamp(z.Rs);
      $('#sourceLambda').textContent = SOURCE_RS + ' Plafond : Rsi ' + fr(TYPES_PAROI.plafond.Rsi) + ' ; plancher bas : Rsi ' + fr(TYPES_PAROI.plancher.Rsi) + '. Place la zone contre les blocs qu\'elle touche.';
      suite();
    }
  }, t)));
  let groupe = '';
  CONDUCTIVITES.forEach(m => {
    if (m.groupe !== groupe) { groupe = m.groupe; listeM.append(html('strong', {}, groupe)); }
    listeM.append(html('button', {
      type: 'button', 'data-materiau': m.nom, onclick: ev => {
        genre = 'matiere'; montrer(); choisir(ev.currentTarget);
        b.querySelector('[name=nom]').value = m.nom.replace(/ \(.*\)$/, ''); b.querySelector('[name=lambda]').value = pourChamp(m.lambda);
        $('#sourceLambda').textContent = m.nom + ' : λ = ' + fr(m.lambda) + ' W/(m·K), valeur par défaut. Source : ' + SOURCE_LAMBDA + ', § ' + m.par + '.';
        suite();
      }
    }, m.nom));
  });
  montrer();
}
function boiteNouvelle() {
  ouvrirBoite({ id: 'nouvelle', titre: 'Nouvelle coupe', corps: [champ('titre', 'Nom de l\'étude (facultatif)', '', undefined, { autofocus: true })],
    valider: bo => { const t = bo.querySelector('[name=titre]').value.trim(), v = etudePontVide(); v.titre = t; changerCoupe(v); vue = 'coupe'; afficher(); } });
}
function boiteExemples() {
  const b = ouvrirBoite({ id: 'exemples', titre: 'Exemples', sansOK: true, corps: [html('div', { class: 'bibliotheque' }, EXEMPLES_PONT.map((x, i) => html('button', {
    type: 'button', 'data-exemple': i, onclick: () => { b.close(); changerCoupe(x.etude()); }
  }, x.nom))), html('p', { class: 'aide' }, 'L\'exemple remplace l\'étude en cours (Ctrl+Z pour revenir). Repère : pour un plancher intermédiaire et un mur en béton, les Règles Th-Bat (§ 5.3.1.4) donnent par défaut ψ = 1,14 isolé par l\'intérieur et 0,11 par l\'extérieur, avec des hypothèses défavorables.')] });
}

/* ---------------- dessin ---------------- */
function teinte(b) {
  const cles = [...new Set(et.blocs.filter(q => !q.air).map(q => q.nom + q.lambda))];
  return TEINTES[cles.indexOf(b.nom + b.lambda) % TEINTES.length];
}
function dessiner() {
  const s = $('#dessin');
  s.innerHTML = '';
  const W = Math.max(1, s.clientWidth), H = Math.max(1, s.clientHeight);
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!et.blocs.length) {
    texteSvg(s, W / 2, H / 2, 'Clique sur « Ajouter un bloc », ou ouvre un exemple.', { class: 'grand', 'text-anchor': 'middle' });
    texteSvg(s, W / 2, H / 2 + 26, 'Une coupe se dessine avec des rectangles : matériaux et zones d\'air.', { class: 'discret', 'text-anchor': 'middle' });
    return;
  }
  const m = (f, t) => f(...et.blocs.map(t)), x0 = m(Math.min, b => b.x), x1 = m(Math.max, b => b.x + b.l), y0 = m(Math.min, b => b.y), y1 = m(Math.max, b => b.y + b.h);
  const k = Math.min((W - 60) / (x1 - x0), (H - 90) / (y1 - y0)), dx = (W - k * (x1 - x0)) / 2, dy = (H - 30 + k * (y1 - y0)) / 2;
  const X = x => dx + k * (x - x0), Y = y => dy - k * (y - y0);
  repere = { X, Y, x: v => x0 + (v - dx) / k, y: v => y0 + (dy - v) / k };
  const iso = vue === 'isothermes' && res.ok;
  et.blocs.forEach(b => {
    const g = svg('g', { class: 'objet bloc' + (iso ? ' blocFaible' : ''), 'data-bloc': b.id }, s);
    // fond plein : ce qui est recouvert ne se voit pas
    const cadre = { x: X(b.x), y: Y(b.y + b.h), width: k * b.l, height: k * b.h };
    svg('rect', Object.assign({ class: 'fondBloc' }, cadre), g);
    svg('rect', Object.assign({ class: b.air ? 'zoneAir ' + b.air : 'remplissage', fill: b.air ? undefined : teinte(b) }, cadre), g);
    if (!b.air && !iso) svg('title', {}, g).textContent = b.nom + ', λ = ' + fr(b.lambda) + ' W/(m·K), ' + fr(b.l * 1000) + ' × ' + fr(b.h * 1000) + ' mm';
  });
  const courbes = iso ? isothermes(s, X, Y) : [];
  // étiquettes au-dessus de tout, sans se recouvrir, de la plus utile à la moins utile
  const pris = [], poser = (x, y, texte, ancre, cl) => {
    const l = texte.length * 6.6 + 6, a = ancre === 'middle' ? x - l / 2 : (ancre === 'end' ? x - l : x);
    if (a < 2 || a + l > W - 2 || pris.some(p => p.a < a + l && p.b > a && Math.abs(p.y - y) < 15)) return false;
    pris.push({ a, b: a + l, y });
    texteSvg(s, x, y, texte, { class: cl, 'text-anchor': ancre });
    return true;
  };
  const marquer = (x, y, texte) => {
    svg('circle', { cx: x, cy: y, r: 5, class: 'point' }, s);
    [[10, -8, 'start'], [10, 18, 'start'], [-10, -8, 'end'], [-10, 18, 'end']].some(([p, q, c]) => poser(x + p, y + q, texte, c, 'valeurExtreme isoTexte'));
    pris.push({ a: x - 8, b: x + 8, y: y + 4 });
  };
  if (point) marquer(X(point.x), Y(point.y), fr(point.T, 1) + ' °C');
  if (iso && res.Tmin !== undefined) marquer(X(res.xMin), Y(res.yMin), 'min ' + fr(res.Tmin, 1) + ' °C');
  et.blocs.forEach((b, i) => {
    const v = visible(b, i);
    if (!v) return;
    if (!b.air) { if (!iso) poser(X(v.x), Y(v.y) + 4, String(i + 1), 'middle', 'nomBloc'); return; }
    const texte = b.nom.replace('Air ', '').replace(/^./, c => c.toUpperCase()) + ' ' + fr(b.T) + ' °C', large = k * b.l > texte.length * 6.6 + 10, gauche = X(b.x + b.l / 2) < W / 2;
    const x = large ? X(v.x) : (gauche ? X(b.x + b.l) - 6 : X(b.x) + 6);
    [0, -40, 40, -80, 80].some(d => poser(x, Y(v.y) + 4 + d, texte, large ? 'middle' : (gauche ? 'end' : 'start'), 'nomBloc discret'));
  });
  courbes.forEach(c => [0.5, 0.25, 0.75, 0.1, 0.9, 0.4, 0.6].some(u => { const q = c.S[Math.floor(u * (c.S.length - 1))]; return poser(X(q[0]), Y(q[1]) + 4, c.texte, 'middle', 'isoTexte'); }));
  if (res.ok) texteSvg(s, W / 2, H - 12, 'Φ = ' + fr(res.phi, 2) + ' W/m' + (res.psi !== undefined ? '  |  ψ = ' + fr(res.psi, 3) + ' W/(m·K)' : ''), { class: 'resume', 'text-anchor': 'middle' });
}
/** Point visible d'un bloc, le plus près possible de son milieu. */
function visible(b, i) {
  let mieux = null;
  for (let p = 1; p < 12; p++) for (let q = 1; q < 12; q++) {
    const x = b.x + b.l * p / 12, y = b.y + b.h * q / 12, d = Math.hypot(p - 6, q - 6);
    if (et.blocs.slice(i + 1).some(c => x > c.x && x < c.x + c.l && y > c.y && y < c.y + c.h)) continue;
    if (!mieux || d < mieux.d) mieux = { x, y, d };
  }
  return mieux;
}
/** Pas rond donnant une dizaine de courbes. */
function pasIso(amp) { const p = Math.pow(10, Math.floor(Math.log10(amp / 8))); return [1, 2, 5, 10].map(q => q * p).find(q => amp / q <= 12); }
/** Trace les courbes et rend celles à étiqueter (une sur deux d'abord). */
function isothermes(s, X, Y) {
  const tmin = res.T.reduce((a, b) => Math.min(a, b)), tmax = res.T.reduce((a, b) => Math.max(a, b)), L = [];
  if (!(tmax - tmin > 1e-6)) return L;
  const pas = pasIso(tmax - tmin), dec = Math.max(0, -Math.floor(Math.log10(pas)));
  for (let n = Math.ceil(tmin / pas - 1e-9); n * pas < tmax; n++) {
    const v = n * pas, S = isotherme(res, et.blocs, v), f = (v - tmin) / (tmax - tmin);
    if (!S.length) continue;
    const c = 'rgb(' + [110 + 145 * f, 170 + 10 * f, 255 - 165 * f].map(Math.round).join(',') + ')';
    svg('path', { d: S.map(q => 'M' + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1) + 'L' + X(q[2]).toFixed(1) + ',' + Y(q[3]).toFixed(1)).join(''), class: 'iso', stroke: c }, s);
    L.push({ S, texte: fr(v, dec) + ' °C', rang: n % 2 });
  }
  return L.filter(c => !c.rang).concat(L.filter(c => c.rang));
}

/* ---------------- affichage ---------------- */
function afficher() {
  if (vue === 'comparaison' && !et.reference) vue = 'coupe';
  $('#onglet-comparaison').hidden = !et.reference;
  $('#b-comparer').classList.toggle('actif', !!et.reference); $('#b-comparer').textContent = et.reference ? 'Oublier la référence A' : 'Garder comme référence A';
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Pont thermique';
  $('#titre').textContent = et.titre;
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  document.querySelectorAll('#onglets button').forEach(q => { q.classList.toggle('actif', q.dataset.vue === vue); q.setAttribute('aria-selected', q.dataset.vue === vue); });
  const z = $('#listes');
  z.innerHTML = '';
  z.append(html('button', { type: 'button', class: 'ajouter', id: 'ajouter', onclick: () => boiteBloc() }, 'Ajouter un bloc'));
  if (et.blocs.length) z.append(html('table', { class: 'couches blocs' }, html('caption', {}, 'Blocs (le dernier recouvre les autres)'), html('tbody', {}, et.blocs.map((b, i) => html('tr', { tabindex: 0, 'data-bloc': b.id, title: 'Modifier, déplacer ou supprimer' },
    html('td', {}, String(i + 1)), html('td', {}, b.nom), html('td', {}, fr(b.l * 1000) + ' × ' + fr(b.h * 1000)), html('td', {}, b.air ? fr(b.T) + ' °C' : 'λ ' + fr(b.lambda)))))));
  const e = $('#etat');
  e.innerHTML = '';
  [['Blocs', String(et.blocs.length)]].concat(res.ok ? [['Flux entrant', fr(res.phi, 2) + ' W/m']] : [])
    .concat(res.L2D !== undefined ? [['L2D', fr(res.L2D, 3) + ' W/(m·K)']] : []).concat(res.ok ? [['Maillage', fr(res.noeuds) + ' nœuds, écart ' + fr(res.ecartMaillage * 100, 2) + ' %'], ['Dimensions', 'mm']] : [['Dimensions', 'mm']])
    .forEach(([a, b]) => e.append(html('span', {}, html('em', {}, a + ' : '), b)));
  afficherMessage();
  afficherComparaison();
  if (vue !== 'comparaison') dessiner();
}
function phrase() {
  if (res.psi === undefined) return 'Flux entrant Φ = ' + fr(res.phi, 2) + ' W par mètre.' + (res.L2D === undefined ? ' ψ demande une zone intérieure et une zone extérieure, chacune à une seule température.' : ' Aucune paroi courante trouvée aux bords : ψ n\'est pas calculé.');
  const c = res.phiInt - res.psi * (res.Ti - res.Te);
  return 'Flux Φ = ' + fr(res.phiInt, 2) + ' W/m, dont ' + fr(res.psi * (res.Ti - res.Te), 2) + ' à cause du pont thermique' + (c > 0 ? ' (' + (res.psi > 0 ? '+' : '') + fr(100 * res.psi * (res.Ti - res.Te) / c, 0) + ' % par rapport aux parois seules)' : '') +
    '   |   ψ = ' + fr(res.psi, 3) + ' W/(m·K)   |   face intérieure la plus froide : ' + fr(res.Tmin, 1) + ' °C (f = ' + fr(res.fRsi, 2) + ')';
}
function afficherMessage() {
  const m = $('#message');
  let texte, genre;
  m.innerHTML = '';
  if (message) { texte = message.texte; genre = message.genre; }
  else if (!et.blocs.length) { texte = 'Ajoute les blocs de la coupe, puis les zones d\'air intérieur et extérieur.'; genre = 'info'; }
  else if (!res.ok) { texte = res.message; genre = 'info'; }
  else if (res.ecartMaillage > 0.01) { texte = phrase() + '\nAttention : le résultat dépend encore du maillage (écart ' + fr(res.ecartMaillage * 100, 1) + ' %).'; genre = 'attention'; }
  else if (res.psi !== undefined && Math.abs(res.psi) > 1e-6 && res.parois.some(p => p.l < 1 - 1e-9)) { texte = phrase() + '\nAttention : un bord de la coupe est à moins de 1 m de la liaison ; éloigne-le pour que ψ soit juste.'; genre = 'attention'; }
  else if (vue === 'comparaison') { texte = 'Pour chaque critère, la meilleure valeur est encadrée. Écart de moins de 2 % : presque égal.'; genre = 'ok'; }
  else { texte = phrase() + (vue === 'isothermes' ? '\nClique sur la coupe pour lire une température.' : ''); genre = 'ok'; }
  m.textContent = texte;
  m.className = genre;
  const s = !message && !et.blocs.length && relire();
  if (s) {
    const d = new Date(s.date);
    m.append('  Étude gardée : ' + (s.etude.titre || 'sans nom') + ' (' + d.toLocaleDateString('fr-FR') + '). ',
      html('button', { type: 'button', id: 'reprendre', onclick: () => remplacer(s.etude) }, 'Reprendre'), ' ',
      html('button', { type: 'button', id: 'oublier', onclick: () => { try { stockage().removeItem(CLE); } catch (err) { /* rien */ } afficher(); } }, 'Effacer'));
  }
}

/* ---------------- menu d'un bloc ---------------- */
function menu(articles, x, y) {
  const m = $('#menu');
  m.innerHTML = '';
  articles.forEach(([t, f]) => m.append(html('button', { type: 'button', onclick: () => { m.hidden = true; f(); } }, t)));
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
}
function menuBloc(ev) {
  const t = ev.target.closest && ev.target.closest('[data-bloc]');
  if (!t) return;
  ev.stopPropagation();
  const i = et.blocs.findIndex(b => b.id === t.dataset.bloc), b = et.blocs[i], a = [['Modifier : ' + b.nom, () => boiteBloc(b)], ['Dupliquer', () => boiteBloc(null, b)]];
  if (i < et.blocs.length - 1) a.push(['Mettre devant', () => essayer(q => ordonnerBloc(q, b.id, 1))]);
  if (i > 0) a.push(['Mettre derrière', () => essayer(q => ordonnerBloc(q, b.id, -1))]);
  a.push(['Supprimer : ' + b.nom, () => essayer(q => supprimerBloc(q, b.id))]);
  const r = t.getBoundingClientRect();
  menu(a, (ev.clientX || r.left) + 4, (ev.clientY || r.bottom) + 4);
}
function clicDessin(ev) {
  if (vue !== 'isothermes' || !res.ok) { menuBloc(ev); return; }
  const r = $('#dessin').getBoundingClientRect(), x = repere.x(ev.clientX - r.left), y = repere.y(ev.clientY - r.top), T = temperatureEn(res, et.blocs, x, y);
  if (T === null) { point = null; signaler('Clique dans un matériau pour lire sa température.', 'info'); } else {
    point = { x, y, T };
    signaler('Température au point (' + fr(x * 1000, 0) + ' ; ' + fr(y * 1000, 0) + ') mm : ' + fr(T, 1) + ' °C.', 'ok');
  }
  dessiner();
}

/* ---------------- fichier, notice ---------------- */
function enregistrer() {
  if (!et.blocs.length) { signaler('Ajoute un bloc avant d\'enregistrer.', 'info'); return; }
  const nom = ((et.titre || 'coupe').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'coupe') + '-pont.json';
  const url = URL.createObjectURL(new Blob([JSON.stringify(et, null, 2)], { type: 'application/json' })), a = html('a', { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  signaler('Étude enregistrée : ' + nom + ' (dossier Téléchargements).', 'info');
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function contenuNotice() {
  const ligne = (l, t) => html('tr', {}, l.map(v => html(t || 'td', {}, v)));
  return html('div', { class: 'notice' }, html('h1', {}, 'Notice de calcul – Pont thermique'),
    html('p', {}, (et.titre ? 'Étude : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Régime permanent, 1 m de profondeur.'),
    html('section', {}, html('h2', {}, 'Blocs'), html('table', {}, html('thead', {}, ligne(['Bloc', 'x (mm)', 'y (mm)', 'largeur (mm)', 'hauteur (mm)', 'Donnée'], 'th')),
      html('tbody', {}, et.blocs.map((b, i) => ligne([(i + 1) + '. ' + b.nom, fr(b.x * 1000), fr(b.y * 1000), fr(b.l * 1000), fr(b.h * 1000), b.air ? 'T = ' + fr(b.T) + ' °C, Rs = ' + fr(b.Rs) : 'λ = ' + fr(b.lambda)]))))),
    html('section', {}, html('h2', {}, 'Résultats'),
      html('p', {}, 'Flux entrant Φ = ' + fr(res.phi, 3) + ' W/m (' + fr(res.noeuds) + ' nœuds ; écart avec un maillage deux fois plus grossier : ' + fr(res.ecartMaillage * 100, 2) + ' %)'),
      res.L2D === undefined ? null : html('p', {}, 'L2D = Φ / (Ti − Te) = ' + fr(res.phiInt, 3) + ' / ' + fr(res.Ti - res.Te) + ' = ' + fr(res.L2D, 3) + ' W/(m·K)'),
      res.psi === undefined ? null : [html('p', {}, 'Parois courantes (bords de la coupe) : ' + res.parois.map(p => p.bord + ' : U = ' + fr(p.U, 3) + ' W/(m²·K), longueur intérieure ' + fr(p.l, 3) + ' m').join(' ; ')),
        html('p', {}, 'ψ = L2D − Σ U·l = ' + fr(res.L2D, 3) + res.parois.map(p => ' − ' + fr(p.U, 3) + ' × ' + fr(p.l, 3)).join('') + ' = ' + fr(res.psi, 3) + ' W/(m·K)')],
      res.Tmin === undefined ? null : html('p', {}, 'Face intérieure la plus froide : ' + fr(res.Tmin, 2) + ' °C ; f = (Tsi − Te) / (Ti − Te) = ' + fr(res.fRsi, 3)),
      html('p', { class: 'aide' }, SOURCE_PONT), html('p', { class: 'aide' }, SOURCE_RS + ' Conductivités de la bibliothèque : ' + SOURCE_LAMBDA + '.')));
}
function imprimer(...c) { const z = $('#impression'); z.innerHTML = ''; z.append(...c); window.print(); }
function copieDessin() { const c = $('#dessin').cloneNode(true); c.removeAttribute('id'); return c; }
function editer() {
  if (!res.ok) { signaler(res.message, 'info'); return; }
  ouvrirBoite({ id: 'notice', titre: 'Notice de calcul', large: true, sansOK: true, corps: [contenuNotice()],
    boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => imprimer(copieDessin(), contenuNotice()) }, 'Imprimer la notice')] });
}
function annuler() { if (historique.peutAnnuler()) { historique.annuler(); message = null; point = null; actualiser(); garder(); } }
function retablir() { if (historique.peutRetablir()) { historique.retablir(); message = null; point = null; actualiser(); garder(); } }

/* ---------------- démarrage ---------------- */
[['nouvelle', 'Nouvelle coupe', boiteNouvelle], ['exemples', 'Exemples', boiteExemples], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler], ['retablir', 'Rétablir', retablir], null, ['comparer', 'Garder comme référence A', comparerCoupe]]
  .forEach(b => $('#barre').append(b ? html('button', { type: 'button', id: 'b-' + b[0], onclick: b[2] }, b[1]) : html('span', { class: 'sep' })));
[['coupe', 'Coupe'], ['isothermes', 'Isothermes'], ['comparaison', 'Comparaison A / B']].forEach(([v, t]) => $('#onglets').append(html('button', { type: 'button', role: 'tab', id: 'onglet-' + v, 'data-vue': v, onclick: () => { vue = v; message = null; point = null; afficher(); } }, t)));
$('#dessin').addEventListener('click', clicDessin);
$('#listes').addEventListener('click', menuBloc);
$('#listes').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('tr')) menuBloc(ev); });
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
  if (f) f.text().then(t => remplacer(lireEtudePont(t))).catch(err => signaler(err.message, 'erreur'));
});
window.addEventListener('resize', () => { if (vue !== 'comparaison') dessiner(); });
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
actualiser();
