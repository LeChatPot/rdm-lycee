/* =====================================================================
   Page Ossatures – zone de dessin : grille, poutres, rotules, liaisons,
   charges, et résultats (déformée, actions de liaison, N, T, Mf, σ).
   ===================================================================== */
import { $, svg, texteSvg } from '../interface/base.js';
import { affichage } from '../interface/affichage.js';
import { valeurPoutre } from './calcul.js';
import { LIAISONS_OSSATURE, numNoeud, numPoutre, noeudOss, poutreOss, longueurPoutre, chargesAffichees, nomChargement } from './etude.js';
import { codeLiaisonOss, texteLiaisonOss, phraseChargeOss, bulleNoeudOss, bullePoutre, nomSectionOss, phraseMasse } from './description.js';

export const VUES_OSS = {
  deformee: { nom: 'Déformée' }, reactions: { nom: 'Actions de liaison' },
  N: { nom: 'Effort normal', grandeur: 'N', aff: 'force' }, T: { nom: 'Effort tranchant', grandeur: 'Ty', aff: 'force' },
  M: { nom: 'Moment fléchissant', grandeur: 'Mfz', aff: 'moment' }, sigma: { nom: 'Contrainte normale', grandeur: 'σ', aff: 'contrainte' },
  flambement: { nom: 'Flambement' }, modes: { nom: 'Modes propres' }
};
/** Repère de la dernière mise en page. zoom : agrandissement et décalage choisis par l'élève. */
export const geo = { formes: [], W: 1, H: 1, k: 1, ox: 0, oy: 0, pas: 1, zoom: { z: 1, dx: 0, dy: 0 } };
export function X(x) { return geo.ox + geo.k * x; }
export function Y(y) { return geo.oy - geo.k * y; }
export function reelX(px) { return (px - geo.ox) / geo.k; }
export function reelY(py) { return (geo.oy - py) / geo.k; }
/** Point de la grille le plus proche. */
export function surGrille(px, py) { const a = v => +(Math.round(v / geo.pas) * geo.pas).toPrecision(9) || 0; return [a(reelX(px)), a(reelY(py))]; }

let st = { facile: false, S: 1, txt: 13, petit: 12, pointe: 9, rayon: 5 };
function mesures() {
  const f = affichage.reg.facile;
  st = { facile: f, S: D.echelle(affichage.reg), g: f ? 1.25 : 1, txt: f ? 14 : 13, petit: f ? 14 : 12, pointe: f ? 13 : 9, rayon: f ? 6.5 : 5, quadrillage: affichage.reg.quadrillage };
}
let toile = null, plan = null, couche = null, attente = [];
function largeurTexte(t, taille) {
  toile = toile || document.createElement('canvas').getContext('2d');
  toile.font = taille + 'px "Segoe UI", system-ui, sans-serif';
  return toile.measureText(t).width + (st.facile ? 0.03 * taille * t.length : 0) + 8;
}
/** Étiquette posée quand tous les traits sont dessinés (petit rang d'abord). */
function etiquette(rang, o) {
  // la même valeur au même endroit (bouts de deux poutres) n'est écrite qu'une fois ; l'extrême l'emporte
  if (o.valeur) { const d = attente.find(q => q[2].valeur === o.valeur && Math.hypot(q[2].x - o.x, q[2].y - o.y) < 40); if (d) { if (rang < d[0]) { d[0] = rang; d[2] = o; } return; } }
  attente.push([rang, attente.length, o]);
}
function poserEtiquettes() {
  attente.sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, , o]) => {
    const taille = o.taille || st.txt, h = taille * 1.25;
    for (const texte of o.court ? [o.texte, o.court] : [o.texte]) {
      const l = largeurTexte(texte, taille), zone = o.zone || [o.x - 4, o.y - 4, o.x + 4, o.y + 4];
      const p = plan.placer(l, h, D.positionsAutour(o.x, o.y, l, h, o.ecart || 8, o.cotes || 'dghb', 7, o.nb || 8), r => { const t = D.traitRappel(zone, r, 15); return t && Math.hypot(t[2] - t[0], t[3] - t[1]) > 5 ? raccourci(t) : null; });
      if (!p) continue;
      const g = svg('g', Object.assign({ class: 'objet' }, o.donnees, o.bulle ? { 'data-bulle': o.bulle } : {}), couche);
      if (p.trait) svg('line', { x1: p.trait[0], y1: p.trait[1], x2: p.trait[2], y2: p.trait[3], class: 'traitRappel' }, g);
      svg('rect', { x: p.x, y: p.y, width: l, height: h, class: 'fond' }, g);
      texteSvg(g, p.x + l / 2, p.y + h * 0.77, texte, { class: o.classe || '', 'text-anchor': 'middle', style: 'font-size:' + taille + 'px' });
      if (o.cadre) svg('rect', { x: p.x + 1, y: p.y + 1, width: l - 2, height: h - 2, class: 'cadrePoutre' }, g);
      return;
    }
  });
}
function raccourci(t) { const n = Math.hypot(t[2] - t[0], t[3] - t[1]), ux = (t[2] - t[0]) / n * 2, uy = (t[3] - t[1]) / n * 2; return [t[0] + ux, t[1] + uy, t[2] - ux, t[3] - uy]; }
function fleches(s) {
  const d = svg('defs', {}, s);
  [['fCharge', 'remplCharge'], ['fAxe', 'remplAxe'], ['fReac', 'remplReac']].forEach(([id, c]) => {
    svg('path', { d: 'M0,0 L10,5 L0,10 z', class: c }, svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: st.pointe, markerHeight: st.pointe, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, d));
  });
}
function rond(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 5, 10].map(q => q * p).find(q => q >= v * 0.999); }
/** Plus grand nombre de charges réparties sur une même poutre (elles s'empilent). */
function niveauxCharges(e) { const n = {}; chargesAffichees(e).forEach(({ charge: c }) => { if (c.type === 'repartie') n[c.poutre] = (n[c.poutre] || 0) + 1; }); return Math.max(0, ...Object.values(n)); }
function cadrer(e) {
  let x0 = 0, x1 = 8, y0 = 0, y1 = 5;
  if (e.noeuds.length) {
    const xs = e.noeuds.map(n => n.x), ys = e.noeuds.map(n => n.y);
    x0 = Math.min(...xs); x1 = Math.max(...xs); y0 = Math.min(...ys); y1 = Math.max(...ys);
    const t = Math.max(x1 - x0, y1 - y0);
    if (t === 0 || e.poutres.length === 0) { const c = Math.max(8, t * 1.4), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; x0 = Math.min(x0, mx - c / 2); x1 = Math.max(x1, mx + c / 2); y0 = Math.min(y0, my - c * 0.3); y1 = Math.max(y1, my + c * 0.3); }
  }
  const mx = Math.min(st.facile ? 120 : 100, geo.W * 0.2), n = niveauxCharges(e), my = Math.min((st.facile ? 100 : 84) + 40 * Math.max(0, n - 1), geo.H * (n > 1 ? 0.3 : 0.22));
  const k = Math.min((geo.W - 2 * mx) / Math.max(x1 - x0, 1e-6), (geo.H - 2 * my) / Math.max(y1 - y0, 1e-6));
  geo.k = k * geo.zoom.z;
  geo.ox = geo.W / 2 - geo.k * (x0 + x1) / 2 + geo.zoom.dx;
  geo.oy = geo.H / 2 + geo.k * (y0 + y1) / 2 + geo.zoom.dy;
  geo.pas = rond(34 / geo.k);
}

