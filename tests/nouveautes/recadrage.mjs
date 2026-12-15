// Recadrage de la photo (format en croix) : dézoomer au-delà du minimum raccourcit le portrait (curseur Hauteur, jusqu'à 600 px)
// quand c'est la hauteur qui limite ; le portrait reste toujours couvert, les côtés du paysage hors de la photo prennent la couleur
// de son bord (aperçu et fichier). Photos d'essai dessinées dans la page : presque carrée (1000 × 960) et en hauteur (900 × 1250).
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
// Ouvre le formulaire de nouvelle recette puis le recadrage d'une photo w × h (verre stylisé, pied en bas,
// colonne de gauche rouge et colonne de droite bleue sur 1/32 de la largeur, pour reconnaître la couleur des côtés).
const openPhoto = (p, w, h) => p.evaluate(([w, h]) => new Promise(res => {
  if (!sheetState) document.querySelector('[data-act="new"]').click();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  x.fillStyle = '#9aa'; x.fillRect(0, 0, w, h); x.fillStyle = '#d00'; x.fillRect(0, 0, w / 32, h); x.fillStyle = '#00d'; x.fillRect(w - w / 32, 0, w / 32, h);
  x.fillStyle = '#eef'; x.beginPath(); x.moveTo(w * .05, h * .2); x.lineTo(w * .95, h * .2); x.lineTo(w * .5, h * .6); x.fill();
  x.fillRect(w * .48, h * .6, w * .04, h * .3); x.fillRect(w * .3, h * .9, w * .4, h * .04);
  openCrop(c.toDataURL('image/png'));
  const t = setInterval(() => { if (CROP.img && CROP.W && CROP.img.naturalWidth === w) { clearInterval(t); setTimeout(res, 80); } }, 20);
}), [w, h]);
const st = p => p.evaluate(() => { const g = cropGeo(), iw = CROP.img.naturalWidth, ih = CROP.img.naturalHeight, w = iw * CROP.s, h = ih * CROP.s;
  const pl = CROP.W / 2 + g.dx - g.pw / 2, pr = pl + g.pw;
  return { hr: CROP.hr, ch: +document.querySelector('#crop-ch').value, zoom: +document.querySelector('#crop-zoom').value, bandW: g.bw / CROP.s, iw, ih,
    portrait: CROP.x <= pl + .01 && CROP.x + w >= pr - .01 && CROP.y <= g.T + .01 && CROP.y + h >= g.B - .01,
    band: CROP.x <= g.L + .01 && CROP.x + w >= g.R - .01, inBand: CROP.x >= g.L - .01 && CROP.x + w <= g.R + .01,
    sides: document.querySelectorAll('#crop-ov > rect:not([stroke])').length, edges: CROP.edges, hint: document.querySelector('#crop-hint').textContent }; });
const slide = (p, v) => p.evaluate(v => { const z = document.querySelector('#crop-zoom'); z.value = v; z.dispatchEvent(new Event('input', { bubbles: true })); }, v);
// Valide le recadrage et lit le fichier : taille et couleur de quelques points (x, y en pixels du fichier).
const finish = (p, pts) => p.evaluate(pts => new Promise(r => { finishCrop(); const i = new Image(); i.onload = () => {
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
  r({ w: i.width, h: i.height, px: pts.map(([a, b]) => [...x.getImageData(a, b, 1, 1).data.slice(0, 3)]) }); }; i.src = sheetState.photo; }), pts);
const red = c => c[0] > 170 && c[1] < 60 && c[2] < 60, blue = c => c[2] > 170 && c[0] < 60 && c[1] < 60;

