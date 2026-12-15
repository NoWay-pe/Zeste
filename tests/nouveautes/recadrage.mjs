// Recadrage de la photo (format en croix) : dézoomer au-delà du minimum ajuste la hauteur du portrait (curseur Hauteur)
// au lieu de bloquer, sans jamais laisser de vide dans les cadres : il raccourcit si sa hauteur limite, il s'élargit jusqu'à la
// largeur du paysage (1067 px de haut) si c'est la largeur du paysage. Photos d'essai dessinées dans la page.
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
  if (!sheetState) document.querySelector('[data-act="new"]').click();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#9aa'; x.fillRect(0, 0, w, h); x.fillStyle = '#eef'; x.beginPath(); x.moveTo(w * .1, h * .2); x.lineTo(w * .9, h * .2); x.lineTo(w * .5, h * .6); x.fill();
  x.fillRect(w * .48, h * .6, w * .04, h * .3); x.fillRect(w * .3, h * .9, w * .4, h * .04); x.fillStyle = '#8c3'; x.beginPath(); x.arc(w * .85, h * .25, w * .12, 0, 7); x.fill();
  openCrop(c.toDataURL('image/png'));
  const t = setInterval(() => { if (CROP.img && CROP.W && CROP.img.naturalWidth === w && CROP.img.naturalHeight === h) { clearInterval(t); setTimeout(res, 50); } }, 20);
}), [w, h]);
const st = p => p.evaluate(() => { const g = cropGeo(), iw = CROP.img.naturalWidth, ih = CROP.img.naturalHeight, w = iw * CROP.s, h = ih * CROP.s;
  return { hr: CROP.hr, ch: +document.querySelector('#crop-ch').value, zoom: +document.querySelector('#crop-zoom').value, bandW: g.bw / CROP.s, iw, ih,
    covers: CROP.x <= g.L + .01 && CROP.x + w >= g.R - .01 && CROP.y <= g.T + .01 && CROP.y + h >= g.B - .01, hint: document.querySelector('#crop-hint').textContent }; });
const slide = (p, v) => p.evaluate(v => { const z = document.querySelector('#crop-zoom'); z.value = v; z.dispatchEvent(new Event('input', { bubbles: true })); }, v);

const toZero = async p => { await slide(p, 0); await wait(80); return st(p); };
const wheelOut = async (p, n = 40) => { const box = await p.locator('#crop-frame').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let k = 0; k < n; k++) { await p.mouse.wheel(0, 100); await wait(15); } return st(p); };
const setH = (p, h) => p.evaluate(h => { const e = document.querySelector('#crop-ch'); e.value = h; e.dispatchEvent(new Event('input', { bubbles: true })); }, h);
const fileSize = p => p.evaluate(() => new Promise(r => { finishCrop(); const i = new Image(); i.onload = () => r([i.width, i.height]); i.src = sheetState.photo; }));
// Largeur de photo visible dans le portrait, en pixels de la photo.
const portraitW = p => p.evaluate(() => cropGeo().pw / CROP.s);

