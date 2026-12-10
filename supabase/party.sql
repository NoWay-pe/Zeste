-- Zeste party : une soirée en direct entre un hôte connecté et ses invités, qui n'ont pas besoin de compte.
-- À lancer dans Supabase › SQL Editor, après comptes.sql. Le script peut être relancé sans risque.
-- Avant le premier lancement : Database › Extensions › activer pg_cron (nettoyage automatique chaque heure).
-- Sans pg_cron, tout fonctionne quand même : chaque fonction vérifie l'heure de fin, et le nettoyage se fait aussi au lancement d'une party.
--
-- Principe :
-- - L'appli de l'hôte publie une « vitrine » : une copie filtrée de ses données (bar, listes, notes publiques…), découpée en parties
--   nommées. Les invités ne lisent jamais user_data.
-- - Les invités n'ont pas de compte : le lien (ou le QR code) porte un jeton de 128 bits, le code court de 6 caractères est limité
--   en essais par adresse IP. À l'arrivée, chaque invité reçoit un secret de 128 bits, gardé sur son appareil ; la base n'en garde
--   que l'empreinte SHA-256.
-- - Les tables sont dans le schéma zeste_party, que l'API ne publie pas : tout passe par les fonctions party_* ci-dessous
--   (security definer, search_path vide, droits donnés un par un).
-- - À la fin (bouton de l'hôte ou heure de fin), la vitrine, le code et le lien sont effacés. Le journal des envies et des verres
--   servis reste 48 h au plus, lisible par l'hôte seulement, pour la fiche de la soirée ; puis tout est effacé.
--
-- Les dates échangées avec l'appli sont en secondes depuis 1970 (époque Unix), plus courtes que le format ISO.

create extension if not exists pgcrypto with schema extensions;
create schema if not exists zeste_party;
revoke all on schema zeste_party from public;
revoke all on schema zeste_party from anon, authenticated;

-- 1. Tables ------------------------------------------------------------------------------------------------------------

-- Une party par hôte (en cours, ou finie depuis moins de 48 h).
create table if not exists zeste_party.parties (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null unique references auth.users on delete cascade,
  host_name text not null,
  code text unique,                       -- code court (6 caractères) ; null une fois la party finie
  token text unique,                      -- jeton du lien et du QR code (22 caractères, 128 bits) ; null une fois finie
  open boolean not null default true,     -- arrivées ouvertes
  wishes boolean not null default true,   -- envies activées
  fmt int not null default 1,             -- format de la vitrine (une appli trop ancienne demande une mise à jour)
  parts jsonb not null default '{}',      -- vitrine : { bar: …, recipes: …, … }
  part_v jsonb not null default '{}',     -- empreinte de chaque partie : un invité ne retélécharge que ce qui a changé
  snap jsonb,                             -- état de l'hôte au lancement, pour la fiche de la soirée (lu par l'hôte seulement)
  v bigint not null default 1,            -- augmente à chaque changement d'invités, d'envies ou de réglages
  event_at timestamptz,                   -- soirée prévue (avant : pré-soirée)
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,
  ended_at timestamptz,
  purge_at timestamptz                    -- effacement complet (fin + 48 h)
);
-- Nom de la party, facultatif (40 caractères ; sans nom, l'appli affiche « Chez <prénom> »). Ajouté après la première version.
alter table zeste_party.parties add column if not exists title text;
create index if not exists parties_ends_idx on zeste_party.parties (ends_at) where ended_at is null;
create index if not exists parties_purge_idx on zeste_party.parties (purge_at) where purge_at is not null;

create table if not exists zeste_party.guests (
  id bigint generated always as identity primary key,
  party_id uuid not null references zeste_party.parties on delete cascade,
  name text not null,
  secret_hash bytea not null unique,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  gone text check (gone in ('left', 'removed'))   -- null tant que l'invité est là
);
create index if not exists party_guests_party_idx on zeste_party.guests (party_id);

-- Une ligne par envie, et par verre servi par l'hôte sans envie (n verres, invité facultatif).
create table if not exists zeste_party.wishes (
  id bigint generated always as identity primary key,
  party_id uuid not null references zeste_party.parties on delete cascade,
  guest_id bigint references zeste_party.guests on delete cascade,
  recipe text not null,
  name text not null,                     -- nom de la recette, gardé si l'hôte la retire
  n smallint not null default 1 check (n between 1 and 30),
  wished_at timestamptz,                  -- null : verre servi sans envie
  served_at timestamptz,                  -- null : envie en attente
  check (wished_at is not null or served_at is not null)
);
create index if not exists party_wishes_party_idx on zeste_party.wishes (party_id);
create index if not exists party_wishes_guest_idx on zeste_party.wishes (guest_id);
-- Une seule envie en attente par invité et par recette (un Mojito servi peut être redemandé).
create unique index if not exists party_wishes_pending_uq on zeste_party.wishes (guest_id, recipe) where served_at is null;

-- Codes faux, par adresse IP : effacés après une heure.
create table if not exists zeste_party.attempts (
  ip text not null,
  at timestamptz not null default now()
);
-- Clé primaire (avertissement 0004 de l'Advisor) : une colonne numérotée, ajoutée aussi aux tables déjà créées.
alter table zeste_party.attempts add column if not exists id bigint generated always as identity primary key;
create index if not exists party_attempts_ip_idx on zeste_party.attempts (ip, at);
create index if not exists party_attempts_at_idx on zeste_party.attempts (at);

alter table zeste_party.parties enable row level security;
alter table zeste_party.guests enable row level security;
alter table zeste_party.wishes enable row level security;
alter table zeste_party.attempts enable row level security;
revoke all on zeste_party.parties, zeste_party.guests, zeste_party.wishes, zeste_party.attempts from public, anon, authenticated;

-- 2. Outils internes (schéma zeste_party : ni l'API ni les invités n'y ont accès) -------------------------------------------

-- Texte affiché ailleurs (prénom, nom de recette) : caractères de contrôle, invisibles et de sens d'écriture retirés,
-- espaces resserrés, longueur limitée. Null s'il ne reste rien.
create or replace function zeste_party.clean(p text, p_max int) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(left(btrim(regexp_replace(
    regexp_replace(coalesce(p, ''), '[\u0001-\u001f\u007f-\u009f­​-‏‪-‮⁠-⁩﻿]', '', 'g'),
    '\s+', ' ', 'g')), p_max)), '')
$$;

-- Identifiant de recette : celui de l'appli (« french-75 », « r-lx3k9 », « mv-mojito-2 »).
create or replace function zeste_party.recipe_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(p ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$', false)
$$;

create or replace function zeste_party.live(p zeste_party.parties) returns boolean
language sql stable set search_path = '' as $$
  select p.ended_at is null and p.ends_at > now()
$$;

create or replace function zeste_party.epoch(t timestamptz) returns bigint
language sql immutable set search_path = '' as $$
  select floor(extract(epoch from t))::bigint
$$;

-- Code court : 6 caractères parmi 31 (sans 0, O, 1, I ni L), tirés sans biais.
create or replace function zeste_party.code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  a constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  b bytea; s text; x int; i int;
begin
  loop
    s := ''; i := 0; b := extensions.gen_random_bytes(32);
    while length(s) < 6 loop
      if i = 32 then b := extensions.gen_random_bytes(32); i := 0; end if;
      x := get_byte(b, i); i := i + 1;
      if x < 248 then s := s || substr(a, x % 31 + 1, 1); end if;
    end loop;
    exit when not exists (select 1 from zeste_party.parties where code = s);
  end loop;
  return s;
end $$;

-- Jeton du lien et secret d'invité : 128 bits aléatoires, en base64 pour adresse (22 caractères).
create or replace function zeste_party.secret() returns text
language sql volatile set search_path = '' as $$
  select translate(rtrim(encode(extensions.gen_random_bytes(16), 'base64'), '='), '+/', '-_')
$$;

create or replace function zeste_party.hash(p text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to(p, 'UTF8'))
$$;

-- Adresse IP du client, telle que la donne Cloudflare devant Supabase. Le premier élément de x-forwarded-for peut être
-- choisi par le client : il n'est pas utilisé. Sans en-tête, tous les essais partagent la même case (plus strict).
create or replace function zeste_party.ip() returns text
language plpgsql stable set search_path = '' as $$
declare h text := current_setting('request.headers', true);
begin
  return coalesce(left(nullif(h, '')::json ->> 'cf-connecting-ip', 64), 'inconnue');
exception when others then return 'inconnue';
end $$;

-- Vitrine : un objet de 16 parties au plus, aux noms courts, 300 Ko en tout.
create or replace function zeste_party.parts_check(p jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'vitrine invalide'; end if;
  if (select count(*) from jsonb_object_keys(p)) > 16 or exists (select 1 from jsonb_object_keys(p) k where k !~ '^[a-z]{1,12}$') then
    raise exception 'vitrine invalide';
  end if;
  if octet_length(p::text) > 300000 then raise exception 'vitrine trop grande'; end if;
end $$;

create or replace function zeste_party.part_v(p jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, left(md5(val::text), 10)), '{}') from jsonb_each(p) e(k, val)
$$;

-- Fin de party : la vitrine, le code et le lien disparaissent ; le journal reste 48 h pour l'hôte.
create or replace function zeste_party.finish(p_id uuid, p_at timestamptz) returns void
language sql volatile set search_path = '' as $$
  update zeste_party.parties set ended_at = p_at, purge_at = p_at + interval '48 hours', code = null, token = null,
    parts = '{}', part_v = '{}', v = v + 1
  where id = p_id and ended_at is null
$$;

-- Nettoyage : parties arrivées à leur heure de fin, parties finies depuis 48 h, essais de plus d'une heure.
create or replace function zeste_party.gc() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  update zeste_party.parties set ended_at = ends_at, purge_at = ends_at + interval '48 hours', code = null, token = null,
    parts = '{}', part_v = '{}', v = v + 1
  where ended_at is null and ends_at <= now();
  delete from zeste_party.parties where purge_at <= now();
  delete from zeste_party.attempts where at < now() - interval '1 hour';
end $$;

-- Limite d'essais du code court : 10 codes faux par tranche de 10 minutes et par IP, 600 par heure en tout.
-- Le verrou sérialise les essais d'une même IP : des appels simultanés ne dépassent pas la limite.
create or replace function zeste_party.limited(p_ip text) returns boolean
language plpgsql volatile set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('zeste-party:' || p_ip, 0));
  return (select count(*) from zeste_party.attempts where ip = p_ip and at > now() - interval '10 minutes') >= 10
      or (select count(*) from zeste_party.attempts where at > now() - interval '1 hour') >= 600;
end $$;

-- Party désignée par le jeton du lien ou par le code court (en cours seulement). st : ok, unknown, limit.
create or replace function zeste_party.find(p_token text, p_code text, out st text, out party zeste_party.parties)
language plpgsql volatile set search_path = '' as $$
declare c text; ip text;
begin
  st := 'unknown';
  if p_token is not null then
    if p_token !~ '^[A-Za-z0-9_-]{22}$' then return; end if;
    select * into party from zeste_party.parties where token = p_token and ended_at is null and ends_at > now();
    if found then st := 'ok'; end if;
    return;
  end if;
  c := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
  if c !~ '^[2-9A-HJKMNP-Z]{6}$' then return; end if;
  ip := zeste_party.ip();
  if zeste_party.limited(ip) then st := 'limit'; return; end if;
  select * into party from zeste_party.parties where code = c and ended_at is null and ends_at > now();
  if found then st := 'ok'; else insert into zeste_party.attempts (ip) values (ip); end if;
end $$;

-- Nombre d'invités présents, et d'arrivées depuis le lancement (départs compris, pour borner les allers-retours).
create or replace function zeste_party.counts(p_id uuid, out here int, out total int)
language sql stable set search_path = '' as $$
  select count(*) filter (where gone is null)::int, count(*)::int from zeste_party.guests where party_id = p_id
$$;

-- Verres servis, regroupés par recette (liste de fin de soirée, sans prénoms).
create or replace function zeste_party.served(p_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('r', recipe, 'n', name, 'k', k) order by first), '[]')
  from (select recipe, (array_agg(name order by served_at desc))[1] as name, sum(n)::int as k, min(served_at) as first
        from zeste_party.wishes where party_id = p_id and served_at is not null group by recipe) s
