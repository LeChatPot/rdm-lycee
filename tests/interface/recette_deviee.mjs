// =====================================================================
// Recette de la flexion déviée, page Flexion (Chrome sans affichage, vrais clics).
// Panne de toiture inclinée, lisse de bardage, force horizontale Fz,
// inclinaison dans la boîte Section, Annuler, lecture facilitée.
// Captures dans docs/captures/FD*.png.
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

console.log('\nFlexion déviée – panne de toiture inclinée de 20°');
const page = await ouvrir(1366, 768);
await exemple(page, 'Panne de toiture');
ok((await texte(page, '#etat')).includes('inclinée de 20°'), 'barre d\'état : section inclinée de 20°');
ok(await page.locator('#dessin .encartCoupe').count() === 1, 'encart Coupe dans le modèle');
await page.click('#b-vue-modele'); await photo(page, 'FD1_panne_modele');
ok(await visible(page, '#b-vue-f') && await visible(page, '#b-vue-sDev') && !(await visible(page, '#b-vue-sSup')) && !(await visible(page, '#b-vue-iso')), 'boutons : w, f totale, My, σ max à la place de σ sup, σ inf, carte σ');
await page.click('#b-vue-f');
const titreF = await texte(page, '#dessin .titreDiagramme');
ok(titreF.startsWith('Flèche totale'), 'vue Flèche totale : ' + titreF);
ok((await texte(page, '#message')).includes('L/185'), 'message : ' + await texte(page, '#message'));
ok(await page.locator('#dessin .encartCoupe .flecheCoupe').count() === 1, 'encart : direction de la flèche');
ok((await page.getAttribute('#dessin .encartCoupe', 'data-bulle')).includes('flèche inclinée de 53'), 'bulle de l\'encart : flèche inclinée de 53°');
ok((await recouvre(page)).length === 0, 'aucun texte l\'un sur l\'autre : ' + (await recouvre(page)).join(' ; '));
await photo(page, 'FD2_panne_fleche_totale');
await page.click('#b-vue-sDev');
ok((await texte(page, '#dessin .titreDiagramme')).startsWith('Contrainte maximale'), 'vue Contrainte maximale');
await photo(page, 'FD3_panne_contrainte');
await page.click('#b-vue-Mf');
ok((await texte(page, '#dessin .titreDiagramme')).startsWith('Moment fléchissant autour de z'), 'Mf : plan précisé (autour de z)');
await page.click('#b-vue-My');
ok((await texte(page, '#dessin .titreDiagramme')).startsWith('Moment fléchissant autour de y'), 'vue My');
// description en texte
await page.click('#b-vue-f'); await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Description")');
const desc = await texte(page, '#panneau');
ok(desc.includes('inclinée de 53') && desc.includes('de travers'), 'description : la flèche est inclinée, la poutre fléchit de travers');
ok(desc.includes('Fz horizontale'), 'tableau des actions de liaison : Fy et Fz');
await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Description")');

console.log('\nInclinaison dans la boîte Section, Annuler');
await page.click('#g-section');
ok(await page.inputValue('#boite [name=alpha]') === '20', 'champ Inclinaison α = 20');
await page.fill('#boite [name=alpha]', '120'); await page.click('#boite [data-action=ok]');
ok((await texte(page, '#boite .erreur')).includes('−90° et 90°'), 'inclinaison refusée hors de −90° à 90°');
await page.fill('#boite [name=alpha]', '0'); await page.click('#boite [data-action=ok]');
ok(!(await visible(page, '#b-vue-f')) && await visible(page, '#b-vue-sSup'), 'α = 0 : flexion plane, vues habituelles');
ok(await page.locator('#dessin .encartCoupe').count() === 0, 'α = 0 : plus d\'encart');
await page.keyboard.press('Control+z');
ok((await texte(page, '#etat')).includes('inclinée de 20°') && await visible(page, '#b-vue-f'), 'Annuler : inclinaison rétablie');

console.log('\nForce horizontale Fz posée à l\'outil');
await exemple(page, 'Poutre sur deux appuis');
await page.click('#g-charges'); await page.click('[data-outil=force]');
await page.fill('#boite [name=Fy]', ''); await page.fill('#boite [name=Fz]', '2000'); await page.click('#boite [data-action=ok]');
ok((await texte(page, '#outil')).includes('Fz ='), 'consigne de l\'outil : Fz affichée');
await noeud(page, 2);
ok(await page.locator('#dessin [data-charge] circle.charge').count() >= 1, 'symbole ⊙ de la force horizontale');
ok((await texte(page, '#dessin')).includes('Fz = '), 'valeur Fz écrite sur le dessin');
ok(await visible(page, '#b-vue-w'), 'charge horizontale : flexion déviée');
await page.keyboard.press('Escape');
await photo(page, 'FD4_force_horizontale');

console.log('\nLisse de bardage : vent horizontal, IPE couché');
await exemple(page, 'Lisse de bardage');
ok(await page.locator('#dessin [data-charge] circle.charge').count() >= 3, 'rangée de ⊙ pour le vent horizontal');
ok((await texte(page, '#dessin')).includes('pz '), 'nom de la charge : pz');
await photo(page, 'FD5_lisse_modele');
await page.click('#b-vue-f'); await photo(page, 'FD6_lisse_fleche');
// boîte de la charge répartie : direction choisie, nom pz
await page.click('#b-vue-modele');
await page.click('#dessin .valeurCharge:has-text("pz")'); await page.click('#menu button:has-text("Modifier")');
ok(await page.inputValue('#boite [name=dir]') === 'horizontale', 'boîte de la charge : direction horizontale');
ok((await texte(page, '#boite')).includes('Charge pz'), 'champ nommé pz');
await page.selectOption('#boite [name=dir]', 'verticale');
ok((await texte(page, '#boite')).includes('Charge py'), 'direction verticale : le champ devient py');
await page.click('#boite [data-action=annuler]');

