/* Zeste : compte utilisateur et synchronisation des données perso.
   Chargé avant app.js : ce fichier ne définit que des fonctions, appelées par app.js (SB, S, save, upgrade… y sont définis).

   Compte : Supabase Auth, avec e-mail et mot de passe (comme le mode admin). L'adresse est confirmée à l'inscription (e-mail avec lien et code),
   et un mot de passe oublié se change avec un code reçu par e-mail, saisi dans l'appli (ou le lien du même e-mail). En option (ACC_EMAIL_CODE), connexion sans mot de passe
   par un code à usage unique envoyé par e-mail (le même e-mail contient un lien, qui marche aussi s'il est ouvert sur l'appareil).
   Le code plutôt que le lien seul : sur iPhone, l'appli installée et Safari ne partagent pas leurs données, un lien ouvert depuis l'e-mail arriverait dans Safari.
   La session reste sur l'appareil (IndexedDB, clé 'account').

   Synchronisation : table user_data, une ligne par compte et par section (bar, listes, notes…), voir supabase/comptes.sql.
   Fusion à trois voies, section par section : la dernière version reçue du compte (« base », gardée sur l'appareil) sert de
   référence pour savoir qui a changé quoi. Un ajout ou une modification d'un côté est gardé ; une suppression aussi, sauf si
   l'autre côté a modifié l'élément entre-temps ; si les deux côtés ont modifié la même valeur, celle de l'appareil gagne.
   À la première connexion, il n'y a pas de base : tout est réuni, rien n'est supprimé.
   Les écritures sont conditionnelles (fonction user_data_put) : si un autre appareil a écrit entre-temps, on relit et on refusionne. */
'use strict';

/* Connexion par code reçu par e-mail : demande un serveur d'e-mails branché dans Supabase (Authentication › Emails › SMTP),
   l'envoi par défaut de Supabase ne va qu'aux membres de l'équipe. Tant qu'il est à false, seule la connexion par mot de passe est proposée. */
const ACC_EMAIL_CODE = false;

/* ---------- mots de passe ----------
   Nouveau mot de passe (inscription, mot de passe oublié, changement) : 12 caractères au moins, et pas un des mots de passe les plus
   courants. Supabase gratuit ne vérifie pas les mots de passe fuités : cette liste (mots de passe parmi les plus répandus, en français
   et en anglais, et mots évidents pour Zeste) refuse le plus gros, même suivis ou précédés de chiffres ou de signes (« soleil2024! »).
   Les comptes existants ne sont pas forcés : la connexion accepte toujours un mot de passe plus court.
   Le minimum de 12 se règle aussi dans Supabase (Authentication › Providers › Email › Minimum password length), qui refuse alors côté serveur. */
const PW_MIN = 12;
const PW_COMMON = new Set(('password motdepasse azerty azertyuiop qwerty qwertyuiop qwertz abcdef abcdefgh abcdefghij abc iloveyou jetaime '
  + 'jetaime0 soleil bonjour salut coucou chouchou doudou loulou nounours bisous amour monamour moncoeur tresor princesse prince marseille paris '
  + 'lyon toulouse bordeaux lille nantes nice france football foot psg olympique om allezlom batman superman spiderman pokemon pikachu naruto '
  + 'dragon dragonball master monkey shadow sunshine princess letmein welcome admin administrator root login passw0rd p4ssword passwort '
  + 'contrasena senha secret secreto changeme default guest user utilisateur test testtest test1234 demo trustno1 whatever freedom baseball '
  + 'basketball hockey soccer tennis rugby starwars matrix mustang michael jordan charlie thomas nicolas julien camille marie sophie lucas '
  + 'louis hugo emma lea chloe manon sarah mathieu alexandre antoine maxime pierre jeanne celine isabelle nathalie sandrine stephanie '
  + 'chocolat vanille fraise banane pomme orange cerise caramel biscuit chaton minou chien chat titi toto tata tutu lolo lulu mimi momo '
  + 'zeste zestecocktail zestecocktails cocktail cocktails mojito margarita negroni spritz aperol apero mixologie barman barmaid bartender '
  + 'gin vodka rhum rum tequila whisky whiskey cognac champagne biere vin pastis ricard martini daiquiri caipirinha sangria punch '
  + 'qazwsx qazwsxedc zaqxsw azertyqwerty asdfgh asdfghjkl zxcvbn zxcvbnm poiuytreza wxcvbn mlkjhgfdsq '
  + 'love lovely loveyou ilove fuckyou motdepass mdp monmotdepasse nouveau nouveaumotdepasse bienvenue welcome1 hello helloworld '
  + 'computer ordinateur internet google facebook instagram youtube twitter netflix apple samsung iphone android microsoft windows '
  + 'summer winter spring autumn hiver ete printemps automne janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre '
  + 'lundi mardi mercredi jeudi vendredi samedi dimanche noel nouvelan anniversaire family famille maison bebe enfant papa maman '
  + 'abcd1234 a1b2c3d4 a1b2c3d4e5 1q2w3e4r 1q2w3e4r5t 1qaz2wsx q1w2e3r4 aa112233 password1 azerty123 qwerty123').split(' '));
const pwNorm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/* Défaut d'un nouveau mot de passe (texte à afficher), ou '' s'il convient. */
function pwProblem(pw, email) {
  if (pw.length < PW_MIN) return `Le mot de passe a au moins ${PW_MIN} caractères. Une courte phrase de quelques mots est plus sûre et plus facile à retenir.`;
  const n = pwNorm(pw), core = n.replace(/^[^a-z]+|[^a-z]+$/g, ''), bare = n.replace(/[^a-z0-9]/g, '');
  // Lettres remplacées par des chiffres ou des signes (« P@ssw0rd », « M0j1t0-2025 ») : chaque découpe qui n'ôte que des chiffres
  // ou des signes au début et à la fin est remise en lettres et comparée à la liste.
  const unleet = x => x.replace(/[@4]/g, 'a').replace(/0/g, 'o').replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[5$]/g, 's').replace(/7/g, 't');
  const fl = n.search(/[a-z]/), ll = n.length - 1 - [...n].reverse().join('').search(/[a-z]/);
  let leet = false;
  if (fl >= 0) for (let i = 0; i <= fl && !leet; i++) for (let e = ll + 1; e <= n.length && !leet; e++) leet = PW_COMMON.has(unleet(n.slice(i, e)));
  const local = pwNorm(String(email || '').split('@')[0]).replace(/[^a-z0-9]/g, '');
  const seq = '01234567890123456789 abcdefghijklmnopqrstuvwxyz zyxwvutsrqponmlkjihgfedcba 98765432109876543210';
  if (new Set(n).size < 4 || PW_COMMON.has(n) || PW_COMMON.has(bare) || (core && PW_COMMON.has(core)) || leet || (/^[a-z0-9]+$/.test(n) && seq.includes(n)) || /^(\d)\1+$|^(\d{2,4})\2+$/.test(n))
    return 'Ce mot de passe fait partie des plus courants : en choisir un autre. Une courte phrase de quelques mots est plus sûre et plus facile à retenir.';
  if (local.length >= 4 && (bare.includes(local) || core === local)) return "Le mot de passe ne doit pas reprendre l'adresse e-mail.";
  return '';
}
const ACC = { mode: 'login', s: null, meta: null, busy: null, again: false, timer: null, err: '', email: '', codeSent: false, checkedAt: 0, del: null, delBusy: false, then: 0 };
const SB_USER_PHOTO = () => SB.url + '/storage/v1/object/public/user-photos/';

