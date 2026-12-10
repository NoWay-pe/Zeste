-- Zeste 0.64 : anti-gaspi du bar. Durée de conservation des ingrédients une fois ouverts (ou achetés, pour les œufs), et des préparations maison du catalogue.
-- L'appli date ce qui s'abîme et rappelle de le finir (bloc « À utiliser bientôt » de l'accueil, pastille dans Mon bar).
-- Valeurs validées par Noé (doc « Zeste : cinq nouveautés », tableaux « Anti-gaspi : durées de conservation »). Un ingrédient sans valeur n'est jamais daté.
-- À lancer une fois dans Supabase › SQL Editor, avant de mettre en ligne la 0.64. Peut être relancé sans risque.

-- 1. Ingrédients : nouvelle colonne keep_days (jours), lue par l'appli avec le reste du catalogue.
alter table public.ingredients add column if not exists keep_days smallint check (keep_days is null or keep_days between 1 and 365);

update public.ingredients set keep_days = 1, updated_at = now() -- 1 ingrédient
  where keep_days is distinct from 1 and id in ('puree-banane');

update public.ingredients set keep_days = 2, updated_at = now() -- 6 ingrédients
  where keep_days is distinct from 2 and id in ('prosecco', 'champagne', 'cremant', 'cava', 'jus-canne', 'eau-coco');

update public.ingredients set keep_days = 3, updated_at = now() -- 12 ingrédients
  where keep_days is distinct from 3 and id in ('cidre', 'jus-carotte', 'jus-betterave', 'puree-peche', 'mangue', 'puree-passion', 'puree-framboise', 'puree-fraise', 'citronnade', 'aquafaba', 'lait-coco', 'creme-fouettee');

update public.ingredients set keep_days = 4, updated_at = now() -- 6 ingrédients
  where keep_days is distinct from 4 and id in ('vin-blanc', 'vin-rose', 'vin-rouge', 'the-glace', 'creme-liquide', 'lait');

update public.ingredients set keep_days = 5, updated_at = now() -- 9 ingrédients
  where keep_days is distinct from 5 and id in ('orange', 'ananas', 'tomate', 'grenade', 'nectar-goyave', 'nectar-abricot', 'jus-litchi', 'jus-peche', 'yaourt');

update public.ingredients set keep_days = 7, updated_at = now() -- 9 ingrédients
  where keep_days is distinct from 7 and id in ('xeres', 'sake', 'cranberry', 'pomme', 'jus-de-raisin', 'lait-amande', 'lait-avoine', 'lait-riz', 'creme-coco');

update public.ingredients set keep_days = 10, updated_at = now() -- 1 ingrédient
  where keep_days is distinct from 10 and id in ('cold-brew');

update public.ingredients set keep_days = 14, updated_at = now() -- 2 ingrédients
  where keep_days is distinct from 14 and id in ('lait-concentre', 'cold-brew-concentrate');

update public.ingredients set keep_days = 21, updated_at = now() -- 4 ingrédients
  where keep_days is distinct from 21 and id in ('xeres-amontillado', 'oeuf', 'blanc-oeuf', 'jaune-oeuf');

update public.ingredients set keep_days = 30, updated_at = now() -- 18 ingrédients
  where keep_days is distinct from 30 and id in ('vermouth-rouge', 'vermouth-sec', 'vermouth-blanc', 'lillet', 'lillet-rose', 'quinquina-blanc', 'quinquina-rouge', 'porto-ruby', 'porto-blanc', 'pineau', 'jus-yuzu', 'verjus', 'tamarin', 'marmelade', 'confiture-framboise', 'gelee-groseille', 'beurre', 'raifort');

update public.ingredients set keep_days = 45, updated_at = now() -- 2 ingrédients
  where keep_days is distinct from 45 and id in ('xeres-oloroso', 'xeres-px');

update public.ingredients set keep_days = 60, updated_at = now() -- 3 ingrédients
  where keep_days is distinct from 60 and id in ('porto', 'concentre-de-tamarin', 'jus-cornichon');

update public.ingredients set keep_days = 90, updated_at = now() -- 1 ingrédient
  where keep_days is distinct from 90 and id in ('madere');

-- 2. Préparations maison du catalogue : champ keepDays de leurs données (le formulaire de l'appli le propose aussi pour les préparations perso).
update public.preps set data = jsonb_set(data, '{keepDays}', '2'), updated_at = now() -- 1 préparation
  where data->'keepDays' is distinct from '2'::jsonb and id in ('prep-puree-peche');

update public.preps set data = jsonb_set(data, '{keepDays}', '4'), updated_at = now() -- 1 préparation
  where data->'keepDays' is distinct from '4'::jsonb and id in ('prep-limonade');

update public.preps set data = jsonb_set(data, '{keepDays}', '14'), updated_at = now() -- 5 préparations
  where data->'keepDays' is distinct from '14'::jsonb and id in ('prep-sirop-gingembre', 'prep-sirop-curcuma', 'prep-sirop-cannelle', 'prep-grenadine', 'prep-orgeat');

update public.preps set data = jsonb_set(data, '{keepDays}', '21'), updated_at = now() -- 1 préparation
  where data->'keepDays' is distinct from '21'::jsonb and id in ('prep-sirop-vanille');

update public.preps set data = jsonb_set(data, '{keepDays}', '30'), updated_at = now() -- 5 préparations
  where data->'keepDays' is distinct from '30'::jsonb and id in ('prep-sirop-sucre', 'prep-sirop-miel', 'prep-sirop-rose', 'prep-shrub-framboise', 'prep-creme-coco');

update public.preps set data = jsonb_set(data, '{keepDays}', '45'), updated_at = now() -- 1 préparation
  where data->'keepDays' is distinct from '45'::jsonb and id in ('prep-sirop-sucre-riche');

-- Contrôle : nombre d'ingrédients et de préparations datés.
select (select count(*) from public.ingredients where keep_days is not null and not retired) as ingredients_dates,
       (select count(*) from public.preps where data ? 'keepDays' and not retired) as preparations_datees;
