// Anti-gaspi du bar et glace/agrumes de la liste de courses, en situation : l'appli servie en local, dans Chrome (Playwright).
// Sans réseau vers Supabase : catalogue de secours (data.js, durées KEEP_DAYS), données d'exemple. Les dates sont posées relativement à aujourd'hui.
// Le repère glace et agrumes de la party est testé avec la party (tests/party/e2e.mjs). Captures dans $OUT (défaut /tmp/zeste-nouveautes).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { withExample } from './exemple.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = process.env.OUT || '/tmp/zeste-nouveautes', WEB_PORT = +(process.env.WEB_PORT || 54342);
fs.mkdirSync(OUT, { recursive: true });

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
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const MOBILE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1360, height: 900 } };
async function page(name, opt, scheme) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: scheme || 'light' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await c.route('https://*.supabase.co/**', r => r.abort());
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  await withExample(p);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const ago = (p, n) => p.evaluate(n => numDay(dayNum(dayKey()) - n), n);

const m = await page('téléphone', MOBILE);

// ---------- dates et règles de calcul ----------
ok(await m.evaluate(() => dayNum('2026-12-10') - dayNum('2026-11-10') === 30 && numDay(dayNum('2026-03-29')) === '2026-03-29' && !Number.isFinite(dayNum('10/12/2026'))), 'dates : jours du calendrier, au format AAAA-MM-JJ');
ok(await m.evaluate(() => [2, 3, 4, 7, 14, 30, 90].map(freshLead).join() === '1,1,1,2,3,3,3'), 'rappel : dernier quart de la durée, entre 1 et 3 jours avant la fin');
ok(await m.evaluate(() => KEEP['vermouth-rouge'] === 30 && KEEP.prosecco === 2 && !KEEP.gin && !KEEP.citron && !KEEP['biere-blonde'] && !KEEP['sirop-sucre']), 'durées de secours : vermouth 30 j, prosecco 2 j ; spiritueux, jus pressés, bières, sirops jamais datés');
ok(await m.evaluate(() => {
  const keep = KEEP;
  keepApply([{ id: 'gin', keep_days: null }, { id: 'vermouth-rouge', keep_days: 40 }, { id: 'prosecco', keep_days: 3, retired: true }]);
  const a = KEEP['vermouth-rouge'] === 40 && !KEEP.prosecco && !KEEP.lait;
  keepApply([{ id: 'gin' }]); const b = KEEP['vermouth-rouge'] === 30; KEEP = keep; return a && b;
}), 'catalogue en ligne : la colonne keep_days remplace la copie de secours dès qu\'elle existe');
ok(await m.evaluate(() => { const g = S.preps.find(p => p.id === 'prep-sirop-gingembre'); return prepKeep(g) === 14 && prepKeep({ ...g, keepDays: 0 }) === 0 && prepKeep({ ...g, keepDays: 9 }) === 9 && prepKeep({ id: 'p-x' }) === 0; }), 'préparations : keepDays, sinon la durée du catalogue');
ok(await m.evaluate(() => { const d = upgrade({ ...clone(realS()), fresh: { a: { at: 'nimporte' }, b: { at: '2026-12-01' }, c: 4 } }); return Object.keys(d.fresh).join() === 'b'; }), 'chargement : une date illisible est oubliée');

