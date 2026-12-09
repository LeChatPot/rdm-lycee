/* =====================================================================
   Fichiers d'étude de RDM 7 – Flexion (.fle) : lecture et écriture.
   Format relevé en observant des fichiers enregistrés par RDM 7.04
   (24/11/2026), un pour chaque type de liaison et de charge.
   Le fichier est en Windows-1252, en unités SI. Module sans DOM.
   ===================================================================== */
import M from '../moteur/index.js';
import {
  etudeVide, creerNoeuds, poserLiaison, poserForce, poserRepartie, poserPoidsPropre, numero
} from './etude.js';

/** Ce texte est-il un fichier de RDM 7 – Flexion ? */
export function estFle(texte) { return /RDM - Flexion/.test(texte) && /\$debut du fichier/.test(texte); }

/** Lit un fichier .fle. Retourne { etude, avertissements } ou lève une erreur claire. */
export function lireFle(texte) {
  if (!estFle(texte)) throw new Error('Ce fichier n\'est pas une étude de RDM 7 – Flexion.');
  var blocs = {}, courant = null;
  texte.split(/\r?\n/).forEach(function (l) {
    l = l.trim();
    if (/^\$/.test(l)) { courant = l.slice(1); blocs[courant] = []; } else if (courant && l && !/^\/{3,}$/.test(l)) blocs[courant].push(l);
  });
  if (!('SI unites' in blocs)) throw new Error('Ce fichier RDM 7 n\'est pas en unités SI : ouvre-le dans RDM 7 et enregistre-le de nouveau.');
  var e = etudeVide(), avert = [];
  function bloc(nom) { if (!blocs[nom]) throw new Error('Le fichier RDM 7 est incomplet : il manque « ' + nom + ' ».'); return blocs[nom]; }
  function nombre(t) { var v = Number(t); if (t === undefined || t === '' || !isFinite(v)) throw new Error('Le fichier RDM 7 est abîmé (nombre illisible).'); return v; }
  function cle(lignes, c) { var l = lignes.find(function (q) { return q.split(/\s+/)[0] === c; }); return l === undefined ? '' : l.slice(c.length).trim(); }

  // matériau
  var m = bloc('materiau');
  e.materiau = { code: '', nom: cle(m, 'nom') || 'Matériau', E: nombre(cle(m, 'mod')), rho: nombre(cle(m, 'mas')), sigmaE: nombre(cle(m, 'lim')) };
  // nœuds (la première ligne est leur nombre)
  var xs = bloc('noeuds').slice(1).map(function (l) { return nombre(l.split(/\s+/)[1]); });
  creerNoeuds(e, xs);
  function id(t) { var n = e.noeuds[nombre(t) - 1]; if (!n) throw new Error('Le fichier RDM 7 est abîmé (nœud ' + t + ' inconnu).'); return n.id; }
  // section
  var s = blocs.sections || [];
  if (s.length && nombre(s[0]) > 1) throw new Error('Cette étude RDM 7 a plusieurs sections droites. Ce logiciel n\'en accepte qu\'une pour toute la poutre.');
  if (s.length && nombre(s[0]) === 1) e.section = lireSection(cle(s, 'nom'), cle(s, 'des'), nombre(cle(s, 'air')), nombre(cle(s, 'izz')), nombre(cle(s, 'vys')), nombre(cle(s, 'vyi')));
  // liaisons
  (blocs.liaisons || []).slice(1).forEach(function (l) {
    var t = l.split(/\s+/), k = t[0] + (/^(sup|imp|ela)$/.test(t[0]) ? t[1] : '');
    switch (k) {
      case 'enc': poserLiaison(e, id(t[1]), 'encastrement'); break;
      case 'rot': poserLiaison(e, id(t[1]), 'rotule'); break;
      case 'sup2': poserLiaison(e, id(t[2]), 'appui'); break;
      case 'sup6': poserLiaison(e, id(t[2]), 'pente_nulle'); break;
      case 'imp2': poserLiaison(e, id(t[3]), 'deplacement', nombre(t[2])); break;
      case 'imp6': poserLiaison(e, id(t[3]), 'rotation', nombre(t[2])); break;
      case 'ela2': poserLiaison(e, id(t[3]), 'ressort_v', nombre(t[2])); break;
      case 'ela6': poserLiaison(e, id(t[3]), 'ressort_r', nombre(t[2])); break;
      default: throw new Error('Cette étude RDM 7 contient une liaison que ce logiciel ne connaît pas (« ' + l + ' »).');
    }
  });
  if (blocs.gpesanteur && blocs.gpesanteur.length) e.g = nombre(blocs.gpesanteur[0]);
  // charges : RDM 7 cumule les charges posées au même endroit
  (blocs.charges || []).forEach(function (l) {
    var t = l.split(/\s+/), c;
    if (t[0] === 'nodale') {
      var Fy = nombre(t[2]), Mz = nombre(t[3]);
      c = e.charges.find(function (q) { return q.type === 'force' && q.noeud === id(t[1]); });
      if (c) { avert.push('Nœud ' + t[1] + ' : plusieurs forces dans RDM 7, additionnées en une seule.'); Fy += c.Fy; Mz += c.Mz; e.charges = e.charges.filter(function (q) { return q !== c; }); }
      if (Fy || Mz) poserForce(e, id(t[1]), Fy, Mz);
    } else if (t[0] === 'trapeze') {
      var a = id(t[1]), b = id(t[2]), p1 = nombre(t[3]), p2 = nombre(t[4]);
      c = e.charges.find(function (q) { return (q.type === 'uniforme' || q.type === 'lineaire') && q.origine === a && q.extremite === b; });
      if (c) { avert.push('Nœuds ' + t[1] + ' à ' + t[2] + ' : plusieurs charges réparties dans RDM 7, additionnées en une seule.'); p1 += c.p1; p2 += c.p2; e.charges = e.charges.filter(function (q) { return q !== c; }); }
      if (p1 || p2) poserRepartie(e, p1 === p2 ? 'uniforme' : 'lineaire', a, b, p1, p2);
    } else if (t[0] === 'pesanteur') poserPoidsPropre(e);
    else throw new Error('Cette étude RDM 7 contient une charge que ce logiciel ne connaît pas (« ' + l + ' »).');
  });
  var nom = (bloc('nom du fichier')[0] || '').split(/[\\/]/).pop().replace(/\.fle$/i, '');
  e.titre = /^\$/.test(nom) ? '' : nom;
  return { etude: e, avertissements: avert };
}

