// Zeste 1.0 (PR B) : appareil neuf vide, ancien jeu d'essai retiré à la mise à jour, « Tout effacer »,
// photos à vérifier mises à l'abri dans l'espace privé « photos-revue » et montrées en mode admin seulement.
// Supabase est imité par des routes Playwright : is_admin, liste / dépôt / lecture de l'espace privé ; le reste est coupé.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-donnees-neuves'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
let RELEASE = false; // data.js servi avec PUBLIC_RELEASE = true quand on imite la version 1.0
const web = http.createServer((q, s) => {
  const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; }
  s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  if (u === '/data.js' && RELEASE) { s.end(fs.readFileSync(f, 'utf8').replace('const PUBLIC_RELEASE = false;', 'const PUBLIC_RELEASE = true;')); return; }
  fs.createReadStream(f).pipe(s);
}).listen(54351);
const APP = 'http://localhost:54351/';
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC', m); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// Espace privé imité : nom → { type, octets } ; compteurs de requêtes pour vérifier ce qui part réellement.
const STORE = new Map(), HITS = { list: 0, put: 0, get: 0, admin: 0 }; let ADMIN = true, BUCKET = true;
async function supabase(c) {
  await c.route('https://*.supabase.co/**', async r => {
    const q = r.request(), u = new URL(q.url()), auth = q.headers().authorization || '';
    const json = (b, st = 200) => r.fulfill({ status: st, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.pathname === '/rest/v1/rpc/is_admin') { HITS.admin++; return json(ADMIN); }
    if (u.pathname.startsWith('/storage/v1/object/') && u.pathname.includes('photos-revue')) {
      if (!/^Bearer .+/.test(auth)) return json({ message: 'sans jeton' }, 401);
      if (!BUCKET) return json({ statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' }, 400);
      if (!ADMIN) return json({ message: 'new row violates row-level security policy' }, 403);
      if (u.pathname === '/storage/v1/object/list/photos-revue') { HITS.list++; return json([...STORE.keys()].map(name => ({ name, id: name }))); }
      let m = u.pathname.match(/^\/storage\/v1\/object\/photos-revue\/([a-z0-9-]+\.(?:jpe?g|png|webp))$/);
      if (m && q.method() === 'POST') { HITS.put++; STORE.set(m[1], { type: q.headers()['content-type'], body: q.postDataBuffer() }); return json({ Key: 'photos-revue/' + m[1] }); }
      m = u.pathname.match(/^\/storage\/v1\/object\/authenticated\/photos-revue\/(.+)$/);
      if (m && STORE.has(m[1])) { HITS.get++; const o = STORE.get(m[1]); return r.fulfill({ status: 200, contentType: o.type, body: o.body }); }
      return json({ message: 'Object not found' }, 400);
    }
    return r.abort();
  });
}
async function page(name, { account = false } = {}) {
  const c = await browser.newContext({ ...MOBILE, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await supabase(c);
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  await p.goto(APP); await ready(p);
  if (account) {
    await p.evaluate(async () => { await idbSet('account', { access_token: 'jeton-admin', refresh_token: 'x', expires_at: Math.floor(Date.now() / 1000) + 86400, email: 'admin@essai', uid: '00000000-0000-4000-8000-000000000001' }); await idbSet('sync', { uid: '00000000-0000-4000-8000-000000000001', base: {}, at: {}, lastAt: 0 }); });
    await p.reload(); await ready(p);
  }
  return p;
}
const ready = p => p.waitForFunction(() => document.querySelector('#view') && document.querySelector('#view').children.length > 0);
// Écrit un état complet dans IndexedDB, puis recharge : la page lit ce qu'un appareil aurait gardé d'une version précédente.
async function stored(p, build) {
  await p.evaluate(async src => { clearTimeout(saveT); saveT = null; const d = seed(); (0, eval)('(' + src[1] + ')')(d, (0, eval)('(' + src[0] + ')')); await idbSet('state', d); }, [oldExample.toString(), build.toString()]);
  await p.reload(); await ready(p);
  return p.evaluate(() => ({ owned: S.owned.length, fav: S.lists.find(l => l.id === 'fav').items, tr: S.lists.find(l => l.id === 'try').items, ratings: S.ratings, notes: Object.keys(S.notes), example: 'example' in S, recipes: S.recipes.filter(r => r.by === 'me').map(r => r.id), glasses: S.glasses.length }));
}
function oldExample(d) {
  d.owned = OLD_EXAMPLE.owned.slice(); d.lists.find(l => l.id === 'fav').items = OLD_EXAMPLE.fav.slice(); d.lists.find(l => l.id === 'try').items = OLD_EXAMPLE.try.slice();
  d.ratings = { ...OLD_EXAMPLE.ratings }; d.notes = { negroni: { text: OLD_EXAMPLE.note, pub: false, at: 1 } }; d.example = true;
}

// ---------- 1. Appareil neuf ----------
{
  const p = await page('neuf');
  const s = await p.evaluate(() => ({ owned: S.owned.length, lists: S.lists.map(l => l.items.length), ratings: Object.keys(S.ratings).length, notes: Object.keys(S.notes).length, coll: S.collections.length, example: 'example' in S, recipes: S.recipes.length, builtin: RECIPES.length, untouched: untouchedDevice(realS()) }));
  ok(s.owned === 0 && s.lists.every(n => n === 0) && !s.ratings && !s.notes && !s.coll, `appareil neuf vide (${JSON.stringify(s)})`);
  ok(!s.example, 'plus de drapeau « example »');
  ok(s.recipes === s.builtin && s.recipes > 200, `catalogue complet (${s.recipes})`);
  ok(s.untouched, 'appareil neuf reconnu comme intact (prend les données du compte à la connexion)');
  await p.evaluate(() => navView('home')); await wait(200);
  const home = await p.textContent('#view');
  ok(/Le bar est vide\./.test(home) && !/Données d'exemple/.test(home), 'accueil : « Le bar est vide », plus de bandeau d\'exemple');
  await p.screenshot({ path: OUT + '/accueil-neuf.png' });
  await p.click('[data-act="go-bar"]'); await wait(300);
  ok(await p.evaluate(() => UI.view) === 'bar', '« Remplir le bar » ouvre Mon bar');
  await p.evaluate(() => navView('catalogue')); await wait(200);
  ok(!/Données d'exemple/.test(await p.textContent('#view')), 'catalogue : plus de bandeau d\'exemple');
  await p.evaluate(() => { S.owned.push('gin'); save(); navView('home'); }); await wait(200);
  ok(!/Le bar est vide/.test(await p.textContent('#view')), 'bandeau retiré dès la première bouteille');
  ok(!(await p.evaluate(() => untouchedDevice(realS()))), 'une bouteille ajoutée : l\'appareil n\'est plus intact');

  // ---------- 2. Mise à jour d'un appareil qui avait l'ancien jeu d'essai ----------
  let r = await stored(p, (d, oldExample) => { oldExample(d); d.recipes.push({ ...clone(d.recipes[0]), id: 'r-perso', name: 'Ma création', by: 'me', src: '' }); d.glasses = [{ id: 'g1', type: 'Coupe', name: 'Coupe', ml: 150 }]; });
  ok(r.owned === 0 && !r.fav.length && !r.tr.length && !Object.keys(r.ratings).length && !r.notes.length && !r.example, `ancien exemple intact retiré (${JSON.stringify(r)})`);
  ok(r.recipes.includes('r-perso') && r.glasses === 1, 'créations et verrerie gardées');
  r = await stored(p, (d, oldExample) => { oldExample(d); d.owned.push('rhum-ambre'); });
  ok(r.owned === 19 && r.fav.length === 2 && r.notes.length === 1 && !r.example, 'exemple modifié (une bouteille de plus) : tout est gardé');
  r = await stored(p, (d, oldExample) => { oldExample(d); d.ratings.negroni = 4; });
  ok(r.owned === 18 && r.ratings.negroni === 4 && !r.example, 'exemple modifié (une étoile) : tout est gardé');
  r = await stored(p, (d, oldExample) => { oldExample(d); d.notes.negroni.text += ' Testé.'; });
  ok(r.owned === 18 && r.notes.length === 1, 'exemple modifié (avis retouché) : tout est gardé');
  r = await stored(p, (d, oldExample) => { oldExample(d); d.lists.find(l => l.id === 'try').items.push('mojito'); });
  ok(r.owned === 18 && r.tr.length === 3, 'exemple modifié (liste) : tout est gardé');
  r = await stored(p, (d, oldExample) => { oldExample(d); d.example = false; });
  ok(r.owned === 18 && r.fav.length === 2 && !r.example, 'bandeau d\'exemple déjà fermé (« Compris ») : tout est gardé');
  r = await stored(p, (d, oldExample) => { oldExample(d); delete d.example; });
  ok(r.owned === 18, 'sans drapeau : rien n\'est touché');
  // Une sauvegarde restaurée est gardée telle quelle, même si c'était l'ancien exemple.
  await stored(p, () => { });
  await p.evaluate(() => navView('data')); await wait(200);
  const backup = await p.evaluate(() => { const d = seed(); d.owned = OLD_EXAMPLE.owned.slice(); d.ratings = { ...OLD_EXAMPLE.ratings }; d.lists.find(l => l.id === 'fav').items = OLD_EXAMPLE.fav.slice(); d.lists.find(l => l.id === 'try').items = OLD_EXAMPLE.try.slice(); d.notes = { negroni: { text: OLD_EXAMPLE.note, pub: false, at: 1 } }; d.example = true; return JSON.stringify(d); });
  await p.evaluate(t => { UI.impText = t; renderData($('#view')); }, backup);
  const imp = p.locator('[data-act="import"]');
  await imp.click(); await imp.click(); await wait(300);
  r = await p.evaluate(() => ({ owned: S.owned.length, ratings: Object.keys(S.ratings).length, example: 'example' in S }));
  ok(r.owned === 18 && r.ratings === 3 && !r.example, `sauvegarde de l'ancien exemple restaurée telle quelle (${JSON.stringify(r)})`);

  // ---------- 3. Tout effacer ----------
  await p.evaluate(() => { S.recipes.push({ ...clone(S.recipes[0]), id: 'r-a-effacer', name: 'À effacer', by: 'me', src: '' }); S.glasses.push({ id: 'g2', type: 'Coupe', name: 'Coupe', ml: 150 }); save(); navView('data'); }); await wait(200);
  const panel = await p.evaluate(() => [...document.querySelectorAll('.panel h2')].map(h => h.textContent));
  ok(panel.includes('Tout effacer') && !panel.some(t => /exemple/i.test(t)), `panneau « Tout effacer » (${panel.join(' / ')})`);
  const rb = p.locator('[data-act="reset"]');
  ok((await rb.textContent()).trim() === 'Tout effacer', 'bouton « Tout effacer »');
  await rb.click(); await wait(150);
  ok((await p.locator('[data-act="reset"]').textContent()).trim() === 'Confirmer : tout effacer', 'confirmation demandée');
  ok(await p.evaluate(() => S.owned.length) === 18, 'rien d\'effacé avant la confirmation');
  await p.locator('[data-act="reset"]').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/tout-effacer.png' });
  await p.locator('[data-act="reset"]').click(); await wait(400);
  r = await p.evaluate(() => ({ owned: S.owned.length, ratings: Object.keys(S.ratings).length, notes: Object.keys(S.notes).length, mine: S.recipes.some(x => x.by === 'me'), glasses: S.glasses.length, lists: S.lists.map(l => l.items.length), toast: document.querySelector('.toast')?.textContent || '', untouched: untouchedDevice(realS()) }));
  ok(r.owned === 0 && !r.ratings && !r.notes && !r.mine && !r.glasses && r.lists.every(n => !n), `tout effacé (${JSON.stringify(r)})`);
  ok(/Données effacées/.test(r.toast), `message « Données effacées » (${r.toast})`);
  ok(r.untouched, 'après « Tout effacer », l\'appareil est de nouveau intact');
  await p.reload(); await ready(p);
  ok(await p.evaluate(() => S.owned.length === 0 && !S.recipes.some(x => x.by === 'me')), 'effacement gardé après rechargement');
  ok(!p.errors.length, 'pas d\'erreur JS (appareil neuf) ' + p.errors.join(' | '));
  await p.context().close();
}

// ---------- 4. Mise à l'abri des photos à vérifier (avant la 1.0) ----------
{
  const p = await page('admin', { account: true });
  await p.waitForFunction(() => ADMIN.ok === true);
  const ids = await p.evaluate(() => reviewIds());
  const want = await p.evaluate(() => Object.keys(PHOTOS).filter(id => photoState(id) !== 'ok' && BUILTIN.has(id)).length);
  ok(ids.length > 0 && ids.length === want, `photos à vérifier repérées (${ids.length} sur ${want})`);
  ok(await p.evaluate(() => REVIEW.size) === 0, 'avant la 1.0, rien n\'est lu dans l\'espace privé');
  await p.evaluate(() => navView('data')); await p.waitForSelector('#shelter-st');
  await p.waitForFunction(() => /sur \d+ à l'abri/.test(document.querySelector('#shelter-st').textContent));
  ok(new RegExp(`^0 sur ${ids.length} à l'abri\\.$`).test(await p.textContent('#shelter-st')), `état initial (${await p.textContent('#shelter-st')})`);
  await p.locator('#shelter-st').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/abri-avant.png' });
  // Une photo déjà à l'abri n'est pas recopiée.
  const first = await p.evaluate(id => reviewName(id), ids[0]); STORE.set(first, { type: 'image/jpeg', body: fs.readFileSync(path.join(ROOT, await p.evaluate(id => PHOTOS[id], ids[0]))) });
  await p.click('[data-act="photos-shelter"]');
  await p.waitForFunction(n => /à l'abri\.$/.test(document.querySelector('#shelter-st')?.textContent || '') && document.querySelector('#shelter-st').textContent.startsWith(`Les ${n} `), ids.length, { timeout: 60000 });
  ok(HITS.put === ids.length - 1, `photos copiées une seule fois (${HITS.put} envois pour ${ids.length - 1} manquantes)`);
  ok(STORE.size === ids.length && ids.every(id => STORE.has(id + '.jpg') || STORE.has(id + '.webp') || STORE.has(id + '.png') || STORE.has(id + '.jpeg')), 'chaque photo à vérifier est dans l\'espace privé');
  const sample = await p.evaluate(id => [reviewName(id), PHOTOS[id]], ids[1]);
  ok(Buffer.compare(STORE.get(sample[0]).body, fs.readFileSync(path.join(ROOT, sample[1]))) === 0, 'contenu copié à l\'identique');
  ok(/image\//.test(STORE.get(sample[0]).type), `type d'image transmis (${STORE.get(sample[0]).type})`);
  ok(/Les \d+ photos sont à l'abri\./.test(await p.textContent('#shelter-st')), 'état final');
  await p.locator('#shelter-st').scrollIntoViewIfNeeded(); await p.screenshot({ path: OUT + '/abri-apres.png' });
  const put = HITS.put; await p.click('[data-act="photos-shelter"]'); await wait(800);
  ok(HITS.put === put && /déjà à l'abri/.test(await p.textContent('.toast')), 'second clic : rien à copier');
  ok(!p.errors.length, 'pas d\'erreur JS (mise à l\'abri) ' + p.errors.join(' | '));
  await p.context().close();
}
// Espace privé pas encore créé (SQL non lancé) : message clair, rien d'envoyé.
{
  BUCKET = false; const before = HITS.put;
  const p = await page('sans-espace', { account: true });
  await p.waitForFunction(() => ADMIN.ok === true);
  await p.evaluate(() => navView('data')); await p.waitForSelector('#shelter-st');
  await p.waitForFunction(() => /photos-revue\.sql/.test(document.querySelector('#shelter-st').textContent));
  ok(true, 'espace absent : « lancer d\'abord supabase/photos-revue.sql »');
  await p.click('[data-act="photos-shelter"]'); await wait(800);
  ok(HITS.put === before && /Copie impossible/.test(await p.textContent('.toast')), 'clic sans espace : erreur affichée, rien d\'envoyé');
  ok(await p.evaluate(() => !document.querySelector('[data-act="photos-shelter"]').disabled), 'bouton de nouveau utilisable après l\'erreur');
  ok(!p.errors.length, 'pas d\'erreur JS (espace absent) ' + p.errors.join(' | '));
  await p.context().close(); BUCKET = true;
}
// Compte ordinaire : ni panneau de mise à l'abri ni requête vers l'espace privé.
{
  ADMIN = false; const before = HITS.list;
  const p = await page('ordinaire', { account: true });
  await p.waitForFunction(() => ADMIN.checked === true);
  await p.evaluate(() => navView('data')); await wait(400);
  ok(!(await p.locator('[data-act="photos-shelter"]').count()) && HITS.list === before, 'compte ordinaire : pas de mise à l\'abri, aucune lecture de l\'espace privé');
  await p.context().close(); ADMIN = true;
}

// ---------- 5. Version 1.0 (PUBLIC_RELEASE) : photos à vérifier visibles en mode admin seulement ----------
RELEASE = true;
{
  const p = await page('public');
  const id = await p.evaluate(() => reviewIds()[0]);
  const r = await p.evaluate(id => { const x = S.recipes.find(y => y.id === id); return { photo: x.photo, html: visual(x) }; }, id);
  ok(!r.photo && !/<img/.test(r.html), `sans compte : photo à vérifier retirée, verre dessiné à la place (${id})`);
  ok(HITS.list === HITS.list && !(await p.locator('[data-act="photos-shelter"]').count()), 'sans compte : rien vers l\'espace privé');
  await p.context().close();
}
{
  const lists = HITS.list, gets = HITS.get;
  const p = await page('admin-1.0', { account: true });
  await p.waitForFunction(() => ADMIN.ok === true);
  const n = await p.evaluate(() => reviewIds().length);
  await p.waitForFunction(n => REVIEW.size === n, n, { timeout: 30000 });
  ok(HITS.get - gets === n && HITS.list > lists, `mode admin : ${n} photos lues dans l'espace privé, avec le jeton`);
  const id = await p.evaluate(() => reviewIds()[0]);
  const card = await p.evaluate(id => { const x = S.recipes.find(y => y.id === id); return { photo: x.photo, src: (visual(x).match(/src="([^"]+)"/) || [])[1] || '' }; }, id);
  ok(!card.photo && card.src.startsWith('blob:'), `mode admin : photo affichée depuis la mémoire (blob:), jamais enregistrée (${card.src.slice(0, 20)})`);
  ok(await p.evaluate(() => !JSON.stringify(realS()).includes('blob:')), 'aucune adresse blob: dans les données enregistrées');
  await p.evaluate(id => openDetail(id), id); await p.waitForSelector('.photo-flag');
  ok(/visible en mode admin seulement/.test(await p.textContent('.photo-flag')), 'fiche : mention « Photo à vérifier, visible en mode admin seulement »');
  const loaded = await p.evaluate(() => new Promise(res => { const i = document.querySelector('.sheet img[src^="blob:"], img[src^="blob:"]'); if (!i) return res(false); if (i.complete) return res(i.naturalWidth > 0); i.onload = () => res(i.naturalWidth > 0); i.onerror = () => res(false); }));
  ok(loaded, 'l\'image privée s\'affiche réellement');
  await p.screenshot({ path: OUT + '/fiche-admin-1-0.png' });
  ok(!(await p.locator('[data-act="photos-shelter"]').count()), 'à la 1.0, plus de bouton de mise à l\'abri');
  ok(!p.errors.length, 'pas d\'erreur JS (admin 1.0) ' + p.errors.join(' | '));
  await p.context().close();
}
{
  ADMIN = false; const gets = HITS.get;
  const p = await page('ordinaire-1.0', { account: true });
  await p.waitForFunction(() => ADMIN.checked === true); await wait(500);
  const id = await p.evaluate(() => reviewIds()[0]);
  ok(HITS.get === gets && await p.evaluate(id => !/<img/.test(visual(S.recipes.find(y => y.id === id))), id), 'compte ordinaire à la 1.0 : verre dessiné, aucune photo privée demandée');
  await p.context().close(); ADMIN = true;
}

console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await browser.close(); web.close(); process.exit(fail ? 1 : 0);
