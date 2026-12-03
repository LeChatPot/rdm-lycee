// =====================================================================
// Recette de la page Sections (Chrome sans affichage, vrais clics), puis
// utilisation d'une section dessinée dans Flexion et Ossatures.
// Captures dans docs/captures/S*.png.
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
const adresse = n => pathToFileURL(join(racine, 'dist', n + '.html')).href;
const ouvrirPage = async (w, h, o = {}, suite = '') => { const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR', ...o }); const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e))); p.on('dialog', d => d.accept()); await p.goto(adresse('sections') + suite); return p; };
const page = await ouvrirPage(1366, 768);
const texte = async (s, p = page) => (await p.innerText(s)).replace(/[\u00a0\u202f]/g, ' ');
const photo = (n, p = page) => p.screenshot({ path: join(cap, n + '.png') });
const torsion = (p = page) => p.waitForFunction(() => /Constante de torsion/.test(document.querySelector('#resultats').textContent), null, { timeout: 15000 });
const nouvelle = async (p = page) => { await p.click('#b-nouvelle'); await p.click('#boite [data-action=ok]'); };
const forme = async (k, p = page) => { if (!(await p.isVisible('#galerie'))) await nouvelle(p); await p.click(`[data-forme=${k}]`); await torsion(p); };
const menu = async (m, a, p = page) => { await p.click(`[data-menu="${m}"]`); await p.click(`#menu button:has-text("${a}")`); };
const ecrire = async (cle, v, p = page) => { await p.fill(`[data-cle="${cle}"]`, v); await p.press(`[data-cle="${cle}"]`, 'Enter'); };
const pointEcran = async (k, i, p = page) => { const b = await p.locator(`#dessin .noeud[data-k="${k}"][data-i="${i}"] .point`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const nbPoints = (p = page) => p.locator('#dessin .noeud').count();
/** Étiquettes du dessin qui se recouvrent. */
const recouvre = (p = page) => p.evaluate(() => { const t = [...document.querySelectorAll('#gSection text:not(.discret)')].map(q => [q.textContent, q.getBoundingClientRect()]), r = []; t.forEach(([a, u], i) => t.slice(i + 1).forEach(([b, v]) => { if (Math.min(u.right, v.right) - Math.max(u.left, v.left) > 2 && Math.min(u.bottom, v.bottom) - Math.max(u.top, v.top) > 3) r.push(a + ' / ' + b); })); return r; });
const depasse = p => p.evaluate(() => { const r = []; if (document.documentElement.scrollWidth > innerWidth + 1) r.push('page trop large'); if (document.documentElement.scrollHeight > innerHeight + 1) r.push('page trop haute'); [...document.querySelectorAll('button')].forEach(b => { if (b.offsetParent && b.scrollWidth > b.clientWidth + 2) r.push('coupé : ' + b.textContent); }); return r; });

console.log('\nSections – formes');
ok(await page.locator('[data-forme]').count() === 11, 'onze formes proposées'); await photo('S00_accueil');
await page.click("#b-envoyer"); ok((await texte('#message')).includes('Dessine d\'abord'), 'sans section : ' + await texte('#message'));
for (const k of ['rect', 'rond', 'tube_rond', 'tube', 'I', 'I2', 'T', 'U', 'L', 'Z', 'triangle']) { await forme(k); const x = await recouvre(); ok(await page.locator('#dessin .texteCote').count() >= (/rond/.test(k) ? 1 : 2), k + ' : cotes'); ok(!x.length && !(await texte('#resultats')).includes('null'), k + ' : résultats complets, rien ne se recouvre ' + x.join(' ; ')); await photo('S01_' + k); await page.click('#onglet-contraintes'); const y = await recouvre(); ok(!y.length, k + ' contraintes ' + y.join(' ; ')); await photo('S02_' + k); await page.click('#onglet-dessin'); }
await menu('Affichage', 'Cotes'); ok(!(await page.locator('#dessin .texteCote').count()), 'cotes masquées'); await menu('Affichage', 'Cotes');
await forme('rect'); ok((await texte('#resultats')).includes('5 000 cm⁴'), 'rectangle 75 × 200 : Iz = b·h³/12 = 5 000 cm⁴');
await page.fill('[data-cle=p-h]', '100'); await page.waitForTimeout(300); ok((await texte('#resultats')).includes('625 cm⁴'), 'le dessin et Iz suivent la frappe'); await page.press('[data-cle=p-h]', 'Escape'); ok((await texte('#resultats')).includes('5 000 cm⁴'), 'Échap : valeur d\'avant');
await ecrire('p-h', '0'); ok((await texte('#message')).includes('plus grande que 0'), 'hauteur nulle refusée : ' + await texte('#message')); await ecrire('p-h', 'abc'); ok((await texte('#message')).includes('Écris un nombre'), 'texte refusé'); await ecrire('p-h', '225'); ok((await texte('#resultats')).includes('7 119'), 'b·h³/12 = 7 119 cm⁴');
await page.press('[data-cle=p-h]', 'ArrowDown'); await page.press('[data-cle=p-h]', 'Enter'); ok(await page.inputValue('[data-cle=p-h]') === '220', 'flèche : 5 mm de moins'); await page.keyboard.press('Control+z'); ok(await page.inputValue('[data-cle=p-h]') === '225', 'Ctrl+Z');

console.log('\nPoints, trous, tracé libre');
await nouvelle(); await forme('I'); await page.click('#b-points'); ok(await page.locator('#listes .points tbody tr').count() === 12, 'douze points dans la liste'); await photo('S10_points');
await ecrire('0-3-r', '12'); await torsion(); ok((await texte('#resultats')).includes('29,229'), 'un congé ajoute 0,215·r² de matière : A = ' + (await texte('#resultats')).match(/[\d,]+ cm²/)[0]); await photo('S11_conge');
const av = await page.inputValue('[data-cle="0-1-x"]'), [x1, y1] = await pointEcran(0, 1); await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x1 + 40, y1, { steps: 5 }); await photo('S12_glisse'); await page.mouse.up(); await page.waitForTimeout(150); ok(+(await page.inputValue('[data-cle="0-1-x"]')) > +av, 'point glissé à la souris, sur la grille : ' + av + ' → ' + await page.inputValue('[data-cle="0-1-x"]')); await page.keyboard.press('Control+z'); ok(await page.inputValue('[data-cle="0-1-x"]') === av, 'Ctrl+Z après un glissé');
await page.click('#b-point'); ok((await texte('#outil')).includes('clique près d\'un côté'), 'outil : ' + await texte('#outil')); const [xa, ya] = await pointEcran(0, 0), [xb, yb] = await pointEcran(0, 1); const n0 = await nbPoints(); await page.mouse.click(xa + (xb - xa) * 0.25, ya); ok(await nbPoints() === n0 + 1, 'point ajouté sur un côté'); const bd = await page.locator('#dessin').boundingBox(); await page.mouse.click(bd.x + 10, bd.y + 10); ok((await texte('#message')).includes('plus près'), 'clic loin : ' + await texte('#message')); await page.mouse.click(bd.x + 20, bd.y + 60, { button: 'right' }); ok(!(await page.locator('#outil.actif').count()), 'clic droit : outil arrêté');
await page.click('[aria-label="Supprimer le point 1"]'); ok(await nbPoints() === n0, 'point supprimé');
await nouvelle(); await forme('rect'); await page.click('#b-trou-rond'); await torsion(); ok(await page.locator('#listes caption').count() === 2, 'trou rond ajouté'); await ecrire('1-0-r', '20'); await torsion(); ok((await texte('#resultats')).includes('137,43'), 'aire : 150 − π·2² = 137,43 cm²'); await photo('S13_trou'); await ecrire('1-0-r', '200'); ok((await texte('#message')).includes('Trou 1'), 'trou trop grand : ' + await texte('#message')); await photo('S14_trou_trop_grand'); await page.click('#onglet-contraintes'); ok(await page.isVisible('#zone') && (await texte('#message')).includes('Trou 1'), 'pas de contraintes pour une section fausse'); await page.keyboard.press('Control+z'); await torsion(); ok((await texte('#resultats')).includes('137,43'), 'Ctrl+Z');
await page.click('#b-trou-rect'); ok(await page.locator('#listes caption').count() === 3, 'trou rectangulaire ajouté'); await page.locator('#listes .retirer:text-is("Supprimer")').last().click(); ok(await page.locator('#listes caption').count() === 2, 'trou supprimé');
await nouvelle(); await page.click('#b-libre'); ok((await texte('#outil')).includes('l\'un après l\'autre'), 'tracé libre : ' + await texte('#outil')); for (const [x, y] of [[0.3, 0.7], [0.6, 0.7], [0.6, 0.3], [0.45, 0.5], [0.3, 0.3]]) await page.mouse.click(bd.x + bd.width * x, bd.y + bd.height * y); ok(await nbPoints() === 5, 'cinq points posés : ' + await texte('#message')); await page.keyboard.press('Escape'); await torsion(); await photo('S15_libre');
await nouvelle(); await page.click('#b-profil'); await page.click('[name=famille][value=HEA]'); await photo('S16_profils'); await page.click('[data-profil="HEA 200"]'); await torsion(); const rh = await texte('#resultats'); ok(rh.includes('53,83') && rh.includes('3 692'), 'HEA 200 avec ses congés : A = 53,83 cm², Iz = 3 692 cm⁴ (NF EN 10365)'); await photo('S17_hea'); await page.click('#b-tourner'); await torsion(); ok((await texte('#resultats')).includes('verticale Iz\t1 335') || (await texte('#resultats')).match(/verticale Iz\s+1 33[56]/), 'quart de tour : Iz et Iy échangés');

console.log('\nContraintes, calcul, comparaison');
await nouvelle(); await forme('T'); await page.click('#onglet-contraintes'); ok((await texte('#message')).includes('−7,082 à 17,61 MPa'), 'σ = M·v / I : ' + await texte('#message')); await ecrire('effort-Mz', '-1000'); ok((await texte('#message')).includes('−17,61 à 7,082'), 'moment négatif : signes échangés');
await ecrire('effort-Ty', '20000'); await page.click('[data-carte=tau]'); ok((await texte('#message')).includes('angle rentrant vif'), 'angle vif signalé : ' + await texte('#message')); await photo('S20_tau'); await page.click('[data-carte=vm]'); await photo('S21_vm'); await ecrire('effort-Mt', '200'); await page.click('[data-carte=tau]'); await photo('S22_torsion');
await page.click('#onglet-calcul'); ok((await texte('#pageTexte')).includes('607,51 cm⁴') && (await texte('#pageTexte')).includes('Huygens'), 'calcul de Iz à la main : 607,51 cm⁴'); await photo('S23_calcul');
await page.click('#b-comparer'); ok((await texte('#message')).includes('section A'), 'section A gardée'); await nouvelle(); await forme('I'); await page.click('#b-comparer'); ok(await page.locator('#pageTexte .meilleur').count() >= 4, 'comparaison A / B'); await photo('S24_comparaison'); ok(!(await page.evaluate(() => { const z = document.querySelector('#pageTexte'); return z.scrollWidth > z.clientWidth + 1; })), 'tableau entier visible'); await page.click('#oublierA'); ok(await page.isHidden('#onglet-comparaison'), 'section A oubliée');
await nouvelle(); await forme('rond'); await page.click('#onglet-calcul'); ok((await texte('#pageTexte')).includes('pas faite de rectangles'), 'rond : explication'); await photo('S25_calcul_rond'); await page.click('#onglet-dessin');
await page.click('#b-editer'); ok((await texte('#boite')).includes('Poisson'), 'notice : hypothèses'); await photo('S26_notice'); await page.keyboard.press('Escape');
const [png] = await Promise.all([page.waitForEvent('download'), menu('Fichier', 'PNG')]); const fp = join(tmpdir(), 'section.png'); await png.saveAs(fp); ok(readFileSync(fp).length > 8000, 'export PNG : ' + png.suggestedFilename());

console.log('\nFichier, reprise');
await nouvelle(); await forme('U'); const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const fs = join(tmpdir(), 'ma-section.json'); await tel.saveAs(fs); ok(JSON.parse(readFileSync(fs, 'utf8')).format === 'rdm-lycee-section', 'fichier : ' + tel.suggestedFilename());
await nouvelle(); await page.setInputFiles('#fichier', fs); await page.waitForTimeout(500); ok(await nbPoints() === 8, 'fichier relu'); await page.setInputFiles('#fichier', join(racine, 'package.json')); await page.waitForTimeout(300); ok(await page.locator('#message.erreur').count() === 1, 'autre fichier refusé : ' + await texte('#message'));
await page.reload(); ok((await texte('#message')).includes('Section gardée'), 'section gardée proposée'); await page.click('#reprendre'); await torsion(); ok(await nbPoints() === 8, 'section reprise');

console.log('\nDans Flexion et Ossatures');
await page.click('#b-envoyer'); await page.fill('#boite [name=nom]', ''); await page.click('[data-action=ok]'); ok((await texte('#boite .erreur')).includes('nom'), 'nom obligatoire'); await page.fill('#boite [name=nom]', 'Profil en U'); await photo('S30_utiliser'); await page.click('[data-action=ok]'); ok((await texte('#message')).includes('Mes sections'), await texte('#message')); const IzU = (await texte('#resultats')).match(/verticale Iz\s+([\d, ]+) cm⁴/)[1];
await page.goto(adresse('index')); await page.click('#b-nouvelle'); await page.fill('#boite [name=x1]', '4'); await page.click('[data-action=ok]'); await page.click('#g-section'); await page.click('#boite [data-forme=perso]'); await page.click('[data-perso="Profil en U"]'); ok((await texte('#boite .caracteristiques')).includes(IzU.split(',')[0]), 'Flexion : même Iz (' + IzU + ' cm⁴)'); ok(await page.locator('#boite .croquis path').count() === 1, 'Flexion : croquis de la section dessinée'); await photo('S31_flexion'); await page.click('[data-action=ok]');
await page.click('#g-section'); ok(await page.locator('[data-perso="Profil en U"].choisi').count() === 1, 'Flexion : la section est retrouvée'); await page.keyboard.press('Escape');
const [tf] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const ff = join(tmpdir(), 'poutre-u.json'); await tf.saveAs(ff); ok(readFileSync(ff, 'utf8').includes('Profil en U'), 'Flexion : nom gardé dans le fichier');
{ // une étude ouverte sur un autre poste : la section est dans le fichier, pas dans le navigateur
  const c = await nav.newContext({ viewport: { width: 1366, height: 768 }, locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e))); await p.goto(adresse('index')); await p.setInputFiles('#fichier', ff); await p.waitForTimeout(500); await p.click('#g-section'); ok(await p.locator('[data-perso="Profil en U"].choisi').count() === 1, 'Flexion, autre poste : section du fichier retrouvée');
  const [ch] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-action=fichierSection]')]); await ch.setFiles(fs); await p.waitForTimeout(400); ok(await p.locator('[data-perso]').count() === 2, 'Flexion : section ouverte depuis un fichier'); await photo('S32_flexion_fichier', p); await p.keyboard.press('Escape'); await c.close();
}
await page.goto(adresse('ossatures')); await menu('Fichier', 'Exemples'); await page.click('[data-exemple="0"]'); await page.click('#g-sections'); await page.click('[data-outil="Section droite"]'); await page.click('#boite [data-forme=perso]'); await page.click('[data-perso="Profil en U"]'); await photo('S33_ossatures'); await page.click('[data-action=ok]'); ok(!(await page.locator('#boite[open]').count()), 'Ossatures : section acceptée'); await page.click('#b-vue-sigma'); ok((await page.textContent('#dessin')).length > 50, 'Ossatures : contraintes tracées'); await photo('S34_ossatures_sigma');
await page.click('[data-menu="Fichier"]'); const [por] = await Promise.all([page.waitForEvent('download'), page.click('#menu button:has-text(".por")')]); const fpor = join(tmpdir(), 'u.por'); await por.saveAs(fpor); ok(readFileSync(fpor, 'latin1').includes('NOM *'), 'Ossatures : écrite pour RDM 7');

