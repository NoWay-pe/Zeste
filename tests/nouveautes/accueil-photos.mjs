// Accueil : les recettes avec photo passent un peu plus souvent devant dans les premières rangées, et beaucoup plus souvent
// en « cocktail du moment ». Vérifie le tirage (pondéré, stable dans la journée, sans perte) et le résultat sur l'accueil réel.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-accueil-photos'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(54351);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, serviceWorkers: 'block', locale: 'fr-FR', timezoneId: 'Europe/Paris' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
await c.route('https://*.supabase.co/**', r => r.abort());
const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.clock.setFixedTime(new Date('2026-12-10T19:30:00+01:00'));
await p.goto('http://localhost:54351/'); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);

// ---------- le tirage ----------
const t = await p.evaluate(() => {
  const all = S.recipes, share = list => list.filter(hasPic).length / list.length;
  const same = picShuffled(all, 42, 2).map(r => r.id).join() === picShuffled(all, 42, 2).map(r => r.id).join();
  const perm = picShuffled(all, 42, 2).map(r => r.id).sort().join() === all.map(r => r.id).sort().join();
  const differ = picShuffled(all, 42, 2).map(r => r.id).join() !== picShuffled(all, 43, 2).map(r => r.id).join();
  let top1 = 0, top2 = 0, first1 = 0, first6 = 0; const N = 400;
  for (let s = 1; s <= N; s++) {
    top1 += share(picShuffled(all, s * 7919, 1).slice(0, 12)); top2 += share(picShuffled(all, s * 7919, 2).slice(0, 12));
    first1 += hasPic(picShuffled(all, s * 7919, 1)[0]) ? 1 : 0; first6 += hasPic(picShuffled(all, s * 7919, 10)[0]) ? 1 : 0;
  }
  return { base: share(all), n: all.length, same, perm, differ, top1: top1 / N, top2: top2 / N, first1: first1 / N, first6: first6 / N, none: picShuffled(all.filter(r => !hasPic(r)), 5, 6).length === all.filter(r => !hasPic(r)).length };
});
console.log(`Photos : ${Math.round(t.base * 100)} % des ${t.n} recettes. 12 premières cartes : ${Math.round(t.top1 * 100)} % sans poids, ${Math.round(t.top2 * 100)} % avec poids 2. Cocktail du moment : ${Math.round(t.first1 * 100)} % sans poids, ${Math.round(t.first6 * 100)} % avec poids 10.`);
ok(t.same && t.perm && t.differ, 'tirage stable pour une même graine, sans perte, différent d\'un jour à l\'autre');
ok(Math.abs(t.top1 - t.base) < 0.05, 'sans poids : part des photos égale à celle du catalogue');
ok(t.top2 > t.top1 + 0.08 && t.top2 < 0.8, `poids 2 : un peu plus de photos en tête (${Math.round(t.top2 * 100)} %), sans les imposer`);
ok(t.first6 > 0.75 && t.first6 < 1, `poids 6 : cocktail du moment avec photo bien plus souvent (${Math.round(t.first6 * 100)} %)`);
ok(t.none, 'aucune recette avec photo : rien ne se perd');

// ---------- l'accueil réel, sur 60 jours ----------
async function days(n, setup) {
  await p.evaluate(setup);
  const res = { pic: 0, real: 0, rowPic: 0, rowN: 0 };
  for (let d = 0; d < n; d++) {
    await p.clock.setFixedTime(new Date(Date.UTC(2027, 0, 1 + d, 18, 30)));
    const r = await p.evaluate(() => {
      navView('home'); render();
      const mo = document.querySelector('#view .moment'); if (!mo) return null;
      const id = mo.querySelector('[data-act="open"]').dataset.id, rec = S.recipes.find(x => x.id === id);
      const rows = [...document.querySelectorAll('#view .hrow')].slice(0, 2).flatMap(h => [...h.querySelectorAll('.hcard')].slice(0, 6));
      return { pic: hasPic(rec), real: /réalisable avec le bar/.test(mo.textContent), rowPic: rows.filter(x => x.querySelector('.cv img')).length, rowN: rows.length };
    });
    if (!r) continue;
    res.pic += r.pic ? 1 : 0; res.real += r.real ? 1 : 0; res.rowPic += r.rowPic; res.rowN += r.rowN;
  }
  return res;
}
const full = await days(60, () => { S.owned = [...new Set(S.recipes.flatMap(r => r.ings.map(i => i.id)))]; save(); });
console.log(`Bar complet, 60 soirs : cocktail du moment avec photo ${full.pic}/60, premières cartes avec photo ${Math.round(full.rowPic / full.rowN * 100)} %.`);
ok(full.real === 60, 'bar complet : le cocktail du moment reste toujours réalisable');
ok(full.pic >= 40, `bar complet : cocktail du moment avec photo la plupart des soirs (${full.pic}/60)`);
ok(full.rowPic / full.rowN > t.base + 0.05, 'premières rangées : plus de photos que la moyenne du catalogue');
const one = await days(20, () => { const r = S.recipes.find(x => !hasPic(x) && x.tags.includes('Apéritif') && x.ings.length <= 3); S.owned = [...new Set(r.ings.map(i => i.id))]; save(); });
ok(one.real === 20, 'bar réduit à une recette sans photo : elle reste le cocktail du moment (réalisable avant photo)');
await p.clock.setFixedTime(new Date('2027-01-05T18:30:00Z'));
const a = await p.evaluate(() => { render(); return document.querySelector('#view').innerHTML; }), a2 = await p.evaluate(() => { render(); return document.querySelector('#view').innerHTML; });
ok(a === a2, 'même jour : l\'accueil ne bouge pas d\'un affichage à l\'autre');
await p.evaluate(() => { S.owned = [...new Set(S.recipes.flatMap(r => r.ings.map(i => i.id)))]; save(); render(); window.scrollTo(0, 0); });
await p.screenshot({ path: OUT + '/accueil.png' });
ok(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
console.log(`\nAccueil et photos : ${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
