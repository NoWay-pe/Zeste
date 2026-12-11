// Recherche du catalogue : une recherche qui vise un ingrédient passe dans le filtre des ingrédients, avec la touche Entrée
// comme avec la touche « Rechercher » d'un clavier de téléphone qui ne se signale pas comme Entrée (événement « search »).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(54351);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'fr-FR' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
await c.route('https://*.supabase.co/**', r => r.abort());
const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:54351/'); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
await p.evaluate(() => { UI.view = 'catalogue'; render(); });
const st = () => p.evaluate(() => ({ f: UI.f.ings.join(','), q: UI.q }));
const reset = () => p.evaluate(() => { UI.f.ings = []; UI.q = ''; render(); });
const ING = await p.evaluate(() => Object.keys(S.ings).find(id => ingName(id) === 'Sirop de cannelle'));
ok(!!ING, 'ingrédient Sirop de cannelle présent');
// 1. Touche Entrée d'un clavier physique
await p.fill('#cf-q', 'Sirop de cannelle'); await p.press('#cf-q', 'Enter');
let s = await st(); ok(s.f === ING && s.q === '', 'Entrée ' + JSON.stringify(s)); await reset();
// 2. Clavier Android : keydown « Unidentified » (code 229), puis l'événement « search » du champ
await p.fill('#cf-q', 'Sirop de cannelle');
await p.evaluate(() => { const i = document.querySelector('#cf-q'); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Unidentified', keyCode: 229, bubbles: true })); i.dispatchEvent(new Event('search')); });
s = await st(); ok(s.f === ING && s.q === '', 'search ' + JSON.stringify(s)); await reset();
// 3. Une recherche qui ne vise pas un seul ingrédient reste une recherche
await p.fill('#cf-q', 'cannelle'); await p.press('#cf-q', 'Enter');
s = await st(); ok(s.f === '' && s.q === 'cannelle', 'cannelle ' + JSON.stringify(s)); await reset();
// 4. Croix du champ : « search » sur un champ vide, sans effet
await p.fill('#cf-q', 'x'); await p.fill('#cf-q', ''); await p.evaluate(() => document.querySelector('#cf-q').dispatchEvent(new Event('search')));
s = await st(); ok(s.f === '' && s.q === '', 'champ vidé ' + JSON.stringify(s));
// 5. Entrée puis « search » : un seul ajout au filtre
await p.fill('#cf-q', 'sirop de miel'); await p.press('#cf-q', 'Enter'); await p.evaluate(() => { const i = document.querySelector('#cf-q'); if (i) i.dispatchEvent(new Event('search')); });
s = await st(); ok(s.f.split(',').length === 1 && /miel/.test(s.f) && s.q === '', 'un seul ajout ' + JSON.stringify(s));
ok(!errs.length, 'erreurs JS ' + errs.join(' | '));
console.log(`${pass} OK, ${fail} échec(s)`); await b.close(); web.close(); process.exit(fail ? 1 : 0);
