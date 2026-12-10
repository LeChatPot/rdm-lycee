/* =====================================================================
   Interface – outils communs : accès à la page, SVG, icônes.
   Regroupé par scripts/build.mjs ; D = ModeleRDM, M = MoteurRDM.
   ===================================================================== */
export const $ = s => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';

/** Crée un élément SVG. */
export function svg(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) if (attrs[k] !== undefined) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
export function texteSvg(parent, x, y, s, attrs) {
  const t = svg('text', Object.assign({ x, y }, attrs || {}), parent);
  t.textContent = s;
  return t;
}
/** Crée un élément HTML ; enfants : textes ou éléments. */
export function html(tag, attrs, ...enfants) {
  const e = document.createElement(tag);
  for (const k in attrs || {}) {
    if (k === 'class') e.className = attrs[k];
    else if (k.startsWith('aria-') && typeof attrs[k] === 'boolean') e.setAttribute(k, String(attrs[k])); // aria-pressed="true" ou "false", lu par le lecteur d'écran
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] === true) e.setAttribute(k, '');
    else if (attrs[k] !== false && attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
  }
  enfants.flat().forEach(c => { if (c !== null && c !== undefined) e.append(c); });
  return e;
}
/** Remplit la barre d'outils ; les boutons de vues (id « vue-… »), qui s'excluent l'un l'autre,
    sont regroupés dans un sélecteur (groupeVues). Une entrée null donne un séparateur. */
export function remplirBarre(barre, entrees) {
  let groupe = null;
  entrees.forEach(b => {
    if (!b) { groupe = null; barre.append(html('span', { class: 'sep' })); return; }
    const bouton = html('button', { type: 'button', id: 'b-' + b[0], title: b[3] || false, onclick: b[2] }, b[1]);
    if (!b[0].startsWith('vue-')) { groupe = null; barre.append(bouton); return; }
    if (!groupe) { groupe = html('span', { class: 'groupeVues', role: 'group', 'aria-label': 'Résultat affiché' }); barre.append(groupe); }
    groupe.append(bouton);
  });
}

/* Icônes au trait (28 × 28), sans emoji. */
const TRACES = {
  noeuds: 'M3,14 H25 M5,14 m-2.5,0 a2.5,2.5 0 1,0 5,0 a2.5,2.5 0 1,0 -5,0 M14,14 m-2.5,0 a2.5,2.5 0 1,0 5,0 a2.5,2.5 0 1,0 -5,0 M23,14 m-2.5,0 a2.5,2.5 0 1,0 5,0 a2.5,2.5 0 1,0 -5,0',
  materiau: 'M4,10 L14,5 L24,10 V19 L14,24 L4,19 Z M4,10 L14,15 L24,10 M14,15 V24',
  section: 'M7,4 H21 V8 H16 V20 H21 V24 H7 V20 H12 V8 H7 Z',
  liaisons: 'M3,8 H25 M14,8 L7,19 H21 Z M5,22 H23 M7,22 l-3,4 M13,22 l-3,4 M19,22 l-3,4',
  charges: 'M3,22 H25 M5,5 H23 M5,5 V19 M5,19 l-2,-4 M5,19 l2,-4 M14,5 V19 M14,19 l-2,-4 M14,19 l2,-4 M23,5 V19 M23,19 l-2,-4 M23,19 l2,-4',
  ajouter_noeud: 'M3,19 H25 M14,19 m-3,0 a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0 M14,4 V12 M10,8 H18',
  abscisses: 'M4,8 V20 M24,8 V20 M4,14 H24 M4,14 l4,-3 M4,14 l4,3 M24,14 l-4,-3 M24,14 l-4,3',
  supprimer: 'M6,6 L22,22 M22,6 L6,22',
  encastrement: 'M8,4 V24 M8,14 H25 M8,6 l-5,4 M8,12 l-5,4 M8,18 l-5,4',
  appui: 'M3,8 H25 M14,8 L7,19 H21 Z M5,22 H23',
  pente_nulle: 'M3,14 H25 M11,7 V21 M17,7 V21',
  deplacement: 'M3,8 H25 M14,8 L9,16 H19 Z M14,18 V26 M14,26 l-3,-3 M14,26 l3,-3',
  rotation: 'M3,14 H25 M8,20 a9,9 0 0,0 14,-4 M22,16 l-4,1 M22,16 l1,4',
  ressort_v: 'M3,5 H25 M14,5 V8 L19,10 L9,13 L19,16 L9,19 L14,21 V24 M7,24 H21',
  ressort_r: 'M3,14 H25 M14,14 a3,3 0 1,1 -3,3 a6,6 0 1,0 6,-8',
  barre: 'M6,22 L22,6 M6,22 m-3,0 a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0 M22,6 m-3,0 a3,3 0 1,0 6,0 a3,3 0 1,0 -6,0',
  noeud_poutre: 'M3,14 H25 M14,14 m-4,0 a4,4 0 1,0 8,0 a4,4 0 1,0 -8,0 M14,4 V8 M14,20 V24',
  masse: 'M5,12 H23 V24 H5 Z M14,12 V8 M11,8 a3,3 0 1,1 6,0',
  temperature: 'M12,5 a2.5,2.5 0 0,1 5,0 V17 a5,5 0 1,1 -5,0 Z M14.5,9 V19',
  rotule: 'M3,14 H10 M18,14 H25 M14,14 m-4,0 a4,4 0 1,0 8,0 a4,4 0 1,0 -8,0',
  force: 'M3,23 H25 M14,4 V20 M14,20 l-4,-6 M14,20 l4,-6',
  uniforme: 'M3,23 H25 M5,7 H23 M5,7 V20 M5,20 l-2,-4 M5,20 l2,-4 M14,7 V20 M14,20 l-2,-4 M14,20 l2,-4 M23,7 V20 M23,20 l-2,-4 M23,20 l2,-4',
  lineaire: 'M3,23 H25 M5,16 L23,4 M5,16 V20 M14,10 V20 M14,20 l-2,-4 M14,20 l2,-4 M23,4 V20 M23,20 l-2,-4 M23,20 l2,-4',
  poids_propre: 'M3,10 H25 V15 H3 Z M14,15 V25 M14,25 l-3,-4 M14,25 l3,-4',
  // charge variable : deux travées, l'une chargée, l'autre en pointillés
  alternance: 'M2,23 H26 M2,23 v-2 M14,23 v-2 M26,23 v-2 M3,8 H13 M4,8 V19 M4,19 l-2,-3 M4,19 l2,-3 M12,8 V19 M12,19 l-2,-3 M12,19 l2,-3 M16,8 h2 M20,8 h2 M24,8 h2 M17,11 v2 M25,11 v2'
};
export function icone(nom) {
  const s = svg('svg', { viewBox: '0 0 28 28', width: 28, height: 28, 'aria-hidden': 'true' });
  svg('path', { d: TRACES[nom] || '', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.7, 'stroke-linejoin': 'round' }, s);
  return s;
}
