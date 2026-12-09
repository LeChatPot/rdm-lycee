/* =====================================================================
   Interface – zone de dessin : poutre, nœuds, liaisons, charges, et
   diagrammes (déformée, pente, T, Mf, contraintes).
   ===================================================================== */
import { $, svg, texteSvg } from './base.js';
import { affichage } from './affichage.js';
import { croquisSection } from './croquis.js';

export const VUES = {
  deformee: { nom: 'Déformée', cle: 'v', grandeur: 'v', aff: 'fleche' },
  pente: { nom: 'Pente', cle: 'th', grandeur: 'θ', aff: 'pente' },
  T: { nom: 'Effort tranchant', cle: 'T', grandeur: 'Ty', aff: 'force' },
  Mf: { nom: 'Moment fléchissant', cle: 'Mf', grandeur: 'Mfz', aff: 'moment' },
  sSup: { nom: 'Contrainte, fibre supérieure', cle: 'sSup', grandeur: 'σ sup', aff: 'contrainte' },
  sInf: { nom: 'Contrainte, fibre inférieure', cle: 'sInf', grandeur: 'σ inf', aff: 'contrainte' },
  iso: { nom: 'Carte des contraintes', cle: 'sInf', grandeur: 'σ', aff: 'contrainte' },
  // flexion déviée (section inclinée ou charge horizontale)
  w: { nom: 'Déformée selon z', cle: 'w', grandeur: 'w', aff: 'fleche' },
  f: { nom: 'Flèche totale', cle: 'f', grandeur: 'f', aff: 'fleche', versLeBas: true },
  Tz: { nom: 'Effort tranchant selon z', cle: 'Tz', grandeur: 'Tz', aff: 'force' },
  My: { nom: 'Moment fléchissant autour de y', cle: 'My', grandeur: 'Mfy', aff: 'moment' },
  sDev: { nom: 'Contrainte maximale de la section', cle: 'sDev', grandeur: '|σ| max', aff: 'contrainte' }
};
/** Vues proposées : en flexion déviée, les deux plans, la flèche totale et la contrainte maximale. */
export function vuesDisponibles(res) {
  return res && res.deviee ? ['deformee', 'w', 'f', 'pente', 'T', 'Tz', 'Mf', 'My', 'sDev'] : ['deformee', 'pente', 'T', 'Mf', 'sSup', 'sInf', 'iso'];
}
/** Nom d'une vue ; en flexion déviée, le plan des vues habituelles est précisé. */
export function nomVue(v, res) {
  const plan = { deformee: 'Déformée selon y', T: 'Effort tranchant selon y', Mf: 'Moment fléchissant autour de z' };
  return res && res.deviee && plan[v] ? plan[v] : VUES[v].nom;
}
const DEFORMEES = ['deformee', 'w', 'f'];

/** Repères de la dernière mise en page (pour retrouver un nœud ou une abscisse sous la souris). */
export const geo = { X0: 0, X1: 1, xA: 0, xB: 1, yP: 0, W: 0, H: 0, diag: null };
export function xPix(x) { return geo.X0 + (geo.X1 - geo.X0) * (x - geo.xA) / (geo.xB - geo.xA); }
export function xReel(px) { return geo.xA + (geo.xB - geo.xA) * (px - geo.X0) / (geo.X1 - geo.X0); }

/** Mesures du dessin, selon les réglages : st.g grossit les symboles, st.txt et st.petit sont les tailles de texte. */
let st = { facile: false, S: 1, g: 1, txt: 13, petit: 12, pointe: 9, rayon: 4.5, pastille: 10, yN: 58 };
function reglerMesures() {
  const r = affichage.reg, f = r.facile;
  st = { facile: f, S: D.echelle(r), g: f ? 1.25 : 1, txt: f ? 14 : 13, petit: f ? 14 : 12, pointe: f ? 13 : 9, rayon: f ? 6 : 4.5, pastille: f ? 12 : 10, yN: f ? 66 : 58, quadrillage: r.quadrillage };
}
let toile = null;
/** Largeur d'un texte du dessin. */
function largeur(texte, taille, gras) {
  toile = toile || document.createElement('canvas').getContext('2d');
  toile.font = (gras ? '600 ' : '') + taille + 'px "Segoe UI", system-ui, sans-serif';
  return toile.measureText(texte).width + (st.facile ? 0.03 * taille * texte.length : 0) + 8;
}

/** Dessine tout. ctx = { etude, res, vue, outil, aff, etape, selection }. */
export function dessiner(ctx) {
  const s = $('#dessin');
  s.innerHTML = '';
  reglerMesures();
  const e = ctx.etude, resultat = ctx.vue !== 'modele' && ctx.res.etat === 'ok' && e.noeuds.length > 1;
  // écran trop bas pour la poutre et le diagramme : le diagramme seul (bouton Modèle pour revoir la poutre)
  const cw = Math.max(1, s.clientWidth), ch = Math.max(1, s.clientHeight);
  const seul = resultat && (ch / st.S < (st.facile ? 470 : 385) || affichage.reg.info === 'une');
  // fenêtre trop petite, taille normale : on dessine plus grand, l'ensemble est réduit à l'affichage
  // (en texte agrandi, rien n'est jamais réduit : la zone défile)
  const k = st.S > 1 ? 1 / st.S : Math.max(1, 320 / cw, (resultat ? (seul ? 220 : 390) : 250) / ch);
  const W = cw * k, H = ch * k;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  geo.W = W; geo.H = H; geo.diag = null;
  s.classList.toggle('outil', !!ctx.outil);
  if (e.noeuds.length < 2) {
    accueil(s, W, H);
    return;
  }
  const marge = Math.max(st.facile ? 88 : 66, Math.min(110, W * 0.1));
  geo.X0 = marge; geo.X1 = W - marge;
  geo.xA = e.noeuds[0].x; geo.xB = e.noeuds[e.noeuds.length - 1].x;
  definirFleches(s);
  const resultatDe = ctx.vue === 'iso' ? carte : diagramme;
  if (seul) { geo.yP = -1000; resultatDe(s, ctx, 0, H, true); return; }
  const Hs = resultat ? Math.max(st.facile ? 250 : 230, H * 0.52) : H;
  geo.yP = resultat ? Hs - (st.facile ? 140 : 126) : Math.min(H * 0.5, Math.max(100, H - 106));
  // une seule information à la fois : ce qui concerne l'étape en cours
  const une = affichage.reg.info === 'une' && !resultat, avecLiaisons = !une || ['liaisons', 'charges', 'resultats'].includes(ctx.etape), avecCharges = !une || ['charges', 'resultats'].includes(ctx.etape);
  const nomsLiaisons = !une || ctx.etape !== 'charges';
  const g = svg('g', { id: 'gPoutre' }, s);
  coucheTexte = svg('g', { id: 'gTextes' });
  attente = [];
  plan = D.creerPlan([2, 2, W - 2, (resultat ? Hs : H) - 2], 2);
  repere(g);
  if (avecCharges) repartitions(g, ctx);
  svg('line', { x1: geo.X0, y1: geo.yP, x2: geo.X1, y2: geo.yP, class: 'poutre' }, g);
  plan.segment(geo.X0, geo.yP, geo.X1, geo.yP, 8);
  // sections différentes : chaque partie a son épaisseur de trait et son nom
  const parties = D.partiesSection(e);
  if (parties.length > 1) {
    const hauteurs = parties.map(p => M.section(p.section).h || 0), hmax = Math.max(...hauteurs) || 1;
    parties.forEach((p, i) => {
      const xa = xPix(e.noeuds[p.a - 1].x), xb = xPix(e.noeuds[p.b - 1].x), nom = nomCourt(p.section);
      svg('line', { x1: xa, y1: geo.yP, x2: xb, y2: geo.yP, class: 'poutre partie', style: 'stroke-width:' + (5 + 7 * hauteurs[i] / hmax).toFixed(1), 'data-bulle': 'poutre du nœud ' + p.a + ' au nœud ' + p.b + ' : ' + nom }, g);
      if (!une || ctx.etape === 'section') etiquette(2, { texte: nom, classe: 'nomSection', x: (xa + xb) / 2, y: geo.yP, cotes: 'bh', ecart: 14, nb: 10, zone: [xa + 8, geo.yP - 6, xb - 8, geo.yP + 6] });
    });
  }
  svg('line', { x1: geo.X0, y1: geo.yP, x2: geo.X1, y2: geo.yP, class: 'prisePoutre', 'data-poutre': '1', 'data-bulle': 'trait épais ' + D.nomsCouleurs(affichage.reg).poutre + ' : la poutre' }, g);
  if (avecLiaisons) e.liaisons.forEach(l => liaison(g, ctx, l, nomsLiaisons));
  if (avecCharges) e.charges.forEach(c => { if (c.type === 'force') force(g, ctx, c); });
  const pp = e.charges.find(c => c.type === 'poids_propre');
  if (pp && avecCharges) poidsPropre(g, ctx, pp);
  if (e.chargement) etiquetteChargement(g, ctx);
  noeuds(g, ctx, resultat);
  if (e.section && (e.orientation || (ctx.res && ctx.res.deviee))) encartCoupe(g, ctx, resultat ? Hs : H);
  attente.sort((a, b) => a[0] - b[0]).forEach(a => a[1]());
  g.appendChild(coucheTexte);
  if (resultat) resultatDe(s, ctx, Hs, H, false);
  montrerSelection(s, ctx);
}
function accueil(s, W, H) {
  const lignes = [['Clique sur « Nouvelle étude » pour commencer.', 'grand', st.facile ? 18 : 20], ['Tu donneras le nombre de nœuds et leurs abscisses.', 'discret', st.petit]];
  let y = H / 2 - 8;
  lignes.forEach(([t, c, taille]) => {
    couper(t, W - 20, taille).forEach(l => { texteSvg(s, W / 2, y, l, { class: c, 'text-anchor': 'middle' }); y += taille * 1.5; });
    y += 4;
  });
}
/** Coupe un texte en lignes qui tiennent dans la largeur. */
function couper(texte, l, taille) {
  const r = [];
  texte.split(' ').forEach(m => { const q = r.length ? r[r.length - 1] + ' ' + m : m; if (r.length && largeur(q, taille) <= l) r[r.length - 1] = q; else r.push(m); });
  return r;
}
/** Contour de l'élément choisi au clavier. */
function montrerSelection(s, ctx) {
  if (!ctx.selection) return;
  const q = s.querySelector(`[data-${ctx.selection.genre}="${ctx.selection.id}"]`);
  if (!q) return;
  const b = ctx.selection.genre === 'noeud' ? { x: xPix(D.noeud(ctx.etude, ctx.selection.id).x) - 18, y: geo.yP - 18, width: 36, height: 36 } : q.getBBox();
  svg('rect', { x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8, class: 'selection' }, s);
}

