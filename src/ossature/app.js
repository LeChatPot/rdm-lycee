/* =====================================================================
   Page Ossatures – application : menus, barres, palettes, outils, souris,
   clavier, fichiers. Organisation de l'écran reprise de RDM 7.
   ===================================================================== */
import { articlesModules } from '../interface/modules.js';
import { brancherAccueil } from '../interface/accueil.js';
import { $, html, svg, icone, remplirBarre } from '../interface/base.js';
import { ouvrirBoite } from '../interface/boite.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from '../interface/affichage.js';
import { lireVoixHaute, arreterLecture, lectureEnCours } from '../interface/voix.js';
import { loupeOuverte, basculerLoupe, copierDessin, viserLoupe } from '../interface/loupe.js';
import { phrasesDescription, remplirPanneau, placePanneau } from '../interface/panneau.js';
import { annoncerTexte, montrerBulle, cacherBulle, clavierMenu } from '../interface/aide_clavier.js';
import {
  ossatureVide, versFichierOss, depuisFichierOss, LIAISONS_OSSATURE, DIRECTIONS, noeudOss, poutreOss, numNoeud, numPoutre, longueurPoutre, groupes, casOss, chargeOss, nomChargement, afficherChargement, garderReferenceOss,
  ajouterNoeudOss, supprimerNoeudOss, ajouterPoutre, supprimerPoutre, poserRotule, articulerNoeud, toutArticuler, poserLiaisonOss, supprimerLiaisonOss, poserForceOss, poserTravee, poserRepartieOss, poserPoids, poserTemperature, supprimerChargeOss, poserMasse, supprimerMasse, masseOss
} from './etude.js';
import { resoudreOssature, resoudreFlambement, resoudreModes } from './resolution.js';
import { annoncerOssature, etapeOssature, ETAPES_OSSATURE, phraseNoeud, phraseChargeOss, bulleNoeudOss, bullePoutre, texteLiaisonOss, nomCharge, phraseMasse } from './description.js';
import { noticeOssature } from './notice.js';
import { ecrirePor, octetsPor, lirePor } from './fichier_por.js';
import { VUES_OSS, geo, X, Y, surGrille, dessinerOssature, animerForme, valeurMode } from './dessin.js';
import { boiteNouvelleOss, boiteExemplesOss, boiteNoeudOss, boiteNoeudSurPoutre, boiteSectionOss, boiteMateriauOss, boiteValeurLiaisonOss, boiteModifierLiaison, boiteForceOss, boiteTravee, boiteRepartieOss, boiteTemperature, boiteModifierCharge, boiteCas, boiteResultatPoutre, boiteComparaisonOss, boiteMasse } from './boites.js';

const CLE_OSSATURE = 'rdm-lycee-ossature';
const historique = D.creerHistorique(ossatureVide());
const app = {
  etude: historique.courant(), res: null, aff: null, vue: 'modele', outil: null, palette: null, message: null, enregistre: true, selection: null, auClavier: false, panneau: null, mode: 0, barres: true, anime: 0,
  /** Seule porte de modification de l'étude : historique, calcul et dessin suivent. */
  modifier(op) {
    const avant = app.etude, r = historique.modifier(op);
    app.message = null;
    app.actualiser();
    garder();
    annoncerTexte(annoncerOssature(avant, app.etude).join('. '));
    return r;
  },
  essayer(op) { try { return app.modifier(op); } catch (err) { app.signaler(err.message); return undefined; } },
  signaler(texte, genre) { app.message = texte ? { texte, genre: genre || 'erreur' } : null; afficherMessage(); },
  panneauVisible() { return app.panneau === null ? affichage.reg.description && placePanneau() !== 'seul' : app.panneau; },
  actualiser() {
    app.etude = historique.courant();
    app.aff = D.afficheurs(app.etude.unites);
    app.res = resoudreOssature(app.etude);
    if (['flambement', 'modes'].includes(app.vue) && !calculPropre(app.vue).ok) app.vue = 'modele';
    afficher();
  },
  remplacer(e) {
    app.modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); });
    app.palette = null; app.vue = 'modele'; geo.zoom = { z: 1, dx: 0, dy: 0 };
    app.choisirOutil(null);
  },
  montrerVue(v) {
    if (v === 'flambement' || v === 'modes') {
      const p = calculPropre(v);
      if (!p.ok) { app.vue = 'modele'; afficher(); app.signaler(p.message); return; }
      if (app.vue !== v) app.mode = 0;
    } else if (v !== 'modele' && app.res.etat !== 'ok') { app.vue = 'modele'; afficher(); app.signaler(app.res.message); return; }
    app.vue = v; app.message = null;
    afficher();
  },
  choisirOutil(o) {
    app.outil = o; app.message = null;
    if (o && placePanneau() === 'seul') app.panneau = null;
    if (o && app.vue !== 'modele') app.vue = 'modele';
    if (o && !app.selection && app.etude.noeuds.length) app.selection = { genre: 'noeud', id: app.etude.noeuds[0].id };
    afficher();
    if (o) $('#dessin').focus({ preventScroll: true });
  },
  ouvrirPalette(nom) {
    if (nom !== 'noeuds' && !pret()) return;
    app.palette = app.palette === nom ? null : nom;
    afficher();
  },
  fermerPalette() { app.palette = null; afficher(); }
};
/** Flambement ou modes propres : calculés à la demande, gardés jusqu'à la prochaine modification. */
function calculPropre(v) {
  const p = app.res.propre = app.res.propre || {};
  if (!p[v]) p[v] = v === 'flambement' ? resoudreFlambement(app.etude, app.res) : resoudreModes(app.etude, { barres: app.barres });
  return p[v];
}
function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function garder() {
  if (!app.etude.noeuds.length) return;
  try { stockage().setItem(CLE_OSSATURE, JSON.stringify({ date: Date.now(), etude: versFichierOss(app.etude) })); app.enregistre = true; } catch (err) { app.enregistre = false; }
}
function relire() { try { const o = JSON.parse(stockage().getItem(CLE_OSSATURE)); return o && { date: o.date, etude: depuisFichierOss(o.etude) }; } catch (err) { return null; } }
function reprendre() { const s = relire(); if (s) app.remplacer(s.etude); else app.signaler('Aucune étude gardée sur cet ordinateur.', 'info'); }
function pret() {
  if (app.etude.noeuds.length) return true;
  app.signaler('Commence par Nouvelle étude : choisis une ossature toute prête, ou place tes nœuds.');
  return false;
}
function pretPoutres() { if (!pret()) return false; if (app.etude.poutres.length) return true; app.signaler('Relie d\'abord les nœuds par des poutres.'); return false; }

