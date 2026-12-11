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
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await c.route(SBURL + '/**', async route => {
    const r = route.request(), u = new URL(r.url());
    if (!u.pathname.startsWith('/rest/v1/')) { await route.fulfill({ status: 404, body: '{}' }); return; }
    const h = { ...r.headers(), 'cf-connecting-ip': ip }; delete h.host;
    try {
      const res = await fetch(API + u.pathname.slice(8) + u.search, { method: r.method(), headers: h, body: ['GET', 'HEAD'].includes(r.method()) ? undefined : r.postDataBuffer() });
      const body = Buffer.from(await res.arrayBuffer());
      await route.fulfill({ status: res.status, headers: { 'content-type': res.headers.get('content-type') || 'application/json', 'access-control-allow-origin': '*', ...(res.headers.get('content-range') ? { 'content-range': res.headers.get('content-range') } : {}) }, body });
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
  // Le bar et les listes de l'ancien jeu d'essai (un appareil neuf démarre vide depuis la 0.66).
  S.owned = OLD_EXAMPLE.owned.slice(); S.lists.find(l => l.id === 'fav').items = OLD_EXAMPLE.fav.slice(); S.lists.find(l => l.id === 'try').items = OLD_EXAMPLE.try.slice();
  S.ratings = { ...OLD_EXAMPLE.ratings }; S.notes.negroni = { text: OLD_EXAMPLE.note, pub: false, at: Date.now() };
  S.recipes.push({ id: 'r-perso1', name: 'Zeste de Noé', origin: 'Original', by: 'me', method: 'Shaker', glass: 'Coupe', garn: '', rim: '', color: '#E2232E', photo: 'data:image/png;base64,AAAA', flavor: { su: 2, ac: 3, am: 1, as: 0, fo: 3 }, tags: ['Festif'], ings: [{ id: 'gin', qty: 4, unit: 'cl' }, { id: 'citron', qty: 2, unit: 'cl' }, { id: 'sirop-sucre', qty: 1.5, unit: 'cl' }], steps: ['Secouer.', 'Servir.'], note: 'Ma recette', parent: '' });
  S.notes['r-perso1'] = { text: 'Mon préféré, public.', pub: true, at: Date.now() };
  S.notes.daiquiri = { text: 'Avis privé, à ne jamais montrer', pub: false, at: Date.now() };
  S.ratings['r-perso1'] = 5;
  S.lists.push({ id: 'l-carte', name: 'Carte du soir', items: ['r-perso1', 'negroni', 'daiquiri', 'mojito'] });
  save();
});
// Prénom proposé : le nom affiché du compte passe avant le prénom d'une ancienne party.
psql(`update public.profiles set public_name = 'NoWay', display_name = '20 on 12' where id = '${HOST}'`);
await host.click('.topbar [data-act="party-open"]');
await host.waitForSelector('[data-act="party-launch-open"]');
await shot(host, '01-hote-sans-party');
await host.click('[data-act="party-launch-open"]');
await host.waitForSelector('#pf-name');
{ const v = await host.$eval('#pf-name', e => e.value); ok(v === 'NoWay', `lancement : prénom prérempli avec le nom affiché du compte (${v})`); }
psql(`update public.profiles set public_name = null where id = '${HOST}'`);
ok(/Après deux parties, Zeste pourra estimer la glace et les agrumes/.test(await host.textContent('.p-ice')) && !/Une partie terminée/.test(await host.textContent('.p-ice')), 'lancement : repère glace et agrumes annoncé pour après deux parties');
await host.fill('#pf-name', '');
ok(await host.$eval('#pf-title-h', e => e.textContent) === "Sans nom, la party s'appelle « Chez » suivi du prénom ou surnom.", 'nom de la party : texte sans prénom saisi');
await host.fill('#pf-name', 'Noé');
ok(await host.$eval('#pf-title', e => e.value === '' && e.placeholder.startsWith("Soirée d'Halloween")), 'nom de la party : vide, exemple en indication');
ok(await host.$eval('#pf-title-h', e => e.textContent) === "Sans nom, la party s'appelle « Chez Noé ».", 'nom de la party : le texte suit le prénom saisi');
await host.fill('#pf-title', "Soirée d'Halloween");
await host.click('.pf-hide summary');
await host.selectOption('#pf-menu', 'l-carte').catch(async () => { await host.evaluate(() => { const s = document.querySelector('#pf-menu'); s.value = 'l-carte'; }); });
await shot(host, '02-hote-formulaire');
{
  const f = await host.evaluate(() => {
    const box = e => e.getBoundingClientRect(), d = document.querySelector('.pf-hide'), next = d.nextElementSibling, ev = document.querySelector('#pf-event'), nm = document.querySelector('#pf-name');
    const cs = e => getComputedStyle(e);
    return { gap: box(next).top - box(d).bottom, border: cs(d).borderTopStyle, evB: cs(ev).borderTopWidth + ' ' + cs(ev).borderRadius, nmB: cs(nm).borderTopWidth + ' ' + cs(nm).borderRadius, evH: box(ev).height, nmH: box(nm).height };
  });
  ok(f.border === 'solid' && f.gap >= 4, `bouteilles à ne pas proposer : encadré séparé des cases suivantes (écart ${f.gap} px)`);
  ok(f.evB === f.nmB && Math.abs(f.evH - f.nmH) <= 2, `champ « Soirée prévue » au style des autres (${f.evB}, ${f.evH} px / ${f.nmB}, ${f.nmH} px)`);
  await host.$eval('#pf-event', e => e.scrollIntoView({ block: 'center' })); await shot(host, '02b-hote-formulaire-date');
}
await host.evaluate(() => { document.querySelector('#pf-menu').value = 'l-carte'; });
// Le bar sans le Campari (« bouteille à ne pas proposer »).
await host.evaluate(() => { const x = document.querySelector('[data-phide="campari"]'); if (x) x.checked = true; });
await host.click('[data-act="party-launch"]');
await host.waitForSelector('.party-code');
await shot(host, '03-hote-party-lancee');
ok(await host.$eval('#sheet h1.view', e => e.textContent) === "Soirée d'Halloween", 'hôte : nom de la party en titre');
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
// « Plein écran » : fond blanc sur tout l'écran, QR aussi large que possible ; la fenêtre de partage redevient normale à la fermeture.
await host.click('[data-act="party-qr"]'); await host.waitForSelector('#share.qr-full:not([hidden])');
{
  const q = await host.evaluate(() => { const sh = document.querySelector('#share'), r = sh.querySelector('.party-qr').getBoundingClientRect(), b = sh.querySelector('.share-in').getBoundingClientRect(); return { bg: getComputedStyle(sh.querySelector('.share-in')).backgroundColor, w: r.width, vw: innerWidth, full: b.width >= innerWidth - 1 && b.height >= innerHeight - 1 }; });
  ok(q.bg === 'rgb(255, 255, 255)' && q.full && q.w >= q.vw * .8, `QR plein écran : fond blanc, ${Math.round(q.w)} px sur ${q.vw}`);
  await shot(host, '03b-hote-qr-plein-ecran');
  await host.$eval('[data-act="share-close"]', b => b.click());
  ok(await host.evaluate(() => document.querySelector('#share').hidden && !document.querySelector('#share').classList.contains('qr-full')), 'QR plein écran fermé');
}

// ---------- invité 1 : lien ----------
const g1 = await ctx('Léa', '10.0.0.2', MOBILE);
await boot(g1);
const g1Before = await realState(g1);
// Sans compte : « Se connecter » de l'écran Party mène au panneau Compte.
await g1.click('.topbar [data-act="party-open"]');
await g1.waitForSelector('[data-act="party-login"]');
await g1.click('[data-act="party-login"]');
await g1.waitForFunction(() => UI.view === 'data' && !sheetState && document.querySelector('#acc-panel'), null, { timeout: 5000 }).catch(() => { });
ok(await g1.evaluate(() => UI.view === 'data' && !sheetState && !!document.querySelector('#acc-email')), 'party sans compte : « Se connecter » ouvre la connexion');
await g1.goto(APP + '#/party/' + H.token);
await g1.waitForSelector('#pj-name');
await shot(g1, '04-invite-arrivee');
ok(await g1.$eval('#sheet h1.view', e => e.textContent) === "Soirée d'Halloween", 'invité : nom de la party avant de rejoindre');
ok(await g1.evaluate(() => !!document.querySelector('#sheet .pj-app')), 'arrivée par le lien, dans le navigateur : rappel « Zeste déjà installé »');
await g1.fill('#pj-name', 'Léa');
await g1.click('[data-act="party-join"]');
await g1.waitForSelector('.party-head');
await shot(g1, '05-invite-accueil-chez-noe');
ok(await g1.evaluate(() => partyLens() && S.owned.includes('gin') && !S.owned.includes('campari')), 'lentille : bar de l\'hôte, sans la bouteille masquée');
ok(await g1.evaluate(() => S.recipes.some(r => r.id === 'h:r-perso1' && r.hostOf === 'Création de Noé')), 'création de l\'hôte visible');
ok(await g1.$eval('.party-head .eyebrow', e => e.textContent) === "Zeste party · Soirée d'Halloween", 'accueil de l\'invité : nom de la party');
// Depuis l'écran Données (données de l'appareil), « Voir chez Noé » de la fenêtre Party revient à l'accueil avec le bar de l'hôte.
await g1.evaluate(() => navView('data'));
ok(await g1.evaluate(() => !partyLens()), 'écran Données : données de l\'appareil');
await g1.click('.topbar [data-act="party-open"]');
await g1.waitForSelector('#sheet [data-act="party-lens"][data-v="1"]');
await g1.click('#sheet [data-act="party-lens"][data-v="1"]');
await g1.waitForSelector('.party-head', { timeout: 5000 }).catch(() => { });
ok(await g1.evaluate(() => UI.view === 'home' && !sheetState && partyLens()), '« Voir chez Noé » depuis Données : accueil avec le bar de l\'hôte');
ok(await g1.evaluate(() => location.hash === ''), 'lien retiré de l\'adresse');
// Fiche de la création de l'hôte : lecture seule, bouton Envie.
await g1.evaluate(() => openDetail('h:r-perso1'));
await g1.waitForSelector('#party-blk');
await shot(g1, '06-invite-fiche-creation');
ok(await g1.evaluate(() => !document.querySelector('#sheet [data-act="edit"], #sheet [data-act="del"], #sheet .rate-stars, #sheet #my-note, #sheet [data-act="tog-list"]')), 'fiche de l\'hôte en lecture seule');
ok(await g1.evaluate(() => !document.querySelector('#carnet-row') && !carnetOn()), 'invité : ni « Ajouter au carnet » ni ligne du carnet chez l\'hôte');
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
ok(await g2.evaluate(() => !document.querySelector('#sheet .pj-app')), 'arrivée par le code : pas de rappel « Zeste déjà installé »');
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
// Mode préparation chez l'hôte : « Servi » sans repasser par la liste, puis retour à la fiche.
await host.click('[data-act="prepare"]');
await host.waitForSelector('.make [data-act="make-serve"]');
ok(await host.evaluate(() => sheetState.type === 'make' && !!document.querySelector('.make [data-act="make-done"]')), 'mode préparation chez l\'hôte : « Servi » et « Terminé »');
await shot(host, '10b-hote-mode-preparation');
await host.click('[data-act="make-serve"]');
await host.waitForSelector('[data-act="party-pour-ok"]');
await host.click('[data-act="party-pour-ok"]');
await host.waitForFunction(() => PT.host.list.filter(w => w.s && w.r === 'daiquiri').reduce((a, w) => a + w.k, 0) === 4);
await host.waitForFunction(() => sheetState && sheetState.type === 'detail' && sheetState.id === 'daiquiri');
ok(true, 'Servi depuis le mode préparation : 4 daiquiris, retour à la fiche');
ok(await host.evaluate(() => !Object.keys(realS().carnet).length), 'hôte : un verre « Servi » n\'entre pas au carnet (il est pour un invité)');
// Carnet de l'hôte : « Ajouter au carnet », puis synchronisé dans sa section du compte.
await host.click('[data-act="carnet-add"]');
// Base de test sans l'API Storage : l'envoi des photos des créations est mis de côté pour cette synchronisation.
await host.evaluate(() => { const up = accUploadPhotos; accUploadPhotos = async () => { }; return accSync().finally(() => { accUploadPhotos = up; }); });
ok(JSON.parse(psql(`select data from public.user_data where user_id = '${HOST}' and section = 'carnet'`) || '{}') && Object.values(JSON.parse(psql(`select data from public.user_data where user_id = '${HOST}' and section = 'carnet'`) || '{}')).some(e => e.r === 'daiquiri'), 'carnet de l\'hôte synchronisé (section « carnet »)');
ok(!JSON.stringify(await host.evaluate(() => PT.sent)).includes('carnet'), 'carnet jamais dans la vitrine de la party');
// Base pas encore à jour (carnet.sql pas lancé) : le carnet reste sur l'appareil, le reste se synchronise.
psql(`delete from public.user_data where user_id = '${HOST}' and section = 'carnet'; alter table public.user_data drop constraint user_data_section_check; alter table public.user_data add constraint user_data_section_check check (section in ('bar', 'ings', 'lists', 'ratings', 'notes', 'recipes', 'preps', 'collections', 'shop', 'prefs'))`);
await host.evaluate(() => { realS().ratings['gin-tonic'] = 3.5; save(); const up = accUploadPhotos; accUploadPhotos = async () => { }; return accSync().finally(() => { accUploadPhotos = up; }); });
ok(await host.evaluate(() => !ACC.err && ACC.noSection && ACC.noSection.has('carnet') && Object.keys(realS().carnet).length === 1), 'base sans la section « carnet » : synchronisation sans erreur, carnet gardé sur l\'appareil');
ok(JSON.parse(psql(`select data from public.user_data where user_id = '${HOST}' and section = 'ratings'`))['gin-tonic'] === 3.5 && !psql(`select 1 from public.user_data where user_id = '${HOST}' and section = 'carnet'`), 'les autres sections se synchronisent quand même');
psql(`alter table public.user_data drop constraint user_data_section_check; alter table public.user_data add constraint user_data_section_check check (section in ('bar', 'ings', 'lists', 'ratings', 'notes', 'recipes', 'preps', 'collections', 'shop', 'prefs', 'carnet'))`);
await host.evaluate(() => { ACC.noSection = null; });
await host.click('[data-act="back"]');

// ---------- l'invité voit les envies servies ----------
await poll(g1);
await g1.evaluate(() => { closeSheetRaw(); openParty(); });
await g1.waitForSelector('.party-page');
await shot(g1, '11-invite-envies');
ok(await g1.evaluate(() => PT.g.list.some(w => w.m && w.s)), 'Léa voit son envie servie');
await g1.evaluate(() => { closeSheetRaw(); openDetail('daiquiri'); });
await g1.click('[data-act="prepare"]'); await g1.waitForSelector('.make');
ok(await g1.evaluate(() => !document.querySelector('[data-act="make-serve"]')), 'invité : mode préparation sans « Servi »');
await g1.click('[data-act="make-done"]');
ok(await g1.evaluate(() => !Object.keys(realS().carnet).length && !Object.keys(S.carnet).length), 'invité : « Terminé » chez l\'hôte n\'ajoute rien au carnet');
await g1.evaluate(() => closeSheetRaw());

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
const strip = s => { const d = JSON.parse(s); delete d.views; delete d.catStamp; return JSON.stringify(d); }; // vues et version du catalogue reçu : pas des données de l'invité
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

// ---------- « Garder la recette » (invité) ----------
await g1.evaluate(() => openDetail('h:r-perso1'));
await g1.waitForSelector('[data-act="party-keep-recipe"]');
await g1.click('[data-act="party-keep-recipe"]');
await g1.waitForFunction(() => !document.querySelector('[data-act="party-keep-recipe"]'));
await shot(g1, '20-invite-recette-gardee');
const kept = await g1.evaluate(() => realS().recipes.find(r => r.keptOf === 'Noé|r-perso1'));
ok(kept && kept.name === 'Zeste de Noé' && kept.by === 'other' && kept.author === 'Noé' && !kept.host && !kept.hostOf && /^r-/.test(kept.id), 'recette gardée : copie « Original · Noé » dans le catalogue de l\'invité');
ok(kept && kept.ings.length === 3 && kept.steps.length === 2, 'recette gardée : ingrédients et étapes copiés');
await g1.click('[data-act="party-keep-recipe"]').catch(() => { });
ok(await g1.evaluate(() => realS().recipes.filter(r => r.keptOf === 'Noé|r-perso1').length === 1), 'recette gardée une seule fois');
await g1.evaluate(() => closeSheetRaw());

// ---------- fin : la fiche de la soirée s'ouvre chez l'hôte ----------
await host.evaluate(() => { closeSheetRaw(); openParty(); });
await host.waitForSelector('[data-act="party-end"]');
// Connexion perdue : avertissement dans l'écran de l'hôte, qui disparaît au retour de la connexion.
{
  const cut = r => r.abort('internetdisconnected');
  await host.context().route(SBURL + '/**', cut);
  await host.evaluate(async () => { await partyPoll(); });
  ok(/Connexion perdue/.test(await host.textContent('#sheet')), 'hôte hors ligne : « Connexion perdue » avec l\'heure de la liste');
  await host.context().unroute(SBURL + '/**', cut);
  await host.evaluate(async () => { await partyPoll(); });
  ok(!/Connexion perdue/.test(await host.textContent('#sheet')), 'connexion retrouvée : avertissement retiré');
}
await host.click('[data-act="party-end"]'); await host.click('[data-act="party-end"]');
await host.waitForSelector('#share:not([hidden]) #share-prev img', { timeout: 10000 });
await shot(host, '15a-hote-fiche-auto');
const F = await host.evaluate(() => FICHE.f);
ok(F && F.glasses === 5 && F.anon.length >= 1, `fiche calculée : ${F && F.glasses} verres, ${F && F.anon.length} faits sans prénoms`);
ok(F && !JSON.stringify(F.anon).includes('Léa'), 'version sans prénoms : aucun prénom d\'invité');
{ // Bilan glace et agrumes gardé chez l'hôte (synchronisé avec la liste de courses), une seule fois.
  const B = await host.evaluate(() => ({ b: realS().shop.party && realS().shop.party[PT.recap.id], g: pArr(PT.recap.guests).filter(x => x.gone !== 'removed').length, n: Object.keys(realS().shop.party || {}).length, sync: canon(SYNC.shop.get(realS())).includes(PT.recap.id) }));
  ok(B.b && B.b.n === 5 && B.b.g === B.g + 1 && B.b.ice > 500 && B.b.lime > 0 && B.b.min >= 15, `bilan de la party : ${B.b && B.b.n} verres, ${B.b && B.b.g} personnes (hôte compris), ${B.b && B.b.ice} g de glace, ${B.b && B.b.lime} citrons verts`);
  ok(B.n === 1 && B.sync, 'bilan : un seul, envoyé avec la liste de courses du compte');
  await host.evaluate(async () => { await partyFicheReady(); });
  ok(await host.evaluate(() => Object.keys(realS().shop.party).length === 1), 'bilan : pas de doublon au second passage');
}
await host.click('[data-act="fiche-named"][data-v="1"]');
await host.waitForSelector('#share-prev img');
ok(await host.evaluate(() => FICHE.named && /groupe/.test(document.querySelector('#share').textContent)), 'version avec prénoms');
ok(await host.evaluate(() => document.querySelector('[data-act="fiche-dark"][data-v="0"]').classList.contains('on')), 'thème de la fiche : celui de l\'appli (clair) par défaut');
await host.click('[data-act="fiche-dark"][data-v="1"]');
await host.waitForSelector('[data-act="fiche-dark"][data-v="1"].on');
await host.waitForSelector('#share-prev img');
await shot(host, '15b-hote-fiche-sombre');
await host.$eval('[data-act="share-close"]', b => b.click()); // le toast peut recouvrir le bouton
await host.waitForSelector('.p-served');
await shot(host, '15-hote-fin');
await host.click('[data-act="party-keep-list"][data-who="host"]');
ok(await host.evaluate(() => realS().lists.some(l => l.fiche && l.fiche.id === PT.recap.id && /^Soirée d'Halloween \(\d+ \S+\)$/.test(l.name))), 'hôte : liste gardée avec la fiche');
await host.evaluate(async () => { await partyFicheReady(); });
ok(await host.evaluate(() => document.querySelector('#share').hidden), 'la fiche ne s\'ouvre d\'elle-même qu\'une fois');
await poll(g1);
await g1.evaluate(() => { closeSheetRaw(); openParty(); });
await g1.waitForSelector('.p-served');
await shot(g1, '16-invite-fin');
ok(await g1.evaluate(() => !partyLens() && PT.g.ended && Object.keys(PT.g.parts).length === 0), 'fin : lentille retirée, vitrine effacée de l\'appareil');
await g1.click('[data-act="party-keep-list"]');
ok(await g1.evaluate(() => realS().lists.some(l => /^Soirée d'Halloween/.test(l.name) && l.items.includes('daiquiri') && !l.items.some(i => i.startsWith('h:')))), 'liste de fin créée (cocktails du catalogue servis)');
ok(psql(`select count(*) from zeste_party.parties where host_id = '${HOST}' and parts = '{}'::jsonb and code is null`) === '1', 'serveur : vitrine et code effacés à la fin');

// ---------- fiche gardée, relue depuis Listes ----------
await host.evaluate(() => { closeSheetRaw(); UI.listTab = 'mine'; navView('lists'); });
await host.waitForSelector('[data-act="fiche-open"]');
await host.click('[data-act="fiche-open"]');
await host.waitForSelector('#share-prev img');
ok(true, 'fiche rouverte depuis Listes');
await host.$eval('[data-act="share-close"]', b => b.click()); // le toast peut recouvrir le bouton

// ---------- pré-soirée : party lancée deux jours avant ----------
await g1.evaluate(() => openParty()); await g1.click('[data-act="party-leave"]');
await host.evaluate(() => navView('home')); await wait(300); await host.click('.topbar [data-act="party-open"]');
await host.waitForSelector('[data-act="party-launch-open"]');
ok(/Une partie terminée pour l'instant/.test(await host.evaluate(() => partyIceHTML())), 'après une party : « Une partie terminée pour l\'instant »');
// Une deuxième party plus ancienne (6 personnes, 4 h) : le repère s'affiche.
await host.evaluate(() => { realS().shop.party.ancienne = { at: Math.floor(Date.now() / 1000) - 7 * 86400, g: 6, min: 240, n: 20, ice: 4800, lime: 9, lemon: 3, orange: 0 }; save(); });
await host.click('[data-act="party-launch-open"]');
await host.waitForSelector('#pf-event');
{
  const E = await host.evaluate(() => partyEstimate()), t = await host.textContent('.p-ice');
  ok(E.n === 2 && /Estimation d'après les 2 dernières parties : .*kg de glace.* par personne, hôte compris/.test(t) && /Selon la soirée, les invités boiront peut-être plus ou moins : à ajuster/.test(t), 'lancement : repère d\'après les 2 dernières parties, présenté comme une estimation');
  const n0 = +(await host.textContent('.p-ice .stepper-v b'));
  ok(n0 === Math.round(E.g) && t.includes(`Pour ${n0} personnes`), `lancement : ${n0} personnes proposées (moyenne des parties)`);
  await host.fill('#pf-title', 'Pot de départ');
  await host.click('.p-ice [data-act="party-ice-n"][data-v="1"]');
  const t2 = await host.textContent('.p-ice');
  ok(t2.includes(`Pour ${n0 + 1} personnes`) && await host.$eval('#pf-title', e => e.value) === 'Pot de départ', 'lancement : « + » change le repère sans effacer le formulaire');
  const kg = await host.evaluate(n => { const E = partyEstimate(); return kgTxt(E.ice * n); }, n0 + 1);
  ok(t2.includes(kg), 'lancement : glace totale = moyenne × personnes (' + kg + ')');
  await host.$eval('.p-ice', e => e.scrollIntoView({ block: 'center' })); await shot(host, '20b-hote-repere-glace');
  await host.fill('#pf-title', '');
}
const ev = await host.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 2); d.setHours(20, 0, 0, 0); return Math.floor(d / 1000); });
await host.evaluate(v => { document.querySelector('#pf-event').value = pLocal(v); }, ev);
await shot(host, '21-hote-formulaire-presoiree');
await host.click('[data-act="party-launch"]');
await host.waitForSelector('.party-pre');
const P2 = await host.evaluate(() => ({ token: PT.host.token, event: PT.host.event, ends: PT.host.ends }));
ok(P2.event === ev && await host.evaluate(e => new Date(e * 1000).getHours(), P2.ends) === 6 && P2.ends - ev < 86400, 'pré-soirée : date gardée, fin le lendemain matin de la soirée');
{ const snap = JSON.parse(psql(`select snap from zeste_party.parties where host_id = '${HOST}'`)); ok(Array.isArray(snap.try) && Array.isArray(snap.owned) && snap.ratings['r-perso1'] === 5, 'état de départ (snap) : bar, étoiles et liste À essayer'); }
await g1.goto(APP + '#/party/' + P2.token);
await g1.waitForSelector('#pj-name'); await g1.fill('#pj-name', 'Léa'); await g1.click('[data-act="party-join"]');
await g1.waitForSelector('.party-head');
const near = await g1.evaluate(() => { const own = ownedSet(), r = S.recipes.find(x => !x.host && analyze(x, own).miss.length === 1 && analyze(x, own).miss[0] !== 'campari'); return r && { id: r.id, miss: ingName(analyze(r, own).miss[0]) }; });
ok(!!near && await g1.evaluate(() => [...document.querySelectorAll('.hsec h2')].some(h => /À un ingrédient près chez Noé/.test(h.textContent))), 'pré-soirée : rangée « À un ingrédient près »');
ok(await g1.evaluate(() => { openParty(); return !document.querySelector('.p-ice') && !/Glace et agrumes/.test(document.querySelector('#sheet').textContent); }), 'invité : pas de repère glace et agrumes');
await g1.evaluate(() => closeSheetRaw());
ok(/Soirée/.test(await g1.textContent('#party-bar')), 'pré-soirée : date de la soirée dans le bandeau');
await shot(g1, '22-invite-presoiree');
await g1.evaluate(id => openDetail(id), near.id);
await g1.waitForSelector('#party-blk [data-act="party-wish"][data-v="1"]');
await shot(g1, '23-invite-envie-a-un-ingredient');
await g1.click('#party-blk [data-act="party-wish"][data-v="1"]');
await g1.waitForSelector('#party-blk [data-v="0"]');
await poll(host);
await host.waitForSelector('[data-act="party-shop"]');
ok((await host.textContent('.pw-miss')).includes(near.miss), 'hôte : « Manque : ' + near.miss + ' »');
await shot(host, '24-hote-envie-manque');
ok(/Estimation d'après les 2 dernières parties/.test(await host.textContent('.p-ice')), 'pré-soirée : repère glace et agrumes chez l\'hôte');
await host.click('[data-act="party-shop"]');
ok(await host.evaluate(id => S.shop.recs.some(x => x.id === id), near.id), 'hôte : recette ajoutée aux courses');
await host.waitForSelector('.pw [data-act="party-serve"]');
await shot(host, '24b-hote-dans-les-courses');
ok(/Dans les courses/.test(await host.textContent('.pw')), 'hôte : « Dans les courses » à la place du bouton');
await host.click('.pw [data-act="party-serve"]');
await host.waitForFunction(() => PT.host.list.some(w => w.s));
// Fin à l'heure prévue (sans toucher « Terminer ») : l'écran de fin et la fiche arrivent avec l'interrogation suivante.
psql(`update zeste_party.parties set ends_at = now() - interval '1 minute' where host_id = '${HOST}'`);
await host.evaluate(async () => { await partyPoll(); });
await host.waitForSelector('#share:not([hidden])', { timeout: 8000 }).catch(() => { });
ok(await host.evaluate(() => PT.host && PT.host.st === 'ended' && !!PT.recap && !$('#share').hidden), 'fin à l\'heure prévue : journal chargé, fiche ouverte');
await host.$eval('[data-act="share-close"]', b => b.click()); // le toast peut recouvrir le bouton
ok(!/Chargement/.test(await host.textContent('#sheet')), 'fin à l\'heure prévue : écran de fin complet');
await host.click('[data-act="party-launch-open"]');
ok(await host.evaluate(() => UI.confirm === 'party-launch-open'), 'fiche pas gardée : confirmation avant une nouvelle party');

// ---------- fiche recette partagée : même charte, clair ou sombre ----------
await host.evaluate(() => { closeSheetRaw(); openShare('negroni'); });
await host.waitForSelector('#share-prev img');
ok(await host.evaluate(() => document.querySelector('[data-act="share-dark"][data-v="0"]').classList.contains('on')), 'fiche recette : thème de l\'appli par défaut');
await host.click('[data-act="share-dark"][data-v="1"]');
await host.waitForSelector('[data-act="share-dark"][data-v="1"].on'); await host.waitForSelector('#share-prev img');
await shot(host, '30-fiche-recette-sombre');
await host.$eval('[data-act="share-close"]', b => b.click());

// ---------- confidentialité ----------
await host.evaluate(() => { closeSheetRaw(); navView('privacy'); });
await host.waitForSelector('#confidentialite');
ok(/48 h/.test(await host.textContent('#confidentialite')), 'page Confidentialité');
await host.evaluate(() => document.querySelector('#confidentialite').scrollIntoView()); await shot(host, '29-confidentialite');

// ---------- fiches de démonstration : une grande soirée et une petite ----------
const demo = await host.evaluate(async () => {
  const day = new Date(); day.setHours(20, 0, 0, 0); const t0 = Math.floor(day / 1000);
  const names = ['Léa', 'Tom', 'Inès', 'Hugo', 'Sami', 'Jade'], guests = names.map((n, i) => ({ id: i + 1, n, at: t0 - 600 }));
  const pick = ['negroni', 'daiquiri', 'r-perso1', 'mojito', 'margarita', 'old-fashioned', 'whiskey-sour', 'aperol-spritz'].filter(id => realS().recipes.some(r => r.id === id));
  const na = realS().recipes.filter(r => isNA(r)).slice(0, 2).map(r => r.id);
  const nm = id => realS().recipes.find(r => r.id === id).name;
  let wid = 1; const list = [], serve = (g, r, mins, k = 1, wish) => list.push({ id: wid++, g, r, n: nm(r), k, w: wish ? t0 + mins * 60 - 180 : null, s: t0 + mins * 60 });
  serve(1, 'negroni', 12, 1, true); serve(2, 'negroni', 15, 1, true); serve(3, 'negroni', 18, 1, true); serve(4, 'negroni', 20, 1, true);
  serve(0, pick[1], 45, 4); serve(5, na[0], 50, 1, true); serve(5, na[1] || na[0], 120, 1, true); serve(5, na[0], 190, 1, true);
  [[1, 2], [3, 4], [6, 5]].forEach(([g, j], i) => { serve(g, pick[2], 70 + i * 5, 1, true); serve(j, pick[3], 80 + i * 6, 1, true); });
  serve(1, pick[4], 100, 1, true); serve(1, pick[5] || pick[0], 130, 1, true); serve(1, pick[6] || pick[1], 160, 1, true); serve(1, pick[7] || pick[2], 200, 1, true);
  serve(2, 'negroni', 140, 1, true); serve(2, 'negroni', 170, 1, true);
  for (let m = 210; m <= 250; m += 10) serve(6, pick[1], m, 1);
  list.forEach(w => { if (!w.g) w.g = null; });
  list.push({ id: wid++, g: 3, r: pick[3], n: nm(pick[3]), k: 1, w: t0 + 240 * 60, s: null });
  const R = { st: 'ok', id: 9001, name: 'Noé', start: t0 - 900, end: t0 + 260 * 60, event: null, live: false, snap: { owned: realS().owned, ratings: {}, try: ['negroni'] }, guests, list };
  const f1 = ficheCompute(R, realS(), []), f2 = ficheCompute({ ...R, id: 9002, title: "Soirée d'Halloween des voisins" }, realS(), [[...f1.named, ...f1.anon].map(x => x.k)]);
  const small = ficheCompute({ ...R, id: 9003, guests: guests.slice(0, 2), list: list.filter(w => w.s && w.s < t0 + 50 * 60) }, realS(), []);
  const img = async (f, n, dk) => (await ficheDraw(f, n, dk)).toDataURL('image/png');
  return { f1, f2, small, a: await img(f1, false), b: await img(f1, true), c: await img(f2, true, true), d: await img(small, false, true) };
});
for (const [k, n] of [['a', '25-fiche-sans-prenoms'], ['b', '26-fiche-avec-prenoms'], ['c', '27-fiche-suivante-rotation-sombre'], ['d', '28-fiche-petite-soiree-sombre']]) fs.writeFileSync(path.join(OUT, n + '.png'), Buffer.from(demo[k].split(',')[1], 'base64'));
ok(demo.f1.named.length >= 4 && demo.f1.named.length <= 6, `grande soirée : ${demo.f1.named.length} faits (${demo.f1.named.map(x => x.k).join(', ')})`);
ok(demo.f1.curve.length >= 8, 'grande soirée : courbe par demi-heure (plus de 2 h de service)');
ok(!demo.small.curve.length, 'petite soirée : pas de courbe');
ok(demo.f2.title === "Soirée d'Halloween des voisins" && demo.f1.title === '', 'fiche : nom de la party gardé');
ok(!demo.f1.anon.some(x => /Léa|Tom|Inès|Hugo|Sami|Jade/.test(x.t)), 'sans prénoms : aucun prénom');
const themes = {}; demo.f1.named.forEach(x => { const t = { star: 'c', snow: 'c', round: 'c', house: 'c', version: 'c', tried: 'c', heart: 'c', later: 'c', creative: 'c' }[x.k] || x.k; themes[t] = (themes[t] || 0) + 1; });
ok(Object.values(themes).every(n => n <= 2), 'au plus 2 faits du thème cocktails');
const k1 = demo.f1.named.map(x => x.k), k2 = demo.f2.named.map(x => x.k);
ok(k2.some(k => !k1.includes(k)), 'rotation : la fiche suivante change de faits (' + k2.join(', ') + ')');
ok(!/record|exploit|champion/i.test(JSON.stringify([demo.f1, demo.f2, demo.small])), 'aucun mot de record');
ok(demo.f1.ribbon.length > 0 && new Set(demo.f1.ribbon).size <= 7 && demo.f1.ribbon.every(c => c.toLowerCase() !== demo.f1.accent.toLowerCase()), 'ruban : teintes limitées, jamais la couleur d\'accent');

for (const p of [host, g1, g2, host2]) ok(!p.errors.length, `${p.label} : aucune erreur JS (${p.errors.join(' | ')})`);
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await browser.close(); web.close();
process.exit(fail ? 1 : 0);
