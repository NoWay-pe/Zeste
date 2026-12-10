// Mots de passe : 12 caractères au moins et refus des plus courants pour un nouveau mot de passe (inscription, mot de passe oublié,
// changement) ; la connexion d'un compte existant accepte toujours un mot de passe plus court. Supabase Auth est imité ici.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..'), OUT = process.env.OUT || '/tmp/zeste-mots-de-passe'; fs.mkdirSync(OUT, { recursive: true });
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.png': 'image/png' };
const web = http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); }).listen(54353);
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('ÉCHEC :', m); } };
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, serviceWorkers: 'block', locale: 'fr-FR' });
await c.addInitScript(() => localStorage.setItem('zeste.intro', 'off'));
const auth = [];
await c.route('https://*.supabase.co/**', r => {
  const u = new URL(r.request().url());
  if (!u.pathname.startsWith('/auth/v1/')) return r.abort();
  auth.push({ path: u.pathname, body: r.request().postDataJSON() });
  return r.fulfill({ status: 400, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }, body: JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' }) });
});
const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:54353/'); await p.waitForFunction(() => document.querySelector('#view').children.length > 0);

// ---------- règle ----------
const r = await p.evaluate(() => [
  ['onze-carac!', 'a@b.fr'], ['motdepasse!!', 'a@b.fr'], ['Soleil2024!!', 'a@b.fr'], ['azerty123456', 'a@b.fr'], ['123456789012', 'a@b.fr'], ['aaaaaaaaaaaa', 'a@b.fr'],
  ['121212121212', 'a@b.fr'], ['P@ssw0rd2024', 'a@b.fr'], ['M0j1t0-20252', 'a@b.fr'], ['Mot de passe!', 'a@b.fr'], ['Zeste-Cocktail', 'a@b.fr'], ['Jean.dupont1990', 'jean.dupont@gmail.com'],
  ['citron vert et menthe', 'a@b.fr'], ['Margaux-Lune-42', 'a@b.fr'], ['Tr0mbone-Violet', 'a@b.fr'], ['Élégance Douce 7', 'a@b.fr'],
].map(([pw, em]) => [pw, pwProblem(pw, em)]));
const bad = r.slice(0, 12), good = r.slice(12);
ok(/au moins 12 caractères/.test(bad[0][1]), 'moins de 12 caractères : refusé');
bad.slice(1, 11).forEach(([pw, m]) => ok(/plus courants/.test(m), `courant refusé : ${pw}`));
ok(/adresse e-mail/.test(bad[11][1]), 'reprend l\'adresse e-mail : refusé');
good.forEach(([pw, m]) => ok(m === '', `accepté : ${pw} (${m})`));
ok(r.every(([, m]) => !/\b(tu|ton|ta|tes|vous|votre)\b/i.test(m)), 'messages sans tutoiement ni vouvoiement');
ok(await p.evaluate(() => PW_COMMON.size) > 250, 'liste des mots de passe courants chargée');

// ---------- inscription ----------
await p.evaluate(() => navView('data')); await p.waitForSelector('#acc-pass');
ok(/Pour créer un compte : 12 caractères au moins/.test(await p.$eval('#acc-panel', e => e.textContent)), 'formulaire : règle annoncée');
await p.fill('#acc-email', 'nouveau@exemple.fr'); await p.fill('#acc-pass', 'soleil2024!!');
await p.click('[data-act="acc-signup"]'); await p.waitForTimeout(150);
ok(/plus courants/.test(await p.$eval('#acc-err', e => e.textContent)) && !auth.length, 'inscription avec un mot de passe courant : refusée, rien envoyé');
await p.fill('#acc-pass', 'court'); await p.click('[data-act="acc-signup"]'); await p.waitForTimeout(150);
ok(/au moins 12/.test(await p.$eval('#acc-err', e => e.textContent)) && !auth.length, 'inscription trop courte : refusée, rien envoyé');
await p.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await p.screenshot({ path: OUT + '/inscription.png' });
await p.fill('#acc-pass', 'citron vert et menthe'); await p.click('[data-act="acc-signup"]'); await p.waitForTimeout(400);
ok(auth.length === 1 && auth[0].path === '/auth/v1/signup' && auth[0].body.password === 'citron vert et menthe', 'bon mot de passe : inscription envoyée');

// ---------- connexion d'un compte existant ----------
auth.length = 0;
await p.evaluate(() => render()); await p.waitForSelector('#acc-pass');
await p.fill('#acc-email', 'ancien@exemple.fr'); await p.fill('#acc-pass', 'ancien8'); await p.click('[data-act="acc-login"]'); await p.waitForTimeout(400);
ok(auth.length === 1 && auth[0].path === '/auth/v1/token' && auth[0].body.password === 'ancien8', 'connexion : un ancien mot de passe court est accepté');
ok(/E-mail ou mot de passe incorrect/.test(await p.$eval('#acc-err', e => e.textContent)), 'erreur du serveur traduite');
auth.length = 0; await p.fill('#acc-pass', ''); await p.click('[data-act="acc-login"]'); await p.waitForTimeout(150);
ok(/Saisir le mot de passe/.test(await p.$eval('#acc-err', e => e.textContent)) && !auth.length, 'connexion sans mot de passe : rien envoyé');

// ---------- mot de passe oublié ----------
await p.evaluate(() => { ACC.email = 'ancien@exemple.fr'; ACC.mode = 'reset'; render(); }); await p.waitForSelector('#acc-newpass');
ok(/12 caractères au moins/.test(await p.$eval('#acc-panel', e => e.textContent)), 'nouveau mot de passe : règle affichée');
auth.length = 0;
await p.fill('#acc-code', '123456'); await p.fill('#acc-newpass', 'ancien@exemple'); await p.click('[data-act="acc-reset"]'); await p.waitForTimeout(150);
ok(/adresse e-mail/.test(await p.$eval('#acc-err', e => e.textContent)) && !auth.length, 'mot de passe oublié : reprendre l\'adresse est refusé');
await p.fill('#acc-newpass', 'azertyuiop12'); await p.click('[data-act="acc-reset"]'); await p.waitForTimeout(150);
ok(/plus courants/.test(await p.$eval('#acc-err', e => e.textContent)) && !auth.length, 'mot de passe oublié : courant refusé');
await p.$eval('#acc-panel', e => e.scrollIntoView({ block: 'start' })); await p.screenshot({ path: OUT + '/nouveau.png' });
ok(await p.evaluate(() => authMsg('Password should be at least 12 characters.')) === 'Mot de passe trop court ou trop simple (au moins 12 caractères).', 'refus du serveur traduit avec 12 caractères');
ok(!errs.length, 'aucune erreur JS ' + errs.join(' | '));
console.log(`\nMots de passe : ${pass} vérifications OK, ${fail} échecs. Captures : ${OUT}`);
await b.close(); web.close(); process.exit(fail ? 1 : 0);
