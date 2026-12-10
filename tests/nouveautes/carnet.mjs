// Carnet privé et « Mon année Zeste », en situation : l'appli servie en local, dans Chrome (Playwright).
// Sans réseau vers Supabase : catalogue de secours (data.js), données d'exemple. L'horloge du navigateur est fixée (Playwright clock) :
// décembre 2026 pour le carnet, janvier 2027 pour la fiche de l'année. Le carnet chez un invité de party et sa synchronisation
// sont vérifiés dans tests/party/e2e.mjs. Captures dans $OUT (défaut /tmp/zeste-nouveautes).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = process.env.OUT || '/tmp/zeste-nouveautes', WEB_PORT = +(process.env.WEB_PORT || 54343);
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
async function page(name, opt, when, scheme) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: scheme || 'light' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await c.route('https://*.supabase.co/**', r => r.abort());
  const p = await c.newPage(); p.errors = [];
  if (when) await p.clock.setFixedTime(new Date(when));
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const toastText = p => p.evaluate(() => { const t = document.querySelector('#toast'); return t.hidden ? '' : t.textContent; });
const nC = p => p.evaluate(() => Object.keys(S.carnet).length);

// ---------- décembre 2026 : le carnet ----------
const m = await page('téléphone', MOBILE, '2026-12-10T19:30:00+01:00');
ok(await m.evaluate(() => isPlainObj(S.carnet) && !Object.keys(S.carnet).length), 'départ : carnet vide');
ok(await m.evaluate(() => {
  const c = carnetClean({ ok1x: { r: 'negroni', t: 1765400000000, n: 2, nm: 'Negroni' }, 'MAJ!': { r: 'negroni', t: 1 }, abcd: { r: '', t: 5 }, efgh: { r: 'daiquiri', t: 'x' }, ijkl: { r: 'daiquiri', t: 1765400000000, n: 5000 }, mnop: 'x' });
  return Object.keys(c).join() === 'ok1x,ijkl' && c.ijkl.n === 999 && c.ijkl.nm === '';
}), 'entrées illisibles oubliées, verres bornés');
ok(await m.evaluate(() => { const o = {}; for (let i = 0; i < 5003; i++) o['e' + String(i).padStart(4, '0')] = { r: 'negroni', t: 1e12 + i, n: 1 }; const c = carnetClean(o); return Object.keys(c).length === 5000 && !c.e0000 && !c.e0002 && c.e0003 && c.e5002; }), 'au-delà de 5 000 entrées, les plus anciennes sont oubliées');

