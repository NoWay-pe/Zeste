-- Zeste : catalogue en ligne (recettes, ingrédients, préparations, collections), admins et photos du catalogue.
-- Référence de ce qui tourne dans Supabase : ces objets avaient été créés à la main, ce script les décrit à l'identique
-- (relevé du 10 décembre 2026) et peut être relancé sans risque. À lancer en premier sur une base neuve, avant comptes.sql.
-- Lecture publique ; écriture réservée aux comptes listés dans public.admins (règles RLS et is_admin()).

-- 1. Tables du catalogue. updated_at sert d'empreinte à l'appli : elle ne retélécharge une table que si elle a changé.
create table if not exists public.ingredients (
  id text primary key,
  name text not null,
  base text,
  family text,
  subfamily text,
  abv numeric,
  position integer,
  retired boolean not null default false,
  updated_at timestamptz not null default now()
);
-- Durée de conservation après ouverture (anti-gaspi, conservation.sql).
alter table public.ingredients add column if not exists keep_days smallint;
do $$ begin
  alter table public.ingredients add constraint ingredients_keep_days_check check (keep_days is null or (keep_days >= 1 and keep_days <= 365));
exception when duplicate_object then null; end $$;

create table if not exists public.recipes (
  id text primary key,
  name text not null,
  data jsonb not null default '{}',
  position integer,
  retired boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.preps (
  id text primary key,
  data jsonb not null default '{}',
  position integer,
  retired boolean not null default false,
  updated_at timestamptz not null default now()
);
create table if not exists public.collections (
  id text primary key,
  data jsonb not null default '{}',
  position integer,
  retired boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Date de modification tenue par la base, quelle que soit la valeur envoyée.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;
-- Une fonction de déclencheur n'a pas à être appelable par l'API (le droit n'est vérifié qu'à la création du déclencheur).
revoke all on function public.touch_updated_at() from public, anon, authenticated;
do $$
declare t text;
begin
  foreach t in array array['ingredients', 'recipes', 'preps', 'collections'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- 2. Admins : un compte Zeste ordinaire, listé ici à la main (SQL Editor). Personne ne lit la table par l'API :
--    seule is_admin() la consulte. Ajouter un admin : insert into public.admins (user_id) values ('<id du compte>');
create table if not exists public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from public, anon, authenticated;

-- security definer : lit public.admins, que l'appelant ne peut pas lire. Ne renvoie que « ce compte est-il admin ? ».
-- Appelée par l'appli après la connexion, et par les règles d'écriture ci-dessous (toutes réservées à authenticated).
-- Sans compte, elle répondrait toujours non : le droit est retiré aux visiteurs (avertissement 0028 de l'Advisor).
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- 3. Règles : lecture par tous, écriture par les admins. (select is_admin()) est calculé une fois par requête, pas par ligne.
do $$
declare t text;
begin
  foreach t in array array['ingredients', 'recipes', 'preps', 'collections'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "lecture publique" on public.%I', t);
    execute format('create policy "lecture publique" on public.%I for select to anon, authenticated using (true)', t);
    execute format('drop policy if exists "admin insert" on public.%I', t);
    execute format('create policy "admin insert" on public.%I for insert to authenticated with check ((select public.is_admin()))', t);
    execute format('drop policy if exists "admin update" on public.%I', t);
    execute format('create policy "admin update" on public.%I for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('drop policy if exists "admin delete" on public.%I', t);
    execute format('create policy "admin delete" on public.%I for delete to authenticated using ((select public.is_admin()))', t);
    -- Droits de table au plus juste (les règles décident ensuite ligne par ligne) : lecture pour tous, écriture pour les comptes.
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- 4. Photos du catalogue : espace public « photos » (lecture par l'adresse publique, sans lister le dossier), 1 Mo au plus.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "photos : ajout admin" on storage.objects;
create policy "photos : ajout admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (select public.is_admin()));
drop policy if exists "photos : lecture admin" on storage.objects;
create policy "photos : lecture admin" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (select public.is_admin()));
drop policy if exists "photos : remplacement admin" on storage.objects;
create policy "photos : remplacement admin" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (select public.is_admin()));
drop policy if exists "photos : suppression admin" on storage.objects;
create policy "photos : suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (select public.is_admin()));
