// Tests de supabase/party.sql à travers l'API, comme l'appli : Postgres local + PostgREST (voir README.md de ce dossier).
// Lancement : tests/party/run.sh
import { createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:54330';
const SECRET = process.env.JWT_SECRET || 'zeste-test-secret-zeste-test-secret-0123456789';
const PSQL = (process.env.PSQL || 'psql -h /tmp/pg -p 54329 -U postgres -d zt').split(' ');

let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ÉCHEC :', m); } };
// Comparaison sans tenir compte de l'ordre des clés (jsonb range les clés à sa façon).
const canon = x => Array.isArray(x) ? '[' + x.map(canon).join(',') + ']' : x && typeof x === 'object' ? '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}' : JSON.stringify(x);
const eq = (a, b, m) => ok(canon(a) === canon(b), `${m} (attendu ${canon(b)}, obtenu ${canon(a)})`);
const sql = q => execFileSync(PSQL[0], [...PSQL.slice(1), '-Atq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = sub => { const h = b64({ alg: 'HS256', typ: 'JWT' }), p = b64({ sub, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }); return `${h}.${p}.${createHmac('sha256', SECRET).update(`${h}.${p}`).digest('base64url')}`; };

let ipSeq = 1;
const freshIp = () => `10.0.${Math.floor(ipSeq / 250)}.${ipSeq++ % 250 + 1}`;
async function call(fn, body, o = {}) {
  const headers = { 'Content-Type': 'application/json', 'cf-connecting-ip': o.ip || '192.0.2.1', ...(o.headers || {}) };
  if (o.as) headers.Authorization = 'Bearer ' + o.as;
  const res = await fetch(`${API}/rpc/${fn}`, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { status: res.status, json, bytes: text.length };
}
const host = (fn, body, who) => call(fn, body, { as: who });
const in6h = () => Math.floor(Date.now() / 1000) + 6 * 3600;

const A = sql(`insert into auth.users (email) values ('a@test') returning id`).split('\n')[0];
const B = sql(`insert into auth.users (email) values ('b@test') returning id`).split('\n')[0];
const JA = jwt(A), JB = jwt(B);
const parts = { meta: { v: 1, copy: true }, bar: ['gin', 'tonic', 'citron-vert'], notes: { mojito: 'Très frais' } };

console.log('1. Tables et fonctions internes inaccessibles');
for (const t of ['parties', 'guests', 'wishes', 'attempts', 'zeste_party.parties']) {
  for (const as of [null, JA]) {
    const res = await fetch(`${API}/${t}`, { headers: as ? { Authorization: 'Bearer ' + as } : {} });
    ok(res.status === 404 || res.status === 400, `GET /${t} refusé (${res.status})`);
  }
}
{
  const res = await fetch(`${API}/parties`, { headers: { 'Accept-Profile': 'zeste_party' } });
  ok(res.status === 406 || res.status === 400, `schéma zeste_party non publié (${res.status})`);
  for (const fn of ['party_gc', 'zeste_party.party_gc', 'gc']) { const r = await call(fn, {}); ok(r.status === 404, `rpc ${fn} introuvable (${r.status})`); }
}

console.log('2. Fonctions de l\'hôte refusées sans compte');
for (const [fn, body] of [['party_start', { p_name: 'X', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: {}, p_snap: null }],
  ['party_publish', { p_parts: {} }], ['party_set', { p: {} }], ['party_host_poll', {}], ['party_serve', { p_ids: [1], p_on: true }],
  ['party_pour', { p_recipe: 'mojito', p_name: 'Mojito', p_n: 1 }], ['party_remove_guest', { p_guest: 1 }], ['party_end', {}],
  ['party_recap', {}], ['party_forget', {}]]) {
  const r = await call(fn, body);
  ok(r.status === 401 || r.status === 404 || r.status === 403, `${fn} sans compte refusé (${r.status})`);
}

console.log('3. Lancement');
{
  const bad = await host('party_start', { p_name: '   ', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA);
  ok(bad.status === 400, 'nom vide refusé');
  const far = await host('party_start', { p_name: 'Noé', p_ends: in6h() + 8 * 86400, p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA);
  ok(far.status === 400, 'fin à plus de 7 jours refusée');
  const soon = await host('party_start', { p_name: 'Noé', p_ends: Math.floor(Date.now() / 1000) + 60, p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA);
  ok(soon.status === 400, 'fin dans 1 minute refusée');
  const big = await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: { x: 'a'.repeat(310000) }, p_snap: null }, JA);
  ok(big.status === 400, 'vitrine de plus de 300 Ko refusée');
  const keys = await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: { 'Bad-Key': 1 }, p_snap: null }, JA);
  ok(keys.status === 400, 'nom de partie invalide refusé');
}
const st = await host('party_start', { p_name: '  Noé‮  ', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: { bar: ['gin'] } }, JA);
eq(st.status, 200, 'lancement accepté');
const P = st.json;
ok(/^[2-9A-HJKMNP-Z]{6}$/.test(P.code), 'code de 6 caractères sans 0 O 1 I L : ' + P.code);
ok(/^[A-Za-z0-9_-]{22}$/.test(P.token), 'jeton de 22 caractères');
eq(P.name, 'Noé', 'nom nettoyé (espaces et caractère de sens d\'écriture)');
eq(sql(`select display_name from public.profiles where id = '${A}'`), 'Noé', 'nom gardé dans le profil');
eq((await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA)).json.st, 'running', 'une seule party à la fois');
eq((await host('party_host_poll', {}, JB)).json.st, 'none', 'un autre compte ne voit pas la party');

console.log('4. Code court et limite d\'essais');
{
  const ip = freshIp();
  eq((await call('party_peek', { p_code: P.code.toLowerCase().replace(/(...)/, '$1-') }, { ip })).json.st, 'ok', 'code en minuscules avec tiret accepté');
  const pk = (await call('party_peek', { p_token: P.token }, { ip })).json;
  eq([pk.st, pk.name, pk.parts], ['ok', 'Noé', ['bar', 'meta', 'notes']], 'aperçu par le lien : nom et parties partagées');
  ok(!('code' in pk) && !('token' in pk), 'l\'aperçu ne renvoie ni code ni jeton');
  const wrong = P.code === 'ZZZZZZ' ? 'YYYYYY' : 'ZZZZZZ';
  for (let i = 0; i < 10; i++) eq((await call('party_peek', { p_code: wrong }, { ip })).json.st, 'unknown', `code faux ${i + 1}`);
  eq((await call('party_peek', { p_code: wrong }, { ip })).json.st, 'limit', '11e essai bloqué');
  eq((await call('party_peek', { p_code: P.code }, { ip })).json.st, 'limit', 'même le bon code est bloqué pour cette IP');
  eq((await call('party_join', { p_token: null, p_code: P.code, p_name: 'Léa' }, { ip })).json.st, 'limit', 'rejoindre par code bloqué aussi');
  eq((await call('party_peek', { p_token: P.token }, { ip })).json.st, 'ok', 'le lien marche toujours');
  eq((await call('party_peek', { p_code: P.code }, { ip, headers: { 'x-forwarded-for': '1.2.3.4' } })).json.st, 'limit', 'x-forwarded-for falsifié sans effet');
  eq((await call('party_peek', { p_code: P.code }, { ip: freshIp() })).json.st, 'ok', 'une autre IP passe');
  eq((await call('party_peek', { p_code: 'AB' }, { ip: freshIp() })).json.st, 'unknown', 'code mal formé');
  eq((await call('party_peek', { p_token: 'x'.repeat(22) }, { ip: freshIp() })).json.st, 'unknown', 'jeton faux');
  eq((await call('party_peek', { p_token: "' or 1=1 --" }, { ip: freshIp() })).json.st, 'unknown', 'jeton piégé');
  // Essais simultanés : le verrou par IP empêche de dépasser la limite.
  const ip2 = freshIp();
  await Promise.all(Array.from({ length: 25 }, () => call('party_peek', { p_code: wrong }, { ip: ip2 })));
  const n = +sql(`select count(*) from zeste_party.attempts where ip = '${ip2}'`);
  ok(n === 10, `25 essais simultanés : 10 enregistrés (${n})`);
  // Plafond global : 600 codes faux par heure, toutes IP confondues.
  sql(`insert into zeste_party.attempts (ip) select 'g' || i from generate_series(1, 600) i`);
  eq((await call('party_peek', { p_code: P.code }, { ip: freshIp() })).json.st, 'limit', 'plafond global atteint');
  eq((await call('party_peek', { p_token: P.token }, { ip: freshIp() })).json.st, 'ok', 'plafond global : le lien marche');
  sql(`delete from zeste_party.attempts`);
  // Sans en-tête cf-connecting-ip : une seule case pour tous.
  const r = await fetch(`${API}/rpc/party_peek`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_code: wrong }) });
  eq((await r.json()).st, 'unknown', 'sans en-tête IP');
  eq(sql(`select ip from zeste_party.attempts limit 1`), 'inconnue', 'essai rangé dans la case « inconnue »');
  sql(`delete from zeste_party.attempts`);
}