/* ---------- comparaison et fusion ---------- */
const isPlainObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const isPrimArr = x => Array.isArray(x) && x.every(y => y === null || typeof y !== 'object');
// JSON aux clés triées : deux objets égaux donnent le même texte, quel que soit l'ordre des clés.
function canon(x) {
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  if (isPlainObj(x)) return '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}';
  return x === undefined ? 'null' : JSON.stringify(x);
}
const same = (a, b) => (a === undefined && b === undefined) || (a !== undefined && b !== undefined && canon(a) === canon(b));
function merge3(b, l, r) {
  if (same(l, r)) return l;
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (l === undefined) return r; // supprimé ici, modifié ailleurs : la modification est gardée
  if (r === undefined) return l;
  if (isPlainObj(l) && isPlainObj(r)) {
    const bb = isPlainObj(b) ? b : {}, o = {};
    new Set([...Object.keys(l), ...Object.keys(r)]).forEach(k => { const v = merge3(bb[k], l[k], r[k]); if (v !== undefined) o[k] = v; });
    return o;
  }
  if (isPrimArr(l) && isPrimArr(r)) {
    // Ensemble (bar, recettes d'une liste, tags) : chaque élément ajouté d'un côté est gardé, chaque élément retiré d'un côté est retiré.
    const bs = new Set(isPrimArr(b) ? b : []), ls = new Set(l), rs = new Set(r);
    return [...new Set([...l, ...r])].filter(x => (ls.has(x) && rs.has(x)) || (ls.has(x) && !bs.has(x)) || (rs.has(x) && !bs.has(x)));
  }
  return l;
}

/* ---------- sections synchronisées ----------
   get : ce qui part dans le compte (copie) ; set : remet une version fusionnée dans les données de l'appareil.
   Les tableaux d'objets à id deviennent des objets id → élément (avec leur rang _i) pour que la fusion se fasse élément par élément. */
const toMap = arr => Object.fromEntries((arr || []).map((x, i) => [x.id, { ...clone(x), _i: i }]));
const fromMap = m => Object.entries(m || {}).sort((a, b) => (a[1]._i ?? 1e9) - (b[1]._i ?? 1e9)).map(([id, x]) => { const o = { ...clone(x), id }; delete o._i; return o; });
const ownRecipe = r => r.src !== 'builtin' || !!r.edited;
const ownPrep = p => p.src !== 'builtin' || !!p.edited;
/* Remplace dans une liste (recettes ou préparations) les éléments « à soi » par ceux de la version fusionnée,
   à la même place ; un élément du catalogue qui n'est plus modifié revient à sa version du catalogue. */
function putOwn(list, own, isOwn, builtin, retired) {
  const m = own || {}, out = [], done = new Set();
  list.forEach(x => {
    if (m[x.id]) { if (!done.has(x.id)) { const o = clone(m[x.id]); o.id = x.id; out.push(o); done.add(x.id); } return; }
    if (!isOwn(x)) { out.push(x); done.add(x.id); return; }
    const b = builtin.get(x.id); // élément « à soi » retiré par l'autre appareil
    if (b && !(retired || []).includes(x.id) && !done.has(x.id)) { out.push(clone(b)); done.add(x.id); }
  });
  Object.keys(m).forEach(id => { if (!done.has(id)) { const x = clone(m[id]); x.id = id; out.push(x); done.add(id); } });
  return out.map(x => { const o = x; delete o._i; return o; });
}
const SYNC = {
  bar: { get: d => (d.owned || []).slice(), set: (d, v) => { d.owned = Array.isArray(v) ? v.slice() : []; } },
  ings: {
    get: d => Object.fromEntries(Object.entries(d.ings || {}).filter(([, i]) => i && i.custom).map(([id, i]) => [id, clone(i)])),
    set: (d, v) => {
      const base = new Set(INGREDIENTS.map(i => i[0]));
      Object.keys(d.ings).forEach(id => { if (d.ings[id] && d.ings[id].custom && !(v && v[id])) delete d.ings[id]; });
      Object.entries(v || {}).forEach(([id, i]) => { if (!base.has(id)) d.ings[id] = clone(i); });
    }
  },
  lists: { get: d => toMap(d.lists), set: (d, v) => { d.lists = fromMap(v); } },
  ratings: { get: d => clone(d.ratings || {}), set: (d, v) => { d.ratings = clone(v || {}); } },
  notes: { get: d => clone(d.notes || {}), set: (d, v) => { d.notes = clone(v || {}); } },
  recipes: {
    get: d => Object.fromEntries(d.recipes.filter(ownRecipe).map(r => { const o = clone(r); delete o.id; return [r.id, o]; })),
    set: (d, v) => { d.recipes = putOwn(d.recipes, v, ownRecipe, BUILTIN, RETIRED_IDS); }
  },
  preps: {
    get: d => ({ items: Object.fromEntries((d.preps || []).filter(ownPrep).map(p => { const o = clone(p); delete o.id; return [p.id, o]; })), removed: (d.prepsRemoved || []).slice() }),
    set: (d, v) => {
      v = v || {};
      d.prepsRemoved = Array.isArray(v.removed) ? v.removed.slice() : [];
      d.preps = putOwn(d.preps || [], v.items, ownPrep, new Map(PREPS.map(p => [p.id, p])), []).filter(p => ownPrep(p) || !d.prepsRemoved.includes(p.id));
    }
  },
  collections: { get: d => toMap(d.collections), set: (d, v) => { d.collections = fromMap(v); } },
  shop: { get: d => clone(d.shop || { recs: [] }), set: (d, v) => { d.shop = isPlainObj(v) && Array.isArray(v.recs) ? clone(v) : { recs: [] }; } },
  /* Préférences, avec Ma verrerie (verres et contenances), le verre choisi sur chaque fiche et les dates de l'anti-gaspi. */
  prefs: {
    get: d => ({ unit: d.unit || 'ml', views: clone(d.views || {}), glasses: toMap(d.glasses), glassPick: clone(d.glassPick || {}), fresh: clone(d.fresh || {}) }),
    set: (d, v) => {
      v = v || {}; if (v.unit) d.unit = v.unit; d.views = clone(v.views || {});
      d.glasses = fromMap(v.glasses).filter(g => g && g.type && +g.ml > 0);
      const seen = new Set(); // un seul verre par défaut par type, même après une fusion entre deux appareils
      d.glasses.forEach(g => { if (g.def && !seen.has(g.type)) seen.add(g.type); else g.def = false; });
      d.glasses.forEach(g => { if (!seen.has(g.type)) { g.def = true; seen.add(g.type); } });
      d.glassPick = isPlainObj(v.glassPick) ? clone(v.glassPick) : {};
      d.fresh = isPlainObj(v.fresh) ? clone(v.fresh) : {}; // anti-gaspi : dates des ingrédients du bar
    }
  },
  /* Carnet (carnet.js) : une entrée par préparation, fusionnée entrée par entrée entre appareils. Section à part : les autres
     sections ne renvoient pas tout le carnet à chaque changement. */
  carnet: { get: d => clone(d.carnet || {}), set: (d, v) => { d.carnet = carnetClean(v); } }
};
const SYNC_KEYS = Object.keys(SYNC);

