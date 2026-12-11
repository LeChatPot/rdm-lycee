/* =====================================================================
   Page Éléments finis – dessiner une pièce, poser liaisons et charges,
   lire la déformée, les cartes de contraintes et une coupe. Aussi :
   thermique (températures, flux) et plaque en flexion (flèche, moments).
   ===================================================================== */
import { articlesModules } from '../interface/modules.js';
import { brancherAccueil } from '../interface/accueil.js';
import { $, html, svg, texteSvg } from '../interface/base.js';
import { ouvrirBoite, champ, lire } from '../interface/boite.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from '../interface/affichage.js';
import { lireVoixHaute, arreterLecture, lectureEnCours } from '../interface/voix.js';
import { loupeOuverte, basculerLoupe, copierDessin, viserLoupe } from '../interface/loupe.js';
import { annoncerTexte, montrerBulle, cacherBulle, clavierMenu } from '../interface/aide_clavier.js';
import { cheminsBandes } from '../interface/bandes.js';
import { tableauAB } from '../interface/tableau_ab.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, frCourt, pourChamp, lireNombre } from '../modele/nombres.js';
import { comparerCriteres, texteEcart, bilanCriteres } from '../modele/criteres.js';
import { aretes, pointArete, enveloppe } from '../section/geometrie.js';
import { ouInserer, pointsDe } from '../section/etude.js';
import {
  plaqueVide, FORMES_EF, TYPES_EF, MATERIAUX_EF, materiauEf, BLOCAGES_EF, CHARGES_EF, FINESSES, EXEMPLES_EF, choisirFormeEf, tracerLibreEf, ajouterPointEf, modifierPointEf, supprimerPointEf, ajouterTrouEf, supprimerTrouEf,
  ajouterPointLibre, deplacerPointLibre, supprimerPointLibre, supports, supportEf, nomSupport, poserBlocage, poserCharge, supprimerCharge, definirEf, garderReferenceEf, resoudrePlaque, grandeursEf, valeursPiece, coupeEf, verifierPiece,
  decrirePlaque, lignesPlaque, phrasePlaque, mohrEf, texteMohr, ktEf, snomAuto, directionsEf, annoncerPlaque, texteCharge, chargesVues, texteBlocage, versFichierEf, depuisFichierEf,
  FAMILLES_EF, familleEf, revolutionEf, THERMO_EF, thermoEf, definirTransitoire, instantEf, definirModesEf, modeEf, ajouterZoneEf, modifierZoneEf, supprimerZoneEf, lirePointsZone, textePointsZone, formeTexteZone, directionMode
} from './etude.js';
import { formeZone, contourZone, aireZone } from './zones.js';

const CLE_EF = 'rdm-lycee-elements-finis', historique = creerHistorique(plaqueVide());
const VUES = [['modele', 'Modèle'], ['deformee', 'Déformée'], ['carte', 'Carte'], ['coupe', 'Coupe'], ['comparaison', 'Comparaison A / B']];
const ETAPES = [['forme', '1. Forme'], ['materiau', '2. Matériau'], ['liaisons', '3. Liaisons'], ['charges', '4. Charges'], ['maillage', '5. Maillage']];
/** Étapes selon la famille : en thermique, on impose des températures puis des échanges ; une plaque a des appuis. */
const etapes = () => ETAPES.map(([k, n]) => [k, ({ th: { liaisons: '3. Températures', charges: '4. Échanges' }, pla: { liaisons: '3. Appuis' } }[fam()] || {})[k] || n]);
const fam = () => familleEf(et.type);
const geo = { k: 1, ox: 0, oy: 0, W: 1, H: 1, pas: 10 };
let et = historique.courant(), res = null, vueE = 'modele', etape = 'forme', grandeur = 'vm', outil = null, message = null, choisi = null, glisse = null, auClavier = false, garde = true, attente = 0, calculEnCours = false, menuOuvert = null, origineMenu = null, traceEnCours = false, voirMaillage = false, coupe = null, sonde = null, zoom = { z: 1, x: 0, y: 0 }, voirDirections = false;
const valeurs = { v: 0, p: 10, Fx: 0, Fy: -1000, T: 100, Tb: 20, h: 25, Tf: 0, q: 100, P: 10, Fz: -1000, eps: 0.9, Tinf: 20, d: 0 };

function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function modifier(op) { const avant = et; historique.modifier(op); message = null; actualiser(); garder(); annoncerTexte(annoncerPlaque(avant, et)); }
function essayer(op, suite) { try { modifier(op); if (suite) suite(); return true; } catch (err) { signaler(err.message, 'erreur'); return false; } }
function garder() { if (!et.contours.length) return; try { stockage().setItem(CLE_EF, JSON.stringify({ date: Date.now(), etude: versFichierEf(et) })); garde = true; } catch (err) { garde = false; } }
function relire() { try { const o = JSON.parse(stockage().getItem(CLE_EF)); return o && { date: o.date, etude: depuisFichierEf(o.etude) }; } catch (err) { return null; } }
function signaler(texte, genre, pose) { message = texte ? { texte, genre: genre || 'erreur', pose } : null; afficherMessage(); }
function remplacer(e) { modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); }); outil = null; choisi = null; sonde = null; coupe = null; zoom.z = 1; vueE = 'modele'; etape = 'forme'; afficher(); }
const vide = () => !et.contours.length, bon = () => !!(res && res.R && res.R.ok);
/** Ce qui change le calcul (ni le titre, ni la comparaison). */
const cleC = e => JSON.stringify([e.type, e.epaisseur, e.materiau, e.contours, e.points, e.blocages, e.charges, e.poids, e.rotation, e.T0, e.dT, e.finesse, e.thermo, e.zones, e.Q, e.q, e.transitoire, e.modes]);

/* ---------------- calcul, juste après la saisie ---------------- */
function calculer() {
  clearTimeout(attente);
  if (res && res.cle === cleC(et)) { calculEnCours = false; return; }
  res = null; sonde = null; calculEnCours = !vide();
  if (!vide()) attente = setTimeout(lancerCalcul, 300);
}
function lancerCalcul() {
  clearTimeout(attente);
  if (res && res.cle === cleC(et)) return;
  let R;
  try { R = resoudrePlaque(et); } catch (err) { R = { ok: false, message: 'Le calcul a échoué : ' + err.message }; }
  res = { cle: cleC(et), R }; calculEnCours = false;
  afficherResultats(); afficherCentre();
}
function actualiser() { et = historique.courant(); calculer(); afficher(); }
function apercu(op) { try { const e = JSON.parse(JSON.stringify(historique.courant())); op(e); et = e; message = null; calculer(); afficherCentre(); afficherResultats(); return true; } catch (err) { return false; } }
function revenir() { if (JSON.stringify(et) !== JSON.stringify(historique.courant())) { et = historique.courant(); calculer(); afficherCentre(); afficherResultats(); } }

