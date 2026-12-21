# Zeste Cocktails

Un carnet de cocktails : un catalogue de classiques, ses propres créations avec photo, son bar, et ce qu'il permet de préparer.

Zeste est une application web installable (PWA). Elle fonctionne hors ligne et garde les données de l'utilisateur sur l'appareil, dans le navigateur. Sans compte, rien n'est envoyé en ligne ; avec un compte (facultatif), les données perso sont aussi synchronisées entre les appareils. Le catalogue de départ est lu dans une base Supabase.

## Contenu du dépôt

| Fichier | Rôle |
| --- | --- |
| `index.html` | Structure de la page |
| `app.css` | Styles (téléphone et grand écran) |
| `app.js` | Logique de l'application |
| `compte.js` | Compte utilisateur et synchronisation des données perso |
| `party.js` | Zeste party dans l'appli : hôte (lancer, vitrine, envies, « Servi ») et invités (lentille « Chez l'hôte ») |
| `fiche.js` | Fiche de la soirée : faits marquants de la party, image à partager |
| `proches.js` | Recettes proches : « Dans le même esprit » sur la fiche, « Pour vous » sur l'accueil (goût, alcool de base, ingrédients, moods) |
| `prepa.js` | Mode préparation : la recette en grand, écran allumé, étapes à toucher, quantités rappelées sous chaque étape |
| `gaspi.js` | Anti-gaspi du bar : dates d'ouverture et de préparation, rappel « À utiliser bientôt » sur l'accueil, pastilles dans Mon bar |
| `glace.js` | Glace et agrumes : liste de courses (bouteilles, glace en kg, agrumes) et repère de la Zeste party tiré des parties passées |
| `carnet.js` | Carnet privé (ce qui a été préparé, onglet Carnet de la page Listes) et « Mon année Zeste » (fiche de l'année, en janvier) |
| `accueil.js` | Accueil des nouveaux venus : présentation (bienvenue, installation selon l'appareil, grille du bar, compte), astuces montrées une fois, rappel d'installation |
| `communaute.js` | Publications pour tous : recettes des membres dans le catalogue, « Publier pour tous », « Signaler », nom affiché, écran Modération, Conditions d'utilisation |
| `tendances.js` | Tendances de l'accueil (« Les plus aimés », « Préparés en ce moment ») et réglage « Compter les étoiles et le carnet de ce compte dans les tendances » |
| `audience.js` | Mesure d'audience sans cookie (Umami Cloud, UE) : un écran ou une fenêtre = une page vue, sans contenu ni lien ; opposition dans Confidentialité |
| `qr.js` | QR code du lien d'invitation (encodeur SVG intégré, sans bibliothèque) |
| `supabase/catalogue.sql` | Catalogue en ligne : tables, admins (`is_admin()`), règles de lecture publique et d'écriture admin, photos du catalogue (à lancer en premier) |
| `supabase/securite.sql` | Corrections de l'Advisor de Supabase (décembre 2026) et liste des avertissements voulus, à lancer une fois après `catalogue.sql` |
| `supabase/comptes.sql` | Tables, règles RLS et stockage des comptes (à lancer dans le SQL Editor de Supabase) |
| `supabase/modeles-emails.md` | Modèles des e-mails : confirmation, mot de passe oublié, code de suppression du compte |
| `supabase/party.sql` | Zeste party : tables, fonctions et nettoyage (à lancer dans le SQL Editor, après `comptes.sql`) |
| `supabase/suppression-compte.sql` | Suppression du compte par son propriétaire, confirmée par un code reçu par e-mail (après `party.sql`) |
| `supabase/photos-revue.sql` | Espace privé `photos-revue` : photos du catalogue dont la licence n'est pas validée, lisibles par les admins seuls (après `catalogue.sql`) |
| `supabase/communaute.sql` | Nom affiché, publication des créations pour tous avec modération avant publication, signalements, rôle « modérateur » (après `securite.sql`) |
| `supabase/tendances.sql` | Tendances : totaux calculés chaque nuit sur les comptes qui l'acceptent, 5 comptes au moins par recette (après `communaute.sql`) |
| `supabase/inactifs.sql` | Comptes sans activité depuis 2 ans : e-mail d'avertissement (API Brevo), effacement un mois après ; clés Brevo et Supabase dans le Vault (après `communaute.sql`) |
| `scripts/sauvegarde-catalogue.sh` | Copie du catalogue en ligne (et des photos rangées dans la base), lancée chaque lundi par `.github/workflows/sauvegarde-catalogue.yml` sur la branche `sauvegardes` |
| `tests/party/` | Tests de `catalogue.sql`, `securite.sql`, `party.sql` sur un Postgres local avec PostgREST, et de la party en situation dans des navigateurs (`e2e.sh`) |
| `tests/nouveautes/` | Recettes proches et mode préparation (`e2e.mjs`), anti-gaspi et liste de courses chiffrée (`gaspi-glace.mjs`), carnet et Mon année Zeste (`carnet.mjs`), appareil neuf et photos à l'abri (`donnees-neuves.mjs`), pages légales (`pages-legales.mjs`), accueil des nouveaux venus (`accueil.mjs`), en situation dans des navigateurs |
| `tests/qr/` | Test de `qr.js` : chaque QR code est relu par un décodeur indépendant (jsQR) |
| `data.js` | Données de départ : ingrédients, recettes, collections |
| `infos.js` | Fiches des ingrédients (origine, conservation, rôle en cocktail) ; recettes maison de départ dans `data.js` (`PREPS`) |
| `manifest.webmanifest` | Nom, icônes et couleurs de l'appli installée |
| `sw.js` | Fonctionnement hors ligne et mises à jour |
| `icons/` | Icônes de l'appli |
| `fonts/` | Polices, hébergées ici pour fonctionner hors ligne |

## Publier une nouvelle version

1. Modifier les fichiers.
2. Dans `sw.js`, changer `VERSION` (par exemple `zeste-0.15.1`), et `APP_VERSION` dans `app.js`.
   Numérotation : versions 0.x pendant le développement ; la 1.0 sera la première mise en ligne publique.
   Si les recettes ou ingrédients de départ changent, augmenter `DATA_VERSION` dans `data.js` : les appareils récupèrent alors les nouveautés sans toucher aux recettes modifiées par l'utilisateur.
3. Pousser sur la branche `main`. Le workflow « Mise en ligne » (`.github/workflows/mise-en-ligne.yml`) construit une copie minifiée du site
   (`scripts/construire-site.sh` : JavaScript et CSS minifiés par esbuild, sans carte source, mention de droits en tête) et la publie sur GitHub Pages en deux minutes environ.
   Les fichiers du dépôt restent tels quels : on les lit et on les modifie normalement, aucune étape de construction n'est nécessaire pour développer.
   Pour voir la version minifiée en local : `scripts/construire-site.sh /tmp/site`.

Les appareils qui ont déjà l'appli affichent alors « Une nouvelle version de Zeste est prête », avec un bouton pour mettre à jour.

## Droits

Tous droits réservés (voir `LICENSE`) : le dépôt est public seulement pour l'hébergement GitHub Pages gratuit.

## Adresse du site

Zeste est servi par GitHub Pages sur `https://zeste-cocktail.fr/` (domaine chez OVH), en remplacement de `noway-pe.github.io/Zeste/`.
La bascule se fait en deux temps, car les données de l'appareil sont liées à l'adresse du site et ne la suivent pas :
1. Version avec le bandeau « Zeste déménage » (affiché seulement sur l'ancienne adresse) : chacun ouvre l'appli, la met à jour et se connecte à un compte.
2. Fichier `CNAME` (contenu : `zeste-cocktail.fr`) à la racine, une fois la zone DNS OVH en place : GitHub Pages sert alors le domaine
   et redirige l'ancienne adresse. L'appli déjà installée tourne encore depuis son cache sur l'ancienne adresse (bandeau compris) :
   elle est à réinstaller depuis la nouvelle.

Zone DNS OVH : 4 entrées A sur le domaine nu (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`),
4 entrées AAAA (`2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`), `www` en CNAME vers `noway-pe.github.io.`
Supabase › Authentication › URL Configuration : Site URL `https://zeste-cocktail.fr/`, et les deux adresses dans les Redirect URLs.

## Données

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
- Recadrage (toutes les photos, publiées ou gardées sur l'appareil) : le cadre reste fixe, la photo se déplace et se zoome (deux doigts, molette ou curseur) et doit couvrir
  la croix. Le portrait va de 600 à 1067 px de haut (à 1067, il est aussi large que le paysage). Dézoomer au-delà du minimum ajuste sa hauteur :
  il raccourcit si c'est sa hauteur qui limite (photo plus large que 3:4), il s'élargit si c'est la largeur du paysage. La colonne portrait peut glisser à gauche ou à droite dans le paysage pour un verre décentré : le décalage est gardé
  dans la recette (`photoPx`, fraction de la largeur du fichier) et appliqué aux cadres en hauteur (`--px` dans app.css).
  Le portrait peut aussi monter ou descendre par rapport au paysage : la bande paysage n'est alors plus au milieu du fichier
  (`photoPy`, fraction de la hauteur), et les cadres en largeur suivent (`--py`).
- Photos envoyées en mode admin : espace de stockage public `photos` de Supabase, au format en croix (800 × 600 à 1067) ;
  les photos déjà dans `photos/` restent servies par GitHub Pages. Le service worker garde les photos dans un cache à part
  (`photos-zeste`), conservé d'une version à l'autre.
- Stockage : IndexedDB, sur l'appareil.
- Comptes (`compte.js`, Données › Compte) : facultatifs. Connexion par e-mail et mot de passe (Supabase Auth), comme le mode admin.
  L'adresse est confirmée à l'inscription, et un mot de passe oublié se change avec un code reçu par e-mail : dans les deux cas l'e-mail
  contient un code à saisir dans l'appli et un lien. Le code compte, car sur iPhone l'appli installée ne partage pas ses données avec Safari, où s'ouvre le lien.
  Nouveau mot de passe (inscription, oubli, changement) : 12 caractères au moins (même en minuscules seules, plus de 50 bits d'entropie, niveau de la CNIL avec la limite d'essais de Supabase), ni un des mots de passe les plus courants (`PW_COMMON`,
  même suivi de chiffres ou écrit « P@ssw0rd »), ni l'adresse e-mail (`pwProblem` dans `compte.js`). La connexion accepte toujours
  les anciens mots de passe plus courts. Côté serveur : Authentication › Providers › Email › Minimum password length = 12.
  Limite d'e-mails (Authentication › Rate Limits) : 100 par heure au lancement (Brevo gratuit : 300 par jour, partagés avec les avertissements
  des comptes inactifs). Test : `tests/nouveautes/mots-de-passe.mjs`.
  Prévu en option (`ACC_EMAIL_CODE` dans `compte.js`) : connexion sans mot de passe, par un code reçu par e-mail.
  Les données perso sont synchronisées dans la table `user_data`, une ligne par compte et par section : `bar`, `ings` (ingrédients créés),
  `lists`, `ratings`, `notes`, `recipes` (créations et recettes du catalogue modifiées), `preps`, `collections`, `shop`, `prefs` (unité, recettes vues).
  Chaque compte ne lit et n'écrit que ses lignes (RLS). Fusion section par section, à trois voies : la dernière version reçue du compte,
  gardée sur l'appareil, dit qui a changé quoi ; ajouts et suppressions des deux côtés sont gardés, et en cas de modification de la même valeur
  des deux côtés, celle de l'appareil gagne. À la première connexion, les données de l'appareil et du compte sont réunies (rien n'est supprimé),
  sauf si l'appareil est resté tel qu'à l'installation (`untouchedDevice`) : il prend alors celles du compte.
  Les photos des créations partent dans l'espace de stockage `user-photos` (dossier du compte, nom aléatoire, lecture par l'adresse publique).
  La table `profiles` garde le nom affiché aux invités d'une Zeste party et les réglages de ce qui leur est montré.
  « Se déconnecter » ne ferme que la session de l'appareil (`logout?scope=local`).
- Suppression du compte (Données › Compte › Supprimer le compte) : un code est envoyé par e-mail (`/auth/v1/otp` sans création de compte,
  modèle « Magic Link ») ; saisi dans l'appli, il ouvre une session neuve dont le jeton porte la preuve (`amr` : `otp`, avec l'heure).
  Avec ce jeton, `delete_my_account()` donne la liste des photos du compte, l'appli les efface par l'API Storage, puis la fonction supprime
  le compte (profil, données et party en cascade). Un jeton sans code validé depuis moins de 15 minutes est refusé : une session volée ou
  restée ouverte ne suffit pas. Les photos des créations sont d'abord téléchargées pour rester sur l'appareil, qui garde toutes ses données sans compte.
- Mise en route des comptes dans Supabase (une fois) :
  1. SQL Editor : lancer `supabase/catalogue.sql`, `supabase/comptes.sql`, puis `supabase/party.sql`, `supabase/suppression-compte.sql`, `supabase/securite.sql`, `supabase/photos-revue.sql`, `supabase/communaute.sql`, `supabase/tendances.sql` et `supabase/inactifs.sql` (après avoir rangé les deux clés dans le Vault, voir « Comptes inactifs »).
  2. Authentication › Emails › SMTP Settings : brancher Brevo (hôte `smtp-relay.brevo.com`, port 587, identifiant et clé SMTP du compte Brevo,
     expéditeur dont l'adresse ou le domaine est validé dans Brevo). L'envoi par défaut de Supabase ne va qu'aux membres de l'équipe.
  3. Authentication › Emails › Templates : modèles « Confirm signup », « Reset password » et « Magic Link » de `supabase/modeles-emails.md` (avec le code `{{ .Token }}`).
  4. Authentication › Sign In / Providers › Email : autoriser les inscriptions, garder « Confirm email » activé.
  5. Authentication › URL Configuration : l'adresse de l'appli en Site URL et dans les Redirect URLs.
  6. Authentication › Rate Limits : ajuster le nombre d'e-mails par heure si besoin.
- Zeste party (`supabase/party.sql`) : un hôte connecté reçoit des invités sans compte, qui voient son bar et lui signalent leurs envies.
  - La party porte un nom facultatif choisi par l'hôte (colonne `title`, 40 caractères, ex. « Soirée d'Halloween ») ; sans nom, « Chez <prénom> ».
    Le prénom de l'hôte reste à part (« Création de Noé », « Réalisables chez Noé »).
  - Dans l'appli (`party.js`) : bouton Party (deux verres) en haut de l'écran, ou dans la barre latérale sur ordinateur. L'hôte choisit ce qu'il montre
    (bar, bouteilles à ne pas proposer, préparations, créations, verrerie, étoiles, avis publics, listes, carte de la soirée), réglages gardés
    dans `profiles.privacy`. Les avis privés, la liste de courses et l'e-mail ne partent jamais.
  - Chez l'invité, « Chez l'hôte » est une lentille posée sur ses propres données (`S` devient un Proxy, `realS()` donne les vraies) :
    catalogue, filtres et accueil comptent avec le bar de l'hôte ; ses recettes (identifiants `h:…`) sont en lecture seule.
    Formulaires, écran Données et courses retirent la lentille : rien de l'hôte ne se mélange aux données de l'appareil.
    La vitrine reçue est revue champ par champ (types, longueurs, photos et liens autorisés) avant affichage.
  - L'appli de l'hôte publie une « vitrine », copie filtrée de ses données découpée en parties (bar, recettes, listes…) : les invités ne lisent jamais `user_data`.
  - Le lien et le QR code portent un jeton de 128 bits ; le code court (6 caractères, sans 0, O, 1, I ni L) est limité à 10 essais faux
    par tranche de 10 minutes et par adresse IP (en-tête `cf-connecting-ip`), et 600 par heure en tout. Chaque invité reçoit à l'arrivée
    un secret de 128 bits, gardé sur son appareil ; la base n'en garde que l'empreinte SHA-256.
  - Les tables sont dans le schéma `zeste_party`, que l'API ne publie pas : tout passe par les fonctions `party_*` (security definer).
    Limites : 30 invités présents et 100 arrivées par party, 5 envies en attente par invité, vitrine de 300 Ko, fin au plus 7 jours après le lancement.
  - Mise à jour : l'hôte interroge le serveur toutes les 5 s et l'invité toutes les 30 s, appli ouverte ; sans changement, la réponse fait une vingtaine d'octets,
    et un invité ne retélécharge que les parties de la vitrine qui ont changé (empreinte de chaque partie).
  - À la fin (bouton de l'hôte ou heure de fin), la vitrine, le code et le lien sont effacés ; le journal des envies et des verres servis reste
    48 h au plus, pour l'hôte seulement (fiche de la soirée), puis tout est effacé. Les codes faux sont oubliés après une heure.
  - Pré-soirée : une date de soirée facultative permet de lancer la party jusqu'à 6 jours avant. D'ici là, les invités voient aussi les cocktails
    à un ingrédient près et peuvent en faire une envie ; l'hôte voit ce qui manque et l'ajoute à ses courses. La fin se compte depuis la soirée.
  - « Garder la recette » : un invité copie une création de l'hôte dans son catalogue (recette d'un autre barman, champ `keptOf`).
  - Fiche de la soirée (`fiche.js`), chez l'hôte seulement : calculée sur son appareil à partir du journal (`party_recap`) et de l'état de départ
    (`snap` : bar, étoiles, liste À essayer). Chaque fait possible reçoit une note ; la fiche en garde 4 à 6, au plus 2 par thème, un invité sur 2 faits
    au plus, et les faits des 5 dernières fiches sont moins bien notés. Jamais de volume par personne ni de mot de record. Deux versions (avec ou sans
    les prénoms, sans par défaut), image 1080 × 1920 partagée par la feuille de partage du téléphone. « Garder la liste et la fiche » range la fiche
    dans la liste de la soirée (`list.fiche`, non publiée dans la vitrine), à rouvrir depuis Listes.
  - Mise en route (une fois) : Database › Extensions › activer `pg_cron`, puis lancer `supabase/party.sql` dans le SQL Editor.
    Sans `pg_cron`, tout marche quand même (chaque fonction vérifie l'heure de fin), mais les parties finies ne sont effacées qu'au lancement d'une autre party.
- Sauvegarde du catalogue : l'offre gratuite de Supabase n'en fait aucune. Chaque lundi, GitHub Actions copie les quatre tables du catalogue
  (une ligne JSON par entrée) et les photos rangées dans l'espace `photos` sur la branche `sauvegardes`, seulement si quelque chose a changé.
  Lecture avec la clé publique, comme l'appli : aucun secret, aucune donnée perso. Une sauvegarde à la demande : Actions › Sauvegarde du catalogue › Run workflow.
- Sauvegarde et restauration : onglet **Données**, avec un fichier `.json` qui inclut les photos.

## Photos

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

## Accueil des nouveaux venus

- Premier lancement d'un appareil neuf (`accueil.js`) : bienvenue, installation (dans le navigateur ; sur téléphone elle passe d'abord,
  car sur iPhone l'appli installée ne voit pas les données de Safari), grille de 24 bouteilles et ingrédients courants (`INTRO_BAR`)
  avec le compteur des recettes réalisables, compte facultatif. Plein écran sur téléphone, fenêtre au centre sur ordinateur.
  « Passer la présentation » à chaque étape. Pas de présentation sur un appareil qui a déjà des données, ni à l'ouverture d'un lien de
  recette ou d'invitation (elle attend le lancement suivant).
- Installation selon l'appareil (`installHow`) : fenêtre du système quand Chrome ou Edge la proposent ; sinon les gestes d'iPhone et iPad
  (Partager › Sur l'écran d'accueil, Ouvrir comme app web), d'Android (menu ⋮), de Samsung Internet (passer par Chrome), de Safari sur Mac
  (Fichier › Ajouter au Dock), de Chrome et Edge sur ordinateur ; Firefox sur ordinateur n'installe pas, ce qui est dit simplement.
- Astuces montrées une fois : Préparer (première fiche), filtres (premier passage dans le catalogue), party (accueil, à la 2ᵉ ouverture).
  Un seul rappel d'installation, à la 3ᵉ ouverture dans le navigateur. Données › À propos › « Revoir la présentation » remet tout à zéro.
- État de l'appareil, jamais synchronisé : `S.intro` (`done`, `opens`, `tips`) et `S.installDismissed`. « Tout effacer » garde `S.intro`.
- Tests automatiques : `localStorage['zeste.intro'] = 'off'` coupe présentation, astuces et rappel (les suites qui ne testent pas l'accueil le posent).

## Publications pour tous (communauté)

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

## Comptes inactifs

- `supabase/inactifs.sql`, tout dans le schéma `zeste_compte` (non publié par l'API) ; aucun code dans l'appli.
- Activité d'un compte (`zeste_compte.last_seen`) : la plus récente de la création, de la connexion, d'une session rafraîchie
  (l'appli connectée qui s'ouvre) et d'une synchronisation (`user_data.updated_at`).
- `zeste_compte.run()` (pg_cron `zeste-inactifs`, 2 h 41 et 3 h 41 UTC ; le second passage lit les réponses de Brevo, que pg_net ne garde que 6 h) :
  1. comptes confirmés sans activité depuis 23 mois : e-mail d'avertissement par l'API Brevo (100 par nuit au plus), refait si Brevo l'a refusé ou perdu ;
  2. un compte qui revient est retiré de la liste ;
  3. 30 jours après un avertissement accepté par Brevo, sans retour : photos effacées par l'API Storage (un fichier ne s'efface pas par SQL),
     puis le compte la nuit suivante, une fois les photos parties (cascade comme `delete_my_account`, recettes publiées gardées sans nom) ;
  4. comptes jamais confirmés depuis 30 jours, sans données ni photo : effacés sans e-mail.
  Les admins ne sont jamais avertis ni effacés.
- Clés à ranger une fois dans le Vault (SQL Editor) : `select vault.create_secret('<clé API Brevo>', 'zeste_brevo');` et
  `select vault.create_secret('<clé secrète Supabase sb_secret_…>', 'zeste_service');`. Sans clé Brevo, rien n'est envoyé ni effacé.
- Clé Brevo : une clé inutilisée 90 jours expire chez Brevo ; `run()` la lit une fois par semaine (statistiques, rien n'est envoyé),
  et `status()` donne la dernière réponse (`cle_brevo` : 200 = bonne, 401 = expirée). Clé créée avec accès restreint : « Emails transactionnels » = Tous.
- Essai du branchement Brevo : `select zeste_compte.test_mail('<adresse>');` envoie l'avertissement à cette adresse, sans rien noter ni effacer
  (réponse : `select status_code, content from net._http_response where id = <numéro>;`, 201 = accepté).
- État sans rien envoyer : `select zeste_compte.status();` (clés rangées, comptes inactifs depuis 23 mois, avertis, envois à refaire).
- Tests : `tests/party/inactifs.test.mjs` (lancé par `run.sh`, pg_net et Vault imités par `tests/party/net-vault-mini.sql`, temps simulé).

## Confidentialité et RGPD

- Page **Confidentialité** (`renderPrivacy` dans `app.js`, lien en bas de chaque écran et sous le formulaire de compte) : les informations
  de l'article 13 du RGPD (responsable, données sans et avec compte, party, bases légales, prestataires et lieux, durées, droits, CNIL).
  Elle décrit ce que fait l'appli : à mettre à jour avec chaque nouveau traitement, comme `docs/rgpd/registre.md`.
- `docs/rgpd/registre.md` : registre des traitements (modèle CNIL) ; `docs/rgpd/fuite.md` : conduite à tenir en cas de fuite de données.
- « Signaler un problème » (Données › À propos, Mentions légales) : un e-mail pré-rempli vers `ZESTE_CONTACT` (`gaspi.js`) avec la version,
  le mode (installée ou navigateur), la taille d'écran et le navigateur. Aucun outil de suivi d'erreurs : ce serait un traceur tiers.
- Aperçu des liens : balises Open Graph dans `index.html`, image `icons/og.png` (1200 × 630).
- Fenêtre « Installer » (Android, ordinateur) : captures `icons/captures/` déclarées dans `screenshots` du manifeste, refaites par
  `scripts/captures-manifeste.mjs` (version publique imitée, photos sans crédit à afficher seulement : faites pour Zeste ou licence Unsplash).
