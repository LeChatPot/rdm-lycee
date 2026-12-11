/* =====================================================================
   Interface – application : menus, barres, palettes, outils, résultats,
   fichier. Organisation de l'écran reprise de RDM 7 – Flexion.
   ===================================================================== */
import { articlesModules } from './modules.js';
import { brancherAccueil } from './accueil.js';
import { $, html, icone, remplirBarre } from './base.js';
import { VUES, geo, xPix, xReel, dessiner, lireSurvol, vuesDisponibles, nomVue } from './dessin.js';
import { ouvrirBoite } from './boite.js';
import { VOLET, ouvrirComparaison, prevenir, attendreEtude } from './comparaison.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from './affichage.js';
import { lireVoixHaute, arreterLecture, lectureEnCours } from './voix.js';
import { loupeOuverte, basculerLoupe, copierDessin, viserLoupe } from './loupe.js';
import { phrasesDescription, remplirPanneau, placePanneau } from './panneau.js';
import { deplacerSelection, decrireObjet, pointObjet, objetsDessin, memeObjet } from './clavier.js';
import { annoncerTexte, montrerBulle, cacherBulle, clavierMenu } from './aide_clavier.js';
import {
  boiteNouvelleEtude, boiteAbscisses, boiteNoeud, boiteMateriau, boiteSection, boiteOptimiser, boiteLiaison,
  boiteForce, boiteRepartie, boitePesanteur, boiteAlternance, boiteValeur, boiteValeurLiaison, boiteValeurForce, boiteValeurRepartie, boiteCas, boiteComparerSections
} from './boites.js';

const historique = D.creerHistorique(D.etudeVide());
const app = {
  etude: historique.courant(), res: null, aff: null, vue: 'modele', outil: null, palette: null, message: null, enregistre: true,
  selection: null, auClavier: false, panneau: null,
  /** Seule porte de modification de l'étude : historique, calcul et dessin suivent. */
  modifier(operation) {
    const avant = app.etude, r = historique.modifier(operation);
    app.message = null;
    app.actualiser();
    garder();
    annoncerTexte(D.annoncer(avant, app.etude).join('. '));
    return r;
  },
  /** Même chose hors d'une boîte : l'erreur s'affiche dans la zone de message. */
  essayer(operation) {
    try { return app.modifier(operation); } catch (err) { app.signaler(err.message); return undefined; }
  },
  signaler(texte, genre) { app.message = { texte, genre: genre || 'erreur' }; afficherMessage(); },
  /** Étude telle qu'elle est dessinée et calculée : avec des cas de charges, le cas ou la combinaison affichés. */
  affichee() { return D.etudeAffichee(app.etude); },
  /** Le panneau demandé par l'élève, sinon celui des réglages quand la place le permet. */
  panneauVisible() { return app.panneau === null ? affichage.reg.description && placePanneau() !== 'seul' : app.panneau; },
  actualiser() {
    app.etude = historique.courant();
    app.aff = D.afficheurs(app.etude.unites);
    app.res = D.resoudre(app.etude); // avec des cas de charges : le chargement affiché
    afficher();
    const x = app.res.extrema;
    prevenir({ type: 'etat', etude: JSON.stringify(app.etude), resume: app.res.etat === 'ok' ? { v: x.v.abs.val, Mf: x.Mf.abs.val, sigma: app.res.sigmaMax, taux: app.res.sigmaMax / app.etude.materiau.sigmaE, rapport: app.res.rapport ? app.res.rapport.n : null, masse: D.massePoutre(app.etude) } : null });
  },
  montrerVue(v) {
    if (v !== 'modele' && app.res.etat !== 'ok') { app.vue = 'modele'; afficher(); app.signaler(app.res.message); return; }
    app.vue = v;
    app.message = null;
    afficher();
  },
  choisirOutil(o) {
    app.outil = o; app.message = null;
    if (o && placePanneau() === 'seul') app.panneau = null; // le dessin doit être visible
    if (o && !app.selection && app.etude.noeuds.length) app.selection = { genre: 'noeud', id: app.etude.noeuds[0].id };
    afficher();
    if (o) $('#dessin').focus({ preventScroll: true });
  },
  ouvrirPalette(nom) {
    if (!pret()) return;
    if (app.palette === nom) { app.fermerPalette(); return; }
    app.palette = nom; afficher();
  },
  fermerPalette() { app.palette = null; afficher(); }
};
/** Navigateur sans stockage (navigation privée, réglage du lycée) : null. */
function stockage() { try { return window.localStorage; } catch (err) { return null; } }
/** Sauvegarde automatique ; si elle échoue, le navigateur prévient avant de fermer. */
function garder() {
  if (VOLET) { app.enregistre = true; return; } // la page principale garde l'étude A
  if (app.etude.noeuds.length >= 2) app.enregistre = D.sauvegarder(stockage(), app.etude, Date.now());
}
function reprendre() {
  const s = D.relireSauvegarde(stockage());
  if (!s) { app.signaler('Aucune étude gardée sur cet ordinateur.', 'info'); return; }
  remplacerEtude(s.etude);
}
function remplacerEtude(e) {
  app.modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); });
  app.palette = null;
  app.choisirOutil(null);
  app.montrerVue('modele');
}
function pret() {
  if (app.etude.noeuds.length >= 2) return true;
  app.signaler('Commence par Nouvelle étude : donne le nombre de nœuds et leurs abscisses.');
  return false;
}

