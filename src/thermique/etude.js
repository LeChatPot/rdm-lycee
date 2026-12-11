/* =====================================================================
   Thermique – étude : ambiances et une ou deux parois (A, B).
   Chaque opération modifie l'étude reçue ou lève une erreur en français.
   Module sans accès au DOM. Unités SI.
   ===================================================================== */
import { TYPES_PAROI } from './paroi.js';
import { fr } from '../modele/nombres.js';

export const FORMAT_THERMIQUE = 'rdm-lycee-thermique';
/** Description textuelle de l'étude (lecture facilitée, voix) : une phrase par ligne. */
export function decrireEtudeThermique(et) {
  var type = TYPES_PAROI[et.type] ? TYPES_PAROI[et.type].nom : 'Paroi', l = [type + '. Air intérieur ' + fr(et.Ti) + ' °C et ' + fr(et.HRi * 100) + ' % d\'humidité ; air extérieur ' + fr(et.Te) + ' °C et ' + fr(et.HRe * 100) + ' %.'];
  et.parois.slice(0, et.comparer ? 2 : 1).forEach(function (p, k) {
    var debut = (et.comparer ? 'Paroi ' + 'AB'[k] : 'Couches') + ', de l\'intérieur vers l\'extérieur : ';
    if (!p.couches.length) { l.push(debut + 'aucune couche.'); return; }
    l.push(debut + p.couches.map(function (c, i) {
      return (i + 1) + '. ' + c.nom + (c.membrane ? ', membrane, Sd ' + fr(c.sd) + ' m' : ', ' + fr(c.e * 1000) + ' mm, ' + (c.R !== undefined ? 'R ' + fr(c.R) + ' m²·K/W' : 'λ ' + fr(c.lambda) + ' W/(m·K)') + (c.montant ? ', avec montants' : ''));
    }).join(' ; ') + '.');
  });
  return l;
}
export function etudeThermiqueVide() {
  return {
    format: FORMAT_THERMIQUE, version: 1, titre: '', type: 'mur', Ti: 19, Te: 0, HRi: 0.5, HRe: 0.8,
    Rsi: TYPES_PAROI.mur.Rsi, Rse: TYPES_PAROI.mur.Rse,
    parois: [{ couches: [] }, { couches: [] }], comparer: false, compteur: 0
  };
}
/** Champs facultatifs : inertie (ρ, Cp) et impact carbone. */
function facultatifs(c, v) {
  [['rho', 'Masse volumique ρ'], ['cp', 'Capacité Cp']].forEach(function (q) {
    if (c[q[0]] === undefined || c[q[0]] === null) return;
    if (!(c[q[0]] > 0)) throw new Error(q[1] + ' : la valeur doit être plus grande que 0.');
    if (!c.membrane && c.R === undefined) v[q[0]] = c[q[0]];
  });
  if (c.carbone !== undefined && c.carbone !== null) {
    if (typeof c.carbone !== 'number' || !isFinite(c.carbone)) throw new Error('Impact carbone : écris un nombre.');
    v.carbone = c.carbone;
  }
  return v;
}
/** Contrôle une couche saisie et n'en garde que les champs connus. */
function verifier(c) {
  var nom = String(c.nom || '').trim(), v = { nom: nom };
  if (!nom) throw new Error('Il manque une valeur : nom de la couche.');
  if (c.membrane) {
    if (!(c.sd > 0)) throw new Error('Sd : la valeur doit être plus grande que 0.');
    v.membrane = true; v.e = 0.0002; v.lambda = 1; v.sd = c.sd;
    return facultatifs(c, v);
  }
  if (!(c.e > 0)) throw new Error('Épaisseur : la valeur doit être plus grande que 0.');
  if (c.R !== undefined) { // couche donnée par sa résistance (lame d'air)
    if (!(c.R > 0)) throw new Error('Résistance R : la valeur doit être plus grande que 0.');
    v.e = c.e; v.R = c.R; v.lambda = c.e / c.R;
    if (c.mu !== undefined && c.mu !== null) { if (!(c.mu > 0)) throw new Error('μ : la valeur doit être plus grande que 0.'); v.mu = c.mu; }
    return facultatifs(c, v);
  }
  if (!(c.lambda > 0)) throw new Error('Conductivité λ : la valeur doit être plus grande que 0.');
  v.e = c.e; v.lambda = c.lambda;
  if (c.mu !== undefined && c.mu !== null) { if (!(c.mu > 0)) throw new Error('μ : la valeur doit être plus grande que 0.'); v.mu = c.mu; }
  if (c.montant) {
    var m = c.montant;
    if (!(m.lambda > 0)) throw new Error('λ des montants : la valeur doit être plus grande que 0.');
    if (!(m.largeur > 0) || !(m.entraxe > m.largeur)) throw new Error('Montants : l\'entraxe doit être plus grand que la largeur.');
    v.montant = { lambda: m.lambda, largeur: m.largeur, entraxe: m.entraxe };
  }
  return facultatifs(c, v);
}
export function ajouterCouche(et, k, couche) {
  var c = verifier(couche);
  if (c.montant && et.parois[k].couches.filter(function (q) { return q.montant; }).length >= 4) throw new Error('Quatre couches avec montants au plus.');
  et.compteur += 1;
  c.id = 'c' + et.compteur;
  et.parois[k].couches.push(c);
  return c;
}
function rang(et, k, id) {
  var i = et.parois[k].couches.findIndex(function (c) { return c.id === id; });
  if (i < 0) throw new Error('Couche introuvable.');
  return i;
}
export function modifierCouche(et, k, id, couche) {
  var c = verifier(couche);
  c.id = id;
  et.parois[k].couches[rang(et, k, id)] = c;
}
export function supprimerCouche(et, k, id) { et.parois[k].couches.splice(rang(et, k, id), 1); }
/** sens = −1 (vers l'intérieur) ou +1 (vers l'extérieur). */
export function deplacerCouche(et, k, id, sens) {
  var l = et.parois[k].couches, i = rang(et, k, id), j = i + sens;
  if (j < 0 || j >= l.length) throw new Error('Cette couche est déjà au bord de la paroi.');
  var c = l[i]; l[i] = l[j]; l[j] = c;
}
export function definirAmbiances(et, type, Ti, Te, Rsi, Rse, HRi, HRe) {
  [HRi, HRe].forEach(function (h) { if (!(h > 0 && h <= 1)) throw new Error('Humidité relative : écris une valeur entre 1 et 100 %.'); });
  if (!isFinite(Ti) || !isFinite(Te)) throw new Error('Il manque une température.');
  if (Rsi < 0 || Rse < 0) throw new Error('Rsi et Rse ne peuvent pas être négatives.');
  Object.assign(et, { type: type, Ti: Ti, Te: Te, Rsi: Rsi, Rse: Rse, HRi: HRi, HRe: HRe });
}
/** Active ou non la comparaison ; la paroi B vide reçoit une copie de A. */
export function comparer(et, actif) {
  et.comparer = actif;
  if (actif && !et.parois[1].couches.length) {
    et.parois[1].couches = et.parois[0].couches.map(function (c) {
      et.compteur += 1;
      return Object.assign(JSON.parse(JSON.stringify(c)), { id: 'c' + et.compteur });
    });
  }
}
export function pourCalcul(et, k) { return { couches: et.parois[k].couches, Rsi: et.Rsi, Rse: et.Rse, Ti: et.Ti, Te: et.Te, HRi: et.HRi, HRe: et.HRe }; }

/** Relit un fichier d'étude thermique. */
export function lireEtudeThermique(texte) {
  var o;
  try { o = JSON.parse(texte); } catch (err) { throw new Error('Ce fichier n\'est pas une étude lisible.'); }
  if (!o || o.format !== FORMAT_THERMIQUE) throw new Error('Ce fichier n\'est pas une étude Thermique de RDM Lycée.');
  try {
    var e = etudeThermiqueVide();
    e.titre = String(o.titre || '');
    definirAmbiances(e, TYPES_PAROI[o.type] ? o.type : 'perso', +o.Ti, +o.Te, +o.Rsi, +o.Rse, o.HRi === undefined ? 0.5 : +o.HRi, o.HRe === undefined ? 0.8 : +o.HRe);
    if (!isFinite(e.Rsi) || !isFinite(e.Rse)) throw new Error('résistances superficielles');
    o.parois.slice(0, 2).forEach(function (p, k) { p.couches.forEach(function (c) { ajouterCouche(e, k, c); }); });
    e.comparer = !!o.comparer;
    return e;
  } catch (err) { throw new Error('Le fichier est abîmé : ' + err.message); }
}
