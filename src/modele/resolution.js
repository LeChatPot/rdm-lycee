/* =====================================================================
   Passage de l'étude au moteur de calcul, et lecture des résultats aux
   nœuds de l'étude. Le moteur n'est pas modifié. Module sans DOM.
   ===================================================================== */
import M from '../moteur/index.js';
import { longueur, numero, noeud, sectionElement, partiesSection, LIAISONS, etudeAffichee } from './etude.js';
import { avecNoeuds, avecCharge, enveloppeAlternance, resumeEnveloppe, travees } from './alternance.js';

/** Ce qu'il reste à faire avant de pouvoir calculer (dans l'ordre de la démarche). */
export function manques(e) {
  var r = [];
  if (e.noeuds.length < 2) return ['les nœuds (Nouvelle étude)'];
  if (!e.section) r.push('la section droite');
  if (!e.liaisons.some(function (l) { return l.type !== 'rotule'; })) r.push('les liaisons');
  var charge = e.charges.length || (e.alternance && e.alternance.q) || e.liaisons.some(function (l) { return (l.type === 'deplacement' || l.type === 'rotation') && l.valeur; });
  if (!charge) r.push('les charges');
  return r;
}

/** Flexion déviée : section inclinée, charge hors du plan vertical, ou section dont les axes
 *  principaux sont inclinés (cornière : elle fléchit de travers même sous une charge verticale). */
export function estDeviee(e) {
  return !!e.orientation || e.charges.some(function (c) { return c.Fz || c.dir === 'horizontale'; }) || axesInclines(e);
}
/** Une section de la poutre a-t-elle un produit d'inertie Iyz non nul ? */
function axesInclines(e) {
  return !!e.section && partiesSection(e).some(function (p) { var q = M.section(p.section); return M.axesPrincipaux(q.Iz, q.Iy || q.Iz, q.Iyz || 0).theta !== 0; });
}

/** Modèle du moteur (abscisses ramenées à 0).
 *  plan (flexion déviée) : 1 = flexion selon l'axe y de la section (Iz), 2 = selon son axe z (Iy) ;
 *  les charges sont alors décomposées selon ces axes. Sans plan : flexion plane habituelle.
 *  theta (rad) : axes principaux de la section tournés de θ par rapport à y, z (cornière) ;
 *  le plan 1 est alors la flexion selon l'axe principal 1, le plan 2 selon l'axe principal 2. */
export function versMoteur(e, plan, theta) {
  var s = M.section(e.section), x0 = e.noeuds[0].x, a = (e.orientation || 0) * Math.PI / 180 + (theta || 0);
  var pos = function (id) { return noeud(e, id).x - x0; };
  var comp = function (v, dir) { return plan ? M.composantes(v || 0, dir || 'verticale', a)[plan - 1] : v; };
  var I = function (q) {
    if (!theta) return plan === 2 ? q.Iy : q.Iz;
    var t = M.inertiesTournees(q.Iz, q.Iy, q.Iyz || 0, theta);
    return plan === 2 ? t.I2 : t.I1;
  };
  var charges = [];
  // flexion déviée : un nœud de calcul à chaque nœud de l'étude, pour que les deux plans soient échantillonnés aux mêmes abscisses
  if (plan) e.noeuds.forEach(function (n) { charges.push({ type: 'force', x: n.x - x0, F: 0 }); });
  e.charges.forEach(function (c) {
    if (c.type === 'force') {
      var F = plan ? comp(c.Fy, 'verticale') + comp(c.Fz, 'horizontale') : c.Fy, Mc = comp(c.Mz, 'verticale');
      if (F) charges.push({ type: 'force', x: pos(c.noeud), F: F });
      if (Mc) charges.push({ type: 'couple', x: pos(c.noeud), M: Mc });
    } else if (c.type === 'poids_propre') charges.push(c.coef === undefined ? { type: 'poids_propre' } : { type: 'poids_propre', coef: c.coef });
    else {
      var p1 = comp(c.p1, c.dir), p2 = comp(c.p2, c.dir);
      if (p1 || p2) charges.push({ type: 'repartie', x1: pos(c.origine), x2: pos(c.extremite), p1: p1, p2: p2 });
    }
  });
  var troncons = [];
  for (var i = 0; i < e.noeuds.length - 1; i++) {
    var q = sectionElement(e, i);
    if (q === e.section) continue;
    var t = M.section(q);
    troncons.push({ x1: e.noeuds[i].x - x0, x2: e.noeuds[i + 1].x - x0, Iz: I(t), A: t.A, vsup: t.vsup, vinf: t.vinf });
  }
  return {
    troncons: troncons, L: longueur(e), E: e.materiau.E, rho: e.materiau.rho, g: plan ? comp(e.g, 'verticale') : e.g,
    Iz: I(s), A: s.A, vsup: s.vsup, vinf: s.vinf,
    // déplacement et pente imposés : donnés dans le plan vertical, décomposés comme les charges
    appuis: e.liaisons.map(function (l) { return { type: l.type, x: pos(l.noeud), valeur: (l.type === 'deplacement' || l.type === 'rotation') ? comp(l.valeur, 'verticale') : l.valeur }; }),
    charges: charges
  };
}

