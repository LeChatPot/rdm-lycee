/* =====================================================================
   Pont thermique – page : barre, dessin de la coupe, isothermes, notice.
   Reprend l'allure et les outils des pages Flexion et Thermique.
   ===================================================================== */
import { articlesModules } from '../interface/modules.js';
import { brancherAccueil } from '../interface/accueil.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from '../interface/affichage.js';
import { lireVoixHaute } from '../interface/voix.js';
import { $, svg, texteSvg, html } from '../interface/base.js';
import { ouvrirBoite, champ, lire } from '../interface/boite.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, pourChamp } from '../modele/nombres.js';
import { CONDUCTIVITES, SOURCE_LAMBDA } from '../thermique/materiaux.js';
import { TYPES_PAROI, SOURCE_RS } from '../thermique/paroi.js';
import { pressionSaturante, pointDeRosee } from '../thermique/humidite.js';
import { lireEtudeThermique } from '../thermique/etude.js';
import { calculerPont, temperatureEn, isotherme, champFlux, surfacesFroides } from './calcul.js';
import { LIAISONS_PONT, paroisLiaison, liaisonNeuve, blocsLiaison, cadreLiaison, nomBord, mursTypes, positionIsolant, depuisThermique, estIsolant } from './liaisons.js';
import { comparerCriteres, texteEcart, bilanCriteres } from '../modele/criteres.js';
import { tableauAB } from '../interface/tableau_ab.js';
import { etudePontVide, garderReference, ajouterBloc, modifierBloc, supprimerBloc, ordonnerBloc, lireEtudePont, choisirLiaison, modifierCouchePont, ajouterCouchePont, supprimerCouchePont, deplacerCouchePont, remplacerParoi, isolerDe, definirRetrait, definirRupteur, comparerVariante, definirAmbiancesPont, passerEnLibre, solutionsPont, decrireEtudePont } from './etude.js';
import { EXEMPLES_PONT, zoneAir } from './exemples.js';

const CLE = 'rdm-lycee-pont', TEINTES = ['#8fa3b8', '#c9b48a', '#d98f7a', '#7fb3a0', '#b59ac9', '#d6c36a'];
const SOURCE_PONT = 'Conduction 2D en régime permanent, pour 1 m de profondeur. ψ = Φ/ΔT − Σ U·l, dimensions intérieures (Règles Th-Bat 2020 du 29/04/2026, formule 273). Coupe à plus de 1 m de la liaison (figure 142). Indicatif : les règles complètes sont dans NF EN ISO 10211.';
const historique = creerHistorique(etudePontVide());
const ISOLATION = { int: 'isolant à l\'intérieur', ext: 'isolant à l\'extérieur', mixte: 'isolant des deux côtés', aucun: 'sans isolant' };
const VUES = [['coupe', 'Coupe'], ['isothermes', 'Isothermes'], ['flux', 'Où ça fuit'], ['humidite', 'Humidité'], ['psi', 'Calcul de ψ'], ['comparaison', 'Comparaison A / B']];
let et, sols = [], res, vue = 'coupe', message = null, garde = true, point = null, reperes = [], memo = {};

function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function modifier(op) { historique.modifier(op); message = null; point = null; actualiser(); garder(); }
function essayer(op) { try { modifier(op); } catch (err) { signaler(err.message, 'erreur'); } }
function garder() {
  if (!et.blocs.length && !et.liaison) return;
  try { stockage().setItem(CLE, JSON.stringify({ date: Date.now(), etude: JSON.stringify(et) })); garde = true; } catch (err) { garde = false; }
}
function relire() { try { const o = JSON.parse(stockage().getItem(CLE)); return o && { date: o.date, etude: lireEtudePont(o.etude) }; } catch (err) { return null; } }
function signaler(texte, genre) { message = { texte, genre }; afficherMessage(); afficherDescription(); }
function vide() { return et.mode === 'liaison' ? !et.liaison : !et.blocs.length; }
/** Calcule les solutions de l'étude (une coupe déjà calculée n'est pas refaite). */
function calculer() {
  const neuf = {};
  sols = solutionsPont(et).map(s => {
    const cle = JSON.stringify(s.blocs);
    neuf[cle] = memo[cle] || calculerPont(s.blocs);
    return Object.assign(s, { res: neuf[cle], titre: s.liaison ? (et.variante ? s.nom + ' : ' : '') + ISOLATION[positionIsolant(s.liaison.mur)] : '' });
  });
  memo = neuf;
  res = sols.length ? sols[0].res : { ok: false, message: 'Choisis une liaison.' };
}
function actualiser() { et = historique.courant(); calculer(); afficher(); }
/** Montre l'effet d'une saisie sans l'enregistrer ; faux si elle n'est pas valable. */
function apercu(op) {
  try { const e = JSON.parse(JSON.stringify(historique.courant())); op(e); et = e; message = null; point = null; calculer(); afficherCentre(); return true; } catch (err) { return false; }
}
/** Nouvelle coupe : la référence A est gardée. */
function changerCoupe(e) { e.reference = et.reference; remplacer(e); }
function comparerCoupe() {
  if (et.mode === 'liaison') {
    if (!et.liaison) { signaler('Choisis d\'abord une liaison.', 'info'); return; }
    const oui = !et.variante;
    modifier(q => comparerVariante(q, oui));
    if (oui) signaler('La solution B est une copie de A, avec l\'isolant de l\'autre côté. Modifie-la dans la liste.', 'info');
    return;
  }
  if (et.reference) { modifier(q => garderReference(q, null)); return; }
  if (!res.ok) { signaler(res.message, 'info'); return; }
  modifier(q => garderReference(q, { titre: et.titre, phi: res.phi, psi: res.psi, Tmin: res.Tmin, fRsi: res.fRsi }));
  signaler('Cette coupe est la référence A. Modifie-la, ou ouvre une autre coupe : elle sera B.', 'info');
}
/** Les deux coupes comparées : [{ titre, phi, psi, Tmin, fRsi }], ou null. */
function paireAB() {
  if (et.mode === 'liaison') return et.variante ? sols.map(s => Object.assign({ titre: s.titre }, { phi: s.res.phi, psi: s.res.psi, Tmin: s.res.Tmin, fRsi: s.res.fRsi })) : null;
  return et.reference ? [Object.assign({}, et.reference, { titre: 'A : ' + et.reference.titre }), { titre: 'B : ' + (et.titre || 'coupe actuelle'), phi: res.phi, psi: res.psi, Tmin: res.Tmin, fRsi: res.fRsi }] : null;
}
function criteresCoupes(q) {
  const l = (nom, k, sens, texte, mieux, signe) => ({ nom, a: q[0][k], b: q[1][k], sens, texte, mieux, signe });
  return comparerCriteres([l('Pertes Φ', 'phi', 'min', v => fr(v, 2) + ' W/m', 'moins de pertes'), l('Pont thermique ψ', 'psi', 'min', v => fr(v, 3) + ' W/(m·K)', 'pont plus faible', true), l('Face intérieure la plus froide', 'Tmin', 'max', v => fr(v, 1) + ' °C', 'moins froide', true), l('Facteur f', 'fRsi', 'max', v => fr(v, 2), 'moins de risque d\'humidité', true)]);
}
function afficherComparaison() {
  const z = $('#tableauAB'), vu = vue === 'comparaison';
  z.hidden = !vu;
  z.replaceChildren();
  if (!vu) return;
  const faux = sols.find(s => !s.res.ok);
  if (faux) { z.textContent = faux.res.message; return; }
  const q = paireAB(), l = criteresCoupes(q);
  z.replaceChildren(tableauAB(l, q[0].titre, q[1].titre, texteEcart, false), html('p', { class: 'bilanAB' }, bilanCriteres(l, 'A', 'B')));
}
/* ---------------- calcul de ψ, pas à pas ---------------- */
function etapesPsi(s) {
  const r = s.res, nom = p => (s.liaison ? nomBord(s.liaison, p.bord) : 'Paroi (' + p.bord + ')'), dT = r.Ti - r.Te, f = t => html('div', { class: 'formule' }, t);
  if (r.L2D === undefined) return html('p', {}, 'Il faut une zone d\'air intérieur et une zone d\'air extérieur, chacune à une seule température.');
  if (r.psi === undefined) return html('p', {}, 'Aucune paroi courante trouvée aux bords de la coupe : ψ n\'est pas calculé.');
  const somme = r.parois.reduce((t, p) => t + p.U * p.l, 0);
  return [html('ol', {},
    html('li', {}, 'La page calcule le flux de chaleur qui traverse toute la coupe, pour 1 m de longueur.', f('Φ = ' + fr(r.phiInt, 2) + ' W/m')),
    html('li', {}, 'On divise par l\'écart de température entre l\'intérieur et l\'extérieur.', f('L2D = Φ / (Ti − Te) = ' + fr(r.phiInt, 2) + ' / ' + fr(dT) + ' = ' + fr(r.L2D, 3) + ' W/(m·K)')),
    html('li', {}, 'On calcule ce que les parois perdraient seules, sans la liaison (longueurs mesurées à l\'intérieur).', r.parois.map(p => html('div', {}, nom(p) + ' : R = ' + fr(p.R, 2) + ' m²·K/W ; U = 1 / (' + fr(p.Rs1) + ' + ' + fr(p.R, 2) + ' + ' + fr(p.Rs2) + ') = ' + fr(p.U, 3) + ' W/(m²·K) ; U·l = ' + fr(p.U, 3) + ' × ' + fr(p.l, 2) + ' = ' + fr(p.U * p.l, 3))), f('Σ U·l = ' + fr(somme, 3) + ' W/(m·K)')),
    html('li', {}, 'Ce qui reste vient de la liaison : c\'est le pont thermique.', html('div', { class: 'formule resultatPsi' }, 'ψ = L2D − Σ U·l = ' + fr(r.L2D, 3) + ' − ' + fr(somme, 3) + ' = ' + fr(r.psi, 3) + ' W/(m·K)')),
    html('li', {}, 'Pour une liaison longue de 10 m, avec ' + fr(dT) + ' °C d\'écart :', f('Pertes = ψ × L × ΔT = ' + fr(r.psi, 3) + ' × 10 × ' + fr(dT) + ' = ' + fr(r.psi * 10 * dT, 0) + ' W')))];
}
function afficherPsi() {
  const z = $('#detailPsi'), vu = vue === 'psi';
  z.hidden = !vu;
  z.replaceChildren();
  if (vu) z.append(html('div', { class: 'colonnes' }, sols.map(s => html('section', {}, html('h2', {}, sols.length > 1 ? s.titre : 'Calcul de ψ, pas à pas'), s.res.ok ? etapesPsi(s) : s.res.message))), html('p', { class: 'aide' }, SOURCE_PONT));
}
function remplacer(e) { modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); }); }

