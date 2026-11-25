// =====================================================================
// Recette de l'interface (Chrome sans affichage, vrais clics de souris).
//  A. solive de référence vérifiée dans RDM 7 (captures non versionnées),
//     puis poutre de démonstration ; clics comptés (moins de 10) ;
//  B. exemple 1 du manuel RDM – Flexion, réactions identiques ;
//  C. défauts de RDM 7 corrigés (outils, charges, annuler, messages…).
// Lancement : npm run test:interface — captures dans docs/captures/
// (celles de la solive de référence dans docs/captures-recette/, ignoré par git).
// Navigateur : Chrome installé (ou variable CHROME = chemin).
// =====================================================================
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cap = join(racine, 'docs', 'captures');
const capPrivee = join(racine, 'docs', 'captures-recette');
for (const d of [cap, capPrivee]) { rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); }

const echecs = [], erreursJS = [];
function ok(cond, msg) { console.log((cond ? 'OK  ' : 'KO  ') + msg); if (!cond) echecs.push(msg); }

const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const page = await nav.newPage({ viewport: { width: 1366, height: 768 }, locale: 'fr-FR' });
page.on('pageerror', e => erreursJS.push(String(e)));
page.on('dialog', d => d.accept());
await page.goto(pathToFileURL(join(racine, 'dist', 'index.html')).href);

let clics = 0;
let dossier = cap;
const photo = nom => page.screenshot({ path: join(dossier, nom + '.png') });
const texte = async s => (await (s === '#dessin' ? page.textContent(s) : page.innerText(s))).replace(/[  ]/g, ' ');
async function clic(sel) { clics += 1; await page.click(sel); }
/** Clic de souris sur le nœud k, au niveau de l'axe de la poutre. */
async function clicNoeud(k, options) {
  clics += 1;
  const b = await page.locator('#dessin .noeud .point').nth(k - 1).boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2, options);
}
async function saisir(nom, v) { await page.fill(`#boite [name="${nom}"]`, String(v)); }
const entree = () => page.keyboard.press('Enter');
const boiteOuverte = () => page.evaluate(() => document.querySelector('#boite').open);
const charges = () => page.locator('#gPoutre > [data-charge]').count(); // sans les étiquettes

