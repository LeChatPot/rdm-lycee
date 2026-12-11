/* =====================================================================
   Thermique – page : barres, dessin de la paroi, boîtes, notice.
   Reprend l'allure et les outils de la page Flexion.
   ===================================================================== */
import { articlesModules } from '../interface/modules.js';
import { brancherAccueil } from '../interface/accueil.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from '../interface/affichage.js';
import { lireVoixHaute } from '../interface/voix.js';
import { $, svg, texteSvg, html } from '../interface/base.js';
import { ouvrirBoite, champ, lire } from '../interface/boite.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, pourChamp } from '../modele/nombres.js';
import { CONDUCTIVITES, SOURCE_LAMBDA } from './materiaux.js';
import { TYPES_PAROI, SOURCE_RS, SOURCE_OSSATURE, SOURCE_LAME, resistanceLame, calculerParoi, fractionMontant, ecart } from './paroi.js';
import { SOURCE_HUMIDITE, calculerHumidite, sdCouche } from './humidite.js';
import { comparerCriteres, texteEcart, bilanCriteres } from '../modele/criteres.js';
import { tableauAB } from '../interface/tableau_ab.js';
import { SOURCE_CONFORT, calculerConfort } from './confort.js';
import { SOURCE_CARBONE, calculerCarbone } from './carbone.js';
import { EXEMPLES_THERMIQUE } from './exemples.js';
import {
  etudeThermiqueVide, ajouterCouche, modifierCouche, supprimerCouche, deplacerCouche, definirAmbiances, comparer, pourCalcul, lireEtudeThermique, decrireEtudeThermique
} from './etude.js';

const CLE = 'rdm-lycee-thermique', TEINTES = ['#8fa3b8', '#c9b48a', '#d98f7a', '#7fb3a0', '#b59ac9', '#d6c36a'];
const historique = creerHistorique(etudeThermiqueVide());
let et, res, hum, conf, carb, vue = 'temperature', message = null, garde = true;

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
function signaler(texte, genre) { message = { texte, genre }; afficherMessage(); afficherDescription(); }
function actualiser() {
  et = historique.courant();
  res = [0, 1].map(k => calculerParoi(pourCalcul(et, k)));
  hum = [0, 1].map(k => calculerHumidite(pourCalcul(et, k), res[k]));
  conf = [0, 1].map(k => calculerConfort(pourCalcul(et, k)));
  carb = [0, 1].map(k => calculerCarbone(et.parois[k].couches));
  afficher();
}
const NOM = k => (et.comparer ? 'Paroi ' + 'AB'[k] : 'Paroi');
const nombreParois = () => (et.comparer ? 2 : 1);

