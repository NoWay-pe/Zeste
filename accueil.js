/* ---------- Accueil des nouveaux venus (1.0) ----------
   En deux temps : d'abord installer l'appli si on le souhaite (dans le navigateur), puis une présentation courte : bienvenue,
   remplir le bar d'un geste (24 bouteilles courantes, compteur des recettes réalisables), compte facultatif. Le reste s'apprend
   par trois astuces montrées une fois, au moment où elles servent (Préparer, filtres, party), et un seul rappel d'installation
   après 3 ouvertures dans le navigateur. Données › « Revoir la présentation » remet tout à zéro.
   Pourquoi installer d'abord : sur iPhone et iPad, l'appli installée ne partage pas ses données avec Safari.
   État de l'appareil, jamais synchronisé : S.intro = { done, opens, tips: { prep, filters, party } } (S.installDismissed : rappel refusé).
   Un appareil déjà utilisé (données présentes) ne voit ni la présentation ni les astuces. */
const INTRO_BAR = ['gin', 'vodka', 'rhum-blanc', 'rhum-ambre', 'tequila', 'bourbon', 'cognac', 'campari', 'vermouth-rouge', 'vermouth-sec', 'triple-sec', 'prosecco',
  'angostura', 'citron', 'citron-vert', 'orange', 'ananas', 'sirop-sucre', 'grenadine', 'menthe', 'eau-gazeuse', 'tonic', 'ginger-beer', 'cola'];
const TIPS = ['prep', 'filters', 'party'];
/* Pour les tests automatiques seulement : localStorage « zeste.intro » = « off » coupe présentation, astuces et rappel. */
const introOff = () => { try { return localStorage.getItem('zeste.intro') === 'off'; } catch (e) { return false; } };
const IN = { step: null, only: false, installed: false, trail: [] }; // only : fenêtre ouverte pour l'installation seule (rappel, Données) ; trail : étapes déjà vues, pour « Retour »
function introState() {
  const d = realS();
  if (!isPlainObj(d.intro)) d.intro = { done: false, opens: 0, tips: {} };
  if (!isPlainObj(d.intro.tips)) d.intro.tips = {};
  return d.intro;
}

/* ---------- appareil et navigateur ---------- */
function platform() {
  const ua = navigator.userAgent, ios = isIOS(), android = /Android/i.test(ua);
  const os = ios ? 'ios' : android ? 'android' : /Macintosh|Mac OS X/i.test(ua) ? 'mac' : /Windows/i.test(ua) ? 'windows' : /Linux|CrOS/i.test(ua) ? 'linux' : 'other';
  const firefox = /Firefox|FxiOS/i.test(ua), edge = /Edg(e|A|iOS)?\//i.test(ua), samsung = isSamsung();
  const safari = /Safari/i.test(ua) && !/Chrome|Chromium|CriOS|FxiOS|EdgiOS|OPiOS|Android/i.test(ua);
  return { os, mobile: ios || android, firefox, edge, samsung, safari };
}
const SHARE_SVG = '<svg class="ico-inline" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M6 11H5v10h14V11h-1"/></svg>';
const DOTS_SVG = '<svg class="ico-inline" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const INSTALL_SVG = '<svg class="ico-inline" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 7v6M9.5 10.5 12 13l2.5-2.5M8 21h8"/></svg>';
/* Comment installer sur cet appareil : { html, ok } (ok : l'installation est possible ici). */
function installHow() {
  const p = platform(), k = s => `<span class="kbd">${s}</span>`;
  if (isStandalone() || IN.installed) return { ok: false, html: `<p>Zeste est installée sur cet appareil. Elle s'ouvre depuis ${p.mobile ? "l'écran d'accueil" : p.os === 'mac' ? 'le Dock ou le Launchpad' : 'le menu des applications'}.</p>` };
  if (p.samsung) return { ok: true, html: `<p>Samsung Internet installe les applis web de façon incomplète : Google Play Protect affiche alors une fausse alerte. Pour une installation propre, ouvrir ce site dans <b>Chrome</b>, puis menu ${DOTS_SVG} › ${k('Installer l\'application')}.</p>` };
  if (deferredInstall) return { ok: true, html: `<p>Ce bouton ajoute Zeste ${p.mobile ? "à l'écran d'accueil" : 'aux applications de l\'ordinateur'}, en une seule étape.</p><div class="row-btns"><button type="button" class="btn primary" data-act="install">Installer Zeste</button></div>` };
  if (p.os === 'ios') return { ok: true, html: `<ol class="intro-steps"><li>Toucher ${p.safari ? `Partager ${SHARE_SVG}, en bas de l'écran (en haut sur iPad)` : `le bouton Partager ${SHARE_SVG} du navigateur`}.</li><li>Choisir ${k('Sur l\'écran d\'accueil')} (faire défiler la liste si besoin).</li><li>Laisser ${k('Ouvrir comme app web')} activé, puis toucher ${k('Ajouter')}.</li></ol>
    <p class="intro-warn">Sur iPhone et iPad, l'appli installée ne voit pas les données saisies dans le navigateur. Mieux vaut l'installer maintenant, puis l'ouvrir depuis l'écran d'accueil.</p>` };
  if (p.os === 'android') return { ok: true, html: `<ol class="intro-steps"><li>Ouvrir le menu ${DOTS_SVG} du navigateur.</li><li>Choisir ${k('Installer l\'application')} ou ${k('Ajouter à l\'écran d\'accueil')}.</li></ol>` };
  if (p.firefox) return { ok: false, html: `<p>Firefox n'installe pas les applis web sur ordinateur. Pour installer Zeste, ouvrir ce site dans Chrome ou Edge. Sans installation, Zeste fonctionne aussi très bien dans Firefox.</p>` };
  if (p.os === 'mac' && p.safari) return { ok: true, html: `<ol class="intro-steps"><li>Dans la barre des menus, choisir ${k('Fichier')} › ${k('Ajouter au Dock')} (macOS Sonoma et suivants).</li><li>Zeste s'ouvre ensuite depuis le Dock, comme une appli.</li></ol>` };
  if (!p.mobile) return { ok: true, html: `<ol class="intro-steps"><li>Cliquer sur l'icône ${INSTALL_SVG} à droite de la barre d'adresse, ou ouvrir le menu du navigateur.</li><li>Choisir ${k('Installer Zeste')} (Chrome) ou ${k('Installer cette application')} (Edge).</li></ol>` };
  return { ok: true, html: `<p>Dans le menu du navigateur, chercher ${k('Installer l\'application')} ou ${k('Ajouter à l\'écran d\'accueil')}.</p>` };
}

