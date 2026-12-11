/* =====================================================================
   Interface – visite guidée, commune à toutes les pages.
   Chaque étape éclaire le vrai bouton ou la vraie zone de la page et
   l'explique dans une bulle. La visite ne modifie pas l'étude : un voile
   empêche les clics sur la page tant qu'elle est ouverte.
   Clavier : flèche droite ou Entrée = Suivant, flèche gauche = Précédent,
   Échap = quitter. La bulle suit la taille du texte (lecture facilitée).
   ===================================================================== */
import { html } from './base.js';
import { lireVoixHaute, arreterLecture } from './voix.js';

let visiteActive = null;

/** Vrai pendant une visite. */
export function visiteEnCours() { return !!visiteActive; }

/** Éléments visibles désignés par la cible d'une étape (sélecteur ou liste de sélecteurs). */
function elementsVisite(cible) {
  if (!cible) return [];
  return [].concat(cible).map(s => document.querySelector(s))
    .filter(e => e && e.getClientRects().length && e.getBoundingClientRect().width > 0);
}
/** Zones à entourer : la cible, ou à défaut la zone de secours (ex. Nouvelle étude quand la liste des formes est cachée). */
function zonesEtape(e) { const z = elementsVisite(e.cible); return z.length ? z : elementsVisite(e.secours); }
/** Rectangle qui englobe les éléments. */
function rectangleVisite(els) {
  const r = els.map(e => e.getBoundingClientRect());
  return { left: Math.min(...r.map(q => q.left)), top: Math.min(...r.map(q => q.top)), right: Math.max(...r.map(q => q.right)), bottom: Math.max(...r.map(q => q.bottom)) };
}

/** Lance la visite ; fin() est appelée à la fermeture. */
export function lancerVisite(etapes, fin) {
  if (visiteActive) fermerVisite();
  let n = 0;
  const numero = html('span', { class: 'pastilleVisite', 'aria-hidden': 'true' });
  const rang = html('p', { class: 'rangVisite' });
  const titre = html('h2', { id: 'titreVisite' });
  const texte = html('p', { class: 'texteVisite' });
  const note = html('p', { class: 'aide noteVisite' });
  const avant = html('button', { type: 'button', 'data-visite': 'precedent', onclick: () => aller(n - 1) }, 'Précédent');
  const apres = html('button', { type: 'button', class: 'principal', 'data-visite': 'suivant', onclick: () => (n < etapes.length - 1 ? aller(n + 1) : fermerVisite()) });
  const lire = html('button', { type: 'button', 'data-visite': 'lire', onclick: () => lireVoixHaute([titre.textContent, texte.textContent, note.textContent].filter(Boolean), t => { note.textContent = t; }) }, 'Lire');
  const quitter = html('button', { type: 'button', 'data-visite': 'quitter', onclick: () => fermerVisite() }, 'Quitter la visite');
  const bulle = html('div', { class: 'bulleVisite', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'titreVisite', 'aria-describedby': 'texteVisite' },
    html('div', { class: 'enteteVisite' }, numero, rang), titre,
    html('div', { id: 'texteVisite', 'aria-live': 'polite' }, texte, note),
    html('div', { class: 'actionsVisite' }, avant, apres, lire, quitter));
  const eclairage = html('div', { class: 'eclairageVisite', 'aria-hidden': 'true' });
  const voile = html('div', { class: 'voileVisite', 'aria-hidden': 'true' });
  const racine = html('div', { id: 'visite' }, voile, eclairage, bulle);
  const avantVisite = document.activeElement;
  document.body.append(racine);

  function placer() {
    const e = etapes[n], els = zonesEtape(e), M = 8, vw = innerWidth, vh = innerHeight;
    bulle.style.left = bulle.style.top = '0px';
    const lb = bulle.offsetWidth, hb = bulle.offsetHeight;
    if (!els.length) {
      eclairage.hidden = true; voile.classList.add('sombre');
      bulle.style.left = Math.max(M, (vw - lb) / 2) + 'px'; bulle.style.top = Math.max(M, (vh - hb) / 2) + 'px';
      return;
    }
    voile.classList.remove('sombre'); eclairage.hidden = false;
    const r = rectangleVisite(els), p = 4;
    Object.assign(eclairage.style, { left: r.left - p + 'px', top: r.top - p + 'px', width: r.right - r.left + 2 * p + 'px', height: r.bottom - r.top + 2 * p + 'px' });
    // à droite, à gauche, en dessous, au-dessus ; sinon au bas de l'écran
    let x, y;
    if (r.right + 14 + lb <= vw - M) { x = r.right + 14; y = r.top; }
    else if (r.left - 14 - lb >= M) { x = r.left - 14 - lb; y = r.top; }
    else if (r.bottom + 14 + hb <= vh - M) { x = r.left; y = r.bottom + 14; }
    else if (r.top - 14 - hb >= M) { x = r.left; y = r.top - 14 - hb; }
    else { x = (vw - lb) / 2; y = vh - hb - M; }
    bulle.style.left = Math.min(Math.max(M, x), vw - lb - M) + 'px';
    bulle.style.top = Math.min(Math.max(M, y), vh - hb - M) + 'px';
  }
  function aller(i) {
    n = Math.max(0, Math.min(etapes.length - 1, i));
    arreterLecture();
    const e = etapes[n], els = elementsVisite(e.cible);
    const zones = zonesEtape(e);
    numero.textContent = n + 1;
    rang.textContent = 'Étape ' + (n + 1) + ' sur ' + etapes.length;
    titre.textContent = e.titre;
    texte.textContent = e.texte;
    note.textContent = e.cible && !els.length ? (e.absente || 'Cette partie n\'est pas à l\'écran pour l\'instant.') : '';
    avant.disabled = n === 0;
    apres.textContent = n < etapes.length - 1 ? 'Suivant' : 'Terminer';
    zones.forEach(q => q.scrollIntoView && q.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    placer();
    apres.focus();
  }
  function clavier(ev) {
    if (!bulle.isConnected) return;
    ev.stopPropagation(); // les raccourcis de la page ne jouent pas pendant la visite
    if (ev.key === 'Escape') { ev.preventDefault(); fermerVisite(); }
    else if (ev.key === 'ArrowRight' || ev.key === 'PageDown') { ev.preventDefault(); apres.click(); }
    else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); if (n > 0) aller(n - 1); }
    else if (ev.key === 'Tab') { // le focus reste dans la bulle
      const f = [...bulle.querySelectorAll('button:not(:disabled)')], i = f.indexOf(document.activeElement);
      ev.preventDefault(); f[(i + (ev.shiftKey ? f.length - 1 : 1)) % f.length].focus();
    }
  }
  window.addEventListener('keydown', clavier, true);
  window.addEventListener('resize', placer);
  visiteActive = () => {
    window.removeEventListener('keydown', clavier, true);
    window.removeEventListener('resize', placer);
    arreterLecture(); racine.remove(); visiteActive = null;
    if (avantVisite && avantVisite.isConnected && avantVisite.focus) avantVisite.focus();
    if (fin) fin();
  };
  aller(0);
}

/** Ferme la visite en cours. */
export function fermerVisite() { if (visiteActive) visiteActive(); }