/* ---------------- liste ---------------- */
/** Champ numérique lié à l'étude : le dessin suit la frappe, Entrée ou quitter le champ enregistre. */
function saisie(cle, v, nom, op, pas) {
  let init = pourChamp(v), t = 0;
  const refuse = (i, m) => { revenir(); i.classList.add('fautif'); signaler(m, 'erreur'); };
  const valider = i => {
    clearTimeout(t);
    const n = lireNombre(i.value);
    if (n === null || !isFinite(n)) { refuse(i, 'Écris un nombre.'); return; }
    i.classList.remove('fautif');
    if (i.value === init) { revenir(); return; }
    const avant = historique.courant();
    try { historique.modifier(q => op(q, n)); } catch (err) { refuse(i, err.message); return; }
    init = i.value; message = null; et = historique.courant(); calculer(); afficherCentre(); afficherResultats(); garder(); annoncerTexte(annoncerPlaque(avant, et) || nom + ' : ' + i.value); if (avant.materiau.code !== et.materiau.code || avant.thermo.code !== et.thermo.code || vueE !== 'modele') afficher();
  };
  const suivre = i => { clearTimeout(t); t = setTimeout(() => { const n = lireNombre(i.value); if (n !== null && isFinite(n) && i.isConnected) apercu(q => op(q, n)); }, 150); };
  return html('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: init, 'aria-label': nom, 'data-cle': cle, oninput: ev => suivre(ev.currentTarget), onchange: ev => valider(ev.currentTarget), onfocus: ev => ev.currentTarget.select(),
    onkeydown: ev => {
      const i = ev.currentTarget, d = { ArrowUp: pas, ArrowDown: -pas }[ev.key], n = lireNombre(i.value);
      if (ev.key === 'Enter') { valider(i); i.select(); } else if (ev.key === 'Escape') { clearTimeout(t); i.value = init; i.classList.remove('fautif'); message = null; revenir(); afficherMessage(); i.select(); ev.stopPropagation(); } else if (d && n !== null && isFinite(n)) { ev.preventDefault(); i.value = pourChamp(+(n + d).toPrecision(9)); suivre(i); }
    } });
}
/** Champ d'un outil : la valeur qui sera posée au prochain clic. */
function saisieOutil(k, nom, unite) { return html('label', { class: 'ligneChamp' }, html('span', {}, nom), html('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: pourChamp(valeurs[k]), 'data-cle': 'outil-' + k, 'data-outilchamp': k, onfocus: ev => ev.currentTarget.select(), oninput: ev => { const n = lireNombre(ev.currentTarget.value); ev.currentTarget.classList.toggle('fautif', n === null); if (n !== null) { valeurs[k] = n; afficherOutil(); } } }), html('span', { class: 'unite' }, unite)); }
const ligne = (nom, champ2, unite) => html('label', { class: 'ligneChamp' }, html('span', {}, nom), champ2, html('span', { class: 'unite' }, unite || ''));
const boutonOutil = (o, nom) => html('button', { type: 'button', 'data-outil': o.t + (o.d ? '-' + o.d : ''), class: 'outilEf' + (outil && outil.t === o.t && outil.d === o.d ? ' actif' : ''), 'aria-pressed': !!(outil && outil.t === o.t && outil.d === o.d), onclick: () => prendre(o) }, nom);
const retirer = (nom, f) => html('button', { type: 'button', class: 'retirer', title: 'Supprimer : ' + nom, 'aria-label': 'Supprimer : ' + nom, onclick: f }, '×');
function afficherListe() {
  const z = $('#listes');
  z.innerHTML = '';
  if (vide()) { z.append(html('p', { class: 'aide' }, 'Choisis une forme ou un exemple, ou trace ta pièce point par point.')); return; }
  if (vueE === 'carte' || vueE === 'coupe') { listeCarte(z); return; }
  if (vueE === 'deformee' && bon() && res.R.modal) blocMode(z);
  z.append(html('div', { class: 'etapes', role: 'group', 'aria-label': 'Étapes' }, etapes().map(([k, n]) => html('button', { type: 'button', 'data-etape': k, class: k === etape ? 'actif' : '', 'aria-pressed': k === etape, onclick: () => { etape = k; outil = null; if (vueE !== 'modele') vueE = 'modele'; afficher(); } }, n))));
  ({ forme: listeForme, materiau: listeMateriau, liaisons: listeLiaisons, charges: listeCharges, maillage: listeMaillage })[etape](z);
}
function listeForme(z) {
  const f = et.forme && FORMES_EF[et.forme.cle];
  if (f) z.append(html('h2', {}, f.nom), ...f.params.map(([k, lib]) => ligne(lib, saisie('p-' + k, et.forme.params[k], lib + ' en millimètres', (q, v) => choisirFormeEf(q, q.forme.cle, Object.assign({}, q.forme.params, { [k]: v })), 5), 'mm')), html('button', { type: 'button', id: 'b-points', onclick: () => essayer(q => { q.forme = null; }) }, 'Modifier les points'));
  else et.contours.forEach((c, k) => {
    const n = et.contours.slice(0, k + 1).filter(q => q.trou).length, nom = c.trou ? 'Trou ' + n : 'Contour';
    z.append(html('table', { class: 'points' }, html('caption', {}, nom + (c.type === 'cercle' ? ' (cercle)' : ''), c.trou ? html('button', { type: 'button', class: 'retirer', title: 'Supprimer ce trou', onclick: () => essayer(q => supprimerTrouEf(q, k)) }, 'Supprimer') : ''),
      html('thead', {}, html('tr', {}, (c.type === 'cercle' ? ['x', 'y', 'rayon'] : ['', 'x', 'y', 'rayon', '']).map(t => html('th', { scope: 'col' }, t)))),
      html('tbody', {}, c.type === 'cercle' ? html('tr', {}, ['x', 'y', 'r'].map(q => html('td', {}, saisie([k, 0, q].join('-'), c[q], nom + ' ' + q, (e, v) => modifierPointEf(e, k, 0, { [q]: v }), 1))))
        : c.pts.map((p, i) => html('tr', {}, html('th', { scope: 'row' }, String(i + 1)), ['x', 'y', 'r'].map(q => html('td', {}, saisie([k, i, q].join('-'), p[q], nom + ', point ' + (i + 1) + ', ' + (q === 'r' ? 'rayon' : q), (e, v) => modifierPointEf(e, k, i, { [q]: v }), 1))), html('td', {}, retirer('point ' + (i + 1), () => essayer(e => supprimerPointEf(e, k, i)))))))));
  });
  z.append(html('div', { class: 'ligneBoutons' }, boutonOutil({ t: 'point' }, 'Point sur un côté'), boutonOutil({ t: 'libre' }, 'Point intérieur'), html('button', { type: 'button', id: 'b-trou-rond', onclick: () => essayer(q => ajouterTrouEf(q, 'cercle')) }, 'Trou rond'), html('button', { type: 'button', id: 'b-trou-rect', onclick: () => essayer(q => ajouterTrouEf(q, 'rect')) }, 'Trou rectangulaire')));
  if (et.points.length) z.append(html('table', { class: 'points' }, html('caption', {}, 'Points intérieurs'), html('tbody', {}, et.points.map((p, i) => html('tr', {}, html('th', { scope: 'row' }, nomSupport(et, 'i-' + p.id).slice(-1)), ['x', 'y'].map(q => html('td', {}, saisie('i-' + p.id + '-' + q, p[q], 'Point intérieur ' + (i + 1) + ' ' + q, (e, v) => deplacerPointLibre(e, p.id, { [q]: v }), 1))), html('td', {}, retirer('point intérieur', () => essayer(e => supprimerPointLibre(e, p.id)))))))));
  z.append(html('p', { class: 'aide' }, 'Dimensions en mm. Un point sur un côté ou à l\'intérieur sert à poser une force ou un appui.'));
}
function listeMateriau(z) {
  const m = et.materiau, c = (k, nom, unite, pas) => ligne(nom, saisie('m-' + k, m[k], nom, (q, v) => definirEf(q, k, v), pas), unite);
  z.append(html('h2', {}, 'Type de problème'));
  FAMILLES_EF.forEach(([f, nf]) => z.append(html('h3', { class: 'famille' }, nf), html('div', { class: 'choixCarte' }, Object.keys(TYPES_EF).filter(k => TYPES_EF[k].famille === f).map(k => html('button', { type: 'button', 'data-type': k, class: k === et.type ? 'actif' : '', 'aria-pressed': k === et.type, onclick: () => essayer(q => definirEf(q, 'type', k)) }, TYPES_EF[k].nom)))));
  z.append(html('p', { class: 'aide' }, TYPES_EF[et.type].aide));
  if (et.type === 'CP' || et.type === 'TH' || et.type === 'PLA') z.append(ligne('Épaisseur', saisie('epaisseur', et.epaisseur, 'Épaisseur en millimètres', (q, v) => definirEf(q, 'epaisseur', v), 1), 'mm'));
  if (fam() === 'th') { listeThermo(z); return; }
  z.append(html('h2', {}, et.zones.length && fam() === 'ela' ? 'Matériau de la pièce' : 'Matériau'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Bibliothèque'), html('select', { id: 'materiau', 'aria-label': 'Matériau', onchange: ev => { const v = ev.currentTarget.value; if (v) essayer(q => { q.materiau = materiauEf(v); }); } }, [html('option', { value: '', selected: !m.code }, m.code ? 'Choisir…' : m.nom)].concat(MATERIAUX_EF.map(k => html('option', { value: k, selected: m.code === k }, materiauEf(k).nom))))),
    c('E', 'Module de Young E', 'MPa', 1000), c('nu', 'Coefficient de Poisson ν', '', 0.01), c('rho', 'Masse volumique ρ', 'kg/m³', 50), fam() === 'pla' ? '' : c('alpha', 'Dilatation α', '10⁻⁶/°C', 1), c('sigmaE', 'Limite élastique', 'MPa', 5), html('p', { class: 'aide' }, (m.source ? 'Source : ' + m.source + '. ' : 'Valeurs données par toi. ') + 'Matériau isotrope : le bois n\'est pas proposé.'));
  if (fam() === 'ela') listeZones(z);
}
/** Matériau de la thermique : bibliothèque des Règles Th-Bat ou valeurs tapées. */
function listeThermo(z) {
  const m = et.thermo, c = (k, nom, unite, pas, v) => ligne(nom, saisie('t-' + k, v, nom, (q, x) => definirEf(q, k, x), pas), unite);
  z.append(html('h2', {}, et.zones.length ? 'Matériau de la pièce' : 'Matériau'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Bibliothèque'), html('select', { id: 'thermo', 'aria-label': 'Matériau', onchange: ev => { const v = ev.currentTarget.value; if (v) essayer(q => { q.thermo = thermoEf(v); }); } }, [html('option', { value: '', selected: !m.code }, m.code ? 'Choisir…' : m.nom)].concat(THERMO_EF.map(k => html('option', { value: k, selected: m.code === k }, k))))),
    c('lambda', 'Conductivité λ', 'W/(m·K)', 0.01, m.lambda), c('rhoTh', 'Masse volumique ρ', 'kg/m³', 50, m.rho), c('cp', 'Capacité thermique Cp', 'J/(kg·K)', 50, m.cp),
    html('p', { class: 'aide' }, (m.source ? 'Source : ' + m.source + '. ' : 'Valeurs données par toi. ') + 'ρ et Cp ne servent qu\'en régime transitoire.'));
  listeZones(z);
}
/** Zones d'un autre matériau (couches d'un mur, gaine, insert) : une forme et son matériau chacune. */
const NOMS_FORME_ZONE = { rect: 'Rectangle', disque: 'Disque', poly: 'Polygone' };
function listeZones(z) {
  z.append(html('h2', {}, 'Autres matériaux'));
  et.zones.forEach((q, k) => {
    const th = fam() === 'th', nom = 'Zone ' + (k + 1), m = th ? q.thermo : q.materiau, f = formeZone(q), c = (cle, lib, unite, pas, v, o) => ligne(lib, saisie('z' + q.id + '-' + cle, v, nom + ', ' + lib, (e, x) => modifierZoneEf(e, q.id, { [o]: x }), pas), unite);
    const geo = f === 'disque' ? [c('cx', 'Centre, x', 'mm', 1, q.cx, 'cx'), c('cy', 'Centre, y', 'mm', 1, q.cy, 'cy'), c('r', 'Rayon', 'mm', 1, q.r, 'r')]
      : f === 'poly' ? [html('p', { class: 'aide' }, formeTexteZone(q) + '.'), html('button', { type: 'button', 'data-cle': 'z' + q.id + '-pts', onclick: () => boiteZone('poly', q) }, 'Modifier les points de la zone ' + (k + 1))]
        : [c('x', 'Coin en bas à gauche, x', 'mm', 1, q.x, 'x'), c('y', 'Coin en bas à gauche, y', 'mm', 1, q.y, 'y'), c('b', 'Largeur', 'mm', 1, q.b, 'b'), c('h', 'Hauteur', 'mm', 1, q.h, 'h')];
    z.append(html('fieldset', { class: 'zoneEf', 'data-zone': q.id }, html('legend', {}, html('span', { class: 'puceZone zm' + (k % 4), 'aria-hidden': 'true' }), nom + ' (' + NOMS_FORME_ZONE[f].toLowerCase() + ') '),
      html('label', { class: 'ligneChamp' }, html('span', {}, 'Bibliothèque'), html('select', { 'aria-label': nom + ', matériau', 'data-cle': 'z' + q.id + '-mat', onchange: ev => { const v = ev.currentTarget.value; if (v) essayer(e => modifierZoneEf(e, q.id, { materiau: v })); } }, [html('option', { value: '', selected: !m.code }, m.code ? 'Choisir…' : m.nom)].concat((th ? THERMO_EF : MATERIAUX_EF).map(n => html('option', { value: n, selected: m.code === n }, th ? n : materiauEf(n).nom))))),
      ...(th ? [c('lambda', 'Conductivité λ', 'W/(m·K)', 0.01, m.lambda, 'lambda'), c('rho', 'Masse volumique ρ', 'kg/m³', 50, m.rho, 'rho'), c('cp', 'Capacité thermique Cp', 'J/(kg·K)', 50, m.cp, 'cp')]
        : [c('E', 'Module de Young E', 'MPa', 1000, m.E, 'E'), c('nu', 'Coefficient de Poisson ν', '', 0.01, m.nu, 'nu'), c('rho', 'Masse volumique ρ', 'kg/m³', 50, m.rho, 'rho'), c('alpha', 'Dilatation α', '10⁻⁶/°C', 1, m.alpha, 'alpha'), c('sigmaE', 'Limite élastique', 'MPa', 5, m.sigmaE, 'sigmaE')]),
      ...geo,
      html('button', { type: 'button', class: 'retirerZone', onclick: () => essayer(e => supprimerZoneEf(e, q.id)) }, 'Supprimer la zone ' + (k + 1))));
  });
  z.append(html('p', { class: 'ligneChamp' }, html('span', {}, 'Ajouter une zone :')),
    html('div', { class: 'choixCarte', role: 'group', 'aria-label': 'Ajouter une zone d\'un autre matériau' }, ['rect', 'disque', 'poly'].map(f => html('button', { type: 'button', id: 'b-zone' + (f === 'rect' ? '' : '-' + f), onclick: () => boiteZone(f) }, NOMS_FORME_ZONE[f]))),
    html('p', { class: 'aide' }, (fam() === 'th' ? 'Une zone est une partie de la pièce faite d\'un autre matériau : couche d\'isolant, gaine autour d\'un tuyau, insert.' : 'Une zone est une partie de la pièce faite d\'un autre matériau : insert d\'acier dans de l\'aluminium, couche collée. Les deux matériaux sont parfaitement collés ; chacun est comparé à sa propre limite.') + ' Rectangle, disque, ou polygone donné point par point. Son bord devient une ligne du maillage. Une zone posée dans une autre la remplace.'));
}
/** Boîte : nouvelle zone (ou points d'une zone polygonale). Valeurs proposées au milieu de la pièce. */
function boiteZone(f, existante) {
  const c = cadreEf(), w = c.x1 - c.x0, hh = c.y1 - c.y0, r = v => +(+v).toPrecision(4), th = fam() === 'th', liste = th ? THERMO_EF : MATERIAUX_EF, defaut = th ? (THERMO_EF.find(n => /^Laine de verre/.test(n)) || THERMO_EF[0]) : (MATERIAUX_EF.find(n => n !== et.materiau.code) || MATERIAUX_EF[0]);
  const xm = (c.x0 + c.x1) / 2, ym = (c.y0 + c.y1) / 2, choixMat = existante ? [] : [html('label', { class: 'champ' }, html('span', {}, 'Matériau'), html('select', { name: 'materiau', autofocus: true }, liste.map(n => html('option', { value: n, selected: n === defaut }, th ? n : materiauEf(n).nom))))];
  const pts0 = existante ? existante.pts : [[xm - w / 6, ym - hh / 6], [xm + w / 6, ym - hh / 6], [xm, ym + hh / 6]].map(([x, y]) => ({ x: r(x), y: r(y) }));
  const corps = {
    rect: [html('p', { class: 'aide' }, 'Rectangle de la pièce fait d\'un autre matériau. Donne son coin en bas à gauche, sa largeur et sa hauteur.'), ...choixMat,
      champ('x', 'Coin, x', r(c.x0 + w / 3), 'mm', { inputmode: 'decimal' }), champ('y', 'Coin, y', r(c.y0), 'mm', { inputmode: 'decimal' }),
      champ('b', 'Largeur', r(w / 3), 'mm', { inputmode: 'decimal' }), champ('h', 'Hauteur', r(hh), 'mm', { inputmode: 'decimal' })],
    disque: [html('p', { class: 'aide' }, 'Disque de la pièce fait d\'un autre matériau (cœur d\'un câble, tige). Donne son centre et son rayon.'), ...choixMat,
      champ('cx', 'Centre, x', r(xm), 'mm', { inputmode: 'decimal' }), champ('cy', 'Centre, y', r(ym), 'mm', { inputmode: 'decimal' }), champ('r', 'Rayon', r(Math.min(w, hh) / 6), 'mm', { inputmode: 'decimal' })],
    poly: [html('p', { class: 'aide' }, 'Polygone de la pièce fait d\'un autre matériau. Écris un point par ligne, dans l\'ordre du tour : « x ; y » en mm. Pour arrondir un sommet, ajoute son rayon : « x ; y ; arrondi ».'), ...choixMat,
      html('label', { class: 'champ champTexte' }, html('span', {}, 'Points'), html('textarea', { name: 'pts', rows: 7, spellcheck: 'false', autofocus: !!existante, 'aria-describedby': 'aidePts' }, textePointsZone(pts0))),
      html('p', { class: 'aide', id: 'aidePts' }, 'Au moins trois points. Le tracé ne doit pas se recouper.')]
  }[f];
  ouvrirBoite({ id: 'zone', titre: existante ? 'Points de la zone ' + (et.zones.indexOf(existante) + 1) : 'Zone d\'un autre matériau : ' + NOMS_FORME_ZONE[f].toLowerCase(), corps,
    valider: bo => {
      const lirePts = () => { const t = bo.querySelector('[name=pts]'); try { return lirePointsZone(t.value); } catch (err) { err.champ = t; throw err; } };
      const z = f === 'disque' ? { forme: 'disque', cx: lire(bo, 'cx', 'Centre, x'), cy: lire(bo, 'cy', 'Centre, y'), r: lire(bo, 'r', 'Rayon') }
        : f === 'poly' ? { forme: 'poly', pts: lirePts() }
          : { x: lire(bo, 'x', 'Coin, x'), y: lire(bo, 'y', 'Coin, y'), b: lire(bo, 'b', 'Largeur'), h: lire(bo, 'h', 'Hauteur') };
      const essai = JSON.parse(JSON.stringify(et));
      if (existante) { modifierZoneEf(essai, existante.id, { pts: z.pts }); modifier(e => modifierZoneEf(e, existante.id, { pts: z.pts })); afficher(); return; }
      const mat = bo.querySelector('[name=materiau]').value;
      ajouterZoneEf(essai, z, mat);
      modifier(e => ajouterZoneEf(e, z, mat)); afficher();
    } });
}
const AIDE_LIAISONS = { ela: 'Choisis la liaison, puis clique sur un côté ou un point. Symétrie : glissière sur le côté du plan de symétrie.', th: 'Tape la température, puis clique sur un côté ou un point. Un côté sans rien est isolé : la chaleur ne le traverse pas.', pla: 'La plaque est vue de dessus. Choisis l\'appui, puis clique sur un côté ou un point. Symétrie : sur le côté coupé d\'une demi-plaque ou d\'un quart de plaque.' };
function listeLiaisons(z) {
  const f = fam(), titre = { ela: ['Poser une liaison', 'Liaisons posées'], th: ['Imposer une température', 'Températures imposées'], pla: ['Poser un appui', 'Appuis posés'] }[f];
  z.append(html('h2', {}, titre[0]), html('div', { class: 'choixCarte' }, Object.keys(BLOCAGES_EF).filter(d => BLOCAGES_EF[d][2] === f).map(d => boutonOutil({ t: 'blocage', d }, BLOCAGES_EF[d][0]))), f === 'ela' ? saisieOutil('v', 'Déplacement imposé (0 : bloqué)', 'mm') : (f === 'th' ? saisieOutil('Tb', 'Température', '°C') : ''), html('p', { class: 'aide' }, AIDE_LIAISONS[f]));
  if (et.blocages.length) z.append(html('h2', {}, titre[1]), html('ul', { class: 'poses' }, et.blocages.map(b => html('li', {}, html('span', {}, texteBlocage(et, b)), retirer(texteBlocage(et, b), () => essayer(q => supprimerCharge(q, b.id)))))));
}
function listeCharges(z) {
  const o = outil && outil.t === 'charge' ? CHARGES_EF[outil.d] : null;
  z.append(html('h2', {}, fam() === 'th' ? 'Poser un échange de chaleur' : 'Poser une charge'), html('div', { class: 'choixCarte' }, Object.keys(CHARGES_EF).filter(k => CHARGES_EF[k].famille === fam()).map(k => boutonOutil({ t: 'charge', d: k }, CHARGES_EF[k].nom))));
  if (o) z.append(...o.champs.filter(c => et.type !== 'AXI' || c[0] !== 'Fx').map(c => saisieOutil(c[0], c[1], c[2])), html('p', { class: 'aide' }, o.aide));
  if (fam() === 'th') { listeEchanges(z); return; }
  if (blocCalcul(z)) return;
  if (fam() === 'pla') {
    z.append(ligne('Charge sur toute la plaque', saisie('q', et.q, 'Charge sur toute la plaque en kilonewtons par mètre carré, négative vers le bas', (q, v) => definirEf(q, 'q', v), 0.5), 'kN/m²'), html('p', { class: 'aide' }, 'Négative : vers le bas. 1 kN/m² = 100 kg par mètre carré.'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Poids propre (g = 10 m/s²)'), html('input', { type: 'checkbox', id: 'poids', checked: et.poids, onchange: ev => { const v = ev.currentTarget.checked; essayer(q => { q.poids = v; }); } })));
    posees(z); return;
  }
  z.append(html('label', { class: 'ligneChamp' }, html('span', {}, 'Poids propre (g = 10 m/s²)'), html('input', { type: 'checkbox', id: 'poids', checked: et.poids, onchange: ev => { const v = ev.currentTarget.checked; essayer(q => { q.poids = v; }); } })));
  if (et.type === 'AXI') z.append(ligne('Vitesse de rotation', saisie('rotation', et.rotation, 'Vitesse de rotation en tours par minute', (q, v) => definirEf(q, 'rotation', v), 100), 'tr/min'));
  z.append(ligne('Échauffement uniforme', saisie('dT', et.dT, 'Échauffement uniforme en degrés', (q, v) => definirEf(q, 'dT', v), 5), '°C'));
  if (et.charges.some(c => c.type === 'temperature')) z.append(ligne('Température sans contrainte', saisie('T0', et.T0, 'Température de référence', (q, v) => definirEf(q, 'T0', v), 5), '°C'));
  posees(z);
}
/** Calcul sous les charges ou modes propres (élasticité et plaques). Retourne vrai en modes propres : les charges ne comptent pas. */
function blocCalcul(z) {
  const mo = et.modes, pla = fam() === 'pla';
  z.append(html('h2', {}, 'Calcul'), html('div', { class: 'choixCarte' }, [['flexion', pla ? 'Flexion sous les charges' : 'Déformation sous les charges'], ['modes', 'Modes propres (vibrations)']].map(([k, n]) => html('button', { type: 'button', 'data-calcul': k, class: (k === 'modes') === !!mo ? 'actif' : '', 'aria-pressed': (k === 'modes') === !!mo, onclick: () => essayer(q => definirModesEf(q, k === 'modes' ? {} : null)) }, n))));
  if (!mo) return false;
  z.append(ligne('Nombre de modes', saisie('nbModes', mo.nb, 'Nombre de modes propres à calculer, de 1 à 20', (q, v) => definirModesEf(q, { nb: v }), 1), ''), html('p', { class: 'aide' }, pla
    ? 'La plaque vibre seule, sans charge : le calcul donne ses fréquences propres et la forme de chaque mode. Seuls comptent les appuis, l\'épaisseur, E, ν et la masse volumique ρ. Sans appui, les 3 premiers modes sont des mouvements d\'ensemble (fréquence nulle).'
    : 'La pièce vibre seule dans son plan, sans charge : le calcul donne ses fréquences propres et la forme de chaque mode. Seuls comptent les liaisons, E, ν et la masse volumique ρ. Sans liaison, les premiers modes sont des mouvements d\'ensemble (fréquence nulle).' + (et.type === 'AXI' ? ' En révolution, seuls les modes qui gardent la symétrie de révolution sont calculés.' : '')));
  return true;
}
function posees(z) {
  if (et.charges.length) z.append(html('h2', {}, fam() === 'th' ? 'Échanges posés' : 'Charges posées'), html('ul', { class: 'poses' }, chargesVues(et).map(c => html('li', {}, html('div', {}, html('span', {}, c.type === 'cavite' ? texteCharge(et, c).split(',')[0] : CHARGES_EF[c.type].nom + ', ' + nomSupport(et, c.sur)), CHARGES_EF[c.type].champs.filter(q => et.type !== 'AXI' || q[0] !== 'Fx').map(q => ligne(q[0], saisie('c' + c.id + '-' + q[0], c[q[0]], q[1] + ', ' + nomSupport(et, c.sur), (e, v) => poserCharge(e, c.type, c.sur, Object.assign({}, c, { [q[0]]: v })), 10), q[2]))), retirer(texteCharge(et, c), () => essayer(q => supprimerCharge(q, c.id)))))));
}
/** Thermique : source dans la matière, régime permanent ou transitoire. */
function listeEchanges(z) {
  const tr = et.transitoire;
  z.append(ligne('Source dans la matière', saisie('Q', et.Q, 'Source de chaleur dans la matière en watts par mètre cube', (q, v) => definirEf(q, 'Q', v), 1000), 'W/m³'),
    html('h2', {}, 'Régime'), html('div', { class: 'choixCarte' }, [['permanent', 'Permanent'], ['transitoire', 'Transitoire (au cours du temps)']].map(([k, n]) => html('button', { type: 'button', 'data-regime': k, class: (k === 'transitoire') === !!tr ? 'actif' : '', 'aria-pressed': (k === 'transitoire') === !!tr, onclick: () => essayer(q => definirTransitoire(q, k === 'transitoire' ? {} : null)) }, n))));
  if (tr) z.append(ligne('Durée', saisie('duree', tr.duree, 'Durée en secondes', (q, v) => definirTransitoire(q, { duree: v }), 10), 's'), ligne('Nombre de pas de temps', saisie('pas', tr.pas, 'Nombre de pas de temps', (q, v) => definirTransitoire(q, { pas: v }), 10), ''), ligne('Température au départ', saisie('Ti', tr.Ti, 'Température de toute la pièce au départ', (q, v) => definirTransitoire(q, { Ti: v }), 5), '°C'), html('p', { class: 'aide' }, 'Au départ, toute la pièce est à la même température. Les températures imposées et les échanges s\'appliquent d\'un coup.'));
  else z.append(html('p', { class: 'aide' }, 'Permanent : les températures ne bougent plus (après un long moment).'));
  posees(z);
}
function listeMaillage(z) {
  z.append(html('h2', {}, 'Maillage'), html('div', { class: 'choixCarte' }, Object.keys(FINESSES).map(k => html('button', { type: 'button', 'data-finesse': k, class: k === et.finesse ? 'actif' : '', 'aria-pressed': k === et.finesse, onclick: () => essayer(q => { q.finesse = k; }) }, FINESSES[k][0]))), html('label', { class: 'ligneChamp' }, html('span', {}, 'Voir le maillage'), html('input', { type: 'checkbox', id: 'voirMaillage', checked: voirMaillage, onchange: ev => { voirMaillage = ev.currentTarget.checked; afficherCentre(); } })),
    html('p', { class: 'aide' }, { ela: 'Triangles à 6 nœuds. Le logiciel resserre le maillage tout seul là où la contrainte varie vite, puis recalcule. La précision estimée est dans les résultats.', th: 'Triangles à 6 nœuds, plus fins près des sources ponctuelles et des angles rentrants. Fine : pour vérifier qu\'un résultat ne bouge plus.', pla: 'Chaque triangle à 6 nœuds est coupé en 4 triangles de plaque (DKT, Kirchhoff), plus fins sous les forces ponctuelles.' }[fam()]));
  if (bon()) z.append(html('p', {}, fr(res.R.m.tri.length) + ' triangles, ' + fr(res.R.m.noeuds.length) + ' nœuds.' + (fam() === 'ela' && !res.R.modal ? ' Précision estimée : ' + (res.R.nulle ? 'sans objet' : res.R.precision === null ? 'non calculée (plusieurs matériaux)' : frCourt(100 * res.R.precision, 2) + ' %') + '.' : '')));
}
/** Concentration de contraintes : contrainte nominale (proposée ou tapée) et Kt. */
function champSnom(v) { const i = saisie('snom', v || 0, 'Contrainte nominale en mégapascals', (q, w) => definirEf(q, 'snom', w), 1); if (!v) i.value = ''; return i; }
function blocKt() {
  const k = ktEf(et, res.R), auto = snomAuto(et), d = html('div', { id: 'blocKt' }, html('h2', {}, 'Concentration de contraintes'), ligne('Contrainte nominale σnom', champSnom(et.snom || auto), 'MPa'));
  if (!k) return d;
  d.append(html('p', { id: 'kt' }, k.kt ? html('strong', {}, 'Kt = ' + frCourt(k.kt, 3)) : 'Tape la contrainte nominale pour avoir Kt.', k.kt ? ' = ' + frCourt(Math.abs(k.smax), 4) + ' / ' + frCourt(k.snom, 4) + ' MPa' : ''), html('p', { class: 'aide' }, 'Kt = plus grande contrainte principale / contrainte nominale, celle qu\'il y aurait sans le trou ou l\'entaille.' + (k.auto && auto ? ' Proposée : ' + (et.charges.some(c => c.type === 'pression') ? 'la pression posée.' : 'la force répartie divisée par la section du côté.') : '')));
  if (et.snom) d.append(html('button', { type: 'button', id: 'snomAuto', onclick: () => essayer(q => { q.snom = null; }) }, 'Reprendre la valeur proposée'));
  return d;
}
function texteMode() { const q = res.R.modesP[res.R.mode], d = directionMode(et, q); return 'Mode ' + (res.R.mode + 1) + ' : ' + (q.rigide ? '0 Hz, corps rigide' : frCourt(q.f, 4) + ' Hz') + (d ? ', ' + d : ''); }
/** Modes propres : choix du mode affiché (carte, coupe, déformée). */
function blocMode(z) {
  z.append(html('h2', {}, 'Mode'), html('label', { class: 'ligneChamp' }, html('span', { id: 'texteMode' }, texteMode()), html('input', { type: 'range', id: 'mode', min: 0, max: res.R.modesP.length - 1, step: 1, value: res.R.mode, 'aria-label': 'Numéro du mode', 'aria-valuetext': texteMode(), oninput: ev => { modeEf(res.R, +ev.currentTarget.value); $('#texteMode').textContent = texteMode(); ev.currentTarget.setAttribute('aria-valuetext', texteMode()); afficherCentre(); afficherResultats(); } })), html('p', { class: 'aide' }, (res.R.famille === 'pla' ? 'Couleurs : flèche relative du mode (la plus grande vaut 1, le signe change d\'une bosse à l\'autre).' : 'Couleurs : déplacement relatif du mode (le plus grand vaut 1). La vue Déformée montre la forme du mode.') + ' Une vibration n\'a pas d\'amplitude fixée : seule la forme compte.'));
}
function listeCarte(z) {
  if (!bon()) return;
  const g = grandeursEf(et, res.R.T);
  if (!g[grandeur]) grandeur = Object.keys(g)[0];
  z.append(html('h2', {}, 'Afficher'), html('div', { class: 'choixCarte' }, Object.keys(g).map(k => html('button', { type: 'button', 'data-grandeur': k, class: k === grandeur ? 'actif' : '', 'aria-pressed': k === grandeur, onclick: () => { grandeur = k; afficher(); } }, g[k][0]))));
  if (res.R.modal) blocMode(z);
  if (res.R.famille === 'th' && et.transitoire) z.append(html('h2', {}, 'Instant'), html('label', { class: 'ligneChamp' }, html('span', { id: 'texteInstant' }, 't = ' + fr(+res.R.temps.toPrecision(6)) + ' s'), html('input', { type: 'range', id: 'instant', min: 0, max: res.R.instants.length - 1, step: 1, value: res.R.instant, 'aria-label': 'Instant, en pas de temps', 'aria-valuetext': fr(+res.R.temps.toPrecision(6)) + ' secondes', oninput: ev => { instantEf(res.R, +ev.currentTarget.value); const t = fr(+res.R.temps.toPrecision(6)); $('#texteInstant').textContent = 't = ' + t + ' s'; ev.currentTarget.setAttribute('aria-valuetext', t + ' secondes'); afficherCentre(); afficherResultats(); } })));
  if (vueE === 'carte' && res.R.famille) { z.append(html('label', { class: 'ligneChamp' }, html('span', {}, 'Voir le maillage'), html('input', { type: 'checkbox', id: 'voirMaillage', checked: voirMaillage, onchange: ev => { voirMaillage = ev.currentTarget.checked; afficherCentre(); } })), res.R.famille === 'th' ? html('label', { class: 'ligneChamp' }, html('span', {}, 'Sens de la chaleur'), html('input', { type: 'checkbox', id: 'voirDirections', checked: voirDirections, onchange: ev => { voirDirections = ev.currentTarget.checked; afficherCentre(); } })) : '', html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'voirMax', onclick: voirMaximum }, 'Voir le maximum de près')), html('p', { class: 'aide' }, 'Clique dans la pièce : les valeurs du point s\'affichent en bas.')); return; }
  if (vueE === 'carte') { z.append(html('label', { class: 'ligneChamp' }, html('span', {}, 'Voir le maillage'), html('input', { type: 'checkbox', id: 'voirMaillage', checked: voirMaillage, onchange: ev => { voirMaillage = ev.currentTarget.checked; afficherCentre(); } })), html('label', { class: 'ligneChamp' }, html('span', {}, 'Directions principales'), html('input', { type: 'checkbox', id: 'voirDirections', checked: voirDirections, onchange: ev => { voirDirections = ev.currentTarget.checked; afficherCentre(); } })), html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'voirMax', onclick: voirMaximum }, 'Voir le maximum de près')), blocKt(), html('p', { class: 'aide' }, 'Clique dans la pièce : les valeurs du point s\'affichent en bas.')); return; }
  const b = enveloppe(et), champC = (k, q) => ligne(k === 'a' ? 'Départ ' + q : 'Arrivée ' + q, html('input', { type: 'text', inputmode: 'decimal', value: pourChamp(+coupe[k][q].toPrecision(6)), 'data-cle': 'coupe-' + k + q, 'aria-label': (k === 'a' ? 'Départ ' : 'Arrivée ') + q + ' en millimètres', onfocus: ev => ev.currentTarget.select(), onchange: ev => { const n = lireNombre(ev.currentTarget.value); if (n === null) { signaler('Écris un nombre.'); return; } coupe[k][q] = n; message = null; afficherCentre(); } }), 'mm');
  z.append(html('h2', {}, 'Ligne de coupe'), champC('a', 'x'), champC('a', 'y'), champC('b', 'x'), champC('b', 'y'), html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'coupeV', onclick: () => { const x = (b.x0 + b.x1) / 2; coupe = { a: { x, y: b.y0 }, b: { x, y: b.y1 } }; afficher(); } }, 'Verticale au milieu'), html('button', { type: 'button', id: 'coupeH', onclick: () => { const y = (b.y0 + b.y1) / 2; coupe = { a: { x: b.x0, y }, b: { x: b.x1, y } }; afficher(); } }, 'Horizontale au milieu')), html('p', { class: 'aide' }, 'Les deux bouts de la ligne se déplacent aussi à la souris.'));
}

