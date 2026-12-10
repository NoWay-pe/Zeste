-- Zeste : effacement des comptes sans activité depuis 2 ans, après un e-mail d'avertissement un mois avant.
-- À lancer une fois dans Supabase › SQL Editor (après suppression-compte.sql et communaute.sql). Le script peut être relancé.
--
-- Avant de le lancer, ranger deux clés dans le coffre de Supabase (Vault), une seule fois, dans le SQL Editor :
--   select vault.create_secret('<clé API Brevo, xkeysib-…>', 'zeste_brevo');     -- Brevo › SMTP & API › Clés API
--   select vault.create_secret('<clé secrète Supabase, sb_secret_…>', 'zeste_service'); -- Project Settings › API Keys › Secret keys
-- La clé Brevo envoie l'e-mail d'avertissement ; la clé secrète efface les photos du compte par l'API Storage (un fichier ne
-- s'efface pas par SQL : il resterait dans l'espace de stockage). Sans clé Brevo, aucun compte n'est averti, donc aucun n'est effacé.
-- Puis essayer l'envoi sur sa propre adresse : select zeste_compte.test_mail('<adresse>'); (voir plus bas).
-- La clé Brevo est lue une fois par semaine pour rester active (une clé inutilisée 90 jours expire) ; status() dit si elle répond.
-- Pour changer une clé : select vault.update_secret((select id from vault.secrets where name = 'zeste_brevo'), '<nouvelle clé>');
--
-- Déroulé, chaque nuit (pg_cron, 2 h 41 et 3 h 41 UTC ; le second passage lit les réponses de Brevo, gardées 6 h par pg_net) :
--   1. Activité d'un compte = la plus récente de : création, connexion, session rafraîchie (ouverture de l'appli connectée),
--      synchronisation de données. Un compte averti qui revient est oublié de la liste.
--   2. Avertissement : comptes confirmés sans activité depuis 23 mois (100 par nuit au plus, sous la limite gratuite de Brevo).
--      Un envoi refusé ou perdu est refait la nuit suivante.
--   3. Effacement 30 jours après un avertissement bien parti, sans activité entre-temps : photos d'abord (API Storage),
--      puis le compte, la nuit d'après, une fois les photos parties (comme delete_my_account : cascade sur profil, données, party ;
--      recettes publiées gardées sans nom). 50 comptes par nuit au plus.
--   4. Comptes jamais confirmés, créés il y a plus de 30 jours, sans données ni photo : effacés sans e-mail (personne n'a pu s'y connecter).
-- Les admins (public.admins) ne sont jamais avertis ni effacés.
-- Avertissement de l'Advisor : aucun (tout est dans le schéma zeste_compte, non publié par l'API).

do $$ begin
  create extension if not exists pg_net with schema extensions;
exception when others then raise notice 'pg_net indisponible ici : à activer dans Database › Extensions.';
end $$;

create schema if not exists zeste_compte;
revoke all on schema zeste_compte from public, anon, authenticated;

create table if not exists zeste_compte.inactive (
  user_id uuid primary key references auth.users on delete cascade,
  warned_at timestamptz not null default now(),   -- date de l'avertissement ; effacement 30 jours après
  request_id bigint,                              -- envoi à Brevo (net._http_response)
  sent boolean,                                   -- null : réponse pas encore lue ; true : accepté par Brevo ; false : à refaire
  photos_at timestamptz                           -- dernière demande d'effacement des photos
);
alter table zeste_compte.inactive enable row level security;
revoke all on zeste_compte.inactive from public, anon, authenticated;

-- Clé Brevo : une clé qui ne sert pas pendant 90 jours expire. Une lecture par semaine (statistiques des e-mails
-- transactionnels, sans rien envoyer) la garde active et dit si elle répond encore (status : 200 = bonne, 401 = expirée ou fausse).
create table if not exists zeste_compte.key_check (
  name text primary key,
  request_id bigint,
  asked_at timestamptz,
  status int,            -- code HTTP de la dernière réponse lue (0 : pas de réponse)
  checked_at timestamptz
);
alter table zeste_compte.key_check enable row level security;
revoke all on zeste_compte.key_check from public, anon, authenticated;

-- Dernière activité d'un compte.
create or replace function zeste_compte.last_seen(p_user uuid) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select greatest(
    (select greatest(u.created_at, u.last_sign_in_at) from auth.users u where u.id = p_user),
    (select max(greatest(s.created_at, s.updated_at, (to_jsonb(s) ->> 'refreshed_at')::timestamp at time zone 'UTC')) from auth.sessions s where s.user_id = p_user),
    (select max(d.updated_at) from public.user_data d where d.user_id = p_user))