console.log('\nEfforts repris de Flexion et d\'Ossatures');
{ // la page Sections s'ouvre dans un nouvel onglet, avec la section et les efforts du point choisi
  const suite = async p => { const [n] = await Promise.all([page.context().waitForEvent('page'), p.click('[data-action=versSections]')]); n.on('pageerror', e => erreursJS.push(String(e))); await n.waitForLoadState(); await n.waitForFunction(() => /Contrainte normale/.test(document.querySelector('#message').textContent), null, { timeout: 15000 }); return n; };
  await page.goto(adresse('sections')); await page.click('#reprendre').catch(() => {}); await page.goto(adresse('index')); await menu('Fichier', 'Exemples'); await page.click('#boite button:has-text("IPE 200")'); await page.click('#b-valeur'); await page.fill('#boite [name=x]', '1'); await photo('S35_valeur'); const n = await suite(page);
  ok((await texte('#origine', n)).includes('Flexion') && (await texte('#origine', n)).includes('x = 1,00 m'), await texte('#origine', n)); ok(await n.inputValue('[data-cle=effort-Mz]') === '9000' && await n.inputValue('[data-cle=effort-Ty]') === '-6000', 'Ty = −6 000 N et Mfz = 9 000 N·m repris'); ok((await texte('#message', n)).includes('46,3'), 'même σ que Flexion : ' + await texte('#message', n)); await photo('S36_flexion_vers_sections', n);
  await n.click('#b-annuler'); ok(await n.locator('#dessin .noeud').count() === 8, 'Annuler : la section d\'avant revient'); await n.click('#b-retablir'); await n.click('#onglet-contraintes'); await ecrire('effort-Ty', '5000', n); ok(await n.locator('#origine').innerText() === '', 'effort modifié : origine effacée'); await n.reload(); ok((await texte('#message', n)).includes('Section gardée'), 'l\'envoi ne sert qu\'une fois'); await n.close();
  await page.goto(adresse('ossatures')); await menu('Fichier', 'Exemples'); await page.click('[data-exemple="3"]'); await page.click('#b-vue-M'); const q = await page.evaluate(() => { const l = document.querySelectorAll('#dessin .prisePoutre')[0], m = l.getScreenCTM(), g = k => +l.getAttribute(k), a = new DOMPoint(g('x1') + (g('x2') - g('x1')) * 0.4, g('y1') + (g('y2') - g('y1')) * 0.4).matrixTransform(m); return [a.x, a.y]; }); await page.mouse.click(...q); ok((await texte('#boite [data-action=versSections]')).includes('X = '), await texte('#boite [data-action=versSections]')); await photo('S37_ossatures_poutre'); const o = await suite(page); ok((await texte('#origine', o)).includes('Ossatures') && (await texte('#origine', o)).includes('poutre 1') && await o.inputValue('[data-cle=effort-N]') !== '0', await texte('#origine', o)); await photo('S38_ossatures_vers_sections', o); await o.close();
  await page.click('#b-nouvelle'); await page.click('[data-modele=portique]'); await page.click('#boite [data-action=ok]'); await menu('Fichier', 'Exemples'); await page.click('[data-exemple="0"]'); await page.click('#b-vue-M'); await page.mouse.click(...q); if (!(await page.locator('[data-action=versSections]').count())) { const z = await page.evaluate(() => { const l = document.querySelectorAll('#dessin .prisePoutre')[0], m = l.getScreenCTM(), g = k => +l.getAttribute(k), a = new DOMPoint(g('x1') + (g('x2') - g('x1')) * 0.4, g('y1') + (g('y2') - g('y1')) * 0.4).matrixTransform(m); return [a.x, a.y]; }); await page.mouse.click(...z); }
  const [k] = await Promise.all([page.context().waitForEvent('page'), page.click('[data-action=versSections]')]); await k.waitForLoadState(); ok((await texte('#message', k)).includes('A et Iz'), 'section connue par A et Iz seulement : ' + await texte('#message', k)); await k.close();
}
console.log('\nÉcrans');
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['tablette', 800, 1100, { hasTouch: true }], ['telephone', 412, 850, { hasTouch: true, isMobile: true }]]) { const p = await ouvrirPage(w, h, o); await photo('S40_' + n, p); await forme('L', p); await photo('S41_' + n, p); const d = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); ok(!d, n + ' : rien ne dépasse en largeur'); ok(await p.evaluate(() => document.querySelector('#dessin').clientHeight >= 200), n + ' : dessin lisible'); }