console.log('5. Arrivée des invités');
const join = async (name, o = {}) => (await call('party_join', { p_token: o.code ? null : P.token, p_code: o.code ? P.code : null, p_name: name }, { ip: o.ip || freshIp() })).json;
const lea = await join('Léa');
eq([lea.st, lea.id, lea.name], ['ok', P.id, 'Léa'], 'Léa arrive par le lien');
ok(/^[A-Za-z0-9_-]{22}$/.test(lea.secret), 'secret d\'invité de 22 caractères');
eq((await join('LÉA')).st, 'name', 'prénom déjà pris (majuscules)');
eq((await join('noé')).st, 'name', 'prénom de l\'hôte refusé');
eq((await join('​ \u0007 ')).st, 'name', 'prénom invisible refusé');
const tom = await join('Tom', { code: true });
eq(tom.st, 'ok', 'Tom arrive par le code');
const xss = await join('<img src=x onerror=alert(1)>');
eq([xss.st, xss.name], ['ok', '<img src=x onerror=a'], 'prénom piégé gardé comme texte, coupé à 20 caractères');
eq(+sql(`select count(*) from zeste_party.guests where secret_hash = convert_to('${lea.secret}', 'UTF8')`), 0, 'secret jamais gardé en clair');
eq(+sql(`select count(*) from zeste_party.guests where secret_hash = sha256(convert_to('${lea.secret}', 'UTF8'))`), 1, 'empreinte SHA-256 du secret');

