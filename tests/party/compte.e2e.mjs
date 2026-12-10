// Suppression du compte en situation : l'appli (servie en local) dans un vrai navigateur, branchée sur le Postgres et le
// PostgREST de tests/party (voir e2e.sh). Supabase Auth et Storage sont imités ici : code e-mail, session neuve avec amr otp,
// suppression des photos. Captures d'écran dans $OUT (défaut /tmp/zeste-e2e), préfixe compte-.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const API = process.env.API || 'http://localhost:54330', OUT = process.env.OUT || '/tmp/zeste-e2e', WEB_PORT = +(process.env.WEB_PORT || 54331) + 1;
const SECRET = 'zeste-test-secret-zeste-test-secret-0123456789', SBURL = 'https://wrmmhvtteqqrawtqviaq.supabase.co';
fs.mkdirSync(OUT, { recursive: true });
const psql = q => execFileSync('sh', ['-c', `${process.env.PSQL} -At -c "$Q"`], { env: { ...process.env, Q: q } }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);
const jwt = (sub, amr) => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: now() + 86400, ...(amr ? { amr } : {}) }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const web = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(f).pipe(res);
}).listen(WEB_PORT);
const APP = `http://localhost:${WEB_PORT}/`;

// Comptes : U est supprimé, V ne doit pas bouger.
psql(`delete from auth.users where email like '%@suppr'`);
const U = psql(`insert into auth.users (email) values ('del@suppr') returning id`).split('\n')[0];
const V = psql(`insert into auth.users (email) values ('autre@suppr') returning id`).split('\n')[0];
psql(`insert into public.user_data (user_id, section, data) values ('${V}', 'bar', '["gin"]')`);
psql(`insert into storage.objects (bucket_id, name) values ('user-photos', '${U}/photo-1.jpg'), ('user-photos', '${U}/vieille.jpg'), ('user-photos', '${V}/photo-v.jpg')`);
const PHOTO = `${SBURL}/storage/v1/object/public/user-photos/${U}/photo-1.jpg`;
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
// Party en cours chez U (lancée comme le fait l'appli).
{
  const r = await fetch(`${API}/rpc/party_start`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt(U) },
    body: JSON.stringify({ p_name: 'Noé', p_ends: now() + 6 * 3600, p_event: null, p_wishes: true, p_fmt: 1, p_parts: { meta: { v: 1 } }, p_snap: null }) });
  ok(r.status === 200, 'party lancée pour le test (' + r.status + ')');
}

