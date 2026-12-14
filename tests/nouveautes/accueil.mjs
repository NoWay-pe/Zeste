// Zeste 1.0 (PR D) : accueil des nouveaux venus. Présentation (bienvenue, installation selon l'appareil, grille du bar, compte),
// astuces montrées une fois, rappel d'installation unique, « Revoir la présentation ». Chaque appareil est imité par son user agent
// (et l'appli installée par display-mode). Sans réseau vers Supabase. Captures dans $OUT.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-accueil'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(54354);
const APP = 'http://localhost:54354/';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/27.0 Chrome/125.0.0.0 Mobile Safari/537.36',
  androidFirefox: 'Mozilla/5.0 (Android 15; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  winChrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  winFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  macSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  linuxEdge: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
};
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1360, height: 900 } };
// Appli installée : display-mode standalone imité.
const STANDALONE = () => { const mm = window.matchMedia.bind(window); window.matchMedia = q => /display-mode:\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() { }, removeEventListener() { }, addListener() { }, removeListener() { } } : mm(q); };
async function ctx(name, ua, opt, { standalone = false, scheme = 'light' } = {}) {
  const c = await b.newContext({ ...opt, userAgent: ua, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: scheme });
  await c.route('https://*.supabase.co/**', r => r.abort());
  if (standalone) await c.addInitScript(STANDALONE);
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  return p;
}
const ready = p => p.waitForFunction(() => document.querySelector('#view') && document.querySelector('#view').children.length > 0);
const open = async (p, hash = '') => { await wait(350); await p.goto(APP + hash); await ready(p); await wait(150); };
const intro = p => p.evaluate(() => { const el = document.querySelector('#intro'); return el ? { step: el.dataset.step, t: el.textContent.replace(/\s+/g, ' '), btns: [...el.querySelectorAll('.intro-btns .btn')].map(x => x.textContent.trim()), primary: el.querySelector('.intro-btns .btn.primary')?.textContent.trim() } : null; });
const go = async (p, sel) => { await p.click('#intro ' + sel); await wait(120); };
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const fakePrompt = p => p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); });

