/* =====================================================================
   Interface – panneau Description : le dessin et les résultats en texte,
   dans l'ordre, et les valeurs dans des tableaux en gros caractères.
   ===================================================================== */
import { $, html } from './base.js';
import { affichage } from './affichage.js';

function listePhrases(l) { return html('ul', {}, l.map(t => html('li', {}, t))); }
function tableau(t) {
  return html('table', {}, html('caption', {}, t.titre), html('thead', {}, html('tr', {}, t.entetes.map(q => html('th', { scope: 'col' }, q)))),
    html('tbody', {}, t.lignes.map(l => html('tr', {}, l.map((q, i) => html(i ? 'td' : 'th', i ? {} : { scope: 'row' }, q))))));
}
/** Étude dessinée : la page Flexion peut afficher un cas de charges ou une combinaison (app.affichee). */
function etudeVue(app) { return app.affichee ? app.affichee() : app.etude; }
/** Phrases du modèle puis du résultat affiché (pour le panneau et la voix). */
export function phrasesDescription(app) {
  const r = { modele: D.decrireModele(app.etude), resultat: [] };
  if (app.etude.noeuds.length > 1) r.resultat = app.res.etat === 'ok' || (app.vue === 'modes' && app.res.propre) ? D.decrireResultat(etudeVue(app), app.res, app.vue === 'modele' ? 'deformee' : app.vue) : [app.res.message];
  return r;
}
export function remplirPanneau(app) {
  const p = $('#panneau'), vue = app.vue === 'modele' ? 'deformee' : app.vue, t = phrasesDescription(app), haut = p.scrollTop;
  p.innerHTML = '';
  p.append(html('h2', {}, 'Description'), html('div', { id: 'descriptionModele' }, listePhrases(t.modele)));
  if (t.resultat.length) p.append(html('h2', {}, 'Résultats'), html('div', { id: 'descriptionResultat' }, listePhrases(t.resultat)), ...D.tableauxResultat(etudeVue(app), app.res, vue).map(tableau));
  p.append(html('h2', {}, 'Couleurs et formes'), listePhrases(D.legende(D.nomsCouleurs(affichage.reg), app.vue)));
  p.scrollTop = haut;
}
/** Où mettre le panneau : à côté du dessin, dessous, ou à sa place quand l'écran est trop petit. */
export function placePanneau() {
  const z = $('#zone'), S = D.echelle(affichage.reg), rem = D.tailleTexte(affichage.reg), w = z.clientWidth, h = z.clientHeight;
  if ((w - 20 * rem) / S >= 380) return 'cote';
  if (h * 0.58 / S >= 250 && w / S >= 300) return 'dessous';
  return 'seul';
}