let plan = null, coucheTexte = null, attente = [];
/** Demande une étiquette ; elle sera posée une fois tous les traits dessinés (rang 1 d'abord).
 *  o : { texte, court, classe, donnees, x, y, cotes, ecart, nb, pas, candidats, gras, bulle } */
function etiquette(rang, o) { attente.push([rang, () => poserEtiquette(o)]); }
function poserEtiquette(o) {
  const taille = o.taille || st.txt, h = taille * 1.25;
  // nom complet tout près, sinon nom court tout près, sinon nom court plus loin avec un trait de rappel
  for (const [texte, nb] of o.pres ? [[o.texte, o.pres], [o.court, o.pres], [o.court, 12]] : [[o.texte, o.nb || 12]].concat(o.court ? [[o.court, o.nb || 12]] : [])) {
    const l = largeur(texte, taille, o.gras);
    const candidats = (o.candidats ? o.candidats(l, h) : []).concat(D.positionsAutour(o.x, o.y, l, h, o.ecart || 8, o.cotes, o.pas || 8, nb));
    const zone = o.zone || [o.x - 3, o.y - 3, o.x + 3, o.y + 3], p = (o.plan || plan).placer(l, h, candidats, r => { const t = D.traitRappel(zone, r, 14); return t && Math.hypot(t[2] - t[0], t[3] - t[1]) > 4 ? raccourcir(t) : null; });
    if (p) { tracerEtiquette(o, texte, p.x, p.y, l, h, p.trait); return true; }
    if (!st.facile && texte === o.texte && !o.court && !o.pres) { // écran très chargé : au mieux, dans le cadre
      const c = candidats.find(q => q[0] >= 2 && q[0] + l <= geo.W - 2 && q[1] >= 2) || candidats[0];
      tracerEtiquette(o, texte, c[0], c[1], l, h, null);
      return true;
    }
  }
  return false; // pas de place : l'information reste dans la description
}
/** Le rappel s'arrête un peu avant le symbole et l'étiquette. */
function raccourcir(t) {
  const n = Math.hypot(t[2] - t[0], t[3] - t[1]), ux = (t[2] - t[0]) / n * 2, uy = (t[3] - t[1]) / n * 2;
  return [t[0] + ux, t[1] + uy, t[2] - ux, t[3] - uy];
}
function tracerEtiquette(o, texte, x, y, l, h, rap) {
  const k = svg('g', Object.assign({ class: 'objet' }, o.donnees, o.bulle ? { 'data-bulle': o.bulle } : {}), o.couche || coucheTexte);
  if (rap) svg('line', { x1: rap[0], y1: rap[1], x2: rap[2], y2: rap[3], class: 'traitRappel' }, k);
  svg('rect', { x, y, width: l, height: h, class: 'fond' }, k);
  texteSvg(k, x + l / 2, y + h * 0.77, texte, { class: o.classe, 'text-anchor': 'middle' });
}
function definirFleches(s) {
  const d = svg('defs', {}, s);
  [['fCharge', 'remplCharge'], ['fAxe', 'remplAxe'], ['fReac', 'remplReac']].forEach(([id, c]) => {
    const m = svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: st.pointe, markerHeight: st.pointe, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, d);
    svg('path', { d: 'M0,0 L10,5 L0,10 z', class: c }, m);
  });
}
function repere(g) {
  const x = 22, y = geo.yP + 6;
  svg('line', { x1: x, y1: y, x2: x + 30, y2: y, class: 'axe', 'marker-end': 'url(#fAxe)' }, g);
  svg('line', { x1: x, y1: y, x2: x, y2: y - 30, class: 'axe', 'marker-end': 'url(#fAxe)' }, g);
  texteSvg(g, x + 34, y + 4, 'x', { class: 'discret' }); texteSvg(g, x - 4, y - 36, 'y', { class: 'discret' });
  plan.rect([x - 8, y - 50, x + 46, y + 8]);
}