// ---------- 1. Android, Chrome : parcours complet ----------
{
  const p = await ctx('android', UA.android, PHONE);
  await open(p);
  let i = await intro(p);
  ok(i && i.step === 'hello' && /Bienvenue dans Zeste/.test(i.t), 'appareil neuf : bienvenue au premier lancement');
  ok(/avec ou sans alcool/.test(i.t) && /personnes majeures/.test(i.t) && /L'abus d'alcool est dangereux pour la santé/.test(i.t), 'bienvenue : sans alcool, majeurs, mention de santé');
  ok(!(await p.locator('#intro [data-act="intro-back"]').count()), 'bienvenue : pas de « Retour » sur la première page');
  ok(i.primary === "Installer l'appli" && i.btns.includes('Continuer dans le navigateur'), `téléphone dans le navigateur : installer d'abord (${i.btns.join(' / ')})`);
  ok(await p.evaluate(() => getComputedStyle(document.querySelector('#intro')).backgroundColor === getComputedStyle(document.body).backgroundColor || document.querySelector('#intro .intro-in').getBoundingClientRect().width >= innerWidth - 1), 'téléphone : plein écran');
  ok(await p.evaluate(() => document.activeElement && document.activeElement.id === 'intro-t'), 'le titre reçoit le focus (lecteur d\'écran)');
  await shot(p, '01-android-bienvenue');
  await go(p, '[data-v="install"]');
  i = await intro(p);
  ok(i.step === 'install' && /menu/.test(i.t) && /Installer l'application/.test(i.t) && /Ajouter à l'écran d'accueil/.test(i.t), 'Android sans fenêtre du système : menu ⋮ › Installer l\'application');
  await go(p, '[data-act="intro-back"]');
  ok((await intro(p)).step === 'hello', '« Retour » depuis l\'installation : la bienvenue');
  await go(p, '[data-v="install"]');
  await fakePrompt(p); await wait(100);
  i = await intro(p);
  ok(/Ce bouton ajoute Zeste à l'écran d'accueil/.test(i.t) && await p.locator('#intro [data-act="install"]').count() === 1, 'fenêtre du système disponible : bouton « Installer Zeste »');
  await shot(p, '02-android-installer');
  await p.click('#intro [data-act="install"]'); await wait(150);
  ok(await p.evaluate(() => window.__prompted) === 1, 'le bouton ouvre la fenêtre d\'installation du système');
  ok(await intro(p) && (await intro(p)).step === 'install', 'la présentation reste ouverte pendant l\'installation');
  await p.evaluate(() => window.dispatchEvent(new Event('appinstalled'))); await wait(150);
  i = await intro(p);
  ok(/Zeste est installée/.test(i.t) && i.btns.includes('Continuer ici'), 'après l\'installation : « Zeste est installée », « Continuer ici »');
  await go(p, '[data-v="bar"]');
  i = await intro(p);
  ok(i.step === 'bar' && /Le bar de la maison/.test(i.t) && /Sélectionner les bouteilles/.test(i.t) && !/toucher/i.test(i.t), 'étape du bar, sans « Toucher »');
  const chips = await p.$$eval('#intro .intro-grid .chip', cs => cs.map(c => c.textContent));
  ok(chips.length === 24, `24 bouteilles et ingrédients courants (${chips.length})`);
  ok(i.primary === 'Passer cette étape' && /\b0 recette réalisable/.test(i.t), `bar vide : « Passer cette étape », 0 recette (${i.t.match(/\d+ recettes? réalisables?/)})`);
  const count = () => p.evaluate(() => +document.querySelector('#intro .intro-count b').textContent);
  for (const id of ['gin', 'citron', 'sirop-sucre', 'eau-gazeuse', 'vermouth-rouge', 'campari']) await go(p, `[data-v="${id}"]`);
  const n = await count();
  const ref = await p.evaluate(() => { const own = ownedSet(); return S.recipes.filter(r => !analyze(r, own).miss.length).length; });
  ok(n > 3 && n === ref, `compteur en direct, égal au catalogue (${n} = ${ref})`);
  ok(await p.evaluate(() => JSON.stringify(S.owned.slice().sort())) === JSON.stringify(['campari', 'citron', 'eau-gazeuse', 'gin', 'sirop-sucre', 'vermouth-rouge']), 'le bar est rempli pour de vrai');
  ok(await p.evaluate(() => !Object.keys(S.fresh || {}).length), 'aucune date d\'ouverture posée depuis la grille');
  ok(await p.getAttribute('#intro [data-v="gin"]', 'aria-pressed') === 'true' && (await intro(p)).primary === 'Continuer', 'case cochée annoncée, bouton « Continuer »');
  await shot(p, '03-android-bar');
  await go(p, '[data-v="campari"]');
  ok(await count() < n && await p.getAttribute('#intro [data-v="campari"]', 'aria-pressed') === 'false', 'décocher fait redescendre le compteur');
  await go(p, '[data-act="intro-back"]'); i = await intro(p);
  ok(i.step === 'install' && /Zeste est installée/.test(i.t), '« Retour » depuis le bar : l\'installation, telle que laissée');
  await go(p, '[data-v="bar"]');
  ok(await count() < n && await p.getAttribute('#intro [data-v="gin"]', 'aria-pressed') === 'true', 'retour au bar : sélection gardée');
  await go(p, '[data-v="account"]');
  await go(p, '[data-act="intro-back"]');
  ok((await intro(p)).step === 'bar' && await p.getAttribute('#intro [data-v="gin"]', 'aria-pressed') === 'true', '« Retour » depuis le compte : le bar, sélection gardée');
  await go(p, '[data-v="account"]');
  i = await intro(p);
  ok(i.step === 'account' && /Facultatif/.test(i.t) && /codes de sécurité/.test(i.t) && i.btns.join('|') === 'Créer un compte ou se connecter|Plus tard', 'étape du compte, facultative');
  await shot(p, '04-android-compte');
  await go(p, '[data-act="intro-account"]'); await wait(200);
  ok(!(await intro(p)) && await p.evaluate(() => UI.view) === 'data' && await p.evaluate(() => document.activeElement && document.activeElement.id === 'acc-email'), '« Créer un compte » : fin de la présentation, champ e-mail prêt');
  ok(await p.evaluate(() => S.intro.done === true && S.intro.opens === 1), 'présentation marquée faite');
  await open(p);
  ok(!(await intro(p)) && await p.evaluate(() => S.intro.opens === 2), 'pas de présentation au lancement suivant');
  // Astuces
  await p.evaluate(() => navView('home')); await wait(150);
  ok(/Zeste party \(le bouton aux deux verres\)/.test(await p.textContent('#view .tip')), 'astuce party sur l\'accueil, à la 2ᵉ ouverture');
  await p.evaluate(() => openDetail('negroni')); await p.waitForSelector('.sheet .tip');
  ok(/« Préparer » affiche la recette en grand/.test(await p.textContent('.sheet .tip')), 'astuce Préparer à la première fiche');
  await shot(p, '05-astuce-preparer');
  await p.click('.sheet [data-act="intro-tip"]'); await wait(100);
  ok(!(await p.locator('.sheet .tip').count()) && await p.evaluate(() => S.intro.tips.prep === 1), '« Compris » retire l\'astuce');
  await p.evaluate(() => { closeSheetRaw(); openDetail('daiquiri'); }); await wait(150);
  ok(!(await p.locator('.sheet .tip').count()), 'astuce Préparer montrée une seule fois');
  await p.evaluate(() => { closeSheetRaw(); navView('catalogue'); }); await wait(150);
  ok(/Les filtres trouvent un cocktail/.test(await p.textContent('#view .tip')), 'astuce filtres au premier passage dans le catalogue');
  await p.click('#view [data-act="intro-tip"]'); await p.evaluate(() => navView('home')); await wait(100);
  await p.click('#view [data-act="intro-tip"]'); await open(p);
  { const tj = await p.evaluate(() => JSON.stringify(S.intro.tips) + ' ' + S.intro.opens + ' ' + document.querySelectorAll('.tip').length); ok(tj.startsWith('{"prep":1,"filters":1,"party":1} ') && tj.endsWith(' 0'), 'astuces vues, gardées après rechargement (' + tj + ')'); }
  // Rappel d'installation : 3ᵉ ouverture, une seule fois.
  ok(await p.evaluate(() => S.intro.opens) === 3 && /Installer Zeste/.test(await p.textContent('#view .note-banner.install')), 'rappel d\'installation à la 3ᵉ ouverture dans le navigateur');
  await p.click('#view .note-banner.install [data-act="intro-install"]'); await wait(150);
  i = await intro(p);
  ok(i.step === 'install' && i.btns.join() === 'Fermer' && !/Passer la présentation/.test(i.t) && !(await p.locator('#intro [data-act="intro-back"]').count()), '« Comment faire » : la fenêtre d\'installation seule, sans « Retour »');
  await p.keyboard.press('Escape'); await wait(100);
  ok(!(await intro(p)), 'Échap ferme la fenêtre d\'installation');
  await p.click('#view .note-banner.install [data-act="install-later"]'); await open(p); await open(p);
  ok(!(await p.locator('#view .note-banner.install').count()), '« Plus tard » : plus jamais de rappel');
  // Revoir la présentation
  await p.evaluate(() => navView('data')); await wait(100);
  await p.click('#view [data-act="intro-replay"]'); await wait(150);
  i = await intro(p);
  ok(i && i.step === 'hello' && await p.evaluate(() => !S.intro.done && !Object.keys(S.intro.tips).length && !S.installDismissed), 'Revoir la présentation : tout est remis à zéro');
  await go(p, '[data-act="intro-done"]');
  ok(!(await intro(p)) && await p.evaluate(() => S.intro.done && UI.view === 'home'), '« Passer la présentation »');
  ok(await p.evaluate(() => S.owned.length) === 5, 'le bar choisi pendant la présentation est gardé');
  // Tout effacer garde la présentation faite.
  await p.evaluate(() => navView('data')); await p.click('[data-act="reset"]'); await p.click('[data-act="reset"]'); await open(p);
  ok(!(await intro(p)) && await p.evaluate(() => S.owned.length === 0 && S.intro.done), '« Tout effacer » ne relance pas la présentation');
  ok(!p.errors.length, 'pas d\'erreur JS (Android) ' + p.errors.join(' | '));
  await p.context().close();
}

