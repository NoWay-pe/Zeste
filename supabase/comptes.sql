-- Zeste : comptes utilisateurs et synchronisation des données perso.
-- À lancer une fois dans Supabase › SQL Editor (le script peut être relancé sans risque).

-- 1. Profil : un par compte. Les réglages de confidentialité serviront à la « Zeste party »
--    (ce que les invités verront : bar, listes, notes publiques, étoiles). Rien n'est partagé pour l'instant.
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  privacy jsonb not null default '{"bar": true, "lists": true, "ratings": true, "notes": "public"}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
drop policy if exists "profil : lecture par son propriétaire" on public.profiles;
create policy "profil : lecture par son propriétaire" on public.profiles for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profil : modification par son propriétaire" on public.profiles;
create policy "profil : modification par son propriétaire" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Droits de table au plus juste : rien sans compte ; avec un compte, lire et modifier (les règles limitent à son propre profil).
revoke all on public.profiles from public, anon, authenticated;
grant select on public.profiles to authenticated;
-- Modification : seulement les colonnes que le compte peut changer (jamais « verified », voir communaute.sql).
do $$
declare c text;
begin
  foreach c in array array['display_name', 'privacy', 'public_name', 'trends', 'updated_at'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = c) then
      execute format('grant update (%I) on public.profiles to authenticated', c);
    end if;
  end loop;
end $$;

-- Profil créé automatiquement à l'inscription.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
-- Appelée seulement par le déclencheur : personne ne doit pouvoir l'appeler par l'API (avertissements 0028 et 0029 de l'Advisor).
revoke all on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
insert into public.profiles (id) select id from auth.users on conflict do nothing;

-- 2. Données perso : une ligne par compte et par section (bar, listes, notes…).
--    Le contenu est le JSON de la section, tel que l'appli le range sur l'appareil.
--    Une section par ligne : la party pourra n'ouvrir aux invités que les sections autorisées.
create table if not exists public.user_data (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  section text not null constraint user_data_section_check check (section in ('bar', 'ings', 'lists', 'ratings', 'notes', 'recipes', 'preps', 'collections', 'shop', 'prefs', 'carnet')),
  data jsonb not null,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (user_id, section)
);
alter table public.user_data enable row level security;
drop policy if exists "données : lecture par leur propriétaire" on public.user_data;
create policy "données : lecture par leur propriétaire" on public.user_data for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "données : ajout par leur propriétaire" on public.user_data;
create policy "données : ajout par leur propriétaire" on public.user_data for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "données : modification par leur propriétaire" on public.user_data;
create policy "données : modification par leur propriétaire" on public.user_data for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "données : suppression par leur propriétaire" on public.user_data;
create policy "données : suppression par leur propriétaire" on public.user_data for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.user_data from public, anon, authenticated;
grant select, insert, update, delete on public.user_data to authenticated;

-- Écriture d'une section si elle n'a pas changé entre-temps sur un autre appareil.
-- p_expected : date de la version lue (null si la section n'existait pas). Renvoie la nouvelle date, ou null en cas de conflit
-- (l'appli relit alors la section, fusionne et réessaie). Les droits restent ceux du compte (security invoker, règles RLS).
create or replace function public.user_data_put(p_section text, p_data jsonb, p_expected timestamptz)
returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare v timestamptz;
begin
  if auth.uid() is null then raise exception 'non connecté'; end if;
  if p_expected is null then
    insert into public.user_data (user_id, section, data) values (auth.uid(), p_section, p_data)
    on conflict do nothing returning updated_at into v;
  else
    update public.user_data set data = p_data, updated_at = clock_timestamp()
    where user_id = auth.uid() and section = p_section and updated_at = p_expected
    returning updated_at into v;
  end if;
  return v;
end $$;
revoke all on function public.user_data_put(text, jsonb, timestamptz) from public, anon;
grant execute on function public.user_data_put(text, jsonb, timestamptz) to authenticated;

-- 3. Photos des créations : espace de stockage « user-photos ».
--    Chaque compte n'écrit que dans son dossier (<id du compte>/…). Les fichiers ont un nom aléatoire et sont lus
--    par leur adresse publique, comme les photos du catalogue (l'appli peut ainsi les garder hors ligne). Personne ne peut lister le dossier.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('user-photos', 'user-photos', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "photos perso : ajout dans son dossier" on storage.objects;
create policy "photos perso : ajout dans son dossier" on storage.objects for insert to authenticated
  with check (bucket_id = 'user-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "photos perso : suppression dans son dossier" on storage.objects;
create policy "photos perso : suppression dans son dossier" on storage.objects for delete to authenticated
  using (bucket_id = 'user-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