/* Appareil resté tel qu'à l'installation (bar, listes, étoiles, avis, créations vides) : à la connexion à un compte qui a déjà
   des données, il prend celles du compte au lieu de les fusionner. */
function untouchedDevice(d) {
  const s = seed(), strip = n => Object.fromEntries(Object.entries(n || {}).map(([k, x]) => [k, { text: x.text, pub: x.pub }]));
  return ['bar', 'lists', 'ratings', 'recipes', 'ings', 'collections'].every(k => same(SYNC[k].get(d), SYNC[k].get(s))) && same(strip(d.notes), strip(s.notes));
}

/* ---------- session ---------- */
async function accLoad() {
  try {
    IDB.db = IDB.db || await idbOpen();
    const s = await idbGet('account'); if (s && s.refresh_token) ACC.s = s;
    const m = await idbGet('sync'); if (m && ACC.s && m.uid === ACC.s.uid) ACC.meta = m;
    if (ACC.s && !ACC.meta) ACC.meta = { uid: ACC.s.uid, base: null, at: {}, lastAt: 0 };
    const p = await idbGet('accountPending'); if (p && p.email && !ACC.s) { ACC.email = p.email; ACC.codeSent = Date.now() - p.at < 3600e3; }
  } catch (e) { }
  await accFromLink();
}
async function accSetSession(s) {
  ACC.s = s;
  if (!s || !ACC.meta || ACC.meta.uid !== s.uid) ACC.meta = s ? { uid: s.uid, base: null, at: {}, lastAt: 0 } : null;
  try { await idbSet('account', s); await idbSet('sync', ACC.meta); } catch (e) { }
  if (!s && typeof cmCheck === 'function') cmCheck(); // déconnecté : plus de nom affiché, de demandes ni de modération (communaute.js)
}
const accSession = (j, email) => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (+j.expires_in || 3600), email: (j.user && j.user.email) || email, uid: j.user && j.user.id });
/* Messages du serveur des comptes (Supabase Auth, en anglais) traduits pour l'affichage. Un message inconnu n'est jamais
   affiché en anglais : un texte général le remplace, et l'original part dans la console pour le diagnostic. */
const AUTH_ERR = [
  [/failed to fetch|networkerror|load failed|network request failed/i, "Connexion au serveur impossible : vérifier l'accès à Internet."],
  [/error sending .*email|sending .*mail failed|smtp/i, "L'e-mail n'a pas pu être envoyé. Réessayer dans quelques minutes."],
  [/signups? not allowed|signup.*disabled/i, 'Les inscriptions sont fermées pour le moment.'],
  [/should be different from the old/i, "Le nouveau mot de passe doit être différent de l'ancien."],
  [/email.*rate limit|over_email_send_rate_limit/i, "Trop d'e-mails envoyés à cette adresse : réessayer dans une heure."],
  [/validate email|invalid format|email.*invalid/i, 'Adresse e-mail invalide.'],
  [/rate limit|too many|for security purposes/i, 'Trop de demandes : réessayer dans une minute.'],
  [/not authorized/i, "L'envoi d'e-mails n'est pas encore ouvert à cette adresse."],
  [/invalid login credentials/i, 'E-mail ou mot de passe incorrect.'],
  [/already registered|already exists/i, 'Un compte existe déjà avec cet e-mail : se connecter.'],
  [/password.*(at least|short|characters)|weak.?password/i, `Mot de passe trop court ou trop simple (au moins ${PW_MIN} caractères).`],
  [/email not confirmed/i, "Adresse e-mail pas encore confirmée : ouvrir le lien reçu par e-mail."],
  [/user not found/i, 'Aucun compte avec cet e-mail.'],
  [/jwt|session.*(missing|not found)|refresh token/i, 'Session expirée : se reconnecter.'],
  [/expired|invalid/i, 'Code incorrect ou expiré.']
];
const authMsg = m => {
  const x = AUTH_ERR.find(([re]) => re.test(m || '')); if (x) return x[1];
  console.warn('Zeste, compte :', m);
  return 'Le serveur des comptes a refusé la demande. Réessayer plus tard.';
};
/* Erreur de synchronisation : nos propres messages sont déjà en français, les autres sont traduits. */
const syncMsg = m => /^(non connecté|session expirée|hors ligne|synchronisation)/.test(m || '') ? m : /^erreur \d/.test(m || '') ? 'erreur du serveur (' + m.slice(7) + ')' : authMsg(m).replace(/\.$/, '').replace(/^./, c => c.toLowerCase());
function accRedirect() { return location.origin + location.pathname; }
async function accSendCode(email) {
  const res = await fetch(`${SB.url}/auth/v1/otp?redirect_to=${encodeURIComponent(accRedirect())}`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, create_user: true }) });
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(authMsg(j.msg || j.error_description || j.message || j.error_code || String(res.status))); }
  ACC.email = email; ACC.codeSent = true;
  try { await idbSet('accountPending', { email, at: Date.now() }); } catch (e) { }
}
/* E-mail et mot de passe : création du compte (create) ou connexion. */
async function accPassword(email, password, create) {
  let j;
  try { j = await authPost(create ? `signup?redirect_to=${encodeURIComponent(accRedirect())}` : 'token?grant_type=password', { email, password }); }
  catch (e) { if (/email not confirmed/i.test(e.message)) { ACC.email = email; ACC.mode = 'confirm'; ACC.pw = password; } throw new Error(authMsg(e.message)); }
  ACC.pw = '';
  ACC.email = email;
  // Confirmation de l'adresse activée dans Supabase : pas de session tant que l'adresse n'est pas confirmée (lien ou code de l'e-mail).
  if (!j.access_token) { ACC.mode = 'confirm'; ACC.pw = password; return false; }
  await accLoggedIn(accSession(j, email));
  return true;
}
async function accVerify(code, type) {
  let j;
  try { j = await authPost('verify', { type: type || 'email', email: ACC.email, token: code }); }
  catch (e) { throw new Error(authMsg(e.message)); }
  await accLoggedIn(accSession(j, ACC.email));
}
/* Écran de confirmation : l'adresse a pu être confirmée par le lien, ouvert dans le navigateur (sur iPhone, hors de l'appli installée).
   Le mot de passe saisi est gardé en mémoire (jamais enregistré) pour connecter l'appli dès qu'on y revient. */