console.log('\nSections en plusieurs matériaux');
{
  await page.goto(adresse('sections')); await forme('rect'); await ecrire('p-b', '75'); await ecrire('p-h', '200');
  await page.selectOption('[data-cle=mat-section]', 'C24'); ok((await texte('#resultats')).includes('Bois massif C24') && (await texte('#message')).startsWith('A* = 150 cm²'), 'bois C24 : ' + await texte('#message'));
  await page.click('[data-piece=plat]'); await page.selectOption('#boite [data-cle=piece-mat]', 'S235'); await page.fill('#boite [name=b]', '10'); await page.fill('#boite [name=h]', '200'); await page.fill('#boite [name=x]', '42.5'); await page.fill('#boite [name=y]', '0'); await page.click('#boite [data-action=ok]');
  const n = 210000 / 11000, I = 75 * 200 ** 3 / 12 + n * 10 * 200 ** 3 / 12;
  ok((await texte('#resultats')).includes('Acier S235') && (await texte('#resultats')).includes('19,09'), 'plat S235 ajouté, n = 19,09');
  ok((await texte('#message')).includes('Iz* = ' + (I / 1e4).toLocaleString('fr-FR', { maximumSignificantDigits: 5 }).replace(/\u202f/g, ' ')), 'Iz* = Iz bois + n × Iz plat : ' + await texte('#message'));
  await page.click('#onglet-contraintes'); const sb = 1e6 * 100 / I;
  ok((await texte('#contraintesMateriaux')).includes((sb).toLocaleString('fr-FR', { maximumSignificantDigits: 4 })) && (await texte('#contraintesMateriaux')).includes((n * sb).toLocaleString('fr-FR', { maximumSignificantDigits: 4 })), 'σ bois et σ acier = n × σ bois : ' + await texte('#contraintesMateriaux'));
  ok(await page.locator('#dessin .sigma-acier').count() === 1 && await page.locator('#dessin .sigma-bois').count() === 1, 'diagramme σ par matériau'); await photo('S60_mixte_contraintes');
  await page.click('#onglet-calcul'); ok((await texte('#pageTexte')).includes('n·A') && (await texte('#pageTexte')).includes('Huygens'), 'calcul à la main de la section homogénéisée'); await page.click('#onglet-dessin');
  await page.click('[data-piece=plat]'); await page.fill('#boite [name=x]', '30'); await page.fill('#boite [name=y]', '0'); await page.click('#boite [data-action=ok]');
  ok((await texte('#message')).includes('recouvrent'), 'recouvrement partiel refusé : ' + await texte('#message')); await page.click('#b-annuler');
  await photo('S61_mixte_dessin');
  const attendus = ['Acier S235 : −212,4 à 212,4', 'Béton C25/30 : −9,18 à 2,501', 'axe neutre à 102,7 mm', 'GL28h : −7,28 à 7,28'];
  for (let i = 0; i < 4; i++) {
    await nouvelle(); await page.click(`[data-exemple-mixte="${i}"]`); await page.click('#onglet-contraintes');
    ok((await texte('#message')).includes(attendus[i]), 'exemple mixte ' + (i + 1) + ' : ' + await texte('#message')); const x = await recouvre(); ok(!x.length, 'exemple mixte ' + (i + 1) + ' : rien ne se recouvre ' + x.join(' ; ')); await photo('S62_mixte_' + i);
    await page.click('#onglet-dessin');
  }
  // torsion et cisaillement : poutre moisée bois-acier sous Ty et Mt
  await nouvelle(); await page.click('[data-exemple-mixte="0"]'); await page.click('#onglet-contraintes'); await ecrire('effort-Ty', '20000'); await ecrire('effort-Mt', '500');
  await page.waitForSelector('#torsionMixte', { timeout: 20000 });
  const tm = await texte('#torsionMixte'), cm = await texte('#cisaillementMateriaux');
  ok(tm.includes('GJ') && tm.includes('kN·m²') && tm.includes('G·Ay'), 'tableau torsion et cisaillement : ' + tm);
  ok(cm.includes('Bois massif C24') && cm.includes('Acier S235') && cm.includes('80 769'), 'τ de chaque matériau, avec son G : ' + cm);
  ok((await texte('#message')).includes('Cisaillement maximal'), 'message : ' + await texte('#message'));
  ok((await texte('#resultats')).includes('NF EN 338') && (await texte('#resultats')).includes('NF EN 1993-1-1'), 'sources des modules G');
  { const x = await recouvre(); ok(!x.length, 'torsion mixte : rien ne se recouvre ' + x.join(' ; ')); } await photo('S64_mixte_torsion'); await page.click('#onglet-dessin');
  // béton armé : sans « béton tendu négligé », le béton du bas travaille en traction
  await nouvelle(); await page.click('[data-exemple-mixte="2"]'); await page.click('#onglet-contraintes'); ok((await texte('#tableauFissure')).includes('Ifiss'), 'béton armé : inertie fissurée'); await page.click('#fissure');
  ok(!(await texte('#message')).includes('axe neutre') && (await texte('#contraintesMateriaux')).includes('Béton'), 'béton non fissuré : ' + await texte('#message')); await page.click('#fissure');
  await page.click('#onglet-dessin'); await page.click('#b-envoyer'); await page.fill('#boite [name=nom]', 'Poutre BA essai'); await page.click('#boite [data-action=ok]');
  const d = await page.evaluate(() => JSON.parse(localStorage.getItem('rdm-lycee-sections')).find(q => q.nom === 'Poutre BA essai'));
  ok(d && d.mixte && d.mixte.ref === 'C25' && d.Iz > 0 && (await texte('#message')).includes('choisis ce matériau'), 'section mixte envoyée à Flexion, homogénéisée en béton');
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.click('[data-exemple-mixte="2"]'); await p.waitForSelector('#torsionMixte', { timeout: 30000 });
  for (const v of ['dessin', 'contraintes', 'calcul']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const x = (v === 'calcul' ? [] : await recouvre(p)).concat(await depasse(p)); ok(!x.length, 'facile, béton armé, ' + v + ' ' + x.join(' ; ')); await photo('S63_mixte_facile_' + v, p); }
  ok((await texte('#resultats', p)).includes('Pièce 1 : Béton C25/30'), 'béton armé : description textuelle');
}