// Fiche d'une recette : ligne du carnet, ajout, Annuler.
await m.evaluate(() => openDetail('negroni'));
await m.waitForSelector('#carnet-row');
ok(/Jamais noté au carnet/.test(await m.textContent('#carnet-row')), 'fiche : « Jamais noté au carnet »');
await m.click('[data-act="carnet-add"]');
ok(await nC(m) === 1 && await m.evaluate(() => { const e = Object.values(S.carnet)[0]; return e.r === 'negroni' && e.n === 1 && e.nm === 'Negroni' && Math.abs(e.t - Date.now()) < 5000; }), 'ajout : recette, date, 1 verre, nom gardé');
ok(/^Ajouté au carnet\s+Annuler$/.test(await toastText(m)), 'message « Ajouté au carnet », avec Annuler (' + await toastText(m) + ')');
ok(/Préparé une fois, aujourd'hui\./.test(await m.textContent('#carnet-row')), 'fiche : « Préparé une fois, aujourd\'hui. »');
await shot(m, '40-fiche-carnet');
await m.click('#toast .toast-b');
ok(await nC(m) === 0 && /Jamais noté au carnet/.test(await m.textContent('#carnet-row')), 'Annuler : entrée retirée, ligne à jour');
await m.click('[data-act="serv"][data-v="1"]'); await m.click('[data-act="serv"][data-v="1"]');
await m.click('[data-act="carnet-add"]');
ok(await m.evaluate(() => Object.values(S.carnet)[0].n === 3) && /Ajouté au carnet : 3 verres/.test(await toastText(m)), '3 verres sur la fiche : 3 verres au carnet');
// Dates plus anciennes pour la ligne de la fiche.
await m.evaluate(() => { S.carnet.zz01 = { r: 'negroni', t: new Date(2026, 11, 3, 20).getTime(), n: 1, nm: 'Negroni' }; S.carnet.zz02 = { r: 'negroni', t: new Date(2025, 5, 1, 20).getTime(), n: 1, nm: 'Negroni' }; openDetail('negroni', true); });
ok(/Préparé 3 fois, la dernière aujourd'hui\./.test(await m.textContent('#carnet-row')), 'fiche : « Préparé 3 fois, la dernière aujourd\'hui. »');
ok(await m.evaluate(() => carnetWhen(new Date(2026, 11, 3, 20).getTime()) === 'le 3 décembre' && carnetWhen(new Date(2026, 11, 9, 20).getTime()) === 'hier' && carnetWhen(new Date(2025, 5, 1).getTime()) === 'le 1er juin 2025' && carnetWhen(new Date(2026, 10, 1).getTime(), true) === 'le dimanche 1er novembre'), 'dates : « hier », « le 3 décembre », « le 1er juin 2025 », jour de la semaine');

// Recette au volume : verres de 15 cL.
await m.evaluate(() => openDetail('agua-jamaica'));
await m.waitForSelector('#carnet-row');
await m.click('[data-act="carnet-add"]');
ok(await m.evaluate(() => { const e = carnetOf('agua-jamaica')[0]; return e && e.n === Math.round(servAmt(S.recipes.find(r => r.id === 'agua-jamaica')) / 150); }), 'recette au volume : volume compté en verres de 15 cL');

// Mode préparation : « Terminé » ajoute, le retour à la fiche n'ajoute rien.
const before = await nC(m);
await m.evaluate(() => openDetail('daiquiri'));
await m.click('.sheet-bar [data-act="prepare"]');
await m.waitForSelector('.make');
await m.click('.sheet-bar [data-act="back"]');
ok(await nC(m) === before, 'mode préparation quitté par « ‹ Fiche » : rien au carnet');
await m.click('.sheet-bar [data-act="prepare"]');
await m.waitForSelector('.make');
await m.click('[data-act="make-done"]');
ok(await nC(m) === before + 1 && await m.evaluate(() => carnetOf('daiquiri').length === 1 && !sheetState || sheetState.type !== 'make'), '« Terminé » : daiquiri au carnet, mode préparation fermé');
ok(/Ajouté au carnet/.test(await toastText(m)) && /Annuler/.test(await toastText(m)), '« Terminé » : message avec Annuler');
await m.click('#toast .toast-b');
ok(await nC(m) === before, 'Annuler après « Terminé » : entrée retirée');
// Préparation maison en mode préparation : pas de carnet.
await m.evaluate(() => closeSheet()); await wait(400);
await m.evaluate(() => openMake('p', 'prep-sirop-gingembre'));
await m.waitForSelector('.make');
await m.click('[data-act="make-done"]');
ok(await nC(m) === before, 'préparation maison terminée : rien au carnet');

// ---------- onglet Carnet ----------
await m.evaluate(() => flushSave()); await m.goto(APP + '?carnet'); await m.waitForFunction(() => document.querySelector('#view').children.length > 0);
await m.evaluate(() => {
  const add = (id, r, d, n) => { S.carnet[id] = { r, t: d.getTime(), n: n || 1, nm: (S.recipes.find(x => x.id === r) || {}).name || 'Mon vieux cocktail' }; };
  add('nov1', 'mojito', new Date(2026, 10, 14, 21), 2); add('nov2', 'margarita', new Date(2026, 10, 2, 22)); add('gone', 'cocktail-efface', new Date(2026, 10, 20, 22));
  S.carnet.gone.nm = 'Mon vieux cocktail'; save();
  UI.listTab = 'carnet'; navView('lists');
});
await m.waitForSelector('.carnet');
const tabs = await m.$$eval('.seg.tabs button', b => b.map(x => x.textContent));
ok(tabs.join() === 'Mes listes,Collections,Carnet', 'page Listes : onglet Carnet (' + tabs.join() + ')');
const heads = await m.$$eval('.carnet .shead h2', h => h.map(x => x.textContent));
ok(heads.join() === 'Décembre 2026,Novembre 2026,Juin 2025', 'carnet : regroupé par mois, le plus récent en haut (' + heads.join() + ')');
const firstNov = await m.$$eval('.carnet .lrows', l => l[1].querySelectorAll('.crow')[0].textContent);
ok(/Mon vieux cocktail/.test(firstNov) && /recette supprimée/.test(firstNov), 'recette supprimée : nom gardé, mention « recette supprimée »');
ok(await m.evaluate(() => [...document.querySelectorAll('.carnet .crow')].some(r => /Mojito/.test(r.textContent) && /Samedi 14 novembre · 2 verres/.test(r.textContent))), 'ligne : jour, date et verres (« Samedi 14 novembre · 2 verres »)');
ok(/Chaque mois de janvier, « Mon année Zeste »/.test(await m.textContent('.carnet')), 'décembre : « Mon année Zeste » annoncée pour janvier, pas de fiche');
ok(!(await m.$('.note-banner.year')), 'décembre : pas de bandeau de l\'année');
await shot(m, '41-carnet');
const n0 = await nC(m);
await m.click('.carnet .crow:has-text("Mojito") [data-act="carnet-del"]');
ok(await nC(m) === n0 - 1 && !(await m.evaluate(() => /Mojito/.test(document.querySelector('.carnet').textContent))), 'Retirer : l\'entrée disparaît d\'un geste');
ok(/Mojito : retiré du carnet/.test(await toastText(m)), 'message « Mojito : retiré du carnet » avec Annuler');
await m.click('#toast .toast-b');
ok(await nC(m) === n0 && /Mojito/.test(await m.textContent('.carnet')), 'Annuler : l\'entrée revient');
await m.click('.carnet .crow:has-text("Margarita") .lrow');
ok(await m.evaluate(() => sheetState && sheetState.type === 'detail' && sheetState.id === 'margarita'), 'toucher une entrée ouvre la recette');
await m.evaluate(() => closeSheet());
// Long carnet : 150 entrées puis « Voir les entrées plus anciennes ».
await m.evaluate(() => { for (let i = 0; i < 200; i++) S.carnet['old' + String(i).padStart(3, '0')] = { r: 'negroni', t: new Date(2024, 0, 1).getTime() + i * 864e5, n: 1, nm: 'Negroni' }; renderLists($('#view')); });
ok(await m.$$eval('.carnet .crow', r => r.length) === 150 && /plus anciennes \(\d+\)/.test(await m.textContent('[data-act="carnet-more"]')), 'carnet long : 150 entrées, puis un bouton pour la suite');
await m.click('[data-act="carnet-more"]');
ok(await m.$$eval('.carnet .crow', r => r.length) === await nC(m), 'la suite s\'affiche');
await m.evaluate(() => { Object.keys(S.carnet).filter(k => k.startsWith('old')).forEach(k => delete S.carnet[k]); UI.carnetN = 0; renderLists($('#view')); });

// Party (lentille d'invité) : ni onglet, ni ligne, ni ajout.
ok(await m.evaluate(() => { PT.my = true; const a = carnetRowHTML(S.recipes.find(r => r.id === 'negroni')) === '' && carnetAdd(S.recipes.find(r => r.id === 'negroni')) === null && yearHomeHTML() === ''; PT.my = null; return a; }), 'party (lentille) : rien du carnet n\'apparaît ni ne s\'ajoute');

// Synchronisation : section « carnet », fusion entrée par entrée.
ok(await m.evaluate(() => SYNC_KEYS.includes('carnet') && same(SYNC.carnet.get(S), S.carnet)), 'synchronisation : section « carnet »');
ok(await m.evaluate(() => {
  const b = { a: { r: 'negroni', t: 1, n: 1, nm: 'N' }, b: { r: 'mojito', t: 2, n: 1, nm: 'M' } };
  const l = { ...b, c: { r: 'daiquiri', t: 3, n: 1, nm: 'D' } }; delete l.a; // cet appareil : ajout de c, retrait de a
  const r = { ...b, d: { r: 'margarita', t: 4, n: 2, nm: 'Ma' } }; // l'autre : ajout de d
  const x = merge3(b, l, r); return Object.keys(x).sort().join() === 'b,c,d';
}), 'fusion entre deux appareils : ajouts des deux côtés gardés, retrait gardé');
ok(m.errors.length === 0, 'aucune erreur JS (téléphone, décembre) : ' + m.errors.join(' | '));

// ---------- janvier 2027 : Mon année Zeste ----------
const SEED_2026 = () => {
  const L = [['negroni', 0, 9, 2], ['negroni', 1, 14], ['negroni', 2, 20], ['negroni', 3, 3], ['negroni', 5, 12], ['negroni', 6, 4], ['negroni', 8, 9], ['negroni', 10, 6], ['negroni', 11, 18],
    ['daiquiri', 5, 20, 2], ['daiquiri', 6, 11], ['daiquiri', 6, 25, 3], ['daiquiri', 7, 8, 2], ['mojito', 6, 2, 4], ['mojito', 7, 15, 2], ['mojito', 7, 16, 2],
    ['margarita', 4, 1], ['margarita', 4, 22], ['shirley-temple', 6, 30, 2], ['shirley-temple', 7, 1, 2], ['citronnade-maison', 7, 2, 3], ['last-word', 9, 31],
    ['gin-tonic', 3, 5], ['gin-tonic', 4, 9], ['gin-tonic', 8, 19], ['manhattan', 0, 23], ['manhattan', 1, 2], ['manhattan', 11, 24], ['manhattan', 11, 31]];
  S.carnet = {};
  L.forEach(([r, mo, d, n], i) => { S.carnet['y' + String(i).padStart(3, '0')] = { r, t: new Date(2026, mo, d, 20, 30).getTime(), n: n || 1, nm: (S.recipes.find(x => x.id === r) || {}).name || r }; });
  S.carnet.y900 = { r: 'negroni', t: new Date(2027, 0, 3, 20).getTime(), n: 1, nm: 'Negroni' }; // janvier 2027 : compte pour l'an prochain
  S.ratings['last-word'] = 5; save();
};
const j = await page('téléphone janvier', MOBILE, '2027-01-12T18:00:00+01:00');
await j.evaluate(SEED_2026);
const yr = await j.evaluate(() => yearState());
ok(yr.open && yr.y === 2026 && yr.n === 29 && yr.ok, 'janvier 2027 : fiche 2026 ouverte, 29 entrées en 2026 (' + JSON.stringify(yr) + ')');
const f = await j.evaluate(() => yearCompute(2026, S));
ok(f && f.kind === 'year' && f.year === 2026 && f.glasses === 43 && f.kinds === 9 && f.curve.length === 12 && f.curve[6] === 11, 'calcul : 43 verres, 9 recettes, courbe sur 12 mois (juillet : 11) ' + JSON.stringify([f.glasses, f.kinds, f.curve]));
console.log('   faits :', f.named.map(x => `[${x.k}] ${x.big} ${x.t}`).join(' | '), '· bandeau :', f.cells.map(c => c.join(' ')).join(' / '));
ok(f.named.some(x => x.k === 'star' && /Negroni/.test(x.t) && x.big === '9×'), 'cocktail de l\'année : Negroni, 9 fois');
ok(f.cand.includes('disc') && f.cand.includes('loyal') && !f.named.some(x => x.k === 'loyal'), 'découverte de l\'année possible ; une recette sur un seul fait (pas de « fidèle » pour le Negroni, déjà cocktail de l\'année)');
ok(f.named.length >= 4 && f.named.length <= 5 && same2(f.named, f.anon), '4 ou 5 faits, les mêmes avec ou sans prénoms');
function same2(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
ok(!f.named.some(x => /\bL\b|cL|alcool pur|record|exploit/.test(x.t)), 'aucune quantité d\'alcool, aucun mot de record');
ok(f.cells.length === 3 && f.cells[0].join(' ') === '9 recettes différentes', 'bandeau : 3 cases, recettes différentes en premier');
ok(await j.evaluate(() => { const f = yearCompute(2026, S); const all = f.named.map(x => x.k); return !(f.cells.some(c => c[1] === 'mois phare') && all.includes('month')); }), 'un fait du bandeau ne revient pas dans les blocs');
ok(await j.evaluate(() => yearCompute(2027, S) === null && yearCompute(2025, S) === null), 'moins de 10 entrées dans l\'année : pas de fiche');
// Accueil : bandeau, « Plus tard ».
await j.evaluate(() => { navView('home'); render(); });
ok(/Mon année Zeste 2026/.test(await j.textContent('#view .note-banner.year')), 'accueil : bandeau « Mon année Zeste 2026 »');
await shot(j, '42-accueil-annee');
await j.click('#view [data-act="year-later"]');
ok(!(await j.$('#view .note-banner.year')) && await j.evaluate(() => S.yearSeen === 2026), '« Plus tard » : bandeau retiré de l\'accueil');
await j.evaluate(() => { UI.listTab = 'carnet'; navView('lists'); });
ok(await j.$('.carnet .note-banner.year [data-act="year-open"]') !== null, 'onglet Carnet : fiche toujours accessible');
await j.click('.carnet [data-act="year-open"]');
await j.waitForSelector('#share-prev img', { timeout: 15000 });
ok(await j.textContent('#share-t') === 'Mon année Zeste 2026' && !(await j.$('[data-act="fiche-named"]')), 'fenêtre : « Mon année Zeste 2026 », sans le choix des prénoms');
ok(await j.evaluate(() => SHARE.file && SHARE.file.name === 'zeste-annee-2026.jpg'), 'image : zeste-annee-2026.jpg');
await shot(j, '43-fenetre-annee');
// Images de la fiche, claire et sombre, pour les relire.
for (const dark of [false, true]) {
  const b64 = await j.evaluate(async dk => (await ficheDraw(yearCompute(2026, S), false, dk)).toDataURL('image/png').split(',')[1], dark);
  fs.writeFileSync(path.join(OUT, `44-fiche-annee-${dark ? 'sombre' : 'claire'}.png`), Buffer.from(b64, 'base64'));
}
await j.click('[data-act="share-close"]');
// Variété : deux autres carnets, pour faire apparaître les autres faits (retrouvailles, Dry January, réveillon, comparaison, rotation…).
const SEED_B = () => {
  const keep = S.carnet; let i = 0; S.carnet = {};
  const add = (r, y, mo, d, n) => { S.carnet['b' + String(i++).padStart(3, '0')] = { r, t: new Date(y, mo, d, 20, 30).getTime(), n: n || 1, nm: (S.recipes.find(x => x.id === r) || {}).name || r }; };
  // 2025 : 12 entrées, peu de recettes, rien de sans alcool.
  [['negroni', 1], ['negroni', 2], ['negroni', 3], ['negroni', 4], ['manhattan', 5], ['manhattan', 6], ['negroni', 7], ['negroni', 8], ['daiquiri', 5], ['negroni', 9], ['manhattan', 10], ['negroni', 11]].forEach(([r, mo]) => add(r, 2025, mo, 10));
  // 2026 : janvier sans alcool, beaucoup de recettes, retour du daiquiri après 8 mois, réveillon.
  ['shirley-temple', 'citronnade-maison', 'agua-jamaica'].forEach((r, k) => add(r, 2026, 0, 5 + k * 7));
  ['mojito', 'margarita', 'last-word', 'gin-tonic', 'french-75', 'mai-tai', 'paloma', 'bramble', 'caipirinha', 'aviation'].forEach((r, k) => add(r, 2026, 1 + (k % 10), 12));
  ['mojito', 'margarita', 'gin-tonic', 'paloma', 'mojito', 'shirley-temple', 'citronnade-maison', 'mojito'].forEach((r, k) => add(r, 2026, 3 + k, 20));
  add('daiquiri', 2026, 1, 25); add('negroni', 2026, 11, 31);
  const f = yearCompute(2026, S), f5 = yearCompute(2025, S); S.carnet = keep;
  return { f, f5 };
};
const fB = await j.evaluate(SEED_B);
console.log('   année B :', fB.f.named.map(x => `[${x.k}] ${x.t}`).join(' | '));
console.log('   faits possibles B :', fB.f.cand.join(', '));
for (const k of ['reunion', 'dry', 'last', 'more', 'naup']) ok(fB.f.cand.includes(k), `fait possible : ${k}`);
ok(fB.f.cand.length >= 12, 'carnet varié : au moins 12 faits possibles (' + fB.f.cand.length + ')');
ok(fB.f5 && fB.f5.year === 2025 && !fB.f5.cand.includes('more'), 'fiche 2025 : sans comparaison (pas d\'année 2024)');
ok(await j.evaluate(() => { const set = new Set(); for (let y = 2030; y < 2060; y++) set.add(fHash('y' + y + 'star') % 3); return set.size === 3; }), 'tournures : elles changent d\'une année à l\'autre');
ok(await j.evaluate(() => ['#B4C477', '#8E1E3A', '#F2F0EA', '#E8A33C', '#7A4A1E', '#2E6FBF', '#7B3FA0', '#E58FB0'].map(hueName).join() === 'vert,rouge,clair,orange,ambré,bleu,violet,rose'), 'couleur de l\'année : noms des teintes');
// Peu d'entrées : message en janvier.
await j.evaluate(() => { Object.keys(S.carnet).filter(k => k > 'y005' && k < 'y900').forEach(k => delete S.carnet[k]); renderLists($('#view')); });
ok(/il faut au moins 10 entrées dans l'année \(6 pour 2026\)/.test(await j.textContent('.carnet')), 'janvier, 6 entrées : « il faut au moins 10 entrées » et pas de fiche');
ok(j.errors.length === 0, 'aucune erreur JS (janvier) : ' + j.errors.join(' | '));

// Février : plus de fiche.
const fe = await page('février', DESKTOP, '2027-02-01T10:00:00+01:00');
await fe.evaluate(SEED_2026);
ok(await fe.evaluate(() => !yearState().open && yearHomeHTML() === ''), 'février : fiche de l\'année fermée');
await fe.evaluate(() => { UI.listTab = 'carnet'; navView('lists'); });
await shot(fe, '45-carnet-ordinateur');
ok(fe.errors.length === 0, 'aucune erreur JS (février) : ' + fe.errors.join(' | '));

// Sombre.
const dk = await page('sombre', MOBILE, '2026-12-10T19:30:00+01:00', 'dark');
await dk.evaluate(() => { S.carnet = { a001: { r: 'negroni', t: Date.now() - 864e5, n: 2, nm: 'Negroni' }, a002: { r: 'mojito', t: Date.now() - 3 * 864e5, n: 1, nm: 'Mojito' } }; save(); UI.listTab = 'carnet'; navView('lists'); });
await shot(dk, '46-carnet-sombre');
await dk.evaluate(() => openDetail('negroni'));
await dk.evaluate(() => document.querySelector('#carnet-row').scrollIntoView({ block: 'center' }));
await shot(dk, '47-fiche-carnet-sombre');

await browser.close(); web.close();
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
process.exit(fail ? 1 : 0);