$$;

-- Date en toutes lettres, sans dépendre de la langue du serveur : « 12 janvier 2029 ».
create or replace function zeste_compte.date_fr(d timestamptz) returns text
language sql immutable set search_path = '' as $$
  select extract(day from d at time zone 'Europe/Paris')::int || case when extract(day from d at time zone 'Europe/Paris') = 1 then 'er' else '' end || ' '
    || (array['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'])[extract(month from d at time zone 'Europe/Paris')::int]
    || ' ' || extract(year from d at time zone 'Europe/Paris')::int
$$;

-- E-mail d'avertissement (corps de l'API Brevo « smtp/email »).
create or replace function zeste_compte.warning_mail(p_email text, p_date timestamptz) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'sender', jsonb_build_object('name', 'Zeste', 'email', 'noreply@zeste-cocktail.fr'),
    'to', jsonb_build_array(jsonb_build_object('email', p_email)),
    'replyTo', jsonb_build_object('email', 'contact@zeste-cocktail.fr'),
    'subject', 'Compte Zeste inactif : effacement prévu le ' || zeste_compte.date_fr(p_date),
    'tags', jsonb_build_array('compte-inactif'),
    'textContent', 'Bonjour,' || E'\n\n'
      || 'Le compte Zeste lié à cette adresse n''a pas été utilisé depuis près de deux ans. Comme annoncé dans la page Confidentialité, '
      || 'il sera effacé le ' || zeste_compte.date_fr(p_date) || ', avec tout ce qui est enregistré en ligne : bar, listes, étoiles, avis, créations, photos, carnet.' || E'\n\n'
      || 'Pour le garder, il suffit d''ouvrir Zeste avec ce compte, ou de s''y connecter, avant cette date : https://zeste-cocktail.fr' || E'\n\n'
      || 'Les données enregistrées sur un appareil ne sont pas touchées. Les recettes publiées pour tous restent dans le catalogue, sans nom (« Création d''un ancien membre »).' || E'\n\n'
      || 'Pour toute question : contact@zeste-cocktail.fr' || E'\n\n' || 'Zeste',
    'htmlContent', '<!doctype html><html lang="fr"><body style="margin:0;padding:24px;background:#f4f2f3;font-family:Arial,Helvetica,sans-serif;color:#1d1b1c">'
      || '<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:14px;padding:28px">'
      || '<p style="margin:0 0 18px;font-size:22px;font-weight:bold;color:#8a2a6e;letter-spacing:1px">ZESTE</p>'
      || '<p style="margin:0 0 14px;font-size:16px;line-height:1.5">Bonjour,</p>'
      || '<p style="margin:0 0 14px;font-size:16px;line-height:1.5">Le compte Zeste lié à cette adresse n''a pas été utilisé depuis près de deux ans. Comme annoncé dans la page Confidentialité, il sera effacé le <b>' || zeste_compte.date_fr(p_date) || '</b>, avec tout ce qui est enregistré en ligne : bar, listes, étoiles, avis, créations, photos, carnet.</p>'
      || '<p style="margin:0 0 20px;font-size:16px;line-height:1.5">Pour le garder, il suffit d''ouvrir Zeste avec ce compte, ou de s''y connecter, avant cette date.</p>'
      || '<p style="margin:0 0 22px"><a href="https://zeste-cocktail.fr" style="display:inline-block;background:#8a2a6e;color:#fff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:999px">Ouvrir Zeste</a></p>'
      || '<p style="margin:0 0 14px;font-size:14px;line-height:1.5;color:#5c575a">Les données enregistrées sur un appareil ne sont pas touchées. Les recettes publiées pour tous restent dans le catalogue, sans nom (« Création d''un ancien membre »).</p>'
      || '<p style="margin:0;font-size:14px;line-height:1.5;color:#5c575a">Pour toute question : <a href="mailto:contact@zeste-cocktail.fr" style="color:#8a2a6e">contact@zeste-cocktail.fr</a></p>'
      || '</div></body></html>')
$$;

