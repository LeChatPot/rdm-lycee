// =====================================================================
// Recette de la page Ossatures (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/O*.png.
// =====================================================================
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), cap = join(racine, 'docs', 'captures');
mkdirSync(cap, { recursive: true });
const echecs = [], erreursJS = [];
function ok(c, m) { console.log((c ? 'OK  ' : 'KO  ') + m); if (!c) echecs.push(m); }
const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const ouvrirPage = async (w, h, o = {}, adresse = '') => { const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR', ...o }); const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e))); p.on('dialog', d => d.accept()); await p.goto(pathToFileURL(join(racine, 'dist', 'ossatures.html')).href + adresse); return p; };
const page = await ouvrirPage(1366, 768);
const texte = async (s, p = page) => (await (s === '#dessin' ? p.textContent(s) : p.innerText(s))).replace(/[  ]/g, ' ');
const photo = (n, p = page) => p.screenshot({ path: join(cap, n + '.png') });
const saisir = (n, v, p = page) => p.fill(`#boite [name="${n}"]`, v), valider = (p = page) => p.click('#boite [data-action=ok]');
const menu = async (m, a, p = page) => { await p.click(`[data-menu="${m}"]`); await p.click(`#menu button:has-text("${a}")`); };
const exemple = async (i, p = page) => { await menu('Fichier', 'Exemples', p); await p.click(`[data-exemple="${i}"]`); };
const milieu = async (sel, k, p = page) => { const b = await p.locator(sel).nth(k).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const noeud = async (k, p = page) => { const [x, y] = await milieu('#dessin .noeud .point', k - 1, p); await p.mouse.click(x, y); };
/** Clique une poutre à la fraction f de sa longueur. */
const poutre = async (k, f = 0.4, p = page) => { const q = await p.evaluate(([i, t]) => { const l = document.querySelectorAll('#dessin .prisePoutre')[i], m = l.getScreenCTM(), g = n => +l.getAttribute(n), a = new DOMPoint(g('x1') + (g('x2') - g('x1')) * t, g('y1') + (g('y2') - g('y1')) * t).matrixTransform(m); return [a.x, a.y]; }, [k - 1, f]); await p.mouse.click(...q); };
const recouvre = (p = page) => p.evaluate(() => { const t = [...document.querySelectorAll('#gTextes text')].map(q => [q.textContent, q.getBoundingClientRect()]), r = []; t.forEach(([a, u], i) => t.slice(i + 1).forEach(([b, v]) => { if (Math.min(u.right, v.right) - Math.max(u.left, v.left) > 2 && Math.min(u.bottom, v.bottom) - Math.max(u.top, v.top) > 3) r.push(a + ' / ' + b); })); return r; });

console.log('\nOssatures – à la main');
await photo('O00_accueil');
await page.click('#b-vue-deformee'); ok((await texte('#message')).includes('Nouvelle étude'), 'sans étude : ' + await texte('#message'));
await page.click('#b-nouvelle'); await photo('O01_nouvelle'); await valider(); ok((await texte('#palette')).includes('Placer des nœuds'), 'dessin vide : palette des nœuds ouverte');
await page.click('[data-outil=noeud]'); const bd = await page.locator('#dessin').boundingBox();
for (const [x, y] of [[0.35, 0.7], [0.35, 0.4]]) await page.mouse.click(bd.x + bd.width * x, bd.y + bd.height * y); ok(await page.locator('#dessin .noeud').count() === 2, 'deux nœuds posés sur la grille : ' + await texte('#message')); await photo('O02_noeuds');
await page.keyboard.press('Escape'); await page.click('[data-outil="Nœud par coordonnées"]'); await saisir('x', '6'); await saisir('y', ''); await valider(); ok((await texte('#boite .erreur')).includes('Il manque une valeur'), 'coordonnée manquante'); await page.keyboard.press('Escape');
// portique de l'exemple 1 du manuel, saisi entièrement
await page.click('#b-nouvelle'); await saisir('titre', 'Portique'); await valider();
for (const [x, y] of [['0', '0'], ['0', '1'], ['0', '2'], ['2', '2']]) { await page.click('[data-outil="Nœud par coordonnées"]'); await saisir('x', x); await saisir('y', y); await valider(); }
await page.click('#g-poutres'); await page.click('[data-outil=poutre]'); await noeud(1); ok((await texte('#outil')).includes('origine : nœud 1'), 'outil poutre : ' + await texte('#outil')); await noeud(2); await noeud(3); await noeud(4); ok(await page.locator('#dessin .barre').count() === 3, 'trois poutres à la suite'); await photo('O03_poutres'); await page.mouse.click(bd.x + 20, bd.y + 60, { button: 'right' }); ok((await texte('#outil')).includes('Aucun outil'), 'clic droit : outil arrêté');
await page.click('#b-vue-deformee'); ok((await texte('#message')).includes('section droite'), 'manque : ' + await texte('#message'));
await page.click('#g-sections'); await page.click('[data-outil="Section droite"]'); await page.click('[data-forme=quelconque]'); await saisir('A', '16'); await saisir('Iz', '135'); await photo('O04_section'); await valider();
await page.click('[data-outil="Matériau"]'); await saisir('E', '200000'); await photo('O05_materiau'); await valider();
await page.click('#g-liaisons'); await page.click('[data-outil=encastrement]'); await noeud(1); await page.click('[data-outil=articulation]'); await noeud(4); await photo('O06_liaisons');
await page.click('#g-charges'); await page.click('[data-outil=force]'); await valider(); ok((await texte('#boite .erreur')).includes('au moins une composante'), 'force vide refusée'); await saisir('Fx', '10000'); await valider(); ok((await texte('#outil')).includes('Fx = 10 000 N'), 'la valeur reste affichée : ' + await texte('#outil')); await noeud(2); await noeud(2); ok((await texte('#message')).includes('remplacée'), 'pas de cumul : ' + await texte('#message')); await photo('O07_charge'); await page.keyboard.press('Escape'); await page.click('#g-charges');
await page.click('#b-vue-deformee'); ok((await texte('#message')).includes('2,237 mm'), 'exemple 1 : ' + await texte('#message')); await photo('O08_deformee');
await page.click('#b-vue-reactions'); const tr = await texte('#dessin'); ok(tr.includes('Rx = −6 077,39 N') && tr.includes('Mz = 3 221,57 N·m'), 'réactions du manuel (−6077,4 N ; 3221,6 N·m)'); await photo('O09_reactions');
for (const v of ['N', 'T', 'M', 'sigma']) { await page.click('#b-vue-' + v); const x = await recouvre(); ok(!x.length, 'vue ' + v + ' : aucune étiquette ne se recouvre ' + x.join(' ; ')); await photo('O10_' + v); }
await poutre(1, 0.3); ok((await texte('#boite')).includes('Résultats de la poutre 1'), 'clic sur une poutre : ses résultats'); await saisir('x', '0,5'); ok((await texte('#boite')).includes('Point'), 'valeur en un point'); await photo('O11_poutre'); await page.keyboard.press('Escape');
await noeud(2); ok((await texte('#message')).includes('u = 2,21 mm'), 'clic sur un nœud : ' + await texte('#message'));
await page.click('#b-editer'); const no = await texte('#boite'); ok(no.includes('Degré d\'hyperstaticité : 2') && no.includes('ΣRx'), 'notice : équilibre et hyperstaticité'); await photo('O12_notice'); await page.keyboard.press('Escape');
// mécanisme
await page.click('#b-vue-modele'); await page.click('#g-rotules'); await page.click('[data-outil="Tout articuler (treillis)"]'); ok((await texte('#message')).includes('peut bouger') && await page.locator('#dessin .mouvement').count() === 3, 'mécanisme : ' + await texte('#message')); await photo('O13_mecanisme'); await page.keyboard.press('Control+z'); ok((await texte('#message')).includes('Calcul à jour'), 'Ctrl+Z');
await page.click('[data-outil=rotule_bout]'); await poutre(3, 0.1); ok(await page.locator('#dessin .rotuleBout').count() === 1, 'rotule au bout d\'une poutre'); await photo('O14_rotule'); await page.keyboard.press('Control+z'); await page.keyboard.press('Escape'); await page.click('#g-rotules');
await poutre(3, 0.5); await photo('O15_menu_poutre'); await page.click('#menu button:has-text("Ajouter un nœud")'); await saisir('d', '0,5'); await valider(); ok(await page.locator('#dessin .barre').count() === 4, 'poutre coupée par un nœud'); await page.keyboard.press('Control+z');

console.log('\nModèles, exemples, cas de charges');
for (const [m, v] of [['versants', 'O20'], ['ferme', 'O21'], ['pratt', 'O22'], ['warren', 'O23'], ['arc', 'O24'], ['cadre', 'O25']]) { await page.click('#b-nouvelle'); await page.click(`[data-modele=${m}]`); if (m === 'versants') await photo('O19_modele'); await valider(); ok(await page.locator('#dessin .barre').count() > 3, m + ' : ' + await page.locator('#dessin .barre').count() + ' poutres'); await photo(v + '_' + m); }
await page.click('#b-nouvelle'); await page.click('[data-modele=versants]'); await saisir('F', '3'); await valider(); ok((await texte('#boite .erreur')).includes('faîtage'), 'dimension incohérente refusée'); await page.keyboard.press('Escape');
await menu('Fichier', 'Exemples'); await photo('O26_exemples'); await page.keyboard.press('Escape');
const attendus = ['2,237', '6 277,66', '38 750', null, null, null, null, null, '7,5'];
for (let i = 0; i < 9; i++) {
  await exemple(i); await photo('O30_' + i + '_modele'); let x = await recouvre(); ok(!x.length, 'exemple ' + i + ' : rien ne se recouvre ' + x.join(' ; '));
  for (const v of ['deformee', 'reactions', 'N', 'M', 'sigma', 'flambement', 'modes']) { await page.click('#b-vue-' + v); x = await recouvre(); ok(!x.length, 'exemple ' + i + ' ' + v + ' ' + x.join(' ; ')); await photo('O31_' + i + '_' + v); }
  await page.click(i === 1 ? '#b-vue-N' : (i === 0 ? '#b-vue-deformee' : '#b-vue-M')); if (attendus[i]) ok((await texte('#dessin')).includes(attendus[i]) || (await texte('#message')).includes(attendus[i]), 'exemple ' + i + ' : ' + attendus[i]);
}
await exemple(3); ok((await page.inputValue('#chargement')) && (await texte('#zoneChargement')).includes('Vent V'), 'choix du chargement affiché'); await page.selectOption('#chargement', { label: 'Vent V' }); await page.click('#b-vue-M'); await photo('O40_vent'); ok((await texte('#message')).includes('(Vent V)'), 'message : ' + (await texte('#message')).slice(0, 40));
await page.click('#b-vue-modele'); await menu('Modéliser', 'Cas de charges'); await photo('O41_cas'); await page.click('#ajouterCas'); await page.click('#ajouterCombinaison'); await saisir('c0', '1'); await saisir('c2', '1,5'); await saisir('nom', 'G + 1,5 V'); await photo('O42_combinaison'); await valider(); ok((await texte('#zoneChargement')).includes('G + 1,5 V'), 'combinaison ajoutée');
// charges en travée, répartie partielle, inclinée, température
await page.click('#b-nouvelle'); await page.click('[data-modele=portique]'); await valider(); await page.click('#g-charges');
await page.click('[data-outil=repartie]'); await saisir('q1', '-3000'); await saisir('q2', '-9000'); await page.click('#boite summary'); await saisir('x1', '1'); await saisir('x2', '3'); await photo('O43_repartie'); await valider(); await poutre(2);
await page.click('[data-outil=repartie]'); await saisir('q1', '2000'); await page.selectOption('[name=dir]', 'x'); await valider(); await poutre(1);
await page.click('[data-outil=travee]'); await saisir('Fx', '-4000'); await saisir('Mz', '1500'); await valider(); await poutre(3);
await page.click('[data-outil=temperature]'); await saisir('dT', '20'); await valider(); await poutre(2); await page.click('[data-outil="Poids propre"]'); ok((await texte('#message')).includes('Calcul à jour'), 'charges variées : ' + await texte('#message')); await photo('O44_charges'); let rc = await recouvre(); ok(!rc.length, 'charges : rien ne se recouvre ' + rc.join(' ; '));
await page.click('[data-outil="Poids propre"]'); ok((await texte('#message')).includes('déjà'), 'poids propre une seule fois');
await page.click('#g-liaisons'); await page.click('[data-outil=appui_incline]'); await saisir('v', '30'); await valider(); await noeud(4); await page.click('[data-outil=ressort_v]'); await saisir('v', '-1'); await valider(); ok((await texte('#boite .erreur')).includes('plus grande que 0'), 'raideur négative refusée'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await photo('O45_appui_incline');
// comparaison, fichier, zoom
await page.click('#b-comparer'); await page.click('#g-sections'); await page.click('[data-outil="Section droite"]'); await page.click('[data-forme=profil]'); await page.click('[data-profil="IPE 300"]'); await valider(); await page.click('#b-comparer'); ok(await page.locator('#boite .meilleur').count() >= 3 && (await texte('#boite')).includes('plus rigide'), 'comparaison A / B'); await photo('O46_comparaison'); await page.keyboard.press('Escape');
const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const f = join(tmpdir(), 'oss.json'); await tel.saveAs(f); const M0 = await texte('#message'); ok(JSON.parse(readFileSync(f, 'utf8')).format === 'rdm-lycee-ossature', 'fichier : ' + tel.suggestedFilename() + M0.slice(0, 0));
await exemple(0); await page.setInputFiles('#fichier', f); await page.waitForTimeout(600); ok(await page.locator('#dessin .barre').count() === 3 && (await texte('#dessin')).includes('ΔT'), 'réouverture');
await page.click('#g-sections'); const k0 = await page.evaluate(() => document.querySelector('.prisePoutre').getBoundingClientRect().height); await page.mouse.move(bd.x + bd.width / 2, bd.y + bd.height / 2); await page.mouse.wheel(0, -400); await page.waitForTimeout(100); ok(await page.evaluate(() => document.querySelector('.prisePoutre').getBoundingClientRect().height) > 1.1 * k0, 'zoom à la molette'); await page.click('#b-tout'); ok(Math.abs(await page.evaluate(() => document.querySelector('.prisePoutre').getBoundingClientRect().height) - k0) < 2, 'Tout voir');
await page.mouse.move(bd.x + bd.width - 40, bd.y + 200); await page.mouse.down(); await page.mouse.move(bd.x + bd.width - 160, bd.y + 260, { steps: 4 }); await page.mouse.up(); ok(Math.abs(await page.evaluate(() => document.querySelector('.prisePoutre').getBoundingClientRect().height) - k0) < 2, 'glisser déplace le dessin'); await page.click('#b-tout');
await page.click('[data-menu="Fichier"]'); const [png] = await Promise.all([page.waitForEvent('download'), page.click('#menu button:has-text("PNG")')]); const fp = join(tmpdir(), 'oss.png'); await png.saveAs(fp); ok(readFileSync(fp).length > 10000, 'export PNG ' + png.suggestedFilename());
await page.reload(); ok((await texte('#message')).includes('Étude gardée'), 'étude gardée proposée'); await page.click('#reprendre'); ok(await page.locator('#dessin .barre').count() === 3, 'étude reprise');
await page.evaluate(() => { window.print = () => {}; }); await page.click('#b-vue-M'); await page.click('#b-editer'); await page.click('[data-action=imprimer]'); await page.click('[data-action=fermer]'); await page.emulateMedia({ media: 'print' }); await page.screenshot({ path: join(cap, 'O47_notice_imprimee.png'), fullPage: true }); await page.emulateMedia({ media: 'screen' });

console.log('\nFlambement et modes propres');
await exemple(5); await page.click('#b-vue-flambement'); ok((await texte('#message')).includes('22,85') && (await texte('#dessin')).includes('λ = 22,85') && (await texte('#dessin')).includes('Lk = 2,40 m'), 'F8 encastré-libre : ' + await texte('#message')); await photo('O52_flambement');
await page.click('#b-vue-modele'); await page.click('#g-liaisons'); await page.click('[data-outil=appui_u]'); await noeud(2); await page.keyboard.press('Escape'); await page.click('#b-vue-flambement'); ok((await texte('#message')).includes('187'), 'F8 encastré-rotule : ' + (await texte('#message')).slice(0, 40)); await page.click('#b-vue-modele'); await page.click('[data-outil=pente_nulle]'); await noeud(2); await page.keyboard.press('Escape'); await page.click('#b-vue-flambement'); ok((await texte('#message')).includes('365,'), 'F8 bi-encastré : ' + (await texte('#message')).slice(0, 40));
ok(await page.locator('#choixMode option').count() === 4, 'quatre modes de flambement proposés'); await page.selectOption('#choixMode', '1'); await photo('O53_flambement_mode2'); const d0 = await page.getAttribute('#dessin .courbe', 'd'); await page.click('#b-animer'); await page.waitForTimeout(300); ok(await page.getAttribute('#dessin .courbe', 'd') !== d0, 'animation à la demande'); await page.click('#b-animer'); ok(await page.getAttribute('#dessin .courbe', 'd') === d0, 'arrêt : la forme revient');
await exemple(6); await page.click('#b-vue-modes'); ok((await texte('#message')).includes('8,78'), 'D4 : ' + await texte('#message')); await photo('O54_modes'); await page.selectOption('#choixMode', '2'); await photo('O55_modes_3'); await menu('Affichage', 'Description'); ok((await texte('#panneau')).includes('43,85'), 'fréquences dans la description'); await photo('O56_modes_description'); await menu('Affichage', 'Description');
await exemple(7); await page.click('#b-vue-modes'); ok((await texte('#message')).includes('7,62'), 'D8 : ' + await texte('#message')); await photo('O57_masses'); await page.click('#b-vue-modele'); await page.click('#g-charges'); await page.click('[data-outil=masse_noeud]'); await saisir('m', '0'); await valider(); ok((await texte('#boite .erreur')).includes('plus grande que 0'), 'masse nulle refusée'); await saisir('m', '5'); await valider(); await noeud(2); ok((await texte('#message')).includes('remplacée'), 'masse remplacée, pas de cumul'); await page.keyboard.press('Escape'); await page.click('#g-charges');
const bm = await page.locator('#dessin .masse').first().boundingBox(); await page.mouse.click(bm.x + 3, bm.y + 3); await page.click('#menu button:has-text("Supprimer : masse")'); ok(await page.locator('#dessin .masse').count() === 9, 'masse supprimée au clic'); await page.keyboard.press('Control+z');
await exemple(1); await page.click('#b-vue-modes'); ok(await page.isVisible('#zoneBarres'), 'treillis : choix des barres'); const f1 = await texte('#message'); await page.click('#barres'); ok(await texte('#message') !== f1, 'barres découpées : ' + await texte('#message')); await photo('O58_treillis_modes'); await page.click('#b-vue-flambement'); await photo('O59_treillis_flambement');
await page.click('#b-editer'); ok((await texte('#boite')).includes('Flambement eulérien') && (await texte('#boite')).includes('Modes propres'), 'notice : flambement et modes'); await photo('O64_notice_flambement'); await page.keyboard.press('Escape');
await exemple(0); await page.click('#g-charges'); await page.click('[data-outil=supprimer_charge]'); const cf = await milieu('#dessin .priseCharge', 0); await page.mouse.click(...cf); await page.keyboard.press('Escape'); await page.click('#g-charges'); await page.click('#b-vue-flambement'); ok((await texte('#message')).includes('charges'), 'flambement sans charge : ' + await texte('#message')); await page.click('#b-vue-modes'); ok((await texte('#message')).includes('Hz'), 'modes sans charge : ' + await texte('#message'));
console.log('\nFichiers .por de RDM 7');
await page.setInputFiles('#fichier', join(racine, 'tests', 'donnees', 'rdm7_g.por')); await page.waitForTimeout(600); ok(await page.locator('#dessin .barre').count() === 5 && (await texte('#zoneChargement')).includes('Permanentes') && (await texte('#message')).includes('quelconque'), 'fichier RDM 7 ouvert : ' + await texte('#message')); await photo('O51_por');
await exemple(3); await page.click('[data-menu="Fichier"]'); const [por] = await Promise.all([page.waitForEvent('download'), page.click('#menu button:has-text(".por")')]); const fpor = join(tmpdir(), 'versants.por'); await por.saveAs(fpor); ok(readFileSync(fpor, 'latin1').includes('$cas de charges') && por.suggestedFilename().endsWith('.por'), 'enregistré pour RDM 7 : ' + por.suggestedFilename());
await page.setInputFiles('#fichier', fpor); await page.waitForTimeout(600); ok((await texte('#zoneChargement')).includes('Neige N') && await page.locator('#dessin .barre').count() === 4, 'fichier .por relu');
console.log('\nGrand treillis, écrans');
await page.click('#b-nouvelle'); await page.click('[data-modele=pratt]'); await saisir('n', '40'); await saisir('L', '80'); await saisir('H', '4'); await valider(); ok(await page.locator('#dessin .barre').count() === 161, 'treillis de 161 barres, aucune limite'); await page.click('#g-charges'); await page.click('[data-outil=force]'); await saisir('Fy', '-10000'); await valider(); await noeud(21); const t0 = Date.now(); await page.keyboard.press('Escape'); await page.click('#b-vue-N'); ok(Date.now() - t0 < 6000, 'calcul et dessin en ' + (Date.now() - t0) + ' ms'); await photo('O48_grand_treillis');
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['telephone', 412, 850, { hasTouch: true, isMobile: true }], ['tablette', 800, 1100, { hasTouch: true }]]) {
  const p = await ouvrirPage(w, h, o); await exemple(3, p); await photo('O49_' + n, p); if (n === 'telephone') { await p.evaluate(() => document.querySelector('#b-vue-M').scrollIntoView()); } await p.click('#b-vue-M'); await photo('O50_' + n + '_M', p);
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1 || document.documentElement.scrollHeight > innerHeight + 1)), n + ' : rien ne dépasse'); ok(await p.evaluate(() => document.querySelector('#dessin').clientHeight >= 200), n + ' : dessin lisible');
}