/* ---------- fenêtre de présentation ---------- */
const readyCount = () => { const own = ownedSet(); return realS().recipes.filter(r => !analyze(r, own).miss.length).length; };
function introHTML() {
  const p = platform(), browser = !isStandalone() && !IN.installed;
  const back = !IN.only && IN.trail.length ? `<button type="button" class="btn ghost small intro-back" data-act="intro-back">‹ Retour</button>` : '';
  const skip = IN.only ? '' : `<div class="intro-top">${back}<button type="button" class="btn link small intro-skip" data-act="intro-done">Passer la présentation</button></div>`;
  const dots = n => IN.only ? '' : `<p class="intro-dots" aria-hidden="true">${(browser ? ['hello', 'install', 'bar', 'account'] : ['hello', 'bar', 'account']).filter(s => s !== 'account' || !ACC.s).map(s => `<span class="${s === n ? 'on' : ''}"></span>`).join('')}</p>`;
  if (IN.step === 'hello') return `${skip}
    <div class="intro-logo" aria-hidden="true"><svg width="56" height="56" viewBox="0 0 512 512"><rect x="16" y="16" width="480" height="480" rx="108" fill="#8A2F6E"/><g transform="translate(256 262)"><path d="M-104 -96 H104 L0 22 Z" fill="#FFF"/><path d="M-80 -78 H80 L0 12 Z" fill="#F2C14E"/><rect x="-7" y="18" width="14" height="88" rx="4" fill="#FFF"/><rect x="-56" y="100" width="112" height="14" rx="7" fill="#FFF"/><circle cx="74" cy="-104" r="26" fill="#FFF"/><circle cx="74" cy="-104" r="17" fill="#F2C14E"/></g></svg></div>
    <h2 class="intro-t" id="intro-t">Bienvenue dans Zeste</h2>
    <ul class="intro-list"><li>Des centaines de recettes de cocktails, avec ou sans alcool.</li><li>Le bar de la maison : Zeste montre tout ce qu'il permet de préparer.</li><li>Des créations personnelles, avec photo, à garder pour soi ou à publier pour tous.</li><li>Zeste party : pendant une soirée, les invités consultent le bar depuis leur téléphone et y choisissent leurs envies.</li></ul>
    <p class="hint">Zeste s'adresse aux personnes majeures. L'abus d'alcool est dangereux pour la santé, à consommer avec modération.</p>
    ${dots('hello')}
    <div class="intro-btns">${browser && p.mobile ? `<button type="button" class="btn primary" data-act="intro-go" data-v="install">Installer l'appli</button><button type="button" class="btn" data-act="intro-go" data-v="bar">Continuer dans le navigateur</button>`
      : browser ? `<button type="button" class="btn primary" data-act="intro-go" data-v="bar">Commencer</button><button type="button" class="btn" data-act="intro-go" data-v="install">Installer l'appli</button>`
      : `<button type="button" class="btn primary" data-act="intro-go" data-v="bar">Commencer</button>`}</div>`;
  if (IN.step === 'install') { const h = installHow(); return `${skip}
    <h2 class="intro-t" id="intro-t">Installer Zeste</h2>
    <p>Une fois installée, Zeste s'ouvre comme une appli, en plein écran, même sans connexion. Aucun passage par un magasin d'applications.</p>
    ${h.html}${dots('install')}
    <div class="intro-btns">${IN.only ? `<button type="button" class="btn" data-act="intro-close">Fermer</button>` : `<button type="button" class="btn${h.ok ? '' : ' primary'}" data-act="intro-go" data-v="bar">${IN.installed ? 'Continuer ici' : 'Continuer dans le navigateur'}</button>`}</div>`; }
  if (IN.step === 'bar') { const own = new Set(realS().owned), n = readyCount(), picked = INTRO_BAR.filter(id => own.has(id)).length;
    return `${skip}
    <h2 class="intro-t" id="intro-t">Le bar de la maison</h2>
    <p>Sélectionner les bouteilles et ingrédients déjà à la maison : le nombre de recettes réalisables s'affiche en dessous. D'autres ingrédients s'ajoutent à tout moment dans l'onglet Mon bar.</p>
    <div class="intro-grid" role="group" aria-label="Bouteilles et ingrédients courants">${INTRO_BAR.filter(id => realS().ings[id]).map(id => `<button type="button" class="chip${own.has(id) ? ' on' : ''}" data-act="intro-bottle" data-v="${id}" aria-pressed="${own.has(id)}">${esc(realS().ings[id].name)}</button>`).join('')}</div>
    <p class="intro-count" aria-live="polite"><b>${n}</b> ${plural(n, 'recette')} ${n > 1 ? 'réalisables' : 'réalisable'}</p>
    ${dots('bar')}
    <div class="intro-btns"><button type="button" class="btn primary" data-act="intro-go" data-v="account">${picked ? 'Continuer' : 'Passer cette étape'}</button></div>`; }
  if (IN.step === 'account') return `${skip}
    <h2 class="intro-t" id="intro-t">Un compte, si besoin</h2>
    <p>Un compte garde en ligne le bar, les listes, les étoiles, les avis, les créations et le carnet, pour les retrouver sur chaque appareil connecté.</p>
    <p class="hint">Facultatif : sans compte, tout reste sur cet appareil. L'adresse e-mail sert seulement au compte (connexion, codes de sécurité) et n'est jamais montrée aux autres.</p>
    ${dots('account')}
    <div class="intro-btns"><button type="button" class="btn primary" data-act="intro-account">Créer un compte ou se connecter</button><button type="button" class="btn" data-act="intro-done">Plus tard</button></div>`;
  return '';
}
function introRender() {
  let el = $('#intro');
  if (!IN.step) { if (el) { el.remove(); unlockScroll(); } return; }
  if (!el) { el = document.createElement('div'); el.id = 'intro'; el.className = 'intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'intro-t'); el.innerHTML = '<div class="intro-in"></div>'; document.body.appendChild(el); lockScroll(); }
  const inner = el.querySelector('.intro-in'), keep = inner.scrollTop, same = el.dataset.step === IN.step;
  inner.innerHTML = introHTML(); el.dataset.step = IN.step;
  if (same) inner.scrollTop = keep; else { inner.scrollTop = 0; const f = inner.querySelector('.intro-t'); if (f) { f.tabIndex = -1; f.focus({ preventScroll: true }); } }
}
function introOpen(step, only) { IN.step = step; IN.only = !!only; IN.trail = []; introRender(); }
function introDone() {
  const st = introState(); st.done = true; IN.step = null; IN.only = false; IN.trail = []; save(); introRender();
  if (UI.view !== 'home') navView('home'); else render();
}
/* Au démarrage, avant le premier affichage : une ouverture de plus (astuce party, rappel d'installation). */
function introCountOpen() { const st = introState(); st.opens = (+st.opens || 0) + 1; }
/* Au démarrage, après le premier affichage. */
function introBoot() {
  const st = introState();
  if (!st.done && !introOff()) {
    if (!untouchedDevice(realS())) { st.done = true; TIPS.forEach(k => { st.tips[k] = 1; }); } // appareil déjà utilisé
    else if (!/^#\/party\//.test(location.hash) && !(typeof PT !== 'undefined' && PT.g) && !sheetState) introOpen('hello'); // lien d'invitation ou de recette : plus tard
  }
  save();
}
/* Données › Revoir la présentation : présentation, astuces et rappel d'installation remis à zéro. */
function introReplay() { const st = introState(); st.done = false; st.tips = {}; realS().installDismissed = false; save(); introOpen('hello'); }

/* ---------- astuces ---------- */
const tipOn = k => !introOff() && !IN.step && introState().done && !introState().tips[k] && !partyLens();
const tipHTML = (k, text) => tipOn(k) ? `<div class="tip" role="note"><p><b>Astuce.</b> ${text}</p><button type="button" class="btn small" data-act="intro-tip" data-v="${k}">Compris</button></div>` : '';
const tipPrep = () => tipHTML('prep', '« Préparer » affiche la recette en grand, étape par étape, et garde l\'écran allumé.');
const tipFilters = () => tipHTML('filters', 'Les filtres trouvent un cocktail par goût, alcool ou niveau ; « Réalisables » ne garde que ce que permet le bar.');
const tipParty = () => introState().opens >= 2 ? tipHTML('party', 'Avec Zeste party (le bouton aux deux verres), les invités voient le bar et choisissent leurs envies depuis leur téléphone, sans compte.') : '';

/* ---------- rappel d'installation : un seul, après 3 ouvertures dans le navigateur ---------- */
function installNagHTML() {
  if (introOff() || isStandalone() || realS().installDismissed || partyLens()) return '';
  const st = introState(); if (!st.done || st.opens < 3 || !installHow().ok) return '';
  return `<div class="note-banner install"><p><b>Installer Zeste</b> pour l'ouvrir comme une appli, même hors ligne.</p><div class="row-btns"><button class="btn small ghost" data-act="install-later">Plus tard</button>${deferredInstall ? '<button class="btn small primary" data-act="install">Installer</button>' : '<button class="btn small primary" data-act="intro-install">Comment faire</button>'}</div></div>`;
}