/** Profilé ou rectangle reconnu ; sinon section quelconque avec les valeurs exactes du fichier. */
function lireSection(nom, des, A, Iz, vsup, vinf) {
  var p = nom + ' ' + des, r;
  if (M.PROFILES[p]) return { type: 'profil', nom: p };
  r = /^LY = ([\d.]+)\s+LZ = ([\d.]+)/.exec(des);
  if (nom === 'Rectangle plein' && r) return { type: 'rect', h: +r[1], b: +r[2] };
  var q = function (v) { return +v.toPrecision(7); };
  return { type: 'quelconque', A: q(A * 1e4), Iz: q(Iz * 1e8), vsup: q(vsup * 1e3), vinf: q(vinf * 1e3) };
}

/** Nombre à la manière de RDM 7 : signe ou espace, d décimales, exposant sur 3 chiffres. */
function exp(v, d) {
  var t = v.toExponential(d).split('e'), n = Math.abs(+t[1]);
  return (v < 0 ? '' : ' ') + t[0] + 'E' + (+t[1] < 0 ? '-' : '+') + ('00' + n).slice(-3);
}
/** Écrit l'étude au format .fle (texte, fins de ligne Windows). */
export function ecrireFle(e, nomFichier, date) {
  if (e.noeuds.length > 15) throw new Error('RDM 7 accepte 15 nœuds au plus : cette étude en a ' + e.noeuds.length + '.');
  if (!e.section) throw new Error('Choisis la section droite avant d\'enregistrer pour RDM 7.');
  if (e.troncons && Object.keys(e.troncons).length) throw new Error('Cette étude a plusieurs sections droites : l\'enregistrement pour RDM 7 ne sait pas encore les écrire.');
  if (e.orientation || e.charges.some(function (c) { return c.Fz || c.dir; })) throw new Error('RDM 7 – Flexion ne calcule que la flexion plane : cette étude est en flexion déviée (section inclinée ou charge hors du plan vertical).');
  if (e.alternance) throw new Error('La charge variable travée par travée n’existe pas dans RDM 7 – Flexion : retire-la (palette Charges) ou pose-la en charge répartie avant d’enregistrer pour RDM 7.');
  var s = M.section(e.section), L = [], n = function (id) { return numero(e, id); };
  var nom = 'Section quelconque', des = '';
  if (e.section.type === 'profil') { nom = e.section.nom.split(' ')[0]; des = e.section.nom.split(' ')[1]; }
  if (e.section.type === 'rect') { nom = 'Rectangle plein'; des = 'LY = ' + e.section.h.toFixed(1) + '  LZ = ' + e.section.b.toFixed(1) + ' (mm)'; }
  L.push('', '   RDM - Flexion', '   Calcul des Structures par la Méthode des Éléments Finis', '', '   Version  - 7.04 - 5 mars 2020', '', '   Utilisateur : RDM Lycée', '');
  L.push('$debut du fichier', '$version', '7.04', '$SI unites', '$nom du fichier', nomFichier.toLowerCase(), '$date', date);
  L.push('$materiau', 'nom ' + e.materiau.nom, 'mod' + exp(e.materiau.E, 5), 'mas' + exp(e.materiau.rho, 5), 'lim' + exp(e.materiau.sigmaE, 5), '///');
  L.push('$noeuds', String(e.noeuds.length));
  e.noeuds.forEach(function (q, i) { L.push((i + 1) + ' ' + exp(q.x, 11)); });
  L.push('$sections', '1', 'noe 1 ' + e.noeuds.length, 'nom ' + nom, 'des ' + des, 'air ' + exp(s.A, 11), 'izz ' + exp(s.Iz, 11), 'vys ' + exp(s.vsup, 11), 'vyi ' + exp(s.vinf, 11), '///');
  var ordre = e.liaisons.slice().sort(function (a, b) { return n(a.noeud) - n(b.noeud); });
  L.push('$liaisons', String(ordre.length));
  ordre.forEach(function (l) {
    var k = n(l.noeud);
    L.push({
      encastrement: 'enc  ' + k, rotule: 'rot ' + k, appui: 'sup 2 ' + k, pente_nulle: 'sup 6 ' + k,
      deplacement: 'imp 2 ' + exp(l.valeur || 0, 11) + ' ' + k, rotation: 'imp 6 ' + exp(l.valeur || 0, 11) + ' ' + k,
      ressort_v: 'ela 2 ' + exp(l.valeur || 0, 11) + ' ' + k, ressort_r: 'ela 6 ' + exp(l.valeur || 0, 11) + ' ' + k
    }[l.type]);
  });
  // poids propre d'une combinaison (× 1,35 à l'ELU) : RDM 7 n'a qu'une pesanteur, multipliée d'autant
  var pp = e.charges.find(function (c) { return c.type === 'poids_propre'; });
  L.push('$gpesanteur', (e.g * (pp && pp.coef !== undefined ? pp.coef : 1)).toFixed(3), '$charges');
  e.charges.forEach(function (c) {
    if (c.type === 'force') L.push('nodale ' + n(c.noeud) + ' ' + exp(c.Fy, 11) + ' ' + exp(c.Mz, 11));
    else if (c.type === 'poids_propre') L.push('pesanteur');
    else L.push('trapeze ' + n(c.origine) + ' ' + n(c.extremite) + ' ' + exp(c.p1, 11) + ' ' + exp(c.p2, 11));
  });
  L.push('////', '$fin du fichier', '');
  return L.join('\r\n');
}
/** Octets Windows-1252 du texte (les caractères hors Latin-1 deviennent « ? »). */
export function octetsFle(texte) {
  return Uint8Array.from(Array.from(texte), function (c) { var k = c.codePointAt(0); return k < 256 ? k : 63; });
}