/** La poutre, supposée indéformable, peut-elle bouger ? (statique pure, sans raideur)
 *  Inconnues : v et pente de chaque tronçon entre rotules. */
export function estMecanisme(e) {
  var L = longueur(e), x0 = e.noeuds[0].x;
  var rot = e.liaisons.filter(function (l) { return l.type === 'rotule'; }).map(function (l) { return (noeud(e, l.noeud).x - x0) / L; })
    .sort(function (a, b) { return a - b; });
  var nt = rot.length + 1, n = 2 * nt, eq = [];
  function ligne() { return new Array(n).fill(0); }
  rot.forEach(function (x, i) { var q = ligne(); q[2 * i] = 1; q[2 * i + 1] = x; q[2 * i + 2] = -1; q[2 * i + 3] = -x; eq.push(q); });
  e.liaisons.forEach(function (l) {
    var g = LIAISONS[l.type].groupe, x = (noeud(e, l.noeud).x - x0) / L;
    if (g === 'r') return;
    var t = rot.filter(function (r) { return r < x - 1e-12; }).length;
    var q;
    if (/v/.test(g)) { q = ligne(); q[2 * t] = 1; q[2 * t + 1] = x; eq.push(q); }
    if (/t/.test(g)) { q = ligne(); q[2 * t + 1] = 1; eq.push(q); }
  });
  var rang = 0;
  for (var c = 0; c < n; c++) {
    var p = -1, best = 1e-9;
    for (var i = rang; i < eq.length; i++) if (Math.abs(eq[i][c]) > best) { best = Math.abs(eq[i][c]); p = i; }
    if (p < 0) continue;
    var tmp = eq[p]; eq[p] = eq[rang]; eq[rang] = tmp;
    for (i = rang + 1; i < eq.length; i++) {
      var f = eq[i][c] / eq[rang][c];
      for (var j = c; j < n; j++) eq[i][j] -= f * eq[rang][j];
    }
    rang += 1;
  }
  return rang < n;
}

