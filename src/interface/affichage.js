/* =====================================================================
   Interface – réglages d'affichage : application à la page (tailles,
   couleurs), mémoire du navigateur, boîte de réglages. Voir
   src/modele/reglages.js pour les valeurs et l'adresse.
   ===================================================================== */
import { $, html } from './base.js';
import { ouvrirBoite } from './boite.js';

/** Réglages en cours ; surChangement est appelé après chaque application. */
export const affichage = { reg: D.reglagesDefaut(), surChangement: null };
function stockageAffichage() { try { return window.localStorage; } catch (err) { return null; } }

export function chargerReglages() { affichage.reg = D.lireReglages(location.search, stockageAffichage()); appliquerReglages(); }
/** Change les réglages : appliqués tout de suite et gardés dans ce navigateur. */
export function changerReglages(r) {
  affichage.reg = D.validerReglages(r);
  D.garderReglages(stockageAffichage(), affichage.reg);
  oublierAdresse();
  appliquerReglages();
}
/** Réglages par défaut : rien n'est gardé. */
export function reglagesParDefaut() {
  D.oublierReglages(stockageAffichage());
  oublierAdresse();
  affichage.reg = D.reglagesDefaut();
  appliquerReglages();
}
/** Un choix fait à l'écran remplace celui de l'adresse au prochain chargement. */
function oublierAdresse() {
  if (!D.lireAdresse(location.search)) return;
  try { history.replaceState(null, '', location.href.split(/[?#]/)[0]); } catch (err) { /* page locale : l'adresse reste */ }
}
function appliquerReglages() {
  const r = affichage.reg, c = D.couleursDessin(r), u = D.couleursInterface(r), b = document.body;
  document.documentElement.style.fontSize = D.tailleTexte(r) / 16 * 100 + '%';
  let s = $('#couleurs');
  if (!s) { s = html('style', { id: 'couleurs' }); document.head.append(s); }
  const v = Object.entries(Object.assign({}, u, c)).map(([k, x]) => '--' + k + ':' + x).join(';');
  s.textContent = '@media screen{:root{' + v + ';--reaction:' + c.liaison + '}}';
  b.classList.toggle('facile', r.facile);
  b.classList.toggle('agrandi', D.echelle(r) > 1.3);
  b.classList.toggle('echelle', D.echelle(r) > 1);
  b.classList.toggle('contrasteFort', r.contraste === 'fort');
  b.classList.toggle('sansQuadrillage', !r.quadrillage);
  if (affichage.surChangement) affichage.surChangement();
}

function choix(nom, libelle, options, valeur) {
  return html('fieldset', { class: 'reglage' }, html('legend', {}, libelle), options.map(([v, t]) =>
    html('label', {}, html('input', { type: 'radio', name: nom, value: v, checked: String(v) === String(valeur) }), ' ' + t)));
}
/** Boîte « Réglages d'affichage ». */
export function boiteReglages() {
  const r = affichage.reg, ouiNon = [['oui', 'oui'], ['non', 'non']];
  const lien = html('input', { name: 'lien', readonly: true, 'aria-label': 'Lien qui redonne ces réglages', onclick: ev => ev.target.select() });
  const b = ouvrirBoite({
    id: 'reglages', titre: 'Réglages d\'affichage', large: true, corps: [
      html('div', { class: 'reglages' },
        choix('facile', 'Lecture facilitée', ouiNon, r.facile ? 'oui' : 'non'),
        choix('taille', 'Taille', D.TAILLES.map(t => [t, t + ' %']), r.taille),
        choix('contraste', 'Contraste', [['normal', 'normal'], ['fort', 'fort']], r.contraste),
        choix('fond', 'Fond', [['sombre', 'sombre'], ['clair', 'clair']], r.fond),
        D.noteFond ? html('p', { class: 'aide' }, D.noteFond) : null,
        choix('quadrillage', 'Traits de repère (quadrillage)', ouiNon, r.quadrillage ? 'oui' : 'non'),
        choix('info', 'Sur le dessin', [['toutes', 'tout'], ['une', 'une seule information à la fois']], r.info),
        choix('description', 'Panneau Description', ouiNon, r.description ? 'oui' : 'non')),
      html('label', { class: 'champ lien' }, html('span', {}, 'Lien de ces réglages'), lien)],
    boutons: [html('button', { type: 'button', 'data-action': 'defaut', onclick: () => { $('#boite').close(); reglagesParDefaut(); } }, 'Réglages par défaut')],
    valider: () => changerReglages(lus())
  });
  const val = n => b.querySelector('[name=' + n + ']:checked').value;
  const lus = () => D.validerReglages({ facile: val('facile') === 'oui', taille: +val('taille'), contraste: val('contraste'), fond: val('fond'), quadrillage: val('quadrillage') === 'oui', info: val('info'), description: val('description') === 'oui' });
  const majLien = () => { lien.value = location.href.split(/[?#]/)[0] + D.ecrireAdresse(lus()); };
  // cocher « Lecture facilitée » propose tout le préréglage
  b.querySelectorAll('[name=facile]').forEach(q => q.addEventListener('change', () => {
    const p = q.value === 'oui' ? D.reglagesFaciles() : D.reglagesDefaut();
    Object.entries({ taille: p.taille, contraste: p.contraste, fond: p.fond, quadrillage: p.quadrillage ? 'oui' : 'non', info: p.info, description: p.description ? 'oui' : 'non' })
      .forEach(([n, v]) => { b.querySelector(`[name=${n}][value="${v}"]`).checked = true; });
  }));
  b.querySelectorAll('input[type=radio]').forEach(q => q.addEventListener('change', majLien));
  majLien();
}
