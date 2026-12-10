// Tests de supabase/communaute.sql à travers l'API, comme l'appli : Postgres local + PostgREST (lancés par tests/party/run.sh).
// Nom affiché, publication avec modération avant, modification, retrait sur demande, signalements et masquage, rôle modérateur,
// suppression du compte (« ancien membre »), droits de chacun (sans compte, compte, auteur, modérateur, admin).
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
async function api(path, { as, method = 'GET', body, prefer } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (as) headers.Authorization = 'Bearer ' + as;
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${API}/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text(); let json = null; try { json = JSON.parse(text); } catch (e) { }
  return { status: res.status, json, text };
}
const rpc = (f, body, as) => api('rpc/' + f, { method: 'POST', body, as });
const err = r => (r.json && (r.json.message || r.json.hint)) || r.text;
const user = email => sql(`insert into auth.users (email) values ('${email}') returning id`).split('\n')[0];
sql(`delete from auth.users where email like '%@commu'`);
const A = user('auteur@commu'), B = user('autre@commu'), M = user('modo@commu'), ADM = user('admin@commu'), R1 = user('r1@commu'), R2 = user('r2@commu'), R3 = user('r3@commu');
sql(`insert into public.moderators (user_id) values ('${M}')`); sql(`insert into public.admins (user_id) values ('${ADM}') on conflict do nothing`);
const ta = jwt(A), tb = jwt(B), tm = jwt(M), tadm = jwt(ADM), tr = [jwt(R1), jwt(R2), jwt(R3)];
const PH = id => `https://x.supabase.co/storage/v1/object/public/user-photos/${id}/photo-1.jpg`;
const recipe = (name, extra = {}) => ({ name, ings: [{ id: 'gin', qty: 4, unit: 'cl' }, { id: 'citron', qty: 2, unit: 'cl' }], steps: ['Secouer.'], method: 'Shaker', glass: 'Coupe', ...extra });

console.log('1. Rôles');
eq((await rpc('is_moderator', {}, tm)).json, true, 'modérateur reconnu');
eq((await rpc('is_moderator', {}, tadm)).json, true, 'l\'admin est aussi modérateur');
eq((await rpc('is_moderator', {}, ta)).json, false, 'compte ordinaire : non');
const anonMod = await rpc('is_moderator', {});
ok(anonMod.status === 401 || anonMod.status === 403, `is_moderator() refusée sans compte (${anonMod.status})`);
ok((await api('moderators?select=user_id', { as: tm })).status >= 400, 'table des modérateurs illisible par l\'API');

console.log('2. Nom affiché');
const setName = (t, id, n) => api(`profiles?id=eq.${id}`, { as: t, method: 'PATCH', body: { public_name: n }, prefer: 'return=minimal' });
for (const bad of ['A', 'x'.repeat(31), ' Léa', 'Léa  B', 'Zeste', 'L\'équipe Zeste', 'Admin', 'administrateur', 'Modératrice', 'Modération Zeste', 'Support', 'Compte officiel', '<b>Léa</b>'])
  ok((await setName(ta, A, bad)).status >= 400, `nom refusé : « ${bad} »`);
for (const good of ['Lé', 'Léa B.', 'Zestelle', 'Death & Co', 'x'.repeat(30)]) ok((await setName(ta, A, good)).status === 204, `nom accepté : « ${good} »`);
eq((await setName(ta, A, 'Léa B.')).status, 204, 'nom choisi');
eq((await setName(tb, B, 'Léa B.')).status, 204, 'les noms peuvent se répéter d\'un compte à l\'autre');
ok((await api(`profiles?id=eq.${A}`, { as: ta, method: 'PATCH', body: { verified: true }, prefer: 'return=minimal' })).status >= 400, 'le badge « vérifié » ne se coche pas soi-même');
eq(sql(`select verified from public.profiles where id = '${A}'`), 'f', '… et reste décoché');
eq((await api(`profiles?id=eq.${A}`, { as: ta, method: 'PATCH', body: { privacy: { bar: false }, display_name: 'Léa', updated_at: new Date().toISOString() }, prefer: 'return=minimal' })).status, 204, 'vitrine de party et prénom toujours modifiables');
eq(sql(`select public_name from public.profiles where id = '${A}'`), 'Léa B.', 'le prénom de party ne change pas le nom affiché');

