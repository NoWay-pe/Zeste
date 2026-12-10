# Tests : recettes proches et mode préparation

`e2e.mjs` lance l'appli en local avec Playwright et Chrome, sans réseau vers Supabase (catalogue de secours `data.js`,
données d'exemple : Negroni 5 ★, Daiquiri 4 ★, Bramble 4,5 ★). L'écran allumé (Wake Lock) est imité pour compter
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