/** Résout l'étude. Retourne { etat: 'incomplet' | 'mecanisme' | 'erreur' | 'ok', message, ... } */
export function resoudre(e) {
  e = etudeAffichee(e); // cas de charges : on calcule le cas ou la combinaison affichés
  var m = manques(e);
  if (m.length) return { etat: 'incomplet', manques: m, message: 'Pour calculer, il manque : ' + m.join(', ') + '.' };
  if (estDeviee(e)) { var d = resoudreDeviee(e); if (e.alternance && e.alternance.q && d.etat === 'ok') d.alternanceRefusee = 'La charge variable travée par travée n’est calculée qu’en flexion plane : elle n’est pas comptée ici.'; return d; }
  if (e.alternance && e.alternance.q) return resoudreAlterne(e);
  var mod = versMoteur(e), r = calculerPlan(e, mod);
  return r.etat ? r : lireResultats(e, mod, r);
}
/** Charge variable q sur toutes les travées pour les résultats affichés, plus l'enveloppe des dispositions travée par travée. */
function resoudreAlterne(e) {
  var q = e.alternance.q, base = avecNoeuds(e, versMoteur(e)), n = travees(e).length;
  var mod = avecCharge(e, base, Array.from({ length: n }, function (v, k) { return k; }), q), r = calculerPlan(e, mod);
  if (r.etat) return r;
  var res = lireResultats(e, mod, r), env = enveloppeAlternance(e, base, q, function (m) { var z = calculerPlan(e, m); return z.etat ? null : z; });
  if (env) {
    // contrainte la plus forte de l'enveloppe (section du tronçon où se trouve chaque point)
    var x0 = e.noeuds[0].x, sig = 0;
    env.x.forEach(function (x, i) {
      var t = mod.troncons.find(function (q) { return x - x0 >= q.x1 - 1e-9 && x - x0 <= q.x2 + 1e-9; }) || mod, v = Math.max(t.vsup, t.vinf);
      sig = Math.max(sig, Math.abs(env.max.Mf[i]) * v / t.Iz, Math.abs(env.min.Mf[i]) * v / t.Iz);
    });
    res.alternance = { env: env, resume: resumeEnveloppe(e, env), sigmaMax: sig };
  }
  return res;
}
/** Calcul d'un plan par le moteur ; en cas d'échec, { etat, message }. */
function calculerPlan(e, mod) {
  var r;
  try { r = M.calculer(mod); } catch (err) { return { etat: 'erreur', message: err.message }; }
  if (!r.ok) {
    if (r.hypostatique && !estMecanisme(e)) {
      return { etat: 'erreur', message: 'Le calcul est impossible : deux nœuds sont trop proches ou un appui élastique est beaucoup trop raide. Écarte les nœuds ou diminue la raideur.' };
    }
    return { etat: r.hypostatique ? 'mecanisme' : 'erreur', message: r.erreurs.join(' ') };
  }
  return r;
}
/** Résultats aux nœuds de l'étude, extrêmes et échantillons d'un calcul plan. */
function lireResultats(e, mod, r) {
  var x0 = e.noeuds[0].x, L = longueur(e);
  function valeur(x, cote) { var o = r.valeurEn(x - x0, cote); o.x = x; return o; }
  function pres(a, b) { return Math.abs(a - b) <= 2e-7; }
  var noeuds = e.noeuds.map(function (n, i) {
    var g = valeur(n.x, 'g'), d = valeur(n.x, 'd');
    if (i === 0) g = d;
    if (i === e.noeuds.length - 1) d = g;
    var rea = r.reactions.find(function (q) { return pres(q.x, n.x - x0); });
    return {
      id: n.id, numero: i + 1, x: n.x, v: d.v, thG: g.th, thD: d.th,
      rotule: e.liaisons.some(function (l) { return l.noeud === n.id && l.type === 'rotule'; }),
      gauche: i > 0 ? g : null, droite: i < e.noeuds.length - 1 ? d : null,
      reaction: rea ? { Fy: rea.porteV ? rea.Fy : null, Mz: rea.porteT ? rea.Mz : null } : null
    };
  });
  var ext = {};
  ['v', 'th', 'T', 'Mf'].forEach(function (k) {
    var q = r.extrema[k];
    ext[k] = { max: q.max, xmax: q.xmax + x0, min: q.min, xmin: q.xmin + x0 };
  });
  // σsup = −vsup·Mf/Iz ; σinf = vinf·Mf/Iz : mêmes positions que les extrêmes de Mf
  var sig = function (Mf, v) { return Mf * v / mod.Iz; };
  ext.sSup = { max: sig(-ext.Mf.min, mod.vsup), xmax: ext.Mf.xmin, min: sig(-ext.Mf.max, mod.vsup), xmin: ext.Mf.xmax };
  ext.sInf = { max: sig(ext.Mf.max, mod.vinf), xmax: ext.Mf.xmax, min: sig(ext.Mf.min, mod.vinf), xmin: ext.Mf.xmin };
  // sections différentes : les extrêmes de contrainte ne sont plus forcément à ceux de Mf
  if (mod.troncons.length) ['sSup', 'sInf'].forEach(function (k) { var z = r.extrema[k]; ext[k] = { max: z.max, xmax: z.xmax + x0, min: z.min, xmin: z.xmin + x0 }; });
  function abs(q) { return Math.abs(q.max) >= Math.abs(q.min) ? { val: q.max, x: q.xmax } : { val: q.min, x: q.xmin }; }
  ['v', 'th', 'T', 'Mf', 'sSup', 'sInf'].forEach(function (k) { ext[k].abs = abs(ext[k]); });
  var ech = Object.assign({}, r.echantillons, { x: r.echantillons.x.map(function (x) { return x + x0; }) });
  var f = ext.v.abs, ref = longueurReference(e, f.x), rapport = null;
  // arrondi à l'entier inférieur : L/299,6 s'affiche L/299 et non L/300
  if (ref && Math.abs(f.val) > 1e-9) rapport = { n: Math.floor(ref.L / Math.abs(f.val)), L: ref.L, type: ref.type };
  return {
    etat: 'ok', message: '', L: L, rapport: rapport, noeuds: noeuds, extrema: ext, echantillons: ech, valeur: valeur,
    equilibre: r.equilibre, avertissements: r.avertissements,
    sigmaMax: Math.max(Math.abs(ext.sSup.abs.val), Math.abs(ext.sInf.abs.val)), moteur: r
  };
}

