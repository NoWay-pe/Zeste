# Fuite de données : conduite à tenir

Une « violation de données » : des données perso lues, copiées, modifiées ou effacées sans autorisation (base exposée, clé de service
publiée, compte admin piraté, e-mails envoyés à la mauvaise personne…).

1. **Arrêter la fuite.** Changer la clé ou le mot de passe en cause (Supabase › Settings › API, compte admin, Brevo, OVH, GitHub),
   retirer le droit fautif dans la base, fermer la page ou la fonction en cause. Ne rien effacer qui servirait à comprendre.
2. **Noter tout, tout de suite** dans `docs/rgpd/incidents.md` (à créer au premier incident) : date de découverte, ce qui s'est passé,
   données et nombre de personnes touchées, mesures prises. Ce journal est obligatoire, même pour un incident sans gravité.
3. **Évaluer le risque** pour les personnes : adresses e-mail seules (risque faible à moyen, hameçonnage), données de l'appli,
   mots de passe (hachés par Supabase, mais à faire changer).
4. **Prévenir la CNIL sous 72 heures** après la découverte, sauf si le risque est improbable : téléservice
   « Notifier une violation de données personnelles » sur cnil.fr. Une notification incomplète vaut mieux qu'une notification tardive ;
   elle se complète ensuite.
5. **Prévenir les personnes** si le risque est élevé (par exemple mots de passe ou données sensibles exposés) : e-mail clair, ce qui
   s'est passé, ce qui a été fait, ce qu'elles doivent faire (changer de mot de passe, se méfier des e-mails).
6. **Corriger la cause** (PR avec test), puis relire `supabase/securite.sql` et l'Advisor de Supabase.