/* ---------------- boîtes ---------------- */
function boiteBloc(c, copie) {
  const listeM = html('div', { class: 'bibliotheque' }), d = c || copie;
  let genre = d && d.air ? d.air : 'matiere';
  const mm = enMm;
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
/** Couche d'une paroi de la liaison : i indéfini pour une nouvelle. */
function boiteCouchePont(k, paroi, i) {
  const l = k ? et.variante : et.liaison, c = i === undefined ? null : l[paroi][i], liste = html('div', { class: 'bibliotheque' });
  const b = ouvrirBoite({
    id: 'couche', large: true, titre: c ? 'Modifier la couche' : 'Ajouter une couche',
    corps: [html('div', { class: 'deux' }, liste, html('div', {}, champ('nom', 'Nom', c ? c.nom : ''), champ('e', 'Épaisseur', c ? enMm(c.e) : '', 'mm', { autofocus: true }), champ('lambda', 'Conductivité λ', c ? pourChamp(c.lambda) : '', 'W/(m·K)'),
      html('p', { class: 'aide', id: 'sourceLambda' }, 'Choisis un matériau à gauche, ou écris le nom et λ lus dans ton dossier ressource.' + (c ? '' : ' La couche se pose côté extérieur ; tu peux la déplacer ensuite.'))))],
    valider: bo => {
      const v = { nom: bo.querySelector('[name=nom]').value.trim(), e: lire(bo, 'e', 'Épaisseur', { positif: true }) / 1000, lambda: lire(bo, 'lambda', 'Conductivité λ', { positif: true }) };
      if (!v.nom) { const err = new Error('Il manque une valeur : nom de la couche.'); err.champ = bo.querySelector('[name=nom]'); throw err; }
      if (v.e < 0.001) { const err = new Error('Épaisseur de ' + fr(v.e * 1000) + ' mm : as-tu écrit des mètres ? L\'épaisseur est en millimètres.'); err.champ = bo.querySelector('[name=e]'); throw err; }
      modifier(q => { if (c) modifierCouchePont(q, k, paroi, i, v); else ajouterCouchePont(q, k, paroi, v); });
    }
  });
  let groupe = '';
  CONDUCTIVITES.forEach(m => {
    if (m.groupe !== groupe) { groupe = m.groupe; liste.append(html('strong', {}, groupe)); }
    liste.append(html('button', { type: 'button', 'data-materiau': m.nom, onclick: ev => {
      liste.querySelectorAll('button').forEach(q => q.classList.toggle('choisi', q === ev.currentTarget));
      b.querySelector('[name=nom]').value = m.nom.replace(/ \(.*\)$/, ''); b.querySelector('[name=lambda]').value = pourChamp(m.lambda);
      $('#sourceLambda').textContent = m.nom + ' : λ = ' + fr(m.lambda) + ' W/(m·K), valeur par défaut. Source : ' + SOURCE_LAMBDA + ', § ' + m.par + '.';
      b.querySelector('[name=e]').focus();
    } }, m.nom));
  });
}
function boiteAmbiancesPont() {
  ouvrirBoite({ id: 'ambiances', titre: 'Températures et humidité de l\'air', corps: [champ('Ti', 'Température intérieure Ti', pourChamp(et.amb.Ti), '°C', { autofocus: true }), champ('Te', 'Température extérieure Te', pourChamp(et.amb.Te), '°C'), champ('HRi', 'Humidité relative intérieure', pourChamp(+(et.amb.HRi * 100).toFixed(6)), '%')],
    valider: bo => {
      const t = [lire(bo, 'Ti', 'Température intérieure'), lire(bo, 'Te', 'Température extérieure'), lire(bo, 'HRi', 'Humidité relative', { positif: true }) / 100];
      if (t[0] === t[1]) { const err = new Error('Ti et Te doivent être différentes.'); err.champ = bo.querySelector('[name=Te]'); throw err; }
      modifier(q => definirAmbiancesPont(q, t[0], t[1], t[2]));
    } });
}
/** Mur gardé par la page Thermique sur ce poste. */
function mursThermique() {
  try { const e = lireEtudeThermique(JSON.parse(stockage().getItem('rdm-lycee-thermique')).etude); return parois(e, 'Page Thermique'); } catch (err) { return []; }
}
function parois(e, origine) {
  return e.parois.map((p, i) => ({ nom: origine + (e.titre ? ' (' + e.titre + ')' : '') + ', paroi ' + 'AB'[i], couches: p.couches })).filter(p => p.couches.length).map(p => Object.assign(p, depuisThermique(p.couches)));
}
let cibleMur = null;
function reprendre(m, b) {
  if (b) b.close();
  const [k, paroi] = cibleMur;
  essayer(q => remplacerParoi(q, k, paroi, m.couches));
  if (m.avertissements && m.avertissements.length) signaler('Mur repris. Attention : ' + m.avertissements.join(' ; ') + '.', 'attention');
}
function listeMurs(murs, b) {
  return html('div', { class: 'bibliotheque murs' }, murs.map((m, i) => html('button', { type: 'button', 'data-mur': i, onclick: () => reprendre(m, b()) }, html('span', {}, m.nom, html('br'), html('small', {}, m.couches.map(c => c.nom + ' ' + enMm(c.e)).join(' | ') + ' mm')))));
}
function boiteMur(k, paroi) {
  cibleMur = [k, paroi];
  const t = mursThermique(), m = t.concat(paroi === 'mur' ? mursTypes() : []), b = ouvrirBoite({ id: 'mur', titre: 'Reprendre une paroi', sansOK: true,
    corps: [m.length ? listeMurs(m, () => b) : null, html('p', { class: 'aide' }, t.length ? 'Les couches vont de l\'intérieur vers l\'extérieur.' : 'Aucun mur en cours dans la page Thermique sur ce poste : ouvre un fichier enregistré.')],
    boutons: [html('button', { type: 'button', 'data-action': 'fichier', onclick: () => { $('#fichierMur').value = ''; $('#fichierMur').click(); } }, 'Ouvrir un fichier de la page Thermique')] });
}
function boiteNouvelle() {
  ouvrirBoite({ id: 'nouvelle', titre: 'Nouvelle étude', corps: [champ('titre', 'Nom de l\'étude (facultatif)', '', undefined, { autofocus: true })],
    valider: bo => { const t = bo.querySelector('[name=titre]').value.trim(), v = etudePontVide(); v.titre = t; changerCoupe(v); vue = 'coupe'; afficher(); } });
}
function enMm(v) { return pourChamp(+(v * 1000).toFixed(6)); }
function boiteExemples() {
  const b = ouvrirBoite({ id: 'exemples', titre: 'Exemples', sansOK: true, corps: [html('div', { class: 'bibliotheque' }, EXEMPLES_PONT.map((x, i) => html('button', {
    type: 'button', 'data-exemple': i, onclick: () => { b.close(); changerCoupe(x.etude()); }
  }, x.nom))), html('p', { class: 'aide' }, 'L\'exemple remplace l\'étude en cours (Ctrl+Z pour revenir). Repère : pour un plancher intermédiaire et un mur en béton, les Règles Th-Bat (§ 5.3.1.4) donnent par défaut ψ = 1,14 isolé par l\'intérieur et 0,11 par l\'extérieur, avec des hypothèses défavorables.')] });
}

/* ---------------- dessin ---------------- */
function clesTeintes() { return [...new Set(sols.flatMap(s => (s.liaison ? Object.keys(paroisLiaison(s.liaison)).flatMap(p => s.liaison[p]) : s.blocs.filter(q => !q.air)).map(q => q.nom + q.lambda)))]; }
function teinte(b) { return TEINTES[Math.max(0, clesTeintes().indexOf(b.nom + b.lambda)) % TEINTES.length]; }
function etendue(blocs) { const m = (f, t) => f(...blocs.map(t)); return [m(Math.min, b => b.x), m(Math.max, b => b.x + b.l), m(Math.min, b => b.y), m(Math.max, b => b.y + b.h)]; }
/** Numéro d'une couche dans la liste : mur d'abord, puis l'autre paroi. */
function rangCouche(l, role, i) { return i + 1 + (role === 'mur' ? 0 : l.mur.length + (role === 'rupteur' ? l.dalle.length : 0)); }
function numero(s, b, i) { return s.liaison ? rangCouche(s.liaison, b.role, b.couche) : i + 1; }
function dessiner() {
  const s = $('#dessin');
  s.innerHTML = ''; reperes = [];
  const W = Math.max(1, s.clientWidth), H = Math.max(1, s.clientHeight);
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (vide()) {
    texteSvg(s, W / 2, H / 2, 'Clique sur « Ajouter un bloc », ou ouvre un exemple.', { class: 'grand', 'text-anchor': 'middle' });
    texteSvg(s, W / 2, H / 2 + 26, 'Une coupe se dessine avec des rectangles : matériaux et zones d\'air.', { class: 'discret', 'text-anchor': 'middle' });
    return;
  }
  const n = sols.length, cote = n > 1 && W > 640, c = sols.map(q => (q.liaison ? cadreLiaison(q.liaison) : etendue(q.blocs)));
  const z = sols.map((q, i) => (cote ? [i * W / n, 0, W / n, H] : [0, i * H / n, W, H / n])), haut = n > 1 ? 28 : 8;
  // même échelle pour les deux solutions, sinon on ne peut pas les comparer
  const k = Math.min(...sols.map((q, i) => Math.min((z[i][2] - 40) / (c[i][1] - c[i][0]), (z[i][3] - haut - 38) / (c[i][3] - c[i][2]))));
  const fl = vue === 'flux' ? echelleFlux(c) : null;
  sols.forEach((q, i) => dessinerSolution(s, q, z[i], c[i], k, haut, fl && { champ: fl.champs[i], max: fl.max, pas: fl.pas }));
  if (n > 1) svg('line', cote ? { x1: W / 2, x2: W / 2, y1: 0, y2: H, class: 'axe' } : { x1: 0, x2: W, y1: H / 2, y2: H / 2, class: 'axe' }, s);
}
/** Champs de flux des solutions, à la même échelle : 95 % des flèches sont sous le maximum affiché. */
function echelleFlux(c) {
  const t = Math.max(...c.map(q => Math.max(q[1] - q[0], q[3] - q[2]))), champs = sols.map((s, i) => (s.res.ok ? champFlux(s.res, s.blocs, [c[i][0], c[i][0] + t, c[i][2], c[i][2] + t], 34).filter(p => p.x < c[i][1] && p.y < c[i][3]) : []));
  const v = champs.flat().map(p => p.q).sort((a, b) => a - b);
  return { champs, max: v.length ? v[Math.floor(0.95 * (v.length - 1))] : 1, pas: t / 34 };
}
function dessinerSolution(s, sol, zone, cadre, k, haut, fl) {
  const [zx, zy, zl, zh] = zone, [x0, x1, y0, y1] = cadre, r = sol.res, i0 = sols.indexOf(sol);
  const dx = zx + (zl - k * (x1 - x0)) / 2, dy = zy + haut + (zh - haut - 34 + k * (y1 - y0)) / 2, X = x => dx + k * (x - x0), Y = y => dy - k * (y - y0);
  reperes.push({ sol, zone, x: v => x0 + (v - dx) / k, y: v => y0 + (dy - v) / k });
  const iso = vue === 'isothermes' && r.ok, hum = vue === 'humidite' && r.ok, fond = iso || hum || (vue === 'flux' && r.ok);
  const coupeId = 'cadre' + i0;
  svg('rect', { x: X(x0), y: Y(y1), width: k * (x1 - x0), height: k * (y1 - y0) }, svg('clipPath', { id: coupeId }, s));
  const g0 = svg('g', { 'clip-path': 'url(#' + coupeId + ')' }, s);
  sol.blocs.forEach(b => {
    const g = svg('g', { class: 'objet bloc' + (fond ? ' blocFaible' : ''), 'data-bloc': b.id, 'data-couche': b.role ? [i0, b.role, b.couche].join('-') : undefined }, g0), q = { x: X(b.x), y: Y(b.y + b.h), width: k * b.l, height: k * b.h };
    // fond plein : ce qui est recouvert ne se voit pas
    svg('rect', Object.assign({ class: 'fondBloc' }, q), g);
    svg('rect', Object.assign({ class: b.air ? 'zoneAir ' + b.air : 'remplissage', fill: b.air ? undefined : teinte(b) }, q), g);
    if (!b.air && !iso) svg('title', {}, g).textContent = b.nom + ', λ = ' + fr(b.lambda) + ' W/(m·K)' + (sol.liaison ? ', ' + enMm(sol.liaison[b.role][b.couche].e) + ' mm' : ', ' + enMm(b.l) + ' × ' + enMm(b.h) + ' mm');
  });
  const courbes = iso ? isothermes(g0, sol, X, Y) : [];
  if (fl && r.ok) fleches(g0, fl, k, X, Y);
  // étiquettes au-dessus de tout, sans se recouvrir, de la plus utile à la moins utile
  const pris = [], poser = (x, y, texte, ancre, cl) => {
    const l = texte.length * 6.6 + 6, a = ancre === 'middle' ? x - l / 2 : (ancre === 'end' ? x - l : x);
    if (a < zx + 2 || a + l > zx + zl - 2 || y < zy + haut + 4 || y > zy + zh - 26 || pris.some(p => p.a < a + l && p.b > a && Math.abs(p.y - y) < 15)) return false;
    pris.push({ a, b: a + l, y });
    texteSvg(s, x, y, texte, { class: cl, 'text-anchor': ancre });
    return true;
  };
  const autour = (x, y, texte, cl) => [[10, -8, 'start'], [10, 18, 'start'], [-10, -8, 'end'], [-10, 18, 'end'], [10, -26, 'start'], [10, 36, 'start']].some(([p, q, c]) => poser(x + p, y + q, texte, c, cl));
  const marquer = (x, y, texte) => { svg('circle', { cx: x, cy: y, r: 5, class: 'point' }, s); autour(x, y, texte, 'valeurExtreme isoTexte'); pris.push({ a: x - 8, b: x + 8, y: y + 4 }); };
  if (point && point.sol === i0) marquer(X(point.x), Y(point.y), fr(point.T, 1) + ' °C');
  if ((iso || hum) && r.Tmin !== undefined && dansCadre(cadre, r.xMin, r.yMin)) marquer(X(r.xMin), Y(r.yMin), 'min ' + fr(r.Tmin, 1) + ' °C');
  if (hum && r.Ti !== undefined) dessinerRosee(s, g0, sol, X, Y, poser, cadre);
  sol.blocs.forEach((b, i) => {
    const v = visible(sol.blocs, b, i, cadre);
    if (!v) return;
    if (!b.air) {
      if (fond) return;
      const n = numero(sol, b, i), long = n + ' ' + b.nom;
      if (!(sol.liaison && k * v.l > long.length * 6.6 + 14 && poser(X(v.x), Y(v.y) + 4, long, 'middle', 'nomBloc'))) poser(X(v.x), Y(v.y) + 4, String(n), 'middle', 'nomBloc');
      return;
    }
    if (sol.liaison && Math.min(b.h, b.l) < 0.02) return; // bande qui ne sert qu'à la résistance superficielle
    const texte = b.nom.replace('Air ', '').replace(/^./, c => c.toUpperCase()) + ' ' + fr(b.T) + ' °C', large = k * v.l > texte.length * 6.6 + 10, gauche = X(b.x + b.l / 2) < zx + zl / 2;
    const x = large ? X(v.x) : (gauche ? X(Math.min(b.x + b.l, x1)) - 6 : X(Math.max(b.x, x0)) + 6);
    [0, -40, 40, -80, 80].some(d => poser(x, Y(v.y) + 4 + d, texte, large ? 'middle' : (gauche ? 'end' : 'start'), 'nomBloc discret'));
  });
  courbes.forEach(c => [0.5, 0.25, 0.75, 0.1, 0.9, 0.4, 0.6].some(u => { const q = c.S[Math.floor(u * (c.S.length - 1))]; return dansCadre(cadre, q[0], q[1]) && poser(X(q[0]), Y(q[1]) + 4, c.texte, 'middle', 'isoTexte'); }));
  if (sols.length > 1) texteSvg(s, zx + zl / 2, zy + 19, sol.titre, { class: 'titreSolution', 'text-anchor': 'middle' });
  const bas = !r.ok ? r.message : (fl ? 'Flux le plus fort : ' + fr(Math.max(...fl.champ.map(p => p.q)), 0) + ' W/m²   |   ' : '') + 'Φ = ' + fr(r.phi, 2) + ' W/m' + (r.psi !== undefined ? '   |   ψ = ' + fr(r.psi, 3) + ' W/(m·K)' : '');
  texteSvg(s, zx + zl / 2, zy + zh - 10, bas, { class: 'resume', 'text-anchor': 'middle' });
}
function dansCadre(c, x, y) { return x >= c[0] && x <= c[1] && y >= c[2] && y <= c[3]; }
/** Flèches du flux : longueur et largeur proportionnelles à la densité. */
function fleches(g, fl, k, X, Y) {
  let d = '';
  const L = k * fl.pas * 1.15, pt = (x, y) => x.toFixed(1) + ',' + y.toFixed(1);
  fl.champ.forEach(p => {
    const f = Math.min(1, p.q / fl.max), l = L * Math.sqrt(f);
    if (l < 2.5) return;
    const ux = p.qx / p.q, uy = -p.qy / p.q, x = X(p.x) - ux * l / 2, y = Y(p.y) - uy * l / 2, w = 0.5 + 1.6 * f, t = Math.min(l * 0.55, 2.5 + 5 * f), xt = x + ux * (l - t), yt = y + uy * (l - t), v = w + 1.2 + 2 * f;
    d += 'M' + pt(x - uy * w, y + ux * w) + 'L' + pt(xt - uy * w, yt + ux * w) + 'L' + pt(xt - uy * v, yt + ux * v) + 'L' + pt(x + ux * l, y + uy * l) + 'L' + pt(xt + uy * v, yt - ux * v) + 'L' + pt(xt + uy * w, yt - ux * w) + 'L' + pt(x + uy * w, y - ux * w) + 'z';
  });
  svg('path', { d, class: 'flux' }, g);
}
/** Point de rosée de l'air intérieur (°C). */
function rosee(r) { return pointDeRosee(et.amb.HRi * pressionSaturante(r.Ti)); }
function humiditeMax(r) { return Math.min(1, pressionSaturante(r.Tmin) / pressionSaturante(r.Ti)); }
function dessinerRosee(s, g, sol, X, Y, poser, cadre) {
  const r = sol.res, t = rosee(r), S = isotherme(r, sol.blocs, t), f = surfacesFroides(r, sol.blocs, t);
  if (S.length) {
    svg('path', { d: S.map(q => 'M' + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1) + 'L' + X(q[2]).toFixed(1) + ',' + Y(q[3]).toFixed(1)).join(''), class: 'rosee' }, g);
    [0.5, 0.3, 0.7, 0.15, 0.85].some(u => { const q = S[Math.floor(u * (S.length - 1))]; return dansCadre(cadre, q[0], q[1]) && poser(X(q[0]), Y(q[1]) - 8, 'rosée ' + fr(t, 1) + ' °C', 'middle', 'isoTexte'); });
  }
  f.segments.forEach(q => svg('line', { x1: X(q[0]), y1: Y(q[1]), x2: X(q[2]), y2: Y(q[3]), class: 'condense' }, g));
  if (f.segments.length) { const q = f.segments[Math.floor(f.segments.length / 2)], T = 'eau sur ' + fr(f.longueur * 1000, 0) + ' mm'; [[14, 34, 'start'], [14, -26, 'start'], [-14, 34, 'end'], [-14, -26, 'end'], [14, 56, 'start'], [14, -48, 'start'], [-14, 56, 'end']].some(([a, b, c]) => poser(X(q[0]) + a, Y(q[1]) + b, T, c, 'condenseTexte')); }
}
/** Point visible d'un bloc dans le cadre, le plus près possible du milieu de la partie montrée ; l = largeur montrée. */
function visible(blocs, b, i, c) {
  const xa = Math.max(b.x, c[0]), xb = Math.min(b.x + b.l, c[1]), ya = Math.max(b.y, c[2]), yb = Math.min(b.y + b.h, c[3]);
  let mieux = null;
  if (!(xb > xa) || !(yb > ya)) return null;
  const devant = blocs.slice(i + 1), couvert = (x, y) => devant.some(o => x > o.x && x < o.x + o.l && y > o.y && y < o.y + o.h), my = Math.min(0.04, (yb - ya) / 6);
  for (let p = 1; p < 16; p++) for (let q = 1; q < 16; q++) {
    const x = xa + (xb - xa) * p / 16, y = ya + (yb - ya) * q / 16, d = Math.hypot(p - 8, q - 8) + (couvert(x, y - my) || couvert(x, y + my) ? 20 : 0);
    if (couvert(x, y) || (mieux && d >= mieux.d)) continue;
    // largeur libre autour du point : l'étiquette s'y centre
    const g = Math.max(xa, ...devant.filter(o => y > o.y && y < o.y + o.h && o.x + o.l <= x).map(o => o.x + o.l)), dr = Math.min(xb, ...devant.filter(o => y > o.y && y < o.y + o.h && o.x >= x).map(o => o.x));
    mieux = { x: (g + dr) / 2, y, d, l: dr - g };
  }
  return mieux;
}
/** Pas rond donnant une dizaine de courbes. */
function pasIso(amp) { const p = Math.pow(10, Math.floor(Math.log10(amp / 8))); return [1, 2, 5, 10].map(q => q * p).find(q => amp / q <= 12); }
/** Trace les courbes et rend celles à étiqueter (une sur deux d'abord). */
function isothermes(s, sol, X, Y) {
  const res = sol.res;
  const tmin = res.T.reduce((a, b) => Math.min(a, b)), tmax = res.T.reduce((a, b) => Math.max(a, b)), L = [];
  if (!(tmax - tmin > 1e-6)) return L;
  const pas = pasIso(tmax - tmin), dec = Math.max(0, -Math.floor(Math.log10(pas)));
  for (let n = Math.ceil(tmin / pas - 1e-9); n * pas < tmax; n++) {
    const v = n * pas, S = isotherme(res, sol.blocs, v), f = (v - tmin) / (tmax - tmin);
    if (!S.length) continue;
    const c = 'rgb(' + [110 + 145 * f, 170 + 10 * f, 255 - 165 * f].map(Math.round).join(',') + ')';
    svg('path', { d: S.map(q => 'M' + X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1) + 'L' + X(q[2]).toFixed(1) + ',' + Y(q[3]).toFixed(1)).join(''), class: 'iso', stroke: c }, s);
    L.push({ S, texte: fr(v, dec) + ' °C', rang: n % 2 });
  }
  return L.filter(c => !c.rang).concat(L.filter(c => c.rang));
}