-- En-têtes de l'API Storage : une clé secrète (sb_secret_…) va dans apikey seulement ; une ancienne clé service_role (JWT) aussi dans Authorization.
create or replace function zeste_compte.storage_headers(p_key text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when p_key like 'sb_secret_%' then jsonb_build_object('apikey', p_key)
    else jsonb_build_object('apikey', p_key, 'Authorization', 'Bearer ' || p_key) end
$$;

create or replace function zeste_compte.run(p_now timestamptz default now()) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  url constant text := 'https://wrmmhvtteqqrawtqviaq.supabase.co';
  brevo text; service text; r record; rid bigint; names text[]; nb_photos int := 0;
  st jsonb := jsonb_build_object('checked', 0, 'back', 0, 'warned', 0, 'photos', 0, 'deleted', 0, 'unconfirmed', 0);
  n int;
begin
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then
    raise notice 'pg_net ou Vault absent : rien à faire.'; return st;
  end if;
  execute 'select max(decrypted_secret) filter (where name = ''zeste_brevo''), max(decrypted_secret) filter (where name = ''zeste_service'') from vault.decrypted_secrets'
    into brevo, service;

  -- 1. Réponses de Brevo. Une réponse disparue (gardée 6 h) ou une erreur réseau : envoi à refaire.
  execute 'update zeste_compte.inactive i set sent = coalesce(r.status_code between 200 and 299, false)
    from net._http_response r where r.id = i.request_id and i.sent is null';
  get diagnostics n = row_count; st := st || jsonb_build_object('checked', n);
  update zeste_compte.inactive set sent = false where sent is null and warned_at < p_now - interval '12 hours';

  -- Clé Brevo : réponse de la lecture de la semaine, puis nouvelle lecture tous les 7 jours.
  execute 'update zeste_compte.key_check k set status = coalesce(r.status_code, 0), checked_at = $1
    from net._http_response r where r.id = k.request_id and k.checked_at is distinct from $1 and (k.checked_at is null or k.checked_at < k.asked_at)' using p_now;
  if brevo is not null and brevo <> '' and not exists (select 1 from zeste_compte.key_check where name = 'zeste_brevo' and asked_at > p_now - interval '7 days') then
    execute 'select net.http_get(url := $1, headers := $2, timeout_milliseconds := 10000)' into rid
      using 'https://api.brevo.com/v3/smtp/statistics/aggregatedReport', jsonb_build_object('api-key', brevo, 'accept', 'application/json');
    insert into zeste_compte.key_check (name, request_id, asked_at) values ('zeste_brevo', rid, p_now)
      on conflict (name) do update set request_id = excluded.request_id, asked_at = excluded.asked_at;
  end if;

  -- 2. Comptes revenus depuis l'avertissement.
  delete from zeste_compte.inactive i where zeste_compte.last_seen(i.user_id) > i.warned_at;
  get diagnostics n = row_count; st := st || jsonb_build_object('back', n);

  -- 3. Avertissements (nouveaux, ou à refaire).
  if brevo is not null and brevo <> '' then
    n := 0;
    for r in
      select u.id, u.email from auth.users u
      left join zeste_compte.inactive i on i.user_id = u.id
      where u.email is not null and u.email_confirmed_at is not null
        and not exists (select 1 from public.admins a where a.user_id = u.id)
        and (i.user_id is null or i.sent = false)
        and zeste_compte.last_seen(u.id) < p_now - interval '23 months'
      order by u.created_at limit 100
    loop
      execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
        into rid using 'https://api.brevo.com/v3/smtp/email', zeste_compte.warning_mail(r.email, p_now + interval '30 days'),
          jsonb_build_object('api-key', brevo, 'Content-Type', 'application/json', 'accept', 'application/json');
      insert into zeste_compte.inactive (user_id, warned_at, request_id, sent) values (r.id, p_now, rid, null)
        on conflict (user_id) do update set warned_at = excluded.warned_at, request_id = excluded.request_id, sent = null, photos_at = null;
      n := n + 1;
    end loop;
    st := st || jsonb_build_object('warned', n);
  else
    raise notice 'Clé zeste_brevo absente du Vault : aucun avertissement, donc aucun effacement.';
  end if;

  -- 4. Effacements : averti il y a 30 jours au moins, e-mail accepté par Brevo, sans activité depuis.
  n := 0;
  for r in
    select i.user_id, i.photos_at from zeste_compte.inactive i
    where i.sent and i.warned_at <= p_now - interval '30 days'
      and not exists (select 1 from public.admins a where a.user_id = i.user_id)
    order by i.warned_at limit 50
  loop
    select array_agg(o.name) into names from (
      select name from storage.objects where bucket_id = 'user-photos' and (storage.foldername(name))[1] = r.user_id::text limit 1000) o;
    if names is not null then
      -- Photos d'abord, par l'API Storage ; le compte part la nuit suivante, une fois les fichiers effacés.
      if service is null or service = '' then raise notice 'Clé zeste_service absente du Vault : photos et compte gardés.'; continue; end if;
      if nb_photos + cardinality(names) > 1000 then continue; end if;
      if r.photos_at is not null and r.photos_at > p_now - interval '20 hours' then continue; end if;
      for k in 1 .. cardinality(names) loop
        execute 'select net.http_delete(url := $1, headers := $2, timeout_milliseconds := 10000)'
          using url || '/storage/v1/object/user-photos/' || names[k], zeste_compte.storage_headers(service);
      end loop;
      nb_photos := nb_photos + cardinality(names);
      update zeste_compte.inactive set photos_at = p_now where user_id = r.user_id;
      continue;
    end if;
    -- Fichiers d'autres espaces (photos du catalogue envoyées par un admin) : ils restent, sans propriétaire.
    begin update storage.objects set owner = null where owner = r.user_id; exception when others then null; end;
    begin update storage.objects set owner_id = null where owner_id = r.user_id::text; exception when others then null; end;
    delete from auth.users where id = r.user_id;
    n := n + 1;
  end loop;
  st := st || jsonb_build_object('photos', nb_photos, 'deleted', n);

  -- 5. Comptes jamais confirmés depuis 30 jours, sans données ni photo.
  delete from auth.users u
  where u.email_confirmed_at is null and u.created_at < p_now - interval '30 days'
    and coalesce(u.last_sign_in_at, '-infinity') < p_now - interval '30 days'
    and not exists (select 1 from public.admins a where a.user_id = u.id)
    and not exists (select 1 from public.user_data d where d.user_id = u.id)
    and not exists (select 1 from storage.objects o where o.bucket_id = 'user-photos' and (storage.foldername(o.name))[1] = u.id::text);
  get diagnostics n = row_count; st := st || jsonb_build_object('unconfirmed', n);
  return st;
end $$;

-- Essai du branchement Brevo : envoie l'e-mail d'avertissement (date fictive dans 30 jours) à une adresse choisie, sans rien noter
-- ni effacer. Renvoie le numéro de la requête ; la réponse de Brevo se lit quelques secondes après :
--   select status_code, content from net._http_response where id = <numéro>;   (201 = accepté)
create or replace function zeste_compte.test_mail(p_email text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare brevo text; rid bigint;
begin
  if to_regproc('net.http_post') is null or to_regclass('vault.decrypted_secrets') is null then raise exception 'pg_net ou Vault absent'; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = ''zeste_brevo''' into brevo;
  if brevo is null or brevo = '' then raise exception 'clé zeste_brevo absente du Vault'; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 10000)'
    into rid using 'https://api.brevo.com/v3/smtp/email', zeste_compte.warning_mail(p_email, now() + interval '30 days'),
      jsonb_build_object('api-key', brevo, 'Content-Type', 'application/json', 'accept', 'application/json');
  return rid;
end $$;

-- État, sans rien envoyer ni effacer : clés rangées, comptes inactifs depuis 23 mois, avertis, à effacer.
create or replace function zeste_compte.status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare cles int := 0;
begin
  if to_regclass('vault.decrypted_secrets') is not null then
    execute 'select count(*) from vault.decrypted_secrets where name in (''zeste_brevo'', ''zeste_service'') and decrypted_secret <> ''''' into cles;
  end if;
  return jsonb_build_object(
    'cles_rangees_sur_2', cles,
    'pg_net', to_regproc('net.http_post') is not null,
    'inactifs_23_mois', (select count(*) from auth.users u where zeste_compte.last_seen(u.id) < now() - interval '23 months'),
    'avertis', (select count(*) from zeste_compte.inactive where sent),
    'envois_a_refaire', (select count(*) from zeste_compte.inactive where sent = false),
    'cle_brevo', (select jsonb_build_object('reponse', status, 'le', checked_at) from zeste_compte.key_check where name = 'zeste_brevo'));
end $$;

revoke all on all functions in schema zeste_compte from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('zeste-inactifs', '41 2,3 * * *', 'select zeste_compte.run()');
  else
    raise notice 'pg_cron n''est pas activé : les comptes inactifs ne seront pas traités chaque nuit.';
  end if;
end $$;

select zeste_compte.status();
