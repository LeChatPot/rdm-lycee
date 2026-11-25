/* =====================================================================
   Ossatures planes – fichiers .por de RDM 7 – Ossatures : lecture et
   écriture. Format relevé le 25/11/2026 sur des fichiers enregistrés par
   RDM 7.04 (manuel d'utilisation, § 7.3, pour le vocabulaire).
   Fichier Windows-1252, unités SI. Module sans DOM.
   ===================================================================== */
import { PROFILES, section } from '../moteur/sections.js';
import { ossatureVide, numNoeud, numPoutre, noeudOss, poutreOss, longueurPoutre, poserLiaisonOss, poserCombinaison, ajouterCas, poserMasse } from './etude.js';

/** Ce texte est-il un fichier de RDM 7 – Ossatures ? */
export function estPor(t) { return /RDM - Ossatures/.test(t) && /\$debut du fichier/.test(t); }

/* ---------------- sections paramétrées : [forme RDM 7, dimensions dans l'ordre] ---------------- */
const FORMES_RDM = { rond: [1, ['D']], rond_creux: [2, ['D', 't']], carre: [3, ['c']], carre_creux: [4, ['c', 't']], rect: [5, ['h', 'b']], rect_creux: [7, ['h', 'b', 't']], I: [8, ['h', 'b', 'tw', 'tf']], I_inegales: [9, ['h', 'bs', 'bi', 'tw', 'tfs', 'tfi']] };
const NOMS_FORMES = { rond: 'Rond plein', rond_creux: 'Rond creux', carre: 'Carré plein', carre_creux: 'Carré creux', rect: 'Rectangle plein', rect_creux: 'Rectangle creux', I: 'I', I_inegales: 'I' };