/* ---------------- flexion déviée ---------------- */
/** Sections de la poutre sans Iy ou sans contour : la flexion déviée est alors impossible. */
function sectionsIncompletes(e) {
  return partiesSection(e).map(function (p) { return M.section(p.section); }).filter(function (s) { return !(s.Iy > 0) || !s.bord; });
}
/** Extrêmes d'une liste de valeurs échantillonnées. */
function extremesListe(xs, ys) {
  var q = { max: -Infinity, min: Infinity, xmax: xs[0], xmin: xs[0] };
  ys.forEach(function (y, i) { if (y > q.max) { q.max = y; q.xmax = xs[i]; } if (y < q.min) { q.min = y; q.xmin = xs[i]; } });
  q.abs = Math.abs(q.max) >= Math.abs(q.min) ? { val: q.max, x: q.xmax } : { val: q.min, x: q.xmin };
  return q;
}
/** Deux calculs plans (axes y et z de la section), puis superposition. */
function resoudreDeviee(e) {
  var manque = sectionsIncompletes(e);
  if (manque.length) return { etat: 'erreur', message: 'Flexion déviée : le moment quadratique Iy de la section « ' + manque[0].description + ' » est inconnu. Choisis une section du catalogue, ou dessine-la dans la page Sections.' };
  // axes principaux (cornière) : le calcul se fait selon ces axes, puis les résultats sont ramenés aux axes y, z de la section
  var s0 = M.section(e.section), ap = M.axesPrincipaux(s0.Iz, s0.Iy, s0.Iyz), th = ap.theta;
  var autre = partiesSection(e).map(function (p) { return M.section(p.section); }).find(function (q) { var t = M.inertiesTournees(q.Iz, q.Iy, q.Iyz || 0, th); return Math.abs(t.I12) > 1e-6 * Math.max(t.I1, t.I2); });
  if (autre) return { etat: 'erreur', message: 'Flexion déviée : les axes principaux de la section « ' + autre.description + ' » ne sont pas inclinés comme ceux de « ' + s0.description + ' ». Garde la même orientation de section sur toute la poutre.' };
  var a = (e.orientation || 0) * Math.PI / 180, x0 = e.noeuds[0].x;
  var m1 = versMoteur(e, 1, th), m2 = versMoteur(e, 2, th);
  var r1 = calculerPlan(e, m1); if (r1.etat) return r1;
  var r2 = calculerPlan(e, m2); if (r2.etat) return r2;
  var res = lireResultats(e, m1, r1), res2 = lireResultats(e, m2, r2);
  var e1 = res.echantillons, e2 = res2.echantillons;
  if (e1.x.length !== e2.x.length || e1.x.some(function (x, i) { return Math.abs(x - e2.x[i]) > 1e-9; })) return { etat: 'erreur', message: 'Flexion déviée : les deux calculs ne sont pas échantillonnés aux mêmes abscisses.' };
  // contrainte maximale (en valeur absolue) dans la section en x ; à un changement de section, les deux sont regardées
  function sectionsEn(x) {
    var l = [];
    for (var i = 0; i + 1 < e.noeuds.length; i++) if (x >= e.noeuds[i].x - 1e-9 && x <= e.noeuds[i + 1].x + 1e-9) l.push(M.section(sectionElement(e, i)));
    return l;
  }
  /** Moments quadratiques et bord selon les axes principaux de calcul. */
  function principal(s) { var t = M.inertiesTournees(s.Iz, s.Iy, s.Iyz || 0, th); return { I1: t.I1, I2: t.I2, bord: th ? M.tournerBord(s.bord, th) : s.bord }; }
  /** |σ| maximale de chaque matériau de la section (section en plusieurs matériaux : n × σ homogénéisée sur le bord de ce matériau). */
  function parMatiere(s, M1, M2) {
    var p = principal(s);
    if (!s.matieres) { var c = M.contraintesSection(p.bord, M1, M2, p.I1, p.I2); return [{ nom: null, val: Math.max(Math.abs(c.max), Math.abs(c.min)) }]; }
    return s.matieres.map(function (q) {
      var b = th ? M.tournerBord({ points: q.points, cercles: [] }, th) : { points: q.points, cercles: [] }, c = M.contraintesSection(b, M1, M2, p.I1, p.I2);
      return { nom: q.nom, f: q.f, nomF: q.nomF, val: q.n * Math.max(Math.abs(c.max), Math.abs(c.min)) };
    });
  }
  var suivi = {}; // maximum de chaque matériau le long de la poutre
  function contrainte(x, M1, M2, noter) {
    var m = 0;
    sectionsEn(x).forEach(function (s) {
      parMatiere(s, M1, M2).forEach(function (q) {
        if (q.val > m) m = q.val;
        if (noter && q.nom && (!suivi[q.nom] || q.val > suivi[q.nom].max)) suivi[q.nom] = { nom: q.nom, f: q.f, nomF: q.nomF, max: q.val, x: x };
      });
    });
    return m;
  }
  var f = e1.x.map(function (x, i) { return Math.hypot(e1.v[i], e2.v[i]); });
  var sDev = e1.x.map(function (x, i) { return contrainte(x, e1.Mf[i], e2.Mf[i], true); });
  // paires (axe 1, axe 2) ramenées aux axes y, z de la section
  var PAIRES = [['v', 'w'], ['th', 'thz'], ['T', 'Tz'], ['Mf', 'My']];
  function ramener(o, o2) {
    var r = {};
    PAIRES.forEach(function (p) { var q = M.versSection(o[p[0]], o2[p[0]], th); r[p[0]] = q[0]; r[p[1]] = q[1]; });
    return r;
  }
  if (th) {
    var ram = e1.x.map(function (x, i) { return ramener({ v: e1.v[i], th: e1.th[i], T: e1.T[i], Mf: e1.Mf[i] }, { v: e2.v[i], th: e2.th[i], T: e2.T[i], Mf: e2.Mf[i] }); });
    PAIRES.forEach(function (p) { e1[p[0]] = ram.map(function (q) { return q[p[0]]; }); e1[p[1]] = ram.map(function (q) { return q[p[1]]; }); });
  } else Object.assign(e1, { w: e2.v, thz: e2.th, Tz: e2.T, My: e2.Mf });
  Object.assign(e1, { f: f, sDev: sDev });
  var ext = res.extrema;
  if (th) PAIRES.forEach(function (p) { ext[p[0]] = extremesListe(e1.x, e1[p[0]]); ext[p[1]] = extremesListe(e1.x, e1[p[1]]); });
  else { ext.w = res2.extrema.v; ext.thz = res2.extrema.th; ext.Tz = res2.extrema.T; ext.My = res2.extrema.Mf; }
  ext.f = extremesListe(e1.x, f); ext.sDev = extremesListe(e1.x, sDev);
  var valeur1 = res.valeur;
  /** Moments selon les axes principaux de calcul en x. */
  function momentsPrincipaux(x, cote) { return [valeur1(x, cote).Mf, res2.valeur(x, cote).Mf]; }
  res.valeur = function (x, cote) {
    var o = valeur1(x, cote), o2 = res2.valeur(x, cote);
    o.f = Math.hypot(o.v, o2.v); o.sDev = contrainte(x, o.Mf, o2.Mf);
    if (th) Object.assign(o, ramener(o, o2));
    else { o.w = o2.v; o.thz = o2.th; o.Tz = o2.T; o.My = o2.Mf; }
    return o;
  };
  // nœuds : flèche latérale ; réactions ramenées au repère vertical / horizontal
  res.noeuds.forEach(function (n, i) {
    var n2 = res2.noeuds[i];
    if (th) {
      var vw = M.versSection(n.v, n2.v, th), tg = M.versSection(n.thG, n2.thG, th), td = M.versSection(n.thD, n2.thD, th);
      n.v = vw[0]; n.w = vw[1]; n.thG = tg[0]; n.thzG = tg[1]; n.thD = td[0]; n.thzD = td[1];
      if (n.gauche) n.gauche = res.valeur(n.x, 'g');
      if (n.droite) n.droite = res.valeur(n.x, 'd');
    } else { n.w = n2.v; n.thzG = n2.thG; n.thzD = n2.thD; }
    if (n.reaction) {
      var R = n.reaction, R2 = n2.reaction, F = null, Mo = null;
      if (R.Fy !== null) F = M.versGlobal(R.Fy, R2.Fy, a + th);
      if (R.Mz !== null) Mo = M.versGlobal(R.Mz, R2.Mz, a + th);
      n.reactionPlans = { Fy1: R.Fy, Fy2: R2.Fy, Mz1: R.Mz, Mz2: R2.Mz };
      n.reaction = { Fy: F ? F[0] : null, Fz: F ? F[1] : null, Mz: Mo ? Mo[0] : null, My: Mo ? Mo[1] : null };
    }
  });
  var fm = ext.f.abs, ref = longueurReference(e, fm.x);
  res.rapport = ref && fm.val > 1e-9 ? { n: Math.floor(ref.L / fm.val), L: ref.L, type: ref.type } : null;
  res.sigmaMax = ext.sDev.max;
  // sens de la flèche au point de flèche maximale : angle avec la verticale (vers +z)
  var o = res.valeur(fm.x), g = M.versGlobal(o.v, o.w, a), mp = momentsPrincipaux(ext.sDev.xmax), pr = principal(sectionsEn(ext.sDev.xmax)[0]);
  // axe neutre : calculé selon les axes principaux, puis repéré par rapport à l'axe z de la section (z' est tourné de −θ)
  var an = M.axeNeutre(mp[0], mp[1], pr.I1, pr.I2);
  if (an !== null && th) { an -= th * 180 / Math.PI; while (an > 90) an -= 180; while (an <= -90) an += 180; }
  res.deviee = {
    alpha: e.orientation || 0,
    fleche: { verticale: g[0], horizontale: g[1], angle: fm.val > 1e-12 ? Math.atan2(g[1], -g[0]) * 180 / Math.PI : null },
    axeNeutre: { x: ext.sDev.xmax, angle: an },
    principal: th ? { theta: th * 180 / Math.PI, I1: ap.I1, I2: ap.I2 } : null,
    materiaux: Object.keys(suivi).length ? Object.keys(suivi).map(function (k) { return suivi[k]; }) : null,
    equilibre2: r2.equilibre, plan2: res2
  };
  // cornière droite sous charges verticales : ce que donnerait le calcul plan avec Iz seul (RDM 7 – Flexion)
  if (th && !e.orientation && !e.charges.some(function (c) { return c.Fz || c.dir === 'horizontale' || c.dir === 'section'; })) {
    var mp0 = versMoteur(e), rp = calculerPlan(e, mp0);
    if (!rp.etat) { var lp = lireResultats(e, mp0, rp); res.deviee.plane = { fleche: Math.abs(lp.extrema.v.abs.val), sigma: lp.sigmaMax }; }
  }
  return res;
}

