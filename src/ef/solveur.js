/* =====================================================================
   Éléments finis – résolution des systèmes linéaires symétriques :
   numérotation de Cuthill-McKee inversée et factorisation LDLᵀ en
   profil. Sans DOM.
   ===================================================================== */

/** Ordre des nœuds qui resserre le profil. elements : listes de nœuds. Retourne rang[nœud]. */
export function renumeroter(n, elements) {
  var v = [];
  for (var i = 0; i < n; i++) v.push(new Set());
  elements.forEach(function (t) { t.forEach(function (a) { t.forEach(function (b) { if (a !== b) v[a].add(b); }); }); });
  var vu = new Uint8Array(n), ordre = [];
  function niveaux(d) {
    var m = new Int32Array(n).fill(-1), f = [d];
    m[d] = 0;
    for (var k = 0; k < f.length; k++) v[f[k]].forEach(function (b) { if (m[b] < 0) { m[b] = m[f[k]] + 1; f.push(b); } });
    return f;
  }
  for (var s = 0; s < n; s++) {
    if (vu[s]) continue;
    // départ à un bout de la pièce
    var f = niveaux(s);
    f = niveaux(f[f.length - 1]);
    var file = [f[f.length - 1]];
    vu[file[0]] = 1;
    for (var k = 0; k < file.length; k++) Array.from(v[file[k]]).sort(function (a, b) { return v[a].size - v[b].size; }).forEach(function (b) { if (!vu[b]) { vu[b] = 1; file.push(b); } });
    ordre = ordre.concat(file);
  }
  var rang = new Int32Array(n);
  ordre.forEach(function (q, i2) { rang[q] = n - 1 - i2; });
  return rang;
}
/** Matrice en profil. eqs : pour chaque élément, la liste de ses équations (−1 : bloquée). */
export function matriceProfil(n, eqs) {
  var deb = new Int32Array(n), i;
  for (i = 0; i < n; i++) deb[i] = i;
  eqs.forEach(function (e) {
    var m = n;
    e.forEach(function (q) { if (q >= 0 && q < m) m = q; });
    e.forEach(function (q) { if (q >= 0 && m < deb[q]) deb[q] = m; });
  });
  var pos = new Float64Array(n + 1);
  for (i = 0; i < n; i++) pos[i + 1] = pos[i] + (i - deb[i] + 1);
  var a = new Float64Array(pos[n]), diag0 = null;
  return {
    taille: pos[n],
    ajouter: function (r, c, x) { if (c > r) { var t = r; r = c; c = t; } a[pos[r] + c - deb[r]] += x; },
    /** Factorise ; retourne l'équation fautive si la matrice est singulière, −1 sinon. */
    factoriser: function () {
      diag0 = new Float64Array(n);
      for (var r = 0; r < n; r++) diag0[r] = a[pos[r + 1] - 1];
      for (r = 0; r < n; r++) {
        var pr = pos[r], dr = deb[r], c, k;
        for (c = dr; c < r; c++) {
          var pc = pos[c], dc = deb[c], s = a[pr + c - dr];
          for (k = Math.max(dr, dc); k < c; k++) s -= a[pr + k - dr] * a[pc + k - dc];
          a[pr + c - dr] = s;
        }
        var d = a[pr + r - dr];
        for (c = dr; c < r; c++) { var l = a[pr + c - dr] / a[pos[c + 1] - 1]; d -= l * a[pr + c - dr]; a[pr + c - dr] = l; }
        if (!(d > 1e-11 * diag0[r])) return r;
        a[pr + r - dr] = d;
      }
      return -1;
    },
    resoudre: function (f) {
      var x = Float64Array.from(f), r, c;
      for (r = 0; r < n; r++) for (c = deb[r]; c < r; c++) x[r] -= a[pos[r] + c - deb[r]] * x[c];
      for (r = 0; r < n; r++) x[r] /= a[pos[r + 1] - 1];
      for (r = n - 1; r >= 0; r--) for (c = deb[r]; c < r; c++) x[c] -= a[pos[r] + c - deb[r]] * x[r];
      return x;
    }
  };
}