function nombre(v, d) {
  var t = v.toExponential(d === undefined ? 11 : d).split('e'), n = Math.abs(+t[1]);
  return (v < 0 ? '' : ' ') + t[0] + 'E' + (+t[1] < 0 ? '-' : '+') + ('00' + n).slice(-3);
}
function vecteur() { return Array.prototype.map.call(arguments, function (v) { return nombre(v || 0); }).join(' '); }
/** Groupes RDM 7 : un type de trait (1 à 4) et une couleur (1 à 8). */
function codeGroupe(i) { if (i >= 32) throw new Error('RDM 7 accepte 32 groupes de sections ou de matériaux au plus.'); return 10 * (1 + Math.floor(i / 8)) + 1 + i % 8; }
function moitieLargeur(d) { // moment quadratique d'axe Y (sans effet en ossature plane)
  var p;
  if (d.type === 'rect') return d.h * Math.pow(d.b, 3) / 12;
  if (d.type === 'profil') { p = PROFILES[d.nom]; return (2 * p[3] * Math.pow(p[1], 3) + (p[0] - 2 * p[3]) * Math.pow(p[2], 3)) / 12; }
  return null;
}
/** Écrit l'étude au format .por. Retourne { texte, avertissements }. */
export function ecrirePor(e, nomFichier, date, heure) {
  if (!e.poutres.length) throw new Error('Relie les nœuds par des poutres avant d\'enregistrer pour RDM 7.');
  if (e.poutres.some(function (p) { return !p.section; })) throw new Error('Choisis la section des poutres avant d\'enregistrer pour RDM 7.');
  var L = [], av = [], kn = function (id) { return numNoeud(e, id); }, kp = function (id) { return numPoutre(e, id); };
  L.push('', '   RDM - Ossatures', '   Calcul des Structures par la Méthode des Éléments Finis', '', '   Version  - 7.04 - 5 mars 2020', '', '   Utilisateur : RDM Lycée', '');
  L.push('$debut du fichier', '$version', '7.04', '$SI unites', '$nom du fichier', nomFichier.toLowerCase(), '$date', date, '$heure', heure || '00/00/00', '$ossature', 'plane');
  L.push('$noeuds ( ' + e.noeuds.length + ' )');
  e.noeuds.forEach(function (n, i) { L.push('   ' + (i + 1) + ' ' + vecteur(n.x, n.y, 0)); });
  L.push('   0');
  function grouper(champ) { var l = []; e.poutres.forEach(function (p) { var t = JSON.stringify(p[champ]); if (l.indexOf(t) < 0) l.push(t); }); return l; }
  var gs = grouper('section'), gm = grouper('materiau');
  L.push('$poutres ( ' + e.poutres.length + ' )');
  e.poutres.forEach(function (p, i) {
    L.push('   ' + (i + 1) + ' ' + (p.rotA ? 'RO' : 'RI') + (p.rotB ? 'RO' : 'RI') + '     ' + kn(p.a) + '    ' + kn(p.b) + ' ' + vecteur(0, 0, 1) + ' ' + codeGroupe(gs.indexOf(JSON.stringify(p.section))) + ' ' + codeGroupe(gm.indexOf(JSON.stringify(p.materiau))));
  });
  L.push('   0');
  var inclines = e.liaisons.filter(function (l) { return l.type === 'appui_incline'; });
  if (inclines.length) {
    L.push('$repere');
    inclines.forEach(function (l) { var c = Math.cos(l.valeur), s = Math.sin(l.valeur); L.push('  ' + kn(l.noeud) + '  ' + [c, s, 0, -s, c, 0].map(function (v) { return nombre(Math.abs(v) < 1e-15 ? 0 : v, 9); }).join(' ')); });
    L.push('  0');
  }
  L.push('$sections');
  gs.forEach(function (t, i) {
    var d = JSON.parse(t), s = section(d), f = FORMES_RDM[d.type], p = d.type === 'profil' ? PROFILES[d.nom] : null, dims = p ? p.slice(0, 5) : (f ? f[1].map(function (k) { return d[k]; }) : null);
    L.push(String(codeGroupe(i)), 'TYPE ' + (p ? 'BIBLIOTHEQUE' : (f ? 'PARAMETREE' : 'QUELCONQUE')));
    if (p) L.push('NOM *' + d.nom.split(' ')[0], 'DESIGNATION *' + d.nom.split(' ')[1], 'LOGO 102');
    else L.push('NOM *' + (NOMS_FORMES[d.type] || (d.type === 'quelconque' ? 'Section quelconque' : d.type)), 'DESIGNATION *', 'LOGO ' + (f ? f[0] : 0));
    if (dims) { L.push('DIMENSIONS ' + dims.length); dims.forEach(function (v) { L.push(nombre(v / 1000, 6)); }); }
    else if (d.type !== 'quelconque') av.push('la section en ' + d.type + ' est écrite comme une section quelconque : RDM 7 n\'affichera pas ses contraintes');
    var iy = moitieLargeur(d);
    L.push('AIRE ' + nombre(s.A), 'IYY ' + nombre(iy === null ? s.Iz : iy * 1e-12), 'IZZ ' + nombre(s.Iz), 'alpha ' + nombre(0), 'WPY ' + nombre(0), 'WPZ ' + nombre(0), 'TORSION ' + nombre(0), 'KYY  1.0000000', 'KZZ  1.0000000', 'IWW ' + nombre(0));
    if (!dims) L.push('YCISAILLEMENT ' + nombre(0), 'ZCISAILLEMENT ' + nombre(0), 'BTY ' + nombre(0), 'BTZ ' + nombre(0), 'BTW ' + nombre(0));
    L.push('///');
  });
  L.push('0', '$materiaux');
  gm.forEach(function (t, i) {
    var m = JSON.parse(t);
    L.push(String(codeGroupe(i)), 'NOM ' + m.nom, 'MOD ' + nombre(m.E, 5), 'POI 0.3000', 'MAS ' + m.rho.toFixed(2), 'DIL ' + nombre(m.alpha || 0, 4), 'LIM ' + nombre(m.sigmaE, 5), '///');
  });
  L.push('0');
  if (e.liaisons.length) {
    L.push('$liaisons ( ' + e.liaisons.length + ' )');
    e.liaisons.slice().sort(function (a, b) { return kn(a.noeud) - kn(b.noeud); }).forEach(function (l) {
      var k = kn(l.noeud), v = nombre(l.valeur || 0, 9);
      L.push({
        encastrement: 'encastrement ' + k, articulation: 'rotule ' + k, appui: 'supprimer 2 ' + k, appui_u: 'supprimer 1 ' + k, appui_incline: 'supprimer 2 ' + k, pente_nulle: 'supprimer 6 ' + k,
        dep_u: 'imposer 1 ' + v + ' ' + k, dep_v: 'imposer 2 ' + v + ' ' + k, rotation: 'imposer 6 ' + v + ' ' + k, ressort_u: 'elastique 1 ' + v + ' ' + k, ressort_v: 'elastique 2 ' + v + ' ' + k, ressort_r: 'elastique 6 ' + v + ' ' + k
      }[l.type]);
    });
    L.push('///');
  }
  L.push('$gpesanteur', e.g.toFixed(3));
  e.cas.forEach(function (c, i) {
    L.push('$cas de charges', String(i + 1), 'nom ' + c.nom);
    c.charges.forEach(function (q) { lignesCharge(q).forEach(function (t) { L.push(t); }); });
    L.push('////');
  });
  function lignesCharge(q) {
    if (q.type === 'force') return [q.Fx || q.Fy ? 'fnod    ' + kn(q.noeud) + ' ' + vecteur(q.Fx, q.Fy, 0) : null, q.Mz ? 'cnod    ' + kn(q.noeud) + ' ' + vecteur(0, 0, q.Mz) : null].filter(Boolean);
    if (q.type === 'poids') return ['poids'];
    if (q.type === 'temperature') return [q.poutre ? 'thpo ' + nombre(q.dT) + '    ' + kp(q.poutre) : 'temp ' + nombre(q.dT) + '    0'];
    var k = kp(q.poutre), p = poutreOss(e, q.poutre), lo = q.repere === 'local';
    if (q.type === 'travee') return [q.Fx || q.Fy ? (lo ? 'FTRL' : 'FTRA') + '    ' + k + ' ' + vecteur(q.d, q.Fx, q.Fy, 0) : null, q.Mz ? (lo ? 'CTRL' : 'CTRA') + '    ' + k + ' ' + vecteur(q.d, 0, 0, q.Mz) : null].filter(Boolean);
    var uni = q.q1 === q.q2, L0 = longueurPoutre(e, p), a = q.q1, b = q.q2, f = function (v) { return q.dir === 'x' ? [v, 0, 0] : [0, v, 0]; };
    if (q.dir === 'proj' && uni && q.x1 === null) return ['FVER    ' + k + ' ' + nombre(a)];
    if (q.dir === 'proj') { var r = Math.abs(noeudOss(e, p.b).x - noeudOss(e, p.a).x) / L0; a *= r; b *= r; } // par mètre de poutre
    var l2 = q.dir === 'perp' ? 'L' : '';
    if (q.x1 !== null) return [(l2 ? 'FPAL' : 'FPAR') + '    ' + k + ' ' + nombre(q.x1, 9) + ' ' + vecteur.apply(null, [q.x2].concat(f(a), f(b)))];
    if (uni) return [(l2 ? 'FUNL' : 'FUNI') + '    ' + k + ' ' + vecteur.apply(null, f(a))];
    return [(l2 ? 'FLIL' : 'FLIN') + '    ' + k + ' ' + vecteur.apply(null, f(a).concat(f(b)))];
  }
  if (e.combinaisons.length) {
    L.push('$combinaisons', String(e.combinaisons.length));
    e.combinaisons.forEach(function (c) { var l = Object.keys(c.coefs); L.push(l.length + l.map(function (q) { return '  ' + (e.cas.findIndex(function (z) { return z.id === q; }) + 1) + ' ' + c.coefs[q].toFixed(4); }).join('')); });
  }
  if (e.masses.length) { L.push('$masses ( ' + e.masses.length + ' )'); e.masses.forEach(function (q) { L.push(q.noeud ? 'nodale ' + kn(q.noeud) + ' ' + nombre(q.valeur) : 'uniforme ' + kp(q.poutre) + ' ' + nombre(q.valeur)); }); L.push('///'); }
  L.push('$modes propres', 'nombre 1', 'methode sous_espace', 'precision 1.00000E-002', 'decalage_spectral 0.00000E+000', '////', '$maillage', '20', '$fin du fichier', '');
  return { texte: L.join('\r\n'), avertissements: av };
}
/** Octets Windows-1252 du texte (les caractères hors Latin-1 deviennent « ? »). */
export function octetsPor(t) { return Uint8Array.from(Array.from(t), function (c) { var k = c.codePointAt(0); return k < 256 ? k : 63; }); }