/* ---------------- boîtes ---------------- */
function boiteCouche(k, c) {
  // moins de 1 mm : sans doute des mètres ; un second OK confirme
  let confirmee = c ? c.e : null;
  const epaisseur = bo => {
    const mm = lire(bo, 'e', 'Épaisseur e', { positif: true });
    if (mm < 1 && confirmee !== mm / 1000) {
      confirmee = mm / 1000;
      const err = new Error('Épaisseur de ' + fr(mm) + ' mm : as-tu écrit des mètres ? ' + fr(mm) + ' m = ' + fr(mm * 1000) + ' mm. Corrige, ou valide encore pour garder ' + fr(mm) + ' mm.');
      err.champ = bo.querySelector('[name=e]');
      throw err;
    }
    return mm / 1000;
  };
  const listeM = html('div', { class: 'bibliotheque' });
  const b = ouvrirBoite({
    id: 'couche', large: true, titre: (c ? 'Modifier la couche' : 'Ajouter une couche') + (et.comparer ? ' – paroi ' + 'AB'[k] : ''),
    corps: [html('div', { class: 'deux' }, listeM, html('div', {},
      champ('nom', 'Nom', c ? c.nom : ''),
      champ('e', 'Épaisseur e', c ? pourChamp(c.e * 1000) : '', 'mm', { autofocus: true }),
      champ('lambda', 'Conductivité λ', c ? pourChamp(c.lambda) : '', 'W/(m·K)'),
      champ('R', 'Résistance R', c && c.R ? pourChamp(c.R) : '', 'm²·K/W'),
      champ('mu', 'Résistance à la vapeur μ (facultatif)', c && c.mu ? pourChamp(c.mu) : '', ''),
      champ('sd', 'Épaisseur d\'air équivalente Sd', c && c.sd ? pourChamp(c.sd) : '', 'm'),
      html('details', { class: 'montants', open: !!(c && c.montant) }, html('summary', {}, 'Ossature : montants dans cette couche'),
        champ('mNom', 'λ des montants', c && c.montant ? pourChamp(c.montant.lambda) : '', 'W/(m·K)'),
        champ('mLargeur', 'Largeur d\'un montant', c && c.montant ? pourChamp(c.montant.largeur * 1000) : '', 'mm'),
        champ('mEntraxe', 'Entraxe', c && c.montant ? pourChamp(c.montant.entraxe * 1000) : '', 'mm'),
        html('p', { class: 'aide' }, 'Laisse vide si la couche est continue. Exemple de λ : sapin 0,11 ; douglas, pin 0,13.')),
      html('details', { class: 'montants plus', open: !!(c && typeof c.carbone === 'number') }, html('summary', {}, 'Confort d\'été et carbone'),
        champ('rho', 'Masse volumique ρ', c && c.rho ? pourChamp(c.rho) : '', 'kg/m³'),
        champ('cp', 'Capacité thermique Cp', c && c.cp ? pourChamp(c.cp) : '', 'J/(kg·K)'),
        champ('carbone', 'Impact carbone, pour cette épaisseur', c && typeof c.carbone === 'number' ? pourChamp(c.carbone) : '', 'kg CO₂/m²'),
        html('p', { class: 'aide' }, 'Facultatif. Impact carbone : lis la fiche INIES du produit, pour 1 m² de paroi (montants compris).')),
      html('p', { class: 'aide', id: 'sourceLambda' }, 'Choisis un matériau à gauche, ou écris le nom et λ lus dans ton dossier ressource.')))],
    valider: bo => {
      const nom = bo.querySelector('[name=nom]').value.trim();
      if (!nom) { const err = new Error('Il manque une valeur : nom de la couche.'); err.champ = bo.querySelector('[name=nom]'); throw err; }
      const v = { nom }, rempli = n => bo.querySelector('[name=' + n + ']').value.trim() !== '';
      if (parR) { v.e = epaisseur(bo); v.R = lire(bo, 'R', 'Résistance R', { positif: true }); if (rempli('mu')) v.mu = lire(bo, 'mu', 'μ', { positif: true }); } else if (membrane) { v.membrane = true; v.sd = lire(bo, 'sd', 'Sd', { positif: true }); } else {
        v.e = epaisseur(bo);
        v.lambda = lire(bo, 'lambda', 'Conductivité λ', { positif: true });
        if (rempli('mu')) v.mu = lire(bo, 'mu', 'μ', { positif: true });
        if (rempli('mNom') || rempli('mLargeur') || rempli('mEntraxe')) {
          v.montant = { lambda: lire(bo, 'mNom', 'λ des montants', { positif: true }), largeur: lire(bo, 'mLargeur', 'Largeur d\'un montant', { positif: true }) / 1000, entraxe: lire(bo, 'mEntraxe', 'Entraxe', { positif: true }) / 1000 };
        }
      }
      if (!membrane && !parR) { if (rempli('rho')) v.rho = lire(bo, 'rho', 'ρ', { positif: true }); if (rempli('cp')) v.cp = lire(bo, 'cp', 'Cp', { positif: true }); }
      if (rempli('carbone')) v.carbone = lire(bo, 'carbone', 'Impact carbone');
      modifier(q => { if (c) modifierCouche(q, k, c.id, v); else ajouterCouche(q, k, v); });
    }
  });
  let groupe = '', membrane = !!(c && c.membrane), parR = !!(c && c.R);
  const montrer = () => {
    const cache = (n, oui) => { b.querySelector('[name=' + n + ']').closest('label').hidden = oui; };
    cache('e', membrane); cache('lambda', membrane || parR); cache('mu', membrane); cache('R', !parR); cache('rho', membrane || parR); cache('cp', membrane || parR);
    b.querySelector('[name=sd]').closest('label').hidden = !membrane;
    b.querySelector('.montants:not(.plus)').hidden = membrane || parR;
  };
  // lame d'air : R proposée d'après l'épaisseur, tant que l'élève ne l'a pas changée
  let rAuto = false;
  const lameAuto = () => {
    if (!parR || !rAuto) return;
    let r = null;
    try { r = resistanceLame(lire(b, 'e', 'e') / 1000, et.type); } catch (err) { /* pas encore saisie */ }
    b.querySelector('[name=R]').value = r === null ? '' : pourChamp(+r.toFixed(3));
  };
  b.querySelector('[name=e]').addEventListener('input', lameAuto);
  b.querySelector('[name=R]').addEventListener('input', () => { rAuto = false; });
  const choisir = bouton => listeM.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q === bouton));
  listeM.append(html('strong', {}, 'Membrane'), html('button', {
    type: 'button', 'data-materiau': 'membrane', onclick: ev => {
      membrane = true; parR = false; montrer(); choisir(ev.currentTarget);
      b.querySelector('[name=nom]').value = 'Pare-vapeur';
      $('#sourceLambda').textContent = 'Membrane : sa résistance thermique est négligée. Lis Sd sur la fiche du produit.';
      b.querySelector('[name=sd]').focus();
    }
  }, 'Pare-vapeur, frein-vapeur'), html('strong', {}, 'Lame d\'air'), html('button', {
    type: 'button', 'data-materiau': 'parR', onclick: ev => {
      membrane = false; parR = true; montrer(); choisir(ev.currentTarget);
      b.querySelector('[name=nom]').value = 'Lame d\'air non ventilée';
      b.querySelector('[name=mu]').value = '1';
      rAuto = true; lameAuto();
      $('#sourceLambda').textContent = 'R proposée : ' + SOURCE_LAME + ', selon l\'épaisseur et le sens du flux. Remplace-la si ton dossier ressource en donne une autre. Lame fortement ventilée : ne l\'ajoute pas, ni ce qui est derrière ; choisis ce type de mur dans Ambiances.';
      b.querySelector('[name=e]').focus();
    }
  }, 'Lame d\'air non ventilée'));
  CONDUCTIVITES.forEach(m => {
    if (m.groupe !== groupe) { groupe = m.groupe; listeM.append(html('strong', {}, groupe)); }
    listeM.append(html('button', {
      type: 'button', 'data-materiau': m.nom, onclick: ev => {
        b.querySelector('[name=nom]').value = m.nom.replace(/ \(.*\)$/, '');
        membrane = false; parR = false; montrer();
        b.querySelector('[name=lambda]').value = pourChamp(m.lambda);
        b.querySelector('[name=mu]').value = m.mu ? pourChamp(m.mu) : '';
        b.querySelector('[name=rho]').value = m.rho ? pourChamp(m.rho) : '';
        b.querySelector('[name=cp]').value = m.cp ? pourChamp(m.cp) : '';
        $('#sourceLambda').textContent = m.nom + ' : λ = ' + fr(m.lambda) + ' W/(m·K), valeur par défaut. Source : ' + SOURCE_LAMBDA + ', § ' + m.par + '.';
        choisir(ev.currentTarget);
        const e = b.querySelector('[name=e]');
        if (!e.value.trim()) e.focus();
      }
    }, m.nom));
  });
  montrer();
}
function boiteAmbiances() {
  const b = ouvrirBoite({
    id: 'ambiances', titre: 'Paramètres',
    corps: [html('div', { class: 'choixType' }, Object.entries(Object.assign({}, TYPES_PAROI, { perso: { nom: 'Autre (Rsi et Rse à saisir)' } })).map(([c, t]) =>
      html('label', {}, html('input', { type: 'radio', name: 'type', value: c, checked: et.type === c }), ' ' + t.nom))),
    champ('Ti', 'Température intérieure Ti', pourChamp(et.Ti), '°C', { autofocus: true }), champ('Te', 'Température extérieure Te', pourChamp(et.Te), '°C'),
    champ('HRi', 'Humidité relative intérieure', pourChamp(et.HRi * 100), '%'), champ('HRe', 'Humidité relative extérieure', pourChamp(et.HRe * 100), '%'),
    champ('Rsi', 'Résistance superficielle Rsi', pourChamp(et.Rsi), 'm²·K/W'), champ('Rse', 'Résistance superficielle Rse', pourChamp(et.Rse), 'm²·K/W'),
    html('p', { class: 'aide' }, SOURCE_RS)],
    valider: bo => {
      const v = n => lire(bo, n, { Ti: 'Ti', Te: 'Te', Rsi: 'Rsi', Rse: 'Rse', HRi: 'Humidité intérieure', HRe: 'Humidité extérieure' }[n], n[0] === 'R' ? { min: 0 } : (n[0] === 'H' ? { min: 1, max: 100 } : {}));
      const Ti = v('Ti'), Te = v('Te'), Rsi = v('Rsi'), Rse = v('Rse');
      let type = bo.querySelector('[name=type]:checked').value;
      if (TYPES_PAROI[type] && (TYPES_PAROI[type].Rsi !== Rsi || TYPES_PAROI[type].Rse !== Rse)) type = 'perso';
      modifier(q => definirAmbiances(q, type, Ti, Te, Rsi, Rse, v('HRi') / 100, v('HRe') / 100));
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
      modifier(q => { const v = etudeThermiqueVide(); v.titre = t; v.Ti = q.Ti; v.Te = q.Te; v.type = q.type; v.Rsi = q.Rsi; v.Rse = q.Rse; v.HRi = q.HRi; v.HRe = q.HRe; Object.assign(q, v); });
    }
  });
}

