-- Zeste 0.58 : recettes à préparer en grande quantité, passées « au volume » (champ batch, en mL).
-- Leur volume suit le grand contenant de Ma verrerie (carafe, pichet, jarre, bol à punch). Le volume obtenu tient compte
-- de ce qui est filtré (pulpe), dissous (sucre, miel, panela) ou évaporé (10 min à feu doux). À lancer une fois.

-- vin-chaud : Une bouteille de 75 cL : environ 75 cL de vin chaud (un peu de sucre et d'orange en plus, un peu d'évaporation en moins), soit 5 tasses.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 750),
    'method', 'À la casserole',
    'ings', '[{"id": "vin-rouge", "qty": 750, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "sucre-roux", "qty": 5, "unit": "c. à soupe", "sub": true, "opt": false, "alts": []}, {"id": "orange-entiere", "qty": 6, "unit": "tranche", "sub": false, "opt": false, "alts": []}, {"id": "cannelle", "qty": 2, "unit": "pièce", "sub": false, "opt": false, "alts": []}, {"id": "girofle", "qty": 5, "unit": "pièce", "sub": false, "opt": false, "alts": []}]'::jsonb,
    'steps', '["Chauffer doucement tous les ingrédients sans faire bouillir, 10 minutes.", "Filtrer et servir dans des tasses.", "Décorer chaque tasse d’une rondelle d’orange et d’un bâton de cannelle."]'::jsonb
  ), updated_at = now()
  where id = 'vin-chaud';

-- cidre-chaud : 1 L de jus de pomme : environ 95 cL après 10 minutes à feu doux.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 950),
    'method', 'À la casserole',
    'ings', '[{"id": "pomme", "qty": 1000, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "cannelle", "qty": 2, "unit": "pièce", "sub": false, "opt": false, "alts": []}, {"id": "girofle", "qty": 4, "unit": "pièce", "sub": false, "opt": false, "alts": []}, {"id": "orange-entiere", "qty": 4, "unit": "tranche", "sub": false, "opt": false, "alts": []}]'::jsonb,
    'steps', '["Chauffer doucement tous les ingrédients 10 minutes.", "Filtrer et servir chaud dans des tasses.", "Décorer chaque tasse d’une rondelle d’orange et d’un bâton de cannelle."]'::jsonb
  ), updated_at = now()
  where id = 'cidre-chaud';

-- sbiten : 1 L d'eau et 15 cL de miel : environ 1,1 L après 10 minutes à feu doux.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1100),
    'method', 'À la casserole',
    'ings', '[{"id": "miel", "qty": 150, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "eau", "qty": 1000, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "cannelle", "qty": 2, "unit": "pièce", "sub": false, "opt": false, "alts": []}, {"id": "girofle", "qty": 4, "unit": "pièce", "sub": false, "opt": false, "alts": []}, {"id": "gingembre", "qty": 8, "unit": "tranche", "sub": false, "opt": false, "alts": []}]'::jsonb,
    'steps', '["Chauffer l’eau avec le miel et les épices sans faire bouillir, 10 minutes.", "Filtrer et servir chaud dans des tasses."]'::jsonb
  ), updated_at = now()
  where id = 'sbiten';

-- sangria : Environ 1,2 L dans le pichet, plus les fruits ; l'eau gazeuse s'ajoute dans les verres.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1200),
    'method', 'Dans un pichet',
    'ings', '[{"id": "vin-rouge", "qty": 750, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "brandy", "qty": 90, "unit": "ml", "sub": true, "opt": false, "alts": []}, {"id": "triple-sec", "qty": 90, "unit": "ml", "sub": true, "opt": false, "alts": []}, {"id": "orange", "qty": 200, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "sirop-sucre", "qty": 60, "unit": "ml", "sub": true, "opt": false, "alts": []}, {"id": "eau-gazeuse", "qty": 200, "unit": "ml", "sub": false, "opt": true, "alts": []}]'::jsonb,
    'steps', '["Mélanger le vin, le brandy, le triple sec, le jus d’orange et le sirop dans un pichet avec des morceaux de fruits.", "Laisser reposer au frais au moins une heure.", "Servir sur glace, avec un trait d’eau gazeuse si on le souhaite."]'::jsonb
  ), updated_at = now()
  where id = 'sangria';

-- agua-pina : Un ananas moyen donne environ 40 cL de jus filtré ; avec l'eau, environ 1,5 L.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1500),
    'method', 'Blender',
    'ings', '[{"id": "ananas-frais", "qty": 1, "unit": "", "sub": false, "opt": false, "alts": []}, {"id": "eau", "qty": 1000, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "citron-vert", "qty": 40, "unit": "ml", "sub": false, "opt": true, "alts": []}, {"id": "sucre-blanc", "qty": 4, "unit": "c. à soupe", "sub": false, "opt": true, "alts": []}]'::jsonb,
    'steps', '["Mixer l’ananas pelé, en morceaux, avec l’eau.", "Filtrer, sucrer et acidifier selon l''ananas et servir sur glace."]'::jsonb
  ), updated_at = now()
  where id = 'agua-pina';

