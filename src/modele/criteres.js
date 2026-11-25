/* =====================================================================
   Comparaison de deux solutions A et B, critère par critère. Il n'y a pas
   de gagnant global quand les critères se contredisent : l'élève choisit.
   Commun aux pages Flexion, Thermique et Pont thermique. Sans DOM.
   ===================================================================== */

/** liste : [{ nom, a, b, sens: 'min' | 'max' | null, texte: v => chaîne, mieux: 'plus rigide'… }]
 *  a ou b absent (null, NaN) : critère non comparé. Les valeurs sont comparées en valeur absolue,
 *  sauf si signe: true. Écart de moins de 2 % : presque égal (il ne départage pas). */
export function comparerCriteres(liste) {
  return liste.map(function (c) {
    var bon = function (v) { return typeof v === 'number' && isFinite(v); };
    var l = { nom: c.nom, texteA: bon(c.a) ? c.texte(c.a) : '—', texteB: bon(c.b) ? c.texte(c.b) : '—', meilleur: null, mieux: c.mieux || '', ecart: null, difference: '' };
    if (!bon(c.a) || !bon(c.b)) return l;
    var x = c.signe ? c.a : Math.abs(c.a), y = c.signe ? c.b : Math.abs(c.b), g = Math.max(Math.abs(x), Math.abs(y));
    if (c.signe) l.difference = (y > x ? '+' : '') + c.texte(y - x);
    l.ecart = c.signe ? null : (x ? y / x - 1 : (y ? Infinity : 0));
    if (!c.sens) return l;
    if (Math.abs(x - y) <= 0.02 * g) l.meilleur = '=';
    else l.meilleur = (c.sens === 'min') === (x < y) ? 'A' : 'B';
    return l;
  });
}
/** Écart de A vers B, en texte. */
export function texteEcart(e) {
  if (e === null) return '';
  if (e === Infinity) return 'nouveau';
  var v = Math.round(e * 100);
  return (v > 0 ? '+' : (v < 0 ? '−' : '')) + Math.abs(v) + ' %';
}
/** Phrase de bilan. noms : comment appeler A et B (« l'étude A », « la paroi B »…). */
export function bilanCriteres(lignes, nomA, nomB) {
  var de = function (q) { return lignes.filter(function (l) { return l.meilleur === q; }); };
  var dire = function (l) { return l.map(function (q) { return (q.nom.charAt(1) === q.nom.charAt(1).toUpperCase() ? q.nom : q.nom.charAt(0).toLowerCase() + q.nom.slice(1)) + (q.mieux ? ' (' + q.mieux + ')' : ''); }).join(', '); };
  var a = de('A'), b = de('B');
  if (!a.length && !b.length) return de('=').length ? 'Mêmes résultats sur les critères comparés.' : 'Rien à comparer pour l\'instant.';
  if (!b.length) return nomA + ' : meilleur choix pour ' + dire(a) + '.' + (de('=').length ? ' Presque égal sur le reste.' : '');
  if (!a.length) return nomB + ' : meilleur choix pour ' + dire(b) + '.' + (de('=').length ? ' Presque égal sur le reste.' : '');
  return nomA + ' : mieux pour ' + dire(a) + '. ' + nomB + ' : mieux pour ' + dire(b) + '. À toi de choisir selon ce qui compte le plus.';
}