console.log('6. Interrogation des invités et vitrine');
const poll = (g, v, pv) => call('party_poll', { p_secret: g.secret, p_v: v ?? null, p_pv: pv ?? null }, { ip: freshIp() });
let r = (await poll(lea)).json;
eq([r.st, r.name, Object.keys(r.parts).sort()], ['ok', 'Noé', ['bar', 'meta', 'notes']], 'premier appel : tout');
ok(!JSON.stringify(r).includes(P.token) && !JSON.stringify(r).includes(P.code), 'aucun code ni jeton chez l\'invité');
ok(!JSON.stringify(r).includes('"id"'), 'aucun identifiant chez l\'invité');
const v0 = r.v, pv0 = r.pv;
let q = await poll(lea, v0, pv0);
eq(q.json, { st: 'ok', v: v0 }, 'sans changement : réponse minimale');
console.log(`   (réponse sans changement : ${q.bytes} octets)`);
await host('party_publish', { p_parts: { bar: ['gin', 'tonic'] } }, JA);
q = (await poll(lea, v0, pv0)).json;
eq([Object.keys(q.parts), q.parts.bar, 'list' in q], [['bar'], ['gin', 'tonic'], false], 'bouteille retirée : seule la partie bar repart');
const pv1 = q.pv;
await host('party_publish', { p_parts: { bar: ['gin', 'tonic'] } }, JA);
eq((await poll(lea, v0, pv1)).json, { st: 'ok', v: v0 }, 'vitrine republiée à l\'identique : rien ne repart');
await host('party_publish', { p_parts: { notes: null } }, JA);
q = (await poll(lea, v0, pv1)).json;
eq([Object.keys(q.pv).sort(), Object.keys(q.parts)], [['bar', 'meta'], []], 'partie retirée : absente des empreintes');
const pv2 = q.pv;
eq((await host('party_publish', { p_parts: { x: 'a'.repeat(310000) } }, JA)).status, 400, 'publication de plus de 300 Ko refusée');
eq((await host('party_publish', { p_parts: { bar: [] } }, JB)).json.st, 'none', 'un autre compte ne publie pas');

