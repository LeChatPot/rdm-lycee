// Démonstration commentée des six pages, dans Chrome : npm run demo
// (npm run demo -- repetition : sans affichage, pour la contrôler). F8 : pause.
import { chromium } from 'playwright-core';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const visible = process.argv[2] !== 'repetition', T = visible ? 1 : 0.01;
const nav = await chromium.launch({ channel: 'chrome', headless: !visible, args: visible ? ['--start-maximized', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] : [] });
const ctx = await nav.newContext(visible ? { viewport: null } : { viewport: { width: 1366, height: 768 } });
const page = await ctx.newPage(), erreurs = [];
page.on('pageerror', e => erreurs.push(String(e))); page.on('dialog', d => d.accept());
let pause = false;
await page.exposeFunction('demoPause', async () => { pause = !pause; return pause; });
async function att(s) { let t = s * 1000 * T; do { await page.waitForTimeout(Math.min(150, Math.max(1, t))); if (!pause) t -= 150; } while (t > 0 || pause); }
async function ouvrir(f, adresse, garder) {
  await page.goto(pathToFileURL(join(dist, f)).href + (adresse || ''));
  if (!garder) await page.evaluate(() => { localStorage.clear(); });
  await page.reload();
  await page.evaluate(() => {
    const l = document.createElement('div'); l.id = 'demoLegende'; l.popover = 'manual';
    l.style.cssText = 'position:fixed;inset:auto 24px 84px auto;margin:0;max-width:430px;background:#fff;color:#1c2733;border:3px solid #c98a00;padding:12px 16px;font:17px/1.4 Segoe UI,sans-serif;pointer-events:none;z-index:9999';
    const p = document.createElement('div'); p.id = 'demoPointeur'; p.popover = 'manual';
    p.style.cssText = 'position:fixed;inset:auto;margin:0;width:22px;height:22px;border:3px solid #ff8c00;border-radius:50%;background:rgba(255,140,0,.35);padding:0;pointer-events:none;transform:translate(-50%,-50%)';
    document.body.append(l, p);
    document.addEventListener('mousemove', e => { p.style.left = e.clientX + 'px'; p.style.top = e.clientY + 'px'; }, true);
    document.addEventListener('keydown', e => { if (e.key === 'F8') { e.preventDefault(); window.demoPause().then(x => { l.style.borderColor = x ? '#b3261e' : '#c98a00'; }); } }, true);
  });
}
const dessus = () => page.evaluate(() => { for (const id of ['demoLegende', 'demoPointeur']) { const q = document.getElementById(id); if (!q) continue; if (q.matches(':popover-open')) q.hidePopover(); if (id === 'demoPointeur' || q.textContent) q.showPopover(); } });
async function dire(t, s) { await page.evaluate(x => { const l = document.getElementById('demoLegende'); l.textContent = x; }, t); await dessus(); await att(s || 3); }
async function aller(x, y) { await page.mouse.move(x, y, { steps: visible ? 25 : 1 }); await att(0.3); }
async function pointer(e) { await e.scrollIntoViewIfNeeded(); const b = await e.boundingBox(); await aller(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.up(); await dessus(); await att(0.8); }
const clic = (s, i = 0) => pointer(page.locator(s).nth(i));
async function noeud(k) { const b = await page.locator('#dessin .noeud .point').nth(k - 1).boundingBox(); await aller(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.up(); await dessus(); await att(0.8); }
async function taper(nom, v, z = page) { const c = z.locator(`#boite [name="${nom}"]`); await c.focus(); await c.selectText(); await page.keyboard.type(v, { delay: 100 * T }); await att(0.5); }
const ok = () => clic('#boite [data-action=ok]'), fermer = () => clic('#boite [data-action=fermer]');
const bilan = async n => console.log(n + ' : ' + (await page.innerText('#message')).replace(/[\u00a0\u202f\s]+/g, ' '));
const bas = async () => { await page.evaluate(d => document.querySelector('#boite .corps').scrollTo({ top: 99999, behavior: d ? 'smooth' : 'auto' }), visible); await att(2.5); };

// ================= 1. Flexion
await ouvrir('index.html');
await dire('Démonstration complète : les six pages, puis la lecture facilitée. Touche F8 : pause ou reprise (cadre rouge = pause). Sinon, regarde.', 6);
await dire('PAGE 1 – FLEXION. On fait une poutre de 4 m sur deux appuis.', 3);
await clic('#b-nouvelle'); await dire('Nombre de nœuds, puis abscisses. La virgule est acceptée.', 2.5); await taper('titre', 'Poutre'); await taper('x1', '4'); await ok();
await clic('#g-materiau'); await dire('Matériau : acier S235 proposé. Le bois, le béton et l\'aluminium sont aussi là.', 3); await ok();
await clic('#g-section'); await clic('[data-profil="IPE 200"]'); await dire('Section : IPE 200 dans la bibliothèque.', 2); await ok();
await clic('#g-liaisons'); await clic('[data-outil=appui]'); await dire('L\'outil actif est affiché en jaune, avec ce qu\'il attend.', 2.5); await noeud(1); await noeud(2);
await clic('#g-charges'); await clic('[data-outil=uniforme]'); await dire('Comme dans RDM 7 : la valeur d\'abord…', 2.5); await taper('p1', '-6000'); await ok();
await dire('… puis le clic sur le nœud d\'origine. L\'outil rappelle la valeur.', 3); await noeud(1);
await dire('La charge s\'affiche tout de suite, et le calcul est déjà fait : −4,902 mm, L/816.', 4.5); await bilan('Flexion');
await clic('[data-outil=uniforme]'); await taper('p1', '-8000'); await ok(); await noeud(1);
await dire('La même charge reposée : elle est remplacée, jamais doublée.', 4); await bilan('Sans cumul');
await page.keyboard.press('Escape'); await clic('#b-annuler'); await dire('Annuler : on revient à −6000 N/m.', 2.5);
for (const [v, t] of [['deformee', 'La déformée.'], ['T', 'L\'effort tranchant.'], ['Mf', 'Le moment fléchissant : 12 000 N·m, c\'est pL²/8.'], ['sInf', 'La contrainte en fibre inférieure.']]) { await clic('#b-vue-' + v); await dire(t, 2.5); }
await clic('#b-editer'); await dire('Éditer : la notice, imprimable, avec le rapport L/flèche.', 2.5); await bas(); await fermer();
await clic('[data-menu="Affichage"]'); await clic('#menu button:has-text("Comparer deux études")'); await att(1.5);
await dire('Deux études côte à côte. Je change la section de l\'étude B.', 3.5);
const fb = page.frameLocator('iframe[title="Étude B"]');
await pointer(fb.locator('#g-section')); await pointer(fb.locator('[data-profil="IPE 240"]')); await pointer(fb.locator('#boite [data-action=ok]')); await att(0.8);
await dire('En haut, les écarts : la flèche baisse de moitié avec un IPE 240.', 5); console.log('Comparaison : ' + (await page.innerText('#comparaison')).replace(/\s+/g, ' '));
await clic('#quitter-comparaison'); await dire('On quitte : l\'étude A est gardée.', 2.5);
await clic('[data-menu="Fichier"]'); await dire('Menu Fichier : exemples, et fichiers .fle de RDM 7 dans les deux sens.', 4); await clic('#menu button:has-text("Exemples")'); await clic('#boite button:has-text("manuel")'); await clic('#b-vue-Mf'); await dire('Exemple 1 du manuel RDM 7 : mêmes réactions que le manuel.', 4); await bilan('Exemple 1');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple^="Poutre continue"]'); await clic('#b-vue-iso'); await dire('Nouveau : la carte des contraintes. Rouge et bleu, avec les valeurs extrêmes écrites.', 4.5); await bilan('Carte');
await clic('#g-section'); await dire('Nouveau : une section différente par tronçon. Je choisis de quel nœud à quel nœud.', 3.5); await page.selectOption('[name=de]', { index: 1 }); await page.selectOption('[name=a]', { index: 3 }); await clic('[data-forme=rect]'); await taper('h', '90'); await ok(); await clic('#b-vue-modele'); await dire('Chaque partie est nommée sur le dessin.', 3.5); await clic('#b-vue-iso'); await dire('La carte suit : moins de contrainte là où la poutre est plus haute.', 4);
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple^="Poutre sur deux"]'); await clic('[data-menu="Optimiser"]'); await clic('#menu button:has-text("Optimiser")'); await taper('sigma', '100'); await clic('[data-action=calculer]'); await dire('Nouveau : Optimiser. Le plus petit profilé qui convient, et pourquoi celui d\'avant ne convient pas.', 5); await ok(); await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('#boite button:has-text("manuel")'); await clic('#b-vue-Mf');
await clic('#g-section'); await clic('[data-forme=T]'); await dire('Section en T : aile en bas comme dans RDM 7, case à cocher pour la retourner.', 3); await clic('#boite [name=rot]'); await att(1.5); await clic('#boite [data-action=annuler]');
await clic('#g-liaisons'); await clic('[data-outil=supprimer_liaison]'); await dire('Et si l\'élève se trompe ? Je supprime des liaisons.', 2.5); await noeud(1); await noeud(6); await noeud(2); await noeud(3); await dire('Le message dit ce qui manque, aucun résultat faux n\'est affiché.', 4); await bilan('Erreur'); await page.keyboard.press('Escape');