/* ---------------- nœuds ---------------- */
function noeuds(g, ctx, resultat) {
  const ns = ctx.etude.noeuds, yN = geo.yP + st.yN, noms = D.nomsCouleurs(affichage.reg);
  let pasMin = Infinity;
  for (let i = 1; i < ns.length; i++) pasMin = Math.min(pasMin, xPix(ns[i].x) - xPix(ns[i - 1].x));
  const rp = Math.max(5, Math.min(16, pasMin / 2)), petit = pasMin < 2 * st.pastille + 2;
  ns.forEach((n, i) => {
    const px = xPix(n.x);
    const gn = svg('g', { class: 'noeud' + (ctx.outil && ctx.outil.origine === n.id ? ' origine' : ''), 'data-noeud': n.id, 'data-bulle': D.bulleNoeud(ctx.etude, n, noms) }, g);
    if (st.quadrillage) { svg('line', { x1: px, y1: geo.yP + 5, x2: px, y2: yN - (petit ? 6 : st.pastille), class: 'rappel' }, gn); plan.segment(px, geo.yP + 5, px, yN, 1); }
    svg('circle', { cx: px, cy: geo.yP, r: st.rayon, class: 'point' }, gn);
    plan.rect([px - st.rayon - 1, geo.yP - st.rayon - 1, px + st.rayon + 1, geo.yP + st.rayon + 1]);
    if (!petit) svg('circle', { cx: px, cy: yN, r: st.pastille, class: 'pastille' }, gn);
    plan.rect([px - st.pastille, yN - st.pastille, px + st.pastille, yN + st.pastille]);
    const tn = petit && !st.facile ? 10 : st.txt;
    if (!petit || !st.facile || i === 0 || i === ns.length - 1 || pasMin >= 12 || i % 5 === 4) texteSvg(gn, px, yN + tn * 0.35, i + 1, { class: 'numero' + (petit && !st.facile ? ' petit' : ''), 'text-anchor': 'middle' });
    svg('circle', { cx: px, cy: geo.yP, r: rp, class: 'prise' }, gn);
    // abscisse : sous le numéro, sur l'une des trois lignes libres
    const t = ctx.aff.x.val(n.x), l = largeur(t, st.petit), h = st.petit * 1.25;
    attente.push([0, () => {
      const p = plan.placer(l, h, [0, 1, 2].map(k => [px - l / 2, yN + st.pastille + 3 + (h + 1) * k]));
      if (p) texteSvg(gn, px, p.y + h * 0.77, t, { class: 'abscisse', 'text-anchor': 'middle' });
    }]);
  });
  const unite = 'x (' + ctx.aff.x.nom + ')', lu = largeur(unite, st.petit);
  attente.push([0.5, () => { const p = plan.placer(lu, 16, [[geo.W - lu - 4, yN + st.pastille + 3]]); if (p) texteSvg(g, geo.W - 8, p.y + 12, unite, { class: 'discret', 'text-anchor': 'end' }); }]);
  // en résultats : actions de liaison sous les nœuds (toutes dans la description et la notice)
  if (resultat) ctx.res.noeuds.forEach(n => {
    if (!n.reaction) return;
    const px = xPix(n.x);
    [n.reaction.Fy !== null ? 'Fy = ' + ctx.aff.force.txt(n.reaction.Fy) : '', n.reaction.Mz !== null ? 'Mz = ' + ctx.aff.moment.txt(n.reaction.Mz) : ''].filter(Boolean).forEach(u => {
      attente.push([3, () => {
        const l = largeur(u, st.petit), h = st.petit * 1.25, cx = Math.max(4, Math.min(geo.W - l - 4, px - l / 2));
        const p = plan.placer(l, h, [1, 2, 3, 4].map(k => [cx, yN + st.pastille + 3 + (h + 2.5) * k]));
        if (p) texteSvg(g, p.x + l / 2, p.y + h * 0.77, u, { class: 'reaction', 'text-anchor': 'middle', 'data-bulle': 'texte ' + noms.liaison + ' : action de liaison au nœud ' + n.numero });
      }]);
    });
  });
}

/* ---------------- liaisons ---------------- */
function hachures(g, x1, x2, y) {
  svg('line', { x1, y1: y, x2, y2: y, class: 'liaison' }, g);
  for (let x = x1 + 4; x <= x2; x += 7) svg('line', { x1: x, y1: y, x2: x - 5, y2: y + 6, class: 'liaison fin' }, g);
}
function liaison(g, ctx, l, avecNom) {
  const n = ctx.etude.noeuds, i = n.findIndex(q => q.id === l.noeud), px = xPix(n[i].x), y = geo.yP, noms = D.nomsCouleurs(affichage.reg);
  const bulle = D.bulleLiaison(ctx.etude, l, noms);
  const groupe = svg('g', { class: 'objet', 'data-liaison': l.id, 'data-bulle': bulle }, g);
  const k = svg('g', st.g > 1 ? { transform: `translate(${px} ${y}) scale(${st.g}) translate(${-px} ${-y})` } : {}, groupe);
  const d = D.LIAISONS[l.type], val = d.grandeur ? D.frCourt(l.valeur / d.k, 5) + ' ' + d.unite : '';
  const bout = i === 0 ? -1 : (i === n.length - 1 ? 1 : 0);
  let z = [-17, 2, 17, 34], texte = '', ancre = [px, y + 20 * st.g];
  switch (l.type) {
    case 'appui': case 'deplacement':
      svg('path', { d: `M${px},${y + 4} l-11,19 h22 z`, class: 'liaison' }, k);
      hachures(k, px - 16, px + 16, y + 25);
      if (val) texte = 'v = ' + val;
      break;
    case 'encastrement':
      if (bout) {
        const x = px + 3 * bout;
        svg('line', { x1: x, y1: y - 28, x2: x, y2: y + 28, class: 'liaison epais' }, k);
        for (let t = -24; t <= 24; t += 8) svg('line', { x1: x, y1: y + t, x2: x + 8 * bout, y2: y + t + 7, class: 'liaison fin' }, k);
        z = bout < 0 ? [-13, -30, 2, 33] : [-2, -30, 13, 33]; ancre = [px + 8 * bout, y + 26 * st.g];
      } else {
        svg('rect', { x: px - 11, y: y + 4, width: 22, height: 19, class: 'liaison' }, k);
        hachures(k, px - 18, px + 18, y + 25);
      }
      break;
    case 'rotule':
      svg('circle', { cx: px, cy: y, r: 8, class: 'liaison rotule' }, k);
      z = [-10, -10, 10, 10]; ancre = [px, y + 8];
      break;
    case 'pente_nulle': case 'rotation':
      svg('path', { d: `M${px - 5},${y - 16} v32 M${px + 5},${y - 16} v32`, class: 'liaison' }, k);
      texte = l.type === 'rotation' ? 'θ = ' + val : 'θ = 0';
      z = [-8, -18, 8, 18]; ancre = [px, y - 18];
      break;
    case 'ressort_v':
      svg('path', { d: `M${px},${y + 4} v3 l7,3 l-14,4 l14,4 l-14,4 l7,3 v3`, class: 'liaison' }, k);
      hachures(k, px - 14, px + 14, y + 30);
      texte = 'k = ' + val; z = [-15, 2, 15, 38];
      break;
    case 'ressort_r':
      svg('path', { d: `M${px},${y} m0,-5 a5,5 0 1,1 -5,5 a10,10 0 1,0 10,-13 a12,12 0 0,0 -12,2`, class: 'liaison' }, k);
      texte = 'k = ' + val; z = [-13, -18, 13, 14]; ancre = [px, y + 12];
  }
  const zone = [px + z[0] * st.g, y + z[1] * st.g, px + z[2] * st.g, y + z[3] * st.g];
  plan.rect(zone);
  svg('rect', { x: px - 18, y: l.type === 'encastrement' && bout ? y - 30 : y + 8, width: 36, height: l.type === 'encastrement' && bout ? 60 : 30, class: 'prise' }, k);
  const cotes = bout > 0 ? 'gbh' : (l.type === 'pente_nulle' || l.type === 'rotation' ? 'hdg' : 'dgbh');
  if (st.facile && avecNom) etiquette(1.5, { texte: D.nomLiaison(ctx.etude, l) + (texte ? ' ' + texte : ''), court: D.codeLiaison(ctx.etude, l) + (texte ? ' ' + texte : ''), classe: 'valeurLiaison', donnees: { 'data-liaison': l.id }, x: ancre[0], y: ancre[1], cotes, ecart: 20 * st.g, pres: 2, zone, bulle });
  else if (texte && avecNom) etiquette(1.5, { texte, classe: 'valeurLiaison', donnees: { 'data-liaison': l.id }, x: ancre[0], y: ancre[1], cotes, ecart: 18, zone, bulle });
}