function boiteExemples() {
  const b = ouvrirBoite({ id: 'exemples', titre: 'Exemples', sansOK: true, corps: [html('div', { class: 'bibliotheque' }, EXEMPLES_THERMIQUE.map((x, i) => html('button', {
    type: 'button', 'data-exemple': i, onclick: () => { b.close(); remplacer(x.etude()); }
  }, x.nom))), html('p', { class: 'aide' }, 'L\'exemple remplace l\'étude en cours (Ctrl+Z pour revenir).')] });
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
  const y0 = 64, y1 = vue === 'confort' || vue === 'carbone' ? y0 + Math.min(110, H * 0.22) : H - 96;
  p.forEach((c, i) => {
    const q = svg('g', { class: 'objet couche', 'data-couche': c.id, 'data-paroi': k }, g);
    svg('rect', { x: xs[i], y: y0, width: xs[i + 1] - xs[i], height: y1 - y0, fill: teinte(c), class: 'remplissage' }, q);
    if (c.montant && xs[i + 1] - xs[i] > 14) for (let y = y0 + 20; y < y1 - (y1 - y0 > 150 ? 40 : 14); y += 64) svg('rect', { x: xs[i] + 2, y, width: xs[i + 1] - xs[i] - 4, height: 14, fill: '#b98b55', class: 'montantDessin' }, q);
    svg('circle', { cx: (xs[i] + xs[i + 1]) / 2, cy: y0 - 14, r: 10, class: 'pastille' }, q);
    texteSvg(q, (xs[i] + xs[i + 1]) / 2, y0 - 9.5, i + 1, { class: 'numero', 'text-anchor': 'middle' });
    if (xs[i + 1] - xs[i] > 40 && !c.membrane) texteSvg(q, (xs[i] + xs[i + 1]) / 2, y1 - 10, fr(c.e * 1000) + ' mm', { class: 'epaisseur', 'text-anchor': 'middle' });
  });
  if (vue === 'confort') { confort(g, k, x0, L, y0, H); return; }
  if (vue === 'carbone') { carbone(g, k, x0, L, y0, H); return; }
  if (vue === 'humidite') { vapeur(g, k, xs, y0, y1, x0, L, H); return; }
  // températures
  const tmin = Math.min(et.Ti, et.Te), tmax = Math.max(et.Ti, et.Te), amp = tmax - tmin || 1;
  const Y = t => y1 - 34 - (y1 - y0 - 60) * (t - tmin) / amp;
  const pts = [[x0 + 8, et.Ti], [xs[0] - Math.min(26, mx / 2), et.Ti]].concat(r.T.map((t, i) => [xs[i], t]), [[xs[xs.length - 1] + Math.min(26, mx / 2), et.Te], [x0 + L - 8, et.Te]]);
  svg('path', { d: pts.map(([x, t], i) => (i ? 'L' : 'M') + x.toFixed(1) + ',' + Y(t).toFixed(1)).join(''), class: 'courbe chaud' }, g);
  if (r.ossature) {
    svg('path', { d: r.Tmontant.map((t, i) => (i ? 'L' : 'M') + xs[i].toFixed(1) + ',' + Y(t).toFixed(1)).join(''), class: 'courbe montant' }, g);
    texteSvg(g, x0 + L / 2, H - 34, 'pointillé : au droit d\'un montant', { class: 'discret', 'text-anchor': 'middle' });
  }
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
  texteSvg(g, x0 + L / 2, H - 14, resume(r), { class: 'resume', 'text-anchor': 'middle' });
}