await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple^="Panne de toiture"]');
await dire('Nouveau : la flexion déviée. Une panne de toiture en bois, inclinée de 20°. L\'encart Coupe montre la section penchée.', 5);
await clic('#b-vue-f'); await dire('Flèche totale : 21,5 mm, L/185. La flèche n\'est pas verticale : elle penche de 53°, la panne fléchit de travers.', 6); await bilan('Panne');
await clic('#b-vue-My'); await dire('Deux moments : Mfz, autour de l\'axe fort, et Mfy, autour de l\'axe faible.', 4);
await clic('#b-vue-sDev'); await dire('Contrainte maximale : σ = Mz·y/Iz + My·z/Iy, au coin de la section.', 4.5);
await clic('#g-section'); await dire('L\'inclinaison se règle dans la boîte Section. À 0°, on revient à la flexion plane.', 4); await clic('#boite [data-action=annuler]');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple^="Lisse de bardage"]');
await dire('Une lisse de bardage : le vent est horizontal (⊙ = vers toi). Charge répartie pz.', 4.5); await clic('#b-vue-f'); await dire('Flèche totale : 17,5 mm, L/285.', 3.5); await bilan('Lisse');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple^="Console en cornière"]');
await dire('Une console en cornière, charge verticale. Les axes principaux 1 et 2 sont à 45° : la cornière fléchit de travers.', 5);
await clic('#b-vue-f'); await dire('6,09 mm. Avec Iz seul, comme RDM 7 – Flexion, on trouverait 3,40 mm : 1,8 fois moins.', 5); await bilan('Cornière');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple^="Plancher sur 3"]');
await dire('Nouveau : la charge d’exploitation placée travée par travée. Plancher sur trois travées : g permanente, q variable en tirets.', 5); await bilan('Plancher');
await clic('#b-vue-Mf'); await dire('En tirets, l’enveloppe : le moment le plus grand et le plus petit, en chargeant les bonnes travées.', 5);
await dire('Sur l’appui 2 : −14,13 kN·m en chargeant les travées 1 et 2, au lieu de −12,80 kN·m avec q partout.', 5.5);

