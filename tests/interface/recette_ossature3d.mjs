// =====================================================================
// Recette de la page Ossatures 3D (Chrome sans affichage, vrais clics).
// Captures dans docs/captures/O3*.png.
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
const ouvrirPage = async (w, h, o = {}, suite = '', fic = 'ossatures_3d.html') => { const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR', ...o }); const p = await c.newPage(); p.on('pageerror', e => erreursJS.push(String(e.stack || e).split('\n').slice(0, 3).join(' | '))); p.on('dialog', d => d.accept()); await p.goto(pathToFileURL(join(racine, 'dist', fic)).href + suite); return p; };
const page = await ouvrirPage(1366, 768);
const texte = async (s, p = page) => (await p.innerText(s)).replace(/[\u00a0\u202f]/g, ' ');
const photo = (n, p = page) => p.screenshot({ path: join(cap, n + '.png') });
const exemple = async (i, p = page) => { await p.click('#b-exemples'); await p.click(`[data-exemple="${i}"]`); };
const etape = (k, p = page) => p.click(`[data-etape=${k}]`);
const ecrire = async (cle, v, p = page) => { await p.fill(`[data-cle="${cle}"]`, v); await p.press(`[data-cle="${cle}"]`, 'Enter'); };
const centre = async (sel, p = page) => { const b = await p.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const noeud = async (i, p = page) => p.mouse.click(...await centre(`#dessin .noeud:nth-of-type(${i}) .point`, p));
const surNoeud = async (k, p = page) => { const id = await p.evaluate(k2 => document.querySelectorAll('#dessin .noeud')[k2 - 1].dataset.noeud, k); await p.mouse.click(...await centre(`#dessin .noeud[data-noeud="${id}"] .point`, p)); };
const surPoutre = async (k, p = page, t = 0.5) => { const q = await p.evaluate(([k2, t2]) => { const l = document.querySelectorAll('#dessin [data-poutre] .prisePoutre3d')[0].ownerSVGElement.querySelectorAll('[data-poutre]'), id = [...new Set([...l].map(e => e.dataset.poutre))].sort((a, b) => +a.slice(1) - +b.slice(1))[k2 - 1], e = document.querySelector('#dessin [data-poutre="' + id + '"] .prisePoutre3d'), a = e.getPointAtLength(e.getTotalLength() * t2).matrixTransform(e.getScreenCTM()); return [a.x, a.y]; }, [k, t]); await p.mouse.click(...q); };
const resultat = async (nom, p = page) => (await p.evaluate(n => { const l = [...document.querySelectorAll('#resultats tr')].find(t => t.querySelector('th') && t.querySelector('th').textContent.startsWith(n)); return l ? l.querySelector('td').textContent : ''; }, nom)).replace(/[\u00a0\u202f]/g, ' ');
const recouvre = (p = page) => p.evaluate(() => { const t = [...document.querySelectorAll('#dessin text:not(.discret)')].map(q => [q.textContent, q.getBoundingClientRect()]), r = []; t.forEach(([a, u], i) => t.slice(i + 1).forEach(([b, v]) => { if (Math.min(u.right, v.right) - Math.max(u.left, v.left) > 2 && Math.min(u.bottom, v.bottom) - Math.max(u.top, v.top) > 3) r.push(a + ' / ' + b); })); return r; });
const depasse = p => p.evaluate(() => { const r = []; if (document.documentElement.scrollWidth > innerWidth + 1) r.push('page trop large'); if (document.documentElement.scrollHeight > innerHeight + 1) r.push('page trop haute'); [...document.querySelectorAll('button')].forEach(b => { if (b.offsetParent && b.scrollWidth > b.clientWidth + 2) r.push('coupé : ' + b.textContent); }); return r; });
async function boiteNoeud(x, y, z, p = page) { await p.fill('#boite [name=x]', x); await p.fill('#boite [name=y]', y); if (z !== null) await p.fill('#boite [name=z]', z); await p.click('#boite [data-action=ok]'); }

console.log('\nOssatures 3D – à la main : console de 2 m');
ok(await page.locator('#galerie [data-forme]').count() === 5, 'cinq formes proposées'); await photo('O3_00_accueil');
await page.click('#b-libre'); await boiteNoeud('0', '0', '0'); await page.click('#b-noeud'); await boiteNoeud('2', '0', '0');
ok(await page.locator('#dessin .noeud').count() === 2 && await page.locator('#listes .points tbody tr').count() === 2, 'deux nœuds placés');
ok((await texte('#message')).includes('Ajoute au moins une poutre'), 'ce qui manque : ' + await texte('#message'));
await etape('poutres'); await page.click('[data-outil=poutre]'); ok((await texte('#outil')).includes('clique le nœud de départ'), 'outil poutre : ' + await texte('#outil'));
await surNoeud(1); ok((await texte('#outil')).includes('origine : nœud 1'), 'origine retenue et affichée'); await surNoeud(2);
ok((await texte('#message')).includes('Poutre 1-2 ajoutée'), 'poutre ajoutée : ' + await texte('#message')); await page.keyboard.press('Escape'); ok(!(await texte('#outil')).includes('Outil'), 'Échap arrête l\'outil');
await etape('liaisons'); await page.click('[data-outil=liaison-encastrement]'); await surNoeud(1); ok((await texte('#message')).includes('Liaison posée au nœud 1 : Encastrement'), 'encastrement : ' + await texte('#message'));
await etape('charges'); await page.click('[data-outil=charge-force]'); await page.fill('[data-outilchamp=Fz]', '-1000'); ok((await texte('#outil')).includes('Fz = −1 000 N'), 'la valeur reste affichée : ' + await texte('#outil'));
await surNoeud(2); ok((await texte('#message')).includes('Charge posée : Force au nœud 2 : Fz = −1 000 N'), 'charge posée : ' + await texte('#message'));
await page.keyboard.press('Escape'); await page.waitForTimeout(100);
// IPE 200 : Iz = 1943 cm⁴ ; flèche P L³ / 3 E I = 1000 × 8 / (3 × 210 000e6 × 1943e-8) = 0,6535 mm
ok((await resultat('Déplacement maximal')).startsWith('0,653'), 'flèche PL³/3EI : ' + await resultat('Déplacement maximal'));
ok((await resultat('Réaction au nœud 1')).includes('1 000) N') && (await resultat('Réaction au nœud 1')).includes('−2 000'), 'réaction : ' + await resultat('Réaction au nœud 1'));
await photo('O3_01_console');
await page.click('[data-outil=charge-force]'); await page.fill('[data-outilchamp=Fz]', '-2000'); await surNoeud(2); await page.keyboard.press('Escape');
ok((await texte('#message')).includes('Charge remplacée') || (await page.locator('#listes .poses li').count()) === 1, 'un nouveau clic remplace la charge'); ok(await page.locator('#listes .poses li').count() === 1, 'une seule charge');
ok((await resultat('Déplacement maximal')).startsWith('1,30'), 'charge doublée : ' + await resultat('Déplacement maximal'));
await etape('sections'); await page.selectOption('#typeSection', 'rect'); await page.fill('[data-cle=sec-h]', '200'); await page.fill('[data-cle=sec-b]', '100'); await page.click('#b-sectionToutes');
ok((await texte('#message')).includes('Rectangle h × b = 200 × 100 mm'), 'section donnée : ' + await texte('#message'));
const f0 = await resultat('Déplacement maximal'); await ecrire('phi' + await page.evaluate(() => document.querySelector('[data-cle^=phi]').dataset.cle.slice(3)), '90');
const f1 = await resultat('Déplacement maximal'); ok(parseFloat(f1.replace(',', '.')) > 3.9 * parseFloat(f0.replace(',', '.')), 'φ = 90° : section couchée, flèche × 4 (' + f0 + ' puis ' + f1 + ')');
await page.click('#b-annuler'); ok((await resultat('Déplacement maximal')) === f0, 'Annuler'); await page.click('#b-retablir'); ok((await resultat('Déplacement maximal')) === f1, 'Rétablir');
await etape('liaisons'); await page.click('[data-outil=liaison-rotule]'); await surNoeud(1); await page.keyboard.press('Escape');
ok((await texte('#resultats')).includes('peut tourner'), 'rotule seule : mécanisme expliqué : ' + await texte('#resultats')); await page.click('#b-annuler');

console.log('\nVues, rotation, efforts');
await page.click('#onglet-deformee'); ok((await page.textContent('#dessin')).includes('Déformée amplifiée'), 'déformée'); await photo('O3_02_deformee');
await page.click('#onglet-efforts'); ok((await page.textContent('#dessin')).includes('nul dans toutes les poutres'), 'section couchée : MfZ nul, annoncé sans diagramme'); await page.click('[data-grandeur=MfY]'); ok(await page.locator('#dessin .diag3d').count() >= 2, 'diagramme de MfY tracé');
// la sonde prend la projection exacte du pixel cliqué : le clic visé à 0,5 m tombe à un pixel près (≈ 7 mm ici)
await surPoutre(1, page, 0.25); ok(/^Poutre 1-2, à 0,(49\d|5|50\d) m de 1/.test(await texte('#message')), 'valeurs au point cliqué (à un pixel près) : ' + await texte('#message'));
ok((await texte('#resultats')).includes('Moment fléchissant MfY'), 'tableau de la poutre et du point'); await photo('O3_03_efforts');
const d0 = await page.getAttribute('#dessin .diag3d', 'd'); const bd = await page.locator('#dessin').boundingBox();
await page.mouse.move(bd.x + 40, bd.y + bd.height - 120); await page.mouse.down(); await page.mouse.move(bd.x + 160, bd.y + bd.height - 90, { steps: 5 }); await page.mouse.up();
ok((await page.getAttribute('#dessin .diag3d', 'd')) !== d0, 'glisser tourne la vue');
await page.click('#b-dessus'); ok((await page.textContent('#dessin')).includes('z (vers toi)'), 'vue de dessus : z vers soi'); await page.click('#b-face'); await page.click('#b-perspective');
await page.focus('#dessin'); await page.keyboard.press('Shift+ArrowRight'); ok((await page.textContent('#annonce')).includes('Vue tournée'), 'Maj + flèche tourne la vue');
await page.keyboard.press('ArrowDown'); ok((await page.textContent('#annonce')).startsWith('Poutre 1-2, à 0 m'), 'clavier : sonde sur la poutre'); await page.keyboard.press('ArrowRight'); ok((await page.textContent('#annonce')).startsWith('Poutre 1-2, à 0,2 m'), 'clavier : la sonde avance');

console.log('\nExemples');
const attendus = { 0: 'Déplacement maximal 4,09', 1: 'Déplacement maximal 2,65', 2: 'Déplacement maximal 13,1 mm au nœud 3', 3: 'Déplacement maximal 1,515 mm au nœud 4', 4: 'Déplacement maximal 2,20', 5: 'Déplacement maximal 52,57' };
for (const i of Object.keys(attendus)) {
  await exemple(i); ok((await texte('#message')).includes(attendus[i]), 'exemple ' + i + ' : ' + await texte('#message')); let x = await recouvre(); ok(!x.length, 'exemple ' + i + ' : rien ne se recouvre ' + x.join(' ; ')); await photo('O3_1' + i + '_modele');
  for (const v of ['deformee', 'efforts']) { await page.click('#onglet-' + v); x = await recouvre(); ok(!x.length, 'exemple ' + i + ', ' + v + ' ' + x.join(' ; ')); await photo('O3_1' + i + '_' + v); }
}
await exemple(4); ok((await resultat('Réaction au nœud 5')).includes('214 94'), 'plancher (exemple 4 du manuel) : F5z = 214,94 kN : ' + await resultat('Réaction au nœud 5')); ok((await resultat('Degré')) === '9', 'plancher : degré 9');
await exemple(5); await page.click('#onglet-efforts'); await page.click('[data-grandeur=N]'); ok((await texte('#tableauEfforts')).includes('Effort normal N'), 'treillis : efforts normaux'); await photo('O3_20_treillis_N');
await page.click('#b-editer'); ok((await texte('#boite')).includes('Notice – Ossatures 3D') && (await texte('#boite')).includes('u (mm)'), 'notice'); await page.keyboard.press('Escape');

console.log('\nFlambement et modes propres');
await exemple(0); await page.click('#onglet-flambement');
// avec le déversement, ce sont les traverses chargées par la neige qui se couchent (λ = 9,12, gauchissement des IPE compté) avant que les poteaux flambent
ok((await texte('#message')).startsWith('Coefficient critique λ = 9,12 '), 'hangar : flambement : ' + await texte('#message'));
ok((await texte('#tableauFlambement')).includes('2-4') && (await texte('#tableauFlambement')).includes('(axe'), 'poutres comprimées et longueurs de flambement');
ok((await texte('#resultats')).includes('Gauchissement des profilés en I compté'), 'profilés en I : gauchissement annoncé dans les hypothèses');
ok((await page.textContent('#dessin')).includes('Mode 1 de flambement'), 'forme du mode 1 tracée'); ok(!(await recouvre()).length, 'flambement : rien ne se recouvre'); await photo('O3_30_flambement');
await page.click('[data-mode="1"]'); ok((await page.textContent('#dessin')).includes('Mode 2 de flambement : λ = 10,21'), 'mode 2 choisi');
await page.click('#onglet-modes'); ok((await texte('#message')).startsWith('Première fréquence propre : 6,125 Hz'), 'hangar : modes : ' + await texte('#message'));
ok((await texte('#tableauModes')).includes('Période'), 'tableau des fréquences'); await photo('O3_31_modes');
const d1 = await page.getAttribute('#dessin .deformee3d', 'points'); await page.click('#animer'); await page.waitForTimeout(400); const d2 = await page.getAttribute('#dessin .deformee3d', 'points');
ok(d1 !== d2, 'animer : la forme bouge'); await page.click('#onglet-modele'); await page.waitForTimeout(200); const d3 = await page.innerHTML('#dessin'); await page.waitForTimeout(200); ok(d3 === await page.innerHTML('#dessin'), 'l\'animation s\'arrête en quittant la vue'); await page.click('#onglet-modes'); await page.click('#animer');
await exemple(1); await page.click('#onglet-flambement'); ok((await texte('#message')).includes('Ossature plancher : les poutres ne peuvent pas bouger dans le plan') && await page.locator('#onglet-modele.actif').count() === 1, 'mezzanine (plancher) : pas de flambement, expliqué, on reste sur le modèle');
await page.click('#onglet-modes'); ok((await texte('#message')).startsWith('Première fréquence propre : 40,72 Hz'), 'mezzanine : modes : ' + await texte('#message'));
await page.click('#b-nouvelle'); await page.click('#boite [data-action=ok]'); await page.click('#b-libre'); await boiteNoeud('0', '0', '0'); await page.click('#b-noeud'); await boiteNoeud('2', '0', '0');
await etape('poutres'); await page.click('[data-outil=poutre]'); await surNoeud(1); await surNoeud(2); await page.keyboard.press('Escape'); await etape('liaisons'); await page.click('[data-outil=liaison-encastrement]'); await surNoeud(1); await page.keyboard.press('Escape');
// console IPE 200 de 2 m sans charge : les modes se calculent quand même ; 1re fréquence (3,516 / 2π) √(EIy / ρAL⁴) sur l'axe faible
await page.click('#onglet-modes'); const f = parseFloat((await texte('#message')).match(/: ([\d,]+) Hz/)[1].replace(',', '.')), fth = 3.516 / (2 * Math.PI) * Math.sqrt(210000e6 * 142.4e-8 / (7850 * 28.48e-4 * 16));
ok(Math.abs(f / fth - 1) < 2e-3, 'console sans charge : modes calculés, f1 = ' + f + ' Hz (théorie ' + fth.toFixed(3) + ' Hz)');

console.log('\nMasses et déversement');
await page.click('#onglet-modele'); await etape('charges'); await page.click('[data-outil=masse-noeud]'); await page.fill('[data-outilchamp=masse]', '100');
ok((await texte('#outil')).includes('masse 100 kg : clique sur un nœud'), 'outil masse : ' + await texte('#outil'));
await surNoeud(2); ok((await texte('#message')).includes('Masse posée : Masse de 100 kg au nœud 2'), 'masse posée : ' + await texte('#message'));
await page.fill('[data-outilchamp=masse]', '50'); await surNoeud(2); await page.keyboard.press('Escape');
ok((await page.locator('#listes .poses li').count()) === 1 && (await texte('#listes')).includes('Masse de 50 kg au nœud 2'), 'un nouveau clic remplace la masse');
ok(await page.locator('#dessin .masse3d').count() === 1, 'masse dessinée');
// masse en bout : f ≈ (1/2π) √(3EI / (L³ (M + 0,2427 ρAL))) (Blevins, formule approchée, à 1 %)
await page.click('#onglet-modes'); const fm = parseFloat((await texte('#message')).match(/: ([\d,]+) Hz/)[1].replace(',', '.')), fmt = Math.sqrt(3 * 210000e6 * 142.4e-8 / (8 * (50 + 0.2427 * 7850 * 28.48e-4 * 2))) / (2 * Math.PI);
ok(fm < f && Math.abs(fm / fmt - 1) < 1e-2, 'masse de 50 kg en bout : ' + fm + ' Hz (formule ' + fmt.toFixed(3) + ' Hz)'); await photo('O3_33_masse');
await exemple(6); await page.click('#onglet-flambement'); ok((await texte('#message')).startsWith('Coefficient critique λ = 12,21'), 'F4 : déversement λ = 12,21 : ' + await texte('#message'));
ok((await texte('#resultats')).includes('déversement') && !(await texte('#resultats')).includes('Ncr = λ'), 'pas de poutre comprimée : le déversement est expliqué'); await photo('O3_32_deversement');
await page.click('[data-rotations=petites]'); ok((await texte('#message')).startsWith('Coefficient critique λ = 12,21') && (await page.getAttribute('[data-rotations=petites]', 'aria-pressed')) === 'true', 'hypothèse petites rotations choisie (même λ pour une force)');
await page.click('[data-rotations=moderees]');
await exemple(7); ok(await page.locator('#dessin .masse3d').count() === 1 && await page.locator('#dessin .masse3dLigne').count() === 1, 'D8 : masses dessinées'); await page.click('#onglet-modes'); ok((await texte('#message')).startsWith('Première fréquence propre : 7,62 Hz'), 'D8 : 7,62 Hz : ' + await texte('#message'));

console.log('\nÉcrans, lecture facilitée, clavier');
for (const [n, w, h, o] of [['1024x600', 1024, 600, {}], ['tablette', 800, 1100, { hasTouch: true }]]) { const p = await ouvrirPage(w, h, o); await exemple(0, p); await photo('O3_40_' + n, p); const x = await depasse(p); ok(!x.length, n + ' : ' + x.join(' ; ')); }
for (const [n, w, h, a] of [['facile', 1366, 768, '?mode=facile'], ['200', 1366, 768, '?mode=facile&taille=200'], ['sombre', 1366, 768, '?mode=facile&fond=sombre']]) {
  const p = await ouvrirPage(w, h, {}, a); await p.click('#b-exemples2'); await p.click('[data-exemple="3"]');
  for (const v of ['modele', 'deformee', 'efforts', 'flambement', 'modes']) { await p.click('#onglet-' + v); await p.waitForTimeout(100); const x = (await recouvre(p)).concat(await depasse(p)); ok(!x.length, n + ', ' + v + ' ' + x.join(' ; ')); await photo('O3_5' + ['modele', 'deformee', 'efforts', 'flambement', 'modes'].indexOf(v) + '_' + n, p); }
  ok((await texte('#resultats', p)).includes('Description') && (await texte('#resultats', p)).includes('Force au nœud 4'), n + ' : description textuelle');
}
{ // une liaison posée sans souris
  const p = await ouvrirPage(1366, 768, {}, '?mode=facile'); await p.click('#b-exemples2'); await p.click('[data-exemple="2"]');
  await p.focus('[data-etape=liaisons]'); await p.keyboard.press('Enter'); await p.focus('[data-outil=liaison-rotule]'); await p.keyboard.press('Enter');
  await p.focus('#dessin'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  ok((await p.textContent('#annonce')).startsWith('Nœud 3'), 'clavier : nœud 3 choisi : ' + await p.textContent('#annonce')); await p.keyboard.press('Enter');
  ok((await texte('#message', p)).includes('Liaison posée au nœud 3 : Rotule'), 'clavier : liaison posée : ' + await texte('#message', p));
}
{ // lien depuis la page Ossatures (planes)
  const p = await ouvrirPage(1366, 768, {}, '', 'ossatures.html'); await p.click('#b-nouvelle'); ok((await p.getAttribute('#lien3d', 'href')) === 'ossatures_3d.html', 'Nouvelle étude de la page Ossatures : lien vers la 3D');
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', [...new Set(erreursJS)]);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Ossatures 3D : toutes les vérifications sont conformes.');