/* ---------------- affichage ---------------- */
function afficher() {
  if (vue === 'comparaison' && !paireAB()) vue = 'coupe';
  if (vide()) vue = 'coupe';
  afficherListes();
  afficherCentre();
}
/** Tout sauf la liste de gauche (le champ en cours de saisie garde le curseur). */
function afficherCentre() {
  const depart = et.mode === 'liaison' && !et.liaison, paire = !!paireAB();
  VUES.forEach(([v]) => { $('#onglet-' + v).hidden = depart || (v === 'comparaison' && !paire) || (v === 'humidite' && et.mode === 'libre' && !sols[0].blocs.length); });
  $('#onglets').hidden = depart;
  const bc = $('#b-comparer');
  bc.classList.toggle('actif', paire); bc.disabled = depart;
  bc.textContent = et.mode === 'libre' ? (et.reference ? 'Oublier la référence A' : 'Garder comme référence A') : (et.variante ? 'Garder seulement A' : 'Comparer deux solutions');
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Pont thermique';
  $('#titre').textContent = et.titre || (et.liaison ? LIAISONS_PONT[et.liaison.type].nom : '');
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  document.querySelectorAll('#onglets button').forEach(q => { q.classList.toggle('actif', q.dataset.vue === vue); q.setAttribute('aria-selected', q.dataset.vue === vue); });
  const e = $('#etat'), premier = sols.length > 1 ? 'A, flux entrant' : 'Flux entrant';
  e.innerHTML = '';
  (et.mode === 'libre' ? [['Blocs', String(et.blocs.length)]] : []).concat(res.ok ? [[premier, fr(res.phi, 2) + ' W/m']] : [])
    .concat(res.L2D !== undefined ? [['L2D', fr(res.L2D, 3) + ' W/(m·K)']] : []).concat(res.ok ? [['Maillage', fr(res.noeuds) + ' nœuds, écart ' + fr(res.ecartMaillage * 100, 2) + ' %']] : []).concat([['Dimensions', 'mm']])
    .forEach(([a, b]) => e.append(html('span', {}, html('em', {}, a + ' : '), b)));
  document.querySelectorAll('[data-isoler]').forEach(q => { const [k, c] = q.dataset.isoler.split('-'), l = k === '1' ? et.variante : et.liaison, oui = !!l && positionIsolant(l.mur) === c; q.classList.toggle('actif', oui); q.setAttribute('aria-pressed', oui); });
  $('#galerie').hidden = !depart;
  if (depart) galerie();
  $('#dessin').style.display = depart || vue === 'comparaison' || vue === 'psi' ? 'none' : '';
  afficherMessage();
  afficherDescription();
  afficherComparaison();
  afficherPsi();
  if (!depart && vue !== 'comparaison' && vue !== 'psi') dessiner();
}
/** Description textuelle : l'étude, puis le message du bas, une phrase par ligne. */
function lignesDescription() {
  return decrireEtudePont(et).concat($('#message').textContent.split(/\s+\|\s+|\n/).map(t => t.trim()).filter(Boolean));
}
function afficherDescription() {
  const d = $('#description');
  d.hidden = !affichage.reg.description;
  if (!d.hidden) d.replaceChildren(html('h2', {}, 'Description'), html('ul', {}, lignesDescription().map(t => html('li', {}, t))));
}
function lireTout() { lireVoixHaute(lignesDescription(), t => signaler(t, 'attention'), () => {}); }
/** Départ : choisir une liaison type. */
function galerie() {
  const z = $('#galerie');
  if (z.childElementCount) return;
  z.append(html('h2', {}, 'Choisis une liaison'), html('div', { class: 'choixLiaison' }, Object.keys(LIAISONS_PONT).map(t => html('button', { type: 'button', 'data-liaison': t, onclick: () => essayer(q => choisirLiaison(q, t)) }, vignette(t), html('span', {}, LIAISONS_PONT[t].nom)))),
    html('p', { class: 'aide' }, 'Vue en coupe : l\'extérieur est à gauche. Tu règles ensuite les couches et leurs épaisseurs dans la liste.'),
    html('button', { type: 'button', id: 'b-libre', onclick: () => essayer(q => passerEnLibre(q)) }, 'Dessin libre, bloc par bloc'));
}
function vignette(t) {
  const l = liaisonNeuve(t), c = cadreLiaison(l), g = svg('svg', { viewBox: '0 0 160 110', 'aria-hidden': 'true' }), k = Math.min(150 / (c[1] - c[0]), 104 / (c[3] - c[2])), x0 = 80 - k * (c[0] + c[1]) / 2, y0 = 55 + k * (c[2] + c[3]) / 2, id = 'vignette-' + t;
  svg('rect', { x: x0 + k * c[0], y: y0 - k * c[3], width: k * (c[1] - c[0]), height: k * (c[3] - c[2]) }, svg('clipPath', { id }, g));
  const v = svg('g', { 'clip-path': 'url(#' + id + ')' }, g);
  blocsLiaison(l, { Ti: 19, Te: -5 }).forEach(b => { const q = { x: x0 + k * b.x, y: y0 - k * (b.y + b.h), width: k * b.l, height: k * b.h }; svg('rect', Object.assign({ class: 'fondBloc' }, q), v); svg('rect', Object.assign(b.air ? { class: 'zoneAir ' + b.air } : { class: 'remplissage', fill: estIsolant(b) ? '#c9b48a' : (b.role === 'dormant' ? '#d98f7a' : '#8fa3b8') }, q), v); });
  return g;
}
function afficherListes() {
  const z = $('#listes');
  z.innerHTML = '';
  if (et.mode === 'libre') {
    z.append(html('button', { type: 'button', class: 'ajouter', id: 'ajouter', onclick: () => boiteBloc() }, 'Ajouter un bloc'));
    if (et.blocs.length) z.append(html('table', { class: 'couches blocs' }, html('caption', {}, 'Blocs (le dernier recouvre les autres)'), html('tbody', {}, et.blocs.map((b, i) => html('tr', { tabindex: 0, 'data-bloc': b.id, title: 'Modifier, déplacer ou supprimer' },
      html('td', {}, String(i + 1)), html('td', {}, b.nom), html('td', {}, fr(b.l * 1000) + ' × ' + fr(b.h * 1000)), html('td', {}, b.air ? fr(b.T) + ' °C' : 'λ ' + fr(b.lambda)))))));
    z.append(html('button', { type: 'button', id: 'b-liaisons', onclick: () => essayer(q => { q.mode = 'liaison'; q.blocs = []; q.liaison = null; }) }, 'Choisir une liaison type'));
    return;
  }
  if (!et.liaison) { z.append(html('p', { class: 'aide' }, 'Choisis une liaison à droite, ou ouvre un exemple.')); return; }
  z.append(html('div', { class: 'ligne' }, html('button', { type: 'button', id: 'b-ambiances', onclick: boiteAmbiancesPont }, 'Air : ' + fr(et.amb.Ti) + ' °C, ' + fr(et.amb.HRi * 100) + ' % / ' + fr(et.amb.Te) + ' °C')));
  [et.liaison, et.variante].filter(Boolean).forEach((l, k) => {
    if (et.variante) z.append(html('h2', { class: 'solution' }, 'Solution ' + 'AB'[k]));
    const P = paroisLiaison(l);
    Object.keys(P).forEach(p => z.append(tableCouches(l, k, p, P[p]), outilsParoi(l, k, p)));
  });
  z.append(html('div', { class: 'ligne' }, html('button', { type: 'button', id: 'b-liaisons', onclick: () => essayer(q => { q.liaison = null; q.variante = null; }) }, 'Changer de liaison'), html('button', { type: 'button', id: 'b-libre2', title: 'Garde la coupe A sous forme de blocs', onclick: () => essayer(q => passerEnLibre(q)) }, 'Dessin libre')));
}
function tableCouches(l, k, p, nom) {
  return html('table', { class: 'couches epaisseurs' }, html('caption', {}, nom + (p === 'mur' ? ' (de l\'intérieur vers l\'extérieur)' : '')), html('tbody', {}, l[p].map((c, i) => html('tr', {},
    html('td', {}, html('span', { class: 'pastille', style: 'background:' + teinte(c) }, String(rangCouche(l, p, i)))),
    html('td', {}, html('button', { type: 'button', class: 'nomCouche', title: 'Modifier, déplacer ou supprimer', 'data-menu-couche': [k, p, i].join('-'), onclick: ev => menuCouche(ev, k, p, i) }, c.nom)),
    html('td', {}, saisieMm('e-' + [k, p, i].join('-'), c.e, 'Épaisseur de ' + c.nom + ' en millimètres', (q, v) => modifierCouchePont(q, k, p, i, Object.assign({}, c, { e: v })), 1), ' mm'),
    html('td', { title: 'Conductivité λ en W/(m·K)' }, 'λ ' + fr(c.lambda))))));
}
function outilsParoi(l, k, p) {
  const o = html('div', { class: 'outils' });
  if (p === 'rupteur') {
    o.append(html('p', { class: 'aide' }, 'Le rupteur coupe la dalle contre le mur porteur. Proposé : l\'isolant du mur prolongé (rupteur idéal). Un rupteur réel contient des armatures : tape le λ équivalent de son Avis technique (clique son nom).'),
      html('button', { type: 'button', 'data-rupteur': k + '-non', onclick: () => essayer(q => definirRupteur(q, k, false)) }, 'Retirer le rupteur'));
    return o;
  }
  if (p === 'dormant') { o.append('Retrait depuis l\'extérieur ', saisieMm('retrait-' + k, l.retrait, 'Retrait de la fenêtre en millimètres', (q, v) => definirRetrait(q, k, v), 0), ' mm'); return o; }
  o.append(html('button', { type: 'button', 'data-plus': k + '-' + p, onclick: () => boiteCouchePont(k, p) }, '+ Couche'), html('button', { type: 'button', 'data-reprendre': k + '-' + p, onclick: () => boiteMur(k, p) }, 'Reprendre une paroi'));
  if (p === 'dalle' && l.type === 'plancher' && !l.rupteur) o.append(html('button', { type: 'button', 'data-rupteur': k + '-oui', title: 'Couper la dalle contre le mur porteur', onclick: () => essayer(q => definirRupteur(q, k, true)) }, '+ Rupteur'));
  if (p === 'mur' && l.mur.some(estIsolant)) o.append(html('span', { class: 'isoler' }, 'Isolant : ', ['int', 'ext'].map(c => html('button', { type: 'button', 'data-isoler': k + '-' + c, onclick: () => essayer(q => isolerDe(q, k, c)) }, c === 'int' ? 'intérieur' : 'extérieur'))));
  return o;
}
/** Champ en mm : le dessin suit la frappe ; Entrée ou quitter le champ enregistre ; flèches haut et bas : 10 mm. */
function saisieMm(cle, v, nom, op, mini) {
  const lit = i => { const t = i.value.trim().replace(',', '.').replace(/\s/g, ''), n = Number(t); return t === '' || !isFinite(n) ? NaN : n; };
  let init = enMm(v);
  const revenir = () => { if (et !== historique.courant()) { et = historique.courant(); point = null; calculer(); afficherCentre(); } };
  const refuse = (i, t) => { revenir(); i.classList.add('fautif'); signaler(t, 'erreur'); };
  const valider = i => {
    const n = lit(i);
    if (!(n >= mini)) { refuse(i, isNaN(n) ? 'Écris un nombre de millimètres.' : (mini ? 'Épaisseur de ' + fr(n) + ' mm : elle doit être d\'au moins 1 mm. As-tu écrit des mètres ?' : 'Le retrait ne peut pas être négatif.')); return; }
    i.classList.remove('fautif');
    if (i.value === init) { revenir(); return; }
    init = i.value;
    try { historique.modifier(q => op(q, n / 1000)); message = null; point = null; et = historique.courant(); calculer(); afficherCentre(); garder(); } catch (err) { refuse(i, err.message); }
  };
  const suivre = i => { clearTimeout(suivre.t); suivre.t = setTimeout(() => { const n = lit(i); if (n >= mini && i.isConnected && document.activeElement === i) apercu(q => op(q, n / 1000)); }, 120); };
  return html('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: init, 'aria-label': nom, 'data-cle': cle,
    oninput: ev => suivre(ev.currentTarget), onchange: ev => { clearTimeout(suivre.t); valider(ev.currentTarget); }, onblur: ev => { clearTimeout(suivre.t); if (!ev.currentTarget.classList.contains('fautif') && ev.currentTarget.value === init) valider(ev.currentTarget); }, onfocus: ev => ev.currentTarget.select(),
    onkeydown: ev => {
      const i = ev.currentTarget;
      if (ev.key === 'Enter') { valider(i); i.select(); return; }
      if (ev.key === 'Escape') { clearTimeout(suivre.t); i.value = init; i.classList.remove('fautif'); message = null; revenir(); afficherMessage(); i.select(); return; }
      const d = { ArrowUp: 10, ArrowDown: -10 }[ev.key], n = lit(i);
      if (!d || isNaN(n)) return;
      ev.preventDefault();
      i.value = pourChamp(Math.max(mini, n + d));
      suivre(i);
    } });
}
function menuCouche(ev, k, p, i) {
  const l = k ? et.variante : et.liaison, c = l[p][i], a = [['Modifier : ' + c.nom, () => boiteCouchePont(k, p, i)]];
  ev.stopPropagation();
  if (p !== 'dormant' && p !== 'rupteur') {
    if (i > 0) a.push(['Déplacer vers l\'intérieur', () => essayer(q => deplacerCouchePont(q, k, p, i, -1))]);
    if (i < l[p].length - 1) a.push(['Déplacer vers l\'extérieur', () => essayer(q => deplacerCouchePont(q, k, p, i, 1))]);
    a.push(['Supprimer : ' + c.nom, () => essayer(q => supprimerCouchePont(q, k, p, i))]);
  }
  const r = ev.currentTarget.getBoundingClientRect();
  menu(a, r.left + 12, r.bottom + 2);
}
function phrase(s) {
  const r = s.res;
  if (r.psi === undefined) return 'Flux entrant Φ = ' + fr(r.phi, 2) + ' W par mètre.' + (r.L2D === undefined ? ' ψ demande une zone intérieure et une zone extérieure, chacune à une seule température.' : ' Aucune paroi courante trouvée aux bords : ψ n\'est pas calculé.');
  const c = r.phiInt - r.psi * (r.Ti - r.Te);
  return 'Flux Φ = ' + fr(r.phiInt, 2) + ' W/m, dont ' + fr(r.psi * (r.Ti - r.Te), 2) + ' à cause du pont thermique' + (c > 0 ? ' (' + (r.psi > 0 ? '+' : '') + fr(100 * r.psi * (r.Ti - r.Te) / c, 0) + ' % par rapport aux parois seules)' : '') +
    '   |   ψ = ' + fr(r.psi, 3) + ' W/(m·K)   |   face intérieure la plus froide : ' + fr(r.Tmin, 1) + ' °C (f = ' + fr(r.fRsi, 2) + ')';
}
function phraseHumidite(s) {
  const r = s.res;
  if (r.Tmin === undefined || !(r.Ti > r.Te)) return 'Le risque d\'humidité se lit avec un intérieur plus chaud que l\'extérieur.';
  const t = rosee(r), f = surfacesFroides(r, s.blocs, t);
  return (f.longueur > 1e-6 ? 'De l\'eau se dépose sur ' + fr(f.longueur * 1000, 0) + ' mm de la face intérieure (' + fr(r.Tmin, 1) + ' °C pour une rosée à ' + fr(t, 1) + ' °C).' : 'Pas d\'eau sur la face intérieure : ' + fr(r.Tmin, 1) + ' °C au plus froid, pour une rosée à ' + fr(t, 1) + ' °C.') + ' Limite : ' + fr(100 * humiditeMax(r), 0) + ' % d\'humidité à ' + fr(r.Ti) + ' °C.';
}
function textePrincipal() {
  const nom = i => (sols.length > 1 ? 'AB'[i] + ' – ' : '');
  if (vue === 'humidite') return sols.map((s, i) => nom(i) + phraseHumidite(s)).join('\n') + (sols.length > 1 ? '' : '\nIndicatif : derrière un meuble ou dans un angle mal ventilé, la face est encore plus froide.');
  if (vue === 'flux') {
    const q = sols.map((s, i) => nom(i) + (s.res.psi === undefined ? phrase(s) : 'à travers la liaison : ' + fr(s.res.psi * (s.res.Ti - s.res.Te), 1) + ' W pour 1 m, sur ' + fr(s.res.phiInt, 1) + ' W au total (' + fr(100 * s.res.psi * (s.res.Ti - s.res.Te) / s.res.phiInt, 0) + ' %).'));
    return q.map(t => t.replace(/^à/, 'À')).join('\n') + (sols.length > 1 ? '' : '\nLa chaleur suit les flèches, du chaud vers le froid ; plus elles sont grosses, plus ça fuit.');
  }
  return sols.map((s, i) => nom(i) + phrase(s)).join('\n') + (vue === 'isothermes' ? '\nClique sur la coupe pour lire une température.' : (vue === 'coupe' && et.mode === 'liaison' && sols.length < 2 ? '\nTape une épaisseur dans la liste : la coupe et ψ suivent. Clique une couche pour la trouver dans la liste.' : ''));
}
function afficherMessage() {
  const m = $('#message');
  let texte, genre;
  m.innerHTML = '';
  if (message) { texte = message.texte; genre = message.genre; }
  else if (et.mode === 'liaison' && !et.liaison) { texte = 'Choisis une liaison type, ou ouvre un exemple.'; genre = 'info'; }
  else if (!et.blocs.length && et.mode === 'libre') { texte = 'Ajoute les blocs de la coupe, puis les zones d\'air intérieur et extérieur.'; genre = 'info'; }
  else if (sols.some(s => !s.res.ok)) { texte = sols.find(s => !s.res.ok).res.message; genre = 'info'; }
  else if (vue === 'comparaison') { texte = 'Pour chaque critère, la meilleure valeur est encadrée. Écart de moins de 2 % : presque égal.'; genre = 'ok'; }
  else {
    const e = Math.max(...sols.map(s => s.res.ecartMaillage)), court = sols.some(s => s.res.psi !== undefined && Math.abs(s.res.psi) > 1e-6 && s.res.parois.some(p => p.l < 1 - 1e-9)), eau = vue === 'humidite' && sols.some(s => s.res.Tmin !== undefined && s.res.Ti > s.res.Te && s.res.Tmin < rosee(s.res));
    texte = textePrincipal() + (e > 0.015 ? '\nAttention : le résultat dépend encore du maillage (écart ' + fr(e * 100, 1) + ' %).' : (court ? '\nAttention : un bord de la coupe est à moins de 1 m de la liaison ; éloigne-le pour que ψ soit juste.' : ''));
    genre = e > 0.015 || court || eau ? 'attention' : 'ok';
  }
  m.textContent = texte;
  m.className = genre;
  const s = !message && vide() && relire();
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
  const r = $('#dessin').getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top, rep = reperes.find(q => px >= q.zone[0] && px <= q.zone[0] + q.zone[2] && py >= q.zone[1] && py <= q.zone[1] + q.zone[3]);
  if (!rep) return;
  if (vue !== 'isothermes' || !rep.sol.res.ok) {
    const t = ev.target.closest && ev.target.closest('[data-couche]'), i = t && document.querySelector('[data-cle="e-' + t.dataset.couche + '"]');
    if (i) { i.scrollIntoView({ block: 'nearest' }); i.focus(); } else menuBloc(ev);
    return;
  }
  const x = rep.x(px), y = rep.y(py), T = temperatureEn(rep.sol.res, rep.sol.blocs, x, y);
  if (T === null) { point = null; signaler('Clique dans un matériau pour lire sa température.', 'info'); } else {
    point = { x, y, T, sol: sols.indexOf(rep.sol) };
    signaler((sols.length > 1 ? rep.sol.nom + ' – t' : 'T') + 'empérature au point (' + fr(x * 1000, 0) + ' ; ' + fr(y * 1000, 0) + ') mm : ' + fr(T, 1) + ' °C.', 'ok');
  }
  dessiner();
}