const log = { otp: [], verify: [], logout: [], storage: [] };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
let codeOk = '424242';
await c.route(SBURL + '/**', async route => {
  const r = route.request(), u = new URL(r.url()), body = () => { try { return JSON.parse(r.postData() || '{}'); } catch (e) { return {}; } };
  const json = (status, o) => route.fulfill({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  if (u.pathname === '/auth/v1/otp') { log.otp.push(body()); return json(200, {}); }
  if (u.pathname === '/auth/v1/verify') {
    const b = body(); log.verify.push(b);
    if (b.token !== codeOk || b.type !== 'email') return json(403, { code: 403, error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    return json(200, { access_token: jwt(U, [{ method: 'otp', timestamp: now() }]), refresh_token: 'r2', expires_in: 3600, user: { id: U, email: b.email } });
  }
  if (u.pathname === '/auth/v1/logout') { log.logout.push(u.search); return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' }, body: '' }); }
  if (u.pathname.startsWith('/storage/v1/object/public/user-photos/')) {
    const name = u.pathname.slice('/storage/v1/object/public/user-photos/'.length);
    if (!psql(`select count(*) from storage.objects where bucket_id = 'user-photos' and name = '${name}'`).startsWith('1')) return json(400, { error: 'not_found' });
    return route.fulfill({ status: 200, headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*' }, body: JPEG });
  }
  if (u.pathname === '/storage/v1/object/user-photos' && r.method() === 'DELETE') {
    // Comme Supabase : chaque fichier est vérifié avec les droits du jeton (règle « suppression dans son dossier »).
    const tok = (r.headers().authorization || '').slice(7), sub = JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()).sub;
    const names = (body().prefixes || []).filter(n => n.startsWith(sub + '/'));
    log.storage.push({ amr: JSON.parse(Buffer.from(tok.split('.')[1], 'base64url').toString()).amr, names });
    names.forEach(n => psql(`delete from storage.objects where bucket_id = 'user-photos' and name = '${n}'`));
    return json(200, names.map(name => ({ name })));
  }
  if (!u.pathname.startsWith('/rest/v1/')) return json(404, {});
  const h = { ...r.headers() }; delete h.host;
  try {
    const res = await fetch(API + u.pathname.slice(8) + u.search, { method: r.method(), headers: h, body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() });
    await route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*' }, body: Buffer.from(await res.arrayBuffer()) });
  } catch (e) { await route.abort(); }
});
const p = await c.newPage(); p.errors = [];
p.on('pageerror', e => { p.errors.push(e.message); console.log('erreur JS :', e.message); });
p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
const shot = n => p.screenshot({ path: path.join(OUT, 'compte-' + n + '.png') });
const boot = async () => { await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0); };
const click = sel => p.$eval(sel, b => b.click());
const errText = () => p.$eval('#acc-err', e => e.hidden ? '' : e.textContent).catch(() => '');

await boot();
await p.evaluate(async ({ t, uid }) => { await idbSet('account', { access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'del@suppr', uid }); await idbSet('sync', { uid, base: null, at: {}, lastAt: 0 }); }, { t: jwt(U, [{ method: 'password', timestamp: now() }]), uid: U });
await boot();
// Une création avec sa photo dans le compte.
await p.evaluate(async photo => { const r = clone(S.recipes[0]); Object.assign(r, { id: 'ma-creation', name: 'Ma création', src: 'user', photo }); delete r.edited; S.recipes.push(r); save(); await accSync(); }, PHOTO);
await p.waitForFunction(() => PT.host && PT.host.st === 'ok', null, { timeout: 8000 }).catch(() => { });
ok(await p.evaluate(() => hostLive()), 'party en cours chez l\'hôte');
ok(+psql(`select count(*) from public.user_data where user_id = '${U}'`) > 0, 'données envoyées dans le compte');

await p.evaluate(() => navView('data')); await p.waitForSelector('#acc-panel');
await p.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await shot('0-panneau');
ok(await p.$('[data-act="acc-del"]') !== null, 'lien « Supprimer le compte » dans le panneau Compte');
await click('[data-act="acc-del"]'); await p.waitForSelector('[data-act="acc-del-send"]');
await p.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await shot('1-explication');
ok(/définitivement/.test(await p.$eval('#acc-panel', e => e.textContent)), 'explication avant l\'envoi du code');
await click('[data-act="acc-del-cancel"]'); await p.waitForSelector('[data-act="acc-del"]');
ok(!log.otp.length, 'Annuler : aucun e-mail envoyé');

await click('[data-act="acc-del"]'); await p.waitForSelector('[data-act="acc-del-send"]');
await click('[data-act="acc-del-send"]'); await p.waitForSelector('[data-act="acc-del-go"]');
ok(log.otp.length === 1 && log.otp[0].email === 'del@suppr' && log.otp[0].create_user === false, 'code demandé sans création de compte');
await p.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await shot('2-code');

// Code faux, puis code trop court.
await p.fill('#acc-code', '111111'); await click('[data-act="acc-del-go"]');
await p.waitForFunction(() => !document.getElementById('acc-err').hidden);
ok(/Code incorrect ou expiré/.test(await errText()), 'code faux : « ' + await errText() + ' »');
ok(+psql(`select count(*) from auth.users where id = '${U}'`) === 1, 'code faux : compte intact');
await p.fill('#acc-code', '12'); await click('[data-act="acc-del-go"]');
ok(/au moins 6 chiffres/.test(await errText()), 'code trop court refusé');
ok(log.verify.length === 1, 'code trop court : rien envoyé');
// Entrée dans le champ : ne supprime rien (bouton à toucher).
await p.fill('#acc-code', codeOk);
ok(await errText() === '', 'saisie : message d\'erreur effacé');
await p.press('#acc-code', 'Enter'); await p.waitForTimeout(300);
ok(log.verify.length === 1, 'Entrée ne lance pas la suppression');
await shot('3-code-saisi');

await click('[data-act="acc-del-go"]');
await p.waitForFunction(() => !ACC.s, null, { timeout: 10000 }).catch(() => { });
await p.waitForTimeout(400);
ok(await p.evaluate(() => !ACC.s), 'déconnecté après la suppression');
ok(+psql(`select count(*) from auth.users where id = '${U}'`) === 0, 'compte effacé');
ok(+psql(`select count(*) from public.user_data where user_id = '${U}'`) === 0, 'données en ligne effacées');
ok(+psql(`select count(*) from zeste_party.parties where host_id = '${U}'`) === 0, 'party effacée');
ok(+psql(`select count(*) from storage.objects where name like '${U}/%'`) === 0, 'photos du compte effacées');
ok(log.storage.length === 1 && log.storage[0].amr && log.storage[0].amr[0].method === 'otp', 'photos effacées avec la session du code');
ok(+psql(`select count(*) from storage.objects where name like '${V}/%'`) === 1 && +psql(`select count(*) from public.user_data where user_id = '${V}'`) === 1, 'autre compte intact');
const after = await p.evaluate(() => ({ photo: (realS().recipes.find(r => r.id === 'ma-creation') || {}).photo || '', host: PT.host, n: realS().recipes.length, acc: document.getElementById('acc-panel').textContent }));
ok(after.photo.startsWith('data:image/jpeg'), 'photo de la création gardée sur l\'appareil');
ok(after.host === null, 'party retirée de l\'appareil');
ok(/Créer un compte/.test(after.acc), 'panneau de connexion affiché');
ok(log.logout.length === 0, 'aucune déconnexion des autres appareils demandée');
await p.waitForTimeout(400); await p.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await shot('4-apres');
// Données de l'appareil gardées après un redémarrage.
await p.evaluate(() => flushSave()); await boot();
ok(await p.evaluate(() => !ACC.s && realS().recipes.some(r => r.id === 'ma-creation' && r.photo.startsWith('data:'))), 'après redémarrage : sans compte, création et photo là');

// Se déconnecter ne ferme que la session de cet appareil.
const W = psql(`insert into auth.users (email) values ('w@suppr') returning id`).split('\n')[0];
await p.evaluate(async ({ t, uid }) => { await accSetSession({ access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'w@suppr', uid }); await accLogout(); }, { t: jwt(W), uid: W });
await p.waitForTimeout(300);
ok(log.logout.length === 1 && log.logout[0] === '?scope=local', 'déconnexion : cet appareil seulement (' + log.logout.join() + ')');

// « Se connecter » depuis l'écran Party : après la connexion, retour à cet écran.
await p.evaluate(() => { closeSheetRaw(); navView('home'); }); await p.waitForTimeout(200);
await p.click('.topbar [data-act="party-open"]'); await p.waitForSelector('[data-act="party-login"]');
await p.click('[data-act="party-login"]');
await p.waitForFunction(() => UI.view === 'data' && !sheetState, null, { timeout: 5000 }).catch(() => { });
ok(await p.evaluate(() => UI.view === 'data' && !sheetState && !!document.querySelector('#acc-email')), 'Party sans compte : « Se connecter » ouvre la connexion');
await p.evaluate(async ({ t, uid }) => { await accLoggedIn({ access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'w@suppr', uid }); }, { t: jwt(W), uid: W });
await p.waitForSelector('[data-act="party-launch-open"]', { timeout: 5000 }).catch(() => { });
ok(await p.evaluate(() => sheetState && sheetState.type === 'party' && !!document.querySelector('[data-act="party-launch-open"]')), 'connecté : retour à l\'écran Party, prêt à lancer');
ok(!p.errors.length, 'aucune erreur JS (' + p.errors.join(' | ') + ')');
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}/compte-*.png`);
await browser.close(); web.close();
process.exit(fail ? 1 : 0);
