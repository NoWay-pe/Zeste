# Zeste party

Script : `supabase/party.sql`. Code : `party.js` (hôte et invités), `fiche.js` (fiche de la soirée), `qr.js` (QR code), `glace.js` (repère de glace et d'agrumes).

Un hôte connecté reçoit des invités sans compte, qui voient son bar et lui signalent leurs envies.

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
