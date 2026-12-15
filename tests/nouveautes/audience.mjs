// Mesure d'audience (audience.js) : le script d'Umami est remplacé par un faux qui note chaque envoi.
// Vérifie : réglages du script, un envoi par écran ou fenêtre, rien de la recette ni du lien, opposition et retour. Sans réseau.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-audience'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(54357);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
// Faux Umami : même interface que umami.track(fonction), avec le payload de base que donnerait le vrai script.
const FAKE = `window.__sent = []; window.umami = { track: f => { const base = { website: document.currentScript ? 'x' : 'x', url: location.href, referrer: document.referrer, title: document.title, hostname: location.hostname, screen: '1x1', language: 'fr' }; window.__sent.push(typeof f === 'function' ? f(base) : f); return Promise.resolve(); } };`;
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function page(url, opt = {}) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'fr-FR', ...opt });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  await c.route('https://*.supabase.co/**', r => r.abort());
  await c.route('https://cloud.umami.is/script.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
  const p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(url); await p.waitForFunction(() => document.querySelector('#view').children.length > 0); await wait(300);
  return p;
}
const sent = p => p.evaluate(() => window.__sent.map(x => x.url));

// ---------- Réglages du script ----------
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const tag = /<script defer src="https:\/\/cloud\.umami\.is\/script\.js"([^>]*)><\/script>/.exec(html);
ok(tag, 'script d\'Umami dans index.html, en defer');
const at = tag ? tag[1] : '';
for (const a of ['data-website-id="0ec02475-bbc2-4c43-8b4d-1d2ed3aba48b"', 'data-auto-track="false"', 'data-domains="zeste-cocktail.fr"', 'data-exclude-search="true"', 'data-exclude-hash="true"', 'data-do-not-track="true"']) ok(at.includes(a), 'script : ' + a);
ok(html.indexOf('audience.js') < html.indexOf('app.js"'), 'audience.js chargé avant app.js');
ok(/'audience\.js'/.test(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8')), 'audience.js gardé hors ligne (sw.js)');

// ---------- Un envoi par écran ----------
const p = await page('http://localhost:54357/');
let u = await sent(p);
ok(u.length === 1 && u[0] === '/accueil', `premier écran compté au chargement (${u.join(' ')})`);
const first = await p.evaluate(() => window.__sent[0]);
ok(first.tag === 'navigateur' && first.referrer === '', `mode et référent (${first.tag}, « ${first.referrer} »)`);
for (const v of ['catalogue', 'bar', 'lists', 'shop', 'data']) { await p.evaluate(v => navView(v), v); await wait(80); }
await p.evaluate(() => render()); await p.evaluate(() => render()); await wait(50);
u = await sent(p);
ok(u.join(' ') === '/accueil /catalogue /bar /listes /courses /donnees', `écrans comptés une fois chacun (${u.join(' ')})`);
// Fiche d'une recette : le type de fenêtre seulement.
const rid = await p.evaluate(() => S.recipes[0].id);
await p.evaluate(id => openDetail(id), rid); await wait(150);
const det = await p.evaluate(() => window.__sent[window.__sent.length - 1]);
ok(det.url === '/fenetre/recette', `fiche comptée comme « /fenetre/recette » (${det.url})`);
const all = await p.evaluate(() => window.__sent);
ok(!JSON.stringify(all).includes(rid) && all.every(x => x.url.startsWith('/') && !x.referrer), 'aucun identifiant de recette ni adresse de page envoyés');
await p.evaluate(() => closeSheetRaw()); await wait(80);
ok((await sent(p)).at(-1) === '/donnees', 'retour à l\'écran en dessous compté');

// ---------- Opposition ----------
await p.evaluate(() => navView('privacy')); await wait(120);
const t = await p.textContent('#audience');
ok(/Umami/.test(t) && /Union européenne/.test(t) && /Aucun cookie/.test(t), 'section Mesure d\'audience');
await p.click('[data-act="aud-see"]'); await wait(400);
ok(await p.evaluate(() => { const r = document.querySelector('#audience').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'lien de l\'En bref vers la section');
await p.screenshot({ path: OUT + '/confidentialite-audience.png' });
const n0 = (await sent(p)).length;
await p.click('[data-act="aud-off"]'); await wait(100);
ok(await p.evaluate(() => localStorage.getItem('umami.disabled')) === '1' && /arrêté/.test(await p.textContent('#aud-panel')), 'Ne plus compter mes visites');
for (const v of ['home', 'bar']) { await p.evaluate(v => navView(v), v); await wait(80); }
ok((await sent(p)).length === n0, 'plus aucun envoi après l\'opposition');
await p.evaluate(() => navView('privacy')); await wait(100);
await p.screenshot({ path: OUT + '/confidentialite-arrete.png' });
await p.click('[data-act="aud-on"]'); await wait(100);
ok(await p.evaluate(() => localStorage.getItem('umami.disabled')) === null, 'Compter de nouveau');
await p.evaluate(() => navView('bar')); await wait(80);
ok((await sent(p)).at(-1) === '/bar', 'envois repris');
ok(!p.errors.length, 'pas d\'erreur JS ' + p.errors.join(' | '));

// ---------- Appareils de l'équipe : admin, puis modérateur ----------
for (const [who, on, offF] of [['admin', () => { ADMIN.ok = true; }, () => { ADMIN.ok = false; }], ['modérateur', () => { CM.mod = true; }, () => { CM.mod = false; }]]) {
  const e = await page('http://localhost:54357/');
  const n = (await sent(e)).length;
  await e.evaluate(on); await e.evaluate(() => navView('bar')); await wait(80);
  ok(await e.evaluate(() => localStorage.getItem('umami.disabled')) === 'equipe' && (await sent(e)).length === n, `${who} connecté : appareil marqué, écran non compté`);
  await e.evaluate(() => navView('privacy')); await wait(100);
  ok(/Appareil de l'équipe Zeste/.test(await e.textContent('#aud-panel')) && !(await e.locator('#aud-panel [data-act="aud-on"]').count()), `${who} : Confidentialité le dit, sans bouton pour recompter`);
  if (who === 'admin') await e.screenshot({ path: OUT + '/confidentialite-equipe.png' });
  await e.evaluate(offF); await e.evaluate(() => { navView('home'); navView('catalogue'); }); await wait(80);
  ok((await sent(e)).length === n, `${who} déconnecté : l'appareil reste non compté`);
  await e.evaluate(() => navView('privacy')); await wait(100);
  ok(await e.locator('#aud-panel [data-act="aud-on"]').count() === 1, `${who} déconnecté : bouton pour recompter l'appareil`);
  ok(!e.errors.length, 'pas d\'erreur JS ' + e.errors.join(' | '));
}

// ---------- Lien de recette et appli installée ----------
const q = await page(`http://localhost:54357/#/recette/${rid}`);
const qs = await q.evaluate(() => window.__sent);
ok(qs.length >= 1 && qs.every(x => !JSON.stringify(x).includes(rid)), `lien de recette : rien de la recette (${qs.map(x => x.url).join(' ')})`);
ok(qs.some(x => x.url === '/fenetre/recette'), 'lien de recette : fiche comptée');

// ---------- Opposition gardée au rechargement, script absent ----------
const r = await b.newContext({ serviceWorkers: 'block' });
await r.addInitScript(() => { localStorage.setItem('zeste.intro', 'off'); localStorage.setItem('umami.disabled', '1'); });
await r.route('https://*.supabase.co/**', x => x.abort());
await r.route('https://cloud.umami.is/script.js', x => x.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE }));
const rp = await r.newPage(); await rp.goto('http://localhost:54357/'); await wait(300);
ok((await rp.evaluate(() => window.__sent.length)) === 0, 'opposition gardée : rien au chargement');
const off = await b.newContext({ serviceWorkers: 'block' });
await off.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
await off.route('https://*.supabase.co/**', x => x.abort());
await off.route('https://cloud.umami.is/**', x => x.abort());
const op = await off.newPage(); op.errors = []; op.on('pageerror', e => op.errors.push(e.message));
await op.goto('http://localhost:54357/'); await wait(300); await op.evaluate(() => navView('bar')); await wait(80);
ok(!op.errors.length && await op.evaluate(() => UI.view) === 'bar', 'sans le script (hors ligne, bloqueur) : l\'appli marche, sans erreur');

console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
