// =====================================================================
// Recette de la page Pont thermique (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/P*.png.
// =====================================================================
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
ok(await page.locator('[data-liaison]').count() === 7, 'accueil : 7 liaisons types');
// liaison type : épaisseur tapée dans la liste, le dessin et ψ suivent
const psiDe = async () => [...(await texte('#message')).matchAll(/ψ = (−?[\d,]+)/g)].map(m => +m[1].replace('−', '-').replace(',', '.'));
await page.click('[data-liaison=plancher]'); const p0 = (await psiDe())[0]; ok(Math.abs(p0 - 0.884) < 0.001, 'plancher : ψ = ' + p0); await photo('P14_plancher');
await page.click('[data-cle="e-0-mur-1"]'); await page.keyboard.type('200'); await page.waitForTimeout(500); const p1 = (await psiDe())[0]; ok(p1 !== p0, 'la frappe met ψ à jour sans valider : ' + p1); ok(await page.evaluate(() => document.activeElement.dataset.cle) === 'e-0-mur-1', 'le curseur reste dans le champ');
await page.keyboard.press('Tab'); ok(await page.evaluate(() => document.activeElement.dataset.menuCouche || document.activeElement.dataset.cle) === '0-mur-2', 'Tab passe à la couche suivante'); await page.keyboard.press('Control+z'); await page.waitForTimeout(100); ok((await psiDe())[0] === p0, 'Ctrl+Z rend l\'épaisseur');
await page.fill('[data-cle="e-0-mur-2"]', '0,2'); await page.keyboard.press('Enter'); ok((await texte('#message')).includes('as-tu écrit des mètres'.replace('as', 'As')), 'épaisseur en mètres refusée : ' + await texte('#message')); await photo('P15_epaisseur_refusee'); await page.keyboard.press('Escape'); ok((await psiDe())[0] === p0, 'Échap rend la valeur');
await page.click('[data-cle="e-0-mur-1"]'); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(400); ok(await page.inputValue('[data-cle="e-0-mur-1"]') === '150', 'flèche haut : + 10 mm'); await page.keyboard.press('Escape');
await page.click('[data-menu-couche="0-mur-0"]'); await photo('P16_menu_couche'); await page.click('#menu button:has-text("extérieur")'); ok((await page.locator('.nomCouche').first().innerText()).includes('Laine'), 'couche déplacée'); await page.keyboard.press('Control+z');
await page.click('[data-plus="0-mur"]'); await page.click('[data-materiau^="Mortier"]'); await page.fill('[name=e]', '15'); await photo('P17_couche'); await page.click('[data-action=ok]'); ok(await page.locator('.nomCouche').count() === 5, 'couche ajoutée'); await page.keyboard.press('Control+z');
const b0 = await page.locator('[data-couche="0-mur-2"]').boundingBox(); await page.mouse.click(b0.x + b0.width / 2, (await page.locator('#dessin').boundingBox()).y + 60); ok(await page.evaluate(() => document.activeElement.dataset.cle) === 'e-0-mur-2', 'clic sur une couche : son épaisseur est sélectionnée');
for (const [v, n] of [['isothermes', 'isothermes'], ['flux', 'flux'], ['humidite', 'humidite'], ['psi', 'psi']]) { await page.click('#onglet-' + v); await photo('P18_' + n); }
ok((await texte('#detailPsi')).includes('ψ = L2D − Σ U·l') && (await texte('#detailPsi')).includes('0,884'), 'calcul de ψ détaillé');
await page.click('#b-ambiances'); await page.fill('[name=HRi]', '75'); await page.click('[data-action=ok]'); await page.click('#onglet-humidite'); ok(/De l'eau se dépose sur \d+ mm/.test(await texte('#message')), 'humidité : ' + await texte('#message')); await photo('P19_rosee');
// deux solutions
await page.click('#onglet-coupe'); await page.click('#b-comparer'); ok((await texte('#dessin')).includes('A : isolant à l\'intérieur') && (await texte('#dessin')).includes('B : isolant à l\'extérieur'), 'deux solutions côte à côte'); await photo('P20_A_B');
for (const v of ['isothermes', 'flux', 'humidite', 'psi', 'comparaison']) { await page.click('#onglet-' + v); await photo('P21_AB_' + v); }
ok(await page.locator('#tableauAB .meilleur').count() === 4, 'comparaison A / B : ' + await texte('#tableauAB .bilanAB'));
await page.click('#onglet-flux'); const fx = await page.locator('.flux').count(); ok(fx === 2, 'flèches de flux sur A et B : ' + fx);
await page.click('#onglet-isothermes'); const rz = await page.locator('#dessin').boundingBox(); await page.mouse.click(rz.x + rz.width * 0.75, rz.y + rz.height * 0.45); ok((await texte('#message')).startsWith('B – température'), 'lecture sur B : ' + await texte('#message'));
const recouvrePont = () => page.evaluate(() => { const t = [...document.querySelectorAll('#dessin text')].map(q => [q.textContent, q.getBoundingClientRect()]), r = []; t.forEach(([a, p], i) => t.slice(i + 1).forEach(([b, q]) => { if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) r.push(a + ' / ' + b); })); return r; });
for (const v of ['coupe', 'isothermes', 'flux', 'humidite']) { await page.click('#onglet-' + v); const x = await recouvrePont(); ok(!x.length, 'A / B, ' + v + ' : aucune étiquette ne se recouvre ' + x.join(' ; ')); }
const [telAB] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const fAB = join(tmpdir(), 'pontAB.json'); await telAB.saveAs(fAB); await page.click('#b-editer'); ok((await texte('#boite')).includes('Solution B') && !(await texte('#boite')).includes('[object') && (await texte('#boite')).includes('Comparaison'), 'notice des deux solutions'); await photo('P22_notice_AB'); await page.keyboard.press('Escape');
// mur repris : type, page Thermique, fichier
await page.click('#b-comparer'); await page.click('[data-reprendre="0-mur"]'); await photo('P23_reprendre'); await page.click('[data-mur="4"]'); ok(await page.locator('.nomCouche').count() === 2, 'mur type repris'); ok(await page.locator('[data-isoler]').count() === 0, 'mur sans isolant : pas de choix de côté'); await page.keyboard.press('Control+z');
const th = { format: 'rdm-lycee-thermique', version: 1, titre: 'Maison', type: 'mur', Ti: 19, Te: 0, HRi: 0.5, HRe: 0.8, Rsi: 0.13, Rse: 0.04, parois: [{ couches: [{ nom: 'Plâtre', e: 0.013, lambda: 0.25 }, { nom: 'Ouate', e: 0.16, lambda: 0.039 }, { nom: 'Brique', e: 0.2, lambda: 0.24 }] }, { couches: [] }], comparer: false };
await page.evaluate(t => localStorage.setItem('rdm-lycee-thermique', JSON.stringify({ date: 1, etude: JSON.stringify(t) })), th); await page.click('[data-reprendre="0-mur"]'); ok((await texte('#boite')).includes('Maison'), 'mur de la page Thermique proposé'); await page.click('[data-mur="0"]'); ok((await texte('#listes')).includes('Ouate'), 'mur de la page Thermique repris'); await photo('P24_mur_thermique');
await page.keyboard.press('Control+z'); const fTh = join(tmpdir(), 'maison.json'); writeFileSync(fTh, JSON.stringify(th)); await page.click('[data-reprendre="0-mur"]'); const [choix] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-action=fichier]')]); await choix.setFiles(fTh); await page.waitForFunction(() => document.querySelector('#listes').textContent.includes('Ouate')); ok(true, 'mur repris d\'un fichier Thermique'); await page.evaluate(() => localStorage.removeItem('rdm-lycee-thermique'));
// les autres liaisons
for (const t of ['bas', 'toiture', 'angle', 'rentrant', 'refend', 'fenetre']) {
  await page.click('#b-liaisons'); await page.click('[data-liaison=' + t + ']'); await photo('P25_' + t); const x = await recouvrePont(); ok((await psiDe()).length === 1 && !x.length, t + ' : ψ = ' + (await psiDe())[0] + ' ' + x.join(' ; ')); await page.click('#onglet-isothermes'); await photo('P26_iso_' + t); const y = await recouvrePont(); ok(!y.length, t + ' isothermes : rien ne se recouvre ' + y.join(' ; ')); await page.click('#onglet-flux'); await photo('P27_flux_' + t); await page.click('#onglet-coupe');
}
await page.fill('[data-cle="retrait-0"]', '50'); await page.keyboard.press('Enter'); ok((await psiDe())[0] > 0, 'retrait de la fenêtre : ψ = ' + (await psiDe())[0]);
await page.setInputFiles('#fichier', fAB); await page.waitForTimeout(800); ok((await texte('#listes')).includes('Solution B') && (await psiDe()).length === 2, 'réouverture d\'une étude A / B');
// dessin libre depuis la liaison
await page.click('#b-comparer'); const pl = (await psiDe())[0]; await page.click('#b-libre2'); ok((await psiDe())[0] === pl && await page.locator('#listes tr').count() > 4, 'dessin libre : même ψ, coupe en blocs'); await photo('P28_libre');
await page.click('#b-nouvelle'); await page.click('[data-action=ok]'); await page.click('#b-libre');
// à la main : mur simple, ψ = 0, mêmes valeurs que la page Thermique (φ = 6,57 W/m²)
await bloc('Plaque de plâtre', 0, 0, 13, 1000); ok((await texte('#message')).includes('zone d\'air'), 'sans air : ' + await texte('#message'));
await bloc('Laine de roche (40 à 100 kg/m³)', 13, 0, 140, 1000);
await page.click('#ajouter'); await page.fill('[name=nom]', 'Béton du dossier'); await page.fill('[name=lambda]', '2,0'); await page.fill('[name=x]', '153'); await page.fill('[name=l]', '200'); await page.fill('[name=h]', '1000'); await photo('P01_bloc'); await page.keyboard.press('Enter');
await page.click('#ajouter'); await page.click('[data-materiau=int]'); await page.fill('[name=x]', '-200'); await page.fill('[name=l]', '200'); await page.fill('[name=h]', '1000'); await photo('P02_zone_air'); await page.click('[data-action=ok]');
await bloc('ext', 353, 0, 200, 1000);
const m = await texte('#message'); ok(m.includes('Φ = 6,57 W/m') && m.includes('ψ = 0,000'), 'mur simple : ' + m); await photo('P03_mur');
await page.click('#onglet-isothermes'); ok((await texte('#dessin')).includes('°C'), 'isothermes'); await photo('P04_mur_isothermes');
await page.locator('#listes tr').nth(2).click(); await photo('P05_menu'); await page.click('#menu button:has-text("Modifier")'); await page.fill('[name=lambda]', ''); await page.click('[data-action=ok]'); ok((await texte('#boite .erreur')).includes('Il manque une valeur : Conductivité λ'), 'λ manquant'); await page.keyboard.press('Escape');
await page.locator('#listes tr').nth(1).click(); await page.click('#menu button:has-text("Supprimer")'); ok(await page.locator('#listes tr').count() === 4, 'bloc supprimé'); await page.keyboard.press('Control+z'); ok(await page.locator('#listes tr').count() === 5, 'Ctrl+Z');
// exemples
const psi = [];
for (const [i, n] of [[0, 'ITI'], [1, 'ITE'], [3, 'angle']]) {
  await page.click('#b-exemples'); if (!i) await photo('P06_exemples'); await page.click(`[data-exemple="${i}"]`); await page.click('#onglet-coupe'); if (!i) await photo('P07_coupe_ITI');
  await page.click('#onglet-isothermes'); await photo('P08_isothermes_' + n);
  const t = await texte('#message'); psi.push(+t.match(/ψ = (−?[\d,]+)/)[1].replace('−', '-').replace(',', '.')); ok(/face intérieure la plus froide : [\d,]+ °C/.test(t), n + ' : ' + t.replace(/\n/g, ' '));
}
ok(psi[0] > 5 * psi[1] && psi[1] > 0, 'ψ plancher : ' + psi[0] + ' (intérieur) contre ' + psi[1] + ' (extérieur)');
// rupteur : posé, refusé au-delà de 500 mm, retiré ; le pont baisse puis revient
await page.click('#b-exemples'); await page.click('[data-exemple="0"]'); await page.click('#onglet-coupe'); const [r0] = await psiDe();
await page.click('[data-rupteur="0-oui"]'); await page.waitForTimeout(500); const [r1] = await psiDe(); ok(r1 < r0 / 5 && (await texte('#listes')).includes('Rupteur de pont thermique'), 'rupteur : ψ ' + r0 + ' → ' + r1); await photo('P29_rupteur');
await page.fill('[data-cle="e-0-rupteur-0"]', '600'); await page.press('[data-cle="e-0-rupteur-0"]', 'Enter'); ok((await texte('#message')).includes('500 mm au plus'), 'rupteur trop épais refusé'); await page.keyboard.press('Escape');
await page.click('[data-rupteur="0-non"]'); await page.waitForTimeout(500); ok(Math.abs((await psiDe())[0] - r0) < 1e-9 && await page.locator('[data-rupteur="0-oui"]').count() === 1, 'rupteur retiré');
await page.click('#b-exemples'); await page.click('[data-exemple="0"]'); await page.click('#b-libre2'); await page.click('#b-comparer'); ok((await texte('#message')).includes('référence A'), 'référence A : ' + await texte('#message'));
await page.click('#b-exemples'); await page.click('[data-exemple="1"]'); await page.click('#b-libre2'); await page.click('#onglet-comparaison'); ok(await page.locator('#tableauAB .meilleur').count() === 4 && (await texte('#tableauAB')).includes('B : meilleur choix'), 'comparaison : ' + await texte('#tableauAB .bilanAB')); await photo('P13_comparaison'); await page.click('#b-comparer'); ok(await page.locator('#onglet-comparaison').isHidden(), 'référence oubliée');
await page.click('#b-exemples'); await page.click('[data-exemple="0"]'); await page.click('#b-libre2'); await page.click('#onglet-isothermes');
const r = await page.locator('#dessin').boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + (r.height - 30) / 2); ok((await texte('#message')).startsWith('Température au point'), 'lecture : ' + await texte('#message')); await photo('P09_lecture');
// fichier, reprise, notice
const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const f = join(tmpdir(), 'pont.json'); await tel.saveAs(f); ok(JSON.parse(readFileSync(f, 'utf8')).blocs.length === 6, 'enregistrement : ' + tel.suggestedFilename());
await page.click('#b-nouvelle'); await page.click('[data-action=ok]'); ok(await page.locator('#listes tr').count() === 0, 'nouvelle étude vide'); await page.setInputFiles('#fichier', f); await page.waitForTimeout(800); ok(await page.locator('#listes tr').count() === 6, 'réouverture');
await page.reload(); ok((await texte('#message')).includes('Étude gardée'), 'étude gardée proposée'); await page.click('#reprendre'); ok(await page.locator('#listes tr').count() === 6, 'étude reprise');
await page.click('#onglet-isothermes'); await page.click('#b-editer'); ok((await texte('#boite')).includes('ψ = L2D − Σ U·l = '), 'notice : détail de ψ'); await photo('P10_notice');
await page.evaluate(() => { window.print = () => {}; }); await page.click('[data-action=imprimer]'); await page.click('[data-action=fermer]'); await page.emulateMedia({ media: 'print' }); await page.screenshot({ path: join(cap, 'P11_notice_imprimee.png'), fullPage: true }); await page.emulateMedia({ media: 'screen' });
// écrans
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['telephone', 412, 850, { hasTouch: true, isMobile: true }]]) {
  const p = await ouvrirPage(w, h, o); await p.click('#b-exemples'); await p.click('[data-exemple="0"]'); await p.click('#onglet-isothermes'); await photo('P12_' + n, p);
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight)), n + ' : rien ne dépasse');
  ok(await p.evaluate(() => document.querySelector('#dessin').clientHeight >= 150), n + ' : dessin lisible');
}
// lecture facilitée : menu Affichage, description textuelle, texte à 200 %, contraste fort
{
  const p = await ouvrirPage(1366, 768); const adresse = p.url();
  await p.click('[data-menu=Affichage]'); await p.click('#menu button:has-text("Lecture facilitée")');
  ok(await p.evaluate(() => document.body.classList.contains('facile') && !document.querySelector('#description').hidden), 'menu Affichage : lecture facilitée activée, description affichée');
  await p.keyboard.press('Escape'); await p.focus('[data-menu=Affichage]'); await p.keyboard.press('Enter');
  ok(await p.evaluate(() => document.activeElement && document.activeElement.closest('#menu') !== null), 'menu Affichage au clavier : le premier article prend le focus'); await p.keyboard.press('Escape');
  for (const [n, q] of [['facile', '?mode=facile'], ['facile 200 %', '?mode=facile&taille=200'], ['contraste fort', '?mode=facile&contraste=fort&fond=sombre']]) {
    await p.goto(adresse + q); await p.click('#b-exemples'); await p.click('[data-exemple="2"]'); await p.waitForTimeout(300);
    for (const v of ["coupe","isothermes","flux","humidite","psi"]) {
      await p.click('#onglet-' + v); await p.waitForTimeout(200);
      const y = await p.evaluate(() => {
        const r = [];
        if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) r.push('la page dépasse l\'écran');
        document.querySelectorAll('#barre button, #onglets button, #menus button').forEach(b => { if (b.offsetParent && (b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)) r.push('bouton coupé : ' + b.textContent); });
        if (document.querySelector('#dessin').getBoundingClientRect().height < 150 && getComputedStyle(document.querySelector('#dessin')).display !== 'none') r.push('dessin trop petit');
        return r;
      });
      ok(!y.length, n + ', ' + v + ' : rien n\'est coupé ' + y.join(' ; '));
    }
    const d = await texte('#description', p);
    ok(["Plancher intermédiaire et mur","Solution B, Plancher","ψ = 0,889"].every(t => d.includes(t)), n + ' : description textuelle de l\'étude et des résultats');
    await photo('P30_lecture_' + n.replace(/[^a-z0-9]+/g, '_'), p);
  }
  ok(await p.evaluate(() => document.body.classList.contains('contrasteFort') && getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)'), 'contraste fort : fond noir');
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', erreursJS);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Pont thermique : toutes les vérifications sont conformes.');
