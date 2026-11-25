/* =====================================================================
   Interface – deux études côte à côte (option, éteinte par défaut).
   La page s'ouvre elle-même dans deux volets (?volet=A et ?volet=B) ;
   chaque volet envoie son étude et ses résultats à la page principale.
   ===================================================================== */
import { $, html } from './base.js';
import { affichage } from './affichage.js';
import { tableauAB } from './tableau_ab.js';

/** Lettre du volet si cette page est affichée dans la comparaison. */
export const VOLET = (() => { const v = new URLSearchParams(location.search).get('volet'); return v === 'A' || v === 'B' ? v : null; })();
let volets = null;

/** Ouvre la comparaison ; depart = étude copiée dans les deux volets ; fin(etudeA) à la fermeture. */
export function ouvrirComparaison(depart, aff, fin) {
  const url = location.href.split(/[?#]/)[0];
  const cadre = v => html('iframe', { src: url + '?volet=' + v + D.ecrireAdresse(affichage.reg).replace('?', '&'), title: 'Étude ' + v });
  volets = { A: { cadre: cadre('A') }, B: { cadre: cadre('B') } };
  const bandeau = html('div', { id: 'ecarts', role: 'status' }, 'Modifie l\'étude B : les écarts s\'affichent ici.');
  const z = html('div', { id: 'comparaison' }, html('div', { class: 'tete' }, bandeau,
    html('button', { type: 'button', id: 'quitter-comparaison', class: 'principal', onclick: () => fermer() }, 'Quitter la comparaison')),
  html('div', { class: 'volets' }, volets.A.cadre, volets.B.cadre));
  const recevoir = ev => {
    const v = ['A', 'B'].find(k => volets && volets[k].cadre.contentWindow === ev.source);
    if (!v || !ev.data) return;
    if (ev.data.type === 'pret') ev.source.postMessage({ type: 'charger', etude: JSON.stringify(depart) }, '*');
    if (ev.data.type === 'etat') { volets[v].etat = ev.data; remplirEcarts(bandeau, volets.A.etat, volets.B.etat, aff); }
  };
  const fermer = () => {
    window.removeEventListener('message', recevoir);
    const a = volets.A.etat;
    volets = null;
    z.remove();
    fin(a && a.etude ? JSON.parse(a.etude) : null);
  };
  window.addEventListener('message', recevoir);
  document.body.append(z);
}
/** Critères de comparaison de deux poutres. */
export function criteresPoutres(a, b, u) {
  const l = (nom, k, sens, texte, mieux) => ({ nom, a: a[k], b: b[k], sens, texte, mieux });
  return D.comparerCriteres([
    l('Flèche', 'v', 'min', u.fleche.txt, 'plus rigide'), l('L/flèche', 'rapport', 'max', v => 'L/' + v, 'plus rigide'),
    l('Contrainte', 'sigma', 'min', u.contrainte.txt, 'moins sollicitée'), l('Part de la limite élastique', 'taux', 'min', v => D.fr(v * 100, 0) + ' %', 'plus de réserve'),
    l('Masse', 'masse', 'min', v => D.frCourt(v, 3) + ' kg', 'plus légère'), l('Mf maximal', 'Mf', null, u.moment.txt)
  ]);
}
/** Remplit le bandeau : tableau A / B et bilan en une phrase. */
function remplirEcarts(z, a, b, aff) {
  if (!a || !b) { z.textContent = 'Chargement…'; return; }
  if (!a.resume || !b.resume) { z.textContent = 'L\'étude ' + (!a.resume ? 'A' : 'B') + ' n\'est pas encore calculable.'; return; }
  const l = criteresPoutres(a.resume, b.resume, aff()), large = innerWidth / D.tailleTexte(affichage.reg) > 85;
  z.replaceChildren(tableauAB(l, 'Étude A', 'Étude B', D.texteEcart, large), html('p', { class: 'bilanAB' }, D.bilanCriteres(l, 'A', 'B')));
}
/** Côté volet : prévenir la page principale. */
export function prevenir(donnees) { if (VOLET && window.parent !== window) window.parent.postMessage(donnees, '*'); }
/** Côté volet : recevoir l'étude de départ. */
export function attendreEtude(charger) {
  if (!VOLET) return;
  window.addEventListener('message', ev => { if (ev.source === window.parent && ev.data && ev.data.type === 'charger') charger(JSON.parse(ev.data.etude)); });
  prevenir({ type: 'pret' });
}
