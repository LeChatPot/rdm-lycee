/* =====================================================================
   Interface – écran d'accueil « Que veux-tu faire ? », commun à toutes
   les pages : une carte par module (petit schéma fixe, une phrase, trois
   boutons : Nouvelle étude, Exemples, Visite guidée ; la page Sections
   n'a pas d'exemples : ses formes sont proposées dès la nouvelle section).
   Il s'ouvre une fois par onglet, à la première page ouverte, sauf si
   l'élève a coché « Ne plus afficher ». On le retrouve dans le menu Modules.
   L'adresse peut le demander : ?accueil=oui (l'ouvrir), ?accueil=visite
   (lancer la visite de la page), pratique pour un lien Moodle.
   ===================================================================== */
import { html } from './base.js';
import { ouvrirBoite } from './boite.js';
import { adressesModules, AIDE_PAGE } from './modules.js';
import { lancerVisite } from './visite.js';
import { VISITES } from './visites.js';

const CLE_ACCUEIL = 'rdm-lycee-accueil', CLE_ACCUEIL_VU = 'rdm-lycee-accueil-vu', CLE_ACCUEIL_ACTION = 'rdm-lycee-accueil-action';
const PHRASES_MODULES = {
  flexion: 'Une poutre droite : réactions, flèche, effort tranchant, moment fléchissant, contraintes. La démarche de l\'épreuve sur RDM 7 – Flexion.',
  ossature: 'Portiques, treillis et poutres continues dans un plan : efforts N, T, Mf, flambement.',
  ossature3d: 'Ossatures dans l\'espace : portiques spatiaux, planchers, tours en treillis.',
  section: 'Aire, centre de gravité, moments quadratiques et modules de flexion d\'une section droite.',
  ef: 'Contraintes et déplacements dans une pièce plane découpée en triangles.',
  thermique: 'Résistance thermique R et coefficient U d\'une paroi, couche par couche.',
  pont: 'Pont thermique à la jonction de deux parois : coefficient ψ et température la plus froide.'
};
/* Schémas fixes (traits seuls, couleur du texte et bleu roi), décrits par la phrase de la carte. */
const APERCUS_MODULES = {
  flexion: '<path d="M14 44H146" class="fort"/><path d="M24 44l-7 10h14zM136 44l-7 10h14z"/><path d="M30 16v20M50 16v20M70 16v20M90 16v20M110 16v20M130 16v20" class="bleu"/><path d="M30 16H130" class="bleu"/>',
  ossature: '<path d="M40 58V18H120V58" class="fort"/><path d="M33 58h14M113 58h14" /><path d="M80 4v12" class="bleu"/><path d="M76 11l4 5 4-5" class="bleu"/>',
  ossature3d: '<path d="M40 58V24H110V58M60 46V12H130V46M40 24L60 12M110 24L130 12" class="fort"/><path d="M110 58L130 46M40 58L60 46" />',
  section: '<path d="M58 8H102V16H85V52H102V60H58V52H75V16H58Z" class="fort remplie"/>',
  ef: '<path d="M20 12H140V58H20Z" class="fort"/><circle cx="80" cy="35" r="10" class="fort"/><path d="M20 12L50 35L20 58M50 35L80 12M50 35L70 35M140 12L110 35L140 58M110 35L80 58M110 35L90 35M50 35L80 58M80 12L110 35" />',
  thermique: '<path d="M40 8V60M56 8V60M96 8V60M116 8V60" class="fort"/><path d="M56 8H96V60H56" class="remplie"/><path d="M20 16L40 18L56 20L96 50L116 52L140 54" class="bleu"/>',
  pont: '<path d="M60 4V64M76 4V64M76 30H150M76 40H150" class="fort"/><path d="M44 4V64" /><path d="M44 4H60V64H44" class="remplie"/><path d="M96 35c-6 0-10-8-20-14" class="bleu"/>'
};

function stockageAccueil(nom) { try { return window[nom]; } catch (err) { return null; } }
const lireAccueil = (s, k) => { try { return s ? s.getItem(k) : null; } catch (err) { return null; } };
const ecrireAccueil = (s, k, v) => { try { if (s) { if (v === null) s.removeItem(k); else s.setItem(k, v); } } catch (err) { /* navigateur sans stockage : rien à garder */ } };