for (const [name, opt] of [['telephone', PHONE], ['ordinateur', DESK]]) {
  const p = await page(opt);
  // Photo presque carrée : c'est la hauteur du portrait qui limite.
  await openPhoto(p, 1000, 960);
  let s = await st(p);
  ok(s.hr === 1.25 && s.ch === 1000, `${name} : portrait au plus haut à l'ouverture (${s.hr})`);
  ok(s.portrait && s.band && Math.abs(s.bandW * 1.25 - 960) < 1, `${name} : ouverture sans côté rempli, photo entière en hauteur`);
  ok(s.zoom > .05, `${name} : le curseur n'est pas au bout à l'ouverture (${s.zoom.toFixed(3)})`);
  ok(/raccourcit le portrait/.test(s.hint) && /couleur de son bord/.test(s.hint) && !/\b(tu|te|ton|ta|tes)\b/i.test(s.hint), `${name} : consigne sans tutoiement`);
  ok(red(s.edges[0].match(/\d+/g).map(Number)) && blue(s.edges[1].match(/\d+/g).map(Number)), `${name} : couleurs des bords lues (${s.edges})`);
  await p.screenshot({ path: `${OUT}/${name}-1-carree-ouverture.png` });
  await slide(p, 0); await wait(80); s = await st(p);
  ok(s.ch === 600 && Math.abs(s.bandW - 1280) < 1, `${name} : curseur à 0 = portrait à 600 et toute la hauteur dedans (${s.ch}, ${s.bandW.toFixed(1)})`);
  ok(s.portrait && !s.band && s.inBand && s.sides === 2, `${name} : portrait couvert, deux côtés de couleur unie`);
  await p.screenshot({ path: `${OUT}/${name}-2-carree-dezoom.png` });
  // Rezoomer : la hauteur du portrait reste, le curseur Hauteur peut remonter ensuite.
  await slide(p, .5); s = await st(p);
  ok(s.portrait && s.band && s.sides === 0 && Math.abs(s.zoom - .5) < .01 && s.ch === 600, `${name} : rezoom sans changer la hauteur, plus de côté rempli`);
  await p.evaluate(() => { const h = document.querySelector('#crop-ch'); h.value = 1000; h.dispatchEvent(new Event('input', { bubbles: true })); });
  s = await st(p); ok(s.hr === 1.25 && s.portrait, `${name} : Hauteur remontée à 1000 à la main`);
  // Molette vers l'arrière, comme sur ordinateur, jusqu'au bout.
  const box = await p.locator('#crop-frame').boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  for (let k = 0; k < 40; k++) { await p.mouse.wheel(0, 100); await wait(15); }
  s = await st(p);
  ok(Math.abs(s.bandW - 1280) < 1 && s.ch === 600 && s.portrait && s.zoom < .005, `${name} : molette jusqu'au bout = même résultat (${s.bandW.toFixed(1)}, ${s.ch})`);
  // Fichier : 800 × 600, côtés rouge à gauche et bleu à droite (140 px de photo sur 1280 = 87 px du fichier), milieu = photo.
  let out = await finish(p, [[20, 300], [780, 300], [400, 300]]);
  ok(out.w === 800 && out.h === 600, `${name} : fichier ${out.w} × ${out.h}`);
  ok(red(out.px[0]) && blue(out.px[1]) && !red(out.px[2]) && !blue(out.px[2]), `${name} : côtés du fichier de la couleur des bords (${JSON.stringify(out.px)})`);

  // Photo en hauteur (comme celle de Noé) : c'est la largeur qui limite, le portrait garde ses 1000 px.
  await openPhoto(p, 900, 1250); s = await st(p);
  ok(s.ch === 1000 && s.band && s.sides === 0 && Math.abs(s.bandW - 900) < 1, `${name} : photo en hauteur, ouverture sur toute la largeur du paysage (${s.bandW.toFixed(1)})`);
  await p.screenshot({ path: `${OUT}/${name}-3-hauteur-ouverture.png` });
  await slide(p, 0); s = await st(p);
  ok(s.ch === 1000 && s.portrait && Math.abs(s.bandW - 960) < 1 && s.sides === 2, `${name} : dézoom au bout = toute la largeur dans le portrait (${s.bandW.toFixed(1)}, ${s.ch})`);
  await p.screenshot({ path: `${OUT}/${name}-4-hauteur-dezoom.png` });
  // Glisser la photo loin à droite : elle s'arrête quand le portrait touche son bord.
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.mouse.move(box.x + box.width - 5, box.y + box.height / 2, { steps: 5 }); await p.mouse.up();
  s = await st(p); ok(s.portrait && s.inBand, `${name} : glisser ne découvre jamais le portrait`);
  out = await finish(p, [[10, 500], [790, 500]]);
  ok(out.w === 800 && out.h === 1000 && red(out.px[0]) && blue(out.px[1]), `${name} : fichier ${out.w} × ${out.h}, côtés colorés (${JSON.stringify(out.px)})`);
  ok(!p.errors.length, `${name} : aucune erreur JS`);
}
await b.close(); web.close();
console.log(`${pass} vérifications réussies, ${fail} échecs`); process.exit(fail ? 1 : 0);