console.log('7. Envies');
const wish = (g, rec, on, name) => call('party_wish', { p_secret: g.secret, p_recipe: rec, p_name: name || rec, p_on: on }, { ip: freshIp() });
q = (await wish(lea, 'mojito', true, 'Mojito')).json;
eq([q.st, q.list.length, q.list[0].g, q.list[0].m], ['ok', 1, 'Léa', true], 'Léa a envie d\'un Mojito');
eq((await wish(lea, 'mojito', true, 'Mojito')).json.list.length, 1, 'même envie deux fois : une seule');
await wish(tom, 'mojito', true, 'Mojito');
q = (await poll(tom, v0, pv2)).json;
eq([q.list.length, q.list.map(x => x.m)], [2, [false, true]], 'Tom voit les deux envies, la sienne marquée');
for (const rec of ['a', 'b', 'c', 'd']) await wish(lea, rec, true);
eq((await wish(lea, 'e', true)).json.st, 'limit', '6e envie en attente refusée');
await wish(lea, 'd', false);
eq((await wish(lea, 'e', true)).json.st, 'ok', 'après retrait, de nouveau possible');
eq((await wish(lea, '../etc', true)).status, 400, 'identifiant de recette invalide refusé');
eq((await wish(lea, 'x'.repeat(81), true)).status, 400, 'identifiant trop long refusé');
eq((await wish({ secret: 'A'.repeat(22) }, 'mojito', true)).json.st, 'unknown', 'secret inconnu');
eq((await wish(lea, 'long', true, 'N'.repeat(100))).json.st, 'limit', 'toujours la limite de 5');

console.log('8. Hôte : envies, Servi, Pour qui ?');
let H = (await host('party_host_poll', {}, JA)).json;
eq(H.guests.map(g => g.n), ['Léa', 'Tom', '<img src=x onerror=a'], 'liste des invités');
const moj = H.list.filter(w => w.r === 'mojito');
eq(moj.length, 2, 'Mojito × 2');
const hv = H.v;
eq((await host('party_host_poll', { p_v: hv }, JA)).json, { st: 'ok', v: hv }, 'hôte sans changement : réponse minimale');
eq((await host('party_serve', { p_ids: moj.map(w => w.id), p_on: true }, JB)).json.st, 'none', 'un autre compte ne coche rien');
eq(+sql(`select count(*) from zeste_party.wishes where served_at is not null`), 0, '… et rien n\'est coché');
H = (await host('party_serve', { p_ids: moj.map(w => w.id), p_on: true }, JA)).json;
eq(H.list.filter(w => w.r === 'mojito' && w.s).length, 2, 'groupe coché « Servi »');
q = (await poll(lea, v0, pv2)).json;
eq([q.list.filter(x => x.r === 'mojito').every(x => x.s), q.served], [true, [{ r: 'mojito', n: 'Mojito', k: 2 }]], 'les invités voient « Servi »');
eq((await wish(lea, 'mojito', true, 'Mojito')).json.st, 'ok', 'Mojito servi : Léa peut en redemander un');
const leaMoj = (await host('party_host_poll', {}, JA)).json.list.filter(w => w.r === 'mojito' && w.g === H.guests[0].id);
eq(leaMoj.length, 2, 'Léa redemande un Mojito après le premier');
H = (await host('party_serve', { p_ids: leaMoj.filter(w => w.s).map(w => w.id), p_on: false }, JA)).json;
eq(H.list.filter(w => w.r === 'mojito' && w.g === H.guests[0].id).length, 1, 'décocher quand l\'envie est redemandée : une seule envie reste');
H = (await host('party_pour', { p_recipe: 'negroni', p_name: 'Negroni', p_n: 3, p_guests: [H.guests[1].id, 999999] }, JA)).json;
eq(H.list.filter(w => w.r === 'negroni').map(w => [w.g, w.k]), [[H.guests[1].id, 1], [null, 2]], '3 Negroni : 1 pour Tom, 2 sans invité (invité inconnu ignoré)');
H = (await host('party_pour', { p_recipe: 'mojito', p_name: 'Mojito', p_n: 1, p_guests: [H.guests[0].id] }, JA)).json;
eq(H.list.filter(w => w.r === 'mojito' && w.g === H.guests[0].id && !w.s).length, 0, '« Servi » pour Léa coche son envie en attente');
eq((await host('party_pour', { p_recipe: 'mojito', p_name: 'Mojito', p_n: 31, p_guests: [] }, JA)).status, 400, 'plus de 30 verres refusé');
const pours = H.list.filter(w => w.r === 'negroni' && w.g === null).map(w => w.id);
H = (await host('party_serve', { p_ids: pours, p_on: false }, JA)).json;
eq(H.list.filter(w => w.r === 'negroni').length, 1, 'décocher un verre sans envie l\'efface');

