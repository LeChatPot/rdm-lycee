// =====================================================================
// Recette de l'écran d'accueil « Que veux-tu faire ? » et de la visite
// guidée, sur les 7 pages (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/A*.png.
// =====================================================================
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..'), cap = join(racine, 'docs', 'captures');
mkdirSync(cap, { recursive: true });
const echecs = [], erreursJS = [];
function ok(c, m) { console.log((c ? 'OK  ' : 'KO  ') + m); if (!c) echecs.push(m); }
const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const PAGES = [['flexion', 'index'], ['ossature', 'ossatures'], ['ossature3d', 'ossatures_3d'], ['section', 'sections'], ['ef', 'elements_finis'], ['thermique', 'thermique'], ['pont', 'pont_thermique']];
const adresse = (f, q = '') => pathToFileURL(join(racine, 'dist', f + '.html')).href + q;
/** Contexte ; humain = comme un vrai navigateur (l'accueil s'ouvre tout seul). */
const contexte = async (w, h, humain) => {
  const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR' });
  if (humain) await c.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  return c;
};
const ouvrir = async (c, f, q) => { const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(f + ' : ' + e)); p.on('dialog', d => d.accept()); await p.goto(adresse(f, q)); await p.waitForTimeout(300); return p; };
const photo = (n, p) => p.screenshot({ path: join(cap, n + '.png') });
const accueilOuvert = p => p.evaluate(() => { const b = document.querySelector('#boite'); return b.open && b.dataset.boite === 'accueil'; });
/** La bulle est entière à l'écran. */
const bulleDansEcran = p => p.evaluate(() => { const r = document.querySelector('.bulleVisite').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; });
/** Parcourt toute la visite ; rend [nombre d'étapes, étapes sans cible trouvée, bulles hors écran]. */
async function parcourir(p, nom) {
  const total = +(await p.innerText('.rangVisite')).match(/sur (\d+)/)[1], perdues = [], dehors = [];
  for (let i = 1; i <= total; i++) {
    ok(+(await p.innerText('.pastilleVisite')) === i, `${nom} : étape ${i} affichée`);
    if ((await p.innerText('.noteVisite')).startsWith('Cette partie n\'est pas')) perdues.push(i);
    if (!(await bulleDansEcran(p))) dehors.push(i);
    if (nom === 'flexion' && i === 3) await photo('A10_visite_flexion_etape3', p);
    if (i < total) await p.keyboard.press('ArrowRight');
  }
  return [total, perdues, dehors];
}

