-- Zeste 1.0 : espace privé « photos-revue » pour les photos du catalogue dont la licence n'est pas validée.
-- À la 1.0, ces photos quittent le site public (dossier photos/ du dépôt). Copiées avant dans cet espace (bouton du panneau
-- « Photos avant la 1.0 », dans Données, en mode admin), elles restent visibles par les admins seuls, le temps de les remplacer.
-- Espace privé : pas d'adresse publique ; lecture, ajout, remplacement et suppression par les admins (is_admin(), catalogue.sql).
-- À lancer une fois dans Supabase › SQL Editor, après catalogue.sql. Peut être relancé sans risque.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-revue', 'photos-revue', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "photos à revoir : lecture admin" on storage.objects;
create policy "photos à revoir : lecture admin" on storage.objects for select to authenticated
  using (bucket_id = 'photos-revue' and (select public.is_admin()));
drop policy if exists "photos à revoir : ajout admin" on storage.objects;
create policy "photos à revoir : ajout admin" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos-revue' and (select public.is_admin()));
drop policy if exists "photos à revoir : remplacement admin" on storage.objects;
create policy "photos à revoir : remplacement admin" on storage.objects for update to authenticated
  using (bucket_id = 'photos-revue' and (select public.is_admin()));
drop policy if exists "photos à revoir : suppression admin" on storage.objects;
create policy "photos à revoir : suppression admin" on storage.objects for delete to authenticated
  using (bucket_id = 'photos-revue' and (select public.is_admin()));
