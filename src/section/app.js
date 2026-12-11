/* =====================================================================
   Page Sections – dessiner une section droite, lire ses caractéristiques,
   ses contraintes, et l'envoyer vers Flexion et Ossatures.
   ===================================================================== */
import { articlesModules } from '../interface/modules.js';
import { brancherAccueil } from '../interface/accueil.js';
import { $, html, svg, texteSvg } from '../interface/base.js';
import { ouvrirBoite, champ } from '../interface/boite.js';
import { affichage, chargerReglages, changerReglages, reglagesParDefaut, boiteReglages } from '../interface/affichage.js';
import { lireVoixHaute, arreterLecture, lectureEnCours } from '../interface/voix.js';
import { loupeOuverte, basculerLoupe, copierDessin, viserLoupe } from '../interface/loupe.js';
import { annoncerTexte, montrerBulle, cacherBulle, clavierMenu } from '../interface/aide_clavier.js';
import { cheminsBandes } from '../interface/bandes.js';
import { tableauAB } from '../interface/tableau_ab.js';
import { creerHistorique } from '../modele/historique.js';
import { fr, frCourt, pourChamp, lireNombre } from '../modele/nombres.js';
import { comparerCriteres, texteEcart, bilanCriteres } from '../modele/criteres.js';
import { verifierSection, caracteristiques, enveloppe, aretes } from './geometrie.js';
import { calculerSection, contraintes } from './torsion.js';
import {
  sectionVide, CLE_SECTIONS, FORMES_SECTION, EFFORTS, choisirForme, choisirProfil, reprendreEfforts, cotesSection, tracerLibre, ajouterPoint, modifierPoint, supprimerPoint, ajouterTrou, supprimerTrou, transformer, definirEffort, garderReferenceSection,
  rectanglesDe, versDefinition, versFichierSection, depuisFichierSection, decrireSection, lignesResultats, phraseContraintes, annoncerSection, ouInserer, pointsDe
} from './etude.js';
import { estMixte, homogeneiser } from './mixte.js';
import { MATERIAUX_SECTION, definirMateriauContour, retirerMateriaux, PIECES, ajouterPiece, supprimerPiece, definirReference, EXEMPLES_MIXTES, calculerMixte, aDuBeton, contraintesPage, lignesMixtes, phraseMixte, decrireMixte, tableauHomogene, versDefinitionMixte, torsionMixte, cisaillementPage, lignesTorsionMixte, phraseCisaillement, sourcesG } from './etude_mixte.js';

const CLE_SECTION = 'rdm-lycee-section', CLE_EFFORTS = 'rdm-lycee-efforts', historique = creerHistorique(sectionVide());
const VUES = [['dessin', 'Dessin'], ['contraintes', 'Contraintes'], ['calcul', 'Calcul de Iz'], ['comparaison', 'Comparaison A / B']];
const CARTES = { s: ['Contrainte normale σ', 's'], tau: ['Cisaillement τ', 'tau'], vm: ['Von Mises', 'vm'] };
const geo = { k: 1, ox: 0, oy: 0, W: 1, H: 1, pas: 10 };
let mix = null; // section en plusieurs matériaux : caractéristiques homogénéisées (sinon null)
let torM = null; // section en plusieurs matériaux : torsion et cisaillement { cle, r }, calculés juste après
let et = historique.courant(), car = null, tor = null, defaut = '', vueS = 'dessin', carte = 's', outil = null, message = null, choisi = null, glisse = null, auClavier = false, traceEnCours = false, cotes = true, garde = true, attente = 0, menuOuvert = null, origineMenu = null;

function stockage() { try { return window.localStorage; } catch (err) { return null; } }
function modifier(op) {
  const avant = et;
  historique.modifier(op);
  message = null;
  actualiser();
  garder();
  annoncerTexte(annoncerSection(avant, et));
}
function essayer(op) { try { modifier(op); return true; } catch (err) { signaler(err.message, 'erreur'); return false; } }
function garder() { if (!et.contours.length) return; try { stockage().setItem(CLE_SECTION, JSON.stringify({ date: Date.now(), etude: versFichierSection(et) })); garde = true; } catch (err) { garde = false; } }
function relire() { try { const o = JSON.parse(stockage().getItem(CLE_SECTION)); return o && { date: o.date, etude: depuisFichierSection(o.etude) }; } catch (err) { return null; } }
function signaler(texte, genre) { message = texte ? { texte, genre: genre || 'erreur' } : null; afficherMessage(); }
function remplacer(e) { modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, e); }); outil = null; choisi = null; vueS = 'dessin'; afficher(); }
const vide = () => !et.contours.length, cleC = () => JSON.stringify(et.contours), cleM = () => cleC() + (et.materiauRef || '');

/* ---------------- calcul : la géométrie tout de suite, la torsion juste après ---------------- */
function calculer() {
  defaut = vide() ? '' : verifierSection(et); mix = null;
  if (!vide() && !defaut && estMixte(et)) { const c = calculerMixte(et); defaut = c.defaut || ''; car = c.h || null; mix = car; tor = null; clearTimeout(attente); if (torM && torM.cle !== cleM()) torM = null; if (mix && !torM) attente = setTimeout(lancerTorsionMixte, 250); return; }
  car = vide() || defaut ? null : caracteristiques(et);
  if (tor && tor.cle !== cleC()) tor = null;
  clearTimeout(attente);
  if (car && !tor) attente = setTimeout(calculerTorsion, 250);
}
function calculerTorsion() {
  if (mix) return; // section mixte : lancerTorsionMixte, déjà programmé
  clearTimeout(attente);
  if (!car || (tor && tor.cle === cleC())) return;
  tor = { cle: cleC(), r: calculerSection(et) };
  afficherResultats();
  if (vueS !== 'dessin' || tor.r.ok) afficherCentre();
}
/** Torsion et cisaillement d'une section mixte (éléments finis, quelques secondes au plus). */
function lancerTorsionMixte() {
  clearTimeout(attente);
  if (!mix || (torM && torM.cle === cleM())) return;
  let r = null; try { r = torsionMixte(et, mix); } catch (err) { r = null; }
  torM = { cle: cleM(), r: r };
  afficherResultats(); afficherMessage();
}
function actualiser() { et = historique.courant(); calculer(); afficher(); }
/** Effet d'une saisie, sans l'enregistrer. */
function apercu(op) { try { const e = JSON.parse(JSON.stringify(historique.courant())); op(e); et = e; message = null; calculer(); afficherCentre(); afficherResultats(); return true; } catch (err) { return false; } }
function revenir() { if (JSON.stringify(et) !== JSON.stringify(historique.courant())) { et = historique.courant(); calculer(); afficherCentre(); afficherResultats(); } }

/* ---------------- liste de gauche ---------------- */
/** Champ numérique : le dessin suit la frappe, Entrée ou quitter le champ enregistre, flèches : ± pas. */
function saisie(cle, v, nom, op, pas) {
  let init = pourChamp(v), t = 0;
  const refuse = (i, m) => { revenir(); i.classList.add('fautif'); signaler(m, 'erreur'); };
  const valider = i => {
    clearTimeout(t);
    const n = lireNombre(i.value);
    if (n === null || !isFinite(n)) { refuse(i, 'Écris un nombre.'); return; }
    i.classList.remove('fautif');
    if (i.value === init) { revenir(); return; }
    try { historique.modifier(q => op(q, n)); } catch (err) { refuse(i, err.message); return; }
    init = i.value; message = null; et = historique.courant(); calculer(); afficherCentre(); afficherResultats(); garder(); annoncerTexte(car ? 'A = ' + frCourt(car.A / 100, 4) + ' cm², Iz = ' + frCourt(car.Iz / 1e4, 4) + ' cm⁴' : defaut);
  };
  const suivre = i => { clearTimeout(t); t = setTimeout(() => { const n = lireNombre(i.value); if (n !== null && isFinite(n) && i.isConnected) apercu(q => op(q, n)); }, 120); };
  return html('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: init, 'aria-label': nom, 'data-cle': cle, oninput: ev => suivre(ev.currentTarget), onchange: ev => valider(ev.currentTarget), onfocus: ev => ev.currentTarget.select(),
    onkeydown: ev => {
      const i = ev.currentTarget, d = { ArrowUp: pas, ArrowDown: -pas }[ev.key], n = lireNombre(i.value);
      if (ev.key === 'Enter') { valider(i); i.select(); } else if (ev.key === 'Escape') { clearTimeout(t); i.value = init; i.classList.remove('fautif'); message = null; revenir(); afficherMessage(); i.select(); } else if (d && n !== null && isFinite(n)) { ev.preventDefault(); i.value = pourChamp(+(n + d).toPrecision(9)); suivre(i); }
    } });
}
function afficherListe() {
  const z = $('#listes'), f = et.forme && FORMES_SECTION[et.forme.cle];
  z.innerHTML = '';
  if (vueS === 'contraintes' && mix) {
    z.append(html('h2', {}, 'Efforts dans la section'), ...Object.keys(EFFORTS).map(k => html('label', { class: 'ligneChamp' }, html('span', {}, EFFORTS[k][0]), saisie('effort-' + k, et.efforts[k], EFFORTS[k][0] + ' en ' + EFFORTS[k][1], (q, v) => { definirEffort(q, k, v); delete q.origine; }, 100), html('span', { class: 'unite' }, EFFORTS[k][1]))),
      aDuBeton(et) ? html('label', { class: 'ligneChamp' }, html('span', {}, 'Béton tendu négligé (béton armé fissuré)'), html('input', { type: 'checkbox', id: 'fissure', checked: !!et.fissure, onchange: ev => { const v = ev.currentTarget.checked; essayer(q => { q.fissure = v; }); } })) : '',
      html('p', { class: 'aide' }, 'Section en plusieurs matériaux : dans chaque matériau, σ = n × σ de la section homogénéisée ; le cisaillement τ (Ty, Tz, Mt) est calculé par éléments finis, matériau par matériau.' + (et.fissure && aDuBeton(et) ? ' Béton fissuré : seul Mfz compte (flexion simple).' : '')));
    return;
  }
  if (vueS === 'contraintes') {
    z.append(html('h2', {}, 'Efforts dans la section'), ...Object.keys(EFFORTS).map(k => html('label', { class: 'ligneChamp' }, html('span', {}, EFFORTS[k][0]), saisie('effort-' + k, et.efforts[k], EFFORTS[k][0] + ' en ' + EFFORTS[k][1], (q, v) => { definirEffort(q, k, v); delete q.origine; }, 100), html('span', { class: 'unite' }, EFFORTS[k][1]))),
      html('p', { class: 'aide', id: 'origine' }, et.origine ? 'Efforts repris de ' + et.origine + '.' : ''), html('h2', {}, 'Afficher'), html('div', { class: 'choixCarte' }, Object.keys(CARTES).map(k => html('button', { type: 'button', 'data-carte': k, class: k === carte ? 'actif' : '', 'aria-pressed': k === carte, onclick: () => { carte = k; afficher(); } }, CARTES[k][0]))), html('p', { class: 'aide' }, 'Mfz positif : la fibre basse est tendue. Le cisaillement compte Ty, Tz et Mt (Ty et Tz passent par le centre de torsion).'));
    return;
  }
  if (vide()) { z.append(html('p', { class: 'aide' }, 'Choisis une forme, ou trace ta section point par point.')); return; }
  blocMateriaux(z);
  if (f) {
    z.append(html('h2', {}, f.nom), ...f.params.map(([k, lib]) => html('label', { class: 'ligneChamp' }, html('span', {}, lib), saisie('p-' + k, et.forme.params[k], lib + ' en millimètres', (q, v) => choisirForme(q, q.forme.cle, Object.assign({}, q.forme.params, { [k]: v })), 5), html('span', { class: 'unite' }, 'mm'))),
      html('button', { type: 'button', id: 'b-points', onclick: () => essayer(q => { q.forme = null; }) }, 'Modifier les points'), html('p', { class: 'aide' }, 'Les points se déplacent aussi à la souris sur le dessin.'));
    return;
  }
  et.contours.forEach((c, k) => {
    const n = et.contours.slice(0, k + 1).filter(q => q.trou).length, nom = c.trou ? 'Trou ' + n : (mix || c.mat ? 'Pièce ' + (k + 1) : 'Contour');
    z.append(html('table', { class: 'points' }, html('caption', {}, nom + (c.type === 'cercle' ? ' (cercle)' : ''), !c.trou && c.mat ? selectMateriau('mat-' + k, c.mat, 'Matériau de la pièce ' + (k + 1), v => essayer(q => definirMateriauContour(q, k, v))) : null, !c.trou && c.mat && et.contours.filter(q => !q.trou).length > 1 ? html('button', { type: 'button', class: 'retirer', title: 'Supprimer cette pièce', onclick: () => essayer(q => supprimerPiece(q, k)) }, 'Supprimer') : null, c.trou ? html('button', { type: 'button', class: 'retirer', title: 'Supprimer ce trou', onclick: () => essayer(q => supprimerTrou(q, k)) }, 'Supprimer') : null),
      html('thead', {}, html('tr', {}, (c.type === 'cercle' ? ['x', 'y', 'rayon'] : ['', 'x', 'y', 'rayon', '']).map(t => html('th', { scope: 'col' }, t)))),
      html('tbody', {}, c.type === 'cercle' ? html('tr', {}, ['x', 'y', 'r'].map(q => html('td', {}, saisie([k, 0, q].join('-'), c[q], nom + ' ' + q, (e, v) => modifierPoint(e, k, 0, { [q]: v }), 1))))
        : c.pts.map((p, i) => html('tr', { class: choisi && choisi.k === k && choisi.i === i ? 'choisi' : '' }, html('th', { scope: 'row' }, String(i + 1)), ['x', 'y', 'r'].map(q => html('td', {}, saisie([k, i, q].join('-'), p[q], nom + ', point ' + (i + 1) + ', ' + (q === 'r' ? 'rayon' : q), (e, v) => modifierPoint(e, k, i, { [q]: v }), 1))), html('td', {}, html('button', { type: 'button', class: 'retirer', title: 'Supprimer le point ' + (i + 1), 'aria-label': 'Supprimer le point ' + (i + 1), onclick: () => essayer(e => supprimerPoint(e, k, i)) }, '×')))))));
  });
  z.append(html('p', { class: 'aide' }, 'Coordonnées en mm. Rayon : arrondit le coin.'));
}