/** Dessine tout. ctx = { etude, res, vue, outil, aff, etape, selection }. */
export function dessinerOssature(ctx) {
  const s = $('#dessin'), e = ctx.etude;
  s.innerHTML = '';
  mesures();
  const cw = Math.max(1, s.clientWidth), ch = Math.max(1, s.clientHeight), kz = st.S > 1 ? 1 / st.S : Math.max(1, 320 / cw, 240 / ch);
  geo.W = cw * kz; geo.H = ch * kz;
  s.setAttribute('viewBox', `0 0 ${geo.W} ${geo.H}`);
  s.classList.toggle('outil', !!ctx.outil);
  const propre = ['flambement', 'modes'].includes(ctx.vue) ? ctx.res.propre && ctx.res.propre[ctx.vue] : null, resultat = ctx.vue !== 'modele' && (propre ? propre.ok : ctx.res.etat === 'ok'), une = affichage.reg.info === 'une';
  geo.formes = [];
  fleches(s);
  cadrer(e);
  couche = svg('g', { id: 'gTextes' }); attente = [];
  plan = D.creerPlan([2, 2, geo.W - 2, geo.H - 2], 2);
  const g = svg('g', { id: 'gOssature' }, s);
  if (st.quadrillage && !resultat) grille(g);
  axes(g);
  if (!e.noeuds.length && !ctx.outil) {
    texteSvg(s, geo.W / 2, geo.H / 2 - 10, 'Clique sur « Nouvelle étude » pour commencer.', { class: 'grand', 'text-anchor': 'middle' });
    texteSvg(s, geo.W / 2, geo.H / 2 + 18, 'Pars d\'une ossature toute prête, ou place tes nœuds.', { class: 'discret', 'text-anchor': 'middle' });
    return;
  }
  const avecCharges = resultat ? ctx.vue === 'reactions' : (!une || ['charges', 'resultats'].includes(ctx.etape)), avecLiaisons = !une || resultat || ['liaisons', 'charges', 'resultats'].includes(ctx.etape);
  if (avecCharges) charges(g, ctx);
  poutres(g, ctx, resultat);
  if (ctx.vue === 'modes' || (!resultat && (!une || ctx.etape === 'charges'))) masses(g, ctx);
  if (avecLiaisons) e.liaisons.forEach(l => liaison(g, ctx, l, !une || ctx.etape === 'liaisons'));
  if (resultat && propre) forme(g, ctx, propre);
  else if (resultat) ({ deformee, reactions }[ctx.vue] || diagrammes)(g, ctx);
  else if (ctx.res.mecanisme) mecanisme(g, ctx);
  noeuds(g, ctx, resultat);
  poserEtiquettes();
  g.appendChild(couche);
  entete(s, ctx, resultat);
  selection(s, ctx);
}
function entete(s, ctx, resultat) {
  const e = ctx.etude, plusieurs = e.cas.length > 1 || e.combinaisons.length;
  const p = ['flambement', 'modes'].includes(ctx.vue) && ctx.res.propre ? ctx.res.propre[ctx.vue] : null, q = p && p.ok ? p.modes[Math.min(ctx.mode, p.modes.length - 1)] : null;
  const t = [resultat ? VUES_OSS[ctx.vue].nom : '', plusieurs && ctx.vue !== 'modes' ? nomChargement(e) : '', q ? 'mode ' + (p.modes.indexOf(q) + 1) + ', ' + valeurMode(ctx.vue, q) : ''].filter(Boolean).join(' – ');
  if (t) texteSvg(s, 12, 20, t, { class: 'titreDiagramme', style: 'font-size:' + st.txt + 'px' });
  if (q) texteSvg(s, 12, 38, ctx.vue === 'modes' && !q.rigide ? 'période ' + D.frCourt(1 / q.f, 3) + ' s ; forme agrandie, seule l\'allure compte' : 'forme agrandie, seule l\'allure compte', { class: 'discret' });
  if (resultat && ctx.vue === 'deformee' && geo.ampli) texteSvg(s, 12, 38, 'déplacements agrandis ' + D.fr(geo.ampli) + ' fois', { class: 'discret' });
}
function grille(g) {
  const p = geo.pas, x0 = Math.ceil(reelX(0) / p), x1 = Math.floor(reelX(geo.W) / p), y0 = Math.ceil(reelY(geo.H) / p), y1 = Math.floor(reelY(0) / p);
  if ((x1 - x0) * (y1 - y0) > 4000) return;
  let d = '';
  for (let i = x0; i <= x1; i++) d += `M${X(i * p).toFixed(1)},0V${geo.H}`;
  for (let j = y0; j <= y1; j++) d += `M0,${Y(j * p).toFixed(1)}H${geo.W}`;
  svg('path', { d, class: 'grille' }, g);
  texteSvg(g, geo.W - 10, geo.H - 10, 'grille : ' + D.fr(p) + ' m', { class: 'discret', 'text-anchor': 'end' });
  plan.rect([geo.W - 120, geo.H - 26, geo.W, geo.H]);
}
function axes(g) {
  const x = 22, y = geo.H - 20;
  svg('line', { x1: x, y1: y, x2: x + 30, y2: y, class: 'axe', 'marker-end': 'url(#fAxe)' }, g);
  svg('line', { x1: x, y1: y, x2: x, y2: y - 30, class: 'axe', 'marker-end': 'url(#fAxe)' }, g);
  texteSvg(g, x + 34, y + 4, 'x', { class: 'discret' }); texteSvg(g, x - 4, y - 36, 'y', { class: 'discret' });
  plan.rect([x - 8, y - 48, x + 46, y + 8]);
  plan.rect([0, 0, 300, 24]);
}

