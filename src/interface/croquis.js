/* =====================================================================
   Interface – croquis d'une section droite (boîte « Section droite »),
   commun aux pages Flexion et Ossatures. M = moteur (PROFILES).
   ===================================================================== */
import { svg, texteSvg } from './base.js';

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
  else if (def.type === 'quelconque' && Array.isArray(def.trace)) { croquisTrace(s, def.trace); return; }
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
/** Section dessinée dans la page Sections : contours autour du centre de gravité. */
function croquisTrace(s, trace) {
  const p = trace.flat().map(q => [+q[0] || 0, +q[1] || 0]), xs = p.map(q => q[0]), ys = p.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = 120 / (Math.max(x1 - x0, y1 - y0) || 1), X = x => 90 + k * (x - (x0 + x1) / 2), Y = y => 90 - k * (y - (y0 + y1) / 2);
  svg('path', { d: trace.map(l => 'M' + l.map(q => X(+q[0] || 0).toFixed(1) + ',' + Y(+q[1] || 0).toFixed(1)).join('L') + 'z').join(''), class: 'matiere', 'fill-rule': 'evenodd' }, s);
  svg('line', { x1: 8, y1: Y(0), x2: 172, y2: Y(0), class: 'axeSection' }, s);
  svg('line', { x1: X(0), y1: 8, x2: X(0), y2: 172, class: 'axeSection' }, s);
  texteSvg(s, 168, Y(0) - 4, 'z', { class: 'cotes', 'text-anchor': 'end' }); texteSvg(s, X(0) + 5, 16, 'y', { class: 'cotes' });
}
function iForme(h, bs, ts, bi, ti, tw) {
  return [[-bs / 2, 0, bs, ts], [-tw / 2, ts, tw, h - ts - ti], [-bi / 2, h - ti, bi, ti]];
}
