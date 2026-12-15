// Zeste 1.0 (PR C) : pages Mentions légales et Confidentialité, liens en bas de chaque écran, phrase sous la connexion,
// « Signaler un problème », aperçu des liens (Open Graph) et captures du manifeste. Sans réseau vers Supabase.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-pages-legales'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(54353);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function page(opt, scheme) {
  const c = await b.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: scheme || 'light' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await c.route('https://*.supabase.co/**', r => r.abort());
  const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.goto('http://localhost:54353/'); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  return p;
}
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const p = await page(MOBILE);

// ---------- Bas de chaque écran ----------
for (const v of ['home', 'catalogue', 'bar', 'lists', 'shop', 'data']) {
  await p.evaluate(v => navView(v), v); await wait(120);
  const l = await p.evaluate(() => [...document.querySelectorAll('#view .legal [data-act="view"]')].map(x => x.dataset.v + ':' + x.textContent));
  ok(l.join('|') === "about:Mentions légales|privacy:Confidentialité|terms:Conditions d'utilisation", `bas de « ${v} » : Mentions légales, Confidentialité et Conditions d'utilisation (${l.join('|')})`);
}
await p.evaluate(() => navView('home')); await p.locator('#view .legal').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/bas-accueil.png' });
await p.click('#view .legal [data-v="about"]'); await wait(200);

// ---------- Mentions légales ----------
let t = await p.textContent('#view');
ok(await p.evaluate(() => UI.view) === 'about' && /^Mentions légales/.test(await p.textContent('h1.view')), 'Mentions légales ouvertes depuis le bas de l\'accueil');
ok(/édité par Noé PERRIER, à titre personnel et non professionnel/.test(t) && /directeur de la publication/.test(t), 'éditeur et directeur de la publication');
ok(await p.locator('#editeur a[href="mailto:contact@zeste-cocktail.fr"]').count() === 1, 'contact de l\'éditeur');
ok(/GitHub, Inc\., 88 Colin P\. Kelly Jr\. Street, San Francisco, CA 94107, États-Unis/.test(t), 'hébergeur du site (LCEN)');
ok(/Supabase, Inc\., serveurs en Irlande \(Union européenne\)/.test(t), 'hébergeur de la base');
ok(/s'adresse aux personnes majeures/.test(t) && /ne vend pas d'alcool/.test(t), 'public majeur, pas de vente');
ok(/L'abus d'alcool est dangereux pour la santé/.test(t) && !(await p.locator('#view .legal').count()), 'mention de santé en tête, pas de bas de page en double');
ok(['Recettes', 'Photos', 'Polices'].every(h => t.includes(h)) && /Durées de conservation|conservation/i.test(t), 'recettes, photos, durées, polices gardées');
ok(!/Avec un compte|Zeste party/.test(t), 'la confidentialité n\'est plus mélangée aux mentions');
ok(await p.evaluate(() => document.querySelector('[data-act="view"][data-v="data"].on') !== null), 'onglet Données marqué actif');
await p.screenshot({ path: OUT + '/mentions-haut.png', fullPage: false });

// ---------- Signaler un problème ----------
const rep = await p.evaluate(() => document.querySelector('.about a[data-report]').href);
const u = new URL(rep), body = decodeURIComponent(u.searchParams.get('body') || ''), subj = u.searchParams.get('subject');
ok(u.protocol === 'mailto:' && u.pathname === 'contact@zeste-cocktail.fr', `e-mail vers contact@ (${u.pathname})`);
ok(subj === 'Zeste : signaler un problème', `objet (${subj})`);
ok(body.includes('Zeste ' + await p.evaluate(() => APP_VERSION)) && /navigateur|appli installée/.test(body) && /écran 390 × 844/.test(body) && body.includes('Chrome'), 'version, mode, écran et navigateur dans l\'e-mail');
ok(!/@|uid|token|noe/i.test(body.replace('contact@zeste-cocktail.fr', '')), 'aucune donnée perso dans l\'e-mail pré-rempli');
await p.evaluate(() => navView('data')); await wait(150);
ok(await p.locator('#view a[data-report]').count() === 1 && await p.locator('#view [data-act="view"][data-v="privacy"]').count() >= 1, 'Données › À propos : Signaler un problème et les deux pages');