console.log('3. Publier : demande, conditions');
ok(/nom affiché requis/.test(err(await rpc('community_submit', { p_data: recipe('Sans nom'), p_consent: true }, jwt(R1)))), 'sans nom affiché : refusé');
ok(/certification requise/.test(err(await rpc('community_submit', { p_data: recipe('Gin fizz de Léa'), p_consent: false }, ta))), 'sans la certification : refusé');
ok(/recette invalide/.test(err(await rpc('community_submit', { p_data: { name: 'X', ings: [] }, p_consent: true }, ta))), 'recette incomplète : refusée');
ok(/recette invalide/.test(err(await rpc('community_submit', { p_data: recipe('Trop lourde', { note: 'x'.repeat(310 * 1024) }), p_consent: true }, ta))), 'plus de 300 Ko : refusée');
ok(/recette invalide/.test(err(await rpc('community_submit', { p_data: recipe('Photo d\'un autre', { photo: PH(B) }), p_consent: true }, ta))), 'photo du dossier d\'un autre compte : refusée');
ok(/recette invalide/.test(err(await rpc('community_submit', { p_data: recipe('Photo externe', { photo: 'https://exemple.com/a.jpg' }), p_consent: true }, ta))), 'photo hors de Zeste : refusée');
const anonSub = await rpc('community_submit', { p_data: recipe('Anonyme'), p_consent: true });
ok(anonSub.status === 401 || anonSub.status === 403, `publier sans compte : refusé (${anonSub.status})`);
const s1 = await rpc('community_submit', { p_data: recipe('Gin fizz de Léa', { photo: PH(A) }), p_consent: true }, ta);
ok(s1.status === 200 && /^cm-[a-z0-9]{10}$/.test(s1.json.recipe) && s1.json.kind === 'publish', `demande enregistrée (${s1.text})`);
const RID = s1.json.recipe, REQ = s1.json.id;
ok(sql(`select consent_at is not null from public.community_requests where id = ${REQ}`) === 't', 'certification et licence datées');
eq((await api(`community_recipes?id=eq.${RID}`)).json, [], 'en attente : invisible pour tous');
eq((await api(`community_requests?select=id`, { as: tb })).json, [], 'un autre compte ne voit pas la demande');
eq((await api(`community_requests?select=id,state`, { as: ta })).json, [{ id: REQ, state: 'pending' }], 'l\'auteur voit sa demande et son état');
eq((await api(`community_requests?select=id`, { as: tm })).json.length >= 1, true, 'la modération voit la file');
for (const [m, b] of [['POST', { author: A, recipe_id: 'cm-aaaaaaaaaa', kind: 'publish' }], ['PATCH', { state: 'accepted' }], ['DELETE', undefined]])
  ok((await api(`community_requests${m === 'POST' ? '' : `?id=eq.${REQ}`}`, { as: ta, method: m, body: b, prefer: 'return=minimal' })).status >= 400, `demandes : ${m} direct refusé`);
for (const [m, b] of [['POST', { id: 'cm-aaaaaaaaaa', author: A, data: recipe('Direct') }], ['PATCH', { hidden: false }]])
  ok((await api(`community_recipes${m === 'POST' ? '' : `?id=eq.${RID}`}`, { as: tm, method: m, body: b, prefer: 'return=minimal' })).status >= 400, `recettes publiées : ${m} direct refusé, même pour la modération`);
// Correction avant validation : la même demande est mise à jour.
const s1b = await rpc('community_submit', { p_data: recipe('Gin fizz de Léa', { photo: PH(A), note: 'v2' }), p_consent: true, p_recipe: RID }, ta);
ok(s1b.json && s1b.json.id === REQ && s1b.json.kind === 'publish', 'renvoyer la même recette remplace la demande en attente');
// Limite : 5 demandes en attente.
for (let i = 2; i <= 5; i++) await rpc('community_submit', { p_data: recipe('Essai ' + i), p_consent: true }, ta);
ok(/trop de demandes en attente/.test(err(await rpc('community_submit', { p_data: recipe('Essai 6'), p_consent: true }, ta))), '6e demande en attente : refusée');
const extra = (await api(`community_requests?select=id&state=eq.pending&recipe_id=neq.${RID}&order=id`, { as: ta })).json.map(r => r.id);
eq((await rpc('community_cancel', { p_id: extra[0] }, tb)).json, false, 'un autre compte n\'annule pas la demande');
eq((await rpc('community_cancel', { p_id: extra[0] }, ta)).json, true, 'l\'auteur annule sa demande');
for (const id of extra.slice(1)) await rpc('community_cancel', { p_id: id }, ta);