/* ---------------- charges ---------------- */
function force(g, ctx, c) {
  const n = D.noeud(ctx.etude, c.noeud), px = xPix(n.x), y = geo.yP, num = D.numero(ctx.etude, c.noeud);
  const bulle = D.bulleCharge(ctx.etude, c, D.nomsCouleurs(affichage.reg));
  const k = svg('g', { class: 'objet', 'data-charge': c.id, 'data-bulle': bulle }, g);
  const cotes = px > geo.W * 0.8 ? 'gdh' : 'dgh', deja = { classe: 'valeurCharge', donnees: { 'data-charge': c.id }, bulle, cotes };
  if (c.Fy) {
    const bas = c.Fy < 0;
    svg('line', { x1: px, y1: bas ? y - 74 : y - 8, x2: px, y2: bas ? y - 8 : y - 74, class: 'charge epais', 'marker-end': 'url(#fCharge)' }, k);
    plan.rect([px - st.pointe / 2, y - 76, px + st.pointe / 2, y - 4]);
    const v = ctx.aff.force.donnee(c.Fy);
    etiquette(1, Object.assign({ texte: st.facile ? 'F' + num + ' = ' + v : v, x: px, y: y - 62, ecart: 8, zone: [px - 4, y - 74, px + 4, y - 20] }, deja));
    svg('rect', { x: px - 10, y: y - 76, width: 20, height: 62, class: 'prise' }, k);
  }
  if (c.Fz) {
    // au-dessus de la poutre (dessous : la liaison) ; à côté de la flèche de Fy s'il y en a une
    const yz = y - 40, xz = c.Fy ? px + 22 : px;
    horizontale(k, xz, yz, 9, c.Fz);
    plan.rect([xz - 11, yz - 11, xz + 11, yz + 11]);
    const v = ctx.aff.force.donnee(c.Fz);
    etiquette(1, Object.assign({ texte: (st.facile ? 'Fz' + num + ' = ' : 'Fz = ') + v, x: xz, y: yz, ecart: 14, zone: [xz - 10, yz - 10, xz + 10, yz + 10] }, deja, { cotes: 'dgh' }));
    svg('circle', { cx: xz, cy: yz, r: 14, class: 'priseCouple' }, k);
  }
  if (c.Mz) {
    const r = 20, trigo = c.Mz > 0;
    svg('path', { d: trigo ? `M${px + r},${y + 6} A${r},${r} 0 1,0 ${px - r},${y + 6}` : `M${px - r},${y + 6} A${r},${r} 0 1,1 ${px + r},${y + 6}`, class: 'charge epais', 'marker-end': 'url(#fCharge)' }, k);
    plan.rect([px - r - 4, y - r - 4, px + r + 4, y + 10]);
    const v = ctx.aff.moment.donnee(c.Mz);
    etiquette(1, Object.assign({ texte: st.facile ? 'couple ' + v : v, x: px, y: y - 30, ecart: 10, zone: [px - 22, y - 22, px + 22, y + 4] }, deja));
    svg('circle', { cx: px, cy: y, r: r + 5, class: 'priseCouple' }, k);
  }
}
function repartitions(g, ctx) {
  const e = ctx.etude, rep = e.charges.filter(c => c.type === 'uniforme' || c.type === 'lineaire');
  // charge variable, travée par travée : bande en tirets sur toute la poutre
  if (e.alternance) rep.push({ type: 'uniforme', id: 'alternance', variable: true, origine: e.noeuds[0].id, extremite: e.noeuds[e.noeuds.length - 1].id, p1: e.alternance.q, p2: e.alternance.q });
  const niv = [];
  rep.forEach(c => {
    const a = D.numero(e, c.origine), b = D.numero(e, c.extremite);
    let n = 0;
    while (niv[n] && niv[n].some(([u, v]) => a < v && b > u)) n++;
    (niv[n] = niv[n] || []).push([a, b]);
    c._niveau = n;
  });
  const dispo = geo.yP - 44, pas = Math.min(st.facile ? 56 : 62, dispo / Math.max(1, niv.length)), h = Math.max(12, pas - 20);
  let pmax = 0;
  rep.forEach(c => { pmax = Math.max(pmax, Math.abs(c.p1), Math.abs(c.p2)); });
  rep.forEach(c => {
    const bulle = c.variable ? 'flèches en tirets : charge variable q = ' + ctx.aff.repartie.donnee(c.p1) + ', placée ou non sur chaque travée' : D.bulleCharge(e, c, D.nomsCouleurs(affichage.reg)), k = svg('g', { class: 'objet', 'data-charge': c.id, 'data-bulle': bulle }, g);
    const xa = xPix(D.noeud(e, c.origine).x), xb = xPix(D.noeud(e, c.extremite).x);
    const base = geo.yP - 8 - c._niveau * pas;
    const ha = h * Math.abs(c.p1) / pmax, hb = h * Math.abs(c.p2) / pmax;
    const sgn = p => (p > 0 ? 1 : -1);
    svg('path', { d: `M${xa},${base} L${xa},${base - ha} L${xb},${base - hb} L${xb},${base} z`, class: 'zoneCharge' + (c.variable ? ' variable' : '') }, k);
    const nb = Math.max(1, Math.round((xb - xa) / (st.facile ? 48 : 34)));
    for (let i = 0; i <= nb; i++) {
      const t = i / nb, p = c.p1 + (c.p2 - c.p1) * t, x = xa + (xb - xa) * t;
      const haut = base - (ha + (hb - ha) * t);
      if (base - haut < 6) continue;
      if (c.dir === 'horizontale') { if (base - haut >= 12) horizontale(k, x, (base + haut) / 2, Math.min(6, (base - haut) / 2 - 1), p); continue; }
      const cl = 'charge' + (c.variable ? ' variable' : '');
      svg('line', sgn(p) < 0 ? { x1: x, y1: haut, x2: x, y2: base, class: cl, 'marker-end': 'url(#fCharge)' }
        : { x1: x, y1: base, x2: x, y2: haut, class: cl, 'marker-end': 'url(#fCharge)' }, k);
    }
    const t = c.variable ? 'q variable ' + ctx.aff.repartie.donnee(c.p1) + ', travée par travée' : (c.dir ? D.DIRECTIONS[c.dir].p + ' ' : '') + (c.type === 'uniforme' ? ctx.aff.repartie.donnee(c.p1) : 'de ' + ctx.aff.repartie.donnee(c.p1) + ' à ' + ctx.aff.repartie.donnee(c.p2));
    const yt = base - Math.max(ha, hb);
    plan.rect([xa - st.pointe / 2, yt - 1, xb + st.pointe / 2, base + 2]);
    etiquette(1, { texte: st.facile && !c.variable ? (c.type === 'uniforme' ? 'charge répartie ' : 'charge linéaire ') + t : t, court: st.facile ? t : undefined, classe: 'valeurCharge', donnees: { 'data-charge': c.id }, bulle, x: (xa + xb) / 2, y: yt, cotes: 'hdg', zone: [xa, yt, xb, base],
      candidats: (l, h) => [0.5, 0.35, 0.65, 0.2, 0.8].map(q => [xa + (xb - xa) * q - l / 2, yt - h - 3]) });
    svg('rect', { x: xa, y: base - Math.max(ha, hb) - 18, width: Math.max(1, xb - xa), height: Math.max(ha, hb) + 14, class: 'prise' }, k);
    delete c._niveau;
  });
}
/** Charge perpendiculaire au dessin : ⊙ vers toi (+z), ⊗ en s'éloignant (−z). */
function horizontale(k, x, y, r, sens) {
  svg('circle', { cx: x, cy: y, r, class: 'charge epais' }, k);
  if (sens > 0) svg('circle', { cx: x, cy: y, r: Math.max(1.5, r / 4), class: 'remplCharge' }, k);
  else { const q = r * 0.62; svg('path', { d: 'M' + (x - q) + ',' + (y - q) + 'L' + (x + q) + ',' + (y + q) + 'M' + (x + q) + ',' + (y - q) + 'L' + (x - q) + ',' + (y + q), class: 'charge' }, k); }
}
/** Flèche simple (trait et pointe pleine), pour l'encart Coupe. */
function flecheSimple(g, x1, y1, x2, y2, trait, pointe) {
  const n = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / n, uy = (y2 - y1) / n, p = 9;
  svg('line', { x1, y1, x2: x2 - ux * p * 0.8, y2: y2 - uy * p * 0.8, class: trait }, g);
  svg('path', { d: 'M' + x2 + ',' + y2 + 'L' + (x2 - ux * p - uy * p / 2) + ',' + (y2 - uy * p + ux * p / 2) + 'L' + (x2 - ux * p + uy * p / 2) + ',' + (y2 - uy * p - ux * p / 2) + 'z', class: pointe }, g);
}
/** Encart « Coupe » : la section inclinée de α, la verticale ; dans les résultats, la direction de la flèche. */
function encartCoupe(g, ctx, Hzone) {
  // plus petit au-dessus d'un diagramme ; en haut à droite (sous le poids propre), sinon dans un autre coin
  const e = ctx.etude, def = e.section, car = M.section(def), a = e.orientation || 0, res = ctx.vue !== 'modele', ht = st.txt * 1.5;
  const T0 = res ? (st.facile ? 118 : 104) : (st.facile ? 150 : 128), W = geo.W;
  let q = null, T = 0;
  // zone étroite (texte agrandi, panneau ouvert) : l'encart rapetisse avant de renoncer
  for (const k of [1, 0.8, 0.66]) {
    T = Math.min(T0 * k, W * 0.3);
    q = plan.placer(T, T + ht, [[W - T - 6, 30], [6, 4], [6, 30], [W - T - 6, 4], [6, Hzone - T - ht - 6], [W - T - 6, Hzone - T - ht - 6]]);
    if (q) break;
  }
  if (!q) return;
  const d = ctx.res && ctx.res.etat === 'ok' ? ctx.res.deviee : null, avecF = d && d.fleche.angle !== null && ctx.vue !== 'modele';
  // axes principaux inclinés (cornière) : θ en radians, compté de y vers z
  const thp = M.axesPrincipaux(car.Iz, car.Iy || car.Iz, car.Iyz || 0).theta;
  const bulle = 'encart Coupe : section ' + (a ? 'inclinée de ' + D.fr(a) + '° par rapport à la verticale' : 'droite') + (thp ? ' ; axes principaux 1 et 2 inclinés de ' + D.frCourt(Math.abs(thp * 180 / Math.PI), 3) + '° par rapport aux axes y et z (tirets et points)' : '') + (avecF ? ' ; flèche inclinée de ' + D.frCourt(Math.abs(d.fleche.angle), 3) + '° par rapport à la verticale' : '');
  const k = svg('g', { class: 'encartCoupe', 'data-bulle': bulle }, g);
  svg('rect', { x: q.x, y: q.y, width: T, height: T + ht, class: 'fondEncart' }, k);
  texteSvg(k, q.x + 6, q.y + st.txt * 1.1, (T >= 100 ? 'Coupe' + (a ? ', ' : '') : '') + (a ? 'α = ' + D.fr(a) + '°' : (T >= 100 ? '' : 'Coupe')), { class: 'discret' });
  // croquis de la section (repère 180 × 180), sans ses textes, tourné de α autour de G
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  c.setAttribute('x', q.x); c.setAttribute('y', q.y + ht); c.setAttribute('width', T); c.setAttribute('height', T);
  croquisSection(c, def, car);
  c.querySelectorAll('text').forEach(t => t.remove());
  const axeH = [...c.querySelectorAll('.axeSection')].find(l => l.getAttribute('y1') === l.getAttribute('y2')), axeV = [...c.querySelectorAll('.axeSection')].find(l => l.getAttribute('x1') === l.getAttribute('x2'));
  const gx = axeV ? +axeV.getAttribute('x1') : 90, gy = axeH ? +axeH.getAttribute('y1') : 90;
  const tourne = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  tourne.setAttribute('transform', 'rotate(' + a + ' ' + gx + ' ' + gy + ')');
  [...c.childNodes].forEach(n => tourne.appendChild(n));
  c.appendChild(tourne);
  k.appendChild(c);
  // en coordonnées de l'encart : G, verticale, axes y et z de la section
  const s = T / 180, X = q.x + gx * s, Y = q.y + ht + gy * s, r = 70 * s, ar = a * Math.PI / 180;
  svg('line', { x1: X, y1: q.y + ht + 4, x2: X, y2: q.y + ht + T - 4, class: 'verticale' }, k);
  // « verticale » en haut, du côté où l'axe y ne penche pas ; noms des axes gardés dans l'encart
  // s'il n'a pas la place en haut, il passe en bas, de l'autre côté
  const lv = largeur('verticale', st.facile ? 13 : 11), placeHaut = a >= 0 ? X - 3 - q.x >= lv + 2 : q.x + T - X - 3 >= lv + 2;
  if (placeHaut) texteSvg(k, a >= 0 ? X - 3 : X + 3, q.y + ht + st.petit + 2, 'verticale', { class: 'discret petit', 'text-anchor': a >= 0 ? 'end' : 'start' });
  else texteSvg(k, a >= 0 ? X + 3 : X - 3, q.y + ht + T - 5, 'verticale', { class: 'discret petit', 'text-anchor': a >= 0 ? 'start' : 'end' });
  const dans = (x, y) => [Math.max(q.x + 4, Math.min(q.x + T - 10, x)), Math.max(q.y + ht + 12, Math.min(q.y + ht + T - 4, y))];
  texteSvg(k, ...dans(X + Math.sin(ar) * r + 5, Y - Math.cos(ar) * r + 4), 'y', { class: 'discret' });
  texteSvg(k, ...dans(X + Math.cos(ar) * r + 2, Y + Math.sin(ar) * r - 5), 'z', { class: 'discret' });
  if (thp) [[ar + thp, '1'], [ar + thp + Math.PI / 2, '2']].forEach(([b, nom]) => {
    // traits un peu plus courts que les axes y, z ; nom au bout, du côté extérieur (jamais sur le trait)
    const u = Math.sin(b) * r * 0.8, w = -Math.cos(b) * r * 0.8;
    svg('line', { x1: X - u, y1: Y - w, x2: X + u, y2: Y + w, class: 'axePrincipal' }, k);
    const [tx, ty] = dans(X + u + (u < 0 ? -3 : 3), Y + w + (w < 0 ? 0 : 10));
    texteSvg(k, Math.max(q.x + 12, tx), ty, nom, { class: 'discret petit', 'text-anchor': u < 0 ? 'end' : 'start' });
  });
  if (avecF) {
    // direction de la flèche totale (repère de l'encart : z à droite, y vers le haut)
    const n = Math.hypot(d.fleche.horizontale, d.fleche.verticale) || 1, L = 62 * s;
    flecheSimple(k, X, Y, X + d.fleche.horizontale / n * L, Y - d.fleche.verticale / n * L, 'flecheCoupe', 'remplCourbe');
    texteSvg(k, ...dans(X + d.fleche.horizontale / n * L + (d.fleche.horizontale >= 0 ? 4 : -14), Y - d.fleche.verticale / n * L + 14), 'f', { class: 'valeurFleche' });
  }
}
function poidsPropre(g, ctx, c) {
  const bulle = D.bulleCharge(ctx.etude, c, D.nomsCouleurs(affichage.reg)), k = svg('g', { class: 'objet', 'data-charge': c.id, 'data-bulle': bulle }, g), x = geo.W - 14;
  const t = 'Poids propre' + (c.coef !== undefined && c.coef !== 1 ? ' × ' + D.fr(c.coef) : '') + ', g = ' + D.fr(ctx.etude.g) + ' m/s²', l = largeur(t, st.txt);
  texteSvg(k, x, 20, t, { class: 'valeurCharge', 'text-anchor': 'end' });
  svg('rect', { x: x - l, y: 4, width: l + 4, height: 24, class: 'prise' }, k);
  plan.rect([x - l, 4, x + 4, 26]);
}

