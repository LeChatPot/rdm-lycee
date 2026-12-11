/* =====================================================================
   Page Ossatures 3D – nœuds dans l'espace, poutres, sections, liaisons,
   charges ; vue en perspective que l'on tourne ; déformée, diagrammes
   des efforts (N, TY, TZ, Mt, MfY, MfZ, σ), réactions. Comme RDM 7 –
   Ossatures, type « spatiale » ou « plancher ».
   ===================================================================== */
import { articlesModules } from '../interface/modules.js';
import { brancherAccueil } from '../interface/accueil.js';
import { $, html, svg, texteSvg } from '../interface/base.js';
import { ouvrirBoite, champ } from '../interface/boite.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from '../interface/affichage.js';
import { lireVoixHaute, arreterLecture, lectureEnCours } from '../interface/voix.js';
import { loupeOuverte, basculerLoupe, copierDessin, viserLoupe } from '../interface/loupe.js';
import { annoncerTexte, montrerBulle, cacherBulle, clavierMenu } from '../interface/aide_clavier.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, frCourt, pourChamp, lireNombre } from '../modele/nombres.js';
import { valeurSpatiale } from './calcul.js';
import { sectionSpatiale, PROFILES_3D } from './sections.js';
import {
  ossature3dVide, materiau3d, MATERIAUX_3D, LIAISONS_3D, NOMS_DDL, CHARGES_3D, TYPES_3D, FORMES_3D, EXEMPLES_3D, SECTIONS_3D, GRANDEURS_3D,
  ajouterNoeud3d, deplacerNoeud3d, supprimerNoeud3d, ajouterPoutre3d, supprimerPoutre3d, couperPoutre3d, modifierPoutre3d, definirSection3d, definirMateriau3d, definirType3d,
  poserLiaison3d, supprimer3d, poserCharge3d, choisirForme3d, resoudre3d, manque3d, phrase3d, lignes3d, texteLiaison3d, texteCharge3d, decrire3d, annoncer3d,
  versFichier3d, depuisFichier3d, MASSES_3D, poserMasse3d, texteMasse3d, noeud3d, poutre3d, numN, nomPoutre, longueur3d, valeur3d, propre3d, reference3d, flambement3d, modes3d, phraseFlambement3d, phraseModes3d
} from './etude.js';

const CLE_3D = 'rdm-lycee-ossatures-3d', historique = creerHistorique(ossature3dVide());
const VUES = [['modele', 'Modèle'], ['deformee', 'Déformée'], ['efforts', 'Efforts'], ['flambement', 'Flambement'], ['modes', 'Modes propres']];
const ETAPES = [['noeuds', '1. Nœuds'], ['poutres', '2. Poutres'], ['sections', '3. Sections'], ['materiau', '4. Matériau'], ['liaisons', '5. Liaisons'], ['charges', '6. Charges']];
const POINTS_DE_VUE = { perspective: ['Perspective', 35, 25], dessus: ['Dessus (plan xy)', 0, 90], face: ['Face (plan xz)', 0, 0], cote: ['Côté (plan yz)', 90, 0] };
const geo = { k: 1, ox: 0, oy: 0, W: 1, H: 1 };
let et = historique.courant(), res = null, vue = 'modele', etape = 'noeuds', outil = null, message = null, choisi = null, debut = null, grandeur = 'MfZ', sonde = null;
let cam = { az: 35, el: 25 }, zoom = 1, glisse = null, auClavier = false, garde = true, menuOuvert = null, origineMenu = null, brouillon = null, voirNumeros = true;
const valeurs = { Fx: 0, Fy: 0, Fz: -10000, Mx: 0, My: 0, Mz: 0, qx: 0, qy: 0, qz: -5000, d: 1, masse: 100 };
let ddlPerso = 'uvw';

function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function modifier(op) { const avant = et; historique.modifier(op); message = null; actualiser(); garder(); annoncerTexte(annoncer3d(avant, et)); }
function essayer(op, suite) { try { modifier(op); if (suite) suite(); return true; } catch (err) { signaler(err.message, 'erreur'); return false; } }
function garder() { if (!et.noeuds.length) return; try { stockage().setItem(CLE_3D, JSON.stringify({ date: Date.now(), etude: versFichier3d(et) })); garde = true; } catch (err) { garde = false; } }
function relire() { try { const o = JSON.parse(stockage().getItem(CLE_3D)); return o && { date: o.date, etude: depuisFichier3d(o.etude) }; } catch (err) { return null; } }
function signaler(texte, genre) { message = texte ? { texte, genre: genre || 'erreur' } : null; afficherMessage(); }
function remplacer(e) { modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); }); outil = null; choisi = null; debut = null; sonde = null; brouillon = null; vue = 'modele'; etape = 'noeuds'; zoom = 1; if (e.vue) cam = { az: e.vue.az, el: e.vue.el }; afficher(); }
const vide = () => !et.noeuds.length, bon = () => !!(res && res.R && res.R.ok);
/* ---------------- flambement et modes propres : calculés à la demande, gardés tant que l'étude ne change pas ---------------- */
let propre = null, modeChoisi = 0, animer = false, phase = 0, raf = 0;
const vuePropre = () => vue === 'flambement' || vue === 'modes';
function propreCalcul(k) {
  if (!propre || propre.cle !== res.cle) propre = { cle: res.cle };
  if (!propre[k]) { try { propre[k] = k === 'f' ? flambement3d(et, res.R) : modes3d(et); } catch (err) { propre[k] = { ok: false, message: 'Le calcul a échoué : ' + err.message }; } }
  return propre[k];
}
const resultatPropre = () => propreCalcul(vue === 'flambement' ? 'f' : 'm');
/** Animation de la forme, seulement si on la demande (case « Animer la forme »). */
function lancerAnimation() {
  cancelAnimationFrame(raf); raf = 0;
  if (!animer || !vuePropre()) { phase = 0; if (!vide() && vuePropre()) dessiner(); return; }
  let t0 = performance.now();
  const pas = t => { phase += (t - t0) / 1000 * 2 * Math.PI / 1.6; t0 = t; dessiner(); raf = requestAnimationFrame(pas); };
  raf = requestAnimationFrame(pas);
}

/* ---------------- calcul : à chaque modification ---------------- */
function calculer() {
  const cle = JSON.stringify([et.type, et.noeuds, et.poutres, et.liaisons, et.charges, et.masses, et.rotations, et.poids, et.timoshenko, et.materiau]);
  if (res && res.cle === cle) return;
  let R;
  try { R = resoudre3d(et); } catch (err) { R = { ok: false, message: 'Le calcul a échoué : ' + err.message }; }
  res = { cle, R }; sonde = null;
}
function actualiser() { et = historique.courant(); calculer(); afficher(); }
function apercu(op) { try { const e = JSON.parse(JSON.stringify(historique.courant())); op(e); et = e; message = null; calculer(); afficherCentre(); afficherResultats(); return true; } catch (err) { return false; } }
function revenir() { if (JSON.stringify(et) !== JSON.stringify(historique.courant())) { et = historique.courant(); calculer(); afficherCentre(); afficherResultats(); } }

