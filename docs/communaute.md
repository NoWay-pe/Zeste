# Publications pour tous et tendances

## Publications pour tous

- Base (`supabase/communaute.sql`) et appli (`communaute.js`). Une création n'est visible de tous qu'après validation
  par un modérateur ou l'admin (modération avant publication).
- Dans l'appli :
  - Catalogue : les recettes publiées (lues sans compte, masquées exclues) entrent dans le catalogue comme recettes de départ
    (`community: true`, « Création de <nom> », filtre Origine › Communauté), avec la même empreinte que le catalogue (dernière date et
    nombre) et une copie dans IndexedDB (clé `community`). Pas de message à chaque nouvelle publication. Une recette retirée ou masquée
    reste chez ceux qui l'avaient dans une liste, notée, commentée ou aux courses (copie gardée, `keptOf: 'cm:<id>'`), et redevient
    la recette publiée si elle revient sans avoir été modifiée.
  - Créateur : section « Publier pour tous » sur la fiche d'une création perso (pas une version, ni la recette d'un autre barman) :
    récapitulatif, nom affiché, case de certification et licence, lien vers les Conditions d'utilisation. Les ingrédients créés sur
    l'appareil bloquent la publication (inconnus des autres). La photo part d'abord dans l'espace du compte (synchronisation).
    La création garde `pubId` (identifiant publié) et `pubSig` (empreinte de ce qui est parti, pour proposer « Envoyer la modification »).
    Sa copie publiée n'entre pas dans son propre catalogue (pas de doublon). États sur la fiche et dans Données › Mes publications.
  - Nom affiché : Données › Compte (`cmNameHTML`), proposé aussi comme prénom de party (le prénom de party ne change pas le nom affiché).
  - Modération (`renderMod`, Données › Modération, réservé aux modérateurs) : file « À valider » avec l'aperçu de la fiche, motif et réponse
    à l'auteur ; signalements groupés par recette (réafficher, masquer, classer, retirer) ; nom choquant remis à zéro. À la validation, l'appli
    du modérateur copie la photo dans `photos/communaute/<id>-<date>.<ext>` et efface l'ancienne photo publique de la recette.
  - Pastille sur Données : décisions pas encore vues (créateur), demandes et recettes signalées en attente (modération). Interrogation au
    démarrage, à la connexion et au retour dans l'appli après 10 minutes. Pas d'e-mail.
  - Pages : Conditions d'utilisation (`renderTerms`, lien en bas de chaque écran), section « Publications pour tous » de Confidentialité.
- Nom affiché : `profiles.public_name`, 2 à 30 caractères, mots réservés refusés (`name_ok`), jamais l'e-mail. Les noms ne sont pas uniques.
  `profiles.verified` (badge, plus tard) n'est modifiable que par l'éditeur : le compte n'a le droit de modifier que `display_name`,
  `privacy`, `public_name`, `trends` et `updated_at` (droits par colonne, posés aussi par `comptes.sql` et `securite.sql`).
- Parcours, tout par fonctions `security definer` appelables avec un compte seulement :
  - `community_submit(data, consent, recipe)` : demande de publication ou de modification, avec la certification et la licence
    accordée à Zeste (`consent_at`). 5 demandes en attente par compte, 300 Ko par recette, photo de son propre dossier `user-photos`.
    Une nouvelle demande pour la même recette remplace celle en attente ; une modification laisse la version validée en ligne.
  - `community_cancel(id)` ; `community_remove_request(recipe, motif)` : le retrait se demande avec un motif (10 caractères au moins).
  - `community_decide(id, accept | changes | refuse, code, réponse, photo)` : modérateur ; la photo est d'abord copiée par son appli
    dans `photos/communaute/<id>.<ext>` (espace public). `community_moderate(recipe, hide | show | close | remove)`,
    `community_reset_name(user)` (nom affiché inapproprié).
  - `community_report(recipe, motif, note)` : 20 par jour et par compte ; au 3ᵉ signalement ouvert de comptes différents, la recette est masquée.
- `community_recipes` : lisible par tous (y compris sans compte) sauf masquée ; l'auteur et la modération voient aussi les masquées.
  `author_name` suit le nom affiché (déclencheur) ; à la suppression du compte, la recette reste avec `author` et `author_name` vides
  (« Création d'un ancien membre ») et les demandes partent.
- Vue `creators` (identifiant, nom affiché) : comptes qui ont au moins une recette publiée visible, pour la future page de profil (`#/barman/<id>`, réservée).
- Nommer un modérateur (SQL Editor) : `insert into public.moderators (user_id) select id from auth.users where email = '…';`
- Ménage (pg_cron, chaque nuit à 4 h 23 UTC) : signalements et demandes traitées de plus d'un an.
- Tests : `tests/party/communaute.test.mjs` (base, lancé par `run.sh`) et `tests/party/communaute.e2e.mjs` (appli en situation, lancé par `e2e.sh`).

## Tendances

- Base (`supabase/tendances.sql`) et appli (`tendances.js`). Deux rangées sur l'accueil, au-dessus de « Pour vous » :
  « Les plus aimés » (étoiles) et « Préparés en ce moment » (comptes qui ont la recette dans leur carnet depuis 30 jours).
- `trends_compute()` (pg_cron `zeste-tendances`, chaque nuit à 3 h 17 UTC, non appelable par l'API) lit les sections `ratings` et `carnet`
  de `user_data` des comptes qui l'acceptent (`profiles.trends`, vrai par défaut, réglage dans Données › Compte), seulement pour les recettes
  du catalogue non retirées et les publications pour tous non masquées (jamais les créations perso). Une recette n'entre qu'à partir de
  5 comptes ; 50 recettes au plus par rangée. Le classement des étoiles est une moyenne pondérée (10 notes fictives à 3 ★ :
  une recette notée 5 ★ par 5 comptes ne passe pas devant une recette notée 4,7 ★ par 60) ; la note affichée est la vraie moyenne.
- Table publique `trends` (kind, recipe_id, accounts, score, rank, computed_at), réécrite seulement si le résultat change : l'appli
  la relit avec le catalogue seulement si son empreinte (dernière date et nombre de lignes) a changé, et la garde dans IndexedDB (clé `trends`).
- Une rangée n'apparaît qu'à partir de 8 recettes connues de l'appareil ; avant, l'accueil annonce les tendances « bientôt ».
- Tests : `tests/party/tendances.test.mjs` (base, lancé par `run.sh`) et `tests/party/tendances.e2e.mjs` (appli, lancé par `e2e.sh`).