/** Diagramme de Glaser : pression de vapeur et pression saturante. */
function vapeur(g, k, xs, y0, y1, x0, L, H) {
  const h = hum[k], r = res[k];
  if (!h.ok) { texteSvg(g, x0 + L / 2, (y0 + y1) / 2, h.message, { 'text-anchor': 'middle' }); return; }
  const pmax = Math.max(...h.points.map(q => q.psat), h.pi) * 1.08, Y = p => y1 - (y1 - y0 - 10) * p / pmax;
  const X = q => xs[q.couche] + (xs[q.couche + 1] - xs[q.couche]) * q.f;
  if (h.condense) {
    const px = v => { const q = h.points.reduce((a, b) => (Math.abs(b.x - v) < Math.abs(a.x - v) ? b : a)); return X(q); };
    const a = px(h.x0), b = px(h.x1);
    svg('rect', { x: Math.min(a, b) - 4, y: y0, width: Math.abs(b - a) + 8, height: y1 - y0, class: 'eau' }, g);
    texteSvg(g, Math.max(x0 + 70, Math.min(x0 + L - 70, (a + b) / 2)), y1 + 20, 'condensation', { class: 'lpv', 'text-anchor': 'middle' });
  }
  const trace = c => h.points.map((q, i) => (i ? 'L' : 'M') + X(q).toFixed(1) + ',' + Y(q[c]).toFixed(1)).join('');
  svg('path', { d: trace('psat'), class: 'psat' }, g);
  svg('path', { d: trace('pv'), class: 'pv' }, g);
  texteSvg(g, x0 + 8, y0 + 16, fr(h.pi, 0) + ' Pa', { class: 'lpv' }); texteSvg(g, x0 + L - 8, Y(h.pe) - 8, fr(h.pe, 0) + ' Pa', { class: 'lpv', 'text-anchor': 'end' });
  texteSvg(g, x0 + 8, y0 + 34, 'int. ' + fr(et.HRi * 100) + ' %', { class: 'discret' }); texteSvg(g, x0 + L - 8, Y(h.pe) - 24, 'ext. ' + fr(et.HRe * 100) + ' %', { class: 'discret', 'text-anchor': 'end' });
  texteSvg(g, x0 + L / 2, H - 34, 'bleu : vapeur   –   rouge : saturation', { class: 'discret', 'text-anchor': 'middle' });
  texteSvg(g, x0 + L / 2, H - 14, 'Sd = ' + fr(h.Sd, 1) + ' m  |  ' + (h.condense ? 'condensation : ' + fr(h.debit, 1) + ' g/m² par jour' : 'pas de condensation'), { class: 'resume', 'text-anchor': 'middle' });
}

/** Confort d'été : oscillation extérieure et flux intérieur sur 36 h. */
function confort(g, k, x0, L, y0, H) {
  const c = conf[k], haut = y0 + Math.min(110, H * 0.22) + 44, bas = H - 66;
  if (!c.ok) { texteSvg(g, x0 + L / 2, (haut + bas) / 2, c.message, { 'text-anchor': 'middle' }); return; }
  const xa = x0 + 46, xb = x0 + L - 16, ym = (haut + bas) / 2, a = (bas - haut) / 2 - 8, duree = 48;
  const X = h => xa + (xb - xa) * h / duree, Y = v => ym - a * v;
  svg('line', { x1: xa, y1: ym, x2: xb, y2: ym, class: 'axe' }, g);
  for (let h = 0; h <= duree; h += 12) { svg('line', { x1: X(h), y1: ym - 4, x2: X(h), y2: ym + 4, class: 'axe' }, g); texteSvg(g, X(h), bas + 16, h + ' h', { class: 'discret', 'text-anchor': h === duree ? 'end' : 'middle' }); }
  texteSvg(g, xa - 6, Y(1) + 4, '100 %', { class: 'discret', 'text-anchor': 'end' }); texteSvg(g, xa - 6, ym + 4, '0', { class: 'discret', 'text-anchor': 'end' });
  const onde = (amp, retard, cl) => { let d = ''; for (let i = 0; i <= 192; i++) { const h = duree * i / 192; d += (i ? 'L' : 'M') + X(h).toFixed(1) + ',' + Y(amp * Math.cos(2 * Math.PI * (h - 12 - retard) / 24)).toFixed(1); } svg('path', { d, class: cl }, g); };
  onde(1, 0, 'psat'); onde(c.f, c.dephasage, 'courbe chaud');
  svg('line', { x1: X(12), y1: Y(1), x2: X(12), y2: ym, class: 'rappel' }, g);
  if (12 + c.dephasage <= duree) {
    const x1 = X(12), x2 = X(12 + c.dephasage), yf = Y(Math.max(c.f, 0)) - 12;
    svg('line', { x1: x2, y1: Y(c.f), x2, y2: ym, class: 'rappel' }, g);
    svg('line', { x1, y1: yf, x2, y2: yf, class: 'cote' }, g);
    texteSvg(g, x2 + 6, yf + 4, fr(c.dephasage, 1) + ' h', { class: 'valeurExtreme' });
  }
  texteSvg(g, x0 + L / 2, H - 32, 'pointillé : dehors   –   trait plein : flux qui entre', { class: 'discret', 'text-anchor': 'middle' });
  texteSvg(g, x0 + L / 2, H - 12, 'déphasage ' + fr(c.dephasage, 1) + ' h  |  amortissement f = ' + fr(c.f, 3), { class: 'resume', 'text-anchor': 'middle' });
}
/** Carbone : une barre par couche, même échelle pour A et B. */
function carbone(g, k, x0, L, y0, H) {
  const p = et.parois[k].couches, c = carb[k], haut = y0 + Math.min(110, H * 0.22) + 26, bas = H - 44;
  const tous = carb.slice(0, nombreParois()).flatMap(q => q.valeurs || []).filter(v => v !== null), vmax = Math.max(...tous, 0), vmin = Math.min(...tous, 0), amp = vmax - vmin || 1;
  const pas = Math.min(40, (bas - haut) / p.length), xa = x0 + 40, xb = x0 + L - 90, X = v => xa + (xb - xa) * (v - vmin) / amp;
  svg('line', { x1: X(0), y1: haut, x2: X(0), y2: haut + pas * p.length, class: 'axe' }, g);
  p.forEach((q, i) => {
    const y = haut + pas * i, v = c.valeurs[i];
    texteSvg(g, x0 + 14, y + pas / 2 + 5, i + 1, { class: 'numero', 'text-anchor': 'middle' });
    if (v === null) { texteSvg(g, X(0) + 8, y + pas / 2 + 5, 'à saisir', { class: 'discret' }); return; }
    svg('rect', { x: Math.min(X(0), X(v)), y: y + 4, width: Math.max(1, Math.abs(X(v) - X(0))), height: Math.max(6, pas - 8), fill: teinte(q), class: 'barreCarbone' }, g);
    texteSvg(g, Math.max(X(v), X(0)) + 8, y + pas / 2 + 5, fr(v, 1));
  });
  texteSvg(g, x0 + L / 2, H - 14, c.ok ? 'total : ' + fr(c.total, 1) + ' kg CO₂ éq./m²' : 'total incomplet', { class: 'resume', 'text-anchor': 'middle' });
}

