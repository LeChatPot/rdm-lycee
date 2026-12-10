/* =====================================================================
   Pont thermique – liaisons types. L'élève choisit une liaison et règle les
   couches (de l'intérieur vers l'extérieur) ; les blocs de la coupe sont
   fabriqués ici. Un bras de plus de 1 m de part et d'autre de la liaison
   (Règles Th-Bat 2020, figure 142). Sans DOM. Unités SI.
   ===================================================================== */
import { CONDUCTIVITES } from '../thermique/materiaux.js';
import { TYPES_PAROI } from '../thermique/paroi.js';

const BRAS = 1.06, AIR = 0.2;
/** parois : éléments à régler, dans l'ordre d'affichage. */
export const LIAISONS_PONT = {
  plancher: { nom: 'Plancher intermédiaire et mur', parois: { mur: 'Mur', dalle: 'Plancher' } },
  bas: { nom: 'Plancher bas sur l\'extérieur et mur', parois: { mur: 'Mur', dalle: 'Plancher bas (de haut en bas)' } },
  toiture: { nom: 'Toiture-terrasse et mur', parois: { mur: 'Mur', dalle: 'Toiture (de bas en haut)' } },
  angle: { nom: 'Angle sortant de deux murs', parois: { mur: 'Mur' } },
  rentrant: { nom: 'Angle rentrant de deux murs', parois: { mur: 'Mur' } },
  refend: { nom: 'Mur de refend et façade', parois: { mur: 'Façade', dalle: 'Refend' } },
  fenetre: { nom: 'Fenêtre dans un mur (tableau)', parois: { mur: 'Mur', dormant: 'Dormant de la fenêtre' } }
};
/** Parois réglables d'une liaison, rupteur compris quand il y en a un. */
export function paroisLiaison(l) { return Object.assign({}, LIAISONS_PONT[l.type].parois, l.rupteur ? { rupteur: 'Rupteur de pont thermique' } : {}); }
/** Le rupteur ne se pose que dans un plancher intermédiaire ; il coupe la dalle sur 0,5 m au plus. */
export const RUPTEUR_MAX = 0.5;
/** Rupteur idéal proposé : l'isolant du mur, prolongé dans la dalle (même matériau, même épaisseur).
    Un rupteur réel contient des armatures : son λ équivalent est donné par son Avis technique. */
