// Crédits des photos : lien vers le texte de la licence sous la photo, page Mentions sans liste en double.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-credits'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png':'image/png' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(54349);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, serviceWorkers: 'block', locale: 'fr-FR' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
await c.route('https://*.supabase.co/**', r => r.abort());
const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:54349/'); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
// unit: licURL
const u = await p.evaluate(() => ['CC BY 2.0', 'CC BY-SA 4.0', 'CC BY-ND 2.0', 'CC BY-NC-SA 4.0', 'CC0', 'Licence Unsplash', 'Domaine public', '<x>'].map(licURL));
ok(u[0] === 'https://creativecommons.org/licenses/by/2.0/deed.fr', 'by'); ok(u[1].includes('/by-sa/4.0/'), 'sa'); ok(u[2].includes('/by-nd/2.0/'), 'nd'); ok(u[3].includes('/by-nc-sa/4.0/'), 'ncsa');
ok(u[4].includes('zero/1.0'), 'cc0'); ok(u[5] === 'https://unsplash.com/license', 'unsplash'); ok(u[6] === '' && u[7] === '', 'inconnu');
ok(await p.evaluate(() => licHTML('<b>x</b>')) === '&lt;b&gt;x&lt;/b&gt;', 'échappé');
// fiche recette
await p.evaluate(() => openDetail('adonis')); await p.waitForSelector('.photo-credit');
const cr = await p.$$eval('.photo-credit a', as => as.map(a => [a.textContent, a.href, a.rel, a.target]));
ok(cr.length === 2 && cr[1][0] === 'CC BY-SA 4.0' && cr[1][1].endsWith('/by-sa/4.0/deed.fr') && cr[1][2].includes('license') && cr[1][3] === '_blank', 'lien licence');
await p.locator('.photo-credit').first().scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/fiche.png' });
// mentions
await p.evaluate(() => closeSheet && closeSheet()); await new Promise(r => setTimeout(r, 400));
await p.evaluate(() => { UI.view = 'about'; render(); }); await p.waitForSelector('.about');
const ab = await p.evaluate(() => ({ det: !!document.querySelector('.about details.credits'), li: document.querySelectorAll('.about .pstat li').length, txt: [...document.querySelectorAll('.about h2')].find(h => h.textContent === 'Photos')?.parentElement.textContent }));
ok(!ab.det && ab.li === 0 && /créditées sous chaque image/.test(ab.txt), 'mentions');
await p.locator('.about h2:text("Photos")').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/mentions.png' });
ok(!errs.length, 'erreurs JS ' + errs.join(' | '));
console.log(`${pass} OK, ${fail} échec(s)`); await b.close(); web.close(); process.exit(fail ? 1 : 0);