/* ---------------- outils ---------------- */
function outilLiaison(type) {
  const d = D.LIAISONS[type];
  return {
    id: type, nom: d.nom.toLowerCase(), attente: 'clique sur un nœud', cible: 'noeud',
    // liaison à valeur : la boîte s'ouvre d'abord, comme dans RDM 7
    valeurDabord: d.grandeur ? suite => boiteValeurLiaison(type, v => suite({ v, texte: D.frCourt(v / d.k, 5) + ' ' + d.unite })) : null,
    agir: (id, o) => app.essayer(e => D.poserLiaison(e, id, type, o.valeur ? o.valeur.v : undefined))
  };
}
const OUTILS = {
  ajouter_noeud: { id: 'ajouter_noeud', nom: 'ajouter un nœud', attente: 'clique sur la poutre à l\'endroit voulu', cible: 'poutre', agir: x => boiteNoeud(app, { x }) },
  supprimer_noeud: { id: 'supprimer_noeud', nom: 'supprimer un nœud', attente: 'clique sur le nœud à supprimer', cible: 'noeud', agir: id => retirerNoeud(id) },
  supprimer_liaison: { id: 'supprimer_liaison', nom: 'supprimer une liaison', attente: 'clique sur la liaison à supprimer', cible: 'liaison', agir: id => app.essayer(e => D.supprimerLiaison(e, id)) },
  supprimer_charge: { id: 'supprimer_charge', nom: 'supprimer une charge', attente: 'clique sur la charge à supprimer', cible: 'charge', agir: id => { if (!horsCombinaison()) app.essayer(e => D.supprimerCharge(e, id)); } },
  force: {
    id: 'force', nom: 'force nodale', attente: 'clique sur le nœud', cible: 'noeud',
    valeurDabord: suite => boiteValeurForce(app, v => suite(Object.assign(v, { texte: [v.Fy ? 'Fy = ' + app.aff.force.donnee(v.Fy) : '', v.Fz ? 'Fz = ' + app.aff.force.donnee(v.Fz) : '', v.Mz ? 'Mz = ' + app.aff.moment.donnee(v.Mz) : ''].filter(Boolean).join(', ') }))),
    agir: (id, o) => {
      const deja = D.chargeExistante(app.etude, 'force', id);
      app.essayer(e => D.poserForce(e, id, o.valeur.Fy, o.valeur.Mz, undefined, o.valeur.Fz));
      if (deja) app.signaler('La force du nœud ' + D.numero(app.etude, id) + ' est remplacée (pas de cumul).', 'info');
    }
  },
  uniforme: outilRepartie('uniforme'),
  lineaire: outilRepartie('lineaire')
};
/** Répartie : valeur, puis origine, puis extrémité (choisie d'office s'il n'y a que 2 nœuds). */
function outilRepartie(type) {
  const nom = D.CHARGES[type].nom.toLowerCase(), debut = 'clique sur le nœud d\'origine';
  return {
    id: type, nom, attente: debut, cible: 'noeud',
    valeurDabord: suite => boiteValeurRepartie(app, type, v => suite(Object.assign(v, { texte: (v.dir && v.dir !== 'verticale' ? D.DIRECTIONS[v.dir].p + ' ' : '') + (type === 'uniforme' ? app.aff.repartie.donnee(v.p1) : 'de ' + app.aff.repartie.donnee(v.p1) + ' à ' + app.aff.repartie.donnee(v.p2)) }))),
    agir: (id, o) => {
      const n = app.etude.noeuds;
      let fin = null;
      if (o.origine) fin = id;
      else if (n.length === 2) { fin = n[0].id === id ? n[1].id : n[0].id; o.origine = id; }
      if (!fin) { o.origine = id; o.attente = 'clique sur le nœud d\'extrémité (origine : nœud ' + D.numero(app.etude, id) + ')'; app.message = null; afficher(); return; }
      if (fin === o.origine) { app.signaler('L\'extrémité doit être un autre nœud que l\'origine.', 'info'); return; }
      const a = o.origine;
      o.origine = null; o.attente = debut;
      // charge répartie entre les deux nœuds cliqués ; p1 à l'origine, p2 à l'extrémité
      app.essayer(e => D.poserRepartie(e, type, a, fin, o.valeur.p1, o.valeur.p2, undefined, o.valeur.dir));
    }
  };
}
Object.keys(D.LIAISONS).forEach(t => { OUTILS[t] = outilLiaison(t); });
/** Écran étroit ou texte agrandi : la palette se referme pour laisser la place au dessin. */
function etroit() { return innerWidth <= 760 || D.echelle(affichage.reg) > 1.3; }
function prendre(nom) {
  const o = OUTILS[nom];
  if (o.valeurDabord) {
    app.choisirOutil(null);
    o.valeurDabord(v => { if (etroit()) app.palette = null; app.choisirOutil(Object.assign({}, o, { valeur: v })); });
    return;
  }
  if (etroit()) app.palette = null; // écran étroit : laisser la place au dessin
  app.choisirOutil(OUTILS[nom]);
}
function retirerNoeud(id) {
  const n = D.numero(app.etude, id), k = app.essayer(e => D.supprimerNoeud(e, id));
  if (k) app.signaler('Nœud ' + n + ' supprimé, avec ' + k + (k > 1 ? ' liaisons ou charges qui y étaient attachées.' : ' liaison ou charge qui y était attachée.') + ' Ctrl+Z pour revenir en arrière.', 'info');
}

const PALETTES = {
  noeuds: { titre: 'Nœuds', articles: [
    ['ajouter_noeud', 'Ajouter un nœud', () => prendre('ajouter_noeud')],
    ['abscisses', 'Modifier les abscisses', () => boiteAbscisses(app)],
    ['supprimer', 'Supprimer un nœud', () => prendre('supprimer_noeud')]] },
  liaisons: { titre: 'Liaisons', articles: ['appui', 'encastrement', 'rotule', 'pente_nulle', 'ressort_v', 'ressort_r', 'deplacement', 'rotation']
    .map(t => [t, D.LIAISONS[t].nom, () => prendre(t)]).concat([['supprimer', 'Supprimer une liaison', () => prendre('supprimer_liaison')]]) },
  charges: { titre: 'Charges', articles: [
    ['force', 'Force nodale', () => prendre('force')],
    ['uniforme', 'Charge uniformément répartie', () => prendre('uniforme')],
    ['lineaire', 'Charge linéaire', () => prendre('lineaire')],
    ['poids_propre', 'Poids propre', poserPoidsPropre],
    ['alternance', 'Charge variable, travée par travée', () => { app.choisirOutil(null); if (pret()) boiteAlternance(app); }],
    ['supprimer', 'Supprimer une charge', () => prendre('supprimer_charge')]] }
};
/** Une combinaison se regarde : ses charges se modifient dans leur cas. Vrai (et message) si une combinaison est affichée. */
function horsCombinaison() {
  const m = D.combinaisonAffichee(app.etude);
  if (m) app.signaler('Tu regardes la combinaison ' + m.nom + ' : ses charges se modifient dans leur cas. Choisis un cas dans Outils, Cas de charges et combinaisons.', 'info');
  return !!m;
}
function poserPoidsPropre() {
  app.choisirOutil(null);
  if (D.chargesDuCas(app.etude).some(c => c.type === 'poids_propre')) { app.signaler('Le poids propre est déjà pris en compte. Clique sur son texte, en haut à droite du dessin, pour le modifier ou le supprimer.', 'info'); return; }
  if (app.essayer(e => D.poserPoidsPropre(e)) === undefined || !app.etude.chargement) return;
  // avec des cas de charges, G compte souvent déjà le poids des poutres : on prévient le double compte
  const k = app.etude.chargement.cas.find(q => q.id === app.etude.chargement.actif);
  app.signaler('Poids propre ajouté au cas ' + D.sigleCas(app.etude, k) + '. Si ta valeur de G compte déjà le poids de la poutre, retire-le : sinon il est compté deux fois.', 'attention');
}