export function rupteurNeuf(mur) {
  var iso = mur.filter(estIsolant);
  if (!iso.length) throw new Error('Le mur n\'a pas d\'isolant : un rupteur prolonge l\'isolant du mur dans la dalle.');
  var e = Math.min(RUPTEUR_MAX, iso.reduce(function (t, c) { return t + c.e; }, 0));
  return [{ nom: iso[0].nom, e: +e.toFixed(9), lambda: iso[0].lambda }];
}
/** Couche isolante au sens des Règles Th-Bat (λ ≤ 0,065 W/(m·K)). */
export function estIsolant(c) { return c.lambda <= 0.065; }
export function coucheBiblio(nom, e) {
  var m = CONDUCTIVITES.find(function (q) { return q.nom.indexOf(nom) === 0; });
  return { nom: m.nom.replace(/ \(.*\)$/, ''), e: e, lambda: m.lambda };
}
export function mursTypes() {
  var p = coucheBiblio('Plaque de plâtre', 0.013), l = coucheBiblio('Laine de roche', 0.14), b = coucheBiblio('Béton plein', 0.2), m = coucheBiblio('Mortier, enduit ciment', 0.015), t = coucheBiblio('Terre cuite', 0.2), o = coucheBiblio('OSB', 0.012);
  return [
    { nom: 'Béton, isolation intérieure', couches: [p, l, b] }, { nom: 'Béton, isolation extérieure', couches: [b, l, m] },
    { nom: 'Terre cuite, isolation intérieure', couches: [p, l, t] }, { nom: 'Ossature bois (entre les montants)', couches: [p, l, o] }, { nom: 'Béton non isolé', couches: [b] }
  ].map(function (q) { return { nom: q.nom, couches: q.couches.map(function (c) { return Object.assign({}, c); }) }; });
}
/** Liaison neuve, avec des parois d'exemple. */
export function liaisonNeuve(type) {
  if (!LIAISONS_PONT[type]) throw new Error('Choisis une liaison.');
  var l = { type: type, mur: mursTypes()[0].couches }, b = coucheBiblio('Béton plein', 0.2);
  if (type === 'plancher' || type === 'refend') l.dalle = [b];
  if (type === 'bas' || type === 'toiture') l.dalle = [b, coucheBiblio('Polyuréthane', 0.12)];
  if (type === 'fenetre') { l.dormant = [{ nom: 'Dormant en bois', e: 0.07, lambda: 0.13 }]; l.retrait = 0.2; }
  return l;
}
/** Vérifie une couche saisie. */
export function coucheValide(c) {
  var v = { nom: String(c.nom || '').trim(), e: +c.e, lambda: +c.lambda };
  if (!v.nom) throw new Error('Il manque une valeur : nom de la couche.');
  if (!(v.e > 0)) throw new Error('Épaisseur : la valeur doit être plus grande que 0.');
  if (!(v.lambda > 0)) throw new Error('Conductivité λ : la valeur doit être plus grande que 0.');
  return v;
}
/** Couche porteuse : la plus épaisse des couches non isolantes. */
export function indicePorteuse(couches) {
  var k = -1;
  couches.forEach(function (c, i) { if (!estIsolant(c) && (k < 0 || c.e > couches[k].e)) k = i; });
  return k < 0 ? 0 : k;
}
/** Met les couches isolantes du mur côté 'int' ou 'ext' de la couche porteuse. */
export function placerIsolant(couches, cote) {
  var iso = couches.filter(estIsolant), reste = couches.filter(function (c) { return !estIsolant(c); });
  if (!iso.length || !reste.length) return couches.slice();
  var k = indicePorteuse(reste) + (cote === 'ext' ? 1 : 0);
  return reste.slice(0, k).concat(iso, reste.slice(k));
}
/** Où est l'isolant : 'int', 'ext', 'mixte' ou 'aucun'. */
export function positionIsolant(couches) {
  var p = indicePorteuse(couches), a = false, b = false;
  couches.forEach(function (c, i) { if (estIsolant(c)) { if (i < p) a = true; else b = true; } });
  return a && b ? 'mixte' : (a ? 'int' : (b ? 'ext' : 'aucun'));
}
/** Couches d'un mur de la page Thermique : membranes retirées, lame d'air en λ équivalent. */
export function depuisThermique(couches) {
  var avert = [], r = [];
  couches.forEach(function (c) {
    if (c.membrane) return;
    if (c.montant) avert.push('les montants de « ' + c.nom + ' » ne sont pas repris');
    r.push(coucheValide({ nom: c.nom, e: c.e, lambda: c.R > 0 ? c.e / c.R : c.lambda }));
  });
  if (!r.length) throw new Error('Cette paroi n\'a pas de couche à reprendre.');
  return { couches: r, avertissements: avert };
}
function epaisseur(couches) { return couches.reduce(function (s, c) { return s + c.e; }, 0); }

