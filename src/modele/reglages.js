/* =====================================================================
   Réglages d'affichage : taille, contraste, fond, lecture facilitée…
   Lecture depuis l'adresse (?mode=facile, ?taille=150&contraste=fort…)
   et mémoire du navigateur (passée en paramètre). Module sans DOM.
   ===================================================================== */
export const CLE_REGLAGES = 'rdm-lycee-affichage';
export const TAILLES = [100, 125, 150, 200];
/** Taille du texte à 100 %, et plus petite taille en lecture facilitée (Arial 16 imprimé). */
export const TEXTE_BASE = 14, TEXTE_FACILE = 21;

export function reglagesDefaut() {
  return { facile: false, taille: 100, contraste: 'normal', fond: 'sombre', quadrillage: true, info: 'toutes', description: false };
}
export function reglagesFaciles() {
  return { facile: true, taille: 150, contraste: 'fort', fond: 'clair', quadrillage: false, info: 'toutes', description: true };
}
/** Ne garde que les valeurs connues ; le reste prend la valeur par défaut. */
export function validerReglages(o) {
  var r = reglagesDefaut();
  if (!o || typeof o !== 'object') return r;
  ['facile', 'quadrillage', 'description'].forEach(function (k) { if (typeof o[k] === 'boolean') r[k] = o[k]; });
  if (TAILLES.indexOf(+o.taille) >= 0) r.taille = +o.taille;
  if (o.contraste === 'fort') r.contraste = 'fort';
  if (o.fond === 'clair') r.fond = 'clair';
  if (o.info === 'une') r.info = 'une';
  return r;
}
/** Réglages écrits dans l'adresse, ou null s'il n'y en a aucun. */
export function lireAdresse(recherche) {
  var p = new URLSearchParams(recherche || ''), cles = ['mode', 'taille', 'contraste', 'fond', 'quadrillage', 'info', 'description'];
  if (!cles.some(function (k) { return p.has(k); })) return null;
  var r = p.get('mode') === 'facile' ? reglagesFaciles() : reglagesDefaut();
  ['taille', 'contraste', 'fond', 'info'].forEach(function (k) { if (p.has(k)) r[k] = p.get(k); });
  ['quadrillage', 'description'].forEach(function (k) { if (p.get(k) === 'oui') r[k] = true; if (p.get(k) === 'non') r[k] = false; });
  return validerReglages(r);
}
/** Adresse qui redonne ces réglages (« » pour les réglages par défaut). */
export function ecrireAdresse(r) {
  var base = r.facile ? reglagesFaciles() : reglagesDefaut(), t = r.facile ? ['mode=facile'] : [];
  ['taille', 'contraste', 'fond', 'info'].forEach(function (k) { if (r[k] !== base[k]) t.push(k + '=' + r[k]); });
  ['quadrillage', 'description'].forEach(function (k) { if (r[k] !== base[k]) t.push(k + '=' + (r[k] ? 'oui' : 'non')); });
  return t.length ? '?' + t.join('&') : '';
}
/** L'adresse passe avant la mémoire : un lien prêt à l'emploi donne toujours le même écran. */
export function lireReglages(recherche, stockage) {
  var a = lireAdresse(recherche);
  if (a) return a;
  try { return validerReglages(JSON.parse(stockage.getItem(CLE_REGLAGES))); } catch (err) { return reglagesDefaut(); }
}
export function garderReglages(stockage, r) {
  try { stockage.setItem(CLE_REGLAGES, JSON.stringify(r)); return true; } catch (err) { return false; }
}
export function oublierReglages(stockage) { try { stockage.removeItem(CLE_REGLAGES); } catch (err) { /* pas de stockage */ } }

/** Taille du texte (px) et échelle du dessin. */
export function tailleTexte(r) { return Math.max(r.facile ? TEXTE_FACILE : 0, TEXTE_BASE * r.taille / 100); }
export function echelle(r) { return tailleTexte(r) / TEXTE_BASE; }