// ================= 2. Thermique
await ouvrir('thermique.html');
await dire('PAGE 2 – THERMIQUE. On construit un mur, de l\'intérieur vers l\'extérieur.', 4);
await clic('#b-ambiances'); await dire('Ambiances : températures, humidité, type de paroi. Rsi et Rse sont ceux des Règles Th-Bat.', 3.5); await taper('Te', '-5'); await ok();
for (const [m, e, t] of [['Plaque de plâtre', '13', 'Chaque matériau vient des Règles Th-Bat 2026 ; le paragraphe est affiché.'], ['Laine de roche (40 à 100 kg/m³)', '140', ''], ['Béton plein (2300 à 2600 kg/m³)', '200', '']]) { await clic('#ajouter-A'); await clic(`[data-materiau="${m}"]`); await taper('e', e); if (t) await dire(t, 3); await ok(); }
await dire('R, U, densité de flux et températures, à jour en permanence : U = 0,274.', 4); await bilan('Mur');
await clic('#ajouter-A'); await clic('[data-materiau=parR]'); await taper('e', '15'); await dire('Lame d\'air : R est proposée d\'après l\'épaisseur (0,17). L\'élève peut la remplacer.', 4); await clic('#boite [data-action=annuler]');
await clic('#b-exemples'); await dire('Des exemples prêts à ouvrir.', 2); await clic('[data-exemple="1"]'); await dire('Isolation intérieure ou extérieure, côte à côte : même isolation, mais béton froid ou chaud.', 5); await bilan('A / B');
await clic('#onglet-humidite'); await dire('Humidité : pression de vapeur en bleu, saturation en rouge.', 4); await bilan('Humidité');
await clic('#onglet-confort'); await dire('Confort d\'été : déphasage et amortissement. L\'inertie intérieure passe de 17 à 294.', 5); await bilan('Confort');
await clic('#onglet-comparaison'); await dire('Nouveau : le tableau A / B. La meilleure valeur est encadrée et marquée « meilleur ».', 5);
await clic('#onglet-carbone'); await dire('Carbone : l\'élève saisit la valeur lue sur la fiche INIES. Je clique sur la couche.', 3.5);
for (const [k, i, v] of [[0, 0, '10'], [0, 1, '20'], [0, 2, '30'], [1, 0, '30'], [1, 1, '20'], [1, 2, '15']]) { await pointer(page.locator('table.couches').nth(k).locator('tr').nth(i)); await clic('#menu button:has-text("Modifier")'); await page.evaluate(() => { document.querySelector('.plus').open = true; }); await taper('carbone', v); if (!k && !i) await dire('Valeurs inventées, juste pour la démonstration.', 2.5); await ok(); }
await dire('Total par paroi et comparaison.', 3.5); await bilan('Carbone');
await clic('#b-exemples'); await clic('[data-exemple="2"]'); await clic('#onglet-temperature'); await dire('Ossature bois : les montants sont comptés. Indicatif.', 4);
await clic('#onglet-humidite'); await dire('Sans pare-vapeur, condensation dans la paroi A ; avec pare-vapeur, rien dans la B.', 5); await bilan('Ossature');
await clic('#b-editer'); await dire('La notice détaille chaque calcul et ses sources.', 2.5); await bas(); await fermer();

