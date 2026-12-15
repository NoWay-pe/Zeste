# Registre des traitements de Zeste

D'après le modèle de registre simplifié de la CNIL. Responsable : Noé PERRIER, éditeur de Zeste, à titre personnel
(contact@zeste-cocktail.fr). Pas de délégué à la protection des données (non obligatoire). Mis à jour le 15 décembre 2026 (mesure d'audience ajoutée).
La page « Confidentialité » de l'appli (`renderPrivacy` dans `app.js`) dit la même chose aux utilisateurs : les garder d'accord.

## 1. Comptes et synchronisation

| | |
| --- | --- |
| Finalité | Retrouver ses données sur plusieurs appareils ; sécurité du compte (confirmation de l'adresse, mot de passe oublié, code de suppression) |
| Base légale | Exécution du contrat (le compte est demandé par la personne, il est facultatif) |
| Personnes | Utilisateurs qui créent un compte |
| Données | Adresse e-mail, mot de passe (haché par Supabase Auth), dates de connexion ; données de l'appli par section (`user_data` : bar, listes, étoiles, avis, créations, préparations, collections, courses, réglages, verrerie, carnet) ; photos des créations (`user-photos`) ; profil (`profiles` : prénom affiché en party, réglages de partage) |
| Destinataires | La personne seule (règles RLS) ; l'éditeur, en tant qu'administrateur de la base, en cas de besoin technique |
| Sous-traitants | Supabase (base, Auth, stockage, région eu-west-1, Irlande) ; Brevo (envoi des e-mails, France) |
| Transferts hors UE | Supabase, Inc. est américaine : clauses contractuelles types (DPA de Supabase) |
| Durée | Jusqu'à la suppression du compte par la personne (Données › Compte › Supprimer le compte), ou 2 ans sans activité (connexion, ouverture de l'appli connectée, synchronisation) : e-mail d'avertissement à 23 mois par l'API Brevo, effacement un mois après sans retour (`supabase/inactifs.sql`). Compte jamais confirmé : effacé après 30 jours s'il est vide |
| Sécurité | RLS sur chaque table, fonctions `security definer` limitées, HTTPS, code e-mail de moins de 15 min pour supprimer le compte |

## 2. Zeste party

| | |
| --- | --- |
| Finalité | Montrer le bar de l'hôte à ses invités et recevoir leurs envies pendant une soirée |
| Base légale | Exécution du contrat (hôte) ; pour les invités sans compte, le service qu'ils demandent en rejoignant |
| Personnes | Hôtes (comptes), invités (sans compte) |
| Données | Vitrine choisie par l'hôte (bar, créations, listes, étoiles, avis publics) ; prénom et envies des invités ; secret d'invité (haché SHA-256) ; adresse IP d'un code erroné |
| Destinataires | L'hôte et ses invités |
| Sous-traitants | Supabase |
| Durée | Journal de la party : 48 h après la fin (ou tout de suite à la demande de l'hôte). Code erroné : 1 h |

## 3. Limite des essais et journaux techniques

| | |
| --- | --- |
| Finalité | Protéger le service contre les abus (essais de codes de party, robots) |
| Base légale | Intérêt légitime |
| Données | Adresse IP, type de navigateur, date |
| Sous-traitants | GitHub Pages (hébergement du site, États-Unis, cadre de protection des données UE–États-Unis ou clauses types) ; Supabase |
| Durée | 1 h pour les essais de code ; journaux des hébergeurs selon leurs propres durées |

## 4. Contact

| | |
| --- | --- |
| Finalité | Répondre aux questions, signalements de problème et demandes d'exercice des droits |
| Base légale | Intérêt légitime (répondre à qui écrit) ; obligation légale pour les demandes de droits |
| Données | Adresse e-mail, contenu du message, informations techniques jointes par « Signaler un problème » (version, navigateur, taille d'écran) |
| Sous-traitant | OVH (boîte contact@zeste-cocktail.fr, France) |
| Durée | Le temps de traiter la demande, puis suppression (au plus un an) |

## 5. Publications pour tous

| | |
| --- | --- |
| Finalité | Publier ses créations pour tous sous un nom affiché, les modérer avant publication, traiter les signalements |
| Base légale | Exécution du contrat (la publication est demandée par la personne, avec sa certification et la licence accordée à Zeste) |
| Personnes | Comptes qui publient ou signalent ; modérateurs |
| Données | Nom affiché (pas l'e-mail) ; recette et photo publiées ; demandes (date de la certification, motif, réponse de la modération) ; signalements (compte, motif, note) |
| Destinataires | Tout le monde pour les recettes publiées et le nom affiché ; la personne et la modération pour les demandes ; la modération pour les signalements |
| Sous-traitants | Supabase |
| Durée | Recette publiée : tant qu'elle n'est pas retirée (sur demande motivée), même après la suppression du compte, mais alors sans nom (« ancien membre »). Demandes traitées et signalements : 1 an. Demandes en attente : effacées avec le compte |

## 6. Tendances

| | |
| --- | --- |
| Finalité | Montrer sur l'accueil les recettes les plus aimées et les plus préparées par l'ensemble des comptes |
| Base légale | Intérêt légitime (faire découvrir les recettes appréciées), avec opposition à tout moment dans Données › Compte (`profiles.trends`) |
| Personnes | Comptes qui n'ont pas décoché « Compter les étoiles et le carnet de ce compte dans les tendances » |
| Données lues | Étoiles et carnet synchronisés, pour les recettes du catalogue et les publications pour tous seulement (jamais les créations perso) |
| Données publiées | Totaux par recette : nombre de comptes (5 au moins), moyenne des étoiles, rang. Aucun identifiant de compte |
| Destinataires | Tout le monde (table `trends`, lisible sans compte) |
| Sous-traitants | Supabase |
| Durée | Totaux remplacés chaque nuit ; seules les entrées du carnet des 30 derniers jours comptent pour « Préparés en ce moment » |

## 7. Mesure d'audience

| | |
| --- | --- |
| Finalité | Connaître la fréquentation : visites, durée, écrans utilisés, retour des visiteurs, appli installée ou non |
| Base légale | Intérêt légitime, avec opposition sur l'appareil (Confidentialité › « Ne plus compter mes visites », clé `umami.disabled`) ; « Do Not Track » respecté. Appareils de l'équipe (admin, modération) jamais comptés (clé `umami.disabled` = `equipe` dès la connexion d'un tel compte) |
| Personnes | Visiteurs de zeste-cocktail.fr, avec ou sans compte |
| Données | Nom de l'écran (jamais d'identifiant de recette, de contenu ni de lien), langue, taille d'écran, navigateur, système, type d'appareil, pays déduit de l'IP, origine du site référent, appli installée ou navigateur. Pas de cookie ; IP non conservée ; identifiant de visiteur haché (IP, navigateur, sel renouvelé chaque mois). Rien n'est lié au compte (`audience.js`) |
| Destinataires | L'éditeur (tableau de bord Umami), totaux seulement |
| Sous-traitant | Umami Cloud (Umami Software, Inc.), données stockées dans l'Union européenne |
| Transferts hors UE | Société américaine : accès possible depuis les États-Unis, encadré par ses conditions (DPA) |
| Durée | Identifiant de visiteur : un mois. Statistiques : selon l'offre Umami |

## Une fois, hors du code

- Accepter le DPA d'Umami (compte Umami Cloud) et vérifier que le site est bien dans la région UE.
- Accepter le DPA de Supabase (tableau de bord, réglages de l'organisation, « Legal Documents » ; texte sur supabase.com/legal/dpa) et celui de Brevo (paramètres du compte), et garder la date ici.
- Relire ce registre à chaque nouveau traitement.
