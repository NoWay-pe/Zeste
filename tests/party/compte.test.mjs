// Tests de supabase/suppression-compte.sql à travers l'API, comme l'appli : Postgres local + PostgREST (voir README.md de ce dossier).
// Lancement : tests/party/run.sh (après api.test.mjs, sur la même base).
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
const now = () => Math.floor(Date.now() / 1000);
// Jeton comme ceux de Supabase Auth : amr liste les façons dont la session a été ouverte, avec leur heure (secondes Unix).
const jwt = (sub, amr) => {
  const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: now() + 3600, ...(amr ? { amr } : {}) });
  return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`;
};
async function del(as) {
  const headers = { 'Content-Type': 'application/json' }; if (as) headers.Authorization = 'Bearer ' + as;
  const res = await fetch(`${API}/rpc/delete_my_account`, { method: 'POST', headers, body: '{}' });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { status: res.status, json };
}
const user = email => sql(`insert into auth.users (email) values ('${email}') returning id`).split('\n')[0];
const count = (t, col, id) => +sql(`select count(*) from ${t} where ${col} = '${id}'`);

const A = user('suppr-a@test'), B = user('suppr-b@test');
for (const u of [A, B]) {
  sql(`insert into public.user_data (user_id, section, data) values ('${u}', 'bar', '["gin"]'), ('${u}', 'notes', '{}')`);
  sql(`insert into zeste_party.parties (host_id, host_name, code, token, ends_at) select '${u}', 'Test', upper(substr(md5(random()::text), 1, 6)), md5(random()::text), now() + interval '6 hours'`);
  sql(`insert into storage.objects (bucket_id, name) values ('user-photos', '${u}/a.jpg'), ('user-photos', '${u}/b.webp')`);
}
sql(`insert into storage.objects (bucket_id, name) values ('autre', '${A}/c.jpg')`);

console.log('0. Photos : chaque compte ne voit que son dossier');
{
  const seen = who => sql(`begin; set local role authenticated; set local request.jwt.claims = '{"sub":"${who}","role":"authenticated"}'; select string_agg(name, ' ' order by name) from storage.objects; commit;`).split('\n').filter(Boolean).pop();
  eq(seen(A), `${A}/a.jpg ${A}/b.webp`, 'A voit ses photos seulement');
  eq(seen(B), `${B}/a.jpg ${B}/b.webp`, 'B voit ses photos seulement');
}

console.log('1. Suppression refusée sans preuve récente du code e-mail');
eq((await del(null)).status === 200, false, 'sans compte : refusé');
for (const [amr, m] of [
  [null, 'jeton sans amr'],
  [[{ method: 'password', timestamp: now() }], 'connexion par mot de passe seulement'],
  [[{ method: 'otp', timestamp: now() - 16 * 60 }], 'code e-mail validé il y a 16 minutes'],
  [[{ method: 'otp', timestamp: 'maintenant' }], 'heure illisible'],
  [{ method: 'otp', timestamp: now() }, 'amr qui n\'est pas une liste'],
  [[{ method: 'recovery', timestamp: now() }], 'lien de mot de passe oublié']]) {
  const r = await del(jwt(A, amr));
  ok(r.status === 400 && /confirmation par e-mail requise/.test(r.json && r.json.message), `${m} : refusé (${r.status})`);
}
eq(count('auth.users', 'id', A), 1, 'le compte est toujours là');

console.log('2. Code e-mail validé : les photos d\'abord');
const fresh = jwt(A, [{ method: 'password', timestamp: now() - 86400 }, { method: 'otp', timestamp: now() - 60 }]);
{
  const r = await del(fresh);
  eq(r.status, 200, 'réponse 200');
  eq(r.json && r.json.st, 'photos', 'photos à effacer avant le compte');
  eq((r.json.names || []).sort(), [`${A}/a.jpg`, `${A}/b.webp`], 'seulement les photos du compte, dans user-photos');
  eq(count('auth.users', 'id', A), 1, 'compte gardé tant que des photos restent');
}
// L'appli efface les photos par l'API Storage (ici, directement).
sql(`delete from storage.objects where bucket_id = 'user-photos' and name like '${A}/%'`);

console.log('3. Suppression');
{
  const r = await del(jwt(A, [{ method: 'magiclink', timestamp: now() - 5 }]));
  eq(r.status, 200, 'réponse 200 (lien magique accepté aussi)');
  eq(r.json && r.json.st, 'ok', 'compte supprimé');
  eq(count('auth.users', 'id', A), 0, 'compte effacé');
  eq(count('public.profiles', 'id', A), 0, 'profil effacé');
  eq(count('public.user_data', 'user_id', A), 0, 'données synchronisées effacées');
  eq(count('zeste_party.parties', 'host_id', A), 0, 'party en cours effacée');
}

console.log('4. Les autres comptes ne sont pas touchés');
eq(count('auth.users', 'id', B), 1, 'autre compte intact');
eq(count('public.user_data', 'user_id', B), 2, 'ses données intactes');
eq(count('zeste_party.parties', 'host_id', B), 1, 'sa party intacte');
eq(+sql(`select count(*) from storage.objects where name like '${B}/%'`), 2, 'ses photos intactes');
{
  const r = await fetch(`${API}/rpc/delete_my_account`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt(B, [{ method: 'otp', timestamp: now() }]) }, body: JSON.stringify({ uid: A }) });
  ok(r.status === 404 || r.status === 400, `aucun paramètre accepté (${r.status})`);
}

console.log(`\n${pass} vérifications réussies, ${fail} en échec`);
process.exit(fail ? 1 : 0);