// ================= 3. Pont thermique
await ouvrir('pont_thermique.html');
await dire('PAGE 3 – PONT THERMIQUE, page refaite. On choisit une liaison type.', 4);
await clic('[data-liaison=plancher]'); await dire('Un plancher dans un mur isolé par l\'intérieur. La coupe, le flux et ψ sont déjà là : 0,884.', 5); await bilan('Plancher');
await clic('[data-cle="e-0-mur-1"]'); await dire('Je tape une épaisseur dans la liste. Le dessin et ψ suivent la frappe.', 3); await page.keyboard.type('200', { delay: 250 * T }); await att(2.5); await page.keyboard.press('Enter'); await bilan('Isolant 200'); await dire('200 mm d\'isolant ne suffisent pas : la chaleur passe par le béton du plancher.', 4);
await clic('#b-annuler'); await clic('#onglet-isothermes'); await dire('Les isothermes.', 3);
await clic('#onglet-flux'); await dire('Où ça fuit : les flèches suivent la chaleur. 62 % des pertes passent par la liaison.', 5); await bilan('Flux');
await clic('#b-ambiances'); await taper('HRi', '75'); await ok(); await clic('#onglet-humidite'); await dire('Humidité : en rouge, la surface où l\'eau se dépose ; la limite d\'humidité est donnée.', 5); await bilan('Humidité');
await clic('#onglet-psi'); await dire('Le calcul de ψ, pas à pas, avec les nombres de la coupe.', 6);
await clic('#onglet-coupe'); await clic('#b-comparer'); await dire('Comparer deux solutions : B est la copie de A, isolant à l\'extérieur. Même échelle.', 5);
for (const [v, t] of [['isothermes', 'Isothermes côte à côte.'], ['flux', 'A fuit par le plancher, B presque pas.'], ['humidite', 'A mouille, B reste sèche.'], ['comparaison', 'Le tableau désigne la meilleure solution, critère par critère.']]) { await clic('#onglet-' + v); await dire(t, 4); } await bilan('A / B');
await clic('#b-comparer'); await clic('#onglet-coupe'); await clic('[data-reprendre="0-mur"]'); await dire('Reprendre une paroi : mur type, mur de la page Thermique, ou fichier.', 4); await clic('[data-mur="4"]'); await dire('Un mur en béton non isolé, par exemple.', 3); await clic('#b-annuler');
for (const [t, s] of [['toiture', 'Une toiture-terrasse.'], ['angle', 'Un angle de mur.'], ['fenetre', 'Une fenêtre : on règle aussi son retrait.']]) { await clic('#b-liaisons'); await clic('[data-liaison=' + t + ']'); await dire(s, 3.5); await bilan(t); }
await clic('#b-libre2'); await dire('Le dessin libre reste là pour les cas particuliers.', 3.5);
await clic('#b-editer'); await dire('La notice : données, ψ détaillé, sources.', 2.5); await bas(); await fermer();

// ================= 4. Ossatures
await ouvrir('ossatures.html');
await dire('PAGE 4 – OSSATURES : portiques, treillis, fermes.', 4);
await clic('#b-nouvelle'); await dire('On part d\'une ossature toute prête, ou d\'un dessin vide.', 3); await clic('[data-modele=portique]'); await ok();
await dire('Un portique : 4 nœuds, 3 poutres, pieds encastrés. Tout reste modifiable.', 3.5);
await clic('#g-charges'); await clic('[data-outil=repartie]'); await dire('Comme dans RDM 7 : la valeur d\'abord. Ici la direction se choisit : verticale, neige, vent…', 4); await taper('q1', '-6000'); await ok();
const surPoutre = async (k, f = 0.4) => { const q = await page.evaluate(([i, t]) => { const l = document.querySelectorAll('#dessin .prisePoutre')[i], m = l.getScreenCTM(), g = n => +l.getAttribute(n), a = new DOMPoint(g('x1') + (g('x2') - g('x1')) * t, g('y1') + (g('y2') - g('y1')) * t).matrixTransform(m); return [a.x, a.y]; }, [k - 1, f]); await aller(...q); await page.mouse.down(); await page.mouse.up(); await dessus(); await att(0.8); };
await surPoutre(2); await page.keyboard.press('Escape'); await clic('#g-charges');
for (const [v, t] of [['deformee', 'La déformée, agrandie.'], ['reactions', 'Les actions de liaison, avec les charges.'], ['N', 'L\'effort normal.'], ['T', 'L\'effort tranchant.'], ['M', 'Le moment fléchissant.'], ['sigma', 'Les contraintes des deux fibres.']]) { await clic('#b-vue-' + v); await dire(t, 2.8); } await bilan('Portique');
await surPoutre(2, 0.3); await dire('Un clic sur une poutre : tous ses résultats, et la valeur en un point.', 4); await fermer();
await clic('#b-vue-modele'); await clic('#g-rotules'); await clic('[data-outil="Tout articuler (treillis)"]'); await dire('Et si tout est articulé ? Le portique bouge : le mouvement possible est dessiné.', 5); await bilan('Mécanisme'); await clic('#b-annuler');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple="1"]'); await clic('#b-vue-N'); await dire('Treillis du manuel RDM 7 : trait plein en traction, tirets en compression. 6278 daN, comme le manuel.', 5.5); await bilan('Treillis E1');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple="3"]'); await dire('Permanentes, neige, vent : trois cas de charges et une combinaison.', 4); await clic('#b-vue-M'); for (const c of ['Neige N', 'Vent V', '1,35 G + 1,5 N']) { await page.selectOption('#chargement', { label: c }); await dessus(); await dire('Chargement : ' + c + '.', 2.8); } await bilan('Combinaison');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple="5"]'); await clic('#b-vue-flambement'); await dire('Nouveau : le flambement. Un poteau encastré en bas : λ = 22,85, longueur de flambement 2 fois la hauteur.', 5); await bilan('Flambement'); await clic('#b-animer'); await dire('L\'animation se lance seulement à la demande.', 4); await clic('#b-animer');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple="6"]'); await clic('#b-vue-modes'); await dire('Nouveau : les modes propres. Première fréquence 8,78 Hz, comme le manuel RDM 7.', 4.5); await bilan('Modes'); await page.selectOption('#choixMode', '2'); await dessus(); await clic('#b-animer'); await dire('Le mode 3, animé.', 4); await clic('#b-animer');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('[data-exemple="3"]');
await clic('#b-editer'); await dire('La notice : données, équilibre, hyperstaticité, efforts.', 2.5); await bas(); await fermer();

