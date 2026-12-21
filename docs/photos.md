# Photos

## Recadrage et stockage

- Recadrage (toutes les photos, publiées ou gardées sur l'appareil) : le cadre reste fixe, la photo se déplace et se zoome (deux doigts, molette ou curseur) et doit couvrir
  la croix. Le portrait va de 600 à 1067 px de haut (à 1067, il est aussi large que le paysage). Dézoomer au-delà du minimum ajuste sa hauteur :
  il raccourcit si c'est sa hauteur qui limite (photo plus large que 3:4), il s'élargit si c'est la largeur du paysage. La colonne portrait peut glisser à gauche ou à droite dans le paysage pour un verre décentré : le décalage est gardé
  dans la recette (`photoPx`, fraction de la largeur du fichier) et appliqué aux cadres en hauteur (`--px` dans app.css).
  Le portrait peut aussi monter ou descendre par rapport au paysage : la bande paysage n'est alors plus au milieu du fichier
  (`photoPy`, fraction de la hauteur), et les cadres en largeur suivent (`--py`).
- Photos envoyées en mode admin : espace de stockage public `photos` de Supabase, au format en croix (800 × 600 à 1067) ;
  les photos déjà dans `photos/` restent servies par GitHub Pages. Le service worker garde les photos dans un cache à part
  (`photos-zeste`), conservé d'une version à l'autre.

## Format des fichiers

Fichiers JPEG de 800 px de large dans `photos/`, nommés d'après l'id de la recette (`photos/french-75.jpg`), déclarés dans `PHOTOS` (`data.js`).

Format « en croix », centré sur le verre, pour un seul fichier par recette quel que soit l'affichage :

- la **bande centrale de 600 px de haut**, sur toute la largeur : cadrage paysage (4:3), utilisé par le catalogue et la fiche recette ;
- la **colonne centrale**, large des 3/4 de la hauteur de l'image, sur toute la hauteur (600 à 1000 px) : cadrage portrait (3:4), utilisé par les cartes de l'accueil ;
- les **quatre coins** ne servent à aucun cadrage : couleur unie, qui ne pèse presque rien.

Les deux cadrages ont le même centre, placé sur le verre : chaque cadre de l'appli (4:3, 16:9, 3:4, carré) reste centré sur lui. Quand le verre est plus haut que la bande paysage, c'est le haut du verre (bord et garniture) qui est gardé : la bande paysage commence juste au-dessus, et seul le pied peut être coupé. Une garniture qui se devine même rognée (paille, rondelle sur le bord) peut être coupée en haut ; une garniture essentielle (tour de citron du Crusta…) jamais. Une photo 800 × 600 classique fonctionne aussi.

## Photos et licences

Les photos du dossier `photos/` ont chacune un statut dans `PHOTO_STATUS` (`data.js`) :

- `'ok'` : utilisable publiquement. Photo faite pour Zeste (sans crédit), photo sous licence libre dont les conditions sont respectées (crédit et lien dans `PHOTO_CREDITS`), ou photo avec l'accord de l'auteur. Ne marquer `'ok'` qu'après avoir vérifié la licence sur la page source.
- `'test'` : pour les essais seulement (droits réservés, banque d'images payante…).
- Absente de la liste : non vérifiée, traitée comme non utilisable en version publique.

Pendant le développement (`PUBLIC_RELEASE = false`), toutes les photos s'affichent, avec un rappel sur les fiches dont la licence n'est pas validée. L'onglet **Données** liste les photos « à vérifier » et « pour les essais seulement ».

Pour la mise en ligne publique (1.0) :

1. Valider ou retirer chaque photo non vérifiée.
2. Passer `PUBLIC_RELEASE` à `true` et augmenter `DATA_VERSION` dans `data.js`. Seules les photos `'ok'` sont alors affichées ; les autres reviennent à l'illustration du verre, y compris sur les appareils qui ont déjà l'appli.
3. Retirer du dépôt les fichiers des photos non validées (`photos/…`) : le filtre les masque dans l'appli, mais tant que les fichiers sont publiés sur GitHub Pages, quelqu'un peut les télécharger à leur adresse. Garder leurs lignes dans `PHOTOS` : elles disent au mode admin quelles photos lire dans l'espace privé.

Avant l'étape 3, mettre ces photos à l'abri : lancer `supabase/photos-revue.sql`, puis, en mode admin, Données › Photos avant la 1.0 › « Copier les photos dans l'espace privé » (une photo déjà copiée ne l'est pas deux fois). Une fois `PUBLIC_RELEASE` à `true`, le mode admin les lit dans cet espace avec le jeton du compte et les affiche, gardées en mémoire le temps de la session (adresses `blob:`, jamais enregistrées), avec la mention « Photo à vérifier, visible en mode admin seulement ». Un compte ordinaire ne les demande jamais.

La page **Mentions légales** (Données › À propos, ou lien en bas de chaque écran) donne l'éditeur (`EDITOR` dans `app.js`) et l'hébergeur, les sources des recettes, les crédits des photos, les durées de conservation, les polices et la mention « L'abus d'alcool est dangereux pour la santé. À consommer avec modération. ».
