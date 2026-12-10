-- Zeste 1.0 : corrections de l'Advisor de Supabase (relevé du 10 décembre 2026), à lancer une fois dans le SQL Editor,
-- juste après catalogue.sql. Peut être relancé sans risque. Les mêmes lignes sont dans comptes.sql et party.sql pour une base neuve.
--
-- Corrigé ici :
--   • handle_new_user() : appelable par l'API alors qu'elle ne sert qu'au déclencheur d'inscription (0028, 0029) ;
--   • zeste_party.attempts sans clé primaire (0004) ;
--   • droits de table trop larges sur profiles et user_data (les règles RLS protégeaient déjà les lignes).
-- Corrigé par catalogue.sql : is_admin() appelable sans compte (0028), droits des tables du catalogue et de admins.
--
-- Voulu, et donc toujours signalé par l'Advisor (0028, 0029) : les fonctions security definer que l'appli appelle.
--   • party_peek, party_join, party_poll, party_wish, party_leave : invités sans compte ; chacune exige le jeton du lien,
--     le code (essais limités par adresse IP) ou le secret d'invité ;
--   • party_start, party_publish, party_set, party_host_poll, party_serve, party_pour, party_remove_guest, party_end,
--     party_recap, party_forget : l'hôte, qui ne touche qu'à sa propre party ;
--   • delete_my_account() : le compte lui-même, avec un code e-mail validé depuis moins de 15 minutes ;
--   • is_admin() pour les comptes connectés : ne dit que si l'appelant est admin.
-- Voulu aussi (information 0008) : RLS sans règle sur public.admins et zeste_party.* : aucune lecture directe, tout passe par les fonctions.
-- Impossible en offre gratuite : la protection contre les mots de passe fuités (offres payantes seulement).

revoke all on function public.handle_new_user() from public, anon, authenticated;

alter table zeste_party.attempts add column if not exists id bigint generated always as identity primary key;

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
revoke all on public.user_data from public, anon, authenticated;
grant select, insert, update, delete on public.user_data to authenticated;

-- Contrôle : droits restants (doit montrer anon seulement en lecture sur les 4 tables du catalogue).
select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as droits
from information_schema.role_table_grants
where table_schema = 'public' and grantee in ('anon', 'authenticated')
group by table_name, grantee order by table_name, grantee;