async function accTryConfirmed() {
  if (ACC.s || ACC.mode !== 'confirm' || !ACC.pw) return false;
  try { await accPassword(ACC.email, ACC.pw, false); } catch (e) { return false; }
  ACC.mode = 'login'; toast('Adresse confirmée, connecté'); if (UI.view === 'data' && !sheetState) render();
  return true;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') accTryConfirmed(); });
/* Renvoi de l'e-mail de confirmation d'inscription. */
async function accResendConfirm() {
  try { await authPost(`resend?redirect_to=${encodeURIComponent(accRedirect())}`, { type: 'signup', email: ACC.email }); }
  catch (e) { throw new Error(authMsg(e.message)); }
}
/* Mot de passe oublié : e-mail avec un code (et un lien). Le code, saisi dans l'appli avec le nouveau mot de passe, ouvre une session. */
async function accForgot(email) {
  try { await authPost(`recover?redirect_to=${encodeURIComponent(accRedirect())}`, { email }); }
  catch (e) { throw new Error(authMsg(e.message)); }
  ACC.email = email; ACC.mode = 'reset';
}
async function accSetPassword(password) {
  const res = await fetch(`${SB.url}/auth/v1/user`, { method: 'PUT', headers: { apikey: SB.key, 'Content-Type': 'application/json', Authorization: 'Bearer ' + await accToken() }, body: JSON.stringify({ password }) });
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(authMsg(j.msg || j.error_description || j.message || String(res.status))); }
}
async function accResetPassword(code, password) {
  let j;
  try { j = await authPost('verify', { type: 'recovery', email: ACC.email, token: code }); }
  catch (e) { throw new Error(authMsg(e.message)); }
  await accSetSession(accSession(j, ACC.email));
  await accSetPassword(password);
  ACC.mode = 'login';
  await accLoggedIn(ACC.s);
}
/* Après le démarrage (appelé par app.js) : message du lien de l'e-mail, écran Données si un nouveau mot de passe est attendu, synchro. */
function accAfterBoot() {
  if (ACC.linkMsg) toast(ACC.linkMsg);
  if (ACC.s && ACC.mode === 'newpass' && UI.view !== 'data') navView('data');
  if (ACC.s) { adminCheck(); accSync(); }
}
async function accLoggedIn(s) {
  await accSetSession(s); ACC.codeSent = false; ACC.err = '';
  try { await idbSet('accountPending', null); } catch (e) { }
  await adminCheck();
  await accSync();
  // Connexion demandée depuis l'écran Party (« Se connecter ») : retour à cet écran pour lancer la party.
  if (ACC.then && Date.now() - ACC.then < 15 * 60e3) setTimeout(() => { if (!sheetState) openParty(); }, 0);
  ACC.then = 0;
}
/* Lien de l'e-mail ouvert sur cet appareil : la session arrive dans l'adresse (#access_token=…). */
async function accFromLink() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get('access_token') && !h.get('error_description')) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  if (h.get('error_description')) { ACC.linkMsg = /expired|invalid/i.test(h.get('error_description')) ? 'Ce lien ne marche plus (déjà utilisé ou expiré).' : authMsg(h.get('error_description')); return; }
  try {
    const res = await fetch(`${SB.url}/auth/v1/user`, { headers: { apikey: SB.key, Authorization: 'Bearer ' + h.get('access_token') } });
    const user = await res.json(); if (!res.ok || !user.id) throw new Error('lien invalide');
    await accSetSession(accSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_at: +h.get('expires_at') || 0, expires_in: h.get('expires_in'), user }, user.email));
    ACC.codeSent = false; try { await idbSet('accountPending', null); } catch (e) { }
    // Lien « mot de passe oublié » : connecté, il reste à choisir le nouveau mot de passe.
    if (h.get('type') === 'recovery') { ACC.mode = 'newpass'; ACC.linkMsg = 'Choisir un nouveau mot de passe'; }
    else ACC.linkMsg = h.get('type') === 'signup' ? 'Adresse confirmée, connecté : ' + user.email : 'Connecté : ' + user.email;
  } catch (e) { ACC.linkMsg = 'Ce lien ne marche plus (déjà utilisé ou expiré).'; }
}
async function accToken() {
  const s = ACC.s; if (!s) throw new Error('non connecté');
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  let j;
  try { j = await authPost('token?grant_type=refresh_token', { refresh_token: s.refresh_token }); }
  catch (e) {
    if (!navigator.onLine || /fetch|network/i.test(e.message)) throw e;
    await accSetSession(null); throw new Error('session expirée, se reconnecter');
  }
  await accSetSession({ ...accSession(j, s.email), uid: s.uid, admin: s.admin });
  return ACC.s.access_token;
}
async function accFetch(path, o) {
  o = o || {};
  const res = await fetch(`${SB.url}/${path}`, { ...o, cache: 'no-store', headers: { apikey: SB.key, Authorization: 'Bearer ' + await accToken(), ...(o.headers || {}) } });
  if (!res.ok) { let m = ''; try { const j = await res.json(); m = j.message || j.error || ''; } catch (e) { } throw new Error(m || 'erreur ' + res.status); }
  return res;
}
async function accLogout() {
  const s = ACC.s; clearTimeout(ACC.timer); ACC.mode = 'login'; ACC.del = null; ADMIN.ok = false;
  await accSetSession(null);
  // scope=local : seule la session de cet appareil est fermée (par défaut, Supabase ferme celles de tous les appareils).
  if (s) authPost('logout?scope=local', {}, s.access_token).catch(() => { });
}

