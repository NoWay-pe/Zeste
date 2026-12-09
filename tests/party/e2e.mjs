// Zeste party en situation : l'appli (servie en local) avec un hôte et des invités dans de vrais navigateurs (Playwright + Chrome),
// branchée sur le Postgres et le PostgREST de tests/party (voir e2e.sh). Captures d'écran dans $OUT (défaut /tmp/zeste-e2e).
// Les appels à Supabase sont redirigés vers PostgREST ; chaque invité a sa propre adresse IP (en-tête cf-connecting-ip).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const API = process.env.API || 'http://localhost:54330', OUT = process.env.OUT || '/tmp/zeste-e2e', WEB_PORT = +(process.env.WEB_PORT || 54331);
const SECRET = 'zeste-test-secret-zeste-test-secret-0123456789', SBURL = 'https://wrmmhvtteqqrawtqviaq.supabase.co';
fs.mkdirSync(OUT, { recursive: true });
const psql = q => execFileSync('sh', ['-c', `${process.env.PSQL} -At -c "$Q"`], { env: { ...process.env, Q: q } }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = sub => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));

// Serveur statique de l'appli.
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
async function ctx(name, ip, opt) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await c.route(SBURL + '/**', async route => {
    const r = route.request(), u = new URL(r.url());
    if (!u.pathname.startsWith('/rest/v1/')) { await route.fulfill({ status: 404, body: '{}' }); return; }
    const h = { ...r.headers(), 'cf-connecting-ip': ip }; delete h.host;
    try {
      const res = await fetch(API + u.pathname.slice(8) + u.search, { method: r.method(), headers: h, body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() });
      const body = Buffer.from(await res.arrayBuffer());
      await route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*' }, body });
    } catch (e) { await route.abort(); }
  });
  const p = await c.newPage(); p.label = name; p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const boot = async (p, url) => { await p.goto(url || APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0); };
const realState = p => p.evaluate(() => JSON.stringify(realS()));
const poll = p => p.evaluate(async () => { await partyPoll(); });

// ---------- hôte ----------
psql(`delete from auth.users where email like '%@e2e'`);
const HOST = psql(`insert into auth.users (email) values ('noe@e2e') returning id`).split('\n')[0];
const host = await ctx('hôte', '10.0.0.1', MOBILE);
await boot(host);
await host.evaluate(async ({ t, uid }) => { await idbSet('account', { access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'noe@e2e', uid }); await idbSet('sync', { uid, base: null, at: {}, lastAt: 0 }); }, { t: jwt(HOST), uid: HOST });
await boot(host);
ok(await host.evaluate(() => !!ACC.s), 'session de l\'hôte chargée');
// Une création avec photo, une version, une note publique et une privée, une liste.
await host.evaluate(() => {
  S.example = false;
  S.recipes.push({ id: 'r-perso1', name: 'Zeste de Noé', origin: 'Original', by: 'me', method: 'Shaker', glass: 'Coupe', garn: '', rim: '', color: '#E2232E', photo: 'data:image/png;base64,AAAA', flavor: { su: 2, ac: 3, am: 1, as: 0, fo: 3 }, tags: ['Festif'], ings: [{ id: 'gin', qty: 4, unit: 'cl' }, { id: 'citron', qty: 2, unit: 'cl' }, { id: 'sirop-sucre', qty: 1.5, unit: 'cl' }], steps: ['Secouer.', 'Servir.'], note: 'Ma recette', parent: '' });
  S.notes['r-perso1'] = { text: 'Mon préféré, public.', pub: true, at: Date.now() };
  S.notes.daiquiri = { text: 'Avis privé, à ne jamais montrer', pub: false, at: Date.now() };
  S.ratings['r-perso1'] = 5;
  S.lists.push({ id: 'l-carte', name: 'Carte du soir', items: ['r-perso1', 'negroni', 'daiquiri', 'mojito'] });
  save();
});
await host.click('.topbar [data-act="party-open"]');
await host.waitForSelector('[data-act="party-launch-open"]');
await shot(host, '01-hote-sans-party');
await host.click('[data-act="party-launch-open"]');
await host.waitForSelector('#pf-name');
await host.fill('#pf-name', 'Noé');
await host.selectOption('#pf-menu', 'l-carte').catch(async () => { await host.evaluate(() => { const s = document.querySelector('#pf-menu'); s.value = 'l-carte'; }); });
await shot(host, '02-hote-formulaire');
await host.evaluate(() => { document.querySelector('#pf-menu').value = 'l-carte'; });
// Le bar sans le Campari (« bouteille à ne pas proposer »).
await host.evaluate(() => { const x = document.querySelector('[data-phide="campari"]'); if (x) x.checked = true; });
await host.click('[data-act="party-launch"]');
await host.waitForSelector('.party-code');
await shot(host, '03-hote-party-lancee');
const H = await host.evaluate(() => ({ code: PT.host.code, token: PT.host.token, sent: Object.keys(PT.sent) }));
ok(/^[2-9A-HJKMNP-Z]{6}$/.test(H.code), 'code de la party : ' + H.code);
ok(H.sent.includes('bar') && H.sent.includes('recipes') && H.sent.includes('lists') && H.sent.includes('notes'), 'vitrine publiée : ' + H.sent.join(', '));
const parts = JSON.parse(psql(`select parts from zeste_party.parties where host_id = '${HOST}'`));
ok(!parts.bar.includes('campari'), 'bouteille masquée absente de la vitrine');
ok(!JSON.stringify(parts).includes('Avis privé'), 'avis privé absent de la vitrine');
ok(!JSON.stringify(parts).includes('data:image'), 'photo data: absente de la vitrine');
ok(!JSON.stringify(parts).includes('e2e'), "e-mail absent de la vitrine");
ok(parts.notes && parts.notes['r-perso1'] === 'Mon préféré, public.', 'avis public présent');
ok(psql(`select display_name from public.profiles where id = '${HOST}'`) === 'Noé', 'prénom enregistré dans le profil');
const qrOk = await host.evaluate(() => !!document.querySelector('.party-qr svg path'));
ok(qrOk, 'QR code affiché');

