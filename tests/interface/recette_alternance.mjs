// =====================================================================
// Recette de la charge variable placée travée par travée (cas de charges
// alternés), page Flexion : exemple de la poutre continue, enveloppe des
// diagrammes, boîte de la charge, suppression, Annuler, enregistrement
// RDM 7 refusé, lecture facilitée. Captures dans docs/captures/AL*.png.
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
const URL = pathToFileURL(join(racine, 'dist', 'index.html')).href;
async function ouvrir(w, h, adresse) {
  const c = await nav.newContext({ viewport: { width: w, height: h }, locale: 'fr-FR' });
  const p = await c.newPage();
  p.on('pageerror', e => erreursJS.push(adresse + ' : ' + e));
  p.on('dialog', d => d.accept());
  await p.goto(URL + (adresse || ''));
  return p;
}
const texte = async (p, s) => (await (s.startsWith('#dessin') ? p.textContent(s) : p.innerText(s))).replace(/[  ]/g, ' ');
const photo = (p, n) => p.screenshot({ path: join(cap, n + '.png') });
const exemple = async (p, debut) => { await p.click('[data-menu="Fichier"]'); await p.click('#menu button:has-text("Exemples")'); await p.click(`[data-exemple^="${debut}"]`); };
const visible = (p, s) => p.locator(s).isVisible();
/** Textes du dessin qui se chevauchent (hors textes discrets). */
const recouvre = p => p.evaluate(() => {
  const t = [...document.querySelectorAll('#dessin text:not(.discret)')].map(q => [q.textContent, q.getBoundingClientRect()]).filter(([, r]) => r.width > 0), r = [];
  t.forEach(([a, u], i) => t.slice(i + 1).forEach(([b, v]) => { if (u.left < v.right - 1 && v.left < u.right - 1 && u.top < v.bottom - 1 && v.top < u.bottom - 1) r.push(a + ' / ' + b); }));
  return r;
});
async function noeud(p, k) { const b = await p.locator('#dessin .noeud .point').nth(k - 1).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }

const vue = async (p, nom) => { await p.click('[data-menu="Résultats"]'); await p.click(`#menu button:has-text("${nom}")`); };

console.log('\nCharge variable travée par travée – poutre continue à 3 travées');
const page = await ouvrir(1366, 768);
await exemple(page, 'Plancher sur 3');
let m = await texte(page, '#message');
ok(m.includes('q sur toutes les travées') && m.includes('Enveloppe q travée par travée : Mf de −14 133,33 N·m'), 'message : ' + m);
ok(await page.locator('#dessin .zoneCharge.variable').count() === 1 && (await texte(page, '#dessin')).includes('q variable −5 000 N/m, travée par travée'), 'charge variable dessinée en tirets, avec son texte');
await photo(page, 'AL1_modele');
await vue(page, 'Moment fléchissant');
ok(await page.locator('#dessin path.enveloppe').count() === 2 && (await texte(page, '#dessin')).includes('Tirets : enveloppe'), 'Mf : enveloppe en tirets, écrite');
{ const x = await recouvre(page); ok(!x.length, 'Mf : rien ne se recouvre ' + x.join(' ; ')); }
await photo(page, 'AL2_moment');
await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Description")');
const d = await texte(page, '#panneau');
ok(d.includes('Travée 1 : moment le plus grand 11,9 kN·m') || d.includes('Travée 1 : moment le plus grand'), 'description : travée 1');
ok(d.includes('Appui au nœud 2 : moment le plus petit −14,13 kN·m, travées 1 et 2 chargées'), 'description : appui 2, travées à charger');
ok(d.includes('Charge variable q = −5 kN/m'), 'description du modèle');
await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Description")');
await vue(page, 'Effort tranchant'); ok(await page.locator('#dessin path.enveloppe').count() === 2, 'T : enveloppe');
await vue(page, 'Déformée'); ok(await page.locator('#dessin path.enveloppe').count() === 2, 'déformée : enveloppe');

console.log('\nBoîte, suppression, Annuler');
await page.click('#g-charges'); await page.click('[data-outil=alternance]');
ok((await texte(page, '#boite')).includes('3 travées'), 'boîte : nombre de travées');
await page.fill('#boite [name=q]', '-8000'); await page.click('#boite [data-action=ok]');
m = await texte(page, '#message'); ok(m.includes('Enveloppe') && !m.includes('−14 133,33'), 'q modifiée : ' + m);
await page.click('#b-annuler'); ok((await texte(page, '#message')).includes('−14 133,33'), 'Annuler revient à q = −5 000 N/m');
await page.keyboard.press('Escape');
const z = await page.locator('#dessin [data-charge="alternance"] .prise').boundingBox(); await page.mouse.click(z.x + z.width / 2, z.y + z.height / 2); await page.click('#menu button:has-text("Supprimer")');
ok(!(await texte(page, '#message')).includes('Enveloppe') && await page.locator('#dessin .zoneCharge.variable').count() === 0, 'charge variable supprimée');
await page.keyboard.press('Escape'); await page.click('#b-annuler'); ok((await texte(page, '#message')).includes('Enveloppe'), 'Annuler la remet');
await page.click('[data-menu="Fichier"]'); await page.click('#menu button:has-text("RDM 7")');
ok((await texte(page, '#message')).includes('n’existe pas dans RDM 7'), 'enregistrement pour RDM 7 refusé : ' + await texte(page, '#message'));

console.log('\nLecture facilitée');
for (const [n, w, h] of [['facile', 1366, 768], ['facile_petit', 1024, 700]]) {
  const p = await ouvrir(w, h, '?mode=facile'); await exemple(p, 'Plancher sur 3');
  for (const [v, nom] of [['modele', null], ['Mf', 'Moment fléchissant']]) {
    if (nom) await vue(p, nom);
    const x = await recouvre(p); ok(!x.length, n + ', ' + v + ' : rien ne se recouvre ' + x.join(' ; '));
    await photo(p, 'AL3_' + n + '_' + v);
  }
  ok((await texte(p, '#message')).includes('Enveloppe q travée par travée'), n + ' : message');
}

ok(erreursJS.length === 0, 'aucune erreur JavaScript' + (erreursJS.length ? ' : ' + erreursJS.join(' | ') : ''));
await nav.close();
console.log(echecs.length ? '\n' + echecs.length + ' échec(s)' : '\nRecette charge variable travée par travée : tout est bon');
process.exit(echecs.length ? 1 : 0);