/* ---------- suppression du compte ----------
   Confirmée par un code reçu par e-mail (e-mail « Magic Link » de Supabase, envoyé sans création de compte). Le code ouvre
   une session neuve dont le jeton prouve la confirmation (amr : otp, avec l'heure) : delete_my_account() refuse tout autre
   jeton, une session volée ou restée ouverte ne suffit donc pas (voir supabase/suppression-compte.sql).
   Les données de l'appareil restent, sans compte ; les photos des créations y sont gardées (récupérées avant d'être effacées). */
async function accDelSend() {
  try { await authPost('otp', { email: ACC.s.email, create_user: false }); }
  catch (e) { throw new Error(authMsg(e.message)); }
  ACC.del = 'code';
}
const delMsg = m => /confirmation par e-mail requise/.test(m) ? 'Code refusé : en demander un nouveau.'
  : /could not find the function|PGRST202|schema cache/i.test(m) ? "La suppression du compte n'est pas encore disponible : réessayer plus tard."
  : /^(suppression|Code refusé)/.test(m) ? m.replace(/^./, c => c.toUpperCase()) : authMsg(m);
async function accDelete(code) {
  const s = ACC.s; if (!s) throw new Error('Session expirée : se reconnecter.');
  ACC.delBusy = true; clearTimeout(ACC.timer);
  let t = null;
  try {
    if (ACC.busy) await ACC.busy.catch(() => { }); // une synchronisation en cours se termine d'abord
    const j = await authPost('verify', { type: 'email', email: s.email, token: code });
    t = j.access_token;
    if (!t || !j.user || j.user.id !== s.uid) throw new Error('Code refusé : se reconnecter puis réessayer.');
    const call = async (path, o) => {
      const res = await fetch(`${SB.url}/${path}`, { ...o, cache: 'no-store', headers: { apikey: SB.key, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } });
      const x = await res.json().catch(() => null);
      if (!res.ok) throw new Error((x && (x.message || x.error)) || 'erreur ' + res.status);
      return x;
    };
    const photos = await accKeepPhotos(s.uid);
    for (let i = 0; ; i++) {
      const r = await call('rest/v1/rpc/delete_my_account', { method: 'POST', body: '{}' });
      if (r && r.st === 'ok') break;
      if (!r || r.st !== 'photos' || !Array.isArray(r.names) || !r.names.length || i > 20) throw new Error('réponse inattendue');
      // Photos du compte effacées par l'API Storage (un fichier ne s'efface pas par SQL), par paquets de 1 000 au plus.
      const gone = await call('storage/v1/object/user-photos', { method: 'DELETE', body: JSON.stringify({ prefixes: r.names }) });
      if (!Array.isArray(gone) || !gone.length) throw new Error('photos impossibles à effacer');
    }
    t = null;
    await accGone(photos);
  } catch (e) {
    if (t) authPost('logout?scope=local', {}, t).catch(() => { }); // la session ouverte par le code ne sert plus
    console.warn('Zeste, suppression du compte :', e.message);
    throw new Error(delMsg(e.message));
  } finally { ACC.delBusy = false; }
}
/* Photos des créations enregistrées dans le compte : téléchargées avant la suppression pour rester sur cet appareil.
   Une photo déjà absente du serveur est laissée telle quelle ; sans connexion, la suppression n'a pas lieu. */
async function accKeepPhotos(uid) {
  const pre = SB_USER_PHOTO() + uid + '/', out = new Map();
  for (const r of realS().recipes) {
    if (!ownRecipe(r) || typeof r.photo !== 'string' || !r.photo.startsWith(pre) || out.has(r.photo)) continue;
    let res;
    try { res = await fetch(r.photo); } catch (e) { throw new Error('suppression impossible hors ligne : réessayer une fois en ligne.'); }
    if (!res.ok) continue;
    const blob = await res.blob();
    out.set(r.photo, await new Promise((ok, ko) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = () => ko(new Error('suppression impossible : photo illisible.')); f.readAsDataURL(blob); }));
  }
  return out;
}
async function accGone(photos) {
  clearTimeout(ACC.timer); ACC.mode = 'login'; ACC.del = null; ACC.email = ''; ACC.err = ''; ADMIN.ok = false;
  await accSetSession(null);
  let n = 0;
  for (const r of realS().recipes) if (typeof r.photo === 'string' && photos.has(r.photo)) { r.photo = photos.get(r.photo); n++; }
  if (n) save();
  // Party lancée avec ce compte : effacée avec lui.
  if (typeof PT !== 'undefined' && PT.host) { PT.prof = null; hostApply({ st: 'none' }); }
}

/* ---------- photos des créations ----------
   Une photo prise dans l'appli est gardée en data: dans la recette. Avant l'envoi, elle part dans l'espace user-photos
   (dossier du compte, nom aléatoire) et la recette garde son adresse : elle s'affiche alors sur tous les appareils. */
async function accUploadPhotos() {
  for (const r of realS().recipes) {
    if (!ownRecipe(r) || typeof r.photo !== 'string' || !r.photo.startsWith('data:image/')) continue;
    const data = r.photo, blob = await (await fetch(data)).blob();
    const type = /^image\/(png|webp)$/.test(blob.type) ? blob.type : 'image/jpeg', ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
    const rnd = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9-]/gi, '');
    const path = `${ACC.s.uid}/${rnd}.${ext}`;
    await accFetch(`storage/v1/object/user-photos/${path}`, { method: 'POST', headers: { 'Content-Type': type, 'cache-control': 'max-age=31536000' }, body: blob });
    // La recette a pu changer pendant l'envoi : la photo n'est remplacée que si c'est toujours la même.
    const cur = realS().recipes.find(x => x.id === r.id); if (cur && cur.photo === data) cur.photo = SB_USER_PHOTO() + path;
  }
}

