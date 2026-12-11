// =====================================================================
// Recette de la lecture facilitée (Chrome sans affichage).
// La solive de référence est refaite dans chaque configuration, à la
// souris puis entièrement au clavier. Contrôles : tailles, traits,
// étiquettes, débordements, description, couleurs, voix, loupe.
// Captures de la solive : docs/captures-recette/lecture/ (ignoré par git) ;
// captures de la poutre de démonstration : docs/captures/L*.png.
// =====================================================================
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cap = join(racine, 'docs', 'captures'), prive = join(racine, 'docs', 'captures-recette', 'lecture');
[cap, prive].forEach(d => mkdirSync(d, { recursive: true }));
const echecs = [], erreursJS = [];
function ok(c, m) { console.log((c ? 'OK  ' : 'KO  ') + m); if (!c) echecs.push(m); }
const nav = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const URL = pathToFileURL(join(racine, 'dist', 'index.html')).href;
const REFERENCE = { x1: '5.905', profil: 'IPE 240', p: '-8112', dossier: prive };
const DEMONSTRATION = { x1: '4', profil: 'IPE 200', p: '-6000', dossier: cap };

async function ouvrir(w, h, adresse, vision, options) {
  const c = await nav.newContext(Object.assign({ viewport: { width: w, height: h }, locale: 'fr-FR' }, options || {}));
  const p = await c.newPage();
  p.on('pageerror', e => erreursJS.push(adresse + ' ' + w + 'x' + h + ' : ' + e));
  p.on('dialog', d => d.accept());
  if (vision) { const s = await c.newCDPSession(p); await s.send('Emulation.setEmulatedVisionDeficiency', { type: vision }); }
  await p.goto(URL + adresse);
  return p;
}
const texte = async (p, s) => (await (s === '#dessin' ? p.textContent(s) : p.innerText(s))).replace(/[  ]/g, ' ');
const photo = (p, d, n) => p.screenshot({ path: join(d, n + '.png') });
async function noeud(p, k) { const b = await p.locator('#dessin .noeud .point').nth(k - 1).boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
/** La poutre, à la souris. */
async function faire(p, P, apres) {
  const vu = async n => { if (apres) await apres(n); };
  if (await p.locator('#b-nouvelle').isVisible()) await p.click('#b-nouvelle'); else { await p.click('[data-menu="Fichier"]'); await p.click('#menu button:has-text("Nouvelle étude")'); }
  await p.fill('[name=x1]', P.x1); await vu('nouvelle'); await p.click('[data-action=ok]');
  await p.click('#g-section'); await p.click(`[data-profil="${P.profil}"]`); await vu('section'); await p.click('[data-action=ok]');
  await p.click('#g-liaisons'); await vu('palette'); await p.click('[data-outil=appui]'); await noeud(p, 1); await vu('liaisons'); await noeud(p, 2);
  await p.click('#g-charges'); await p.click('[data-outil=uniforme]'); await p.fill('[name=p1]', P.p); await vu('valeur'); await p.click('[data-action=ok]'); await noeud(p, 1);
  await p.keyboard.press('Escape'); await vu('charge');
}
async function voir(p, nom) {
  await p.click('[data-menu="Résultats"]'); await p.click(`#menu button:has(span:text-is("${nom}"))`);
}
/** Contrôles communs à tous les écrans. Retourne la liste des défauts. */
const controler = (p, facile) => p.evaluate(facile => {
  const d = [], vis = q => { const r = q.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(q).visibility !== 'hidden'; };
  if (document.documentElement.scrollWidth > innerWidth) d.push('la page dépasse en largeur');
  if (document.documentElement.scrollHeight > innerHeight) d.push('la page dépasse en hauteur');
  // boutons : texte entier, et dans l'écran (hors zones qui défilent)
  document.querySelectorAll('header button, #barre button, #gauche button, #outil button, dialog[open] .actions button').forEach(b => {
    if (!vis(b)) return;
    const r = b.getBoundingClientRect();
    if (b.scrollWidth > b.clientWidth + 1) d.push('bouton coupé : ' + b.textContent);
    if (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1) d.push('bouton hors écran : ' + b.textContent);
  });
  const zones = ['#outil', '#message'].map(s => document.querySelector(s)).filter(q => q && vis(q));
  zones.forEach(z => { if (z.scrollHeight > z.clientHeight + 2) d.push('texte coupé : ' + z.id); });
  // textes du dessin : pas de recouvrement entre eux, dans le dessin
  const s = document.querySelector('#dessin');
  if (s && vis(s)) {
    const cadre = s.getBoundingClientRect(), t = [...s.querySelectorAll('text')].filter(q => vis(q) && q.textContent && !q.closest('#guide'));
    const r = t.map(q => q.getBoundingClientRect());
    t.forEach((q, i) => {
      if (r[i].left < cadre.left - 1 || r[i].right > cadre.right + 1 || r[i].top < cadre.top - 1 || r[i].bottom > cadre.bottom + 1) d.push('étiquette coupée : ' + q.textContent);
      for (let j = i + 1; j < t.length; j++) if (r[i].left < r[j].right - 2 && r[i].right > r[j].left + 2 && r[i].top < r[j].bottom - 4 && r[i].bottom > r[j].top + 4) d.push('étiquettes qui se recouvrent : ' + q.textContent + ' / ' + t[j].textContent);
    });
    // aucune étiquette sur la poutre ni sur la courbe
    const traits = [...s.querySelectorAll('.poutre, .courbe')].flatMap(l => { const m = l.getScreenCTM(), n = l.getTotalLength(); return Array.from({ length: 161 }, (_, i) => l.getPointAtLength(n * i / 160).matrixTransform(m)); });
    t.forEach((q, i) => { if (q.classList.contains('numero')) return; if (traits.some(a => a.x > r[i].left + 2 && a.x < r[i].right - 2 && a.y > r[i].top + 5 && a.y < r[i].bottom - 5)) d.push('étiquette sur un trait : ' + q.textContent); });
    if (facile) {
      const ech = cadre.width / s.viewBox.baseVal.width, ep = c => [...s.querySelectorAll(c)].map(q => parseFloat(getComputedStyle(q).strokeWidth) * ech);
      ep('.poutre').forEach(e => { if (e < 5) d.push('poutre trop fine : ' + e.toFixed(1)); });
      ep('.courbe').forEach(e => { if (e < 4) d.push('courbe trop fine : ' + e.toFixed(1)); });
      s.querySelectorAll('.noeud .point').forEach(q => { const w = q.getBoundingClientRect().width; if (w < 14) d.push('nœud trop petit : ' + w.toFixed(1)); });
      t.forEach(q => { const f = parseFloat(getComputedStyle(q).fontSize) * ech; if (f < 20.9) d.push('texte du dessin trop petit (' + f.toFixed(1) + ') : ' + q.textContent); });
      if (s.querySelector('.bande') && !/traction/.test(s.textContent)) d.push('carte sans texte'); if (s.querySelector('.courbe') && !/déform|Déform/.test(s.textContent) && !s.querySelector('.courbe').getAttribute('stroke-dasharray')) d.push('courbe sans motif');
    }
  }
  if (facile) {
    // contraste d'au moins 7:1 pour tout texte visible, champs compris (les boutons inactifs aussi)
    const rgb = t => { const m = (t.match(/[d.]+/g) || [0, 0, 0, 0]).map(Number); return m.length > 3 && m[3] === 0 ? null : m.slice(0, 3); };
    const lum = v => { const x = v.map(n => { n /= 255; return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; }); return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]; };
    const fondDe = q => { for (; q; q = q.parentElement) { const f = rgb(getComputedStyle(q).backgroundColor); if (f) return f; } return [255, 255, 255]; };
    document.querySelectorAll('body *').forEach(q => {
      const saisie = q.tagName === 'INPUT' && q.type === 'text' || q.tagName === 'SELECT';
      if (q.closest('svg') || !vis(q) || q.id === 'annonce' || !(saisie || [...q.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))) return;
      const coul = rgb(getComputedStyle(q).color) || [0, 0, 0], a = lum(coul), b = lum(fondDe(q)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (k < 7) d.push('contraste ' + k.toFixed(1) + ' : ' + (saisie ? 'champ ' + q.name : q.textContent.trim().slice(0, 30)));
    });
    document.querySelectorAll('body *').forEach(q => {
      if (q.closest('svg') || !vis(q) || q.id === 'annonce' || q.tagName === 'OPTION' || ![...q.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return;
      const f = parseFloat(getComputedStyle(q).fontSize);
      if (f < 20.9) d.push('texte trop petit (' + f.toFixed(1) + ') : ' + q.textContent.trim().slice(0, 30));
    });
  }
  return [...new Set(d)];
}, facile);

const CONFIGS = [
  ['normal', '', null, false], ['facile_clair', '?mode=facile', null, true], ['facile_sombre_200', '?mode=facile&taille=200&fond=sombre', null, true],
  ['facile_deuteranopie', '?mode=facile&fond=sombre', 'deuteranopia', true], ['facile_protanopie', '?mode=facile', 'protanopia', true]
];
for (const [nom, adresse, vision, facile] of CONFIGS) for (const [w, h] of [[1366, 768], [800, 1280]]) {
  const id = nom + '_' + w + 'x' + h;
  console.log('\n' + id);
  const p = await ouvrir(w, h, adresse, vision), defauts = {};
  const verifier = async n => { await photo(p, prive, id + '_' + n); const d = await controler(p, facile); if (d.length) defauts[n] = d; };
  await verifier('00_accueil');
  let i = 1;
  await faire(p, REFERENCE, async n => verifier(String(i++).padStart(2, '0') + '_' + n));
  const m = await texte(p, '#message');
  ok(facile ? m.includes('flèche maximale 15,7 mm à x = 2,95 m, au milieu') : m.includes('−15,713 mm à x = 2,953 m'), id + ' : ' + m.slice(0, 120));
  for (const [v, n] of [['Déformée', '10_deformee'], ['Pente', '11_pente'], ['Effort tranchant', '12_T'], ['Moment fléchissant', '13_Mf'], ['Contrainte, fibre supérieure', '14_sup'], ['Contrainte, fibre inférieure', '15_inf'], ['Carte des contraintes', '15_carte']]) { await voir(p, v); await verifier(n); }
  if (facile) {
    await voir(p, 'Déformée');
    if (!(await p.locator('#panneau').isVisible())) await p.click('#b-description');
    await verifier('16_description');
    const t = await texte(p, '#panneau');
    ok(t.includes('Poutre de 5,905 m.') && t.includes('Nœud 1 à x = 0 m : appui simple.') && t.includes('Nœud 2 à x = 5,905 m : appui simple.') && t.includes('Charge répartie de 8,11 kN/m vers le bas sur toute la poutre.') && t.includes('Déformée : la poutre descend, flèche maximale 15,7 mm à x = 2,95 m, au milieu.'), id + ' : description juste');
    ok(/Nœud 1\s+23,95/.test(t) && /Actions de liaison/.test(t), id + ' : actions de liaison dans le tableau');
    await p.click('[data-menu="Affichage"]'); await verifier('17_menu'); await p.click('#menu button:has-text("Réglages d")'); await verifier('18_reglages'); await p.keyboard.press('Escape');
    if (await p.locator('#zone.seul').count()) await p.click('#b-description');
    await p.keyboard.press('l'); await p.mouse.move(w * 0.6, h * 0.55); await verifier('19_loupe'); await p.keyboard.press('l');
  }
  Object.entries(defauts).forEach(([n, l]) => ok(false, id + ' ' + n + ' : ' + l.join(' ; ')));
  if (!Object.keys(defauts).length) ok(true, id + ' : rien de coupé, recouvert, trop fin ou trop petit');
  await p.context().close();
}

// ------------------------------------------------ entièrement au clavier
console.log('\nAu clavier');
for (const [nom, adresse] of [['facile', '?mode=facile'], ['normal', '']]) {
  const p = await ouvrir(1366, 768, adresse), T = k => p.keyboard.press(k);
  const focus = () => p.evaluate(() => { const a = document.activeElement; return a.id || a.dataset.outil || a.dataset.profil || a.name || a.textContent; });
  const jusqua = async cible => { for (let i = 0; i < 60; i++) { if (await focus() === cible) return true; await T('Tab'); } return false; };
  const annonce = async () => texte(p, '#annonce');
  ok(await jusqua('b-nouvelle'), nom + ' : Tab jusqu\'à Nouvelle étude'); await T('Enter');
  await jusqua('x1'); await p.keyboard.type('5.905'); await T('Enter');
  ok((await annonce()).includes('poutre de 5,905 m, 2 nœuds'), nom + ' : annonce « ' + await annonce() + ' »');
  ok(await jusqua('g-section'), nom + ' : Tab jusqu\'à Section'); await T('Enter');
  ok(await jusqua('IPE 240'), nom + ' : Tab jusqu\'à IPE 240'); await T('Space'); await jusqua('OK'); await T('Enter');
  ok((await annonce()).includes('Section : IPE 240'), nom + ' : annonce « ' + await annonce() + ' »');
  await jusqua('g-liaisons'); await T('Enter'); ok(await jusqua('appui'), nom + ' : Tab jusqu\'à Appui simple'); await T('Enter');
  ok(await focus() === 'dessin', nom + ' : le dessin prend le focus'); await photo(p, prive, 'clavier_' + nom + '_1'); await T('Enter');
  ok((await annonce()).includes('Appui simple ajouté au nœud 1'), nom + ' : annonce « ' + await annonce() + ' »');
  await T('ArrowRight'); ok((await annonce()).startsWith('Nœud 2 à x = 5,905 m'), nom + ' : flèche droite, « ' + await annonce() + ' »'); await photo(p, prive, 'clavier_' + nom + '_2'); await T('Enter');
  await T('Escape');
  if (await p.locator('#palette').isVisible()) await T('Escape');
  await jusqua('g-charges'); await T('Enter'); await jusqua('uniforme'); await T('Enter'); await p.keyboard.type('-8112'); await T('Enter');
  ok(await focus() === 'dessin', nom + ' : après la valeur, le dessin prend le focus'); await T('Home'); await T('Enter');
  ok((await annonce()).includes('Charge répartie de 8,11 kN/m vers le bas sur toute la poutre : charge ajoutée'), nom + ' : annonce « ' + await annonce() + ' »');
  await T('Escape'); const m = await texte(p, '#message');
  ok(m.includes(nom === 'facile' ? '15,7 mm à x = 2,95 m' : '−15,713 mm'), nom + ' : résultat au clavier, ' + m.slice(0, 90));
  // menu Résultats au clavier
  await p.evaluate(() => document.querySelector('[data-menu="Résultats"]').focus()); await T('ArrowDown'); await T('ArrowDown'); await T('ArrowDown'); await T('ArrowDown'); await T('ArrowDown'); await T('Enter');
  ok((await texte(p, '#dessin')).includes('Moment fléchissant'), nom + ' : menu Résultats aux flèches'); await photo(p, prive, 'clavier_' + nom + '_3');
  await p.keyboard.press('Control+z'); ok((await annonce()).includes('charge supprimée'), nom + ' : Ctrl+Z annoncé, « ' + await annonce() + ' »'); await p.keyboard.press('Control+y');
  // menu d'un nœud, élément par élément
  await p.evaluate(() => document.querySelector('[data-menu="Résultats"]').focus()); await T('ArrowDown'); await T('Enter');
  await jusqua('dessin'); await T('Home'); await T('ArrowDown'); ok((await annonce()).includes('A1 appui simple'), nom + ' : flèche bas, « ' + await annonce() + ' »'); await T('Enter');
  ok((await focus()).startsWith('Remplacer'), nom + ' : Entrée ouvre le menu de l\'appui'); await T('Escape'); ok(await focus() === 'dessin', nom + ' : Échap revient au dessin');
  await T('Delete'); ok((await annonce()).includes('Appui simple supprimé au nœud 1'), nom + ' : Suppr, « ' + await annonce() + ' »');
  await p.context().close();
}

// ------------------------------------------------ réglages
console.log('\nRéglages');
{
  const p = await ouvrir(1366, 768, '');
  await p.click('[data-menu="Affichage"]'); await p.click('#menu button:has-text("Lecture facilitée")');
  ok(await p.evaluate(() => document.body.classList.contains('facile') && parseFloat(getComputedStyle(document.body).fontSize) >= 21 && Math.abs(parseFloat(getComputedStyle(document.body).lineHeight) / parseFloat(getComputedStyle(document.body).fontSize) - 1.5) < 0.01), 'un seul choix : 21 px, interligne 1,5');
  await p.reload(); ok(await p.evaluate(() => document.body.classList.contains('facile')), 'réglage gardé au rechargement');
  await p.goto(URL + '?taille=125'); ok(await p.evaluate(() => !document.body.classList.contains('facile') && parseFloat(getComputedStyle(document.body).fontSize) === 17.5), 'l\'adresse passe avant la mémoire');
  await p.goto(URL); ok(await p.evaluate(() => document.body.classList.contains('facile')), 'un lien ne change pas ce qui est gardé');
  await p.click('[data-menu="Affichage"]'); await p.click('#menu button:has-text("Réglages d")'); await p.check('[name=taille][value="200"]');
  ok((await p.inputValue('[name=lien]')).endsWith('index.html?mode=facile&taille=200'), 'lien proposé : ' + (await p.inputValue('[name=lien]')).replace(/.*\//, ''));
  await p.click('[data-action=defaut]'); ok(await p.evaluate(() => document.body.className.trim().split(' ').every(c => c === 'sansEtude' || !c) && localStorage.getItem('rdm-lycee-affichage') === null), 'réglages par défaut : tout est remis à zéro');
  await p.evaluate(() => { Object.defineProperty(window, 'localStorage', { get() { throw new Error('interdit'); } }); }); await p.click('[data-menu="Affichage"]'); await p.click('#menu button:has-text("Lecture facilitée")');
  ok(await p.evaluate(() => document.body.classList.contains('facile')), 'sans stockage, le mode marche quand même');
  await p.context().close();
}
// ------------------------------------------------ une information, loupe, bulles, voix
console.log('\nUne information à la fois, loupe, infobulles, voix');
{
  const p = await ouvrir(1366, 768, '?mode=facile&info=une');
  await faire(p, DEMONSTRATION);
  await p.click('#g-noeuds'); ok(await p.locator('#gPoutre > [data-liaison]').count() === 0 && await p.locator('#gPoutre > [data-charge]').count() === 0, 'étape Nœuds : les nœuds seuls'); await photo(p, cap, 'L04_une_information');
  await p.click('#g-liaisons'); ok(await p.locator('#gPoutre > [data-liaison]').count() === 2 && await p.locator('#gPoutre > [data-charge]').count() === 0, 'étape Liaisons : sans les charges');
  await p.context().close();
}
{
  const p = await ouvrir(1366, 768, '?mode=facile');
  await faire(p, DEMONSTRATION); await photo(p, cap, 'L01_lecture_facilitee');
  await voir(p, 'Moment fléchissant'); await photo(p, cap, 'L02_moment');
  const c = await p.evaluate(() => { const l = document.querySelector('.courbe'), q = l.getPointAtLength(l.getTotalLength() * 0.3).matrixTransform(l.getScreenCTM()); return [q.x, q.y]; });
  await p.mouse.move(c[0], c[1]); ok((await texte(p, '#bulle')) === 'courbe bleue (pointillés) : moment fléchissant', 'infobulle : ' + await texte(p, '#bulle')); await photo(p, cap, 'L03_infobulle');
  await p.keyboard.press('Escape'); ok(await p.locator('#bulle').isHidden(), 'Échap cache l\'infobulle');
  ok((await texte(p, '#dessin')).includes('+'), 'zone positive marquée « + »');
  await p.click('#b-loupe'); await p.mouse.move(c[0], c[1]);
  ok(await p.evaluate(() => { const a = document.querySelector('#dessin'), b = document.querySelector('#loupe svg'); return Math.abs(b.getBoundingClientRect().width / b.viewBox.baseVal.width / (a.getBoundingClientRect().width / a.viewBox.baseVal.width) - 3) < 0.1; }), 'loupe : trois fois plus grand'); await p.keyboard.press('l'); ok(await p.locator('#loupe').count() === 0, 'L ferme la loupe');
  await p.click('#b-lire'); await p.waitForTimeout(1300); ok((await texte(p, '#message')).includes('Aucune voix française') || await p.evaluate(() => speechSynthesis.speaking || speechSynthesis.pending), 'sans voix française : ' + (await texte(p, '#message')).slice(0, 60));
  await p.click('[data-menu="Fichier"]'); await p.keyboard.press('Escape'); await p.click('#g-section'); await p.click('[data-forme=rect]'); await p.focus('[name=h]'); await p.keyboard.type('lv'); ok(await p.locator('#loupe').count() === 0, 'L et V ne font rien pendant une saisie'); await p.keyboard.press('Escape');
  await p.context().close();
}
{ // voix simulée : une voix installée et une voix en ligne
  const c = await nav.newContext({ viewport: { width: 1366, height: 768 }, locale: 'fr-FR' }), p = await c.newPage(); p.on('pageerror', e => erreursJS.push('voix : ' + e));
  await p.addInitScript(() => {
    window.lus = [];
    const voix = [{ name: 'En ligne', lang: 'fr-FR', localService: false }, { name: 'Installée', lang: 'fr-FR', localService: true }];
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    Object.defineProperty(window, 'speechSynthesis', { value: { speaking: false, pending: false, getVoices: () => voix, cancel() { this.speaking = false; }, speak(u) { this.speaking = true; window.lus.push([u.text, u.voice.name]); }, addEventListener() {} } });
  });
  await p.goto(URL + '?mode=facile'); await faire(p, REFERENCE); await p.keyboard.press('v'); await p.waitForTimeout(100);
  const l = await p.evaluate(() => window.lus);
  ok(l.length >= 6 && l.every(q => q[1] === 'Installée'), 'lecture : ' + l.length + ' phrases, voix installée seulement');
  ok(l.some(q => q[0].includes('8,11 kilonewtons par mètre')) && l.some(q => q[0].includes('15,7 millimètres à x égale 2,95 mètres')) && /Étape|Outil/.test(l[0][0]), 'lecture : consigne, description, résultat, unités en toutes lettres');
  ok((await texte(p, '#b-lire')) === 'Arrêter la lecture', 'bouton : ' + await texte(p, '#b-lire')); await p.keyboard.press('v'); await p.waitForTimeout(50); ok((await texte(p, '#b-lire')) === 'Lire', 'V arrête la lecture');
  await c.close();
}
// ------------------------------------------------ cas de charges et combinaisons (menu Outils), TP 3
console.log('\nCas de charges et combinaisons');
for (const [nom, adresse, w, h, facile] of [['normal', '', 1366, 768, false], ['facile200', '?mode=facile&taille=200', 1366, 768, true], ['facile_etroit', '?mode=facile&fond=sombre', 800, 1280, true]]) {
  const p = await ouvrir(w, h, adresse), defauts = {};
  const verifier = async n => { await photo(p, prive, 'cas_' + nom + '_' + n); const d = await controler(p, facile); if (d.length) defauts[n] = d; };
  const outils = async () => { await p.click('[data-menu="Outils"]'); await p.click('#menu button:has-text("Cas de charges")'); };
  const message = async () => texte(p, '#message');
  if (await p.locator('#b-nouvelle').isVisible()) await p.click('#b-nouvelle'); else { await p.click('[data-menu="Fichier"]'); await p.click('#menu button:has-text("Nouvelle étude")'); }
  await p.fill('[name=x1]', '4.2'); await p.click('[data-action=ok]');
  await p.click('#g-materiau'); await p.click('[data-code=C24]'); await p.click('[data-action=ok]');
  await p.click('#g-section'); await p.click('[data-forme=rect]'); await p.fill('[name=b]', '75'); await p.fill('[name=h]', '175'); await p.click('[data-action=ok]');
  await p.click('#g-liaisons'); await p.click('[data-outil=appui]'); await noeud(p, 1); await noeud(p, 2); await p.keyboard.press('Escape');
  await outils(); await verifier('01_sans_cas');
  ok(!/\bnull\b/.test(await texte(p, '#boite')), nom + ' : la boîte n’affiche pas « null »');
  await p.click('#creerCas'); await verifier('02_cas_crees');
  ok(await p.locator('#boite .tableCas tbody tr').count() === 2, nom + ' : deux cas, G et Q'); await p.click('[data-action=fermer]');
  const charges = async () => { if (!(await p.locator('[data-outil=uniforme]').isVisible())) await p.click('#g-charges'); await p.click('[data-outil=uniforme]'); };
  await charges(); await p.fill('[name=p1]', '-360'); await p.click('[data-action=ok]');
  ok((await texte(p, '#outil')).includes('dans le cas G'), nom + ' : l’outil dit dans quel cas va la charge'); await noeud(p, 1); await p.keyboard.press('Escape');
  await outils(); await p.check('#boite [name=actif] >> nth=1'); await p.click('[data-action=fermer]');
  await charges(); await p.fill('[name=p1]', '-900'); await p.click('[data-action=ok]'); await noeud(p, 1); await p.keyboard.press('Escape');
  const mQ = await message();
  ok(facile ? /9,9 mm/.test(mQ) : mQ.includes('−9,897 mm'), nom + ' : cas Q seul, ' + mQ.slice(0, 100));
  await outils(); await verifier('03_boite'); if (nom === 'normal') await photo(p, cap, 'L06_cas_boite');
  await p.check('#boite [name=affiche][value=ELS]'); await p.click('[data-action=fermer]');
  const mE = await message();
  ok(mE.includes('ELS caractéristique : G + Q') && (facile ? /13,9 mm/.test(mE) : mE.includes('−13,855 mm')), nom + ' : ELS sans ressaisie, ' + mE.slice(0, 110));
  ok((await texte(p, '#dessin')).includes('Combinaison : ELS caractéristique') && (await texte(p, '#dessin')).includes('1 260 N/m'), nom + ' : le dessin dit que c’est une combinaison et montre −1 260 N/m');
  ok(await p.locator('#dessin .cadreCombinaison').count() === 1, nom + ' : la combinaison est encadrée (pas la couleur seule)');
  await verifier('04_ELS'); if (nom === 'normal') await photo(p, cap, 'L05_cas_ELS');
  await outils(); await p.check('#boite [name=affiche][value=ELU]'); await p.click('[data-action=fermer]');
  const mU = await message();
  ok(facile ? /ELU : 1,35 G \+ 1,5 Q/.test(mU) : mU.includes('10,58 MPa'), nom + ' : ELU, ' + mU.slice(0, 160));
  await voir(p, 'Moment fléchissant'); await verifier('05_ELU_Mf');
  // une charge d'une combinaison ne se modifie pas en cachette
  await voir(p, 'Modèle'); await p.click('#dessin [data-charge]'); ok((await message()).includes('ses charges se modifient dans leur cas'), nom + ' : clic sur une charge de la combinaison');
  // Annuler / Rétablir
  await p.keyboard.press('Control+z'); ok((await message()).includes('ELS caractéristique'), nom + ' : Ctrl+Z revient à l’ELS');
  await p.keyboard.press('Control+y'); ok((await message()).includes('ELU'), nom + ' : Ctrl+Y revient à l’ELU');
  if (facile) {
    if (!(await p.locator('#panneau').isVisible())) await p.click('#b-description');
    ok((await texte(p, '#panneau')).includes('Chargement affiché : ELU : 1,35 G + 1,5 Q.'), nom + ' : la description dit le chargement');
    await verifier('06_description');
  }
  // liste « Chargement » de la barre : même choix sans rouvrir la boîte
  ok(await p.locator('#selChargement').isVisible(), nom + ' : la liste Chargement est dans la barre');
  await p.selectOption('#selChargement', 'ELS'); ok((await message()).includes('ELS caractéristique'), nom + ' : la liste de la barre affiche l’ELS');
  await verifier('07_liste_barre');
  // flèche finale du bois, repliée
  await outils(); ok(!(await p.locator('#resultatFluage').isVisible()), nom + ' : la flèche finale est repliée');
  await p.click('#fluage summary'); ok((await texte(p, '#resultatFluage')).includes(facile ? '18,0' : '18,012 mm'), nom + ' : flèche finale 18,0 mm');
  await verifier('08_fluage'); await p.click('[data-action=fermer]');
  // comparer des sections
  await p.click('[data-menu="Outils"]'); await p.click('#menu button:has-text("Comparer des sections")');
  await p.click('#garderSection'); ok(await p.locator('#tableSections tbody tr').count() === 1, nom + ' : une section gardée');
  ok((await texte(p, '#tableSections')).includes('10,58 MPa'), nom + ' : σ ELU dans le tableau');
  await verifier('09_comparer'); await p.click('[data-action=fermer]');
  // degré d'hyperstaticité dans la barre d'état (texte, pas de couleur)
  ok((await texte(p, '#etat')).includes('isostatique (2 inconnues, 2 équations)'), nom + ' : la barre d’état dit isostatique');
  // poids propre posé alors que G existe : avertissement du double compte, puis Annuler
  if (!(await p.locator('[data-outil=poids_propre]').isVisible())) await p.click('#g-charges');
  await p.click('[data-outil=poids_propre]'); ok((await message()).includes('compté deux fois'), nom + ' : avertissement poids propre déjà dans G');
  await verifier('10_poids_propre'); await p.keyboard.press('Control+z');
  // contrainte admissible du cahier des charges
  await p.click('#g-materiau'); await p.fill('#boite [name=sigmaAdm]', '5'); await verifier('11_admissible_boite'); await p.click('[data-action=ok]');
  ok((await message()).includes('Contrainte admissible dépassée'), nom + ' : contrainte admissible dépassée, ' + (await message()).slice(-80));
  await verifier('12_admissible');
  // flèche admissible L/n : verdict dans la barre, tirets longs avec leur texte sur σ inf et sur la déformée
  await p.click('#g-materiau'); await p.fill('#boite [name=flecheAdm]', '1000'); await p.click('[data-action=ok]');
  ok((await message()).includes('< L/1000') && (await message()).includes('Flèche admissible dépassée'), nom + ' : flèche admissible dépassée, ' + (await message()).slice(-90));
  await voir(p, 'Contrainte, fibre inférieure');
  ok((await p.locator('#gDiagramme .limite').count()) > 0 && (await p.textContent('#gDiagramme')).includes('σ adm'), nom + ' : limite σ adm tracée et écrite sur σ inf');
  await verifier('13_limite_sigma');
  await voir(p, 'Déformée');
  ok((await p.locator('#gDiagramme .limite').count()) > 0 && (await p.textContent('#gDiagramme')).includes('L/1000'), nom + ' : flèche admissible tracée et écrite sur la déformée');
  await verifier('14_limite_fleche');
  Object.entries(defauts).forEach(([n, l]) => ok(false, nom + ' cas ' + n + ' : ' + l.join(' ; ')));
  if (!Object.keys(defauts).length) ok(true, nom + ' : cas de charges, rien de coupé, recouvert ou trop petit');
  await p.context().close();
}
{ // au clavier : menu Outils, boîte, choix de la combinaison
  const p = await ouvrir(1366, 768, '?mode=facile'), T = k => p.keyboard.press(k);
  await p.click('[data-menu="Fichier"]'); await p.click('#menu button:has-text("Exemples")'); await p.click('[data-exemple^="Poutre continue"]');
  await p.evaluate(() => document.querySelector('[data-menu="Outils"]').focus()); await T('ArrowDown');
  ok(await p.evaluate(() => document.activeElement.textContent.startsWith('Cas de charges')), 'clavier : flèche bas ouvre le menu Outils'); await T('Enter');
  ok(await p.evaluate(() => document.activeElement.id === 'creerCas'), 'clavier : le bouton Créer les cas a le focus'); await T('Enter');
  ok(await p.evaluate(() => document.activeElement.id === 'creerCas' || document.querySelector('#boite').contains(document.activeElement)), 'clavier : le focus reste dans la boîte');
  await p.focus('#boite [name=affiche][value=ELU]'); await T('Space');
  ok((await texte(p, '#message')).includes('ELU'), 'clavier : ELU choisi au clavier');
  await T('Escape'); await p.context().close();
}

// ------------------------------------------------ dessins chargés, zoom du navigateur
console.log('\nDessins chargés et zoom');
for (const [nom, adresse, w, h] of [['facile', '?mode=facile', 1366, 768], ['facile200', '?mode=facile&taille=200', 1366, 768], ['normal', '', 1366, 768]]) {
  const p = await ouvrir(w, h, adresse);
  for (const ex of ['Poutre continue', 'Console', 'Étagère']) {
    await p.click('[data-menu="Fichier"]'); await p.click('#menu button:has-text("Exemples")'); await p.click(`[data-exemple^="${ex}"]`);
    for (const v of ['Modèle', 'Moment fléchissant', 'Effort tranchant']) { await voir(p, v); const d = await controler(p, nom !== 'normal'); ok(!d.length, nom + ', ' + ex + ', ' + v + (d.length ? ' : ' + d.join(' ; ') : '')); await photo(p, prive, 'exemple_' + nom + '_' + ex.replace(/[^A-Za-z]/g, '') + '_' + v.replace(/[^A-Za-z]/g, '')); }
  }
  await p.setInputFiles('#fichier', join(racine, 'tests', 'donnees', 'toutes_liaisons.fle')); await p.waitForTimeout(300); await voir(p, 'Modèle');
  const d = await controler(p, nom !== 'normal'); ok(!d.length, nom + ', toutes les liaisons' + (d.length ? ' : ' + d.join(' ; ') : '')); await photo(p, prive, 'exemple_' + nom + '_toutes');
  await p.context().close();
}
for (const [z, w, h] of [[125, 1093, 614], [150, 911, 512], [200, 683, 384]]) { // Ctrl + du navigateur
  const p = await ouvrir(w, h, ''); await p.click('[data-menu="Fichier"]'); await p.click('#menu button:has-text("Exemples")'); await p.click('[data-exemple^="Poutre continue"]'); await voir(p, 'Moment fléchissant');
  const d = await p.evaluate(() => ({ page: document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight, texte: Math.min(...[...document.querySelectorAll('#dessin text')].filter(t => !t.closest('#guide')).map(t => parseFloat(getComputedStyle(t).fontSize))) * document.querySelector('#dessin').clientWidth / document.querySelector('#dessin').viewBox.baseVal.width }));
  ok(d.page && d.texte >= 11, 'zoom du navigateur ' + z + ' % : rien ne dépasse, texte du dessin ' + (d.texte * z / 100).toFixed(1) + ' px à l\'écran'); await photo(p, prive, 'zoom_' + z); await p.context().close();
}
// menu « Modules » : sur chaque page, page ouverte dite en toutes lettres, focus au clavier, chaque lien mène à la bonne page
const PAGES = [['flexion', 'index.html'], ['ossature', 'ossatures.html'], ['ossature3d', 'ossatures_3d.html'], ['section', 'sections.html'], ['ef', 'elements_finis.html'], ['thermique', 'thermique.html'], ['pont', 'pont_thermique.html']];
for (const [i, [, fichier]] of PAGES.entries()) {
  const p = await ouvrir(1366, 768, ''); await p.goto(URL.replace('index.html', fichier));
  const b = p.locator('#menus [data-menu="Modules"]');
  ok((await b.count()) === 1, fichier + ' : menu Modules dans la barre du haut');
  await b.focus(); await p.keyboard.press('Enter');
  const art = (await p.locator('#menu button').allInnerTexts()).map(t => t.trim()), auFocus = await p.evaluate(() => !!(document.activeElement && document.activeElement.closest('#menu')));
  ok(art.length === 9 && art[7] === 'Que veux-tu faire ? (accueil)' && art[8] === 'Visite guidée de cette page' && art.filter(t => t.includes('(page ouverte)')).length === 1 && art[i].includes('(page ouverte)') && auFocus, fichier + ' : 7 pages puis accueil et visite, la page ouverte dite en toutes lettres, focus dans le menu au clavier : ' + art.join(' | '));
  if (i === 0) await photo(p, cap, 'M01_menu_modules');
  const j = (i + 1) % PAGES.length; await p.locator('#menu button').nth(j).click(); await p.waitForLoadState('load');
  ok(p.url().endsWith('/' + PAGES[j][1]), fichier + ' : le lien « ' + art[j] + ' » ouvre ' + PAGES[j][1]);
  await p.context().close();
}
await nav.close();
if (erreursJS.length) console.log('Erreurs JavaScript :', erreursJS);
if (echecs.length || erreursJS.length) { console.log(`\nÉCHEC : ${echecs.length} vérification(s), ${erreursJS.length} erreur(s) JavaScript`); process.exit(1); }
console.log('\nRecette Lecture facilitée : toutes les vérifications sont conformes.');