console.log('\nLecture facilitée et clavier');
for (const [n, w, h, a] of [['facile', 1366, 768, '?mode=facile'], ['facile_petit', 1024, 700, '?mode=facile'], ['200', 1366, 768, '?mode=facile&taille=200'], ['sombre', 1366, 768, '?mode=facile&fond=sombre']]) {
  const p = await ouvrirPage(w, h, {}, a); await photo('S50_' + n, p); await forme('T', p);
  for (const v of ['dessin', 'contraintes', 'calcul']) { await p.click('#onglet-' + v); const x = (v === 'calcul' ? [] : await recouvre(p)).concat(await depasse(p)); ok(!x.length, n + ', ' + v + ' ' + x.join(' ; ')); await photo('S51_' + n + '_' + v, p); }
  ok((await texte('#resultats', p)).includes('Contour : 8 points'), n + ' : description textuelle'); if (n === 'facile' || n === 'sombre') { await p.click('#onglet-dessin'); ok(await p.locator('#dessin .texteCote').count() >= 2, n + ' : cotes lisibles'); }
}
{ // une section entière sans souris
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.focus('[data-forme=rect]'); await p.keyboard.press('Enter'); await p.focus('[data-cle=p-b]'); await p.keyboard.press('Control+a'); await p.keyboard.type('100'); await p.keyboard.press('Enter'); ok((await p.textContent('#annonce')).includes('Iz = 6'), 'clavier : annonce ' + await p.textContent('#annonce'));
  await p.focus('#dessin'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); ok(await p.locator('#dessin .selection').count() === 1 && await p.locator('#bulle:not([hidden])').count() === 1, 'clavier : point choisi, infobulle'); await photo('S52_clavier', p); const a0 = (await texte('#resultats', p)).match(/[\d, ]+ cm²/)[0]; await p.keyboard.press('Shift+ArrowUp'); ok((await texte('#resultats', p)).match(/[\d, ]+ cm²/)[0] !== a0, 'clavier : Maj + flèche déplace le point'); await p.keyboard.press('Enter'); ok(await p.evaluate(() => /^0-\d-x$/.test(document.activeElement.dataset.cle || '')), 'clavier : Entrée écrit les coordonnées');
  await p.focus('#dessin'); await p.keyboard.press('l'); ok(await p.locator('#loupe').count() === 1, 'loupe'); await photo('S53_loupe', p);
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', [...new Set(erreursJS)]);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Sections : toutes les vérifications sont conformes.');