function introAct(a, b) {
  switch (a) {
    case 'intro-go': if (b.dataset.v === 'account' && ACC.s) { introDone(); return true; }
      IN.trail.push(IN.step); IN.step = b.dataset.v; introRender(); return true;
    case 'intro-back': if (IN.trail.length) { IN.step = IN.trail.pop(); introRender(); } return true;
    case 'intro-bottle': {
      const d = realS(), v = b.dataset.v;
      d.owned = d.owned.includes(v) ? d.owned.filter(x => x !== v) : [...d.owned, v];
      if (!d.owned.includes(v)) freshOnOwn(v, false); // pas de date d'ouverture ici : on ne sait pas quand la bouteille a été ouverte
      save(); introRender(); return true;
    }
    case 'intro-account': introDone(); navView('data'); setTimeout(() => { const i = $('#acc-email'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }, 50); return true;
    case 'intro-done': introDone(); return true;
    case 'intro-close': IN.step = null; IN.only = false; introRender(); render(); return true;
    case 'intro-install': introOpen('install', true); return true;
    case 'intro-replay': introReplay(); return true;
    case 'intro-tip': {
      introState().tips[b.dataset.v] = 1; save();
      const t = b.closest('.tip'); if (t) t.remove();
      return true;
    }
  }
  return false;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && IN.step && IN.only) { IN.step = null; IN.only = false; introRender(); } });
window.addEventListener('appinstalled', () => { IN.installed = true; if (IN.step === 'install') introRender(); });
// La fenêtre d'installation du système devient disponible (Chrome, Edge) : la présentation affiche le bouton (app.js garde l'évènement).
window.addEventListener('beforeinstallprompt', () => { setTimeout(() => { if (IN.step) introRender(); }, 0); });