console.log('9. Retirer, nouveau code, arrivées fermées, départ');
H = (await host('party_remove_guest', { p_guest: H.guests[2].id }, JA)).json;
eq(H.guests[2].gone, 'removed', 'invité retiré');
eq((await poll(xss)).json, { st: 'removed' }, 'l\'invité retiré ne voit plus rien');
eq((await wish(xss, 'mojito', true)).json.st, 'removed', '… et ne pose plus d\'envie');
sql(`insert into zeste_party.wishes (party_id, guest_id, recipe, name, served_at) values ('${P.id}', ${H.guests[2].id}, 'gimlet', 'Gimlet', now())`);
q = (await poll(lea)).json;
eq(q.list.filter(x => x.r === 'gimlet').map(x => x.g), [null], 'prénom d\'un invité retiré masqué chez les autres');
const old = { code: P.code, token: P.token };
H = (await host('party_set', { p: { new_code: true } }, JA)).json;
ok(H.code !== old.code && H.token !== old.token, 'nouveau code et nouveau lien');
eq((await call('party_peek', { p_token: old.token }, { ip: freshIp() })).json.st, 'unknown', 'ancien lien refusé');
eq((await call('party_peek', { p_code: old.code }, { ip: freshIp() })).json.st, 'unknown', 'ancien code refusé');
eq((await poll(lea)).json.st, 'ok', 'les invités déjà là restent');
P.token = H.token; P.code = H.code;
await host('party_set', { p: { open: false } }, JA);
eq((await join('Sam')).st, 'full', 'arrivées fermées');
eq((await call('party_peek', { p_token: P.token }, { ip: freshIp() })).json.st, 'full', 'aperçu : arrivées fermées');
await host('party_set', { p: { open: true, wishes: false } }, JA);
eq((await wish(tom, 'daiquiri', true)).json.st, 'off', 'envies désactivées');
await host('party_set', { p: { wishes: true } }, JA);
eq((await call('party_leave', { p_secret: tom.secret }, { ip: freshIp() })).json.st, 'left', 'Tom quitte la party');
eq((await poll(tom)).json.st, 'left', 'Tom ne voit plus la party');
const tom2 = await join('Tom');
eq(tom2.st, 'ok', 'Tom peut revenir (nouveau secret)');
eq((await host('party_set', { p: { ends: in6h() + 8 * 86400 } }, JA)).status, 400, 'prolonger au-delà de 7 jours refusé');
eq((await host('party_set', { p: { ends: in6h() + 3600 } }, JA)).json.ends, in6h() + 3600, 'prolonger d\'une heure');

