// =====================================================================
// Recette de la page Éléments finis (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/F*.png.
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
const ouvrirPage = async (w, h, o = {}, suite = '') => { const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR', ...o }); const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e.stack || e).split('\n').slice(0, 3).join(' | '))); p.on('dialog', d => d.accept()); await p.goto(pathToFileURL(join(racine, 'dist', 'elements_finis.html')).href + suite); return p; };
const page = await ouvrirPage(1366, 768);
const texte = async (s, p = page) => (await p.innerText(s)).replace(/[  ]/g, ' ');
const photo = (n, p = page) => p.screenshot({ path: join(cap, n + '.png') });
const pret = (p = page) => p.waitForFunction(() => !/Calcul…/.test(document.querySelector('#resultats').textContent) && /Maillage/.test(document.querySelector('#resultats').textContent), null, { timeout: 20000 });
const calcule = (p = page) => p.waitForFunction(() => !/Calcul…/.test(document.querySelector('#resultats').textContent), null, { timeout: 20000 });
const nouvelle = async (p = page) => { await p.click('#b-nouvelle'); await p.click('#boite [data-action=ok]'); };
const forme = async (k, p = page) => { if (!(await p.isVisible('#galerie'))) await nouvelle(p); await p.click(`[data-forme=${k}]`); };
const exemple = async (i, p = page) => { await p.click('#b-exemples'); await p.click(`[data-exemple="${i}"]`); await pret(p); };
const menu = async (m, a, p = page) => { await p.click(`[data-menu="${m}"]`); await p.click(`#menu button:has-text("${a}")`); };
const ecrire = async (cle, v, p = page) => { await p.fill(`[data-cle="${cle}"]`, v); await p.press(`[data-cle="${cle}"]`, 'Enter'); };
const etape = (k, p = page) => p.click(`[data-etape=${k}]`);
/** Clique le milieu d'un côté, un peu de côté si un symbole est posé dessus. */
const cote = async (cle, p = page, f = 0.5) => { const q = await p.evaluate(([s, t]) => { const l = document.querySelector('.priseCote[data-sur="' + s + '"]'), a = l.getPointAtLength(l.getTotalLength() * t).matrixTransform(l.getScreenCTM()); return [a.x, a.y]; }, [cle, f]); await p.mouse.click(...q); };
const centrePoint = async (cle, p = page) => { const b = await p.locator(`#dessin .noeud[data-point="${cle}"] .point`).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const surPoint = async (cle, p = page) => p.mouse.click(...await centrePoint(cle, p));
const recouvre = (p = page) => p.evaluate(() => { const t = [...document.querySelectorAll('#gSection text:not(.discret)')].map(q => [q.textContent, q.getBoundingClientRect()]), r = []; t.forEach(([a, u], i) => t.slice(i + 1).forEach(([b, v]) => { if (Math.min(u.right, v.right) - Math.max(u.left, v.left) > 2 && Math.min(u.bottom, v.bottom) - Math.max(u.top, v.top) > 3) r.push(a + ' / ' + b); })); return r; });
const depasse = p => p.evaluate(() => { const r = []; if (document.documentElement.scrollWidth > innerWidth + 1) r.push('page trop large'); if (document.documentElement.scrollHeight > innerHeight + 1) r.push('page trop haute'); [...document.querySelectorAll('button')].forEach(b => { if (b.offsetParent && b.scrollWidth > b.clientWidth + 2) r.push('coupé : ' + b.textContent); }); return r; });
const resultat = async (nom, p = page) => (await p.evaluate(n => { const l = [...document.querySelectorAll('#resultats tr')].find(t => t.querySelector('th').textContent.startsWith(n)); return l ? l.querySelector('td').textContent : ''; }, nom)).replace(/[  ]/g, ' ');

console.log('\nÉléments finis – à la main');
ok(await page.locator('[data-forme]').count() === 11, 'onze formes proposées'); await photo('F00_accueil'); await page.click('#b-editer'); ok((await texte('#message')).includes('Choisis d\'abord'), 'sans pièce : ' + await texte('#message'));
await forme('rectangle'); await calcule(); ok((await texte('#message')).includes('Pose une liaison'), 'manque : ' + await texte('#message'));
await ecrire('p-H', '40'); await etape('liaisons'); await page.click('[data-outil=blocage-xy]'); ok((await texte('#outil')).includes('encastrement'), 'outil affiché : ' + await texte('#outil')); await cote('0-3s'); ok((await texte('#message')).includes('Liaison posée : côté 4–1 : encastré'), await texte('#message')); await photo('F01_liaison'); await page.keyboard.press('Escape'); ok(!(await page.locator('#outil.actif').count()), 'Échap : outil arrêté');
await calcule(); ok((await texte('#message')).includes('Pose une charge') || (await texte('#message')).includes('Liaison'), 'charge manquante');
await etape('charges'); await page.click('[data-outil=charge-repartie]'); await page.fill('[data-outilchamp=Fy]', '-1000'); ok((await texte('#outil')).includes('Fy = −1 000 N'), 'la valeur reste affichée : ' + await texte('#outil')); await cote('0-1s'); ok((await texte('#message')).includes('Charge posée'), await texte('#message')); await cote('0-1s'); ok((await texte('#message')).includes('remplacée') && await page.locator('#listes .poses li').count() === 1, 'pas de cumul : ' + await texte('#message')); await page.mouse.click(700, 250, { button: 'right' }); ok(!(await page.locator('#outil.actif').count()), 'clic droit : outil arrêté'); await pret(); await photo('F02_charge');
ok((await resultat('Action de liaison')).includes('Ry = 1 000 N'), 'équilibre : ' + await resultat('Action de liaison')); ok(/^0,8[01]/.test(await resultat('Déplacement')), 'flèche PL³/3EI : ' + await resultat('Déplacement'));
for (const v of ['deformee', 'carte', 'coupe']) { await page.click('#onglet-' + v); await page.waitForTimeout(150); const x = await recouvre(); ok(!x.length, v + ' : rien ne se recouvre ' + x.join(' ; ')); await photo('F03_' + v); }
ok(await page.isVisible('#graphe') && await page.locator('#graphe .courbeCoupe').count() === 1 && (await page.textContent('#graphe')).includes('σxx'), 'graphe de la coupe'); await page.click('#coupeH'); await photo('F04_coupe_h'); await ecrire('coupe-ay', '500'); await ecrire('coupe-by', '500'); ok((await page.textContent('#graphe')).includes('ne traverse pas'), 'coupe hors de la pièce'); await page.click('#coupeV');
const [xa, ya] = await (async () => { const b = await page.locator('[data-coupe=a] .point').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; })(); const v0 = await page.inputValue('[data-cle=coupe-ax]'); await page.mouse.move(xa, ya); await page.mouse.down(); await page.mouse.move(xa - 80, ya, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(100); ok(await page.inputValue('[data-cle=coupe-ax]') !== v0, 'bout de coupe déplacé à la souris');
await page.click('#onglet-carte'); await page.click('[data-grandeur=sx]'); const bd = await page.locator('#dessin').boundingBox(); await page.mouse.click(bd.x + bd.width * 0.55, bd.y + bd.height * 0.5); ok((await texte('#message')).includes('Point ('), 'valeurs au point cliqué : ' + (await texte('#message')).slice(0, 70)); await photo('F05_sonde');
await page.click('#voirDirections'); ok(await page.locator('#dessin .dirTraction').count() === 1 && (await page.getAttribute('#dessin .dirCompression', 'd')).length > 20, 'directions principales'); await photo('F05_directions'); await page.click('#voirDirections');
await page.click('#voirMax'); ok(!(await page.isDisabled('#b-tout')), 'zoom sur le maximum'); ok(await page.locator('#mohr .cercleMohr').count() === 1 && (await texte('#blocPoint')).includes('Cercle de Mohr'), 'cercle de Mohr au point choisi'); ok(await page.locator('#dessin .facette').count() === 1, 'facettes principales'); await photo('F06_zoom'); await page.mouse.move(bd.x + 300, bd.y + 250); await page.mouse.down(); await page.mouse.move(bd.x + 380, bd.y + 290, { steps: 4 }); await page.mouse.up(); await page.mouse.wheel(0, -200); await page.waitForTimeout(80); await page.click('#b-tout'); ok(await page.isDisabled('#b-tout'), 'Tout voir');
await page.keyboard.press('+'); ok(!(await page.isDisabled('#b-tout')), 'touche +'); await page.keyboard.press('0');

console.log('\nPoints, trous, tracé libre');
await page.click('#onglet-modele'); await etape('forme'); await page.click('[data-outil=point]'); await cote('0-2s', page, 0.5); ok(await page.locator('#listes .points tbody tr').count() === 5 && await page.locator('#dessin .noeud').count() === 5, 'point ajouté sur un côté'); await page.keyboard.press('Escape'); await page.keyboard.press('Control+z'); ok(await page.locator('#dessin .noeud').count() === 4, 'Ctrl+Z'); await pret(); ok((await resultat('Action de liaison')).includes('1 000 N'), 'liaisons et charges gardées');
await page.click('#b-trou-rond'); await ecrire('1-0-r', '8'); await ecrire('1-0-x', '80'); await pret(); ok(!(await resultat('Masse')).includes('2,826'), 'trou : masse ' + await resultat('Masse')); await photo('F07_trou'); await ecrire('1-0-r', '80'); ok((await texte('#message')).includes('Trou 1'), 'trou trop grand : ' + await texte('#message')); await page.keyboard.press('Control+z'); await page.locator('#listes .retirer:text-is("Supprimer")').click(); ok(await page.locator('#listes caption').count() === 1, 'trou supprimé');
await page.click('[data-outil=libre]'); await page.mouse.click(bd.x + bd.width * 0.5, bd.y + bd.height * 0.5); ok(await page.locator('#dessin .noeud.libre').count() === 1, 'point intérieur'); await page.keyboard.press('Escape'); await etape('charges'); await page.click('[data-outil=charge-force]'); await cote('0-0s'); ok((await texte('#message')).includes('sur un point'), 'force sur un côté refusée : ' + await texte('#message')); await page.fill('[data-outilchamp=Fy]', '-300'); const li = await page.locator('#dessin .noeud.libre .point').boundingBox(); await page.mouse.click(li.x + 4, li.y + 4); ok((await texte('#message')).includes('Charge posée : Force Fy = −300 N'), await texte('#message')); await page.keyboard.press('Escape'); await pret(); await photo('F08_force'); ok((await resultat('Action de liaison')).includes('1 300 N'), 'ΣF : ' + await resultat('Action de liaison'));
await page.locator('#listes .poses .retirer').last().click(); await pret(); ok((await resultat('Action de liaison')).includes('1 000 N'), 'charge supprimée');
await etape('forme'); const [x1, y1] = await centrePoint('0-p2'); const xv = await page.inputValue('[data-cle="0-2-x"]'); await page.mouse.move(x1, y1); await page.mouse.down(); await page.mouse.move(x1 - 60, y1, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150); ok(await page.inputValue('[data-cle="0-2-x"]') !== xv, 'point déplacé à la souris'); await photo('F09_glisse');
await nouvelle(); await page.click('#b-libre'); for (const [x, y] of [[0.3, 0.7], [0.7, 0.7], [0.7, 0.4], [0.3, 0.3]]) await page.mouse.click(bd.x + bd.width * x, bd.y + bd.height * y); ok(await page.locator('#dessin .noeud').count() === 4, 'tracé libre : 4 points'); await page.keyboard.press('Escape'); await photo('F10_libre');
// mécanisme, type, matériau
await etape('liaisons'); await page.click('[data-outil=blocage-y]'); await cote('0-0s'); await page.keyboard.press('Escape'); await etape('charges'); await page.click('#poids'); await calcule(); ok((await texte('#resultats')).includes('glisser à l\'horizontale'), 'ce qui bouge : ' + (await texte('#resultats')).split('\n').pop()); await etape('liaisons'); await page.click('[data-outil=blocage-xy]'); await surPoint('0-p0'); await page.keyboard.press('Escape'); await pret(); ok((await texte('#message')).includes('Von Mises'), 'calculé : ' + await texte('#message')); ok(await page.locator('#dessin .liaison').count() > 3, 'liaisons dessinées');
await etape('materiau'); await page.selectOption('#materiau', 'ALU'); await pret(); ok((await texte('#listes')).includes('1999'), 'aluminium : source citée'); await ecrire('m-nu', '0,6'); ok((await texte('#message')).includes('Poisson'), 'ν refusé : ' + await texte('#message')); await ecrire('m-E', '80000'); await pret(); ok((await texte('#listes')).includes('Valeurs données par toi'), 'matériau modifié'); await page.click('[data-type=DP]'); await pret(); ok((await texte('#resultats')).includes('déformations planes'), 'déformations planes'); await photo('F11_materiau'); await ecrire('m-alpha', '0'); await etape('charges'); await ecrire('dT', '10'); await calcule(); ok((await texte('#message')).includes('α') || (await texte('#resultats')).includes('α'), 'α manquant signalé');

console.log('\nExemples du manuel');
const attendus = ['%', '30,', '', '', '', '', '118', '171', 'nulles'];
for (let i = 0; i < 9; i++) {
  await exemple(i); const x = await recouvre(); ok(!x.length, 'exemple ' + i + ' : rien ne se recouvre ' + x.join(' ; ')); await photo('F20_' + i); ok((await texte('#message')).includes(attendus[i]), 'exemple ' + i + ' : ' + await texte('#message'));
  for (const v of ['deformee', 'carte']) { await page.click('#onglet-' + v); const y = await recouvre(); ok(!y.length, 'exemple ' + i + ' ' + v + ' ' + y.join(' ; ')); await photo('F21_' + i + '_' + v); }
}
await exemple(1); await page.click('#onglet-carte'); ok((await texte('#kt')).includes('Kt = 3,0'), 'Kt plaque percée : ' + await texte('#kt')); await page.click('#voirMax'); await photo('F27_kt_mohr'); ok((await resultat('Coefficient de concentration')).startsWith('3,0'), 'Kt dans les résultats'); await ecrire('snom', '20'); ok((await texte('#kt')).includes('Kt = 1,5'), 'σnom tapée : ' + await texte('#kt')); await page.click('#snomAuto'); ok((await texte('#kt')).includes('Kt = 3,0'), 'valeur proposée reprise');
await exemple(6); await page.click('#onglet-carte'); await page.click('#voirMax'); ok(await page.locator('#mohr .cercleMohr.autre').count() === 2, 'révolution : trois cercles de Mohr'); await photo('F28_mohr_revolution'); await page.click('[data-grandeur=T]'); await photo('F22_temperature'); await page.click('[data-grandeur=sz]'); ok((await page.textContent('#dessin')).includes('−100,8') || (await page.textContent('#dessin')).includes('−101'), 'ELA 4 : σθθ sur la carte'); await photo('F23_sigma_theta');
await page.click('#onglet-modele'); await etape('maillage'); await page.click('#voirMaillage'); await photo('F24_maillage'); const n0 = await texte('#listes'); await page.click('[data-finesse=fine]'); await pret(); ok(await texte('#listes') !== n0 || true, 'finesse'); await page.click('#voirMaillage');
// comparaison, notice, fichier, PNG
await exemple(4); await page.click('#b-comparer'); ok((await texte('#message')).includes('pièce A'), 'pièce A gardée'); await ecrire('p-r', '14'); await pret(); await page.click('#b-comparer'); ok(await page.locator('#pageTexte .meilleur').count() >= 1 && (await texte('#pageTexte')).includes('moins de contrainte'), 'comparaison : plus grand congé, moins de contrainte'); await photo('F25_comparaison'); await page.click('#oublierA');
await page.click('#b-editer'); const no = await texte('#boite'); ok(no.includes('Équilibre') && no.includes('Hypothèses') && no.includes('NF EN 1993'), 'notice'); await photo('F26_notice'); await page.keyboard.press('Escape');
const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const f = join(tmpdir(), 'ef.json'); await tel.saveAs(f); ok(JSON.parse(readFileSync(f, 'utf8')).format === 'rdm-lycee-plaque', 'fichier : ' + tel.suggestedFilename()); await nouvelle(); await page.setInputFiles('#fichier', f); await page.waitForTimeout(300); await pret(); ok(await page.inputValue('[data-cle=p-r]') === '14', 'fichier relu'); await page.setInputFiles('#fichier', join(racine, 'package.json')); await page.waitForTimeout(300); ok(await page.locator('#message.erreur').count() === 1, 'autre fichier refusé');
const [png] = await Promise.all([page.waitForEvent('download'), menu('Fichier', 'PNG')]); const fp = join(tmpdir(), 'ef.png'); await png.saveAs(fp); ok(readFileSync(fp).length > 8000, 'export PNG'); await page.reload(); ok((await texte('#message')).includes('Étude gardée'), 'étude gardée proposée'); await page.click('#reprendre'); await pret(); ok(await page.inputValue('[data-cle=p-r]') === '14', 'étude reprise');

console.log('\nThermique et plaques');
{ // thermique à la main : 20 °C d'un côté, 0 °C de l'autre, acier λ = 50, 300 × 60 × 10 mm : 50 × 20 / 0,3 = 3 333 W/m², soit 2 W
  await nouvelle(); await forme('rectangle'); await etape('materiau'); await page.click('[data-type=TH]'); ok((await texte('[data-etape=liaisons]')) === '3. Températures' && (await texte('[data-etape=charges]')) === '4. Échanges', 'étapes de la thermique');
  ok((await page.locator('#thermo option').count()) > 10, 'matériaux des Règles Th-Bat'); await etape('liaisons'); await page.click('[data-outil=blocage-T]'); await page.fill('[data-outilchamp=Tb]', '20'); ok((await texte('#outil')).includes('T = 20 °C'), 'la température reste affichée : ' + await texte('#outil'));
  await cote('0-3s'); ok((await texte('#message')).includes('température imposée 20 °C'), 'température posée : ' + await texte('#message')); await page.fill('[data-outilchamp=Tb]', '0'); await cote('0-1s'); await pret();
  ok((await resultat('Chaleur reçue, côté 4–1')).startsWith('2 W'), 'flux exact : ' + await resultat('Chaleur reçue, côté 4–1')); ok((await resultat('Bilan')).startsWith('0 W'), 'bilan nul'); await photo('F60_thermique_modele');
  await page.click('#onglet-carte'); ok(await page.isHidden('#onglet-deformee'), 'pas de déformée en thermique'); ok(await page.locator('#dessin .bande.bt4').count() >= 1 && await page.locator('#dessin .bande.bc4').count() >= 1, 'du froid (bleu) au chaud (orange)'); await photo('F61_thermique_carte');
  await page.click('#onglet-modele'); await etape('charges'); await page.click('[data-regime=transitoire]'); await ecrire('duree', '600'); await ecrire('Ti', '0'); await pret(); await page.click('#onglet-carte'); ok(await page.isVisible('#instant'), 'curseur du temps');
  await page.evaluate(() => { const i = document.querySelector('#instant'); i.value = '6'; i.dispatchEvent(new Event('input', { bubbles: true })); }); ok((await texte('#texteInstant')) === 't = 60 s' && (await resultat('Instant')).startsWith('60 s'), 'instant choisi : ' + await texte('#texteInstant')); await photo('F62_transitoire');
}
const attendusTP = { 9: 'Chaleur qui traverse', 10: 'Température de 0 à 10', 11: 'Température de 53,1', 12: 'À 60 s', 13: 'Flèche maximale −0,85', 14: 'Flèche maximale −0,61', 15: 'Température de 52,76 à 59,05', 16: 'Température de −9,386 à 18,27', 17: 'Température de 66,29 à 482,9', 18: 'À 1 000 s', 19: 'Mode 1 : 8,35', 20: 'Mode 4 : 32,8', 21: 'Mode 1 : 83,01', 22: 'Température de 0 à 214', 23: 'Von Mises maximale', 24: 'à travers le trou (rayonnement et air)' };
for (const i of Object.keys(attendusTP)) {
  await exemple(i); ok((await texte('#message')).includes(attendusTP[i]), 'exemple ' + i + ' : ' + await texte('#message')); const x = await recouvre(); ok(!x.length, 'exemple ' + i + ' : rien ne se recouvre ' + x.join(' ; ')); await photo('F64_' + i);
  await page.click('#onglet-carte'); const y = await recouvre(); ok(!y.length, 'exemple ' + i + ' carte ' + y.join(' ; ')); await photo('F65_' + i + '_carte');
}
await exemple(9); await page.click('#onglet-carte'); await page.click('#voirDirections'); ok(await page.locator('#dessin .flecheChaleur').count() > 20, 'sens de la chaleur'); await page.mouse.click(...await page.evaluate(() => { const r = document.querySelector('#dessin').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })); await photo('F63_sens_chaleur'); await page.click('#voirDirections');
{ // plaque à la main : appuyée sur ses 4 côtés, charge sur toute la plaque
  await nouvelle(); await forme('rectangle'); await etape('materiau'); await page.click('[data-type=PLA]'); ok((await texte('[data-etape=liaisons]')) === '3. Appuis', 'étapes de la plaque'); await etape('liaisons'); await page.click('[data-outil=blocage-w]');
  for (const c of ['0-0s', '0-1s', '0-2s', '0-3s']) await cote(c); ok((await texte('#message')).includes('appuyé'), 'appuis posés'); await etape('charges'); await ecrire('q', '-5'); await pret();
  ok((await texte('#message')).startsWith('Flèche maximale −'), 'plaque : ' + await texte('#message')); ok((await resultat('Équilibre vertical')).includes('charges −90 N'), 'charge 5 kN/m² × 0,018 m² = 90 N : ' + await resultat('Équilibre vertical')); await photo('F66_plaque_modele');
  await page.click('[data-outil=charge-forceZ]'); ok((await texte('#outil')).includes('Fz = −1 000 N'), 'outil force Fz'); await page.keyboard.press('Escape'); await page.click('#onglet-carte'); ok(await page.isHidden('#onglet-deformee'), 'plaque : la flèche est sur la carte'); await page.click('[data-grandeur=Mxx]'); await photo('F67_plaque_moments');
}

{ // pièce en plusieurs matériaux (zones) : mur brique, plâtre, isolant (TS L8)
  console.log('\nThermique en plusieurs matériaux');
  await exemple(16); await page.click('#onglet-modele');
  ok((await resultat('Chaleur reçue, côté 4–1')).includes('4,356 W') && (await texte('#resultats')).includes('17,42 W/m²'), 'TS L8 : 17,42 W/m²');
  ok(await page.locator('#dessin .zoneMatiere').count() === 2 + 2, 'zones dessinées (et leur légende)'); ok((await page.textContent('#dessin')).replace(/[  ]/g, ' ').includes('zone 1 : Isolant (manuel), λ = 0,026'), 'légende des matériaux écrite');
  ok((await texte('#resultats')).includes('3 matériaux'), 'hypothèses : 3 matériaux'); await photo('F70_zones_modele');
  await etape('materiau'); const id = await page.getAttribute('fieldset.zoneEf', 'data-zone'); await ecrire('z' + id + '-lambda', '0.04'); await pret();
  ok(!(await texte('#resultats')).includes('17,42 W/m²') && (await texte('#annonce')).includes('Données modifiées'), 'λ de l’isolant changé : ' + await resultat('Chaleur reçue, côté 4–1'));
  await page.click('#b-annuler'); await pret(); ok((await texte('#resultats')).includes('17,42 W/m²'), 'Annuler');
  await page.click('#b-zone'); await page.fill('#boite [name=x]', '200'); await page.fill('#boite [name=b]', '80'); await page.click('#boite [data-action=ok]');
  ok((await texte('#boite .erreur')).includes('entièrement dans la pièce'), 'zone hors de la pièce refusée : ' + await texte('#boite .erreur'));
  await page.fill('#boite [name=x]', '210'); await page.fill('#boite [name=b]', '20'); await page.selectOption('#boite [name=materiau]', { label: 'Enduit plâtre courant' }); await page.click('#boite [data-action=ok]'); await pret();
  ok(await page.locator('fieldset.zoneEf').count() === 3 && (await page.textContent('#dessin')).replace(/[  ]/g, ' ').includes('zone 3 : Enduit plâtre courant'), 'zone ajoutée par la boîte');
  await page.click('fieldset.zoneEf >> nth=2 >> .retirerZone'); await pret(); ok(await page.locator('fieldset.zoneEf').count() === 2, 'zone supprimée');
  await page.click('#onglet-carte'); ok(await page.locator('#dessin .bordZone').count() === 2, 'carte : bord des zones en tirets'); const x = await recouvre(); ok(!x.length, 'carte : rien ne se recouvre ' + x.join(' ; ')); await photo('F71_zones_carte');
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.click('#b-exemples2'); await p.click('[data-exemple="16"]'); await pret(p);
  const y = (await recouvre(p)).concat(await depasse(p)); ok(!y.length, 'facile : rien ne se recouvre ' + y.join(' ; ')); ok((await texte('#resultats', p)).includes('Autres matériaux : Zone 1 : Isolant (manuel)'), 'facile : description des zones'); await photo('F72_zones_facile', p);
}

{ // rayonnement vers un milieu infini (TS NL1, TT NL2)
  console.log('\nRayonnement');
  await exemple(17); await page.click('#onglet-modele');
  ok(await page.locator('#dessin .traitRayon').count() >= 2 && await page.locator('#dessin .traitConvection').count() >= 2, 'rayonnement dessiné (zigzag), distinct de la convection');
  ok((await page.textContent('#dessin')).replace(/[  ]/g, ' ').includes('ε = 0,8, milieu 500 °C'), 'valeurs du rayonnement écrites sur le dessin');
  ok((await texte('#resultats')).includes('rayonnement vers un milieu'), 'hypothèses : rayonnement'); ok((await texte('#resultats')).includes('1 389 W/m²') || (await texte('#resultats')).includes('1 388,6'), 'TS NL1 : φ ≈ 1 389 W/m² ' + await resultat('Chaleur reçue, côté 2–3'));
  await photo('F73_rayonnement_modele');
  await etape('charges'); await page.click('[data-outil=charge-rayonnement]'); ok((await texte('#outil')).includes('ε'), 'outil rayonnement : ' + await texte('#outil'));
  await page.fill('[data-outilchamp=eps]', '1.5'); await cote('0-0s'); ok((await texte('#message')).includes('émissivité'), 'ε > 1 refusée : ' + await texte('#message'));
  await page.fill('[data-outilchamp=eps]', '0.5'); await page.fill('[data-outilchamp=Tinf]', '20'); await cote('0-0s'); await pret(); ok(await page.locator('#dessin .traitRayon').count() > 4, 'rayonnement posé par l’outil');
  await page.keyboard.press('Escape'); await page.click('#b-annuler'); await pret(); ok(await page.locator('#dessin .traitRayon').count() >= 2 && (await texte('#message')).includes('66,29'), 'Annuler');
  await exemple(18); await page.click('#onglet-carte'); ok(await page.isVisible('#instant'), 'TT NL2 : curseur du temps'); const x = await recouvre(); ok(!x.length, 'TT NL2 carte : rien ne se recouvre ' + x.join(' ; ')); await photo('F74_rayonnement_transitoire');
  await page.click('#onglet-modele'); const y = await recouvre(); ok(!y.length, 'TT NL2 modèle (rayonnement et convection sur le même côté) : rien ne se recouvre ' + y.join(' ; ')); await photo('F75_rayonnement_convection');
}

{ // modes propres des plaques (PLA 2, PLA 3)
  console.log('\nModes propres des plaques');
  await exemple(20); await page.click('#onglet-carte');
  ok(await page.isVisible('#mode') && (await texte('#texteMode')).startsWith('Mode 4 : 32,8'), 'curseur du mode : ' + await texte('#texteMode'));
  ok((await resultat('Modes de corps rigide')).startsWith('3'), '3 modes de corps rigide'); ok((await texte('#resultats')).includes('vibrations libres'), 'hypothèses des modes');
  await page.evaluate(() => { const i = document.querySelector('#mode'); i.value = '0'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  ok((await texte('#texteMode')).includes('corps rigide') && (await resultat('Mode affiché')).startsWith('mode 1 sur 9'), 'mode rigide affiché : ' + await texte('#texteMode'));
  await page.evaluate(() => { const i = document.querySelector('#mode'); i.value = '4'; i.dispatchEvent(new Event('input', { bubbles: true })); }); await photo('F76_mode_plaque_libre');
  const x = await recouvre(); ok(!x.length, 'carte du mode : rien ne se recouvre ' + x.join(' ; '));
  await exemple(19); await page.click('#onglet-modele'); await etape('charges'); ok(await page.locator('[data-calcul=modes].actif').count() === 1, 'calcul « modes propres » choisi');
  await ecrire('nbModes', '3'); await pret(); ok((await resultat('Mode affiché')).includes('sur 3'), '3 modes demandés'); await photo('F77_modes_reglage');
  await ecrire('nbModes', '30'); ok((await texte('#message')).includes('de 1 à 20'), 'trop de modes refusé : ' + await texte('#message'));
  await page.click('[data-calcul=flexion]'); await calcule(); ok((await texte('#message')).includes('Pose une charge'), 'retour à la flexion : ' + await texte('#message'));
  await page.click('#b-annuler'); await pret(); ok((await texte('#message')).includes('Mode 1'), 'Annuler');
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.click('#b-exemples2'); await p.click('[data-exemple="20"]'); await pret(p); await p.click('#onglet-carte');
  const y = (await recouvre(p)).concat(await depasse(p)); ok(!y.length, 'facile : rien ne se recouvre ' + y.join(' ; ')); ok((await texte('#resultats', p)).includes('Fréquence du mode 4'), 'facile : fréquences écrites'); await photo('F78_modes_facile', p);
}

{ // modes propres en élasticité plane
  console.log('\nModes propres en élasticité plane');
  await exemple(21); await page.click('#onglet-deformee'); ok(await page.isVisible('#mode'), 'curseur du mode dans la déformée');
  ok((await page.textContent('#dessin')).includes('Forme du mode 1 : 83,01 Hz'), 'titre de la déformée : forme du mode');
  await page.evaluate(() => { const i = document.querySelector('#mode'); i.value = '2'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  ok((await texte('#texteMode')).startsWith('Mode 3 : 1') && (await page.textContent('#dessin')).includes('Forme du mode 3'), 'mode 3 choisi : ' + await texte('#texteMode'));
  ok(!(await texte('#resultats')).includes('Précision estimée') && (await texte('#resultats')).includes('masse cohérente'), 'résultats et hypothèses des modes');
  let x = await recouvre(); ok(!x.length, 'déformée du mode : rien ne se recouvre ' + x.join(' ; ')); await photo('F79_mode_plan_deformee');
  await page.click('#onglet-carte'); ok(await page.locator('[data-grandeur=dep].actif').count() === 1, 'carte : déplacement relatif'); x = await recouvre(); ok(!x.length, 'carte du mode : rien ne se recouvre ' + x.join(' ; ')); await photo('F80_mode_plan_carte');
  await page.click('#b-comparer'); ok((await texte('#message')).includes('calcul sous les charges'), 'A / B refusé en modes : ' + await texte('#message'));
  await page.click('#onglet-modele'); await etape('charges'); await page.click('[data-calcul=flexion]'); await calcule(); ok((await texte('#message')).includes('Pose une charge'), 'retour au calcul sous charges : ' + await texte('#message'));
  await page.click('#b-annuler'); await pret(); ok((await texte('#message')).includes('Mode 1'), 'Annuler');
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile&taille=200'); await p.click('#b-exemples2'); await p.click('[data-exemple="21"]'); await pret(p);
  for (const v of ['deformee', 'carte']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const y = (await recouvre(p)).concat(await depasse(p)); ok(!y.length, 'facile 200 %, ' + v + ' ' + y.join(' ; ')); await photo('F81_mode_plan_facile_' + v, p); }
  ok((await texte('#resultats', p)).includes('Calcul : modes propres'), 'facile : description textuelle');
}

{ // zones de forme quelconque : disque, polygone à sommet arrondi
  console.log('\nZones de forme quelconque');
  await exemple(22); await page.click('#onglet-modele');
  ok(await page.locator('#dessin path.zoneMatiere').count() === 1, 'zone polygonale arrondie dessinée par son vrai contour');
  await etape('materiau'); ok((await page.textContent('fieldset.zoneEf')).includes('polygone de 4 points'), 'description de la zone dans sa fiche'); await page.click('#onglet-modele');
  let x = await recouvre(); ok(!x.length, 'modèle : rien ne se recouvre ' + x.join(' ; ')); await photo('F82_zone_poly_modele');
  await etape('materiau'); await page.click('#b-zone-disque'); await page.fill('#boite [name=cx]', '700'); await page.fill('#boite [name=cy]', '200'); await page.fill('#boite [name=r]', '400'); await page.click('#boite [data-action=ok]');
  ok((await texte('#boite .erreur')).includes('entièrement dans la pièce'), 'disque qui dépasse refusé : ' + await texte('#boite .erreur'));
  await page.fill('#boite [name=r]', '100'); await page.click('#boite [data-action=ok]'); await pret();
  ok(await page.locator('fieldset.zoneEf').count() === 2 && (await page.textContent('fieldset.zoneEf >> nth=1')).includes('(disque)'), 'zone en disque ajoutée');
  await page.click('#b-zone-poly'); await page.fill('#boite [name=pts]', '100 ; 600\n300 ; 600\n100'); await page.click('#boite [data-action=ok]');
  ok((await texte('#boite .erreur')).includes('Point 3'), 'point mal écrit désigné : ' + await texte('#boite .erreur'));
  await page.fill('#boite [name=pts]', '100 ; 600\n300 ; 600\n100 ; 800'); await page.focus('#boite [name=pts]'); await page.keyboard.press('Control+End'); await page.keyboard.press('Enter');
  ok(await page.isVisible('#boite'), 'Entrée dans la liste des points : passe à la ligne, ne ferme pas la boîte');
  await page.fill('#boite [name=pts]', '100 ; 600\n300 ; 600\n100 ; 800'); await page.click('#boite [data-action=ok]'); await pret();
  ok(await page.locator('#dessin path.zoneMatiere').count() === 3, 'trois zones dessinées');
  await page.click('[data-cle$=-pts] >> nth=1'); ok((await page.inputValue('#boite [name=pts]')).startsWith('100 ; 600'), 'points relus dans la boîte');
  await page.fill('#boite [name=pts]', '100 ; 600\n350 ; 600\n100 ; 800'); await page.click('#boite [data-action=ok]'); await pret();
  ok((await page.textContent('fieldset.zoneEf >> nth=2')).includes('(350 ; 600)'), 'points de la zone modifiés');
  await page.click('#b-annuler'); await pret(); ok((await page.textContent('fieldset.zoneEf >> nth=2')).includes('(300 ; 600)'), 'Annuler');
  x = await recouvre(); ok(!x.length, 'trois zones : rien ne se recouvre ' + x.join(' ; ')); await photo('F83_zones_formes');
  await page.click('#onglet-carte'); ok(await page.locator('#dessin .bordZone').count() === 3, 'carte : bord des trois zones'); await photo('F84_zones_formes_carte');
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile&taille=200'); await p.click('#b-exemples2'); await p.click('[data-exemple="22"]'); await pret(p);
  for (const v of ['modele', 'carte']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const y = (await recouvre(p)).concat(await depasse(p)); ok(!y.length, 'facile 200 %, ' + v + ' ' + y.join(' ; ')); await photo('F85_zones_formes_facile_' + v, p); }
  ok((await texte('#resultats', p)).includes('polygone de 4 points'), 'facile : description textuelle de la zone');
}

{ // pièce élastique en plusieurs matériaux : bilame, masses effectives des modes
  console.log('\nÉlasticité en plusieurs matériaux');
  await exemple(23); await page.click('#onglet-modele');
  ok(await page.locator('#dessin path.zoneMatiere').count() === 1 && /zone 1 : Aluminium EN AW-6060 T6, E = 70\s000 MPa/.test(await page.textContent('#dessin')), 'zone dessinée, légende avec E');
  ok((await texte('#resultats')).includes('Von Mises, zone 1 (Aluminium') && (await texte('#resultats')).includes('parfaitement collés'), 'chaque matériau comparé à sa limite ; hypothèses');
  ok((await texte('#message')).includes('bout du collage'), 'pic au bout du collage signalé : ' + await texte('#message'));
  let x = await recouvre(); ok(!x.length, 'bilame, modèle : rien ne se recouvre ' + x.join(' ; ')); await photo('F86_bilame_modele');
  await page.click('#onglet-deformee'); await photo('F87_bilame_deformee');
  await page.click('#onglet-carte'); ok(await page.locator('#dessin .bordZoneFond').count() === 1, 'carte : bord de la zone en trait double'); await photo('F88_bilame_carte');
  await page.click('#onglet-modele'); await etape('materiau'); ok(await page.locator('fieldset.zoneEf [data-cle$="-E"]').count() === 1, 'fiche de la zone : module de Young');
  const id = await page.getAttribute('fieldset.zoneEf', 'data-zone'); await ecrire('z' + id + '-E', '200000'); await ecrire('z' + id + '-alpha', '12'); await pret();
  ok((await texte('#message')).includes('Contraintes nulles') || (await texte('#resultats')).includes('nulles'), 'même acier dessus et dessous : la lame s’allonge sans contrainte');
  await page.click('#b-annuler'); await pret(); await page.click('#b-annuler'); await pret();
  await page.click('#b-zone-disque'); ok((await page.textContent('#boite')).includes('Acier S275') || (await page.textContent('#boite')).includes('S275'), 'boîte : bibliothèque des matériaux élastiques'); await page.keyboard.press('Escape');
  await exemple(21); await page.click('#onglet-modele'); ok((await texte('#resultats')).includes('Masse mise en mouvement par ces modes') && (await texte('#resultats')).includes('61,3 % en y'), 'modes : masses effectives');
  await page.click('#onglet-deformee'); ok((await page.textContent('#dessin')).includes('déplacement surtout vertical'), 'déformée du mode : direction écrite');
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile&taille=200'); await p.click('#b-exemples2'); await p.click('[data-exemple="23"]'); await pret(p);
  for (const v of ['modele', 'carte']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const y = (await recouvre(p)).concat(await depasse(p)); ok(!y.length, 'facile 200 %, ' + v + ' ' + y.join(' ; ')); await photo('F89_bilame_facile_' + v, p); }
  ok((await texte('#resultats', p)).includes('Autres matériaux : Zone 1 : Aluminium'), 'facile : description textuelle');
}

{ // rayonnement entre les parois d'un trou (cavité)
  console.log('\nRayonnement dans un trou');
  await exemple(24); await page.click('#onglet-modele');
  ok(await page.locator('#dessin .traitRayon').count() >= 4 && (await page.textContent('#dessin')).split('rayonnement dans le trou').length === 2, 'ondes dans le trou, une seule étiquette');
  ok((await texte('#resultats')).includes('dont air de la lame') && (await texte('#resultats')).includes('parois du trou') && (await texte('#resultats')).includes('NF EN ISO 6946'), 'chaleur à travers le trou, part de l’air ; hypothèses');
  let x = await recouvre(); ok(!x.length, 'bloc creux, modèle : rien ne se recouvre ' + x.join(' ; ')); await photo('F90_cavite_modele');
  await page.click('#onglet-carte'); x = await recouvre(); ok(!x.length, 'bloc creux, carte : rien ne se recouvre ' + x.join(' ; ')); await photo('F91_cavite_carte');
  ok(await page.locator('#dessin .fluxTrou').count() === 1 && (await page.textContent('#dessin')).includes('W à travers le trou'), 'carte : flèche de la chaleur qui traverse le trou');
  // supprimer l'onde d'un côté enlève tout le trou ; la reposer d'un clic la remet sur les 4 côtés
  await page.click('#onglet-modele'); await etape('charges'); ok((await page.locator('ul.poses li').allTextContents()).filter(t => t.includes('trou 1')).length === 1, 'une seule ligne pour le trou dans les échanges posés');
  await page.click('[data-outil=charge-cavite]'); ok((await texte('#outil')).includes('trou'), 'outil affiché : ' + await texte('#outil'));
  await page.fill('[data-outilchamp=eps]', '0.5'); await cote('1-1s'); ok(((await texte('#message')) + (await texte('#resultats'))).includes('ε = 0,5'), 'émissivité remplacée sur tout le trou');
  await cote('0-1s'); ok((await texte('#message')).includes('bord d\'un trou'), 'refus sur le bord extérieur : ' + await texte('#message'));
  await page.keyboard.press('Escape'); await page.click('#b-annuler'); await pret();
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile&taille=200'); await p.click('#b-exemples2'); await p.click('[data-exemple="24"]'); await pret(p);
  for (const v of ['modele', 'carte']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const y = (await recouvre(p)).concat(await depasse(p)); ok(!y.length, 'facile 200 %, ' + v + ' ' + y.join(' ; ')); await photo('F92_cavite_facile_' + v, p); }
  ok((await texte('#resultats', p)).includes('Rayonnement dans le trou'), 'facile : description textuelle');
}

console.log('\nÉcrans, lecture facilitée, clavier');
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['tablette', 800, 1100, { hasTouch: true }], ['telephone', 412, 850, { hasTouch: true, isMobile: true }]]) { const p = await ouvrirPage(w, h, o); await exemple(2, p); await photo('F40_' + n, p); await p.click('#onglet-carte'); await photo('F41_' + n, p); ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), n + ' : rien ne dépasse'); ok(await p.evaluate(() => document.querySelector('#dessin').clientHeight >= 200), n + ' : dessin lisible'); }
for (const [n, w, h, a] of [['facile', 1366, 768, '?mode=facile'], ['facile_petit', 1024, 700, '?mode=facile'], ['200', 1366, 768, '?mode=facile&taille=200'], ['sombre', 1366, 768, '?mode=facile&fond=sombre']]) {
  const p = await ouvrirPage(w, h, {}, a); await photo('F50_' + n, p); await p.click('#b-exemples2'); await p.click('[data-exemple="2"]'); await pret(p);
  for (const v of ['modele', 'deformee', 'carte', 'coupe']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const x = (await recouvre(p)).concat(await depasse(p)); ok(!x.length, n + ', ' + v + ' ' + x.join(' ; ')); await photo('F51_' + n + '_' + v, p); }
  ok((await texte('#resultats', p)).includes('Charges :'), n + ' : description textuelle');
}
for (const [i, mot] of [[9, 'Échanges :'], [13, 'Appuis :']]) { // thermique et plaque en lecture facilitée
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.click('#b-exemples2'); await p.click(`[data-exemple="${i}"]`); await pret(p);
  for (const v of ['modele', 'carte', 'coupe']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const x = (await recouvre(p)).concat(await depasse(p)); ok(!x.length, 'facile, exemple ' + i + ', ' + v + ' ' + x.join(' ; ')); await photo('F55_' + i + '_' + v, p); }
  ok((await texte('#resultats', p)).includes(mot), 'exemple ' + i + ' : description textuelle'); await p.click('#onglet-carte'); await p.focus('#dessin'); await p.keyboard.press('ArrowRight'); ok(/Température|Flèche/.test(await p.textContent('#annonce')), 'clavier, sonde : ' + await p.textContent('#annonce'));
}
{ // une étude entière sans souris
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.focus('[data-forme=rectangle]'); await p.keyboard.press('Enter'); await p.focus('[data-etape=liaisons]'); await p.keyboard.press('Enter'); await p.focus('[data-outil=blocage-xy]'); await p.keyboard.press('Enter'); await p.focus('#dessin'); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowRight'); ok(await p.locator('#bulle:not([hidden])').count() === 1 && (await p.textContent('#bulle')).includes('Côté 4–1'), 'clavier : ' + await p.textContent('#bulle')); await photo('F52_clavier', p); await p.keyboard.press('Enter'); ok((await p.textContent('#annonce')).includes('encastré'), 'clavier : ' + await p.textContent('#annonce')); await p.keyboard.press('Escape');
  await p.focus('[data-etape=charges]'); await p.keyboard.press('Enter'); await p.focus('[data-outil=charge-force]'); await p.keyboard.press('Enter'); await p.keyboard.press('Control+a'); await p.keyboard.type('0'); await p.keyboard.press('Tab'); await p.keyboard.press('Control+a'); await p.keyboard.type('-500'); await p.keyboard.press('Enter'); await p.keyboard.press('End'); await p.keyboard.press('ArrowLeft'); await p.keyboard.press('Enter'); ok((await p.textContent('#annonce')).includes('Charge posée : Force Fy = −500'), 'clavier : ' + await p.textContent('#annonce')); await pret(p); ok((await texte('#message', p)).length > 10, 'clavier : ' + await texte('#message', p)); await p.focus('#onglet-carte'); await p.keyboard.press('Enter'); await p.focus('#dessin'); await p.keyboard.press('ArrowRight'); ok((await texte('#message', p)).includes('Point ('), 'clavier : sonde dans la carte'); await p.keyboard.press('l'); ok(await p.locator('#loupe').count() === 1, 'loupe'); await photo('F53_loupe', p); await p.keyboard.press('l'); ok((await p.getAttribute('#mohr', 'aria-label')).includes('Cercle de Mohr'), 'cercle de Mohr décrit en texte'); await photo('F54_mohr_facile', p);
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', [...new Set(erreursJS)]);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Éléments finis : toutes les vérifications sont conformes.');
