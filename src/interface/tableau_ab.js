/* =====================================================================
   Interface – tableau de comparaison A / B : la meilleure valeur de chaque
   critère est encadrée et marquée en toutes lettres (jamais la couleur seule).
   ===================================================================== */
import { html } from './base.js';

function cellule(texte, gagne) {
  return html('td', gagne ? { class: 'meilleur' } : {}, texte, gagne ? html('strong', {}, ' ✓ meilleur') : null);
}
/** lignes : voir comparerCriteres ; ecart : fonction qui écrit l'écart ; couche : critères en colonnes. */
export function tableauAB(lignes, nomA, nomB, ecart, couche) {
  const egal = l => (l.meilleur === '=' ? 'presque égal' : l.difference || ecart(l.ecart));
  if (couche) {
    return html('table', { class: 'tableauAB' }, html('thead', {}, html('tr', {}, html('th', {}, ''), lignes.map(l => html('th', { scope: 'col' }, l.nom)))), html('tbody', {},
      html('tr', {}, html('th', { scope: 'row' }, nomA), lignes.map(l => cellule(l.texteA, l.meilleur === 'A'))),
      html('tr', {}, html('th', { scope: 'row' }, nomB), lignes.map(l => cellule(l.texteB, l.meilleur === 'B'))),
      html('tr', {}, html('th', { scope: 'row' }, 'De A vers B'), lignes.map(l => html('td', {}, egal(l))))));
  }
  return html('table', { class: 'tableauAB' }, html('thead', {}, html('tr', {}, ['Critère', nomA, nomB, 'De A vers B'].map(t => html('th', { scope: 'col' }, t)))),
    html('tbody', {}, lignes.map(l => html('tr', {}, html('th', { scope: 'row' }, l.nom + (l.mieux && l.meilleur ? ' – ' + l.mieux : '')), cellule(l.texteA, l.meilleur === 'A'), cellule(l.texteB, l.meilleur === 'B'), html('td', {}, egal(l))))));
}
