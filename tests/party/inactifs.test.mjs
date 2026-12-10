// Tests de supabase/inactifs.sql : Postgres local (lancés par tests/party/run.sh), pg_net et Vault imités (net-vault-mini.sql).
// Comptes sans activité depuis 23 mois : avertissement par Brevo, retour du compte, effacement 30 jours après (photos d'abord
// par l'API Storage, puis le compte), comptes jamais confirmés, admins épargnés, droits. Le temps est simulé (paramètre p_now).
import { execFileSync } from 'node:child_process';

const PSQL = (process.env.PSQL || 'psql -h /tmp/pg -p 54329 -U postgres -d zt').split(' ');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ÉCHEC :', m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m} (attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)})`);
const sql = q => execFileSync(PSQL[0], [...PSQL.slice(1), '-Atq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const fails = q => { try { sql(q); return false; } catch (e) { return true; } };

const T0 = new Date('2028-03-01T02:41:00Z').getTime(), H = 3600e3, D = 24 * H, M = 30.44 * D;
const at = t => new Date(t).toISOString();
const run = t => JSON.parse(sql(`select zeste_compte.run('${at(t)}')`));
const exists = u => sql(`select count(*) from auth.users where id = '${u}'`) === '1';
const row = u => sql(`select coalesce(sent::text, 'null') || ':' || (photos_at is not null) from zeste_compte.inactive where user_id = '${u}'`);
const calls = (where = 'true') => sql(`select count(*) from net.calls where ${where}`);
const respond = (u, code) => sql(`insert into net._http_response (id, status_code, content) select request_id, ${code}, '{}' from zeste_compte.inactive where user_id = '${u}'`);

// ---------- jeu d'essai ----------
sql(`delete from auth.users where email like '%@inact'`); sql(`delete from net.calls`); sql(`delete from net._http_response`); sql(`delete from vault.decrypted_secrets`);
sql(`delete from storage.objects where name like '%/inact-%'`);
const user = (name, created, signin, confirmed = true) => sql(`insert into auth.users (email, created_at, last_sign_in_at, email_confirmed_at)
  values ('${name}@inact', '${at(created)}', ${signin ? `'${at(signin)}'` : 'null'}, ${confirmed ? `'${at(created)}'` : 'null'}) returning id`).split('\n')[0];
const old = T0 - 30 * M, gone = T0 - 24 * M;
const ACTIF = user('actif', old, T0 - 2 * D);
const LEA = user('lea', old, gone);              // inactive, deux photos
const SESS = user('sess', old, gone);            // jamais reconnectée, mais appli ouverte le mois dernier (session rafraîchie)
const SYNC = user('sync', old, gone);            // données synchronisées il y a 3 mois
const ADMIN = user('admin', old, gone);
const BACK = user('back', old, gone);            // revient après l'avertissement
const REFUS = user('refus', old, gone);          // Brevo refuse l'envoi
const AUTEUR = user('auteur', old, gone);        // recette publiée pour tous
const RECENT = user('recent', T0 - 22 * M, T0 - 22 * M); // 22 mois : pas encore
const NOCONF = user('noconf', T0 - 2 * M, null, false);  // jamais confirmé, rien dedans
const NOCONF2 = user('noconf2', T0 - 2 * M, null, false); // jamais confirmé, mais des données
const NOCONF3 = user('noconf3', T0 - 10 * D, null, false); // jamais confirmé, trop récent
sql(`insert into auth.sessions (user_id, created_at, updated_at, refreshed_at) values ('${SESS}', '${at(gone)}', '${at(gone)}', '${at(T0 - M).replace('Z', '')}')`);
sql(`insert into public.user_data (user_id, section, data, updated_at) values ('${SYNC}', 'bar', '[]', '${at(T0 - 3 * M)}'), ('${NOCONF2}', 'bar', '[]', '${at(T0 - 2 * M)}'),
  ('${LEA}', 'bar', '["gin"]', '${at(gone)}')`);
sql(`insert into public.admins (user_id) values ('${ADMIN}')`);
sql(`insert into storage.objects (bucket_id, name) values ('user-photos', '${LEA}/inact-1.jpg'), ('user-photos', '${LEA}/inact-2.jpg')`);
sql(`insert into public.community_recipes (id, author, author_name, data) values ('cm-inactauteu', '${AUTEUR}', 'Ancien', '{"name":"Fizz","ings":[{"id":"gin"}]}') on conflict (id) do nothing`);

console.log('1. Sans clés dans le Vault');
let st = run(T0);
eq([st.warned, st.deleted], [0, 0], 'sans clé Brevo : personne n\'est averti ni effacé');
ok(calls() === '0', 'aucune requête');
ok(!exists(NOCONF) && exists(NOCONF2) && exists(NOCONF3), 'jamais confirmé depuis 30 jours et vide : effacé ; avec données ou récent : gardé');
eq(JSON.parse(sql(`select zeste_compte.status()`)).cles_rangees_sur_2, 0, 'état : aucune clé rangée');

console.log('2. Avertissements');
sql(`insert into vault.decrypted_secrets values ('zeste_brevo', 'xkeysib-test'), ('zeste_service', 'sb_secret_test')`);
eq(JSON.parse(sql(`select zeste_compte.status()`)).cles_rangees_sur_2, 2, 'état : deux clés rangées');
st = run(T0);
eq(st.warned, 4, '4 comptes avertis');
const warned = sql(`select u.email from zeste_compte.inactive i join auth.users u on u.id = i.user_id order by 1`).split('\n');
eq(warned, ['auteur@inact', 'back@inact', 'lea@inact', 'refus@inact'], 'les comptes sans activité depuis 23 mois');
ok(!warned.includes('actif@inact') && !warned.includes('sess@inact') && !warned.includes('recent@inact'), 'actif, session rafraîchie le mois dernier, 22 mois : pas avertis');
ok(!warned.includes('sync@inact'), 'données synchronisées il y a 3 mois : pas averti');
ok(!warned.includes('admin@inact'), 'admin : jamais averti');
const mail = JSON.parse(sql(`select row_to_json(c) from net.calls c join zeste_compte.inactive i on i.request_id = c.id where i.user_id = '${LEA}'`));
eq([mail.method, mail.url], ['POST', 'https://api.brevo.com/v3/smtp/email'], 'envoi par l\'API Brevo');
eq(mail.headers['api-key'], 'xkeysib-test', 'clé Brevo lue dans le Vault');
eq([mail.body.to[0].email, mail.body.sender.email, mail.body.replyTo.email], ['lea@inact', 'noreply@zeste-cocktail.fr', 'contact@zeste-cocktail.fr'], 'destinataire, expéditeur, réponse à contact@');
eq(mail.body.subject, 'Compte Zeste inactif : effacement prévu le 31 mars 2028', 'objet avec la date d\'effacement (30 jours plus tard)');
ok(/effacé le 31 mars 2028/.test(mail.body.textContent) && /ouvrir Zeste avec ce compte/.test(mail.body.textContent) && /ancien membre/.test(mail.body.textContent), 'texte : date, comment garder le compte, recettes publiées');
ok(/href="https:\/\/zeste-cocktail.fr"/.test(mail.body.htmlContent) && /31 mars 2028/.test(mail.body.htmlContent), 'version HTML avec le lien');
ok(!/\b(tu|ton|ta|tes|toi|vous|votre|vos)\b/i.test(mail.body.textContent), 'ni tutoiement ni vouvoiement (style impersonnel)');
eq(sql(`select zeste_compte.date_fr('2029-01-01T10:00:00Z')`), '1er janvier 2029', 'date : « 1er janvier 2029 »');
eq(sql(`select zeste_compte.date_fr('2028-08-15T23:30:00Z')`), '16 août 2028', 'date à l\'heure de Paris');

const tm = sql(`select zeste_compte.test_mail('essai@inact')`), tmc = JSON.parse(sql(`select row_to_json(c) from net.calls c where id = ${tm}`));
ok(tmc.body.to[0].email === 'essai@inact' && tmc.headers['api-key'] === 'xkeysib-test' && sql(`select count(*) from zeste_compte.inactive`) === '4', 'test_mail : e-mail d\'essai envoyé, rien noté');
ok(fails(`set role authenticated; select zeste_compte.test_mail('x@inact')`), 'test_mail refusé à un compte');

console.log('3. Réponses de Brevo, retour, nouvel envoi');
[LEA, BACK, AUTEUR].forEach(u => respond(u, 201)); respond(REFUS, 400);
const before = +calls();
st = run(T0 + H);
eq(st.checked, 4, 'second passage : 4 réponses lues');
eq([row(LEA), row(REFUS)], ['true:false', 'null:false'], 'accepté : noté ; refusé : renvoyé dans la foulée');
eq(+calls() - before, 1, 'un seul nouvel envoi (le refusé)');
st = run(T0 + 2 * H);
eq(st.warned, 0, 'rien de plus à envoyer');
sql(`insert into auth.sessions (user_id, updated_at) values ('${BACK}', '${at(T0 + 5 * D)}')`);
st = run(T0 + 5 * D);
ok(st.back >= 1 && sql(`select count(*) from zeste_compte.inactive where user_id = '${BACK}'`) === '0', 'compte rouvert après l\'avertissement : retiré de la liste');
ok(row(REFUS) === 'false:false' || row(REFUS) === 'null:false', 'réponse perdue (12 h) : envoi à refaire');

const keyGets = () => sql(`select count(*) from net.calls where method = 'GET' and url like 'https://api.brevo.com/v3/smtp/statistics/%'`);
eq(keyGets(), '1', 'clé Brevo : une lecture la première nuit (garde la clé active)');
sql(`insert into net._http_response (id, status_code) select request_id, 200 from zeste_compte.key_check where name = 'zeste_brevo'`);
run(T0 + 5 * D + H);
eq(JSON.parse(sql(`select zeste_compte.status()`)).cle_brevo.reponse, 200, 'état : la clé répond (200)');
eq(keyGets(), '1', 'pas de nouvelle lecture avant 7 jours');
run(T0 + 8 * D);
eq(keyGets(), '2', 'nouvelle lecture la semaine suivante');
sql(`insert into net._http_response (id, status_code) select request_id, 401 from zeste_compte.key_check where name = 'zeste_brevo'`);
run(T0 + 8 * D + H);
eq(JSON.parse(sql(`select zeste_compte.status()`)).cle_brevo.reponse, 401, 'état : clé expirée signalée (401)');

console.log('4. Effacement');
st = run(T0 + 29 * D);
ok(exists(LEA) && exists(AUTEUR), '29 jours : rien d\'effacé');
st = run(T0 + 30 * D);
const dels = sql(`select url || ' ' || headers::text from net.calls where method = 'DELETE' order by id`).split('\n').filter(Boolean);
eq(dels.length, 2, '30 jours : les deux photos de Léa demandées à l\'API Storage');
ok(dels.every(x => x.startsWith(`https://wrmmhvtteqqrawtqviaq.supabase.co/storage/v1/object/user-photos/${LEA}/inact-`)), 'adresse de l\'API Storage');
ok(dels.every(x => /"apikey": "sb_secret_test"/.test(x) && !/Authorization/.test(x)), 'clé secrète dans apikey seulement');
ok(exists(LEA), 'Léa gardée tant que ses photos sont là');
ok(!exists(AUTEUR), 'compte sans photo : effacé');
eq(sql(`select coalesce(author::text, '') || ':' || coalesce(author_name, '') from public.community_recipes where id = 'cm-inactauteu'`), ':', 'recette publiée gardée, sans auteur ni nom');
ok(exists(REFUS) && exists(BACK) && exists(ADMIN), 'envoi pas encore accepté, compte revenu, admin : gardés');
run(T0 + 30 * D + H);
eq(calls(`method = 'DELETE'`), '2', 'second passage de la nuit : pas de nouvelle demande pour les mêmes photos');
run(T0 + 31 * D + H);
eq(calls(`method = 'DELETE'`), '4', 'photos toujours là la nuit suivante : redemandées');
sql(`delete from storage.objects where name like '${LEA}/inact-%'`);
st = run(T0 + 32 * D);
ok(!exists(LEA) && sql(`select count(*) from public.user_data where user_id = '${LEA}'`) === '0', 'photos parties : compte et données effacés');
ok(sql(`select count(*) from zeste_compte.inactive where user_id = '${LEA}'`) === '0', 'plus de trace dans la liste');
ok(exists(ACTIF) && exists(SESS) && exists(SYNC) && exists(RECENT), 'comptes actifs intacts');
eq(sql(`select zeste_compte.storage_headers('eyJhbGciOi.x.y')::text`), '{"apikey": "eyJhbGciOi.x.y", "Authorization": "Bearer eyJhbGciOi.x.y"}', 'ancienne clé service_role : aussi dans Authorization');

console.log('5. Droits');
ok(fails(`set role authenticated; select zeste_compte.run()`), 'connecté : run() refusé');
ok(fails(`set role anon; select zeste_compte.status()`), 'anonyme : status() refusé');
ok(fails(`set role authenticated; select * from zeste_compte.inactive`), 'connecté : liste illisible');
ok(sql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'zeste_compte' and has_function_privilege('anon', p.oid, 'execute')`) === '0', 'aucune fonction exécutable par anon');
if (sql(`select count(*) from pg_extension where extname = 'pg_cron'`) === '1') ok(sql(`select schedule from cron.job where jobname = 'zeste-inactifs'`) === '41 2,3 * * *', 'tâche de nuit programmée');

sql(`delete from auth.users where email like '%@inact'`); sql(`delete from vault.decrypted_secrets`); sql(`delete from net.calls`); sql(`delete from net._http_response`);
console.log(`\nComptes inactifs : ${pass} vérifications réussies, ${fail} en échec.`);
if (fail) process.exit(1);
