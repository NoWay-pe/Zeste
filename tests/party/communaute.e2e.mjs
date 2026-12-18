// Publications pour tous en situation : l'appli (servie en local) dans de vrais navigateurs, branchée sur le Postgres et le PostgREST
// de tests/party (voir e2e.sh). Une créatrice (Léa), un modérateur (Max), un lecteur (Bob) et un visiteur sans compte.
// Supabase Storage est imité ici : chaque envoi ou suppression est vérifié avec les règles de storage.objects et les droits du jeton.
// Captures d'écran dans $OUT (défaut /tmp/zeste-e2e), préfixe communaute-.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const API = process.env.API || 'http://localhost:54330', OUT = process.env.OUT || '/tmp/zeste-e2e', WEB_PORT = +(process.env.WEB_PORT || 54331) + 2;
const SECRET = 'zeste-test-secret-zeste-test-secret-0123456789', SBURL = 'https://wrmmhvtteqqrawtqviaq.supabase.co';
fs.mkdirSync(OUT, { recursive: true });
const psql = q => execFileSync('sh', ['-c', `${process.env.PSQL} -At -v ON_ERROR_STOP=1 -c "$Q"`], { env: { ...process.env, Q: q }, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = sub => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 86400 }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const subOf = auth => { try { return JSON.parse(Buffer.from((auth || '').slice(7).split('.')[1], 'base64url').toString()).sub; } catch (e) { return null; } };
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

// Comptes.
psql(`delete from auth.users where email like '%@commu-e2e'`);
psql(`delete from public.community_recipes`); psql(`delete from storage.objects where bucket_id = 'photos' and name like 'communaute/%'`);
const user = e => psql(`insert into auth.users (email) values ('${e}') returning id`).split('\n')[0];
const LEA = user('lea@commu-e2e'), MAX = user('max@commu-e2e'), BOB = user('bob@commu-e2e'), R2 = user('r2@commu-e2e'), R3 = user('r3@commu-e2e');
psql(`insert into public.moderators (user_id) values ('${MAX}')`);

// Stockage imité : fichiers en mémoire, droits vérifiés par les règles de storage.objects (rôle authenticated et jeton du compte).
const FILES = new Map(), log = { put: [], del: [], denied: [] };
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
const asUser = (sub, q) => { try { psql(`begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${sub}","role":"authenticated"}', true); ${q}; commit;`); return true; } catch (e) { return false; } };
async function storage(route, r, u) {
  const json = (status, o) => route.fulfill({ status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  const pub = /^\/storage\/v1\/object\/public\/([a-z-]+)\/(.+)$/.exec(u.pathname), obj = /^\/storage\/v1\/object\/([a-z-]+)\/(.+)$/.exec(u.pathname);
  if (pub && r.method() === 'GET') {
    const k = pub[1] + '/' + pub[2];
    return FILES.has(k) ? route.fulfill({ status: 200, headers: { 'content-type': 'image/jpeg', 'access-control-allow-origin': '*' }, body: FILES.get(k) }) : json(400, { error: 'not_found' });
  }
  if (obj && r.method() === 'POST') {
    const [, bucket, name] = obj, sub = subOf(r.headers().authorization);
    if (!sub || !/^[A-Za-z0-9._\/-]+$/.test(name) || !asUser(sub, `insert into storage.objects (bucket_id, name) values ('${bucket}', '${name}')`)) { log.denied.push(bucket + '/' + name); return json(403, { message: 'new row violates row-level security policy' }); }
    FILES.set(bucket + '/' + name, r.postDataBuffer() || JPEG); log.put.push({ who: sub, key: bucket + '/' + name });
    return json(200, { Key: bucket + '/' + name });
  }
  if (obj && r.method() === 'DELETE') {
    const [, bucket, name] = obj, sub = subOf(r.headers().authorization);
    const n = sub && /^[A-Za-z0-9._\/-]+$/.test(name) ? psql(`select count(*) from storage.objects where bucket_id = '${bucket}' and name = '${name}'`) : '0';
    if (n !== '1' || !asUser(sub, `delete from storage.objects where bucket_id = '${bucket}' and name = '${name}'`) || psql(`select count(*) from storage.objects where bucket_id = '${bucket}' and name = '${name}'`) !== '0') { log.denied.push('suppr ' + bucket + '/' + name); return json(403, { message: 'refusé' }); }
    FILES.delete(bucket + '/' + name); log.del.push({ who: sub, key: bucket + '/' + name });
    return json(200, [{ name }]);
  }
  return json(404, {});
}

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1360, height: 900 } };
async function page(name, opt) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
  await c.route(SBURL + '/**', async route => {
    const r = route.request(), u = new URL(r.url());
    if (u.pathname.startsWith('/storage/')) return storage(route, r, u);
    if (!u.pathname.startsWith('/rest/v1/')) return route.fulfill({ status: 404, body: '{}' });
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
const shot = (p, n) => p.screenshot({ path: path.join(OUT, 'communaute-' + n + '.png') });
const boot = async p => { await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0); };
async function login(p, uid, email) {
  await boot(p);
  await p.evaluate(async ({ t, uid, email }) => { await idbSet('account', { access_token: t, refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email, uid }); await idbSet('sync', { uid, base: null, at: {}, lastAt: 0 }); }, { t: jwt(uid), uid, email });
  await boot(p);
  await p.waitForFunction(() => CM.checkedAt > 0, null, { timeout: 8000 });
}
const click = (p, sel) => p.$eval(sel, b => b.click());
const toastText = p => p.$eval('#toast', t => t.hidden ? '' : t.textContent);
const errText = p => p.$eval('#cm-err', e => e.hidden ? '' : e.textContent).catch(() => '');
const badge = p => p.$eval('.nav .data-badge', b => b.hidden ? 0 : +b.textContent);
const refresh = p => p.evaluate(async () => { await refreshCatalog(); });
const sec = p => p.$eval('#cm-sec', e => e.textContent.replace(/\s+/g, ' ')).catch(() => '');
const req = q => psql(`select ${q} from public.community_requests where author = '${LEA}' order by id desc limit 1`);

// ---------- Léa : une création avec photo, publiée pour tous ----------
const lea = await page('Léa', MOBILE);
await login(lea, LEA, 'lea@commu-e2e');
ok(await lea.evaluate(() => CM.name === '' && !CM.mod), 'Léa : profil lu, pas de nom affiché, pas modératrice');
await lea.evaluate(() => {
  S.recipes.push({ id: 'r-lea1', name: 'Fizz de Léa', origin: 'Original', by: 'me', method: 'Shaker', glass: 'Coupe', garn: '', rim: '', color: '#E2232E', photo: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', flavor: { su: 2, ac: 3, am: 1, as: 0, fo: 3 }, tags: ['Festif'], ings: [{ id: 'gin', qty: 4, unit: 'cl' }, { id: 'citron', qty: 2, unit: 'cl' }, { id: 'sirop-sucre', qty: 1.5, unit: 'cl' }], steps: ['Shaker avec de la glace.', 'Allonger d\'eau gazeuse.'], note: 'Ma recette', parent: '' });
  S.ings['sirop-lea'] = { name: 'Sirop de Léa', cat: 'Sirop de Léa', fam: 'Mes ingrédients', sub: '', abv: 0, custom: true };
  S.recipes.push({ id: 'r-lea2', name: 'Secret de Léa', origin: 'Original', by: 'me', method: 'Dans le verre', glass: 'Highball', garn: '', rim: '', color: '#FFC21A', photo: '', flavor: {}, tags: [], ings: [{ id: 'vodka', qty: 4, unit: 'cl' }, { id: 'sirop-lea', qty: 2, unit: 'cl' }], steps: ['Mélanger.'], note: '', parent: '' });
  S.recipes.push({ id: 'r-lea3', name: 'Mule de Léa', origin: 'Original', by: 'other', author: 'Un ami', method: 'Dans le verre', glass: 'Mug cuivre', garn: '', rim: '', color: '#FFC21A', photo: '', flavor: {}, tags: [], ings: [{ id: 'vodka', qty: 4, unit: 'cl' }], steps: [], note: '', parent: '' });
  save();
});
await lea.evaluate(() => openDetail('r-lea3'));
ok(/Publication impossible.*quelqu'un d'autre/.test(await sec(lea)) && !(await lea.$('[data-act="cm-pub-open"]')), 'recette d\'un autre barman : pas de bouton, raison dite');
await lea.evaluate(() => { S.recipes.push({ id: 'r-lea4', name: 'Renommée', origin: 'Original', by: 'me', ver: true, parent: 'margarita', method: 'Shaker', glass: 'Coupe', garn: '', garnish: '', rim: '', color: '#FFC21A', photo: '', flavor: {}, tags: [], ings: [{ id: 'vodka', qty: 4, unit: 'cl' }], steps: [], note: '' }); closeSheetRaw(); openDetail('r-lea4'); });
ok(/Publication impossible.*ma version.*même renommée/.test(await sec(lea)) && !(await lea.$('[data-act="cm-pub-open"]')), 'ma version renommée : pas de bouton, raison dite');
await lea.$eval('#cm-sec', e => e.scrollIntoView({ block: 'center' })); await shot(lea, '0-ma-version');
await click(lea, '[data-act="new-variant"][data-id="r-lea4"]'); await lea.waitForSelector('#rf-name');
ok(await lea.evaluate(() => $('#rf-parent').value === 'Margarita' && $('#rf-name').value === 'Margarita (variante)' && [...document.querySelectorAll('.f-ing')].some(i => /vodka/i.test(i.value))), 'variante d\'une ma version : rattachée à l\'original, contenu de la version');
await lea.evaluate(() => { closeSheetRaw(); openDetail('margarita'); });
ok(!(await lea.$('#cm-sec')), 'recette du catalogue : rien sur la publication');
await lea.evaluate(() => { S.recipes = S.recipes.filter(r => r.id !== 'r-lea4'); save(); });
await lea.evaluate(() => { closeSheetRaw(); openDetail('r-lea2'); });
await click(lea, '[data-act="cm-pub-open"]'); await lea.waitForSelector('#cm-sec .warn');
ok(/Sirop de Léa/.test(await sec(lea)) && !(await lea.$('[data-act="cm-pub-send"]')), 'ingrédient créé sur l\'appareil : publication bloquée, à remplacer');
await lea.evaluate(() => { closeSheetRaw(); openDetail('r-lea1'); });
ok(/Publier pour tous/.test(await sec(lea)), 'création perso : section « Publier pour tous »');
await click(lea, '[data-act="cm-pub-open"]'); await lea.waitForSelector('#cm-name-pub');
await lea.$eval('#cm-sec', e => e.scrollIntoView({ block: 'start' })); await shot(lea, '1-publier');
ok(/sa photo/.test(await sec(lea)) && /licence gratuite, non exclusive/.test(await sec(lea)), 'récapitulatif : photo, licence accordée à Zeste');
ok(/La photo n'est pas générée par, ou en partie par, une IA autre que pour un travail de retouche\./.test(await sec(lea)), 'certification : photo non générée par IA');
await click(lea, '[data-act="cm-pub-send"]');
ok(/2 à 30 caractères/.test(await errText(lea)), 'sans nom affiché : refusé (' + await errText(lea) + ')');
await lea.fill('#cm-name-pub', 'Zeste officiel'); await click(lea, '[data-act="cm-pub-send"]');
ok(/mot réservé/.test(await errText(lea)), 'nom réservé refusé dans l\'appli');
await lea.fill('#cm-name-pub', 'Léa B.'); await click(lea, '[data-act="cm-pub-send"]');
ok(/certifier/.test(await errText(lea)), 'case de certification obligatoire');
ok(psql(`select count(*) from public.community_requests where author = '${LEA}'`) === '0', '… rien n\'est envoyé tant qu\'elle n\'est pas cochée');
await lea.check('#cm-ok'); await click(lea, '[data-act="cm-pub-send"]');
await lea.waitForFunction(() => (realS().recipes.find(r => r.id === 'r-lea1') || {}).pubId, null, { timeout: 10000 });
// Le message suit la relecture des demandes (cmMineLoad), quelques millisecondes après pubId : l'attendre.
await lea.waitForFunction(() => /Envoyée à la modération/.test(document.querySelector('#toast').textContent), null, { timeout: 5000 }).catch(() => { });
ok(/Envoyée à la modération/.test(await toastText(lea)), 'message : envoyée à la modération');
const RID = await lea.evaluate(() => realS().recipes.find(r => r.id === 'r-lea1').pubId);
ok(/^cm-[a-z0-9]{10}$/.test(RID), 'la création garde l\'identifiant de sa publication');
ok(psql(`select public_name from public.profiles where id = '${LEA}'`) === 'Léa B.', 'nom affiché enregistré dans le profil');
ok(req('state') === 'pending' && req('author_name') === 'Léa B.' && req('kind') === 'publish', 'demande en attente, avec le nom affiché');
const sentPhoto = req(`data->>'photo'`);
ok(sentPhoto.startsWith(`${SBURL}/storage/v1/object/public/user-photos/${LEA}/`) && FILES.has(sentPhoto.slice((SBURL + '/storage/v1/object/public/').length)), 'photo envoyée d\'abord dans le dossier du compte');
ok(!/rating|Mon avis|notes/.test(req('data::text')), 'ni étoiles ni avis dans ce qui part');
await lea.waitForSelector('[data-act="cm-cancel"]');
ok(/En attente de validation/.test(await sec(lea)), 'fiche : « En attente de validation »');
await shot(lea, '2-en-attente');

// ---------- Max, modérateur : pastille, file, correction demandée ----------
const max = await page('Max', DESKTOP);
await login(max, MAX, 'max@commu-e2e');
ok(await max.evaluate(() => CM.mod), 'Max reconnu comme modérateur');
ok(await max.$eval('.top-btn .data-badge', b => !b.hidden && b.textContent === '1'), 'pastille sur Données : 1 recette à valider');
await max.evaluate(() => navView('data'));
ok(/1 recette à valider/.test(await max.$eval('#view', e => e.textContent)), 'Données : panneau Modération');
await click(max, '[data-act="view"][data-v="mod"]'); await max.waitForSelector('.mod-card');
const card = await max.$eval('.mod-card', e => e.textContent.replace(/\s+/g, ' '));
ok(/Nouvelle recette/.test(card) && /Léa B\./.test(card) && /Fizz de Léa/.test(card) && /Gin/.test(card) && /Allonger/.test(card), 'file : nom, recette, ingrédients et étapes');
ok(await max.$eval('.mod-prev img', i => i.src.includes('/user-photos/')), 'aperçu avec la photo envoyée');
await shot(max, '3-moderation');
const QID = psql(`select id from public.community_requests where author = '${LEA}' and state = 'pending'`);
await max.selectOption(`#md-code-${QID}`, 'photo'); await max.fill(`#md-ans-${QID}`, 'Merci de prendre la photo du verre.');
await click(max, `[data-act="cm-dec"][data-v="changes"][data-id="${QID}"]`);
await max.waitForFunction(() => !CM.queue.length, null, { timeout: 8000 });
ok(req('state') === 'changes' && req('code') === 'photo', 'correction demandée, motif « photo »');
ok(!log.put.some(x => x.key.startsWith('photos/')), 'correction : aucune photo copiée');
ok(await max.$eval('.top-btn .data-badge', b => b.hidden), 'pastille du modérateur effacée');

// ---------- Léa voit la décision, corrige, renvoie ----------
await lea.evaluate(async () => { await cmCheck(true); });
ok(await badge(lea) === 1, 'pastille de Léa : une décision');
await lea.evaluate(() => { closeSheetRaw(); openDetail('r-lea1'); });
ok(/Correction demandée.*Photo non libre.*prendre la photo du verre/.test(await sec(lea)), 'fiche : correction demandée, motif et réponse');
await shot(lea, '4-correction');
await lea.evaluate(() => { closeSheetRaw(); navView('data'); });
ok(/Mes publications.*Fizz de Léa.*Correction demandée/.test(await lea.$eval('#view', e => e.textContent.replace(/\s+/g, ' '))), 'Données : Mes publications');
await wait(400);
ok(await badge(lea) === 0, 'Données vues : pastille effacée');
await lea.evaluate(() => { const r = realS().recipes.find(x => x.id === 'r-lea1'); r.note = 'Ma recette, photo du verre.'; save(); openDetail('r-lea1'); });
await click(lea, '[data-act="cm-pub-open"]'); await lea.waitForSelector('#cm-ok');
ok(/Création de Léa B\./.test(await sec(lea)) && !(await lea.$('#cm-name-pub')), 'nom déjà choisi : rappelé, pas redemandé');
await lea.check('#cm-ok'); await click(lea, '[data-act="cm-pub-send"]');
await lea.waitForSelector('[data-act="cm-cancel"]');
ok(req('state') === 'pending' && req('recipe_id') === RID, 'recette corrigée renvoyée, même publication');

// ---------- Max valide : la photo passe dans l'espace public ----------
await max.evaluate(async () => { await cmModLoad(); render(); });
const QID2 = psql(`select id from public.community_requests where author = '${LEA}' and state = 'pending'`);
await click(max, `[data-act="cm-dec"][data-v="accept"][data-id="${QID2}"]`);
await max.waitForFunction(() => !CM.queue.length, null, { timeout: 8000 });
const pubPhoto = psql(`select data->>'photo' from public.community_recipes where id = '${RID}'`);
ok(new RegExp(`/photos/communaute/${RID}-\\d+\\.jpg$`).test(pubPhoto), 'publiée, photo copiée dans photos/communaute/');
ok(log.put.some(x => x.who === MAX && pubPhoto.endsWith(x.key)), '… par le modérateur, règles de stockage respectées');
ok(psql(`select author_name from public.community_recipes where id = '${RID}'`) === 'Léa B.', 'publiée sous le nom affiché');

// ---------- visiteur sans compte : la recette dans le catalogue ----------
const anon = await page('Visiteur', MOBILE);
await boot(anon); await refresh(anon);
const seen = await anon.evaluate(id => { const r = S.recipes.find(x => x.id === id); return r && { label: origLabel(r), photo: r.photo, note: r.note, credit: r.photoCredit }; }, RID);
ok(seen && seen.label === 'Création de Léa B.' && seen.note === 'Ma recette, photo du verre.', 'visiteur : recette publiée, « Création de Léa B. »');
ok(seen && seen.photo === pubPhoto && seen.credit && seen.credit.by === 'Léa B.', 'photo publique, créditée à son autrice');
await anon.evaluate(() => { navView('catalogue'); UI.f.origin = 'community'; renderResults(); });
ok(await anon.$$eval('#results [data-act="open"]', l => l.length) === 1, 'filtre « Communauté » : la recette seule');
ok(/Communauté/.test(await anon.$eval('#cf-origin', s => s.textContent).catch(() => '')) || await anon.evaluate(() => ORIGIN_F.some(x => x[0] === 'community')), 'filtre Origine : « Communauté »');
await anon.evaluate(id => openDetail(id), RID); await anon.waitForSelector('[data-act="cm-report-open"]');
ok(/Création de Léa B\./.test(await anon.$eval('.dhead .orig', e => e.textContent)), 'fiche : « Création de Léa B. » en tête');
await shot(anon, '5-fiche-publiee');
await click(anon, '[data-act="cm-report-open"]'); await anon.waitForSelector('[data-act="cm-login"]');
ok(/compte est nécessaire.*contact@zeste-cocktail\.fr/.test(await anon.$eval('.cm-sec', e => e.textContent.replace(/\s+/g, ' '))), 'signaler sans compte : se connecter, ou écrire à contact@');
ok(await anon.evaluate(id => location.hash.includes(id) || shareLink(S.recipes.find(r => r.id === id)).includes(id), RID), 'recette publiée : lien de partage');

// ---------- Léa : pas de doublon, modification ----------
await refresh(lea); await lea.evaluate(async () => { await cmCheck(true); });
ok(await lea.evaluate(id => !S.recipes.some(r => r.id === id), RID), 'Léa : pas de copie de sa propre recette dans son catalogue');
await lea.evaluate(() => { closeSheetRaw(); openDetail('r-lea1'); });
ok(/Publiée pour tous.*Création de Léa B\./.test(await sec(lea)) && !(await lea.$('[data-act="cm-pub-open"]')), 'fiche : « Publiée pour tous », rien à renvoyer');
await lea.evaluate(() => { const r = realS().recipes.find(x => x.id === 'r-lea1'); r.steps = [...r.steps, 'Servir aussitôt.']; save(); openDetail('r-lea1', true); });
ok(/a changé depuis son envoi/.test(await sec(lea)), 'recette modifiée : « Envoyer la modification »');
await click(lea, '[data-act="cm-pub-open"]'); await lea.check('#cm-ok'); await click(lea, '[data-act="cm-pub-send"]');
await lea.waitForSelector('[data-act="cm-cancel"]');
ok(req('kind') === 'update' && /version publiée reste en ligne/.test(await sec(lea)), 'modification en attente, la version publiée reste en ligne');
await max.evaluate(async () => { await cmModLoad(); render(); });
ok(/Modification d'une recette publiée/.test(await max.$eval('.mod-card', e => e.textContent)), 'file : modification');
const QID3 = psql(`select id from public.community_requests where author = '${LEA}' and state = 'pending'`);
await click(max, `[data-act="cm-dec"][data-v="accept"][data-id="${QID3}"]`);
await max.waitForFunction(() => !CM.queue.length, null, { timeout: 8000 });
const pubPhoto2 = psql(`select data->>'photo' from public.community_recipes where id = '${RID}'`);
ok(psql(`select data->'steps'->>2 from public.community_recipes where id = '${RID}'`) === 'Servir aussitôt.', 'modification publiée');
ok(pubPhoto2 !== pubPhoto && !FILES.has(pubPhoto.slice((SBURL + '/storage/v1/object/public/').length)) && psql(`select count(*) from storage.objects where bucket_id = 'photos' and name like 'communaute/${RID}%'`) === '1', 'ancienne photo publique effacée : une seule par recette');

// ---------- Bob garde la recette, la signale ; masquée au 3e signalement ----------
const bob = await page('Bob', MOBILE);
await login(bob, BOB, 'bob@commu-e2e');
await refresh(bob);
await bob.evaluate(id => { S.lists.find(l => l.id === 'fav').items.push(id); S.ratings[id] = 4; save(); }, RID);
await bob.evaluate(id => openDetail(id), RID);
await click(bob, '[data-act="cm-report-open"]'); await bob.waitForSelector('#cm-rep-why');
await bob.selectOption('#cm-rep-why', 'texte'); await bob.fill('#cm-rep-note', 'Texte copié d\'un livre');
await shot(bob, '6-signaler');
await click(bob, '[data-act="cm-report-send"]');
await bob.waitForFunction(() => /Signalement envoyé/.test(document.getElementById('toast').textContent));
ok(psql(`select reason || ':' || note from public.community_reports where reporter = '${BOB}'`) === 'texte:Texte copié d\'un livre', 'signalement enregistré, motif et précision');
await click(bob, '[data-act="cm-report-open"]'); await bob.waitForSelector('#cm-rep-why'); await click(bob, '[data-act="cm-report-send"]');
await bob.waitForFunction(() => !document.getElementById('cm-err').hidden);
ok(/déjà signalée/.test(await errText(bob)), 'deuxième signalement du même compte : refusé');
for (const who of [R2, R3]) await fetch(`${API}/rpc/community_report`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt(who) }, body: JSON.stringify({ p_recipe: RID, p_reason: 'photo' }) });
ok(psql(`select hidden from public.community_recipes where id = '${RID}'`) === 't', '3e signalement : masquée');
await bob.evaluate(() => closeSheetRaw()); await refresh(bob);
const kept = await bob.evaluate(id => { const r = realS().recipes.find(x => x.id === id); return r && { src: r.src || '', keptOf: r.keptOf, inList: realS().lists.find(l => l.id === 'fav').items.includes(id) }; }, RID);
ok(kept && kept.src === '' && kept.keptOf === 'cm:' + RID && kept.inList, 'Bob : copie gardée (dans ses favoris), comme après une party');
await refresh(anon);
ok(await anon.evaluate(id => !S.recipes.some(r => r.id === id), RID), 'visiteur : la recette masquée disparaît');
await lea.evaluate(async () => { await cmCheck(true); openDetail('r-lea1', true); });
ok(/Masquée après des signalements/.test(await sec(lea)), 'Léa : « Masquée après des signalements »');

// ---------- Max : signalements, réaffichage ----------
await max.evaluate(async () => { await cmCheck(true); render(); });
ok(await max.$eval('.top-btn .data-badge', b => b.textContent) === '1', 'pastille du modérateur : une recette signalée');
const rep = await max.$$eval('.mod-card', l => l.map(e => e.textContent.replace(/\s+/g, ' ')).join(' | '));
ok(/masquée/.test(rep) && /Texte inapproprié.*Texte copié d'un livre/.test(rep) && (rep.match(/Photo qui n'est pas/g) || []).length === 2, 'signalements : motifs, précisions, état masqué');
await shot(max, '7-signalements');
await click(max, `[data-act="cm-modact"][data-v="show"][data-id="${RID}"]`);
await max.waitForFunction(() => !CM.reports.length, null, { timeout: 8000 });
ok(psql(`select hidden from public.community_recipes where id = '${RID}'`) === 'f' && psql(`select count(*) from public.community_reports where recipe_id = '${RID}' and state = 'open'`) === '0', 'réaffichée, signalements classés');
await refresh(bob);
ok(await bob.evaluate(id => { const r = realS().recipes.find(x => x.id === id); return !!r && r.src === 'builtin' && r.community && !r.keptOf; }, RID), 'Bob : la copie gardée redevient la recette publiée');