// ---------- cocher dans le bar : date d'office, « Pas encore ouvert » ----------
await m.evaluate(() => navView('bar'));
await m.evaluate(() => { UI.open.add('f:Vins & vermouths'); renderBarList(); });
await m.waitForSelector('#own-vermouth-sec');
ok(await m.evaluate(() => !S.owned.includes('vermouth-sec') && !S.fresh['vermouth-sec']), 'départ : vermouth sec absent du bar, sans date');
await m.evaluate(() => document.querySelector('#own-vermouth-sec').scrollIntoView({ block: 'center' }));
await m.click('label[for="own-vermouth-sec"]');
ok(await m.evaluate(() => S.owned.includes('vermouth-sec') && S.fresh['vermouth-sec'] && S.fresh['vermouth-sec'].at === dayKey()), 'case cochée : vermouth sec daté d\'aujourd\'hui');
const t1 = await m.textContent('#toast');
ok(/Vermouth sec : daté d'aujourd'hui, se garde environ 30 jours une fois ouvert/.test(t1) && /Pas encore ouvert/.test(t1), 'message : date posée, avec « Pas encore ouvert » (' + t1 + ')');
await shot(m, '30-bar-date-office');
await m.click('#toast .toast-b');
ok(await m.evaluate(() => S.owned.includes('vermouth-sec') && !S.fresh['vermouth-sec'] && $('#toast').hidden), '« Pas encore ouvert » : reste dans le bar, sans date');
await m.click('label[for="own-vermouth-sec"]'); await m.click('label[for="own-vermouth-sec"]');
ok(await m.evaluate(() => !!S.fresh['vermouth-sec']), 'décoché puis recoché : daté de nouveau');
await m.click('label[for="own-vermouth-sec"]');
ok(await m.evaluate(() => !S.owned.includes('vermouth-sec') && !S.fresh['vermouth-sec']), 'décoché : la date part avec');
await m.evaluate(() => { UI.open.add('f:Spiritueux'); UI.open.add('s:Spiritueux|Brandy & cognac'); renderBarList(); document.querySelector('#own-cognac').scrollIntoView({ block: 'center' }); });
await m.click('label[for="own-cognac"]');
ok(await m.evaluate(() => S.owned.includes('cognac') && !S.fresh.cognac), 'spiritueux coché : jamais daté');
await m.click('label[for="own-cognac"]');

