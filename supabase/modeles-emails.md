# Modèles d'e-mails des comptes Zeste

À coller dans Supabase › Authentication › Emails › Templates (modifiables dès qu'un serveur SMTP perso est branché).
Chaque e-mail contient le **code** (`{{ .Token }}`), à saisir dans l'appli, et le **lien**, qui marche s'il est ouvert sur l'appareil.
Le code compte : sur iPhone, l'appli installée ne voit pas ce qui s'ouvre dans Safari.

## Confirm signup

Sujet : `Confirme ton adresse pour Zeste`

```html
<h2>Bienvenue sur Zeste</h2>
<p>Pour finir ton inscription, saisis ce code dans l'appli :</p>
<p style="font-size:28px;font-weight:700;letter-spacing:4px">{{ .Token }}</p>
<p>Ou ouvre ce lien sur l'appareil où tu utilises Zeste : <a href="{{ .ConfirmationURL }}">confirmer mon adresse</a>.</p>
<p>Si tu n'as pas créé de compte Zeste, ignore cet e-mail.</p>
```

## Reset password

Sujet : `Ton code pour changer de mot de passe Zeste`

```html
<h2>Nouveau mot de passe</h2>
<p>Saisis ce code dans l'appli, avec ton nouveau mot de passe :</p>
<p style="font-size:28px;font-weight:700;letter-spacing:4px">{{ .Token }}</p>
<p>Ou ouvre ce lien sur l'appareil où tu utilises Zeste : <a href="{{ .ConfirmationURL }}">choisir un nouveau mot de passe</a>.</p>
<p>Si tu n'as rien demandé, ignore cet e-mail : ton mot de passe ne change pas.</p>
```
