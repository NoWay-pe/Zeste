# Données de l'appli

Ce que l'appli garde, d'où vient le catalogue et comment les recettes s'affichent. La synchronisation avec un compte est dans [comptes.md](comptes.md), les photos dans [photos.md](photos.md).

- Appareil neuf : le catalogue complet, et rien d'autre (bar, listes, étoiles, avis vides ; `seed()` dans `app.js`). L'accueil propose
  « Remplir le bar » tant que le bar est vide. Les données d'exemple des versions d'avant la 0.66 (drapeau `example`) sont retirées à la
  mise à jour seulement si elles sont restées exactement telles quelles (`dropOldExample`) ; une seule chose changée, et tout est gardé.
  Une sauvegarde restaurée est toujours gardée telle quelle. Données › Tout effacer remet l'appareil (et le compte connecté) à neuf.
- Catalogue de départ (ingrédients, recettes, collections, préparations) : base Supabase du projet, lue au démarrage
  (lecture publique, écriture réservée à l'admin par les règles RLS de la base). Seules les nouveautés sont téléchargées
  (empreinte : dernière modification et nombre de lignes de chaque table) ; le dernier catalogue reçu est gardé sur l'appareil.
  `data.js` reste la copie de secours, utilisée tant qu'aucun catalogue n'a été reçu.
- Bord du verre (`rim`) : une clé de `RIMS` (`sel`, `sucre`, `sel-moitie`, `sucre-moitie`) ou un texte libre (choix « Autre » du formulaire, ex. « Speculoos »), affiché tel quel et dessiné en brun.
- « Ma version » : hors mode admin, une recette du catalogue ne se modifie pas directement. « Créer ma version » enregistre une copie
  personnelle (`ver: true`, id `mv-<id de l'original>`, `parent` = l'original), synchronisée avec le compte ; l'original reste visible,
  avec un lien vers la version et inversement. Les recettes du catalogue modifiées avant la 0.56 sont converties en versions au démarrage
  (sans compte) ou dès que la base a confirmé que le compte n'est pas admin ; l'admin garde la modification directe pour publier.
- Ma verrerie (Mon bar › Ma verrerie, aussi accessible depuis Données) : les verres de l'utilisateur (`glasses` : type, nom, contenance totale en mL, un par défaut par type),
  synchronisés avec le compte dans la section `prefs` (avec `glassPick`, le verre choisi sur chaque fiche ou `orig` pour la recette d'origine).
  Sur la fiche, la recette s'ajuste automatiquement au verre par défaut de son type (`fitTo` dans `app.js`) :
  - volume servi = ingrédients (les grammes comptent comme des mL, sauf sucres, herbes et épices) + eau de fonte selon la méthode
    (shaker 25 %, verre à mélange 18 %, dans le verre 10 % sur glace et 0 sans, blender 90 % avec de la glace mixée, 30 % avec quelques glaçons, 0 sans) ;
  - volume visé = contenance × remplissage : 80 % sans glace, 70 % avec quelques glaçons, 60 % sur glaçons, 50 % sur glace pilée ;
    verre à vin : 35 % sans glace, 50 % sur glaçons ; tasse : 95 % ;
  - old fashioned, timbale et tasse (cocktails courts, boissons chaudes), et boisson chaude versée sur la glace : jamais augmentés,
    seulement réduits si le verre est trop petit ; un écart de 10 % au plus garde la recette d'origine ;
  - les allongeurs (eau gazeuse, tonic, soda, vin effervescent…) absorbent l'écart quand ils le peuvent, le reste de la recette ne bouge pas ;
    « à compléter » remplit de lui-même ; un ingrédient servi « à côté » ne compte pas ;
  - limites : ×0,5 à ×2, et pas d'augmentation au-delà de 36 mL d'alcool pur (environ 3 verres standard), sauf si l'original en contient déjà plus ;
  - arrondis à 5 mL (2,5 mL sous 15 mL), traits, cuillères et pièces entiers. Recettes données pour un volume (`batch`) : pas d'ajustement.
  La glace servie est le champ `ice` de la recette (`sans`, `peu`, `glacons`, `pilee`, formulaire « Glace dans le verre ») ; sans lui, elle est devinée
  d'après les étapes, la méthode et le verre. Pour le catalogue : `supabase/verrerie-glace.sql`, puis `supabase/verrerie-corrections.sql`.
- Les collections calculées (`filter` dans `COLLECTIONS`) gardent leur filtre dans `data.js`.
- Mode admin : un admin est un compte Zeste ordinaire (Données › Compte). Après la connexion, l'appli demande à la base si le compte est admin (`is_admin()`) ; si oui, le panneau Compte l'indique et un panneau « Mode admin » apparaît. Le formulaire propose alors
  « Publier dans le catalogue en ligne » (recette, ingrédients et préparations maison créés sur l'appareil, photo et crédit) et la fiche un bouton « Retirer ».
  Une création perso publiée devient un « Cocktail Zeste ». Les droits sont vérifiés par la base (`is_admin()` et règles RLS).
- Stockage : IndexedDB, sur l'appareil.
- Sauvegarde et restauration : onglet **Données**, avec un fichier `.json` qui inclut les photos.
