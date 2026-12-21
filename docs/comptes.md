# Comptes, synchronisation et suppression

Scripts : `supabase/comptes.sql`, `supabase/carnet.sql`, `supabase/suppression-compte.sql`, `supabase/inactifs.sql`. Code : `compte.js`.

## Comptes et synchronisation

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

## Suppression du compte

- Suppression du compte (Données › Compte › Supprimer le compte) : un code est envoyé par e-mail (`/auth/v1/otp` sans création de compte,
  modèle « Magic Link ») ; saisi dans l'appli, il ouvre une session neuve dont le jeton porte la preuve (`amr` : `otp`, avec l'heure).
  Avec ce jeton, `delete_my_account()` donne la liste des photos du compte, l'appli les efface par l'API Storage, puis la fonction supprime
  le compte (profil, données et party en cascade). Un jeton sans code validé depuis moins de 15 minutes est refusé : une session volée ou
  restée ouverte ne suffit pas. Les photos des créations sont d'abord téléchargées pour rester sur l'appareil, qui garde toutes ses données sans compte.

## Mise en route dans Supabase (une fois)

- Mise en route des comptes dans Supabase (une fois) :
  1. SQL Editor : lancer `supabase/catalogue.sql`, `supabase/comptes.sql`, puis `supabase/party.sql`, `supabase/suppression-compte.sql`, `supabase/securite.sql`, `supabase/photos-revue.sql`, `supabase/communaute.sql`, `supabase/tendances.sql` et `supabase/inactifs.sql` (après avoir rangé les deux clés dans le Vault, voir « Comptes inactifs »).
  2. Authentication › Emails › SMTP Settings : brancher Brevo (hôte `smtp-relay.brevo.com`, port 587, identifiant et clé SMTP du compte Brevo,
     expéditeur dont l'adresse ou le domaine est validé dans Brevo). L'envoi par défaut de Supabase ne va qu'aux membres de l'équipe.
  3. Authentication › Emails › Templates : modèles « Confirm signup », « Reset password » et « Magic Link » de `supabase/modeles-emails.md` (avec le code `{{ .Token }}`).
  4. Authentication › Sign In / Providers › Email : autoriser les inscriptions, garder « Confirm email » activé.
  5. Authentication › URL Configuration : l'adresse de l'appli en Site URL et dans les Redirect URLs.
  6. Authentication › Rate Limits : ajuster le nombre d'e-mails par heure si besoin.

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