/* ---------------- barres et menus ---------------- */
const DEMARCHE = [
  ['noeuds', 'Nœuds', () => app.ouvrirPalette('noeuds'), e => e.noeuds.length >= 2],
  ['materiau', 'Matériau', () => { app.fermerPalette(); if (pret()) boiteMateriau(app); }, e => e.noeuds.length >= 2],
  ['section', 'Section', () => { app.fermerPalette(); if (pret()) boiteSection(app); }, e => !!e.section],
  ['liaisons', 'Liaisons', () => app.ouvrirPalette('liaisons'), e => e.liaisons.length > 0],
  ['charges', 'Charges', () => app.ouvrirPalette('charges'), e => e.charges.length > 0],
  ['resultats', 'Résultats', () => { app.fermerPalette(); app.montrerVue('deformee'); }, () => app.res.etat === 'ok' && app.vue !== 'modele']
];
const CONSIGNES = {
  noeuds: 'ajoute, déplace ou supprime un nœud', materiau: 'choisis le matériau', section: 'choisis la section droite', liaisons: 'choisis une liaison, puis un nœud',
  charges: 'choisis une charge, sa valeur, puis le nœud', resultats: 'choisis le résultat à voir'
};
const demarche = nom => DEMARCHE.find(d => d[0] === nom)[2];
function valeurEnUnPoint() { if (app.res.etat !== 'ok') { app.signaler(app.res.message); return; } boiteValeur(app); }
const BARRE = [
  ['nouvelle', 'Nouvelle étude', () => boiteNouvelleEtude(app)], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer],
  ['imprimer', 'Imprimer', imprimerDessin], ['editer', 'Éditer', editerNotice], null,
  ['annuler', 'Annuler', annuler, 'Ctrl+Z'], ['retablir', 'Rétablir', retablir, 'Ctrl+Y'], null,
  ['vue-modele', 'Modèle', () => app.montrerVue('modele')], ['vue-deformee', 'Calculer / Déformée', () => app.montrerVue('deformee')],
  ['vue-w', 'w', () => app.montrerVue('w'), 'Déformée selon z (flexion déviée)'], ['vue-f', 'f totale', () => app.montrerVue('f'), 'Flèche totale (flexion déviée)'],
  ['vue-pente', 'Pente', () => app.montrerVue('pente')], ['vue-T', 'T', () => app.montrerVue('T'), 'Effort tranchant'],
  ['vue-Mf', 'Mf', () => app.montrerVue('Mf'), 'Moment fléchissant'], ['vue-My', 'My', () => app.montrerVue('My'), 'Moment fléchissant autour de y (flexion déviée)'],
  ['vue-sSup', 'σ sup', () => app.montrerVue('sSup'), 'Contrainte, fibre supérieure'],
  ['vue-sInf', 'σ inf', () => app.montrerVue('sInf'), 'Contrainte, fibre inférieure'], ['vue-iso', 'Carte σ', () => app.montrerVue('iso'), 'Carte des contraintes (iso-contraintes)'],
  ['vue-sDev', 'σ max', () => app.montrerVue('sDev'), 'Contrainte maximale de la section (flexion déviée)'], ['valeur', 'Valeur en un point', valeurEnUnPoint],
  ['voir', 'Voir', ev => { ev.stopPropagation(); ouvrirMenu(2, $('#b-voir')); }, 'Choisir le résultat à afficher'],
  ['description', 'Description', basculerPanneau, 'Décrire le dessin et les résultats en texte'], ['lire', 'Lire', lireTout, 'Lire à voix haute (touche V)'], ['loupe', 'Loupe', loupe, 'Loupe (touche L)']
];
const MENUS = [
  ['Fichier', () => [['Nouvelle étude', () => boiteNouvelleEtude(app)], ['Ouvrir…', ouvrir], ['Exemples…', exemples], ['Reprendre la dernière étude', reprendre], ['Enregistrer', enregistrer, 'Ctrl+S'], ['Enregistrer pour RDM 7 (.fle)', enregistrerFle], ['Exporter le dessin (PNG)', exporterDessin], ['Imprimer', imprimerDessin, 'Ctrl+P'], ['Éditer la notice', editerNotice]]],
  ['Modéliser', () => [['Nœuds', demarche('noeuds')], ['Matériau', demarche('materiau')], ['Section droite', demarche('section')], ['Liaisons', demarche('liaisons')], ['Charges', demarche('charges')]]],
  ['Résultats', () => ['modele'].concat(vuesDisponibles(app.res)).map(v => [v === 'modele' ? 'Modèle' : nomVue(v, app.res), () => app.montrerVue(v), '', app.vue === v])
    .concat([['Valeur en un point', valeurEnUnPoint]])],
  ['Optimiser', () => [['Optimiser la section droite…', optimiserSection]]],
  ['Outils', () => [['Cas de charges et combinaisons…', () => { app.choisirOutil(null); if (pret()) boiteCas(app); }],
    ['Comparer des sections…', () => { app.choisirOutil(null); if (pret()) boiteComparerSections(app); }]]],
  ['Unités', () => [].concat(...Object.entries({ longueur: 'Abscisses', force: 'Forces', pente: 'Pentes' }).map(([g, nom]) =>
    Object.entries(D.UNITES[g]).map(([k, u]) => [nom + ' en ' + u.nom, () => app.essayer(e => { e.unites[g] = k; }), '', app.etude.unites[g] === k])))]
];
MENUS.push(['Modules', () => articlesModules('flexion')]);
function optimiserSection() {
  if (!pret()) return;
  if (app.res.etat !== 'ok') { app.signaler(app.etude.section ? app.res.message : 'Choisis d\'abord une section droite, même approximative : elle sera remplacée.', 'info'); return; }
  boiteOptimiser(app);
}
function comparer() {
  if (!pret()) return;
  ouvrirComparaison(app.etude, () => app.aff, etudeA => { if (etudeA && JSON.stringify(etudeA) !== JSON.stringify(app.etude)) remplacerEtude(etudeA); else afficher(); });
}
if (!VOLET) MENUS.push(['Affichage', () => [
  ['Lecture facilitée', () => { if (affichage.reg.facile) reglagesParDefaut(); else changerReglages(D.reglagesFaciles()); }, '', affichage.reg.facile],
  ['Réglages d\'affichage…', boiteReglages], ['Réglages par défaut', reglagesParDefaut], ['Description', basculerPanneau, '', app.panneauVisible()],
  ['Lire à voix haute', lireTout, 'V'], ['Loupe', loupe, 'L', loupeOuverte()], ['Comparer deux études', comparer]]]);
