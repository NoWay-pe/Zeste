// Captures d'écran de la fenêtre « Installer » (champ screenshots de manifest.webmanifest), à refaire quand l'appli change d'allure.
// L'appli est servie en local telle qu'en version publique (PUBLIC_RELEASE à true : seules les photos validées), avec l'ancien jeu
// d'essai pour remplir le bar, à 18 h 30 un samedi. Photos sans crédit à afficher seulement. Sans réseau vers Supabase (catalogue de secours data.js).
// PLAYWRIGHT=/chemin/vers/node_modules/playwright node scripts/captures-manifeste.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { withExample } from '../tests/nouveautes/exemple.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.join(ROOT, 'icons/captures');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' });
  if (u === '/data.js') { s.end(fs.readFileSync(f, 'utf8').replace('const PUBLIC_RELEASE = false;', 'const PUBLIC_RELEASE = true;')); return; }
  fs.createReadStream(f).pipe(s);
}).listen(54352);
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function page(opt) {
  const c = await b.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: 'light' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await c.route('https://*.supabase.co/**', r => r.abort());
  await c.clock.setFixedTime(new Date('2026-12-12T18:30:00+01:00'));
  const p = await c.newPage(); await p.goto('http://localhost:54352/');
  await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  await withExample(p);
  // Sous la fenêtre « Installer », une photo n'a pas de crédit : seules celles qui n'en demandent pas sont gardées (faites pour
  // Zeste, licence Unsplash) ; les photos sous licence Creative Commons reviennent à l'illustration du verre.
  await p.evaluate(() => { S.recipes.forEach(r => { const c = PHOTO_CREDITS[r.id]; if (c && c.lic !== 'Licence Unsplash') r.photo = ''; }); S.installDismissed = true; save(); render(); });
  return p;
}
const settle = async p => { await p.evaluate(() => document.fonts.ready); await p.waitForFunction(() => [...document.images].filter(i => { const r = i.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; }).every(i => i.complete)); await new Promise(r => setTimeout(r, 400)); };
const shot = async (p, n) => { await settle(p); await p.screenshot({ path: path.join(OUT, n + '.jpg'), type: 'jpeg', quality: 82 }); console.log(n); };
const phone = await page({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await shot(phone, 'telephone-accueil');
await phone.evaluate(() => { UI.avail = 'can'; navView('catalogue'); }); await shot(phone, 'telephone-catalogue');
await phone.evaluate(() => openDetail('daiquiri')); await shot(phone, 'telephone-fiche');
await phone.evaluate(() => { closeSheetRaw(); navView('bar'); }); await shot(phone, 'telephone-bar');
const wide = await page({ viewport: { width: 1360, height: 850 } });
await shot(wide, 'ordinateur-accueil');
await wide.evaluate(() => navView('catalogue')); await shot(wide, 'ordinateur-catalogue');
await b.close(); web.close();
