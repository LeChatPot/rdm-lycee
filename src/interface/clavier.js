/* =====================================================================
   Interface – tout au clavier : se déplacer dans le dessin, dans les
   menus, annonces pour le lecteur d'écran et infobulles.
   ===================================================================== */
import { $, html } from './base.js';
import { affichage } from './affichage.js';
import { geo, xPix } from './dessin.js';

/** Annonce un texte au lecteur d'écran, sans rien afficher. */
export function annoncerTexte(t) { const z = $('#annonce'); z.textContent = ''; z.textContent = t; }

/** Éléments du dessin, de gauche à droite : nœud, ses liaisons, ses charges. */
export function objetsDessin(e) {
  const l = [];
  e.noeuds.forEach(n => {
    l.push({ genre: 'noeud', id: n.id });
    e.liaisons.filter(q => q.noeud === n.id).forEach(q => l.push({ genre: 'liaison', id: q.id, noeud: n.id }));
    e.charges.filter(q => q.noeud === n.id || q.origine === n.id).forEach(q => l.push({ genre: 'charge', id: q.id, noeud: n.id }));
  });
  e.charges.filter(q => q.type === 'poids_propre').forEach(q => l.push({ genre: 'charge', id: q.id, noeud: e.noeuds.length ? e.noeuds[0].id : null }));
  return l;
}
export function memeObjet(a, b) { return !!a && !!b && a.genre === b.genre && a.id === b.id; }
/** Élément suivant : ← → de nœud en nœud, ↑ ↓ d'élément en élément. */
export function deplacerSelection(e, sel, touche) {
  const tous = objetsDessin(e), noeuds = tous.filter(o => o.genre === 'noeud');
  if (!noeuds.length) return null;
  if (touche === 'Home') return noeuds[0];
  if (touche === 'End') return noeuds[noeuds.length - 1];
  const i = tous.findIndex(o => memeObjet(o, sel));
  if (i < 0) return noeuds[0];
  if (touche === 'ArrowDown' || touche === 'ArrowUp') return tous[Math.max(0, Math.min(tous.length - 1, i + (touche === 'ArrowDown' ? 1 : -1)))];
  const k = noeuds.findIndex(o => o.id === (sel.genre === 'noeud' ? sel.id : tous[i].noeud)), pas = touche === 'ArrowRight' ? 1 : -1;
  return noeuds[Math.max(0, Math.min(noeuds.length - 1, k + pas))];
}
/** Phrase qui décrit l'élément choisi. */
export function decrireObjet(app, o) {
  const e = app.etude, noms = D.nomsCouleurs(affichage.reg);
  if (o.genre === 'noeud') {
    const n = D.noeud(e, o.id), v = app.vue !== 'modele' && app.res.etat === 'ok' ? app.res.valeur(n.x) : null;
    return D.decrireNoeud(e, n) + (v && geo.diag ? '. ' + geo.diag.grandeur + ' = ' + geo.diag.aff.txt(v[geo.diag.cle]) : '');
  }
  return o.genre === 'liaison' ? D.bulleLiaison(e, e.liaisons.find(l => l.id === o.id), noms) : D.bulleCharge(e, e.charges.find(c => c.id === o.id), noms);
}
/** Point du dessin où se trouve l'élément (pour la loupe, la bulle et les menus). */
export function pointObjet(app, o) {
  const e = app.etude, id = o.genre === 'noeud' ? o.id : o.noeud;
  if (!id) return [geo.W / 2, 20];
  return [xPix(D.noeud(e, id).x), geo.yP > 0 ? geo.yP : geo.H / 2];
}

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