/** Cas de charges ou combinaison affiché (menu Outils), en haut à gauche : jamais caché. */
function etiquetteChargement(g, ctx) {
  // une combinaison (ELU, ELS…) est encadrée, en couleur de réaction, et son nom le dit : jamais la couleur seule
  const combi = !!D.combinaisonAffichee(ctx.etude);
  const t = (combi ? 'Combinaison : ' : 'Chargement : ') + D.nomChargement(ctx.etude), l = largeur(t, st.txt);
  if (combi) svg('rect', { x: 8, y: 3, width: l + 12, height: 25, class: 'cadreCombinaison' }, g);
  texteSvg(g, 14, 20, t, { class: combi ? 'valeurCombinaison' : 'valeurCharge', id: 'nomChargement', 'data-bulle': 'texte : ' + (combi ? 'combinaison de cas, calculée par le logiciel' : 'cas de charges seul') + ', affiché et calculé (menu Outils, Cas de charges et combinaisons)' });
  plan.rect([6, 2, 22 + l, 29]);
}

/* ---------------- diagrammes ---------------- */
/** Motif de chaque courbe : en lecture facilitée, jamais la couleur seule. */
const TIRETS = { deformee: '', pente: '16 6 2 6', T: '14 8', Mf: '0.1 8', sSup: '24 8', sInf: '16 6 2 6 2 6', w: '6 5', f: '20 6 6 6', Tz: '8 4', My: '0.1 12', sDev: '36 8' };
function diagramme(s, ctx, haut, H, seul) {
  // flèche totale (toujours positive) : tracée vers le bas, comme une déformée
  const v = VUES[ctx.vue], sgn = v.versLeBas ? -1 : 1, ech = ctx.res.echantillons, ys = sgn > 0 ? ech[v.cle] : ech[v.cle].map(q => -q), a = ctx.aff[v.aff];
  const e0 = ctx.res.extrema[v.cle], ext = sgn > 0 ? e0 : { max: -e0.min, min: -e0.max, xmax: e0.xmin, xmin: e0.xmax };
  const g = svg('g', { id: 'gDiagramme' }, s), noms = D.nomsCouleurs(affichage.reg), bulle = D.bulleCourbe(ctx.vue, noms);
  const bas = seul ? H - 2 * st.pastille - 8 : H - 4;
  const y0 = haut + (st.facile ? 60 : 54), y1 = bas - 30;
  let mn = Math.min(0, ext.min), mx = Math.max(0, ext.max);
  // enveloppe de la charge variable placée travée par travée
  const alt = ctx.res.alternance && !ctx.res.deviee && ['Mf', 'T', 'v'].includes(v.cle) && ctx.vue !== 'iso' ? ctx.res.alternance.env : null;
  const envH = alt ? alt.max[v.cle].map(q => sgn * q) : null, envB = alt ? alt.min[v.cle].map(q => sgn * q) : null;
  if (alt) { mn = Math.min(mn, ...envH, ...envB); mx = Math.max(mx, ...envH, ...envB); }
  const limites = lignesLimites(ctx, v, ext);
  limites.forEach(l => { mn = Math.min(mn, l.q); mx = Math.max(mx, l.q); });
  if (mx - mn < 1e-30) { mx = 1; mn = -1; }
  const Y = q => y1 - (y1 - y0) * (q - mn) / (mx - mn);
  const p = D.creerPlan([4, haut + st.txt * 1.6 + 6, geo.W - 4, bas], 2);
  if (!seul) svg('line', { x1: 12, y1: haut, x2: geo.W - 12, y2: haut, class: 'separateur' }, g);
  const nv = nomVue(ctx.vue, ctx.res), titres = [nv + ' – ' + v.grandeur + ' (' + a.nom + ')', nv + ' (' + a.nom + ')', v.grandeur + ' (' + a.nom + ')'];
  texteSvg(g, 16, haut + 6 + st.txt, titres.find(q => largeur(q, st.txt, true) <= geo.W - 24) || titres[2], { class: 'titreDiagramme' });
  let d = '', avant = null;
  for (let i = 0; i < ech.x.length; i++) {
    const q = [xPix(ech.x[i]), Y(ys[i])];
    d += (i ? 'L' : 'M') + q[0].toFixed(2) + ',' + q[1].toFixed(2);
    if (avant && (i % 2 === 0 || Math.abs(q[1] - avant[1]) > 6)) { p.segment(avant[0], avant[1], q[0], q[1], 4); avant = q; } else if (!avant) avant = q;
  }
  if (!DEFORMEES.includes(ctx.vue)) svg('path', { d: `M${geo.X0},${Y(0)}` + d.replace('M', 'L') + `L${geo.X1},${Y(0)}z`, class: 'aire' }, g);
  svg('line', { x1: geo.X0, y1: Y(0), x2: geo.X1, y2: Y(0), class: 'zero' }, g);
  p.segment(geo.X0, Y(0), geo.X1, Y(0), 3);
  texteSvg(g, geo.X0 - 8, Y(0) + st.petit * 0.35, '0', { class: 'discret', 'text-anchor': 'end' });
  p.rect([geo.X0 - 22, Y(0) - 9, geo.X0 - 4, Y(0) + 9]);
  if (st.quadrillage) ctx.etude.noeuds.forEach(n => svg('line', { x1: xPix(n.x), y1: Y(0) - 4, x2: xPix(n.x), y2: Y(0) + 4, class: 'axe' }, g));
  svg('path', Object.assign({ d, class: 'courbe', 'data-bulle': bulle }, st.facile && TIRETS[ctx.vue] ? { 'stroke-dasharray': TIRETS[ctx.vue], 'stroke-linecap': ctx.vue === 'Mf' || ctx.vue === 'My' ? 'round' : 'butt' } : {}), g);
  svg('path', { d, class: 'priseCourbe', 'data-bulle': bulle }, g);
  if (alt) {
    const chemin = l => alt.x.map((x, i) => (i ? 'L' : 'M') + xPix(x).toFixed(2) + ',' + Y(l[i]).toFixed(2)).join('');
    const be = 'tirets : enveloppe de ' + v.nom.toLowerCase() + ', charge variable q placée travée par travée (en haut le plus grand, en bas le plus petit)';
    [envH, envB].forEach(l => { svg('path', { d: chemin(l), class: 'enveloppe', 'data-bulle': be }, g); svg('path', { d: chemin(l), class: 'priseCourbe', 'data-bulle': be }, g); });
    const te = 'Tirets : enveloppe, q travée par travée', yte = haut + 6 + st.txt * 2.3;
    texteSvg(g, 16, yte, te, { class: 'discret' }); p.rect([12, yte - st.txt, 20 + largeur(te, st.petit || st.txt), yte + 4]);
  }
  if (seul) {
    let px0 = -Infinity;
    ctx.etude.noeuds.forEach((n, i) => {
      const px = xPix(n.x);
      if (px - px0 < 2 * st.pastille + 2) return;
      px0 = px;
      const gn = svg('g', { class: 'noeud', 'data-noeud': n.id, 'data-bulle': D.bulleNoeud(ctx.etude, n, noms) }, g);
      svg('circle', { cx: px, cy: H - st.pastille - 3, r: st.pastille, class: 'pastille' }, gn);
      texteSvg(gn, px, H - st.pastille - 3 + st.txt * 0.35, i + 1, { class: 'numero', 'text-anchor': 'middle' });
    });
  }
  // valeurs extrêmes et leur position
  const ref = Math.max(Math.abs(ext.max), Math.abs(ext.min)), nul = ref <= 1e-12;
  const marques = [];
  if (!nul && ext.max > 1e-6 * ref) marques.push(['max', ext.max, ext.xmax, -1]);
  if (!nul && ext.min < -1e-6 * ref) marques.push(['min', ext.min, ext.xmin, 1]);
  marques.forEach(([, val, x]) => {
    const px = xPix(x), py = Y(val);
    svg('line', { x1: px, y1: Y(0), x2: px, y2: py, class: 'pointille' }, g);
    svg('circle', { cx: px, cy: py, r: st.facile ? 6 : 4.5, class: 'extreme' }, g);
    p.segment(px, Y(0), px, py, 2); p.rect([px - 7, py - 7, px + 7, py + 7]);
  });
  // tirets longs + texte : la limite ne repose jamais sur la seule couleur
  const legendesLimite = [];
  limites.forEach(l => {
    const xa = xPix(l.x0), xb = xPix(l.x1), py = Y(l.q);
    svg('line', { x1: xa, y1: py, x2: xb, y2: py, class: 'limite', 'data-bulle': l.bulle }, g);
    svg('line', { x1: xa, y1: py, x2: xb, y2: py, class: 'priseCourbe', 'data-bulle': l.bulle }, g);
    p.segment(xa, py, xb, py, 3);
    if (!l.texte) return;
    // place libre près du trait (au-dessus pour une limite haute, en dessous pour une basse) ; sinon légende en haut du diagramme
    const t = l.texte, ht = st.facile ? 19 : 16, lt = largeur(t, ht - 4, true) + 6, haut1 = l.q >= 0 ? py - ht - 3 : py + 3, haut2 = l.q >= 0 ? py + 3 : py - ht - 3;
    const xs = [xb - lt - 4, xa + 4, (xa + xb - lt) / 2], q = p.placer(lt, ht, xs.map(x => [x, haut1]).concat(xs.map(x => [x, haut2])));
    if (q) texteSvg(g, q.x + 3, q.y + ht - 4, t, { class: 'limiteTexte' });
    else legendesLimite.push('Tirets longs : ' + t);
  });
  legendesLimite.forEach((t, i) => {
    const yl = haut + 6 + st.txt * (2.3 + 1.2 * i + (alt ? 1.2 : 0));
    texteSvg(g, 16, yl, t, { class: 'limiteTexte' }); p.rect([12, yl - st.txt, 20 + largeur(t, st.petit || st.txt, true), yl + 4]);
  });
  const couche = svg('g', { id: 'gTextesDiagramme' }, g);
  marques.forEach(([nom, val, x, sens]) => {
    const px = xPix(x), py = Y(val), t = (sgn > 0 ? nom : (nom === 'min' ? 'max' : 'min')) + ' = ' + a.txt(sgn * val) + ' à x = ' + ctx.aff.x.txt(x);
    poserEtiquette({ plan: p, couche, texte: t, court: a.txt(val), classe: 'valeurExtreme', gras: true, x: px, y: py, cotes: sens < 0 ? 'hbdg' : 'bhdg', zone: [px - 8, py - 8, px + 8, py + 8], ecart: 9, nb: 16, donnees: { 'data-bulle': 'valeur ' + (nom === 'max' ? 'maximale' : 'minimale') + ' : ' + a.txt(val) + ' à x = ' + ctx.aff.x.txt(x) },
      candidats: (l, h) => [[Math.max(6, Math.min(geo.W - l - 6, px - l / 2)), sens < 0 ? py - h - 9 : py + 9]] });
  });
  // signes écrits dans les zones positives et négatives
  if (st.facile && !DEFORMEES.includes(ctx.vue) && ctx.vue !== 'sDev' && !nul) D.zonesDeSigne(ech, v.cle, ext.max, ext.min).forEach(z => {
    const c = [];
    [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8].forEach(q => { const x = z.a + (z.b - z.a) * q, yc = Y(ctx.res.valeur(x)[v.cle]), ym = (Y(0) + yc) / 2; c.push([xPix(x) - 10, ym - 13], [xPix(x) - 10, Y(0) + (z.signe > 0 ? -29 : 4)]); });
    const q = p.placer(20, 26, c);
    if (q) texteSvg(couche, q.x + 10, q.y + 20, z.signe > 0 ? '+' : '−', { class: 'signe', 'text-anchor': 'middle' });
  });
  if (nul) couper('Grandeur nulle sur toute la poutre', geo.W - 20, st.petit).forEach((l, i) => texteSvg(g, geo.W / 2, (y0 + y1) / 2 - 10 + 18 * i, l, { class: 'discret', 'text-anchor': 'middle' }));
  geo.diag = { haut, y0, y1, Y: sgn > 0 ? Y : q => Y(-q), cle: v.cle, aff: a, grandeur: v.grandeur };
  const guide = svg('g', { id: 'guide', visibility: 'hidden' }, g);
  svg('line', { id: 'guideLigne', y1: haut + 30, y2: bas, class: 'guide' }, guide);
  svg('circle', { id: 'guidePoint', r: st.facile ? 6 : 4, class: 'guidePoint' }, guide);
  svg('rect', { id: 'guideFond', class: 'fond', y: haut + (st.facile ? 27 : 4), height: st.txt * 1.5, x: 0, width: 0 }, guide);
  svg('text', { id: 'guideTexte', y: haut + (st.facile ? 43 : 19), class: 'guideTexte', 'text-anchor': 'end', x: geo.W - 16 }, guide);
}
/**
 * Lignes de limite d'un diagramme, en valeurs affichées : ±contrainte limite sur σ sup, σ inf et |σ| max ;
 * −L/n sur chaque travée et console pour la déformée et la flèche totale. Une limite trop loin des valeurs (plus de 3 fois) n'est pas tracée.
 */