/**
 * Branche l'accueil et la visite sur la page : articles du menu Modules,
 * action demandée depuis une autre page, ouverture à la première visite.
 * actions = { nouvelle, exemples } (fonctions de la page ; exemples peut manquer).
 */
export function brancherAccueil(courante, actions) {
  const visite = () => lancerVisite(VISITES[courante] || []);
  const ouvrir = () => ouvrirAccueil(courante, actions, visite);
  AIDE_PAGE.accueil = ouvrir; AIDE_PAGE.visite = visite;
  const local = stockageAccueil('localStorage'), session = stockageAccueil('sessionStorage');
  const demande = new URLSearchParams(window.location.search).get('accueil');
  const enAttente = lireAccueil(session, CLE_ACCUEIL_ACTION);
  ecrireAccueil(session, CLE_ACCUEIL_ACTION, null);
  const dejaVu = lireAccueil(session, CLE_ACCUEIL_VU) === 'oui';
  ecrireAccueil(session, CLE_ACCUEIL_VU, 'oui');
  const faire = a => { if (a === 'visite') visite(); else if (a === 'exemples' && actions.exemples) actions.exemples(); else if (a === 'nouvelle' && actions.nouvelle) actions.nouvelle(); };
  if (demande === 'visite') { visite(); return; }
  if (enAttente) { faire(enAttente); return; }
  if (demande === 'oui') { ouvrir(); return; }
  // pas d'accueil automatique : déjà vu dans cet onglet, refusé, page dans un volet, ou recette automatique
  if (dejaVu || lireAccueil(local, CLE_ACCUEIL) === 'non' || window.parent !== window || navigator.webdriver) return;
  ouvrir();
}

/** Ouvre l'écran « Que veux-tu faire ? ». */
export function ouvrirAccueil(courante, actions, visite) {
  const local = stockageAccueil('localStorage'), session = stockageAccueil('sessionStorage');
  const cartes = adressesModules(window.location.pathname).map(p => {
    const ici = p.cle === courante, idTitre = 'carte-' + p.cle;
    const agir = a => () => {
      b.close();
      if (ici) { if (a === 'visite') visite(); else if (a === 'exemples') { if (actions.exemples) actions.exemples(); } else actions.nouvelle(); return; }
      ecrireAccueil(session, CLE_ACCUEIL_ACTION, a);
      window.location.href = p.adresse;
    };
    const bouton = (a, t) => html('button', { type: 'button', class: ici && a === 'nouvelle' ? 'principal' : '', autofocus: ici && a === 'nouvelle', 'data-accueil': p.cle + ':' + a, 'aria-label': t + ' – ' + p.titre, onclick: agir(a) }, t);
    const apercu = html('span', { class: 'apercuModule', 'aria-hidden': 'true' });
    apercu.innerHTML = '<svg viewBox="0 0 160 68" focusable="false">' + APERCUS_MODULES[p.cle] + '</svg>';
    return html('section', { class: 'carteModule' + (ici ? ' ici' : ''), 'aria-labelledby': idTitre, 'data-module': p.cle },
      apercu,
      html('h3', { id: idTitre }, p.titre, ici ? html('span', { class: 'aide' }, ' (page ouverte)') : null),
      html('p', {}, PHRASES_MODULES[p.cle]),
      html('div', { class: 'actionsModule' }, bouton('nouvelle', 'Nouvelle étude'),
        p.cle !== 'section' ? bouton('exemples', 'Exemples') : null, bouton('visite', 'Visite guidée')));
  });
  const case_ = html('input', { type: 'checkbox', name: 'plusAccueil' });
  case_.checked = lireAccueil(local, CLE_ACCUEIL) === 'non';
  case_.addEventListener('change', () => ecrireAccueil(local, CLE_ACCUEIL, case_.checked ? 'non' : null));
  const b = ouvrirBoite({
    id: 'accueil', titre: 'Que veux-tu faire ?', large: true, sansOK: true,
    corps: [
      html('p', { class: 'aide' }, 'Choisis un module pour commencer. Tu retrouveras cette fenêtre dans le menu Modules.'),
      html('div', { class: 'cartesModules' }, cartes),
      html('label', { class: 'plusAccueil' }, case_, ' Ne plus afficher cette fenêtre à l\'ouverture')
    ]
  });
  b.classList.add('accueil');
  b.querySelector('.corps').scrollTop = 0;
  return b;
}