/* ---------------- barres et menus ---------------- */
const BARRE = [
  ['nouvelle', 'Nouvelle étude', boiteNouvelle], ['ouvrir', 'Ouvrir', ouvrir], ['exemples', 'Exemples', boiteExemples], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler, 'Ctrl+Z'], ['retablir', 'Rétablir', retablir, 'Ctrl+Y'], null,
  ['zoomplus', 'Zoom +', () => zoomer(1.6), 'Touche +, ou molette'], ['zoommoins', 'Zoom −', () => zoomer(1 / 1.6), 'Touche −, ou molette'], ['tout', 'Tout voir', toutVoir, 'Touche 0'], null,
  ['comparer', 'Garder A', comparerAB, 'Garder cette pièce comme pièce A'], ['lire', 'Lire', lireTout, 'Lire à voix haute (touche V)'], ['loupe', 'Loupe', loupe, 'Loupe (touche L)']
];
const MENUS = [
  ['Fichier', () => [['Nouvelle étude', boiteNouvelle], ['Ouvrir…', ouvrir], ['Exemples…', boiteExemples], ['Reprendre la dernière étude', () => { const s = relire(); if (s) remplacer(s.etude); else signaler('Aucune étude gardée sur cet ordinateur.', 'info'); }], ['Enregistrer', enregistrer, 'Ctrl+S'], ['Dessin en image (PNG)', exporterPng], ['Éditer la notice', editer]]],
  ['Modéliser', () => etapes().map(([k, n]) => [n, () => { vueE = 'modele'; etape = k; outil = null; afficher(); }])],
  ['Résultats', () => VUES.slice(1).filter(([k]) => fam() === 'ela' || (k !== 'deformee' && k !== 'comparaison')).map(([k, n]) => [n, () => montrer(k)])],
  ['Affichage', () => [['Zoom +', () => zoomer(1.6), '+'], ['Zoom −', () => zoomer(1 / 1.6), '−'], ['Tout voir', toutVoir, '0'], ['Maillage', () => { voirMaillage = !voirMaillage; afficher(); }, '', voirMaillage], ['Lecture facilitée', () => { if (affichage.reg.facile) reglagesParDefaut(); else changerReglages(D.reglagesFaciles()); }, '', affichage.reg.facile], ['Réglages d\'affichage…', boiteReglages], ['Réglages par défaut', reglagesParDefaut], ['Lire à voix haute', lireTout, 'V'], ['Loupe', loupe, 'L', loupeOuverte()]]]
];
MENUS.push(['Modules', () => articlesModules('ef')]);
function construire() {
  MENUS.forEach(([nom], i) => $('#menus').append(html('button', { type: 'button', 'data-menu': nom, 'aria-haspopup': 'true', onclick: ev => { ev.stopPropagation(); if (menuOuvert === i) fermerMenus(); else ouvrirMenu(i); }, onmouseenter: () => { if (menuOuvert !== null) ouvrirMenu(i); } }, nom)));
  BARRE.forEach(b => $('#barre').append(b ? html('button', { type: 'button', id: 'b-' + b[0], title: b[3] || false, onclick: b[2] }, b[1]) : html('span', { class: 'sep' })));
  VUES.forEach(([v, t]) => $('#onglets').append(html('button', { type: 'button', role: 'tab', id: 'onglet-' + v, 'data-vue': v, onclick: () => montrer(v) }, t)));
}
function remplirMenu(a, x, y) {
  const m = $('#menu');
  m.innerHTML = '';
  a.forEach(([nom, f, r, coche]) => m.append(html('button', { type: 'button', role: coche === undefined ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': coche === undefined ? false : String(!!coche), class: coche ? 'coche' : '', onclick: () => { fermerMenus(); f(); } }, html('span', {}, nom), r ? html('kbd', {}, r) : null)));
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px'; m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
  if (auClavier) m.querySelector('button').focus();
}
function ouvrirMenu(i) { const b = $('#menus').children[i], r = b.getBoundingClientRect(); fermerMenus(); origineMenu = b; menuOuvert = i; b.classList.add('ouvert'); remplirMenu(MENUS[i][1](), r.left, r.bottom); }
function fermerMenus() { menuOuvert = null; $('#menu').hidden = true; $('#menu').innerHTML = ''; Array.from($('#menus').children).forEach(b => b.classList.remove('ouvert')); }
function montrer(v) {
  if (v !== 'modele') {
    if (vide()) { signaler('Choisis d\'abord une forme ou un exemple.', 'info'); return; }
    if (v === 'comparaison' && !et.reference) { signaler('Garde d\'abord une pièce A.', 'info'); return; }
    if (fam() !== 'ela' && (v === 'deformee' || v === 'comparaison')) { signaler(fam() === 'th' ? 'En thermique, regarde la carte des températures.' : 'Pour une plaque, la carte de la flèche montre la déformée.', 'info'); return; }
    lancerCalcul();
    if (!bon()) { signaler(res.R.message, 'info'); return; }
  }
  vueE = v; message = null; outil = null; sonde = null;
  if (v === 'coupe' && !coupe) { const b = enveloppe(et), x = (b.x0 + b.x1) / 2; coupe = { a: { x, y: b.y0 }, b: { x, y: b.y1 } }; if (grandeur === 'vm') grandeur = 'sx'; }
  if (v === 'carte' || v === 'coupe') { const g = grandeursEf(et, res.R.T); if (!g[grandeur]) grandeur = Object.keys(g)[0]; }
  afficher();
}
function prendre(o) { traceEnCours = false; outil = outil && outil.t === o.t && outil.d === o.d ? null : o; message = null; vueE = 'modele'; afficher(); if (outil && auClavier) { const c = $('[data-outilchamp]'); (c && outil.t === 'charge' ? c : $('#dessin')).focus({ preventScroll: true }); } }

/* ---------------- affichage ---------------- */
function disposer() { const r = innerWidth / parseFloat(getComputedStyle($('#listes')).fontSize); document.body.classList.toggle('deuxColonnes', r < 72 && r >= 38); document.body.classList.toggle('uneColonne', r < 38); }
function afficher() {
  if (vueE !== 'modele' && !bon() && !(vueE === 'comparaison' && et.reference)) vueE = 'modele';
  disposer();
  const fo = document.activeElement, cle = fo && fo.dataset && (fo.dataset.cle ? '[data-cle="' + fo.dataset.cle + '"]' : (fo.dataset.outil ? '[data-outil="' + fo.dataset.outil + '"]' : (fo.dataset.etape ? '[data-etape="' + fo.dataset.etape + '"]' : (fo.dataset.grandeur ? '[data-grandeur="' + fo.dataset.grandeur + '"]' : ''))));
  afficherListe(); afficherCentre(); afficherResultats();
  if (cle && !document.contains(fo)) { const q = $(cle); if (q) q.focus({ preventScroll: true }); }
}
const texteOutil = () => {
  const v = valeurs;
  if (outil.t === 'point') return traceEnCours || tracant() ? 'clique les points l\'un après l\'autre.' : 'clique près d\'un côté.';
  if (outil.t === 'libre') return 'clique dans la pièce.';
  if (outil.t === 'blocage') return (outil.d === 'T' ? 'T = ' + fr(v.Tb) + ' °C : ' : '') + 'clique sur un côté' + (outil.d === 'sym' ? ' droit' : ' ou un point') + (fam() === 'ela' && v.v ? ' (déplacement imposé ' + fr(v.v) + ' mm)' : '') + '.';
  const c = CHARGES_EF[outil.d];
  return c.champs.filter(q => et.type !== 'AXI' || q[0] !== 'Fx').map(q => ({ eps: 'ε', Tinf: 'T∞' }[q[0]] || q[0]) + ' = ' + fr(v[q[0]]) + (q[2] ? ' ' + q[2] : '')).join(', ') + ' : clique sur un ' + (c.sur === 'cote' ? 'côté' : 'point') + '.';
};
const nomOutil = () => (outil.t === 'point' ? 'ajouter un point' : (outil.t === 'libre' ? 'point intérieur' : (outil.t === 'blocage' ? BLOCAGES_EF[outil.d][0].split(' : ')[0].toLowerCase() : CHARGES_EF[outil.d].nom.toLowerCase())));
function afficherOutil() {
  const o = $('#outil');
  o.classList.toggle('actif', !!outil); o.replaceChildren();
  if (outil) o.append(html('strong', {}, 'Outil : ' + nomOutil()), ' – ' + texteOutil() + ' ', html('span', { class: 'fin' }, 'Échap ou clic droit pour arrêter.'), html('button', { type: 'button', id: 'arreter', onclick: arreterOutil }, 'Arrêter'));
  else o.append(vide() ? 'Choisis une forme ou un exemple.' : (vueE === 'carte' ? 'Clique dans la pièce pour lire les valeurs.' + (res && res.R && res.R.famille === 'th' && et.transitoire ? ' Choisis l\'instant dans la liste.' : '') + (res && res.R && res.R.modal ? ' Choisis le mode dans la liste.' : '') : (vueE === 'coupe' ? 'Déplace les deux bouts de la ligne de coupe.' : (vueE === 'modele' ? 'Suis les étapes, de 1 à 5, dans la liste. Le calcul se fait tout seul.' : 'Résultat à jour.'))));
}
const tracant = () => et.contours.length === 1 && et.contours[0].type === 'poly' && et.contours[0].pts.length < 3;
function afficherCentre() {
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Éléments finis';
  $('#titre').textContent = et.titre;
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  $('#b-comparer').textContent = et.reference ? 'Comparer A / B' : 'Garder A';
  ['zoomplus', 'zoommoins', 'tout'].forEach(k => { $('#b-' + k).disabled = vide() || (k !== 'zoomplus' && zoom.z <= 1); });
  $('#b-loupe').classList.toggle('actif', loupeOuverte()); $('#b-loupe').setAttribute('aria-pressed', loupeOuverte());
  majLire();
  document.querySelectorAll('#onglets button').forEach(q => { q.classList.toggle('actif', q.dataset.vue === vueE); q.setAttribute('aria-selected', q.dataset.vue === vueE); q.hidden = (q.dataset.vue === 'comparaison' && (!et.reference || fam() !== 'ela')) || (q.dataset.vue === 'deformee' && fam() !== 'ela'); });
  $('#b-comparer').disabled = fam() !== 'ela';
  $('#onglets').hidden = vide();
  $('#galerie').hidden = !vide(); if (vide()) galerie();
  const comp = vueE === 'comparaison' && bon();
  $('#zone').hidden = vide() || comp; $('#pageTexte').hidden = !comp; $('#graphe').toggleAttribute('hidden', vueE !== 'coupe' || !bon());
  if (comp) afficherComparaison();
  afficherOutil();
  afficherMessage();
  if (!$('#zone').hidden) { dessiner(); if (!$('#graphe').hasAttribute('hidden')) dessinerGraphe(); }
}
function afficherMessage() {
  const m = $('#message');
  let t = '', g = '';
  if (message) { t = message.texte + (message.pose && bon() ? ' ' + phrasePlaque(et, res.R) : ''); g = message.genre; } else if (vide()) { t = ''; } else if (verifierPiece(et)) { t = verifierPiece(et); g = 'info'; } else if (calculEnCours || !res) { t = 'Calcul…'; g = 'info'; } else if (!res.R.ok) { t = res.R.message; g = 'info'; } else if (sonde && vueE === 'carte') { t = texteSonde(); g = 'ok'; } else if (vueE === 'coupe') { t = texteCoupe(); g = 'ok'; } else if (vueE === 'comparaison') { t = 'Pour chaque critère, la meilleure valeur est encadrée. Écart de moins de 2 % : presque égal.'; g = 'ok'; } else { t = phrasePlaque(et, res.R); g = 'ok'; }
  m.textContent = t; m.className = g; m.hidden = !t;
  const s = vide() && !message && relire();
  if (s) { m.hidden = false; m.className = 'info'; m.append('Étude gardée sur cet ordinateur : ' + (s.etude.titre || 'sans nom') + ' (' + new Date(s.date).toLocaleDateString('fr-FR') + '). ', html('button', { type: 'button', id: 'reprendre', onclick: () => remplacer(s.etude) }, 'Reprendre'), ' ', html('button', { type: 'button', id: 'oublier', onclick: () => { try { stockage().removeItem(CLE_EF); } catch (err) { /* rien */ } afficher(); } }, 'Effacer')); }
}
function texteSonde() { const g = valeursPiece(res.R, sonde.x, sonde.y), n = grandeursEf(et, res.R.T); if (!g) return 'Ce point n\'est pas dans la pièce.'; if (res.R.famille) return 'Point (' + fr(+sonde.x.toFixed(2)) + ' ; ' + fr(+sonde.y.toFixed(2)) + ')' + (res.R.famille === 'th' && et.transitoire ? ', à ' + fr(+res.R.temps.toPrecision(6)) + ' s' : '') + ' : ' + Object.keys(n).map(k => n[k][0] + ' ' + frCourt(g[k], 4) + ' ' + n[k][1]).join(' ; ') + '.'; return 'Point (' + fr(+sonde.x.toFixed(2)) + ' ; ' + fr(+sonde.y.toFixed(2)) + ') : ' + ['vm', 'sx', 'sy', 'txy'].concat(n.sz ? ['sz'] : [], ['dep'], n.T ? ['T'] : []).map(k => n[k][0].split(' (')[0] + ' ' + frCourt(g[k], 4) + ' ' + n[k][1]).join(' ; ') + '.'; }
function texteCoupe() { const gr = grandeursEf(et, res.R.T)[grandeur], l = coupeEf(res.R, coupe.a, coupe.b, 120).filter(q => q.g); if (!l.length || !gr) return 'La ligne de coupe ne traverse pas la pièce.'; const tri = l.slice().sort((a, b) => a.g[grandeur] - b.g[grandeur]), a = tri[0], b = tri[tri.length - 1], f = v => frCourt(Math.abs(v) < 1e-9 ? 0 : v, 4) + ' ' + gr[1], ou = q => ' à ' + frCourt(q.d, 4) + ' mm de A'; return 'De A vers B, ' + gr[0] + ' : ' + f(l[0].g[grandeur]) + ' au début, ' + f(l[l.length - 1].g[grandeur]) + ' à la fin ; minimum ' + f(a.g[grandeur]) + ou(a) + ', maximum ' + f(b.g[grandeur]) + ou(b) + '.'; }
function lignesKt() { if (res.R.famille) return []; const k = ktEf(et, res.R); return k && k.kt ? [['Coefficient de concentration Kt', frCourt(k.kt, 3), 'σ max / σnom = ' + frCourt(Math.abs(k.smax), 4) + ' / ' + frCourt(k.snom, 4) + ' MPa']] : []; }
/** Point choisi : contraintes, cercle de Mohr dessiné et décrit. */
function blocPoint() {
  const g = valeursPiece(res.R, sonde.x, sonde.y);
  if (!g) return '';
  if (res.R.famille) { const n = grandeursEf(et, res.R.T); return html('div', { id: 'blocPoint' }, html('h3', {}, 'Point (' + fr(+sonde.x.toFixed(2)) + ' ; ' + fr(+sonde.y.toFixed(2)) + ')'), html('table', {}, html('tbody', {}, Object.keys(n).map(k => html('tr', {}, html('th', { scope: 'row' }, n[k][0]), html('td', {}, frCourt(g[k], 4) + ' ' + n[k][1]))))), html('h2', {}, 'Toute la pièce')); }
  const m = mohrEf(g), n = grandeursEf(et, res.R.T), f = v => frCourt(Math.abs(v) < 1e-9 * (Math.abs(m.c) + m.R + 1e-12) ? 0 : v, 4), r = et.type === 'AXI' ? 'r' : 'x', s = svg('svg', { id: 'mohr', viewBox: '0 0 260 190', role: 'img', 'aria-label': texteMohr(et, g) });
  const lo = Math.min(m.extremes[2], 0), hi = Math.max(m.extremes[0], 0), t = Math.max(m.tMax, (hi - lo) / 8, 1e-12), k = Math.min(220 / ((hi - lo) || 1), 70 / t), ox = 20 - k * lo, oy = 100, X2 = v => ox + k * v, Y2 = v => oy - k * v;
  svg('line', { x1: 8, y1: oy, x2: 252, y2: oy, class: 'axeMohr' }, s); svg('line', { x1: X2(0), y1: 14, x2: X2(0), y2: 186, class: 'axeMohr' }, s); texteSvg(s, 250, oy - 6, 'σ', { 'text-anchor': 'end', class: 'texteMohr' }); texteSvg(s, X2(0) + 6, 22, 'τ', { class: 'texteMohr' });
  if (et.type !== 'CP') [[m.s1, m.s3], [m.s2, m.s3]].forEach(([a, b]) => svg('circle', { cx: X2((a + b) / 2), cy: oy, r: k * Math.abs(a - b) / 2, class: 'cercleMohr autre' }, s));
  svg('circle', { cx: X2(m.c), cy: oy, r: k * m.R, class: 'cercleMohr' }, s);
  svg('line', { x1: X2(g.sx), y1: Y2(g.txy), x2: X2(g.sy), y2: Y2(-g.txy), class: 'diametreMohr' }, s);
  [[g.sx, g.txy, 'X'], [g.sy, -g.txy, 'Y']].forEach(([a, b, q]) => { svg('circle', { cx: X2(a), cy: Y2(b), r: 3.5, class: 'pointMohr' }, s); texteSvg(s, X2(a) + (a >= m.c ? 6 : -6), Y2(b) + (b >= 0 ? -6 : 14), q, { class: 'texteMohr', 'text-anchor': a >= m.c ? 'start' : 'end' }); });
  [[m.s1, 'σ1'], [m.s2, 'σ2']].forEach(([a, q]) => { svg('circle', { cx: X2(a), cy: oy, r: 3.5, class: 'principalMohr' }, s); texteSvg(s, X2(a), oy + 16, q, { class: 'texteMohr', 'text-anchor': 'middle' }); });
  return html('div', { id: 'blocPoint' }, html('h3', {}, 'Point (' + fr(+sonde.x.toFixed(2)) + ' ; ' + fr(+sonde.y.toFixed(2)) + ')'), html('table', {}, html('tbody', {}, [[n.sx[0], f(g.sx) + ' MPa'], [n.sy[0], f(g.sy) + ' MPa'], [n.txy[0], f(g.txy) + ' MPa']].concat(n.sz ? [[n.sz[0], f(g.sz) + ' MPa']] : [], [['σ1 ; σ2', f(m.s1) + ' ; ' + f(m.s2) + ' MPa'], ['Direction de σ1', frCourt(m.theta, 3) + ' ° de l\'axe ' + r], ['Von Mises', f(g.vm) + ' MPa']]).map(l => html('tr', {}, html('th', { scope: 'row' }, l[0]), html('td', {}, l[1]))))), s, html('p', { class: 'aide' }, texteMohr(et, g) + ' X : face perpendiculaire à ' + r + ' ; Y : face perpendiculaire à ' + (et.type === 'AXI' ? 'z' : 'y') + '.'), html('h2', {}, 'Toute la pièce'));
}
function afficherResultats() {
  const z = $('#resultats');
  z.hidden = vide() || vueE === 'comparaison';
  if (z.hidden) return;
  z.replaceChildren(html('h2', {}, 'Résultats'));
  if (calculEnCours || !res) z.append(html('p', { class: 'aide' }, 'Calcul…'));
  else if (!res.R.ok) z.append(html('p', {}, res.R.message), res.R.mouvements && res.R.mouvements.length > 1 ? html('ul', {}, res.R.mouvements.map(q => html('li', {}, q))) : '');
  else z.append(sonde && vueE === 'carte' ? blocPoint() : '', html('table', {}, html('tbody', {}, lignesKt().concat(lignesPlaque(et, res.R)).map(l => html('tr', {}, html('th', { scope: 'row' }, l[0], l[2] ? html('em', {}, ' ' + l[2]) : ''), html('td', {}, l[1]))))), html('p', { class: 'aide' }, hypotheses()));
  if (affichage.reg.facile) z.append(html('h2', {}, 'Description'), html('ul', {}, decrirePlaque(et).map(t => html('li', {}, t))));
}
function hypotheses() { return 'Hypothèses : ' + TYPES_EF[et.type].court + ({ ela: et.modes ? ', matériau élastique et isotrope, vibrations libres de faible amplitude dans le plan, masse répartie dans la matière (masse cohérente), sans amortissement.' + (et.type === 'AXI' ? ' Modes de révolution seulement.' : '') : (et.zones.length ? ', ' + (et.zones.length + 1) + ' matériaux élastiques et isotropes parfaitement collés, petits déplacements ; la contrainte change à chaque matériau.' : ', matériau élastique et isotrope, petits déplacements.'), th: (et.zones.length ? ', ' + (et.zones.length + 1) + ' matériaux, conductivité constante dans chacun, ' : ', matériau homogène, conductivité constante, ') + (et.charges.some(c => c.type === 'rayonnement') ? 'rayonnement vers un milieu qui entoure la pièce (corps gris, facteur de forme 1), recalculé jusqu\'à ce que les températures ne bougent plus, ' : '') + (et.charges.some(c => c.type === 'cavite') ? 'rayonnement entre les parois du trou (surfaces grises et diffuses, facteurs de forme par les cordes croisées, chaque côté à sa température moyenne' + (et.charges.some(c => c.type === 'cavite' && c.d > 0) ? ' ; air du trou immobile, coefficient h_a de NF EN ISO 6946 pour un flux horizontal, échangé avec chaque paroi à la température moyenne de l\'air' : ' ; l\'air du trou ne conduit pas') + '), ' : '') + (et.transitoire ? 'méthode de Crank-Nicolson en temps.' : 'régime permanent.'), pla: et.modes ? ', épaisseur petite devant la portée, matériau élastique isotrope, vibrations libres de faible amplitude, masse concentrée aux nœuds, sans amortissement.' : ' : épaisseur petite devant la portée, matériau élastique isotrope, petites flèches.' })[fam()]; }
function galerie() {
  const z = $('#galerie');
  if (z.childElementCount) return;
  z.append(html('h2', {}, 'Choisis une forme'), html('div', { class: 'choixForme' }, Object.keys(FORMES_EF).map(k => html('button', { type: 'button', 'data-forme': k, onclick: () => essayer(q => choisirFormeEf(q, k)) }, vignette(k), html('span', {}, FORMES_EF[k].nom)))),
    html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'b-exemples2', onclick: boiteExemples }, 'Exemples prêts à calculer'), html('button', { type: 'button', id: 'b-libre', onclick: () => { if (essayer(tracerLibreEf)) { outil = { t: 'point' }; afficher(); $('#dessin').focus({ preventScroll: true }); } } }, 'Tracé libre, point par point')));
}
function cheminAretes(l, X2, Y2) { return l.map((e, i) => { const a = pointArete(e, 0), b = pointArete(e, 1), d = i ? '' : 'M' + X2(a.x) + ',' + Y2(a.y); if (e.t === 'l') return d + 'L' + X2(b.x) + ',' + Y2(b.y); const r = Math.abs(X2(e.r) - X2(0)); return d + `A${r},${r} 0 0,${e.d1 > e.d0 ? 0 : 1} ${X2(b.x)},${Y2(b.y)}`; }).join(''); }
function chemin(contours, X2, Y2) { return contours.map(c => (c.type === 'poly' && c.pts.length < 2 ? '' : cheminAretes(aretes(c), X2, Y2) + 'z')).join(''); }
function vignette(k) {
  const e = plaqueVide(), g = svg('svg', { viewBox: '0 0 120 100', 'aria-hidden': 'true' });
  choisirFormeEf(e, k);
  const b = enveloppe(e);
  if (revolutionEf(e.type)) b.x0 = 0;
  const q = Math.min(96 / (b.x1 - b.x0), 80 / (b.y1 - b.y0)), X2 = x => 60 + q * (x - (b.x0 + b.x1) / 2), Y2 = y => 50 - q * (y - (b.y0 + b.y1) / 2);
  svg('path', { d: chemin(e.contours, X2, Y2), class: 'matiereSection', 'fill-rule': 'evenodd' }, g);
  if (e.type === 'AXI') svg('line', { x1: X2(0), y1: 4, x2: X2(0), y2: 96, class: 'axeSection' }, g);
  return g;
}

/* ---------------- dessin ---------------- */
let plan = null;
function X(x) { return geo.ox + geo.k * x; }
function Y(y) { return geo.oy - geo.k * y; }
function largeurT(t, taille) { return t.length * taille * 0.56 + 8; }
function etiquette(g, t, x, y, o) {
  const taille = affichage.reg.facile ? 14 : (o.petit ? 12 : 13), l = largeurT(t, taille), h = taille * 1.25, p = plan.placer(l, h, D.positionsAutour(x, y, l, h, o.ecart || 8, o.cotes || 'dghb', 7, 8), r => D.traitRappel([x - 4, y - 4, x + 4, y + 4], r, 16));
  if (!p) return;
  if (p.trait) svg('line', { x1: p.trait[0], y1: p.trait[1], x2: p.trait[2], y2: p.trait[3], class: 'traitRappel' }, g);
  svg('rect', { x: p.x, y: p.y, width: l, height: h, class: 'fond' }, g);
  texteSvg(g, p.x + l / 2, p.y + h * 0.77, t, { class: o.classe || '', 'text-anchor': 'middle', style: 'font-size:' + taille + 'px' });
}
function rond(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 5, 10].map(q => q * p).find(q => q >= v * 0.999); }
function cadreEf() {
  const l = et.contours.flatMap(c => (c.type === 'cercle' ? [{ x: c.x - c.r, y: c.y - c.r }, { x: c.x + c.r, y: c.y + c.r }] : c.pts));
  if (traceEnCours || tracant()) return { x0: -20, x1: 320, y0: -20, y1: 220 };
  const f = q => l.map(p => p[q]), b = { x0: Math.min(...f('x')), x1: Math.max(...f('x')), y0: Math.min(...f('y')), y1: Math.max(...f('y')) };
  if (revolutionEf(et.type)) b.x0 = Math.min(b.x0, 0);
  return b;
}
function dessiner() {
  const s = $('#dessin'), S = D.echelle(affichage.reg), cw = Math.max(1, s.clientWidth), ch = Math.max(1, s.clientHeight), kz = S > 1 ? 1 / S : Math.max(1, 300 / cw, 220 / ch), b = glisse && glisse.cadre ? glisse.cadre : cadreEf();
  s.innerHTML = '';
  geo.W = cw * kz; geo.H = ch * kz;
  s.setAttribute('viewBox', `0 0 ${geo.W} ${geo.H}`);
  s.classList.toggle('outil', !!outil);
  const carteVue = bon() && vueE === 'carte', legende = carteVue ? Math.min(96, geo.W * 0.2) : 0, mx = Math.min(70, geo.W * 0.14), my = Math.min(58, geo.H * 0.18), basZ = fam() !== 'pla' && et.zones.length && !carteVue && vueE !== 'deformee' ? Math.min(18 * (et.zones.length + 1), geo.H * 0.25) : 0;
  geo.k = Math.min((geo.W - 2 * mx - legende) / Math.max(b.x1 - b.x0, 1e-6), (geo.H - 2 * my - basZ) / Math.max(b.y1 - b.y0, 1e-6));
  geo.ox = legende + (geo.W - legende) / 2 - geo.k * (b.x0 + b.x1) / 2; geo.oy = (geo.H - basZ) / 2 + geo.k * (b.y0 + b.y1) / 2; geo.cadre = b;
  if (zoom.z > 1) { geo.k *= zoom.z; geo.ox = legende + (geo.W - legende) / 2 - geo.k * zoom.x; geo.oy = geo.H / 2 + geo.k * zoom.y; }
  geo.pas = rond(16 / geo.k); geo.base = geo.k / zoom.z;
  plan = D.creerPlan([2, 2, geo.W - 2, geo.H - 2], 2);
  const g = svg('g', { id: 'gSection' }, s);
  if (affichage.reg.quadrillage && vueE === 'modele') grille(g);
  if (revolutionEf(et.type)) { svg('line', { x1: X(0), y1: 4, x2: X(0), y2: geo.H - 4, class: 'axeSection' }, g); texteSvg(g, X(0) + 5, 16, 'axe', { class: 'discret' }); plan.rect([X(0), 2, X(0) + 34, 20]); }
  if (carteVue) dessinerCarte(g);
  else if (bon() && vueE === 'deformee') dessinerDeformee(g);
  else {
    svg('path', { d: chemin(et.contours, X, Y), class: 'matiereSection', 'fill-rule': 'evenodd' }, g);
    dessinerZones(g, true);
    if (voirMaillage && bon()) dessinerMaillage(g, res.R.m.noeuds);
    if (vueE === 'coupe') dessinerCoupe(g); else { dessinerSupports(g); dessinerPoints(g); }
  }
  copierDessin();
}
/** Zones d'un autre matériau (thermique) : couleur ET motif, numéro dans la zone, légende écrite ; sur la carte, bords en tirets seulement. */
const MOTIFS_ZONE = ['M0,8L8,0', 'M2,2h0.1M6,6h0.1', 'M0,4H8', 'M0,0L8,8M0,8L8,0'];
function dessinerZones(g, plein) {
  if (fam() === 'pla' || !et.zones.length) return;
  if (plein) { const defs = svg('defs', {}, g); MOTIFS_ZONE.forEach((d, i) => { const p = svg('pattern', { id: 'motifZone' + i, width: 8, height: 8, patternUnits: 'userSpaceOnUse' }, defs); svg('path', { d, class: 'traitMotif' }, p); }); }
  et.zones.forEach((z, k) => {
    const d = cheminAretes(aretes(contourZone(z)), X, Y) + 'Z';
    // sur la carte : trait double (clair dessous, foncé en tirets dessus), lisible sur toutes les couleurs
    if (!plein) { svg('path', { d, class: 'bordZoneFond' }, g); svg('path', { d, class: 'bordZone' }, g); return; }
    svg('path', { d, class: 'zoneMatiere zm' + (k % 4), 'data-zone': z.id }, g);
    svg('path', { d, fill: 'url(#motifZone' + (k % 4) + ')', class: 'motifMatiere' }, g);
  });
  if (!plein) return;
  // numéros après toutes les zones : jamais cachés par une autre zone
  et.zones.forEach((z, k) => { const a = aireZone(z); etiquette(g, 'zone ' + (k + 1), X(a.Sx / a.A), Y(a.Sy / a.A), { classe: 'numeroZone', ecart: 0 }); });
  const th = fam() === 'th', txt = M => M.nom + (th ? ', λ = ' + fr(M.lambda) + ' W/(m·K)' : ', E = ' + fr(M.E) + ' MPa'), l = [['', 'pièce : ' + txt(th ? et.thermo : et.materiau)]].concat(et.zones.map((z, k) => [k % 4, 'zone ' + (k + 1) + ' : ' + txt(th ? z.thermo : z.materiau || et.materiau)]));
  l.forEach(([m, txt], i) => { const y = geo.H - 14 - 18 * (l.length - 1 - i); svg('rect', { x: 12, y: y - 11, width: 16, height: 13, class: m === '' ? 'matiereSection' : 'zoneMatiere zm' + m }, g); if (m !== '') svg('rect', { x: 12, y: y - 11, width: 16, height: 13, fill: 'url(#motifZone' + m + ')', class: 'motifMatiere' }, g); texteSvg(g, 34, y, txt, { style: 'font-size:12px' }); plan.rect([8, y - 14, 34 + largeurT(txt, 12), y + 4]); });
}
function grille(g) {
  const p = geo.pas;
  let d = '';
  for (let i = Math.ceil((0 - geo.ox) / geo.k / p); X(i * p) <= geo.W; i++) d += `M${X(i * p).toFixed(1)},0V${geo.H}`;
  for (let j = Math.ceil((geo.oy - geo.H) / geo.k / p); Y(j * p) >= 0; j++) d += `M0,${Y(j * p).toFixed(1)}H${geo.W}`;
  svg('path', { d, class: 'grille' }, g);
  texteSvg(g, geo.W - 10, geo.H - 10, 'grille : ' + fr(p) + ' mm', { class: 'discret', 'text-anchor': 'end' });
  plan.rect([geo.W - 130, geo.H - 26, geo.W, geo.H]);
}
function dessinerMaillage(g, N) { const p = i => X(N[i].x).toFixed(1) + ',' + Y(N[i].y).toFixed(1); svg('path', { d: res.R.m.tri.map(t => 'M' + p(t[0]) + 'L' + p(t[3]) + 'L' + p(t[1]) + 'L' + p(t[4]) + 'L' + p(t[2]) + 'L' + p(t[5]) + 'z').join(''), class: 'mailles' + (vueE === 'carte' ? ' surCarte' : '') }, g); }
/** Point et direction sortante d'un côté, à la fraction t. */
function versDehors(a, t) { const p = pointArete(a, t), q = pointArete(a, Math.min(1, t + 1e-3)), z = pointArete(a, Math.max(0, t - 1e-3)), dx = q.x - z.x, dy = q.y - z.y, L = Math.hypot(dx, dy) || 1; return { p, nx: dy / L, ny: -dx / L }; }
/** Sens de parcours d'un contour : +1 si la matière est à gauche. */
function sensContour(cle) { const c = et.contours[+cle.split('-')[0]]; if (!c) return 1; if (c.type === 'cercle') return c.trou ? -1 : 1; let s = 0; c.pts.forEach((p, i) => { const q = c.pts[(i + 1) % c.pts.length]; s += p.x * q.y - q.x * p.y; }); return (s > 0 ? 1 : -1) * (c.trou ? -1 : 1); }
function fleche(g, x1, y1, x2, y2, cl) { const a = Math.atan2(y2 - y1, x2 - x1), t = 8; svg('line', { x1, y1, x2, y2, class: cl }, g); svg('path', { d: `M${x2},${y2}L${x2 - t * Math.cos(a - 0.4)},${y2 - t * Math.sin(a - 0.4)}L${x2 - t * Math.cos(a + 0.4)},${y2 - t * Math.sin(a + 0.4)}z`, class: cl + ' pleine' }, g); }
function dessinerSupports(g) {
  const l = supports(et);
  l.filter(s => s.genre === 'point').forEach(s => plan.rect([X(s.x) - 5, Y(s.y) - 5, X(s.x) + 5, Y(s.y) + 5]));
  const pret = c => !outil || outil.t === 'blocage' ? true : (outil.t === 'charge' ? CHARGES_EF[outil.d].sur === c.genre : false);
  // liaisons
  et.blocages.forEach(b => {
    const s = l.find(q => q.cle === b.sur);
    if (!s) return;
    const nom = texteBlocage(et, b), d = { w: 'y', enc: 'xy' }[b.d] || b.d;
    if (b.d === 'T') { temperatureImposee(g, s, b, nom); return; }
    if (b.d === 'sym') { const o = versDehors(s.aretes[0], 0.5); svg('path', { d: cheminAretes(s.aretes, X, Y), class: 'axeSym', 'data-bulle': nom }, g); etiquette(g, 'symétrie', X(o.p.x), Y(o.p.y), { classe: 'discret', petit: true }); return; }
    if (s.genre === 'point') symbole(g, X(s.x), Y(s.y), 0, 1, d, nom);
    else {
      const sens = sensContour(b.sur), n = Math.max(1, Math.round(s.L * geo.k / 46));
      svg('path', { d: cheminAretes(s.aretes, X, Y), class: 'coteBloque' }, g);
      for (let i = 0; i < n; i++) { const pos = (i + 0.5) / n * s.aretes.length, k = Math.min(s.aretes.length - 1, Math.floor(pos)), o = versDehors(s.aretes[k], pos - k); symbole(g, X(o.p.x), Y(o.p.y), o.nx * sens, o.ny * sens, d, nom); }
    }
  });
  // charges
  et.charges.forEach(c => {
    const s = l.find(q => q.cle === c.sur);
    if (!s) return;
    const t = { pression: 'p = ' + fr(c.p) + ' MPa', temperature: 'T = ' + fr(c.T) + ' °C', convection: 'h = ' + fr(c.h) + ', air ' + fr(c.Tf) + ' °C', rayonnement: 'ε = ' + fr(c.eps) + ', milieu ' + fr(c.Tinf) + ' °C', cavite: 'rayonnement dans le trou, ε = ' + fr(c.eps) + (c.d > 0 ? ', air ' + fr(c.d) + ' mm' : ''), flux: 'q = ' + fr(c.q) + ' W/m²', source: 'P = ' + fr(c.P) + ' W', forceZ: 'Fz = ' + fr(c.Fz) + ' N', ligneZ: 'Fz = ' + fr(c.Fz) + ' N' }[c.type] || [c.Fx ? 'Fx = ' + fr(c.Fx) + ' N' : '', c.Fy ? 'Fy = ' + fr(c.Fy) + ' N' : ''].filter(Boolean).join(', '), gc = svg('g', { class: 'charge', 'data-bulle': texteCharge(et, c) }, g);
    if (c.type === 'source') { const x = X(s.x), y = Y(s.y); svg('circle', { cx: x, cy: y, r: 6, class: 'flecheCharge' }, gc); svg('path', { d: [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const a = i * Math.PI / 4; return 'M' + (x + 9 * Math.cos(a)) + ',' + (y + 9 * Math.sin(a)) + 'L' + (x + 16 * Math.cos(a)) + ',' + (y + 16 * Math.sin(a)); }).join(''), class: 'flecheCharge' }, gc); etiquette(g, t, x, y, { classe: 'texteCharge', ecart: 18 }); return; }
    if (c.type === 'forceZ') { const x = X(s.x), y = Y(s.y); forceZ(gc, x, y, c.Fz); etiquette(g, t, x, y, { classe: 'texteCharge', ecart: 12 }); return; }
    if (c.type === 'force') { const a = Math.atan2(-c.Fy, c.Fx), x = X(s.x), y = Y(s.y); fleche(gc, x - 44 * Math.cos(a), y - 44 * Math.sin(a), x - 3 * Math.cos(a), y - 3 * Math.sin(a), 'flecheCharge'); etiquette(g, t, x - 44 * Math.cos(a), y - 44 * Math.sin(a), { classe: 'texteCharge' }); return; }
    const sens = sensContour(c.sur), n = Math.max(2, Math.round(s.L * geo.k / 30)), decale = c.type === 'rayonnement' && et.charges.some(q => q.sur === c.sur && q.type === 'convection');
    let der = null;
    for (let i = 0; i < n; i++) {
      const pos = (i + (decale ? 0.15 : 0.5)) / n * s.aretes.length, k = Math.min(s.aretes.length - 1, Math.floor(pos)), o = versDehors(s.aretes[k], pos - k), x = X(o.p.x), y = Y(o.p.y), nx = o.nx * sens, ny = -o.ny * sens;
      if (c.type === 'cavite') { const px = -ny, py = nx, z = [16, 13, 10, 7, 4].map((d, j) => (j ? 'L' : 'M') + (x + d * nx + (j % 2 ? 2.5 : -2.5) * px) + ',' + (y + d * ny + (j % 2 ? 2.5 : -2.5) * py)).join(''); svg('path', { d: z, class: 'traitRayon' }, gc); if (i === Math.floor(n / 2) && et.charges.find(q => q.type === 'cavite' && q.sur.split('-')[0] === c.sur.split('-')[0]) === c) der = [x + 22 * nx, y + 22 * ny]; } else if (c.type === 'rayonnement') { const px = -ny, py = nx, z = [30, 26, 22, 18, 14, 10].map((d, j) => (j ? 'L' : 'M') + (x + d * nx + (j % 2 ? 3 : -3) * px) + ',' + (y + d * ny + (j % 2 ? 3 : -3) * py)).join(''); svg('path', { d: z, class: 'traitRayon' }, gc); fleche(gc, x + 10 * nx, y + 10 * ny, x + 3 * nx, y + 3 * ny, 'flecheRayon'); if (i === Math.floor(n / 2)) der = [x + (decale ? 40 : 32) * nx, y + (decale ? 40 : 32) * ny]; } else if (c.type === 'convection') { svg('path', { d: `M${x + 6 * nx},${y + 6 * ny}q${4 * nx + 4 * ny},${4 * ny - 4 * nx} ${8 * nx},${8 * ny}t${8 * nx},${8 * ny}t${8 * nx},${8 * ny}`, class: 'traitConvection' }, gc); if (i === Math.floor(n / 2)) der = [x + 30 * nx, y + 30 * ny]; } else if (c.type === 'flux') { const d1 = c.q > 0 ? 28 : 3, d2 = c.q > 0 ? 3 : 28; fleche(gc, x + d1 * nx, y + d1 * ny, x + d2 * nx, y + d2 * ny, 'flecheFlux'); if (i === Math.floor(n / 2)) der = [x + 30 * nx, y + 30 * ny]; } else if (c.type === 'ligneZ') { forceZ(gc, x + 10 * nx, y + 10 * ny, c.Fz); if (i === Math.floor(n / 2)) der = [x + 22 * nx, y + 22 * ny]; } else if (c.type === 'temperature') { svg('circle', { cx: x + 8 * nx, cy: y + 8 * ny, r: 4, class: 'pointT' }, gc); der = der || [x + 10 * nx, y + 10 * ny]; } else if (c.type === 'pression') { const d1 = c.p > 0 ? 28 : 3, d2 = c.p > 0 ? 3 : 28; fleche(gc, x + d1 * nx, y + d1 * ny, x + d2 * nx, y + d2 * ny, 'flecheCharge'); if (i === Math.floor(n / 2)) der = [x + 30 * nx, y + 30 * ny]; } else { const a = Math.atan2(-c.Fy, c.Fx); fleche(gc, x - 28 * Math.cos(a), y - 28 * Math.sin(a), x - 3 * Math.cos(a), y - 3 * Math.sin(a), 'flecheCharge'); if (i === Math.floor(n / 2)) der = [x - 30 * Math.cos(a), y - 30 * Math.sin(a)]; }
    }
    if (der) etiquette(g, t, der[0], der[1], { classe: 'texteCharge', cotes: 'hdbg' });
  });
  if (et.poids && fam() === 'ela') { const x = geo.W - 60, y = 26; fleche(g, x, y, x, y + 36, 'flecheCharge'); texteSvg(g, x - 8, y + 20, 'poids propre', { class: 'texteCharge', 'text-anchor': 'end' }); plan.rect([x - 110, y - 6, x + 10, y + 42]); }
  if (et.rotation) { texteSvg(g, 12, geo.H - 12, 'rotation ' + fr(et.rotation) + ' tr/min', { class: 'texteCharge' }); plan.rect([4, geo.H - 28, 200, geo.H]); }
  const glob = [fam() === 'th' && et.Q ? 'source ' + fr(et.Q) + ' W/m³' : '', fam() !== 'th' && et.modes ? 'modes propres : ' + et.modes.nb + ' mode' + (et.modes.nb > 1 ? 's' : '') + ' (les charges ne comptent pas)' : '', fam() === 'pla' && et.q && !et.modes ? 'charge ' + fr(et.q) + ' kN/m² sur toute la plaque' : '', fam() === 'pla' && et.poids && !et.modes ? 'poids propre' : '', fam() === 'th' && et.transitoire ? 'transitoire : ' + fr(et.transitoire.duree) + ' s, départ à ' + fr(et.transitoire.Ti) + ' °C' : '', fam() === 'ela' && et.dT ? 'échauffement ' + fr(et.dT) + ' °C' : ''].filter(Boolean);
  // au-dessus de la légende des matériaux quand il y a des zones
  const dz = fam() !== 'pla' && et.zones.length && (g.ownerSVGElement || g).querySelector('.zoneMatiere') ? 18 * (et.zones.length + 1) + 6 : 0;
  glob.forEach((t, i) => { const y0 = geo.H - dz - 20 * i; texteSvg(g, 12, y0 - 12, t, { class: 'texteCharge' }); plan.rect([4, y0 - 28, 20 + largeurT(t, 13), y0 - 8]); });
  // zones cliquables
  l.filter(s => s.genre === 'cote').forEach(s => svg('path', { d: cheminAretes(s.aretes, X, Y), class: 'priseCote' + (outil && pret(s) ? ' pret' : '') + (choisi === s.cle ? ' choisi' : ''), 'data-sur': s.cle, 'data-bulle': s.nom.charAt(0).toUpperCase() + s.nom.slice(1) + ', ' + fr(+s.L.toPrecision(5)) + ' mm' }, g));
}
/** Plaque vue de dessus : force vers le bas (croix dans un cercle) ou vers le haut (point dans un cercle). */
function forceZ(g, x, y, Fz) { svg('circle', { cx: x, cy: y, r: 7, class: 'flecheCharge' }, g); if (Fz < 0) svg('path', { d: `M${x - 5},${y - 5}L${x + 5},${y + 5}M${x - 5},${y + 5}L${x + 5},${y - 5}`, class: 'flecheCharge' }, g); else svg('circle', { cx: x, cy: y, r: 2, class: 'flecheCharge pleine' }, g); }
/** Température imposée : côté épais et pastilles, ou pastille sur un point. */
function temperatureImposee(g, s, b, nom) {
  const o = svg('g', { class: 'liaison', 'data-bulle': nom }, g), t = 'T = ' + fr(b.v || 0) + ' °C';
  if (s.genre === 'point') { svg('circle', { cx: X(s.x), cy: Y(s.y), r: 7, class: 'pointT' }, o); etiquette(g, t, X(s.x), Y(s.y), { classe: 'texteCharge', ecart: 10 }); return; }
  svg('path', { d: cheminAretes(s.aretes, X, Y), class: 'coteTemperature' }, o);
  const sens = sensContour(b.sur), q = versDehors(s.aretes[Math.floor(s.aretes.length / 2)], s.aretes.length > 1 ? 0 : 0.5);
  etiquette(g, t, X(q.p.x) + 14 * q.nx * sens, Y(q.p.y) - 14 * q.ny * sens, { classe: 'texteCharge', cotes: 'hdbg' });
}
/** Symbole d'une liaison en (x, y), direction sortante (nx, ny). Encastrement : hachures ; glissière : triangle et rouleaux. */
function symbole(g, x, y, nx, ny, d, nom) {
  const o = svg('g', { class: 'liaison', 'data-bulle': nom }, g);
  if (d === 'xy') { const a = Math.atan2(-ny, nx) * 180 / Math.PI, h = svg('g', { transform: `translate(${x} ${y}) rotate(${a})` }, o); svg('path', { d: 'M1,-14V14M1,-12L9,-18M1,-4L9,-10M1,4L9,-2M1,12L9,6', class: 'traitLiaison' }, h); return; }
  // le triangle est du côté de la direction bloquée
  const v = d === 'x' ? [nx >= 0 && Math.abs(nx) > 0.3 ? 1 : -1, 0] : [0, ny > 0.3 ? -1 : 1], a = Math.atan2(v[1], v[0]) * 180 / Math.PI, h = svg('g', { transform: `translate(${x} ${y}) rotate(${a})` }, o);
  svg('path', { d: 'M1,0L12,-7V7z', class: 'traitLiaison' }, h); svg('circle', { cx: 15, cy: -4, r: 2.6, class: 'traitLiaison' }, h); svg('circle', { cx: 15, cy: 4, r: 2.6, class: 'traitLiaison' }, h); svg('line', { x1: 18.5, y1: -10, x2: 18.5, y2: 10, class: 'traitLiaison' }, h);
}
function dessinerPoints(g) {
  const pts = pointsDe(et), tout = pts.filter(p => !p.cercle && !(et.forme && et.contours[p.k].pts[p.i].r > 0)).map(p => ({ x: p.x, y: p.y, k: p.k, i: p.i, cle: p.k + '-p' + p.i, t: String(p.i + 1), nom: 'Point ' + (p.i + 1) })).concat(et.points.map(p => ({ x: p.x, y: p.y, id: p.id, cle: 'i-' + p.id, t: nomSupport(et, 'i-' + p.id).slice(-1), nom: 'Point intérieur ' + nomSupport(et, 'i-' + p.id).slice(-1) })));
  tout.forEach(p => {
    const c = svg('g', Object.assign({ class: 'noeud' + (p.id ? ' libre' : ''), 'data-point': p.cle, 'data-sur': p.cle, 'data-bulle': p.nom + ' : x = ' + fr(+p.x.toPrecision(6)) + ' mm, y = ' + fr(+p.y.toPrecision(6)) + ' mm' }, p.id ? { 'data-id': p.id } : { 'data-k': p.k, 'data-i': p.i }), g);
    svg('circle', { cx: X(p.x), cy: Y(p.y), r: affichage.reg.facile ? 6 : 4.5, class: 'point' }, c);
    svg('circle', { cx: X(p.x), cy: Y(p.y), r: 12, class: 'prise' }, c);
  });
  if (tout.length <= 40) tout.forEach(p => etiquette(g, p.t, X(p.x), Y(p.y), { classe: 'numero', petit: true, ecart: 5 }));
  const s = choisi && auClavier && document.activeElement === $('#dessin') ? supportEf(et, choisi) : null;
  if (s && s.genre === 'point') svg('rect', { x: X(s.x) - 14, y: Y(s.y) - 14, width: 28, height: 28, class: 'selection' }, g);
}
function amplification() { const R = res.R, t = Math.max(geo.cadre.x1 - geo.cadre.x0, geo.cadre.y1 - geo.cadre.y0), d = R.ext.dep.max; if (!(d > 0)) return 1; if (R.modal) return 0.1 * t / d; const a = 0.08 * t / d; return a < 1 ? a : rond(a / 2.5); }
function dessinerDeformee(g) {
  const R = res.R, a = amplification(), N = R.m.noeuds.map((p, i) => ({ x: p.x + a * R.champs.u[i], y: p.y + a * R.champs.v[i] })), p = i => X(N[i].x).toFixed(1) + ',' + Y(N[i].y).toFixed(1), q = b => { const A = N[b.a], M = N[b.m], B = N[b.b]; return 'Q' + X(2 * M.x - (A.x + B.x) / 2).toFixed(1) + ',' + Y(2 * M.y - (A.y + B.y) / 2).toFixed(1) + ' ' + p(b.b); };
  svg('path', { d: chemin(et.contours, X, Y), class: 'pieceAvant', 'fill-rule': 'evenodd' }, g);
  if (voirMaillage) dessinerMaillage(g, N);
  let d = '', ouv = null;
  R.m.bord.forEach((b, i) => { const suite = i && R.m.bord[i - 1].b === b.a && ouv !== null; if (!suite) { d += (ouv !== null ? 'z' : '') + 'M' + p(b.a); ouv = b.a; } d += q(b); });
  svg('path', { d: d + 'z', class: 'deformeeEf', 'fill-rule': 'evenodd' }, g);
  const k = R.ext.dep.imax;
  texteSvg(g, 12, 20, R.modal ? 'Forme du ' + texteMode().charAt(0).toLowerCase() + texteMode().slice(1) + ' (amplitude au choix)' : 'Déformée × ' + frCourt(a, 3) + (a === 1 ? '' : ' (agrandie)'), { class: 'titreDiagramme', style: 'font-size:13px' }); plan.rect([0, 0, R.modal ? 12 + largeurT('Forme du ' + texteMode() + ' (amplitude au choix)', 13) : 220, 28]);
  svg('circle', { cx: X(N[k].x), cy: Y(N[k].y), r: 4.5, class: 'extreme' }, g);
  if (!R.modal) etiquette(g, frCourt(R.ext.dep.max, 4) + ' mm', X(N[k].x), Y(N[k].y), { classe: 'valeurExtreme', ecart: 10 });
}
const BANDES = 8;
function dessinerCarte(g) {
  let R = res.R, gr = grandeursEf(et, R.T)[grandeur] || ['Von Mises', 'MPa'], v = R.champs[grandeur] || R.champs.vm, e = R.hors[grandeur] || R.hors.vm, signe = e.min < -1e-9 * Math.abs(e.max) && grandeur !== 'T' && grandeur !== 'vm', m = Math.max(Math.abs(e.min), Math.abs(e.max)) || 1, n = signe ? 4 : BANDES, bas = signe ? 0 : (grandeur === 'T' || e.min > 0.5 * e.max ? e.min : 0), etend = (signe ? m : e.max - bas) || 1, noms = [], seuils = [];
  const chaud = R.famille && grandeur === 'T';
  if (R.famille) {
    // thermique et plaques : températures du froid (bleu) au chaud (orange) ; deux couleurs seulement si la grandeur change de signe
    signe = !chaud && e.min < -1e-6 * m && e.max > 1e-6 * m; n = chaud ? 8 : (signe ? 4 : BANDES); bas = e.min; etend = (e.max - e.min) || 1;
    if (chaud) { for (let i = 4; i >= 1; i--) noms.push('bc' + i); for (let i = 1; i <= 4; i++) noms.push('bt' + i); }
    else if (!signe) { const inv = Math.abs(e.min) > Math.abs(e.max); for (let i = 1; i <= n; i++) noms.push('bq' + (inv ? n + 1 - i : i)); }
  }
  if (signe) { for (let i = n; i >= 1; i--) noms.push('bc' + i); for (let i = 1; i <= n; i++) noms.push('bt' + i); for (let i = 1 - n; i < n; i++) seuils.push(m * i / n); } else { if (!R.famille) for (let i = 1; i <= n; i++) noms.push('bq' + i); for (let i = 1; i < n; i++) seuils.push(bas + etend * i / n); }
  if (!R.nulle || grandeur === 'T' || grandeur === 'u' || grandeur === 'v' || grandeur === 'dep') { const c = cheminsBandes(R.m.tri, k => [X(R.m.noeuds[k].x), Y(R.m.noeuds[k].y), v[k]], seuils); Object.keys(c).forEach(k => svg('path', { d: c[k], class: 'bande ' + noms[k] }, g)); }
  if (voirMaillage) dessinerMaillage(g, R.m.noeuds);
  svg('path', { d: chemin(et.contours, X, Y), class: 'contourCarte', 'fill-rule': 'evenodd' }, g);
  dessinerZones(g, false);
  const L = [], f = x => (Math.abs(x) < 1e-9 * etend ? '0' : frCourt(x, 3)), titre = gr[0] + (gr[1] ? ' (' + gr[1] + ')' : '') + (signe && /σ|principale/.test(gr[0]) ? ', + traction, − compression' : '');
  if (signe) { for (let i = n; i >= 1; i--) L.push(['bt' + i, '+' + f(m * i / n)]); for (let i = 1; i <= n; i++) L.push(['bc' + i, '−' + f(m * i / n)]); } else for (let i = n; i >= 1; i--) L.push([noms[i - 1], f(bas + etend * i / n)]);
  texteSvg(g, 12, 20, titre, { class: 'titreDiagramme', style: 'font-size:13px' });
  L.forEach(([c, t], i) => { svg('rect', { x: 12, y: 30 + 17 * i, width: 16, height: 14, class: 'bande ' + c }, g); texteSvg(g, 34, 41 + 17 * i, t, { style: 'font-size:12px' }); });
  plan.rect([0, 0, 100, 32 + 17 * L.length]); plan.rect([0, 0, largeurT(titre, 13) + 16, 28]);
  if (R.nulle && /MPa/.test(gr[1])) { etiquette(g, 'contraintes nulles', geo.W / 2, geo.H / 2, { classe: 'valeurExtreme' }); return; }
  if (/MPa/.test(gr[1]) && R.ext[grandeur] && (Math.abs(R.ext[grandeur].max) > 1.02 * m || Math.abs(R.ext[grandeur].min) > 1.02 * m)) R.sing.forEach(p => svg('circle', { cx: X(p.x), cy: Y(p.y), r: geo.k * R.rayon, class: 'angleVif' }, g));
  if (chaud && !et.transitoire) flechesTrous(g, R);
  const marque = (k, val, nom) => { const x = X(R.m.noeuds[k].x), y = Y(R.m.noeuds[k].y); svg('circle', { cx: x, cy: y, r: 4.5, class: 'extreme' }, g); plan.rect([x - 5, y - 5, x + 5, y + 5]); etiquette(g, nom + ' ' + frCourt(val, 4) + ' ' + gr[1], x, y, { classe: 'valeurExtreme', ecart: 10, cotes: x < geo.W / 2 ? 'dhbg' : 'ghbd' }); };
  if (!R.famille) { marque(e.imax, e.max, 'maximum'); if (signe || bas) marque(e.imin, e.min, 'minimum'); }
  else if (chaud || signe) { marque(e.imax, e.max, 'maximum'); marque(e.imin, e.min, 'minimum'); }
  else { const bas2 = Math.abs(e.min) > Math.abs(e.max); marque(bas2 ? e.imin : e.imax, bas2 ? e.min : e.max, grandeur === 'w' ? 'flèche' : 'maximum'); }
  if (voirDirections && R.famille === 'th') dessinerSensChaleur(g); else if (voirDirections && !R.nulle && !R.famille) dessinerDirections(g);
  if (sonde && !R.famille) facettes(g); else if (sonde) { const x = X(sonde.x), y = Y(sonde.y); svg('path', { d: `M${x - 9},${y}h18M${x},${y - 9}v18`, class: 'sonde' }, g); }
}
/** Dans chaque trou qui rayonne : flèche du côté qui cède le plus de chaleur vers celui qui en reçoit le plus, avec les watts qui traversent. */
function flechesTrous(g, R) {
  const par = {};
  R.entrees.forEach(z => { if (z.cavite) (par[z.sur.split('-')[0]] = par[z.sur.split('-')[0]] || []).push(z); });
  Object.keys(par).forEach(k => {
    const l = par[k], de = l.reduce((a, z) => (z.W < a.W ? z : a)), vers = l.reduce((a, z) => (z.W > a.W ? z : a)), W = l.reduce((s, z) => s + Math.max(z.W, 0), 0);
    if (!(W > 0) || de === vers) return;
    const milieu = sur => { const s = supportEf(et, sur), a = s.aretes[Math.floor(s.aretes.length / 2)], p = pointArete(a, s.aretes.length > 1 ? 0 : 0.5); return [X(p.x), Y(p.y)]; };
    const [x1, y1] = milieu(de.sur), [x2, y2] = milieu(vers.sur), L = Math.hypot(x2 - x1, y2 - y1), r = Math.min(14, L / 4);
    if (L < 30) return;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, a = [x1 + r * ux, y1 + r * uy], b = [x2 - r * ux, y2 - r * uy];
    const q = svg('g', { class: 'fluxTrou', 'data-bulle': frCourt(W, 4) + ' W traversent le trou, du côté chaud vers le côté froid' }, g);
    fleche(q, a[0], a[1], b[0], b[1], 'flecheFlux'); plan.rect([Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.max(a[0], b[0]) + 6, Math.max(a[1], b[1]) + 6]);
    etiquette(g, frCourt(W, 3) + ' W à travers le trou', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { classe: 'valeurExtreme', ecart: 8, cotes: 'hbdg' });
  });
}
function dessinerCoupe(g) {
  svg('line', { x1: X(coupe.a.x), y1: Y(coupe.a.y), x2: X(coupe.b.x), y2: Y(coupe.b.y), class: 'ligneCoupe' }, g);
  [['a', 'A'], ['b', 'B']].forEach(([k, t]) => { const x = X(coupe[k].x), y = Y(coupe[k].y), q = svg('g', { class: 'noeud', 'data-coupe': k, 'data-bulle': 'Bout ' + t + ' de la coupe' }, g); svg('circle', { cx: x, cy: y, r: 6, class: 'point' }, q); svg('circle', { cx: x, cy: y, r: 14, class: 'prise' }, q); plan.rect([x - 6, y - 6, x + 6, y + 6]); });
  [['a', 'A'], ['b', 'B']].forEach(([k, t]) => etiquette(g, t, X(coupe[k].x), Y(coupe[k].y), { classe: 'numero' }));
}
/** Directions principales : trait plein pour la traction, tirets pour la compression, longueur selon la valeur. */
function dessinerDirections(g) {
  const p = 34 / geo.k, b = { x0: (0 - geo.ox) / geo.k, x1: (geo.W - geo.ox) / geo.k, y0: (geo.oy - geo.H) / geo.k, y1: geo.oy / geo.k }, c = geo.cadre, l = directionsEf(res.R, p, { x0: Math.max(b.x0, c.x0), x1: Math.min(b.x1, c.x1), y0: Math.max(b.y0, c.y0), y1: Math.min(b.y1, c.y1) }), m = Math.max(...l.map(q => Math.max(Math.abs(q.s1), Math.abs(q.s2))), 1e-12);
  let t = '', d = '';
  l.forEach(q => [[q.s1, q.angle], [q.s2, q.angle + Math.PI / 2]].forEach(([s, a]) => { const L = 14 * Math.abs(s) / m; if (L < 1.5) return; const dx = L * Math.cos(a), dy = -L * Math.sin(a), x = X(q.x), y = Y(q.y), seg = 'M' + (x - dx).toFixed(1) + ',' + (y - dy).toFixed(1) + 'L' + (x + dx).toFixed(1) + ',' + (y + dy).toFixed(1); if (s >= 0) t += seg; else d += seg; }));
  svg('path', { d: t, class: 'dirTraction' }, g); svg('path', { d, class: 'dirCompression' }, g);
  texteSvg(g, geo.W - 12, geo.H - 28, 'trait plein : traction ; tirets : compression', { class: 'discret', 'text-anchor': 'end' }); plan.rect([geo.W - 300, geo.H - 44, geo.W, geo.H - 20]);
}
/** Thermique : petites flèches dans le sens de la chaleur, longueur selon la densité de flux. */
function dessinerSensChaleur(g) {
  const p = 34 / geo.k, b = { x0: (0 - geo.ox) / geo.k, x1: (geo.W - geo.ox) / geo.k, y0: (geo.oy - geo.H) / geo.k, y1: geo.oy / geo.k }, c = geo.cadre, l = [];
  for (let x = Math.max(b.x0, c.x0) + p / 2; x < Math.min(b.x1, c.x1); x += p) for (let y = Math.max(b.y0, c.y0) + p / 2; y < Math.min(b.y1, c.y1); y += p) { const v = valeursPiece(res.R, x, y); if (v) l.push({ x, y, qx: v.qx, qy: v.qy }); }
  const m = Math.max(...l.map(q => Math.hypot(q.qx, q.qy)), 1e-12);
  l.forEach(q => { const L = 15 * Math.hypot(q.qx, q.qy) / m; if (L < 2) return; const a = Math.atan2(-q.qy, q.qx), x = X(q.x), y = Y(q.y), b = [x - L * Math.cos(a), y - L * Math.sin(a), x + L * Math.cos(a), y + L * Math.sin(a)]; fleche(g, ...b, 'flecheChaleurFond'); fleche(g, ...b, 'flecheChaleur'); });
  texteSvg(g, geo.W - 12, geo.H - 28, 'flèches : sens de la chaleur, du chaud vers le froid', { class: 'discret', 'text-anchor': 'end' }); plan.rect([geo.W - 330, geo.H - 44, geo.W, geo.H - 20]);
}
/** Petit carré tourné selon les directions principales au point choisi, flèches sortantes en traction. */
function facettes(g) {
  const v = valeursPiece(res.R, sonde.x, sonde.y), x = X(sonde.x), y = Y(sonde.y);
  svg('path', { d: `M${x - 9},${y}h18M${x},${y - 9}v18`, class: 'sonde' }, g);
  if (!v || res.R.nulle) return;
  const m = mohrEf(v), a = -m.theta, h = svg('g', { transform: `translate(${x} ${y}) rotate(${a})` }, g);
  svg('rect', { x: -11, y: -11, width: 22, height: 22, class: 'facette' }, h);
  [[m.s1, 0], [m.s2, 90]].forEach(([s, r]) => { if (Math.abs(s) < 1e-9 * (Math.abs(m.c) + m.R)) return; const q = svg('g', { transform: `rotate(${-r})` }, h); [1, -1].forEach(c => { const p = s > 0 ? [c * 13, c * 30] : [c * 30, c * 13]; fleche(q, p[0], 0, p[1], 0, 'flecheFacette'); }); });
  plan.rect([x - 34, y - 34, x + 34, y + 34]);
  etiquette(g, 'σ1 = ' + frCourt(m.s1, 4), x + 34 * Math.cos(m.theta * Math.PI / 180), y - 34 * Math.sin(m.theta * Math.PI / 180), { classe: 'valeurExtreme', petit: true });
}
/** Graphe de la grandeur le long de la coupe. */
function dessinerGraphe() {
  const s = $('#graphe'), S = D.echelle(affichage.reg), W = Math.max(1, s.clientWidth) / S, H = Math.max(1, s.clientHeight) / S, gr = grandeursEf(et, res.R.T)[grandeur], l = coupeEf(res.R, coupe.a, coupe.b, 120), dedans = l.filter(q => q.g), g0 = 66, d0 = 20, h0 = 30, b0 = 30;
  s.innerHTML = ''; s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  if (!dedans.length || !gr) { texteSvg(s, W / 2, H / 2, 'La ligne ne traverse pas la pièce.', { 'text-anchor': 'middle' }); return; }
  const val = dedans.map(q => q.g[grandeur]), echelle = Math.max(...val.map(Math.abs)) || 1, lo = Math.min(0, ...val), hi = Math.max(0, ...val), et2 = hi - lo || 1, L = l[l.length - 1].d || 1, px = d => g0 + (W - g0 - d0) * d / L, py = v => h0 + (H - h0 - b0) * (hi - v) / et2;
  svg('line', { x1: g0, y1: py(0), x2: W - d0, y2: py(0), class: 'axeSection' }, s); svg('line', { x1: g0, y1: h0 - 4, x2: g0, y2: H - b0 + 4, class: 'axeSection' }, s);
  [...new Set([lo, 0, hi])].forEach(v => texteSvg(s, g0 - 6, py(v) + 4, Math.abs(v) < 1e-9 * echelle ? '0' : frCourt(v, 3), { 'text-anchor': 'end', class: 'discret' }));
  let d = '', leve = true;
  l.forEach(q => { if (!q.g) { leve = true; return; } d += (leve ? 'M' : 'L') + px(q.d).toFixed(1) + ',' + py(q.g[grandeur]).toFixed(1); leve = false; });
  svg('path', { d, class: 'courbeCoupe' }, s);
  texteSvg(s, 10, 16, gr[0] + (gr[1] ? ' (' + gr[1] + ')' : '') + ' de A vers B', { class: 'titreDiagramme' });
  texteSvg(s, g0, H - 8, 'A', { class: 'numero', 'text-anchor': 'middle' }); texteSvg(s, W - d0, H - 8, 'B : ' + fr(+L.toPrecision(5)) + ' mm', { class: 'numero', 'text-anchor': 'end' });
  const im = val.indexOf(Math.max(...val)), in2 = val.indexOf(Math.min(...val));
  [...new Set(echelle > 1e-12 ? [im, in2] : [])].forEach(i => { const q = dedans[i], x = px(q.d), y = py(q.g[grandeur]); svg('circle', { cx: x, cy: y, r: 4, class: 'extreme' }, s); texteSvg(s, Math.min(W - d0 - 4, Math.max(g0 + 8, x + (x > W / 2 ? -8 : 8))), Math.max(28, Math.min(H - b0 - 2, y + (q.g[grandeur] >= 0 ? 14 : -6))), frCourt(q.g[grandeur], 4) + ' ' + gr[1], { class: 'valeurExtreme', 'text-anchor': x > W / 2 ? 'end' : 'start' }); });
}

