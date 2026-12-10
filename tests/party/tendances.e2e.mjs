// Tendances en situation : l'appli (servie en local) dans un vrai navigateur, branchée sur le Postgres et le PostgREST de tests/party
// (voir e2e.sh). Le calcul de nuit est vérifié par tendances.test.mjs ; ici, la table « trends » est remplie à la main pour voir
// l'accueil (seuil de 8 recettes, ordre, cache, relecture seulement si l'empreinte change) et le réglage du compte.
// Captures d'écran dans $OUT (défaut /tmp/zeste-e2e), préfixe tendances-.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const API = process.env.API || 'http://localhost:54330', OUT = process.env.OUT || '/tmp/zeste-e2e', WEB_PORT = +(process.env.WEB_PORT || 54331) + 3;
const SECRET = 'zeste-test-secret-zeste-test-secret-0123456789', SBURL = 'https://wrmmhvtteqqrawtqviaq.supabase.co';
fs.mkdirSync(OUT, { recursive: true });
const psql = q => execFileSync('sh', ['-c', `${process.env.PSQL} -At -v ON_ERROR_STOP=1 -c "$Q"`], { env: { ...process.env, Q: q }, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = sub => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
}).listen(WEB_PORT);
const APP = `http://localhost:${WEB_PORT}/`;

psql(`delete from auth.users where email like '%@tend-e2e'`); psql(`delete from public.trends`);
const ZOE = psql(`insert into auth.users (email) values ('zoe@tend-e2e') returning id`).split('\n')[0];

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const reads = [];
async function page(name) {
  const c = await browser.newContext({ ...MOBILE, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  await c.route(SBURL + '/**', async route => {
    const r = route.request(), u = new URL(r.url());
    if (!u.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 404, body: '{}' });
    if (u.pathname === '/rest/v1/trends') reads.push(u.search);
    const h = { ...r.headers() }; delete h.host;
    try {
      const res = await fetch(API + u.pathname.slice(8) + u.search, { method: r.method(), headers: h, body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() });
      const cr = res.headers.get('content-range');
      await route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*', ...(cr ? { 'content-range': cr } : {}) }, body: Buffer.from(await res.arrayBuffer()) });
    } catch (e) { await route.abort(); }
  });
  const p = await c.newPage(); p.label = name; p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, 'tendances-' + n + '.png') });
const boot = async p => { await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0); };
const refresh = p => p.evaluate(async () => { await refreshCatalog(); });
const home = p => p.evaluate(() => { navView('home'); return document.querySelector('#view').textContent.replace(/\s+/g, ' '); });
const click = (p, sel) => p.$eval(sel, b => b.click());
const row = (p, t) => p.$$eval(`.hrow[data-row="${t}"] .hcard`, l => l.map(b => ({ id: b.dataset.id, sub: (b.querySelector('.hsub') || {}).textContent || '' }))).catch(() => []);

// Recettes du catalogue de l'appareil (data.js, catalogue en ligne vide dans la base de test).
const anon = await page('Visiteur');
await boot(anon);
const IDS = await anon.evaluate(() => S.recipes.filter(r => r.src === 'builtin').slice(0, 12).map(r => r.id));
ok(IDS.length === 12, 'catalogue de l\'appareil : 12 recettes pour les tendances');
const liked = (ids, at) => ids.map((id, i) => `('liked', '${id}', ${60 - i * 4}, ${(4.8 - i * 0.1).toFixed(1)}, ${i + 1}, '${at}')`).join(', ');
const made = (ids, at) => ids.map((id, i) => `('made', '${id}', ${30 - i}, null, ${i + 1}, '${at}')`).join(', ');

// ---------- sans tendances : accueil comme avant ----------
await refresh(anon);
let t = await home(anon);
ok(!/Les plus aimés|Préparés en ce moment/.test(t) && /Bientôt : les recettes les plus aimées/.test(t), 'table vide : pas de rangée, « Bientôt » annoncé');

// ---------- 7 recettes connues + 1 inconnue de l'appareil : sous le seuil de 8 ----------
psql(`insert into public.trends (kind, recipe_id, accounts, score, rank, computed_at) values ${liked(IDS.slice(0, 7), '2026-12-10 03:17:00+00')}, ('liked', 'recette-inconnue', 9, 4.0, 8, '2026-12-10 03:17:00+00')`);
await refresh(anon); t = await home(anon);
ok(await anon.evaluate(() => TR.rows.length) === 8, 'table relue : 8 lignes');
ok(!/Les plus aimés/.test(t) && /Bientôt/.test(t), '7 recettes connues seulement : rangée cachée (seuil 8, recette inconnue ignorée)');