function basculerPanneau() {
  app.panneau = !app.panneauVisible();
  afficher();
  if (app.panneau) $('#panneau').focus({ preventScroll: true });
}
function loupe() { basculerLoupe(); afficher(); }
/** Lit la consigne, la description et les résultats ; un second appui arrête. */
function lireTout() {
  if (lectureEnCours()) { arreterLecture(); afficher(); return; }
  const t = phrasesDescription(app);
  lireVoixHaute([$('#outil').innerText.replace(/Arrêter$/, '').replace(/\s+/g, ' ')].concat(t.modele, t.resultat), m => app.signaler(m, 'attention'), majBoutonLire);
}
function majBoutonLire() { const b = $('#b-lire'); if (b) b.textContent = lectureEnCours() ? 'Arrêter la lecture' : 'Lire'; }
function construireBarres() {
  MENUS.forEach(([nom], i) => $('#menus').append(html('button', {
    type: 'button', 'data-menu': nom, 'aria-haspopup': 'true',
    onclick: ev => { ev.stopPropagation(); if (menuOuvert === i) fermerMenus(); else ouvrirMenu(i); },
    onmouseenter: () => { if (menuOuvert !== null) ouvrirMenu(i); }
  }, nom)));
  remplirBarre($('#barre'), BARRE);
  // chargement affiché (cas de charges créés dans Outils) : un seul choix, sans rouvrir la boîte
  $('#barre').append(html('label', { id: 'choixChargement', hidden: true }, 'Chargement',
    html('select', { id: 'selChargement', onchange: ev => app.essayer(q => D.afficherChargement(q, ev.currentTarget.value)) })));
  DEMARCHE.forEach(([nom, lib, f], i) => $('#gauche').append(html('button', { type: 'button', id: 'g-' + nom, onclick: f }, nom === 'resultats' ? null : icone(nom), html('span', {}, html('span', { class: 'rang' }, (i + 1) + ' '), lib))));
}
let menuOuvert = null;
function remplirMenu(articles, x, y) {
  const m = $('#menu');
  m.innerHTML = '';
  articles.forEach(([nom, f, raccourci, coche]) => m.append(html('button', { type: 'button', role: coche === undefined ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': coche === undefined ? false : String(!!coche), class: coche ? 'coche' : '', onclick: () => { fermerMenus(); f(); } },
    html('span', {}, nom), raccourci ? html('kbd', {}, raccourci) : null)));
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
  if (app.auClavier) m.querySelector('button').focus();
}
let origineMenu = null;
function ouvrirMenu(i, depuis) {
  const b = depuis || $('#menus').children[i], r = b.getBoundingClientRect();
  origineMenu = b;
  fermerMenus();
  menuOuvert = i;
  b.classList.add('ouvert');
  remplirMenu(MENUS[i][1](), r.left, r.bottom);
}
function fermerMenus() {
  menuOuvert = null;
  $('#menu').hidden = true;
  $('#menu').innerHTML = '';
  Array.from($('#menus').children).forEach(b => b.classList.remove('ouvert'));
}

/* ---------------- affichage ---------------- */
/** Liste « Chargement » de la barre : cas seuls et combinaisons, visible seulement avec des cas de charges. */
function majChoixChargement(e) {
  const z = $('#choixChargement'), s = $('#selChargement'), ch = e.chargement;
  z.hidden = !ch;
  if (!ch) { s.replaceChildren(); return; }
  const options = ch.cas.map(k => [k.id, 'Cas ' + D.sigleCas(e, k) + ' seul']).concat(ch.combinaisons.map(m => [m.id, m.nom]));
  if (s.dataset.cle !== JSON.stringify(options)) { s.replaceChildren(...options.map(([v, t]) => html('option', { value: v }, t))); s.dataset.cle = JSON.stringify(options); }
  s.value = ch.affiche;
}
function afficher() {
  const e = app.etude;
  if (app.vue !== 'modele' && app.res.etat !== 'ok') app.vue = 'modele';
  // flexion déviée ou non : une vue qui n'existe plus est remplacée par la déformée
  const dispo = vuesDisponibles(app.res);
  if (app.vue !== 'modele' && !dispo.includes(app.vue)) app.vue = 'deformee';
  const fo = document.activeElement, cleFocus = fo && (fo.id === 'arreter' ? 'arreter' : fo.dataset && fo.dataset.outil);
  document.title = (e.titre ? e.titre + ' – ' : '') + 'RDM Lycée – Flexion';
  $('#titre').textContent = e.titre;
  // barres
  const etape = D.etapeEnCours(e, app.palette || etapeOutil(app.outil), app.vue);
  $('#b-annuler').disabled = !historique.peutAnnuler();
  $('#b-retablir').disabled = !historique.peutRetablir();
  ['modele'].concat(Object.keys(VUES)).forEach(v => { const b = $('#b-vue-' + v); if (!b) return; b.classList.toggle('actif', app.vue === v); b.hidden = v !== 'modele' && !dispo.includes(v); });
  DEMARCHE.forEach(([nom, , , fait]) => {
    $('#g-' + nom).classList.toggle('fait', fait(e));
    $('#g-' + nom).classList.toggle('actif', app.palette === nom);
    $('#g-' + nom).classList.toggle('enCours', nom === etape);
    if (nom === etape) $('#g-' + nom).setAttribute('aria-current', 'step'); else $('#g-' + nom).removeAttribute('aria-current');
  });
  majChoixChargement(e);
  $('#b-voir').textContent = 'Voir : ' + (app.vue === 'modele' ? 'Modèle' : nomVue(app.vue, app.res).replace('Contrainte, fibre', 'σ fibre')) + ' ▾';
  document.body.classList.toggle('sansEtude', !e.noeuds.length); document.body.classList.toggle('paletteOuverte', !!app.palette);
  // palette
  const p = $('#palette');
  p.hidden = !app.palette;
  p.innerHTML = '';
  if (app.palette) {
    p.append(html('h2', {}, PALETTES[app.palette].titre));
    PALETTES[app.palette].articles.forEach(([ic, lib, f]) => {
      const id = ic === 'supprimer' ? 'supprimer_' + app.palette.replace(/s$/, '') : ic;
      p.append(html('button', { type: 'button', 'data-outil': id, class: app.outil && app.outil.id === id ? 'actif' : '', onclick: f }, icone(ic), html('span', {}, lib)));
    });
  }
  // outil actif
  const o = $('#outil');
  o.classList.toggle('actif', !!app.outil);
  o.innerHTML = '';
  if (app.outil) {
    // charge posée avec des cas de charges : on dit dans quel cas elle va
    const k = e.chargement && etapeOutil(app.outil) === 'charges' && app.outil.id !== 'supprimer_charge' ? e.chargement.cas.find(q => q.id === e.chargement.actif) : null;
    o.append(html('strong', {}, 'Outil : ' + app.outil.nom + (app.outil.valeur ? ' ' + app.outil.valeur.texte : '') + (k ? ', dans le cas ' + D.sigleCas(e, k) : '')), ' – ' + app.outil.attente + '. ', html('span', { class: 'fin' }, 'Échap ou clic droit pour arrêter.'),
      html('button', { type: 'button', id: 'arreter', onclick: () => app.choisirOutil(null) }, 'Arrêter'));
  } else if (affichage.reg.facile) o.append(html('strong', {}, 'Étape ' + (D.ETAPES.indexOf(etape) + 1) + ' sur 6, ' + DEMARCHE.find(q => q[0] === etape)[1]), ' : ' + (e.noeuds.length ? CONSIGNES[etape] : 'clique sur Nouvelle étude') + '.');
  else if (e.noeuds.length) o.append('Aucun outil. Choisis une étape à gauche, ou clique sur un nœud, une liaison ou une charge pour modifier ou supprimer.');
  else o.append('Aucune étude ouverte.');
  // barre d'état
  const et = $('#etat');
  et.innerHTML = '';
  const pa = D.partiesSection(e), s = !e.section ? 'à choisir' : (pa.length > 1 ? pa.length + ' sections différentes' : M.section(pa[0].section).description.replace(/(\d)\.(\d)/g, '$1,$2')) + (e.orientation ? ', inclinée de ' + D.fr(e.orientation) + '°' : '');
  [['Nœuds', String(e.noeuds.length)], ['Matériau', e.materiau.nom], ['Section', s], ['Unités', app.aff.x.nom + ', ' + app.aff.force.nom + ', ' + app.aff.pente.nom + ', mm, MPa'], ['g', D.fr(e.g) + ' m/s²']]
    .concat(e.liaisons.length ? [['Structure', D.texteHyperstatique(D.degreHyperstatique(e))]] : [])
    .concat(e.chargement ? [['Chargement', D.nomChargement(e)]] : [])
    .forEach(([a, b]) => et.append(html('span', {}, html('em', {}, a + ' : '), b)));
  afficherMessage();
  // panneau Description
  const vis = app.panneauVisible(), z = $('#zone');
  $('#panneau').hidden = !vis;
  z.className = vis ? placePanneau() : '';
  $('#b-description').classList.toggle('actif', vis); $('#b-description').setAttribute('aria-pressed', vis);
  $('#b-loupe').classList.toggle('actif', loupeOuverte()); $('#b-loupe').setAttribute('aria-pressed', loupeOuverte());
  majBoutonLire();
  if (vis) remplirPanneau(app);
  // l'élément choisi au clavier existe encore ?
  if (app.selection && !objetsDessin(app.affichee()).some(q => memeObjet(q, app.selection))) app.selection = null;
  redessiner();
  // la palette et la consigne sont refaites : rendre le focus au même bouton
  if (cleFocus && !document.contains(fo)) { const q = cleFocus === 'arreter' ? $('#arreter') : $('[data-outil="' + cleFocus + '"]'); (q || $('#dessin')).focus({ preventScroll: true }); }
}
function redessiner() {
  dessiner(contexte());
  copierDessin();
}
function contexte() { return { etude: app.affichee(), res: app.res, vue: app.vue, outil: app.outil, aff: app.aff, etape: D.etapeEnCours(app.etude, app.palette || etapeOutil(app.outil), app.vue), selection: app.auClavier && document.activeElement === $('#dessin') ? app.selection : null }; }
/** Étape à laquelle appartient un outil. */
function etapeOutil(o) { return o ? Object.keys(PALETTES).find(p => PALETTES[p].articles.some(a => a[0] === o.id || (a[0] === 'supprimer' && o.id === 'supprimer_' + p.replace(/s$/, '')))) : null; }
function afficherMessage() {
  const m = $('#message'), r = app.res, e = app.etude, ch = e.chargement ? ' (' + D.nomChargement(e) + ')' : '';
  let texte = '', genre = '';
  if (app.message) { texte = app.message.texte; genre = app.message.genre; }
  else if (!e.noeuds.length) texte = '';
  else if (r.etat === 'ok') {
    const x = r.extrema, a = app.aff;
    if (affichage.reg.facile) texte = 'Calcul à jour' + ch + '. ' + D.decrireResultat(app.affichee(), r, app.vue === 'modele' ? (r.deviee ? 'f' : 'deformee') : app.vue)[0];
    else if (r.deviee) texte = 'Calcul à jour (flexion déviée)' + ch + '.  Flèche totale maximale : ' + a.fleche.txt(x.f.max) + ' à x = ' + a.x.txt(x.f.xmax) + (r.rapport ? ' (L/' + r.rapport.n + ')' : '') +
      '   |   Mfz : ' + a.moment.txt(x.Mf.abs.val) + ', Mfy : ' + a.moment.txt(x.My.abs.val) +
      (r.deviee.materiaux ? '   |   Contraintes maximales : ' + r.deviee.materiaux.map(q => q.nom + ' : ' + a.contrainte.txt(q.max) + ' (' + q.nomF + ' = ' + D.fr(q.f / 1e6) + ' MPa)').join(', ')
        : '   |   Contrainte maximale : ' + a.contrainte.txt(r.sigmaMax) + ' (' + D.contrainteLimite(e).nom + ' ' + D.fr(D.contrainteLimite(e).valeur / 1e6) + ' MPa)');
    else texte = 'Calcul à jour' + (r.alternance ? ' (q sur toutes les travées)' : '') + ch + '.  Flèche maximale : ' + a.fleche.txt(x.v.abs.val) + ' à x = ' + a.x.txt(x.v.abs.x) + (r.rapport ? ' (L/' + r.rapport.n + ')' : '') +
      '   |   Mf maximal : ' + a.moment.txt(x.Mf.abs.val) + ' à x = ' + a.x.txt(x.Mf.abs.x) +
      '   |   Contrainte maximale : ' + a.contrainte.txt(r.sigmaMax) + ' (' + D.contrainteLimite(e).nom + ' ' + D.fr(D.contrainteLimite(e).valeur / 1e6) + ' MPa)';
    genre = 'ok';
    if (r.alternance) texte += (affichage.reg.facile ? ' ' : '   |   ') + D.resumeAlternance(r, affichage.reg.facile ? null : a) + ', contrainte jusqu’à ' + a.contrainte.txt(r.alternance.sigmaMax) + (affichage.reg.facile ? '.' : '');
    if (r.alternanceRefusee) { texte += ' ' + r.alternanceRefusee; genre = 'attention'; }
    const trop = r.deviee && r.deviee.materiaux ? r.deviee.materiaux.find(q => q.max > q.f) : null;
    if (trop) { texte += (affichage.reg.facile ? ' ' : '. ') + trop.nom + ' : la contrainte dépasse ' + trop.nomF + '.'; genre = 'attention'; }
    else if (!(r.deviee && r.deviee.materiaux) && Math.max(r.sigmaMax, r.alternance ? r.alternance.sigmaMax : 0) > D.contrainteLimite(e).valeur) { const nl = D.contrainteLimite(e).nom; texte += (affichage.reg.facile ? ' ' : '. ') + nl.charAt(0).toUpperCase() + nl.slice(1) + ' dépassée.'; genre = 'attention'; }
    // flèche admissible L/n du cahier des charges : travée la plus défavorable
    const vf = D.verifierFleche(e, r);
    if (vf && vf.fleche > 1e-12) {
      const ou = D.segmentsFlecheAdmissible(e, vf.n).length > 1 ? ' (' + vf.type + ' de ' + app.aff.x.txt(vf.L) + ')' : '';
      texte += (affichage.reg.facile ? ' ' : '   |   ') + 'Flèche : L/' + vf.rapport + (vf.ok ? ' ≥ L/' + vf.n + ', convient' : ' < L/' + vf.n + ou + '. Flèche admissible dépassée') + '.';
      if (!vf.ok) genre = 'attention';
    }
  } else if (r.etat === 'incomplet') { texte = r.message; genre = 'info'; }
  else { texte = r.message; genre = 'erreur'; }
  m.textContent = texte;
  m.className = genre;
  m.hidden = !texte;
  // écran d'accueil : proposer l'étude gardée, sans l'ouvrir d'office (ordinateur partagé)
  const s = !VOLET && !texte && !e.noeuds.length && D.relireSauvegarde(stockage());
  if (s) {
    m.hidden = false;
    m.className = 'info';
    const d = new Date(s.date);
    m.append('Étude gardée sur cet ordinateur : ' + (s.etude.titre || 'sans nom') + ', ' + s.etude.noeuds.length + ' nœuds (' +
      d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '). ',
      html('button', { type: 'button', id: 'reprendre', onclick: reprendre }, 'Reprendre'), ' ',
      html('button', { type: 'button', id: 'oublier', onclick: () => { D.effacerSauvegarde(stockage()); afficher(); } }, 'Effacer'));
  }
}

/* ---------------- souris et clavier ---------------- */
function position(ev) {
  const r = $('#dessin').getBoundingClientRect();
  return [(ev.clientX - r.left) * geo.W / r.width, (ev.clientY - r.top) * geo.H / r.height];
}
function noeudProche(px, py) {
  if (py < geo.yP - 90 || py > geo.yP + 90) return null;
  let best = null, dm = 26;
  app.etude.noeuds.forEach(n => { const d = Math.abs(xPix(n.x) - px); if (d < dm) { dm = d; best = n; } });
  return best;
}
function cibleDe(ev) {
  const t = ev.target.closest && ev.target.closest('[data-noeud],[data-liaison],[data-charge]');
  return t ? t.dataset : {};
}
function clicDessin(ev) {
  if (!app.etude.noeuds.length) return;
  const [px, py] = position(ev), c = cibleDe(ev), o = app.outil;
  if (!o) { if (c.noeud || c.liaison || c.charge) menuObjet(c, ev); return; }
  if (o.cible === 'noeud') {
    const n = noeudProche(px, py);
    if (n) o.agir(n.id, o); else app.signaler('Clique plus près d\'un nœud (cercle numéroté).', 'info');
  } else if (o.cible === 'poutre') {
    if (Math.abs(py - geo.yP) < 40 && px >= geo.X0 - 5 && px <= geo.X1 + 5) {
      // abscisse arrondie (centième de la poutre ou mieux), modifiable dans la boîte
      const pas = Math.pow(10, Math.floor(Math.log10((geo.xB - geo.xA) / 100)));
      o.agir(+Math.max(geo.xA, Math.min(geo.xB, Math.round(xReel(px) / pas) * pas)).toPrecision(10));
    } else app.signaler('Clique sur la poutre.', 'info');
  } else if (o.cible === 'liaison') {
    const n = noeudProche(px, py), l = c.liaison ? { id: c.liaison } : (n && app.etude.liaisons.find(q => q.noeud === n.id));
    if (l) o.agir(l.id); else app.signaler('Clique sur le dessin d\'une liaison.', 'info');
  } else if (o.cible === 'charge') {
    if (c.charge) o.agir(c.charge); else app.signaler('Clique sur le dessin d\'une charge.', 'info');
  }
}
/** Petit menu d'un objet du dessin : modifier ou supprimer. */
function menuObjet(c, ev) {
  ev.stopPropagation();
  const e = app.etude;
  let articles = [];
  if (c.noeud) {
    const n = D.noeud(e, c.noeud), k = D.numero(e, c.noeud);
    articles = [['Modifier l\'abscisse du nœud ' + k, () => boiteNoeud(app, { id: n.id, x: n.x })], ['Supprimer le nœud ' + k, () => retirerNoeud(n.id)]];
    e.liaisons.filter(l => l.noeud === n.id).forEach(l => { articles = articles.concat(articlesLiaison(l)); });
  } else if (c.liaison) articles = articlesLiaison(e.liaisons.find(l => l.id === c.liaison));
  else {
    if (horsCombinaison()) return;
    const q = c.charge === 'alternance' ? { id: 'alternance', type: 'alternance' } : e.charges.find(x => x.id === c.charge), nom = q.type === 'alternance' ? 'charge variable, travée par travée' : D.CHARGES[q.type].nom.toLowerCase();
    articles = [['Modifier : ' + nom, () => {
      if (q.type === 'force') boiteForce(app, q.noeud, q);
      else if (q.type === 'poids_propre') boitePesanteur(app);
      else if (q.type === 'alternance') boiteAlternance(app);
      else boiteRepartie(app, q.type, q.origine, q);
    }], ['Supprimer : ' + nom, () => app.essayer(x => D.supprimerCharge(x, q.id))]];
  }
  remplirMenu(articles, ev.clientX + 4, ev.clientY + 4);
}
function articlesLiaison(l) {
  const d = D.LIAISONS[l.type], nom = d.nom.toLowerCase();
  const m = d.grandeur ? [['Modifier : ' + nom, () => boiteLiaison(app, l.type, l.noeud, l.valeur)]]
    : [['Remplacer : ' + nom, () => { app.palette = 'liaisons'; app.choisirOutil(null); app.signaler('Choisis la nouvelle liaison puis clique sur le nœud ' + D.numero(app.etude, l.noeud) + ' : elle remplacera l\'ancienne.', 'info'); }]];
  return m.concat([['Supprimer : ' + nom, () => app.essayer(e => D.supprimerLiaison(e, l.id))]]);
}
function annuler() { if (historique.peutAnnuler()) remonter(historique.annuler, 'Annulé'); }
function retablir() { if (historique.peutRetablir()) remonter(historique.retablir, 'Rétabli'); }
function remonter(f, mot) {
  const avant = app.etude;
  f();
  app.message = null;
  app.actualiser();
  garder();
  annoncerTexte(mot + '. ' + D.annoncer(avant, app.etude).join('. '));
}
function clavier(ev) {
  if ($('#boite').open) return;
  if (clavierMenu(ev, fermerMenus, menuOuvert === null || origineMenu === $('#b-voir') ? null : pas => ouvrirMenu((menuOuvert + pas + MENUS.length) % MENUS.length))) return;
  if (ev.key === 'Escape') {
    cacherBulle();
    if (!$('#menu').hidden) { const o = origineMenu; fermerMenus(); (o && document.contains(o) ? o : $('#dessin')).focus(); }
    else if (app.outil) app.choisirOutil(null);
    else if (app.palette) app.fermerPalette();
    return;
  }
  if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) {
    if (ev.key.toLowerCase() === 'l') { loupe(); ev.preventDefault(); return; }
    if (ev.key.toLowerCase() === 'v') { lireTout(); ev.preventDefault(); return; }
    if (ev.target === $('#dessin') && clavierDessin(ev)) { ev.preventDefault(); return; }
    if (ev.target.parentElement === $('#menus') && ev.key === 'ArrowDown') { ev.preventDefault(); ouvrirMenu(Array.from($('#menus').children).indexOf(ev.target)); return; }
  }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const k = ev.key.toLowerCase();
  const f = k === 'z' && !ev.shiftKey ? annuler : (k === 'y' || (k === 'z' && ev.shiftKey) ? retablir : { s: enregistrer, o: ouvrir, p: imprimerDessin }[k]);
  if (f) { ev.preventDefault(); f(); }
}

