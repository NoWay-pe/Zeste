# Modèles d'e-mails des comptes Zeste

À coller dans Supabase › Authentication › Emails › Templates (modifiables dès qu'un serveur SMTP perso est branché).
Chaque e-mail contient le **code** (`{{ .Token }}`), à saisir dans l'appli, et le **lien**, qui marche s'il est ouvert sur l'appareil.
Le code compte : sur iPhone, l'appli installée ne voit pas ce qui s'ouvre dans Safari.

## Confirm signup

Sujet : `Confirmation de l'adresse e-mail pour Zeste`

```html
<h2>Bienvenue sur Zeste</h2>
<p>Pour terminer l'inscription, saisir ce code dans l'appli :</p>
<p style="font-size:28px;font-weight:700;letter-spacing:4px">{{ .Token }}</p>
<p>Ou ouvrir ce lien sur l'appareil où Zeste est utilisé : <a href="{{ .ConfirmationURL }}">confirmer l'adresse</a>.</p>
<p>Sans demande d'inscription à Zeste, cet e-mail peut être ignoré.</p>
```

## Reset password

Sujet : `Code pour changer le mot de passe Zeste`

```html
<h2>Nouveau mot de passe</h2>
<p>Saisir ce code dans l'appli, avec le nouveau mot de passe :</p>
<p style="font-size:28px;font-weight:700;letter-spacing:4px">{{ .Token }}</p>
<p>Ou ouvrir ce lien sur l'appareil où Zeste est utilisé : <a href="{{ .ConfirmationURL }}">choisir un nouveau mot de passe</a>.</p>
<p>Sans demande de changement, cet e-mail peut être ignoré : le mot de passe reste le même.</p>
```