// ---------- invité 1 : lien ----------
const g1 = await ctx('Léa', '10.0.0.2', MOBILE);
await boot(g1);
const g1Before = await realState(g1);
await g1.goto(APP + '#/party/' + H.token);
await g1.waitForSelector('#pj-name');
await shot(g1, '04-invite-arrivee');
await g1.fill('#pj-name', 'Léa');
await g1.click('[data-act="party-join"]');
await g1.waitForSelector('.party-head');
await shot(g1, '05-invite-accueil-chez-noe');
ok(await g1.evaluate(() => partyLens() && S.owned.includes('gin') && !S.owned.includes('campari')), 'lentille : bar de l\'hôte, sans la bouteille masquée');
ok(await g1.evaluate(() => S.recipes.some(r => r.id === 'h:r-perso1' && r.hostOf === 'Création de Noé')), 'création de l\'hôte visible');
ok(await g1.evaluate(() => location.hash === ''), 'lien retiré de l\'adresse');
// Fiche de la création de l'hôte : lecture seule, bouton Envie.
await g1.evaluate(() => openDetail('h:r-perso1'));
await g1.waitForSelector('#party-blk');
await shot(g1, '06-invite-fiche-creation');
ok(await g1.evaluate(() => !document.querySelector('#sheet [data-act="edit"], #sheet [data-act="del"], #sheet .rate-stars, #sheet #my-note, #sheet [data-act="tog-list"]')), 'fiche de l\'hôte en lecture seule');
ok(await g1.evaluate(() => /Mon préféré, public/.test(document.querySelector('#party-blk').textContent)), 'avis public de l\'hôte affiché');
await g1.click('#party-blk [data-act="party-wish"][data-v="1"]');
await g1.waitForSelector('#party-blk [data-v="0"]');
await shot(g1, '07-invite-envie-envoyee');

// ---------- invité 2 : code, prénom piégé ----------
const g2 = await ctx('Tom', '10.0.0.3', DESKTOP);
await boot(g2);
await g2.click('.nav [data-act="party-open"]');
await g2.waitForSelector('#pj-code');
await g2.fill('#pj-code', H.code.slice(0, 3).toLowerCase() + ' ' + H.code.slice(3));
await g2.click('[data-act="party-code"]');
await g2.waitForSelector('#pj-name');
await g2.fill('#pj-name', 'Léa');
await g2.click('[data-act="party-join"]');
await g2.waitForSelector('#pf-err:not([hidden])');
ok(/déjà pris/.test(await g2.textContent('#pf-err')), 'prénom déjà pris refusé');
await g2.fill('#pj-name', '<img src=x onerror=alert(1)>');
await g2.click('[data-act="party-join"]');
await g2.waitForSelector('.party-head');
await shot(g2, '08-invite2-ordinateur');
await g2.evaluate(() => openDetail('negroni'));
await g2.waitForSelector('#party-blk');
const negOk = await g2.evaluate(() => document.querySelector('#party-blk').textContent);
ok(/Manque chez Noé/.test(negOk), 'Negroni : manque le Campari chez Noé (bouteille masquée)');
await g2.evaluate(() => openDetail('h:r-perso1'));
await g2.click('#party-blk [data-act="party-wish"][data-v="1"]');
await wait(300);