/* ---------------- liste de gauche ---------------- */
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
    init = i.value; message = null; et = historique.courant(); calculer(); afficherCentre(); afficherResultats(); garder(); annoncerTexte(annoncer3d(avant, et) || nom + ' : ' + i.value);
  };
  const suivre = i => { clearTimeout(t); t = setTimeout(() => { const n = lireNombre(i.value); if (n !== null && isFinite(n) && i.isConnected) apercu(q => op(q, n)); }, 150); };
  return html('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: init, 'aria-label': nom, 'data-cle': cle, oninput: ev => suivre(ev.currentTarget), onchange: ev => valider(ev.currentTarget), onfocus: ev => ev.currentTarget.select(),
    onkeydown: ev => {
      const i = ev.currentTarget, d = { ArrowUp: pas, ArrowDown: -pas }[ev.key], n = lireNombre(i.value);
      if (ev.key === 'Enter') { valider(i); i.select(); } else if (ev.key === 'Escape') { clearTimeout(t); i.value = init; i.classList.remove('fautif'); message = null; revenir(); afficherMessage(); i.select(); ev.stopPropagation(); } else if (d && n !== null && isFinite(n)) { ev.preventDefault(); i.value = pourChamp(+(n + d).toPrecision(9)); suivre(i); }
    } });
}
function saisieOutil(k, nom, unite) { return html('label', { class: 'ligneChamp' }, html('span', {}, nom), html('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: pourChamp(valeurs[k]), 'data-cle': 'outil-' + k, 'data-outilchamp': k, onfocus: ev => ev.currentTarget.select(), oninput: ev => { const n = lireNombre(ev.currentTarget.value); ev.currentTarget.classList.toggle('fautif', n === null); if (n !== null) { valeurs[k] = n; afficherOutil(); } } }), html('span', { class: 'unite' }, unite)); }
const ligne = (nom, champ2, unite) => html('label', { class: 'ligneChamp' }, html('span', {}, nom), champ2, html('span', { class: 'unite' }, unite || ''));
const memeOutil = o => !!(outil && outil.t === o.t && outil.d === o.d);
const boutonOutil = (o, nom) => html('button', { type: 'button', 'data-outil': o.t + (o.d ? '-' + o.d : ''), class: 'outil3d' + (memeOutil(o) ? ' actif' : ''), 'aria-pressed': memeOutil(o), onclick: () => prendre(o) }, nom);
const retirer = (nom, f) => html('button', { type: 'button', class: 'retirer', title: 'Supprimer : ' + nom, 'aria-label': 'Supprimer : ' + nom, onclick: f }, '×');
const caseACocher = (id, nom, coche, f) => html('label', { class: 'ligneChamp' }, html('span', {}, nom), html('input', { type: 'checkbox', id, checked: coche, onchange: ev => f(ev.currentTarget.checked) }));
function afficherListe() {
  const z = $('#listes');
  z.innerHTML = '';
  if (vide()) { z.append(html('p', { class: 'aide' }, 'Choisis une forme ou un exemple, ou place tes nœuds un par un.'), html('button', { type: 'button', id: 'b-noeud0', onclick: boiteNoeud }, 'Ajouter un nœud')); return; }
  if (vue === 'efforts' && bon()) { listeEfforts(z); return; }
  if (vuePropre()) { listePropre(z); return; }
  z.append(html('div', { class: 'etapes', role: 'group', 'aria-label': 'Étapes' }, ETAPES.map(([k, n]) => html('button', { type: 'button', 'data-etape': k, class: k === etape ? 'actif' : '', 'aria-pressed': k === etape, onclick: () => { etape = k; outil = null; debut = null; if (vue !== 'modele') vue = 'modele'; afficher(); } }, n))));
  ({ noeuds: listeNoeuds, poutres: listePoutres, sections: listeSections, materiau: listeMateriau, liaisons: listeLiaisons, charges: listeCharges })[etape](z);
}
function listeNoeuds(z) {
  z.append(html('h2', {}, 'Type d\'ossature'), html('div', { class: 'choixCarte' }, Object.keys(TYPES_3D).map(k => html('button', { type: 'button', 'data-type': k, class: k === et.type ? 'actif' : '', 'aria-pressed': k === et.type, onclick: () => essayer(q => definirType3d(q, k)) }, TYPES_3D[k].nom))), html('p', { class: 'aide' }, TYPES_3D[et.type].aide));
  const c = et.type === 'plancher' ? ['x', 'y'] : ['x', 'y', 'z'];
  z.append(html('table', { class: 'points' }, html('caption', {}, 'Nœuds (coordonnées en m)'), html('thead', {}, html('tr', {}, ['n°'].concat(c, ['']).map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, et.noeuds.map((n, i) => html('tr', { class: choisi && choisi.id === n.id ? 'choisi' : '' }, html('th', { scope: 'row' }, String(i + 1)), c.map(q => html('td', {}, saisie('n' + n.id + q, n[q], 'Nœud ' + (i + 1) + ', ' + q + ' en mètres', (e, v) => deplacerNoeud3d(e, n.id, { [q]: v }), 0.5))), html('td', {}, retirer('nœud ' + (i + 1), () => essayer(q => supprimerNoeud3d(q, n.id)))))))));
  z.append(html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'b-noeud', onclick: boiteNoeud }, 'Ajouter un nœud'), html('button', { type: 'button', id: 'b-formes', onclick: boiteFormes }, 'Formes toutes faites')), html('p', { class: 'aide' }, 'z est vertical, vers le haut. Un nœud se place aussi au milieu d\'une poutre (étape Poutres).'));
}
function listePoutres(z) {
  z.append(html('h2', {}, 'Créer des poutres'), html('div', { class: 'choixCarte' }, boutonOutil({ t: 'poutre' }, 'Poutre : clique deux nœuds'), boutonOutil({ t: 'couper' }, 'Nœud au milieu d\'une poutre')), html('p', { class: 'aide' }, 'Le premier nœud cliqué est l\'origine : l\'axe X de la poutre va de l\'origine vers l\'extrémité.'));
  if (!et.poutres.length) return;
  z.append(html('table', { class: 'points' }, html('caption', {}, 'Poutres'), html('thead', {}, html('tr', {}, ['', 'L (m)', 'Rotule départ', 'Rotule arrivée', ''].map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, et.poutres.map(p => html('tr', { class: choisi && choisi.id === p.id ? 'choisi' : '' }, html('th', { scope: 'row' }, nomPoutre(et, p)), html('td', { class: 'texte' }, frCourt(longueur3d(et, p), 4)),
      ['rotA', 'rotB'].map(k => html('td', {}, html('input', { type: 'checkbox', 'data-cle': p.id + k, checked: p[k], 'aria-label': (k === 'rotA' ? 'Rotule au départ' : 'Rotule à l\'arrivée') + ' de la poutre ' + nomPoutre(et, p), onchange: ev => { const v = ev.currentTarget.checked; essayer(q => modifierPoutre3d(q, p.id, { [k]: v })); } }))),
      html('td', {}, retirer('poutre ' + nomPoutre(et, p), () => essayer(q => supprimerPoutre3d(q, p.id)))))))));
  z.append(html('p', { class: 'aide' }, 'Rotule : la poutre peut tourner librement à ce bout. Une barre de treillis a une rotule à chaque bout.'));
}
/** Section en cours de choix (appliquée ensuite à toutes les poutres ou à celles que l'on clique). */
function champsSection(d) {
  const t = SECTIONS_3D[d.type];
  if (d.type === 'profil') return [html('label', { class: 'ligneChamp' }, html('span', {}, 'Profilé'), html('select', { id: 'profil', 'aria-label': 'Profilé', onchange: ev => { brouillon = { type: 'profil', nom: ev.currentTarget.value }; afficherListe(); } }, Object.keys(PROFILES_3D).map(k => html('option', { value: k, selected: k === d.nom }, k))))];
  return t.champs.map(([k, nom, u]) => ligne(nom, html('input', { type: 'text', inputmode: 'decimal', value: pourChamp(d[k]), 'data-cle': 'sec-' + k, 'aria-label': nom + ' en ' + (u || 'millimètres'), onfocus: ev => ev.currentTarget.select(), oninput: ev => { const n = lireNombre(ev.currentTarget.value); const bon = n !== null && (k === 'Iw' ? n >= 0 : n > 0); ev.currentTarget.classList.toggle('fautif', !bon); if (bon) brouillon[k] = n; } }), u || 'mm'));
}
const DEFAUTS_SECTION = { rect: { h: 200, b: 100 }, carre: { c: 100 }, rond: { D: 60 }, rond_creux: { D: 60.3, t: 4 }, rect_creux: { h: 200, b: 100, t: 6 }, carre_creux: { c: 100, t: 5 }, profil: { nom: 'IPE 200' }, quelconque3d: { A: 50, Iy: 500, Iz: 2000, J: 20, Iw: 0 } };
function listeSections(z) {
  if (!brouillon) brouillon = JSON.parse(JSON.stringify(et.section));
  let desc = ''; try { desc = sectionSpatiale(brouillon).description; } catch (err) { desc = err.message; }
  z.append(html('h2', {}, 'Choisir une section'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Forme'), html('select', { id: 'typeSection', 'aria-label': 'Forme de la section', onchange: ev => { const t = ev.currentTarget.value; brouillon = Object.assign({ type: t }, DEFAUTS_SECTION[t]); afficherListe(); } }, Object.keys(SECTIONS_3D).map(k => html('option', { value: k, selected: k === brouillon.type }, SECTIONS_3D[k].nom)))),
    ...champsSection(brouillon), html('p', { class: 'aide' }, desc),
    html('div', { class: 'choixCarte' }, html('button', { type: 'button', id: 'b-sectionToutes', onclick: () => essayer(q => definirSection3d(q, brouillon), () => signaler('Section donnée à toutes les poutres : ' + sectionSpatiale(brouillon).description + '.', 'info')) }, 'Donner à toutes les poutres'), boutonOutil({ t: 'section' }, 'Donner aux poutres que je clique')));
  if (et.poutres.length) z.append(html('table', { class: 'points' }, html('caption', {}, 'Sections et orientation'), html('thead', {}, html('tr', {}, ['', 'Section', 'φ (°)'].map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, et.poutres.map(p => { let s = ''; try { s = sectionSpatiale(p.section).description.split(' (')[0]; } catch (err) { s = '?'; } return html('tr', { class: choisi && choisi.id === p.id ? 'choisi' : '' }, html('th', { scope: 'row' }, nomPoutre(et, p)), html('td', { class: 'texte' }, s), html('td', {}, saisie('phi' + p.id, p.phi || 0, 'Angle φ de la poutre ' + nomPoutre(et, p) + ' en degrés', (q, v) => modifierPoutre3d(q, p.id, { phi: v }), 90))); }))));
  z.append(html('p', { class: 'aide' }, 'La hauteur h est portée par l\'axe Y de la poutre ; Y est vertical pour une poutre horizontale. φ = 90° couche la section (comme « Orienter une poutre » dans RDM 7).'),
    caseACocher('timoshenko', 'Effort tranchant compté (Timoshenko)', et.timoshenko, v => essayer(q => { q.timoshenko = v; })), html('p', { class: 'aide' }, 'Utile pour les poutres courtes et épaisses. Possible pour les rectangles, les carrés et les profilés.'));
}
function listeMateriau(z) {
  const m = et.materiau, c = (k, nom, unite, pas) => ligne(nom, saisie('m-' + k, m[k] || 0, nom, (q, v) => definirMateriau3d(q, k, v), pas), unite);
  z.append(html('h2', {}, 'Matériau de toutes les poutres'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Bibliothèque'), html('select', { id: 'materiau', 'aria-label': 'Matériau', onchange: ev => { const v = ev.currentTarget.value; if (v) essayer(q => definirMateriau3d(q, 'code', v)); } }, [html('option', { value: '', selected: !m.code }, m.code ? 'Choisir…' : m.nom)].concat(MATERIAUX_3D.map(k => html('option', { value: k, selected: m.code === k }, materiau3d(k).nom))))),
    c('E', 'Module de Young E', 'MPa', 1000), c('G', 'Module de cisaillement G', 'MPa', 1000), c('rho', 'Masse volumique ρ', 'kg/m³', 50), c('sigmaE', 'Limite (résistance)', 'MPa', 5), m.sigmaE ? '' : html('p', { class: 'aide' }, 'Pas de limite donnée : la contrainte n\'est pas comparée.'),
    html('p', { class: 'aide' }, (m.source ? 'Source : ' + m.source + '.' : 'Valeurs données par toi.') + (m.indicatif ? ' Valeur indicative.' : '') + ' G sert à la torsion.'));
}
function listeLiaisons(z) {
  z.append(html('h2', {}, 'Poser une liaison'), html('div', { class: 'choixCarte' }, Object.keys(LIAISONS_3D).map(k => boutonOutil({ t: 'liaison', d: k }, LIAISONS_3D[k].nom)).concat([boutonOutil({ t: 'liaison', d: 'perso' }, 'Autre liaison (je choisis)')])));
  if (outil && outil.t === 'liaison' && outil.d === 'perso') z.append(html('fieldset', { class: 'reglage' }, html('legend', {}, 'Mouvements bloqués'), 'uvwxyz'.split('').map(k => html('label', { class: 'ligneChamp' }, html('span', {}, NOMS_DDL[k]), html('input', { type: 'checkbox', 'data-ddl': k, checked: ddlPerso.indexOf(k) >= 0, onchange: ev => { ddlPerso = 'uvwxyz'.split('').filter(q => (q === k ? ev.currentTarget.checked : ddlPerso.indexOf(q) >= 0)).join(''); afficherOutil(); } })))));
  else if (outil && outil.t === 'liaison') z.append(html('p', { class: 'aide' }, LIAISONS_3D[outil.d].nom + ' : ' + LIAISONS_3D[outil.d].aide + '.'));
  z.append(html('p', { class: 'aide' }, 'Choisis la liaison, puis clique sur un nœud. Un nouveau clic sur le même nœud remplace la liaison.' + (et.type === 'plancher' ? ' Plancher : les mouvements dans le plan sont déjà bloqués partout.' : '')));
  if (et.liaisons.length) z.append(html('h2', {}, 'Liaisons posées'), html('ul', { class: 'poses' }, et.liaisons.map(l => html('li', {}, html('span', {}, 'Nœud ' + numN(et, l.noeud) + ' : ' + texteLiaison3d(l)), retirer('liaison du nœud ' + numN(et, l.noeud), () => essayer(q => supprimer3d(q, l.id)))))));
}
function listeCharges(z) {
  const o = outil && outil.t === 'charge' ? CHARGES_3D[outil.d] : null, plan = et.type === 'plancher';
  z.append(html('h2', {}, 'Poser une charge'), html('div', { class: 'choixCarte' }, Object.keys(CHARGES_3D).map(k => boutonOutil({ t: 'charge', d: k }, CHARGES_3D[k].nom))));
  if (o) z.append(...o.champs.filter(c => !plan || ['Fz', 'Mx', 'My', 'qz', 'd'].indexOf(c[0]) >= 0).map(c => saisieOutil(c[0], c[1], c[2])), html('p', { class: 'aide' }, o.aide + ' Un nouveau clic au même endroit remplace la charge.'));
  z.append(caseACocher('poids', 'Poids propre (g = 10 m/s²)', et.poids, v => essayer(q => { q.poids = v; })));
  z.append(html('h2', {}, 'Masses (modes propres seulement)'), html('div', { class: 'choixCarte' }, Object.keys(MASSES_3D).map(k => boutonOutil({ t: 'masse', d: k }, MASSES_3D[k].nom))));
  if (outil && outil.t === 'masse') z.append(saisieOutil('masse', 'Masse', MASSES_3D[outil.d].unite), html('p', { class: 'aide' }, MASSES_3D[outil.d].aide + ' Elle compte pour les vibrations, pas pour les efforts : pour qu\'elle pèse, pose aussi une charge.'));
  if ((et.masses || []).length) z.append(html('h2', {}, 'Masses posées'), html('ul', { class: 'poses' }, et.masses.map(c => html('li', {}, html('span', {}, texteMasse3d(et, c)), retirer(texteMasse3d(et, c), () => essayer(q => supprimer3d(q, c.id)))))));
  if (et.charges.length) z.append(html('h2', {}, 'Charges posées'), html('ul', { class: 'poses' }, et.charges.map(c => html('li', {}, html('span', {}, texteCharge3d(et, c)), retirer(texteCharge3d(et, c), () => essayer(q => supprimer3d(q, c.id)))))));
}
function listePropre(z) {
  const q = resultatPropre(), fl = vue === 'flambement';
  z.append(html('h2', {}, fl ? 'Modes de flambement' : 'Modes propres'), html('div', { class: 'choixCarte' }, q.modes.map((m, i) => html('button', { type: 'button', 'data-mode': i, class: i === modeChoisi ? 'actif' : '', 'aria-pressed': i === modeChoisi, onclick: () => { modeChoisi = i; afficher(); } }, 'Mode ' + (i + 1) + ' : ' + (fl ? 'λ = ' + frCourt(m.lambda, 4) : (m.rigide ? 'mouvement libre' : frCourt(m.f, 4) + ' Hz'))))),
    caseACocher('animer', 'Animer la forme', animer, v => { animer = v; lancerAnimation(); }),
    fl ? html('div', {}, html('h2', {}, 'Hypothèse'), html('div', { class: 'choixCarte' }, [['moderees', 'Rotations modérées'], ['petites', 'Petites rotations']].map(([k, n]) => html('button', { type: 'button', 'data-rotations': k, class: (et.rotations || 'moderees') === k ? 'actif' : '', 'aria-pressed': (et.rotations || 'moderees') === k, onclick: () => essayer(e => { e.rotations = k; }) }, n))), html('p', { class: 'aide' }, 'Elles ne changent que le déversement sous des couples appliqués. Rotations modérées : le couple suit la section qui tourne (RDM 7 les propose aussi).')) : '',
    html('p', { class: 'aide' }, fl ? 'λ multiplie toutes les charges posées. La forme montre comment l\'ossature se dérobe : son ampleur n\'a pas de sens.' : 'Les poutres vibrent sous leur propre masse (masse volumique du matériau), sans les charges. La forme montre le mouvement : son ampleur n\'a pas de sens.'));
}
function listeEfforts(z) {
  z.append(html('h2', {}, 'Afficher'), html('div', { class: 'choixCarte' }, Object.keys(GRANDEURS_3D).filter(k => k !== 'sigma' || res.R.sMax).filter(k => et.type !== 'plancher' || ['N', 'TY', 'MfY'].indexOf(k) < 0).map(k => html('button', { type: 'button', 'data-grandeur': k, class: k === grandeur ? 'actif' : '', 'aria-pressed': k === grandeur, onclick: () => { grandeur = k; afficher(); } }, GRANDEURS_3D[k][0]))),
    html('p', { class: 'aide' }, 'Le diagramme est tracé dans le plan de l\'axe ' + GRANDEURS_3D[grandeur][3] + ' de chaque poutre. Trait plein : valeur positive ; tirets : négative. Clique sur une poutre pour lire les valeurs en un point.'));
}

/* ---------------- barres et menus ---------------- */
const BARRE = [
  ['nouvelle', 'Nouvelle étude', boiteNouvelle], ['ouvrir', 'Ouvrir', ouvrir], ['exemples', 'Exemples', boiteExemples], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler, 'Ctrl+Z'], ['retablir', 'Rétablir', retablir, 'Ctrl+Y'], null,
  ['zoomplus', 'Zoom +', () => zoomer(1.4), 'Touche +, ou molette'], ['zoommoins', 'Zoom −', () => zoomer(1 / 1.4), 'Touche −, ou molette'], ['tout', 'Tout voir', toutVoir, 'Touche 0'], null,
  ['perspective', 'Perspective', () => pointDeVue('perspective')], ['dessus', 'Dessus', () => pointDeVue('dessus')], ['face', 'Face', () => pointDeVue('face')], ['cote', 'Côté', () => pointDeVue('cote')], ['tourner', 'Tourner', () => tourner(30, 0), 'Tourner de 30° (Maj et flèches, ou glisser dans le dessin)'], null,
  ['lire', 'Lire', lireTout, 'Lire à voix haute (touche V)'], ['loupe', 'Loupe', loupe, 'Loupe (touche L)']
];
const MENUS = [
  ['Fichier', () => [['Nouvelle étude', boiteNouvelle], ['Ouvrir…', ouvrir], ['Exemples…', boiteExemples], ['Formes toutes faites…', boiteFormes], ['Reprendre la dernière étude', () => { const s = relire(); if (s) remplacer(s.etude); else signaler('Aucune étude gardée sur cet ordinateur.', 'info'); }], ['Enregistrer', enregistrer, 'Ctrl+S'], ['Éditer la notice', editer]]],
  ['Modéliser', () => ETAPES.map(([k, n]) => [n, () => { vue = 'modele'; etape = k; outil = null; afficher(); }])],
  ['Résultats', () => VUES.slice(1).map(([k, n]) => [n, () => montrer(k)])],
  ['Affichage', () => Object.keys(POINTS_DE_VUE).map(k => [POINTS_DE_VUE[k][0], () => pointDeVue(k)]).concat([['Zoom +', () => zoomer(1.4), '+'], ['Zoom −', () => zoomer(1 / 1.4), '−'], ['Tout voir', toutVoir, '0'], ['Numéros des nœuds', () => { voirNumeros = !voirNumeros; afficherCentre(); }, '', voirNumeros], ['Lecture facilitée', () => { if (affichage.reg.facile) reglagesParDefaut(); else changerReglages(D.reglagesFaciles()); }, '', affichage.reg.facile], ['Réglages d\'affichage…', boiteReglages], ['Réglages par défaut', reglagesParDefaut], ['Lire à voix haute', lireTout, 'V'], ['Loupe', loupe, 'L', loupeOuverte()]])]
];
MENUS.push(['Modules', () => articlesModules('ossature3d')]);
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
    if (v === 'flambement' || v === 'modes') { const q = propreCalcul(v === 'flambement' ? 'f' : 'm'); if (!q.ok) { signaler(q.message, 'info'); return; } modeChoisi = 0; }
    else if (!bon()) { signaler(res.R.message, 'info'); return; }
  }
  vue = v; message = null; outil = null; debut = null; sonde = null;
  if (v === 'efforts' && et.type === 'plancher' && ['N', 'TY', 'MfY'].indexOf(grandeur) >= 0) grandeur = 'MfZ';
  afficher();
}
function prendre(o) { outil = memeOutil(o) ? null : o; debut = null; message = null; vue = 'modele'; afficher(); if (outil && auClavier) { const c = $('[data-outilchamp]'); (c && outil.t === 'charge' ? c : $('#dessin')).focus({ preventScroll: true }); } }
function arreterOutil() { outil = null; debut = null; afficher(); }

/* ---------------- affichage ---------------- */
function disposer() { const r = innerWidth / parseFloat(getComputedStyle($('#listes')).fontSize); document.body.classList.toggle('deuxColonnes', r < 72 && r >= 38); document.body.classList.toggle('uneColonne', r < 38); }
function afficher() {
  if (vue !== 'modele' && !(vuePropre() ? resultatPropre().ok : bon())) vue = 'modele';
  if (vuePropre() && modeChoisi >= resultatPropre().modes.length) modeChoisi = 0;
  if (raf && !vuePropre()) { cancelAnimationFrame(raf); raf = 0; phase = 0; }
  if (animer && vuePropre() && !raf) lancerAnimation();
  disposer();
  const fo = document.activeElement, cle = fo && fo.dataset && (fo.dataset.cle ? '[data-cle="' + fo.dataset.cle + '"]' : (fo.dataset.outil ? '[data-outil="' + fo.dataset.outil + '"]' : (fo.dataset.etape ? '[data-etape="' + fo.dataset.etape + '"]' : (fo.dataset.grandeur ? '[data-grandeur="' + fo.dataset.grandeur + '"]' : ''))));
  afficherListe(); afficherCentre(); afficherResultats();
  if (cle && !document.contains(fo)) { const q = $(cle); if (q) q.focus({ preventScroll: true }); }
}
function texteOutil() {
  const v = valeurs, t = outil.t;
  if (t === 'poutre') return debut ? 'origine : nœud ' + numN(et, debut) + '. Clique le nœud d\'arrivée.' : 'clique le nœud de départ.';
  if (t === 'couper') return 'clique sur la poutre à couper en son milieu.';
  if (t === 'section') return 'section ' + sectionSpatiale(brouillon).description.split(' (')[0] + ' : clique sur une poutre.';
  if (t === 'masse') return 'masse ' + fr(v.masse) + ' ' + MASSES_3D[outil.d].unite + ' : clique sur ' + (outil.d === 'noeud' ? 'un nœud.' : 'une poutre.');
  if (t === 'liaison') return (outil.d === 'perso' ? 'bloque ' + (ddlPerso.split('').map(k => NOMS_DDL[k]).join(', ') || 'rien') : LIAISONS_3D[outil.d].nom.toLowerCase()) + ' : clique sur un nœud.';
  const c = CHARGES_3D[outil.d], plan = et.type === 'plancher', l = c.champs.filter(q => q[0] === 'd' || (v[q[0]] && (!plan || ['Fz', 'Mx', 'My', 'qz'].indexOf(q[0]) >= 0))).map(q => q[0] + ' = ' + fr(v[q[0]]) + ' ' + q[2]);
  return (l.length ? l.join(', ') : 'toutes les composantes sont nulles') + ' : clique sur ' + (c.sur === 'noeud' ? 'un nœud.' : 'une poutre.');
}
const nomOutil = () => (outil.t === 'charge' ? CHARGES_3D[outil.d].nom.toLowerCase() : outil.t === 'masse' ? MASSES_3D[outil.d].nom.toLowerCase() : { poutre: 'nouvelle poutre', couper: 'nœud au milieu', section: 'section', liaison: 'liaison' }[outil.t]);
function afficherOutil() {
  const o = $('#outil');
  o.classList.toggle('actif', !!outil); o.replaceChildren();
  if (outil) o.append(html('strong', {}, 'Outil : ' + nomOutil()), ' – ' + texteOutil() + ' ', html('span', { class: 'fin' }, 'Échap ou clic droit pour arrêter.'), html('button', { type: 'button', id: 'arreter', onclick: arreterOutil }, 'Arrêter'));
  else o.append(vide() ? 'Choisis une forme ou un exemple.' : (vuePropre() ? 'Choisis le mode dans la liste. Glisse dans le dessin pour tourner la vue.' : vue === 'efforts' ? 'Clique sur une poutre pour lire les efforts en un point. Glisse dans le dessin pour tourner la vue.' : (vue === 'deformee' ? 'Déformée à jour. Glisse dans le dessin pour tourner la vue.' : 'Suis les étapes, de 1 à 6. Glisse dans le dessin pour tourner la vue ; le calcul se fait tout seul.')));
}
function afficherCentre() {
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Ossatures 3D';
  $('#titre').textContent = et.titre;
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  ['zoomplus', 'zoommoins', 'tout', 'perspective', 'dessus', 'face', 'cote', 'tourner'].forEach(k => { $('#b-' + k).disabled = vide(); });
  $('#b-loupe').classList.toggle('actif', loupeOuverte()); $('#b-loupe').setAttribute('aria-pressed', loupeOuverte());
  majLire();
  document.querySelectorAll('#onglets button').forEach(q => { q.classList.toggle('actif', q.dataset.vue === vue); q.setAttribute('aria-selected', q.dataset.vue === vue); });
  $('#onglets').hidden = vide(); $('#galerie').hidden = !vide(); $('#zone').hidden = vide();
  if (vide()) galerie();
  afficherOutil(); afficherMessage();
  if (!vide()) dessiner();
}
function afficherMessage() {
  const m = $('#message');
  let t = '', g = '';
  if (message) { t = message.texte; g = message.genre; } else if (vide()) { t = ''; } else if (vuePropre() && resultatPropre().ok) { t = vue === 'flambement' ? phraseFlambement3d(resultatPropre()) : phraseModes3d(resultatPropre()); g = 'ok'; } else if (!res.R.ok) { t = res.R.message; g = res.R.manque ? 'info' : 'attention'; } else if (sonde && vue === 'efforts') { t = texteSonde(); g = 'ok'; } else { t = phrase3d(et, res.R); g = 'ok'; }
  m.textContent = t; m.className = g; m.hidden = !t;
  const s = vide() && !message && relire();
  if (s) { m.hidden = false; m.className = 'info'; m.append('Étude gardée sur cet ordinateur : ' + (s.etude.titre || 'sans nom') + ' (' + new Date(s.date).toLocaleDateString('fr-FR') + '). ', html('button', { type: 'button', id: 'reprendre', onclick: () => remplacer(s.etude) }, 'Reprendre'), ' ', html('button', { type: 'button', id: 'oublier', onclick: () => { try { stockage().removeItem(CLE_3D); } catch (err) { /* rien */ } afficher(); } }, 'Effacer')); }
}
function valeursSonde() { return valeurSpatiale(res.R, sonde.i, sonde.x); }
function texteSonde() {
  const p = et.poutres[sonde.i], v = valeursSonde(), f = q => frCourt(propre3d(res.R, q, v[q]), 4);
  return 'Poutre ' + nomPoutre(et, p) + ', à ' + frCourt(sonde.x, 3) + ' m de ' + numN(et, p.a) + ' : N = ' + f('N') + ' N, TY = ' + f('TY') + ' N, TZ = ' + f('TZ') + ' N, Mt = ' + f('Mt') + ' N·m, MfY = ' + f('MfY') + ' N·m, MfZ = ' + f('MfZ') + ' N·m' + (res.R.sMax ? ', σ de ' + frCourt(v.sMin / 1e6, 4) + ' à ' + frCourt(v.sMax / 1e6, 4) + ' MPa' : '') + ', déplacement ' + frCourt(Math.hypot(v.ug, v.vg, v.wg) * 1e3, 4) + ' mm.';
}
function afficherResultats() {
  const z = $('#resultats');
  z.hidden = vide();
  if (z.hidden) return;
  z.replaceChildren(html('h2', {}, 'Résultats'));
  if (vuePropre() && resultatPropre().ok) { z.append(...resultatsPropres()); if (affichage.reg.facile) z.append(html('h2', {}, 'Description'), html('ul', {}, decrire3d(et).map(t => html('li', {}, t)))); return; }
  if (!res.R.ok) z.append(html('p', {}, res.R.message));
  else {
    if (sonde && vue === 'efforts') { const v = valeursSonde(), p = et.poutres[sonde.i]; z.append(html('h3', {}, 'Poutre ' + nomPoutre(et, p) + ', x = ' + frCourt(sonde.x, 3) + ' m'), html('table', {}, html('tbody', {}, Object.keys(GRANDEURS_3D).filter(k => k !== 'sigma').map(k => html('tr', {}, html('th', { scope: 'row' }, GRANDEURS_3D[k][0]), html('td', {}, frCourt(propre3d(res.R, k, v[k]), 4) + ' ' + GRANDEURS_3D[k][1])))))); }
    z.append(html('table', {}, html('tbody', {}, lignes3d(et, res.R).map(l => html('tr', {}, html('th', { scope: 'row' }, l[0], l[2] ? html('em', {}, ' ' + l[2]) : ''), html('td', {}, l[1]))))));
    if (vue === 'efforts') z.append(tableauEfforts());
    z.append(html('p', { class: 'aide' }, hypotheses()));
  }
  if (affichage.reg.facile) z.append(html('h2', {}, 'Description'), html('ul', {}, decrire3d(et).map(t => html('li', {}, t))));
}
/** Tableaux du flambement (coefficients, poutres comprimées) ou des modes propres (fréquences). */
function resultatsPropres() {
  const q = resultatPropre(), f = v => frCourt(v, 4), fl = vue === 'flambement', l = [];
  l.push(html('table', { id: 'tableauModes' }, html('caption', {}, fl ? 'Coefficients critiques' : 'Fréquences propres'), html('thead', {}, html('tr', {}, (fl ? ['Mode', 'λ'] : ['Mode', 'f (Hz)', 'Période (s)']).map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, q.modes.map((m, i) => html('tr', { class: i === modeChoisi ? 'choisi' : '' }, html('th', { scope: 'row' }, String(i + 1)), fl ? html('td', {}, f(m.lambda)) : [html('td', {}, m.rigide ? 'libre' : f(m.f)), html('td', {}, m.rigide ? '–' : frCourt(1 / m.f, 3))])))));
  const comprimees = fl && q.poutres.some(Boolean);
  if (fl && !comprimees) l.push(html('p', {}, 'Aucune poutre n\'est comprimée : l\'instabilité vient des moments. Les poutres se couchent sur le côté en tournant sur elles-mêmes : c\'est le déversement.'));
  if (comprimees) l.push(html('table', { id: 'tableauFlambement' }, html('caption', {}, 'Poutres comprimées (mode 1)'), html('thead', {}, html('tr', {}, ['Poutre', 'N (N)', 'Ncr (N)', 'Lk (m)', 'Lk / L'].map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, et.poutres.map((p, i) => { const x = q.poutres[i]; return x ? html('tr', {}, html('th', { scope: 'row' }, nomPoutre(et, p)), html('td', {}, f(x.N)), html('td', {}, x.Ncr ? f(-x.Ncr) : '–'), html('td', {}, x.Lk ? f(x.Lk) + (x.axe ? ' (axe ' + x.axe + ')' : '') : '–'), html('td', {}, x.Lk ? frCourt(x.rapport, 3) : '–')) : null; }).filter(Boolean))));
  if (!fl) l.push(html('p', {}, 'Masse qui vibre : ' + frCourt(q.masse, 4) + ' kg' + ((et.masses || []).length ? ' (poutres et masses ajoutées).' : ' (poutres).')));
  l.push(html('p', { class: 'aide' }, (fl ? (comprimees ? 'Ncr = λ × N : effort normal au moment du flambement. Lk = π √(E·I / Ncr), avec l\'inertie autour de l\'axe où la poutre fléchit ; « – » : la poutre ne participe presque pas au mode. ' : '') + 'Hypothèses : flambement par flexion, par torsion ou par déversement, ' + ((et.rotations || 'moderees') === 'petites' ? 'petites rotations' : 'rotations modérées') + ', charges au centre de gravité. ' + (gauchit() ? 'Gauchissement des profilés en I compté (torsion de Vlasov) : bloqué aux encastrements, libre ailleurs et non transmis d\'une poutre à l\'autre.' : 'Sections sans gauchissement.') : 'Masses consistantes, inertie de rotation et de torsion des sections comprises. Modèle de Bernoulli.') + (q.ecart > 2e-3 ? ' Maillage : ' + frCourt(100 * q.ecart, 2) + ' % d\'écart avec un découpage deux fois moins fin.' : ' Découpage : ' + q.n + ' éléments par poutre, résultat stable.')));
  return l;
}
/** Extrêmes de la grandeur affichée, poutre par poutre. */
function tableauEfforts() {
  const g = GRANDEURS_3D[grandeur], k = grandeur === 'sigma' ? 'sigma' : grandeur, f = v => frCourt(propre3d(res.R, k, v) * g[2], 4);
  return html('table', { id: 'tableauEfforts' }, html('caption', {}, g[0] + ' (' + g[1] + ')'), html('thead', {}, html('tr', {}, ['Poutre', 'min', 'max'].map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, et.poutres.map((p, i) => { const x = res.R.extremes[i][k]; return html('tr', {}, html('th', { scope: 'row' }, nomPoutre(et, p)), html('td', {}, x ? f(x.min) : '–'), html('td', {}, x ? f(x.max) : '–')); })));
}
const gauchit = () => et.poutres.some(p => { try { return sectionSpatiale(p.section).Iw > 0; } catch (err) { return false; } });
function hypotheses() { return 'Hypothèses : ' + TYPES_3D[et.type].nom.toLowerCase() + ', poutres droites, matériau élastique, petits déplacements, ' + (et.timoshenko ? 'effort tranchant compté (Timoshenko)' + (res.R.timoshenkoPartiel ? ' sauf pour les sections sans coefficient d\'aire cisaillée' : '') : 'modèle de Bernoulli') + '. Torsion de Saint-Venant (gauchissement libre) pour les efforts et la déformée' + (gauchit() ? ' ; gauchissement des profilés en I compté pour le flambement et les modes propres' : '') + '. Contrainte normale : σ = N/A − Y·MfZ/Iz + Z·MfY/Iy, sans le cisaillement.'; }
function galerie() {
  const z = $('#galerie');
  if (z.childElementCount) return;
  z.append(html('h2', {}, 'Commence par une forme'), html('div', { class: 'choixCarte' }, Object.keys(FORMES_3D).map(k => html('button', { type: 'button', 'data-forme': k, onclick: () => boiteForme(k) }, FORMES_3D[k].nom))),
    html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'b-exemples2', onclick: boiteExemples }, 'Exemples prêts à calculer'), html('button', { type: 'button', id: 'b-libre', onclick: boiteNoeud }, 'Nœud par nœud')));
}

/* ---------------- projection et dessin ---------------- */
function axesVue() {
  const a = cam.az * Math.PI / 180, e = cam.el * Math.PI / 180;
  return { r: [Math.cos(a), Math.sin(a), 0], u: [-Math.sin(e) * Math.sin(a), Math.sin(e) * Math.cos(a), Math.cos(e)], c: [Math.cos(e) * Math.sin(a), -Math.cos(e) * Math.cos(a), Math.sin(e)] };
}
let V = axesVue();
const pt = q => [q[0] * V.r[0] + q[1] * V.r[1] + q[2] * V.r[2], q[0] * V.u[0] + q[1] * V.u[1] + q[2] * V.u[2], q[0] * V.c[0] + q[1] * V.c[1] + q[2] * V.c[2]];
const P2 = q => { const p = pt(q); return [geo.ox + geo.k * p[0], geo.oy - geo.k * p[1]]; };
const xyz = n => [n.x, n.y, n.z];
function cadrer(extra) {
  const l = et.noeuds.map(n => pt(xyz(n))).concat((extra || []).map(pt)), s = $('#dessin'), W = Math.max(200, s.clientWidth), H = Math.max(150, s.clientHeight);
  let x0 = Math.min(...l.map(q => q[0])), x1 = Math.max(...l.map(q => q[0])), y0 = Math.min(...l.map(q => q[1])), y1 = Math.max(...l.map(q => q[1]));
  const t = Math.max(x1 - x0, y1 - y0, 1e-3); if (x1 - x0 < t / 4) { x0 -= t / 8; x1 += t / 8; } if (y1 - y0 < t / 4) { y0 -= t / 8; y1 += t / 8; }
  const marge = 70 * D.echelle(affichage.reg);
  geo.W = W; geo.H = H; geo.k = zoom * Math.min((W - 2 * marge) / (x1 - x0), (H - 2 * marge) / (y1 - y0));
  geo.ox = W / 2 - geo.k * (x0 + x1) / 2; geo.oy = H / 2 + geo.k * (y0 + y1) / 2;
  // taille de l'ossature elle-même (et non de sa projection) : les amplifications ne changent pas quand la vue tourne
  geo.taille = Math.max(1e-3, ...[0, 1, 2].map(j => { const v = et.noeuds.map(n => xyz(n)[j]); return Math.max(...v) - Math.min(...v); }));
  s.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
}
function fleche(g, x1, y1, x2, y2, cl, double) {
  const a = Math.atan2(y2 - y1, x2 - x1), t = 9;
  svg('line', { x1, y1, x2, y2, class: cl }, g);
  svg('path', { d: `M${x2},${y2}L${x2 - t * Math.cos(a - 0.4)},${y2 - t * Math.sin(a - 0.4)}L${x2 - t * Math.cos(a + 0.4)},${y2 - t * Math.sin(a + 0.4)}Z`, class: cl + ' pleine' }, g);
  if (double) { const x3 = x2 - 8 * Math.cos(a), y3 = y2 - 8 * Math.sin(a); svg('path', { d: `M${x3},${y3}L${x3 - t * Math.cos(a - 0.4)},${y3 - t * Math.sin(a - 0.4)}L${x3 - t * Math.cos(a + 0.4)},${y3 - t * Math.sin(a + 0.4)}Z`, class: cl + ' pleine' }, g); }
}
function etiquette(g, t, x, y, cl, ancre) {
  // l'étiquette reste dans le cadre du dessin
  const w = t.length * 7.5 * D.echelle(affichage.reg);
  if (ancre === 'end' && x - w < 4) { ancre = 'start'; x = 4; } else if (ancre !== 'end' && x + w > geo.W - 4) { ancre = 'end'; x = geo.W - 4; }
  const e = texteSvg(g, x, y, t, { class: cl, 'text-anchor': ancre || 'start' }); e.setAttribute('paint-order', 'stroke'); e.setAttribute('stroke', 'var(--nuit)'); e.setAttribute('stroke-width', '4'); return e; }
const n3 = id => xyz(noeud3d(et, id));
function dessiner() {
  V = axesVue();
  const s = $('#dessin'), extra = [];
  if (vue === 'deformee' && bon()) { const a = amplification(); res.R.noeuds.forEach((d, i) => { const n = et.noeuds[i]; extra.push([n.x + a * d.u, n.y + a * d.v, n.z + a * d.w]); }); }
  if (vuePropre()) { cadrer(); const a = 0.12 * geo.taille; et.noeuds.forEach((n, i) => { const d = deplacementMode(i); extra.push([n.x + a * d[0], n.y + a * d[1], n.z + a * d[2]], [n.x - a * d[0], n.y - a * d[1], n.z - a * d[2]]); }); }
  cadrer(extra);
  s.innerHTML = ''; s.classList.toggle('outil', !!outil);
  const g = svg('g', {}, s);
  repere(g);
  if (vue === 'modele') { dessinerPoutres(g, true); dessinerLiaisons(g); dessinerMasses(g); dessinerCharges(g); dessinerNoeuds(g); }
  else if (vue === 'deformee') { dessinerPoutres(g, false); dessinerDeformee(g); dessinerLiaisons(g); dessinerNoeuds(g, amplification()); }
  else if (vuePropre()) { dessinerPoutres(g, false); dessinerMode(g); dessinerLiaisons(g); dessinerNoeuds(g, i => deplacementMode(i).map(v => v * ampliMode())); }
  else { dessinerPoutres(g, false); dessinerEfforts(g); dessinerNoeuds(g); }
  if (choisi) { const q = choisi.genre === 'noeud' ? P2(n3(choisi.id)) : null; if (q) svg('circle', { cx: q[0], cy: q[1], r: 13, class: 'selection' }, g); }
  copierDessin();
}
/** Trièdre x, y, z en bas à gauche. */
let reservees = [];
function repere(g) {
  const o = [48, geo.H - 44], L = 30 * D.echelle(affichage.reg), t0 = 7.5 * D.echelle(affichage.reg);
  reservees = [[o[0] - L - 4, o[1] - L, 2 * L + 8], [o[0] - L - 4, o[1], 2 * L + 8 + 12 * t0], [o[0] - L - 4, o[1] + L, 2 * L + 8]];
  [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]].forEach(([n, v]) => {
    const p = pt(v), x = o[0] + L * p[0], y = o[1] - L * p[1];
    if (Math.hypot(p[0], p[1]) < 0.15) { svg('circle', { cx: o[0], cy: o[1], r: 5, class: 'axe3d' }, g); etiquette(g, n + (p[2] > 0 ? ' (vers toi)' : ' (au fond)'), o[0] + 8, o[1] + (n === 'z' ? -8 : 16), 'nomAxe3d'); return; }
    fleche(g, o[0], o[1], x, y, 'axe3d'); etiquette(g, n, x + 4 * p[0] + 3, y - 4 * p[1] + 4, 'nomAxe3d');
  });
}
function ordrePoutres() { return et.poutres.map((p, i) => ({ p, i, z: (pt(n3(p.a))[2] + pt(n3(p.b))[2]) / 2 })).sort((a, b) => a.z - b.z); }
function dessinerPoutres(g, prises) {
  const l = ordrePoutres(), zmin = l.length ? l[0].z : 0, zmax = l.length ? l[l.length - 1].z : 0;
  l.forEach(({ p, i, z }) => {
    const a = P2(n3(p.a)), b = P2(n3(p.b)), q = svg('g', { class: 'objet', 'data-poutre': p.id, 'data-bulle': 'Poutre ' + nomPoutre(et, p) + ', ' + frCourt(longueur3d(et, p), 4) + ' m' }, g);
    svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'poutre3d' + (vue !== 'modele' ? ' avant3d' : '') + (zmax - zmin > 1e-9 && z < zmin + 0.3 * (zmax - zmin) && vue === 'modele' ? ' loin' : '') + (choisi && choisi.id === p.id ? ' choisie' : '') }, q);
    if (prises) svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'prisePoutre3d' }, q);
    else svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'prisePoutre3d' }, q);
    [['rotA', a, b, p.a], ['rotB', b, a, p.b]].forEach(([k, u, w, no]) => { if (p[k] && !toutArticule(no)) { const d = Math.hypot(w[0] - u[0], w[1] - u[1]) || 1; svg('circle', { cx: u[0] + 11 * (w[0] - u[0]) / d, cy: u[1] + 11 * (w[1] - u[1]) / d, r: 4.5, class: 'rotule3d' }, q); } });
    if (vue === 'modele' && voirNumeros && et.poutres.length <= 30) etiquette(q, String(i + 1), (a[0] + b[0]) / 2 + 6, (a[1] + b[1]) / 2 - 6, 'discret');
  });
}
/** Nœud où toutes les poutres sont articulées (nœud de treillis) : dessiné comme une rotule. */
function toutArticule(no) { const l = et.poutres.filter(p => p.a === no || p.b === no); return l.length > 0 && l.every(p => (p.a === no ? p.rotA : p.rotB)); }
function dessinerNoeuds(g, a) {
  et.noeuds.forEach((n, i) => {
    const d = typeof a === 'function' ? a(i) : (a ? [res.R.noeuds[i].u * a, res.R.noeuds[i].v * a, res.R.noeuds[i].w * a] : null), p = P2(d ? [n.x + d[0], n.y + d[1], n.z + d[2]] : xyz(n)), q = svg('g', { class: 'noeud', 'data-noeud': n.id, 'data-bulle': 'Nœud ' + (i + 1) + ' (' + [n.x, n.y, n.z].map(v => fr(v)).join(' ; ') + ') m' }, g);
    svg('circle', { cx: p[0], cy: p[1], r: 10, class: 'prise' }, q); if (toutArticule(n.id)) svg('circle', { cx: p[0], cy: p[1], r: 6.5, class: 'rotule3d' }, q); svg('circle', { cx: p[0], cy: p[1], r: toutArticule(n.id) ? 2.5 : 4.5, class: 'point' }, q);
    if (debut === n.id) svg('circle', { cx: p[0], cy: p[1], r: 10, class: 'premier3d' }, q);
    if (voirNumeros) etiquette(q, String(i + 1), p[0] + 7, p[1] - 7, 'numero');
  });
}
/** Symboles des liaisons, dessinés sous le nœud (dans le plan de l'écran). */
function dessinerLiaisons(g) {
  et.liaisons.forEach(l => {
    const p = P2(n3(l.noeud)), x = p[0], y = p[1], q = svg('g', { 'data-bulle': 'Nœud ' + numN(et, l.noeud) + ' : ' + texteLiaison3d(l) }, g), r = l.type === 'perso' ? (l.ddl.length === 6 ? 'encastrement' : 'perso') : l.type;
    if (r === 'encastrement') { svg('rect', { x: x - 12, y: y + 5, width: 24, height: 7, class: 'liaison epais' }, q); for (let i = -12; i < 12; i += 6) svg('line', { x1: x + i, y1: y + 12, x2: x + i - 5, y2: y + 19, class: 'liaison fin' }, q); }
    else if (r === 'perso') { svg('path', { d: `M${x},${y + 5}l9,9l-9,9l-9,-9z`, class: 'liaison' }, q); etiquette(q, l.ddl, x + 12, y + 22, 'valeurLiaison'); }
    else { svg('path', { d: `M${x},${y + 5}L${x - 10},${y + 20}H${x + 10}Z`, class: 'liaison' }, q); if (r === 'appui' || r === 'appuiGuide') { svg('circle', { cx: x - 5, cy: y + 24, r: 3, class: 'liaison' }, q); svg('circle', { cx: x + 5, cy: y + 24, r: 3, class: 'liaison' }, q); } if (r === 'appuiGuide') svg('line', { x1: x - 13, y1: y + 29, x2: x + 13, y2: y + 29, class: 'liaison epais' }, q); else svg('line', { x1: x - 13, y1: y + (r === 'rotule' ? 21 : 28), x2: x + 13, y2: y + (r === 'rotule' ? 21 : 28), class: 'liaison' }, q); }
  });
}
/** Force de vecteur v (global) qui arrive au point P (écran) ; flèche de longueur fixe. */
function vecteur(g, P, v, txt, double) {
  const n = Math.hypot(v[0], v[1], v[2]); if (!n) return;
  const p = pt(v.map(c => c / n)), L = 44, d = Math.hypot(p[0], p[1]);
  if (d < 0.2) { svg('circle', { cx: P[0], cy: P[1], r: 8, class: 'charge epais' }, g); if (p[2] > 0) svg('circle', { cx: P[0], cy: P[1], r: 2.5, class: 'remplCharge' }, g); else svg('path', { d: `M${P[0] - 5},${P[1] - 5}L${P[0] + 5},${P[1] + 5}M${P[0] + 5},${P[1] - 5}L${P[0] - 5},${P[1] + 5}`, class: 'charge' }, g); etiquette(g, txt, P[0] + 11, P[1] + 14, 'valeurCharge'); return; }
  const ux = p[0] / d, uy = -p[1] / d;
  fleche(g, P[0] - L * ux, P[1] - L * uy, P[0] - 3 * ux, P[1] - 3 * uy, 'charge epais', double);
  etiquette(g, txt, P[0] - L * ux + (ux > 0 ? -4 : 4), P[1] - L * uy + (uy > 0 ? -6 : 14), 'valeurCharge', ux > 0 ? 'end' : 'start');
}
/** Masses ajoutées : carré au nœud, bande hachurée le long de la poutre ; valeur écrite. */
function dessinerMasses(g) {
  (et.masses || []).forEach(c => {
    const q = svg('g', { 'data-bulle': texteMasse3d(et, c) + ' (modes propres seulement)' }, g);
    if (c.genre === 'noeud') { const P = P2(n3(c.noeud)); svg('rect', { x: P[0] - 19, y: P[1] - 19, width: 11, height: 11, class: 'masse3d' }, q); etiquette(q, frCourt(c.valeur, 4) + ' kg', P[0] - 22, P[1] - 22, 'valeurCharge', 'end'); return; }
    const p = poutre3d(et, c.poutre), a = P2(n3(p.a)), b = P2(n3(p.b));
    svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'masse3dLigne' }, q);
    etiquette(q, frCourt(c.valeur, 4) + ' kg/m', (a[0] + b[0]) / 2 + 8, (a[1] + b[1]) / 2 + 18, 'valeurCharge');
  });
}
function dessinerCharges(g) {
  const kN = (v, u) => frCourt(v, 4) + ' ' + u;
  et.charges.forEach(c => {
    const q = svg('g', { 'data-bulle': texteCharge3d(et, c) }, g);
    if (c.type === 'force') {
      const P = P2(n3(c.noeud)), F = [c.Fx, c.Fy, c.Fz], M = [c.Mx, c.My, c.Mz];
      vecteur(q, P, F, 'F = ' + kN(Math.hypot(...F), 'N'));
      if (M.some(Boolean)) vecteur(q, [P[0] + 3, P[1] + 3], M, 'M = ' + kN(Math.hypot(...M), 'N·m'), true);
      return;
    }
    const p = poutre3d(et, c.poutre), A = n3(p.a), B = n3(p.b), at = t => A.map((v, j) => v + (B[j] - v) * t);
    if (c.type === 'travee') { const L = longueur3d(et, p); vecteur(q, P2(at(c.d / L)), [c.Fx, c.Fy, c.Fz], 'F = ' + kN(Math.hypot(c.Fx, c.Fy, c.Fz), 'N')); return; }
    const v = [c.qx, c.qy, c.qz], n = Math.hypot(...v), w = pt(v.map(x => x / n)), d = Math.hypot(w[0], w[1]) || 1, ux = w[0] / d, uy = -w[1] / d, L = 30, queues = [];
    for (let k = 0; k <= 4; k++) { const P = P2(at(k / 4)); queues.push([P[0] - L * ux, P[1] - L * uy]); fleche(q, P[0] - L * ux, P[1] - L * uy, P[0] - 3 * ux, P[1] - 3 * uy, 'charge'); }
    svg('line', { x1: queues[0][0], y1: queues[0][1], x2: queues[4][0], y2: queues[4][1], class: 'charge' }, q);
    etiquette(q, 'q = ' + kN(n, 'N/m'), queues[2][0] + 4, queues[2][1] - 6, 'valeurCharge');
  });
}
/** Déplacement d'un nœud dans la forme du mode choisi (plus grand déplacement = 1). */
function deplacementMode(i) {
  const m = resultatPropre().modes[modeChoisi], id = et.noeuds[i].id;
  for (let k = 0; k < et.poutres.length; k++) { const p = et.poutres[k], t = m.forme[k]; if (p.a === id) return t[0].slice(1); if (p.b === id) return t[t.length - 1].slice(1); }
  return [0, 0, 0];
}
const ampliMode = () => 0.12 * geo.taille * (animer ? Math.sin(phase) : 1);
function dessinerMode(g) {
  const q = resultatPropre(), m = q.modes[modeChoisi], a = ampliMode(), fl = vue === 'flambement';
  // rotation des sections : agrandie au plus 4 fois pour se voir (au plus 0,6 rad) ; une torsion négligeable reste invisible
  const phiMax = Math.max(1e-12, ...m.forme.map(t => Math.max(...t.map(g => Math.abs(g[4] || 0))))), kPhi = Math.min(4, 0.6 / (0.12 * geo.taille * phiMax));
  et.poutres.forEach((p, k) => {
    const A = n3(p.a), B = n3(p.b), L = longueur3d(et, p), pts = m.forme[k].map(t => P2(A.map((c, j) => c + (B[j] - c) * t[0] / L + a * t[1 + j])).join(','));
    svg('polyline', { points: pts.join(' '), class: 'deformee3d', 'data-poutre': p.id }, g);
    // ruban : un trait suivant la hauteur de la section (axe Y), qui tourne avec elle
    const R = res.R && res.R.ok ? res.R.poutres[k].R : null, h = 0.035 * geo.taille, pas = Math.max(1, Math.floor(m.forme[k].length / 9));
    if (R && !(p.rotA && p.rotB)) m.forme[k].forEach((t, i) => { if (i % pas || i === 0 || i === m.forme[k].length - 1) return; const c = A.map((v, j) => v + (B[j] - v) * t[0] / L + a * t[1 + j]), ang = kPhi * a * (t[4] || 0), d = [0, 1, 2].map(j => h * (Math.cos(ang) * R[1][j] + Math.sin(ang) * R[2][j])); const u = P2(c.map((v, j) => v - d[j])), w = P2(c.map((v, j) => v + d[j])); svg('line', { x1: u[0], y1: u[1], x2: w[0], y2: w[1], class: 'ruban3d' }, g); });
  });
  etiquette(g, 'Mode ' + (modeChoisi + 1) + (fl ? ' de flambement : λ = ' + frCourt(m.lambda, 4) : ' : ' + (m.rigide ? 'mouvement libre' : frCourt(m.f, 4) + ' Hz')) + ' (forme sans échelle)', 12, 22, 'valeurExtreme');
}
function amplification() { const d = res.R.dMax.d; return d > 0 ? 0.08 * geo.taille / d : 1; }
function dessinerDeformee(g) {
  const a = amplification(), R = res.R;
  R.poutres.forEach((p, i) => {
    const A = n3(et.poutres[i].a), l = [];
    for (let k = 0; k <= 16; k++) { const x = p.L * k / 16, v = valeurSpatiale(R, i, x), q = P2(A.map((c, j) => c + p.R[0][j] * x + a * [v.ug, v.vg, v.wg][j])); l.push(q.join(',')); }
    svg('polyline', { points: l.join(' '), class: 'deformee3d', 'data-poutre': et.poutres[i].id }, g);
  });
  etiquette(g, 'Déformée amplifiée × ' + frCourt(a, 2) + ' ; déplacement maximal ' + frCourt(R.dMax.d * 1e3, 4) + ' mm', 12, 22, 'valeurExtreme');
}
function dessinerEfforts(g) {
  const R = res.R, G = GRANDEURS_3D[grandeur], k = grandeur === 'sigma' ? 'sigma' : grandeur, ax = G[3] === 'Y' ? 1 : 2;
  const m = Math.max(1e-30, ...R.extremes.map(x => x[k] ? Math.max(Math.abs(x[k].max), Math.abs(x[k].min)) : 0)), h = 0.14 * geo.taille / m;
  if (m <= 1e-7 * reference3d(R, k)) { etiquette(g, G[0] + ' : nul dans toutes les poutres.', 12, 22, 'valeurExtreme'); return; }
  // étiquettes : rectangles déjà pris (numéros des nœuds compris) ; une valeur qui en recouvre un n'est pas écrite
  const t0 = 7.5 * D.echelle(affichage.reg), poses = reservees.concat(voirNumeros ? et.noeuds.map((n, i) => { const q = P2(xyz(n)); return [q[0] + 7, q[1] - 7, String(i + 1).length * t0]; }) : []);
  const libre = (x, y, w) => !poses.some(q => x < q[0] + q[2] + 4 && q[0] < x + w + 4 && Math.abs(q[1] - y) < 2.2 * t0);
  R.poutres.forEach((p, i) => {
    const A = n3(et.poutres[i].a), pos = [], neg = [], base = x => A.map((c, j) => c + p.R[0][j] * x), n = 24, xs = [];
    for (let j = 0; j <= n; j++) xs.push(p.L * j / n);
    p.morceaux.forEach(mo => { xs.push(mo.x1 + 1e-9 * p.L, mo.x2 - 1e-9 * p.L); }); xs.sort((a, b) => a - b);
    const pts = xs.map(x => { const v = propre3d(R, k, valeur3d(R, i, x, grandeur)); return { x, v, P: base(x).map((c, j) => c + h * v * p.R[ax][j]) }; });
    // aire : un polygone par signe, pour lire le signe sans la couleur (positif plein, négatif en tirets)
    [[pos, 1], [neg, -1]].forEach(([l, s]) => { const pp = pts.map(q => (s * q.v > 0 ? q.P : base(q.x))); svg('path', { d: 'M' + P2(base(0)).join(',') + pp.map(q => 'L' + P2(q).join(',')).join('') + 'L' + P2(base(p.L)).join(',') + 'Z', class: 'diag3d' + (s < 0 ? ' negatif' : '') }, g); });
    const e = R.extremes[i][k]; if (!e) return;
    [[e.max, e.xmax], [e.min, e.xmin]].forEach(([v, x], j) => { if (Math.abs(v) < 1e-6 * m || (j && Math.abs(e.max - e.min) < 1e-9 * m)) return; const q = P2(base(x).map((c, jj) => c + h * v * p.R[ax][jj])); svg('circle', { cx: q[0], cy: q[1], r: 3, class: 'extreme' }, g); const t = frCourt(v * G[2], 4), w = t.length * t0; let px = q[0] + 5, py = q[1] - 5; if (!libre(px, py, w)) { px = q[0] - 5 - w; py = q[1] + 2 * t0; } if (!libre(px, py, w)) return; poses.push([px, py, w]); etiquette(g, t, px, py, 'valeurExtreme'); });
  });
  if (sonde) { const p = R.poutres[sonde.i], q = P2(n3(et.poutres[sonde.i].a).map((c, j) => c + p.R[0][j] * sonde.x)); svg('circle', { cx: q[0], cy: q[1], r: 8, class: 'sonde3d' }, g); }
  etiquette(g, G[0] + ' (' + G[1] + '), dans le plan de l\'axe ' + G[3] + ' de chaque poutre', 12, 22, 'valeurExtreme');
}

