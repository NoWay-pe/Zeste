-- Zeste 0.57 : corrections du catalogue après relecture (à lancer une fois, après verrerie-glace.sql).

-- Glace dans le verre : recettes corrigées après relecture.
update public.recipes set data = jsonb_set(data, '{ice}', '"peu"'), updated_at = now() where id = 'bandung'; -- glacons → peu
update public.recipes set data = jsonb_set(data, '{ice}', '"sans"'), updated_at = now() where id = 'barracuda'; -- glacons → sans
update public.recipes set data = jsonb_set(data, '{ice}', '"pilee"'), updated_at = now() where id = 'canchanchara'; -- glacons → pilee
update public.recipes set data = jsonb_set(data, '{ice}', '"glacons"'), updated_at = now() where id = 'cloudy-tokyo'; -- sans → glacons
update public.recipes set data = jsonb_set(data, '{ice}', '"sans"'), updated_at = now() where id = 'egg-cream'; -- glacons → sans
update public.recipes set data = jsonb_set(data, '{ice}', '"sans"'), updated_at = now() where id = 'sazerac'; -- pilee → sans
update public.recipes set data = jsonb_set(data, '{ice}', '"peu"'), updated_at = now() where id = 'tropical-cinnamon-fizz'; -- glacons → peu

-- Barracuda : reste en coupe (sans glace), mais se sert aussi en highball ou en hurricane, sur glace.
update public.recipes set data = data || jsonb_build_object(
    'ice', 'sans',
    'note', 'Se sert aussi bien en coupe qu’en highball ou en hurricane, alors sur glace.',
    'steps', jsonb_set(data->'steps', '{1}', to_jsonb('Filtrer dans une coupe refroidie, ou dans un highball ou un hurricane rempli de glace.'::text))
  ), updated_at = now()
  where id = 'barracuda';

-- Agua de sandía : préparée au volume (une grande quantité de pastèque mixée), pour 2 L ; même rapport pastèque / eau qu'avant (2 pour 1).
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 2000),
    'ice', 'glacons',
    'ings', '[{"id": "pasteque", "qty": 1300, "unit": "ml", "sub": false, "opt": false, "alts": []},
              {"id": "eau", "qty": 650, "unit": "ml", "sub": false, "opt": false, "alts": []},
              {"id": "citron-vert", "qty": 45, "unit": "ml", "sub": false, "opt": false, "alts": []},
              {"id": "sucre-blanc", "qty": 80, "unit": "g", "sub": false, "opt": false, "alts": []}]'::jsonb
  ), updated_at = now()
  where id = 'agua-sandia';

-- Textes du catalogue : millilitres et centilitres en mL et cL (litre en L majuscule). Ne touche pas aux unités des ingrédients ("unit": "ml").
update public.recipes set data = regexp_replace(data::text, '(\d) (m|c)l\y', '\1 \2L', 'g')::jsonb, updated_at = now()
  where data::text ~ '\d (m|c)l\y';

-- Contrôle : nombre de recettes par valeur.
select data->>'ice' as glace, count(*) from public.recipes where not retired group by 1 order by 1;
