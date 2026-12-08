/* =====================================================================
   Interface – boîte de dialogue et champs, communs aux pages Flexion et
   Thermique (Entrée = OK, Échap = Annuler). D fournit nombreObligatoire.
   ===================================================================== */
import { $, html } from './base.js';

/** Ouvre une boîte. valider(boite) lève une erreur (message affiché) ou laisse la boîte se fermer. */
export function ouvrirBoite({ titre, corps, valider, large, boutons, sansOK, id }) {
  const b = $('#boite');
  b.innerHTML = '';
  b.className = large ? 'large' : '';
  b.dataset.boite = id || '';
  const erreur = html('p', { class: 'erreur', role: 'alert' });
  const ok = () => {
    erreur.textContent = '';
    b.querySelectorAll('.fautif').forEach(q => q.classList.remove('fautif'));
    try { if (valider) valider(b); } catch (err) {
      erreur.textContent = err.message;
      if (err.champ) { err.champ.classList.add('fautif'); err.champ.focus(); err.champ.select && err.champ.select(); }
      return;
    }
    b.close();
    b.dispatchEvent(new Event('fermee'));
  };
  b.append(
    html('h2', { id: 'titreBoite' }, titre), html('div', { class: 'corps' }, corps), erreur,
    html('div', { class: 'actions' }, boutons || [],
      sansOK ? html('button', { type: 'button', class: 'principal', 'data-action': 'fermer', onclick: () => b.close() }, 'Fermer')
        : [html('button', { type: 'button', class: 'principal', 'data-action': 'ok', onclick: ok }, 'OK'),
          html('button', { type: 'button', 'data-action': 'annuler', onclick: () => b.close() }, 'Annuler')]));
  b.onkeydown = ev => {
    if (ev.key !== 'Enter' || sansOK) return;
    if (ev.target.dataset && ev.target.dataset.action) return;
    // dans une zone de texte, Entrée passe à la ligne ; Ctrl + Entrée valide
    if (ev.target.tagName === 'TEXTAREA' && !ev.ctrlKey && !ev.metaKey) return;
    ev.preventDefault();
    if (b.dataset.entree === 'non') { delete b.dataset.entree; return; }
    ok();
  };
  if (!b.open) b.showModal();
  const f = b.querySelector('[autofocus]') || b.querySelector('input:not([type=radio])');
  if (f) { f.focus(); f.select && f.select(); }
  return b;
}

/** Champ numérique ou texte avec son unité. */
export function champ(nom, libelle, valeur, unite, attrs) {
  return html('label', { class: 'champ' }, html('span', {}, libelle),
    html('input', Object.assign({ name: nom, type: 'text', autocomplete: 'off', spellcheck: 'false', value: valeur === undefined ? '' : valeur }, attrs || {})),
    unite !== undefined ? html('span', { class: 'unite' }, unite) : null);
}
/** Lit un champ obligatoire ; en cas d'erreur, le champ est désigné. */
export function lire(b, nom, libelle, regles) {
  const c = b.querySelector(`[name="${nom}"]`);
  try { return D.nombreObligatoire(c.value, libelle, regles); } catch (err) { err.champ = c; throw err; }
}