/** Blocs et zones d'air de la coupe. amb = { Ti, Te }. L'extérieur est à gauche. */
export function blocsLiaison(l, amb) {
  var liaison = l;
  var mur = l.mur, E = epaisseur(mur), blocs = [], kp = indicePorteuse(mur), xs = [], x = E;
  mur.forEach(function (c, i) { x -= c.e; xs[i] = Math.max(0, +x.toFixed(9)); }); // abscisse du bord extérieur de chaque couche
  function bloc(c, x, y, l, h, role) { blocs.push({ nom: c.nom, lambda: c.lambda, x: x, y: y, l: l, h: h, role: role, couche: liaison[role].indexOf(c) }); }
  function air(type, x, y, l, h, Rs) { blocs.push({ nom: type === 'int' ? 'Air intérieur' : 'Air extérieur', air: type, T: type === 'int' ? amb.Ti : amb.Te, Rs: Rs === undefined ? (type === 'int' ? TYPES_PAROI.mur.Rsi : TYPES_PAROI.mur.Rse) : Rs, x: x, y: y, l: l, h: h }); }
  function murPlein(y, h) { mur.forEach(function (c, i) { bloc(c, xs[i], y, c.e, h, 'mur'); }); }
  var X = E + BRAS, S = l.dalle ? epaisseur(l.dalle) : 0;
  if (l.type === 'plancher' || l.type === 'refend') {
    var H = 2 + S, y = 1 + S, q = indicePorteuse(l.dalle);
    murPlein(0, H);
    // la couche porteuse traverse l'isolant intérieur et s'appuie sur la couche porteuse du mur
    l.dalle.forEach(function (c, i) { y -= c.e; if (i === q) bloc(c, xs[kp], y, X - xs[kp], c.e, 'dalle'); else bloc(c, E, y, X - E, c.e, 'dalle'); });
    // rupteur : coupe la couche porteuse de la dalle contre la face intérieure du mur porteur
    if (l.rupteur && l.type === 'plancher') {
      var yq = 1 + S - epaisseur(l.dalle.slice(0, q + 1)), xr = xs[kp] + mur[kp].e;
      bloc(l.rupteur[0], xr, yq, Math.min(l.rupteur[0].e, RUPTEUR_MAX), l.dalle[q].e, 'rupteur');
    }
    air('ext', -AIR, 0, AIR, H); air('int', E, 0, X - E, 1); air('int', E, 1 + S, X - E, 1);
  } else if (l.type === 'bas' || l.type === 'toiture') {
    // construit en plancher bas (l'extérieur dessous), puis retourné pour une toiture
    var yb = S, qb = indicePorteuse(l.dalle), bande = 0.01, Rs = TYPES_PAROI[l.type === 'bas' ? 'plancher' : 'plafond'].Rsi;
    murPlein(0, S + 1);
    l.dalle.forEach(function (c, i) { yb -= c.e; var y0 = Math.max(0, +yb.toFixed(9)); if (i < qb) bloc(c, E, y0, X - E, c.e, 'dalle'); else bloc(c, xs[kp], y0, X - xs[kp], c.e, 'dalle'); });
    air('ext', -AIR, -AIR, AIR, S + 1 + AIR); air('ext', 0, -AIR, X, AIR); air('int', E, S, X - E, 1); air('int', E, S, X - E, bande, Rs);
    if (l.type === 'toiture') blocs.forEach(function (b) { b.y = +(S + 1 - b.y - b.h).toFixed(9); });
  } else if (l.type === 'angle') {
    mur.slice().reverse().forEach(function (c, i, t) { var d = epaisseur(t.slice(0, i)); bloc(c, d, d, X - d, X - d, 'mur'); });
    air('int', E, E, BRAS, BRAS); air('ext', -AIR, -AIR, AIR, X + AIR); air('ext', 0, -AIR, X, AIR);
  } else if (l.type === 'rentrant') {
    mur.forEach(function (c, i, t) { var d = epaisseur(t.slice(0, i)); bloc(c, d, d, X - d, X - d, 'mur'); });
    air('ext', E, E, BRAS, BRAS); air('int', -AIR, -AIR, AIR, X + AIR); air('int', 0, -AIR, X, AIR);
  } else {
    var f = l.dormant[0], r = Math.max(0, Math.min(l.retrait || 0, Math.max(0, E - f.e)));
    murPlein(0, BRAS); bloc(f, r, BRAS, f.e, BRAS, 'dormant');
    air('ext', -AIR, 0, AIR, 2 * BRAS); air('int', E, 0, AIR, 2 * BRAS);
    if (r > 0) air('ext', 0, BRAS, r, BRAS);
    if (E - r - f.e > 1e-9) air('int', r + f.e, BRAS, E - r - f.e, BRAS);
  }
  return blocs;
}
/** Nom de la paroi courante coupée par un bord de la coupe. */
export function nomBord(l, bord) {
  if (l.type === 'fenetre') return bord === 'haut' ? 'Fenêtre' : 'Mur';
  if (l.type === 'bas') return bord === 'droite' ? 'Plancher bas' : 'Mur';
  if (l.type === 'toiture') return bord === 'droite' ? 'Toiture' : 'Mur';
  if (l.type === 'angle' || l.type === 'rentrant') return bord === 'droite' ? 'Mur 1' : 'Mur 2';
  return (l.type === 'refend' ? 'Façade' : 'Mur') + (bord === 'haut' ? (l.type === 'refend' ? ', après le refend' : ' au-dessus') : (l.type === 'refend' ? ', avant le refend' : ' au-dessous'));
}
/** Partie de la coupe montrée à l'écran, autour de la liaison : [x0, x1, y0, y1]. */
export function cadreLiaison(l) {
  var E = epaisseur(l.mur), S = l.dalle ? epaisseur(l.dalle) : 0, a = 0.14, d = 0.5;
  if (l.type === 'plancher' || l.type === 'refend') return [-a, E + d, 1 - d, 1 + S + d];
  if (l.type === 'bas') return [-a, E + d, -a, S + d];
  if (l.type === 'toiture') return [-a, E + d, 1 - d, S + 1 + a];
  if (l.type === 'fenetre') return [-a, E + a, BRAS - d, BRAS + d];
  return [-a, E + d, -a, E + d];
}
/** Relit et vérifie une liaison (fichier). */
export function lireLiaison(o) {
  var l = liaisonNeuve(o.type);
  Object.keys(LIAISONS_PONT[o.type].parois).forEach(function (k) { if (!o[k] || !o[k].length) throw new Error('une paroi est vide'); l[k] = o[k].map(coucheValide); });
  if (o.type === 'fenetre') l.retrait = o.retrait >= 0 ? +o.retrait : 0;
  if (o.type === 'plancher' && o.rupteur && o.rupteur.length) { l.rupteur = [coucheValide(o.rupteur[0])]; if (l.rupteur[0].e > RUPTEUR_MAX) throw new Error('rupteur trop épais'); }
  return l;
}
