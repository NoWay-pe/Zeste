// Tests de supabase/catalogue.sql, securite.sql et photos-revue.sql à travers l'API, comme l'appli : Postgres local + PostgREST.
// Vérifie les droits relevés par l'Advisor : qui lit, qui écrit, quelles fonctions sont appelables, sans compte, avec un compte, en admin.
// Lancement : tests/party/run.sh (sur la même base que les autres tests).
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
const jwt = sub => {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 });
  return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
};
async function api(path, { as, method = 'GET', body, prefer } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (as) headers.Authorization = 'Bearer ' + as;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${API}/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { status: res.status, json };
}
const user = email => sql(`insert into auth.users (email) values ('${email}') returning id`).split('\n')[0];

const U = user('secu-u@test'), ADM = user('secu-admin@test');
sql(`insert into public.admins (user_id) values ('${ADM}')`);
const tu = jwt(U), ta = jwt(ADM);
const TABLES = ['ingredients', 'recipes', 'preps', 'collections'];
const row = (t, id) => t === 'ingredients' || t === 'recipes' ? { id, name: 'Essai ' + id } : { id };

console.log('1. Catalogue : lecture par tous');
for (const t of TABLES) sql(`insert into public.${t} (id${t === 'ingredients' || t === 'recipes' ? ', name' : ''}) values ('lu-${t}'${t === 'ingredients' || t === 'recipes' ? ", 'Lu'" : ''}) on conflict do nothing`);
for (const t of TABLES) {
  for (const [as, who] of [[null, 'sans compte'], [tu, 'compte'], [ta, 'admin']]) {
    const r = await api(`${t}?select=id&id=eq.lu-${t}`, { as });
    eq([r.status, (r.json || []).length], [200, 1], `${t} lu ${who}`);
  }
}

console.log('2. Catalogue : écriture par les admins seulement');
for (const t of TABLES) {
  const anon = await api(t, { method: 'POST', body: row(t, 'x-anon') });
  ok(anon.status === 401 || anon.status === 403, `${t} : ajout sans compte refusé (${anon.status})`);
  const u = await api(t, { as: tu, method: 'POST', body: row(t, 'x-u') });
  ok(u.status === 403, `${t} : ajout par un compte ordinaire refusé (${u.status})`);
  const a = await api(t, { as: ta, method: 'POST', body: row(t, 'x-adm'), prefer: 'return=minimal' });
  eq(a.status, 201, `${t} : ajout par l'admin`);
  const before = sql(`select updated_at from public.${t} where id = 'x-adm'`);
  const up = await api(`${t}?id=eq.x-adm`, { as: ta, method: 'PATCH', body: { position: 7, updated_at: '2000-01-01T00:00:00Z' }, prefer: 'return=minimal' });
  eq(up.status, 204, `${t} : modification par l'admin`);
  const after = sql(`select updated_at from public.${t} where id = 'x-adm'`);
  ok(after !== '2000-01-01 00:00:00+00' && after >= before, `${t} : la date de modification est tenue par la base`);
  const upU = await api(`${t}?id=eq.x-adm`, { as: tu, method: 'PATCH', body: { position: 9 }, prefer: 'return=minimal' });
  eq(sql(`select position from public.${t} where id = 'x-adm'`), '7', `${t} : modification par un compte ordinaire sans effet (${upU.status})`);
  const delAnon = await api(`${t}?id=eq.x-adm`, { method: 'DELETE' });
  ok(delAnon.status === 401 || delAnon.status === 403, `${t} : suppression sans compte refusée (${delAnon.status})`);
  await api(`${t}?id=eq.x-adm`, { as: tu, method: 'DELETE' });
  eq(sql(`select count(*) from public.${t} where id = 'x-adm'`), '1', `${t} : suppression par un compte ordinaire sans effet`);
  const d = await api(`${t}?id=eq.x-adm`, { as: ta, method: 'DELETE', prefer: 'return=minimal' });
  eq([d.status, sql(`select count(*) from public.${t} where id = 'x-adm'`)], [204, '0'], `${t} : suppression par l'admin`);
}

console.log('3. Fonctions : seulement celles que l\'appli appelle');
{
  const anon = await api('rpc/is_admin', { method: 'POST', body: {} });
  ok(anon.status === 401 || anon.status === 403 || anon.status === 404, `is_admin() refusée sans compte (${anon.status})`);
  eq((await api('rpc/is_admin', { as: tu, method: 'POST', body: {} })).json, false, 'is_admin() : non pour un compte ordinaire');
  eq((await api('rpc/is_admin', { as: ta, method: 'POST', body: {} })).json, true, 'is_admin() : oui pour l\'admin');
  for (const f of ['handle_new_user', 'touch_updated_at']) {
    for (const [as, who] of [[null, 'sans compte'], [tu, 'avec un compte']]) {
      const r = await api(`rpc/${f}`, { as, method: 'POST', body: {} });
      ok(r.status >= 400, `${f}() non appelable ${who} (${r.status})`);
    }
  }
  const n = user('secu-nouveau@test');
  eq(sql(`select count(*) from public.profiles where id = '${n}'`), '1', 'l\'inscription crée toujours le profil (déclencheur)');
}