// ================= 5. Sections
await ouvrir('sections.html');
await dire('PAGE 5 – SECTIONS : dessiner la section d\'une poutre.', 4);
await clic('[data-forme=T]'); await page.waitForFunction(() => /Constante de torsion/.test(document.querySelector('#resultats').textContent)); await dire('Un T. À droite : aire, centre de gravité G, Iz, Iy, torsion J… tout se calcule seul.', 5); await bilan('Sections');
const ecrireMm = async (cle, v) => { const c = page.locator('[data-cle="' + cle + '"]'); await c.focus(); await c.selectText(); await page.keyboard.type(v, { delay: 100 * T }); await page.keyboard.press('Enter'); await att(1.2); };
await ecrireMm('p-h', '180'); await dire('Je tape 180 dans la hauteur : le dessin et les résultats suivent.', 4);
await clic('#onglet-calcul'); await dire('Calcul de Iz : le théorème de Huygens posé comme au tableau.', 5.5);
await clic('#onglet-contraintes'); await dire('Contraintes : σ dans la section, traction et compression écrites.', 4.5); await ecrireMm('effort-Ty', '20000'); await clic('[data-carte=tau]'); await dire('Cisaillement τ : maximal au niveau de G, nul en haut et en bas. L\'angle vif est signalé.', 5.5);
await clic('#onglet-dessin'); await clic('#b-points'); await ecrireMm('0-2-r', '10'); await ecrireMm('0-7-r', '10'); await dire('Point par point : j\'arrondis les deux angles. Un point se déplace aussi à la souris.', 4.5);
{ const b = await page.locator('#dessin .noeud[data-k="0"][data-i="4"] .point').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2; await aller(x, y); await page.mouse.down(); await page.mouse.move(x + 40, y, { steps: visible ? 25 : 4 }); await page.mouse.up(); await dessus(); await att(2.5); await page.keyboard.press('Control+z'); await att(1); }
await clic('#b-nouvelle'); await ok(); await dire('Nouveau : les sections en plusieurs matériaux.', 3);
await clic('[data-exemple-mixte="2"]'); await dire('Une poutre en béton armé : béton C25/30 et armatures B500. Chaque matière a sa couleur et son motif.', 5); await bilan('Béton armé');
await clic('#onglet-contraintes'); await dire('Béton tendu négligé : on trouve l\'axe neutre ; les aciers du bas reprennent la traction.', 5.5); await bilan('Béton armé, contraintes');
await clic('#onglet-calcul'); await dire('Le calcul à la main : chaque matériau compte n fois son aire (n = E / E de référence).', 5);
await clic('#b-nouvelle'); await ok(); await clic('[data-exemple-mixte="0"]'); await clic('#onglet-contraintes'); await dire('Bois renforcé d\'un plat d\'acier : la contrainte saute au changement de matériau.', 5); await bilan('Bois et acier');
await ecrireMm('effort-Ty', '20000'); await ecrireMm('effort-Mt', '500'); await page.waitForSelector('#torsionMixte', { timeout: 30000 }); await page.locator('#torsionMixte').scrollIntoViewIfNeeded(); await dire('Nouveau : torsion et cisaillement. Chaque matériau a son module G ; l’acier, bien plus raide, reprend le cisaillement.', 6); await bilan('Moise, cisaillement');
await clic('#b-envoyer'); await taper('nom', 'Moise bois acier'); await ok();
await clic('#b-nouvelle'); await ok(); await clic('[data-forme=T]'); await page.waitForFunction(() => /Constante de torsion/.test(document.querySelector('#resultats').textContent)); await ecrireMm('p-h', '180');
await clic('#b-envoyer'); await taper('nom', 'Mon T'); await dire('Utiliser : je la nomme, elle passe dans Flexion et Ossatures.', 3.5); await ok();
await ouvrir('index.html', '', true); await clic('#b-nouvelle'); await taper('x1', '4'); await ok(); await clic('#g-section'); await clic('#boite [data-forme=perso]'); await clic('[data-perso="Mon T"]'); await dire('Dans Flexion : Section, puis Mes sections. Elle est là, avec son croquis.', 4.5); await ok();
await clic('#g-materiau'); await clic('#boite [data-code="C24"]'); await ok(); await clic('#g-section'); await clic('#boite [data-forme=perso]'); await clic('[data-perso="Moise bois acier"]'); await dire('Nouveau : la poutre bois et acier, en flexion déviée.', 3); await ok();
await clic('#g-liaisons'); await clic('[data-outil=encastrement]'); await noeud(1); await page.keyboard.press('Escape');
await clic('#g-charges'); await clic('[data-outil=force]'); await taper('Fy', '-2000'); await taper('Fz', '1000'); await ok(); await noeud(2); await page.keyboard.press('Escape');
await clic('#b-vue-sDev'); await dire('Une force verticale et une horizontale : chaque matériau a sa contrainte, comparée à sa propre résistance (fm,k du bois, fy de l\'acier).', 6); await bilan('Moise déviée');
await clic('[data-menu="Fichier"]'); await clic('#menu button:has-text("Exemples")'); await clic('#boite button:has-text("IPE 200")'); await clic('#b-valeur'); await taper('x', '1'); await dire('L\'inverse marche aussi : à x = 1 m, « Contraintes dans la section ».', 3.5);
{ const [n] = await Promise.all([ctx.waitForEvent('page'), clic('[data-action=versSections]')]); await n.waitForLoadState(); await n.waitForFunction(() => /Contrainte normale/.test(document.querySelector('#message').textContent)); await att(5); console.log('Efforts repris : ' + (await n.innerText('#message')).replace(/\s+/g, ' ')); await n.close(); }