$$;

-- Ce que voit l'hôte : tout, avec les identifiants des invités et des envies.
-- Liste : envies en attente, et verres servis depuis moins de 2 h (pour pouvoir décocher « Servi »).
create or replace function zeste_party.host_view(p zeste_party.parties) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'st', 'ok', 'v', p.v, 'id', p.id, 'code', p.code, 'token', p.token, 'name', p.host_name, 'title', p.title, 'open', p.open, 'wishes', p.wishes,
    'fmt', p.fmt, 'start', zeste_party.epoch(p.started_at), 'ends', zeste_party.epoch(p.ends_at),
    'event', zeste_party.epoch(p.event_at), 'pv', p.part_v, 'now', zeste_party.epoch(now()),
    'guests', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'n', g.name, 'at', zeste_party.epoch(g.joined_at),
                 'seen', zeste_party.epoch(g.seen_at), 'gone', g.gone) order by g.joined_at), '[]')
               from zeste_party.guests g where g.party_id = p.id),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'g', w.guest_id, 'r', w.recipe, 'n', w.name, 'k', w.n,
               'w', zeste_party.epoch(w.wished_at), 's', zeste_party.epoch(w.served_at)) order by coalesce(w.wished_at, w.served_at), w.id), '[]')
             from zeste_party.wishes w where w.party_id = p.id and (w.served_at is null or w.served_at > now() - interval '2 hours')),
    'served', zeste_party.served(p.id))
