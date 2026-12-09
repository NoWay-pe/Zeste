-- Zeste 0.57 : glace servie dans le verre (data.ice) pour les recettes du catalogue, plus quelques corrections (Barracuda, Agua de sandía, mL).
-- Sert à ajuster les quantités à la contenance des verres (Mon bar › Ma verrerie).
-- Valeurs : sans (sans glace), glacons (sur glaçons), pilee (sur glace pilée). Devinées d'après les étapes, la méthode et le verre ;
-- les recettes déjà renseignées (data.ice présent) ne sont pas touchées. À lancer une fois dans Supabase › SQL Editor.
-- Chaque valeur reste modifiable ensuite dans le formulaire de la recette (mode admin), champ « Glace dans le verre ».

update public.recipes set data = jsonb_set(data, '{ice}', '"sans"'), updated_at = now() -- 122 recettes
  where not (data ? 'ice') and id in ('adonis', 'air-mail', 'alexander', 'algonquin', 'amalfi-coastline', 'angel-face', 'aviation', 'ayran', 'bamboo', 'bees-knees', 'bellini', 'between-the-sheets', 'bijou', 'black-manhattan', 'blood-and-sand', 'bobby-burns', 'boulevardier', 'boulevardier-abricot', 'brandy-crusta', 'breakfast-martini', 'brown-derby', 'cafe-bombon', 'cafe-de-olla', 'calisson', 'casino', 'champagne-cocktail', 'charlie-chaplin', 'chocolate-taza', 'cidre-chaud', 'cloudy-tokyo', 'clover-club', 'corpse-reviver-1', 'corpse-reviver-2', 'cosmopolitan', 'daiquiri', 'distinguished-guest', 'division-bell', 'dry-martini', 'el-presidente', 'espresso-martini', 'espresso-martini-erickson', 'espresso-martini-morgenthaler', 'french-125', 'french-75', 'french-75-vermeire', 'french-95', 'french-martini', 'frozen-daiquiri', 'gimlet', 'gin-fizz', 'golden-dream', 'golden-milk', 'grasshopper', 'greenpoint', 'hanky-panky', 'hemingway-special', 'hot-toddy', 'hotel-nacional', 'illegal', 'irish-coffee', 'jack-rose', 'japanese-cocktail', 'jasmine-2', 'kir', 'kir-royal', 'la-ruche', 'lassi-sale', 'last-word', 'le-bisous', 'lemon-drop', 'limonana', 'little-italy', 'mango-lassi', 'manhattan', 'margarita', 'martinez', 'mary-pickford', 'mimosa', 'monkey-gland', 'naked-and-famous', 'old-cuban', 'old-pal', 'paper-plane', 'paradise', 'pegu-club', 'pina-colada', 'pinch-hitter', 'pink-gin', 'pink-lady', 'pisco-sour', 'porn-star-martini', 'porto-flip', 'ramos-fizz', 'red-hook', 'remember-the-maine', 'revolver', 'rob-roy', 'roots-and-rituals', 'satans-whiskers', 'sbiten', 'scofflaw', 'sidecar', 'siesta', 'southside', 'spicy-fifty', 'stinger', 'strawberry-daiquiri', 'strawberry-french-75', 'teh-tarik', 'the-gingembre-citron', 'ti-punch', 'tipperary', 'toronto', 'trinidad-sour', 'tuxedo', 'vesper', 'vin-chaud', 'vodka-martini', 'ward-eight', 'white-lady', 'yellow-bird', 'zombie');

update public.recipes set data = jsonb_set(data, '{ice}', '"glacons"'), updated_at = now() -- 121 recettes
  where not (data ? 'ice') and id in ('agua-jamaica', 'agua-limon-chia', 'agua-pepino', 'agua-pina', 'agua-sandia', 'agua-tamarindo', 'aguapanela', 'amaretto-sour', 'americano', 'apfelschorle', 'apple-cider-dark-n-stormy', 'arnold-palmer', 'bandung', 'barracuda', 'batanga', 'berry-blast', 'big-juicy', 'bitter-giuseppe', 'black-russian', 'bloody-mary', 'blue-lagoon', 'ca-phe-sua-da', 'cafe-frappe', 'campari-orange', 'campari-spritz', 'canchanchara', 'carajillo-old-fashioned', 'chai-glace', 'chilcano', 'cinderella', 'citronnade-fraise', 'citronnade-maison', 'concombre-menthe', 'cuba-libre', 'dalgona', 'dark-n-stormy', 'egg-cream', 'eggnog', 'el-diablo', 'enzoni', 'espresso-tonic', 'fernandito', 'fitzgerald', 'french-connection', 'gin-basil-smash', 'gin-gin-mule', 'gin-rickey', 'gin-sour', 'gin-tonic', 'godfather', 'gold-rush', 'greyhound', 'holunderschorle', 'horchata', 'horses-neck', 'hugo-spritz', 'hurricane', 'john-collins', 'jungle-bird', 'kentucky-buck', 'le-verger', 'lime-rickey', 'limonada-suica', 'limoncello-spritz', 'long-island', 'matcha-latte', 'mauresque-pomme', 'mazagran', 'mexican-el-diablo', 'mojito', 'moscow-mule', 'negroni', 'negroni-sbagliato', 'new-york-sour', 'nimbu-pani', 'oaxaca-old-fashioned', 'old-fashioned', 'oliang', 'orangeade', 'painkiller', 'paloma', 'pamplemousse-romarin', 'penicillin', 'planters-punch', 'pussyfoot', 'red-negronito', 'roy-rogers', 'rum-mule', 'rum-old-fashioned', 'rum-sour', 'russian-spring-punch', 'rusty-nail', 'salty-dog', 'sangria', 'screwdriver', 'sea-breeze', 'sekanjabin', 'sex-on-the-beach', 'sharbat-rose', 'shirley-temple', 'shrub-soda', 'singapore-sling', 'spritz', 'suffering-bastard', 'switchel', 'tequila-sunrise', 'tequila-tonic', 'terere', 'thai-iced-tea', 'the-glace-peche', 'the-menthe-glace', 'tommys-margarita', 'tropical-cinnamon-fizz', 'vento', 'vieux-carre', 'virgin-mary', 'whiskey-sour', 'whisky-ginger', 'whisky-highball', 'white-negroni', 'white-russian');

update public.recipes set data = jsonb_set(data, '{ice}', '"pilee"'), updated_at = now() -- 18 recettes
  where not (data ? 'ice') and id in ('banana-rum-punch', 'blue-hawaiian', 'bramble', 'caipirinha', 'chartreuse-swizzle', 'cold-brew-julep', 'corn-n-oil', 'dawn-patrol', 'ginger-no-jito', 'mai-tai', 'mint-julep', 'pineapple-espresso-tonic', 'prohibition-daisy', 'queens-park-swizzle', 'sazerac', 'sherry-cobbler', 'sparkling-almond', 'whiskey-smash');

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

-- Contrôle : nombre de recettes par valeur (aucune ligne vide attendue, hors recettes ajoutées depuis).
select data->>'ice' as glace, count(*) from public.recipes where not retired group by 1 order by 1;
