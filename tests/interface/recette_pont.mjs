// =====================================================================
// Recette de la page Pont thermique (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/P*.png.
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
const ouvrirPage = async (w, h, o = {}) => { const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR', ...o }); const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e))); p.on('dialog', d => d.accept()); await p.goto(pathToFileURL(join(racine, 'dist', 'pont_thermique.html')).href); return p; };
const page = await ouvrirPage(1366, 768);
const texte = async (s, p = page) => (await (s === '#dessin' ? p.textContent(s) : p.innerText(s))).replace(/[  ]/g, ' ');
const photo = (n, p = page) => p.screenshot({ path: join(cap, n + '.png') });
const bloc = async (mat, x, y, l, h) => { await page.click('#ajouter'); await page.click(`[data-materiau="${mat}"]`); for (const [k, v] of Object.entries({ x, y, l, h })) await page.fill(`[name=${k}]`, String(v)); await page.click('[data-action=ok]'); };

console.log('\nPont thermique');
await photo('P00_accueil');
// à la main : mur simple, ψ = 0, mêmes valeurs que la page Thermique (φ = 6,57 W/m²)
await bloc('Plaque de plâtre', 0, 0, 13, 1000); ok((await texte('#message')).includes('zone d\'air'), 'sans air : ' + await texte('#message'));
await bloc('Laine de roche (40 à 100 kg/m³)', 13, 0, 140, 1000);
await page.click('#ajouter'); await page.fill('[name=nom]', 'Béton du dossier'); await page.fill('[name=lambda]', '2,0'); await page.fill('[name=x]', '153'); await page.fill('[name=l]', '200'); await page.fill('[name=h]', '1000'); await photo('P01_bloc'); await page.keyboard.press('Enter');
await page.click('#ajouter'); await page.click('[data-materiau=int]'); await page.fill('[name=x]', '-200'); await page.fill('[name=l]', '200'); await page.fill('[name=h]', '1000'); await photo('P02_zone_air'); await page.click('[data-action=ok]');
await bloc('ext', 353, 0, 200, 1000);
const m = await texte('#message'); ok(m.includes('Φ = 6,57 W/m') && m.includes('ψ = 0,000'), 'mur simple : ' + m); await photo('P03_mur');
await page.click('#onglet-isothermes'); ok((await texte('#dessin')).includes('°C'), 'isothermes'); await photo('P04_mur_isothermes');
await page.locator('tr').nth(2).click(); await photo('P05_menu'); await page.click('#menu button:has-text("Modifier")'); await page.fill('[name=lambda]', ''); await page.click('[data-action=ok]'); ok((await texte('#boite .erreur')).includes('Il manque une valeur : Conductivité λ'), 'λ manquant'); await page.keyboard.press('Escape');
await page.locator('tr').nth(1).click(); await page.click('#menu button:has-text("Supprimer")'); ok(await page.locator('tr').count() === 4, 'bloc supprimé'); await page.keyboard.press('Control+z'); ok(await page.locator('tr').count() === 5, 'Ctrl+Z');
// exemples
const psi = [];
for (const [i, n] of [[0, 'ITI'], [1, 'ITE'], [2, 'angle']]) {
  await page.click('#b-exemples'); if (!i) await photo('P06_exemples'); await page.click(`[data-exemple="${i}"]`); await page.click('#onglet-coupe'); if (!i) await photo('P07_coupe_ITI');
  await page.click('#onglet-isothermes'); await photo('P08_isothermes_' + n);
  const t = await texte('#message'); psi.push(+t.match(/ψ = (−?[\d,]+)/)[1].replace('−', '-').replace(',', '.')); ok(/face intérieure la plus froide : [\d,]+ °C/.test(t), n + ' : ' + t.replace(/\n/g, ' '));
}
ok(psi[0] > 5 * psi[1] && psi[1] > 0, 'ψ plancher : ' + psi[0] + ' (intérieur) contre ' + psi[1] + ' (extérieur)');
await page.click('#b-exemples'); await page.click('[data-exemple="0"]'); await page.click('#b-comparer'); ok((await texte('#message')).includes('référence A'), 'référence A : ' + await texte('#message'));
await page.click('#b-exemples'); await page.click('[data-exemple="1"]'); await page.click('#onglet-comparaison'); ok(await page.locator('#tableauAB .meilleur').count() === 4 && (await texte('#tableauAB')).includes('B : meilleur choix'), 'comparaison : ' + await texte('#tableauAB .bilanAB')); await photo('P13_comparaison'); await page.click('#b-comparer'); ok(await page.locator('#onglet-comparaison').isHidden(), 'référence oubliée');
await page.click('#b-exemples'); await page.click('[data-exemple="0"]'); await page.click('#onglet-isothermes');
const r = await page.locator('#dessin').boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + (r.height - 30) / 2); ok((await texte('#message')).startsWith('Température au point'), 'lecture : ' + await texte('#message')); await photo('P09_lecture');
// fichier, reprise, notice
const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const f = join(tmpdir(), 'pont.json'); await tel.saveAs(f); ok(JSON.parse(readFileSync(f, 'utf8')).blocs.length === 6, 'enregistrement : ' + tel.suggestedFilename());
await page.click('#b-nouvelle'); await page.click('[data-action=ok]'); ok(await page.locator('tr').count() === 0, 'nouvelle coupe vide'); await page.setInputFiles('#fichier', f); await page.waitForTimeout(800); ok(await page.locator('tr').count() === 6, 'réouverture');
await page.reload(); ok((await texte('#message')).includes('Étude gardée'), 'étude gardée proposée'); await page.click('#reprendre'); ok(await page.locator('tr').count() === 6, 'étude reprise');
await page.click('#onglet-isothermes'); await page.click('#b-editer'); ok((await texte('#boite')).includes('ψ = L2D − Σ U·l = '), 'notice : détail de ψ'); await photo('P10_notice');
await page.evaluate(() => { window.print = () => {}; }); await page.click('[data-action=imprimer]'); await page.click('[data-action=fermer]'); await page.emulateMedia({ media: 'print' }); await page.screenshot({ path: join(cap, 'P11_notice_imprimee.png'), fullPage: true }); await page.emulateMedia({ media: 'screen' });
// écrans
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['telephone', 412, 850, { hasTouch: true, isMobile: true }]]) {
  const p = await ouvrirPage(w, h, o); await p.click('#b-exemples'); await p.click('[data-exemple="0"]'); await p.click('#onglet-isothermes'); await photo('P12_' + n, p);
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight)), n + ' : rien ne dépasse');
  ok(await p.evaluate(() => document.querySelector('#dessin').clientHeight >= 150), n + ' : dessin lisible');
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', erreursJS);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Pont thermique : toutes les vérifications sont conformes.');
