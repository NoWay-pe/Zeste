/* Mesure d'audience : Umami Cloud, sans cookie, données stockées dans l'Union européenne.
   Chaque écran ou fenêtre ouvert compte comme une page vue (« /bar », « /fenetre/recette »…), ce qui donne
   le nombre de visites, leur durée, les écrans utilisés et le retour des visiteurs (rapport « Retention » d'Umami).
   N'est jamais envoyé : l'identifiant ou le nom d'une recette, le contenu de l'appli, un lien de party,
   ni l'adresse de la page (le script est chargé avec data-auto-track="false" : ce fichier choisit seul ce qui part).
   Opposition : la clé « umami.disabled » du localStorage, que le script d'Umami relit avant chaque envoi ;
   réglable dans Confidentialité. Les appareils de l'équipe (admin, modération) ne sont jamais comptés : dès qu'un tel compte
   y est connecté, la clé prend la valeur « equipe » et reste après la déconnexion. Hors ligne ou avec un bloqueur, window.umami manque et rien ne se passe. */
const AUD_OFF = 'umami.disabled';
const AUD_VIEWS = { home: 'accueil', catalogue: 'catalogue', bar: 'bar', lists: 'listes', shop: 'courses', data: 'donnees', about: 'mentions-legales', privacy: 'confidentialite', terms: 'conditions', mod: 'moderation' };
const AUD_SHEETS = { detail: 'recette', form: 'edition-recette', ing: 'ingredient', prep: 'preparation-maison', pform: 'edition-preparation', coll: 'collection', colled: 'edition-collection', party: 'party', make: 'mode-preparation', pmake: 'mode-preparation' };
const AUD = { last: '', ref: '' };
const AUD_TEAM = 'equipe';
// Site d'où vient la visite : son origine seulement, jamais le chemin (un lien peut porter un code).
try { const r = document.referrer && new URL(document.referrer); if (r && r.origin !== location.origin) AUD.ref = r.origin; } catch (e) { }

const audOff = () => { try { return !!localStorage.getItem(AUD_OFF); } catch (e) { return true; } };
const audTeamNow = () => (typeof ADMIN !== 'undefined' && ADMIN.ok) || (typeof CM !== 'undefined' && CM.mod);
const audTeam = () => { try { return localStorage.getItem(AUD_OFF) === AUD_TEAM; } catch (e) { return false; } };
function audScreen() {
  if (audTeamNow() && !audTeam()) try { localStorage.setItem(AUD_OFF, AUD_TEAM); } catch (e) { }
  if (!window.umami || audOff()) return;
  const s = sheetState ? 'fenetre/' + (AUD_SHEETS[sheetState.type] || 'autre') : (AUD_VIEWS[UI.view] || 'autre');
  const name = (partyLens() && !sheetState ? 'party/' : '') + s;
  if (name === AUD.last) return; // un nouvel affichage du même écran ne compte pas
  AUD.last = name;
  const ref = AUD.ref; AUD.ref = '';
  umami.track(p => ({ ...p, url: '/' + name, referrer: ref, tag: isStandalone() ? 'appli' : 'navigateur' }));
}
// Le script d'Umami (defer) arrive après le premier affichage : le premier écran part au chargement de la page.
window.addEventListener('load', audScreen);

const audPanelHTML = () => audTeamNow() || audTeam()
  ? `<p><b>Appareil de l'équipe Zeste (admin ou modération) : ses visites ne sont jamais comptées.</b></p>${audTeamNow() ? '' : `<div class="row-btns"><button class="btn small" data-act="aud-on">Compter de nouveau les visites de cet appareil</button></div>`}`
  : audOff()
  ? `<p><b>Le comptage est arrêté sur cet appareil.</b></p><div class="row-btns"><button class="btn small" data-act="aud-on">Compter de nouveau mes visites</button></div>`
  : `<p class="hint">Les visites de cet appareil sont comptées.</p><div class="row-btns"><button class="btn small" data-act="aud-off">Ne plus compter mes visites</button></div>`;
function audAct(a) {
  if (a === 'aud-see') { const el = $('#audience'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; }
  try {
    if (a === 'aud-off') localStorage.setItem(AUD_OFF, '1');
    else if (a === 'aud-on') { localStorage.removeItem(AUD_OFF); AUD.last = ''; }
    else return false;
  } catch (e) { return true; }
  const p = $('#aud-panel'); if (p) p.innerHTML = audPanelHTML();
  toast(a === 'aud-off' ? 'Visites de cet appareil plus comptées.' : 'Visites de cet appareil comptées de nouveau.');
  return true;
}