/** Dessin au clavier : flèches, Entrée, Suppr. */
function clavierDessin(ev) {
  if (!app.etude.noeuds.length) return false;
  if (/^(Arrow|Home$|End$)/.test(ev.key)) { choisirObjet(deplacerSelection(app.affichee(), app.selection, ev.key)); return true; }
  if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Delete') return false;
  if (!app.selection) { choisirObjet(deplacerSelection(app.affichee(), null, 'Home')); return true; }
  const s = app.selection, o = app.outil, n = s.genre === 'noeud' ? s.id : objetsDessin(app.affichee()).find(q => memeObjet(q, s)).noeud;
  if (ev.key === 'Delete') {
    if (s.genre === 'noeud') retirerNoeud(s.id);
    else if (s.genre === 'charge' && horsCombinaison()) return true;
    else app.essayer(e => (s.genre === 'liaison' ? D.supprimerLiaison : D.supprimerCharge)(e, s.id));
    return true;
  }
  if (!o) { ouvrirMenuSelection(); return true; }
  if (o.cible === 'noeud') o.agir(n, o);
  else if (o.cible === 'poutre') {
    // milieu du tronçon qui suit le nœud choisi ; l'abscisse se corrige dans la boîte
    const l = app.etude.noeuds, i = Math.min(l.findIndex(q => q.id === n), l.length - 2);
    o.agir(+((l[i].x + l[i + 1].x) / 2).toPrecision(6));
  } else {
    const q = o.cible === 'liaison' ? app.etude.liaisons.find(x => x.id === s.id || (s.genre === 'noeud' && x.noeud === n))
      : app.affichee().charges.find(x => x.id === s.id || (s.genre === 'noeud' && x.noeud === n));
    if (q) o.agir(q.id); else app.signaler('Choisis ' + (o.cible === 'liaison' ? 'une liaison' : 'une charge') + ' avec les flèches haut et bas.', 'info');
  }
  return true;
}
function choisirObjet(o) {
  app.selection = o;
  redessiner();
  if (!o) return;
  const t = decrireObjet(app, o), [x, y] = pointObjet(app, o), r = $('#dessin').getBoundingClientRect();
  annoncerTexte(t);
  montrerBulle(t, r.left + x * r.width / geo.W, r.top + y * r.height / geo.H + 20);
  viserLoupe(x, y);
}
function ouvrirMenuSelection() {
  const s = app.selection, [x, y] = pointObjet(app, s), r = $('#dessin').getBoundingClientRect();
  cacherBulle();
  origineMenu = $('#dessin');
  menuObjet({ [s.genre]: s.id }, { stopPropagation() {}, clientX: r.left + x * r.width / geo.W, clientY: r.top + y * r.height / geo.H });
}