/** Lit un fichier .por. Retourne { etude, avertissements } ou lève une erreur claire. */
export function lirePor(texte) {
  if (!estPor(texte)) throw new Error('Ce fichier n\'est pas une étude de RDM 7 – Ossatures.');
  var parties = [], courant = null, av = [];
  texte.split(/\r?\n/).forEach(function (l) {
    l = l.trim();
    if (/^\$/.test(l)) { courant = { nom: l.slice(1).replace(/ *\(.*$/, '').toLowerCase(), lignes: [] }; parties.push(courant); } else if (courant && l) courant.lignes.push(l);
  });
  function bloc(nom) { return parties.find(function (p) { return p.nom === nom; }); }
  function oblige(nom) { var b = bloc(nom); if (!b) throw new Error('Le fichier RDM 7 est incomplet : il manque « ' + nom + ' ».'); return b.lignes; }
  function lu(t) { var v = Number(t); if (t === undefined || t === '' || !isFinite(v)) throw new Error('Le fichier RDM 7 est abîmé (nombre illisible).'); return v; }
  function mots(l) { return l.split(/\s+/); }
  if (!bloc('si unites')) throw new Error('Ce fichier RDM 7 n\'est pas en unités SI : ouvre-le dans RDM 7 et enregistre-le de nouveau.');
  if (String(oblige('ossature')[0]).toLowerCase() !== 'plane') throw new Error('Cette ossature RDM 7 n\'est pas plane : ce logiciel ne calcule que les ossatures planes.');
  var e = ossatureVide(), idn = {}, idp = {};
  function nd(t) { var v = idn[lu(t)]; if (!v) throw new Error('Le fichier RDM 7 est abîmé (nœud ' + t + ' inconnu).'); return v; }
  function pt(t) { var v = idp[lu(t)]; if (!v) throw new Error('Le fichier RDM 7 est abîmé (poutre ' + t + ' inconnue).'); return v; }
  oblige('noeuds').forEach(function (l) {
    var m = mots(l), k = lu(m[0]);
    if (!k) return;
    if (Math.abs(lu(m[3])) > 1e-12) throw new Error('Un nœud est hors du plan : ce logiciel ne calcule que les ossatures planes.');
    e.compteur += 1; idn[k] = 'n' + e.compteur;
    e.noeuds.push({ id: idn[k], x: lu(m[1]), y: lu(m[2]) });
  });
  var sections = groupesPor(oblige('sections'), function (l) { return sectionPor(l, lu, av); }), mats = groupesPor(oblige('materiaux'), materiauPor);
  function groupesPor(lignes, lire) { // numéro, lignes, ///
    var g = {}, num = null, l = [];
    lignes.forEach(function (t) { if (num === null) { num = t; l = []; return; } if (/^\/\/\//.test(t)) { if (num !== '0') g[num] = lire(l); num = null; return; } l.push(t); });
    return g;
  }
  function materiauPor(l) {
    var c = function (k) { var t = l.find(function (q) { return q.slice(0, 3).toUpperCase() === k; }); return t === undefined ? '' : t.slice(3).trim(); };
    return { code: '', nom: c('NOM') || 'Matériau', E: lu(c('MOD')), rho: lu(c('MAS')), sigmaE: lu(c('LIM')) || 235e6, alpha: lu(c('DIL') || '0') > 0 ? lu(c('DIL')) : null };
  }
  oblige('poutres').forEach(function (l) {
    var m = mots(l), k = lu(m[0]);
    if (!k) return;
    if (!/^R[IO]R[IO]$/.test(m[1])) throw new Error('La poutre ' + k + ' est de type ' + m[1] + ' : ce logiciel ne connaît que rigide et rotule.');
    if (!mats[m[8]]) throw new Error('Le fichier RDM 7 est abîmé (matériau ' + m[8] + ').');
    e.compteur += 1; idp[k] = 'p' + e.compteur;
    e.poutres.push({ id: idp[k], a: nd(m[2]), b: nd(m[3]), rotA: m[1].slice(0, 2) === 'RO', rotB: m[1].slice(2) === 'RO', section: sections[m[7]] || null, materiau: Object.assign({}, mats[m[8]]) });
  });
  if (!e.poutres.length) throw new Error('Cette étude RDM 7 n\'a pas de poutre.');
  e.defaut.section = e.poutres[0].section; e.defaut.materiau = Object.assign({}, e.poutres[0].materiau);
  if (e.poutres.some(function (p) { return !p.section; })) av.push('une section n\'est pas définie : choisis-la');
  // repères inclinés
  var angles = {};
  (bloc('repere') ? bloc('repere').lignes : []).forEach(function (l) { var m = mots(l); if (lu(m[0])) angles[nd(m[0])] = Math.atan2(lu(m[2]), lu(m[1])); });
  (bloc('liaisons') ? bloc('liaisons').lignes : []).forEach(function (l) {
    var m = mots(l), t = m[0].slice(0, 3).toLowerCase(), d = m[1], n;
    if (/^\/\/\//.test(l)) return;
    if (t === 'enc' || t === 'rot') { poserLiaisonOss(e, nd(m[1]), t === 'enc' ? 'encastrement' : 'articulation'); return; }
    n = nd(m[m.length - 1]);
    var al = angles[n];
    if (al !== undefined && d !== '6') {
      if (t !== 'sup') throw new Error('Le nœud ' + numNoeud(e, n) + ' a une liaison élastique ou imposée dans un repère incliné : ce logiciel ne la connaît pas.');
      var beta = d === '2' ? al : al - Math.PI / 2;
      if (e.liaisons.some(function (q) { return q.noeud === n && q.type === 'appui_incline'; })) { poserLiaisonOss(e, n, 'articulation'); return; }
      poserLiaisonOss(e, n, 'appui_incline', beta);
      return;
    }
    var type = { sup1: 'appui_u', sup2: 'appui', sup6: 'pente_nulle', imp1: 'dep_u', imp2: 'dep_v', imp6: 'rotation', ela1: 'ressort_u', ela2: 'ressort_v', ela6: 'ressort_r' }[t + d];
    if (!type) { if (t === 'sup' && '345'.indexOf(d) >= 0) return; throw new Error('Cette étude RDM 7 contient une liaison que ce logiciel ne connaît pas (« ' + l + ' »).'); }
    poserLiaisonOss(e, n, type, t === 'sup' ? undefined : lu(m[2]));
  });
  (bloc('symetrie') ? bloc('symetrie').lignes : []).forEach(function (l) {
    var m = mots(l), t = m[0].slice(0, 3).toLowerCase();
    if (t !== 'xzs' && t !== 'yzs') return;
    e.noeuds.forEach(function (n) { if (Math.abs((t === 'yzs' ? n.x : n.y) - lu(m[1])) < 1e-9) { poserLiaisonOss(e, n.id, t === 'yzs' ? 'appui_u' : 'appui'); poserLiaisonOss(e, n.id, 'pente_nulle'); } });
  });
  if (bloc('gpesanteur')) e.g = lu(bloc('gpesanteur').lignes[0]) || 10;
  if (bloc('cisaillement transversal')) av.push('le fichier demande le modèle de Timoshenko : ce logiciel calcule avec celui de Bernoulli');
  if (bloc('ressorts') && bloc('ressorts').lignes.some(function (l) { return !/^[0/]/.test(l) && !/^line/i.test(l); })) av.push('les ressorts entre nœuds ne sont pas repris');
  // cas de charges : RDM 7 cumule les charges posées au même endroit
  var cas = parties.filter(function (p) { return p.nom === 'cas de charges'; }), idCas = [];
  if (cas.length) e.cas = [];
  cas.forEach(function (p) {
    var nom = p.lignes.find(function (l) { return /^nom\b/i.test(l); }), c = ajouterCas(e, nom ? nom.slice(3).trim() : '');
    idCas.push(c.id);
    p.lignes.slice(1).forEach(function (l) { if (!/^nom\b/i.test(l) && !/^\/\/\//.test(l)) chargePor(c, mots(l)); });
  });
  function poser(c, q, cle) {
    var d = c.charges.find(function (z) { return cle.every(function (k) { return z[k] === q[k] || (typeof q[k] === 'number' && Math.abs(z[k] - q[k]) < 1e-9); }); });
    if (d) { ['Fx', 'Fy', 'Mz', 'q1', 'q2', 'dT'].forEach(function (k) { if (q[k] !== undefined) d[k] += q[k]; }); return; }
    e.compteur += 1; q.id = 'c' + e.compteur; c.charges.push(q);
  }
  function repartie(c, p, x1, x2, a, b, local) {
    var po = poutreOss(e, p), L0 = longueurPoutre(e, po), A = noeudOss(e, po.a), B = noeudOss(e, po.b), co = (B.x - A.x) / L0, si = (B.y - A.y) / L0;
    if (local && !a[0] && !b[0]) { if (a[1] || b[1]) poser(c, { type: 'repartie', poutre: p, dir: 'perp', q1: a[1], q2: b[1], x1: x1, x2: x2 }, ['type', 'poutre', 'dir', 'x1', 'x2']); return; }
    var g = function (v) { return local ? [v[0] * co - v[1] * si, v[0] * si + v[1] * co] : v; }, u = g(a), w = g(b);
    ['x', 'y'].forEach(function (dir, j) { if (u[j] || w[j]) poser(c, { type: 'repartie', poutre: p, dir: dir, q1: u[j], q2: w[j], x1: x1, x2: x2 }, ['type', 'poutre', 'dir', 'x1', 'x2']); });
  }
  function chargePor(c, m) {
    var t = m[0].toUpperCase(), v = m.slice(2).map(lu), local = t[3] === 'L';
    if (t === 'FNOD') poser(c, { type: 'force', noeud: nd(m[1]), Fx: v[0], Fy: v[1], Mz: 0 }, ['type', 'noeud']);
    else if (t === 'CNOD') poser(c, { type: 'force', noeud: nd(m[1]), Fx: 0, Fy: 0, Mz: v[2] }, ['type', 'noeud']);
    else if (t === 'FUNI' || t === 'FUNL') repartie(c, pt(m[1]), null, null, [v[0], v[1]], [v[0], v[1]], local);
    else if (t === 'FLIN' || t === 'FLIL') repartie(c, pt(m[1]), null, null, [v[0], v[1]], [v[3], v[4]], local);
    else if (t === 'FPAR' || t === 'FPAL') repartie(c, pt(m[1]), v[0], v[1], [v[2], v[3]], [v[5], v[6]], local);
    else if (t === 'FVER') poser(c, { type: 'repartie', poutre: pt(m[1]), dir: 'proj', q1: v[0], q2: v[0], x1: null, x2: null }, ['type', 'poutre', 'dir', 'x1', 'x2']);
    else if (t === 'FTRA' || t === 'FTRL') poser(c, { type: 'travee', poutre: pt(m[1]), d: v[0], Fx: v[1], Fy: v[2], Mz: 0, repere: local ? 'local' : 'global' }, ['type', 'poutre', 'd', 'repere']);
    else if (t === 'CTRA' || t === 'CTRL') poser(c, { type: 'travee', poutre: pt(m[1]), d: v[0], Fx: 0, Fy: 0, Mz: v[3], repere: 'global' }, ['type', 'poutre', 'd', 'repere']);
    else if (/^POID/.test(t)) poser(c, { type: 'poids' }, ['type']);
    else if (t === 'TEMP') poser(c, { type: 'temperature', poutre: null, dT: lu(m[1]) }, ['type', 'poutre']);
    else if (t === 'THPO') poser(c, { type: 'temperature', poutre: pt(m[2]), dT: lu(m[1]) }, ['type', 'poutre']);
    else av.push('une charge « ' + m[0] + ' » n\'est pas reprise');
  }
  (bloc('masses') ? bloc('masses').lignes : []).forEach(function (l) { var m = mots(l), t = m[0].slice(0, 3).toLowerCase(); if (t === 'nod') poserMasse(e, { noeud: nd(m[1]), valeur: lu(m[2]) }); else if (t === 'uni') poserMasse(e, { poutre: pt(m[1]), valeur: lu(m[2]) }); });
  if (bloc('combinaisons')) bloc('combinaisons').lignes.slice(1).forEach(function (l) {
    var m = mots(l), n = lu(m[0]), v = {};
    for (var i = 0; i < n; i++) { var id = idCas[lu(m[1 + 2 * i]) - 1]; if (!id) throw new Error('Le fichier RDM 7 est abîmé (combinaison).'); v[id] = lu(m[2 + 2 * i]); }
    poserCombinaison(e, '', v);
  });
  e.casActif = e.cas[0].id; e.affiche = e.casActif;
  var nf = bloc('nom du fichier');
  e.titre = nf && nf.lignes[0] ? nf.lignes[0].replace(/\.por$/i, '') : '';
  return { etude: e, avertissements: av.filter(function (t, i) { return av.indexOf(t) === i; }) };
}
/** Section d'un groupe .por (null si elle n'est pas définie). */
function sectionPor(l, lu, av) {
  var c = function (k) { var t = l.find(function (q) { return q.toUpperCase().indexOf(k) === 0; }); return t === undefined ? '' : t.slice(k.length).trim(); };
  var type = c('TYPE').toUpperCase(), nom = c('NOM').replace(/^\*/, '').trim(), des = c('DESIGNATION').replace(/^\*/, '').trim(), forme = +c('LOGO'), i = l.findIndex(function (q) { return /^DIMENSIONS/i.test(q); }), dims = [];
  if (type === 'VARIABLE') throw new Error('Une poutre a une section variable : ce logiciel ne la connaît pas.');
  if (i >= 0) { var n = lu(c('DIMENSIONS')); for (var k = 1; k <= n; k++) dims.push(lu(l[i + k].split(/\s+/)[0]) * 1000); }
  var net = function (v) { return +v.toPrecision(9); }, A = lu(c('AIRE') || '0'), Iz = lu(c('IZZ') || '0');
  if (PROFILES[nom + ' ' + des]) { var p = PROFILES[nom + ' ' + des]; if (!dims.length || Math.abs(dims[0] - p[0]) < 0.5) return { type: 'profil', nom: nom + ' ' + des }; }
  var t = Object.keys(FORMES_RDM).find(function (q) { return FORMES_RDM[q][0] === forme && FORMES_RDM[q][1].length === dims.length; });
  if (t) { var d = { type: t }; FORMES_RDM[t][1].forEach(function (q, j) { d[q] = net(dims[j]); }); return d; }
  if (!(A > 0) || !(Iz > 0)) return null;
  var v = dims.length ? dims[0] / 2 : Math.sqrt(3 * Iz / A) * 1000;
  av.push('la section « ' + (nom || 'quelconque') + (des ? ' ' + des : '') + ' » est reprise par son aire et son moment quadratique : vérifie ses fibres avant de lire les contraintes');
  return { type: 'quelconque', A: net(A * 1e4), Iz: net(Iz * 1e8), vsup: net(v), vinf: net(v) };
}