// ---------- Léa demande le retrait ----------
await lea.evaluate(() => openDetail('r-lea1', true));
await click(lea, '[data-act="cm-remove-open"]'); await lea.waitForSelector('#cm-rem-note');
await lea.fill('#cm-rem-note', 'Non.'); await click(lea, '[data-act="cm-remove-send"]');
ok(/10 caractères/.test(await errText(lea)), 'retrait : motif trop court refusé');
await lea.fill('#cm-rem-note', 'Je préfère la garder pour mon bar.'); await click(lea, '[data-act="cm-remove-send"]');
await lea.waitForFunction(() => /Demande de retrait envoyée/.test((document.getElementById('cm-sec') || {}).textContent || ''), null, { timeout: 8000 });
ok(req('kind') === 'remove' && req('state') === 'pending', 'demande de retrait en attente');
await max.evaluate(async () => { await cmModLoad(); render(); });
const QID4 = psql(`select id from public.community_requests where author = '${LEA}' and state = 'pending'`);
ok(/Demande de retrait.*Je préfère la garder/.test(await max.$eval('.mod-card', e => e.textContent.replace(/\s+/g, ' '))), 'file : demande de retrait et son motif');
await click(max, `[data-act="cm-dec"][data-v="accept"][data-id="${QID4}"]`);
await max.waitForFunction(() => !CM.queue.length, null, { timeout: 8000 });
ok(psql(`select count(*) from public.community_recipes where id = '${RID}'`) === '0', 'retrait accepté : recette retirée');
ok(!FILES.has(pubPhoto2.slice((SBURL + '/storage/v1/object/public/').length)) && psql(`select count(*) from storage.objects where name like 'communaute/${RID}%'`) === '0', '… et sa photo publique effacée');
await lea.evaluate(async () => { await cmCheck(true); openDetail('r-lea1', true); });
ok(/Retirée du catalogue de tous/.test(await sec(lea)), 'Léa : « Retirée du catalogue de tous »');
await refresh(bob);
ok(await bob.evaluate(id => { const r = realS().recipes.find(x => x.id === id); return !!r && r.keptOf === 'cm:' + id; }, RID), 'Bob : copie gardée après le retrait');