console.log('\nLecture facilitée et clavier');
for (const [n, w, h, a] of [['facile', 1366, 768, '?mode=facile'], ['facile_petit', 1024, 700, '?mode=facile'], ['200', 1366, 768, '?mode=facile&taille=200'], ['sombre', 1366, 768, '?mode=facile&fond=sombre']]) {
  const p = await ouvrirPage(w, h, {}, a); await exemple(2, p); await photo('O60_' + n, p);
  for (const v of ['Modèle', 'Déformée', 'Actions de liaison', 'Effort normal', 'Moment fléchissant', 'Flambement', 'Modes propres', 'Contrainte normale']) {
    await p.click('#b-voir'); await p.click(`#menu button:has(span:text-is("${v}"))`); const x = await recouvre(p), d = await p.evaluate(() => { const r = []; if (document.documentElement.scrollWidth > innerWidth + 1) r.push('page trop large'); if (document.documentElement.scrollHeight > innerHeight + 1) r.push('page trop haute'); [...document.querySelectorAll('button, #message, #outil, #etat span')].forEach(b => { if (b.offsetParent && b.scrollWidth > b.clientWidth + 2 && b.tagName === 'BUTTON') r.push('coupé : ' + b.textContent); }); return r; });
    ok(!x.length && !d.length, n + ', ' + v + ' ' + x.concat(d).join(' ; '));
  }
  await photo('O61_' + n + '_sigma', p); ok((await texte('#outil', p)).length > 10, n + ' : consigne affichée');
}
{ // une poutre entière sans souris
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.focus('#b-nouvelle'); await p.keyboard.press('Enter'); await p.focus('[data-modele=potence]'); await p.keyboard.press('Enter'); await p.focus('[data-action=ok]'); await p.keyboard.press('Enter'); ok(await p.locator('#dessin .barre').count() === 2, 'clavier : potence créée');
  await p.focus('#g-charges'); await p.keyboard.press('Enter'); await p.focus('[data-outil=force]'); await p.keyboard.press('Enter'); await p.keyboard.press('Tab'); await p.keyboard.type('-5000'); await p.keyboard.press('Enter'); await p.keyboard.press('End'); await p.keyboard.press('Enter'); ok((await texte('#panneau', p)).includes('Au nœud 3, force de 5 kN vers le bas'), 'clavier : force posée'); ok((await p.textContent('#annonce')).includes('nœud 3'), 'annonce : ' + await p.textContent('#annonce'));
  await p.keyboard.press('Escape'); await p.keyboard.press('ArrowDown'); ok(await p.locator('#dessin .selection').count() === 1, 'contour de l\'élément choisi'); ok(await p.locator('#bulle:not([hidden])').count() === 1, 'infobulle au clavier'); await photo('O62_clavier', p); await p.keyboard.press('Enter'); ok(await p.locator('#menu:not([hidden])').count() === 1, 'Entrée ouvre le menu de l\'élément'); await p.keyboard.press('Escape');
  await p.keyboard.press('l'); ok(await p.locator('#loupe').count() === 1, 'loupe'); await photo('O63_loupe', p);
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', [...new Set(erreursJS)]);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Ossatures : toutes les vérifications sont conformes.');
