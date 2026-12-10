// Recettes proches et mode préparation, en situation : l'appli servie en local, dans Chrome (Playwright), sur téléphone et sur ordinateur.
// Sans réseau vers Supabase : le catalogue de secours (data.js) est utilisé, avec les données d'exemple (notes : Negroni 5, Daiquiri 4, Bramble 4,5).
// Captures d'écran dans $OUT (défaut /tmp/zeste-nouveautes).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { withExample } from './exemple.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const OUT = process.env.OUT || '/tmp/zeste-nouveautes', WEB_PORT = +(process.env.WEB_PORT || 54341);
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
/* Wake Lock imité : on compte les demandes et les libérations, et on sait s'il est tenu. */
const WAKE = () => {
  window.__wake = { req: 0, rel: 0, held: 0 };
  const mk = () => { const s = new EventTarget(); s.released = false; s.release = async () => { if (s.released) return; s.released = true; window.__wake.rel++; window.__wake.held--; s.dispatchEvent(new Event('release')); }; return s; };
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async () => { window.__wake.req++; window.__wake.held++; return mk(); } } });
};
async function page(name, opt, scheme) {
  const c = await browser.newContext({ ...opt, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris', colorScheme: scheme || 'light' });
  await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off')); // sans présentation ni astuces (accueil.js)
  await c.route('https://*.supabase.co/**', r => r.abort());
  await c.addInitScript(WAKE);
  const p = await c.newPage(); p.errors = [];
  p.on('pageerror', e => { p.errors.push(e.message); console.log(`[${name}] erreur JS :`, e.message); });
  p.on('dialog', d => { p.errors.push('dialogue : ' + d.message()); d.dismiss(); });
  await p.goto(APP); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);
  await withExample(p);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n + '.png') });
const wake = p => p.evaluate(() => window.__wake.held);

// ================= téléphone =================
const m = await page('téléphone', MOBILE);

