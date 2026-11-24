/* =====================================================================
   Interface – zone de dessin : poutre, nœuds, liaisons, charges, et
   diagrammes (déformée, pente, T, Mf, contraintes).
   ===================================================================== */
import { $, svg, texteSvg } from './base.js';

export const VUES = {
  deformee: { nom: 'Déformée', cle: 'v', grandeur: 'v', aff: 'fleche' },
  pente: { nom: 'Pente', cle: 'th', grandeur: 'θ', aff: 'pente' },
  T: { nom: 'Effort tranchant', cle: 'T', grandeur: 'Ty', aff: 'force' },
  Mf: { nom: 'Moment fléchissant', cle: 'Mf', grandeur: 'Mfz', aff: 'moment' },
  sSup: { nom: 'Contrainte, fibre supérieure', cle: 'sSup', grandeur: 'σ sup', aff: 'contrainte' },
  sInf: { nom: 'Contrainte, fibre inférieure', cle: 'sInf', grandeur: 'σ inf', aff: 'contrainte' }
};

/** Repères de la dernière mise en page (pour retrouver un nœud ou une abscisse sous la souris). */
export const geo = { X0: 0, X1: 1, xA: 0, xB: 1, yP: 0, W: 0, H: 0, diag: null };
export function xPix(x) { return geo.X0 + (geo.X1 - geo.X0) * (x - geo.xA) / (geo.xB - geo.xA); }
export function xReel(px) { return geo.xA + (geo.xB - geo.xA) * (px - geo.X0) / (geo.X1 - geo.X0); }

/** Dessine tout. ctx = { etude, res, vue, outil, aff }. */
export function dessiner(ctx) {
  const s = $('#dessin');
  s.innerHTML = '';
  // fenêtre trop petite : on dessine plus grand, l'ensemble est réduit à l'affichage
  const cw = Math.max(1, s.clientWidth), ch = Math.max(1, s.clientHeight);
  const k = Math.max(1, 320 / cw, (ctx.vue !== 'modele' && ctx.res.etat === 'ok' ? 390 : 250) / ch);
  const W = cw * k, H = ch * k;
  s.setAttribute('viewBox', `0 0 ${W} ${H}`);
  geo.W = W; geo.H = H; geo.diag = null;
  const e = ctx.etude;
  s.classList.toggle('outil', !!ctx.outil);
  if (e.noeuds.length < 2) {
    texteSvg(s, W / 2, H / 2 - 8, 'Clique sur « Nouvelle étude » pour commencer.', { class: 'grand', 'text-anchor': 'middle' });
    texteSvg(s, W / 2, H / 2 + 20, 'Tu donneras le nombre de nœuds et leurs abscisses.', { class: 'discret', 'text-anchor': 'middle' });
    return;
  }
  const marge = Math.max(66, Math.min(110, W * 0.1));
  geo.X0 = marge; geo.X1 = W - marge;
  geo.xA = e.noeuds[0].x; geo.xB = e.noeuds[e.noeuds.length - 1].x;
  const resultat = ctx.vue !== 'modele' && ctx.res.etat === 'ok';
  const Hs = resultat ? Math.max(230, H * 0.52) : H;
  geo.yP = resultat ? Hs - 126 : H * 0.5;
  definirFleches(s);
  const g = svg('g', { id: 'gPoutre' }, s);
  // étiquettes : dessinées au-dessus du reste, sans se recouvrir
  coucheTexte = svg('g', { id: 'gTextes' });
  places = [];
  e.charges.forEach(c => {
    if (c.type !== 'force') return;
    const px = xPix(D.noeud(e, c.noeud).x);
    if (c.Fy) places.push([px - 6, geo.yP - 76, px + 6, geo.yP]);
    if (c.Mz) places.push([px - 24, geo.yP - 24, px + 24, geo.yP + 8]);
  });
  e.liaisons.forEach(l => { const px = xPix(D.noeud(e, l.noeud).x); places.push([px - 17, geo.yP - 4, px + 17, geo.yP + 34]); });
  repere(g);
  repartitions(g, ctx);
  svg('line', { x1: geo.X0, y1: geo.yP, x2: geo.X1, y2: geo.yP, class: 'poutre' }, g);
  svg('line', { x1: geo.X0, y1: geo.yP, x2: geo.X1, y2: geo.yP, class: 'prisePoutre', 'data-poutre': '1' }, g);
  e.liaisons.forEach(l => liaison(g, ctx, l));
  e.charges.forEach(c => { if (c.type === 'force') force(g, ctx, c); });
  const pp = e.charges.find(c => c.type === 'poids_propre');
  if (pp) poidsPropre(g, ctx, pp);
  noeuds(g, ctx, resultat);
  g.appendChild(coucheTexte);
  if (resultat) diagramme(s, ctx, Hs, H);
}

