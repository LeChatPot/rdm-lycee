/* =====================================================================
   Annuler / Rétablir : copies successives de l'étude. Module sans DOM.
   ===================================================================== */
export function creerHistorique(initial) {
  var etats = [JSON.stringify(initial)], pos = 0;
  var h = {
    /** Copie de travail de l'étude courante. */
    courant: function () { return JSON.parse(etats[pos]); },
    /** Applique une opération sur une copie ; rien n'est enregistré si elle lève une erreur ou ne change rien. */
    modifier: function (operation) {
      var copie = h.courant();
      var r = operation(copie);
      var t = JSON.stringify(copie);
      if (t !== etats[pos]) { etats = etats.slice(0, pos + 1); etats.push(t); pos += 1; }
      return r;
    },
    peutAnnuler: function () { return pos > 0; },
    peutRetablir: function () { return pos < etats.length - 1; },
    annuler: function () { if (pos > 0) pos -= 1; return h.courant(); },
    retablir: function () { if (pos < etats.length - 1) pos += 1; return h.courant(); }
  };
  return h;
}