// ---------- « Pour vous » sur l'accueil ----------
const fy = await m.evaluate(() => {
  const row = document.querySelector('.hrow[data-row="Pour vous"]'); if (!row) return null;
  const cards = [...row.querySelectorAll('.hcard')];
  return { n: cards.length, ids: cards.map(c => c.dataset.id), subs: cards.map(c => c.querySelector('.hsub').textContent), rated: cards.filter(c => S.ratings[c.dataset.id]).length,
    after: row.closest('.hsec').previousElementSibling.querySelector('h2').textContent };
});
ok(fy && fy.n >= 5, '« Pour vous » affiché avec au moins 5 cartes (' + (fy && fy.n) + ')');
ok(fy && fy.rated === 0, '« Pour vous » : aucune recette déjà notée');
ok(fy && fy.subs.every(s => /^Proche (de |d')(Negroni|Daiquiri|Bramble)$/.test(s)), '« Pour vous » : chaque carte dit d\'où elle vient (' + (fy && fy.subs.join(', ')) + ')');
ok(fy && fy.after === 'Réalisables avec le bar', '« Pour vous » juste après « Réalisables avec le bar »');
ok(fy && ['Negroni', 'Daiquiri', 'Bramble'].every(n => fy.subs.filter(s => s.endsWith(n)).length <= 4), 'au plus 4 cartes par recette d\'origine');
await m.evaluate(() => document.querySelector('.hrow[data-row="Pour vous"]').scrollIntoView({ block: 'center' }));
await shot(m, '01-accueil-pour-vous');
// Une recette notée 1 ★ fait baisser ses voisines, sans les écarter d'office.
const low = await m.evaluate(() => {
  const before = forYou(99), top = before[0];
  S.ratings['americano'] = 1;
  const after = forYou(99), a = after.find(o => o.r.id === top.r.id), b = before.find(o => o.r.id === top.r.id);
  delete S.ratings['americano'];
  return { top: top.r.name, sb: b.s, sa: a ? a.s : null, garibaldi: [before.find(o => o.r.id === 'garibaldi'), after.find(o => o.r.id === 'garibaldi')].map(o => o ? +o.s.toFixed(3) : null) };
});
ok(low.garibaldi[0] == null || low.garibaldi[1] == null || low.garibaldi[1] < low.garibaldi[0], 'une note de 1 ★ (Americano) baisse le score d\'une voisine (Garibaldi) : ' + JSON.stringify(low.garibaldi));
// Sans aucune note de 4 ★ ou plus : pas de rangée.
ok(await m.evaluate(() => { const keep = S.ratings; S.ratings = { negroni: 3 }; const n = forYou().length; S.ratings = keep; return n === 0; }), 'sans note de 4 ★ : « Pour vous » vide');

// ---------- « Dans le même esprit » sur la fiche ----------
await m.evaluate(() => openDetail('negroni'));
await m.waitForSelector('.near');
const near = await m.evaluate(() => {
  const r = S.recipes.find(x => x.id === 'negroni'), cards = [...document.querySelectorAll('.near .rcard')];
  const excl = new Set([r.id, ...(allVariantsOf(r).map(x => x.id)), ...(parentOf(r) ? [parentOf(r).id] : [])]);
  return { n: cards.length, vis: cards.filter(c => c.offsetParent !== null).length, ids: cards.map(c => c.dataset.id), bad: cards.filter(c => excl.has(c.dataset.id)).length,
    title: document.querySelector('.near h2').textContent, afterVariants: !!document.querySelector('.d-full .near') };
});
ok(near.title === 'Dans le même esprit', 'titre de la rangée sur la fiche');
ok(near.n >= 3 && near.n <= 8, 'Negroni : entre 3 et 8 recettes proches (' + near.ids.join(', ') + ')');
ok(near.vis <= 5, 'téléphone : 5 cartes visibles au plus (' + near.vis + ')');
ok(near.bad === 0, 'ni la recette, ni ses variantes, ni son original');
ok(near.ids.includes('americano') || near.ids.includes('boulevardier') || near.ids.includes('old-pal'), 'Negroni : Americano, Boulevardier ou Old Pal parmi les proches');
await m.evaluate(() => document.querySelector('.near').scrollIntoView());
await shot(m, '02-fiche-meme-esprit');
// Une version personnelle n'est jamais proposée, et la fiche d'une version écarte son original.
const ver = await m.evaluate(() => {
  const r = S.recipes.find(x => x.id === 'americano'), v = { ...structuredClone(r), id: 'mv-americano', ver: true, parent: 'americano', name: 'Americano (ma version)' };
  S.recipes.push(v);
  const fromNeg = nearTo(S.recipes.find(x => x.id === 'negroni'), 99).map(x => x.id), fromVer = nearTo(v, 99).map(x => x.id);
  S.recipes = S.recipes.filter(x => x !== v);
  return { neg: fromNeg.includes('mv-americano'), orig: fromVer.includes('americano') };
});
ok(!ver.neg, 'une version personnelle n\'est pas proposée comme recette proche');
ok(!ver.orig, 'la fiche d\'une version ne propose pas son original (déjà lié)');
// Chaque recette du catalogue a au moins une recette proche, et le calcul reste rapide.
const all = await m.evaluate(() => { const t = performance.now(), n = S.recipes.filter(r => !r.ver).map(r => nearTo(r).length); return { zero: n.filter(x => !x).length, total: n.length, ms: performance.now() - t, home: (() => { const t2 = performance.now(); forYou(); return performance.now() - t2; })() }; });
ok(all.zero <= 3, `recettes sans aucune proche : ${all.zero} sur ${all.total}`);
ok(all.ms / all.total < 20, `calcul : ${(all.ms / all.total).toFixed(1)} ms par fiche`);
ok(all.home < 300, `« Pour vous » : ${all.home.toFixed(0)} ms`);

// ---------- mode préparation (recette) ----------
await m.evaluate(() => openDetail('negroni'));
ok(await m.evaluate(() => { const b = document.querySelector('.sheet-bar [data-act="prepare"]'); return !!b && b.textContent === 'Préparer' && b.classList.contains('primary'); }), 'bouton « Préparer » dans la barre de la fiche');
const ficheQ = await m.evaluate(() => [...document.querySelectorAll('.ings .q')].map(x => x.textContent));
await m.click('.sheet-bar [data-act="prepare"]');
await m.waitForSelector('.make');
let mk = await m.evaluate(() => ({ type: sheetState.type, h1: document.querySelector('.make h1').textContent, q: [...document.querySelectorAll('.mk-list .mk-q')].map(x => x.textContent),
  steps: document.querySelectorAll('.mk-ol li').length, now: [...document.querySelectorAll('.mk-ol li')].findIndex(li => li.classList.contains('now')), prog: document.querySelector('.mk-prog').textContent,
  facts: [...document.querySelectorAll('.mk-facts span')].map(x => x.textContent), uses: [...document.querySelectorAll('.mk-uses')].map(x => x.textContent), checks: document.querySelectorAll('.mk-list input, .mk-list [role="checkbox"]').length }));
ok(mk.type === 'make' && mk.h1 === 'Negroni', 'mode préparation ouvert');
ok(JSON.stringify(mk.q) === JSON.stringify(ficheQ), 'mêmes quantités que la fiche : ' + mk.q.join(', '));
ok(mk.steps >= 2 && mk.now === 0 && mk.prog === `0/${mk.steps}`, 'étapes à la suite, la première en évidence');
ok(mk.checks === 0, 'ingrédients affichés sans cases à cocher');
ok(mk.facts.length >= 2, 'verre et glace en tête : ' + mk.facts.join(' | '));
ok(mk.uses.some(u => /Campari/.test(u) && /mL|cL|oz/.test(u)), 'quantités rappelées sous l\'étape qui cite les ingrédients : ' + mk.uses.join(' / '));
ok(await wake(m) === 1, 'écran gardé allumé');
await shot(m, '03-mode-preparation');
// Étapes : toucher valide, toucher une étape faite revient en arrière.
await m.click('.mk-ol li:nth-child(1) .mk-step');
mk = await m.evaluate(() => ({ prog: document.querySelector('.mk-prog').textContent, now: [...document.querySelectorAll('.mk-ol li')].findIndex(li => li.classList.contains('now')), done: document.querySelectorAll('.mk-ol li.done').length }));
ok(mk.prog.startsWith('1/') && mk.now === 1 && mk.done === 1, 'étape 1 validée, étape 2 en évidence');
await m.click('.mk-ol li:nth-child(2) .mk-step');
await m.click('.mk-ol li:nth-child(1) .mk-step');
mk = await m.evaluate(() => ({ now: [...document.querySelectorAll('.mk-ol li')].findIndex(li => li.classList.contains('now')), done: document.querySelectorAll('.mk-ol li.done').length }));
ok(mk.now === 0 && mk.done === 0, 'retoucher l\'étape 1 la remet en cours');
// Toutes les étapes faites : « Terminé » ressort.
const n = await m.evaluate(() => document.querySelectorAll('.mk-ol li').length);
await m.click(`.mk-ol li:nth-child(${n}) .mk-step`);
ok(await m.evaluate(() => document.querySelector('.mk-end').classList.contains('ready') && document.querySelectorAll('.mk-ol li.done').length === document.querySelectorAll('.mk-ol li').length), 'dernière étape : tout est fait, « Terminé » mis en avant');
await shot(m, '04-mode-preparation-fini');
// Nombre de verres : le + double les quantités, comme sur la fiche.
await m.click('.mk-serv [data-act="make-serv"][data-v="1"]');
mk = await m.evaluate(() => ({ q: [...document.querySelectorAll('.mk-list .mk-q')].map(x => x.textContent), v: document.querySelector('.mk-serv .stepper-v').textContent, done: document.querySelectorAll('.mk-ol li.done').length }));
ok(/2 verres/.test(mk.v), '2 verres');
ok(mk.done === n, 'changer le nombre de verres garde l\'avancement');
const dbl = await m.evaluate(() => { const r = S.recipes.find(x => x.id === 'negroni'); return fitOf(r).rows.map(row => fmtQty(row, 2)); });
ok(JSON.stringify(mk.q) === JSON.stringify(dbl), 'quantités doublées : ' + mk.q.join(', '));
// Rechargement : le mode préparation se rouvre, l'écran reste allumé.
await m.reload(); await m.waitForSelector('.make');
ok(await m.evaluate(() => sheetState.type === 'make' && sheetState.id === 'negroni'), 'rechargement : mode préparation rouvert');
ok(await wake(m) === 1, 'rechargement : écran gardé allumé');
// Retour du téléphone : la fiche, écran libéré.
await m.goBack(); await m.waitForSelector('.detail');
ok(await m.evaluate(() => sheetState.type === 'detail' && sheetState.id === 'negroni'), 'retour : la fiche');
ok(await wake(m) === 0, 'retour : écran libéré');
// « Terminé » : retour à la fiche, avancement effacé.
await m.click('.sheet-bar [data-act="prepare"]'); await m.waitForSelector('.make');
await m.click('.mk-ol li:nth-child(1) .mk-step');
await m.click('[data-act="make-done"]');
await m.waitForSelector('.detail');
ok(await m.evaluate(() => sheetState.type === 'detail') && await wake(m) === 0, '« Terminé » : retour à la fiche, écran libéré');
await m.click('.sheet-bar [data-act="prepare"]'); await m.waitForSelector('.make');
ok(await m.evaluate(() => document.querySelectorAll('.mk-ol li.done').length === 0), 'rouvert : avancement remis à zéro');
// Échap ferme aussi ; l'appli en arrière-plan puis au premier plan redemande l'écran allumé.
await m.evaluate(() => { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); MK.wake && MK.wake.release(); document.dispatchEvent(new Event('visibilitychange')); });
await m.evaluate(() => { delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')); });
await wait(100);
ok(await wake(m) === 1, 'retour au premier plan : écran de nouveau gardé allumé');
await m.keyboard.press('Escape'); await m.waitForSelector('.detail');
ok(await wake(m) === 0, 'Échap : fiche, écran libéré');
// Fermer complètement : rien ne reste tenu.
await m.evaluate(() => closeSheetRaw());
ok(await wake(m) === 0, 'feuille fermée : écran libéré');

// ---------- verre de Ma verrerie : quantités ajustées partout ----------
await m.evaluate(() => { S.glasses = [{ id: 'g1', type: 'Coupe', name: 'Coupe de mamie', ml: 300, def: true }]; save(); openDetail('daiquiri'); });
const fq = await m.evaluate(() => [...document.querySelectorAll('.ings .q')].map(x => x.textContent));
await m.click('.sheet-bar [data-act="prepare"]'); await m.waitForSelector('.make');
mk = await m.evaluate(() => ({ q: [...document.querySelectorAll('.mk-list .mk-q')].map(x => x.textContent), facts: [...document.querySelectorAll('.mk-facts span')].map(x => x.textContent) }));
ok(JSON.stringify(mk.q) === JSON.stringify(fq) && mk.facts[0] === 'Coupe de mamie · 300 mL', 'verre de Ma verrerie : quantités ajustées et nom du verre (' + mk.facts.join(' | ') + ')');
await m.evaluate(() => { S.glasses = []; save(); closeSheetRaw(); });

// ---------- recette au volume (pichet), recette sans étape ----------
const batch = await m.evaluate(() => (S.recipes.find(r => batchBase(r)) || {}).id);
if (batch) {
  await m.evaluate(id => openMake('r', id), batch); await m.waitForSelector('.make');
  const v0 = await m.evaluate(() => document.querySelector('.mk-serv .stepper-v').textContent);
  await m.click('.mk-serv [data-act="make-serv"][data-v="1"]');
  const v1 = await m.evaluate(() => document.querySelector('.mk-serv .stepper-v').textContent);
  ok(/L/.test(v0) && v0 !== v1, `recette au volume : ${v0} → ${v1}`);
  await shot(m, '05-mode-preparation-volume');
  await m.evaluate(() => { delete UI.serv[sheetState.id]; closeSheetRaw(); });
}
await m.evaluate(() => { S.recipes.push({ ...structuredClone(S.recipes.find(x => x.id === 'negroni')), id: 'sans-etape', name: 'Sans étape', steps: [], src: 'user', origin: 'Original' }); openMake('r', 'sans-etape'); });
await m.waitForSelector('.make');
ok(await m.evaluate(() => /Aucune étape/.test(document.querySelector('.mk-steps').textContent) && document.querySelector('.mk-prog').textContent === ''), 'recette sans étape : message, « Terminé » seul');
await m.evaluate(() => { S.recipes = S.recipes.filter(x => x.id !== 'sans-etape'); closeSheetRaw(); });

// ---------- préparation maison ----------
await m.evaluate(() => openPrep(S.preps[0].id));
await m.waitForSelector('.prep-page');
// L'unité (mL, cL, oz) sur une préparation maison ne ferme plus la fiche.
await m.click('.prep-page [data-act="unit"][data-v="cl"]');
ok(await m.evaluate(() => sheetState && sheetState.type === 'prep' && !!document.querySelector('.prep-page') && S.unit === 'cl'), 'préparation maison : changer d\'unité garde la fiche ouverte');
await m.click('.prep-page [data-act="unit"][data-v="ml"]');
await m.click('.sheet-bar [data-act="prepare"]');
await m.waitForSelector('.make');
mk = await m.evaluate(() => ({ type: sheetState.type, back: document.querySelector('.sheet-bar [data-act="back"]').textContent, steps: document.querySelectorAll('.mk-ol li').length, dur: document.querySelectorAll('.mk-dur').length, facts: [...document.querySelectorAll('.mk-facts span')].map(x => x.textContent) }));
ok(mk.type === 'pmake' && mk.steps > 0 && /Préparation/.test(mk.back), 'préparation maison : mode préparation');
ok(await wake(m) === 1, 'préparation maison : écran gardé allumé');
await shot(m, '06-preparation-maison');
const durs = await m.evaluate(() => { const p = S.preps.find(x => (x.steps || []).some(s => /\d+\s?(min|minutes|heures?|h)\b/.test(s))); if (!p) return null; openMake('p', p.id); return [...document.querySelectorAll('.mk-dur')].map(x => x.textContent); });
ok(durs && durs.length > 0, 'durées mises en évidence : ' + (durs || []).join(', '));
await m.goBack(); await m.waitForSelector('.make'); // la préparation aux durées, puis la première
await m.goBack(); await m.waitForSelector('.prep-page');
ok(await m.evaluate(() => sheetState.type === 'prep') && await wake(m) === 0, 'retour à la préparation maison, écran libéré');
await m.evaluate(() => closeSheetRaw());

// ---------- reconnaissance des ingrédients dans les étapes, sur tout le catalogue ----------
const scan = await m.evaluate(() => {
  let steps = 0, withQ = 0; const odd = [];
  S.recipes.forEach(r => { const rows = r.ings, terms = mkTerms(rows);
    (r.steps || []).forEach(t => { steps++; const used = mkUsed(rows, terms, t); if (used.length) withQ++;
      if (/decorer d.un zeste de citron/.test(norm(t).replace(/’/g, "'")) && used.some(x => x.unit === 'ml' && /citron/.test(norm(ingName(x.id))))) odd.push(r.name); }); });
  /* Cas précis : « tous les ingrédients » (Daiquiri), « le sirop » seul sirop de la recette (Gin Fizz), « le whisky » (Old Fashioned), découpes de garniture ignorées (Sidecar). */
  const u = (id, i) => { const r = S.recipes.find(x => x.id === id); return r ? mkUsed(r.ings, mkTerms(r.ings), r.steps[i]).map(x => x.id) : null; };
  return { steps, withQ, odd, daiq: u('daiquiri', 0), fizz: u('gin-fizz', 0), side: u('sidecar', 2) };
});
ok(scan.withQ / scan.steps > .4, `étapes avec quantités rappelées : ${scan.withQ} sur ${scan.steps}`);
ok(!scan.odd.length, 'un zeste de citron en garniture ne rappelle pas le jus de citron : ' + scan.odd.join(', '));
ok(scan.daiq && scan.daiq.length === 3, '« tous les ingrédients » : les 3 du daiquiri (' + scan.daiq + ')');
ok(scan.fizz && scan.fizz.some(x => /sirop/.test(x)), '« le sirop », seul sirop de la recette, reconnu (' + scan.fizz + ')');
ok(scan.side && scan.side.length === 0, 'Sidecar : « exprimer un zeste d\'orange » ne rappelle pas le triple sec (' + scan.side + ')');

// ---------- thème sombre ----------
const dk = await page('sombre', MOBILE, 'dark');
await dk.evaluate(() => openMake('r', 'bramble')); await dk.waitForSelector('.make');
await dk.click('.mk-ol li:nth-child(1) .mk-step');
await shot(dk, '07-mode-preparation-sombre');
ok(await dk.evaluate(() => { const li = [...document.querySelectorAll('.mk-list li')].find(x => x.classList.contains('sub')); const u = [...document.querySelectorAll('.mk-uses')].map(x => x.textContent).join(' '); return !li || (/remplacer par Crème de cassis/.test(li.textContent) && /Crème de cassis/.test(u) && !/Crème de mûre/.test(u)); }), 'substitut : nommé dans la liste et sous l\'étape');
await dk.evaluate(() => openDetail('bramble')); await dk.evaluate(() => document.querySelector('.near').scrollIntoView());
await shot(dk, '08-fiche-meme-esprit-sombre');

// ================= ordinateur =================
const d = await page('ordinateur', DESKTOP);
await d.evaluate(() => openDetail('negroni')); await d.waitForSelector('.near');
ok(await d.evaluate(() => [...document.querySelectorAll('.near .rcard')].filter(c => c.offsetParent !== null).length) >= 6, 'grand écran : jusqu\'à 8 cartes visibles');
await d.evaluate(() => document.querySelector('.near').scrollIntoView());
await shot(d, '09-ordinateur-meme-esprit');
await d.click('.sheet-bar [data-act="prepare"]'); await d.waitForSelector('.make');
const lay = await d.evaluate(() => { const a = document.querySelector('.mk-ings').getBoundingClientRect(), b = document.querySelector('.mk-steps').getBoundingClientRect(); return { side: a.right <= b.left + 1 && Math.abs(a.top - b.top) < 40 }; });
ok(lay.side, 'grand écran : ingrédients à gauche, étapes à droite');
// Clavier : Espace et → avancent, ← recule.
await d.keyboard.press('Space'); await d.keyboard.press('ArrowRight');
ok(await d.evaluate(() => document.querySelectorAll('.mk-ol li.done').length) === 2, 'clavier : Espace et → valident les étapes');
await d.keyboard.press('ArrowLeft');
ok(await d.evaluate(() => document.querySelectorAll('.mk-ol li.done').length) === 1, 'clavier : ← revient d\'une étape');
await shot(d, '10-ordinateur-mode-preparation');
await d.evaluate(() => { window.scrollTo(0, 0); document.querySelector('#sheet').scrollTop = 0; navView('home'); closeSheetRaw(); });
await d.evaluate(() => document.querySelector('.hrow[data-row="Pour vous"]').scrollIntoView({ block: 'center' }));
await shot(d, '11-ordinateur-pour-vous');

for (const p of [m, dk, d]) ok(!p.errors.length, 'aucune erreur JS : ' + p.errors.join(' | '));
console.log(`${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await browser.close(); web.close();
process.exit(fail ? 1 : 0);
