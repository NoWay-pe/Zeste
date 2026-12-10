// Tests de supabase/tendances.sql : Postgres local + PostgREST (lancés par tests/party/run.sh).
// Calcul de nuit des tendances (« Les plus aimés », « Préparés en ce moment ») : seuil de 5 comptes, opposition, recettes du catalogue
// seulement, fenêtre de 30 jours, moyenne corrigée, table réécrite seulement quand le résultat change, droits.
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:54330';
const SECRET = process.env.JWT_SECRET || 'zeste-test-secret-zeste-test-secret-0123456789';
const PSQL = (process.env.PSQL || 'psql -h /tmp/pg -p 54329 -U postgres -d zt').split(' ');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ÉCHEC :', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)})`);
const sql = q => execFileSync(PSQL[0], [...PSQL.slice(1), '-Atq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = sub => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };
async function api(path, { as, method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json', Prefer: 'return=representation' };
  if (as) headers.Authorization = 'Bearer ' + as;
  const res = await fetch(`${API}/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { status: res.status, json, text };
}

// Jeu d'essai : 45 comptes, quatre recettes du catalogue, une publiée par un membre, une masquée.
sql(`delete from auth.users where email like '%@tend'`);
sql(`delete from public.trends`);
const U = sql(`insert into auth.users (email) select 'u' || g || '@tend' from generate_series(1, 45) g returning id`).split('\n');
sql(`insert into public.recipes (id, name, data) values ('t-negroni', 'Negroni', '{}'), ('t-mojito', 'Mojito', '{}'), ('t-daiquiri', 'Daiquiri', '{}'), ('t-margarita', 'Margarita', '{}'), ('t-vieux', 'Vieux', '{}')
  on conflict (id) do update set retired = false`);
sql(`insert into public.recipes (id, name, data, retired) values ('t-retire', 'Retiré', '{}', true) on conflict (id) do update set retired = true`);
sql(`insert into public.community_recipes (id, author, author_name, data) values ('cm-tendvisibl', '${U[0]}', 'Léa', '{"name":"Fizz","ings":[{"id":"gin"}]}'), ('cm-tendmasque', '${U[0]}', 'Léa', '{"name":"Caché","ings":[{"id":"gin"}]}')
  on conflict (id) do nothing`);
sql(`update public.community_recipes set hidden = true where id = 'cm-tendmasque'`);
const put = (i, section, data) => sql(`insert into public.user_data (user_id, section, data) values ('${U[i]}', '${section}', '${JSON.stringify(data).replace(/'/g, "''")}')
  on conflict (user_id, section) do update set data = excluded.data, updated_at = now()`);
const day = 86400e3, now = Date.now();
const ratings = Array.from({ length: 45 }, () => ({}));
const carnet = Array.from({ length: 45 }, () => ({}));
[5, 5, 4, 5, 4, 5].forEach((v, i) => { ratings[i]['t-negroni'] = v; });              // 6 comptes : affiché
[5, 5, 5, 5].forEach((v, i) => { ratings[i]['t-mojito'] = v; });                       // 4 comptes : sous le seuil
[5, 5, 5, 5, 5].forEach((v, i) => { ratings[10 + i]['t-daiquiri'] = v; });              // 5 comptes, dont un opposé
for (let i = 0; i < 40; i++) ratings[5 + i]['t-vieux'] = i < 24 ? 5 : 4;                // 40 comptes, moyenne 4,6
[5, 5, 5, 5, 5].forEach((v, i) => { ratings[20 + i]['t-margarita'] = v; });             // 5 comptes à 5 : moins bien placé que 4,6 × 40
for (let i = 0; i < 6; i++) { ratings[i]['r-perso'] = 5; ratings[i]['t-retire'] = 5; ratings[i]['cm-tendmasque'] = 5; ratings[i]['cm-tendvisibl'] = 4; }
for (let i = 0; i < 5; i++) { carnet[i]['a' + i + 'aaaa'] = { r: 't-margarita', t: now - 2 * day, n: 1 }; carnet[i]['b' + i + 'bbbb'] = { r: 't-margarita', t: now - 3 * day, n: 2 }; }
for (let i = 0; i < 6; i++) carnet[10 + i]['c' + i + 'cccc'] = { r: 't-negroni', t: now - 40 * day, n: 1 };        // trop ancien
for (let i = 0; i < 6; i++) carnet[30 + i]['d' + i + 'dddd'] = { r: 'r-perso', t: now - day, n: 1 };              // création perso
ratings[44]['t-negroni'] = 'cinq'; ratings[43].x = 99;                                                             // valeurs illisibles
U.forEach((_, i) => { put(i, 'ratings', ratings[i]); put(i, 'carnet', carnet[i]); });
put(42, 'carnet', [1, 2, 3]);                                                                                      // section mal formée
sql(`update public.profiles set trends = false where id = '${U[14]}'`);

console.log('1. Calcul');
const n = +sql(`select public.trends_compute()`);
const rows = kind => sql(`select recipe_id || ':' || accounts || ':' || coalesce(score::text, '') from public.trends where kind = '${kind}' order by rank`).split('\n').filter(Boolean);
const liked = rows('liked'), made = rows('made');
ok(n === liked.length + made.length && n > 0, `calcul : ${n} lignes`);
ok(liked.some(x => x.startsWith('t-negroni:6:')), 'Negroni noté par 6 comptes : dans « Les plus aimés »');
ok(!liked.some(x => x.startsWith('t-mojito')), 'noté par 4 comptes : absent (seuil de 5)');
ok(!liked.some(x => x.startsWith('t-daiquiri')), '5 comptes dont un opposé : absent');
ok(!liked.some(x => /^(r-perso|t-retire|cm-tendmasque)/.test(x)), 'création perso, recette retirée et recette masquée : jamais comptées');
ok(liked.some(x => x.startsWith('cm-tendvisibl:6:')), 'recette publiée par un membre : comptée');
ok(liked.indexOf(liked.find(x => x.startsWith('t-vieux'))) < liked.indexOf(liked.find(x => x.startsWith('t-margarita'))), 'moyenne corrigée : 4,6 par 40 comptes passe devant 5 par 5 comptes');
ok(liked.every(x => /^\S+:\d+:\d\.\d$/.test(x)) && liked.some(x => x === 't-margarita:5:5.0') && liked.some(x => x === 't-negroni:6:4.7'), 'moyenne affichée : la vraie, arrondie au dixième');
eq(made, ['t-margarita:5:'], '« Préparés en ce moment » : 5 comptes sur 30 jours (un compte compte pour un) ; trop ancien et créations perso exclus');
ok(!+sql(`select count(*) from public.trends where accounts < 5`), 'aucune ligne sous le seuil');

console.log('2. Réécriture seulement si le résultat change');
const at1 = sql(`select max(computed_at) from public.trends`);
sql(`select public.trends_compute()`);
eq(sql(`select max(computed_at) from public.trends`), at1, 'même résultat : table inchangée (les appareils ne relisent rien)');
sql(`update public.profiles set trends = true where id = '${U[14]}'`);
sql(`select public.trends_compute()`);
ok(sql(`select max(computed_at) from public.trends`) > at1 && rows('liked').some(x => x.startsWith('t-daiquiri:5:')), 'opposition levée : Daiquiri compté, table réécrite');

console.log('3. Droits');
const anon = await api('trends?select=kind,recipe_id,accounts,score,rank');
ok(anon.status === 200 && anon.json.length === +sql(`select count(*) from public.trends`), 'lecture publique, sans compte');
ok((await api('trends', { method: 'POST', body: { kind: 'made', recipe_id: 'x', accounts: 9, rank: 1 } })).status >= 400, 'écriture refusée sans compte');
ok((await api('trends', { method: 'POST', as: jwt(U[0]), body: { kind: 'made', recipe_id: 'x', accounts: 9, rank: 1 } })).status >= 400, 'écriture refusée avec un compte');
ok((await api('rpc/trends_compute', { method: 'POST', body: {} })).status >= 400, 'calcul non appelable sans compte');
ok((await api('rpc/trends_compute', { method: 'POST', as: jwt(U[0]), body: {} })).status >= 400, 'calcul non appelable avec un compte');
const me = await api(`profiles?id=eq.${U[3]}`, { method: 'PATCH', as: jwt(U[3]), body: { trends: false } });
ok(me.status === 200 && me.json.length === 1 && me.json[0].trends === false, 'le compte change son propre réglage');
ok((await api(`profiles?id=eq.${U[4]}`, { method: 'PATCH', as: jwt(U[3]), body: { trends: false } })).json.length === 0, '… pas celui d\'un autre');
ok((await api(`profiles?id=eq.${U[3]}`, { method: 'PATCH', as: jwt(U[3]), body: { verified: true } })).status >= 400, '… ni la case « vérifié »');
const grants = sql(`select string_agg(column_name, ',' order by column_name) from information_schema.column_privileges where table_schema = 'public' and table_name = 'profiles' and grantee = 'authenticated' and privilege_type = 'UPDATE'`);
eq(grants, 'display_name,privacy,public_name,trends,updated_at', 'colonnes modifiables du profil (après tous les scripts)');
ok(sql(`select count(*) from pg_extension where extname = 'pg_cron'`) === '0' || sql(`select count(*) from cron.job where jobname = 'zeste-tendances'`) === '1', 'calcul planifié chaque nuit (si pg_cron est là)');

sql(`delete from auth.users where email like '%@tend'`);
sql(`delete from public.recipes where id like 't-%'`); sql(`delete from public.community_recipes where id like 'cm-tend%'`);
console.log(`\nTendances : ${pass} vérifications réussies, ${fail} en échec.`);
if (fail) process.exit(1);