console.log('\nAccueil et visite guidée');
// 1. Chaque page : l'accueil (?accueil=oui) et la visite complète (?accueil=visite)
let c = await contexte(1366, 768);
for (const [cle, f] of PAGES) {
  let p = await ouvrir(c, f, '?accueil=oui');
  ok(await accueilOuvert(p), `${cle} : ?accueil=oui ouvre « Que veux-tu faire ? »`);
  ok(await p.locator('.carteModule').count() === 7, `${cle} : 7 cartes`);
  ok((await p.innerText('.carteModule.ici h3')).includes('(page ouverte)'), `${cle} : la carte de la page ouverte le dit en toutes lettres`);
  ok(await p.evaluate(k => document.activeElement.dataset.accueil === k + ':nouvelle', cle), `${cle} : le focus est sur « Nouvelle étude » de la page`);
  if (cle === 'flexion') await photo('A00_accueil', p);
  await p.keyboard.press('Escape'); ok(!(await accueilOuvert(p)), `${cle} : Échap ferme l'accueil`);
  await p.close();
  p = await ouvrir(c, f, '?accueil=visite');
  ok(await p.locator('#visite .bulleVisite').count() === 1, `${cle} : ?accueil=visite lance la visite`);
  const [total, perdues, dehors] = await parcourir(p, cle);
  ok(total >= 6, `${cle} : ${total} étapes`);
  ok(!perdues.length, `${cle} : chaque étape trouve sa zone (sinon : ${perdues.join(', ')})`);
  ok(!dehors.length, `${cle} : la bulle reste à l'écran (sinon : ${dehors.join(', ')})`);
  ok((await p.innerText('[data-visite=suivant]')) === 'Terminer', `${cle} : la dernière étape propose « Terminer »`);
  await p.keyboard.press('ArrowLeft'); ok(+(await p.innerText('.pastilleVisite')) === total - 1, `${cle} : flèche gauche = étape précédente`);
  await p.keyboard.press('Escape'); ok(await p.locator('#visite').count() === 0, `${cle} : Échap quitte la visite`);
  await p.close();
}
// 2. Actions de l'accueil : sur la page, et vers une autre page
let p = await ouvrir(c, 'index', '?accueil=oui');
await p.click('[data-accueil="flexion:exemples"]'); ok(await p.evaluate(() => document.querySelector('#boite').open && !!document.querySelector('#boite [data-exemple]')), 'Flexion : « Exemples » ouvre la liste des exemples');
await p.keyboard.press('Escape');
await p.click('[data-menu="Modules"]'); ok((await p.innerText('#menu')).includes('Que veux-tu faire ? (accueil)') && (await p.innerText('#menu')).includes('Visite guidée de cette page'), 'menu Modules : accueil et visite guidée');
await p.click('#menu button:has-text("Visite guidée de cette page")'); ok(await p.locator('#visite').count() === 1, 'menu Modules : la visite se lance');
await p.keyboard.press('Escape');
await p.click('[data-menu="Modules"]'); await p.click('#menu button:has-text("Que veux-tu faire")'); ok(await accueilOuvert(p), 'menu Modules : l\'accueil se rouvre');
await p.click('[data-accueil="ossature:visite"]'); await p.waitForURL(/ossatures\.html/); await p.waitForTimeout(300);
ok((await p.innerText('#titreVisite')).includes('Ossatures 2D'), 'carte Ossatures 2D, Visite guidée : la page s\'ouvre sur sa visite');
await p.keyboard.press('Escape');
await p.goto(adresse('index', '?accueil=oui')); await p.click('[data-accueil="thermique:exemples"]'); await p.waitForURL(/thermique\.html/); await p.waitForTimeout(300);
ok(await p.evaluate(() => document.querySelector('#boite').open && document.querySelector('#boite').dataset.boite === 'exemples'), 'carte Thermique, Exemples : la page s\'ouvre sur ses exemples');
await c.close();
// 3. Ouverture automatique : une fois par onglet, sauf « Ne plus afficher »
c = await contexte(1366, 768, true);
p = await ouvrir(c, 'index');
ok(await accueilOuvert(p), 'première page ouverte : l\'accueil s\'ouvre tout seul');
await p.keyboard.press('Escape'); await p.goto(adresse('sections')); await p.waitForTimeout(300);
ok(!(await accueilOuvert(p)), 'page suivante dans le même onglet : pas d\'accueil');
const p2 = await ouvrir(c, 'thermique'); ok(await accueilOuvert(p2), 'nouvel onglet : l\'accueil s\'ouvre');
await p2.check('[name=plusAccueil]'); await p2.keyboard.press('Escape');
const p3 = await ouvrir(c, 'pont_thermique'); ok(!(await accueilOuvert(p3)), '« Ne plus afficher » coché : plus d\'accueil à l\'ouverture');
await c.close();
// 4. Lecture facilitée : 200 %, contraste fort, écran étroit
for (const [n, w, h, q] of [['200', 1366, 768, '?mode=facile&taille=200'], ['contraste_fort', 1366, 768, '?mode=facile&contraste=fort&fond=sombre'], ['tablette', 768, 1024, '?mode=facile'], ['telephone', 375, 812, '']]) {
  c = await contexte(w, h);
  for (const [cle, f] of [['flexion', 'index'], ['thermique', 'thermique']]) {
    p = await ouvrir(c, f, q + (q ? '&' : '?') + 'accueil=oui');
    ok(await p.evaluate(() => { const r = document.querySelector('#boite').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5; }), `${n}, ${cle} : l'accueil tient dans l'écran`);
    if (cle === 'flexion') await photo('A20_accueil_' + n, p);
    await p.keyboard.press('Escape'); await p.close();
    p = await ouvrir(c, f, q + (q ? '&' : '?') + 'accueil=visite');
    const [, perdues, dehors] = await parcourir(p, `${n}, ${cle}`);
    ok(!dehors.length, `${n}, ${cle} : la bulle reste à l'écran (sinon : ${dehors.join(', ')})`);
    ok(!perdues.length || n === 'telephone', `${n}, ${cle} : chaque étape trouve sa zone (sinon : ${perdues.join(', ')})`);
    if (cle === 'flexion') { await p.keyboard.press('Home'); for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowLeft'); await photo('A21_visite_' + n, p); }
    await p.close();
  }
  if (n === 'contraste_fort') { p = await ouvrir(c, 'index', q + '&accueil=visite'); await p.keyboard.press('ArrowRight'); ok(await p.evaluate(() => getComputedStyle(document.querySelector('.eclairageVisite')).borderTopWidth === '3px'), 'contraste fort : la zone est entourée d\'un trait (pas seulement une couleur)'); await p.close(); }
  await c.close();
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', erreursJS);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Accueil et visite guidée : toutes les vérifications sont conformes.');