// ---------- Phrase sous la connexion ----------
const acc = await p.evaluate(() => document.querySelector('#acc-panel')?.textContent || '');
ok(/L'adresse e-mail sert seulement à la connexion et aux codes de sécurité/.test(acc), 'phrase sous le formulaire de compte');
await p.click('#acc-panel [data-v="privacy"]'); await wait(200);
ok(await p.evaluate(() => UI.view) === 'privacy', 'le lien du formulaire ouvre Confidentialité');

// ---------- Confidentialité ----------
t = await p.textContent('#view');
ok(/^Confidentialité/.test(await p.textContent('h1.view')) && await p.locator('#confidentialite').count() === 1, 'page Confidentialité');
for (const [re, m] of [
  [/aucune publicité et ne dépose aucun cookie/, 'sans pub ni cookie'],
  [/Mesure d'audience[\s\S]*Umami[\s\S]*Union européenne/, 'mesure d\'audience Umami dans l\'UE'],
  [/jamais quelle recette, ni le contenu de l'appli, ni un lien de party/, 'audience : ni recette ni lien'],
  [/L'adresse IP n'est pas conservée/, 'audience : IP non conservée'],
  [/Supabase, GitHub et Umami sont des sociétés américaines/, 'transfert Umami'],
  [/Le compte est facultatif/, 'compte facultatif'],
  [/Noé PERRIER, éditeur de Zeste/, 'responsable'],
  [/Sans compte[\s\S]*restent sur l'appareil/, 'sans compte'],
  [/adresse IP et le type de navigateur/, 'journaux techniques des hébergeurs'],
  [/ces e-mails partent par Brevo/, 'Brevo'],
  [/n'est jamais enregistré en clair/, 'mot de passe'],
  [/Supprimer le compte/, 'suppression du compte'],
  [/48 h après la fin/, 'party 48 h'],
  [/une heure, pour limiter les essais/, 'code erroné 1 h'],
  [/exécution du contrat/, 'base légale contrat'],
  [/intérêt légitime/, 'base légale intérêt légitime'],
  [/Supabase[\s\S]*Irlande/, 'Supabase en Irlande'],
  [/GitHub[\s\S]*États-Unis/, 'GitHub aux États-Unis'],
  [/OVH/, 'OVH'],
  [/clauses contractuelles types/, 'transferts encadrés'],
  [/Aucune donnée n'est vendue/, 'pas de vente'],
  [/jusqu'à la suppression du compte, ou après 2 ans sans utilisation/, 'durée du compte'],
  [/Effacement des comptes inutilisés depuis 2 ans.*obligation légale/, 'base légale de l\'effacement des comptes inutilisés'],
  [/accéder à ses données, les corriger, les effacer, les récupérer, s'opposer/, 'droits'],
  [/sous un mois/, 'délai de réponse'],
]) ok(re.test(t), 'Confidentialité : ' + m);
ok(await p.locator('#view a[href="https://www.cnil.fr/fr/plaintes"][target="_blank"][rel~="noopener"]').count() === 1, 'lien de réclamation CNIL');
ok(!/\btu\b|\bton\b|\btes\b|\bta\b/i.test(t.replace(/\bta\b(?=ble)/g, '')), 'aucun tutoiement');
ok(!(await p.locator('#view .legal').count()), 'pas de bas de page sur Confidentialité');
await p.screenshot({ path: OUT + '/confidentialite-haut.png' });
await p.evaluate(() => document.querySelector('#droits').scrollIntoView()); await p.screenshot({ path: OUT + '/confidentialite-droits.png' });
await p.click('#view [data-act="view"][data-v="about"]'); await wait(150);
ok(await p.evaluate(() => UI.view) === 'about', 'Confidentialité › Mentions légales');
ok(!p.errors.length, 'pas d\'erreur JS ' + p.errors.join(' | '));

// ---------- Thème sombre, grand écran ----------
const d = await page({ viewport: { width: 1360, height: 900 } }, 'dark');
await d.evaluate(() => navView('privacy')); await wait(200); await d.screenshot({ path: OUT + '/confidentialite-ordinateur-sombre.png' });
await d.evaluate(() => navView('about')); await wait(200); await d.screenshot({ path: OUT + '/mentions-ordinateur-sombre.png' });
ok(!d.errors.length, 'pas d\'erreur JS (sombre) ' + d.errors.join(' | '));

// ---------- Aperçu des liens et manifeste ----------
const meta = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('meta[property^="og:"], meta[name^="twitter:"]')].map(m => [m.getAttribute('property') || m.name, m.content])));
ok(meta['og:title'] && meta['og:description'] && meta['og:url'] === 'https://zeste-cocktail.fr/' && meta['og:image'] === 'https://zeste-cocktail.fr/icons/og.png' && meta['twitter:card'] === 'summary_large_image', 'balises Open Graph');
const png = fs.readFileSync(path.join(ROOT, 'icons/og.png'));
ok(png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630 && meta['og:image:width'] === '1200' && meta['og:image:height'] === '630', 'image d\'aperçu 1200 × 630');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')), shots = man.screenshots || [];
ok(shots.some(s => s.form_factor === 'narrow') && shots.some(s => s.form_factor === 'wide'), 'captures téléphone et ordinateur dans le manifeste');
for (const s of shots) {
  const img = await p.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); return i.naturalWidth + 'x' + i.naturalHeight; }, s.src);
  const [w, h] = img.split('x').map(Number);
  ok(img === s.sizes && s.label && Math.max(w, h) / Math.min(w, h) <= 2.3 && (s.form_factor === 'wide') === (w > h), `capture ${s.src} : ${img}, taille déclarée ${s.sizes}`);
}
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