function lignesLimites(ctx, v, ext) {
  const e = ctx.etude, r = ctx.res, a = ctx.aff[v.aff], pic = Math.max(Math.abs(ext.max), Math.abs(ext.min)), l = [];
  if (pic <= 1e-12) return l;
  const x0 = e.noeuds[0].x, x1 = e.noeuds[e.noeuds.length - 1].x;
  if (['sSup', 'sInf', 'sDev'].includes(ctx.vue) && !(r.deviee && r.deviee.materiaux)) {
    const c = D.contrainteLimite(e), sym = c.nom === 'contrainte admissible' ? 'σ adm' : 'fy';
    if (!(c.valeur > 0) || c.valeur > 3 * pic) return l;
    if (ext.max > 0) l.push({ q: c.valeur, x0, x1, texte: sym + ' = ' + a.txt(c.valeur), bulle: 'tirets longs : ' + c.nom + ' ' + a.txt(c.valeur) });
    if (ext.min < 0) l.push({ q: -c.valeur, x0, x1, texte: sym + ' = ' + a.txt(-c.valeur), bulle: 'tirets longs : ' + c.nom + ' ' + a.txt(-c.valeur) + ' (compression)' });
  }
  if ((ctx.vue === 'deformee' && !r.deviee) || ctx.vue === 'f') {
    const s = D.segmentsFlecheAdmissible(e, e.flecheAdm);
    if (!s.length || Math.max(...s.map(q => q.admissible)) > 3 * pic) return l;
    s.forEach((q, i) => l.push({ q: -q.admissible, x0: q.x0, x1: q.x1, texte: i === s.length - 1 || q.L >= (x1 - x0) / 3 ? 'L/' + e.flecheAdm + ' = ' + a.txt(q.admissible) : '',
      bulle: 'tirets longs : flèche admissible L/' + e.flecheAdm + ' de la ' + q.type + ' (' + ctx.aff.x.txt(q.L) + ') = ' + a.txt(q.admissible) }));
  }
  return l;
}
/** Nom court d'une section (« IPE 240 », « Rectangle 75 × 225 »). */
function nomCourt(s) { return M.section(s).description.split(' (')[0].split(',')[0].replace(/(\d)\.(\d)/g, '$1,$2'); }