/* ---------------- fichier, notice ---------------- */
function enregistrer() {
  if (vide()) { signaler('Choisis une liaison avant d\'enregistrer.', 'info'); return; }
  const nom = ((et.titre || 'coupe').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'coupe') + '-pont.json';
  const url = URL.createObjectURL(new Blob([JSON.stringify(et, null, 2)], { type: 'application/json' })), a = html('a', { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  signaler('Étude enregistrée : ' + nom + ' (dossier Téléchargements).', 'info');
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function contenuNotice() {
  return html('div', { class: 'notice' }, html('h1', {}, 'Notice de calcul – Pont thermique'),
    html('p', {}, (et.titre ? 'Étude : ' + et.titre + '. ' : '') + (et.liaison ? LIAISONS_PONT[et.liaison.type].nom + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Régime permanent, 1 m de profondeur.'),
    sols.flatMap(s => [sols.length > 1 ? html('h2', {}, 'Solution ' + s.titre) : null, donneesNotice(s), resultatsNotice(s)]),
    paireAB() && sols.every(s => s.res.ok) ? html('section', {}, html('h2', {}, 'Comparaison'), tableauAB(criteresCoupes(paireAB()), paireAB()[0].titre, paireAB()[1].titre, texteEcart, false)) : null,
    html('p', { class: 'aide' }, SOURCE_PONT), html('p', { class: 'aide' }, SOURCE_RS + ' Conductivités de la bibliothèque : ' + SOURCE_LAMBDA + '.'));
}
function ligneNotice(l, t) { return html('tr', {}, l.map(v => html(t || 'td', {}, v))); }
function donneesNotice(s) {
  if (!s.liaison) return html('section', {}, html('h2', {}, 'Blocs'), html('table', {}, html('thead', {}, ligneNotice(['Bloc', 'x (mm)', 'y (mm)', 'largeur (mm)', 'hauteur (mm)', 'Donnée'], 'th')),
    html('tbody', {}, et.blocs.map((b, i) => ligneNotice([(i + 1) + '. ' + b.nom, fr(b.x * 1000), fr(b.y * 1000), fr(b.l * 1000), fr(b.h * 1000), b.air ? 'T = ' + fr(b.T) + ' °C, Rs = ' + fr(b.Rs) : 'λ = ' + fr(b.lambda)])))));
  const P = paroisLiaison(s.liaison);
  return html('section', {}, html('h2', {}, 'Couches'), html('p', {}, 'Air intérieur ' + fr(et.amb.Ti) + ' °C, humidité ' + fr(et.amb.HRi * 100) + ' % ; air extérieur ' + fr(et.amb.Te) + ' °C.'),
    html('table', {}, html('thead', {}, ligneNotice(['Paroi', 'Couche', 'e (mm)', 'λ (W/(m·K))', 'R (m²·K/W)'], 'th')), html('tbody', {}, Object.keys(P).map(p => s.liaison[p].map((c, i) => ligneNotice([P[p], rangCouche(s.liaison, p, i) + '. ' + c.nom, enMm(c.e), fr(c.lambda), fr(c.e / c.lambda, 3)]))).flat())));
}
function resultatsNotice(s) {
  const r = s.res;
  if (!r.ok) return html('p', {}, r.message);
  return html('section', {}, html('h2', {}, 'Résultats'),
    html('p', {}, 'Flux entrant Φ = ' + fr(r.phi, 3) + ' W/m (' + fr(r.noeuds) + ' nœuds ; écart avec un maillage deux fois plus grossier : ' + fr(r.ecartMaillage * 100, 2) + ' %)'),
    r.psi === undefined ? null : etapesPsi(s),
    r.Tmin === undefined ? null : html('p', {}, 'Face intérieure la plus froide : ' + fr(r.Tmin, 2) + ' °C ; f = (Tsi − Te) / (Ti − Te) = ' + fr(r.fRsi, 3)),
    r.Tmin === undefined || !(r.Ti > r.Te) ? null : html('p', {}, phraseHumidite(s)));
}
function imprimer(...c) { const z = $('#impression'); z.innerHTML = ''; z.append(...c); window.print(); }
function copieDessin() { const c = $('#dessin').cloneNode(true); c.removeAttribute('id'); return c; }
function editer() {
  if (!res.ok) { signaler(res.message, 'info'); return; }
  if (vue === 'psi' || vue === 'comparaison') { vue = 'coupe'; afficher(); }
  ouvrirBoite({ id: 'notice', titre: 'Notice de calcul', large: true, sansOK: true, corps: [contenuNotice()],
    boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => imprimer(copieDessin(), contenuNotice()) }, 'Imprimer la notice')] });
}
function annuler() { if (historique.peutAnnuler()) { historique.annuler(); message = null; point = null; actualiser(); garder(); } }
function retablir() { if (historique.peutRetablir()) { historique.retablir(); message = null; point = null; actualiser(); garder(); } }

/* ---------------- démarrage ---------------- */
[['nouvelle', 'Nouvelle étude', boiteNouvelle], ['exemples', 'Exemples', boiteExemples], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler], ['retablir', 'Rétablir', retablir], null, ['comparer', 'Garder comme référence A', comparerCoupe]]
  .forEach(b => $('#barre').append(b ? html('button', { type: 'button', id: 'b-' + b[0], onclick: b[2] }, b[1]) : html('span', { class: 'sep' })));
VUES.forEach(([v, t]) => $('#onglets').append(html('button', { type: 'button', role: 'tab', id: 'onglet-' + v, 'data-vue': v, onclick: () => { vue = v; message = null; point = null; afficher(); } }, t)));
$('#dessin').addEventListener('click', clicDessin);
$('#listes').addEventListener('click', menuBloc);
$('#listes').addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.matches('tr')) menuBloc(ev); });
$('#fichierMur').addEventListener('change', () => {
  const f = $('#fichierMur').files[0], b = $('#boite');
  if (f) f.text().then(t => {
    const m = parois(lireEtudeThermique(t), f.name.replace(/\.json$/, ''));
    if (!m.length) throw new Error('Cette étude n\'a pas de couche.');
    if (m.length === 1) reprendre(m[0], b); else b.querySelector('.corps').replaceChildren(listeMurs(m, () => b));
  }).catch(err => { b.close(); signaler(err.message, 'erreur'); });
});
// menu « Modules » : ouvre les autres pages ; au clavier, le premier article prend le focus
$('#menus').append(html('button', { type: 'button', 'data-menu': 'Modules', 'aria-haspopup': 'true', onclick: ev => {
  ev.stopPropagation();
  const r = ev.currentTarget.getBoundingClientRect();
  menu(articlesModules('pont').map(([t, f]) => [t, f]), r.left, r.bottom);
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
  if (f) f.text().then(t => remplacer(lireEtudePont(t))).catch(err => signaler(err.message, 'erreur'));
});
window.addEventListener('resize', () => { if (vue !== 'comparaison' && vue !== 'psi' && !(et.mode === 'liaison' && !et.liaison)) dessiner(); });
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
actualiser();
affichage.surChangement = () => afficher();
chargerReglages();
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('pont', { nouvelle: boiteNouvelle, exemples: boiteExemples });