let places = [], coucheTexte = null;
/** Pose une étiquette à la première position libre. positions : [x, y, ancrage]. */
function etiquette(texte, classe, donnees, positions) {
  const l = texte.length * 6.7 + 6;
  const rects = positions.map(([x, y, a]) => {
    const x0 = a === 'start' ? x - 3 : (a === 'end' ? x - l + 3 : x - l / 2);
    return [x0, y - 12, x0 + l, y + 4];
  });
  const dedans = r => r[0] >= 2 && r[2] <= geo.W - 2 && r[1] >= 2;
  const libre = r => !places.some(p => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1]);
  let i = rects.findIndex(r => dedans(r) && libre(r));
  if (i < 0) i = Math.max(0, rects.findIndex(dedans));
  const r = rects[i];
  places.push(r);
  const k = svg('g', Object.assign({ class: 'objet' }, donnees), coucheTexte);
  svg('rect', { x: r[0], y: r[1], width: l, height: 16, class: 'fond' }, k);
  texteSvg(k, positions[i][0], positions[i][1], texte, { class: classe, 'text-anchor': positions[i][2] });
}
/** Positions possibles de part et d'autre d'un point, de plus en plus haut (ou bas si pas > 0). */
function autour(px, y, dx, pas, n) {
  const p = [];
  for (let i = 0; i < n; i++) p.push([px + dx, y + i * pas, 'start'], [px - dx, y + i * pas, 'end']);
  return p;
}
function definirFleches(s) {
  const d = svg('defs', {}, s);
  [['fCharge', 'remplCharge'], ['fAxe', 'remplAxe'], ['fReac', 'remplReac']].forEach(([id, c]) => {
    const m = svg('marker', { id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 9, markerHeight: 9, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, d);
    svg('path', { d: 'M0,0 L10,5 L0,10 z', class: c }, m);
  });
}
function repere(g) {
  const x = 22, y = geo.yP + 6;
  svg('line', { x1: x, y1: y, x2: x + 30, y2: y, class: 'axe', 'marker-end': 'url(#fAxe)' }, g);
  svg('line', { x1: x, y1: y, x2: x, y2: y - 30, class: 'axe', 'marker-end': 'url(#fAxe)' }, g);
  texteSvg(g, x + 34, y + 4, 'x', { class: 'discret' }); texteSvg(g, x - 4, y - 36, 'y', { class: 'discret' });
}

/* ---------------- nœuds ---------------- */
function noeuds(g, ctx, resultat) {
  const ns = ctx.etude.noeuds, yN = geo.yP + 58;
  const pris = [[], [], []];
  function rang(x, l) { // première ligne libre
    for (let k = 0; k < 3; k++) if (!pris[k].some(([a, b]) => x - l < b && x + l > a)) { pris[k].push([x - l, x + l]); return k; }
    return -1;
  }
  let pasMin = Infinity;
  for (let i = 1; i < ns.length; i++) pasMin = Math.min(pasMin, xPix(ns[i].x) - xPix(ns[i - 1].x));
  const rp = Math.max(5, Math.min(16, pasMin / 2)), petit = pasMin < 22;
  ns.forEach((n, i) => {
    const px = xPix(n.x);
    const gn = svg('g', { class: 'noeud' + (ctx.outil && ctx.outil.origine === n.id ? ' origine' : ''), 'data-noeud': n.id }, g);
    svg('line', { x1: px, y1: geo.yP + 5, x2: px, y2: yN - (petit ? 6 : 10), class: 'rappel' }, gn);
    svg('circle', { cx: px, cy: geo.yP, r: 4.5, class: 'point' }, gn);
    if (!petit) svg('circle', { cx: px, cy: yN, r: 10, class: 'pastille' }, gn);
    texteSvg(gn, px, yN + (petit ? 3 : 4.5), i + 1, { class: 'numero' + (petit ? ' petit' : ''), 'text-anchor': 'middle' });
    svg('circle', { cx: px, cy: geo.yP, r: rp, class: 'prise' }, gn);
    const t = ctx.aff.x.val(n.x), k = rang(px, t.length * 3.6 + 6);
    if (k >= 0) texteSvg(gn, px, yN + 26 + 14 * k, t, { class: 'abscisse', 'text-anchor': 'middle' });
  });
  if (geo.W >= 640) texteSvg(g, geo.W - 10, yN + 26, 'x (' + ctx.aff.x.nom + ')', { class: 'discret', 'text-anchor': 'end' });
  // en résultats : actions de liaison sous les nœuds (toutes dans la notice si la place manque)
  if (resultat) {
    const lignes = [[], []];
    ctx.res.noeuds.forEach(n => {
      if (!n.reaction) return;
      const px = xPix(n.x), t = [n.reaction.Fy !== null ? 'Fy = ' + ctx.aff.force.txt(n.reaction.Fy) : '', n.reaction.Mz !== null ? 'Mz = ' + ctx.aff.moment.txt(n.reaction.Mz) : ''].filter(Boolean);
      t.forEach((u, j) => {
        const l = u.length * 3.4 + 4;
        const cx = Math.max(l, Math.min(geo.W - l, px));
        if (lignes[j].some(([a, b]) => cx - l < b && cx + l > a)) return;
        lignes[j].push([cx - l, cx + l]);
        texteSvg(g, cx, yN + 42 + 14 * j, u, { class: 'reaction', 'text-anchor': 'middle' });
      });
    });
  }
}

/* ---------------- liaisons ---------------- */
function hachures(g, x1, x2, y) {
  svg('line', { x1, y1: y, x2, y2: y, class: 'liaison' }, g);
  for (let x = x1 + 4; x <= x2; x += 7) svg('line', { x1: x, y1: y, x2: x - 5, y2: y + 6, class: 'liaison fin' }, g);
}
function liaison(g, ctx, l) {
  const n = ctx.etude.noeuds, i = n.findIndex(q => q.id === l.noeud), px = xPix(n[i].x), y = geo.yP;
  const k = svg('g', { class: 'objet', 'data-liaison': l.id }, g);
  const d = D.LIAISONS[l.type], val = d.grandeur ? D.frCourt(l.valeur / d.k, 5) + ' ' + d.unite : '';
  const bout = i === 0 ? -1 : (i === n.length - 1 ? 1 : 0);
  const dire = (t, positions) => etiquette(t, 'valeurLiaison', { 'data-liaison': l.id }, positions);
  switch (l.type) {
    case 'appui': case 'deplacement':
      svg('path', { d: `M${px},${y + 4} l-11,19 h22 z`, class: 'liaison' }, k);
      hachures(k, px - 16, px + 16, y + 25);
      if (val) dire('v = ' + val, autour(px, y + 20, 20, 16, 1).concat(autour(px, y - 14, 12, -16, 6)));
      break;
    case 'encastrement':
      if (bout) {
        const x = px + 3 * bout;
        svg('line', { x1: x, y1: y - 28, x2: x, y2: y + 28, class: 'liaison epais' }, k);
        for (let t = -24; t <= 24; t += 8) svg('line', { x1: x, y1: y + t, x2: x + 8 * bout, y2: y + t + 7, class: 'liaison fin' }, k);
      } else {
        svg('rect', { x: px - 11, y: y + 4, width: 22, height: 19, class: 'liaison' }, k);
        hachures(k, px - 18, px + 18, y + 25);
      }
      break;
    case 'rotule':
      svg('circle', { cx: px, cy: y, r: 8, class: 'liaison rotule' }, k);
      break;
    case 'pente_nulle': case 'rotation':
      svg('path', { d: `M${px - 5},${y - 16} v32 M${px + 5},${y - 16} v32`, class: 'liaison' }, k);
      dire(l.type === 'rotation' ? 'θ = ' + val : 'θ = 0', [[px, y - 24, 'middle']].concat(autour(px, y - 22, 12, -16, 6)));
      break;
    case 'ressort_v':
      svg('path', { d: `M${px},${y + 4} v3 l7,3 l-14,4 l14,4 l-14,4 l7,3 v3`, class: 'liaison' }, k);
      hachures(k, px - 14, px + 14, y + 30);
      dire('k = ' + val, autour(px, y + 22, 20, 16, 1).concat(autour(px, y - 14, 12, -16, 6)));
      break;
    case 'ressort_r':
      svg('path', { d: `M${px},${y} m0,-5 a5,5 0 1,1 -5,5 a10,10 0 1,0 10,-13 a12,12 0 0,0 -12,2`, class: 'liaison' }, k);
      dire('k = ' + val, autour(px, y + 22, 14, 16, 1).concat(autour(px, y - 30, 12, -16, 8)));
  }
  svg('rect', { x: px - 18, y: l.type === 'encastrement' && bout ? y - 30 : y + 8, width: 36, height: l.type === 'encastrement' && bout ? 60 : 30, class: 'prise' }, k);
}

/* ---------------- charges ---------------- */
function force(g, ctx, c) {
  const px = xPix(D.noeud(ctx.etude, c.noeud).x), y = geo.yP;
  const k = svg('g', { class: 'objet', 'data-charge': c.id }, g);
  const dire = (t, positions) => etiquette(t, 'valeurCharge', { 'data-charge': c.id }, positions);
  if (c.Fy) {
    const bas = c.Fy < 0;
    svg('line', { x1: px, y1: bas ? y - 74 : y - 8, x2: px, y2: bas ? y - 8 : y - 74, class: 'charge epais', 'marker-end': 'url(#fCharge)' }, k);
    dire(ctx.aff.force.donnee(c.Fy), autour(px, y - 66, 9, -16, 8));
    svg('rect', { x: px - 10, y: y - 76, width: 20, height: 62, class: 'prise' }, k);
  }
  if (c.Mz) {
    const r = 20, trigo = c.Mz > 0;
    svg('path', { d: trigo ? `M${px + r},${y + 6} A${r},${r} 0 1,0 ${px - r},${y + 6}` : `M${px - r},${y + 6} A${r},${r} 0 1,1 ${px + r},${y + 6}`, class: 'charge epais', 'marker-end': 'url(#fCharge)' }, k);
    dire(ctx.aff.moment.donnee(c.Mz), autour(px, y - 30, 10, -16, 9));
    svg('circle', { cx: px, cy: y, r: r + 5, class: 'priseCouple' }, k);
  }
}
function fondTexte(g, x, y, s, attrs) {
  const l = s.length * 7 + 8;
  svg('rect', { x: attrs['text-anchor'] === 'end' ? x - l + 4 : (attrs['text-anchor'] === 'middle' ? x - l / 2 : x - 4), y: y - 12, width: l, height: 16, class: 'fond' }, g);
  texteSvg(g, x, y, s, attrs);
}
function repartitions(g, ctx) {
  const e = ctx.etude, rep = e.charges.filter(c => c.type === 'uniforme' || c.type === 'lineaire');
  const niv = [];
  rep.forEach(c => {
    const a = D.numero(e, c.origine), b = D.numero(e, c.extremite);
    let n = 0;
    while (niv[n] && niv[n].some(([u, v]) => a < v && b > u)) n++;
    (niv[n] = niv[n] || []).push([a, b]);
    c._niveau = n;
  });
  const dispo = geo.yP - 44, pas = Math.min(62, dispo / Math.max(1, niv.length)), h = Math.max(12, pas - 20);
  let pmax = 0;
  rep.forEach(c => { pmax = Math.max(pmax, Math.abs(c.p1), Math.abs(c.p2)); });
  rep.forEach(c => {
    const k = svg('g', { class: 'objet', 'data-charge': c.id }, g);
    const xa = xPix(D.noeud(e, c.origine).x), xb = xPix(D.noeud(e, c.extremite).x);
    const base = geo.yP - 8 - c._niveau * pas;
    const ha = h * Math.abs(c.p1) / pmax, hb = h * Math.abs(c.p2) / pmax;
    const sgn = p => (p > 0 ? 1 : -1);
    svg('path', { d: `M${xa},${base} L${xa},${base - ha} L${xb},${base - hb} L${xb},${base} z`, class: 'zoneCharge' }, k);
    const nb = Math.max(1, Math.round((xb - xa) / 34));
    for (let i = 0; i <= nb; i++) {
      const t = i / nb, p = c.p1 + (c.p2 - c.p1) * t, x = xa + (xb - xa) * t;
      const haut = base - (ha + (hb - ha) * t);
      if (base - haut < 6) continue;
      svg('line', sgn(p) < 0 ? { x1: x, y1: haut, x2: x, y2: base, class: 'charge', 'marker-end': 'url(#fCharge)' }
        : { x1: x, y1: base, x2: x, y2: haut, class: 'charge', 'marker-end': 'url(#fCharge)' }, k);
    }
    const t = c.type === 'uniforme' ? ctx.aff.repartie.donnee(c.p1) : 'de ' + ctx.aff.repartie.donnee(c.p1) + ' à ' + ctx.aff.repartie.donnee(c.p2);
    const yt = base - Math.max(ha, hb) - 6;
    etiquette(t, 'valeurCharge', { 'data-charge': c.id }, [0.5, 0.35, 0.65, 0.2, 0.8].map(q => [xa + (xb - xa) * q, yt, 'middle']).concat([[(xa + xb) / 2, yt - 16, 'middle']]));
    svg('rect', { x: xa, y: base - Math.max(ha, hb) - 18, width: Math.max(1, xb - xa), height: Math.max(ha, hb) + 14, class: 'prise' }, k);
    delete c._niveau;
  });
}
function poidsPropre(g, ctx, c) {
  const k = svg('g', { class: 'objet', 'data-charge': c.id }, g), x = geo.W - 14, y = 20;
  texteSvg(k, x, y, 'Poids propre, g = ' + D.fr(ctx.etude.g) + ' m/s²', { class: 'valeurCharge', 'text-anchor': 'end' });
  svg('rect', { x: x - 200, y: y - 16, width: 204, height: 24, class: 'prise' }, k);
}

/* ---------------- diagrammes ---------------- */
function diagramme(s, ctx, haut, H) {
  const v = VUES[ctx.vue], ech = ctx.res.echantillons, ys = ech[v.cle], a = ctx.aff[v.aff], ext = ctx.res.extrema[v.cle];
  const g = svg('g', { id: 'gDiagramme' }, s);
  const y0 = haut + 44, y1 = H - 34;
  let mn = Math.min(0, ext.min), mx = Math.max(0, ext.max);
  if (mx - mn < 1e-30) { mx = 1; mn = -1; }
  const Y = q => y1 - (y1 - y0) * (q - mn) / (mx - mn);
  svg('line', { x1: 12, y1: haut, x2: geo.W - 12, y2: haut, class: 'separateur' }, g);
  texteSvg(g, 16, haut + 20, v.nom + ' – ' + v.grandeur + ' (' + a.nom + ')', { class: 'titreDiagramme' });
  let d = '';
  for (let i = 0; i < ech.x.length; i++) d += (i ? 'L' : 'M') + xPix(ech.x[i]).toFixed(2) + ',' + Y(ys[i]).toFixed(2);
  if (ctx.vue !== 'deformee') svg('path', { d: `M${geo.X0},${Y(0)}` + d.replace('M', 'L') + `L${geo.X1},${Y(0)}z`, class: 'aire' }, g);
  svg('line', { x1: geo.X0, y1: Y(0), x2: geo.X1, y2: Y(0), class: 'zero' }, g);
  texteSvg(g, geo.X0 - 8, Y(0) + 4, '0', { class: 'discret', 'text-anchor': 'end' });
  ctx.etude.noeuds.forEach(n => svg('line', { x1: xPix(n.x), y1: Y(0) - 4, x2: xPix(n.x), y2: Y(0) + 4, class: 'axe' }, g));
  svg('path', { d, class: 'courbe' }, g);
  // valeurs extrêmes et leur position
  const ref = Math.max(Math.abs(ext.max), Math.abs(ext.min)), nul = ref <= 1e-12;
  const marques = [];
  if (!nul && ext.max > 1e-6 * ref) marques.push(['max', ext.max, ext.xmax, -1]);
  if (!nul && ext.min < -1e-6 * ref) marques.push(['min', ext.min, ext.xmin, 1]);
  marques.forEach(([nom, val, x, sens]) => {
    const px = xPix(x), py = Y(val), t = nom + ' = ' + a.txt(val) + ' à x = ' + ctx.aff.x.txt(x), l = t.length * 3.6 + 6;
    svg('line', { x1: px, y1: Y(0), x2: px, y2: py, class: 'pointille' }, g);
    svg('circle', { cx: px, cy: py, r: 4.5, class: 'extreme' }, g);
    const cx = Math.max(l + 6, Math.min(geo.W - l - 6, px));
    fondTexte(g, cx, py + (sens < 0 ? -10 : 20), t, { class: 'valeurExtreme', 'text-anchor': 'middle' });
  });
  if (nul) texteSvg(g, geo.W / 2, (y0 + y1) / 2 - 10, 'Grandeur nulle sur toute la poutre', { class: 'discret', 'text-anchor': 'middle' });
  geo.diag = { haut, y0, y1, Y, cle: v.cle, aff: a, grandeur: v.grandeur };
  const guide = svg('g', { id: 'guide', visibility: 'hidden' }, g);
  svg('line', { id: 'guideLigne', y1: haut + 30, y2: H - 6, class: 'guide' }, guide);
  svg('circle', { id: 'guidePoint', r: 4, class: 'guidePoint' }, guide);
  svg('text', { id: 'guideTexte', y: haut + 20, class: 'guideTexte', 'text-anchor': 'end', x: geo.W - 16 }, guide);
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
  $('#guideTexte').textContent = 'x = ' + ctx.aff.x.txt(x) + '   ' + d.grandeur + ' = ' + d.aff.txt(v);
}

/** Croquis d'une section droite (boîte « Section droite »). */
export function croquisSection(s, def, car) {
  s.innerHTML = '';
  s.setAttribute('viewBox', '0 0 180 180');
  const h = car.h * 1e3;
  let b = def.b || def.c || def.D || 0, formes = [], rond = null;
  if (def.type === 'profil') { const p = M.PROFILES[def.nom]; b = p[1]; formes = iForme(p[0], p[1], p[3], p[1], p[3], p[2]); }
  else if (def.type === 'I') formes = iForme(h, b, def.tf, b, def.tf, def.tw);
  else if (def.type === 'I_inegales') { b = Math.max(def.bs, def.bi); formes = iForme(h, def.bs, def.tfs, def.bi, def.tfi, def.tw); }
  else if (def.type === 'T') formes = def.aile === 'bas' ? [[-def.tw / 2, 0, def.tw, h - def.tf], [-b / 2, h - def.tf, b, def.tf]] : [[-b / 2, 0, b, def.tf], [-def.tw / 2, def.tf, def.tw, h - def.tf]];
  else if (def.type === 'U') formes = [[-b / 2, 0, def.tw, h], [b / 2 - def.tw, 0, def.tw, h], [-b / 2, h - def.tf, b, def.tf]];
  else if (def.type === 'rond' || def.type === 'rond_creux') rond = def;
  else if (def.type === 'quelconque') { texteSvg(s, 90, 95, 'section quelconque', { class: 'cotes', 'text-anchor': 'middle' }); return; }
  else formes = [[-b / 2, 0, b, h]];
  const k = 120 / Math.max(h, b), ox = 90, oy = 90 - h * k / 2;
  if (rond) {
    svg('circle', { cx: 90, cy: 90, r: def.D * k / 2, class: 'matiere' }, s);
    if (def.type === 'rond_creux') svg('circle', { cx: 90, cy: 90, r: (def.D - 2 * def.t) * k / 2, class: 'vide' }, s);
  } else {
    formes.forEach(([x, y, w, t]) => svg('rect', { x: ox + x * k, y: oy + y * k, width: w * k, height: t * k, class: 'matiere' }, s));
    if (def.type === 'rect_creux' || def.type === 'carre_creux') svg('rect', { x: ox + (-b / 2 + def.t) * k, y: oy + def.t * k, width: (b - 2 * def.t) * k, height: (h - 2 * def.t) * k, class: 'vide' }, s);
  }
  const yG = oy + car.vsup * 1e3 * k;
  svg('line', { x1: 8, y1: yG, x2: 172, y2: yG, class: 'axeSection' }, s);
  svg('line', { x1: 90, y1: 8, x2: 90, y2: 172, class: 'axeSection' }, s);
  texteSvg(s, 168, yG - 4, 'z', { class: 'cotes', 'text-anchor': 'end' }); texteSvg(s, 95, 16, 'y', { class: 'cotes' });
}
function iForme(h, bs, ts, bi, ti, tw) {
  return [[-bs / 2, 0, bs, ts], [-tw / 2, ts, tw, h - ts - ti], [-bi / 2, h - ti, bi, ti]];
}