/** Zoom autour d'un point du dessin (px, py), par défaut le milieu. */
function zoomer(f, px, py) {
  if (vide()) return;
  const cx = px === undefined ? geo.W / 2 : px, cy = py === undefined ? geo.H / 2 : py, [x, y] = reel(cx, cy), z = Math.max(1, Math.min(60, zoom.z * f)), milX = (geo.W / 2 - geo.ox) / geo.k, milY = (geo.oy - geo.H / 2) / geo.k;
  if (z === 1) { toutVoir(); return; }
  const k = zoom.z / z;
  zoom = { z, x: x + (milX - x) * k, y: y + (milY - y) * k };
  afficherCentre();
}
function toutVoir() { zoom = { z: 1, x: 0, y: 0 }; if (!vide()) afficherCentre(); }
function voirMaximum() { const e = res.R.hors[grandeur] || res.R.hors.vm, i = Math.abs(e.max) >= Math.abs(e.min) ? e.imax : e.imin, n = res.R.m.noeuds[i]; zoom = { z: 6, x: n.x, y: n.y }; sonde = { x: n.x, y: n.y }; if (!valeursPiece(res.R, n.x, n.y)) sonde = null; message = null; afficherCentre(); afficherResultats(); }

/* ---------------- comparaison, boîtes, fichier ---------------- */
const critereB = () => ({ vm: res.R.nulle ? 0 : res.R.hors.vm.max, dep: res.R.ext.dep.max, masse: res.R.masse });
function comparerAB() {
  if (vide()) { signaler('Choisis d\'abord une forme ou un exemple.', 'info'); return; }
  if (fam() !== 'ela') { signaler('La comparaison A / B est faite pour l\'élasticité.', 'info'); return; }
  if (et.modes) { signaler('La comparaison A / B porte sur un calcul sous les charges : choisis « Déformation sous les charges ».', 'info'); return; }
  if (et.reference) { montrer('comparaison'); return; }
  lancerCalcul();
  if (!bon()) { signaler(res.R.message, 'info'); return; }
  const c = critereB();
  essayer(q => garderReferenceEf(q, Object.assign({ titre: et.titre || (et.forme ? FORMES_EF[et.forme.cle].nom : 'pièce'), sigmaE: et.materiau.sigmaE }, c)));
  signaler('Cette pièce est la pièce A. Modifie-la : elle sera B.', 'info');
}
function afficherComparaison() {
  const a = et.reference, b = critereB(), l = comparerCriteres([
    { nom: 'Von Mises maximale', a: a.vm, b: b.vm, sens: 'min', texte: v => frCourt(v, 4) + ' MPa', mieux: 'moins de contrainte' }, { nom: 'Déplacement maximal', a: a.dep, b: b.dep, sens: 'min', texte: v => frCourt(v, 4) + ' mm', mieux: 'plus rigide' }, { nom: 'Masse', a: a.masse, b: b.masse, sens: 'min', texte: v => frCourt(v, 4) + ' kg', mieux: 'plus légère' }
  ].concat(a.sigmaE > 0 && et.materiau.sigmaE > 0 ? [{ nom: 'Part de la limite', a: 100 * a.vm / a.sigmaE, b: 100 * b.vm / et.materiau.sigmaE, sens: 'min', texte: v => fr(Math.round(v)) + ' %', mieux: 'plus loin de la limite' }] : []));
  $('#pageTexte').replaceChildren(tableauAB(l, 'A : ' + a.titre, 'B : ' + (et.titre || (et.forme ? FORMES_EF[et.forme.cle].nom : 'pièce')), texteEcart, false), html('p', { class: 'bilanAB' }, bilanCriteres(l, 'A', 'B')), html('p', { class: 'centre' }, html('button', { type: 'button', id: 'oublierA', onclick: () => { vueE = 'modele'; essayer(q => garderReferenceEf(q, null)); } }, 'Oublier la pièce A')));
}
function boiteNouvelle() { ouvrirBoite({ id: 'nouvelle', titre: 'Nouvelle étude', corps: [champ('titre', 'Nom de l\'étude (facultatif)', '', undefined, { autofocus: true })], valider: bo => { const v = plaqueVide(); v.titre = bo.querySelector('[name=titre]').value.trim(); v.reference = et.reference; remplacer(v); } }); }
function boiteExemples() { const b = ouvrirBoite({ id: 'exemples', titre: 'Exemples', sansOK: true, corps: FAMILLES_EF.flatMap(([f, nf]) => [html('h3', { class: 'exemplesFamille' }, nf), html('div', { class: 'choixCarte' }, EXEMPLES_EF.map((q, i) => [q, i]).filter(([q]) => (q.famille || 'ela') === f).map(([q, i]) => html('button', { type: 'button', 'data-exemple': i, onclick: () => { b.close(); const e = q.creer(); e.reference = et.reference; remplacer(e); } }, html('strong', {}, q.nom), html('span', { class: 'aide' }, ' – ' + q.aide))))]) }); }
function nomFichier() { return (et.titre || 'piece').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'piece'; }
function deposer(blob, nom) { const url = URL.createObjectURL(blob), a = html('a', { href: url, download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
function enregistrer() {
  if (vide()) { signaler('Choisis d\'abord une forme ou un exemple.', 'info'); return; }
  const nom = nomFichier() + '-elements-finis.json';
  deposer(new Blob([versFichierEf(et)], { type: 'application/json' }), nom);
  garde = true;
  signaler('Étude enregistrée : ' + nom + ' (dossier Téléchargements).', 'info');
}
function copieImprimable(id) { const c = $(id).cloneNode(true); c.removeAttribute('id'); return c; }
function exporterPng() {
  if (vide()) { signaler('Choisis d\'abord une forme ou un exemple.', 'info'); return; }
  if ($('#zone').hidden) montrer('modele');
  const s = $('#dessin'), c = copieImprimable('#dessin'), l = s.clientWidth, h = s.clientHeight, a = s.querySelectorAll('*'), b = c.querySelectorAll('*'), fond = getComputedStyle(s).backgroundColor;
  a.forEach((q, i) => { const t = getComputedStyle(q); b[i].setAttribute('style', ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'visibility'].map(p => p + ':' + t.getPropertyValue(p)).join(';')); });
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', 2 * l); c.setAttribute('height', 2 * h);
  const image = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' })), nom = nomFichier() + '-elements-finis.png';
  image.onload = () => { const t = html('canvas', { width: 2 * l, height: 2 * h }), x = t.getContext('2d'); x.fillStyle = fond; x.fillRect(0, 0, t.width, t.height); x.drawImage(image, 0, 0); URL.revokeObjectURL(url); t.toBlob(q => { deposer(q, nom); signaler('Dessin enregistré : ' + nom + ' (dossier Téléchargements).', 'info'); }); };
  image.onerror = () => { URL.revokeObjectURL(url); signaler('Le dessin n\'a pas pu être exporté.'); };
  image.src = url;
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function contenuNotice() {
  if (res.R.famille) return noticeAutre();
  const R = res.R, m = et.materiau, petit = 1e-6 * (Math.abs(R.somme.Fx) + Math.abs(R.somme.Fy) + Math.abs(R.somme.Rx) + Math.abs(R.somme.Ry) + 1e-6), n = v => frCourt(Math.abs(v) < petit ? 0 : v, 5);
  return html('div', { class: 'notice' }, html('h1', {}, 'Notice – Éléments finis'), html('p', {}, (et.titre ? 'Étude : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Longueurs en mm.'), html('section', {}, html('h2', {}, 'Modèle'), decrirePlaque(et).map(t => html('p', {}, t)), html('p', {}, 'Matériau : ρ = ' + fr(m.rho) + ' kg/m³, α = ' + fr(m.alpha) + ' × 10⁻⁶/°C, limite ' + fr(m.sigmaE) + ' MPa. ' + (m.source ? 'Source : ' + m.source + '.' : 'Valeurs données par l\'utilisateur.'))),
    html('section', {}, html('h2', {}, 'Équilibre'), html('p', {}, (et.type === 'AXI' ? '' : 'Horizontal : charges ' + n(R.somme.Fx) + ' N, liaisons ' + n(R.somme.Rx) + ' N, somme ' + n(R.somme.Fx + R.somme.Rx) + ' N. ') + 'Vertical : charges ' + n(R.somme.Fy) + ' N, liaisons ' + n(R.somme.Ry) + ' N, somme ' + n(R.somme.Fy + R.somme.Ry) + ' N.' + (et.type === 'AXI' ? ' Forces sur le tour complet.' : (et.type === 'DP' ? ' Forces pour une tranche de 1 mm.' : '')))),
    html('section', {}, html('h2', {}, 'Résultats'), html('p', {}, phrasePlaque(et, R) + (lignesKt().length ? ' Kt = ' + lignesKt()[0][1] + ' (' + lignesKt()[0][2] + ').' : '') + (sonde && valeursPiece(R, sonde.x, sonde.y) ? ' Au point (' + fr(+sonde.x.toFixed(2)) + ' ; ' + fr(+sonde.y.toFixed(2)) + ') : ' + texteMohr(et, valeursPiece(R, sonde.x, sonde.y)) : '')), html('table', {}, html('tbody', {}, lignesPlaque(et, R).map(l => html('tr', {}, l.map(t => html('td', {}, t))))))),
    html('p', { class: 'aide' }, 'Hypothèses : ' + TYPES_EF[et.type].court + ', matériau élastique linéaire isotrope, petits déplacements. Méthode des éléments finis, triangles à 6 nœuds, contraintes lissées aux nœuds. Près d\'une force ou d\'un appui ponctuel, d\'un angle rentrant vif ou du bout d\'un encastrement, la contrainte théorique est infinie : ces zones ne comptent pas dans les maxima.'));
}
/** Notice de la thermique et des plaques. */
function noticeAutre() {
  const R = res.R, th = R.famille === 'th', m = th ? et.thermo : et.materiau;
  return html('div', { class: 'notice' }, html('h1', {}, 'Notice – Éléments finis'), html('p', {}, (et.titre ? 'Étude : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Longueurs en mm.'), html('section', {}, html('h2', {}, 'Modèle'), decrirePlaque(et).map(t => html('p', {}, t)), html('p', {}, (th ? 'Matériau : ρ = ' + fr(m.rho) + ' kg/m³, Cp = ' + fr(m.cp) + ' J/(kg·K). ' : 'Matériau : ρ = ' + fr(m.rho) + ' kg/m³, limite ' + fr(m.sigmaE) + ' MPa. ') + (m.source ? 'Source : ' + m.source + '.' : 'Valeurs données par l\'utilisateur.'))),
    html('section', {}, html('h2', {}, 'Résultats'), html('p', {}, phrasePlaque(et, R) + (sonde && valeursPiece(R, sonde.x, sonde.y) ? ' ' + texteSonde() : '')), html('table', {}, html('tbody', {}, lignesPlaque(et, R).map(l => html('tr', {}, l.map(t => html('td', {}, t))))))),
    html('p', { class: 'aide' }, hypotheses() + (th ? ' Triangles à 6 nœuds ; chaleur reçue par la pièce comptée positive.' : ' Triangles DKT ; moments par millimètre de largeur, négatifs quand la face du dessus est comprimée. Sous une force ou un appui ponctuel, le moment théorique est infini : ces zones ne comptent pas dans les maxima.')));
}
function editer() {
  if (vide()) { signaler('Choisis d\'abord une forme ou un exemple.', 'info'); return; }
  lancerCalcul();
  if (!bon()) { signaler(res.R.message, 'info'); return; }
  if ($('#zone').hidden) montrer('modele');
  ouvrirBoite({ id: 'notice', titre: 'Notice', large: true, sansOK: true, corps: [contenuNotice()], boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => { const z = $('#impression'); z.innerHTML = ''; z.append(copieImprimable('#dessin'), vueE === 'coupe' ? copieImprimable('#graphe') : '', contenuNotice()); window.print(); } }, 'Imprimer la notice')] });
}
function lireTout() {
  if (lectureEnCours()) { arreterLecture(); majLire(); return; }
  lireVoixHaute([$('#outil').innerText].concat(decrirePlaque(et), bon() ? [phrasePlaque(et, res.R)].concat(lignesPlaque(et, res.R).map(l => l[0] + ' : ' + l[1] + '.')) : [res ? res.R.message : '']), m => signaler(m, 'attention'), majLire);
}
function majLire() { const b = $('#b-lire'); if (b) b.textContent = lectureEnCours() ? 'Arrêter la lecture' : 'Lire'; }
function loupe() { if (vide()) return; basculerLoupe(); afficherCentre(); }
function annuler() { if (historique.peutAnnuler()) { historique.annuler(); message = null; actualiser(); garder(); annoncerTexte('Annulé'); } }
function retablir() { if (historique.peutRetablir()) { historique.retablir(); message = null; actualiser(); garder(); annoncerTexte('Rétabli'); } }

/* ---------------- souris et clavier ---------------- */
function position(ev) { const r = $('#dessin').getBoundingClientRect(); return [(ev.clientX - r.left) * geo.W / r.width, (ev.clientY - r.top) * geo.H / r.height]; }
const reel = (px, py) => [(px - geo.ox) / geo.k, (geo.oy - py) / geo.k];
function surGrille(px, py) { const a = v => +(Math.round(v / geo.pas) * geo.pas).toPrecision(9) || 0, [x, y] = reel(px, py); return [a(x), a(y)]; }
/** Applique l'outil actif au côté ou au point désigné. */
function appliquer(sur) {
  if (!sur) { signaler('Clique plus près d\'un côté ou d\'un point.', 'info'); return; }
  let neuf = true;
  if (outil.t === 'blocage') essayer(q => { neuf = poserBlocage(q, sur, outil.d, { ela: valeurs.v, th: valeurs.Tb }[fam()]); }, () => signaler((neuf ? 'Liaison posée : ' : 'Liaison remplacée : ') + texteBlocage(et, et.blocages.find(b => b.sur === sur)) + '.', 'info', true));
  else essayer(q => { neuf = poserCharge(q, outil.d, sur, et.type === 'AXI' ? Object.assign({}, valeurs, { Fx: 0 }) : valeurs); }, () => signaler((neuf ? 'Charge posée : ' : 'Charge remplacée : ') + texteCharge(et, et.charges.find(c => c.sur === sur && c.type === outil.d)) + '.', 'info', true));
}
function clic(ev) {
  if (glisse) return;
  const [px, py] = position(ev), [x, y] = reel(px, py), t = ev.target.closest && ev.target.closest('[data-sur]');
  if (vueE === 'carte' && bon()) { sonde = { x, y }; if (!valeursPiece(res.R, x, y)) sonde = null; message = null; afficherCentre(); afficherResultats(); return; }
  if (vueE !== 'modele') return;
  if (outil && outil.t === 'point') {
    const [gx, gy] = surGrille(px, py), c = et.contours[0];
    if (c.type === 'poly' && (c.pts.length < 3 || traceEnCours)) { traceEnCours = true; essayer(q => ajouterPointEf(q, 0, gx, gy)); return; }
    const o = ouInserer(et, x, y);
    if (!o || o.d * geo.k > 40) { signaler('Clique plus près d\'un côté.', 'info'); return; }
    // le point reste exactement sur le côté, au pas de la grille le long du côté
    const p = et.contours[o.k].pts, A = p[(o.rang - 1 + p.length) % p.length], B = p[o.rang % p.length], L = Math.hypot(B.x - A.x, B.y - A.y), s = Math.max(geo.pas / 2, Math.min(L - geo.pas / 2, Math.round(Math.hypot(o.x - A.x, o.y - A.y) / geo.pas) * geo.pas)), z = v => +v.toPrecision(10);
    essayer(q => ajouterPointEf(q, o.k, z(A.x + (B.x - A.x) * s / L), z(A.y + (B.y - A.y) * s / L), o.rang));
    return;
  }
  if (outil && outil.t === 'libre') { const [gx, gy] = surGrille(px, py); essayer(q => ajouterPointLibre(q, gx, gy)); return; }
  if (outil) { appliquer(t ? t.dataset.sur : proche(x, y)); return; }
  if (t) choisir(t.dataset.sur);
}
/** Support le plus proche d'un clic à côté (12 pixels au plus). */
function proche(x, y) { const o = ouInserer(et, x, y); if (!o || o.d * geo.k > 14) return null; const k = o.k + '-' + ((o.rang - 1 + et.contours[o.k].pts.length) % et.contours[o.k].pts.length) + 's'; return supportEf(et, k) ? k : null; }
function choisir(cle) {
  choisi = cle;
  const b = et.blocages.find(q => q.sur === cle), c = et.charges.find(q => q.sur === cle), s = supportEf(et, cle);
  if (b && etape !== 'charges') etape = 'liaisons'; else if (c) etape = 'charges';
  afficher();
  if (!s) return;
  const t = [s.nom.charAt(0).toUpperCase() + s.nom.slice(1), b ? 'liaison : ' + BLOCAGES_EF[b.d][1] : '', c ? 'charge : ' + texteCharge(et, c).split(',')[0] : ''].filter(Boolean).join(' ; ');
  signaler(t + (b || c ? '.' : '. Choisis une liaison ou une charge dans la liste, puis clique dessus.'), 'info');
}
function debutGlisse(ev) {
  const t = ev.target.closest && ev.target.closest('[data-point], [data-coupe]');
  if (ev.button !== 0) return;
  if (zoom.z > 1 && !t) { glisse = { d: { pan: 1 }, x: ev.clientX, y: ev.clientY, px: zoom.x, py: zoom.y, bouge: false, cadre: null }; return; }
  if (!t || outil || (vueE !== 'modele' && vueE !== 'coupe')) return;
  glisse = { d: t.dataset, x: ev.clientX, y: ev.clientY, bouge: false, cadre: geo.cadre };
}
function deplacement(d, x, y) { return q => (d.id ? deplacerPointLibre(q, +d.id, { x, y }) : modifierPointEf(q, +d.k, +d.i, { x, y })); }
function enGlisse(ev) {
  if (!glisse) return;
  if (!glisse.bouge && Math.hypot(ev.clientX - glisse.x, ev.clientY - glisse.y) < 5) return;
  glisse.bouge = true;
  if (glisse.d.pan) { const e = geo.W / $('#dessin').getBoundingClientRect().width / geo.k; zoom.x = glisse.px - (ev.clientX - glisse.x) * e; zoom.y = glisse.py + (ev.clientY - glisse.y) * e; dessiner(); return; }
  const [x, y] = surGrille(...position(ev));
  if (glisse.d.coupe) { coupe[glisse.d.coupe] = { x, y }; dessiner(); dessinerGraphe(); } else apercu(deplacement(glisse.d, x, y));
}
function finGlisse(ev) {
  if (!glisse) return;
  const g = glisse;
  if (!g.bouge) { glisse = null; return; }
  const [x, y] = surGrille(...position(ev));
  if (!g.d.coupe && !g.d.pan) essayer(deplacement(g.d, x, y));
  setTimeout(() => { glisse = null; afficher(); }, 0);
}
function arreterOutil() { outil = null; traceEnCours = false; afficher(); }
function clavier(ev) {
  if ($('#boite').open) return;
  if (clavierMenu(ev, fermerMenus, menuOuvert === null ? null : pas => ouvrirMenu((menuOuvert + pas + MENUS.length) % MENUS.length))) return;
  if (ev.key === 'Escape') { cacherBulle(); if (!$('#menu').hidden) { const o = origineMenu; fermerMenus(); if (o) o.focus(); } else if (outil) arreterOutil(); return; }
  if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) {
    if (ev.key.toLowerCase() === 'l') { loupe(); ev.preventDefault(); return; }
    if (ev.key === '+' || ev.key === '-' || ev.key === '0') { if (ev.key === '0') toutVoir(); else zoomer(ev.key === '+' ? 1.6 : 1 / 1.6); ev.preventDefault(); return; }
    if (ev.key.toLowerCase() === 'v') { lireTout(); ev.preventDefault(); return; }
    if (ev.target === $('#dessin') && clavierDessin(ev)) { ev.preventDefault(); return; }
    if (ev.target.parentElement === $('#menus') && ev.key === 'ArrowDown') { ev.preventDefault(); ouvrirMenu(Array.from($('#menus').children).indexOf(ev.target)); return; }
  }
  if (ev.target.dataset && ev.target.dataset.outilchamp && ev.key === 'Enter') { ev.preventDefault(); $('#dessin').focus({ preventScroll: true }); return; }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const k = ev.key.toLowerCase(), f = k === 'z' && !ev.shiftKey ? annuler : (k === 'y' || k === 'z' ? retablir : { s: enregistrer, o: ouvrir }[k]);
  if (f) { ev.preventDefault(); f(); }
}
/** Premier point de la sonde au clavier : le milieu du cadre s'il est dans la pièce, sinon le nœud le plus proche. */
function depart(b) { const c = { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; if (valeursPiece(res.R, c.x, c.y)) return c; const n = res.R.m.noeuds.reduce((a, q) => (Math.hypot(q.x - c.x, q.y - c.y) < Math.hypot(a.x - c.x, a.y - c.y) ? q : a)); return { x: n.x, y: n.y }; }
/** Flèches : passer d'un côté ou d'un point à l'autre ; Entrée : poser l'outil actif ; Maj + flèches : déplacer le point. */
function clavierDessin(ev) {
  if (vueE === 'carte' && bon() && /^Arrow/.test(ev.key)) { const b = geo.cadre, p = geo.pas, s = sonde || depart(b), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key], dedans = q => !!valeursPiece(res.R, q.x, q.y); let n = null;
    // on saute un trou ou une encoche ; au bord, la sonde reste où elle est
    for (let k = 1; k <= 40 && !n; k++) { const q = { x: s.x + d[0] * p * k, y: s.y + d[1] * p * k }; if (dedans(q)) n = q; }
    const bord = !n && dedans(s); sonde = n || s; message = null; afficherCentre(); afficherResultats(); annoncerTexte((bord ? 'Bord de la pièce. ' : '') + texteSonde()); return true; }
  const l = supports(et);
  if (!l.length || vueE !== 'modele') return false;
  const i = l.findIndex(s => s.cle === choisi), s = l[i];
  if (ev.shiftKey && /^Arrow/.test(ev.key) && s && s.genre === 'point') { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key], m = /^(\d+)-p(\d+)$/.exec(s.cle), x = s.x + d[0] * geo.pas, y = s.y + d[1] * geo.pas; essayer(deplacement(m ? { k: m[1], i: m[2] } : { id: s.cle.slice(2) }, x, y)); bulleSupport(); return true; }
  if (/^(Arrow|Home$|End$)/.test(ev.key)) { choisi = l[ev.key === 'Home' ? 0 : (ev.key === 'End' ? l.length - 1 : (i + (/Right|Down/.test(ev.key) ? 1 : -1) + l.length) % l.length)].cle; dessiner(); bulleSupport(); return true; }
  if ((ev.key === 'Enter' || ev.key === ' ') && s) { if (outil && (outil.t === 'blocage' || outil.t === 'charge')) appliquer(s.cle); else choisir(s.cle); return true; }
  if (ev.key === 'Delete' && s) { const o = et.charges.concat(et.blocages).filter(q => q.sur === s.cle); if (o.length) essayer(q => o.forEach(z => supprimerCharge(q, z.id))); return true; }
  return false;
}
function bulleSupport() { const s = choisi && supportEf(et, choisi); if (!s) return; const r = $('#dessin').getBoundingClientRect(), p = s.genre === 'point' ? s : pointArete(s.aretes[Math.floor(s.aretes.length / 2)], s.aretes.length > 1 ? 0 : 0.5), b = et.blocages.find(q => q.sur === s.cle), c = et.charges.filter(q => q.sur === s.cle), t = s.nom.charAt(0).toUpperCase() + s.nom.slice(1) + (s.genre === 'point' ? ', x = ' + fr(+s.x.toPrecision(6)) + ' mm, y = ' + fr(+s.y.toPrecision(6)) + ' mm' : '') + (b ? ', ' + BLOCAGES_EF[b.d][1] : '') + c.map(q => ', ' + texteCharge(et, q).split(',')[0]).join(''); annoncerTexte(t); montrerBulle(t, r.left + X(p.x) * r.width / geo.W, r.top + Y(p.y) * r.height / geo.H); viserLoupe(X(p.x), Y(p.y)); }

