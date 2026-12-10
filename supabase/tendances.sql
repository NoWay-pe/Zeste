-- Zeste 1.0 : tendances de l'accueil, « Les plus aimés » et « Préparés en ce moment » (doc « Zeste 1.0 », partie 4, question 30).
-- À lancer une fois dans Supabase › SQL Editor, après comptes.sql, carnet.sql et communaute.sql. Peut être relancé sans risque.
--
-- Seuls des totaux sortent de la base, recalculés une fois par nuit (pg_cron) : personne ne peut savoir qui a noté ou préparé quoi, ni quand.
--   - Les plus aimés : rangées par la moyenne des étoiles (section « ratings » des comptes) corrigée par le nombre de notes
--     (10 notes de 3 sur 5 ajoutées à chaque recette : 5 étoiles de 5 comptes ne passent pas devant 4,6 de 40 comptes).
--     La moyenne affichée est la vraie, arrondie au dixième. 5 comptes différents au moins.
--   - Préparés en ce moment : nombre de comptes qui ont la recette dans leur carnet (section « carnet ») sur les 30 derniers jours.
--     5 comptes différents au moins. Un compte compte pour un, quel que soit le nombre de verres.
--   - Seules les recettes du catalogue (officielles non retirées, ou publiées par les membres et visibles) : jamais les créations perso.
--   - Un compte qui s'y oppose (profiles.trends = false, réglage dans Compte) n'est pas compté. Sans compte, rien ne quitte l'appareil.
--   - 50 recettes au plus par rangée. La table n'est réécrite que si le résultat change : les appareils ne la relisent qu'alors
--     (empreinte : dernière date et nombre de lignes, comme le catalogue).
-- Avertissement de l'Advisor : aucun (la fonction de calcul n'est appelable que par pg_cron ; la table est en lecture publique).

-- 1. Opposition, dans le profil ------------------------------------------------------------------------------------------------
alter table public.profiles add column if not exists trends boolean not null default true;
grant update (trends) on public.profiles to authenticated; -- aussi dans comptes.sql, securite.sql et communaute.sql (droits par colonne)

-- 2. Totaux publics ---------------------------------------------------------------------------------------------------------------
create table if not exists public.trends (
  kind text not null check (kind in ('liked', 'made')),
  recipe_id text not null,
  accounts int not null check (accounts >= 5),
  score numeric(3, 1),            -- moyenne des étoiles (liked), vide pour made
  rank int not null,
  computed_at timestamptz not null default now(),
  primary key (kind, recipe_id)
);
alter table public.trends enable row level security;
drop policy if exists "tendances : lecture publique" on public.trends;
create policy "tendances : lecture publique" on public.trends for select to anon, authenticated using (true);
revoke all on public.trends from public, anon, authenticated;
grant select on public.trends to anon, authenticated;

-- 3. Calcul de nuit -----------------------------------------------------------------------------------------------------------------
create or replace function public.trends_compute(p_min int default 5) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare changed boolean; n int;
begin
  create temp table if not exists trends_new (kind text, recipe_id text, accounts int, score numeric(3, 1), rank int, sort numeric) on commit drop;
  truncate pg_temp.trends_new;
  -- Comptes qui acceptent d'être comptés (sans profil : réglage par défaut).
  create temp table if not exists trends_users (id uuid primary key) on commit drop;
  truncate pg_temp.trends_users;
  insert into pg_temp.trends_users select u.id from auth.users u left join public.profiles p on p.id = u.id where coalesce(p.trends, true);
  -- Recettes du catalogue.
  create temp table if not exists trends_cat (id text primary key) on commit drop;
  truncate pg_temp.trends_cat;
  insert into pg_temp.trends_cat select id from public.recipes where not coalesce(retired, false)
    union select id from public.community_recipes where not hidden;

  with r as (
    select d.user_id, e.key as recipe_id, (e.value #>> '{}')::numeric as v
    from public.user_data d join pg_temp.trends_users t on t.id = d.user_id, jsonb_each(case when jsonb_typeof(d.data) = 'object' then d.data else '{}' end) e
    where d.section = 'ratings' and jsonb_typeof(e.value) = 'number' and (e.value #>> '{}')::numeric between 0.5 and 5
      and e.key in (select id from pg_temp.trends_cat)
  ), s as (select recipe_id, count(distinct user_id) as accounts, sum(v) as total from r group by recipe_id)
  insert into pg_temp.trends_new (kind, recipe_id, accounts, score, rank, sort)
  select 'liked', recipe_id, accounts, round(total / accounts, 1), 0, (total + 10 * 3) / (accounts + 10)
  from s where accounts >= p_min;

  with c as (
    select distinct d.user_id, e.value ->> 'r' as recipe_id
    from public.user_data d join pg_temp.trends_users t on t.id = d.user_id, jsonb_each(case when jsonb_typeof(d.data) = 'object' then d.data else '{}' end) e
    where d.section = 'carnet' and jsonb_typeof(e.value) = 'object' and jsonb_typeof(e.value -> 't') = 'number'
      and (e.value ->> 't')::numeric > extract(epoch from now() - interval '30 days') * 1000
      and (e.value ->> 'r') in (select id from pg_temp.trends_cat)
  )
  insert into pg_temp.trends_new (kind, recipe_id, accounts, score, rank, sort)
  select 'made', recipe_id, count(*), null, 0, count(*) from c group by recipe_id having count(*) >= p_min;

  -- Rang dans chaque rangée, 50 au plus.
  update pg_temp.trends_new t set rank = x.rk from (
    select kind, recipe_id, row_number() over (partition by kind order by sort desc, accounts desc, recipe_id) as rk from pg_temp.trends_new
  ) x where x.kind = t.kind and x.recipe_id = t.recipe_id;
  delete from pg_temp.trends_new where rank > 50;

  select exists (
    (select kind, recipe_id, accounts, score, rank from pg_temp.trends_new except select kind, recipe_id, accounts, score, rank from public.trends)
    union all
    (select kind, recipe_id, accounts, score, rank from public.trends except select kind, recipe_id, accounts, score, rank from pg_temp.trends_new)
  ) into changed;
  if changed then
    delete from public.trends;
    insert into public.trends (kind, recipe_id, accounts, score, rank, computed_at) select kind, recipe_id, accounts, score, rank, now() from pg_temp.trends_new;
  end if;
  select count(*) into n from public.trends;
  return n;
end $$;
revoke all on function public.trends_compute(int) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('zeste-tendances', '17 3 * * *', 'select public.trends_compute()');
  else
    raise notice 'pg_cron n''est pas activé : les tendances ne seront pas recalculées chaque nuit.';
  end if;
end $$;
select public.trends_compute();