/** Masse de la poutre (kg). */
export function massePoutre(e) {
  var m = 0;
  for (var i = 0; i < e.noeuds.length - 1; i++) m += M.section(sectionElement(e, i)).A * e.materiau.rho * (e.noeuds[i + 1].x - e.noeuds[i].x);
  return m;
}

/** Longueur de référence de la flèche en x : travée entre deux appuis, ou console. */
export function longueurReference(e, x) {
  var ap = e.noeuds.filter(function (n) { return e.liaisons.some(function (l) { return l.noeud === n.id && /v/.test(LIAISONS[l.type].groupe); }); }).map(function (n) { return n.x; });
  if (!ap.length) return null;
  var x0 = e.noeuds[0].x, x1 = e.noeuds[e.noeuds.length - 1].x;
  if (x < ap[0]) return { L: ap[0] - x0, type: 'console' };
  if (x > ap[ap.length - 1]) return { L: x1 - ap[ap.length - 1], type: 'console' };
  for (var i = 1; i < ap.length; i++) if (x <= ap[i]) return { L: ap[i] - ap[i - 1], type: 'travée' };
  return null;
}

/** Travées et consoles de la poutre (entre appuis verticaux), avec la flèche admissible L/n de chacune. */
export function segmentsFlecheAdmissible(e, n) {
  var ap = e.noeuds.filter(function (q) { return e.liaisons.some(function (l) { return l.noeud === q.id && /v/.test(LIAISONS[l.type].groupe); }); }).map(function (q) { return q.x; });
  if (!ap.length || !(n > 0)) return [];
  var x0 = e.noeuds[0].x, x1 = e.noeuds[e.noeuds.length - 1].x, s = [];
  var ajouter = function (a, b, type) { if (b - a > 1e-9) s.push({ x0: a, x1: b, L: b - a, type: type, admissible: (b - a) / n }); };
  ajouter(x0, ap[0], 'console');
  for (var i = 1; i < ap.length; i++) ajouter(ap[i - 1], ap[i], 'travée');
  ajouter(ap[ap.length - 1], x1, 'console');
  return s;
}
/**
 * Vérification de la flèche : |f| ≤ L/n sur chaque travée et console (L = portée de la travée, ou longueur de la console).
 * Rend la travée la plus défavorable (plus petit rapport L/f), ou null sans critère ni résultat.
 */