const juste = r => r.ok && r.valable !== false;
function resume(r) {
  return juste(r) ? 'R = ' + fr(r.RT, 2) + ' m²·K/W  |  U = ' + fr(r.U, 3) + ' W/(m²·K)  |  φ = ' + fr(r.phi, 2) + ' W/m²' : 'R, U et φ non calculables ici : montants trop conducteurs';
}
/* ---------------- affichage ---------------- */
function tableauCouches(k) {
  const r = res[k], l = et.parois[k].couches;
  return html('table', { class: 'couches' }, html('caption', {}, NOM(k)),
    html('tbody', {}, l.map((c, i) => html('tr', { tabindex: 0, 'data-couche': c.id, 'data-paroi': k, title: 'Modifier ou supprimer' },
      html('td', {}, String(i + 1)), html('td', {}, c.nom + (c.montant ? ' + montants ' + fr(fractionMontant(c) * 100, 1) + ' %' : '')), html('td', {}, c.membrane ? '' : fr(c.e * 1000) + ' mm'), ...colonnes(c, r, i).map(t => html('td', {}, t))))));
}
/** Deux dernières colonnes du tableau, selon l'onglet. */
function colonnes(c, r, i) {
  if (vue === 'carbone') return [typeof c.carbone === 'number' ? fr(c.carbone, 1) + ' kg' : 'kg ?'];
  if (vue === 'confort') return c.membrane || c.R ? ['', c.membrane ? '' : 'R ' + fr(c.R)] : [c.rho ? 'ρ ' + fr(c.rho) : 'ρ ?', c.cp ? 'Cp ' + fr(c.cp) : 'Cp ?'];
  if (vue === 'humidite') return [sdCouche(c) > 0 ? 'Sd ' + fr(sdCouche(c), 2) : 'Sd ?', c.membrane ? '' : 'R ' + fr(r.R[i], 3)];
  return c.membrane ? ['', 'Sd ' + fr(c.sd)] : [c.R ? 'R donnée' : 'λ ' + fr(c.lambda), 'R ' + fr(r.R[i], 3)];
}
/** Critères de comparaison des deux parois ; null si l'une n'est pas prête. */
function criteresParois() {
  const [a, b] = res, ok = juste(a) && juste(b), si = (cond, x, y) => (cond ? [x, y] : [null, null]);
  if (!a.ok || !b.ok) return null;
  const l = (nom, [x, y], sens, texte, mieux, signe) => ({ nom, a: x, b: y, sens, texte, mieux, signe });
  return comparerCriteres([
    l('Résistance R', si(ok, a.RT, b.RT), 'max', v => fr(v, 2) + ' m²·K/W', 'plus isolante'), l('Pertes φ', si(ok, a.phi, b.phi), 'min', v => fr(v, 2) + ' W/m²', 'moins de pertes'),
    l('Face intérieure', [a.Tsi, b.Tsi], et.Ti === et.Te ? null : (et.Ti > et.Te ? 'max' : 'min'), v => fr(v, 1) + ' °C', et.Ti > et.Te ? 'moins froide' : 'moins chaude', true),
    l('Condensation', si(hum[0].ok && hum[1].ok, hum[0].debit, hum[1].debit), 'min', v => (Math.abs(v) > 0.05 ? fr(v, 1) + ' g/m² par jour' : 'aucune'), 'moins d\'eau'),
    l('Déphasage', si(conf[0].ok && conf[1].ok, conf[0].dephasage, conf[1].dephasage), 'max', v => fr(v, 1) + ' h', 'chaleur plus tardive'),
    l('Amortissement f', si(conf[0].ok && conf[1].ok, conf[0].f, conf[1].f), 'min', v => fr(v, 3), 'chaleur mieux amortie'),
    l('Inertie intérieure', si(conf[0].ok && conf[1].ok, conf[0].chi, conf[1].chi), 'max', v => fr(v / 1000, 0) + ' kJ/(m²·K)', 'plus d\'inertie'),
    l('Carbone', si(carb[0].ok && carb[1].ok, carb[0].total, carb[1].total), 'min', v => fr(v, 1) + ' kg CO₂/m²', 'moins d\'impact', true),
    l('Épaisseur', [a.epaisseur, b.epaisseur], 'min', v => fr(v * 1000) + ' mm', 'plus mince')
  ]);
}
function afficherComparaison() {
  const z = $('#tableauAB'), vu = vue === 'comparaison', l = vu ? criteresParois() : null;
  z.hidden = !vu; $('#dessin').style.display = vu ? 'none' : '';
  z.replaceChildren();
  if (!vu) return;
  if (!l) { z.textContent = 'Ajoute les couches des deux parois pour comparer.'; return; }
  z.replaceChildren(tableauAB(l, 'Paroi A', 'Paroi B', texteEcart, false), html('p', { class: 'bilanAB' }, bilanCriteres(l, 'Paroi A', 'Paroi B')), html('p', { class: 'aide' }, '« — » : donnée manquante (ρ et Cp, μ ou carbone). Les critères d\'humidité et de confort sont calculés en section courante.'));
}
function afficher() {
  if (vue === 'comparaison' && !et.comparer) vue = 'temperature';
  $('#onglet-comparaison').hidden = !et.comparer;
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Thermique';
  $('#titre').textContent = et.titre;
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  $('#b-comparer').classList.toggle('actif', et.comparer);
  $('#b-comparer').setAttribute('aria-pressed', et.comparer);
  document.querySelectorAll('#onglets button').forEach(q => { q.classList.toggle('actif', q.dataset.vue === vue); q.setAttribute('aria-selected', q.dataset.vue === vue); });
  const z = $('#listes');
  z.innerHTML = '';
  for (let k = 0; k < nombreParois(); k++) {
    z.append(html('button', { type: 'button', class: 'ajouter', id: 'ajouter-' + 'AB'[k], onclick: () => boiteCouche(k) }, 'Ajouter une couche' + (et.comparer ? ' (' + 'AB'[k] + ')' : '')));
    if (et.parois[k].couches.length) z.append(tableauCouches(k));
  }
  const e = $('#etat');
  e.innerHTML = '';
  [['Type', et.type === 'perso' ? 'autre' : TYPES_PAROI[et.type].nom], ['Ti', fr(et.Ti) + ' °C'], ['Te', fr(et.Te) + ' °C'], ['Rsi', fr(et.Rsi) + ' m²·K/W'], ['Rse', fr(et.Rse) + ' m²·K/W'], ['HR int.', fr(et.HRi * 100) + ' %'], ['HR ext.', fr(et.HRe * 100) + ' %']]
    .forEach(([a, b]) => e.append(html('span', {}, html('em', {}, a + ' : '), b)));
  afficherMessage();
  afficherDescription();
  afficherComparaison();
  if (vue !== 'comparaison') dessiner();
}
function pourcent(a, b) { const v = ecart(a, b) * 100; return (v > 0 ? '+' : '') + fr(v, 0) + ' %'; }
function afficherMessage() {
  const m = $('#message'), [a, b] = res;
  let texte, genre;
  m.innerHTML = '';
  if (message) { texte = message.texte; genre = message.genre; }
  else if (!et.parois[0].couches.length) { texte = 'Ajoute les couches de la paroi, de l\'intérieur vers l\'extérieur.'; genre = 'info'; }
  else if (vue === 'humidite' && a.ok && (!et.comparer || b.ok)) {
    const l = (et.comparer ? [0, 1] : [0]).map(k => (et.comparer ? 'Paroi ' + 'AB'[k] + ' : ' : '') + phraseHumidite(k));
    texte = l.join('   |   ') + '  Indicatif.';
    genre = hum.slice(0, nombreParois()).some(h => !h.ok) ? 'info' : (hum.slice(0, nombreParois()).some(h => h.condense || h.surface) ? 'attention' : 'ok');
  } else if (vue === 'comparaison' && a.ok && b.ok) { texte = 'Pour chaque critère, la meilleure valeur est encadrée. Écart de moins de 2 % : presque égal.'; genre = 'ok'; } else if (vue === 'confort' && a.ok && (!et.comparer || b.ok)) {
    const l = conf.slice(0, nombreParois()), faux = l.findIndex(q => !q.ok);
    genre = faux >= 0 ? 'info' : 'ok';
    texte = faux >= 0 ? (et.comparer ? 'Paroi ' + 'AB'[faux] + ' : ' : '') + l[faux].message + ' Clique sur la couche pour la modifier.'
      : l.map((q, k) => (et.comparer ? 'Paroi ' + 'AB'[k] + ' : ' : '') + 'la chaleur arrive ' + fr(q.dephasage, 1) + ' h plus tard, amplitude ' + (q.f < 1 ? 'divisée par ' + fr(1 / q.f, 1) : 'non réduite') + ', inertie intérieure ' + fr(q.chi / 1000, 0) + ' kJ/(m²·K)').join('   |   ') + '.';
  } else if (vue === 'carbone' && a.ok && (!et.comparer || b.ok)) {
    const l = carb.slice(0, nombreParois()), faux = l.findIndex(q => !q.ok);
    genre = faux >= 0 ? 'info' : 'ok';
    texte = faux >= 0 ? (et.comparer ? 'Paroi ' + 'AB'[faux] + ' : ' : '') + l[faux].message + ' Lis-le sur la fiche INIES, puis clique sur la couche.'
      : (et.comparer ? 'De A vers B :  carbone ' + fr(l[0].total, 1) + ' → ' + fr(l[1].total, 1) + ' kg CO₂ éq./m²' + (l[0].total > 0 ? ' (' + pourcent(l[0].total, l[1].total) + ')' : '') + '   |   résistance ' + pourcent(a.RT, b.RT) : 'Impact carbone de la paroi : ' + fr(l[0].total, 1) + ' kg CO₂ éq. par m²') + '.  Valeurs saisies.';
  } else if (vue === 'temperature' && res.slice(0, nombreParois()).some(r => r.ok && !juste(r))) {
    texte = 'Montants trop conducteurs' + (et.comparer ? ' (paroi ' + [0, 1].filter(k => res[k].ok && !juste(res[k])).map(k => 'AB'[k]).join(' et ') + ')' : '') + ' : cette méthode donnerait un R faux. Il faut un calcul 2D, ou le λ équivalent de ton dossier ressource.';
    genre = 'attention';
  } else if (et.comparer && b.ok && a.ok) {
    texte = 'De A vers B :  résistance ' + pourcent(a.RT, b.RT) + '   |   flux ' + (a.phi ? pourcent(a.phi, b.phi) : '—') + '   |   épaisseur ' + fr((b.epaisseur - a.epaisseur) * 1000) + ' mm' +
      (Math.abs(a.U - b.U) < 1e-9 ? '   |   mêmes performances.' : '   |   la plus isolante : paroi ' + (b.U < a.U ? 'B' : 'A') + '.');
    genre = 'ok';
  } else if (et.comparer) { texte = 'Ajoute les couches de la paroi ' + (a.ok ? 'B' : 'A') + ' pour comparer.'; genre = 'info'; }
  else { texte = 'Calcul à jour.  R = ' + fr(a.RT, 2) + ' m²·K/W   |   U = ' + fr(a.U, 3) + ' W/(m²·K)   |   Densité de flux φ = ' + fr(a.phi, 2) + ' W/m²   |   Face intérieure : ' + fr(a.Tsi, 1) + ' °C'; genre = 'ok'; }
  if (!message && vue === 'temperature') {
    const o = res.slice(0, nombreParois()).map((r, k) => ({ r, k })).filter(q => q.r.ok && q.r.ossature);
    if (o.length && o.every(q => juste(q.r))) texte += '\n' + o.map(q => (et.comparer ? 'Paroi ' + 'AB'[q.k] + ' : ' : '') + 'montants : U passe de ' + fr(q.r.Ucourant, 3) + ' à ' + fr(q.r.U, 3) + ', soit ' + fr((q.r.U / q.r.Ucourant - 1) * 100, 0) + ' % de pertes en plus').join('   |   ') + '. Indicatif.';
  }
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
/** Description textuelle : l'étude, puis le message du bas, une phrase par ligne. */
function lignesDescription() {
  const r = res.slice(0, nombreParois()).map((q, k) => q.ok ? (et.comparer ? 'Paroi ' + 'AB'[k] + ' : ' : 'Résultats : ') + 'R = ' + fr(q.RT, 2) + ' m²·K/W, U = ' + fr(q.U, 3) + ' W/(m²·K), face intérieure à ' + fr(q.Tsi, 1) + ' °C.' : null).filter(Boolean);
  return decrireEtudeThermique(et).concat(r, $('#message').textContent.split(/\s+\|\s+|\n/).map(t => t.trim()).filter(Boolean));
}
function afficherDescription() {
  const d = $('#description');
  d.hidden = !affichage.reg.description;
  if (!d.hidden) d.replaceChildren(html('h2', {}, 'Description'), html('ul', {}, lignesDescription().map(t => html('li', {}, t))));
}
function lireTout() { lireVoixHaute(lignesDescription(), t => signaler(t, 'attention'), () => {}); }
function phraseHumidite(k) {
  const h = hum[k], c = et.parois[k].couches;
  if (!h.ok) return h.message;
  if (h.surface) return 'condensation sur la face intérieure.';
  if (!h.condense) return 'pas de condensation dans la paroi.';
  const i = h.zones[0].couche, bord = Math.abs(h.x0 - res[k].x[i + 1]) < 1e-6 && i < c.length - 1;
  return 'condensation ' + (bord ? 'entre « ' + c[i].nom + ' » et « ' + c[i + 1].nom + ' »' : 'dans « ' + c[i].nom + ' »') + ', ' + fr(h.debit, 1) + ' g/m² par jour.';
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
    html('section', {}, html('h2', {}, 'Données – Paramètres'), html('p', {}, 'Ti = ' + fr(et.Ti) + ' °C ; Te = ' + fr(et.Te) + ' °C ; Rsi = ' + fr(et.Rsi) + ' ; Rse = ' + fr(et.Rse) + ' m²·K/W ; humidité relative : intérieure ' + fr(et.HRi * 100) + ' %, extérieure ' + fr(et.HRe * 100) + ' %'), html('p', { class: 'aide' }, SOURCE_RS)));
  for (let k = 0; k < nombreParois(); k++) {
    const r = res[k];
    if (!r.ok) continue;
    const ligne = (a, t) => html(t || 'td', {}, a);
    z.append(html('section', {}, html('h2', {}, NOM(k)), html('table', {},
      html('thead', {}, html('tr', {}, ['Couche', 'e (mm)', 'λ (W/(m·K))', 'R = e/λ (m²·K/W)', 'T côté int. (°C)', 'T côté ext. (°C)'].map(t => ligne(t, 'th')))),
      html('tbody', {}, et.parois[k].couches.map((c, i) => html('tr', {}, [(i + 1) + '. ' + c.nom + (c.membrane ? ' (Sd ' + fr(c.sd) + ' m)' : '') + (c.montant ? ', montants ' + fr(c.montant.largeur * 1000) + ' mm tous les ' + fr(c.montant.entraxe * 1000) + ' mm, λ ' + fr(c.montant.lambda) : ''), c.membrane ? '—' : fr(c.e * 1000), c.membrane || c.R ? '—' : fr(c.lambda), c.membrane ? '—' : fr(r.R[i], 3), fr(r.T[i], 2), fr(r.T[i + 1], 2)].map(t => ligne(t)))))),
    r.ossature ? [html('p', {}, 'Limite haute RT′ = ' + fr(r.haute, 3) + ' ; limite basse RT″ = ' + fr(r.basse, 3) + ' ; RT = (RT′ + RT″) / 2 = ' + fr(r.RT, 3) + ' m²·K/W (erreur au plus ' + fr(r.erreurMax * 100, 1) + ' %)'), html('p', { class: 'aide' }, SOURCE_OSSATURE + (r.valable ? '' : ' Ici la méthode n\'est pas valable.'))]
      : html('p', {}, 'RT = Rsi + ΣR + Rse = ' + fr(et.Rsi) + ' + ' + fr(r.somme, 3) + ' + ' + fr(et.Rse) + ' = ' + fr(r.RT, 3) + ' m²·K/W'),
    !juste(r) ? null : html('p', {}, 'U = 1 / RT = ' + fr(r.U, 3) + ' W/(m²·K)'),
    !juste(r) ? null : html('p', {}, 'φ = U × (Ti − Te) = ' + fr(r.U, 3) + ' × (' + fr(et.Ti) + ' − ' + (et.Te < 0 ? '(' + fr(et.Te) + ')' : fr(et.Te)) + ') = ' + fr(r.phi, 2) + ' W/m²'),
    html('p', {}, 'Humidité : ' + phraseHumidite(k) + (hum[k].ok ? ' Point de rosée de l\'air intérieur : ' + fr(hum[k].rosee, 1) + ' °C.' : '')), html('p', { class: 'aide' }, SOURCE_HUMIDITE),
    conf[k].ok ? html('p', {}, 'Confort d\'été : déphasage ' + fr(conf[k].dephasage, 1) + ' h ; facteur d\'amortissement f = ' + fr(conf[k].f, 3) + ' ; capacité thermique intérieure χ = ' + fr(conf[k].chi / 1000, 0) + ' kJ/(m²·K)') : null, conf[k].ok ? html('p', { class: 'aide' }, SOURCE_CONFORT) : null,
    carb[k].ok ? html('p', {}, 'Carbone : ' + carb[k].valeurs.map(v => fr(v, 1)).join(' + ') + ' = ' + fr(carb[k].total, 1) + ' kg CO₂ éq./m²') : null, carb[k].ok ? html('p', { class: 'aide' }, SOURCE_CARBONE) : null));
  }
  if (et.comparer && criteresParois()) z.append(html('section', {}, html('h2', {}, 'Comparaison'), tableauAB(criteresParois(), 'Paroi A', 'Paroi B', texteEcart, false), html('p', {}, bilanCriteres(criteresParois(), 'Paroi A', 'Paroi B'))));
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
const BARRE = [['nouvelle', 'Nouvelle paroi', boiteNouvelle], ['exemples', 'Exemples', boiteExemples], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler], ['retablir', 'Rétablir', retablir], null,
  ['ambiances', 'Paramètres', boiteAmbiances, 'Type de paroi, températures, résistances superficielles et humidité'], ['comparer', 'Comparer deux parois', () => essayer(q => comparer(q, !q.comparer))]];