console.log('4. Décision de la modération');
eq((await api(`community_requests?id=eq.${REQ}&select=author_name`, { as: tm })).json, [{ author_name: sql(`select public_name from public.profiles where id = '${A}'`) }], 'la modération voit le nom affiché de l\'auteur dans la demande');
ok(/réservé à la modération/.test(err(await rpc('community_decide', { p_id: REQ, p_decision: 'accept' }, tb))), 'un compte ordinaire ne valide pas');
ok(/réservé à la modération/.test(err(await rpc('community_decide', { p_id: REQ, p_decision: 'accept' }, ta))), 'l\'auteur ne valide pas sa propre recette');
ok(/motif requis/.test(err(await rpc('community_decide', { p_id: REQ, p_decision: 'refuse' }, tm))), 'refus sans motif : refusé');
ok(/photo à copier/.test(err(await rpc('community_decide', { p_id: REQ, p_decision: 'accept' }, tm))), 'photo encore dans le dossier du compte : à copier d\'abord');
ok(/adresse de photo refusée/.test(err(await rpc('community_decide', { p_id: REQ, p_decision: 'accept', p_photo: 'https://x.supabase.co/storage/v1/object/public/photos/communaute/cm-zzzzzzzzzz.jpg' }, tm))), 'photo copiée sous un autre nom : refusée');
const PUB = `https://x.supabase.co/storage/v1/object/public/photos/communaute/${RID}.jpg`;
const d1 = await rpc('community_decide', { p_id: REQ, p_decision: 'changes', p_code: 'correction', p_answer: 'Préciser le verre.' }, tm);
eq(d1.json && d1.json.state, 'changes', 'correction demandée');
eq((await api(`community_requests?select=state,code,answer&id=eq.${REQ}`, { as: ta })).json, [{ state: 'changes', code: 'correction', answer: 'Préciser le verre.' }], 'l\'auteur voit la demande de correction');
const s2 = await rpc('community_submit', { p_data: recipe('Gin fizz de Léa', { photo: PH(A), glass: 'Highball' }), p_consent: true, p_recipe: RID }, ta);
ok(s2.json && s2.json.id !== REQ && s2.json.kind === 'publish', 'recette corrigée : nouvelle demande');
const d2 = await rpc('community_decide', { p_id: s2.json.id, p_decision: 'accept', p_photo: PUB }, tm);
eq(d2.json && d2.json.state, 'accepted', 'validée');
const pub = (await api(`community_recipes?id=eq.${RID}&select=id,author,author_name,data,hidden`)).json;
ok(pub.length === 1 && pub[0].author_name === 'Léa B.' && pub[0].data.photo === PUB && pub[0].data.glass === 'Highball' && pub[0].author === A, 'publiée : lisible sans compte, nom affiché, photo publique');
ok(!JSON.stringify(pub).includes('@commu'), 'aucune adresse e-mail publiée');
ok(/demande introuvable/.test(err(await rpc('community_decide', { p_id: s2.json.id, p_decision: 'refuse', p_code: 'autre' }, tm))), 'une demande traitée ne se redécide pas');

console.log('5. Modifier une recette publiée');
const u1 = await rpc('community_submit', { p_data: recipe('Gin fizz de Léa', { photo: PUB, glass: 'Coupe', note: 'Plus sec' }), p_consent: true, p_recipe: RID }, ta);
eq(u1.json && u1.json.kind, 'update', 'modification envoyée');
eq((await api(`community_recipes?id=eq.${RID}&select=data->>glass`)).json, [{ glass: 'Highball' }], 'la version validée reste en ligne en attendant');
ok(/recette introuvable/.test(err(await rpc('community_submit', { p_data: recipe('Vol'), p_consent: true, p_recipe: RID }, tb))), 'un autre compte ne modifie pas la recette');
await rpc('community_decide', { p_id: u1.json.id, p_decision: 'accept' }, tadm);
eq((await api(`community_recipes?id=eq.${RID}&select=data->>glass,data->>photo`)).json, [{ glass: 'Coupe', photo: PUB }], 'modification validée par l\'admin, photo déjà publique gardée');

console.log('6. Nom affiché qui change, remis à zéro');
const at0 = (await api(`community_recipes?id=eq.${RID}&select=updated_at`)).json[0].updated_at;
await setName(ta, A, 'Léa Bouchard');
ok((await api(`community_recipes?id=eq.${RID}&select=updated_at`)).json[0].updated_at > at0, 'nom changé : la date de la recette change aussi (les appareils relisent le catalogue)');
eq((await api(`community_recipes?id=eq.${RID}&select=author_name`)).json, [{ author_name: 'Léa Bouchard' }], 'le nom suit le profil');
ok(/réservé à la modération/.test(err(await rpc('community_reset_name', { p_user: A }, tb))), 'remise à zéro : réservée à la modération');
eq((await rpc('community_reset_name', { p_user: A }, tm)).json, true, 'la modération remet un nom à zéro');
eq((await api(`community_recipes?id=eq.${RID}&select=author_name`)).json, [{ author_name: null }], '… le nom disparaît de la recette');
ok(/nom affiché requis/.test(err(await rpc('community_submit', { p_data: recipe('Autre'), p_consent: true }, ta))), '… et il faut en choisir un autre pour publier');
await setName(ta, A, 'Léa B.');