/** Liste des matériaux des sections mixtes. */
function selectMateriau(cle, v, nom, f) { return html('select', { 'data-cle': cle, 'aria-label': nom, onchange: ev => f(ev.currentTarget.value) }, Object.keys(MATERIAUX_SECTION).map(k => html('option', { value: k, selected: k === v }, MATERIAUX_SECTION[k].nom))); }
/** Matériaux : passer en section mixte, matériau de référence, pièces à ajouter. */
function blocMateriaux(z) {
  const d = html('div', { id: 'blocMateriaux' });
  if (!estMixte(et)) {
    d.append(html('h2', {}, 'Matériau'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Plusieurs matériaux ?'), html('select', { 'data-cle': 'mat-section', 'aria-label': 'Matériau de la section, pour en ajouter d\'autres', onchange: ev => { const v = ev.currentTarget.value; if (v) essayer(q => definirMateriauContour(q, q.contours.findIndex(c => !c.trou), v)); } }, [html('option', { value: '' }, 'Un seul (géométrie)')].concat(Object.keys(MATERIAUX_SECTION).map(k => html('option', { value: k }, MATERIAUX_SECTION[k].nom))))),
      html('p', { class: 'aide' }, 'Choisis le matériau de cette section pour lui ajouter des pièces d\'un autre matériau : plat d\'acier, dalle, armatures, lamelles.'));
    z.append(d); return;
  }
  const mats = [...new Set(et.contours.filter(c => !c.trou).map(c => c.mat))];
  d.append(html('h2', {}, 'Plusieurs matériaux'), html('label', { class: 'ligneChamp' }, html('span', {}, 'Matériau de référence'), html('select', { 'data-cle': 'ref', 'aria-label': 'Matériau de référence', onchange: ev => { const v = ev.currentTarget.value; essayer(q => definirReference(q, v)); } }, mats.map(k => html('option', { value: k, selected: k === (mix ? mix.ref : et.materiauRef) }, MATERIAUX_SECTION[k].nom)))),
    html('div', { class: 'ligneBoutons' }, Object.keys(PIECES).map(k => html('button', { type: 'button', 'data-piece': k, onclick: () => boitePiece(k) }, k === 'plat' ? 'Ajouter un plat' : 'Ajouter un rond'))),
    et.contours.filter(c => !c.trou).length === 1 ? html('button', { type: 'button', id: 'b-unMateriau', onclick: () => essayer(retirerMateriaux) }, 'Revenir à un seul matériau') : '',
    html('p', { class: 'aide' }, 'Une pièce posée dans une autre la remplace à cet endroit (armature dans le béton). Les pièces côte à côte travaillent ensemble (collées ou boulonnées).'));
  z.append(d);
}
function boitePiece(genre) {
  const P = PIECES[genre];
  ouvrirBoite({ id: 'piece', titre: P.nom, corps: [html('label', { class: 'champ' }, html('span', {}, 'Matériau'), selectMateriau('piece-mat', genre === 'rond' ? 'B500' : 'S235', 'Matériau de la pièce', () => {}))].concat(P.params.map(([k, nom, v], i) => champ(k, nom, k === 'y' ? '' : pourChamp(v), 'mm', i ? undefined : { autofocus: true })), [html('p', { class: 'aide' }, genre === 'plat' ? 'Laisse « Bas en y » vide : le plat se pose sur le dessus de la section.' : 'Coordonnées du centre, en mm.')]),
    valider: bo => { const mat = bo.querySelector('[data-cle=piece-mat]').value, p = {}; P.params.forEach(([k, nom]) => { const t = bo.querySelector('[name=' + k + ']').value.trim(); if (t === '') return; const n = lireNombre(t); if (n === null) throw new Error(nom + ' : écris un nombre.'); p[k] = n; }); modifier(q => ajouterPiece(q, genre, mat, p)); } });
}