// ------------------------------------------------------------------ A
const REFERENCE = { nom: 'solive de référence', x1: '5.905', milieu: '2,9525', profil: 'IPE 240', p: '-8112', f: '−15,713 mm', xf: '2,953 m', Mf: '35 357,19 N·m', sigma: '109,01 MPa', rapport: 375, dossier: capPrivee };
// pL²/8 = 12 000 N·m ; 5pL⁴/384EI = 4,902 mm ; σ = 12 000 × 0,1 / 1943 cm⁴ = 61,76 MPa
const DEMONSTRATION = { nom: 'poutre de démonstration', x1: '4', milieu: '2', profil: 'IPE 200', p: '-6000', f: '−4,902 mm', xf: '2,00 m', Mf: '12 000,00 N·m', sigma: '61,76 MPa', rapport: 816, dossier: cap };
for (const P of [REFERENCE, DEMONSTRATION]) {
console.log('\nA. ' + P.nom);
dossier = P.dossier;
await page.evaluate(() => localStorage.clear()); await page.reload();
await photo('00_accueil');
await page.click('#b-nouvelle');
clics = 0; // compte après « Nouvelle étude »
await photo('01_nouvelle_etude');
ok(await page.inputValue('#boite [name=nombre]') === '2', 'Nouvelle étude : 2 nœuds proposés');
await saisir('x1', P.x1);
await page.focus('#boite [name=x1]');
await entree();
await photo('02_noeuds');
ok(await page.locator('#dessin .noeud').count() === 2, '2 nœuds dessinés');
ok((await texte('#message')).includes('il manque : la section droite, les liaisons, les charges'), 'message : ' + await texte('#message'));
ok((await texte('#etat')).includes('Acier S235'), 'matériau de départ : acier S235');
await clic('#g-section');
await clic(`[data-profil="${P.profil}"]`);
await photo('03_section');
await entree();
ok((await texte('#etat')).includes(P.profil), 'section ' + P.profil + ' appliquée');
await clic('#g-liaisons');
await clic('[data-outil=appui]');
ok((await texte('#outil')).startsWith('Outil : appui simple – clique sur un nœud'), 'outil affiché : ' + await texte('#outil'));
await clicNoeud(1);
await photo('04_liaisons_outil_actif');
await clicNoeud(2);
ok(await page.locator('#dessin [data-liaison]').count() === 2, '2 appuis simples posés');
await clic('#g-charges');
await clic('[data-outil=uniforme]');
await saisir('p1', P.p);
await photo('05_charge_repartie');
await page.focus('#boite [name=p1]');
await entree();
ok(/charge uniformément répartie −[\d  ]+ N\/m – clique sur le nœud d'origine/.test(await texte('#outil')), 'après OK, l\'outil dit quoi faire : ' + await texte('#outil'));
await clicNoeud(1);
await photo('06_charge_appliquee');
ok(await charges() === 1, 'charge posée au clic sur le nœud, une seule fois');
const m = await texte('#message');
ok(m.includes('Flèche maximale : ' + P.f + ' à x = ' + P.xf + ' (L/' + P.rapport + ')'), 'flèche attendue : ' + m);
ok(clics < 10, `${P.nom} faite en ${clics} clics après « Nouvelle étude »`);
await page.keyboard.press('Escape');
for (const [v, nom] of [['deformee', '07_deformee'], ['pente', '08_pente'], ['T', '09_effort_tranchant'], ['Mf', '10_moment_flechissant'], ['sSup', '11_contrainte_sup'], ['sInf', '12_contrainte_inf']]) {
  await page.click('#b-vue-' + v); await photo(nom);
  if (v === 'deformee') ok((await texte('#dessin')).includes('min = ' + P.f + ' à x = ' + P.xf), 'extrême marqué sur la déformée');
  if (v === 'Mf') ok((await texte('#dessin')).includes('max = ' + P.Mf + ' à x = ' + P.xf), 'extrême marqué sur Mf (pL²/8)');
  if (v === 'sInf') ok((await texte('#dessin')).includes('max = ' + P.sigma), 'contrainte extrême ' + P.sigma);
}
await page.click('#b-valeur'); await saisir('x', P.milieu);
ok((await texte('#valeurs')).includes(P.f), 'valeur en un point (virgule acceptée)');
await photo('13_valeur_en_un_point');
await page.click('[data-action=fermer]');
await page.click('[data-menu="Fichier"]'); await photo('14_menu_fichier'); await page.keyboard.press('Escape');
await page.click('#b-editer'); await photo('15_notice');
ok((await texte('#boite')).includes('Actions de liaison'), 'notice : actions de liaison');
await page.click('[data-action=fermer]');
// matériau vérifié dans sa boîte
await page.click('#g-materiau'); await photo('16_materiau');
ok(/^210000$/.test(await page.inputValue('[name=E]')) && await page.inputValue('[name=sigmaE]') === '235', 'E = 210 000 MPa, limite élastique 235 MPa');
await page.keyboard.press('Escape');
}

// ------------------------------------------------------------------ B
console.log('\nB. Exemple 1 du manuel RDM – Flexion');
await page.click('#b-nouvelle');
await saisir('titre', 'Exemple 1'); await saisir('nombre', '6');
const xs = ['0', '0,7', '1,4', '2,1', '2,45', '2,8'];
for (let i = 0; i < 6; i++) await saisir('x' + i, xs[i]);
await photo('20_ex1_noeuds');
await page.click('[data-action=ok]');
await page.click('#g-materiau'); await saisir('nom', 'Acier'); await saisir('E', '200000'); await saisir('rho', '8000'); await saisir('sigmaE', '250'); await page.click('[data-action=ok]');
await page.click('#g-section'); await page.click('[data-forme=rect]'); await saisir('h', '60'); await saisir('b', '50'); await photo('21_ex1_section'); await page.click('[data-action=ok]');
await page.click('#g-liaisons'); await page.click('[data-outil=encastrement]'); await clicNoeud(1); await clicNoeud(6);
await page.click('[data-outil=appui]'); // un nouvel outil remplace l'ancien, sans Échap
for (const k of [2, 3, 4]) await clicNoeud(k);
ok(await page.locator('#dessin [data-liaison]').count() === 5, 'changement d\'outil sans Échap : 2 encastrements et 3 appuis');
await photo('22_ex1_liaisons');
await page.click('#g-charges'); await page.click('[data-outil=uniforme]'); await saisir('p1', '-20000'); await page.click('[data-action=ok]'); await clicNoeud(1);
ok((await texte('#outil')).includes('extrémité (origine : nœud 1)'), 'répartie : ' + await texte('#outil')); await clicNoeud(3);
await page.click('[data-outil=force]'); await saisir('Fy', '-5000'); await page.click('[data-action=ok]'); await clicNoeud(5);
await page.keyboard.press('Escape');
await photo('23_ex1_charges');
await page.click('#b-vue-deformee'); await photo('24_ex1_deformee');
// RDM 7 (notice relue le 24/11/2026) : −0,127185 mm à 1,079 m ; position exacte 1,07976 m, affichée 1,080 m.
ok((await texte('#dessin')).includes('min = −0,127 mm à x = 1,080 m'), 'flèche −0,127 mm à 1,080 m (RDM 7 : −0,127185 mm à 1,079 m)');
await page.click('#b-vue-T'); await photo('25_ex1_T');
await page.click('#b-vue-Mf'); await photo('26_ex1_Mf');
const t = await texte('#dessin');
ok(/max = 591,7[78] N·m à x = 1,093 m/.test(t) && t.includes('min = −948,96 N·m à x = 0,70 m'), 'Mf : 591,77 à 1,093 m et −948,96 à 0,70 m (RDM 7)');
ok((await texte('#message')).includes('31,63 MPa'), 'contrainte maximale 31,63 MPa (RDM 7)');
await page.click('#b-editer');
const lignes = await page.evaluate(() => Array.from(document.querySelectorAll('#boite section')).find(s => s.querySelector('h2').textContent.includes('Actions de liaison'))
  .querySelectorAll('tbody tr').length && Array.from(Array.from(document.querySelectorAll('#boite section')).find(s => s.querySelector('h2').textContent.includes('Actions de liaison')).querySelectorAll('tbody tr'))
  .map(l => Array.from(l.children).map(c => c.textContent.replace(/[  ]/g, ' ')).join(' | ')));
const attendu = ['1 | 0,00 | 6 716,52 | 750,52', '2 | 0,70 | 15 133,93 | —', '3 | 1,40 | 6 531,25 | —', '4 | 2,10 | 1 366,07 | —', '6 | 2,80 | 3 252,23 | −613,02'];
ok(JSON.stringify(lignes) === JSON.stringify(attendu), 'réactions identiques au manuel :\n      ' + lignes.join('\n      '));
await page.evaluate(() => { const s = Array.from(document.querySelectorAll('#boite section')); s[s.length - 1].scrollIntoView(); });
await photo('27_ex1_notice_actions');
await page.evaluate(() => { window.print = () => { window.imprime = true; }; });
await page.click('[data-action=imprimer]');
ok(await page.evaluate(() => window.imprime === true), 'impression de la notice demandée');
await page.click('[data-action=fermer]');
await page.emulateMedia({ media: 'print' });
await page.setViewportSize({ width: 794, height: 1123 });
await page.screenshot({ path: join(cap, '28_ex1_notice_imprimee.png'), fullPage: true });
ok(/Actions de liaison/.test(await page.innerText('#impression')) && await page.locator('#impression svg').isVisible(), 'page imprimée : dessin et notice présents');
await page.pdf({ path: join(tmpdir(), 'rdm-notice.pdf'), format: 'A4' });
await page.emulateMedia({ media: 'screen' });
await page.setViewportSize({ width: 1366, height: 768 });

// ------------------------------------------------------------------ C
console.log('\nC. Défauts de RDM 7 corrigés');
// enregistrer / ouvrir
const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]);
const fichier = join(tmpdir(), 'rdm-exemple-1.json'); await tel.saveAs(fichier);
ok(tel.suggestedFilename() === 'Exemple-1.json' && JSON.parse(readFileSync(fichier, 'utf8')).noeuds.length === 6, 'enregistrement : ' + tel.suggestedFilename());
await page.click('#b-nouvelle'); await saisir('x1', '4'); await page.click('[data-action=ok]');
await page.setInputFiles('#fichier', fichier); await page.waitForTimeout(200);
ok(await page.locator('#dessin .noeud').count() === 6 && await charges() === 2, 'réouverture de l\'étude');
// fichiers de RDM 7
await page.click('[data-menu="Fichier"]');
const [telFle] = await Promise.all([page.waitForEvent('download'), page.click('#menu button:has-text("RDM 7")')]);
const fichierFle = join(tmpdir(), 'rdm-exemple-1.fle'); await telFle.saveAs(fichierFle);
ok(telFle.suggestedFilename() === 'Exemple-1.fle' && /trapeze 1 3 -2\.00000000000E\+004/.test(readFileSync(fichierFle, 'latin1')), 'enregistrer pour RDM 7 : ' + telFle.suggestedFilename());
await page.setInputFiles('#fichier', join(racine, 'tests', 'donnees', 'toutes_liaisons.fle')); await page.waitForTimeout(250);
ok(await page.locator('#dessin .noeud').count() === 9 && (await texte('#message')).startsWith('Calcul à jour'), 'ouvrir un fichier de RDM 7 : 9 nœuds, calcul fait');
await page.click('#b-vue-deformee'); await photo('29_fichier_rdm7');
ok(/min = −126,5\d\d mm à x = 8,00 m/.test(await texte('#dessin')), 'même flèche que RDM 7 (−1.265E-001 m)');
await page.setInputFiles('#fichier', fichierFle); await page.waitForTimeout(250);
ok(await page.locator('#dessin .noeud').count() === 6 && await charges() === 2, 'le fichier écrit pour RDM 7 se rouvre ici');
// outil : Échap, clic droit
await page.click('#g-charges'); await page.click('[data-outil=force]'); await saisir('Fy', '-1'); await entree();
await page.keyboard.press('Escape');
ok((await texte('#outil')).startsWith('Aucun outil'), 'Échap désactive l\'outil');
await page.click('[data-outil=force]'); await saisir('Fy', '-1'); await entree(); await clicNoeud(5, { button: 'right' });
ok((await texte('#outil')).startsWith('Aucun outil') && !(await boiteOuverte()), 'clic droit désactive l\'outil');
// pas de cumul
await page.click('[data-outil=force]'); await saisir('Fy', '-6000'); await entree(); await clicNoeud(5);
ok((await texte('#message')).includes('remplacée (pas de cumul)'), 'force déjà posée : ' + await texte('#message'));
await clicNoeud(5); ok(await charges() === 2, 'un clic de plus ne double pas la charge');
// annuler / rétablir
await page.keyboard.press('Escape'); await page.keyboard.press('Control+z');
ok((await texte('#dessin')).includes('−5 000 N'), 'Ctrl+Z rend −5000 N');
await page.keyboard.press('Control+y');
ok((await texte('#dessin')).includes('−6 000 N'), 'Ctrl+Y remet −6000 N, calcul relancé');
// recalcul immédiat en vue résultat
await page.click('#b-vue-Mf'); const avant = await texte('#message');
await page.keyboard.press('Control+z');
ok(avant !== await texte('#message') && (await texte('#dessin')).includes('−948,96'), 'diagramme remis à jour tout seul');
// nœud par clic sur la poutre
await page.click('#b-vue-modele');
await page.click('#g-noeuds'); await page.click('[data-outil=ajouter_noeud]');
const p3 = await page.locator('#dessin .noeud .point').nth(1).boundingBox(), p4 = await page.locator('#dessin .noeud .point').nth(2).boundingBox();
await page.mouse.click((p3.x + p4.x + p3.width) / 2, p3.y + p3.height / 2);
ok(await page.inputValue('[name=x]') === '1,05', 'ajouter un nœud par clic : abscisse proposée ' + await page.inputValue('[name=x]'));
await photo('30_ajouter_noeud'); await entree();
ok(await page.locator('#dessin .noeud').count() === 7, 'nœud ajouté, nœuds renumérotés');
await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
// menu d'un objet
await clicNoeud(3); await photo('31_menu_noeud');
ok((await texte('#menu')).includes('Supprimer le nœud 3'), 'clic sur un nœud : modifier ou supprimer');
await page.click('#menu button:has-text("Supprimer le nœud 3")');
ok(await page.locator('#dessin .noeud').count() === 6, 'nœud supprimé');
const ap = await page.locator('#dessin [data-liaison] .prise').nth(2).boundingBox();
await page.mouse.click(ap.x + ap.width / 2, ap.y + ap.height - 6);
ok((await texte('#menu')).includes('appui simple'), 'clic sur un appui : ' + (await texte('#menu')).replace(/\n/g, ' / '));
await page.keyboard.press('Escape');
const ch = await page.locator('#dessin [data-charge] .prise').first().boundingBox();
await page.mouse.click(ch.x + ch.width / 2, ch.y + ch.height / 2);
ok((await texte('#menu')).includes('Modifier : charge uniformément répartie'), 'clic sur une charge : ' + (await texte('#menu')).replace(/\n/g, ' / '));
await page.keyboard.press('Escape');
// plus de 15 nœuds
await page.click('#b-nouvelle'); await saisir('nombre', '21');
for (let i = 0; i < 21; i++) await saisir('x' + i, String(i * 0.4).replace('.', ','));
await page.click('[data-action=ok]');
ok(await page.locator('#dessin .noeud').count() === 21, '21 nœuds (pas de limite à 15)');
await photo('32_21_noeuds');
// messages d'erreur
await page.click('#b-nouvelle'); await page.click('[data-action=ok]');
ok((await texte('#boite .erreur')).includes('Il manque une valeur : abscisse du nœud 2'), 'valeur manquante : ' + await texte('#boite .erreur'));
await photo('33_erreur_valeur_manquante');
await saisir('x1', 'abc'); await page.click('[data-action=ok]');
ok((await texte('#boite .erreur')).includes('n\'est pas un nombre'), 'texte refusé : ' + await texte('#boite .erreur'));
await saisir('x1', '4,5'); await page.click('[data-action=ok]');
ok(!(await boiteOuverte()), 'virgule acceptée');
await page.click('#g-section'); await page.click('[data-profil="IPE 200"]'); await entree();
await page.click('#g-liaisons'); await page.click('[data-outil=appui]'); await clicNoeud(1);
await page.click('#g-charges'); await page.click('[data-outil=force]'); await saisir('Fy', '-1000'); await entree(); await clicNoeud(2);
ok((await texte('#message')).includes('La poutre peut bouger'), 'poutre mobile : ' + await texte('#message'));
await page.click('#b-vue-deformee');
ok((await texte('#message')).includes('La poutre peut bouger'), 'Calculer sur une poutre mobile : message, pas de résultat');
await photo('34_poutre_qui_peut_bouger');
// toutes les liaisons et charges sur un même dessin
await page.click('#b-nouvelle'); await saisir('nombre', '7');
for (let i = 0; i < 7; i++) await saisir('x' + i, String(i));
await page.click('[data-action=ok]'); await page.click('#g-section'); await page.click('[data-forme=T]'); await photo('35_section_T'); await entree();
await page.click('#g-liaisons');
await page.click('[data-outil=encastrement]'); await clicNoeud(1);
await page.click('[data-outil=rotule]'); await clicNoeud(2);
await page.click('[data-outil=ressort_v]'); await saisir('valeur', '500'); await entree(); await clicNoeud(3);
await page.click('[data-outil=deplacement]'); await saisir('valeur', '-2'); await entree(); await clicNoeud(4);
await page.click('[data-outil=pente_nulle]'); await clicNoeud(5);
await page.click('[data-outil=ressort_r]'); await saisir('valeur', '100'); await entree(); await clicNoeud(6);
await page.click('[data-outil=appui]'); await clicNoeud(7);
await page.click('[data-outil=rotule]'); await clicNoeud(7);
ok((await texte('#message')).includes('nœud intérieur'), 'rotule au bout refusée : ' + await texte('#message'));
await page.click('#g-charges');
await page.click('[data-outil=lineaire]'); await saisir('p1', '-1000'); await saisir('p2', '-4000'); await entree(); await clicNoeud(2); await clicNoeud(5);
await page.click('[data-outil=uniforme]'); await saisir('p1', '1500'); await entree(); await clicNoeud(3); await clicNoeud(7);
await page.click('[data-outil=force]'); await saisir('Fy', '-3000'); await saisir('Mz', '800'); await entree(); await clicNoeud(6);
await page.click('[data-outil=force]'); await saisir('Fy', '-3000'); await saisir('Mz', '-500'); await entree(); await clicNoeud(7);
await page.click('[data-outil=poids_propre]');
await photo('36_toutes_liaisons_et_charges');
const recouvre = () => page.evaluate(() => {
  const r = Array.from(document.querySelectorAll('#gTextes text')).map(t => [t.textContent, t.getBoundingClientRect()]), n = [];
  r.forEach(([a, p], i) => r.slice(i + 1).forEach(([b, q]) => { if (p.left < q.right - 1 && p.right > q.left + 1 && p.top < q.bottom - 2 && p.bottom > q.top + 2) n.push(a + ' / ' + b); }));
  return n;
});
ok((await recouvre()).length === 0, 'aucune étiquette ne se recouvre ' + (await recouvre()).join(' ; '));
await page.click('#b-vue-T'); await photo('37_toutes_resultats');
ok((await texte('#message')).startsWith('Calcul à jour'), 'calcul avec toutes les liaisons');
await page.click('[data-menu="Unités"]'); await photo('38_menu_unites'); await page.click('#menu button:has-text("Forces en kN")');
ok((await texte('#message')).includes('kN·m'), 'unités : passage en kN');
// exemples
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("Exemples")'); await photo('46_exemples'); await page.click('[data-exemple^="Étagère"]');
ok((await texte('#message')).includes('L/') && await page.locator('#dessin .noeud').count() === 2, 'exemple ouvert : ' + await texte('#message'));
// T : aile en bas comme RDM 7, rotation au choix
await page.click('#g-section'); await page.click('[data-forme=T]'); ok(!(await page.isChecked('[name=rot]')) && (await texte('#boite .caracteristiques')).includes('70 mm'), 'T : aile en bas par défaut'); await page.check('[name=rot]'); await photo('47_section_T_rotation'); await entree(); ok((await texte('#etat')).includes('aile en haut'), 'T : rotation de 180°'); await page.keyboard.press('Control+z');
// deux études côte à côte
await page.setViewportSize({ width: 1600, height: 850 });
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("Exemples")'); await page.click('[data-exemple^="Poutre sur deux"]');
await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Comparer deux études")');
const volet = async v => { const h = await page.waitForSelector('iframe[title="Étude ' + v + '"]'); return h.contentFrame(); };
const vb = await volet('B'), va = await volet('A');
await vb.waitForSelector('.noeud'); await va.waitForSelector('.noeud'); await page.waitForTimeout(200);
ok((await texte('#ecarts')).includes('Mêmes résultats') && await page.locator('#ecarts .meilleur').count() === 0, 'comparaison : départ identique');
await vb.click('#g-section'); await vb.click('[data-profil="IPE 240"]'); await vb.click('[data-action=ok]'); await page.waitForTimeout(200);
await va.click('#b-vue-deformee'); await vb.click('#b-vue-deformee'); await page.waitForTimeout(150);
ok(/−4,902 mm[\s\S]*−2,447 mm ✓ meilleur[\s\S]*−50 %/.test(await texte('#ecarts')) && (await texte('#ecarts')).includes('A : mieux pour masse (plus légère). B : mieux pour flèche (plus rigide)'), 'comparaison : ' + (await texte('#ecarts')).replace(/\s+/g, ' ')); await photo('48_deux_etudes');
await va.click('#g-section'); await va.click('[data-profil="IPE 220"]'); await va.click('[data-action=ok]'); await page.waitForTimeout(150);
await page.click('#quitter-comparaison'); ok((await texte('#etat')).includes('IPE 220') && await page.locator('#comparaison').count() === 0, 'en quittant, on garde l\'étude A');
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("Exemples")'); await page.click('[data-exemple^="Poutre continue"]'); await page.click('[data-menu="Unités"]'); await page.click('#menu button:has-text("Forces en kN")');
// carte des contraintes, sections par tronçon, optimiser, export
await page.setViewportSize({ width: 1366, height: 768 });
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("Exemples")'); await page.click('[data-exemple^="Poutre continue"]'); await page.click('#b-vue-iso');
ok((await texte('#dessin')).includes('traction 31,63 MPa') && (await texte('#dessin')).includes('compression −31,63 MPa'), 'carte des contraintes : extrêmes du manuel (31,63 MPa)'); await photo('49_carte_contraintes');
await page.click('#g-section'); await page.selectOption('[name=de]', { index: 1 }); await page.selectOption('[name=a]', { index: 3 }); await page.click('[data-forme=rect]'); await saisir('h', '90'); await photo('50_section_troncon'); await page.click('[data-action=ok]');
ok((await texte('#etat')).includes('3 sections différentes'), 'tronçon : ' + (await texte('#etat')).match(/Section : [^U]*/)[0]); await page.click('#b-vue-modele'); ok((await texte('#dessin')).includes('Rectangle 50 × 90'), 'parties nommées sur le dessin'); await photo('51_troncons');
ok((await recouvre()).length === 0, 'tronçons : aucune étiquette ne se recouvre'); await page.click('#b-vue-iso'); await photo('52_carte_troncons'); await page.keyboard.press('Control+z'); ok((await texte('#etat')).includes('Rectangle 50 × 60'), 'Ctrl+Z rend la section unique');
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("Exemples")'); await page.click('[data-exemple^="Poutre sur deux"]');
await page.click('[data-menu="Optimiser"]'); await page.click('#menu button:has-text("Optimiser")'); await saisir('sigma', '100'); await page.click('[data-action=calculer]');
ok((await texte('#resultatOptimiser')).includes('IPE 180') && (await texte('#resultatOptimiser')).includes('IPE 160 ne convient pas'), 'optimiser : ' + (await texte('#resultatOptimiser')).replace(/\s+/g, ' ')); await photo('53_optimiser');
await page.click('[data-type=rect]'); await saisir('b', '0'); await page.click('[data-action=calculer]'); ok((await texte('#resultatOptimiser')).includes('plus grande que 0'), 'optimiser : saisie refusée'); await saisir('b', '100'); await page.click('[data-action=calculer]'); await page.click('[data-action=ok]'); ok(/Rectangle 100 × \d+/.test(await texte('#etat')), 'optimiser : appliquée, ' + (await texte('#etat')).match(/Rectangle[^U]*/)[0]);
await page.click('[data-menu="Fichier"]'); const [telPng] = await Promise.all([page.waitForEvent('download'), page.click('#menu button:has-text("PNG")')]); const fichierPng = join(tmpdir(), 'rdm-dessin.png'); await telPng.saveAs(fichierPng); ok(readFileSync(fichierPng).subarray(1, 4).toString() === 'PNG' && readFileSync(fichierPng).length > 10000, 'export : ' + telPng.suggestedFilename() + ', ' + Math.round(readFileSync(fichierPng).length / 1024) + ' Ko');
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("Exemples")'); await page.click('[data-exemple^="Poutre continue"]'); await page.click('[data-menu="Unités"]'); await page.click('#menu button:has-text("Forces en kN")');
// petit écran
await page.setViewportSize({ width: 1024, height: 600 }); await page.waitForTimeout(150); await photo('39_petit_ecran');
ok((await recouvre()).length === 0, 'aucune étiquette ne se recouvre en 1024 × 600 ' + (await recouvre()).join(' ; '));
const deb = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight);
ok(!deb, 'rien ne dépasse de l\'écran en 1024 × 600');
ok(!/kmod|γM|ELU|ELS|Je calcule/.test(await page.innerText('body')), 'écran principal sans kmod, γM, ELU/ELS ni « Je calcule d\'abord »');