/* ---------------- outils ---------------- */
function outilLiaisonOss(type) {
  const d = LIAISONS_OSSATURE[type];
  return { id: type, nom: d.nom.toLowerCase(), attente: 'clique sur un nœud', cible: 'noeud',
    valeurDabord: d.grandeur ? suite => boiteValeurLiaisonOss(type, v => suite({ v, texte: D.frCourt(v / d.k, 5) + ' ' + d.unite })) : null,
    agir: (id, o) => app.essayer(e => poserLiaisonOss(e, id, type, o.valeur ? o.valeur.v : undefined)) };
}
function texteForce(v) { return [v.Fx ? 'Fx = ' + app.aff.force.donnee(v.Fx) : '', v.Fy ? 'Fy = ' + app.aff.force.donnee(v.Fy) : '', v.Mz ? 'Mz = ' + app.aff.moment.donnee(v.Mz) : ''].filter(Boolean).join(', '); }
function dire(remplace, quoi) { if (remplace) app.signaler(quoi + ' est remplacée (pas de cumul).', 'info'); }
const numN = id => numNoeud(app.etude, id), numP = id => numPoutre(app.etude, id);
const OUTILS = {
  noeud: { id: 'noeud', nom: 'placer des nœuds', attente: 'clique sur la grille', cible: 'grille', agir: (x, y) => { const n = app.essayer(e => ajouterNoeudOss(e, x, y)); if (n) app.signaler('Nœud ' + numN(n.id) + ' en x = ' + app.aff.x.txt(x) + ', y = ' + app.aff.x.txt(y) + '.', 'info'); } },
  noeud_poutre: { id: 'noeud_poutre', nom: 'nœud sur une poutre', attente: 'clique sur la poutre à couper', cible: 'poutre', agir: id => boiteNoeudSurPoutre(app, id) },
  deplacer_noeud: { id: 'deplacer_noeud', nom: 'déplacer un nœud', attente: 'clique sur le nœud', cible: 'noeud', agir: id => boiteNoeudOss(app, id) },
  supprimer_noeud: { id: 'supprimer_noeud', nom: 'supprimer un nœud', attente: 'clique sur le nœud à supprimer', cible: 'noeud', agir: id => retirerNoeud(id) },
  poutre: {
    id: 'poutre', nom: 'poutre', attente: 'clique sur le nœud d\'origine', cible: 'noeud',
    agir: (id, o) => {
      if (!o.origine || o.origine === id) { o.origine = o.origine === id ? null : id; } else {
        const r = app.essayer(e => ajouterPoutre(e, o.origine, id).length);
        if (r > 1) app.signaler('La poutre passe par d\'autres nœuds : elle est coupée en ' + r + '.', 'info');
        o.origine = id; // la poutre suivante part d'ici, comme « série de nœuds » dans RDM 7
      }
      o.attente = o.origine ? 'clique sur le nœud suivant (origine : nœud ' + numN(o.origine) + ', reclique dessus pour changer d\'origine)' : 'clique sur le nœud d\'origine';
      const m = app.message; afficher(); if (m) app.signaler(m.texte, m.genre);
    }
  },
  supprimer_poutre: { id: 'supprimer_poutre', nom: 'supprimer une poutre', attente: 'clique sur la poutre à supprimer', cible: 'poutre', agir: id => app.essayer(e => supprimerPoutre(e, id)) },
  rotule_bout: { id: 'rotule_bout', nom: 'rotule au bout d\'une poutre', attente: 'clique sur la poutre, près du bout', cible: 'bout', agir: (id, o, b) => app.essayer(e => poserRotule(e, id, b, true)) },
  rotule_barre: { id: 'rotule_barre', nom: 'barre articulée aux deux bouts', attente: 'clique sur la poutre', cible: 'poutre', agir: id => app.essayer(e => poserRotule(e, id, 'ab', true)) },
  rotule_noeud: { id: 'rotule_noeud', nom: 'rotule sur un nœud', attente: 'clique sur le nœud', cible: 'noeud', agir: id => app.essayer(e => articulerNoeud(e, id)) },
  supprimer_rotule: { id: 'supprimer_rotule', nom: 'retirer une rotule', attente: 'clique sur la poutre, près de la rotule', cible: 'bout', agir: (id, o, b) => app.essayer(e => poserRotule(e, id, b, false)) },
  section_poutre: { id: 'section_poutre', nom: 'section d\'une poutre', attente: 'clique sur la poutre', cible: 'poutre', agir: id => boiteSectionOss(app, [id]) },
  supprimer_liaison: { id: 'supprimer_liaison', nom: 'supprimer une liaison', attente: 'clique sur la liaison à supprimer', cible: 'liaison', agir: id => app.essayer(e => supprimerLiaisonOss(e, id)) },
  force: { id: 'force', nom: 'force sur un nœud', attente: 'clique sur le nœud', cible: 'noeud', valeurDabord: suite => boiteForceOss(app, v => suite(Object.assign(v, { texte: texteForce(v) }))), agir: (id, o) => dire(app.essayer(e => poserForceOss(e, id, o.valeur)), 'La force du nœud ' + numN(id)) },
  travee: { id: 'travee', nom: 'force sur une poutre', attente: 'clique sur la poutre', cible: 'poutre', valeurDabord: suite => boiteTravee(app, v => suite(Object.assign(v, { texte: texteForce(v) + (v.d === null ? ' au milieu' : ' à ' + app.aff.x.txt(v.d)) }))), agir: (id, o) => dire(app.essayer(e => poserTravee(e, id, Object.assign({}, o.valeur, { d: o.valeur.d === null ? longueurPoutre(e, poutreOss(e, id)) / 2 : o.valeur.d }))), 'La force de la poutre ' + numP(id)) },
  repartie: { id: 'repartie', nom: 'charge répartie', attente: 'clique sur la poutre', cible: 'poutre', valeurDabord: suite => boiteRepartieOss(app, v => suite(Object.assign(v, { texte: app.aff.repartie.donnee(v.q1) + (v.q2 !== v.q1 ? ' à ' + app.aff.repartie.donnee(v.q2) : '') + ', ' + DIRECTIONS[v.dir].court }))), agir: (id, o) => dire(app.essayer(e => poserRepartieOss(e, id, o.valeur)), 'La charge de la poutre ' + numP(id)) },
  temperature: { id: 'temperature', nom: 'variation de température', attente: 'clique sur la poutre', cible: 'poutre', valeurDabord: suite => boiteTemperature(app, v => suite({ v, texte: D.fr(v) + ' °C' })), agir: (id, o) => dire(app.essayer(e => poserTemperature(e, id, o.valeur.v)), 'La température de la poutre ' + numP(id)) },
  masse_noeud: { id: 'masse_noeud', nom: 'masse sur un nœud', attente: 'clique sur le nœud', cible: 'noeud', valeurDabord: suite => boiteMasse(app, true, v => suite({ v, texte: D.frCourt(v, 5) + ' kg' })), agir: (id, o) => dire(app.essayer(e => poserMasse(e, { noeud: id, valeur: o.valeur.v })), 'La masse du nœud ' + numN(id)) },
  masse_poutre: { id: 'masse_poutre', nom: 'masse répartie', attente: 'clique sur la poutre', cible: 'poutre', valeurDabord: suite => boiteMasse(app, false, v => suite({ v, texte: D.frCourt(v, 5) + ' kg/m' })), agir: (id, o) => dire(app.essayer(e => poserMasse(e, { poutre: id, valeur: o.valeur.v })), 'La masse de la poutre ' + numP(id)) },
  supprimer_charge: { id: 'supprimer_charge', nom: 'supprimer une charge', attente: 'clique sur la charge à supprimer', cible: 'charge', agir: id => app.essayer(e => supprimerChargeOss(e, id)) }
};
Object.keys(LIAISONS_OSSATURE).forEach(t => { OUTILS[t] = outilLiaisonOss(t); });
function etroit() { return innerWidth <= 760 || D.echelle(affichage.reg) > 1.3; }
function prendre(nom) {
  const o = OUTILS[nom], poutres = ['poutre', 'bout'].includes(o.cible) && nom !== 'poutre';
  if (poutres && !pretPoutres()) return;
  if (nom === 'poutre' && app.etude.noeuds.length < 2) { app.signaler('Place d\'abord deux nœuds.'); return; }
  if (o.valeurDabord) { app.choisirOutil(null); o.valeurDabord(v => { if (etroit()) app.palette = null; app.choisirOutil(Object.assign({}, o, { valeur: v })); }); return; }
  if (etroit()) app.palette = null;
  app.choisirOutil(Object.assign({}, o));
}
function retirerNoeud(id) {
  const n = numN(id), k = app.essayer(e => supprimerNoeudOss(e, id));
  if (k) app.signaler('Nœud ' + n + ' supprimé, avec ' + k + (k > 1 ? ' éléments qui y étaient attachés.' : ' élément qui y était attaché.') + ' Ctrl+Z pour revenir en arrière.', 'info');
}
function poidsPropre() { app.choisirOutil(null); if (pretPoutres()) app.essayer(e => poserPoids(e)); }
function temperatureTout() { app.choisirOutil(null); if (pretPoutres()) boiteTemperature(app, v => app.modifier(e => poserTemperature(e, null, v))); }
const PALETTES = {
  noeuds: { titre: 'Nœuds', articles: [['ajouter_noeud', 'Placer des nœuds', 'noeud'], ['abscisses', 'Nœud par coordonnées', () => boiteNoeudOss(app)], ['noeud_poutre', 'Nœud sur une poutre', 'noeud_poutre'], ['deplacement', 'Déplacer un nœud', 'deplacer_noeud'], ['supprimer', 'Supprimer un nœud', 'supprimer_noeud']] },
  poutres: { titre: 'Poutres', articles: [['barre', 'Relier des nœuds', 'poutre'], ['supprimer', 'Supprimer une poutre', 'supprimer_poutre']] },
  rotules: { titre: 'Rotules (relaxations)', articles: [['rotule', 'Au bout d\'une poutre', 'rotule_bout'], ['barre', 'Barre articulée aux deux bouts', 'rotule_barre'], ['rotule', 'Sur un nœud', 'rotule_noeud'], ['rotule', 'Tout articuler (treillis)', () => { if (pretPoutres()) app.essayer(e => toutArticuler(e, true)); }], ['section', 'Tout encastrer', () => { if (pretPoutres()) app.essayer(e => toutArticuler(e, false)); }], ['supprimer', 'Retirer une rotule', 'supprimer_rotule']] },
  sections: { titre: 'Sections et matériaux', articles: [['section', 'Section droite', () => { if (pretPoutres()) boiteSectionOss(app); }], ['section', 'Section d\'une seule poutre', 'section_poutre'], ['materiau', 'Matériau', () => { if (pretPoutres()) boiteMateriauOss(app); }]] },
  liaisons: { titre: 'Liaisons', articles: [['encastrement', 'encastrement'], ['appui', 'articulation'], ['appui', 'appui'], ['appui', 'appui_u'], ['appui', 'appui_incline'], ['pente_nulle', 'pente_nulle'], ['ressort_v', 'ressort_u'], ['ressort_v', 'ressort_v'], ['ressort_r', 'ressort_r'], ['deplacement', 'dep_u'], ['deplacement', 'dep_v'], ['rotation', 'rotation']].map(([i, t]) => [i, LIAISONS_OSSATURE[t].nom, t]).concat([['supprimer', 'Supprimer une liaison', 'supprimer_liaison']]) },
  charges: { titre: 'Charges', articles: [['force', 'Force sur un nœud', 'force'], ['force', 'Force sur une poutre', 'travee'], ['uniforme', 'Charge répartie', 'repartie'], ['poids_propre', 'Poids propre', poidsPropre], ['temperature', 'Température d\'une poutre', 'temperature'], ['temperature', 'Température de tout', temperatureTout], ['masse', 'Masse sur un nœud', 'masse_noeud'], ['masse', 'Masse répartie', 'masse_poutre'], ['charges', 'Cas et combinaisons', () => boiteCas(app)], ['supprimer', 'Supprimer une charge', 'supprimer_charge']] }
};
const DEMARCHE = [
  ['noeuds', 'Nœuds', () => app.ouvrirPalette('noeuds'), e => e.noeuds.length >= 2, 'place les nœuds'],
  ['poutres', 'Poutres', () => app.ouvrirPalette('poutres'), e => e.poutres.length > 0, 'relie les nœuds'],
  ['rotules', 'Rotules', () => app.ouvrirPalette('rotules'), e => e.poutres.some(p => p.rotA || p.rotB), 'mets des rotules s\'il en faut'],
  ['sections', 'Sections', () => app.ouvrirPalette('sections'), e => e.poutres.length > 0 && e.poutres.every(p => p.section), 'choisis la section et le matériau'],
  ['liaisons', 'Liaisons', () => app.ouvrirPalette('liaisons'), e => e.liaisons.length > 0, 'choisis une liaison, puis un nœud'],
  ['charges', 'Charges', () => app.ouvrirPalette('charges'), e => e.cas.some(c => c.charges.length), 'choisis une charge, sa valeur, puis où elle va'],
  ['resultats', 'Résultats', () => { app.fermerPalette(); app.montrerVue('deformee'); }, () => app.res.etat === 'ok' && app.vue !== 'modele', 'choisis le résultat à voir']
];
const ICONES_DEMARCHE = { noeuds: 'noeuds', poutres: 'barre', rotules: 'rotule', sections: 'section', liaisons: 'liaisons', charges: 'charges' };