export function verifierFleche(e, res) {
  if (!e.flecheAdm || !res || res.etat !== 'ok') return null;
  var ech = res.echantillons, cle = res.deviee ? 'f' : 'v', pire = null;
  segmentsFlecheAdmissible(e, e.flecheAdm).forEach(function (s) {
    var fm = 0, xm = s.x0;
    ech.x.forEach(function (x, i) { if (x >= s.x0 - 1e-9 && x <= s.x1 + 1e-9 && Math.abs(ech[cle][i]) > fm) { fm = Math.abs(ech[cle][i]); xm = x; } });
    var rapport = fm > 1e-12 ? s.L / fm : Infinity;
    if (!pire || rapport < pire.rapport) pire = Object.assign({}, s, { fleche: fm, x: xm, rapport: rapport });
  });
  if (!pire) return null;
  // L/f ≥ n, sans arrondi
  return { n: e.flecheAdm, fleche: pire.fleche, x: pire.x, L: pire.L, type: pire.type, admissible: pire.admissible, rapport: Math.floor(pire.rapport), ok: pire.rapport >= e.flecheAdm * (1 - 1e-12) };
}

/** Valeurs en un point : une seule ligne, ou deux si une grandeur saute (force, couple, rotule). */
export function valeursEnUnPoint(res, x) {
  var g = res.valeur(x, 'g'), d = res.valeur(x, 'd');
  var saut = ['T', 'Mf', 'th', 'sSup'].some(function (k) {
    var ech = Math.max(Math.abs(res.extrema[k].max), Math.abs(res.extrema[k].min)) || 1;
    return Math.abs(g[k] - d[k]) > 1e-6 * ech;
  });
  return saut ? [{ cote: 'à gauche', v: g }, { cote: 'à droite', v: d }] : [{ cote: '', v: d }];
}