// ---------- l'hôte reçoit les envies ----------
await poll(host);
await host.waitForFunction(() => PT.host.list.filter(w => !w.s).length === 2);
await shot(host, '09-hote-envies');
ok(await host.evaluate(() => document.querySelector('.topbar .party-badge').textContent === '2'), 'badge : 2 envies');
ok(await host.evaluate(() => [...document.querySelectorAll('.pw-who .chip')].some(c => c.textContent === '<img src=x onerror=a')), 'prénom piégé affiché comme du texte (coupé à 20 caractères)');
// Servir Léa seulement (toucher son prénom).
await host.evaluate(() => { [...document.querySelectorAll('.pw-who .chip')].find(c => c.textContent === 'Léa').click(); });
await host.waitForFunction(() => PT.host.list.filter(w => !w.s).length === 1);
// « Servi » depuis la fiche : 3 Negroni (1 pour Tom, 2 sans prénom).
await host.click('[data-act="back"]');
await host.evaluate(() => openDetail('daiquiri'));
await host.waitForSelector('[data-act="party-pour"]');
await host.click('[data-act="party-pour"]');
await host.waitForSelector('[data-act="party-pour-ok"]');
await host.evaluate(() => { const b = [...document.querySelectorAll('[data-act="party-pour-tog"]')].find(x => x.textContent.startsWith('<img')); b.click(); });
await host.click('[data-act="party-pour-n"][data-v="1"]'); await host.click('[data-act="party-pour-n"][data-v="1"]');
await shot(host, '10-hote-pour-qui');
await host.click('[data-act="party-pour-ok"]');
await host.waitForFunction(() => PT.host.list.filter(w => w.s && w.r === 'daiquiri').reduce((a, w) => a + w.k, 0) === 3);
ok(true, 'Servi depuis la fiche : 3 daiquiris');
await host.click('[data-act="back"]');

// ---------- l'invité voit les envies servies ----------
await poll(g1);
await g1.evaluate(() => { closeSheetRaw(); openParty(); });
await g1.waitForSelector('.party-page');
await shot(g1, '11-invite-envies');
ok(await g1.evaluate(() => PT.g.list.some(w => w.m && w.s)), 'Léa voit son envie servie');

// ---------- la vitrine suit les changements de l'hôte ----------
await host.evaluate(() => { S.owned.push('rhum-ambre'); save(); });
await host.waitForFunction(() => PT.sent.bar && PT.sent.bar.includes('rhum-ambre'), null, { timeout: 8000 });
await poll(g1);
ok(await g1.evaluate(() => S.owned.includes('rhum-ambre') || realS() !== S && PT.g.parts.bar.includes('rhum-ambre')), 'nouvelle bouteille de l\'hôte reçue par l\'invité');
const pv1 = await g1.evaluate(() => JSON.stringify(PT.g.pv));
ok(pv1.length > 10, 'empreintes de la vitrine gardées');

// ---------- retirer Tom ----------
await host.evaluate(() => openParty());
await host.waitForSelector('[data-act="party-rm"]');
const tomId = await host.evaluate(() => PT.host.guests.find(g => g.n.startsWith('<img')).id);
await host.click(`[data-act="party-rm"][data-id="${tomId}"]`);
await host.click(`[data-act="party-rm"][data-id="${tomId}"]`);
await host.waitForFunction(id => PT.host.guests.find(g => g.id === id).gone === 'removed', tomId);
await poll(g2);
ok(await g2.evaluate(() => PT.g === null && !partyLens()), 'Tom retiré : plus de party ni de lentille');

// ---------- aperçu invité, réglages ----------
await host.click('[data-act="party-preview"]');
await host.waitForSelector('.party-head');
await shot(host, '12-hote-apercu');
ok(await host.evaluate(() => partyLens() && PT.preview), 'aperçu invité');
await host.click('[data-act="party-preview-off"]');
ok(await host.evaluate(() => !partyLens()), 'fin de l\'aperçu');
await host.evaluate(() => openParty());
await host.waitForSelector('[data-act="party-set"][data-k="open"][data-v="0"]');
await host.click('[data-act="party-set"][data-k="open"][data-v="0"]');
await host.waitForSelector('.party-closed');
await shot(host, '13-hote-arrivees-fermees');
await host.click('[data-act="party-set"][data-k="open"][data-v="1"]');
await host.waitForSelector('.party-code');

