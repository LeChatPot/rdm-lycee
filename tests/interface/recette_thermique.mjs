// =====================================================================
// Recette de la page Thermique (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/T*.png.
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
const ouvrirPage = async (w, h, o = {}) => { const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR', ...o }); const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e))); p.on('dialog', d => d.accept()); await p.goto(pathToFileURL(join(racine, 'dist', 'thermique.html')).href); return p; };
const page = await ouvrirPage(1366, 768);
const texte = async (s, p = page) => (await (s === '#dessin' ? p.textContent(s) : p.innerText(s))).replace(/[\u00a0\u202f]/g, ' ');
const photo = (n, p = page) => p.screenshot({ path: join(cap, n + '.png') });
const couche = async (mat, e, l, bouton = '#ajouter-A', p = page) => { await p.click(bouton); if (mat.lib) await p.click(`[data-materiau="${mat.lib}"]`); else await p.fill('[name=nom]', mat); await p.fill('[name=e]', e); if (l) await p.fill('[name=lambda]', l); await p.click('[data-action=ok]'); };

console.log('\nThermique : paroi');
await photo('T00_accueil');
await page.click('#b-ambiances'); await page.fill('[name=Te]', '-5'); await photo('T01_ambiances'); await page.click('[data-action=ok]');
await couche({ lib: 'Plaque de plâtre' }, '13');
await page.click('#ajouter-A'); await page.click('[data-materiau="Laine de roche (40 à 100 kg/m³)"]'); await page.fill('[name=e]', '140'); await photo('T02_couche'); await page.keyboard.press('Enter');
await couche('Béton du dossier', '200', '2,0');
const m = await texte('#message');
ok(m.includes('R = 3,66 m²·K/W') && m.includes('U = 0,274 W/(m²·K)') && m.includes('φ = 6,57 W/m²'), 'résultats : ' + m);
ok((await texte('#dessin')).includes('18,1 °C'), 'température de la face intérieure affichée');
await photo('T03_paroi');
await page.click('#b-editer'); ok((await texte('#boite')).includes('RT = Rsi + ΣR + Rse = 0,13 + 3,485 + 0,04 = 3,655 m²·K/W'), 'notice : détail du calcul'); await photo('T04_notice'); await page.click('[data-action=fermer]');
// comparaison, en option
ok(await page.locator('.paroi').count() === 1, 'une seule paroi au départ');
await page.click('#b-comparer');
ok(await page.locator('.paroi').count() === 2 && (await texte('#message')).includes('mêmes performances'), 'comparer : B est une copie de A');
await page.locator('table.couches').nth(1).locator('tr').nth(1).click(); await photo('T05_menu_couche');
await page.click('#menu button:has-text("Déplacer vers l\'extérieur")');
ok((await texte('#message')).includes('mêmes performances'), 'déplacer l\'isolant dehors : même U, températures différentes');
const teintes = await page.evaluate(() => [0, 1].map(k => Object.fromEntries(Array.from(document.querySelectorAll('.couche[data-paroi="' + k + '"]')).map((q, i) => [document.querySelectorAll('table.couches')[k].rows[i].cells[1].textContent, q.querySelector('rect').getAttribute('fill')]))));
ok(JSON.stringify(Object.entries(teintes[0]).sort()) === JSON.stringify(Object.entries(teintes[1]).sort()), 'même matériau, même couleur dans A et B');
await photo('T06_comparer_ITI_ITE');
await page.locator('table.couches').nth(1).locator('tr').nth(2).click(); await page.click('#menu button:has-text("Modifier")'); await page.fill('[name=e]', '200'); await page.keyboard.press('Enter');
ok((await texte('#message')).includes('la plus isolante : paroi B') && (await texte('#message')).includes('flux −28 %'), 'écarts : ' + await texte('#message'));
await photo('T07_comparer_epaisseur');
await page.keyboard.press('Control+z'); ok((await texte('#message')).includes('mêmes performances'), 'Ctrl+Z'); await page.keyboard.press('Control+y');
// fichier
const [tel] = await Promise.all([page.waitForEvent('download'), page.click('#b-enregistrer')]); const f = join(tmpdir(), 'paroi.json'); await tel.saveAs(f);
ok(JSON.parse(readFileSync(f, 'utf8')).parois[1].couches.length === 3, 'enregistrement : ' + tel.suggestedFilename());
await page.click('#b-comparer'); await page.click('#b-nouvelle'); await page.click('[data-action=ok]'); ok(await page.locator('.couche').count() === 0, 'nouvelle paroi vide');
await page.setInputFiles('#fichier', f); await page.waitForTimeout(200); ok(await page.locator('.couche').count() === 6, 'réouverture des deux parois');
// ossature
await page.click('#b-nouvelle'); await page.click('[data-action=ok]'); await page.click('#b-ambiances'); await page.fill('[name=Te]', '-5'); await page.click('[data-action=ok]');
await couche({ lib: 'Plaque de plâtre' }, '13');
await page.click('#ajouter-A'); await page.click('[data-materiau="Laine de roche (40 à 100 kg/m³)"]'); await page.fill('[name=e]', '140'); await page.click('.montants summary'); await page.fill('[name=mNom]', '0,13'); await page.fill('[name=mLargeur]', '45'); await page.fill('[name=mEntraxe]', '600'); await photo('T11_montants'); await page.click('[data-action=ok]');
await couche({ lib: 'OSB (≤ 650 kg/m³)' }, '12');
ok((await texte('#message')).includes('montants : U passe de 0,274 à 0,310') && (await texte('#listes')).includes('montants 7,5 %'), 'ossature : ' + (await texte('#message')).replace(/\n/g, ' '));
await photo('T12_ossature');
// humidité
await page.click('#onglet-humidite'); ok((await texte('#message')).includes('condensation entre « Laine de roche » et « OSB »'), 'humidité : ' + await texte('#message')); await photo('T13_condensation');
await page.click('#b-comparer'); await page.click('#ajouter-B'); await page.click('[data-materiau=membrane]'); await page.fill('[name=sd]', '18'); await photo('T14_membrane'); await page.click('[data-action=ok]');
for (let i = 0; i < 2; i++) { await page.locator('table.couches').nth(1).locator('tr', { hasText: 'Pare-vapeur' }).click(); await page.click('#menu button:has-text("intérieur")'); }
ok((await texte('#message')).includes('Paroi A : condensation') && (await texte('#message')).includes('Paroi B : pas de condensation'), 'pare-vapeur côté chaud : ' + await texte('#message'));
await photo('T15_humidite_comparee');
await page.click('#b-editer'); ok((await texte('#boite')).includes('Limite haute RT′') && (await texte('#boite')).includes('Point de rosée'), 'notice : ossature et humidité');
ok(/Pare-vapeur \(Sd 18 m\)\s+—\s+—\s+—/.test(await texte('#boite')) && (await texte('#boite')).includes('montants 45 mm tous les 600 mm'), 'notice : membrane sans λ fictif, montants décrits'); await photo('T16_notice_ossature'); await page.click('[data-action=fermer]');
await page.click('#onglet-temperature'); await page.click('#b-comparer');
await couche('Chanvre', '10', '0,039'); await page.click('#onglet-humidite');
ok((await texte('#message')).includes('Il manque μ ou Sd pour la couche 4'), 'μ manquant : ' + await texte('#message')); await page.keyboard.press('Control+z');
await couche({ lib: 'Acier' }, '1'); ok(!(await texte('#message')).includes('Il manque'), 'métal : étanche, pas de μ à saisir'); await page.keyboard.press('Control+z');
await page.click('#ajouter-A'); await page.click('[data-materiau=parR]'); await page.fill('[name=e]', '15'); ok(await page.inputValue('[name=R]') === '0,17', 'lame d\'air : R proposée par le tableau 57'); await page.fill('[name=R]', '0,16'); await photo('T17_lame_air'); await page.click('[data-action=ok]'); ok((await texte('#listes')).includes('R 0,160'), 'lame d\'air donnée par R'); await page.keyboard.press('Control+z');
await page.click('#ajouter-A'); await page.fill('[name=nom]', 'Béton'); await page.fill('[name=lambda]', '2'); await page.fill('[name=e]', '0,2'); await page.click('[data-action=ok]'); ok((await texte('#boite .erreur')).includes('as-tu écrit des mètres'), 'alerte : ' + await texte('#boite .erreur')); await page.click('[data-action=ok]'); ok((await texte('#listes')).includes('0,2 mm'), 'second OK : valeur gardée'); await page.keyboard.press('Control+z');
await page.click('#ajouter-A'); await page.fill('[name=nom]', 'Laine et acier'); await page.fill('[name=e]', '140'); await page.fill('[name=lambda]', '0,04'); await page.click('.montants summary'); await page.fill('[name=mNom]', '50'); await page.fill('[name=mLargeur]', '1,5'); await page.fill('[name=mEntraxe]', '600'); await page.click('[data-action=ok]'); await page.click('#onglet-temperature'); ok((await texte('#message')).startsWith('Montants trop conducteurs') && (await texte('#dessin')).includes('non calculables') && !/U = /.test(await texte('#dessin')), 'montants acier : aucun R ni U affiché'); await photo('T18_montants_acier'); await page.keyboard.press('Control+z');
await page.click('#b-ambiances'); await page.check('[value=ventile]'); await page.click('[data-action=ok]'); ok((await texte('#etat')).includes('Rse : 0,13'), 'lame fortement ventilée : Rse = 0,13'); await page.click('#onglet-temperature');
await page.evaluate(() => { document.querySelector('#fichier').value = ''; }); await page.setInputFiles('#fichier', f); await page.waitForTimeout(200);
// exemples, confort d'été, carbone
await page.click('#b-exemples'); await photo('T19_exemples'); await page.click('[data-exemple="1"]'); ok(await page.locator('.couche').count() === 6, 'exemple ouvert : deux parois');
await page.click('#onglet-confort'); ok(/Paroi A : la chaleur arrive [\d,]+ h plus tard/.test(await texte('#message')) && /Paroi B : la chaleur/.test(await texte('#message')), 'confort : ' + await texte('#message')); await photo('T20_confort');
await page.click('#onglet-carbone'); ok((await texte('#message')).includes('Il manque l\'impact carbone de la couche 1'), 'carbone à saisir : ' + await texte('#message'));
for (const [k, v] of [[0, ['10', '20', '30']], [1, ['30', '20', '15']]]) for (let i = 0; i < 3; i++) { await page.locator('table.couches').nth(k).locator('tr').nth(i).click(); await page.click('#menu button:has-text("Modifier")'); await page.evaluate(() => { document.querySelector('.plus').open = true; }); await page.fill('[name=carbone]', v[i]); if (!k && !i) await photo('T21_couche_carbone'); await page.click('[data-action=ok]'); }
ok((await texte('#message')).includes('carbone 60,0 → 65,0 kg CO₂ éq./m² (+8 %)'), 'carbone : ' + await texte('#message')); await photo('T22_carbone');
await page.click('#b-editer'); ok((await texte('#boite')).includes('Carbone : 10,0 + 20,0 + 30,0 = 60,0') && (await texte('#boite')).includes('Confort d\'été : déphasage'), 'notice : confort et carbone'); await page.click('[data-action=fermer]');
await page.click('#onglet-comparaison'); ok(await page.locator('#tableauAB tr').count() === 10 && await page.locator('#tableauAB .meilleur').count() >= 4 && (await texte('#tableauAB')).includes('À toi de choisir'), 'comparaison : ' + (await texte('#tableauAB .bilanAB'))); await photo('T24_comparaison'); await page.click('#b-comparer'); ok(await page.locator('#onglet-comparaison').isHidden() && await page.locator('#dessin').isVisible(), 'sans comparaison, l\'onglet disparaît'); await page.keyboard.press('Control+z');
await couche('Sans masse', '10', '1'); await page.click('#onglet-confort'); ok((await texte('#message')).includes('Il manque ρ ou Cp pour la couche 4'), 'ρ manquant : ' + await texte('#message')); await page.click('#onglet-temperature');
await page.evaluate(() => { document.querySelector('#fichier').value = ''; }); await page.setInputFiles('#fichier', f); await page.waitForTimeout(200);
// erreurs
await page.click('#ajouter-A'); await page.fill('[name=nom]', 'Essai'); await page.click('[data-action=ok]'); ok((await texte('#boite .erreur')).includes('Il manque une valeur : Épaisseur e'), 'épaisseur manquante : ' + await texte('#boite .erreur')); await photo('T08_erreur'); await page.keyboard.press('Escape');
// reprise
await page.reload(); ok((await texte('#message')).includes('Étude gardée'), 'étude gardée proposée'); await page.click('#reprendre'); ok(await page.locator('.couche').count() === 6, 'étude reprise');
// impression
await page.evaluate(() => { window.print = () => {}; }); await page.click('#b-editer'); await page.click('[data-action=imprimer]'); await page.click('[data-action=fermer]'); await page.emulateMedia({ media: 'print' }); await page.screenshot({ path: join(cap, 'T09_notice_imprimee.png'), fullPage: true });
ok(await page.locator('#impression svg').isVisible() && (await page.innerText('#impression')).includes('Paroi B'), 'page imprimée : dessin et deux parois'); await page.emulateMedia({ media: 'screen' });
// écrans
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['telephone', 412, 850, { hasTouch: true, isMobile: true }]]) {
  const p = await ouvrirPage(w, h, o); await couche({ lib: 'Laine de roche (40 à 100 kg/m³)' }, '140', null, '#ajouter-A', p); await couche({ lib: 'Béton plein (2300 à 2600 kg/m³)' }, '200', null, '#ajouter-A', p); await p.click('#b-comparer'); await photo('T10_' + n, p); await p.click('#onglet-confort'); await photo('T23_confort_' + n, p);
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
    await p.goto(adresse + q); await p.click('#b-exemples'); await p.click('[data-exemple="0"]'); await p.waitForTimeout(300);
    for (const v of ["temperature","humidite","confort","carbone"]) {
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
    ok(["Couches, de l'intérieur vers l'extérieur : 1. ","U = "].every(t => d.includes(t)), n + ' : description textuelle de l\'étude et des résultats');
    await photo('T30_lecture_' + n.replace(/[^a-z0-9]+/g, '_'), p);
  }
  ok(await p.evaluate(() => document.body.classList.contains('contrasteFort') && getComputedStyle(document.body).backgroundColor === 'rgb(0, 0, 0)'), 'contraste fort : fond noir');
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', erreursJS);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Thermique : toutes les vérifications sont conformes.');
