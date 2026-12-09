-- Zeste : suppression du compte par son propriétaire, confirmée par un code reçu par e-mail.
-- À lancer une fois dans Supabase › SQL Editor (après comptes.sql et party.sql). Le script peut être relancé.
--
-- Déroulé dans l'appli (Données › Compte › Supprimer le compte) :
--   1. l'appli demande un code à Supabase Auth (POST /auth/v1/otp, sans création de compte) : l'e-mail « Magic Link » part avec le code ;
--   2. le code saisi ouvre une nouvelle session (POST /auth/v1/verify) dont le jeton porte la preuve : amr = otp, avec l'heure ;
--   3. avec ce jeton, l'appli efface les photos du compte (API Storage), puis appelle delete_my_account().
-- La fonction refuse tout jeton sans code e-mail validé dans les 15 dernières minutes : une session volée ou restée ouverte
-- sur un appareil ne suffit pas. La suppression du compte efface en cascade profiles, user_data et une party en cours.

-- Photos : le compte peut lister son propre dossier (nécessaire à l'API Storage pour supprimer des fichiers).
drop policy if exists "photos perso : lecture de son dossier" on storage.objects;
create policy "photos perso : lecture de son dossier" on storage.objects for select to authenticated
  using (bucket_id = 'user-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- st : ok (compte supprimé) ; photos (des fichiers restent dans user-photos : names, à effacer par l'API Storage, puis rappeler).
create or replace function public.delete_my_account()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); amr jsonb := auth.jwt() -> 'amr'; names jsonb;
begin
  if uid is null then raise exception 'non connecté'; end if;
  if jsonb_typeof(amr) is distinct from 'array' or not exists (
    select 1 from jsonb_array_elements(amr) a
    where a ->> 'method' in ('otp', 'magiclink') and (a ->> 'timestamp') ~ '^[0-9]{1,12}$'
      and (a ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - 900)
  then raise exception 'confirmation par e-mail requise'; end if;
  select jsonb_agg(o.name) into names from (
    select name from storage.objects where bucket_id = 'user-photos' and (storage.foldername(name))[1] = uid::text limit 1000) o;
  if names is not null then return jsonb_build_object('st', 'photos', 'names', names); end if;
  -- Fichiers d'autres espaces (photos du catalogue envoyées par un admin) : ils restent, sans propriétaire.
  begin update storage.objects set owner = null where owner = uid; exception when others then null; end;
  begin update storage.objects set owner_id = null where owner_id = uid::text; exception when others then null; end;
  delete from auth.users where id = uid;
  return jsonb_build_object('st', 'ok');
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