$$;

-- Ce que voit un invité : prénoms et envies de tous (sauf le prénom d'un invité retiré), mais aucun identifiant ;
-- « m » marque ses propres lignes.
-- La liste et les réglages ne partent que si v a changé, les parties de la vitrine que si leur empreinte a changé.
create or replace function zeste_party.guest_view(p zeste_party.parties, p_guest bigint, p_v bigint, p_pv jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare r jsonb := jsonb_build_object('st', 'ok', 'v', p.v);
begin
  if p_v is distinct from p.v then
    r := r || jsonb_build_object(
      'name', p.host_name, 'title', p.title, 'open', p.open, 'wishes', p.wishes, 'fmt', p.fmt,
      'start', zeste_party.epoch(p.started_at), 'ends', zeste_party.epoch(p.ends_at), 'event', zeste_party.epoch(p.event_at),
      'now', zeste_party.epoch(now()),
      'list', (select coalesce(jsonb_agg(jsonb_build_object('r', w.recipe, 'n', w.name, 'g', case when g.gone = 'removed' then null else g.name end,
                 'm', w.guest_id is not distinct from p_guest,
                 'k', w.n, 's', w.served_at is not null, 't', zeste_party.epoch(coalesce(w.served_at, w.wished_at)))
                 order by coalesce(w.wished_at, w.served_at), w.id), '[]')
               from zeste_party.wishes w left join zeste_party.guests g on g.id = w.guest_id
               where w.party_id = p.id and (w.served_at is null or w.served_at > now() - interval '30 minutes')),
      'served', zeste_party.served(p.id));
  end if;
  if p_pv is distinct from p.part_v then
    r := r || jsonb_build_object('pv', p.part_v, 'parts',
      (select coalesce(jsonb_object_agg(k, val), '{}') from jsonb_each(p.parts) e(k, val)
       where p_pv is null or jsonb_typeof(p_pv) <> 'object' or (p_pv -> k) is distinct from (p.part_v -> k)));
  end if;
  return r;
end $$;

-- Invité désigné par son secret, avec sa party (verrouillée si p_lock).
create or replace function zeste_party.guest(p_secret text, p_lock boolean, out g zeste_party.guests, out p zeste_party.parties)
language plpgsql volatile set search_path = '' as $$
begin
  if p_secret is null or p_secret !~ '^[A-Za-z0-9_-]{22}$' then return; end if;
  select * into g from zeste_party.guests where secret_hash = zeste_party.hash(p_secret);
  if not found then return; end if;
  if p_lock then select * into p from zeste_party.parties where id = g.party_id for update;
  else select * into p from zeste_party.parties where id = g.party_id; end if;
  if p.ended_at is null and p.ends_at <= now() then
    perform zeste_party.finish(p.id, p.ends_at);
    select * into p from zeste_party.parties where id = g.party_id;
  end if;
end $$;

-- Party de l'hôte connecté (verrouillée), arrêtée si son heure de fin est passée.
create or replace function zeste_party.mine(out p zeste_party.parties)
language plpgsql volatile set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  select * into p from zeste_party.parties where host_id = auth.uid() for update;
  if found and p.ended_at is null and p.ends_at <= now() then
    perform zeste_party.finish(p.id, p.ends_at);
    select * into p from zeste_party.parties where id = p.id;
  end if;
end $$;

revoke all on all functions in schema zeste_party from public;

-- 3. Fonctions de l'hôte (compte connecté) -----------------------------------------------------------------------------

-- Lancer une party. p_title : nom de la party (facultatif). p_ends, p_event : secondes depuis 1970. p_parts : vitrine. p_snap : état de l'hôte pour la fiche.
-- Une party finie dont l'hôte n'a pas encore récupéré le journal est remplacée. st : ok (état de l'hôte), running.
drop function if exists public.party_start(text, bigint, bigint, boolean, int, jsonb, jsonb); -- version sans p_title
create or replace function public.party_start(p_name text, p_ends bigint, p_event bigint, p_wishes boolean, p_fmt int, p_parts jsonb, p_snap jsonb, p_title text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); n text := zeste_party.clean(p_name, 20); t text := zeste_party.clean(p_title, 40);
  e timestamptz := to_timestamp(p_ends); ev timestamptz := to_timestamp(p_event); p zeste_party.parties;
begin
  if uid is null then raise exception 'non connecté'; end if;
  if n is null then raise exception 'nom invalide'; end if;
  if e is null or e < now() + interval '10 minutes' or e > now() + interval '7 days' then raise exception 'heure de fin invalide'; end if;
  if ev is not null and (ev < now() - interval '1 day' or ev > e) then raise exception 'date de soirée invalide'; end if;
  if p_snap is not null and (jsonb_typeof(p_snap) <> 'object' or octet_length(p_snap::text) > 100000) then raise exception 'état invalide'; end if;
  perform zeste_party.parts_check(coalesce(p_parts, '{}'));
  perform zeste_party.gc();
  perform pg_advisory_xact_lock(hashtextextended('zeste-party-host:' || uid::text, 0));
  select * into p from zeste_party.parties where host_id = uid for update;
  if found then
    if zeste_party.live(p) then return jsonb_build_object('st', 'running'); end if;
    delete from zeste_party.parties where id = p.id;
  end if;
  insert into zeste_party.parties (host_id, host_name, title, code, token, wishes, fmt, parts, part_v, snap, event_at, ends_at)
  values (uid, n, t, zeste_party.code(), zeste_party.secret(), coalesce(p_wishes, true), coalesce(p_fmt, 1),
          coalesce(p_parts, '{}'), zeste_party.part_v(coalesce(p_parts, '{}')), p_snap, ev, e)
  returning * into p;
  update public.profiles set display_name = n, updated_at = now() where id = uid and display_name is distinct from n;
  return zeste_party.host_view(p);
end $$;

-- Remplacer des parties de la vitrine ({ bar: …, notes: null } : null retire la partie). Sans changement, rien n'est écrit.
create or replace function public.party_publish(p_parts jsonb, p_fmt int default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties; np jsonb; k text; val jsonb;
begin
  if jsonb_typeof(p_parts) is distinct from 'object' then raise exception 'vitrine invalide'; end if;
  p := zeste_party.mine();
  if p.id is null or not zeste_party.live(p) then return jsonb_build_object('st', 'none'); end if;
  np := p.parts;
  for k, val in select * from jsonb_each(p_parts) loop
    if jsonb_typeof(val) = 'null' then np := np - k; else np := np || jsonb_build_object(k, val); end if;
  end loop;
  perform zeste_party.parts_check(np);
  if np is distinct from p.parts or (p_fmt is not null and p_fmt is distinct from p.fmt) then
    update zeste_party.parties set parts = np, part_v = zeste_party.part_v(np), fmt = coalesce(p_fmt, fmt) where id = p.id
    returning * into p;
  end if;
  return jsonb_build_object('st', 'ok', 'pv', p.part_v);
end $$;

-- Réglages : { name, title (null pour retirer), open, wishes, ends, event (null pour retirer), new_code: true }. Renvoie l'état de l'hôte.
-- « Nouveau code » remplace le code et le lien ; les invités déjà là restent.
create or replace function public.party_set(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r zeste_party.parties; n text; e timestamptz;
begin
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'réglages invalides'; end if;
  r := zeste_party.mine();
  if r.id is null or not zeste_party.live(r) then return jsonb_build_object('st', 'none'); end if;
  if p ? 'name' then
    n := zeste_party.clean(p ->> 'name', 20);
    if n is null then raise exception 'nom invalide'; end if;
    r.host_name := n;
    update public.profiles set display_name = n, updated_at = now() where id = r.host_id and display_name is distinct from n;
  end if;
  if p ? 'title' then r.title := zeste_party.clean(p ->> 'title', 40); end if;
  if p ? 'open' then r.open := coalesce((p ->> 'open')::boolean, r.open); end if;
  if p ? 'wishes' then r.wishes := coalesce((p ->> 'wishes')::boolean, r.wishes); end if;
  if p ? 'ends' then
    e := to_timestamp((p ->> 'ends')::bigint);
    if e is null or e < now() + interval '5 minutes' or e > r.started_at + interval '7 days' then raise exception 'heure de fin invalide'; end if;
    r.ends_at := e;
  end if;
  if p ? 'event' then
    r.event_at := to_timestamp((p ->> 'event')::bigint);
  end if;
  if r.event_at is not null and r.event_at > r.ends_at then raise exception 'date de soirée invalide'; end if;
  if coalesce((p ->> 'new_code')::boolean, false) then r.code := zeste_party.code(); r.token := zeste_party.secret(); end if;
  update zeste_party.parties set host_name = r.host_name, title = r.title, open = r.open, wishes = r.wishes, ends_at = r.ends_at, event_at = r.event_at,
    code = r.code, token = r.token, v = v + 1
  where id = r.id returning * into r;
  return zeste_party.host_view(r);
end $$;

-- Interrogation régulière de l'hôte (toutes les 5 s, appli ouverte). p_v : dernière version reçue ; si rien n'a changé,
-- la réponse ne contient que { st, v }. Avec p_v null, l'état complet (avec la dernière activité des invités).
-- st : ok, ended (party finie : journal disponible, voir party_recap), none.
create or replace function public.party_host_poll(p_v bigint default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties;
begin
  p := zeste_party.mine();
  if p.id is null then return jsonb_build_object('st', 'none'); end if;
  if p.ended_at is not null then
    return jsonb_build_object('st', 'ended', 'id', p.id, 'start', zeste_party.epoch(p.started_at), 'end', zeste_party.epoch(p.ended_at));
  end if;
  if p_v is not null and p_v = p.v then return jsonb_build_object('st', 'ok', 'v', p.v); end if;
  return zeste_party.host_view(p);
end $$;

-- Cocher (p_on) ou décocher « Servi » sur des envies ou des verres. Décocher un verre servi sans envie l'efface ;
-- décocher une envie déjà redemandée par le même invité efface la plus ancienne.
create or replace function public.party_serve(p_ids bigint[], p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties; w record; t timestamptz := now();
begin
  if p_ids is null or cardinality(p_ids) > 200 then raise exception 'liste invalide'; end if;
  p := zeste_party.mine();
  if p.id is null or not zeste_party.live(p) then return jsonb_build_object('st', 'none'); end if;
  if p_on then
    update zeste_party.parties set v = v + 1 where id = p.id;
    update zeste_party.wishes set served_at = t where party_id = p.id and id = any(p_ids) and served_at is null;
  else
    update zeste_party.parties set v = v + 1 where id = p.id;
    for w in select id, wished_at from zeste_party.wishes where party_id = p.id and id = any(p_ids) and served_at is not null loop
      if w.wished_at is null then delete from zeste_party.wishes where id = w.id;
      else
        begin
          update zeste_party.wishes set served_at = null where id = w.id;
        exception when unique_violation then
          delete from zeste_party.wishes where id = w.id;
        end;
      end if;
    end loop;
  end if;
  select * into p from zeste_party.parties where id = p.id;
  return zeste_party.host_view(p);
end $$;

-- « Servi » depuis la fiche de l'hôte : p_n verres de la recette. Les invités choisis (« Pour qui ? ») voient leur envie
-- en attente cochée, ou reçoivent un verre ; les verres restants ne sont rattachés à personne.
create or replace function public.party_pour(p_recipe text, p_name text, p_n int, p_guests bigint[] default '{}')
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties; n text := zeste_party.clean(p_name, 60); gid bigint; k int := 0; t timestamptz := now();
begin
  if not zeste_party.recipe_ok(p_recipe) or n is null then raise exception 'recette invalide'; end if;
  if p_n is null or p_n < 1 or p_n > 30 or cardinality(coalesce(p_guests, '{}')) > 30 then raise exception 'nombre invalide'; end if;
  p := zeste_party.mine();
  if p.id is null or not zeste_party.live(p) then return jsonb_build_object('st', 'none'); end if;
  if (select count(*) from zeste_party.wishes where party_id = p.id) >= 3000 then raise exception 'trop de verres'; end if;
  for gid in select distinct g.id from zeste_party.guests g where g.party_id = p.id and g.gone is null and g.id = any(coalesce(p_guests, '{}')) loop
    exit when k >= p_n;
    update zeste_party.wishes set served_at = t where guest_id = gid and recipe = p_recipe and served_at is null;
    if not found then
      insert into zeste_party.wishes (party_id, guest_id, recipe, name, n, served_at) values (p.id, gid, p_recipe, n, 1, t);
    end if;
    k := k + 1;
  end loop;
  if p_n > k then
    insert into zeste_party.wishes (party_id, guest_id, recipe, name, n, served_at) values (p.id, null, p_recipe, n, p_n - k, t);
  end if;
  update zeste_party.parties set v = v + 1 where id = p.id returning * into p;
  return zeste_party.host_view(p);
end $$;

-- Retirer un invité : son secret ne donne plus accès qu'au message « retiré », ses envies en attente sont effacées.
create or replace function public.party_remove_guest(p_guest bigint)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties;
begin
  p := zeste_party.mine();
  if p.id is null or not zeste_party.live(p) then return jsonb_build_object('st', 'none'); end if;
  update zeste_party.guests set gone = 'removed' where id = p_guest and party_id = p.id and gone is distinct from 'removed';
  if found then
    delete from zeste_party.wishes where guest_id = p_guest and served_at is null;
    update zeste_party.parties set v = v + 1 where id = p.id returning * into p;
  end if;
  return zeste_party.host_view(p);
end $$;

-- Terminer la party maintenant.
create or replace function public.party_end()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties;
begin
  p := zeste_party.mine();
  if p.id is null then return jsonb_build_object('st', 'none'); end if;
  perform zeste_party.finish(p.id, now());
  return jsonb_build_object('st', 'ended', 'id', p.id);
end $$;

-- Journal complet (party en cours ou finie depuis moins de 48 h) : pour la fiche de la soirée.
create or replace function public.party_recap()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare p zeste_party.parties;
begin
  p := zeste_party.mine();
  if p.id is null then return jsonb_build_object('st', 'none'); end if;
  return jsonb_build_object(
    'st', 'ok', 'id', p.id, 'name', p.host_name, 'title', p.title, 'start', zeste_party.epoch(p.started_at),
    'end', zeste_party.epoch(coalesce(p.ended_at, now())), 'event', zeste_party.epoch(p.event_at), 'live', p.ended_at is null,
    'snap', p.snap,
    'guests', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'n', g.name, 'at', zeste_party.epoch(g.joined_at), 'gone', g.gone)
                 order by g.joined_at), '[]') from zeste_party.guests g where g.party_id = p.id),
    'list', (select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'g', w.guest_id, 'r', w.recipe, 'n', w.name, 'k', w.n,
               'w', zeste_party.epoch(w.wished_at), 's', zeste_party.epoch(w.served_at)) order by coalesce(w.wished_at, w.served_at), w.id), '[]')
             from zeste_party.wishes w where w.party_id = p.id));
