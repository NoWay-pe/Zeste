-- Zeste 1.0 : nom affiché, publication des créations pour tous (modération avant publication), signalements, rôle « modérateur ».
-- À lancer une fois dans Supabase › SQL Editor, après catalogue.sql, comptes.sql et securite.sql. Peut être relancé sans risque.
--
-- Le parcours (décisions de Noé, doc « Zeste 1.0 », questions 15 à 29 et 54 à 58) :
--   1. Le créateur choisit un nom affiché (profiles.public_name, 2 à 30 caractères, mots réservés refusés). Jamais l'e-mail.
--   2. « Publier pour tous » : community_submit() enregistre une demande (community_requests), avec la certification « la recette et
--      sa photo sont de moi, ou je peux les partager » et la licence accordée à Zeste seulement (consent_at). 5 demandes en attente
--      au plus par compte, 300 Ko par recette.
--   3. Un modérateur (ou l'admin) valide, demande une correction ou refuse avec un motif : community_decide(). Validée, la recette entre
--      dans community_recipes, lisible par tous, « Création de <nom> ». Sa photo est d'abord copiée par l'appli du modérateur dans
--      l'espace public « photos », dossier communaute/.
--   4. Une modification repasse par la file ; la version validée reste en ligne en attendant.
--   5. Le retrait se demande avec un motif (community_remove_request) ; la modération accepte ou refuse.
--   6. « Signaler » (community_report) : au 3e signalement de comptes différents, la recette est masquée en attendant la décision.
--   7. À la suppression du compte, les recettes publiées restent, sans nom : « Création d'un ancien membre ». Les demandes partent.
-- Les signalements et les demandes traitées sont effacés au bout d'un an (pg_cron, community_gc).
--
-- Avertissements de l'Advisor voulus (0029, fonction security definer appelable avec un compte) : is_moderator(), community_submit(),
-- community_cancel(), community_remove_request(), community_report(), community_decide(), community_moderate(), community_reset_name().
-- Elles vérifient elles-mêmes qui appelle ; aucune n'est appelable sans compte. Info 0008 voulue : public.moderators sans règle RLS
-- (personne ne la lit par l'API ; seules les fonctions ci-dessus la consultent).

-- 1. Modérateurs -------------------------------------------------------------------------------------------------------------
-- Un modérateur valide, refuse et traite les signalements, sans toucher au catalogue officiel. L'admin a aussi ce rôle.
-- Nommer un modérateur (SQL Editor) : insert into public.moderators (user_id) select id from auth.users where email = '…';
create table if not exists public.moderators (
  user_id uuid primary key references auth.users on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.moderators enable row level security;
revoke all on public.moderators from public, anon, authenticated;

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.moderators where user_id = (select auth.uid())) or public.is_admin()
$$;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated;

-- 2. Nom affiché ----------------------------------------------------------------------------------------------------------------
-- 2 à 30 caractères, sans espace au bord ni double espace, sans caractère de contrôle ni chevron, et sans mot réservé
-- (Zeste, admin…, modérat…, support, officiel…), accents et majuscules confondus. Les noms ne sont pas uniques : l'identifiant fait le lien.
create or replace function public.name_ok(p text) returns boolean
language sql immutable set search_path = '' as $$
  select p is not null and char_length(p) between 2 and 30 and p = btrim(p) and p !~ '\s\s' and p !~ '[[:cntrl:]<>]'
    and translate(lower(p), 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿœæ', 'aaaaaaceeeeiiiinooooouuuuyyoa')
        !~ '\m(zeste|admin[a-z]*|moderat[a-z]*|support|officiel[a-z]*|staff)\M'
$$;

alter table public.profiles add column if not exists public_name text;
alter table public.profiles add column if not exists verified boolean not null default false; -- badge « vérifié », plus tard
alter table public.profiles drop constraint if exists profiles_public_name_ok;
alter table public.profiles add constraint profiles_public_name_ok check (public_name is null or public.name_ok(public_name));
-- Le compte modifie son nom, sa vitrine de party et ses réglages ; jamais « verified ».
revoke update on public.profiles from authenticated;
do $$
declare c text;
begin
  foreach c in array array['display_name', 'privacy', 'public_name', 'trends', 'updated_at'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = c) then
      execute format('grant update (%I) on public.profiles to authenticated', c);
    end if;
  end loop;
end $$;

-- 3. Recettes publiées : lisibles par tous (sauf masquées) --------------------------------------------------------------------
create table if not exists public.community_recipes (
  id text primary key check (id ~ '^cm-[a-z0-9]{10}$'),
  author uuid references auth.users on delete set null,
  author_name text,                     -- copie du nom affiché : effacée avec le compte ou par la modération
  data jsonb not null,
  hidden boolean not null default false, -- masquée (3 signalements, ou par la modération)
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists community_recipes_author_idx on public.community_recipes (author);
alter table public.community_recipes enable row level security;
drop policy if exists "communauté : lecture publique" on public.community_recipes;
create policy "communauté : lecture publique" on public.community_recipes for select to anon using (not hidden);
drop policy if exists "communauté : lecture avec un compte" on public.community_recipes;
create policy "communauté : lecture avec un compte" on public.community_recipes for select to authenticated
  using (not hidden or author = (select auth.uid()) or (select public.is_moderator()));
revoke all on public.community_recipes from public, anon, authenticated;
grant select on public.community_recipes to anon, authenticated;

-- Le nom suit le profil ; un compte supprimé laisse la recette sans nom. La date change aussi : l'empreinte du catalogue
-- (dernière date et nombre de recettes visibles) fait alors relire les recettes par les appareils.
create or replace function public.community_name_sync() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.public_name is distinct from old.public_name then
    update public.community_recipes set author_name = new.public_name, updated_at = now() where author = new.id;
  end if;
  return new;
end $$;
revoke all on function public.community_name_sync() from public, anon, authenticated;
drop trigger if exists community_name_sync on public.profiles;
create trigger community_name_sync after update of public_name on public.profiles for each row execute function public.community_name_sync();

create or replace function public.community_orphan() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.author is null then new.author_name := null; new.updated_at := now(); end if;
  return new;
end $$;
revoke all on function public.community_orphan() from public, anon, authenticated;
drop trigger if exists community_orphan on public.community_recipes;
create trigger community_orphan before update of author on public.community_recipes for each row execute function public.community_orphan();

-- Créateurs : comptes qui ont au moins une recette publiée visible, avec leur nom affiché (future page « barman », #/barman/<id>).
-- Vue « security invoker » : elle applique les règles de community_recipes de celui qui la lit, sans droit de plus.
create or replace view public.creators with (security_invoker = true) as
  select distinct author as id, author_name as name from public.community_recipes where author is not null and author_name is not null;
revoke all on public.creators from public, anon, authenticated;
grant select on public.creators to anon, authenticated;

-- 4. Demandes (publier, modifier, retirer) : lues par leur auteur et par la modération --------------------------------------
create table if not exists public.community_requests (
  id bigint generated always as identity primary key,
  author uuid not null references auth.users on delete cascade,
  recipe_id text not null check (recipe_id ~ '^cm-[a-z0-9]{10}$'),
  kind text not null check (kind in ('publish', 'update', 'remove')),
  state text not null default 'pending' check (state in ('pending', 'accepted', 'changes', 'refused', 'cancelled')),
  data jsonb,                 -- recette proposée (publier, modifier)
  note text check (char_length(note) <= 1000),  -- motif du créateur (retirer)
  consent_at timestamptz,     -- certification et licence accordée à Zeste (publier, modifier)
  code text check (code in ('photo', 'incomplete', 'doublon', 'inapproprie', 'correction', 'droits', 'personnel', 'autre')),
  answer text check (char_length(answer) <= 1000), -- réponse de la modération
  author_name text,           -- nom affiché au moment de la demande (pour la modération, qui ne lit pas les profils)
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users on delete set null
);
alter table public.community_requests add column if not exists author_name text;
create index if not exists community_requests_author_idx on public.community_requests (author);
create index if not exists community_requests_pending_idx on public.community_requests (created_at) where state = 'pending';
create index if not exists community_requests_recipe_idx on public.community_requests (recipe_id);
create index if not exists community_requests_decided_by_idx on public.community_requests (decided_by);
alter table public.community_requests enable row level security;
drop policy if exists "demandes : auteur et modération" on public.community_requests;
create policy "demandes : auteur et modération" on public.community_requests for select to authenticated
  using (author = (select auth.uid()) or (select public.is_moderator()));
revoke all on public.community_requests from public, anon, authenticated;
grant select on public.community_requests to authenticated;

-- 5. Signalements : lus par la modération seulement ---------------------------------------------------------------------------
create table if not exists public.community_reports (
  id bigint generated always as identity primary key,
  recipe_id text not null references public.community_recipes on delete cascade,
  reporter uuid references auth.users on delete set null,
  reason text not null check (reason in ('photo', 'texte', 'dangereuse', 'usurpation', 'autre')),
  note text check (char_length(note) <= 500),
  state text not null default 'open' check (state in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create unique index if not exists community_reports_once on public.community_reports (recipe_id, reporter);
create index if not exists community_reports_reporter_idx on public.community_reports (reporter, created_at);
alter table public.community_reports enable row level security;
drop policy if exists "signalements : modération" on public.community_reports;
create policy "signalements : modération" on public.community_reports for select to authenticated using ((select public.is_moderator()));
revoke all on public.community_reports from public, anon, authenticated;
grant select on public.community_reports to authenticated;

-- 6. Fonctions ---------------------------------------------------------------------------------------------------------------
-- Recette proposée : un objet avec un nom (2 à 80 caractères), 1 à 30 ingrédients, 30 étapes au plus, 300 Ko au plus. Sa photo,
-- s'il y en a une, est dans le dossier du compte (user-photos/<compte>/) ou déjà dans l'espace public de la communauté.
create or replace function public.community_data_ok(d jsonb, uid uuid) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(d) = 'object'
    and jsonb_typeof(d -> 'name') = 'string' and char_length(btrim(d ->> 'name')) between 2 and 80
    and jsonb_typeof(d -> 'ings') = 'array' and jsonb_array_length(d -> 'ings') between 1 and 30
    and coalesce(jsonb_typeof(d -> 'steps'), 'array') = 'array' and coalesce(jsonb_array_length(d -> 'steps'), 0) <= 30
    and octet_length(d::text) <= 300 * 1024
    and (coalesce(d ->> 'photo', '') = ''
      or (d ->> 'photo') ~ ('/storage/v1/object/public/user-photos/' || uid::text || '/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$')
      or (d ->> 'photo') ~ '/storage/v1/object/public/photos/communaute/cm-[a-z0-9]{10}(-[0-9]+)?\.(jpe?g|png|webp)$')
$$;
revoke all on function public.community_data_ok(jsonb, uuid) from public, anon, authenticated;

-- Publier (p_recipe vide) ou modifier une recette publiée, ou corriger une demande. Remplace une demande en attente pour la même recette.
create or replace function public.community_submit(p_data jsonb, p_consent boolean, p_recipe text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); rid text := p_recipe; k text; req bigint;
begin
  if uid is null then raise exception 'non connecté'; end if;
  if p_consent is not true then raise exception 'certification requise'; end if;
  if (select public_name from public.profiles where id = uid) is null then raise exception 'nom affiché requis'; end if;
  if not public.community_data_ok(p_data, uid) then raise exception 'recette invalide'; end if;
  if rid is null then
    k := 'publish'; rid := 'cm-' || substr(md5(gen_random_uuid()::text), 1, 10);
  elsif exists (select 1 from public.community_recipes where id = rid and author = uid) then
    k := 'update';
  elsif exists (select 1 from public.community_requests where recipe_id = rid and author = uid and kind = 'publish') then
    k := 'publish'; -- correction d'une demande pas encore publiée
  else
    raise exception 'recette introuvable';
  end if;
  update public.community_requests set data = p_data, consent_at = now(), created_at = now(),
      author_name = (select public_name from public.profiles where id = uid)
    where author = uid and recipe_id = rid and state = 'pending' and kind in ('publish', 'update') returning id into req;
  if req is null then
    if (select count(*) from public.community_requests where author = uid and state = 'pending') >= 5 then
      raise exception 'trop de demandes en attente';
    end if;
    insert into public.community_requests (author, recipe_id, kind, data, consent_at, author_name)
      values (uid, rid, k, p_data, now(), (select public_name from public.profiles where id = uid)) returning id into req;
  end if;
  return jsonb_build_object('id', req, 'recipe', rid, 'kind', k);
end $$;

-- Annuler sa propre demande en attente.
create or replace function public.community_cancel(p_id bigint) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  update public.community_requests set state = 'cancelled', decided_at = now()
    where id = p_id and author = (select auth.uid()) and state = 'pending';
  return found;
end $$;

-- Demander le retrait d'une recette publiée, avec un motif (10 caractères au moins).
create or replace function public.community_remove_request(p_recipe text, p_note text) returns bigint
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); req bigint;
begin
  if uid is null then raise exception 'non connecté'; end if;
  if not exists (select 1 from public.community_recipes where id = p_recipe and author = uid) then raise exception 'recette introuvable'; end if;
  if char_length(btrim(coalesce(p_note, ''))) not between 10 and 1000 then raise exception 'motif requis'; end if;
  if exists (select 1 from public.community_requests where recipe_id = p_recipe and kind = 'remove' and state = 'pending') then
    raise exception 'demande déjà en cours';
  end if;
  insert into public.community_requests (author, recipe_id, kind, note, author_name)
    values (uid, p_recipe, 'remove', btrim(p_note), (select public_name from public.profiles where id = uid)) returning id into req;
  return req;
end $$;

-- Signaler une recette publiée (avec un compte). Une fois par compte et par recette, 20 par jour au plus.
-- Au 3e signalement ouvert de comptes différents, la recette est masquée en attendant la décision.
create or replace function public.community_report(p_recipe text, p_reason text, p_note text default null) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then raise exception 'non connecté'; end if;
  if not exists (select 1 from public.community_recipes where id = p_recipe and not hidden) then raise exception 'recette introuvable'; end if;
  if (select count(*) from public.community_reports where reporter = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'trop de signalements aujourd''hui';
  end if;
  insert into public.community_reports (recipe_id, reporter, reason, note) values (p_recipe, uid, p_reason, nullif(btrim(coalesce(p_note, '')), ''))
    on conflict (recipe_id, reporter) do nothing;
  if not found then raise exception 'déjà signalée'; end if;
  select count(distinct reporter) into n from public.community_reports where recipe_id = p_recipe and state = 'open';
  if n >= 3 then update public.community_recipes set hidden = true where id = p_recipe; end if;
  return jsonb_build_object('hidden', n >= 3);
end $$;

-- Décision de la modération sur une demande : accept, changes (correction demandée) ou refuse, avec un motif sauf pour accept.
-- Une recette avec une photo hors de l'espace public de la communauté demande p_photo : l'adresse où l'appli l'a copiée.
create or replace function public.community_decide(p_id bigint, p_decision text, p_code text default null, p_answer text default null, p_photo text default null)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare r public.community_requests; d jsonb; nm text; pub constant text := '/storage/v1/object/public/photos/communaute/';
begin
  if not public.is_moderator() then raise exception 'réservé à la modération'; end if;
  select * into r from public.community_requests where id = p_id and state = 'pending' for update;
  if not found then raise exception 'demande introuvable'; end if;
  if p_decision not in ('accept', 'changes', 'refuse') then raise exception 'décision inconnue'; end if;
  if p_decision <> 'accept' and p_code is null then raise exception 'motif requis'; end if;
  if p_decision = 'accept' then
    if r.kind = 'remove' then
      delete from public.community_recipes where id = r.recipe_id;
    else
      d := r.data;
      if p_photo is not null then
        if p_photo !~ (pub || r.recipe_id || '(-[0-9]+)?\.(jpe?g|png|webp)$') then raise exception 'adresse de photo refusée'; end if;
        d := jsonb_set(d, '{photo}', to_jsonb(p_photo));
      elsif coalesce(d ->> 'photo', '') <> '' and position(pub in d ->> 'photo') = 0 then
        raise exception 'photo à copier dans l''espace public';
      end if;
      select public_name into nm from public.profiles where id = r.author;
      insert into public.community_recipes (id, author, author_name, data) values (r.recipe_id, r.author, nm, d)
        on conflict (id) do update set data = excluded.data, author_name = excluded.author_name, updated_at = now();
    end if;
  end if;
  update public.community_requests set state = case p_decision when 'accept' then 'accepted' when 'changes' then 'changes' else 'refused' end,
    code = p_code, answer = nullif(btrim(coalesce(p_answer, '')), ''), decided_at = now(), decided_by = (select auth.uid())
    where id = p_id;
  return jsonb_build_object('state', case p_decision when 'accept' then 'accepted' when 'changes' then 'changes' else 'refused' end, 'recipe', r.recipe_id);
end $$;

-- Action de la modération sur une recette publiée : hide (masquer), show (remettre et classer les signalements),
-- close (classer les signalements), remove (retirer du catalogue).
create or replace function public.community_moderate(p_recipe text, p_action text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'réservé à la modération'; end if;
  if p_action = 'hide' then update public.community_recipes set hidden = true where id = p_recipe;
  elsif p_action = 'show' then
    update public.community_reports set state = 'closed' where recipe_id = p_recipe and state = 'open';
    update public.community_recipes set hidden = false where id = p_recipe;
  elsif p_action = 'close' then update public.community_reports set state = 'closed' where recipe_id = p_recipe and state = 'open';
  elsif p_action = 'remove' then delete from public.community_recipes where id = p_recipe;
  else raise exception 'action inconnue';
  end if;
  return found;
end $$;

-- Remettre à zéro un nom affiché choquant (le compte devra en choisir un autre pour publier).
create or replace function public.community_reset_name(p_user uuid) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.is_moderator() then raise exception 'réservé à la modération'; end if;
  update public.profiles set public_name = null where id = p_user;
  return found;
end $$;

do $$
declare f text;
begin
  foreach f in array array['community_submit(jsonb, boolean, text)', 'community_cancel(bigint)', 'community_remove_request(text, text)',
    'community_report(text, text, text)', 'community_decide(bigint, text, text, text, text)', 'community_moderate(text, text)', 'community_reset_name(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 7. Photos des recettes publiées : copiées par la modération dans l'espace public « photos », dossier communaute/ -------------
drop policy if exists "photos communauté : ajout modération" on storage.objects;
create policy "photos communauté : ajout modération" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'communaute' and (select public.is_moderator()));
drop policy if exists "photos communauté : lecture modération" on storage.objects;
create policy "photos communauté : lecture modération" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'communaute' and (select public.is_moderator()));
drop policy if exists "photos communauté : remplacement modération" on storage.objects;
create policy "photos communauté : remplacement modération" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'communaute' and (select public.is_moderator()));
drop policy if exists "photos communauté : suppression modération" on storage.objects;
create policy "photos communauté : suppression modération" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = 'communaute' and (select public.is_moderator()));

-- 8. Ménage : signalements et demandes traitées effacés au bout d'un an --------------------------------------------------------
create or replace function public.community_gc() returns void
language sql volatile security definer set search_path = '' as $$
  delete from public.community_reports where created_at < now() - interval '1 year';
  delete from public.community_requests where state <> 'pending' and coalesce(decided_at, created_at) < now() - interval '1 year';
$$;
revoke all on function public.community_gc() from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('zeste-communaute-menage', '23 4 * * *', 'select public.community_gc()');
  else
    raise notice 'pg_cron n''est pas activé : le ménage des signalements ne sera pas planifié.';
  end if;
end $$;