console.log('10. Limites du nombre d\'invités');
{
  const here = +sql(`select count(*) from zeste_party.guests where party_id = '${P.id}' and gone is null`);
  const res = await Promise.all(Array.from({ length: 35 - here }, (_, i) => join('Invité ' + i)));
  eq(res.filter(x => x.st === 'ok').length, 30 - here, `30 invités au plus, même en arrivées simultanées`);
  eq(+sql(`select count(*) from zeste_party.guests where party_id = '${P.id}' and gone is null`), 30, '30 invités présents');
  sql(`update zeste_party.guests set gone = 'left' where party_id = '${P.id}' and name like 'Invité %'`);
  const total = +sql(`select count(*) from zeste_party.guests where party_id = '${P.id}'`);
  const res2 = [];
  for (let i = 0; i < 105 - total; i++) { const j = await join('Autre ' + i); if (j.st === 'ok') await call('party_leave', { p_secret: j.secret }); res2.push(j); }
  eq(+sql(`select count(*) from zeste_party.guests where party_id = '${P.id}'`), 100, 'allers-retours bornés à 100 arrivées');
  ok(res2.some(x => x.st === 'full'), 'au-delà : arrivées refusées');
}

console.log('11. Fin de la party');
H = (await host('party_host_poll', {}, JA)).json;
eq((await host('party_end', {}, JA)).json.st, 'ended', 'terminer');
q = (await poll(lea)).json;
eq([q.st, q.served.map(x => [x.r, x.k])], ['ended', [['mojito', 2], ['negroni', 1], ['gimlet', 1]]], 'invité : « La party est terminée », verres servis sans prénoms');
ok(!JSON.stringify(q).includes('Léa') && !JSON.stringify(q).includes('Tom'), 'aucun prénom dans la fin vue par l\'invité');
eq((await join('Zoé')).st, 'unknown', 'plus personne ne rejoint');
eq((await call('party_peek', { p_code: P.code }, { ip: freshIp() })).json.st, 'unknown', 'code libéré');
eq((await host('party_host_poll', {}, JA)).json.st, 'ended', 'hôte : party finie');
eq((await host('party_publish', { p_parts: { bar: [] } }, JA)).json.st, 'none', 'plus de publication');
eq((await wish(lea, 'mojito', true)).json.st, 'ended', 'plus d\'envie');
eq(sql(`select parts::text || part_v::text || coalesce(code, '-') || coalesce(token, '-') from zeste_party.parties where id = '${P.id}'`), '{}{}--', 'vitrine, code et lien effacés');
const rc = (await host('party_recap', {}, JA)).json;
eq([rc.st, rc.live, rc.snap, rc.guests.length > 2, rc.list.some(w => w.s === null)], ['ok', false, { bar: ['gin'] }, true, true], 'journal pour la fiche, envies restées en attente comprises');
eq((await host('party_recap', {}, JB)).json.st, 'none', 'le journal reste à l\'hôte');
const p2 = await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA);
eq(p2.json.st, 'ok', 'nouvelle party possible après la fin (l\'ancienne est remplacée)');
eq(+sql(`select count(*) from zeste_party.parties where host_id = '${A}'`), 1, 'une seule ligne par hôte');
eq(+sql(`select count(*) from zeste_party.guests where party_id = '${P.id}'`), 0, 'invités de l\'ancienne party effacés');

console.log('12. Heure de fin et nettoyage');
{
  const P2 = p2.json;
  const g = await join2(P2, 'Inès');
  sql(`update zeste_party.parties set ends_at = now() - interval '1 minute' where id = '${P2.id}'`);
  eq((await call('party_peek', { p_token: P2.token }, { ip: freshIp() })).json.st, 'unknown', 'heure de fin passée : lien refusé, même avant le nettoyage');
  eq((await call('party_poll', { p_secret: g.secret }, { ip: freshIp() })).json.st, 'ended', 'invité : party finie');
  eq((await host('party_host_poll', {}, JA)).json.st, 'ended', 'hôte : party finie');
  eq(sql(`select coalesce(code, '-') from zeste_party.parties where id = '${P2.id}'`), '-', 'arrêt fait au premier appel');
  sql(`update zeste_party.parties set purge_at = now() - interval '1 second' where id = '${P2.id}'`);
  sql(`insert into zeste_party.attempts (ip, at) values ('old', now() - interval '2 hours'), ('new', now())`);
  sql(`select zeste_party.gc()`);
  eq(+sql(`select count(*) from zeste_party.parties where id = '${P2.id}'`), 0, '48 h après : party effacée');
  eq(+sql(`select count(*) from zeste_party.wishes where party_id = '${P2.id}'`) + +sql(`select count(*) from zeste_party.guests where party_id = '${P2.id}'`), 0, '… avec invités et envies');
  eq(sql(`select string_agg(ip, ',' order by ip) from zeste_party.attempts where ip in ('old', 'new')`), 'new', 'essais de plus d\'une heure effacés');
  eq((await call('party_poll', { p_secret: g.secret }, { ip: freshIp() })).json.st, 'unknown', 'invité : party inconnue');
  const p3 = (await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA)).json;
  sql(`update zeste_party.parties set ends_at = now() - interval '1 minute' where id = '${p3.id}'`);
  sql(`select zeste_party.gc()`);
  eq(sql(`select (ended_at = ends_at)::text || ' ' || (purge_at = ends_at + interval '48 hours')::text from zeste_party.parties where id = '${p3.id}'`), 'true true', 'nettoyage : fin à l\'heure prévue, effacement 48 h après');
  eq((await host('party_forget', {}, JA)).json.st, 'none', 'l\'hôte efface le journal');
  eq(+sql(`select count(*) from zeste_party.parties where host_id = '${A}'`), 0, '… tout de suite');
}

