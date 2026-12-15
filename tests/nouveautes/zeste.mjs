// Unité « Zeste » et majuscule de « Zeste » dans les textes, en situation : l'appli servie en local, dans Chrome (Playwright).
// Sans réseau vers Supabase (catalogue de secours data.js). Captures d'écran dans $OUT (défaut /tmp/zeste-unite).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { withExample } from './exemple.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = process.env.OUT || '/tmp/zeste-unite', WEB_PORT = +(process.env.WEB_PORT || 54351);
fs.mkdirSync(OUT, { recursive: true });

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
}).listen(WEB_PORT);
const APP = `http://localhost:${WEB_PORT}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1360, height: 900 } };
async function page(name, opt, scheme) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: scheme || 'light' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  await c.route('https://*.supabase.co/**', r => r.abort());
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  await withExample(p);
  return p;
}
const shot = async (p, n, sel) => { await p.evaluate(s => { const t = document.querySelector('#toast'); if (t) t.hidden = true; const e = s && document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel || null); await p.waitForTimeout(150); return p.screenshot({ path: path.join(OUT, n + '.png') }); };
const wait = ms => new Promise(r => setTimeout(r, ms));

// ---------- règles de texte ----------
const m = await page('téléphone', MOBILE);
const rules = await m.evaluate(() => ({
  a: zZ('Exprimer un zeste d’orange au-dessus du verre.'), b: zZ('Des zestes de citron'), c: zZ('Zester le citron avec un zesteur'),
  d: zZ('Garniture zestée'), e: zZ('Mon année Zeste'), f: zDe('Pamplemousse'), g: zDe('Orange'), h: zDe('Citron jaune'), i: zDe('Yuzu'), j: zDe('IPA'),
  q1: fmtQty({ qty: 1, unit: 'zeste' }), q2: fmtQty({ qty: 2, unit: 'zeste' }), q3: fmtQty({ qty: 1, unit: 'zeste' }, 1.6), q4: fmtQty({ qty: 1, unit: 'zeste' }, .4),
  f1: fitQ(1, 'zeste', 1.3), f2: fitQ(1, 'zeste', .3), f3: fitQ(2, 'zeste', 1.5),
  opt: [...document.createRange().createContextualFragment(`<select>${opts(UNITS, 'zeste')}</select>`).querySelector('select').options].find(o => o.selected).textContent
}));
ok(rules.a === 'Exprimer un Zeste d’orange au-dessus du verre.', 'majuscule dans une étape : ' + rules.a);
ok(rules.b === 'Des Zestes de citron', 'pluriel : ' + rules.b);
ok(rules.c === 'Zester le citron avec un zesteur', 'verbe et ustensile intacts : ' + rules.c);
ok(rules.d === 'Garniture zestée', 'mot plus long intact : ' + rules.d);
ok(rules.e === 'Mon année Zeste', 'nom de l\'appli intact');
ok(rules.f === 'de pamplemousse' && rules.g === "d'orange" && rules.h === 'de citron jaune' && rules.i === 'de yuzu' && rules.j === "d'IPA", 'de / d\' : ' + [rules.f, rules.g, rules.h, rules.i, rules.j].join(' | '));
ok(rules.q1 === '1 Zeste' && rules.q2 === '2 Zestes', 'quantité affichée : ' + rules.q1 + ' / ' + rules.q2);
ok(rules.q3 === '2 Zestes' && rules.q4 === '1 Zeste', 'jamais de demi-Zeste en multipliant : ' + rules.q3 + ' / ' + rules.q4);
ok(rules.f1 === 1 && rules.f2 === 1 && rules.f3 === 3, 'ajustement au verre entier, au moins 1 : ' + [rules.f1, rules.f2, rules.f3]);
ok(rules.opt === 'Zeste', 'unité proposée dans le formulaire : ' + rules.opt);

// ---------- recette saisie dans le formulaire ----------
await m.evaluate(() => openForm());
await m.waitForSelector('#rf-name');
await m.fill('#rf-name', 'Paloma de test');
const rows = m.locator('#frows .frow');
await rows.nth(0).locator('.f-ing').fill('Tequila blanco'); await rows.nth(0).locator('.f-qty').fill('50');
await m.click('[data-act="row-add"]');
await rows.nth(1).locator('.f-ing').fill('Pamplemousse'); await rows.nth(1).locator('.f-qty').fill('1'); await rows.nth(1).locator('.f-unit').selectOption('zeste');
await m.fill('#rf-steps', 'Verser la tequila sur glace.\nExprimer un zeste de pamplemousse au-dessus du verre, puis le déposer.');
await m.click('[data-act="form-save"]');
await m.waitForSelector('#sheet .ings');
const saved = await m.evaluate(() => { const r = S.recipes.find(x => x.name === 'Paloma de test'); return r && r.ings; });
ok(saved && saved[1] && saved[1].id === 'pamplemousse-entier' && saved[1].unit === 'zeste' && saved[1].qty === 1, 'enregistré : fruit + unité zeste ' + JSON.stringify(saved));
const fiche = async () => m.evaluate(() => ({ ings: [...document.querySelectorAll('#sheet .ings li')].map(li => li.querySelector('.q').textContent + ' ' + li.querySelector('.nm button').textContent),
  steps: [...document.querySelectorAll('#sheet .steps li')].map(li => li.textContent), dots: [...document.querySelectorAll('#sheet .ings li .dot')].map(d => d.className) }));
let f = await fiche();
ok(f.ings.includes('1 Zeste de pamplemousse'), 'fiche : « 1 Zeste de pamplemousse » (' + f.ings.join(' ; ') + ')');
ok(f.steps.some(s => s.includes('Exprimer un Zeste de pamplemousse')), 'fiche : étape avec la majuscule');
ok(/miss/.test(f.dots[1]), 'sans pamplemousse dans le bar : manquant');
await shot(m, '01-fiche-manquant', '#sheet .ings');
await m.evaluate(() => { S.owned.push('pamplemousse-entier'); save(); openDetail(S.recipes.find(x => x.name === 'Paloma de test').id, true); });
f = await fiche();
ok(!/miss/.test(f.dots[1]), 'avec un pamplemousse dans le bar : disponible (' + f.dots[1] + ')');
await m.evaluate(() => { const r = S.recipes.find(x => x.name === 'Paloma de test'); S.serv = S.serv || {}; });
await m.click('#sheet [data-act="serv"][data-v="1"]').catch(() => {});
f = await fiche();
ok(f.ings.some(t => /^[12] Zestes? de pamplemousse$/.test(t)), 'nombre de verres : ' + f.ings[1]);
await shot(m, '02-fiche-dispo', '#sheet .ings');

// ---------- mode préparation, recherche, courses, agrumes ----------
const extra = await m.evaluate(() => {
  const r = S.recipes.find(x => x.name === 'Paloma de test');
  openMake('r', r.id);
  const mk = { ings: [...document.querySelectorAll('.make .mk-n')].map(x => x.textContent), uses: [...document.querySelectorAll('.mk-uses')].map(x => x.textContent), steps: [...document.querySelectorAll('.mk-t')].map(x => x.textContent) };
  const c = citrusOf({ ...r, ings: [{ id: 'citron-entier', qty: 1, unit: 'zeste' }], garn: '' });
  return { mk, lemon: c.lemon };
});
ok(extra.mk.ings.includes('de pamplemousse'), 'mode préparation : « de pamplemousse » (' + extra.mk.ings + ')');
ok(extra.mk.uses.some(u => /Zestes? de pamplemousse/.test(u)), 'mode préparation : quantité sous l\'étape (' + extra.mk.uses + ')');
ok(extra.mk.steps.some(s => s.includes('Zeste de pamplemousse')), 'mode préparation : majuscule');
ok(Math.abs(extra.lemon - 1 / 8) < 1e-9, 'courses : un Zeste de citron = 1/8 de citron (' + extra.lemon + ')');
await shot(m, '03-preparation');
await m.evaluate(() => history.back()); await wait(300);

// ---------- textes du catalogue : Dry Martini, fiche d'un ingrédient ----------
const cat = await m.evaluate(() => {
  openDetail('dry-martini');
  const garn = garnLabel(S.recipes.find(x => x.id === 'dry-martini'));
  const steps = [...document.querySelectorAll('#sheet .steps li')].map(li => li.textContent).join(' ');
  const low = S.recipes.flatMap(r => [...(r.steps || []).map(zZ), garnLabel(r), zZ(r.note)]).filter(t => /(^|[^\p{L}])zestes?($|[^\p{L}])/u.test(t));
  return { garn, steps, low };
});
ok(/Zeste/.test(cat.steps) && !/\bzeste\b/.test(cat.steps), 'Dry Martini : étapes avec Zeste (' + cat.steps.slice(-80) + ')');
ok(cat.low.length === 0, 'catalogue : plus aucun « zeste » en minuscule (' + cat.low.slice(0, 3).join(' | ') + ')');
await shot(m, '04-dry-martini', '#sheet .steps');

// ---------- recherche ----------
const found = await m.evaluate(async () => { UI.view = 'search'; UI.q = 'zeste de pamplemousse'; render(); return [...document.querySelectorAll('#view [data-id]')].map(e => e.dataset.id); }).catch(e => 'err ' + e.message);
ok(Array.isArray(found), 'recherche sans erreur');
ok(!m.errors.length, 'téléphone sans erreur JS : ' + m.errors.join(' | '));

// ---------- ordinateur, thème sombre ----------
const d = await page('ordinateur', DESKTOP, 'dark');
await d.evaluate(() => { S.recipes.push({ id: 'r-ztest', name: 'Paloma de test', origin: 'Original', by: 'me', author: '', source: '', url: '', method: 'Dans le verre', glass: 'Highball', garn: '', garnish: '', rim: '', color: '#F07A63', photo: '', flavor: {}, tags: [], parent: '', created: Date.now(), ice: 'glacons',
  ings: [{ id: 'tequila', qty: 50, unit: 'ml' }, { id: 'orange-entiere', qty: 2, unit: 'zeste' }, { id: 'soda-pamplemousse', qty: 0, unit: 'à compléter' }], steps: ['Exprimer deux zestes d’orange au-dessus du verre.'], note: '' });
  save(); render(); openDetail('r-ztest'); });
const df = await d.evaluate(() => [...document.querySelectorAll('#sheet .ings li')].map(li => li.querySelector('.q').textContent + ' ' + li.querySelector('.nm button').textContent));
ok(df.includes("2 Zestes d'orange"), 'ordinateur : « 2 Zestes d\'orange » (' + df.join(' ; ') + ')');
await shot(d, '10-ordinateur-sombre', '#sheet .ings');
ok(!d.errors.length, 'ordinateur sans erreur JS : ' + d.errors.join(' | '));

await browser.close(); web.close();
console.log(`${pass} vérifications réussies, ${fail} en échec.`);
process.exit(fail ? 1 : 0);