/* ---------------- couleurs ----------------
   Pas d'opposition rouge / vert. Chaque couleur a un nom, donné à l'élève. */
export const COULEURS = {
  sombre: {
    normal: { nuit: '#0b1e3a', clair: '#e8eef7', discret: '#b8c8de', noeud: '#ffd75e', liaison: '#d3bfff', charge: '#ffb066', courbe: '#7cc4ff' },
    fort: { nuit: '#000000', clair: '#ffffff', discret: '#e6e6e6', noeud: '#ffe45c', liaison: '#dcc8ff', charge: '#ffb84d', courbe: '#8fd0ff' }
  },
  clair: {
    normal: { nuit: '#f7f9fc', clair: '#14202c', discret: '#3d4b5a', noeud: '#14202c', liaison: '#5a2ca0', charge: '#8a3b00', courbe: '#0a4a8f' },
    fort: { nuit: '#ffffff', clair: '#000000', discret: '#2b2b2b', noeud: '#000000', liaison: '#4a148c', charge: '#7a3300', courbe: '#003c82' }
  }
};
/** Couleurs de l'interface (texte, boutons, messages). */
export const COULEURS_INTERFACE = {
  // style « Atelier » (crème, bleu roi), comme les diaporamas de formation ; fonce : texte d'un bouton choisi
  normal: { fond: '#faf9f6', surface: '#ffffff', surface2: '#f7f5f0', bord: '#e3e0d8', bordFort: '#d6d2c8', texte: '#1c1f23', gris: '#5e636b', inactif: '#8a8e95', accent: '#2b50c8', accentTexte: '#ffffff', accentClair: '#e8eefb', fonce: '#1f3c9e', consigne: '#fff1c7', neutre: '#f1efe9', ok: '#e6f2ea', info: '#e8eefb', attention: '#fff1c7', erreurFond: '#fbe4e0', erreur: '#a1231b', focus: '#2b50c8' },
  clair: { fond: '#f4f2ec', surface: '#ffffff', surface2: '#ffffff', bord: '#4a4740', bordFort: '#4a4740', texte: '#000000', gris: '#2e2d29', inactif: '#3d3b36', accent: '#1d3796', accentTexte: '#ffffff', accentClair: '#dce4fa', fonce: '#14286e', consigne: '#ffe9a8', neutre: '#ece9e1', ok: '#e3eafa', info: '#e3eafa', attention: '#ffe9a8', erreurFond: '#ffffff', erreur: '#7d0d08', focus: '#0b1f66' },
  sombre: { fond: '#000000', surface: '#101010', surface2: '#101010', bord: '#ffffff', bordFort: '#ffffff', texte: '#ffffff', gris: '#e0e0e0', inactif: '#d6d6d6', accent: '#ffe45c', accentTexte: '#000000', accentClair: '#3a3a3a', fonce: '#ffe45c', consigne: '#3d3300', neutre: '#1c1c1c', ok: '#0a2440', info: '#0a2440', attention: '#3d3300', erreurFond: '#330000', erreur: '#ffd0c8', focus: '#ffffff' }
};
export const NOMS_COULEURS = {
  sombre: { poutre: 'blanc', noeud: 'jaune', liaison: 'violet', charge: 'orange', courbe: 'bleu' },
  clair: { poutre: 'noir', noeud: 'noir', liaison: 'violet', charge: 'brun', courbe: 'bleu' }
};
export function couleursDessin(r) { return COULEURS[r.fond][r.contraste]; }
/** L'interface ne passe en fond sombre qu'en contraste fort ; sinon elle reste claire. */
export function couleursInterface(r) { return COULEURS_INTERFACE[r.contraste === 'fort' ? r.fond : 'normal']; }
export function nomsCouleurs(r) { return NOMS_COULEURS[r.fond]; }

/** Rapport de contraste WCAG entre deux couleurs #rrggbb. */
export function contraste(a, b) {
  function lum(c) {
    var v = [1, 3, 5].map(function (i) { var x = parseInt(c.substr(i, 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  var x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