/* ---------------- poutres, rotules, nœuds ---------------- */
function bouts(e, p) {
  const a = noeudOss(e, p.a), b = noeudOss(e, p.b), xa = X(a.x), ya = Y(a.y), xb = X(b.x), yb = Y(b.y), L = Math.hypot(xb - xa, yb - ya) || 1;
  return { xa, ya, xb, yb, L, ux: (xb - xa) / L, uy: (yb - ya) / L, nx: (yb - ya) / L, ny: -(xb - xa) / L }; // n : côté +Y local (à l'écran)
}
function poutres(g, ctx, resultat) {
  const e = ctx.etude, gr = [...new Set(e.poutres.map(p => JSON.stringify(p.section)))], noms = D.nomsCouleurs(affichage.reg), nb = e.poutres.length;
  e.poutres.forEach((p, i) => {
    const t = bouts(e, p), k = svg('g', { class: 'objet barre' + (ctx.outil && ctx.outil.poutre === p.id ? ' origine' : ''), 'data-poutre': p.id, 'data-bulle': bullePoutre(e, p, ctx.res) }, g);
    svg('line', { x1: t.xa, y1: t.ya, x2: t.xb, y2: t.yb, class: 'poutre' + (resultat ? ' fine' : ''), style: gr.length > 1 && !resultat ? 'stroke-width:' + (3.5 + 1.5 * (gr.indexOf(JSON.stringify(p.section)) % 4)) : undefined }, k);
    svg('line', { x1: t.xa, y1: t.ya, x2: t.xb, y2: t.yb, class: 'prisePoutre' }, k);
    plan.segment(t.xa, t.ya, t.xb, t.yb, resultat ? 4 : 7);
    const r = Math.min(st.rayon - 0.5, Math.max(1.5, t.L / 9)), dist = Math.min(st.rayon * 2 + 4, t.L / 4);
    [[p.rotA, t.xa + t.ux * dist, t.ya + t.uy * dist], [p.rotB, t.xb - t.ux * dist, t.yb - t.uy * dist]].forEach(([oui, x, y]) => {
      if (!oui) return;
      svg('circle', { cx: x, cy: y, r, class: 'rotuleBout', 'data-bulle': 'petit rond ' + noms.liaison + ' : rotule, la poutre ' + (i + 1) + ' peut tourner' }, k);
      plan.rect([x - r, y - r, x + r, y + r]);
    });
    if (!resultat && t.L > 34 && nb <= 400) etiquette(4, { texte: String(i + 1), classe: 'numeroPoutre', taille: st.petit, cadre: true, x: (t.xa + t.xb) / 2, y: (t.ya + t.yb) / 2, cotes: Math.abs(t.ux) > 0.7 ? 'bhdg' : 'gdbh', ecart: 6, nb: 5, donnees: { 'data-poutre': p.id } });
  });
  if (!resultat && gr.length > 1 && (affichage.reg.info !== 'une' || ctx.etape === 'sections')) gr.forEach(q => {
    const p = e.poutres.find(z => JSON.stringify(z.section) === q), t = bouts(e, p);
    if (p.section) etiquette(6, { texte: nomSectionOss(p.section).replace(/ \(.*/, ''), classe: 'nomSection', taille: st.petit, x: t.xa + (t.xb - t.xa) * 0.3, y: t.ya + (t.yb - t.ya) * 0.3, ecart: 10, nb: 5, donnees: { 'data-poutre': p.id } });
  });
}
function noeuds(g, ctx, resultat) {
  const e = ctx.etude, courte = Math.min(200, ...e.poutres.map(p => bouts(e, p).L)), beaucoup = courte < 26;
  e.noeuds.forEach((n, i) => {
    const x = X(n.x), y = Y(n.y), r = Math.min(resultat ? st.rayon - 1 : st.rayon, Math.max(2, courte / 7)), k = svg('g', { class: 'noeud' + (ctx.outil && ctx.outil.origine === n.id ? ' origine' : ''), 'data-noeud': n.id, 'data-bulle': bulleNoeudOss(e, n, ctx.res) }, g);
    svg('circle', { cx: x, cy: y, r, class: 'point' }, k);
    svg('circle', { cx: x, cy: y, r: Math.max(12, r + 6), class: 'prise' }, k);
    plan.rect([x - r, y - r, x + r, y + r]);
    if (!beaucoup) etiquette(resultat ? 5 : 1, { texte: String(i + 1), classe: 'numero', taille: st.txt, x, y, ecart: 7, nb: 5, cotes: 'dghb', donnees: { 'data-noeud': n.id } });
  });
}

/* ---------------- liaisons ---------------- */
/** Côté du nœud où la liaison se dessine : 0 dessous, 90 à gauche, 180 dessus, 270 à droite. */
function coteLiaison(e, id) {
  let dx = 0, dy = 0;
  e.poutres.forEach(p => { if (p.a !== id && p.b !== id) return; const a = noeudOss(e, id), b = noeudOss(e, p.a === id ? p.b : p.a), L = Math.hypot(b.x - a.x, b.y - a.y) || 1; dx += (b.x - a.x) / L; dy += (b.y - a.y) / L; });
  if (Math.abs(dx) < 1e-9 && Math.abs(dy) < 1e-9) return 0;
  return Math.abs(dy) >= Math.abs(dx) * 0.999 ? (dy > 0 ? 0 : 180) : (dx > 0 ? 90 : 270);
}
function liaison(g, ctx, l, avecNom) {
  const e = ctx.etude, n = noeudOss(e, l.noeud), x = X(n.x), y = Y(n.y), d = LIAISONS_OSSATURE[l.type], noms = D.nomsCouleurs(affichage.reg), bulle = 'symbole ' + noms.liaison + ' : ' + codeLiaisonOss(e, l) + ', ' + texteLiaisonOss(l);
  const cote = coteLiaison(e, l.noeud), vert = cote === 180 ? 180 : 0, hori = cote === 270 || (cote !== 90 && n.x > (Math.min(...e.noeuds.map(q => q.x)) + Math.max(...e.noeuds.map(q => q.x))) / 2) ? 270 : 90;
  const rot = { encastrement: cote, articulation: vert, appui: vert, appui_u: hori, dep_u: hori, ressort_u: hori, appui_incline: -(l.valeur || 0) * 180 / Math.PI }[l.type] || 0;
  const k = svg('g', { transform: `translate(${x} ${y}) rotate(${rot}) scale(${st.g})` }, svg('g', { class: 'objet', 'data-liaison': l.id, 'data-bulle': bulle }, g));
  const t = (dd, c) => svg('path', { d: dd, class: 'liaison ' + (c || '') }, k), sol = (a, yy) => { let q = `M${-a},${yy}H${a}`; for (let i = -a + 4; i <= a; i += 7) q += `M${i},${yy}l-5,6`; t(q, 'fin'); };
  let h = 32;
  if (l.type === 'encastrement') { t('M-16,2H16', 'epais'); let q = ''; for (let i = -14; i <= 14; i += 7) q += `M${i + 4},3l-7,8`; t(q, 'fin'); h = 12; }
  else if (l.type === 'articulation') { t('M0,4l-11,18h22z'); sol(15, 22); }
  else if (['appui', 'appui_u', 'appui_incline', 'dep_u', 'dep_v'].includes(l.type)) { t('M0,4l-11,16h22z'); t('M-13,24H13', ''); sol(15, 28); h = 36; }
  else if (l.type === 'ressort_u' || l.type === 'ressort_v') { t('M0,4v3l7,3l-14,4l14,4l-14,4l7,3v3'); sol(14, 29); h = 36; }
  else if (l.type === 'ressort_r') { t('M0,-5a5,5 0 1,1 -5,5a10,10 0 1,0 10,-13a12,12 0 0,0 -12,2'); h = 14; }
  else { t('M-6,-15v30M6,-15v30'); h = 16; }
  svg('rect', { x: -16, y: 0, width: 32, height: h, class: 'prise' }, k);
  const a = rot * Math.PI / 180, hh = h * st.g, w = 16 * st.g, pts = [[-w, 0], [w, 0], [-w, hh], [w, hh]].map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), y + p * Math.sin(a) + q * Math.cos(a)]);
  const z = [Math.min(...pts.map(q => q[0])), Math.min(...pts.map(q => q[1])), Math.max(...pts.map(q => q[0])), Math.max(...pts.map(q => q[1]))];
  plan.rect(z);
  const val = d.grandeur && l.type !== 'appui_incline' ? D.frCourt(l.valeur / d.k, 5) + ' ' + d.unite : (l.type === 'appui_incline' ? D.frCourt(l.valeur / d.k, 4) + ' °' : '');
  if (avecNom && (st.facile || val)) etiquette(3, { texte: st.facile ? codeLiaisonOss(e, l) + ' ' + d.nom.toLowerCase().replace(/ \(.*/, '') + (val ? ' ' + val : '') : val, court: st.facile ? codeLiaisonOss(e, l) + (val ? ' ' + val : '') : undefined, classe: 'valeurLiaison', taille: st.petit, x: (z[0] + z[2]) / 2, y: (z[1] + z[3]) / 2, zone: z, cotes: 'bdgh', ecart: 20 * st.g, nb: 6, donnees: { 'data-liaison': l.id }, bulle });
}