end $$;

-- Effacer tout de suite une party finie (une fois la fiche de la soirée calculée par l'appli de l'hôte).
create or replace function public.party_forget()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  delete from zeste_party.parties where host_id = auth.uid() and ended_at is not null;
  return jsonb_build_object('st', 'none');
end $$;

-- 4. Fonctions des invités (sans compte : clé publique seule) ------------------------------------------------------------

-- Avant de rejoindre : qui reçoit, ce qui est partagé. Par le jeton du lien (p_token) ou le code court (p_code).
-- st : ok, unknown (code inconnu ou party finie), limit (trop d'essais), full (arrivées fermées ou party pleine).
create or replace function public.party_peek(p_token text default null, p_code text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare f record; c record;
begin
  f := zeste_party.find(p_token, p_code);
  if f.st <> 'ok' then return jsonb_build_object('st', f.st); end if;
  c := zeste_party.counts((f.party).id);
  return jsonb_build_object(
    'st', case when (f.party).open and c.here < 30 and c.total < 100 then 'ok' else 'full' end,
    'id', (f.party).id, 'name', (f.party).host_name, 'title', (f.party).title, 'wishes', (f.party).wishes, 'fmt', (f.party).fmt,
    'parts', (select coalesce(jsonb_agg(k order by k), '[]') from jsonb_object_keys((f.party).parts) k),
    'ends', zeste_party.epoch((f.party).ends_at), 'event', zeste_party.epoch((f.party).event_at));
end $$;

-- Rejoindre : prénom ou surnom (20 caractères), unique dans la party. Renvoie le secret de l'invité, à garder sur l'appareil.
-- st : ok, unknown, limit, full, name (prénom vide ou déjà pris).
create or replace function public.party_join(p_token text, p_code text, p_name text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare f record; p zeste_party.parties; c record; n text := zeste_party.clean(p_name, 20); s text := zeste_party.secret(); gid bigint;
begin
  f := zeste_party.find(p_token, p_code);
  if f.st <> 'ok' then return jsonb_build_object('st', f.st); end if;
  select * into p from zeste_party.parties where id = (f.party).id for update;
  if not zeste_party.live(p) then return jsonb_build_object('st', 'unknown'); end if;
  c := zeste_party.counts(p.id);
  if not p.open or c.here >= 30 or c.total >= 100 then return jsonb_build_object('st', 'full'); end if;
  if n is null or lower(n) = lower(p.host_name)
     or exists (select 1 from zeste_party.guests where party_id = p.id and gone is null and lower(name) = lower(n)) then
    return jsonb_build_object('st', 'name');
  end if;
  insert into zeste_party.guests (party_id, name, secret_hash) values (p.id, n, zeste_party.hash(s)) returning id into gid;
  update zeste_party.parties set v = v + 1 where id = p.id;
  return jsonb_build_object('st', 'ok', 'id', p.id, 'secret', s, 'name', n);
end $$;

-- Interrogation régulière d'un invité (toutes les 30 s, appli ouverte). p_v : dernière version reçue ; p_pv : empreintes
-- des parties de la vitrine déjà reçues. st : ok, ended (avec les verres servis), removed, left, unknown.
create or replace function public.party_poll(p_secret text, p_v bigint default null, p_pv jsonb default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare x record;
begin
  x := zeste_party.guest(p_secret, false);
  if (x.g).id is null or (x.p).id is null then return jsonb_build_object('st', 'unknown'); end if;
  if (x.g).gone is not null then return jsonb_build_object('st', (x.g).gone); end if;
  if (x.p).ended_at is not null then return jsonb_build_object('st', 'ended', 'served', zeste_party.served((x.p).id)); end if;
  -- Dernière activité, écrite au plus toutes les 2 minutes.
  update zeste_party.guests set seen_at = now() where id = (x.g).id and seen_at < now() - interval '2 minutes';
  return zeste_party.guest_view(x.p, (x.g).id, p_v, p_pv);
end $$;

-- Poser (p_on) ou retirer une envie. 5 envies en attente au plus par invité. Renvoie la liste à jour (comme party_poll, sans la vitrine).
-- st : ok, off (envies désactivées par l'hôte), limit, ended, removed, left, unknown.
create or replace function public.party_wish(p_secret text, p_recipe text, p_name text, p_on boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare x record; n text := zeste_party.clean(p_name, 60); p zeste_party.parties;
begin
  if not zeste_party.recipe_ok(p_recipe) or n is null then raise exception 'recette invalide'; end if;
  x := zeste_party.guest(p_secret, true);
  if (x.g).id is null or (x.p).id is null then return jsonb_build_object('st', 'unknown'); end if;
  if (x.g).gone is not null then return jsonb_build_object('st', (x.g).gone); end if;
  p := x.p;
  if p.ended_at is not null then return jsonb_build_object('st', 'ended', 'served', zeste_party.served(p.id)); end if;
  if p_on then
    if not p.wishes then return jsonb_build_object('st', 'off'); end if;
    if not exists (select 1 from zeste_party.wishes where guest_id = (x.g).id and recipe = p_recipe and served_at is null) then
      if (select count(*) from zeste_party.wishes where guest_id = (x.g).id and served_at is null) >= 5 then
        return jsonb_build_object('st', 'limit');
      end if;
      insert into zeste_party.wishes (party_id, guest_id, recipe, name, wished_at) values (p.id, (x.g).id, p_recipe, n, now());
      update zeste_party.parties set v = v + 1 where id = p.id returning * into p;
    end if;
  else
    delete from zeste_party.wishes where guest_id = (x.g).id and recipe = p_recipe and served_at is null;
    if found then update zeste_party.parties set v = v + 1 where id = p.id returning * into p; end if;
  end if;
  update zeste_party.guests set seen_at = now() where id = (x.g).id and seen_at < now() - interval '2 minutes';
  return zeste_party.guest_view(p, (x.g).id, null, p.part_v);
end $$;

-- Quitter la party : les envies en attente sont effacées, les verres servis restent dans le journal de l'hôte.
create or replace function public.party_leave(p_secret text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare x record;
begin
  x := zeste_party.guest(p_secret, true);
  if (x.g).id is null or (x.p).id is null then return jsonb_build_object('st', 'unknown'); end if;
  if (x.g).gone is not null then return jsonb_build_object('st', (x.g).gone); end if;
  if (x.p).ended_at is null then
    update zeste_party.guests set gone = 'left' where id = (x.g).id;
    delete from zeste_party.wishes where guest_id = (x.g).id and served_at is null;
    update zeste_party.parties set v = v + 1 where id = (x.p).id;
  end if;
  return jsonb_build_object('st', 'left');
end $$;

-- 5. Droits : retirés à tous, puis donnés fonction par fonction --------------------------------------------------------

revoke all on function public.party_start(text, bigint, bigint, boolean, int, jsonb, jsonb, text) from public, anon, authenticated;
revoke all on function public.party_publish(jsonb, int) from public, anon, authenticated;
revoke all on function public.party_set(jsonb) from public, anon, authenticated;
revoke all on function public.party_host_poll(bigint) from public, anon, authenticated;
revoke all on function public.party_serve(bigint[], boolean) from public, anon, authenticated;
revoke all on function public.party_pour(text, text, int, bigint[]) from public, anon, authenticated;
revoke all on function public.party_remove_guest(bigint) from public, anon, authenticated;
revoke all on function public.party_end() from public, anon, authenticated;
revoke all on function public.party_recap() from public, anon, authenticated;
revoke all on function public.party_forget() from public, anon, authenticated;
revoke all on function public.party_peek(text, text) from public, anon, authenticated;
revoke all on function public.party_join(text, text, text) from public, anon, authenticated;
revoke all on function public.party_poll(text, bigint, jsonb) from public, anon, authenticated;
revoke all on function public.party_wish(text, text, text, boolean) from public, anon, authenticated;
revoke all on function public.party_leave(text) from public, anon, authenticated;

grant execute on function public.party_start(text, bigint, bigint, boolean, int, jsonb, jsonb, text) to authenticated;
grant execute on function public.party_publish(jsonb, int) to authenticated;
grant execute on function public.party_set(jsonb) to authenticated;
grant execute on function public.party_host_poll(bigint) to authenticated;
grant execute on function public.party_serve(bigint[], boolean) to authenticated;
grant execute on function public.party_pour(text, text, int, bigint[]) to authenticated;
grant execute on function public.party_remove_guest(bigint) to authenticated;
grant execute on function public.party_end() to authenticated;
grant execute on function public.party_recap() to authenticated;
grant execute on function public.party_forget() to authenticated;
-- Les invités appellent avec la clé publique (rôle anon) ; un invité connecté à son compte aussi, pour que son compte
-- ne soit jamais relié à la party. authenticated reste autorisé par sécurité.
grant execute on function public.party_peek(text, text) to anon, authenticated;
grant execute on function public.party_join(text, text, text) to anon, authenticated;
grant execute on function public.party_poll(text, bigint, jsonb) to anon, authenticated;
grant execute on function public.party_wish(text, text, text, boolean) to anon, authenticated;
grant execute on function public.party_leave(text) to anon, authenticated;

-- 6. Nettoyage automatique (pg_cron) ------------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('zeste-party-menage', '7 * * * *', 'select zeste_party.gc()');
  else
    raise notice 'pg_cron n''est pas activé : activer l''extension (Database › Extensions) puis relancer ce script pour le nettoyage automatique.';
  end if;
end $$;