// ---------- nom affiché dans Compte, party, ancien membre ----------
await lea.evaluate(() => { closeSheetRaw(); navView('data'); });
ok(await lea.$eval('#cm-name', i => i.value) === 'Léa B.', 'Compte : nom affiché');
await lea.fill('#cm-name', 'Admin Léa'); await click(lea, '[data-act="cm-name-save"]');
ok(await lea.$eval('#cm-name-err', e => !e.hidden && /mot réservé/.test(e.textContent)), 'Compte : nom réservé refusé');
await lea.fill('#cm-name', 'Léa Bouchard'); await lea.press('#cm-name', 'Enter');
await lea.waitForFunction(() => CM.name === 'Léa Bouchard', null, { timeout: 8000 });
ok(psql(`select public_name from public.profiles where id = '${LEA}'`) === 'Léa Bouchard', 'Compte : nouveau nom enregistré (Entrée)');
await lea.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await shot(lea, '8-compte');
ok(await lea.evaluate(async () => { PT.prof = null; return (await partyProfile()).name; }) === 'Léa Bouchard', 'party : le nom affiché est proposé comme prénom');
// Une deuxième recette publiée, puis le compte supprimé : « Création d'un ancien membre ».
await fetch(`${API}/rpc/community_submit`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt(LEA) }, body: JSON.stringify({ p_data: { name: 'Tonic de Léa', ings: [{ id: 'gin', qty: 4, unit: 'cl' }, { id: 'tonic', qty: 10, unit: 'cl' }], steps: ['Verser.'] }, p_consent: true }) });
await max.evaluate(async () => { await cmModLoad(); render(); });
const QID5 = psql(`select id from public.community_requests where author = '${LEA}' and state = 'pending'`);
await click(max, `[data-act="cm-dec"][data-v="accept"][data-id="${QID5}"]`);
await max.waitForFunction(() => !CM.queue.length, null, { timeout: 8000 });
psql(`delete from auth.users where id = '${LEA}'`);
await refresh(anon);
ok(await anon.evaluate(() => { const r = S.recipes.find(x => x.name === 'Tonic de Léa'); return r && origLabel(r); }) === "Création d'un ancien membre", 'compte supprimé : « Création d\'un ancien membre »');