/* ---------------- barres et menus ---------------- */
const vue = v => () => app.montrerVue(v);
const BARRE = [
  ['nouvelle', 'Nouvelle étude', () => boiteNouvelleOss(app)], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer], ['imprimer', 'Imprimer', imprimerDessin], ['editer', 'Éditer', editerNotice], null,
  ['annuler', 'Annuler', annuler, 'Ctrl+Z'], ['retablir', 'Rétablir', retablir, 'Ctrl+Y'], null,
  ['vue-modele', 'Modèle', vue('modele')], ['vue-deformee', 'Calculer / Déformée', vue('deformee')], ['vue-reactions', 'Réactions', vue('reactions'), 'Actions de liaison'], ['vue-N', 'N', vue('N'), 'Effort normal'], ['vue-T', 'T', vue('T'), 'Effort tranchant'], ['vue-M', 'Mf', vue('M'), 'Moment fléchissant'], ['vue-sigma', 'σ', vue('sigma'), 'Contrainte normale'], ['vue-flambement', 'λ', vue('flambement'), 'Flambement'], ['vue-modes', 'Modes', vue('modes'), 'Modes propres (fréquences de vibration)'], null,
  ['comparer', 'Garder A', comparerAB, 'Garder ces résultats comme solution A, puis comparer'], ['tout', 'Cadrer', toutVoir, 'Recadrer le dessin (molette : zoom, glisser : déplacer)'],
  ['voir', 'Voir', ev => { ev.stopPropagation(); ouvrirMenu(2, $('#b-voir')); }, 'Choisir le résultat à afficher'], ['description', 'Description', basculerPanneau, 'Décrire le dessin et les résultats en texte'], ['lire', 'Lire', lireTout, 'Lire à voix haute (touche V)'], ['loupe', 'Loupe', loupe, 'Loupe (touche L)']
];
const MENUS = [
  ['Fichier', () => [['Nouvelle étude', () => boiteNouvelleOss(app)], ['Ouvrir…', ouvrir], ['Exemples…', () => boiteExemplesOss(app)], ['Reprendre la dernière étude', reprendre], ['Enregistrer', enregistrer, 'Ctrl+S'], ['Enregistrer pour RDM 7 (.por)', enregistrerPor], ['Exporter le dessin (PNG)', exporterDessin], ['Imprimer', imprimerDessin, 'Ctrl+P'], ['Éditer la notice', editerNotice]]],
  ['Modéliser', () => DEMARCHE.slice(0, 6).map(d => [d[1], d[2]]).concat([['Cas de charges et combinaisons…', () => { if (pret()) boiteCas(app); }]])],
  ['Résultats', () => ['modele'].concat(Object.keys(VUES_OSS)).map(v => [v === 'modele' ? 'Modèle' : VUES_OSS[v].nom, vue(v), '', app.vue === v]).concat([['Résultats d\'une poutre…', poutreResultats], [app.etude.reference ? 'Comparer avec la solution A' : 'Garder comme solution A', comparerAB]], app.etude.reference ? [['Oublier la solution A', () => app.essayer(e => garderReferenceOss(e, null))]] : [])],
  ['Unités', () => [].concat(...Object.entries({ longueur: 'Longueurs', force: 'Forces', pente: 'Rotations' }).map(([g, nom]) => Object.entries(D.UNITES[g]).map(([k, u]) => [nom + ' en ' + u.nom, () => app.essayer(e => { e.unites[g] = k; }), '', app.etude.unites[g] === k])))],
  ['Affichage', () => [['Lecture facilitée', () => { if (affichage.reg.facile) reglagesParDefaut(); else changerReglages(D.reglagesFaciles()); }, '', affichage.reg.facile], ['Réglages d\'affichage…', boiteReglages], ['Réglages par défaut', reglagesParDefaut], ['Description', basculerPanneau, '', app.panneauVisible()], ['Lire à voix haute', lireTout, 'V'], ['Loupe', loupe, 'L', loupeOuverte()], ['Tout voir', toutVoir], ['Zoom plus', () => zoomer(1.3)], ['Zoom moins', () => zoomer(1 / 1.3)]]]
];
MENUS.push(['Modules', () => articlesModules('ossature')]);
function poutreResultats() {
  if (app.res.etat !== 'ok') { app.signaler(app.res.message); return; }
  const e = app.etude;
  ouvrirBoite({ id: 'choixPoutre', titre: 'Résultats d\'une poutre', sansOK: true, corps: [html('div', { class: 'bibliotheque' }, e.poutres.map((p, i) => html('button', { type: 'button', onclick: () => { $('#boite').close(); boiteResultatPoutre(app, p.id); } }, 'Poutre ' + (i + 1) + ' (nœuds ' + numN(p.a) + ' à ' + numN(p.b) + ')')))] });
}
/** Solution A : résultats gardés ; B : l'étude actuelle. */
function comparerAB() {
  if (app.res.etat !== 'ok') { app.signaler(app.res.message); return; }
  const m = app.res.max, b = { titre: (app.etude.titre || 'étude sans nom') + (app.etude.cas.length > 1 || app.etude.combinaisons.length ? ', ' + nomChargement(app.etude) : ''), d: m.d.val, N: Math.abs(m.N.val), M: Math.abs(m.M.val), sigma: m.sigma.val, taux: m.taux.val, masse: m.masse }, a = app.etude.reference;
  if (!a) { app.essayer(e => garderReferenceOss(e, b)); app.signaler('Cette étude est la solution A. Modifie-la ou ouvre-en une autre, puis clique sur « Comparer A / B ».', 'info'); return; }
  const l = (nom, k, texte, mieux) => ({ nom, a: a[k], b: b[k], sens: 'min', texte, mieux });
  boiteComparaisonOss(app, D.comparerCriteres([l('Déplacement maximal', 'd', v => D.frCourt(v * 1000, 4) + ' mm', 'plus rigide'), l('Contrainte maximale', 'sigma', v => app.aff.contrainte.txt(v), 'moins sollicitée'), l('Part de la limite', 'taux', v => D.fr(100 * v, 0) + ' %', 'plus de réserve'), l('Masse', 'masse', v => D.frCourt(v, 4) + ' kg', 'plus légère'),
    Object.assign(l('Mf maximal', 'M', v => app.aff.moment.txt(v), ''), { sens: null }), Object.assign(l('N maximal', 'N', v => app.aff.force.txt(v), ''), { sens: null })]), ['A : ' + a.titre, 'B : ' + b.titre]);
}
/** Animation de la forme, seulement à la demande. */
function animer() {
  if (app.anime) { arreterAnimation(); return; }
  const t0 = performance.now(), pas = t => { if (!app.anime) return; animerForme(Math.cos((t - t0) / 1000 * Math.PI)); app.anime = requestAnimationFrame(pas); };
  app.anime = requestAnimationFrame(pas);
  $('#b-animer').textContent = 'Arrêter';
}
function arreterAnimation() { if (app.anime) { cancelAnimationFrame(app.anime); app.anime = 0; animerForme(1); } $('#b-animer').textContent = 'Animer'; }
function toutVoir() { geo.zoom = { z: 1, dx: 0, dy: 0 }; redessiner(); }
/** Zoom autour d'un point du dessin (le centre par défaut). */
function zoomer(f, px, py) {
  const z = geo.zoom, n = Math.max(0.2, Math.min(40, z.z * f)), q = n / z.z, cx = px === undefined ? geo.W / 2 : px, cy = py === undefined ? geo.H / 2 : py;
  geo.zoom = { z: n, dx: (cx - geo.W / 2) * (1 - q) + z.dx * q, dy: (cy - geo.H / 2) * (1 - q) + z.dy * q };
  redessiner();
}
function basculerPanneau() { app.panneau = !app.panneauVisible(); afficher(); if (app.panneau) $('#panneau').focus({ preventScroll: true }); }
function loupe() { basculerLoupe(); afficher(); }
function lireTout() {
  if (lectureEnCours()) { arreterLecture(); afficher(); return; }
  const t = phrasesDescription(app);
  lireVoixHaute([$('#outil').innerText.replace(/Arrêter$/, '').replace(/\s+/g, ' ')].concat(t.modele, t.resultat), m => app.signaler(m, 'attention'), majBoutonLire);
}
function majBoutonLire() { const b = $('#b-lire'); if (b) b.textContent = lectureEnCours() ? 'Arrêter la lecture' : 'Lire'; }
function construireBarres() {
  MENUS.forEach(([nom], i) => $('#menus').append(html('button', { type: 'button', 'data-menu': nom, 'aria-haspopup': 'true', onclick: ev => { ev.stopPropagation(); if (menuOuvert === i) fermerMenus(); else ouvrirMenu(i); }, onmouseenter: () => { if (menuOuvert !== null) ouvrirMenu(i); } }, nom)));
  remplirBarre($('#barre'), BARRE);
  $('#titre').before(html('span', { id: 'zoneMode', hidden: true }, html('label', {}, 'Mode ', html('select', { id: 'choixMode', onchange: ev => { app.mode = +ev.target.value; afficher(); } })), html('button', { type: 'button', id: 'b-animer', onclick: animer }, 'Animer'), html('label', { id: 'zoneBarres', title: 'Sinon, chaque barre articulée vibre aussi toute seule' }, html('input', { type: 'checkbox', id: 'barres', checked: true, onchange: ev => { app.barres = ev.target.checked; if (app.res.propre) delete app.res.propre.modes; app.mode = 0; app.montrerVue('modes'); } }), ' barres droites')));
  $('#titre').before(html('label', { id: 'zoneChargement' }, 'Chargement ', html('select', { id: 'chargement', onchange: ev => app.essayer(e => afficherChargement(e, ev.target.value)) })));
  DEMARCHE.forEach(([nom, lib, f], i) => $('#gauche').append(html('button', { type: 'button', id: 'g-' + nom, onclick: f }, nom === 'resultats' ? null : icone(ICONES_DEMARCHE[nom]), html('span', {}, html('span', { class: 'rang' }, (i + 1) + ' '), lib))));
}
let menuOuvert = null, origineMenu = null;
function remplirMenu(articles, x, y) {
  const m = $('#menu');
  m.innerHTML = '';
  articles.forEach(([nom, f, raccourci, coche]) => m.append(html('button', { type: 'button', role: coche === undefined ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': coche === undefined ? false : String(!!coche), class: coche ? 'coche' : '', onclick: () => { fermerMenus(); f(); } }, html('span', {}, nom), raccourci ? html('kbd', {}, raccourci) : null)));
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
  if (app.auClavier) m.querySelector('button').focus();
}
function ouvrirMenu(i, depuis) {
  const b = depuis || $('#menus').children[i], r = b.getBoundingClientRect();
  origineMenu = b;
  fermerMenus();
  menuOuvert = i;
  b.classList.add('ouvert');
  remplirMenu(MENUS[i][1](), r.left, r.bottom);
}
function fermerMenus() { menuOuvert = null; $('#menu').hidden = true; $('#menu').innerHTML = ''; Array.from($('#menus').children).forEach(b => b.classList.remove('ouvert')); }

/* ---------------- affichage ---------------- */
function etapeOutilOss(o) { return o ? Object.keys(PALETTES).find(p => PALETTES[p].articles.some(a => a[2] === o.id)) : null; }
function etapeActuelle() { return etapeOssature(app.etude, app.palette || etapeOutilOss(app.outil), app.vue); }
function afficher() {
  const e = app.etude;
  if (app.vue !== 'modele' && app.vue !== 'modes' && app.res.etat !== 'ok') app.vue = 'modele';
  arreterAnimation();
  const fo = document.activeElement, cleFocus = fo && (fo.id === 'arreter' ? 'arreter' : fo.dataset && fo.dataset.outil);
  document.title = (e.titre ? e.titre + ' – ' : '') + 'RDM Lycée – Ossatures';
  $('#titre').textContent = e.titre;
  const etape = etapeActuelle();
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  ['modele'].concat(Object.keys(VUES_OSS)).forEach(v => $('#b-vue-' + v).classList.toggle('actif', app.vue === v));
  $('#b-comparer').textContent = e.reference ? 'Comparer A / B' : 'Garder A'; $('#b-comparer').classList.toggle('actif', !!e.reference);
  DEMARCHE.forEach(([nom, , , fait]) => {
    const b = $('#g-' + nom);
    b.classList.toggle('fait', fait(e)); b.classList.toggle('actif', app.palette === nom); b.classList.toggle('enCours', nom === etape);
    if (nom === etape) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  $('#b-voir').textContent = 'Voir : ' + (app.vue === 'modele' ? 'Modèle' : VUES_OSS[app.vue].nom) + ' ▾';
  document.body.classList.toggle('sansEtude', !e.noeuds.length); document.body.classList.toggle('paletteOuverte', !!app.palette);
  // chargement affiché
  const zc = $('#zoneChargement'), sc = $('#chargement');
  zc.hidden = e.cas.length < 2 && !e.combinaisons.length;
  sc.replaceChildren(...e.cas.concat(e.combinaisons).map(c => html('option', { value: c.id, selected: c.id === e.affiche }, c.nom)));
  // mode affiché
  const pm = ['flambement', 'modes'].includes(app.vue) ? calculPropre(app.vue) : null;
  $('#zoneMode').hidden = !pm;
  if (pm) { app.mode = Math.min(app.mode, pm.modes.length - 1); $('#choixMode').replaceChildren(...pm.modes.map((q, i) => html('option', { value: i, selected: i === app.mode }, (i + 1) + ' : ' + valeurMode(app.vue, q)))); }
  $('#zoneBarres').hidden = app.vue !== 'modes' || !e.poutres.some(q => q.rotA && q.rotB);
  // palette
  const p = $('#palette');
  p.hidden = !app.palette; p.innerHTML = '';
  if (app.palette) {
    p.append(html('h2', {}, PALETTES[app.palette].titre));
    PALETTES[app.palette].articles.forEach(([ic, lib, f]) => p.append(html('button', { type: 'button', 'data-outil': typeof f === 'string' ? f : lib, class: app.outil && app.outil.id === f ? 'actif' : '', onclick: typeof f === 'string' ? () => prendre(f) : f }, icone(ic), html('span', {}, lib))));
  }
  // outil actif
  const o = $('#outil');
  o.classList.toggle('actif', !!app.outil); o.innerHTML = '';
  if (app.outil) o.append(html('strong', {}, 'Outil : ' + app.outil.nom + (app.outil.valeur ? ' ' + app.outil.valeur.texte : '')), ' – ' + app.outil.attente + (e.cas.length > 1 && etapeOutilOss(app.outil) === 'charges' ? ' (' + casOss(e).nom + ')' : '') + '. ', html('span', { class: 'fin' }, 'Échap ou clic droit pour arrêter.'), html('button', { type: 'button', id: 'arreter', onclick: () => app.choisirOutil(null) }, 'Arrêter'));
  else if (affichage.reg.facile) { const d = DEMARCHE.find(q => q[0] === etape); o.append(html('strong', {}, 'Étape ' + (ETAPES_OSSATURE.indexOf(etape) + 1) + ' sur 7, ' + d[1]), ' : ' + (e.noeuds.length ? d[4] : 'clique sur Nouvelle étude') + '.'); } else if (e.noeuds.length) o.append('Aucun outil. Choisis une étape à gauche, ou clique sur un élément pour le modifier' + (app.res.etat === 'ok' && app.vue !== 'modele' ? ' ou lire ses résultats' : '') + '.');
  else o.append('Aucune étude ouverte.');
  // barre d'état
  const et = $('#etat'), gs = groupes(e, 'section'), gm = groupes(e, 'materiau');
  et.innerHTML = '';
  [['Nœuds', String(e.noeuds.length)], ['Poutres', String(e.poutres.length)], ['Section', !gs.length ? '—' : (gs.length > 1 ? gs.length + ' sections' : (gs[0].valeur ? M.section(gs[0].valeur).description.replace(/ \(.*/, '').replace(/(\d)\.(\d)/g, '$1,$2') : 'à choisir'))], ['Matériau', !gm.length ? e.defaut.materiau.nom : (gm.length > 1 ? gm.length + ' matériaux' : gm[0].valeur.nom)], ['Unités', app.aff.x.nom + ', ' + app.aff.force.nom + ', mm, MPa']]
    .concat(app.res.etat === 'ok' ? [['Hyperstaticité', String(app.res.res.hyper)]] : []).forEach(([a, b]) => et.append(html('span', {}, html('em', {}, a + ' : '), b)));
  afficherMessage();
  const vis = app.panneauVisible(), z = $('#zone');
  $('#panneau').hidden = !vis; z.className = vis ? placePanneau() : '';
  $('#b-description').classList.toggle('actif', vis); $('#b-description').setAttribute('aria-pressed', vis);
  $('#b-loupe').classList.toggle('actif', loupeOuverte()); $('#b-loupe').setAttribute('aria-pressed', loupeOuverte());
  majBoutonLire();
  if (vis) remplirPanneau(app);
  if (app.selection && !objetsOss().some(q => memeObjetOss(q, app.selection))) app.selection = null;
  redessiner();
  if (cleFocus && !document.contains(fo)) { const q = cleFocus === 'arreter' ? $('#arreter') : $('[data-outil="' + cleFocus + '"]'); (q || $('#dessin')).focus({ preventScroll: true }); }
}
function redessiner() {
  dessinerOssature({ etude: app.etude, res: app.res, vue: app.vue, outil: app.outil, aff: app.aff, mode: app.mode, etape: etapeActuelle(), selection: app.auClavier && document.activeElement === $('#dessin') ? app.selection : null });
  copierDessin();
}
function afficherMessage() {
  const m = $('#message'), r = app.res, e = app.etude;
  let texte = '', genre = '';
  if (app.message) { texte = app.message.texte; genre = app.message.genre; }
  else if (['flambement', 'modes'].includes(app.vue)) {
    const p = calculPropre(app.vue);
    texte = D.decrireResultat(e, r, app.vue)[0] + (p.ecart > 0.01 ? ' Attention : le résultat dépend encore du découpage (écart ' + D.fr(100 * p.ecart, 1) + ' %).' : '');
    genre = p.ecart > 0.01 || (app.vue === 'flambement' && p.modes[0].lambda < 1) ? 'attention' : 'ok';
  } else if (r.etat === 'ok') {
    const x = r.max, a = app.aff;
    if (affichage.reg.facile) texte = 'Calcul à jour. ' + D.decrireResultat(e, r, app.vue === 'modele' ? 'deformee' : app.vue)[0];
    else texte = 'Calcul à jour' + (e.cas.length > 1 || e.combinaisons.length ? ' (' + nomChargement(e) + ')' : '') + '.  Déplacement maximal : ' + D.frCourt(x.d.val * 1000, 4) + ' mm (poutre ' + x.d.p + ')   |   Mf : ' + a.moment.txt(x.M.val) + ' (poutre ' + x.M.p + ')   |   N : ' + a.force.txt(x.N.val) + ' (poutre ' + x.N.p + ')   |   Contrainte maximale : ' + a.contrainte.txt(x.sigma.val) + ', ' + D.fr(100 * x.taux.val, 0) + ' % de la limite';
    genre = 'ok';
    if (x.taux.val > 1) { texte += (affichage.reg.facile ? ' ' : '. ') + 'La limite est dépassée dans la poutre ' + x.taux.p + '.'; genre = 'attention'; }
  } else if (r.etat === 'incomplet') { texte = r.message; genre = 'info'; } else if (r.etat === 'erreur') { texte = r.message + (r.mecanisme ? ' Le mouvement possible est dessiné en tirets.' : ''); genre = 'erreur'; }
  m.textContent = texte; m.className = genre; m.hidden = !texte;
  const s = !texte && !e.noeuds.length && relire();
  if (s) {
    m.hidden = false; m.className = 'info';
    const d = new Date(s.date);
    m.append('Étude gardée sur cet ordinateur : ' + (s.etude.titre || 'sans nom') + ', ' + s.etude.noeuds.length + ' nœuds (' + d.toLocaleDateString('fr-FR') + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + '). ',
      html('button', { type: 'button', id: 'reprendre', onclick: reprendre }, 'Reprendre'), ' ', html('button', { type: 'button', id: 'oublier', onclick: () => { try { stockage().removeItem(CLE_OSSATURE); } catch (err) { /* rien */ } afficher(); } }, 'Effacer'));
  }
}

/* ---------------- souris ---------------- */
function position(ev) { const r = $('#dessin').getBoundingClientRect(); return [(ev.clientX - r.left) * geo.W / r.width, (ev.clientY - r.top) * geo.H / r.height]; }
function noeudProche(px, py) {
  let b = null, dm = 24;
  app.etude.noeuds.forEach(n => { const d = Math.hypot(X(n.x) - px, Y(n.y) - py); if (d < dm) { dm = d; b = n; } });
  return b;
}
/** Poutre sous le pointeur, avec la position (0 à 1). */
function poutreProche(px, py) {
  let b = null, dm = 16;
  app.etude.poutres.forEach(p => {
    const a = noeudOss(app.etude, p.a), c = noeudOss(app.etude, p.b), xa = X(a.x), ya = Y(a.y), dx = X(c.x) - xa, dy = Y(c.y) - ya, t = Math.max(0, Math.min(1, ((px - xa) * dx + (py - ya) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(xa + t * dx - px, ya + t * dy - py);
    if (d < dm) { dm = d; b = { id: p.id, t }; }
  });
  return b;
}
function cibleDe(ev) { const t = ev.target.closest && ev.target.closest('[data-noeud],[data-poutre],[data-liaison],[data-charge],[data-masse]'); return t ? t.dataset : {}; }
let glisse = null;
function clicDessin(ev) {
  if (glisse && glisse.bouge) { glisse = null; return; }
  const [px, py] = position(ev), c = cibleDe(ev), o = app.outil;
  if (!o) {
    if (app.vue !== 'modele' && app.vue !== 'modes' && app.res.etat === 'ok' && c.poutre) { boiteResultatPoutre(app, c.poutre); return; }
    if (app.vue !== 'modele' && app.res.etat === 'ok' && c.noeud) { app.signaler(bulleNoeudOss(app.etude, noeudOss(app.etude, c.noeud), app.res) + '.', 'info'); return; }
    if (c.noeud || c.poutre || c.liaison || c.charge || c.masse) menuObjet(c, ev);
    return;
  }
  if (o.cible === 'grille') { const [x, y] = surGrille(px, py); o.agir(x, y); return; }
  if (o.cible === 'noeud') { const n = noeudProche(px, py); if (n) o.agir(n.id, o); else app.signaler('Clique plus près d\'un nœud (point numéroté).', 'info'); return; }
  if (o.cible === 'poutre' || o.cible === 'bout') { const p = poutreProche(px, py); if (p) o.agir(p.id, o, p.t < 0.5 ? 'a' : 'b'); else app.signaler('Clique sur une poutre.', 'info'); return; }
  if (o.cible === 'liaison') { const n = noeudProche(px, py), l = c.liaison ? { id: c.liaison } : (n && app.etude.liaisons.find(q => q.noeud === n.id)); if (l) o.agir(l.id); else app.signaler('Clique sur le dessin d\'une liaison.', 'info'); return; }
  if (c.masse) app.essayer(e => supprimerMasse(e, c.masse)); else if (c.charge) o.agir(c.charge); else app.signaler('Clique sur le dessin d\'une charge.', 'info');
}
/** Petit menu d'un objet du dessin. */
function menuObjet(c, ev) {
  ev.stopPropagation();
  const e = app.etude;
  let a = [];
  if (c.noeud) {
    const n = noeudOss(e, c.noeud), k = numN(c.noeud);
    a = [['Modifier les coordonnées du nœud ' + k, () => boiteNoeudOss(app, n.id)], ['Supprimer le nœud ' + k, () => retirerNoeud(n.id)]];
    if (e.poutres.filter(p => p.a === n.id || p.b === n.id).length > 1) a.push(['Rotule sur ce nœud', () => app.essayer(q => articulerNoeud(q, n.id))]);
    e.liaisons.filter(l => l.noeud === n.id).forEach(l => { a = a.concat(articlesLiaison(l)); });
  } else if (c.poutre) {
    const p = poutreOss(e, c.poutre), k = numP(c.poutre);
    if (app.res.etat === 'ok') a.push(['Résultats de la poutre ' + k, () => boiteResultatPoutre(app, p.id)]);
    a.push(['Section de la poutre ' + k, () => boiteSectionOss(app, [p.id])], ['Matériau de la poutre ' + k, () => boiteMateriauOss(app, [p.id])]);
    [['a', 'rotA'], ['b', 'rotB']].forEach(([b, r]) => a.push([(p[r] ? 'Retirer la rotule au nœud ' : 'Rotule au nœud ') + numN(p[b]), () => app.essayer(q => poserRotule(q, p.id, b, !p[r]))]));
    a.push(['Ajouter un nœud sur la poutre ' + k, () => boiteNoeudSurPoutre(app, p.id)], ['Supprimer la poutre ' + k, () => app.essayer(q => supprimerPoutre(q, p.id))]);
  } else if (c.masse) { const q = masseOss(e, c.masse); a = [['Modifier : masse', () => boiteMasse(app, !!q.noeud, v => app.modifier(z => poserMasse(z, q.noeud ? { noeud: q.noeud, valeur: v } : { poutre: q.poutre, valeur: v })), q.valeur)], ['Supprimer : masse', () => app.essayer(z => supprimerMasse(z, q.id))]]; } else if (c.liaison) a = articlesLiaison(e.liaisons.find(l => l.id === c.liaison));
  else { const q = chargeOss(e, c.charge), nom = nomCharge(q).toLowerCase(); a = [['Modifier : ' + nom, () => boiteModifierCharge(app, q)], ['Supprimer : ' + nom, () => app.essayer(z => supprimerChargeOss(z, q.id))]]; }
  remplirMenu(a, ev.clientX + 4, ev.clientY + 4);
}
function articlesLiaison(l) { const n = texteLiaisonOss(l); return (LIAISONS_OSSATURE[l.type].grandeur ? [['Modifier : ' + n, () => boiteModifierLiaison(app, l)]] : []).concat([['Supprimer : ' + n, () => app.essayer(e => supprimerLiaisonOss(e, l.id))]]); }
/** Nœud fantôme, sous le pointeur, quand on place des nœuds. */
function fantome(px, py) {
  const d = $('#dessin'), f = d.querySelector('#fantome');
  if (f) f.remove();
  if (!app.outil || app.outil.cible !== 'grille' || px < 0) return;
  const [x, y] = surGrille(px, py), g = svg('g', { id: 'fantome' }, d);
  svg('circle', { cx: X(x), cy: Y(y), r: 6, class: 'fantome' }, g);
  const t = svg('text', { x: X(x) + 12, y: Y(y) - 10, class: 'numero' }, g);
  t.textContent = '(' + app.aff.x.val(x) + ' ; ' + app.aff.x.val(y) + ')';
}

/* ---------------- clavier ---------------- */
function objetsOss() {
  const e = app.etude, l = [], ch = e.cas.flatMap(c => c.charges);
  const mn = (o, cle) => e.masses.filter(q => q[cle] === o.id).map(q => ({ genre: 'masse', id: q.id, [cle]: o.id }));
  e.noeuds.forEach(n => { l.push({ genre: 'noeud', id: n.id }); l.push(...mn(n, 'noeud')); e.liaisons.filter(q => q.noeud === n.id).forEach(q => l.push({ genre: 'liaison', id: q.id, noeud: n.id })); ch.filter(q => q.noeud === n.id).forEach(q => l.push({ genre: 'charge', id: q.id, noeud: n.id })); });
  e.poutres.forEach(p => { l.push({ genre: 'poutre', id: p.id }); l.push(...mn(p, 'poutre')); ch.filter(q => q.poutre === p.id).forEach(q => l.push({ genre: 'charge', id: q.id, poutre: p.id })); });
  ch.filter(q => q.type === 'poids' || (q.type === 'temperature' && !q.poutre)).forEach(q => l.push({ genre: 'charge', id: q.id }));
  return l;
}
function memeObjetOss(a, b) { return !!a && !!b && a.genre === b.genre && a.id === b.id; }
function deplacerSelectionOss(touche) {
  const t = objetsOss(), n = t.filter(o => o.genre === 'noeud');
  if (!n.length) return null;
  if (touche === 'Home') return n[0];
  if (touche === 'End') return n[n.length - 1];
  const i = t.findIndex(o => memeObjetOss(o, app.selection));
  if (i < 0) return n[0];
  if (touche === 'ArrowDown' || touche === 'ArrowUp') return t[Math.max(0, Math.min(t.length - 1, i + (touche === 'ArrowDown' ? 1 : -1)))];
  // gauche, droite : nœud (ou poutre) suivant de même genre
  const g = t[i].genre === 'poutre' || t[i].poutre ? t.filter(o => o.genre === 'poutre') : n, id = ['noeud', 'poutre'].includes(t[i].genre) ? t[i].id : t[i].noeud || t[i].poutre, k = g.findIndex(o => o.id === id);
  return g[Math.max(0, Math.min(g.length - 1, k + (touche === 'ArrowRight' ? 1 : -1)))];
}
function decrireSelection(o) {
  const e = app.etude;
  if (o.genre === 'noeud') return bulleNoeudOss(e, noeudOss(e, o.id), app.vue === 'modele' ? null : app.res);
  if (o.genre === 'poutre') return bullePoutre(e, poutreOss(e, o.id), app.vue === 'modele' ? null : app.res);
  if (o.genre === 'liaison') { const l = e.liaisons.find(q => q.id === o.id); return phraseNoeud(e, noeudOss(e, l.noeud)); }
  return o.genre === 'masse' ? phraseMasse(e, masseOss(e, o.id)) : phraseChargeOss(e, chargeOss(e, o.id));
}
function pointSelection(o) {
  const e = app.etude, id = o.genre === 'noeud' ? o.id : o.noeud, idp = o.genre === 'poutre' ? o.id : o.poutre;
  if (id) { const n = noeudOss(e, id); return [X(n.x), Y(n.y)]; }
  if (idp) { const p = poutreOss(e, idp), a = noeudOss(e, p.a), b = noeudOss(e, p.b); return [X((a.x + b.x) / 2), Y((a.y + b.y) / 2)]; }
  return [geo.W - 60, 20];
}
function choisirObjet(o) {
  app.selection = o;
  redessiner();
  if (!o) return;
  const t = decrireSelection(o), [x, y] = pointSelection(o), r = $('#dessin').getBoundingClientRect();
  annoncerTexte(t);
  montrerBulle(t, r.left + x * r.width / geo.W, r.top + y * r.height / geo.H + 20);
  viserLoupe(x, y);
}
function ouvrirMenuSelection() {
  const s = app.selection, [x, y] = pointSelection(s), r = $('#dessin').getBoundingClientRect();
  cacherBulle();
  origineMenu = $('#dessin');
  menuObjet({ [s.genre]: s.id }, { stopPropagation() {}, clientX: r.left + x * r.width / geo.W, clientY: r.top + y * r.height / geo.H });
}
function clavierDessin(ev) {
  const o = app.outil;
  if (o && o.cible === 'grille' && (ev.key === 'Enter' || ev.key === ' ')) { boiteNoeudOss(app); return true; }
  if (!app.etude.noeuds.length) return false;
  if (/^(Arrow|Home$|End$)/.test(ev.key)) { choisirObjet(deplacerSelectionOss(ev.key)); return true; }
  if (ev.key === '+' || ev.key === '-') { zoomer(ev.key === '+' ? 1.3 : 1 / 1.3); return true; }
  if (ev.key !== 'Enter' && ev.key !== ' ' && ev.key !== 'Delete') return false;
  if (!app.selection) { choisirObjet(deplacerSelectionOss('Home')); return true; }
  const s = app.selection, n = s.genre === 'noeud' ? s.id : s.noeud, p = s.genre === 'poutre' ? s.id : s.poutre;
  if (ev.key === 'Delete') {
    if (s.genre === 'noeud') retirerNoeud(s.id);
    else app.essayer(e => ({ poutre: supprimerPoutre, liaison: supprimerLiaisonOss, charge: supprimerChargeOss, masse: supprimerMasse })[s.genre](e, s.id));
    return true;
  }
  if (!o) { if (s.genre === 'poutre' && app.vue !== 'modele' && app.res.etat === 'ok') boiteResultatPoutre(app, s.id); else ouvrirMenuSelection(); return true; }
  if (o.cible === 'noeud') { if (n) o.agir(n, o); else app.signaler('Choisis un nœud avec les flèches.', 'info'); }
  else if (o.cible === 'poutre') { if (p) o.agir(p, o); else app.signaler('Choisis une poutre avec les flèches haut et bas.', 'info'); }
  else if (o.cible === 'bout') {
    if (!p) app.signaler('Choisis une poutre avec les flèches haut et bas.', 'info');
    else { const q = poutreOss(app.etude, p), [x, y] = pointSelection(s), r = $('#dessin').getBoundingClientRect(); origineMenu = $('#dessin'); remplirMenu([['Au nœud ' + numN(q.a), () => o.agir(p, o, 'a')], ['Au nœud ' + numN(q.b), () => o.agir(p, o, 'b')]], r.left + x * r.width / geo.W, r.top + y * r.height / geo.H); }
  } else {
    const q = o.cible === 'liaison' ? app.etude.liaisons.find(z => z.id === s.id || (s.genre === 'noeud' && z.noeud === n)) : (s.genre === 'charge' ? { id: s.id } : app.etude.cas.flatMap(c => c.charges).find(z => (n && z.noeud === n) || (p && z.poutre === p)));
    if (q) o.agir(q.id); else app.signaler('Choisis ' + (o.cible === 'liaison' ? 'une liaison' : 'une charge') + ' avec les flèches haut et bas.', 'info');
  }
  return true;
}
function annuler() { if (historique.peutAnnuler()) deplacerHistorique('annuler', 'Annulé'); }
function retablir() { if (historique.peutRetablir()) deplacerHistorique('retablir', 'Rétabli'); }
function deplacerHistorique(sens, mot) {
  const avant = app.etude;
  historique[sens]();
  if (app.outil) { app.outil.origine = null; if (app.outil.id === 'poutre') app.outil.attente = 'clique sur le nœud d\'origine'; }
  app.message = null;
  app.actualiser();
  garder();
  annoncerTexte(mot + '. ' + annoncerOssature(avant, app.etude).join('. '));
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
  const k = ev.key.toLowerCase(), f = k === 'z' && !ev.shiftKey ? annuler : (k === 'y' || k === 'z' ? retablir : { s: enregistrer, o: ouvrir, p: imprimerDessin }[k]);
  if (f) { ev.preventDefault(); f(); }
}

/* ---------------- fichier, notice ---------------- */
function nomFichier() { return (app.etude.titre || 'ossature').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ossature'; }
function telecharger(contenu, type, nom) {
  const url = URL.createObjectURL(new Blob([contenu], { type })), a = html('a', { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  app.signaler((type === 'image/png' ? 'Dessin enregistré : ' : 'Étude enregistrée : ') + nom + ' (dossier Téléchargements).', 'info');
}
function enregistrer() { if (pret()) { telecharger(versFichierOss(app.etude), 'application/json', nomFichier() + '-ossature.json'); app.enregistre = true; } }
function enregistrerPor() {
  if (!pretPoutres()) return;
  try {
    const nom = nomFichier() + '.por', r = ecrirePor(app.etude, nom, new Date().toLocaleDateString('fr-FR'), new Date().toLocaleTimeString('fr-FR').replace(/:/g, '/'));
    telecharger(octetsPor(r.texte), 'application/octet-stream', nom);
    if (r.avertissements.length) app.signaler('Étude enregistrée : ' + nom + '. Attention : ' + r.avertissements.join(' ; ') + '.', 'attention');
  } catch (err) { app.signaler(err.message); }
}
function ouvrirFichier(f) {
  f.arrayBuffer().then(b => {
    if (!/\.por$/i.test(f.name)) { app.remplacer(depuisFichierOss(new TextDecoder().decode(b))); return; }
    const r = lirePor(new TextDecoder('windows-1252').decode(b)); // fichier de RDM 7
    app.remplacer(r.etude);
    if (r.avertissements.length) app.signaler('Étude RDM 7 ouverte. Attention : ' + r.avertissements.join(' ; ') + '.', 'attention');
  }).catch(err => app.signaler(err.message));
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function exporterDessin() {
  if (!pret()) return;
  const source = $('#dessin'), c = copieDessin(), l = source.clientWidth, h = source.clientHeight, a = source.querySelectorAll('*:not(#fantome):not(#fantome *)'), b = c.querySelectorAll('*');
  b.forEach((q, i) => { if (!a[i]) return; const t = getComputedStyle(a[i]); q.setAttribute('style', ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'letter-spacing', 'visibility'].map(p => p + ':' + t.getPropertyValue(p)).join(';')); });
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', l * 2); c.setAttribute('height', h * 2);
  const image = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' }));
  image.onload = () => { const t = html('canvas', { width: l * 2, height: h * 2 }), x = t.getContext('2d'); x.fillStyle = getComputedStyle(source).backgroundColor; x.fillRect(0, 0, t.width, t.height); x.drawImage(image, 0, 0); URL.revokeObjectURL(url); t.toBlob(q => telecharger(q, 'image/png', nomFichier() + '.png')); };
  image.onerror = () => { URL.revokeObjectURL(url); app.signaler('Le dessin n\'a pas pu être exporté.'); };
  image.src = url;
}
function copieDessin() {
  const c = $('#dessin').cloneNode(true), f = c.querySelector('#fantome');
  c.removeAttribute('id');
  if (f) f.remove();
  c.querySelectorAll('[id]').forEach(q => { q.id = 'copie-' + q.id; });
  c.querySelectorAll('[marker-end]').forEach(q => q.setAttribute('marker-end', q.getAttribute('marker-end').replace('#', '#copie-')));
  return c;
}
function contenuNotice() {
  const z = html('div', { class: 'notice' }, html('h1', {}, 'Notice de calcul – Ossatures'), html('p', {}, (app.etude.titre ? 'Étude : ' + app.etude.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '.'));
  noticeOssature(app.etude, app.res).forEach(p => z.append(html('section', {}, html('h2', {}, p.titre), p.textes.map(t => html('p', {}, t)), p.tableau ? html('div', { class: 'defile' }, html('table', {}, html('thead', {}, html('tr', {}, p.tableau.entetes.map(t => html('th', {}, t)))), html('tbody', {}, p.tableau.lignes.map(l => html('tr', {}, l.map(t => html('td', {}, t))))))) : null)));
  return z;
}
function imprimer(...contenu) { const z = $('#impression'); z.innerHTML = ''; z.append(...contenu); window.print(); }
function editerNotice() { if (pret() && app.res.etat === 'ok') calculPropre('flambement'); if (pret()) ouvrirBoite({ id: 'notice', titre: 'Notice de calcul', large: true, sansOK: true, corps: [contenuNotice()], boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => imprimer(copieDessin(), contenuNotice()) }, 'Imprimer la notice')] }); }
function imprimerDessin() { if (pret()) imprimer(html('h1', {}, app.etude.titre || 'Étude d\'ossature'), copieDessin(), html('p', {}, app.res.etat === 'ok' ? $('#message').textContent : app.res.message)); }

/* ---------------- démarrage ---------------- */
construireBarres();
affichage.surChangement = () => { if (app.aff) { app.panneau = null; afficher(); } };
chargerReglages();
const zoneSvg = $('#dessin');
zoneSvg.addEventListener('click', clicDessin);
zoneSvg.addEventListener('pointerdown', ev => { const c = cibleDe(ev); glisse = !app.outil && ev.button === 0 && !c.noeud && !c.poutre && !c.liaison && !c.charge ? { x: ev.clientX, y: ev.clientY, dx: geo.zoom.dx, dy: geo.zoom.dy, bouge: false } : null; });
window.addEventListener('pointermove', ev => {
  if (!glisse || !(ev.buttons & 1)) return;
  const k = geo.W / zoneSvg.clientWidth, dx = (ev.clientX - glisse.x) * k, dy = (ev.clientY - glisse.y) * k;
  if (!glisse.bouge && Math.hypot(dx, dy) < 6) return;
  glisse.bouge = true;
  geo.zoom = { z: geo.zoom.z, dx: glisse.dx + dx, dy: glisse.dy + dy };
  redessiner();
});
zoneSvg.addEventListener('wheel', ev => { if (!app.etude.noeuds.length) return; ev.preventDefault(); const [x, y] = position(ev); zoomer(ev.deltaY < 0 ? 1.15 : 1 / 1.15, x, y); }, { passive: false });
zoneSvg.addEventListener('mousemove', ev => {
  const [x, y] = position(ev), q = ev.target.closest && ev.target.closest('[data-bulle]');
  fantome(x, y);
  viserLoupe(x, y);
  montrerBulle(q ? q.dataset.bulle : '', ev.clientX, ev.clientY);
});
zoneSvg.addEventListener('mouseleave', () => { fantome(-1, -1); cacherBulle(); });
zoneSvg.addEventListener('focus', () => { if (app.auClavier && app.etude.noeuds.length) choisirObjet(app.selection || deplacerSelectionOss('Home')); });
zoneSvg.addEventListener('blur', () => { cacherBulle(); if ($('#dessin .selection')) redessiner(); });
document.addEventListener('keydown', ev => { if (/^(Tab|Enter| |Home|End|Arrow.*)$/.test(ev.key)) app.auClavier = true; }, true);
document.addEventListener('pointerdown', () => { app.auClavier = false; }, true);
['fermee', 'close'].forEach(q => $('#boite').addEventListener(q, () => { if (!$('#boite').open && (app.outil || document.activeElement === document.body)) zoneSvg.focus({ preventScroll: true }); }));
zoneSvg.addEventListener('contextmenu', ev => {
  ev.preventDefault();
  if (app.outil) { app.choisirOutil(null); return; }
  const c = cibleDe(ev);
  if (c.noeud || c.poutre || c.liaison || c.charge || c.masse) menuObjet(c, ev);
});
document.addEventListener('click', ev => { if (!ev.target.closest('#menu')) fermerMenus(); });
document.addEventListener('keydown', clavier);
$('#fichier').addEventListener('change', () => { const f = $('#fichier').files[0]; if (f) ouvrirFichier(f); });
window.addEventListener('resize', () => afficher());
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!app.enregistre) ev.preventDefault(); });
app.actualiser();
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('ossature', { nouvelle: () => boiteNouvelleOss(app), exemples: () => boiteExemplesOss(app) });