console.log('4. Admins, profils et données perso : rien sans compte');
{
  for (const as of [null, tu, ta]) {
    const r = await api('admins?select=user_id', { as });
    ok(r.status === 401 || r.status === 403, `admins illisible par l'API (${r.status})`);
  }
  const p = await api('profiles?select=id');
  ok(p.status === 401 || p.status === 403, `profiles illisible sans compte (${p.status})`);
  const d = await api('user_data?select=section');
  ok(d.status === 401 || d.status === 403, `user_data illisible sans compte (${d.status})`);
  const pi = await api('profiles', { method: 'POST', body: { id: U } });
  ok(pi.status === 401 || pi.status === 403, `profiles : ajout sans compte refusé (${pi.status})`);
  const own = await api('profiles?select=id', { as: tu });
  eq([own.status, (own.json || []).map(x => x.id)], [200, [U]], 'un compte lit son seul profil');
  const pv = await api(`profiles?id=eq.${U}`, { as: tu, method: 'PATCH', body: { privacy: { bar: false } }, prefer: 'return=minimal' });
  eq(pv.status, 204, 'un compte modifie ses réglages de party');
  const pd = await api(`profiles?id=eq.${U}`, { as: tu, method: 'DELETE' });
  ok(pd.status === 401 || pd.status === 403, `un compte ne supprime pas son profil par l'API (${pd.status})`);
  const put = await api('rpc/user_data_put', { as: tu, method: 'POST', body: { p_section: 'bar', p_data: ['gin'], p_expected: null } });
  eq(put.status, 200, 'synchronisation : écriture d\'une section');
  const mine = await api('user_data?select=section', { as: tu });
  eq((mine.json || []).map(x => x.section), ['bar'], 'synchronisation : relecture de sa section');
  const other = await api('user_data?select=section', { as: ta });
  eq((other.json || []).length, 0, 'un autre compte ne voit rien');
}

console.log('5. Codes faux de la party : clé primaire');
eq(sql(`select count(*) from pg_constraint where conrelid = 'zeste_party.attempts'::regclass and contype = 'p'`), '1', 'zeste_party.attempts a une clé primaire');
sql(`insert into zeste_party.attempts (ip) values ('192.0.2.1'), ('192.0.2.1')`);
eq(sql(`select count(distinct id) from zeste_party.attempts where ip = '192.0.2.1'`), '2', 'chaque essai reçoit son numéro');

console.log('6. Espace privé des photos à vérifier (photos-revue.sql)');
eq(sql(`select public::text || ' ' || file_size_limit from storage.buckets where id = 'photos-revue'`), 'false 2097152', 'espace photos-revue privé, 2 Mo par fichier');
// Un essai dans storage.objects avec le rôle et le jeton donnés, comme l'API Storage de Supabase (qui applique les mêmes règles RLS).
const as = (role, sub, q) => {
  try { return sql(`begin; set local role ${role}; select set_config('request.jwt.claims', '${JSON.stringify(sub ? { sub, role } : { role })}', true); ${q}; commit;`).split('\n').pop(); }
  catch (e) { return 'refusé'; }
};
const put = (role, sub, name) => as(role, sub, `insert into storage.objects (bucket_id, name) values ('photos-revue', '${name}') returning name`);
eq(put('authenticated', ADM, 'calisson.jpg'), 'calisson.jpg', 'admin : dépôt accepté');
eq(put('authenticated', U, 'pirate.jpg'), 'refusé', 'compte ordinaire : dépôt refusé');
eq(put('anon', null, 'pirate2.jpg'), 'refusé', 'sans compte : dépôt refusé');
const seen = (role, sub) => as(role, sub, `select count(*) from storage.objects where bucket_id = 'photos-revue'`);
eq(seen('authenticated', ADM), '1', 'admin : lecture');
eq(seen('authenticated', U), '0', 'compte ordinaire : rien de visible');
eq(seen('anon', null), '0', 'sans compte : rien de visible');
eq(as('authenticated', U, `with x as (update storage.objects set name = 'x.jpg' where bucket_id = 'photos-revue' returning 1) select count(*) from x`), '0', 'compte ordinaire : remplacement impossible');
eq(as('authenticated', U, `with x as (delete from storage.objects where bucket_id = 'photos-revue' returning 1) select count(*) from x`), '0', 'compte ordinaire : suppression impossible');
eq(as('authenticated', ADM, `delete from storage.objects where bucket_id = 'photos-revue' returning name`), 'calisson.jpg', 'admin : suppression');

console.log(`\nSécurité : ${pass} vérifications réussies, ${fail} en échec.`);
if (fail) process.exit(1);