// Ordinateur : hôte sur un second appareil (même compte), qui retrouve la party.
const host2 = await ctx('hôte (ordinateur)', '10.0.0.1', DESKTOP);
await boot(host2);
await host2.evaluate(async ({ t, uid }) => { await idbSet('account', { access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'noe@e2e', uid }); }, { t: jwt(HOST), uid: HOST });
await boot(host2);
await host2.waitForFunction(() => hostLive());
await host2.click('.nav [data-act="party-open"]');
await host2.waitForSelector('.party-code');
await wait(400);
await shot(host2, '14-hote-ordinateur');
ok(await host2.evaluate(() => PT.host.code) === H.code, 'second appareil de l\'hôte : même party');

// ---------- la Léa garde ses données ----------
await g1.evaluate(() => { closeSheetRaw(); partySetLens(false); });
const g1After = await realState(g1);
const strip = s => { const d = JSON.parse(s); delete d.views; return JSON.stringify(d); };
ok(strip(g1Before) === strip(g1After), 'données de l\'invité inchangées par la party');
ok(!g1After.includes('h:'), 'aucun identifiant de l\'hôte dans les données de l\'invité');
await g1.evaluate(() => partySetLens(true));

// ---------- rechargement, envies désactivées, thème sombre ----------
await g1.reload(); await g1.waitForSelector('.party-head');
ok(await g1.evaluate(() => partyLens() && PT.g && PT.g.name === 'Léa'), 'rechargement : party et lentille retrouvées');
await host.evaluate(() => openParty(true));
await host.click('[data-act="party-set"][data-k="wishes"][data-v="0"]');
await host.waitForFunction(() => PT.host.wishes === false);
await poll(g1);
await g1.evaluate(() => openDetail('h:r-perso1'));
await g1.waitForSelector('#party-blk');
ok(/Envies désactivées/.test(await g1.textContent('#party-blk')), 'envies désactivées : plus de bouton Envie');
await host.click('[data-act="party-set"][data-k="wishes"][data-v="1"]');
await host.waitForFunction(() => PT.host.wishes === true);
await g1.evaluate(() => closeSheetRaw());
await g1.emulateMedia({ colorScheme: 'dark' }); await host.emulateMedia({ colorScheme: 'dark' });
await wait(200); await shot(g1, '17-invite-sombre'); await host.evaluate(() => { document.querySelector('#sheet').scrollTop = 0; }); await shot(host, '18-hote-sombre');
await g1.evaluate(() => { PT.g.at = Date.now() - 300e3; partyBanner(); });
ok(/Hors ligne/.test(await g1.textContent('#party-bar')), 'hors ligne : bandeau avec l\'heure du dernier bar reçu');
await shot(g1, '19-invite-hors-ligne');
await g1.emulateMedia({ colorScheme: 'light' }); await host.emulateMedia({ colorScheme: 'light' });

// ---------- fin ----------
await host.evaluate(() => openParty(true));
await host.click('[data-act="party-end"]'); await host.click('[data-act="party-end"]');
await host.waitForSelector('.p-served');
await shot(host, '15-hote-fin');
await poll(g1);
await g1.evaluate(() => { closeSheetRaw(); openParty(); });
await g1.waitForSelector('.p-served');
await shot(g1, '16-invite-fin');
ok(await g1.evaluate(() => !partyLens() && PT.g.ended && Object.keys(PT.g.parts).length === 0), 'fin : lentille retirée, vitrine effacée de l\'appareil');
await g1.click('[data-act="party-keep-list"]');
ok(await g1.evaluate(() => realS().lists.some(l => /^Soirée du/.test(l.name) && l.items.includes('daiquiri') && !l.items.some(i => i.startsWith('h:')))), 'liste de fin créée (cocktails du catalogue servis)');
ok(psql(`select count(*) from zeste_party.parties where host_id = '${HOST}' and parts = '{}'::jsonb and code is null`) === '1', 'serveur : vitrine et code effacés à la fin');

for (const p of [host, g1, g2, host2]) ok(!p.errors.length, `${p.label} : aucune erreur JS (${p.errors.join(' | ')})`);
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await browser.close(); web.close();
process.exit(fail ? 1 : 0);