/* ---------- synchronisation ---------- */
function accSchedule() { if (!ACC.s) return; clearTimeout(ACC.timer); ACC.timer = setTimeout(() => accSync(), 2500); }
function accSync() {
  if (!ACC.s || ACC.delBusy) return Promise.resolve();
  if (ACC.busy) { ACC.again = true; return ACC.busy; }
  clearTimeout(ACC.timer);
  ACC.busy = (async () => {
    try {
      do { ACC.again = false; await accSyncOnce(); } while (ACC.again && ACC.s);
      ACC.err = '';
    } catch (e) {
      ACC.err = !navigator.onLine ? 'hors ligne' : syncMsg(e.message);
    } finally { ACC.busy = null; ACC.checkedAt = Date.now(); accRefreshPanel(); partySchedule(); }
  })();
  return ACC.busy;
}
async function accSyncOnce() {
  if (!navigator.onLine) throw new Error('hors ligne');
  await accUploadPhotos();
  for (let round = 0; round < 4; round++) {
    const meta = ACC.meta, heads = await (await accFetch('rest/v1/user_data?select=section,updated_at')).json();
    const remoteAt = Object.fromEntries(heads.map(h => [h.section, h.updated_at]));
    const need = heads.filter(h => SYNC[h.section] && (meta.at[h.section] !== h.updated_at || !meta.base || !(h.section in meta.base))).map(h => h.section);
    const rows = {};
    if (need.length) (await (await accFetch(`rest/v1/user_data?select=section,data,updated_at&section=in.(${need.join(',')})`)).json()).forEach(x => { rows[x.section] = x; });
    if (!ACC.s || ACC.meta !== meta) return; // déconnexion pendant la lecture
    if (!meta.base) {
      meta.base = {};
      // Appareil vide et compte déjà rempli : on prend les données du compte.
      if (heads.length && untouchedDevice(realS())) SYNC_KEYS.forEach(k => { meta.base[k] = SYNC[k].get(realS()); });
    }
    let touched = false, conflict = false;
    const writes = [];
    SYNC_KEYS.forEach(k => {
      const row = rows[k], remote = row ? row.data : (k in remoteAt ? meta.base[k] : undefined);
      const local = SYNC[k].get(realS()), merged = remote === undefined ? local : merge3(meta.base[k], local, remote);
      if (!same(merged, local)) { SYNC[k].set(realS(), merged); touched = true; }
      if (remote === undefined || !same(merged, remote)) writes.push([k, merged, remoteAt[k] || null]);
      else { meta.base[k] = merged; meta.at[k] = remoteAt[k]; }
    });
    if (touched) { setRealS(upgrade(realS())); if (!sheetState) render(); }
    for (const [k, data, expected] of writes) {
      /* Section refusée par une base qui ne la connaît pas encore (script supabase/carnet.sql pas encore lancé) : gardée
         sur l'appareil, sans bloquer les autres sections. */
      if (ACC.noSection && ACC.noSection.has(k)) continue;
      let at;
      try { at = await (await accFetch('rest/v1/rpc/user_data_put', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_section: k, p_data: data, p_expected: expected }) })).json(); }
      catch (e) { if (k === 'carnet' && /user_data_section_check/.test(e.message)) { (ACC.noSection = ACC.noSection || new Set()).add(k); continue; } throw e; }
      if (!at) { conflict = true; continue; } // un autre appareil a écrit entre-temps : nouvelle lecture et nouvelle fusion
      meta.base[k] = data; meta.at[k] = at;
    }
    meta.lastAt = Date.now();
    /* Les données de l'appareil sont enregistrées avant la base : une base plus récente que les données enregistrées
       ferait prendre, après un redémarrage, ce qui manque pour des suppressions faites sur l'appareil. */
    await flushSave();
    try { await idbSet('sync', meta); } catch (e) { }
    if (!conflict) return;
  }
  throw new Error('synchronisation interrompue (trop de modifications simultanées)');
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ACC.s && Date.now() - ACC.checkedAt > 30e3) accSync(); });
window.addEventListener('online', () => { if (ACC.s) accSync(); });

