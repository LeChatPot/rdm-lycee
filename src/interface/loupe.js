/* =====================================================================
   Interface – loupe : agrandit trois fois la zone du dessin sous le
   pointeur, ou autour de l'élément choisi au clavier.
   ===================================================================== */
import { $, html } from './base.js';

const GROSSISSEMENT = 3;
let cadre = null, copie = null, point = null;

export function loupeOuverte() { return !!cadre; }
export function basculerLoupe() {
  if (cadre) { cadre.remove(); cadre = null; copie = null; return; }
  cadre = html('div', { id: 'loupe', role: 'img', 'aria-label': 'Loupe : dessin agrandi trois fois' });
  $('#zone').append(cadre);
  copierDessin();
}
/** Recopie le dessin (à chaque modification). */
export function copierDessin() {
  if (!cadre) return;
  copie = $('#dessin').cloneNode(true);
  copie.removeAttribute('id'); copie.removeAttribute('tabindex');
  copie.querySelectorAll('[id]').forEach(q => { q.id = 'loupe-' + q.id; });
  copie.querySelectorAll('[marker-end]').forEach(q => q.setAttribute('marker-end', q.getAttribute('marker-end').replace('#', '#loupe-')));
  cadre.replaceChildren(copie);
  if (!point) { const v = $('#dessin').viewBox.baseVal; point = [v.width / 2, v.height / 2]; }
  viserLoupe(point[0], point[1]);
}
/** Vise un point du dessin ; la loupe se met dans le coin opposé, pour ne rien cacher. */
export function viserLoupe(x, y) {
  point = [x, y];
  if (!cadre || !copie) return;
  const d = $('#dessin'), v = d.viewBox.baseVal, ech = d.clientWidth / Math.max(1, v.width);
  const l = cadre.clientWidth / ech / GROSSISSEMENT, h = cadre.clientHeight / ech / GROSSISSEMENT;
  copie.setAttribute('viewBox', [x - l / 2, y - h / 2, l, h].join(' '));
  cadre.classList.toggle('aDroite', x < v.width / 2);
  cadre.classList.toggle('enBas', y < v.height / 2);
}