// ---------- nuit suivante : 10 aimées, 9 préparées ----------
psql(`delete from public.trends`);
psql(`insert into public.trends (kind, recipe_id, accounts, score, rank, computed_at) values ${liked(IDS.slice(0, 10), '2026-12-11 03:17:00+00')}, ${made(IDS.slice(3, 12), '2026-12-11 03:17:00+00')}`);
reads.length = 0;
await refresh(anon); t = await home(anon);
ok(reads.length === 2, 'empreinte changée : table relue (' + reads.length + ' lectures)');
const L = await row(anon, 'Les plus aimés'), M = await row(anon, 'Préparés en ce moment');
ok(L.length === 10 && L.every((x, i) => x.id === IDS[i]), '« Les plus aimés » : 10 recettes dans l\'ordre du classement');
ok(L[0].sub === '4,8 ★ · 60 notes' && L[9].sub === '3,9 ★ · 24 notes', 'note moyenne (virgule) et nombre de notes (' + L[0].sub + ')');
ok(M.length === 9 && M[0].id === IDS[3] && M[0].sub === '30 membres ce mois-ci', '« Préparés en ce moment » : 9 recettes, membres ce mois-ci (' + (M[0] || {}).sub + ')');
ok(!/Bientôt : les recettes les plus aimées/.test(t), 'rangées affichées : plus de « Bientôt »');
ok(await anon.evaluate(() => { const h = [...document.querySelectorAll('#view .hsec h2')].map(e => e.textContent); const i = h.indexOf('Les plus aimés'); return i >= 0 && i < h.indexOf('Sans alcool') && (h.indexOf('Pour vous') < 0 || i < h.indexOf('Pour vous')); }), 'rangées au-dessus de « Pour vous » et « Sans alcool »');
ok(!/\btu\b|\bton\b|\btes\b/i.test(t), 'accueil : pas de tutoiement');
await anon.$eval('.hrow[data-row="Les plus aimés"]', e => { e.closest('.hsec').scrollIntoView({ block: 'start' }); window.scrollBy(0, -70); }); await shot(anon, '1-accueil');
await click(anon, `.hrow[data-row="Les plus aimés"] .hcard[data-id="${IDS[0]}"]`);
await anon.waitForSelector('#sheet:not([hidden])');
ok(await anon.evaluate(id => sheetState && sheetState.id === id, IDS[0]), 'une carte ouvre la fiche de la recette');
await anon.evaluate(() => closeSheetRaw());

// ---------- sans changement : seule l'empreinte est lue ----------
reads.length = 0;
await refresh(anon);
ok(reads.length === 1 && /limit=1/.test(reads[0]), 'rien de neuf : une seule petite lecture (' + reads.join(' | ') + ')');

// ---------- au démarrage suivant : affiché depuis l'appareil, avant le réseau ----------
await anon.route(SBURL + '/rest/v1/trends**', r => r.abort());
await boot(anon); await wait(300);
ok((await row(anon, 'Les plus aimés')).length === 10, 'redémarrage hors ligne : rangées gardées sur l\'appareil');
await anon.unroute(SBURL + '/rest/v1/trends**');

// ---------- Confidentialité ----------
await anon.evaluate(() => navView('privacy'));
const priv = await anon.$eval('#tendances', e => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
ok(/5 comptes/.test(priv) && /Données › Compte/.test(priv) && /jamais les créations perso/.test(priv), 'Confidentialité : section Tendances (seuil, opposition)');
ok(/Tendances de l'accueil.*intérêt légitime/.test(await anon.$eval('#view', e => e.textContent.replace(/\s+/g, ' '))), 'Confidentialité : base légale');

// ---------- compte : s'opposer, puis revenir ----------
const zoe = await page('Zoé');
await boot(zoe);
await zoe.evaluate(async ({ t, uid }) => { await idbSet('account', { access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'zoe@tend-e2e', uid }); await idbSet('sync', { uid, base: null, at: {}, lastAt: 0 }); }, { t: jwt(ZOE), uid: ZOE });
await boot(zoe);
await zoe.waitForFunction(() => CM.checkedAt > 0, null, { timeout: 8000 });
ok(await zoe.evaluate(() => CM.trends === true), 'profil lu : compté par défaut');
await zoe.evaluate(() => navView('data')); await zoe.waitForSelector('#tr-on');
ok(await zoe.$eval('#tr-on', i => i.checked), 'Compte : case cochée par défaut');
await zoe.$eval('#tr-on', i => i.closest('.chk-line').scrollIntoView({ block: 'center' })); await shot(zoe, '2-compte');
await zoe.click('#tr-on');
await zoe.waitForFunction(() => CM.trends === false, null, { timeout: 8000 });
ok(psql(`select trends from public.profiles where id = '${ZOE}'`) === 'f', 'décochée : profil enregistré (trends = false)');
ok(await zoe.$eval('#tr-on', i => !i.checked && !i.disabled), 'case décochée, de nouveau utilisable');
ok(/Plus compté dans les tendances/.test(await zoe.$eval('#toast', e => e.textContent)), 'message : plus compté');
await boot(zoe); await zoe.waitForFunction(() => CM.checkedAt > 0, null, { timeout: 8000 });
await zoe.evaluate(() => navView('data')); await zoe.waitForSelector('#tr-on');
ok(await zoe.$eval('#tr-on', i => !i.checked), 'après redémarrage : toujours décochée');
await zoe.click('#tr-on');
await zoe.waitForFunction(() => CM.trends === true, null, { timeout: 8000 });
ok(psql(`select trends from public.profiles where id = '${ZOE}'`) === 't', 'recochée : de nouveau comptée');
// Échec réseau : la case revient à son état.
await zoe.route(SBURL + '/rest/v1/profiles**', r => r.request().method() === 'PATCH' ? r.abort() : r.fallback());
await zoe.click('#tr-on'); await wait(600);
ok(await zoe.$eval('#tr-on', i => i.checked && !i.disabled) && psql(`select trends from public.profiles where id = '${ZOE}'`) === 't', 'hors ligne : rien ne change, la case revient cochée');
await zoe.evaluate(async () => { await accSetSession(null); render(); });
ok(await zoe.evaluate(() => CM.trends === null && !document.querySelector('#tr-on')), 'déconnexion : réglage caché');

for (const p of [anon, zoe]) ok(!p.errors.length, `${p.label} : aucune erreur JS (${p.errors.join(' ; ')})`);
psql(`delete from public.trends`);
await browser.close(); web.close();
console.log(`\nTendances en situation : ${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}/tendances-*.png`);
if (fail) process.exit(1);