// très petite fenêtre (écran partagé, panneau latéral)
for (const [w, h] of [[532, 342], [800, 480]]) {
  const c = await nav.newContext({ viewport: { width: w, height: h } });
  const t = await c.newPage(); t.on('pageerror', e => erreursJS.push(w + 'x' + h + ' : ' + e));
  const nom = w + 'x' + h;
  await t.goto(pathToFileURL(join(racine, 'dist', 'index.html')).href);
  await t.click('#b-nouvelle'); await t.fill('[name=x1]', '4'); await t.keyboard.press('Enter');
  await t.click('#g-section'); await t.click('[data-profil="IPE 200"]'); await t.screenshot({ path: join(cap, '43_' + nom + '_section.png') }); await t.keyboard.press('Enter');
  const n = async k => { const b = await t.locator('#dessin .noeud .point').nth(k).boundingBox(); await t.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
  await t.click('#g-liaisons'); await t.click('[data-outil=appui]'); await n(0); await n(1);
  await t.click('#g-charges'); await t.click('[data-outil=uniforme]'); await t.fill('[name=p1]', '-6000'); await t.keyboard.press('Enter'); await n(0); await t.keyboard.press('Escape');
  await t.screenshot({ path: join(cap, '44_' + nom + '_modele.png') });
  await t.click('#b-vue-deformee'); await t.screenshot({ path: join(cap, '45_' + nom + '_deformee.png') });
  ok((await t.innerText('#message')).includes('−4,902'), nom + ' : poutre faite, −4,902 mm');
  const m = await t.evaluate(() => { const g = document.querySelector('#gauche'), d = document.querySelector('#dessin').getBoundingClientRect(); return { dessin: Math.round(d.height), barre: g.scrollHeight <= g.clientHeight + 1 && g.scrollWidth <= g.clientWidth + 1, page: document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight }; });
  ok(m.dessin >= h * 0.5 && m.barre && m.page, nom + ' : dessin ' + m.dessin + ' px de haut, barre de gauche entière, rien ne dépasse ' + JSON.stringify(m));
  await c.close();
}
// sauvegarde automatique : fermer sans enregistrer, rouvrir, reprendre
{
  const c = await nav.newContext({ viewport: { width: 1366, height: 768 } });
  const t = await c.newPage(); t.on('pageerror', e => erreursJS.push('sauvegarde : ' + e));
  let demandes = 0; t.on('dialog', d => { demandes += 1; d.accept(); });
  const url = pathToFileURL(join(racine, 'dist', 'index.html')).href;
  await t.goto(url);
  ok(await t.locator('#message').isHidden(), 'première ouverture : aucune étude proposée');
  await t.click('#b-nouvelle'); await t.fill('[name=titre]', 'Poutre oubliée'); await t.fill('[name=x1]', '4'); await t.click('[data-action=ok]');
  await t.click('#g-section'); await t.click('[data-profil="IPE 200"]'); await t.click('[data-action=ok]');
  await t.reload();
  ok(demandes === 0, 'rechargement sans question : l\'étude est déjà gardée');
  ok((await t.innerText('#message')).includes('Étude gardée sur cet ordinateur : Poutre oubliée, 2 nœuds'), 'étude proposée : ' + (await t.innerText('#message')).replace(/\n/g, ' '));
  ok(await t.locator('#dessin .noeud').count() === 0, 'elle n\'est pas ouverte d\'office');
  await t.screenshot({ path: join(cap, '42_reprendre.png') });
  await t.click('#reprendre');
  ok(await t.locator('#dessin .noeud').count() === 2 && (await t.innerText('#etat')).includes('IPE 200'), 'étude reprise avec sa section');
  await t.reload(); await t.click('#oublier'); await t.reload();
  ok(await t.locator('#message').isHidden(), 'étude effacée : plus rien n\'est proposé');
  await c.close();
}
// tablette et téléphone : au doigt, sans clavier ni clic droit
for (const [nom, w, h] of [['tablette', 820, 1180], ['telephone', 412, 850]]) {
  const c = await nav.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  const t = await c.newPage(); t.on('pageerror', e => erreursJS.push(nom + ' : ' + e));
  await t.goto(pathToFileURL(join(racine, 'dist', 'index.html')).href);
  const doigt = async k => { const b = await t.locator('#dessin .noeud .point').nth(k).boundingBox(); await t.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); };
  await t.tap('#b-nouvelle'); await t.fill('[name=x1]', '4'); await t.tap('[data-action=ok]');
  await t.tap('#g-section'); await t.tap('[data-profil="IPE 200"]'); await t.screenshot({ path: join(cap, '40_' + nom + '_section.png') }); await t.tap('[data-action=ok]');
  await t.tap('#g-liaisons'); await t.tap('[data-outil=appui]'); await doigt(0); await doigt(1); await t.tap('#arreter');
  ok((await t.innerText('#outil')).startsWith('Aucun outil'), nom + ' : le bouton Arrêter désactive l\'outil');
  await t.tap('#g-charges'); await t.tap('[data-outil=uniforme]'); await t.fill('[name=p1]', '-6000'); await t.tap('[data-action=ok]'); await doigt(0);
  await t.tap('#arreter'); await t.tap('#b-vue-deformee');
  ok((await t.innerText('#message')).includes('−4,902'), nom + ' : poutre faite au doigt, −4,902 mm');
  await t.screenshot({ path: join(cap, '41_' + nom + '_deformee.png') });
  ok(!(await t.evaluate(() => document.documentElement.scrollWidth > innerWidth)), nom + ' : rien ne dépasse en largeur');
  await c.close();
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', erreursJS);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette : toutes les vérifications sont conformes.');
