/* =====================================================================
   Combinaisons d'actions (NF EN 1990) — cas de charges G et Q.
   Module du moteur RDM Lycée, sans dépendance ni accès au DOM.
   ---------------------------------------------------------------------
   Un cas de charges regroupe des charges de même nature :
     nature 'G' : actions permanentes (poids propre, planchers, cloisons…) ;
     nature 'Q' : actions variables (exploitation, neige, vent), avec une
                  catégorie qui fixe ses coefficients ψ0, ψ1, ψ2.
   Une combinaison additionne les cas multipliés par un coefficient.
   ===================================================================== */

/** Coefficients partiels à l'ELU, situation durable (actions défavorables).
 *  Source : NF EN 1990, 6.4.3.2, expression (6.10), et tableau A1.2(B) avec
 *  l'annexe nationale NF EN 1990/NA : γG,sup = 1,35 ; γQ = 1,5. */
export const GAMMA = { G: 1.35, Q: 1.5 };

/** Coefficients ψ des actions variables dans les bâtiments.
 *  Source : NF EN 1990, annexe A1, tableau A1.1 (valeurs conservées par NF EN 1990/NA). */
export const CATEGORIES_Q = {
  A: { nom: 'Catégorie A : habitation, résidentiel', psi0: 0.7, psi1: 0.5, psi2: 0.3 },
  B: { nom: 'Catégorie B : bureaux', psi0: 0.7, psi1: 0.5, psi2: 0.3 },
  C: { nom: 'Catégorie C : lieux de réunion', psi0: 0.7, psi1: 0.7, psi2: 0.6 },
  D: { nom: 'Catégorie D : commerces', psi0: 0.7, psi1: 0.7, psi2: 0.6 },
  E: { nom: 'Catégorie E : stockage', psi0: 1.0, psi1: 0.9, psi2: 0.8 },
  F: { nom: 'Catégorie F : circulation, véhicule ≤ 30 kN', psi0: 0.7, psi1: 0.7, psi2: 0.6 },
  G: { nom: 'Catégorie G : circulation, véhicule de 30 à 160 kN', psi0: 0.7, psi1: 0.5, psi2: 0.3 },
  H: { nom: 'Catégorie H : toits', psi0: 0, psi1: 0, psi2: 0 },
  neige: { nom: 'Neige, altitude ≤ 1 000 m', psi0: 0.5, psi1: 0.2, psi2: 0 },
  neige_haute: { nom: 'Neige, altitude > 1 000 m', psi0: 0.7, psi1: 0.5, psi2: 0.2 },
  vent: { nom: 'Vent', psi0: 0.6, psi1: 0.2, psi2: 0 }
};

function chiffreCombi(x) { return String(+x.toFixed(2)).replace('.', ','); }
function termeCombi(k, sigle) { return (k === 1 ? '' : chiffreCombi(k) + ' ') + sigle; }

/** Combinaisons de la norme pour une liste de cas [{ id, nature, categorie, sigle }].
 *  Retourne [{ id, type, nom, coefs: { idCas: coefficient } }] :
 *   - ELU fondamentale (6.10) : Σ 1,35 Gk + 1,5 Qk,1 + Σ 1,5 ψ0,i Qk,i ;
 *   - ELS caractéristique (6.14b) : Σ Gk + Qk,1 + Σ ψ0,i Qk,i ;
 *   - ELS quasi-permanente (6.16b) : Σ Gk + Σ ψ2,i Qk,i.
 *  Avec plusieurs cas Q, chacun devient à son tour l'action dominante Qk,1. */