[['temperature', 'Température'], ['humidite', 'Humidité'], ['confort', 'Confort d\'été'], ['carbone', 'Carbone'], ['comparaison', 'Comparaison A / B']].forEach(([v, t]) => $('#onglets').append(html('button', { type: 'button', role: 'tab', id: 'onglet-' + v, 'data-vue': v, onclick: () => { vue = v; message = null; afficher(); } }, t)));
BARRE.forEach(b => $('#barre').append(b ? html('button', { type: 'button', id: 'b-' + b[0], onclick: b[2] }, b[1]) : html('span', { class: 'sep' })));
$('#dessin').addEventListener('click', menuCouche);
$('#listes').addEventListener('click', menuCouche);
$('#listes').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('tr')) menuCouche(ev); });
// menu « Modules » : ouvre les autres pages ; au clavier, le premier article prend le focus
$('#menus').append(html('button', { type: 'button', 'data-menu': 'Modules', 'aria-haspopup': 'true', onclick: ev => {
  ev.stopPropagation();
  const r = ev.currentTarget.getBoundingClientRect();
  menu(articlesModules('thermique').map(([t, f]) => [t, f]), r.left, r.bottom);
  if (ev.detail === 0) $('#menu').querySelector('button').focus();
} }, 'Modules'));
// menu « Affichage » : lecture facilitée, réglages, voix (mêmes réglages que les autres pages)
$('#menus').append(html('button', { type: 'button', 'data-menu': 'Affichage', 'aria-haspopup': 'true', onclick: ev => {
  ev.stopPropagation();
  const r = ev.currentTarget.getBoundingClientRect();
  menu([[affichage.reg.facile ? 'Lecture facilitée (activée)' : 'Lecture facilitée', () => { if (affichage.reg.facile) reglagesParDefaut(); else changerReglages(D.reglagesFaciles()); }],
    ['Réglages d\'affichage…', boiteReglages], ['Réglages par défaut', reglagesParDefaut],
    [affichage.reg.description ? 'Description (affichée)' : 'Description', () => changerReglages(Object.assign({}, affichage.reg, { description: !affichage.reg.description }))],
    ['Lire à voix haute', lireTout]], r.left, r.bottom);
  if (ev.detail === 0) $('#menu').querySelector('button').focus();
} }, 'Affichage'));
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
window.addEventListener('resize', () => { if (vue !== 'comparaison') dessiner(); });
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
actualiser();
affichage.surChangement = () => afficher();
chargerReglages();
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('thermique', { nouvelle: boiteNouvelle, exemples: boiteExemples });
