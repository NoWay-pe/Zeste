// Recadrage de la photo (format en croix) : dézoomer au-delà du minimum raccourcit le portrait (curseur Hauteur, jusqu'à 600 px)
// au lieu de bloquer, sans jamais laisser de vide dans les cadres. Photo d'essai presque carrée (1000 × 960) dessinée dans la page.
// Sans réseau vers Supabase. Captures dans $OUT.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-recadrage'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(54361);
const APP = 'http://localhost:54361/';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESK = { viewport: { width: 1360, height: 900 } };
async function page(opt, scheme = 'dark') {
  const c = await b.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', colorScheme: scheme });
  await c.route('https://*.supabase.co/**', r => r.abort());
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log('erreur JS :', e.message); });
  await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view') && document.querySelector('#view').children.length > 0);
  return p;
}
// Ouvre le formulaire de nouvelle recette puis le recadrage d'une photo w × h (verre stylisé, pied en bas).
const openPhoto = (p, w, h) => p.evaluate(([w, h]) => new Promise(res => {
  document.querySelector('[data-act="new"]').click();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#9aa'; x.fillRect(0, 0, w, h); x.fillStyle = '#eef'; x.beginPath(); x.moveTo(w * .1, h * .2); x.lineTo(w * .9, h * .2); x.lineTo(w * .5, h * .6); x.fill();
  x.fillRect(w * .48, h * .6, w * .04, h * .3); x.fillRect(w * .3, h * .9, w * .4, h * .04); x.fillStyle = '#8c3'; x.beginPath(); x.arc(w * .85, h * .25, w * .12, 0, 7); x.fill();
  openCrop(c.toDataURL('image/png'));
  const t = setInterval(() => { if (CROP.img && CROP.W) { clearInterval(t); setTimeout(res, 50); } }, 20);
}), [w, h]);
const st = p => p.evaluate(() => { const g = cropGeo(), iw = CROP.img.naturalWidth, ih = CROP.img.naturalHeight, w = iw * CROP.s, h = ih * CROP.s;
  return { hr: CROP.hr, ch: +document.querySelector('#crop-ch').value, zoom: +document.querySelector('#crop-zoom').value, bandW: g.bw / CROP.s, iw, ih,
    covers: CROP.x <= g.L + .01 && CROP.x + w >= g.R - .01 && CROP.y <= g.T + .01 && CROP.y + h >= g.B - .01, hint: document.querySelector('#crop-hint').textContent }; });
const slide = (p, v) => p.evaluate(v => { const z = document.querySelector('#crop-zoom'); z.value = v; z.dispatchEvent(new Event('input', { bubbles: true })); }, v);

for (const [name, opt] of [['telephone', PHONE], ['ordinateur', DESK]]) {
  const p = await page(opt);
  await openPhoto(p, 1000, 960);
  let s = await st(p);
  ok(s.hr === 1.25 && s.ch === 1000, `${name} : portrait au plus haut à l'ouverture (${s.hr})`);
  ok(s.covers && Math.abs(s.bandW * 1.25 - 960) < 1, `${name} : ouverture au plus large pour ce portrait (photo entière en hauteur)`);
  ok(s.zoom > .05, `${name} : le curseur n'est pas au bout à l'ouverture (${s.zoom.toFixed(3)}), il reste de quoi dézoomer`);
  ok(/raccourcit le portrait/.test(s.hint) && !/\b(tu|te|ton|ta|tes)\b/i.test(s.hint), `${name} : consigne sans tutoiement`);
  await p.screenshot({ path: `${OUT}/${name}-1-ouverture.png` });
  await slide(p, 0); await wait(80); s = await st(p);
  ok(Math.abs(s.bandW - 1000) < 1, `${name} : curseur à 0 = toute la largeur de la photo dans le paysage (${s.bandW.toFixed(1)})`);
  ok(s.ch < 1000 && s.ch >= 600 && Math.abs(s.hr * 800 - s.ch) < .5, `${name} : Hauteur suit (${s.ch})`);
  ok(s.covers, `${name} : aucun vide après dézoom`);
  ok(s.bandW * s.hr <= 960 + .5, `${name} : le portrait reste dans la photo`);
  await p.screenshot({ path: `${OUT}/${name}-2-dezoom.png` });
  // Rezoomer : la hauteur du portrait reste, le curseur Hauteur peut remonter ensuite.
  await slide(p, .5); s = await st(p);
  ok(s.covers && Math.abs(s.zoom - .5) < .01 && s.ch < 1000, `${name} : rezoom sans changer la hauteur`);
  await p.evaluate(() => { const h = document.querySelector('#crop-ch'); h.value = 1000; h.dispatchEvent(new Event('input', { bubbles: true })); });
  s = await st(p); ok(s.hr === 1.25 && s.covers, `${name} : Hauteur remontée à 1000 à la main`);
  // Molette vers l'arrière, comme sur ordinateur, jusqu'au bout.
  const box = await p.locator('#crop-frame').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let k = 0; k < 40; k++) { await p.mouse.wheel(0, 100); await wait(15); }
  s = await st(p);
  ok(Math.abs(s.bandW - 1000) < 1 && s.covers && s.zoom < .005, `${name} : molette jusqu'au bout = même résultat (${s.bandW.toFixed(1)}, ${s.ch})`);
  // Fichier enregistré : 800 de large, hauteur = curseur Hauteur.
  const out = await p.evaluate(() => new Promise(r => { finishCrop(); const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = sheetState.photo; }));
  ok(out[0] === 800 && out[1] === s.ch, `${name} : fichier ${out.join(' × ')}`);
  // Photo en hauteur (portrait) : rien à raccourcir, le curseur à 0 garde 1000 px.
  await p.evaluate(() => closeSheet && closeSheet());
  await openPhoto(p, 900, 1600); await slide(p, 0); s = await st(p);
  ok(s.ch === 1000 && s.covers && Math.abs(s.bandW - 900) < 1, `${name} : photo en hauteur, portrait gardé à 1000 (${s.ch})`);
  ok(!p.errors.length, `${name} : aucune erreur JS`);
}
await b.close(); web.close();
console.log(`${pass} vérifications réussies, ${fail} échecs`); process.exit(fail ? 1 : 0);