/* ---------------- vue : rotation, zoom ---------------- */
function pointDeVue(k) { const v = POINTS_DE_VUE[k]; cam = { az: v[1], el: v[2] }; zoom = 1; afficherCentre(); annoncerTexte('Vue : ' + v[0] + '.'); }
function tourner(da, de) { cam.az = ((cam.az + da) % 360 + 360) % 360; cam.el = Math.max(-90, Math.min(90, cam.el + de)); if (!vide()) dessiner(); }
function zoomer(f) { if (vide()) return; zoom = Math.max(0.3, Math.min(20, zoom * f)); dessiner(); }
function toutVoir() { zoom = 1; if (!vide()) dessiner(); }

/* ---------------- boîtes ---------------- */
function boiteNoeud() {
  const d = et.noeuds.length ? et.noeuds[et.noeuds.length - 1] : { x: 0, y: 0, z: 0 }, plan = et.type === 'plancher';
  ouvrirBoite({ id: 'noeud', titre: 'Ajouter un nœud', corps: [champ('x', 'x', pourChamp(et.noeuds.length ? d.x + 1 : 0), 'm', { autofocus: true }), champ('y', 'y', pourChamp(d.y), 'm'), plan ? '' : champ('z', 'z (vertical)', pourChamp(d.z), 'm'), html('p', { class: 'aide' }, 'Coordonnées en mètres.')].filter(Boolean),
    valider: bo => { const v = k => { const n = lireNombre(bo.querySelector('[name=' + k + ']').value); if (n === null) throw new Error(k + ' : écris un nombre.'); return n; }; const x = v('x'), y = v('y'), z = plan ? 0 : v('z'); modifier(q => ajouterNoeud3d(q, x, y, z)); etape = 'noeuds'; afficher(); } });
}
function boiteForme(k) {
  const f = FORMES_3D[k];
  ouvrirBoite({ id: 'forme', titre: f.nom, corps: f.params.map(([c, nom, v], i) => champ(c, nom, pourChamp(v), c === 'N' || c === 'M' ? '' : 'm', i ? undefined : { autofocus: true })).concat([html('p', { class: 'aide' }, 'La forme remplace l\'étude en cours. Pose ensuite les liaisons et les charges.')]),
    valider: bo => { const p = {}; f.params.forEach(([c, nom]) => { const n = lireNombre(bo.querySelector('[name=' + c + ']').value); if (n === null) throw new Error(nom + ' : écris un nombre.'); p[c] = n; }); const e = JSON.parse(JSON.stringify(et)); choisirForme3d(e, k, p); remplacer(e); etape = 'liaisons'; afficher(); } });
}
function boiteFormes() { const b = ouvrirBoite({ id: 'formes', titre: 'Formes toutes faites', sansOK: true, corps: [html('div', { class: 'choixCarte' }, Object.keys(FORMES_3D).map(k => html('button', { type: 'button', 'data-forme': k, onclick: () => { b.close(); boiteForme(k); } }, FORMES_3D[k].nom)))] }); }
function boiteNouvelle() { ouvrirBoite({ id: 'nouvelle', titre: 'Nouvelle étude', corps: [champ('titre', 'Nom de l\'étude (facultatif)', '', undefined, { autofocus: true })], valider: bo => { const v = ossature3dVide(); v.titre = bo.querySelector('[name=titre]').value.trim(); remplacer(v); } }); }
function boiteExemples() { const b = ouvrirBoite({ id: 'exemples', titre: 'Exemples', sansOK: true, corps: [html('div', { class: 'choixCarte' }, EXEMPLES_3D.map((q, i) => html('button', { type: 'button', 'data-exemple': i, onclick: () => { b.close(); remplacer(q.creer()); } }, html('strong', {}, q.nom), html('span', { class: 'aide' }, ' – ' + q.aide))))] }); }
function nomFichier() { return (et.titre || 'ossature').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ossature'; }
function deposer(blob, nom) { const url = URL.createObjectURL(blob), a = html('a', { href: url, download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
function enregistrer() {
  if (vide()) { signaler('Place d\'abord des nœuds, ou choisis un exemple.', 'info'); return; }
  const nom = nomFichier() + '-ossature-3d.json';
  deposer(new Blob([versFichier3d(et)], { type: 'application/json' }), nom);
  garde = true; signaler('Étude enregistrée : ' + nom + ' (dossier Téléchargements).', 'info');
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function copieImprimable() { const c = $('#dessin').cloneNode(true); c.removeAttribute('id'); return c; }
function contenuNotice() {
  const R = res.R, m = et.materiau;
  return html('div', { class: 'notice' }, html('h1', {}, 'Notice – Ossatures 3D'), html('p', {}, (et.titre ? 'Étude : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Longueurs en m, forces en N.'),
    html('section', {}, html('h2', {}, 'Modèle'), decrire3d(et).map(t => html('p', {}, t)), html('p', {}, (m.source ? 'Source du matériau : ' + m.source + '.' : 'Matériau donné par l\'utilisateur.'))),
    html('section', {}, html('h2', {}, 'Nœuds'), html('table', {}, html('thead', {}, html('tr', {}, ['Nœud', 'x (m)', 'y (m)', 'z (m)', 'u (mm)', 'v (mm)', 'w (mm)'].map(t => html('th', {}, t)))), html('tbody', {}, et.noeuds.map((n, i) => html('tr', {}, [String(i + 1), fr(n.x), fr(n.y), fr(n.z)].concat(['u', 'v', 'w'].map(k => frCourt(Math.abs(R.noeuds[i][k]) < 1e-15 ? 0 : R.noeuds[i][k] * 1e3, 4))).map(t => html('td', {}, t))))))),
    html('section', {}, html('h2', {}, 'Résultats'), html('p', {}, phrase3d(et, R)), html('table', {}, html('tbody', {}, lignes3d(et, R).map(l => html('tr', {}, l.map(t => html('td', {}, t))))))),
    html('p', { class: 'aide' }, hypotheses()));
}
function editer() {
  if (vide()) { signaler('Place d\'abord des nœuds, ou choisis un exemple.', 'info'); return; }
  if (!bon()) { signaler(res.R.message, 'info'); return; }
  ouvrirBoite({ id: 'notice', titre: 'Notice', large: true, sansOK: true, corps: [contenuNotice()], boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => { const z = $('#impression'); z.innerHTML = ''; z.append(copieImprimable(), contenuNotice()); window.print(); } }, 'Imprimer la notice')] });
}
function lireTout() {
  if (lectureEnCours()) { arreterLecture(); majLire(); return; }
  lireVoixHaute([$('#outil').innerText].concat(decrire3d(et), vuePropre() && resultatPropre().ok ? [$('#message').innerText] : [], bon() ? [phrase3d(et, res.R)].concat(lignes3d(et, res.R).map(l => l[0] + ' : ' + l[1] + '.')) : [res ? res.R.message : '']), m => signaler(m, 'attention'), majLire);
}
function majLire() { const b = $('#b-lire'); if (b) b.textContent = lectureEnCours() ? 'Arrêter la lecture' : 'Lire'; }
function loupe() { if (vide()) return; basculerLoupe(); afficherCentre(); }
function annuler() { if (historique.peutAnnuler()) { historique.annuler(); message = null; actualiser(); garder(); annoncerTexte('Annulé'); } }
function retablir() { if (historique.peutRetablir()) { historique.retablir(); message = null; actualiser(); garder(); annoncerTexte('Rétabli'); } }

/* ---------------- souris et clavier ---------------- */
function position(ev) { const r = $('#dessin').getBoundingClientRect(); return [(ev.clientX - r.left) * geo.W / r.width, (ev.clientY - r.top) * geo.H / r.height]; }
/** Applique l'outil actif à un nœud ou une poutre. */
function appliquer(genre, id) {
  const o = outil;
  if (o.t === 'poutre') { if (genre !== 'noeud') { signaler('Clique sur un nœud.', 'info'); return; } if (!debut) { debut = id; afficherCentre(); annoncerTexte('Origine : nœud ' + numN(et, id) + '. Choisis le nœud d\'arrivée.'); return; } const a = debut; debut = null; essayer(q => ajouterPoutre3d(q, a, id), () => signaler('Poutre ' + numN(et, a) + '-' + numN(et, id) + ' ajoutée.', 'info')); return; }
  if (o.t === 'liaison') { if (genre !== 'noeud') { signaler('Clique sur un nœud.', 'info'); return; } let neuf = true; essayer(q => { neuf = poserLiaison3d(q, id, o.d, ddlPerso); }, () => signaler((neuf ? 'Liaison posée au nœud ' : 'Liaison remplacée au nœud ') + numN(et, id) + ' : ' + texteLiaison3d(et.liaisons.find(l => l.noeud === id)) + '.', 'info')); return; }
  if (o.t === 'masse') { if (genre !== o.d) { signaler(o.d === 'noeud' ? 'Clique sur un nœud.' : 'Clique sur une poutre.', 'info'); return; } let neuf = true; essayer(q => { neuf = poserMasse3d(q, o.d, id, valeurs.masse); }, () => signaler((neuf ? 'Masse posée : ' : 'Masse remplacée : ') + texteMasse3d(et, et.masses.find(x => x[o.d] === id)) + '.', 'info')); return; }
  if (o.t === 'charge') { const c = CHARGES_3D[o.d]; if (genre !== c.sur) { signaler(c.sur === 'noeud' ? 'Clique sur un nœud.' : 'Clique sur une poutre.', 'info'); return; } let neuf = true; essayer(q => { neuf = poserCharge3d(q, o.d, id, valeurs); }, () => signaler((neuf ? 'Charge posée : ' : 'Charge remplacée : ') + texteCharge3d(et, et.charges.find(x => x.type === o.d && (x.noeud === id || x.poutre === id))) + '.', 'info')); return; }
  if (genre !== 'poutre') { signaler('Clique sur une poutre.', 'info'); return; }
  if (o.t === 'couper') essayer(q => couperPoutre3d(q, id), () => signaler('Nœud ' + et.noeuds.length + ' ajouté au milieu de la poutre.', 'info'));
  else if (o.t === 'section') essayer(q => modifierPoutre3d(q, id, { section: brouillon }), () => signaler('Section donnée à la poutre ' + nomPoutre(et, poutre3d(et, id)) + '.', 'info'));
}
function cible(ev) { const t = ev.target.closest && ev.target.closest('[data-noeud], [data-poutre]'); return t ? (t.dataset.noeud ? ['noeud', t.dataset.noeud] : ['poutre', t.dataset.poutre]) : null; }
function clic(ev) {
  if (glisse && glisse.bouge) return;
  const c = cible(ev);
  if (vue === 'efforts' && bon()) { if (c && c[0] === 'poutre') sonderPoutre(c[1], position(ev)); return; }
  if (vue !== 'modele') return;
  if (outil) { if (c) appliquer(c[0], c[1]); else signaler(outil.t === 'poutre' || outil.t === 'liaison' || (outil.t === 'charge' && CHARGES_3D[outil.d].sur === 'noeud') || (outil.t === 'masse' && outil.d === 'noeud') ? 'Clique sur un nœud.' : 'Clique sur une poutre.', 'info'); return; }
  if (c) choisir(c[0], c[1]);
}
/** Sonde : point de la poutre le plus proche du clic. */
function sonderPoutre(id, P) {
  const i = et.poutres.findIndex(p => p.id === id), p = res.R.poutres[i], A = P2(n3(et.poutres[i].a)), B = P2(n3(et.poutres[i].b)), d = [B[0] - A[0], B[1] - A[1]], l2 = d[0] * d[0] + d[1] * d[1];
  const t = l2 ? Math.max(0, Math.min(1, ((P[0] - A[0]) * d[0] + (P[1] - A[1]) * d[1]) / l2)) : 0;
  sonde = { i, x: +(t * p.L).toPrecision(6) }; message = null; afficherCentre(); afficherResultats(); annoncerTexte(texteSonde());
}
function choisir(genre, id) {
  choisi = { genre, id };
  if (genre === 'noeud') { const l = et.liaisons.find(q => q.noeud === id), c = et.charges.filter(q => q.noeud === id), n = noeud3d(et, id); signaler('Nœud ' + numN(et, id) + ' (' + [n.x, n.y, n.z].map(v => fr(v)).join(' ; ') + ') m' + (l ? ' ; ' + texteLiaison3d(l).toLowerCase() : '') + c.map(q => ' ; ' + texteCharge3d(et, q)).join('') + '.', 'info'); }
  else { const p = poutre3d(et, id); let s = ''; try { s = sectionSpatiale(p.section).description; } catch (err) { s = '?'; } signaler('Poutre ' + nomPoutre(et, p) + ' : ' + frCourt(longueur3d(et, p), 4) + ' m, ' + s + (p.phi ? ', φ = ' + fr(p.phi) + '°' : '') + '.', 'info'); }
  afficherListe(); dessiner();
}
function debutGlisse(ev) { if (ev.button !== 0 || vide()) return; if (cible(ev) && !ev.ctrlKey) return; glisse = { x: ev.clientX, y: ev.clientY, az: cam.az, el: cam.el, bouge: false }; }
function enGlisse(ev) {
  if (!glisse) return;
  if (!glisse.bouge && Math.hypot(ev.clientX - glisse.x, ev.clientY - glisse.y) < 5) return;
  glisse.bouge = true; cam.az = ((glisse.az - (ev.clientX - glisse.x) * 0.5) % 360 + 360) % 360; cam.el = Math.max(-90, Math.min(90, glisse.el + (ev.clientY - glisse.y) * 0.5)); dessiner();
}
function finGlisse() { if (!glisse) return; const b = glisse.bouge; setTimeout(() => { glisse = null; }, 0); if (b) annoncerTexte('Vue tournée.'); }
function clavier(ev) {
  if ($('#boite').open) return;
  if (clavierMenu(ev, fermerMenus, menuOuvert === null ? null : pas => ouvrirMenu((menuOuvert + pas + MENUS.length) % MENUS.length))) return;
  if (ev.key === 'Escape') { cacherBulle(); if (!$('#menu').hidden) { const o = origineMenu; fermerMenus(); if (o) o.focus(); } else if (outil) arreterOutil(); return; }
  if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) {
    if (ev.key.toLowerCase() === 'l') { loupe(); ev.preventDefault(); return; }
    if (ev.key === '+' || ev.key === '-' || ev.key === '0') { if (ev.key === '0') toutVoir(); else zoomer(ev.key === '+' ? 1.4 : 1 / 1.4); ev.preventDefault(); return; }
    if (ev.key.toLowerCase() === 'v') { lireTout(); ev.preventDefault(); return; }
    if (ev.target === $('#dessin') && clavierDessin(ev)) { ev.preventDefault(); return; }
    if (ev.target.parentElement === $('#menus') && ev.key === 'ArrowDown') { ev.preventDefault(); ouvrirMenu(Array.from($('#menus').children).indexOf(ev.target)); return; }
  }
  if (ev.target.dataset && ev.target.dataset.outilchamp && ev.key === 'Enter') { ev.preventDefault(); $('#dessin').focus({ preventScroll: true }); return; }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const k = ev.key.toLowerCase(), f = k === 'z' && !ev.shiftKey ? annuler : (k === 'y' || k === 'z' ? retablir : { s: enregistrer, o: ouvrir }[k]);
  if (f) { ev.preventDefault(); f(); }
}
/** Gauche, droite : nœud précédent, suivant ; haut, bas : poutre ; Entrée : outil ; Suppr : liaison et charges ; Maj + flèches : tourner. */
function clavierDessin(ev) {
  if (vide()) return false;
  if (ev.shiftKey && /^Arrow/.test(ev.key)) { const d = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 15], ArrowDown: [0, -15] }[ev.key]; tourner(d[0], d[1]); annoncerTexte('Vue tournée : azimut ' + Math.round(cam.az) + '°, hauteur ' + Math.round(cam.el) + '°.'); return true; }
  if (vue === 'efforts' && bon() && /^Arrow/.test(ev.key)) {
    const n = et.poutres.length; let i = sonde ? sonde.i : 0, x = sonde ? sonde.x : 0;
    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') { i = sonde ? (i + (ev.key === 'ArrowDown' ? 1 : -1) + n) % n : 0; x = 0; } else { const L = res.R.poutres[i].L; x = Math.max(0, Math.min(L, +(x + (ev.key === 'ArrowRight' ? 1 : -1) * L / 10).toPrecision(9))); }
    sonde = { i, x }; message = null; afficherCentre(); afficherResultats(); annoncerTexte(texteSonde()); return true;
  }
  const l = et.noeuds.map(n => ['noeud', n.id]), m = et.poutres.map(p => ['poutre', p.id]);
  if (/^Arrow/.test(ev.key)) {
    const t = /Left|Right/.test(ev.key) ? l : m, s = /Right|Down/.test(ev.key) ? 1 : -1; if (!t.length) return true;
    const i = choisi ? t.findIndex(q => q[1] === choisi.id) : -1, c = t[i < 0 ? (s > 0 ? 0 : t.length - 1) : (i + s + t.length) % t.length];
    choisi = { genre: c[0], id: c[1] }; dessiner(); bulle(); return true;
  }
  if ((ev.key === 'Enter' || ev.key === ' ') && choisi) { if (outil) appliquer(choisi.genre, choisi.id); else choisir(choisi.genre, choisi.id); return true; }
  if (ev.key === 'Delete' && choisi) { const o = et.liaisons.concat(et.charges).filter(q => q.noeud === choisi.id || q.poutre === choisi.id); if (o.length) essayer(q => o.forEach(z => supprimer3d(q, z.id))); return true; }
  return false;
}
function bulle() {
  if (!choisi) return;
  const r = $('#dessin').getBoundingClientRect(), p = choisi.genre === 'noeud' ? P2(n3(choisi.id)) : (() => { const q = poutre3d(et, choisi.id), a = P2(n3(q.a)), b = P2(n3(q.b)); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; })();
  let t;
  if (choisi.genre === 'noeud') { const n = noeud3d(et, choisi.id), l = et.liaisons.find(q => q.noeud === n.id); t = 'Nœud ' + numN(et, n.id) + ', x = ' + fr(n.x) + ', y = ' + fr(n.y) + ', z = ' + fr(n.z) + ' m' + (l ? ', ' + texteLiaison3d(l).toLowerCase() : '') + et.charges.filter(q => q.noeud === n.id).map(q => ', ' + texteCharge3d(et, q)).join(''); }
  else { const q = poutre3d(et, choisi.id); t = 'Poutre ' + nomPoutre(et, q) + ', ' + frCourt(longueur3d(et, q), 4) + ' m' + et.charges.filter(c => c.poutre === q.id).map(c => ', ' + texteCharge3d(et, c)).join(''); }
  annoncerTexte(t); montrerBulle(t, r.left + p[0] * r.width / geo.W, r.top + p[1] * r.height / geo.H); viserLoupe(p[0], p[1]);
}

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
zoneSvg.addEventListener('wheel', ev => { if (vide()) return; ev.preventDefault(); zoomer(ev.deltaY < 0 ? 1.2 : 1 / 1.2); }, { passive: false });
zoneSvg.addEventListener('focus', () => { if (auClavier && !vide() && vue === 'modele') { if (!choisi && et.noeuds.length) choisi = { genre: 'noeud', id: et.noeuds[0].id }; dessiner(); bulle(); } });
zoneSvg.addEventListener('blur', cacherBulle);
zoneSvg.addEventListener('contextmenu', ev => { ev.preventDefault(); if (outil) arreterOutil(); });
document.addEventListener('keydown', ev => { if (/^(Tab|Enter| |Home|End|Arrow.*)$/.test(ev.key)) auClavier = true; }, true);
document.addEventListener('pointerdown', () => { auClavier = false; }, true);
document.addEventListener('click', ev => { if (!ev.target.closest('#menu')) fermerMenus(); });
document.addEventListener('keydown', clavier);
$('#fichier').addEventListener('change', () => { const f = $('#fichier').files[0]; if (f) f.text().then(t => remplacer(depuisFichier3d(t))).catch(err => signaler(err.message)); });
window.addEventListener('resize', () => { disposer(); if (!$('#zone').hidden) dessiner(); });
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
actualiser();
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('ossature3d', { nouvelle: boiteNouvelle, exemples: boiteExemples });