export function combinaisonsNorme(cas) {
  var G = cas.filter(function (c) { return c.nature === 'G'; }), Q = cas.filter(function (c) { return c.nature === 'Q'; });
  var psi = function (c, k) { var t = CATEGORIES_Q[c.categorie]; if (!t) throw new Error('Catégorie de charge variable inconnue : ' + c.categorie + '.'); return t[k]; };
  var sigle = function (c) { return c.sigle || c.nature; };
  function combinaison(id, type, titre, kG, coefQ) {
    var coefs = {}, termes = [];
    G.forEach(function (c) { coefs[c.id] = kG; termes.push(termeCombi(kG, sigle(c))); });
    Q.forEach(function (c) { var k = coefQ(c); coefs[c.id] = k; if (k) termes.push(termeCombi(k, sigle(c))); });
    return { id: id, type: type, nom: titre + ' : ' + termes.join(' + '), coefs: coefs };
  }
  var r = [], dominantes = Q.length ? Q : [null];
  dominantes.forEach(function (d) {
    var suffixe = Q.length > 1 ? '-' + (Q.indexOf(d) + 1) : '';
    r.push(combinaison('ELU' + suffixe, 'ELU', 'ELU', GAMMA.G, function (c) { return c === d ? GAMMA.Q : +(GAMMA.Q * psi(c, 'psi0')).toFixed(4); }));
  });
  dominantes.forEach(function (d) {
    var suffixe = Q.length > 1 ? '-' + (Q.indexOf(d) + 1) : '';
    r.push(combinaison('ELS' + suffixe, 'ELS', 'ELS caractéristique', 1, function (c) { return c === d ? 1 : psi(c, 'psi0'); }));
  });
  if (Q.length) r.push(combinaison('ELS-qp', 'ELS-qp', 'ELS quasi-permanente', 1, function (c) { return psi(c, 'psi2'); }));
  return r;
}

/** Grandeurs d'une charge multipliées par le coefficient de la combinaison
 *  (format du moteur : F, M, p1, p2 ; format de l'étude : Fy, Fz, Mz, p1, p2).
 *  coef : coefficient du poids propre. */
export const GRANDEURS_CHARGE = ['F', 'M', 'p1', 'p2', 'Fy', 'Fz', 'Mz', 'coef'];
var CHAMPS_IGNORES = ['id', 'cas'];

/** Additionne des groupes de charges pondérés : [{ coef, charges }] → liste de charges.
 *  Les charges de même type au même endroit sont fusionnées (leurs grandeurs s'ajoutent) ;
 *  une charge devenue nulle est retirée. Les charges reçues ne sont pas modifiées. */
export function combinerCharges(groupes) {
  var liste = [], index = {};
  groupes.forEach(function (g) {
    if (!isFinite(g.coef)) throw new Error('Coefficient de combinaison illisible.');
    g.charges.forEach(function (c) {
      var cle = {}, q = {};
      Object.keys(c).forEach(function (k) { if (GRANDEURS_CHARGE.indexOf(k) < 0 && CHAMPS_IGNORES.indexOf(k) < 0) cle[k] = c[k]; });
      var t = JSON.stringify(Object.keys(cle).sort().map(function (k) { return [k, cle[k]]; }));
      if (c.type === 'poids_propre' && c.coef === undefined) c = Object.assign({}, c, { coef: 1 });
      if (index[t] === undefined) {
        Object.keys(c).forEach(function (k) { if (CHAMPS_IGNORES.indexOf(k) < 0) q[k] = GRANDEURS_CHARGE.indexOf(k) >= 0 ? c[k] * g.coef : c[k]; });
        if (c.id !== undefined) q.id = c.id;
        index[t] = liste.length; liste.push(q);
      } else {
        var s = liste[index[t]];
        GRANDEURS_CHARGE.forEach(function (k) { if (c[k] !== undefined) s[k] = (s[k] || 0) + c[k] * g.coef; });
      }
    });
  });
  return liste.filter(function (c) { return GRANDEURS_CHARGE.some(function (k) { return c[k]; }); });
}

/** Flèche finale d'une poutre en bois (fluage), à partir de deux flèches instantanées :
 *  fInst sous la combinaison ELS caractéristique (G + Q), fQp sous l'ELS quasi-permanente (G + ψ2·Q).
 *  Source : NF EN 1995-1-1, 2.2.3, expressions (2.2) à (2.5) :
 *    wfin = winst,G (1 + kdef) + winst,Q1 (1 + ψ2,1 kdef) + Σ winst,Qi (ψ0,i + ψ2,i kdef)
 *         = winst(G + Q1 + Σ ψ0,i Qi) + kdef · winst(G + Σ ψ2,i Qi)   (comportement linéaire)
 *         = fInst + kdef · fQp. */
export function flecheFinaleBois(fInst, fQp, kdef) {
  if (![fInst, fQp, kdef].every(isFinite) || kdef < 0) throw new Error('Flèche finale : données illisibles.');
  return fInst + kdef * fQp;
}
