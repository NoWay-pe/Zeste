# Tests : recettes proches, mode préparation, anti-gaspi, glace et agrumes

`e2e.mjs` lance l'appli en local avec Playwright et Chrome, sans réseau vers Supabase (catalogue de secours `data.js`,
avec l'ancien jeu d'essai rechargé par `exemple.mjs` : bar de 18 bouteilles, Negroni 5 ★, Daiquiri 4 ★, Bramble 4,5 ★ ; un appareil neuf démarre vide depuis la 0.66). L'écran allumé (Wake Lock) est imité pour compter
les demandes et les libérations.

- « Pour vous » : place sur l'accueil, aucune recette déjà notée, « Proche de … » sur chaque carte, 4 cartes au plus
  par recette d'origine, une note de 1 ★ baisse les voisines, rangée absente sans note de 4 ★.
- « Dans le même esprit » : ni la recette, ni ses variantes, ni son original, ni une version personnelle ; 5 cartes visibles
  sur téléphone, jusqu'à 8 sur grand écran ; toutes les recettes du catalogue en ont ; temps de calcul.
- Mode préparation : mêmes quantités que la fiche (verre de Ma verrerie compris), étapes à toucher (et à retoucher),
  nombre de verres, rechargement, retour du téléphone, « Terminé », Échap, retour au premier plan (écran redemandé),
  recette au volume, recette sans étape, préparation maison, durées mises en évidence, quantités sous chaque étape
  (« tous les ingrédients », garnitures ignorées, substituts), clavier sur ordinateur, thème sombre.

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/e2e.mjs
```

Le passage « Servi » depuis le mode préparation, chez l'hôte d'une party, est vérifié dans `tests/party/e2e.mjs`.

`gaspi-glace.mjs`, même principe (dates posées par rapport au jour du test) :

- Anti-gaspi : règles de calcul (jours du calendrier, délai du rappel, durées de secours et colonne `keep_days` du catalogue),
  case du bar cochée (date d'office, « Pas encore ouvert », spiritueux jamais daté, date retirée en décochant), bloc de l'accueil
  (un seul, 3 lignes au plus, « Et aussi », recettes réalisables d'abord, « Encore bon », « Jeté » sans courses et « Annuler »),
  pastilles de Mon bar, fiche d'un ingrédient (date modifiable, date future refusée, œufs « Acheté le »), préparation maison
  (« Préparée aujourd'hui », durée du formulaire), synchronisation, rien dans une party, mention « durées estimées » et page Mentions.
- Liste de courses : glace par verre (shaker, verre à mélange, glaçons, glace pilée, recette au volume), agrumes (jus, quartiers,
  garniture), équivalent en bouteilles arrondi au-dessus, total affiché comme une estimation. Thème sombre et ordinateur.

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/gaspi-glace.mjs
```

Le bilan de glace et d'agrumes gardé à la fin d'une party, et le repère affiché au lancement et en pré-soirée, sont vérifiés
dans `tests/party/e2e.mjs`.

`carnet.mjs`, même principe, avec l'horloge du navigateur fixée (décembre 2026, janvier et février 2027) :