console.log('\nCornière : axes principaux inclinés, flexion déviée sous charge verticale');
await exemple(page, 'Console en cornière');
ok(await visible(page, '#b-vue-f'), 'cornière sans inclinaison : flexion déviée');
ok(await page.locator('#dessin .encartCoupe .axePrincipal').count() === 2, 'encart : axes principaux 1 et 2');
ok((await page.getAttribute('#dessin .encartCoupe', 'data-bulle')).includes('axes principaux 1 et 2 inclinés de 45'), 'bulle : axes principaux à 45°');
await page.click('#b-vue-modele'); await photo(page, 'FD10_corniere_modele');
await page.click('#b-vue-f');
ok((await texte(page, '#message')).includes('L/164'), 'message : ' + await texte(page, '#message'));
ok((await recouvre(page)).length === 0, 'aucun texte l\'un sur l\'autre : ' + (await recouvre(page)).join(' ; '));
await photo(page, 'FD11_corniere_fleche');
await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Description")');
const dc = await texte(page, '#panneau');
ok(dc.includes('axes principaux de la section sont inclinés de 45') && dc.includes('fois plus grande'), 'description : axes principaux et comparaison avec le calcul plan');
await page.click('[data-menu="Affichage"]'); await page.click('#menu button:has-text("Description")');
await page.click('#b-editer');
ok((await texte(page, '#boite')).includes('axe principal 2'), 'notice : équilibre selon les axes principaux');
await page.click('#boite [data-action=fermer]');

console.log('\nSection en plusieurs matériaux (page Sections) en flexion déviée');
{
  const s = await ouvrir(1366, 768); await s.goto(URL.replace('index.html', 'sections.html'));
  await s.click('[data-exemple-mixte="0"]'); await s.click('#b-envoyer'); await s.fill('#boite [name=nom]', 'Moise bois acier'); await s.click('#boite [data-action=ok]');
  await s.goto(URL); await s.click('#b-nouvelle'); await s.fill('#boite [name=x1]', '3'); await s.click('[data-action=ok]');
  await s.click('#g-materiau'); await s.click('#boite [data-code="C24"]'); await s.click('#boite [data-action=ok]');
  await s.click('#g-section'); await s.click('#boite [data-forme=perso]'); await s.click('[data-perso="Moise bois acier"]'); await s.click('#boite [data-action=ok]');
  await s.click('#g-liaisons'); await s.click('[data-outil=encastrement]'); await noeud(s, 1); await s.keyboard.press('Escape');
  await s.click('#g-charges'); await s.click('[data-outil=force]'); await s.fill('#boite [name=Fy]', '-2000'); await s.fill('#boite [name=Fz]', '1000'); await s.click('#boite [data-action=ok]'); await noeud(s, 2); await s.keyboard.press('Escape');
  const m = await texte(s, '#message');
  ok(m.includes('flexion déviée') && m.includes('Bois massif C24 : ') && m.includes('Acier S235 : ') && m.includes('fy = 235'), 'message : contrainte de chaque matériau : ' + m);
  await s.click('#b-vue-sDev'); ok((await recouvre(s)).length === 0, 'aucun texte l\'un sur l\'autre : ' + (await recouvre(s)).join(' ; '));
  await photo(s, 'FD12_mixte_contrainte');
  await s.click('[data-menu="Affichage"]'); await s.click('#menu button:has-text("Description")');
  ok((await texte(s, '#panneau')).includes('n × σ de la section homogénéisée'), 'description : contrainte de chaque matériau');
  await s.context().close();
}

console.log('\nLecture facilitée (200 %), petit écran');
const f = await ouvrir(1366, 768, '?mode=facile');
await exemple(f, 'Panne de toiture'); await f.click('[data-menu="Résultats"]'); await f.click('#menu button:has-text("Flèche totale")');
ok((await texte(f, '#message')).includes('Flèche totale maximale 21,5 mm'), 'message en phrase : ' + await texte(f, '#message'));
ok((await recouvre(f)).length === 0, 'aucun texte l\'un sur l\'autre : ' + (await recouvre(f)).join(' ; '));
await photo(f, 'FD7_panne_facile');
// la direction de la flèche est écrite (le diagramme est seul à cette taille), l'encart est dans le modèle
if (!(await f.locator('#panneau').isVisible())) { await f.click('[data-menu="Affichage"]'); await f.click('#menu button:has-text("Description")'); }
ok((await texte(f, '#panneau')).includes('inclinée de 53'), 'Description : direction de la flèche en mots');
await f.click('[data-menu="Résultats"]'); await f.click('#menu button:has-text("Modèle")');
ok(await f.locator('#dessin .encartCoupe').count() === 1, 'encart Coupe en lecture facilitée (vue Modèle)');
ok((await recouvre(f)).length === 0, 'modèle : aucun texte l\'un sur l\'autre : ' + (await recouvre(f)).join(' ; '));
await photo(f, 'FD8_panne_facile_modele');
const t = await ouvrir(800, 1280, '');
await exemple(t, 'Panne de toiture'); await t.click('[data-menu="Résultats"]'); await t.click('#menu button:has-text("Flèche totale")');
await photo(t, 'FD9_panne_tablette');

ok(erreursJS.length === 0, 'aucune erreur JavaScript' + (erreursJS.length ? ' : ' + erreursJS.join(' | ') : ''));
await nav.close();
console.log(echecs.length ? '\n' + echecs.length + ' échec(s)' : '\nRecette flexion déviée : tout est bon');
process.exit(echecs.length ? 1 : 0);
