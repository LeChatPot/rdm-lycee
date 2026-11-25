/* =====================================================================
   Interface – deux études côte à côte (option, éteinte par défaut).
   La page s'ouvre elle-même dans deux volets (?volet=A et ?volet=B) ;
   chaque volet envoie son étude et ses résultats à la page principale.
   ===================================================================== */
import { $, html } from './base.js';
import { affichage } from './affichage.js';

/** Lettre du volet si cette page est affichée dans la comparaison. */
export const VOLET = (() => { const v = new URLSearchParams(location.search).get('volet'); return v === 'A' || v === 'B' ? v : null; })();
let volets = null;

/** Ouvre la comparaison ; depart = étude copiée dans les deux volets ; fin(etudeA) à la fermeture. */
export function ouvrirComparaison(depart, aff, fin) {
  const url = location.href.split(/[?#]/)[0];
  const cadre = v => html('iframe', { src: url + '?volet=' + v + D.ecrireAdresse(affichage.reg).replace('?', '&'), title: 'Étude ' + v });
  volets = { A: { cadre: cadre('A') }, B: { cadre: cadre('B') } };
  const bandeau = html('div', { id: 'ecarts', role: 'status' }, 'Modifie l\'étude B : les écarts s\'affichent ici.');
  const z = html('div', { id: 'comparaison' }, html('div', { class: 'tete' }, html('strong', {}, 'Étude A'), bandeau, html('strong', {}, 'Étude B'),
    html('button', { type: 'button', id: 'quitter-comparaison', class: 'principal', onclick: () => fermer() }, 'Quitter la comparaison')),
  html('div', { class: 'volets' }, volets.A.cadre, volets.B.cadre));
  const recevoir = ev => {
    const v = ['A', 'B'].find(k => volets && volets[k].cadre.contentWindow === ev.source);
    if (!v || !ev.data) return;
    if (ev.data.type === 'pret') ev.source.postMessage({ type: 'charger', etude: JSON.stringify(depart) }, '*');
    if (ev.data.type === 'etat') { volets[v].etat = ev.data; bandeau.textContent = ecarts(volets.A.etat, volets.B.etat, aff); }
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
/** Texte des écarts de A vers B. */
export function ecarts(a, b, aff) {
  if (!a || !b) return 'Chargement…';
  if (!a.resume || !b.resume) return 'L\'étude ' + (!a.resume ? 'A' : 'B') + ' n\'est pas encore calculable.';
  const p = (x, y) => { if (!x) return y ? 'nouveau' : '0 %'; const v = Math.round((Math.abs(y) / Math.abs(x) - 1) * 100); return (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v) + ' %'; };
  const u = aff(), l = (nom, k, f) => nom + ' : ' + f.txt(a.resume[k]) + ' → ' + f.txt(b.resume[k]) + ' (' + p(a.resume[k], b.resume[k]) + ')';
  return [l('flèche', 'v', u.fleche), l('Mf', 'Mf', u.moment), l('contrainte', 'sigma', u.contrainte)].join('   |   ');
}
/** Côté volet : prévenir la page principale. */
export function prevenir(donnees) { if (VOLET && window.parent !== window) window.parent.postMessage(donnees, '*'); }
/** Côté volet : recevoir l'étude de départ. */
export function attendreEtude(charger) {
  if (!VOLET) return;
  window.addEventListener('message', ev => { if (ev.source === window.parent && ev.data && ev.data.type === 'charger') charger(JSON.parse(ev.data.etude)); });
  prevenir({ type: 'pret' });
}
