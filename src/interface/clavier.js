/* =====================================================================
   Interface – se déplacer au clavier dans le dessin de la poutre.
   ===================================================================== */
import { affichage } from './affichage.js';
import { geo, xPix } from './dessin.js';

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
  const e = app.affichee(), noms = D.nomsCouleurs(affichage.reg);
  if (o.genre === 'noeud') {
    const n = D.noeud(e, o.id), v = app.vue !== 'modele' && app.res.etat === 'ok' ? app.res.valeur(n.x) : null;
    return D.decrireNoeud(e, n) + (v && geo.diag ? '. ' + geo.diag.grandeur + ' = ' + geo.diag.aff.txt(v[geo.diag.cle]) : '');
  }
  return o.genre === 'liaison' ? D.bulleLiaison(e, e.liaisons.find(l => l.id === o.id), noms) : D.bulleCharge(e, e.charges.find(c => c.id === o.id), noms);
}
/** Point du dessin où se trouve l'élément (pour la loupe, la bulle et les menus). */
export function pointObjet(app, o) {
  const e = app.affichee(), id = o.genre === 'noeud' ? o.id : o.noeud;
  if (!id) return [geo.W / 2, 20];
  return [xPix(D.noeud(e, id).x), geo.yP > 0 ? geo.yP : geo.H / 2];
}