// ---------- accueil : un seul bloc, même avec beaucoup d'ingrédients en fin de vie ----------
ok(await m.evaluate(() => { navView('home'); return !document.querySelector('.fresh-home'); }), 'accueil : pas de bloc sans ingrédient à surveiller');
const D = { v28: await ago(m, 28), v3: await ago(m, 3), v4: await ago(m, 4), v5: await ago(m, 5), v12: await ago(m, 12), v1: await ago(m, 1) };
await m.evaluate(D => {
  S.owned = [...new Set([...S.owned, 'lait', 'creme-liquide'])];
  S.fresh = { 'vermouth-rouge': { at: D.v28 }, prosecco: { at: D.v3 }, orange: { at: D.v4 }, lait: { at: D.v4 }, 'creme-liquide': { at: D.v5 }, tonic: { at: D.v12 } };
  save(); render();
}, D);
await m.waitForSelector('.fresh-home');
const H = await m.evaluate(() => {
  const s = document.querySelector('.fresh-home');
  return { title: s.querySelector('h2').textContent, lines: [...s.querySelectorAll('.soon-i')].map(li => ({ n: li.querySelector('.soon-n').textContent, t: li.querySelector('.soon-t').textContent, c: li.className, btns: li.querySelectorAll('.soon-b button').length })),
    more: (s.querySelector('.soon-more') || {}).textContent || '', cards: [...s.querySelectorAll('.hcard')].map(c => ({ id: c.dataset.id, sub: c.querySelector('.hsub').textContent })), warn: !!s.querySelector('.keep-warn'),
    before: s.previousElementSibling && s.previousElementSibling.className, nBlocks: document.querySelectorAll('.fresh-home').length };
});
ok(H.nBlocks === 1 && H.title === 'À utiliser bientôt', 'accueil : un seul bloc « À utiliser bientôt »');
ok(H.lines.length === 3 && H.lines.every(l => l.c.includes('check') && l.btns === 2), 'accueil : 3 lignes au plus, la date passée d\'abord, avec « Encore bon » et « Jeté » (' + H.lines.map(l => l.n).join(', ') + ')');
ok(/Et aussi : .*Jus d'orange.*Vermouth rouge|Et aussi : .*Vermouth rouge.*Jus d'orange/.test(H.more), 'accueil : les autres en une ligne (' + H.more + ')');
ok(H.lines.some(l => l.n === 'Prosecco' && l.t === 'ouvert il y a 3 jours, à vérifier'), 'accueil : « ouvert il y a 3 jours, à vérifier »');
ok(!H.lines.some(l => l.n === 'Tonic') && !/Tonic/.test(H.more), 'un ingrédient sans durée (tonic) n\'apparaît jamais');
ok(H.cards.length >= 6 && H.cards.length <= 12, 'accueil : une rangée de recettes qui les finissent (' + H.cards.length + ')');
{ const sub = H.cards.map(c => c.sub), firstMiss = sub.findIndex(s => s.startsWith('Manque')); ok(firstMiss < 0 || sub.slice(firstMiss).every(s => s.startsWith('Manque')), 'accueil : les recettes réalisables d\'abord'); }
ok(H.cards.every(c => / · (Prosecco|Lait|Crème liquide|Jus d'orange|Vermouth rouge)$/.test(c.sub)), 'accueil : chaque carte dit quel ingrédient elle finit');
ok(H.warn, 'accueil : mention « durées estimées »');
await m.evaluate(() => document.querySelector('.fresh-home').scrollIntoView({ block: 'start' })); await m.evaluate(() => window.scrollBy(0, -70));
await shot(m, '31-accueil-a-utiliser');
// « Encore bon » : plus de rappel pendant le délai du rappel.
await m.click('.fresh-home .soon-i:has(.soon-n:text-is("Prosecco")) [data-act="fresh-ok"]');
ok(await m.evaluate(() => S.fresh.prosecco.ok === numDay(dayNum(dayKey()) + 1) && freshInfo('prosecco').st === 'ok' && ![...document.querySelectorAll('.fresh-home .soon-n')].some(b => b.textContent === 'Prosecco')), '« Encore bon » : rappel repoussé d\'un jour (prosecco), retiré du bloc');
// « Jeté » : hors du bar, sans courses, avec « Annuler ».
const shop0 = await m.evaluate(() => S.shop.recs.length);
await m.click('.fresh-home .soon-i:has(.soon-n:text-is("Lait")) [data-act="fresh-gone"]');
ok(await m.evaluate(() => !S.owned.includes('lait') && !S.fresh.lait), '« Jeté » : lait retiré du bar et de l\'anti-gaspi');
ok(await m.evaluate(n => S.shop.recs.length === n && !/courses/i.test($('#toast').textContent), shop0), '« Jeté » : rien n\'est ajouté ni proposé pour les courses');
await m.click('#toast .toast-b');
ok(await m.evaluate(D => S.owned.includes('lait') && S.fresh.lait && S.fresh.lait.at === D.v4, D), '« Annuler » : lait remis, avec sa date');
// Tout à vérifier : le titre change.
ok(await m.evaluate(D => { const k = S.fresh; S.fresh = { prosecco: { at: D.v3 } }; const t = /À vérifier/.test(freshHomeHTML(new Map(S.recipes.map(r => [r.id, analyze(r, ownedSet())])))); S.fresh = k; return t; }, D), 'que des dates passées : bloc « À vérifier »');

// ---------- pastilles dans Mon bar ----------
await m.evaluate(() => { navView('bar'); UI.open.add('f:Vins & vermouths'); UI.open.add('f:Épicerie'); renderBarList(); });
const B = await m.evaluate(() => Object.fromEntries(['vermouth-rouge', 'prosecco', 'creme-liquide', 'gin'].map(id => [id, ((document.querySelector('#own-' + id) || { closest: () => null }).closest('.own') || { querySelector: () => null }).querySelector('.fresh-b')]).map(([k, e]) => [k, e ? e.className : ''])));
ok(B['vermouth-rouge'] === 'fresh-b soon' && B['creme-liquide'] === 'fresh-b check' && !B.prosecco && !B.gin, 'Mon bar : pastilles « À utiliser » et « À vérifier » (' + JSON.stringify(B) + ')');
{ const r = await m.evaluate(() => { const e = document.querySelector('#own-vermouth-rouge').closest('.own').querySelector('.fresh-b').getBoundingClientRect(); return e.height; }); ok(r < 22, 'pastille compacte (' + r + ' px)'); }
await m.evaluate(() => document.querySelector('#own-vermouth-rouge').closest('.own').scrollIntoView({ block: 'center' }));
await shot(m, '32-bar-pastilles');

// ---------- fiche d'un ingrédient : date modifiable sur place ----------
await m.evaluate(() => openIngInfo('vermouth-rouge'));
await m.waitForSelector('.fresh-sec');
let I = await m.evaluate(() => ({ v: $('#fr-at').value, t: document.querySelector('.fresh-sec').textContent, max: $('#fr-at').max }));
ok(I.v === D.v28 && /Ouvert le/.test(I.t) && /À utiliser bientôt : encore 2 jours/.test(I.t) && I.max === await m.evaluate(() => dayKey()), 'fiche : « Ouvert le », date passée seulement, « encore 2 jours »');
ok(/Durées estimées, non vérifiées une à une : elles ne garantissent pas qu'un produit est encore bon/.test(I.t), 'fiche : mention « durées estimées, non vérifiées une à une »');
await shot(m, '33-fiche-ingredient');
await m.fill('#fr-at', D.v1); await m.dispatchEvent('#fr-at', 'change');
I = await m.evaluate(() => ({ at: S.fresh['vermouth-rouge'].at, t: document.querySelector('.fresh-sec .hint').textContent }));
ok(I.at === D.v1 && /Se garde environ 30 jours une fois ouvert : à finir d'ici le/.test(I.t), 'date changée sur place : « à finir d\'ici le … »');
await m.evaluate(() => { const e = $('#fr-at'); e.value = numDay(dayNum(dayKey()) + 3); e.dispatchEvent(new Event('change', { bubbles: true })); });
ok(await m.evaluate(D => S.fresh['vermouth-rouge'].at === D.v1 && $('#fr-at').value === D.v1 && /date passée/.test($('#toast').textContent), D), 'date dans le futur refusée');
await m.click('.fresh-sec [data-act="fresh-clear"]');
ok(await m.evaluate(() => !S.fresh['vermouth-rouge'] && S.owned.includes('vermouth-rouge') && /Pas de date : aucun rappel/.test(document.querySelector('.fresh-sec').textContent)), '« Pas encore ouvert » : plus de date, toujours dans le bar');
await m.click('.fresh-sec [data-act="fresh-today"]');
ok(await m.evaluate(() => S.fresh['vermouth-rouge'].at === dayKey() && !document.querySelector('.fresh-sec [data-act="fresh-today"]')), '« Ouvert aujourd\'hui »');
ok(await m.evaluate(() => { openIngInfo('gin'); return !document.querySelector('.fresh-sec'); }), 'fiche du gin : pas de bloc de fraîcheur');
ok(await m.evaluate(() => { openIngInfo('vermouth-sec'); return !document.querySelector('.fresh-sec'); }), 'ingrédient absent du bar : pas de bloc de fraîcheur');
ok(await m.evaluate(() => { openIngInfo('blanc-oeuf'); S.owned.push('blanc-oeuf'); openIngInfo('blanc-oeuf', true); return /Acheté le/.test(document.querySelector('.fresh-sec').textContent) && /Ne pas dater|Acheté aujourd'hui/.test(document.querySelector('.fresh-sec').textContent); }), 'œufs : « Acheté le »');
await m.evaluate(() => { S.owned = S.owned.filter(x => x !== 'blanc-oeuf'); closeSheetRaw(); });

// ---------- préparation maison : « Préparée aujourd'hui » ----------
await m.evaluate(() => { S.owned = S.owned.filter(x => x !== 'sirop-gingembre'); delete S.fresh['sirop-gingembre']; openPrep('prep-sirop-gingembre'); });
await m.waitForSelector('.fresh-sec [data-act="prep-made"]');
ok(/Sirop de gingembre entre alors dans le bar\. Zeste rappelle de la finir avant 14 jours\./.test(await m.textContent('.fresh-sec')), 'préparation : « Préparée aujourd\'hui », durée de 14 jours annoncée');
await m.click('.fresh-sec [data-act="prep-made"]');
ok(await m.evaluate(() => S.owned.includes('sirop-gingembre') && S.fresh['sirop-gingembre'].at === dayKey() && S.fresh['sirop-gingembre'].p === 'prep-sirop-gingembre'), 'préparée aujourd\'hui : sirop de gingembre dans le bar, daté, rattaché à la préparation');
ok(/ajouté au bar, daté d'aujourd'hui : à finir d'ici 14 jours/.test(await m.textContent('#toast')), 'message : ajouté au bar et daté');
await m.evaluate(D => { const e = $('#fr-at'); e.value = D.v12; e.dispatchEvent(new Event('change', { bubbles: true })); }, D);
ok(await m.evaluate(D => S.fresh['sirop-gingembre'].at === D.v12 && S.fresh['sirop-gingembre'].p === 'prep-sirop-gingembre' && /encore 2 jours/.test(document.querySelector('.fresh-sec').textContent), D), 'préparation datée d\'il y a 12 jours : « encore 2 jours », toujours rattachée');
await m.evaluate(() => document.querySelector('.fresh-sec').scrollIntoView({ block: 'center' }));
await shot(m, '34-preparation-datee');
ok(await m.evaluate(() => { openIngInfo('sirop-gingembre'); const t = document.querySelector('.fresh-sec').textContent; return /Préparé le/.test(t) && !!document.querySelector('.fresh-sec [data-act="open-prep"]') && !document.querySelector('.fresh-sec [data-act="fresh-clear"]'); }), 'fiche de l\'ingrédient : « Préparé le », lien vers la préparation');
ok(await m.evaluate(() => { closeSheetRaw(); navView('home'); return [...document.querySelectorAll('.fresh-home .soon-n')].some(b => b.textContent === 'Sirop de gingembre') || /Sirop de gingembre/.test((document.querySelector('.fresh-home .soon-more') || {}).textContent || ''); }), 'accueil : le sirop de gingembre fait maison est rappelé');
// Formulaire : durée en jours.
await m.evaluate(() => openPrep('prep-sirop-gingembre'));
await m.click('[data-act="prep-edit"]');
await m.waitForSelector('#pf-days');
ok(await m.$eval('#pf-days', e => e.value) === '14', 'formulaire : « Se garde, en jours » prérempli (14)');
await m.fill('#pf-days', '0,5'); await m.click('.sheet-bar [data-act="prep-save"]');
ok(/entre 1 et 365 jours/.test(await m.textContent('#pf-err')), 'formulaire : durée invalide refusée');
await m.fill('#pf-days', '10'); await m.click('.sheet-bar [data-act="prep-save"]');
await m.waitForSelector('.prep-page');
ok(await m.evaluate(() => { const p = S.preps.find(x => x.id === 'prep-sirop-gingembre'); return p.keepDays === 10 && p.edited && freshInfo('sirop-gingembre').st === 'check'; }), 'durée ramenée à 10 jours : la préparation de 12 jours passe « à vérifier »');
await m.click('[data-act="prep-edit"]'); await m.waitForSelector('#pf-days'); await m.fill('#pf-days', ''); await m.click('.sheet-bar [data-act="prep-save"]');
await m.waitForSelector('.prep-page');
ok(await m.evaluate(() => S.preps.find(x => x.id === 'prep-sirop-gingembre').keepDays === 0 && freshInfo('sirop-gingembre').st === 'ok' && /aucun rappel/.test(document.querySelector('.fresh-sec').textContent)), 'durée effacée : plus de rappel, la date reste');
ok(await m.evaluate(() => { const p = { id: 'p-test', name: 'Infusion', kind: 'Autres', makes: '', batch: { ml: 300 }, ings: [], steps: [] }; S.preps.push(p); openPrep('p-test'); const t = document.querySelector('.fresh-sec').textContent; S.preps.pop(); closeSheetRaw(); return /indiquer l'ingrédient obtenu/.test(t); }), 'préparation sans ingrédient obtenu : invitation à le renseigner');

// ---------- jamais dans une party, jamais perdues par la synchro ----------
ok(await m.evaluate(() => { const g = SYNC.prefs.get(realS()); const d = clone(realS()); d.fresh = {}; SYNC.prefs.set(d, g); return canon(d.fresh) === canon(realS().fresh) && Object.keys(g.fresh).length >= 5; }), 'synchro : les dates passent par les préférences du compte, aller et retour');
ok(await m.evaluate(() => { const b = SYNC.prefs.get(realS()), l = clone(b), r = clone(b); l.fresh.prosecco = { at: '2026-12-01' }; delete r.fresh.orange; const x = merge3(b, l, r); return x.fresh.prosecco.at === '2026-12-01' && !x.fresh.orange && !!x.fresh.lait; }), 'synchro : fusion ingrédient par ingrédient entre deux appareils');
ok(await m.evaluate(() => { const parts = JSON.stringify(partyParts(realS(), { ...PV_DEF, bar: true, preps: true, recipes: true, glasses: true, ratings: true, notes: 'public', lists: true })); return !/fresh|"at":"20\d\d-/.test(parts) && !parts.includes(realS().fresh.prosecco.at + '"'); }), 'party : aucune date dans la vitrine de l\'hôte');
ok(await m.evaluate(() => { PT.preview = true; lensApply(); UI.view = 'home'; render(); const r = { lens: partyLens(), fresh: Object.keys(S.fresh).length, due: freshDue().length, home: !!document.querySelector('.fresh-home'), badge: freshBadge('creme-liquide') }; partyExitLens(); render(); return r.lens && !r.fresh && !r.due && !r.home && !r.badge; }), 'party (aperçu invité) : ni dates, ni bloc, ni pastille');

// ---------- Mentions : durées de conservation ----------
await m.evaluate(() => openIngInfo('creme-liquide'));
await m.click('.fresh-sec [data-act="keep-about"]');
await m.waitForSelector('#conservation');
const A = await m.evaluate(() => ({ view: UI.view, sheet: !!sheetState, t: $('#conservation').textContent, top: $('#conservation').getBoundingClientRect().top, mail: !!$('#conservation a[href="mailto:contact@zeste-cocktail.fr"]') }));
ok(A.view === 'about' && !A.sheet && /n'ont pas été vérifiées une à une, et ne garantissent en rien qu'un produit est encore bon/.test(A.t) && /La date et les indications de l'emballage priment/.test(A.t) && /Une durée qui semble fausse, ou une correction à faire \? La signaler à contact@zeste-cocktail\.fr/.test(A.t) && A.mail, '« En savoir plus » : Mentions, section des durées (estimations, pas de garantie, signaler une erreur)');
ok(A.top < 300, 'Mentions : la section des durées est à l\'écran (' + Math.round(A.top) + ' px)');
await shot(m, '35-mentions-durees');

// ---------- liste de courses : bouteilles, glace et agrumes ----------
const G = await m.evaluate(() => {
  const R = id => S.recipes.find(r => r.id === id);
  const out = {};
  ['daiquiri', 'negroni', 'manhattan', 'mojito', 'caipirinha', 'gin-tonic', 'sangria', 'frozen-daiquiri', 'mint-julep'].forEach(id => { const r = R(id); if (r) out[id] = { g: Math.round(iceGrams(r)), c: citrusOf(r), m: r.method, i: iceOf(r), gl: r.glass }; });
  return out;
});
ok(G.daiquiri.g === 200 && Math.abs(G.daiquiri.c.lime - (25 / 25 + 1 / 8)) < .3, 'daiquiri : 200 g de glace (shaker, servi sans glace), ≈ 1 citron vert (' + JSON.stringify(G.daiquiri) + ')');
ok(G.negroni.g > 90 && G.negroni.g < 130 && G.negroni.m === 'Dans le verre', 'negroni (dans le verre) : glaçons d\'un old fashioned seulement (' + G.negroni.g + ' g)');
ok(G.manhattan.g === 150, 'manhattan : verre à mélange, servi sans glace (' + G.manhattan.g + ' g)');
ok(G.caipirinha.c.lime >= .5 && G.caipirinha.c.lime <= .75, 'caipirinha : 4 quartiers = ½ citron vert (' + G.caipirinha.c.lime.toFixed(2) + ')');
ok(G['mint-julep'] && G['mint-julep'].g >= 120, 'mint julep : glace pilée comptée (' + (G['mint-julep'] && G['mint-julep'].g) + ' g)');
ok(G.sangria && G.sangria.g < 130 && G.sangria.c.orange > 0, 'sangria (au volume) : comptée par verre de 150 mL (' + JSON.stringify(G.sangria) + ')');
ok(await m.evaluate(() => [bottleTxt('gin', 240), bottleTxt('gin', 700), bottleTxt('gin', 701), bottleTxt('vermouth-rouge', 30), bottleTxt('biere-blonde', 500), bottleTxt('tonic', 1200), bottleTxt('citron-vert', 60), bottleTxt('citron', 40), bottleTxt('angostura', 5)].join('|')
  === '1 bouteille de 70 cL|1 bouteille de 70 cL|2 bouteilles de 70 cL|1 bouteille de 75 cL|2 bouteilles de 33 cL|2 bouteilles ou briques de 1 L|≈ 3 citrons verts|≈ 1 citron jaune|'), 'équivalent en bouteilles, arrondi au-dessus ; jus d\'agrumes en fruits ; bitters sans équivalent');
await m.evaluate(() => { S.shop.recs = []; shopAddMany(['daiquiri', 'negroni', 'manhattan', 'mojito', 'sangria'].map(id => S.recipes.find(r => r.id === id))); S.shop.recs.find(x => x.id === 'daiquiri').amt = 4; save(); navView('shop'); });
await m.waitForSelector('.shop-ice');
const SH = await m.evaluate(() => ({ t: document.querySelector('.shop').textContent, ice: [...document.querySelectorAll('.shop-ice li')].map(l => l.textContent), btl: [...document.querySelectorAll('.shop .btl')].map(b => b.closest('li').textContent) }));
const want = await m.evaluate(() => { const t = iceCitrus(shopRecs().map(({ x, r }) => ({ r, n: batchBase(r) ? x.amt : x.amt / servCfg(r).base }))); return { kg: kgTxt(t.ice), lime: Math.ceil(t.lime - 1e-9) }; });
ok(SH.ice.some(l => l.includes('Glace') && l.includes(want.kg)) && SH.ice.some(l => /Citrons verts\s*≈ /.test(l) && l.includes('≈ ' + want.lime)), `courses : glace ${want.kg} et ${want.lime} citrons verts (${SH.ice.join(' / ')})`);
ok(/Estimation : selon les verres, la glace varie/.test(SH.t), 'courses : présenté comme une estimation');
ok(SH.btl.some(l => /^Rhum blanc.*bouteille de 70 cL/.test(l)) || SH.btl.some(l => /bouteille de 70 cL/.test(l)), 'courses : bouteilles à côté des quantités');
await m.evaluate(() => document.querySelector('.shop-ice').scrollIntoView({ block: 'center' }));
await shot(m, '36-courses-glace-agrumes');
await m.evaluate(() => { S.shop.recs = []; save(); render(); });
ok(await m.evaluate(() => !document.querySelector('.shop-ice')), 'courses vides : pas de bloc glace et agrumes');

ok(m.errors.length === 0, 'téléphone : aucune erreur JS (' + m.errors.join(' | ') + ')');

// ================= sombre et ordinateur =================
for (const [nm, opt, sch] of [['sombre', MOBILE, 'dark'], ['ordinateur', DESKTOP, 'light']]) {
  const p = await page(nm, opt, sch);
  const D2 = { a: await ago(p, 3), b: await ago(p, 28) };
  await p.evaluate(D => { S.owned = [...new Set([...S.owned, 'creme-liquide'])]; S.fresh = { prosecco: { at: D.a }, 'vermouth-rouge': { at: D.b }, 'creme-liquide': { at: D.a } }; save(); render(); }, D2);
  await p.waitForSelector('.fresh-home');
  await p.evaluate(() => document.querySelector('.fresh-home').scrollIntoView({ block: 'center' }));
  const L = await p.evaluate(() => { const s = document.querySelector('.fresh-home').getBoundingClientRect(), b = [...document.querySelectorAll('.fresh-home .soon-b')].map(e => e.getBoundingClientRect()); return { w: s.width, right: s.right, vw: innerWidth, h: s.height, over: b.some(r => r.right > s.right + 1) }; });
  ok(L.right <= L.vw && !L.over, `${nm} : bloc dans l'écran, boutons à l'intérieur`);
  ok(L.h < (nm === 'ordinateur' ? 640 : 760), `${nm} : bloc compact (${Math.round(L.h)} px)`);
  await shot(p, `37-accueil-a-utiliser-${nm}`);
  ok(p.errors.length === 0, `${nm} : aucune erreur JS`);
  await p.context().close();
}

await browser.close(); web.close();
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
process.exit(fail ? 1 : 0);