/* ---------------- barres et menus ---------------- */
const BARRE = [
  ['nouvelle', 'Nouvelle section', boiteNouvelle], ['ouvrir', 'Ouvrir', ouvrir], ['enregistrer', 'Enregistrer', enregistrer], ['editer', 'Éditer', editer], null,
  ['annuler', 'Annuler', annuler, 'Ctrl+Z'], ['retablir', 'Rétablir', retablir, 'Ctrl+Y'], null,
  ['point', 'Ajouter un point', () => prendre('point')], ['trou-rond', 'Trou rond', () => essayer(q => ajouterTrou(q, 'cercle'))], ['trou-rect', 'Trou rectangulaire', () => essayer(q => ajouterTrou(q, 'rect'))], ['tourner', 'Tourner', () => essayer(q => transformer(q, 'tourner')), 'Quart de tour'], null,
  ['envoyer', 'Utiliser', boiteUtiliser, 'Utiliser cette section dans Flexion et Ossatures'], ['comparer', 'Garder A', comparerAB, 'Garder cette section comme section A'],
  ['lire', 'Lire', lireTout, 'Lire à voix haute (touche V)'], ['loupe', 'Loupe', loupe, 'Loupe (touche L)']
];
const MENUS = [
  ['Fichier', () => [['Nouvelle section', boiteNouvelle], ['Ouvrir…', ouvrir], ['Reprendre la dernière section', () => { const s = relire(); if (s) remplacer(s.etude); else signaler('Aucune section gardée sur cet ordinateur.', 'info'); }], ['Enregistrer', enregistrer, 'Ctrl+S'], ['Utiliser dans Flexion et Ossatures…', boiteUtiliser], ['Dessin en image (PNG)', exporterPng], ['Éditer la notice', editer]]],
  ['Section', () => [['Ajouter un point', () => prendre('point')], ['Trou rond', () => essayer(q => ajouterTrou(q, 'cercle'))], ['Trou rectangulaire', () => essayer(q => ajouterTrou(q, 'rect'))], ['Tourner d\'un quart de tour', () => essayer(q => transformer(q, 'tourner'))], ['Retourner haut et bas', () => essayer(q => transformer(q, 'retourner'))], ['Symétrie gauche et droite', () => essayer(q => transformer(q, 'miroir'))]]],
  ['Affichage', () => [['Cotes', () => { cotes = !cotes; afficher(); }, '', cotes], ['Lecture facilitée', () => { if (affichage.reg.facile) reglagesParDefaut(); else changerReglages(D.reglagesFaciles()); }, '', affichage.reg.facile], ['Réglages d\'affichage…', boiteReglages], ['Réglages par défaut', reglagesParDefaut], ['Lire à voix haute', lireTout, 'V'], ['Loupe', loupe, 'L', loupeOuverte()]]]
];
MENUS.push(['Modules', () => articlesModules('section')]);
function construire() {
  MENUS.forEach(([nom], i) => $('#menus').append(html('button', { type: 'button', 'data-menu': nom, 'aria-haspopup': 'true', onclick: ev => { ev.stopPropagation(); if (menuOuvert === i) fermerMenus(); else ouvrirMenu(i); }, onmouseenter: () => { if (menuOuvert !== null) ouvrirMenu(i); } }, nom)));
  BARRE.forEach(b => $('#barre').append(b ? html('button', { type: 'button', id: 'b-' + b[0], title: b[3] || false, onclick: b[2] }, b[1]) : html('span', { class: 'sep' })));
  VUES.forEach(([v, t]) => $('#onglets').append(html('button', { type: 'button', role: 'tab', id: 'onglet-' + v, 'data-vue': v, onclick: () => montrer(v) }, t)));
}
function remplirMenu(a, x, y) {
  const m = $('#menu');
  m.innerHTML = '';
  a.forEach(([nom, f, r, coche]) => m.append(html('button', { type: 'button', role: coche === undefined ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': coche === undefined ? false : String(!!coche), class: coche ? 'coche' : '', onclick: () => { fermerMenus(); f(); } }, html('span', {}, nom), r ? html('kbd', {}, r) : null)));
  m.hidden = false;
  m.style.left = Math.max(0, Math.min(x, innerWidth - m.offsetWidth - 4)) + 'px'; m.style.top = Math.max(0, Math.min(y, innerHeight - m.offsetHeight - 4)) + 'px';
  if (auClavier) m.querySelector('button').focus();
}
function ouvrirMenu(i) { const b = $('#menus').children[i], r = b.getBoundingClientRect(); fermerMenus(); origineMenu = b; menuOuvert = i; b.classList.add('ouvert'); remplirMenu(MENUS[i][1](), r.left, r.bottom); }
function fermerMenus() { menuOuvert = null; $('#menu').hidden = true; $('#menu').innerHTML = ''; Array.from($('#menus').children).forEach(b => b.classList.remove('ouvert')); }
function montrer(v) {
  if (v !== 'dessin' && !car) { signaler(vide() ? 'Dessine d\'abord une section.' : defaut, 'info'); return; }
  if (v === 'comparaison' && !et.reference) { signaler('Garde d\'abord une section A.', 'info'); return; }
  vueS = v; message = null; outil = null;
  if (v === 'contraintes' && !tor) calculerTorsion();
  afficher();
}
function prendre(o) { traceEnCours = false; if (vide()) { signaler('Choisis d\'abord une forme, ou « Tracé libre ».'); return; } vueS = 'dessin'; outil = outil === o ? null : o; message = null; afficher(); if (outil) $('#dessin').focus({ preventScroll: true }); }

/* ---------------- affichage ---------------- */
/** Trois colonnes si la place suffit, sinon deux, sinon une seule qui défile. */
function disposer() { const r = innerWidth / parseFloat(getComputedStyle($('#listes')).fontSize); document.body.classList.toggle('deuxColonnes', r < 72 && r >= 38); document.body.classList.toggle('uneColonne', r < 38); }
function afficher() {
  if (vueS !== 'dessin' && !car) vueS = 'dessin';
  disposer();
  const fo = document.activeElement, cle = fo && fo.dataset && fo.dataset.cle;
  afficherListe();
  afficherCentre();
  afficherResultats();
  if (cle && !document.contains(fo)) { const q = $('[data-cle="' + cle + '"]'); if (q) q.focus({ preventScroll: true }); }
}
function afficherCentre() {
  document.title = (et.titre ? et.titre + ' – ' : '') + 'RDM Lycée – Sections';
  $('#titre').textContent = et.titre;
  if ($('#origine')) $('#origine').textContent = et.origine ? 'Efforts repris de ' + et.origine + '.' : '';
  $('#b-annuler').disabled = !historique.peutAnnuler(); $('#b-retablir').disabled = !historique.peutRetablir();
  $('#b-point').classList.toggle('actif', outil === 'point'); $('#b-comparer').textContent = et.reference ? 'Comparer A / B' : 'Garder A';
  $('#b-loupe').classList.toggle('actif', loupeOuverte()); $('#b-loupe').setAttribute('aria-pressed', loupeOuverte());
  majLire();
  document.querySelectorAll('#onglets button').forEach(q => { q.classList.toggle('actif', q.dataset.vue === vueS); q.setAttribute('aria-selected', q.dataset.vue === vueS); q.hidden = vide() || (q.dataset.vue === 'comparaison' && !et.reference); });
  $('#onglets').hidden = vide();
  $('#galerie').hidden = !vide(); if (vide()) galerie();
  const calc = vueS === 'calcul', comp = vueS === 'comparaison';
  $('#zone').hidden = vide() || calc || comp; $('#pageTexte').hidden = !calc && !comp;
  if (calc) afficherCalcul(); else if (comp) afficherComparaison();
  const o = $('#outil');
  o.classList.toggle('actif', !!outil); o.replaceChildren();
  if (outil) o.append(html('strong', {}, 'Outil : ajouter un point'), tracant() ? ' – clique les points l\'un après l\'autre. ' : ' – clique près d\'un côté. ', html('span', { class: 'fin' }, 'Échap ou clic droit pour arrêter.'), html('button', { type: 'button', id: 'arreter', onclick: () => { outil = null; afficher(); } }, 'Arrêter'));
  else o.append(vide() ? 'Choisis une forme.' : (vueS === 'contraintes' ? 'Change les efforts dans la liste : la carte suit.' : 'Change une valeur dans la liste, ou déplace un point numéroté.'));
  afficherMessage();
  if (!$('#zone').hidden) dessiner();
}
const tracant = () => et.contours.length === 1 && et.contours[0].type === 'poly' && (et.contours[0].pts.length < 3 || traceEnCours);
function afficherMessage() {
  const m = $('#message');
  let t = '', g = '';
  if (message) { t = message.texte; g = message.genre; } else if (vide()) { t = ''; } else if (defaut) { t = defaut; g = 'info'; } else if (vueS === 'contraintes' && mix) { try { t = phraseMixte(et, contraintesPage(et, mix)) + (torM && torM.r && (et.efforts.Ty || et.efforts.Tz || et.efforts.Mt) ? ' ' + phraseCisaillement(cisaillementPage(et, torM.r)) : ''); g = 'ok'; } catch (err) { t = err.message; g = 'info'; } } else if (mix) { t = 'A* = ' + frCourt(mix.A / 100, 5) + ' cm²   |   Iz* = ' + frCourt(mix.Iz / 1e4, 5) + ' cm⁴ (en ' + MATERIAUX_SECTION[mix.ref].nom + ')   |   EIz = ' + frCourt(mix.EIz / 1e9, 5) + ' kN·m²'; g = 'ok'; } else if (vueS === 'contraintes') { if (tor && tor.r.ok) { t = phraseContraintes(cartes()); g = 'ok'; } else { t = tor ? tor.r.message : 'Calcul de la torsion…'; g = 'info'; } } else if (vueS === 'comparaison') { t = 'Pour chaque critère, la meilleure valeur est encadrée. Écart de moins de 2 % : presque égal.'; g = 'ok'; } else { t = 'A = ' + frCourt(car.A / 100, 5) + ' cm²   |   Iz = ' + frCourt(car.Iz / 1e4, 5) + ' cm⁴   |   Iy = ' + frCourt(car.Iy / 1e4, 5) + ' cm⁴' + (tor && tor.r.ok ? '   |   J = ' + frCourt(tor.r.J / 1e4, 5) + ' cm⁴' : '   |   calcul de la torsion…'); g = 'ok'; }
  m.textContent = t; m.className = g; m.hidden = !t;
  const s = vide() && !message && relire();
  if (s) { m.hidden = false; m.className = 'info'; m.append('Section gardée sur cet ordinateur : ' + (s.etude.titre || 'sans nom') + ' (' + new Date(s.date).toLocaleDateString('fr-FR') + '). ', html('button', { type: 'button', id: 'reprendre', onclick: () => remplacer(s.etude) }, 'Reprendre'), ' ', html('button', { type: 'button', id: 'oublier', onclick: () => { try { stockage().removeItem(CLE_SECTION); } catch (err) { /* rien */ } afficher(); } }, 'Effacer')); }
}
function afficherResultats() {
  const z = $('#resultats');
  z.hidden = vide() || vueS === 'comparaison';
  if (z.hidden) return;
  z.replaceChildren(html('h2', {}, 'Résultats'));
  if (!car) { z.append(html('p', {}, defaut)); return; }
  if (mix) { resultatsMixtes(z); return; }
  z.append(html('table', {}, html('tbody', {}, lignesResultats(car, tor && tor.r).map(l => html('tr', { title: l[3] || false }, html('th', { scope: 'row' }, l[0], l[1] ? html('em', {}, ' ' + l[1]) : null), html('td', {}, l[2]))))), html('p', { class: 'aide' }, !tor ? 'Torsion en cours de calcul…' : 'Torsion et cisaillement par éléments finis' + (tor && tor.r.ok ? ' (' + fr(tor.r.triangles) + ' triangles à 6 nœuds, coefficient de Poisson nul).' : '.')));
  if (affichage.reg.facile) z.append(html('h2', {}, 'Description'), html('ul', {}, decrireSection(et).map(t => html('li', {}, t))));
}
/** Résultats d'une section mixte : caractéristiques homogénéisées, contraintes par matériau. */
function resultatsMixtes(z) {
  z.append(html('table', {}, html('tbody', {}, lignesMixtes(et, mix).map(l => html('tr', { title: l[3] || false }, html('th', { scope: 'row' }, l[0], l[1] ? html('em', {}, ' ' + l[1]) : null), html('td', {}, l[2]))))));
  let q = null; try { q = contraintesPage(et, mix); } catch (err) { z.append(html('p', { class: 'aide' }, err.message)); }
  if (q && q.fissure) z.append(html('h2', {}, 'Béton armé fissuré'), html('table', { id: 'tableauFissure' }, html('tbody', {}, [['Hauteur de béton comprimé', 'x', frCourt(q.x, 4) + ' mm', 'axe neutre à ' + frCourt(q.x, 4) + ' mm du bord comprimé'], ['Moment quadratique fissuré', 'Ifiss', frCourt(q.Ifiss / 1e4, 5) + ' cm⁴', 'béton tendu enlevé, en ' + MATERIAUX_SECTION[mix.ref].nom], ['Rigidité fissurée', 'EIfiss', frCourt(q.EI / 1e9, 5) + ' kN·m²', 'au lieu de ' + frCourt(mix.EIz / 1e9, 5) + ' sans fissure']].map(l => html('tr', { title: l[3] }, html('th', { scope: 'row' }, l[0], html('em', {}, ' ' + l[1])), html('td', {}, l[2]))))), html('p', { class: 'aide' }, 'Les valeurs du haut (A*, Iz*) sont celles de la section entière, sans fissure.'));
  if (q) z.append(html('h2', {}, 'Contraintes' + (q.fissure ? ' (béton fissuré)' : '')), html('table', { id: 'contraintesMateriaux' }, html('thead', {}, html('tr', {}, ['Matériau', 'σ min', 'σ max', 'résistance'].map(t => html('th', { scope: 'col' }, t)))), html('tbody', {}, q.materiaux.map(m => { const r = MATERIAUX_SECTION[m.mat], taux = Math.max(Math.abs(m.min), Math.abs(m.max)) / r.f; return html('tr', {}, html('th', { scope: 'row' }, m.nom), html('td', {}, frCourt(m.min, 4)), html('td', {}, frCourt(m.max, 4)), html('td', {}, r.nomF + ' ' + fr(r.f) + ' (' + frCourt(100 * taux, 3) + ' %)')); }))),
    html('p', { class: 'aide' }, 'Contraintes en MPa, sous les efforts de l\'onglet Contraintes (Mfz = ' + fr(et.efforts.Mz) + ' N·m). Pourcentage : contrainte / résistance caractéristique, sans coefficient de sécurité.'));
  z.append(html('p', { class: 'aide' }, 'Section homogénéisée : chaque matériau compte n = E / E de référence fois son aire. Hypothèses : sections planes, matériaux collés sans glissement, élastiques. Sources : ' + [...new Set(et.contours.filter(c => !c.trou).map(c => MATERIAUX_SECTION[c.mat].source))].join(' ; ') + '.'));
  torsionMixteResultats(z);
  if (affichage.reg.facile) z.append(html('h2', {}, 'Description'), html('ul', {}, decrireMixte(et).map(t => html('li', {}, t))));
}
/** Tableau Torsion et cisaillement d'une section mixte, et τ maximal de chaque matériau sous les efforts de la page. */
function torsionMixteResultats(z) {
  z.append(html('h2', {}, 'Torsion et cisaillement'));
  if (!torM) { z.append(html('p', { class: 'aide' }, 'Torsion en cours de calcul…')); return; }
  const r = torM.r;
  if (!r) { z.append(html('p', { class: 'aide' }, 'Le maillage n’a pas abouti : simplifie le contour des pièces.')); return; }
  z.append(html('table', { id: 'torsionMixte' }, html('tbody', {}, lignesTorsionMixte(r).map(l => html('tr', { title: l[3] || false }, html('th', { scope: 'row' }, l[0], l[1] ? html('em', {}, ' ' + l[1]) : null), html('td', {}, l[2]))))));
  const e = et.efforts, c = cisaillementPage(et, r);
  z.append(html('table', { id: 'cisaillementMateriaux' }, html('thead', {}, html('tr', {}, ['Matériau', 'G (MPa)', 'τ max (MPa)'].map(t => html('th', { scope: 'col' }, t)))), html('tbody', {}, c.materiaux.map(m => html('tr', {}, html('th', { scope: 'row' }, m.nom), html('td', {}, fr(m.G) + (m.indicatifG ? ' (indicatif)' : '')), html('td', {}, frCourt(m.tauMax, 4)))))),
    html('p', { class: 'aide' }, 'τ sous Ty = ' + fr(e.Ty || 0) + ' N, Tz = ' + fr(e.Tz || 0) + ' N et Mt = ' + fr(e.Mt || 0) + ' N·m (onglet Contraintes). Éléments finis : ' + fr(r.triangles) + ' triangles à 6 nœuds ; chaque matériau a son module de cisaillement G. Hypothèses : pièces collées sans glissement, béton non fissuré, coefficient de Poisson négligé dans le cisaillement d’effort tranchant. Modules G : ' + sourcesG(et) + '.'));
}
function galerie() {
  const z = $('#galerie');
  if (z.childElementCount) return;
  z.append(html('h2', {}, 'Choisis une forme'), html('div', { class: 'choixForme' }, Object.keys(FORMES_SECTION).map(k => html('button', { type: 'button', 'data-forme': k, onclick: () => essayer(q => choisirForme(q, k)) }, vignette(k), html('span', {}, FORMES_SECTION[k].nom)))),
    html('div', { class: 'ligneBoutons' }, html('button', { type: 'button', id: 'b-profil', onclick: boiteProfil }, 'Profilé du commerce (IPE, HEA, HEB)'), html('button', { type: 'button', id: 'b-libre', onclick: () => { if (essayer(tracerLibre)) { outil = 'point'; afficher(); $('#dessin').focus({ preventScroll: true }); } } }, 'Tracé libre, point par point')),
    html('h2', {}, 'Sections en plusieurs matériaux'), html('div', { class: 'choixCarte' }, EXEMPLES_MIXTES.map((q, i) => html('button', { type: 'button', 'data-exemple-mixte': i, onclick: () => remplacer(q.creer()) }, html('strong', {}, q.nom), html('span', { class: 'aide' }, ' – ' + q.aide)))));
}
function chemin(contours, X, Y) {
  return contours.map(c => {
    if (c.type === 'cercle') { const r = Math.abs(X(c.x + c.r) - X(c.x)); return `M${X(c.x) - r},${Y(c.y)}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0z`; }
    if (c.pts.length < 2) return '';
    return aretes(c).map((e, i) => { const d = i ? '' : 'M' + (e.t === 'l' ? X(e.a.x) + ',' + Y(e.a.y) : X(e.c.x + e.r * Math.cos(e.d0)) + ',' + Y(e.c.y + e.r * Math.sin(e.d0))); if (e.t === 'l') return d + 'L' + X(e.b.x) + ',' + Y(e.b.y); const r = Math.abs(X(e.r) - X(0)); return d + `A${r},${r} 0 0,${e.d1 > e.d0 ? 0 : 1} ${X(e.c.x + e.r * Math.cos(e.d1))},${Y(e.c.y + e.r * Math.sin(e.d1))}`; }).join('') + 'z';
  }).join('');
}
function vignette(k) {
  const e = sectionVide(), g = svg('svg', { viewBox: '0 0 120 100', 'aria-hidden': 'true' });
  choisirForme(e, k);
  const b = enveloppe(e), q = Math.min(96 / (b.x1 - b.x0), 80 / (b.y1 - b.y0)), X = x => 60 + q * (x - (b.x0 + b.x1) / 2), Y = y => 50 - q * (y - (b.y0 + b.y1) / 2);
  svg('path', { d: chemin(e.contours, X, Y), class: 'matiereSection', 'fill-rule': 'evenodd' }, g);
  return g;
}

/* ---------------- dessin ---------------- */
let plan = null;
function X(x) { return geo.ox + geo.k * x; }
function Y(y) { return geo.oy - geo.k * y; }
function largeurT(t, taille) { return t.length * taille * 0.56 + 8; }
function etiquette(g, t, x, y, o) {
  const taille = affichage.reg.facile ? 14 : (o.petit ? 12 : 13), l = largeurT(t, taille), h = taille * 1.25, p = plan.placer(l, h, D.positionsAutour(x, y, l, h, o.ecart || 8, o.cotes || 'dghb', 7, 8), r => D.traitRappel([x - 4, y - 4, x + 4, y + 4], r, 16));
  if (!p) return;
  if (p.trait) svg('line', { x1: p.trait[0], y1: p.trait[1], x2: p.trait[2], y2: p.trait[3], class: 'traitRappel' }, g);
  svg('rect', { x: p.x, y: p.y, width: l, height: h, class: 'fond' }, g);
  texteSvg(g, p.x + l / 2, p.y + h * 0.77, t, { class: o.classe || '', 'text-anchor': 'middle', style: 'font-size:' + taille + 'px' });
}
function rond(v) { const p = Math.pow(10, Math.floor(Math.log10(v))); return [1, 2, 5, 10].map(q => q * p).find(q => q >= v * 0.999); }
function dessiner() {
  const s = $('#dessin'), S = D.echelle(affichage.reg), cw = Math.max(1, s.clientWidth), ch = Math.max(1, s.clientHeight), kz = S > 1 ? 1 / S : Math.max(1, 300 / cw, 220 / ch), pts = pointsDe(et);
  s.innerHTML = '';
  geo.W = cw * kz; geo.H = ch * kz;
  s.setAttribute('viewBox', `0 0 ${geo.W} ${geo.H}`);
  s.classList.toggle('outil', !!outil);
  let b = { x0: -60, x1: 60, y0: 0, y1: 100 };
  if (pts.length > 1 || et.contours.some(c => c.type === 'cercle')) { b = enveloppeBrute(); }
  if (traceEnCours || (outil === 'point' && pts.length < 3)) b = { x0: -120, x1: 120, y0: 0, y1: 160 };
  if (glisse) b = glisse.cadre;
  const mx = Math.min(cotes ? 100 : 80, geo.W * 0.2), my = Math.min(64, geo.H * 0.2);
  geo.k = Math.min((geo.W - 2 * mx) / Math.max(b.x1 - b.x0, 1e-6), (geo.H - 2 * my) / Math.max(b.y1 - b.y0, 1e-6));
  geo.ox = geo.W / 2 - geo.k * (b.x0 + b.x1) / 2; geo.oy = geo.H / 2 + geo.k * (b.y0 + b.y1) / 2; geo.pas = rond(16 / geo.k); geo.cadre = b;
  plan = D.creerPlan([2, 2, geo.W - 2, geo.H - 2], 2);
  const g = svg('g', { id: 'gSection' }, s), ct = vueS === 'contraintes' && ((tor && tor.r.ok) || mix);
  if (affichage.reg.quadrillage && !ct) grille(g);
  if (estMixte(et)) { dessinerMatieres(g); if (ct && mix) dessinerSigmaMixte(g); } else if (ct) dessinerCarte(g); else svg('path', { d: chemin(et.contours, X, Y), class: 'matiereSection', 'fill-rule': 'evenodd' }, g);
  if (!ct) pts.forEach(p => plan.rect([X(p.x) - 5, Y(p.y) - 5, X(p.x) + 5, Y(p.y) + 5]));
  if (car) reperes(g, ct);
  if (car && !ct && cotes && mx >= 52 && my >= 44) dessinerCotes(g);
  if (!ct) points(g, pts);
  copierDessin();
}
/** Section mixte : chaque matière avec sa couleur ET son motif (bois hachuré, béton pointillé, acier plein), légende écrite. */
const NATURE = { acier: 'Acier', bois: 'Bois', beton: 'Béton', alu: 'Aluminium' };
function dessinerMatieres(g) {
  const defs = svg('defs', {}, g);
  [['motif-bois', 'M0,8L8,0', 8], ['motif-beton', 'M2,2h0.1M6,5h0.1M3,7h0.1', 8], ['motif-alu', 'M0,0L8,8M0,8L8,0', 8]].forEach(([id, d, t]) => { const p = svg('pattern', { id, width: t, height: t, patternUnits: 'userSpaceOnUse' }, defs); svg('path', { d, class: 'traitMotif' }, p); });
  const ordre = et.contours.map((c, k) => ({ c, k, a: c.type === 'cercle' ? Math.PI * c.r * c.r : Math.abs(c.pts.reduce((s, p, i) => { const q = c.pts[(i + 1) % c.pts.length]; return s + p.x * q.y - q.x * p.y; }, 0) / 2) })).sort((u, v) => (u.c.trou === v.c.trou ? v.a - u.a : (u.c.trou ? 1 : -1)));
  ordre.forEach(({ c, k }) => {
    const d = chemin([c], X, Y);
    if (c.trou) { svg('path', { d, class: 'trouSection' }, g); return; }
    const n = MATERIAUX_SECTION[c.mat] ? MATERIAUX_SECTION[c.mat].nature : 'acier';
    svg('path', { d, class: 'matiere-' + n, 'data-bulle': 'Pièce ' + (k + 1) + ' : ' + (MATERIAUX_SECTION[c.mat] || { nom: '?' }).nom }, g);
    if (n !== 'acier') svg('path', { d, fill: 'url(#motif-' + n + ')', class: 'motifMatiere' }, g);
  });
  // légende
  const mats = [...new Set(et.contours.filter(c => !c.trou && c.mat).map(c => c.mat))];
  mats.forEach((m, i) => { const n = MATERIAUX_SECTION[m].nature, y = geo.H - 14 - 18 * (mats.length - 1 - i); svg('rect', { x: 12, y: y - 11, width: 16, height: 13, class: 'matiere-' + n }, g); if (n !== 'acier') svg('rect', { x: 12, y: y - 11, width: 16, height: 13, fill: 'url(#motif-' + n + ')', class: 'motifMatiere' }, g); texteSvg(g, 34, y, MATERIAUX_SECTION[m].nom + (mix ? ', n = ' + frCourt(mix.n[m], 3) : ''), { style: 'font-size:12px' }); plan.rect([8, y - 14, 220, y + 4]); });
}
/** Diagramme σ(y) à droite de la section : un trait par pièce (discontinu aux changements de matériau). */
function dessinerSigmaMixte(g) {
  let q; try { q = contraintesPage(et, mix); } catch (err) { return; }
  const b = geo.cadre, x0 = X(b.x1) + 60, larg = Math.max(40, geo.W - x0 - 70), smax = Math.max(1e-9, ...q.materiaux.map(m => Math.max(Math.abs(m.min), Math.abs(m.max)))), k = larg / 2 / smax, xm = x0 + larg / 2;
  if (larg < 40) return;
  svg('line', { x1: xm, y1: Y(b.y0) + 10, x2: xm, y2: Y(b.y1) - 10, class: 'axeSection' }, g);
  texteSvg(g, xm, Y(b.y1) - 18, 'σ (MPa), + traction', { 'text-anchor': 'middle', class: 'titreDiagramme', style: 'font-size:12px' }); plan.rect([xm - 70, Y(b.y1) - 32, xm + 70, Y(b.y1) - 12]);
  const sig = (x, y, mat) => q.sigma ? q.sigma(x, y, mat) : 0;
  et.contours.forEach((c, kk) => {
    if (c.trou) return;
    const l = c.type === 'cercle' ? [{ x: c.x, y: c.y - c.r }, { x: c.x, y: c.y + c.r }] : c.pts, ys = l.map(p => p.y), y1 = Math.min(...ys), y2 = Math.max(...ys), xc = l.reduce((s, p) => s + p.x, 0) / l.length, n = 12, pts = [];
    for (let i = 0; i <= n; i++) { const y = y1 + (y2 - y1) * i / n; pts.push([xm + k * sig(xc, y, c.mat), Y(y)]); }
    const nat = MATERIAUX_SECTION[c.mat].nature;
    svg('path', { d: 'M' + xm + ',' + Y(y1) + pts.map(p => 'L' + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join('') + 'L' + xm + ',' + Y(y2) + 'Z', class: 'sigma-' + nat }, g);
  });
  q.materiaux.forEach(m => [['max', 'ouMax'], ['min', 'ouMin']].forEach(([v, o]) => { if (Math.abs(m[v]) < 1e-9 * smax || !m[o]) return; const x = xm + k * m[v], y = Y(m[o].y); svg('circle', { cx: x, cy: y, r: 3.5, class: 'extreme' }, g); etiquette(g, frCourt(m[v], 3) + ' (' + NATURE[MATERIAUX_SECTION[m.mat].nature] + ')', x, y, { classe: 'valeurExtreme', petit: true, cotes: m[v] > 0 ? 'dhbg' : 'ghbd' }); }));
  if (q.fissure) { const y = Y(q.y0); svg('line', { x1: X(b.x0) - 20, y1: y, x2: xm + larg / 2, y2: y, class: 'axeNeutre' }, g); etiquette(g, 'axe neutre', X(b.x0) - 20, y, { classe: 'discret', petit: true, cotes: 'gh' }); }
}
function enveloppeBrute() { const l = et.contours.flatMap(c => (c.type === 'cercle' ? [{ x: c.x - c.r, y: c.y - c.r }, { x: c.x + c.r, y: c.y + c.r }] : c.pts)), f = q => l.map(p => p[q]), b = { x0: Math.min(...f('x')), x1: Math.max(...f('x')), y0: Math.min(...f('y')), y1: Math.max(...f('y')) }; if (b.x1 - b.x0 < 1e-6 && b.y1 - b.y0 < 1e-6) return { x0: b.x0 - 60, x1: b.x0 + 60, y0: b.y0 - 40, y1: b.y0 + 60 }; return b; }
function grille(g) {
  const p = geo.pas;
  let d = '';
  for (let i = Math.ceil((0 - geo.ox) / geo.k / p); X(i * p) <= geo.W; i++) d += `M${X(i * p).toFixed(1)},0V${geo.H}`;
  for (let j = Math.ceil((geo.oy - geo.H) / geo.k / p); Y(j * p) >= 0; j++) d += `M0,${Y(j * p).toFixed(1)}H${geo.W}`;
  svg('path', { d, class: 'grille' }, g);
  texteSvg(g, geo.W - 10, geo.H - 10, 'grille : ' + fr(p) + ' mm', { class: 'discret', 'text-anchor': 'end' });
  plan.rect([geo.W - 130, geo.H - 26, geo.W, geo.H]);
}
function reperes(g, ct) {
  const gx = X(car.x), gy = Y(car.y), b = geo.cadre, R = 24;
  if (!ct) {
    svg('line', { x1: X(b.x0) - R, y1: gy, x2: X(b.x1) + R, y2: gy, class: 'axeSection' }, g); svg('line', { x1: gx, y1: Y(b.y0) + R, x2: gx, y2: Y(b.y1) - R, class: 'axeSection' }, g);
    texteSvg(g, X(b.x1) + R + 4, gy + 4, 'z', { class: 'discret' }); texteSvg(g, gx + 6, Y(b.y1) - 14, 'y', { class: 'discret' }); plan.rect([gx + 4, Y(b.y1) - 26, gx + 16, Y(b.y1) - 10]);
    if (Math.abs(car.alpha) > 1e-3 && Math.abs(Math.abs(car.alpha) - Math.PI / 2) > 1e-3) { const L = 0.6 * Math.max(b.x1 - b.x0, b.y1 - b.y0) * geo.k; [0, Math.PI / 2].forEach((d, i) => { const a = car.alpha + d, dx = Math.cos(a) * L, dy = -Math.sin(a) * L; svg('line', { x1: gx - dx, y1: gy - dy, x2: gx + dx, y2: gy + dy, class: 'axePrincipal' }, g); etiquette(g, String(i + 1), gx + dx * 0.96, gy + dy * 0.96, { petit: true, ecart: 4, classe: 'nomAxe' }); }); }
  }
  svg('path', { d: `M${gx - 6},${gy}h12M${gx},${gy - 6}v12`, class: 'pointG' }, g); svg('circle', { cx: gx, cy: gy, r: 4, class: 'pointG' }, g);
  plan.rect([gx - 6, gy - 6, gx + 6, gy + 6]);
  etiquette(g, 'G', gx, gy, { classe: 'valeurExtreme', cotes: 'dbhg' });
  if (tor && tor.r.ok) { const cx = gx + geo.k * tor.r.xc, cy = gy - geo.k * tor.r.yc; if (cx > 0 && cx < geo.W && cy > 0 && cy < geo.H) { svg('rect', { x: cx - 5, y: cy - 5, width: 10, height: 10, class: 'pointC' }, g); if (Math.hypot(cx - gx, cy - gy) > 8) etiquette(g, 'C', cx, cy, { classe: 'valeurLiaison', cotes: 'dghb' }); } }
}
/** Cotes : hauteur et largeur hors de la section, épaisseurs sur place, rayons et trous en texte. */
function dessinerCotes(g) {
  const b = geo.cadre, trait = (x1, y1, x2, y2, c) => svg('line', { x1, y1, x2, y2, class: c || 'cote' }, g), bout = (x, y) => trait(x - 4, y + 4, x + 4, y - 4), taille = affichage.reg.facile ? 14 : 12, E = 34;
  cotesSection(et).sort((p, q) => (q.cote ? 1 : 0) - (p.cote ? 1 : 0)).forEach(c => {
    if (c.axe === 'texte') { etiquette(g, c.texte, X(c.x), Y(c.y), { petit: true, classe: 'texteCote', cotes: 'dghb', ecart: 10 }); return; }
    const hor = c.axe === 'x', p = hor ? X(c.a) : Y(c.a), q = hor ? X(c.b) : Y(c.b), long = Math.abs(q - p), ligne = c.cote === 'bas' ? Y(b.y0) + E : (c.cote === 'haut' ? Y(b.y1) - E : (c.cote === 'gauche' ? X(b.x0) - E : (c.cote === 'droite' ? X(c.sur) + 14 : (hor ? Y(c.sur) : X(c.sur))))), hors = long < 16 ? 12 : 0, sur = hor ? Y(c.sur) : X(c.sur), s = ligne > sur ? 1 : -1;
    const pt = (u, v) => (hor ? [u, v] : [v, u]), L = (u1, v1, u2, v2, k) => trait(...pt(u1, v1), ...pt(u2, v2), k);
    L(Math.min(p, q) - hors, ligne, Math.max(p, q) + hors, ligne);
    [p, q].forEach(u => { bout(...pt(u, ligne)); if (c.cote) L(u, sur + 4 * s, u, ligne + 5 * s, 'cote rappel'); });
    const m = (p + q) / 2, l = largeurT(c.texte, taille), h = taille * 1.3;
    if (c.cote === 'gauche' && long > l) { const x = ligne - 6; texteSvg(g, x, m, c.texte, { class: 'texteCote', 'text-anchor': 'middle', transform: `rotate(-90 ${x} ${m})`, style: 'font-size:' + taille + 'px' }); plan.rect([x - h, m - l / 2, x + 4, m + l / 2]); plan.rect([ligne - 2, Math.min(p, q), ligne + 2, Math.max(p, q)]); } else if ((c.cote === 'bas' || c.cote === 'haut') && long > l) { const y = c.cote === 'bas' ? ligne + h : ligne - 6; texteSvg(g, m, y, c.texte, { class: 'texteCote', 'text-anchor': 'middle', style: 'font-size:' + taille + 'px' }); plan.rect([m - l / 2, y - h, m + l / 2, y + 3]); } else { const z = Math.max(p, q) + hors; etiquette(g, c.texte, ...(hor ? (c.cote === 'bas' ? [m, ligne + 4] : (c.cote === 'haut' ? [m, ligne - 4] : [z, ligne])) : [ligne, m]), { petit: true, classe: 'texteCote', cotes: hor && c.cote ? (c.cote === 'bas' ? 'bdg' : 'hdg') : 'dghb', ecart: 6 }); }
  });
}
function points(g, pts) {
  const beaucoup = pts.length > 40;
  pts.forEach(p => {
    const x = X(p.x), y = Y(p.y), on = choisi && choisi.k === p.k && choisi.i === p.i, c = svg('g', { class: 'noeud' + (on ? ' origine' : ''), 'data-k': p.k, 'data-i': p.i, 'data-bulle': (p.cercle ? 'Centre du cercle' : 'Point ' + (p.i + 1)) + ' : x = ' + fr(+p.x.toPrecision(6)) + ' mm, y = ' + fr(+p.y.toPrecision(6)) + ' mm' }, g);
    svg('circle', { cx: x, cy: y, r: affichage.reg.facile ? 6 : 4.5, class: 'point' }, c);
    svg('circle', { cx: x, cy: y, r: 13, class: 'prise' }, c);
  });
  if (!beaucoup) pts.forEach(p => { if (!p.cercle) etiquette(g, String(p.i + 1), X(p.x), Y(p.y), { classe: 'numero', petit: true, ecart: 5 }); });
  if (choisi && auClavier && document.activeElement === $('#dessin')) { const p = pts.find(q => q.k === choisi.k && q.i === choisi.i); if (p) svg('rect', { x: X(p.x) - 14, y: Y(p.y) - 14, width: 28, height: 28, class: 'selection' }, g); }
}
function cartes() { const e = et.efforts; return contraintes(tor.r, { N: e.N, Ty: e.Ty, Tz: e.Tz, Mz: e.Mz * 1000, My: e.My * 1000, Mt: e.Mt * 1000 }); }
const BANDES = 8;
function dessinerCarte(g) {
  const q = cartes(), v = q[CARTES[carte][1]], lo = Math.min(...v), hi = Math.max(...v), signe = carte === 's', h = q.hors || q, m = (signe ? Math.max(Math.abs(lo), Math.abs(hi)) : (carte === 'tau' ? h.tauMax : h.vmMax).val) || 1, n = signe ? 4 : BANDES, r = tor.r;
  const noms = [], seuils = [];
  if (signe) { for (let i = n; i >= 1; i--) noms.push('bc' + i); for (let i = 1; i <= n; i++) noms.push('bt' + i); for (let i = 1 - n; i < n; i++) seuils.push(m * i / n); } else { for (let i = 1; i <= n; i++) noms.push('bq' + i); for (let i = 1; i < n; i++) seuils.push(m * i / n); }
  const c = cheminsBandes(r.m.tri, k => [X(r.m.noeuds[k].x + car.x), Y(r.m.noeuds[k].y + car.y), v[k]], seuils);
  Object.keys(c).forEach(k => svg('path', { d: c[k], class: 'bande ' + noms[k] }, g));
  svg('path', { d: chemin(et.contours, X, Y), class: 'contourCarte', 'fill-rule': 'evenodd' }, g);
  // légende
  const L = [];
  if (signe) { for (let i = n; i >= 1; i--) L.push(['bt' + i, '+' + frCourt(m * i / n, 3)]); for (let i = 1; i <= n; i++) L.push(['bc' + i, '−' + frCourt(m * i / n, 3)]); } else for (let i = n; i >= 1; i--) L.push(['bq' + i, frCourt(m * i / n, 3)]);
  texteSvg(g, 12, 20, CARTES[carte][0] + ' (MPa)' + (signe ? ', + traction, − compression' : ''), { class: 'titreDiagramme', style: 'font-size:13px' });
  L.forEach(([c, t], i) => { svg('rect', { x: 12, y: 30 + 17 * i, width: 16, height: 14, class: 'bande ' + c }, g); texteSvg(g, 34, 41 + 17 * i, t, { style: 'font-size:12px' }); });
  plan.rect([0, 0, 100, 32 + 17 * L.length]);
  plan.rect([0, 0, largeurT(CARTES[carte][0] + ' (MPa)' + (signe ? ', + traction, − compression' : ''), 13) + 16, 28]);
  const marque = (o, nom) => { const x = X(o.x), y = Y(o.y); svg('circle', { cx: x, cy: y, r: 4.5, class: 'extreme' }, g); plan.rect([x - 5, y - 5, x + 5, y + 5]); etiquette(g, nom + ' ' + frCourt(o.val, 4) + ' MPa', x, y, { classe: 'valeurExtreme', ecart: 10, cotes: x < geo.W / 2 ? 'ghbd' : 'dhbg' }); };
  if (signe) { if (q.sMax.val > 1e-9) marque(q.sMax, 'traction'); if (q.sMin.val < -1e-9) marque(q.sMin, 'compression'); } else { marque(carte === 'tau' ? h.tauMax : h.vmMax, 'maximum'); if (q.hors && q.tauMax.val > 1.02 * h.tauMax.val) tor.r.vifs.forEach(p => svg('circle', { cx: X(p.x), cy: Y(p.y), r: geo.k * q.hors.rayon, class: 'angleVif' }, g)); };
}

/* ---------------- calcul pas à pas, comparaison ---------------- */
function afficherCalcul() {
  const z = $('#pageTexte'), r = rectanglesDe(et), f = v => frCourt(v, 5);
  z.replaceChildren();
  if (mix) { calculMixte(z); return; }
  if (!r) { z.append(html('h2', {}, 'Calcul de Iz'), html('p', {}, 'Cette section n\'est pas faite de rectangles : elle a des arrondis, des cercles ou des côtés inclinés. Le logiciel fait le tour du contour et additionne de petites aires (formule de Green).'), html('p', {}, 'Résultat : A = ' + f(car.A / 100) + ' cm², centre de gravité à y = ' + f(car.y) + ' mm, Iz = ' + f(car.Iz / 1e4) + ' cm⁴.'), html('p', { class: 'aide' }, 'Pour voir le calcul à la main, mets les rayons à 0 sur une section en I, en T, en U ou en L.')); return; }
  const A = r.reduce((s, q) => s + q.b * q.h, 0), Sx = r.reduce((s, q) => s + q.b * q.h * (q.y + q.h / 2), 0), y = Sx / A;
  const lignes = r.map((q, i) => { const a = q.b * q.h, c = q.y + q.h / 2, d = c - y; return ['R' + (i + 1), fr(q.b) + ' × ' + fr(q.h), f(a), f(c), f(a * c), f(q.b * q.h ** 3 / 12), f(d), f(a * d * d)]; });
  const Io = r.reduce((s, q) => s + q.b * q.h ** 3 / 12, 0), Id = r.reduce((s, q) => s + q.b * q.h * (q.y + q.h / 2 - y) ** 2, 0);
  z.append(html('h2', {}, 'Calcul de Iz, à la main'), html('p', {}, 'La section est coupée en ' + r.length + ' rectangle' + (r.length > 1 ? 's' : '') + ', de bas en haut. Dimensions en mm.'), html('div', { class: 'defile' }, html('table', { class: 'tableCalcul' }, html('thead', {}, html('tr', {}, ['', 'b × h', 'A = b·h', 'y du milieu', 'A·y', 'b·h³/12', 'd = y − yG', 'A·d²'].map(t => html('th', { scope: 'col' }, t)))), html('tbody', {}, lignes.map(l => html('tr', {}, l.map((t, i) => html(i ? 'td' : 'th', {}, t)))), html('tr', { class: 'somme' }, ['Somme', '', f(A), '', f(Sx), f(Io), '', f(Id)].map((t, i) => html(i ? 'td' : 'th', {}, t)))))),
    html('ol', {}, html('li', {}, 'Aire : A = ' + f(A) + ' mm² = ' + f(A / 100) + ' cm².'), html('li', {}, 'Centre de gravité : yG = ΣA·y / A = ' + f(Sx) + ' / ' + f(A) + ' = ' + f(y) + ' mm.'), html('li', {}, 'Théorème de Huygens : Iz = Σ(b·h³/12) + Σ(A·d²) = ' + f(Io) + ' + ' + f(Id) + ' = ' + f(Io + Id) + ' mm⁴, soit ', html('strong', {}, f((Io + Id) / 1e4) + ' cm⁴'), '.'), html('li', {}, 'Module de flexion : Wel = Iz / v = ' + f(Io + Id) + ' / ' + f(Math.max(car.haut, car.bas)) + ' = ' + f(car.WelZ) + ' mm³, soit ' + f(car.WelZ / 1e3) + ' cm³.')));
}
/** Calcul de Iz* à la main : une ligne par pièce, chaque aire comptée n fois. */
function calculMixte(z) {
  const t = tableauHomogene(et, mix), f = v => frCourt(Math.abs(v) < 1e-9 ? 0 : v, 5), r = MATERIAUX_SECTION[mix.ref];
  z.append(html('h2', {}, 'Section homogénéisée, à la main'), html('p', {}, 'Matériau de référence : ' + r.nom + ' (E = ' + fr(r.E) + ' MPa). Chaque pièce compte n = E / ' + fr(r.E) + ' fois ; une pièce posée dans une autre compte (n − n du dessous). Dimensions en mm.'),
    html('div', { class: 'defile' }, html('table', { class: 'tableCalcul' }, html('thead', {}, html('tr', {}, ['Pièce', 'Matériau', 'n', 'A', 'n·A', 'y du centre', 'n·A·y', 'n·I propre', 'd = y − yG', 'n·A·d²'].map(q => html('th', { scope: 'col' }, q)))),
      html('tbody', {}, t.lignes.map(q => html('tr', {}, [String(q.k + 1), q.mat, frCourt(q.w, 4), f(q.A), f(q.w * q.A), f(q.y), f(q.w * q.A * q.y), f(q.w * q.Ip), f(q.d), f(q.w * q.A * q.d * q.d)].map((x, i) => html(i ? 'td' : 'th', {}, x)))), html('tr', { class: 'somme' }, ['Somme', '', '', '', f(t.A), '', f(t.S), f(t.Io), '', f(t.Id)].map((x, i) => html(i ? 'td' : 'th', {}, x)))))),
    html('ol', {}, html('li', {}, 'Aire homogénéisée : A* = Σ n·A = ' + f(t.A) + ' mm².'), html('li', {}, 'Centre de gravité : yG = Σ n·A·y / A* = ' + f(t.S) + ' / ' + f(t.A) + ' = ' + f(t.S / t.A) + ' mm.'), html('li', {}, 'Huygens : Iz* = Σ n·I propre + Σ n·A·d² = ' + f(t.Io) + ' + ' + f(t.Id) + ' = ', html('strong', {}, f((t.Io + t.Id) / 1e4) + ' cm⁴'), ' (en ' + r.nom + ').'), html('li', {}, 'Rigidité : E·I = ' + fr(r.E) + ' × ' + f(t.Io + t.Id) + ' = ' + f(r.E * (t.Io + t.Id) / 1e9) + ' kN·m².'), html('li', {}, 'Contrainte dans un matériau : σ = n × M·v / Iz*.')));
  let q = null; try { q = et.fissure ? contraintesPage(et, mix) : null; } catch (err) { q = null; }
  if (q && q.fissure) z.append(html('h2', {}, 'Béton armé fissuré'), html('p', {}, 'Le béton tendu ne compte plus. L\'axe neutre est là où le béton comprimé et les aciers (n fois leur aire) ont des moments statiques qui s\'équilibrent : pour un rectangle de largeur b, b·x²/2 = n·As·(d − x).'), html('p', {}, 'Résultat : x = ' + f(q.x) + ' mm, Ifiss = ' + f(q.Ifiss / 1e4) + ' cm⁴ (au lieu de ' + f(mix.Iz / 1e4) + ' cm⁴ sans fissure), σ = n × M·(distance à l\'axe neutre) / Ifiss.'));
}
function comparerAB() {
  if (!car) { signaler(vide() ? 'Dessine d\'abord une section.' : defaut, 'info'); return; }
  if (et.reference) { montrer('comparaison'); return; }
  calculerTorsion();
  essayer(q => garderReferenceSection(q, { titre: et.titre || (et.forme ? FORMES_SECTION[et.forme.cle].nom : 'section dessinée'), A: car.A, Iz: car.Iz, Iy: car.Iy, J: tor && tor.r && tor.r.ok ? tor.r.J : null, WelZ: car.WelZ }));
  signaler('Cette section est la section A. Modifie-la ou prends une autre forme : elle sera B.', 'info');
}
function lignesAB() {
  const a = et.reference, b = { A: car.A, Iz: car.Iz, Iy: car.Iy, J: tor && tor.r.ok ? tor.r.J : null, WelZ: car.WelZ }, l = (nom, k, sens, t, mieux) => ({ nom, a: a[k], b: b[k], sens, texte: t, mieux }), cm = (d, u) => v => frCourt(v / d, 4) + ' ' + u, eff = { nom: 'Efficacité Iz / A', a: a.Iz / a.A, b: b.Iz / b.A, sens: 'max', texte: v => frCourt(v / 100, 4) + ' cm²', mieux: 'plus de raideur pour la même matière' };
  return comparerCriteres([l('Aire (matière)', 'A', 'min', cm(100, 'cm²'), 'moins de matière'), l('Iz', 'Iz', 'max', cm(1e4, 'cm⁴'), 'plus raide en flexion verticale'), l('Iy', 'Iy', 'max', cm(1e4, 'cm⁴'), 'plus raide en flexion horizontale'), l('Wel', 'WelZ', 'max', cm(1e3, 'cm³'), 'moins de contrainte'), l('J', 'J', 'max', cm(1e4, 'cm⁴'), 'plus raide en torsion'), eff]);
}
function afficherComparaison() { const z = $('#pageTexte'), l = lignesAB(); z.replaceChildren(tableauAB(l, 'A : ' + et.reference.titre, 'B : ' + (et.titre || (et.forme ? FORMES_SECTION[et.forme.cle].nom : 'section dessinée')), texteEcart, false), html('p', { class: 'bilanAB' }, bilanCriteres(l, 'A', 'B')), html('p', { class: 'centre' }, html('button', { type: 'button', id: 'oublierA', onclick: () => { vueS = 'dessin'; essayer(q => garderReferenceSection(q, null)); } }, 'Oublier la section A'))); }

/* ---------------- boîtes, fichier ---------------- */
function boiteNouvelle() { ouvrirBoite({ id: 'nouvelle', titre: 'Nouvelle section', corps: [champ('titre', 'Nom de la section (facultatif)', '', undefined, { autofocus: true })], valider: bo => { const v = sectionVide(); v.titre = bo.querySelector('[name=titre]').value.trim(); v.reference = et.reference; remplacer(v); } }); }
function boiteProfil() {
  let fam = 'IPE';
  const l = html('div', { class: 'bibliotheque profils', role: 'group', 'aria-label': 'Profilés' }), b = ouvrirBoite({ id: 'profil', titre: 'Profilé du commerce', sansOK: true, corps: [html('div', { class: 'choix' }, ['IPE', 'HEA', 'HEB'].map(f => html('label', {}, html('input', { type: 'radio', name: 'famille', value: f, checked: f === fam, onchange: () => { fam = f; remplir(); } }), f))), l, html('p', { class: 'aide' }, 'Dimensions et congés : NF EN 10365.')] });
  const remplir = () => l.replaceChildren(...Object.keys(M.PROFILES).filter(n => n.startsWith(fam + ' ')).map(n => html('button', { type: 'button', 'data-profil': n, 'data-action': 'profil', onclick: () => { b.close(); essayer(q => { q.titre = n; choisirProfil(q, n); }); } }, n)));
  remplir();
}
function mesSections() { try { const l = JSON.parse(stockage().getItem(CLE_SECTIONS)); return Array.isArray(l) ? l : []; } catch (err) { return []; } }
function boiteUtiliser() {
  if (!car) { signaler(vide() ? 'Dessine d\'abord une section.' : defaut, 'info'); return; }
  if (mix) { boiteUtiliserMixte(); return; }
  ouvrirBoite({ id: 'utiliser', titre: 'Utiliser cette section', corps: [champ('nom', 'Nom de la section', et.titre || (et.forme ? FORMES_SECTION[et.forme.cle].nom : 'Section dessinée'), undefined, { autofocus: true }), html('p', { class: 'aide' }, 'La section est gardée sur cet ordinateur : dans Flexion ou Ossatures, ouvre Section droite puis « Mes sections ». Elle travaille en flexion verticale : Iz = ' + frCourt(car.Iz / 1e4, 5) + ' cm⁴.'), car.Iyz ? html('p', { class: 'aide' }, 'Attention : ses axes principaux sont inclinés. Sans maintien latéral, la poutre dévie aussi sur le côté, et cela n\'est pas calculé.') : ''],
    valider: bo => {
      const nom = bo.querySelector('[name=nom]').value.trim();
      if (!nom) { const err = new Error('Donne un nom à la section.'); err.champ = bo.querySelector('[name=nom]'); throw err; }
      const d = Object.assign(versDefinition(et, car), { nom }), l = mesSections().filter(q => q.nom !== nom);
      try { stockage().setItem(CLE_SECTIONS, JSON.stringify(l.concat([d]).slice(-30))); } catch (err) { throw new Error('Ce navigateur ne garde rien : enregistre plutôt la section dans un fichier.'); }
      if (et.titre !== nom) modifier(q => { q.titre = nom; });
      signaler('« ' + nom + ' » est dans « Mes sections » de Flexion et d\'Ossatures.', 'info');
    } });
}
/** Section mixte vers Flexion et Ossatures : homogénéisée dans le matériau qu'on choisira là-bas. */
function boiteUtiliserMixte() {
  const mats = [...new Set(et.contours.filter(c => !c.trou).map(c => c.mat))];
  ouvrirBoite({ id: 'utiliser', titre: 'Utiliser cette section', corps: [champ('nom', 'Nom de la section', et.titre || 'Section mixte', undefined, { autofocus: true }), html('label', { class: 'champ' }, html('span', {}, 'Matériau choisi pour la poutre'), html('select', { name: 'ref' }, mats.map(k => html('option', { value: k, selected: k === mix.ref }, MATERIAUX_SECTION[k].nom)))),
    html('p', { class: 'aide' }, 'La section est homogénéisée dans ce matériau : dans Flexion ou Ossatures, donne-lui ce même matériau, sinon la flèche sera fausse. Les contraintes affichées là-bas sont celles de ce matériau ; pour les autres, multiplie par n ou reviens ici.')],
    valider: bo => {
      const nom = bo.querySelector('[name=nom]').value.trim(), ref = bo.querySelector('[name=ref]').value;
      if (!nom) { const err = new Error('Donne un nom à la section.'); err.champ = bo.querySelector('[name=nom]'); throw err; }
      const d = versDefinitionMixte(et, homogeneiser(et, ref), nom), l = mesSections().filter(q => q.nom !== nom);
      try { stockage().setItem(CLE_SECTIONS, JSON.stringify(l.concat([d]).slice(-30))); } catch (err) { throw new Error('Ce navigateur ne garde rien : enregistre plutôt la section dans un fichier.'); }
      if (et.titre !== nom) modifier(q => { q.titre = nom; });
      signaler('« ' + nom + ' » est dans « Mes sections » de Flexion et d\'Ossatures, homogénéisée en ' + MATERIAUX_SECTION[ref].nom + ' : choisis ce matériau pour la poutre.', 'info');
    } });
}
function nomFichier() { return (et.titre || 'section').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section'; }
function deposer(blob, nom) { const url = URL.createObjectURL(blob), a = html('a', { href: url, download: nom }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000); }
function enregistrer() {
  if (vide()) { signaler('Dessine d\'abord une section.', 'info'); return; }
  const nom = nomFichier() + '-section.json';
  deposer(new Blob([versFichierSection(et)], { type: 'application/json' }), nom);
  garde = true;
  signaler('Section enregistrée : ' + nom + ' (dossier Téléchargements).', 'info');
}
/** Image PNG du dessin : les styles calculés sont recopiés. */
function exporterPng() {
  if (!car) { signaler(vide() ? 'Dessine d\'abord une section.' : defaut, 'info'); return; }
  if ($('#zone').hidden) montrer('dessin');
  const s = $('#dessin'), c = copieImprimable(), l = s.clientWidth, h = s.clientHeight, a = s.querySelectorAll('*'), b = c.querySelectorAll('*'), fond = getComputedStyle(s).backgroundColor;
  a.forEach((q, i) => { const t = getComputedStyle(q); b[i].setAttribute('style', ['fill', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'opacity', 'font-size', 'font-weight', 'font-family', 'text-anchor', 'visibility'].map(p => p + ':' + t.getPropertyValue(p)).join(';')); });
  c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', 2 * l); c.setAttribute('height', 2 * h);
  const image = new Image(), url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' })), nom = nomFichier() + '-section.png';
  image.onload = () => { const t = html('canvas', { width: 2 * l, height: 2 * h }), x = t.getContext('2d'); x.fillStyle = fond; x.fillRect(0, 0, t.width, t.height); x.drawImage(image, 0, 0); URL.revokeObjectURL(url); t.toBlob(q => { deposer(q, nom); signaler('Dessin enregistré : ' + nom + ' (dossier Téléchargements).', 'info'); }); };
  image.onerror = () => { URL.revokeObjectURL(url); signaler('Le dessin n\'a pas pu être exporté.'); };
  image.src = url;
}
function ouvrir() { $('#fichier').value = ''; $('#fichier').click(); }
function copieImprimable() { const c = $('#dessin').cloneNode(true); c.removeAttribute('id'); return c; }
function contenuNotice() {
  if (mix) { lancerTorsionMixte(); const z = html('div', { class: 'notice' }, html('h1', {}, 'Notice – Section en plusieurs matériaux'), html('p', {}, (et.titre ? 'Section : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Dimensions en mm.'), html('section', {}, html('h2', {}, 'Pièces'), decrireMixte(et).map(t => html('p', {}, t))), html('section', {}, html('h2', {}, 'Caractéristiques homogénéisées'), html('table', {}, html('tbody', {}, lignesMixtes(et, mix).map(l => html('tr', {}, [l[0] + (l[1] ? ' (' + l[1] + ')' : ''), l[2], l[3]].map(t => html('td', {}, t))))))), html('section', {}, html('h2', {}, 'Contraintes'), html('p', {}, (() => { try { return phraseMixte(et, contraintesPage(et, mix)); } catch (err) { return err.message; } })()))); if (torM && torM.r) z.append(html('section', {}, html('h2', {}, 'Torsion et cisaillement'), html('table', {}, html('tbody', {}, lignesTorsionMixte(torM.r).map(l => html('tr', {}, [l[0] + ' (' + l[1] + ')', l[2], l[3]].map(x => html('td', {}, x)))))), html('p', {}, phraseCisaillement(cisaillementPage(et, torM.r)) + ' Efforts : Ty = ' + fr(et.efforts.Ty || 0) + ' N, Tz = ' + fr(et.efforts.Tz || 0) + ' N, Mt = ' + fr(et.efforts.Mt || 0) + ' N·m. Modules G : ' + sourcesG(et) + '.'))); return z; }
  calculerTorsion();
  const q = tor.r.ok ? cartes() : null, r = rectanglesDe(et);
  return html('div', { class: 'notice' }, html('h1', {}, 'Notice – Section droite'), html('p', {}, (et.titre ? 'Section : ' + et.titre + '. ' : '') + 'Date : ' + new Date().toLocaleDateString('fr-FR') + '. Dimensions en mm.'), html('section', {}, html('h2', {}, 'Géométrie'), decrireSection(et).map(t => html('p', {}, t))),
    html('section', {}, html('h2', {}, 'Caractéristiques'), html('table', {}, html('tbody', {}, lignesResultats(car, tor.r).map(l => html('tr', {}, [l[0] + ' (' + l[1] + ')', l[2], l[3]].map(t => html('td', {}, t))))))),
    q ? html('section', {}, html('h2', {}, 'Contraintes'), et.origine ? html('p', {}, 'Efforts repris de ' + et.origine + '.') : '', html('p', {}, Object.keys(EFFORTS).map(k => EFFORTS[k][0] + ' = ' + fr(et.efforts[k]) + ' ' + EFFORTS[k][1]).join(' ; ') + '.'), html('p', {}, phraseContraintes(q))) : null,
    html('p', { class: 'aide' }, 'Aire et moments quadratiques : intégrales sur le contour (exactes). ' + (r ? 'Vérification par Huygens : ' + r.length + ' rectangles. ' : '') + 'Torsion de Saint Venant, gauchissement et cisaillement : éléments finis' + (tor.r.ok ? ', ' + fr(tor.r.triangles) + ' triangles à 6 nœuds' : '') + ', coefficient de Poisson nul. Indicatif pour les angles rentrants, où la contrainte théorique est infinie.'));
}
function editer() {
  if (!car) { signaler(vide() ? 'Dessine d\'abord une section.' : defaut, 'info'); return; }
  if (vueS !== 'dessin' && vueS !== 'contraintes') montrer('dessin');
  const n = contenuNotice();
  ouvrirBoite({ id: 'notice', titre: 'Notice', large: true, sansOK: true, corps: [n], boutons: [html('button', { type: 'button', 'data-action': 'imprimer', onclick: () => { const z = $('#impression'); z.innerHTML = ''; z.append(copieImprimable(), contenuNotice()); window.print(); } }, 'Imprimer la notice')] });
}
function lireTout() {
  if (lectureEnCours()) { arreterLecture(); majLire(); return; }
  lireVoixHaute([$('#outil').innerText].concat(mix ? decrireMixte(et) : decrireSection(et), mix ? lignesMixtes(et, mix).map(l => l[0] + ' : ' + l[2] + '.') : [], mix && torM && torM.r ? lignesTorsionMixte(torM.r).map(l => l[0] + ' : ' + l[2] + '.').concat(phraseCisaillement(cisaillementPage(et, torM.r))) : [], !mix && car ? lignesResultats(car, tor && tor.r).map(l => l[0] + ' : ' + l[2] + '.') : [defaut]), m => signaler(m, 'attention'), majLire);
}
function majLire() { const b = $('#b-lire'); if (b) b.textContent = lectureEnCours() ? 'Arrêter la lecture' : 'Lire'; }
function loupe() { if (vide()) return; basculerLoupe(); afficherCentre(); }
function annuler() { if (historique.peutAnnuler()) { historique.annuler(); message = null; actualiser(); garder(); annoncerTexte('Annulé'); } }
function retablir() { if (historique.peutRetablir()) { historique.retablir(); message = null; actualiser(); garder(); annoncerTexte('Rétabli'); } }

/* ---------------- souris et clavier ---------------- */
function position(ev) { const r = $('#dessin').getBoundingClientRect(); return [(ev.clientX - r.left) * geo.W / r.width, (ev.clientY - r.top) * geo.H / r.height]; }
function surGrille(px, py) { const a = v => +(Math.round(v / geo.pas) * geo.pas).toPrecision(9) || 0; return [a((px - geo.ox) / geo.k), a((geo.oy - py) / geo.k)]; }
function clic(ev) {
  if (glisse || vueS !== 'dessin') return;
  const [px, py] = position(ev), t = ev.target.closest && ev.target.closest('[data-k]');
  if (outil === 'point') {
    const [x, y] = surGrille(px, py), c = et.contours[0];
    if (c.type === 'poly' && (c.pts.length < 3 || traceEnCours)) { traceEnCours = true; essayer(q => ajouterPoint(q, 0, x, y)); return; }
    const o = ouInserer(et, (px - geo.ox) / geo.k, (geo.oy - py) / geo.k);
    if (!o || o.d * geo.k > 40) { signaler('Clique plus près d\'un côté.', 'info'); return; }
    essayer(q => ajouterPoint(q, o.k, x, y, o.rang));
    return;
  }
  if (t) selectionner(+t.dataset.k, +t.dataset.i, true);
}
function selectionner(k, i, focus) {
  choisi = { k, i };
  if (et.forme) { historique.modifier(q => { q.forme = null; }); et = historique.courant(); }
  afficher();
  const c = $('[data-cle="' + [k, i, 'x'].join('-') + '"]');
  if (focus && c) { c.scrollIntoView({ block: 'nearest' }); c.focus({ preventScroll: true }); }
}
function debutGlisse(ev) {
  const t = ev.target.closest && ev.target.closest('[data-k]');
  if (!t || outil || vueS !== 'dessin' || ev.button !== 0) return;
  glisse = { k: +t.dataset.k, i: +t.dataset.i, x: ev.clientX, y: ev.clientY, bouge: false, cadre: geo.cadre };
}
function enGlisse(ev) {
  if (!glisse) return;
  if (!glisse.bouge && Math.hypot(ev.clientX - glisse.x, ev.clientY - glisse.y) < 5) return;
  glisse.bouge = true;
  const [x, y] = surGrille(...position(ev));
  apercu(q => modifierPoint(q, glisse.k, glisse.i, { x, y }));
}
function finGlisse(ev) {
  if (!glisse) return;
  const g = glisse;
  if (g.bouge) { const [x, y] = surGrille(...position(ev)); choisi = { k: g.k, i: g.i }; essayer(q => modifierPoint(q, g.k, g.i, { x, y })); setTimeout(() => { glisse = null; afficher(); }, 0); } else glisse = null;
}
function clavier(ev) {
  if ($('#boite').open) return;
  if (clavierMenu(ev, fermerMenus, menuOuvert === null ? null : pas => ouvrirMenu((menuOuvert + pas + MENUS.length) % MENUS.length))) return;
  if (ev.key === 'Escape') { cacherBulle(); if (!$('#menu').hidden) { const o = origineMenu; fermerMenus(); if (o) o.focus(); } else if (outil) arreterOutil(); return; }
  if (!ev.ctrlKey && !ev.metaKey && !ev.altKey && !/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName)) {
    if (ev.key.toLowerCase() === 'l') { loupe(); ev.preventDefault(); return; }
    if (ev.key.toLowerCase() === 'v') { lireTout(); ev.preventDefault(); return; }
    if (ev.target === $('#dessin') && clavierDessin(ev)) { ev.preventDefault(); return; }
    if (ev.target.parentElement === $('#menus') && ev.key === 'ArrowDown') { ev.preventDefault(); ouvrirMenu(Array.from($('#menus').children).indexOf(ev.target)); return; }
  }
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
  const k = ev.key.toLowerCase(), f = k === 'z' && !ev.shiftKey ? annuler : (k === 'y' || k === 'z' ? retablir : { s: enregistrer, o: ouvrir }[k]);
  if (f) { ev.preventDefault(); f(); }
}
function arreterOutil() { outil = null; traceEnCours = false; afficher(); }
/** Tab et flèches : changer de point avec Tab inchangé, N et P ; Maj + flèches : déplacer le point d'un pas de grille. */
function clavierDessin(ev) {
  const p = pointsDe(et);
  if (!p.length || vueS !== 'dessin') return false;
  const i = choisi ? p.findIndex(q => q.k === choisi.k && q.i === choisi.i) : -1;
  if (ev.shiftKey && /^Arrow/.test(ev.key) && i >= 0) { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[ev.key]; essayer(q => modifierPoint(q, p[i].k, p[i].i, { x: p[i].x + d[0] * geo.pas, y: p[i].y + d[1] * geo.pas })); bullePoint(); return true; }
  if (/^(Arrow|Home$|End$)/.test(ev.key)) { const j = ev.key === 'Home' ? 0 : (ev.key === 'End' ? p.length - 1 : (i + (/Right|Down/.test(ev.key) ? 1 : -1) + p.length) % p.length); choisi = { k: p[j].k, i: p[j].i }; dessiner(); bullePoint(); return true; }
  if ((ev.key === 'Enter' || ev.key === ' ') && i >= 0) { selectionner(p[i].k, p[i].i, true); return true; }
  if (ev.key === 'Delete' && i >= 0 && !p[i].cercle) { essayer(q => supprimerPoint(q, p[i].k, p[i].i)); choisi = null; return true; }
  return false;
}
function bullePoint() { const p = choisi && pointsDe(et).find(q => q.k === choisi.k && q.i === choisi.i); if (!p) return; const r = $('#dessin').getBoundingClientRect(), t = (p.cercle ? 'Centre du cercle' : 'Point ' + (p.i + 1)) + ', x = ' + fr(+p.x.toPrecision(6)) + ' mm, y = ' + fr(+p.y.toPrecision(6)) + ' mm'; annoncerTexte(t); montrerBulle(t, r.left + X(p.x) * r.width / geo.W, r.top + Y(p.y) * r.height / geo.H); viserLoupe(X(p.x), Y(p.y)); }

/* ---------------- démarrage ---------------- */
construire();
affichage.surChangement = () => afficher();
chargerReglages();
const zoneSvg = $('#dessin');
zoneSvg.addEventListener('click', clic);
zoneSvg.addEventListener('pointerdown', debutGlisse);
window.addEventListener('pointermove', enGlisse);
window.addEventListener('pointerup', finGlisse);
zoneSvg.addEventListener('mousemove', ev => { const q = ev.target.closest && ev.target.closest('[data-bulle]'), [x, y] = position(ev); viserLoupe(x, y); montrerBulle(q ? q.dataset.bulle : '', ev.clientX, ev.clientY); });
zoneSvg.addEventListener('mouseleave', cacherBulle);
zoneSvg.addEventListener('focus', () => { if (auClavier && !vide() && vueS === 'dessin') { if (!choisi && pointsDe(et).length) choisi = pointsDe(et)[0]; dessiner(); bullePoint(); } });
zoneSvg.addEventListener('blur', () => { cacherBulle(); if ($('#dessin .selection')) dessiner(); });
zoneSvg.addEventListener('contextmenu', ev => { ev.preventDefault(); if (outil) arreterOutil(); });
document.addEventListener('keydown', ev => { if (/^(Tab|Enter| |Home|End|Arrow.*)$/.test(ev.key)) auClavier = true; }, true);
document.addEventListener('pointerdown', () => { auClavier = false; }, true);
document.addEventListener('click', ev => { if (!ev.target.closest('#menu')) fermerMenus(); });
document.addEventListener('keydown', clavier);
$('#fichier').addEventListener('change', () => { const f = $('#fichier').files[0]; if (f) f.text().then(t => remplacer(depuisFichierSection(t))).catch(err => signaler(err.message)); });
window.addEventListener('resize', () => { disposer(); if (!$('#zone').hidden) dessiner(); });
window.addEventListener('afterprint', () => { $('#impression').innerHTML = ''; });
window.addEventListener('beforeunload', ev => { if (!garde) ev.preventDefault(); });
/** Section et efforts envoyés par Flexion ou Ossatures : la section d'avant reste accessible par Annuler. */
function recevoir() {
  let o = null;
  try { o = JSON.parse(stockage().getItem(CLE_EFFORTS)); stockage().removeItem(CLE_EFFORTS); } catch (err) { return; }
  if (!o) return;
  try {
    const avant = relire(), e = reprendreEfforts(o);
    if (avant) { historique.modifier(q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, avant.etude); }); e.reference = avant.etude.reference; }
    remplacer(e);
    montrer('contraintes');
  } catch (err) { signaler('Section reçue illisible. ' + err.message, 'erreur'); }
}
actualiser();
recevoir();
// écran d'accueil « Que veux-tu faire ? » et visite guidée (menu Modules)
brancherAccueil('section', { nouvelle: boiteNouvelle });