// ================= 6. Éléments finis
await ouvrir('elements_finis.html');
const attendreEf = () => page.waitForFunction(() => /Maillage/.test(document.querySelector('#resultats').textContent));
await dire('PAGE 6 – ÉLÉMENTS FINIS, toute nouvelle : une pièce de forme quelconque.', 4);
await clic('[data-forme=equerre]'); await dire('Une équerre. On suit les étapes, de 1 à 5.', 3);
await clic('[data-etape=liaisons]'); await clic('[data-outil=blocage-xy]'); await dire('Encastrement, puis clic sur le côté du haut.', 2.5);
const surCoteEf = async (cle, f = 0.5) => { const q = await page.evaluate(([s, t]) => { const l = document.querySelector('.priseCote[data-sur="' + s + '"]'), a = l.getPointAtLength(l.getTotalLength() * t).matrixTransform(l.getScreenCTM()); return [a.x, a.y]; }, [cle, f]); await aller(...q); await page.mouse.down(); await page.mouse.up(); await dessus(); await att(0.8); };
await surCoteEf('0-4s'); await page.keyboard.press('Escape'); await clic('[data-etape=charges]'); await clic('[data-outil=charge-repartie]'); await page.fill('[data-outilchamp=Fy]', '-4000'); await dire('La valeur d\'abord : −4 000 N, puis le côté.', 3); await surCoteEf('0-1s'); await page.keyboard.press('Escape'); await attendreEf(); await dire('Calculé. Le maillage s\'est resserré tout seul dans le congé.', 4); await bilan('Équerre');
await clic('#onglet-deformee'); await dire('La déformée, agrandie.', 3); await clic('#onglet-carte'); await dire('Von Mises : le congé est la zone la plus sollicitée.', 4); await clic('#voirMax'); await dire('Voir le maximum de près. La molette zoome aussi.', 3.5); await clic('#b-tout');
await clic('#onglet-coupe'); await clic('#coupeH'); await dire('Coupe : la contrainte le long d\'une ligne.', 4);
await clic('#b-exemples'); await clic('[data-exemple="1"]'); await attendreEf(); await clic('#onglet-carte'); await clic('[data-grandeur=sx]'); await clic('#voirMax'); await dire('Exercice ELA 1 de RDM 7 : au bord du trou, la contrainte triple (30 MPa pour 10) : Kt = 3.', 5); await bilan('ELA 1');
await dire('À droite : le cercle de Mohr du point choisi, et sur le dessin les facettes principales.', 5); await clic('#b-tout'); await clic('#voirDirections'); await dire('Directions principales : trait plein en traction, tirets en compression. Elles contournent le trou.', 5); await clic('#voirDirections');
await clic('#b-exemples'); await clic('[data-exemple="6"]'); await attendreEf(); await clic('#onglet-carte'); await clic('[data-grandeur=T]'); await dire('Pièce de révolution chauffée : température, puis contraintes.', 4);
await clic('#b-exemples'); await clic('[data-exemple="9"]'); await attendreEf(); await dire('Nouveau : la thermique. Un angle de mur en béton, air à 20 °C dedans et 0 °C dehors (convection).', 5); await bilan('Angle de mur');
await clic('#onglet-carte'); await clic('#voirDirections'); await dire('Du froid (bleu) au chaud (orange). Au coin intérieur, le mur est plus froid : pont thermique. Les flèches suivent la chaleur.', 6); await clic('#voirDirections');
await clic('#b-exemples'); await clic('[data-exemple="12"]'); await attendreEf(); await clic('#onglet-carte'); await dire('Régime transitoire, exercice TT L1 de RDM 7 : le curseur fait défiler le temps.', 4);
for (const v of ['5', '20', '60']) { await page.evaluate(k => { const i = document.querySelector('#instant'); i.value = k; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await att(1.2); }
await clic('#b-exemples'); await clic('[data-exemple="16"]'); await attendreEf(); await clic('#onglet-modele'); await dire('Nouveau : une pièce en plusieurs matériaux. Exercice TS L8 : mur en brique, plâtre et isolant, chaque zone avec sa couleur, son motif et sa conductivité.', 6); await bilan('Mur TS L8');
await clic('#onglet-carte'); await dire('17,42 W/m² : entre les bornes exactes, comme la page Pont thermique. Le bord de chaque zone est en tirets.', 5);
await clic('#b-exemples'); await clic('[data-exemple="17"]'); await attendreEf(); await clic('#onglet-modele'); await dire('Nouveau : le rayonnement. Exercice TS NL1 : à gauche l’air (vagues), à droite le four à 500 °C qui rayonne (zigzags).', 5); await clic('#onglet-carte'); await dire('66,29 et 482,9 °C, les valeurs du manuel au centième. Le calcul se refait jusqu’à ce que les températures ne bougent plus.', 5);
await clic('#b-exemples'); await clic('[data-exemple="20"]'); await attendreEf(); await clic('#onglet-carte'); await dire('Nouveau : les modes propres des plaques. Exercice PLA 3 : une plaque libre a d’abord 3 modes de corps rigide, puis ses vraies vibrations.', 5);
for (const v of ['3', '4', '5']) { await page.evaluate(k => { const i = document.querySelector('#mode'); i.value = k; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await att(1.5); }
await clic('#b-exemples'); await clic('[data-exemple="21"]'); await attendreEf(); await clic('#onglet-deformee'); await dire('Nouveau : les modes propres d’une pièce dans son plan. Une console d’acier : premier mode de flexion à 83 Hz.', 5);
for (const v of ['1', '2']) { await page.evaluate(k => { const i = document.querySelector('#mode'); i.value = k; i.dispatchEvent(new Event('input', { bubbles: true })); }, v); await att(1.8); }
await dire('Le mode 3 est un mode de traction-compression : 1 295 hertz, presque c sur 4 L, comme pour une barre.', 5);
await clic('#b-exemples'); await clic('[data-exemple="22"]'); await attendreEf(); await clic('#onglet-modele'); await dire('Nouveau : des zones de toute forme. Ici un cœur arrondi, plus conducteur, dans une gaine ; la chaleur est produite dans toute la matière.', 5); await clic('#onglet-carte'); await dire('214 °C au centre, exactement la solution du cylindre en deux couches.', 4.5);
await clic('#b-exemples'); await clic('[data-exemple="23"]'); await attendreEf(); await clic('#onglet-deformee'); await dire('Nouveau : plusieurs matériaux en élasticité. Un bilame acier-aluminium chauffé de 50 °C se courbe, comme le calcule Timoshenko.', 5); await clic('#onglet-carte'); await dire('Chaque matériau est comparé à sa propre limite ; le bout du collage est signalé comme point singulier.', 4.5);
await clic('#b-exemples'); await clic('[data-exemple="24"]'); await attendreEf(); await clic('#onglet-modele'); await dire('Nouveau : le rayonnement entre les parois d’un trou. Un bloc creux en terre cuite : les parois de l’alvéole rayonnent l’une vers l’autre, et l’air immobile conduit (norme ISO 6946).', 5); await clic('#onglet-carte'); await dire('La flèche traverse l’alvéole : 2,9 watts y passent, deux tiers par rayonnement, un tiers par l’air. Sans l’alvéole qui échange, il ne passerait que 2,4 watts au lieu de 5,3.', 5);
await clic('#b-exemples'); await clic('[data-exemple="14"]'); await attendreEf(); await dire('Nouveau : la plaque en flexion. Une dalle de 4 m sur 4, appuyée sur ses quatre côtés, vue de dessus.', 5); await clic('#onglet-carte'); await dire('Flèche au centre 0,61 mm, comme la formule des tables (série de Navier).', 4.5); await clic('[data-grandeur=Mxx]'); await dire('Les moments : négatifs au milieu (fibre du bas tendue), avec la torsion près des coins.', 4.5);

// ================= 6 bis. Ossatures 3D
await ouvrir('ossatures_3d.html');
await dire('PAGE OSSATURES 3D, toute nouvelle : des poutres dans l\'espace, comme le type « spatiale » de RDM 7.', 4.5);
await clic('#b-exemples2'); await clic('[data-exemple="0"]'); await dire('Un portique de hangar : quatre poteaux HEA 200, traverses IPE 300, neige et vent.', 4.5); await bilan('Hangar 3D');
{ const b = await page.locator('#dessin').boundingBox(), x = b.x + 60, y = b.y + b.height - 140; await aller(x, y); await page.mouse.down(); await page.mouse.move(x + 160, y + 30, { steps: visible ? 30 : 4 }); await page.mouse.up(); await dire('On glisse dans le dessin : la vue tourne. Boutons Dessus, Face, Côté.', 4); }
await clic('#b-dessus'); await att(1.5); await clic('#b-perspective');
await clic('#onglet-deformee'); await dire('La déformée, agrandie : le vent pousse le portique.', 4);
await clic('#onglet-efforts'); await clic('[data-grandeur=MfZ]'); await dire('Moments fléchissants, tracés dans le plan de chaque poutre. Trait plein : positif ; tirets : négatif.', 5);
await clic('[data-grandeur=Mt]'); await dire('La torsion : nouveau en 3D.', 3);
await clic('#onglet-flambement'); await dire('Nouveau : le flambement. λ = 9,1 : il faudrait 9 fois les charges pour que l’ossature devienne instable.', 5); await bilan('Flambement 3D');
await dire('Les traverses chargées par la neige se couchent en tournant : c\'est le déversement.', 4);
await clic('#onglet-modes'); await dire('Et les modes propres : le portique vibre d\'abord de côté, à 6 Hz.', 4); await clic('#animer'); await dire('« Animer la forme », seulement si on le demande.', 4); await clic('#animer'); await bilan('Modes 3D');
await clic('#b-exemples'); await clic('[data-exemple="3"]'); await dire('Exemple 5 du manuel RDM 7 : mêmes moments aux bouts des poutres que RDM 7.', 4.5); await bilan('Exemple 5');
await clic('#b-exemples'); await clic('[data-exemple="7"]'); await dire('Une console avec une masse de 2 kg au bout : les masses ne servent qu\'aux vibrations.', 4.5); await clic('#onglet-modes'); await bilan('Masses D8');
await clic('#b-exemples'); await clic('[data-exemple="5"]'); await clic('#onglet-efforts'); await clic('[data-grandeur=N]'); await dire('Treillis spatial E10 : efforts normaux des barres, et réactions du manuel.', 4.5); await bilan('E10');

// ================= 7. Lecture facilitée
await ouvrir('index.html');
await dire('LECTURE FACILITÉE. Menu Affichage : un seul choix.', 3.5);
await clic('[data-menu="Affichage"]'); await att(1); await clic('#menu button:has-text("Lecture facilitée")'); await dire('Gros texte, contraste fort, traits épais, étapes numérotées, consigne toujours au même endroit.', 5);
await clic('#b-nouvelle'); await taper('x1', '4'); await ok();
await clic('#g-section'); await clic('[data-profil="IPE 200"]'); await ok();
await clic('#g-liaisons'); await clic('[data-outil=appui]'); await dire('Le panneau Description suit chaque geste.', 2.5); await noeud(1); await noeud(2);
await clic('#g-charges'); await clic('[data-outil=uniforme]'); await taper('p1', '-6000'); await ok(); await noeud(1); await page.keyboard.press('Escape');
await dire('Chaque symbole a son nom : A1, A2. La description dit tout en texte.', 5); await bilan('Lecture facilitée');
const resultat = async n => { await clic('#b-voir'); await clic('#menu button:has(span:text-is("' + n + '"))'); };
await resultat('Effort tranchant'); await dire('Effort tranchant : tirets, signes + et − écrits.', 4.5);
await resultat('Moment fléchissant'); await dire('Moment : pointillés. Jamais la couleur seule.', 3.5);
const cb = await page.evaluate(() => { const l = document.querySelector('.courbe'), q = l.getPointAtLength(l.getTotalLength() * 0.3).matrixTransform(l.getScreenCTM()); return [q.x, q.y]; });
await aller(cb[0], cb[1]); await dire('Au survol, l\'infobulle nomme la couleur et l\'élément.', 4);
await clic('#b-loupe'); await aller(cb[0] + 120, cb[1] - 10); await dire('Loupe : trois fois plus grand (touche L).', 4.5); await page.keyboard.press('l');
await clic('#b-lire'); await dire('Lire : la voix du PC lit la consigne, la description et les résultats (touche V).', 9); await page.keyboard.press('v'); await bilan('Voix');
await resultat('Modèle'); await dire('Maintenant sans souris : Tab, flèches, Entrée.', 3);
await page.evaluate(() => document.querySelector('#dessin').focus()); for (const k of ['Home', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'Enter']) { await page.keyboard.press(k); await dessus(); await att(1.4); }
await dire('Le menu du nœud s\'ouvre au clavier ; chaque geste est annoncé au lecteur d\'écran.', 4); await page.keyboard.press('Escape');
await clic('[data-menu="Affichage"]'); await clic('#menu button:has-text("Réglages d")'); await dire('Réglages détaillés. Je passe en 200 %, fond sombre.', 3);
for (const s of ['[name=taille][value="200"]', '[name=fond][value="sombre"]']) { await page.check(s); await dessus(); await att(1); } await ok();
await resultat('Déformée'); await dire('200 % : rien n\'est coupé. À cette taille, Description prend la place du dessin.', 5); await clic('#b-description'); await att(4); await clic('#b-description');
await clic('[data-menu="Affichage"]'); await clic('#menu button:has-text("Réglages par défaut")'); await dire('Réglages par défaut : l\'écran normal revient.', 3.5); await bilan('Retour');
await dire('C\'est fini. La fenêtre reste ouverte : à toi de jouer.', 6);
await page.evaluate(() => { document.getElementById('demoLegende').remove(); document.getElementById('demoPointeur').remove(); });
console.log('Erreurs JavaScript :', erreurs.length, erreurs.join(' | ')); console.log('DEMONSTRATION TERMINEE');
if (visible) await new Promise(q => nav.on('disconnected', q)); else await nav.close();