/* ---------------- fichier ---------------- */
function nomFichier() {
  return (app.etude.titre || 'poutre').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'poutre';
}
function enregistrer() {
  if (!pret()) return;
  telecharger(D.versFichier(app.etude), 'application/json', nomFichier() + '.json');
  app.enregistre = true;
}
function enregistrerFle() {
  if (!pret()) return;
  try {
    const nom = nomFichier() + '.fle';
    // RDM 7 – Flexion n'a pas de cas de charges : on écrit le chargement affiché (cas seul ou combinaison)
    telecharger(D.octetsFle(D.ecrireFle(app.affichee(), nom, new Date().toLocaleDateString('fr-FR'))), 'application/octet-stream', nom);
    if (app.etude.chargement) app.signaler('Étude enregistrée pour RDM 7 : ' + nom + ' (dossier Téléchargements), avec les charges de ' + D.nomChargement(app.etude) + '. RDM 7 – Flexion n’a pas de cas de charges : pour un autre chargement, affiche-le puis enregistre de nouveau.', 'info');
  } catch (err) { app.signaler(err.message); }
}
/** Image PNG du dessin, pour un compte rendu : les styles calculés sont recopiés dans le dessin. */
function exporterDessin() {
  if (!pret()) return;
  const source = $('#dessin'), c = copieDessin(), l = source.clientWidth, h = source.clientHeight, zoom = 2;
  const a = source.querySelectorAll('*:not(#guide):not(#guide *)'), b = c.querySelectorAll('*');
  b.forEach((q, i) => { if (!a[i]) return; const t = getComputedStyle(a[i]); q.setAttribute('style', ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap', 'opacity', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'letter-spacing', 'visibility'].map(p => p + ':' + t.getPropertyValue(p)).join(';')); });
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', l * zoom); c.setAttribute('height', h * zoom); c.style.background = getComputedStyle(source).backgroundColor;
  const image = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' }));
  image.onload = () => {
    const t = html('canvas', { width: l * zoom, height: h * zoom }), x = t.getContext('2d');
    x.fillStyle = getComputedStyle(source).backgroundColor; x.fillRect(0, 0, t.width, t.height); x.drawImage(image, 0, 0); URL.revokeObjectURL(url);
    t.toBlob(q => telecharger(q, 'image/png', nomFichier() + '.png'));
  };
  image.onerror = () => { URL.revokeObjectURL(url); app.signaler('Le dessin n\'a pas pu être exporté.'); };
  image.src = url;
}
function telecharger(contenu, type, nom) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = html('a', { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  app.signaler((type === 'image/png' ? 'Dessin enregistré : ' : 'Étude enregistrée : ') + nom + ' (dossier Téléchargements).', 'info');
}
function exemples() {
  ouvrirBoite({
    id: 'exemples', titre: 'Exemples', sansOK: true, corps: [html('div', { class: 'bibliotheque' }, D.EXEMPLES.map(x => html('button', { type: 'button', 'data-exemple': x.nom, 'data-action': 'exemple', onclick: () => { $('#boite').close(); remplacerEtude(x.creer()); } }, x.nom))),
      html('p', { class: 'aide' }, 'L\'exemple remplace l\'étude en cours (Ctrl+Z pour revenir).')]
  });
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function fichierChoisi() {
  const f = $('#fichier').files[0];
  if (!f) return;
  f.arrayBuffer().then(b => {
    if (!/\.fle$/i.test(f.name)) { remplacerEtude(D.depuisFichier(new TextDecoder().decode(b))); return; }
    const r = D.lireFle(new TextDecoder('windows-1252').decode(b)); // fichier de RDM 7
    remplacerEtude(r.etude);
    if (r.avertissements.length) app.signaler(r.avertissements.join(' '), 'info');
  }).catch(err => app.signaler(err.message));
}

/* ---------------- notice et impression ---------------- */
function contenuNotice() {
  const z = html('div', { class: 'notice' }, html('h1', {}, 'Notice de calcul – Flexion'),
    html('p', {}, (app.etude.titre ? 'Étude : ' + app.etude.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '.'));
  D.construireNotice(app.etude, app.res).forEach(p => {
    z.append(html('section', {}, html('h2', {}, p.titre), p.textes.map(t => html('p', {}, t)),
      p.tableau ? html('table', {}, html('thead', {}, html('tr', {}, p.tableau.entetes.map(t => html('th', {}, t)))),
        html('tbody', {}, p.tableau.lignes.map(l => html('tr', {}, l.map(t => html('td', {}, t)))))) : null));
  });
  return z;
}
function copieDessin() {
  const c = $('#dessin').cloneNode(true);
  c.removeAttribute('id');
  const g = c.querySelector('#guide');
  if (g) g.remove();
  // identifiants propres à la copie : sinon les pointes de flèches renvoient au dessin masqué
  c.querySelectorAll('[id]').forEach(q => { q.id = 'copie-' + q.id; });
  c.querySelectorAll('[marker-end]').forEach(q => q.setAttribute('marker-end', q.getAttribute('marker-end').replace('#', '#copie-')));
  return c;
}
function imprimer(...contenu) {
  const z = $('#impression');
  z.innerHTML = '';
  z.append(...contenu);
  window.print();
}
function editerNotice() {
  if (!pret()) return;
  ouvrirBoite({
    id: 'notice', titre: 'Notice de calcul', large: true, sansOK: true, corps: [contenuNotice()],
    boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => imprimer(copieDessin(), contenuNotice()) }, 'Imprimer la notice')]
  });
}
function imprimerDessin() {
  if (!pret()) return;
  imprimer(html('h1', {}, app.etude.titre || 'Étude de poutre – Flexion'), copieDessin(), html('p', {}, app.res.etat === 'ok' ? $('#message').textContent : app.res.message));
}

/* ---------------- démarrage ---------------- */
construireBarres();
affichage.surChangement = () => { if (app.aff) { app.panneau = null; afficher(); } };
chargerReglages();
if (VOLET) document.body.classList.add('volet');
$('#dessin').addEventListener('click', clicDessin);
$('#dessin').addEventListener('mousemove', ev => {
  const [x, y] = position(ev), q = ev.target.closest && ev.target.closest('[data-bulle]');
  lireSurvol(contexte(), x, y);
  viserLoupe(x, y);
  montrerBulle(q ? q.dataset.bulle : '', ev.clientX, ev.clientY);
});
$('#dessin').addEventListener('mouseleave', () => { lireSurvol(contexte(), -1, -1); cacherBulle(); });
$('#dessin').addEventListener('focus', () => { if (app.auClavier && app.etude.noeuds.length) choisirObjet(app.selection || deplacerSelection(app.affichee(), null, 'Home')); });
$('#dessin').addEventListener('blur', () => { cacherBulle(); if ($('#dessin .selection')) redessiner(); });
// l'élève se sert-il du clavier ou de la souris ? (contour de l'élément choisi)
document.addEventListener('keydown', ev => { if (/^(Tab|Enter| |Home|End|Arrow.*)$/.test(ev.key)) app.auClavier = true; }, true);
document.addEventListener('pointerdown', () => { app.auClavier = false; }, true);
['fermee', 'close'].forEach(q => $('#boite').addEventListener(q, () => { if (!$('#boite').open && (app.outil || document.activeElement === document.body)) $('#dessin').focus({ preventScroll: true }); }));
$('#dessin').addEventListener('contextmenu', ev => {
  ev.preventDefault();
  if (app.outil) { app.choisirOutil(null); return; }
  const c = cibleDe(ev);
  if (c.noeud || c.liaison || c.charge) menuObjet(c, ev);
});
document.addEventListener('click', ev => { if (!ev.target.closest('#menu')) fermerMenus(); });
document.addEventListener('keydown', clavier);
$('#fichier').addEventListener('change', fichierChoisi);
window.addEventListener('resize', () => afficher());
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!app.enregistre) ev.preventDefault(); });
app.actualiser();
attendreEtude(remplacerEtude);
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('flexion', { nouvelle: () => boiteNouvelleEtude(app), exemples });