/* ---------- écran Données : panneau Compte ---------- */
function accAgo(t) {
  if (!t) return 'jamais';
  const m = Math.round((Date.now() - t) / 60e3);
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : new Date(t).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });
}
function accPanel() {
  const head = `<section class="panel" id="acc-panel"><h2>Compte</h2>`, err = '<p class="err" id="acc-err" hidden></p>';
  const email = (ac) => `<label class="field" for="acc-email"><span>E-mail</span><input type="email" id="acc-email" autocomplete="${ac || 'username'}" value="${esc(ACC.email)}"></label>`;
  const newPass = `<label class="field" for="acc-newpass"><span>Nouveau mot de passe</span><input type="password" id="acc-newpass" autocomplete="new-password" minlength="${PW_MIN}"></label><p class="hint">${PW_MIN} caractères au moins. Une courte phrase de quelques mots est plus sûre et plus facile à retenir.</p>`;
  const codeField = (lbl) => `<label class="field" for="acc-code"><span>${lbl}</span><input type="text" id="acc-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10"></label>`;
  if (ACC.s && ACC.mode === 'newpass') return `${head}
    <p>Connecté : <b>${esc(ACC.s.email)}</b>. Choisir un nouveau mot de passe.</p>${newPass}${err}
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-newpass">Enregistrer</button><button type="button" class="btn small" data-act="acc-back">Plus tard</button></div></section>`;
  if (ACC.s && ACC.del) return `${head}
    <p>Connecté : <b>${esc(ACC.s.email)}</b></p>
    <h3 class="acc-del-h">Supprimer le compte</h3>
    ${ACC.del === 'ask' ? `<p>La suppression efface définitivement tout ce qui est enregistré en ligne avec ce compte : bar, listes, notes, créations et leurs photos, courses, réglages de partage et party en cours.</p>
    <p class="hint">Les données restent sur cet appareil, utilisables sans compte (photos des créations comprises). Les autres appareils connectés au compte gardent aussi leurs données, sauf les photos des créations, et ne se synchronisent plus.</p>
    <p class="hint">Pour confirmer, un code est envoyé par e-mail à <b>${esc(ACC.s.email)}</b>.</p>${err}
    <div class="row-btns"><button type="button" class="btn small danger" data-act="acc-del-send">Recevoir un code</button><button type="button" class="btn small" data-act="acc-del-cancel">Annuler</button></div>`
    : `<p>Un code a été envoyé à <b>${esc(ACC.s.email)}</b>. Le saisir pour supprimer définitivement le compte et tout ce qui est enregistré en ligne.</p>
    ${codeField('Code reçu par e-mail')}${err}
    <div class="row-btns"><button type="button" class="btn small danger" data-act="acc-del-go">Supprimer définitivement</button><button type="button" class="btn small" data-act="acc-del-send">Renvoyer</button><button type="button" class="btn small" data-act="acc-del-cancel">Annuler</button></div>
    <p class="hint">Pas d'e-mail ? Regarder dans les indésirables. Les données de cet appareil restent.</p>`}
  </section>`;
  if (ACC.s) {
    const st = ACC.busy ? 'Synchronisation…' : ACC.err ? `Dernière synchronisation : ${accAgo(ACC.meta && ACC.meta.lastAt)} (${esc(ACC.err)})` : `Synchronisé ${accAgo(ACC.meta && ACC.meta.lastAt)}`;
    return `${head}
      <p>Connecté : <b>${esc(ACC.s.email)}</b>${ADMIN.ok ? ' · <b>admin</b>' : ''}</p>
      ${cmNameHTML()}${trSettingHTML()}
      <p class="hint">Le bar, les listes, les notes, les créations et les courses sont enregistrés dans le compte et sur cet appareil : ils se retrouvent sur chaque appareil connecté au compte, et l'appli marche toujours hors ligne.</p>
      <p class="hint${ACC.err ? ' warn' : ''}" id="acc-st">${st}</p>
      <div class="row-btns"><button type="button" class="btn small" data-act="acc-sync"${ACC.busy ? ' disabled' : ''}>Synchroniser</button><button type="button" class="btn small" data-act="acc-logout">${UI.confirm === 'acc-logout' ? 'Confirmer la déconnexion' : 'Se déconnecter'}</button></div>
      ${UI.confirm === 'acc-logout' ? '<p class="hint">Les données restent sur cet appareil, mais ne sont plus synchronisées.</p>' : ''}
      <div class="row-btns"><button type="button" class="btn link" data-act="acc-del">Supprimer le compte</button></div>
    </section>`;
  }
  if (ACC.mode === 'confirm') return `${head}
    <p>Inscription presque terminée : un e-mail de confirmation a été envoyé à <b>${esc(ACC.email)}</b>.</p>
    <p class="hint">Saisir ici le code qu'il contient. Après un clic sur son lien, la connexion se fait toute seule au retour dans l'appli. Pas d'e-mail ? Regarder dans les indésirables.</p>
    ${codeField('Code de confirmation')}${err}
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-confirm">Valider</button><button type="button" class="btn small" data-act="acc-resend-confirm">Renvoyer l'e-mail</button></div>
    <div class="row-btns"><button type="button" class="btn link" data-act="acc-back">Retour à la connexion</button></div></section>`;
  if (ACC.mode === 'forgot') return `${head}
    <p>Un e-mail avec un code est envoyé à cette adresse, pour choisir un nouveau mot de passe.</p>${email('email')}${err}
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-forgot-send">Recevoir un code</button><button type="button" class="btn small" data-act="acc-back">Annuler</button></div></section>`;
  if (ACC.mode === 'reset') return `${head}
    <p>Un code a été envoyé à <b>${esc(ACC.email)}</b>.</p>
    ${codeField('Code reçu par e-mail')}${newPass}${err}
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-reset">Changer le mot de passe</button><button type="button" class="btn small" data-act="acc-forgot">Renvoyer</button><button type="button" class="btn small" data-act="acc-back">Annuler</button></div>
    <p class="hint">Le lien du même e-mail marche aussi. Pas d'e-mail ? Regarder dans les indésirables.</p></section>`;
  if (ACC.codeSent) return `${head}
    <p>Un code a été envoyé à <b>${esc(ACC.email)}</b>.</p>
    ${codeField('Code reçu par e-mail')}${err}
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-verify">Valider</button><button type="button" class="btn small" data-act="acc-resend">Renvoyer</button><button type="button" class="btn small" data-act="acc-change">Changer d'adresse</button></div>
    <p class="hint">Le lien du même e-mail marche aussi, s'il est ouvert sur cet appareil. Pas d'e-mail ? Regarder dans les indésirables.</p>
  </section>`;
  return `${head}
    <p>Avec un compte, le bar, les listes, les notes et les créations se retrouvent sur tous les appareils. Sans compte, tout reste sur cet appareil.</p>
    ${email()}
    <label class="field" for="acc-pass"><span>Mot de passe</span><input type="password" id="acc-pass" autocomplete="current-password"></label>
    <p class="hint">Pour créer un compte : ${PW_MIN} caractères au moins, pas un mot de passe courant.</p>
    ${err}
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-login">Se connecter</button><button type="button" class="btn small" data-act="acc-signup">Créer un compte</button>${ACC_EMAIL_CODE ? '<button type="button" class="btn small" data-act="acc-send">Recevoir un code par e-mail</button>' : ''}</div>
    <p class="hint">Les données déjà sur cet appareil sont ajoutées au compte. L'adresse e-mail sert seulement à la connexion et aux codes de sécurité. <button type="button" class="linkish" data-act="view" data-v="privacy">Confidentialité</button></p>
    <div class="row-btns"><button type="button" class="btn link" data-act="acc-forgot">Mot de passe oublié ?</button></div>
  </section>`;
}
function accRefreshPanel() {
  const p = document.getElementById('acc-panel');
  if (p && UI.view === 'data' && !sheetState) p.outerHTML = accPanel();
}
function accErr(m) { const e = document.getElementById('acc-err'); if (e) { e.textContent = m; e.hidden = !m; } }
/* Actions du panneau (appelées par le gestionnaire de clics d'app.js). Renvoie true si l'action a été traitée. */
async function accAction(a, b) {
  switch (a) {
    case 'acc-login': case 'acc-signup': {
      const em = ((document.getElementById('acc-email') || {}).value || '').trim(), pw = (document.getElementById('acc-pass') || {}).value || '';
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { accErr('Indiquer une adresse e-mail valide.'); return true; }
      if (a === 'acc-signup') { const pb = pwProblem(pw, em); if (pb) { accErr(pb); return true; } }
      else if (!pw) { accErr('Saisir le mot de passe.'); return true; }
      b.disabled = true;
      try {
        const ok = await accPassword(em, pw, a === 'acc-signup');
        if (ok) { toast(a === 'acc-signup' ? 'Compte créé' : 'Connecté'); if (UI.view === 'data' && !sheetState) render(); }
        else accRefreshPanel();
      } catch (e) { b.disabled = false; if (ACC.mode === 'confirm') accRefreshPanel(); accErr(e.message); }
      return true;
    }
    case 'acc-back': ACC.mode = 'login'; ACC.pw = ''; accRefreshPanel(); return true;
    case 'acc-forgot': {
      const f = document.getElementById('acc-email'), em = ((f && f.value) || ACC.email || '').trim();
      if (a === 'acc-forgot' && ACC.mode === 'reset' && em) { b.disabled = true; try { await accForgot(em); toast('Code renvoyé'); } catch (e) { accErr(e.message); } b.disabled = false; return true; }
      ACC.email = em; ACC.mode = 'forgot'; accRefreshPanel(); const n = document.getElementById('acc-email'); if (n) n.focus(); return true;
    }
    case 'acc-forgot-send': {
      const em = ((document.getElementById('acc-email') || {}).value || '').trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { accErr('Indiquer une adresse e-mail valide.'); return true; }
      b.disabled = true;
      try { await accForgot(em); toast('E-mail envoyé à ' + em); accRefreshPanel(); const c = document.getElementById('acc-code'); if (c) c.focus(); }
      catch (e) { b.disabled = false; accErr(e.message); }
      return true;
    }
    case 'acc-reset': {
      const code = ((document.getElementById('acc-code') || {}).value || '').replace(/\D/g, ''), pw = (document.getElementById('acc-newpass') || {}).value || '';
      if (code.length < 6) { accErr('Le code a au moins 6 chiffres.'); return true; }
      { const pb = pwProblem(pw, ACC.email); if (pb) { accErr(pb); return true; } }
      b.disabled = true;
      try { await accResetPassword(code, pw); toast('Mot de passe changé, connecté'); if (UI.view === 'data' && !sheetState) render(); }
      catch (e) { b.disabled = false; accErr(e.message); if (ACC.s && ACC.mode === 'reset') { ACC.mode = 'newpass'; accRefreshPanel(); accErr(e.message); } }
      return true;
    }
    case 'acc-newpass': {
      const pw = (document.getElementById('acc-newpass') || {}).value || '';
      { const pb = pwProblem(pw, ACC.s && ACC.s.email); if (pb) { accErr(pb); return true; } }
      b.disabled = true;
      try { await accSetPassword(pw); ACC.mode = 'login'; toast('Mot de passe changé'); accRefreshPanel(); }
      catch (e) { b.disabled = false; accErr(e.message); }
      return true;
    }
    case 'acc-confirm': {
      const code = ((document.getElementById('acc-code') || {}).value || '').replace(/\D/g, '');
      // Sans code : l'adresse a peut-être été confirmée par le lien, on tente la connexion.
      if (!code && await accTryConfirmed()) return true;
      if (code.length < 6) { accErr(ACC.pw ? "Adresse pas encore confirmée : saisir le code ou ouvrir le lien de l'e-mail." : 'Le code a au moins 6 chiffres.'); return true; }
      b.disabled = true;
      try { ACC.mode = 'login'; await accVerify(code, 'signup'); toast('Adresse confirmée, connecté'); if (UI.view === 'data' && !sheetState) render(); }
      catch (e) { ACC.mode = 'confirm'; b.disabled = false; accErr(e.message); }
      return true;
    }
    case 'acc-resend-confirm':
      b.disabled = true;
      try { await accResendConfirm(); toast('E-mail renvoyé à ' + ACC.email); } catch (e) { accErr(e.message); }
      b.disabled = false; return true;
    case 'acc-send': case 'acc-resend': {
      const em = a === 'acc-send' ? (document.getElementById('acc-email') || {}).value || '' : ACC.email;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em.trim())) { accErr('Indiquer une adresse e-mail valide.'); return true; }
      b.disabled = true;
      try { await accSendCode(em.trim()); toast('Code envoyé à ' + em.trim()); accRefreshPanel(); const c = document.getElementById('acc-code'); if (c) c.focus(); }
      catch (e) { b.disabled = false; accErr(e.message); }
      return true;
    }
    case 'acc-verify': {
      const code = ((document.getElementById('acc-code') || {}).value || '').replace(/\D/g, '');
      if (code.length < 6) { accErr('Le code a au moins 6 chiffres.'); return true; }
      b.disabled = true;
      try { await accVerify(code); toast('Connecté'); if (UI.view === 'data' && !sheetState) render(); }
      catch (e) { b.disabled = false; accErr(e.message); }
      return true;
    }
    case 'acc-change': ACC.codeSent = false; try { await idbSet('accountPending', null); } catch (e) { } accRefreshPanel(); return true;
    case 'acc-sync': accSync().then(() => { if (ACC.err) toast('Synchronisation impossible (' + ACC.err + ')'); else toast('Synchronisé'); }); accRefreshPanel(); return true;
    case 'acc-del': if (!ACC.s) return true; ACC.del = 'ask'; accRefreshPanel(); return true;
    case 'acc-del-cancel': ACC.del = null; accRefreshPanel(); return true;
    case 'acc-del-send':
      if (!ACC.s) return true;
      b.disabled = true;
      try { const again = ACC.del === 'code'; await accDelSend(); toast((again ? 'Code renvoyé à ' : 'Code envoyé à ') + ACC.s.email); accRefreshPanel(); const c = document.getElementById('acc-code'); if (c) c.focus(); }
      catch (e) { b.disabled = false; accErr(e.message); }
      return true;
    case 'acc-del-go': {
      const code = ((document.getElementById('acc-code') || {}).value || '').replace(/\D/g, '');
      if (code.length < 6) { accErr('Le code a au moins 6 chiffres.'); return true; }
      document.querySelectorAll('#acc-panel button').forEach(x => { x.disabled = true; });
      try { await accDelete(code); toast('Compte supprimé : les données restent sur cet appareil'); if (UI.view === 'data' && !sheetState) render(); }
      catch (e) { document.querySelectorAll('#acc-panel button').forEach(x => { x.disabled = false; }); accErr(e.message); }
      return true;
    }
    case 'acc-logout':
      if (UI.confirm !== 'acc-logout') { UI.confirm = 'acc-logout'; accRefreshPanel(); return true; }
      UI.confirm = null; await accLogout(); toast('Déconnecté : les données restent sur cet appareil'); if (UI.view === 'data' && !sheetState) render(); return true;
  }
  return false;
}
// Saisie dans le panneau Compte : le message d'erreur précédent n'a plus lieu d'être.
document.addEventListener('input', e => { if (e.target && e.target.closest && e.target.closest('#acc-panel')) accErr(''); });
// Entrée dans les champs du panneau Compte : même effet que le bouton.
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || !['acc-email', 'acc-pass', 'acc-code', 'acc-newpass'].includes(e.target.id)) return;
  // Le bouton principal du panneau (Se connecter, Valider, Changer le mot de passe…).
  const b = document.querySelector('#acc-panel .btn.primary'); if (b) { e.preventDefault(); b.click(); }
});