console.log('7. Signalements');
ok(/non connecté|permission|JWT/i.test(err(await rpc('community_report', { p_recipe: RID, p_reason: 'photo' }))) || (await rpc('community_report', { p_recipe: RID, p_reason: 'photo' })).status >= 400, 'signaler sans compte : refusé');
ok((await rpc('community_report', { p_recipe: RID, p_reason: 'inconnu' }, tr[0])).status >= 400, 'motif inconnu : refusé');
eq((await rpc('community_report', { p_recipe: RID, p_reason: 'photo', p_note: 'Photo trouvée ailleurs' }, tr[0])).json, { hidden: false }, '1er signalement');
ok(/déjà signalée/.test(err(await rpc('community_report', { p_recipe: RID, p_reason: 'texte' }, tr[0]))), 'le même compte ne signale pas deux fois');
eq((await api('community_reports?select=id', { as: tr[0] })).json, [], 'les signalements ne sont lus que par la modération');
eq((await rpc('community_report', { p_recipe: RID, p_reason: 'usurpation' }, tr[1])).json, { hidden: false }, '2e signalement');
eq((await rpc('community_report', { p_recipe: RID, p_reason: 'dangereuse' }, tr[2])).json, { hidden: true }, '3e compte différent : masquée');
eq((await api(`community_recipes?id=eq.${RID}`)).json, [], 'masquée : invisible sans compte');
eq((await api(`community_recipes?id=eq.${RID}&select=id`, { as: tb })).json, [], '… et pour les autres comptes');
eq((await api(`community_recipes?id=eq.${RID}&select=hidden`, { as: ta })).json, [{ hidden: true }], 'l\'auteur voit sa recette masquée');
eq((await api(`community_reports?select=reason&recipe_id=eq.${RID}&order=id`, { as: tm })).json.map(r => r.reason), ['photo', 'usurpation', 'dangereuse'], 'la modération lit les signalements');
ok(/réservé à la modération/.test(err(await rpc('community_moderate', { p_recipe: RID, p_action: 'show' }, ta))), 'l\'auteur ne remet pas sa recette');
eq((await rpc('community_moderate', { p_recipe: RID, p_action: 'show' }, tm)).json, true, 'la modération remet la recette et classe les signalements');
eq((await api(`community_recipes?id=eq.${RID}&select=hidden`)).json, [{ hidden: false }], 'de nouveau visible');
eq(sql(`select count(*) from public.community_reports where recipe_id = '${RID}' and state = 'open'`), '0', 'signalements classés');
ok(/déjà signalée/.test(err(await rpc('community_report', { p_recipe: RID, p_reason: 'photo' }, tr[0]))), 'un signalement classé ne se refait pas');
sql(`update public.community_reports set created_at = now() - interval '2 hours' where reporter = '${R1}'`);
for (let i = 0; i < 17; i++) sql(`insert into public.community_reports (recipe_id, reporter, reason, state) select '${RID}', '${R1}', 'autre', 'closed' where false`);
// Limite quotidienne : 20 signalements par compte (simulés sur d'autres recettes).
const many = []; for (let i = 0; i < 21; i++) { const id = 'cm-' + String(i).padStart(10, 'q'); many.push(id); }
sql(`insert into public.community_recipes (id, author, author_name, data) select x, '${B}', 'Léa B.', '{"name":"Lot","ings":[{"id":"gin"}]}' from unnest(array['${many.join("','")}']) x`);
let last; for (const id of many.slice(0, 20)) last = await rpc('community_report', { p_recipe: id, p_reason: 'autre' }, jwt(B));
ok(/trop de signalements/.test(err(await rpc('community_report', { p_recipe: many[20], p_reason: 'autre' }, jwt(B)))), `21e signalement du jour : refusé`);
sql(`delete from public.community_recipes where id = any(array['${many.join("','")}'])`);