/* ---------------- démarrage ---------------- */
construire();
affichage.surChangement = () => afficher();
chargerReglages();
const zoneSvg = $('#dessin');
zoneSvg.addEventListener('click', clic);
zoneSvg.addEventListener('pointerdown', debutGlisse);
window.addEventListener('pointermove', enGlisse);
window.addEventListener('pointerup', finGlisse);
zoneSvg.addEventListener('mousemove', ev => { const q = ev.target.closest && ev.target.closest('[data-bulle]'), [x, y] = position(ev); viserLoupe(x, y); montrerBulle(q ? q.dataset.bulle : '', ev.clientX, ev.clientY); });
zoneSvg.addEventListener('mouseleave', cacherBulle);
zoneSvg.addEventListener('wheel', ev => { if (vide()) return; ev.preventDefault(); zoomer(ev.deltaY < 0 ? 1.25 : 1 / 1.25, ...position(ev)); }, { passive: false });
zoneSvg.addEventListener('focus', () => { if (auClavier && !vide() && vueE === 'modele') { const l = supports(et); if (!supportEf(et, choisi) && l.length) choisi = l[0].cle; dessiner(); bulleSupport(); } });
zoneSvg.addEventListener('blur', () => { cacherBulle(); if ($('#dessin .selection')) dessiner(); });
zoneSvg.addEventListener('contextmenu', ev => { ev.preventDefault(); if (outil) arreterOutil(); });
document.addEventListener('keydown', ev => { if (/^(Tab|Enter| |Home|End|Arrow.*)$/.test(ev.key)) auClavier = true; }, true);
document.addEventListener('pointerdown', () => { auClavier = false; }, true);
document.addEventListener('click', ev => { if (!ev.target.closest('#menu')) fermerMenus(); });
document.addEventListener('keydown', clavier);
$('#fichier').addEventListener('change', () => { const f = $('#fichier').files[0]; if (f) f.text().then(t => remplacer(depuisFichierEf(t))).catch(err => signaler(err.message)); });
window.addEventListener('resize', () => { disposer(); if (!$('#zone').hidden) { dessiner(); if (!$('#graphe').hasAttribute('hidden')) dessinerGraphe(); } });
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
actualiser();
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('ef', { nouvelle: boiteNouvelle, exemples: boiteExemples });
