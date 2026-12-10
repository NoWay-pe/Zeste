-- Zeste 0.65 : carnet privé (ce qui a été préparé), synchronisé avec le compte dans sa propre section « carnet » de user_data.
-- Une section à part plutôt que dans « prefs » : le carnet grossit au fil des mois, et les autres réglages ne le renvoient pas à chaque changement.
-- Le carnet suit les mêmes règles que les autres sections : lu et écrit par son seul propriétaire (RLS), effacé avec le compte.
-- À lancer une fois dans Supabase › SQL Editor, avant de mettre en ligne la 0.65. Peut être relancé sans risque.
-- (Sans ce script, l'appli garde le carnet sur l'appareil, sans le synchroniser, et synchronise normalement le reste.)

-- Liste des sections permises : l'ancienne règle (sans nom choisi) est remplacée par une règle nommée, qui accepte « carnet ».
do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.user_data'::regclass and con.contype = 'c' and pg_get_constraintdef(con.oid) like '%section%'
  loop
    execute format('alter table public.user_data drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.user_data add constraint user_data_section_check
  check (section in ('bar', 'ings', 'lists', 'ratings', 'notes', 'recipes', 'preps', 'collections', 'shop', 'prefs', 'carnet'));

-- Contrôle : la règle en place.
select conname, pg_get_constraintdef(oid) as regle from pg_constraint where conrelid = 'public.user_data'::regclass and contype = 'c';