// ---------- 2. Installer selon l'appareil ----------
const cases = [
  ['iphone', UA.iphone, PHONE, [/Partager/, /en bas de l'écran/, /Sur l'écran d'accueil/, /Ouvrir comme app web/, /ne voit pas les données saisies dans le navigateur/], "Installer l'appli"],
  ['iphone-chrome', UA.iphoneChrome, PHONE, [/le bouton Partager .*du navigateur/, /Sur l'écran d'accueil/, /ne voit pas les données/], "Installer l'appli"],
  ['samsung', UA.samsung, PHONE, [/Samsung Internet/, /Chrome/, /Play Protect/], "Installer l'appli"],
  ['android-firefox', UA.androidFirefox, PHONE, [/menu/, /Ajouter à l'écran d'accueil/], "Installer l'appli"],
  ['windows-chrome', UA.winChrome, DESK, [/barre d'adresse/, /Installer Zeste/], 'Commencer'],
  ['windows-firefox', UA.winFirefox, DESK, [/Firefox n'installe pas les applis web/, /Chrome ou Edge/], 'Commencer'],
  ['mac-safari', UA.macSafari, DESK, [/Fichier/, /Ajouter au Dock/], 'Commencer'],
  ['linux-edge', UA.linuxEdge, DESK, [/Installer cette application/], 'Commencer'],
];
for (const [name, ua, opt, res, first] of cases) {
  const p = await ctx(name, ua, opt);
  await open(p);
  let i = await intro(p);
  ok(i && i.primary === first, `${name} : premier bouton « ${first} » (${i && i.primary})`);
  await go(p, '[data-v="install"]'); i = await intro(p);
  for (const re of res) ok(re.test(i.t), `${name} : ${re}`);
  if (opt === DESK) {
    const box = await p.evaluate(() => { const r = document.querySelector('#intro .intro-in').getBoundingClientRect(); return { w: r.width, h: r.height, bg: getComputedStyle(document.querySelector('#intro')).backgroundColor }; });
    ok(box.w <= 560 && box.h < 900 && /rgba?\(0, 0, 0/.test(box.bg), `${name} : fenêtre au centre sur ordinateur (${Math.round(box.w)} × ${Math.round(box.h)})`);
  }
  await shot(p, `10-${name}-installer`);
  if (opt === DESK) {
    await go(p, '[data-v="bar"]'); i = await intro(p);
    ok(i.step === 'bar' && !/toucher/i.test(i.t) && /Sélectionner/.test(i.t), `${name} : bar sans « Toucher » sur ordinateur`);
    await go(p, '[data-act="intro-back"]');
    ok((await intro(p)).step === 'install', `${name} : « Retour » depuis le bar`);
  }
  if (name === 'windows-firefox') {
    await go(p, '[data-act="intro-done"]'); await open(p); await open(p); await open(p);
    ok(!(await p.locator('#view .note-banner.install').count()), 'Firefox sur ordinateur : pas de rappel d\'installation');
  }
  ok(!p.errors.length, `pas d'erreur JS (${name}) ` + p.errors.join(' | '));
  await p.context().close();
}

// ---------- 3. Appli installée (iPhone) : pas d'étape d'installation, ni de rappel ----------
{
  const p = await ctx('iphone-appli', UA.iphone, PHONE, { standalone: true, scheme: 'dark' });
  await open(p);
  let i = await intro(p);
  ok(i && i.btns.join() === 'Commencer' && (await p.$$eval('#intro .intro-dots span', s => s.length)) === 3, 'appli installée : « Commencer », 3 étapes');
  await shot(p, '20-iphone-appli-sombre');
  await go(p, '[data-v="bar"]');
  await go(p, '[data-act="intro-back"]');
  ok((await intro(p)).step === 'hello', 'appli installée : « Retour » depuis le bar ramène à la bienvenue');
  await go(p, '[data-v="bar"]'); await go(p, '[data-v="gin"]'); await go(p, '[data-v="tonic"]'); await shot(p, '21-iphone-appli-bar-sombre');
  await go(p, '[data-v="account"]'); await go(p, '[data-act="intro-done"]');
  ok(!(await intro(p)) && await p.evaluate(() => UI.view === 'home' && S.owned.length === 2), '« Plus tard » sur le compte : accueil, bar gardé');
  await open(p); await open(p); await open(p);
  ok(!(await p.locator('#view .note-banner.install').count()), 'appli installée : jamais de rappel d\'installation');
  ok(/Zeste est installée/.test(await p.evaluate(() => installHow().html)), 'Données › Appli : « Zeste est installée »');
  ok(!p.errors.length, 'pas d\'erreur JS (appli installée) ' + p.errors.join(' | '));
  await p.context().close();
}

// ---------- 4. Quand ne pas montrer la présentation ----------
{
  const p = await ctx('liens', UA.android, PHONE);
  await open(p, '#/recette/negroni');
  ok(!(await intro(p)) && await p.evaluate(() => sheetState && sheetState.id === 'negroni'), 'lien de recette : la fiche, sans présentation');
  ok(await p.evaluate(() => !S.intro.done), '… présentation gardée pour plus tard');
  await open(p, '#/party/AAAAAAAAAAAAAAAAAAAAAA');
  ok(!(await intro(p)), 'lien d\'invitation à une party : pas de présentation');
  await p.evaluate(() => history.replaceState(null, '')); await open(p); // nouveau lancement (sans fiche rouverte par l'historique)
  ok((await intro(p))?.step === 'hello', 'lancement suivant : la présentation');
  await p.context().close();
  // Appareil déjà utilisé (mise à jour) : ni présentation ni astuces.
  const q = await ctx('ancien', UA.android, PHONE);
  await q.goto(APP); await q.evaluate(() => localStorage.setItem('zeste.intro', 'off')); await q.reload(); await ready(q);
  await q.evaluate(async () => { clearTimeout(saveT); const d = realS(); d.owned = ['gin', 'tonic']; delete d.intro; await idbSet('state', d); localStorage.removeItem('zeste.intro'); });
  await open(q);
  ok(!(await intro(q)) && await q.evaluate(() => S.intro.done && S.intro.tips.prep === 1 && S.intro.tips.party === 1), 'appareil déjà utilisé : ni présentation ni astuces');
  await q.evaluate(() => openDetail('negroni')); await wait(100);
  ok(!(await q.locator('.tip').count()), 'aucune astuce sur un appareil déjà utilisé');
  ok(!p.errors.length && !q.errors.length, 'pas d\'erreur JS (liens, ancien appareil) ' + [...p.errors, ...q.errors].join(' | '));
  await q.context().close();
}

// ---------- 5. Clavier sur ordinateur ----------
{
  const p = await ctx('clavier', UA.winChrome, DESK);
  await open(p);
  await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
  const f = await p.evaluate(() => document.activeElement && document.activeElement.closest('#intro') ? document.activeElement.textContent.trim() : '');
  ok(!!f, `le clavier reste dans la présentation (${f})`);
  await p.focus('#intro [data-v="bar"]'); await p.keyboard.press('Enter'); await wait(120);
  ok((await intro(p)).step === 'bar', 'Entrée valide le bouton');
  await p.focus('#intro [data-v="gin"]'); await p.keyboard.press('Space'); await wait(120);
  ok(await p.evaluate(() => S.owned.includes('gin')), 'Espace coche une bouteille');
  await shot(p, '30-ordinateur-bar');
  await p.context().close();
}
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
