/* =====================================================================
   Nombres et unités : lecture des saisies (virgule ou point), affichage
   en français, conversions. Module sans accès au DOM.
   Toutes les grandeurs de l'étude sont conservées en unités SI.
   ===================================================================== */

/** Lit un nombre saisi (virgule ou point, espaces, signe « − »).
 *  Retourne null si le champ est vide, NaN si ce n'est pas un nombre. */
export function lireNombre(saisie) {
  if (typeof saisie === 'number') return saisie;
  var t = String(saisie === undefined || saisie === null ? '' : saisie)
    .replace(/[\s  ]/g, '').replace(/[−–]/g, '-').replace(/,/g, '.');
  if (t === '') return null;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t)) return NaN;
  return Number(t);
}

/** Lit un nombre obligatoire ; lève une erreur claire en français sinon.
 *  regles : { positif, nonNul, entier, min, max } */
export function nombreObligatoire(saisie, libelle, regles) {
  regles = regles || {};
  var v = lireNombre(saisie);
  if (v === null) throw new Error('Il manque une valeur : ' + libelle + '.');
  if (!isFinite(v)) throw new Error('« ' + String(saisie).trim() + ' » n\'est pas un nombre (' + libelle + ').');
  if (regles.positif && !(v > 0)) throw new Error(libelle + ' : la valeur doit être plus grande que 0.');
  if (regles.nonNul && v === 0) throw new Error(libelle + ' : la valeur ne peut pas être nulle.');
  if (regles.entier && Math.round(v) !== v) throw new Error(libelle + ' : écris un nombre entier.');
  if (regles.min !== undefined && v < regles.min) throw new Error(libelle + ' : la valeur minimale est ' + fr(regles.min) + '.');
  if (regles.max !== undefined && v > regles.max) throw new Error(libelle + ' : la valeur maximale est ' + fr(regles.max) + '.');
  return v;
}

/** Nombre en français, avec d décimales (ou au plus 6 chiffres après la virgule, sans zéros inutiles). */
export function fr(v, d) {
  if (v === undefined || v === null || !isFinite(v)) return '—';
  var t;
  if (d === undefined) {
    t = String(+v.toPrecision(9));
    if (/e/.test(t)) t = (+v).toFixed(9).replace(/\.?0+$/, '');
  } else {
    if (Math.abs(v) < 0.5 * Math.pow(10, -d)) v = 0;
    t = v.toFixed(d);
  }
  var p = t.replace('-', '').split('.');
  var ent = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return (v < 0 ? '−' : '') + ent + (p[1] ? ',' + p[1] : '');
}

/** Au plus n chiffres significatifs, sans zéros inutiles (39,12 et non 39,120). */
export function frCourt(v, n) {
  if (v === undefined || v === null || !isFinite(v)) return '—';
  return fr(+v.toPrecision(n || 5));
}

/** Pour remplir un champ : virgule, sans espace de milliers. */
export function pourChamp(v) {
  if (v === undefined || v === null || !isFinite(v)) return '';
  return String(+(+v).toPrecision(10)).replace('.', ',');
}

/** Unités proposées : k = valeur SI d'une unité. */
export const UNITES = {
  longueur: { m: { nom: 'm', k: 1, d: 3 }, cm: { nom: 'cm', k: 0.01, d: 1 }, mm: { nom: 'mm', k: 0.001, d: 0 } },
  force: { N: { nom: 'N', k: 1, d: 2 }, daN: { nom: 'daN', k: 10, d: 2 }, kN: { nom: 'kN', k: 1000, d: 3 } },
  pente: { deg: { nom: '°', k: Math.PI / 180, d: 4 }, rad: { nom: 'rad', k: 1, d: 6 } }
};
export const UNITES_DEFAUT = { longueur: 'm', force: 'N', pente: 'deg' };

/** Afficheurs selon les unités choisies (flèches toujours en mm, contraintes en MPa). */
export function afficheurs(choix) {
  var c = Object.assign({}, UNITES_DEFAUT, choix || {});
  var L = UNITES.longueur[c.longueur] || UNITES.longueur.m;
  var F = UNITES.force[c.force] || UNITES.force.N;
  var P = UNITES.pente[c.pente] || UNITES.pente.deg;
  function g(k, d, nom) {
    return {
      nom: nom, k: k,
      val: function (v) { return fr(v / k, d); },
      txt: function (v) { return fr(v / k, d) + '\u00a0' + nom; },
      // valeur saisie par l'élève : sans zéros inutiles
      donnee: function (v) { return fr(v / k) + '\u00a0' + nom; }
    };
  }
  return {
    x: { nom: L.nom, k: L.k, val: function (v) { return frX(v / L.k, L.d); }, txt: function (v) { return frX(v / L.k, L.d) + ' ' + L.nom; } },
    force: g(F.k, F.d, F.nom),
    moment: g(F.k, F.d, F.nom + '·m'),
    repartie: g(F.k, F.d, F.nom + '/m'),
    fleche: g(1e-3, 3, 'mm'),
    pente: g(P.k, P.d, P.nom),
    contrainte: g(1e6, 2, 'MPa')
  };
}
/** Abscisse : 2 décimales au moins (3 si nécessaire) en mètres. */
export function frX(v, d) {
  if (d === 3 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6) return fr(v, 2);
  return fr(v, d);
}