for (const [name, opt] of [['telephone', PHONE], ['ordinateur', DESK]]) {
  const p = await page(opt);
  ok(await p.evaluate(() => document.querySelector('#crop-ch').max) === '1067', `${name} : curseur Hauteur jusqu'à 1067`);

  // 1. Photo en hauteur, comme celle de Noé (900 × 1250) : c'est la largeur du paysage qui limite.
  await openPhoto(p, 900, 1250);
  let s = await st(p);
  ok(s.ch === 1000 && s.covers && Math.abs(s.bandW - 900) < 1, `${name} : en hauteur, ouverture à 1000 px, toute la largeur dans le paysage`);
  ok(Math.abs(await portraitW(p) - 843.75) < 1, `${name} : le portrait ne montre que 94 % de la largeur à l'ouverture`);
  ok(s.zoom > .02, `${name} : le curseur Zoom n'est pas au bout (${s.zoom.toFixed(3)})`);
  ok(/ajuste la hauteur du portrait/.test(s.hint) && !/\b(tu|te|ton|ta|tes)\b/i.test(s.hint), `${name} : consigne sans tutoiement`);
  await p.screenshot({ path: `${OUT}/${name}-1-hauteur-ouverture.png` });
  s = await toZero(p);
  ok(s.ch === 1067 && s.covers && Math.abs(s.bandW - 900) < 1, `${name} : dézoom au bout = portrait à 1067 px, aucun vide (${s.ch})`);
  ok(Math.abs(await portraitW(p) - 900) < 1, `${name} : le portrait montre toute la largeur de la photo`);
  ok(await p.evaluate(() => Math.abs(cropGeo().pw - cropGeo().bw) < .5), `${name} : portrait aussi large que le paysage`);
  await p.screenshot({ path: `${OUT}/${name}-2-hauteur-dezoom.png` });
  let f = await fileSize(p); ok(f[0] === 800 && f[1] === 1067, `${name} : fichier ${f.join(' × ')}`);
  // Molette depuis l'ouverture : même résultat.
  await openPhoto(p, 900, 1250); s = await wheelOut(p);
  ok(s.ch === 1067 && s.covers && s.zoom < .005, `${name} : molette jusqu'au bout = 1067 px (${s.ch}, ${s.zoom.toFixed(3)})`);
  // Rezoomer ne change pas la hauteur ; on peut la redescendre à la main.
  await slide(p, .5); s = await st(p); ok(s.ch === 1067 && s.covers && Math.abs(s.zoom - .5) < .01, `${name} : rezoom sans changer la hauteur`);
  await setH(p, 800); s = await st(p); ok(s.ch === 800 && s.covers, `${name} : Hauteur réglée à la main`);
  s = await toZero(p); ok(s.ch === 1067 && s.covers, `${name} : depuis 800 px, dézoomer remonte le portrait à 1067`);

  // 2. Photo presque carrée (1000 × 960) : c'est la hauteur du portrait qui limite, il raccourcit jusqu'à 768 px.
  await openPhoto(p, 1000, 960); s = await st(p);
  ok(s.ch === 1000 && s.covers && Math.abs(s.bandW * 1.25 - 960) < 1, `${name} : carrée, ouverture photo entière en hauteur`);
  s = await toZero(p);
  ok(s.ch === 768 && s.covers && Math.abs(s.bandW - 1000) < 1, `${name} : carrée, dézoom au bout = 768 px et toute la largeur (${s.ch}, ${s.bandW.toFixed(1)})`);
  await p.screenshot({ path: `${OUT}/${name}-3-carree-dezoom.png` });
  await setH(p, 600); s = await toZero(p);
  ok(s.ch === 768 && s.covers, `${name} : carrée, depuis 600 px, dézoomer remonte à 768 (${s.ch})`);
  f = await fileSize(p); ok(f[0] === 800 && f[1] === 768, `${name} : fichier ${f.join(' × ')}`);

  // 3. Photo large (1600 × 900) : portrait au plus court (600 px).
  await openPhoto(p, 1600, 900); s = await toZero(p);
  ok(s.ch === 600 && s.covers && Math.abs(s.bandW - 1200) < 1, `${name} : large, dézoom au bout = 600 px (${s.ch}, ${s.bandW.toFixed(1)})`);
  // 4. Photo très haute (900 × 1600) : portrait au plus large (1067 px).
  await openPhoto(p, 900, 1600); s = await toZero(p);
  ok(s.ch === 1067 && s.covers && Math.abs(s.bandW - 900) < 1, `${name} : très haute, dézoom au bout = 1067 px (${s.ch})`);
  ok(!p.errors.length, `${name} : aucune erreur JS`);
}
await b.close(); web.close();
console.log(`${pass} vérifications réussies, ${fail} échecs`); process.exit(fail ? 1 : 0);