console.log('8. Retrait sur demande motivée');
ok(/motif requis/.test(err(await rpc('community_remove_request', { p_recipe: RID, p_note: 'Non.' }, ta))), 'motif trop court : refusé');
ok(/recette introuvable/.test(err(await rpc('community_remove_request', { p_recipe: RID, p_note: 'Je veux la retirer, merci.' }, tb))), 'un autre compte ne demande pas le retrait');
const rm = await rpc('community_remove_request', { p_recipe: RID, p_note: 'Ma photo contient mon visage, je préfère la retirer.' }, ta);
ok(rm.status === 200 && rm.json > 0, 'demande de retrait enregistrée');
ok(/déjà en cours/.test(err(await rpc('community_remove_request', { p_recipe: RID, p_note: 'Je veux la retirer, merci.' }, ta))), 'une seule demande de retrait à la fois');
eq((await api(`community_recipes?id=eq.${RID}&select=id`)).json.length, 1, 'la recette reste en ligne en attendant');
await rpc('community_decide', { p_id: rm.json, p_decision: 'refuse', p_code: 'autre', p_answer: 'La photo peut être changée sans retirer la recette.' }, tm);
eq((await api(`community_recipes?id=eq.${RID}&select=id`)).json.length, 1, 'retrait refusé : la recette reste');
const rm2 = await rpc('community_remove_request', { p_recipe: RID, p_note: 'Données personnelles dans le texte.' }, ta);
await rpc('community_decide', { p_id: rm2.json, p_decision: 'accept' }, tm);
eq((await api(`community_recipes?id=eq.${RID}`)).json, [], 'retrait accepté : la recette quitte le catalogue');

console.log('9. Suppression du compte : la recette reste, sans nom');
const s3 = await rpc('community_submit', { p_data: recipe('Negroni de Léa'), p_consent: true }, ta);
await rpc('community_decide', { p_id: s3.json.id, p_decision: 'accept' }, tm);
const s4 = await rpc('community_submit', { p_data: recipe('En attente'), p_consent: true }, ta);
const cr = (await api(`creators?id=eq.${A}&select=id,name`)).json;
eq(cr && cr.length === 1 && cr[0].name, sql(`select public_name from public.profiles where id = '${A}'`), 'vue creators : le créateur et son nom, lisibles sans compte');
sql(`delete from auth.users where id = '${A}'`);
eq((await api(`creators?id=eq.${A}`)).json, [], 'vue creators : un compte supprimé n\'y est plus');
const kept = (await api(`community_recipes?id=eq.${s3.json.recipe}&select=author,author_name,data->>name`)).json;
eq(kept, [{ author: null, author_name: null, name: 'Negroni de Léa' }], 'recette publiée gardée, sans auteur ni nom (« Création d\'un ancien membre »)');
eq(sql(`select count(*) from public.community_requests where id = ${s4.json.id}`), '0', 'ses demandes partent avec le compte');
eq(sql(`select count(*) from public.community_reports where reporter is null and recipe_id = '${RID}'`), '0', 'signalements de la recette retirée effacés avec elle');

console.log('10. Ménage et droits');
sql(`insert into public.community_requests (author, recipe_id, kind, state, decided_at) values ('${B}', 'cm-oldoldoldo', 'publish', 'refused', now() - interval '13 months')`);
sql(`insert into public.community_reports (recipe_id, reporter, reason, created_at) values ('${s3.json.recipe}', '${R3}', 'autre', now() - interval '13 months')`);
sql(`select public.community_gc()`);
eq(sql(`select count(*) from public.community_requests where recipe_id = 'cm-oldoldoldo'`) + sql(`select count(*) from public.community_reports where created_at < now() - interval '1 year'`), '00', 'ménage : demandes traitées et signalements de plus d\'un an effacés');
const gc = await rpc('community_gc', {}, tm);
ok(gc.status >= 400, `community_gc() non appelable par l'API (${gc.status})`);
for (const f of ['community_data_ok', 'community_name_sync', 'community_orphan']) ok((await rpc(f, {}, tm)).status >= 400, `${f}() non appelable par l'API`);
const grants = sql(`select table_name || ':' || grantee || ':' || string_agg(privilege_type, ',' order by privilege_type) from information_schema.role_table_grants where table_schema = 'public' and table_name like 'community%' and grantee in ('anon', 'authenticated') group by table_name, grantee order by 1`);
eq(grants.split('\n'), ['community_recipes:anon:SELECT', 'community_recipes:authenticated:SELECT', 'community_reports:authenticated:SELECT', 'community_requests:authenticated:SELECT'], 'droits de table : lecture seule, rien d\'autre');
const anonFns = sql(`select string_agg(p.proname, ',' order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname like 'community%' or p.proname = 'is_moderator') and has_function_privilege('anon', p.oid, 'execute') and p.prosecdef`);
eq(anonFns, '', 'aucune fonction security definer de la communauté appelable sans compte');

console.log(`\nCommunauté : ${pass} vérifications réussies, ${fail} en échec.`);
if (fail) process.exit(1);
