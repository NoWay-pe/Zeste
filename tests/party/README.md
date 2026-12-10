# Tests de la Zeste party (base de données)

`api.test.mjs` vérifie `supabase/party.sql` à travers l'API, comme l'appli : droits, limite d'essais du code court,
arrivées, envies, « Servi », fin de party, nettoyage et tailles des réponses.

Il faut un Postgres local (16 ou plus, avec pgcrypto), PostgREST 12 (la version de Supabase) et Node 18 ou plus.
`supabase-mini.sql` imite le strict nécessaire de Supabase (rôles `anon` et `authenticated`, `auth.uid()`, droits par défaut sur `public`).

```sh
# Postgres de test, une fois : initdb -D /tmp/pg/data -U postgres --auth=trust
# puis : pg_ctl -D /tmp/pg/data -o "-p 54329 -k /tmp/pg" start
POSTGREST=/chemin/vers/postgrest tests/party/run.sh
```

Le script recrée la base `zt` à chaque lancement et y charge `comptes.sql`, `carnet.sql`, `party.sql` et `suppression-compte.sql` (les trois derniers deux fois, pour vérifier qu'ils se relancent sans erreur).

`compte.test.mjs` vérifie ensuite `supabase/suppression-compte.sql` : `delete_my_account()` refuse un jeton sans code e-mail validé
depuis moins de 15 minutes (mot de passe seul, code trop ancien, lien de mot de passe oublié…), renvoie d'abord la liste des photos
à effacer, puis supprime le compte avec ses données, son profil et sa party ; les autres comptes ne bougent pas.

## En situation (navigateurs)

`e2e.mjs` lance l'appli en local avec Playwright et Chrome : un hôte (téléphone, puis un second appareil sur ordinateur) et deux invités,
chacun avec sa propre adresse IP. Les appels à Supabase sont redirigés vers le PostgREST de test. Parcours : lancement, lien et code,
prénom pris, prénom piégé (affiché comme du texte), envies, « Servi » (depuis la liste et depuis la fiche, avec « Pour qui ? »),
mise à jour de la vitrine, invité retiré, aperçu invité, arrivées fermées, envies désactivées, rechargement, hors ligne, « Garder la recette »,
fin de party avec la fiche de la soirée (ouverte une fois, avec et sans prénoms, gardée avec la liste puis rouverte depuis Listes),
nom de la party (titre, vu avant et après l'arrivée, liste de fin à son nom), « Se connecter » sans compte, « Voir chez … » depuis l'écran Données, encadré des bouteilles et champ de date au style des autres, hôte hors ligne (« Connexion perdue »), fin à l'heure prévue (écran de fin et fiche sans rouvrir l'écran), pré-soirée (date, fin le lendemain matin, rangée « À un ingrédient près », « Manque » et « Ajouter aux courses » chez l'hôte), page Confidentialité ;
les données de l'invité doivent rester identiques. Pour finir, deux fiches de démonstration (grande et petite soirée) sont calculées et dessinées :
limites par thème, rotation d'une fiche à l'autre, aucun prénom dans la version publique, ruban sans la couleur d'accent. Captures d'écran dans `$OUT` (défaut `/tmp/zeste-e2e`).

`compte.e2e.mjs` suit la suppression du compte dans l'appli, avec Supabase Auth et Storage imités : explication, Annuler, code demandé
sans création de compte, code faux ou trop court, Entrée sans effet, suppression (compte, données, party, photos effacées avec la session
du code), photo de la création gardée sur l'appareil, autre compte intact ; « Se déconnecter » ne ferme que la session de l'appareil.

```sh
POSTGREST=/chemin/vers/postgrest PLAYWRIGHT=/chemin/vers/node_modules/playwright tests/party/e2e.sh
```

`securite.test.mjs` (lancé par `run.sh`) vérifie les droits de `catalogue.sql` et `securite.sql` : lecture du catalogue par tous, écriture par les admins seulement, fonctions internes non appelables, `admins`, `profiles` et `user_data` fermés sans compte.