- Carnet : entrées illisibles oubliées, limite de 5 000 entrées, « Ajouter au carnet » sur la fiche (verres choisis, recette au volume
  comptée en verres de 15 cL, « Annuler »), ligne « Préparé 3 fois, la dernière… », « Terminé » en mode préparation (ajout avec
  « Annuler », rien en quittant par « ‹ Fiche », rien pour une préparation maison), onglet Carnet (regroupé par mois, recette
  supprimée, « Retirer » d'un geste avec « Annuler », entrées plus anciennes), rien dans une party, section « carnet » et fusion.
- Mon année Zeste : ouverte du 1er au 31 janvier pour l'année écoulée, dès 10 entrées ; faits choisis (une recette sur un seul fait,
  rien de ce que montre le bandeau, aucune quantité d'alcool), bandeau de l'accueil et « Plus tard », fenêtre de partage, images
  claire et sombre, fermée en février. Variété : retrouvailles, Dry January, réveillon, comparaison avec l'année d'avant,
  noms des couleurs, au moins 12 faits possibles sur un carnet varié.

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/carnet.mjs
```

Le carnet chez un invité de party, le verre « Servi » qui n'y entre pas, la synchronisation de la section « carnet » et le cas
d'une base où `carnet.sql` n'a pas encore été lancé sont vérifiés dans `tests/party/e2e.mjs`.

`credits.mjs` : crédit sous la photo d'une recette (auteur lié à la source, nom de la licence lié à son texte : CC BY, BY-SA,
BY-ND, BY-NC…, CC0, Unsplash ; rien pour une licence inconnue) et page « Mentions légales » sans liste en double.

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/credits.mjs
```

`donnees-neuves.mjs` (Supabase imité par des routes Playwright : `is_admin`, liste, dépôt et lecture de l'espace `photos-revue`) :

- Appareil neuf : bar, listes, étoiles et avis vides, catalogue complet, plus de drapeau `example`, bandeau « Le bar est vide » et
  « Remplir le bar », appareil reconnu comme intact (il prend les données du compte à la connexion).
- Mise à jour : ancien jeu d'essai intact retiré (créations et verrerie gardées) ; une bouteille, une étoile, un avis ou une liste changés,
  ou le bandeau déjà fermé : tout est gardé. Une sauvegarde de l'ancien exemple restaurée reste telle quelle.
- « Tout effacer » : confirmation, tout effacé (créations, verrerie comprises), gardé après rechargement.
- Photos à l'abri : les photos à vérifier repérées, copiées une seule fois et à l'identique, état « Les N photos sont à l'abri »,
  second clic sans envoi ; espace absent (SQL non lancé) : message clair ; compte ordinaire : rien. Version 1.0 imitée
  (`PUBLIC_RELEASE` à `true`) : verre dessiné sans compte ou avec un compte ordinaire, photo privée affichée en mode admin (blob:, jamais
  enregistrée) avec sa mention.

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/donnees-neuves.mjs
```

`pages-legales.mjs` : liens « Mentions légales » et « Confidentialité » en bas de chaque écran ; Mentions (éditeur et directeur de la
publication, contact, hébergeurs, public majeur, santé, sans la confidentialité) ; « Signaler un problème » (e-mail vers contact@, objet,
version, mode, écran, navigateur, aucune donnée perso) ; phrase sous le formulaire de compte et son lien ; Confidentialité (les
informations de l'article 13 une à une, lien CNIL, aucun tutoiement) ; thème sombre sur ordinateur ; balises Open Graph, image
1200 × 630, captures du manifeste (taille réelle = taille déclarée, proportions acceptées par Chrome).

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/pages-legales.mjs
```

`accueil.mjs` : chaque appareil imité par son user agent (Android Chrome, Samsung Internet, Firefox Android, Safari et Chrome sur iPhone,
Chrome et Firefox sur Windows, Safari sur Mac, Edge sur Linux) et l'appli installée par `display-mode`. Bienvenue (sans alcool, majeurs,
santé, focus sur le titre), installation (fenêtre du système imitée : bouton, invite ouverte, « Zeste est installée » ; gestes propres à
chaque appareil ; fenêtre au centre sur ordinateur), grille du bar (24 cases, compteur égal au catalogue, sans date d'ouverture, décocher),
compte (champ e-mail prêt), « Passer la présentation », astuces (une fois chacune, gardées après rechargement), rappel d'installation unique
(« Comment faire », Échap, « Plus tard » définitif ; jamais dans l'appli installée ni sur Firefox ordinateur), « Revoir la présentation »,
« Tout effacer », liens de recette et d'invitation, appareil déjà utilisé, clavier. Les autres suites coupent l'accueil
(`localStorage['zeste.intro'] = 'off'`).

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/accueil.mjs
```

`recherche-filtre.mjs` vérifie le passage d'une recherche au filtre des ingrédients (« Sirop de cannelle ») avec la touche Entrée
et avec la touche « Rechercher » d'un clavier de téléphone qui ne se signale pas comme Entrée (événement `search` du champ),
sans doublon ni effet quand le champ est vidé.

```sh
PLAYWRIGHT=/chemin/vers/node_modules/playwright node tests/nouveautes/recherche-filtre.mjs
```

`zeste.mjs` : unité « Zeste » et majuscule de « Zeste » dans les textes (0.71.0).

- Règles : « zeste(s) » des étapes, notes et garnitures prend la majuscule, pas « zester », « zesteur » ni « zestée » ;
  « de pamplemousse », « d'orange » ; 1 Zeste / 2 Zestes, jamais de demi-Zeste en multipliant ou en ajustant au verre.
- Recette saisie dans le formulaire (Pamplemousse, 1, Zeste) : enregistrée sur le fruit, fiche « 1 Zeste de pamplemousse »,
  manquant sans pamplemousse dans le bar, disponible avec, nombre de verres, mode préparation, agrumes des courses (1/8 de fruit),
  plus aucun « zeste » en minuscule dans le catalogue, ordinateur en thème sombre.