/* ---------------- carte des contraintes σ(x, y) ---------------- */
const BANDES = 4; // bandes de chaque signe
function carte(s, ctx, haut, H, seul) {
  const e = ctx.etude, res = ctx.res, a = ctx.aff.contrainte, g = svg('g', { id: 'gDiagramme' }, s);
  const bas = seul ? H - 2 * st.pastille - 8 : H - 4, legende = st.txt * 1.5 + 6, y0 = haut + st.txt * 1.6 + 14, y1 = bas - legende - 8;
  if (!seul) svg('line', { x1: 12, y1: haut, x2: geo.W - 12, y2: haut, class: 'separateur' }, g);
  texteSvg(g, 16, haut + 6 + st.txt, 'Carte des contraintes – σ (' + a.nom + ')', { class: 'titreDiagramme' });
  const sm = res.sigmaMax || 1, parties = D.partiesSection(e), hmax = Math.max(...parties.map(p => { const q = M.section(p.section); return q.vsup + q.vinf; })), ech = Math.max(20, Math.min(y1 - y0 - 2 * (st.txt * 1.25 + 14), 150)) / hmax, ym = (y0 + y1) / 2;
  const NX = 400, chemins = {}, x0 = geo.xA, x1 = geo.xB;
  for (let i = 0; i < NX; i++) {
    const xa = x0 + (x1 - x0) * i / NX, xb = x0 + (x1 - x0) * (i + 1) / NX, xm = (xa + xb) / 2, k = Math.max(0, e.noeuds.findIndex(n => n.x > xm) - 1), q = M.section(D.sectionElement(e, k));
    const Mf = res.valeur(xm).Mf, haute = (q.vsup + q.vinf) * ech, yG = ym - haute / 2 + q.vsup * ech, pas = Math.abs(Mf) > 1e-9 * sm * q.Iz ? sm / BANDES * q.Iz / Math.abs(Mf) : Infinity;
    // limites exactes des bandes : y = k · (σmax / n) · Iz / |Mf|, de part et d'autre de la fibre neutre
    [[-1, q.vsup], [1, q.vinf]].forEach(([cote, v]) => {
      for (let b = 1; b <= BANDES && (b - 1) * pas < v; b++) {
        const y0b = yG + cote * (b - 1) * pas * ech, y1b = yG + cote * Math.min(v, b * pas) * ech, traction = (cote < 0) === (Mf < 0), cle = pas === Infinity ? 0 : (traction ? b : -b);
        chemins[cle] = (chemins[cle] || '') + 'M' + xPix(xa).toFixed(1) + ',' + y0b.toFixed(1) + 'H' + (xPix(xb) + 0.3).toFixed(1) + 'V' + y1b.toFixed(1) + 'H' + xPix(xa).toFixed(1) + 'z';
      }
    });
  }
  Object.keys(chemins).forEach(b => svg('path', { d: chemins[b], class: 'bande b' + (b < 0 ? 'c' : 't') + Math.abs(b), 'data-bulle': +b === 0 ? 'contrainte nulle' : (b > 0 ? 'traction' : 'compression') + ', de ' + a.txt(sm * (Math.abs(b) - 1) / BANDES) + ' à ' + a.txt(sm * Math.abs(b) / BANDES) }, g));
  // contour et fibre neutre
  parties.forEach(p => {
    const q = M.section(p.section), xa = xPix(e.noeuds[p.a - 1].x), xb = xPix(e.noeuds[p.b - 1].x), h = (q.vsup + q.vinf) * ech, yG = ym - h / 2 + q.vsup * ech;
    svg('rect', { x: xa, y: ym - h / 2, width: xb - xa, height: h, class: 'contourCarte' }, g);
    svg('line', { x1: xa, y1: yG, x2: xb, y2: yG, class: 'fibreNeutre', 'data-bulle': 'fibre neutre : contrainte nulle' }, g);
  });
  // extrêmes écrits (jamais la couleur seule)
  const ext = res.extrema, p = D.creerPlan([4, haut + st.txt + 10, geo.W - 4, y1 + 6], 2), couche = svg('g', { id: 'gTextesDiagramme' }, g);
  parties.forEach(q => { const z = M.section(q.section), h = (z.vsup + z.vinf) * ech; p.rect([xPix(e.noeuds[q.a - 1].x), ym - h / 2, xPix(e.noeuds[q.b - 1].x), ym + h / 2]); });
  const marques = [];
  [['sSup', -1], ['sInf', 1]].forEach(([k, cote]) => { const v = ext[k].abs; if (Math.abs(v.val) > 1e-6 * sm) marques.push([v, cote]); });
  marques.forEach(([v, cote]) => {
    // à un changement de section, la partie concernée est celle où la contrainte est atteinte
    const px = xPix(v.x), kn = e.noeuds.findIndex(n => Math.abs(n.x - v.x) < 1e-9), cle = cote < 0 ? 'sSup' : 'sInf', aGauche = kn > 0 && (kn === e.noeuds.length - 1 || Math.abs(res.valeur(v.x, 'g')[cle]) >= Math.abs(res.valeur(v.x, 'd')[cle]) - 1e-9 * sm);
    const q = M.section(D.sectionElement(e, kn >= 0 ? (aGauche ? kn - 1 : kn) : e.noeuds.findIndex(n => n.x > v.x) - 1)), h = (q.vsup + q.vinf) * ech, py = ym + cote * h / 2;
    svg('circle', { cx: px, cy: py, r: st.facile ? 6 : 4.5, class: 'extreme' }, g); p.rect([px - 7, py - 7, px + 7, py + 7]);
    const t = (v.val > 0 ? 'traction ' : 'compression ') + a.txt(v.val);
    poserEtiquette({ plan: p, couche, texte: t, court: a.txt(v.val), classe: 'valeurExtreme', gras: true, x: px, y: py, zone: [px - 3, py + cote * 9 - 1, px + 3, py + cote * 9 + 1], cotes: cote < 0 ? 'hgd' : 'bgd', ecart: 12, nb: 16, pas: 6 });
  });
  // légende : bandes nommées
  const noms = [['bc', 'compression'], ['bt', 'traction']], lb = Math.min(22, (geo.W - 40) / 2 / (BANDES + 6)), yL = y1 + 10;
  let x = 16;
  const complet = nom => nom + ' jusqu\'à ' + a.txt(sm), long = 32 + 2 * BANDES * lb + noms.reduce((q, [, nom]) => q + largeur(complet(nom), st.txt) + 24, 0) <= geo.W;
  noms.forEach(([c, nom]) => {
    for (let b = 1; b <= BANDES; b++) { svg('rect', { x, y: yL, width: lb, height: st.txt, class: 'bande ' + c + b }, g); x += lb; }
    const t = long ? complet(nom) : nom;
    texteSvg(g, x + 6, yL + st.txt * 0.85, t, { class: 'discret' }); x += largeur(t, st.petit) + 18;
  });
  if (seul) e.noeuds.forEach((n, i) => {
    const gn = svg('g', { class: 'noeud', 'data-noeud': n.id }, g);
    if (i && xPix(n.x) - xPix(e.noeuds[i - 1].x) < 2 * st.pastille + 2) return;
    svg('circle', { cx: xPix(n.x), cy: H - st.pastille - 3, r: st.pastille, class: 'pastille' }, gn); texteSvg(gn, xPix(n.x), H - st.pastille - 3 + st.txt * 0.35, i + 1, { class: 'numero', 'text-anchor': 'middle' });
  });
}

/** Lecture au survol du diagramme. */
export function lireSurvol(ctx, px, py) {
  const d = geo.diag, gu = $('#guide');
  if (!d || !gu) return;
  if (py < d.haut || px < geo.X0 - 10 || px > geo.X1 + 10) { gu.setAttribute('visibility', 'hidden'); return; }
  const x = Math.max(geo.xA, Math.min(geo.xB, xReel(px)));
  const v = ctx.res.valeur(x)[d.cle];
  gu.setAttribute('visibility', 'visible');
  $('#guideLigne').setAttribute('x1', xPix(x)); $('#guideLigne').setAttribute('x2', xPix(x));
  $('#guidePoint').setAttribute('cx', xPix(x)); $('#guidePoint').setAttribute('cy', d.Y(v));
  const texte = 'x = ' + ctx.aff.x.txt(x) + ' ; ' + d.grandeur + ' = ' + d.aff.txt(v), l = largeur(texte, st.txt);
  $('#guideTexte').textContent = texte;
  $('#guideFond').setAttribute('x', geo.W - 14 - l); $('#guideFond').setAttribute('width', l);
}