-- agua-pepino : Un concombre donne environ 25 cL de jus filtré ; avec l'eau et le citron, environ 1,1 L.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1100),
    'method', 'Blender',
    'ings', '[{"id": "concombre", "qty": 2, "unit": "", "sub": false, "opt": false, "alts": []}, {"id": "citron-vert", "qty": 60, "unit": "ml", "sub": false, "opt": true, "alts": []}, {"id": "sucre-blanc", "qty": 4, "unit": "c. à soupe", "sub": false, "opt": false, "alts": []}, {"id": "eau", "qty": 500, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "menthe", "qty": 8, "unit": "feuille", "sub": false, "opt": true, "alts": []}]'::jsonb
  ), updated_at = now()
  where id = 'agua-pepino';

-- agua-tamarindo : Environ 90 cL (le sucre dissous ajoute un peu de volume).
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 900),
    'method', 'Dans un pichet',
    'ings', '[{"id": "tamarin", "qty": 60, "unit": "ml", "sub": false, "opt": false, "alts": [{"id": "concentre-de-tamarin", "qty": 4, "unit": "c. à soupe"}]}, {"id": "sucre-blanc", "qty": 200, "unit": "ml", "sub": false, "opt": false, "alts": [{"id": "sirop-sucre", "qty": 240, "unit": "ml"}]}, {"id": "eau", "qty": 750, "unit": "ml", "sub": false, "opt": false, "alts": []}]'::jsonb,
    'steps', '["Délayer la pâte de tamarin dans l’eau d’un pichet, puis sucrer.", "Ajouter de la glace et mélanger."]'::jsonb
  ), updated_at = now()
  where id = 'agua-tamarindo';

-- agua-limon-chia : Environ 1,2 L (le chia gonfle dans l'eau et reste dans la boisson).
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1200),
    'method', 'Dans un pichet',
    'ings', '[{"id": "citron-vert", "qty": 120, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "sucre-blanc", "qty": 8, "unit": "c. à soupe", "sub": false, "opt": true, "alts": []}, {"id": "chia", "qty": 4, "unit": "c. à soupe", "sub": false, "opt": false, "alts": []}, {"id": "eau", "qty": 1000, "unit": "ml", "sub": false, "opt": false, "alts": []}]'::jsonb,
    'steps', '["Faire gonfler les graines de chia 15 minutes dans l’eau d’un pichet.", "Ajouter le jus de citron vert et le sucre, puis servir sur glace.", "Décorer d’une rondelle de citron vert."]'::jsonb
  ), updated_at = now()
  where id = 'agua-limon-chia';

-- aguapanela : Environ 1,3 L (la panela dissoute ajoute un peu de volume).
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1300),
    'method', 'À la casserole',
    'ings', '[{"id": "panela", "qty": 200, "unit": "g", "sub": false, "opt": false, "alts": []}, {"id": "eau", "qty": 1000, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "citron-vert", "qty": 200, "unit": "ml", "sub": false, "opt": false, "alts": []}]'::jsonb
  ), updated_at = now()
  where id = 'aguapanela';

-- the-menthe-glace : Environ 1,1 L.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1100),
    'method', 'Dans un pichet',
    'ings', '[{"id": "the-vert", "qty": 1000, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "menthe", "qty": 25, "unit": "feuille", "sub": false, "opt": false, "alts": []}, {"id": "sirop-sucre", "qty": 100, "unit": "ml", "sub": true, "opt": false, "alts": []}]'::jsonb,
    'steps', '["Infuser le thé vert avec la menthe, sucrer, puis laisser refroidir dans un pichet.", "Servir sur glace avec un brin de menthe."]'::jsonb
  ), updated_at = now()
  where id = 'the-menthe-glace';

-- the-glace-peche : Environ 1 L.
update public.recipes set data = data || jsonb_build_object(
    'batch', jsonb_build_object('ml', 1050),
    'method', 'Dans un pichet',
    'ings', '[{"id": "the-noir", "qty": 750, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "puree-peche", "qty": 200, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "citron", "qty": 50, "unit": "ml", "sub": false, "opt": false, "alts": []}, {"id": "sirop-sucre", "qty": 50, "unit": "ml", "sub": false, "opt": true, "alts": []}]'::jsonb
  ), updated_at = now()
  where id = 'the-glace-peche';

-- Collection « Pour la tablée » : le volume se règle aussi.
update public.collections set data = jsonb_set(data, '{blocks,0,text}', to_jsonb('Sur chaque fiche, le nombre de verres ou le volume se règle, et les quantités se recalculent. Le volume suit aussi le grand contenant de Ma verrerie.'::text)), updated_at = now()
  where id = 'grandes-quantites';
