/* =====================================================================
   Interface – annonces au lecteur d'écran, infobulles et menus au clavier.
   Commun aux pages Flexion et Ossatures.
   ===================================================================== */
import { $, html } from './base.js';
import { affichage } from './affichage.js';

/** Annonce un texte au lecteur d'écran, sans rien afficher. */
export function annoncerTexte(t) { const z = $('#annonce'); z.textContent = ''; z.textContent = t; }

/* ---------------- infobulle (lecture facilitée) ---------------- */
export function montrerBulle(texte, x, y) {
  let b = $('#bulle');
  if (!affichage.reg.facile || !texte) { if (b) b.hidden = true; return; }
  if (!b) { b = html('div', { id: 'bulle', role: 'tooltip' }); document.body.append(b); }
  b.textContent = texte;
  b.hidden = false;
  const bas = y + 24 + b.offsetHeight < innerHeight;
  b.style.left = Math.max(4, Math.min(x + 16, innerWidth - b.offsetWidth - 4)) + 'px';
  b.style.top = Math.max(4, bas ? y + 24 : y - b.offsetHeight - 16) + 'px';
}
export function cacherBulle() { const b = $('#bulle'); if (b) b.hidden = true; }

/* ---------------- menus ---------------- */
/** Flèches, Entrée, Échap dans un menu ouvert ; lateral(±1) passe au menu voisin. */
export function clavierMenu(ev, fermer, lateral) {
  const m = $('#menu'), l = Array.from(m.querySelectorAll('button')), i = l.indexOf(document.activeElement);
  if (m.hidden || !l.length) return false;
  const aller = k => { l[(k + l.length) % l.length].focus(); ev.preventDefault(); };
  if (ev.key === 'ArrowDown') aller(i + 1);
  else if (ev.key === 'ArrowUp') aller(i < 0 ? l.length - 1 : i - 1);
  else if (ev.key === 'Home' && i >= 0) aller(0);
  else if (ev.key === 'End' && i >= 0) aller(l.length - 1);
  else if ((ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && lateral) { lateral(ev.key === 'ArrowRight' ? 1 : -1); ev.preventDefault(); } else if (ev.key === 'Tab') fermer(false);
  else return false;
  return true;
}