console.log('13. Compte supprimé');
{
  const p4 = (await host('party_start', { p_name: 'Bob', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JB)).json;
  await join2(p4, 'Kim');
  sql(`delete from auth.users where id = '${B}'`);
  eq(+sql(`select count(*) from zeste_party.parties`) + +sql(`select count(*) from zeste_party.guests`), 0, 'party et invités effacés avec le compte');
}

console.log('13 bis. Nom de la party');
{
  const p6 = (await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null, p_title: "  Soirée   d'Halloween\u202e  " }, JA)).json;
  eq(p6.title, "Soirée d'Halloween", 'nom nettoyé (espaces, caractère de sens d\'écriture)');
  eq(p6.name, 'Noé', 'prénom de l\'hôte gardé à part');
  eq((await call('party_peek', { p_token: p6.token }, { ip: freshIp() })).json.title, "Soirée d'Halloween", 'nom vu avant de rejoindre');
  const g = await join2(p6, 'Léa');
  const poll = async () => (await call('party_poll', { p_secret: g.secret }, { ip: freshIp() })).json;
  eq((await poll()).title, "Soirée d'Halloween", 'nom vu par l\'invité');
  eq((await host('party_set', { p: { title: 'x'.repeat(60) } }, JA)).json.title, 'x'.repeat(40), 'nom coupé à 40 caractères');
  eq((await host('party_set', { p: { title: null } }, JA)).json.title, null, 'nom retiré');
  eq((await poll()).title, null, 'invité : nom retiré');
  eq((await host('party_set', { p: { wishes: false } }, JA)).json.title, null, 'autre réglage : nom inchangé');
  eq((await host('party_recap', {}, JA)).json.title, null, 'journal : nom');
  const old = await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA);
  eq(old.json.st, 'running', 'appel sans p_title (appli plus ancienne) accepté');
  await host('party_end', {}, JA); await host('party_forget', {}, JA);
}

console.log('14. Tailles des réponses');
{
  const p5 = (await host('party_start', { p_name: 'Noé', p_ends: in6h(), p_event: null, p_wishes: true, p_fmt: 1, p_parts: parts, p_snap: null }, JA)).json;
  const g = await join2(p5, 'Léa');
  const full = await call('party_poll', { p_secret: g.secret }, { ip: freshIp() });
  const idle = await call('party_poll', { p_secret: g.secret, p_v: full.json.v, p_pv: full.json.pv }, { ip: freshIp() });
  const hIdle = await host('party_host_poll', { p_v: p5.v + 1 }, JA);
  console.log(`   invité sans changement : ${idle.bytes} o, hôte sans changement : ${hIdle.bytes} o`);
  ok(idle.bytes < 40 && hIdle.bytes < 40, 'réponses sans changement de moins de 40 octets');
  await host('party_end', {}, JA); await host('party_forget', {}, JA);
}

async function join2(p, name) { return (await call('party_join', { p_token: p.token, p_code: null, p_name: name }, { ip: freshIp() })).json; }

console.log(`\n${pass} vérifications réussies, ${fail} en échec`);
process.exit(fail ? 1 : 0);