// ---------- pages ----------
await anon.evaluate(() => { closeSheetRaw(); navView('home'); }); await wait(300);
ok(/Conditions d'utilisation/.test(await anon.$eval('#view .legal', e => e.textContent)), 'bas de page : Conditions d\'utilisation');
await click(anon, '#view .legal [data-v="terms"]'); await wait(150);
const terms = await anon.$eval('#view', e => e.textContent.replace(/\s+/g, ' '));
ok(/licence gratuite, non exclusive et sans limite de durée/.test(terms) && /ancien membre/.test(terms) && /Signaler/.test(terms) && /droit français/.test(terms), 'Conditions d\'utilisation : licence, retrait, signalement, droit applicable');
ok(!/\btu\b|\bton\b|\btes\b/i.test(terms), 'Conditions : pas de tutoiement');
await shot(anon, '9-conditions');
await anon.evaluate(() => navView('privacy'));
ok(/Publications pour tous/.test(await anon.$eval('#publications', e => e.textContent)), 'Confidentialité : publications pour tous');
await anon.evaluate(() => navView('mod'));
ok(/Réservé aux comptes de la modération/.test(await anon.$eval('#view', e => e.textContent)), 'Modération : réservée');

for (const p of [lea, max, anon, bob]) ok(!p.errors.length, `${p.label} : aucune erreur JS (${p.errors.join(' ; ')})`);
ok(!log.denied.length, 'aucun envoi refusé par les règles de stockage (' + log.denied.join(', ') + ')');
await browser.close(); web.close();
console.log(`\nCommunauté en situation : ${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}/communaute-*.png`);
if (fail) process.exit(1);