/* ---------------- charges ---------------- */
function charges(g, ctx) {
  const e = ctx.etude, l = chargesAffichees(e), aff = ctx.aff, fmax = Math.max(1e-12, ...l.map(({ charge: c, coef }) => Math.hypot(c.Fx || 0, c.Fy || 0) * Math.abs(coef))), qmax = Math.max(1e-12, ...l.map(({ charge: c, coef }) => (c.type === 'repartie' ? Math.max(Math.abs(c.q1), Math.abs(c.q2)) * Math.abs(coef) : 0)));
  let ligne = 0;
  const rang = {};
  l.forEach(({ charge: c, coef }) => {
    const bulle = phraseChargeOss(e, c), donnees = { 'data-charge': c.id }, k = svg('g', { class: 'objet', 'data-charge': c.id, 'data-bulle': bulle }, g), et = o => etiquette(2, Object.assign({ classe: 'valeurCharge', donnees, bulle }, o));
    if (c.type === 'force' || c.type === 'travee') {
      let x, y, fx = c.Fx * coef, fy = c.Fy * coef;
      if (c.type === 'force') { const n = noeudOss(e, c.noeud); x = X(n.x); y = Y(n.y); } else {
        const p = poutreOss(e, c.poutre), t = bouts(e, p), q = c.d / longueurPoutre(e, p); x = t.xa + (t.xb - t.xa) * q; y = t.ya + (t.yb - t.ya) * q;
        if (c.repere === 'local') { const a = fx, b = fy; fx = a * t.ux + b * t.nx; fy = -(a * t.uy + b * t.ny); }
      }
      const F = Math.hypot(fx, fy);
      if (F) {
        const L = 34 + 28 * F / fmax, ux = fx / F, uy = -fy / F, x0 = x - ux * (L + 6), y0 = y - uy * (L + 6), x1 = x - ux * 6, y1 = y - uy * 6;
        svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'charge epais', 'marker-end': 'url(#fCharge)' }, k);
        svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'priseCharge' }, k);
        plan.segment(x0, y0, x1, y1, st.pointe);
        const v = c.repere === 'local' ? [[c.Fx, 'FX'], [c.Fy, 'FY']] : [[c.Fx, 'Fx'], [c.Fy, 'Fy']], n2 = v.filter(q => q[0]);
        et({ texte: n2.map(q => (n2.length > 1 ? q[1] + ' = ' : '') + aff.force.donnee(q[0] * coef)).join(' ; '), x: x0, y: y0, zone: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], cotes: Math.abs(ux) > 0.7 ? 'hbgd' : (uy > 0 ? 'hdgb' : 'bdgh') });
      }
      const m = c.Mz * coef;
      if (m) {
        const r = 17;
        svg('path', { d: m > 0 ? `M${x + r},${y + 5} A${r},${r} 0 1,0 ${x - r},${y + 5}` : `M${x - r},${y + 5} A${r},${r} 0 1,1 ${x + r},${y + 5}`, class: 'charge epais', 'marker-end': 'url(#fCharge)' }, k);
        plan.rect([x - r - 3, y - r - 3, x + r + 3, y + 8]);
        et({ texte: aff.moment.donnee(m), x, y: y - r, zone: [x - r, y - r, x + r, y + 5], ecart: 10 });
      }
      return;
    }
    if (c.type === 'repartie') { rang[c.poutre] = (rang[c.poutre] || 0) + 1; repartie(k, e, c, coef, qmax, aff, et, rang[c.poutre] - 1); return; }
    // poids propre, température : texte en haut à droite
    const t = c.type === 'poids' ? (coef !== 1 ? D.fr(coef) + ' × ' : '') + 'poids propre' : 'ΔT = ' + D.fr(c.dT * coef) + ' °C' + (c.poutre ? ' (poutre ' + numPoutre(e, c.poutre) + ')' : '');
    texteSvg(k, geo.W - 12, 20 + 18 * ligne, t, { class: 'valeurCharge', 'text-anchor': 'end', style: 'font-size:' + st.txt + 'px' });
    svg('rect', { x: geo.W - 12 - largeurTexte(t, st.txt), y: 6 + 18 * ligne, width: largeurTexte(t, st.txt), height: 18, class: 'prise' }, k);
    plan.rect([geo.W - 12 - largeurTexte(t, st.txt), 6 + 18 * ligne, geo.W, 24 + 18 * ligne]);
    ligne += 1;
  });
}
/** Charge répartie : peigne de flèches le long de la poutre, du côté d'où elle vient. */
function repartie(k, e, c, coef, qmax, aff, et, niveau) {
  const p = poutreOss(e, c.poutre), t = bouts(e, p), Lp = longueurPoutre(e, p), a = (c.x1 === null ? 0 : c.x1) / Lp, b = (c.x2 === null ? Lp : c.x2) / Lp, q1 = c.q1 * coef, q2 = c.q2 * coef;
  const dir = c.dir === 'x' ? [1, 0] : (c.dir === 'perp' ? [t.nx, t.ny] : [0, -1]), le = Math.abs(dir[0] * t.ux + dir[1] * t.uy) > 0.9, H = 14 + 24 * Math.max(Math.abs(q1), Math.abs(q2)) / qmax, dec = 7 + niveau * 44;
  const pt = u => [t.xa + (t.xb - t.xa) * u, t.ya + (t.yb - t.ya) * u], n = Math.max(1, Math.min(40, Math.round((b - a) * t.L / 26)));
  if (le) { // charge dans l'axe de la poutre : flèches posées à côté
    const s0 = q1 || q2, sens = (dir[0] * t.ux + dir[1] * t.uy) * (s0 > 0 ? 1 : -1);
    for (let i = 0; i < n; i++) { const [x, y] = pt(a + (b - a) * (i + 0.15) / n), [x2, y2] = pt(a + (b - a) * (i + 0.85) / n), dx = t.nx * (dec + 4), dy = t.ny * (dec + 4); svg('line', sens > 0 ? { x1: x + dx, y1: y + dy, x2: x2 + dx, y2: y2 + dy, class: 'charge', 'marker-end': 'url(#fCharge)' } : { x1: x2 + dx, y1: y2 + dy, x2: x + dx, y2: y + dy, class: 'charge', 'marker-end': 'url(#fCharge)' }, k); }
    const [x, y] = pt((a + b) / 2), p0 = pt(a), p1 = pt(b); plan.segment(p0[0] + t.nx * (dec + 4), p0[1] + t.ny * (dec + 4), p1[0] + t.nx * (dec + 4), p1[1] + t.ny * (dec + 4), 8);
    et({ texte: texteQ(c, q1, q2, aff), x: x + t.nx * (dec + 4), y: y + t.ny * (dec + 4), ecart: 8 }); return;
  }
  const m = Math.max(Math.abs(q1), Math.abs(q2)), h = q => H * Math.abs(q) / m, bord = (u, q) => { const [x, y] = pt(u), s = q > 0 ? 1 : -1; return [x - dir[0] * s * dec, y - dir[1] * s * dec, x - dir[0] * s * (dec + h(q)), y - dir[1] * s * (dec + h(q))]; };
  const s0 = (Math.abs(q1) > Math.abs(q2) ? q1 : q2) > 0 ? 1 : -1, A = bord(a, q1 || s0 * 1e-12), B = bord(b, q2 || s0 * 1e-12);
  svg('path', { d: `M${A[0]},${A[1]}L${A[2]},${A[3]}L${B[2]},${B[3]}L${B[0]},${B[1]}z`, class: 'zoneCharge' }, k);
  for (let i = 0; i <= n; i++) { const u = i / n, q = q1 + (q2 - q1) * u; if (h(q) < 7) continue; const z = bord(a + (b - a) * u, q); svg('line', { x1: z[2], y1: z[3], x2: z[0], y2: z[1], class: 'charge', 'marker-end': 'url(#fCharge)' }, k); }
  svg('path', { d: `M${A[0]},${A[1]}L${A[2]},${A[3]}L${B[2]},${B[3]}L${B[0]},${B[1]}z`, class: 'prise' }, k);
  // trois traits suffisent à interdire la zone aux étiquettes
  plan.segment(A[2], A[3], B[2], B[3], 3); plan.segment((A[0] + A[2]) / 2, (A[1] + A[3]) / 2, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2, 12);
  const xs = [A[0], A[2], B[0], B[2]], ys = [A[1], A[3], B[1], B[3]];
  et({ texte: texteQ(c, q1, q2, aff), x: (A[2] + B[2]) / 2, y: (A[3] + B[3]) / 2, zone: Math.abs(t.ux) > 0.9 || Math.abs(t.uy) > 0.9 ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : undefined, cotes: Math.abs(dir[0]) > 0.7 ? (s0 * dir[0] > 0 ? 'ghbd' : 'dhbg') : (s0 * dir[1] > 0 ? 'hdgb' : 'bdgh') });
}
function texteQ(c, q1, q2, aff) { return (q1 === q2 ? aff.repartie.donnee(q1) : aff.repartie.donnee(q1) + ' à ' + aff.repartie.donnee(q2)) + (c.dir === 'proj' ? ' (projeté)' : ''); }

/* ---------------- résultats ---------------- */
/** Courbe d'une poutre : points régulièrement répartis sur chaque morceau. */
function points(r, i, f) {
  const l = [];
  r.poutres[i].morceaux.forEach(m => { const n = m.poly.M.length > 2 || m.poly.N.length > 1 ? 14 : 2; for (let q = 0; q <= n; q++) { const x = m.x1 + m.L * q / n; l.push(f(x, valeurPoutre(r, i, x, q === n ? 'g' : 'd'))); } });
  return l;
}
function tracer(l) { return l.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(''); }
function interdire(l) { for (let i = 3; i < l.length; i += 3) plan.segment(l[i - 3][0], l[i - 3][1], l[i][0], l[i][1], 3); }
function deformee(g, ctx) {
  const e = ctx.etude, r = ctx.res.res, d = ctx.res.max.d, taille = Math.max(...e.poutres.map(p => bouts(e, p).L), 60), cible = Math.min(46, taille * 0.2);
  const ampli = d.val > 0 ? Math.max(1, +(cible / (d.val * geo.k)).toPrecision(2)) : 1;
  geo.ampli = ampli;
  e.poutres.forEach((p, i) => {
    const a = noeudOss(e, p.a), c = r.poutres[i].c, s = r.poutres[i].s, l = points(r, i, (x, v) => [X(a.x + c * x + v.ug * ampli), Y(a.y + s * x + v.vg * ampli)]);
    svg('path', { d: tracer(l), class: 'courbe' }, g); interdire(l);
  });
  const p = e.poutres[d.p - 1], a = noeudOss(e, p.a), q = r.poutres[d.p - 1], v = valeurPoutre(r, d.p - 1, d.x);
  if (d.val > 0) extreme(g, X(a.x + q.c * d.x + v.ug * ampli), Y(a.y + q.s * d.x + v.vg * ampli), D.frCourt(d.val * 1000, 4) + ' mm');
}
/** Valeur d'un mode, en texte. */
export function valeurMode(vue, q) { return vue === 'flambement' ? 'λ = ' + D.frCourt(q.lambda, 4) : (q.rigide ? 'mouvement libre' : 'f = ' + D.frCourt(q.f, 4) + ' Hz'); }
/** Forme de flambement ou de vibration. */
function forme(g, ctx, p) {
  const e = ctx.etude, q = p.modes[Math.min(ctx.mode, p.modes.length - 1)], A = Math.min(70, 0.11 * Math.min(geo.W, geo.H));
  q.forme.forEach((l, i) => {
    const a = noeudOss(e, e.poutres[i].a), b = noeudOss(e, e.poutres[i].b), L = Math.hypot(b.x - a.x, b.y - a.y), c = (b.x - a.x) / L, s = (b.y - a.y) / L;
    const pts = k => l.map(t => [X(a.x + c * t[0]) + k * A * t[1], Y(a.y + s * t[0]) - k * A * t[2]]);
    const trait = svg('path', { d: tracer(pts(1)), class: 'courbe' }, g);
    geo.formes.push({ trait, pts }); interdire(pts(1));
  });
  if (ctx.vue !== 'flambement') return;
  p.poutres.forEach((z, i) => { if (!z || !z.Lk || ctx.mode !== 0 || e.poutres.length > 14) return; const t = bouts(e, e.poutres[i]), x = (t.xa + t.xb) / 2, y = (t.ya + t.yb) / 2; etiquette(2, { texte: 'Lk = ' + ctx.aff.x.txt(+z.Lk.toPrecision(3)), classe: 'valeurDiag', taille: st.petit, x, y, cotes: Math.abs(t.ux) > 0.7 ? 'bhdg' : 'dghb', ecart: 9, nb: 8, donnees: { 'data-poutre': e.poutres[i].id } }); });
}
/** Animation à la demande : k varie de −1 à 1. */
export function animerForme(k) { geo.formes.forEach(f => f.trait.setAttribute('d', tracer(f.pts(k)))); }
function masses(g, ctx) {
  const e = ctx.etude, noms = D.nomsCouleurs(affichage.reg);
  e.masses.forEach(m => {
    const bulle = 'carré ' + noms.charge + ' : ' + phraseMasse(e, m), k = svg('g', { class: 'objet', 'data-masse': m.id, 'data-bulle': bulle }, g);
    let x, y;
    if (m.noeud) { const n = noeudOss(e, m.noeud); x = X(n.x); y = Y(n.y); svg('rect', { x: x - 11, y: y - 11, width: 22, height: 22, class: 'masse' }, k); plan.rect([x - 11, y - 11, x + 11, y + 11]); } else {
      const t = bouts(e, poutreOss(e, m.poutre)); x = (t.xa + t.xb) / 2; y = (t.ya + t.yb) / 2;
      for (let i = 1; i < 10; i++) svg('rect', { x: t.xa + (t.xb - t.xa) * i / 10 - 4, y: t.ya + (t.yb - t.ya) * i / 10 - 4, width: 8, height: 8, class: 'masse' }, k);
    }
    etiquette(2, { texte: D.frCourt(m.valeur, 5) + (m.noeud ? ' kg' : ' kg/m'), classe: 'valeurCharge', x, y, ecart: 16, donnees: { 'data-masse': m.id }, bulle });
  });
}
function extreme(g, x, y, texte, valeur) {
  svg('circle', { cx: x, cy: y, r: 4, class: 'extreme' }, g);
  plan.rect([x - 4, y - 4, x + 4, y + 4]);
  etiquette(0, { texte, valeur, classe: 'valeurExtreme', x, y, ecart: 8, nb: 14 });
}
function reactions(g, ctx) {
  const e = ctx.etude, r = ctx.res.res, fm = Math.max(1e-9, ...r.reactions.map(q => Math.max(Math.abs(q.Rx), Math.abs(q.Ry)))), aff = ctx.aff;
  r.reactions.forEach(q => {
    const n = e.noeuds[q.n], x = X(n.x), y = Y(n.y);
    [[q.Rx, 1, 0, 'Rx'], [q.Ry, 0, -1, 'Ry']].forEach(([v, ux, uy, nom]) => {
      if (Math.abs(v) < 1e-6 * fm) return;
      const s = v > 0 ? 1 : -1, L = 30 + 24 * Math.abs(v) / fm, x0 = x - ux * s * (L + 8), y0 = y - uy * s * (L + 8), x1 = x - ux * s * 8, y1 = y - uy * s * 8;
      svg('line', { x1: x0, y1: y0, x2: x1, y2: y1, class: 'reac', 'marker-end': 'url(#fReac)' }, g); plan.segment(x0, y0, x1, y1, st.pointe);
      etiquette(0, { texte: nom + ' = ' + aff.force.txt(v), classe: 'reaction', x: x0, y: y0, zone: [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)], cotes: ux ? (s > 0 ? 'ghb' : 'dhb') : (s > 0 ? 'bdg' : 'hdg'), nb: 12 });
    });
    if (Math.abs(q.Mz) > 1e-6) {
      const R = 22;
      svg('path', { d: q.Mz > 0 ? `M${x + R},${y + 6} A${R},${R} 0 1,0 ${x - R},${y + 6}` : `M${x - R},${y + 6} A${R},${R} 0 1,1 ${x + R},${y + 6}`, class: 'reac', 'marker-end': 'url(#fReac)' }, g);
      plan.rect([x - R - 3, y - R - 3, x + R + 3, y + 8]);
      etiquette(0, { texte: 'Mz = ' + aff.moment.txt(q.Mz), classe: 'reaction', x, y: y - R, zone: [x - R, y - R, x + R, y + 6], nb: 12 });
    }
  });
}
function diagrammes(g, ctx) {
  const e = ctx.etude, r = ctx.res.res, v = VUES_OSS[ctx.vue], cles = ctx.vue === 'sigma' ? ['sSup', 'sInf'] : [ctx.vue], aff = ctx.aff[v.aff];
  const vmax = Math.max(...r.extremes.map(x => Math.max(...cles.map(c => Math.max(Math.abs(x[c].max), Math.abs(x[c].min)))))), ref = vmax || 1, haut = Math.max(26, Math.min(70, 0.13 * Math.min(geo.W, geo.H))), k = haut / ref;
  const treillis = ctx.vue === 'N', M = ctx.res.max[ctx.vue], barres = treillis && e.poutres.filter(p => p.rotA && p.rotB).length > e.poutres.length / 2 && r.extremes.every(x => x.N.max - x.N.min < 1e-6 * ref);
  if (barres) { barresTreillis(g, ctx, ref, aff); return; }
  e.poutres.forEach((p, i) => {
    const t = bouts(e, p), q = r.poutres[i], x0 = x => [t.xa + (t.xb - t.xa) * x / q.L, t.ya + (t.yb - t.ya) * x / q.L];
    cles.forEach(c => {
      const l = points(r, i, (x, w) => { const b = x0(x); return [b[0] + t.nx * k * w[c], b[1] + t.ny * k * w[c]]; });
      if (Math.max(Math.abs(r.extremes[i][c].max), Math.abs(r.extremes[i][c].min)) < 1e-9 * ref) return;
      svg('path', { d: `M${t.xa},${t.ya}` + tracer(l).replace('M', 'L') + `L${t.xb},${t.yb}z`, class: 'aire' }, g);
      svg('path', { d: tracer(l), class: 'courbe' + (c === 'sInf' ? ' seconde' : '') }, g);
      interdire(l);
    });
    // valeurs : effort normal au milieu ; sinon aux bouts et à l'extrême
    const val = (x, c, cote, rang) => {
      const w = valeurPoutre(r, i, x, cote)[c], b = x0(x), px = b[0] + t.nx * k * w, py = b[1] + t.ny * k * w;
      if (Math.abs(w) < 1e-4 * ref) return;
      etiquette(rang, { texte: aff.txt(w) + (treillis ? (w > 0 ? ' T' : ' C') : ''), classe: 'valeurDiag', taille: st.petit, x: px, y: py, valeur: aff.txt(Math.abs(w)), zone: [px - 3, py - 3, px + 3, py + 3], ecart: 7, nb: 4, donnees: { 'data-poutre': p.id } });
    };
    if (ctx.vue === 'sigma') {
      const x = r.extremes[i], b = cles.flatMap(c => [[x[c].max, x[c].xmax, c], [x[c].min, x[c].xmin, c]]).sort((m, n) => Math.abs(n[0]) - Math.abs(m[0]))[0];
      if (!(M.p === i + 1)) val(b[1], b[2], b[1] >= q.L * (1 - 1e-9) ? 'g' : 'd', 2); return;
    }
    const c = cles[0], x = r.extremes[i][c], vo = valeurPoutre(r, i, 0, 'd')[c], ve = valeurPoutre(r, i, q.L, 'g')[c];
    if (Math.abs(x.max - x.min) < 1e-6 * ref) { val(q.L / 2, c, 'd', 2 - Math.abs(vo) / ref); return; }
    val(0, c, 'd', 3 - Math.abs(vo) / ref); val(q.L, c, 'g', 3 - Math.abs(ve) / ref);
    [[x.max, x.xmax], [x.min, x.xmin]].forEach(([w, xx]) => { if (xx > 1e-6 * q.L && xx < q.L * (1 - 1e-6) && !(M.p === i + 1 && Math.abs(w) >= Math.abs(M.val) * (1 - 1e-9)) && Math.abs(w) > 1.02 * Math.max(Math.abs(vo), Math.abs(ve))) val(xx, c, 'd', 2 - Math.abs(w) / ref); });
  });
  if (M && M.p && vmax > 0) {
    const i = M.p - 1, t = bouts(e, e.poutres[i]), q = r.poutres[i], w = ctx.vue === 'sigma' ? M.val * M.signe : M.val, f = M.x / q.L, px = t.xa + (t.xb - t.xa) * f + t.nx * k * w, py = t.ya + (t.yb - t.ya) * f + t.ny * k * w;
    extreme(g, px, py, v.grandeur + ' = ' + aff.txt(w) + (treillis ? (w > 0 ? ' T' : ' C') : ''), aff.txt(Math.abs(w)));
  }
}
/** Treillis : épaisseur proportionnelle à l'effort, trait plein en traction, tirets en compression. */
function barresTreillis(g, ctx, ref, aff) {
  const e = ctx.etude, r = ctx.res.res, M = ctx.res.max.N, petit = Math.min(1, Math.max(...e.poutres.map(p => bouts(e, p).L)) / 90);
  e.poutres.forEach((p, i) => {
    const t = bouts(e, p), w = r.extremes[i].N.max, nul = Math.abs(w) < 1e-6 * ref;
    if (!nul) svg('line', { x1: t.xa, y1: t.ya, x2: t.xb, y2: t.yb, class: 'barreN ' + (w > 0 ? 'traction' : 'compression'), style: 'stroke-width:' + (petit * (2 + 9 * Math.abs(w) / ref)).toFixed(1) }, g);
    plan.segment(t.xa, t.ya, t.xb, t.yb, petit * 12);
    const texte = nul ? '0' : aff.txt(w) + (w > 0 ? ' T' : ' C');
    etiquette(i === M.p - 1 ? 0 : 2 - Math.abs(w) / ref, { texte: (i === M.p - 1 ? 'N = ' : '') + texte, classe: i === M.p - 1 ? 'valeurExtreme' : 'valeurDiag', taille: st.petit, x: (t.xa + t.xb) / 2, y: (t.ya + t.yb) / 2, zone: [(t.xa + t.xb) / 2 - 4, (t.ya + t.yb) / 2 - 4, (t.xa + t.xb) / 2 + 4, (t.ya + t.yb) / 2 + 4], cotes: Math.abs(t.ux) > 0.7 ? 'hbdg' : 'dghb', ecart: 8, nb: 7, donnees: { 'data-poutre': p.id } });
  });
  texteSvg(g, 12, 38, 'trait plein : traction (T) ; tirets : compression (C) ; épaisseur selon l\'effort', { class: 'discret' });
  plan.rect([0, 24, 420, 44]);
}
function mecanisme(g, ctx) {
  const e = ctx.etude, m = ctx.res.mecanisme, A = 0.1 * Math.min(geo.W, geo.H);
  e.poutres.forEach(p => { const i = numNoeud(e, p.a) - 1, j = numNoeud(e, p.b) - 1, t = bouts(e, p); svg('line', { x1: t.xa + m[i].u * A, y1: t.ya - m[i].v * A, x2: t.xb + m[j].u * A, y2: t.yb - m[j].v * A, class: 'mouvement' }, g); });
  const k = m.reduce((b, q, i) => (Math.hypot(q.u, q.v) > Math.hypot(m[b].u, m[b].v) ? i : b), 0), n = e.noeuds[k];
  etiquette(0, { texte: 'mouvement possible', classe: 'valeurMouvement', x: X(n.x) + m[k].u * A, y: Y(n.y) - m[k].v * A, nb: 14 });
}
function selection(s, ctx) {
  if (!ctx.selection) return;
  const q = s.querySelector(`[data-${ctx.selection.genre}="${ctx.selection.id}"]`);
  if (!q) return;
  const b = q.getBBox();
  svg('rect', { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8, class: 'selection' }, s);
}
