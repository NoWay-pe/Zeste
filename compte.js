/* Zeste : compte utilisateur et synchronisation des données perso.
   Chargé avant app.js : ce fichier ne définit que des fonctions, appelées par app.js (SB, S, save, upgrade… y sont définis).

   Compte : Supabase Auth, avec e-mail et mot de passe (comme le mode admin). En option (ACC_EMAIL_CODE), connexion sans mot de passe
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
const ACC = { s: null, meta: null, busy: null, again: false, timer: null, err: '', email: '', codeSent: false, checkedAt: 0 };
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
  prefs: { get: d => ({ unit: d.unit || 'ml', views: clone(d.views || {}) }), set: (d, v) => { v = v || {}; if (v.unit) d.unit = v.unit; d.views = clone(v.views || {}); } }
};
const SYNC_KEYS = Object.keys(SYNC);

/* Données d'exemple jamais touchées : à la connexion à un compte qui a déjà des données, elles sont remplacées au lieu d'être fusionnées. */
function pristineExample(d) {
  if (!d.example) return false;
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
}
const accSession = (j, email) => ({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (+j.expires_in || 3600), email: (j.user && j.user.email) || email, uid: j.user && j.user.id });
const AUTH_ERR = [
  [/signups? not allowed|signup.*disabled/i, 'Les inscriptions sont fermées pour le moment.'],
  [/validate email|invalid format|email.*invalid/i, 'Adresse e-mail invalide.'],
  [/rate limit|too many|for security purposes/i, 'Trop de demandes : réessayer dans une minute.'],
  [/not authorized/i, "L'envoi d'e-mails n'est pas encore ouvert à cette adresse."],
  [/invalid login credentials/i, 'E-mail ou mot de passe incorrect.'],
  [/already registered|already exists/i, 'Un compte existe déjà avec cet e-mail : se connecter.'],
  [/password.*(at least|short|characters)|weak.?password/i, 'Mot de passe trop court ou trop simple (au moins 6 caractères).'],
  [/email not confirmed/i, "Adresse e-mail pas encore confirmée : ouvrir le lien reçu par e-mail."],
  [/expired|invalid/i, 'Code incorrect ou expiré.']
];
const authMsg = m => { const x = AUTH_ERR.find(([re]) => re.test(m || '')); return x ? x[1] : 'Erreur : ' + m; };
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
  catch (e) { throw new Error(authMsg(e.message)); }
  ACC.email = email;
  // Confirmation de l'adresse activée dans Supabase : pas de session tant que le lien de l'e-mail n'a pas été ouvert.
  if (!j.access_token) return false;
  await accLoggedIn(accSession(j, email));
  return true;
}
async function accVerify(code) {
  let j;
  try { j = await authPost('verify', { type: 'email', email: ACC.email, token: code }); }
  catch (e) { throw new Error(authMsg(e.message)); }
  await accLoggedIn(accSession(j, ACC.email));
}
async function accLoggedIn(s) {
  await accSetSession(s); ACC.codeSent = false; ACC.err = '';
  try { await idbSet('accountPending', null); } catch (e) { }
  await accSync();
}
/* Lien de l'e-mail ouvert sur cet appareil : la session arrive dans l'adresse (#access_token=…). */
async function accFromLink() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get('access_token') && !h.get('error_description')) return;
  history.replaceState(history.state, '', location.pathname + location.search);
  if (h.get('error_description')) { ACC.linkMsg = authMsg(h.get('error_description')); return; }
  try {
    const res = await fetch(`${SB.url}/auth/v1/user`, { headers: { apikey: SB.key, Authorization: 'Bearer ' + h.get('access_token') } });
    const user = await res.json(); if (!res.ok || !user.id) throw new Error('lien invalide');
    await accSetSession(accSession({ access_token: h.get('access_token'), refresh_token: h.get('refresh_token'), expires_at: +h.get('expires_at') || 0, expires_in: h.get('expires_in'), user }, user.email));
    ACC.codeSent = false; try { await idbSet('accountPending', null); } catch (e) { }
    ACC.linkMsg = 'Connecté : ' + user.email;
  } catch (e) { ACC.linkMsg = 'Connexion impossible avec ce lien : demander un nouveau code.'; }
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
  await accSetSession({ ...accSession(j, s.email), uid: s.uid });
  return ACC.s.access_token;
}
async function accFetch(path, o) {
  o = o || {};
  const res = await fetch(`${SB.url}/${path}`, { ...o, cache: 'no-store', headers: { apikey: SB.key, Authorization: 'Bearer ' + await accToken(), ...(o.headers || {}) } });
  if (!res.ok) { let m = ''; try { const j = await res.json(); m = j.message || j.error || ''; } catch (e) { } throw new Error(m || 'erreur ' + res.status); }
  return res;
}
async function accLogout() {
  const s = ACC.s; clearTimeout(ACC.timer);
  await accSetSession(null);
  if (s) authPost('logout', {}, s.access_token).catch(() => { });
}

/* ---------- photos des créations ----------
   Une photo prise dans l'appli est gardée en data: dans la recette. Avant l'envoi, elle part dans l'espace user-photos
   (dossier du compte, nom aléatoire) et la recette garde son adresse : elle s'affiche alors sur tous les appareils. */
async function accUploadPhotos() {
  for (const r of S.recipes) {
    if (!ownRecipe(r) || typeof r.photo !== 'string' || !r.photo.startsWith('data:image/')) continue;
    const data = r.photo, blob = await (await fetch(data)).blob();
    const type = /^image\/(png|webp)$/.test(blob.type) ? blob.type : 'image/jpeg', ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
    const rnd = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^a-z0-9-]/gi, '');
    const path = `${ACC.s.uid}/${rnd}.${ext}`;
    await accFetch(`storage/v1/object/user-photos/${path}`, { method: 'POST', headers: { 'Content-Type': type, 'cache-control': 'max-age=31536000' }, body: blob });
    // La recette a pu changer pendant l'envoi : la photo n'est remplacée que si c'est toujours la même.
    const cur = S.recipes.find(x => x.id === r.id); if (cur && cur.photo === data) cur.photo = SB_USER_PHOTO() + path;
  }
}

/* ---------- synchronisation ---------- */
function accSchedule() { if (!ACC.s) return; clearTimeout(ACC.timer); ACC.timer = setTimeout(() => accSync(), 2500); }
function accSync() {
  if (!ACC.s) return Promise.resolve();
  if (ACC.busy) { ACC.again = true; return ACC.busy; }
  clearTimeout(ACC.timer);
  ACC.busy = (async () => {
    try {
      do { ACC.again = false; await accSyncOnce(); } while (ACC.again && ACC.s);
      ACC.err = '';
    } catch (e) {
      ACC.err = !navigator.onLine ? 'hors ligne' : e.message;
    } finally { ACC.busy = null; ACC.checkedAt = Date.now(); accRefreshPanel(); }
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
      // Données d'exemple intactes et compte déjà rempli : on prend celles du compte.
      if (heads.length && pristineExample(S)) { SYNC_KEYS.forEach(k => { meta.base[k] = SYNC[k].get(S); }); S.example = false; }
    }
    let touched = false, conflict = false;
    const writes = [];
    SYNC_KEYS.forEach(k => {
      const row = rows[k], remote = row ? row.data : (k in remoteAt ? meta.base[k] : undefined);
      const local = SYNC[k].get(S), merged = remote === undefined ? local : merge3(meta.base[k], local, remote);
      if (!same(merged, local)) { SYNC[k].set(S, merged); touched = true; }
      if (remote === undefined || !same(merged, remote)) writes.push([k, merged, remoteAt[k] || null]);
      else { meta.base[k] = merged; meta.at[k] = remoteAt[k]; }
    });
    if (touched) { S = upgrade(S); if (!sheetState) render(); }
    for (const [k, data, expected] of writes) {
      const at = await (await accFetch('rest/v1/rpc/user_data_put', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ p_section: k, p_data: data, p_expected: expected }) })).json();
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
  if (ACC.s) {
    const st = ACC.busy ? 'Synchronisation…' : ACC.err ? `Dernière synchronisation : ${accAgo(ACC.meta && ACC.meta.lastAt)} (${esc(ACC.err)})` : `Synchronisé ${accAgo(ACC.meta && ACC.meta.lastAt)}`;
    return `<section class="panel" id="acc-panel"><h2>Compte</h2>
      <p>Connecté : <b>${esc(ACC.s.email)}</b></p>
      <p class="hint">Le bar, les listes, les notes, les créations et les courses sont enregistrés dans le compte et sur cet appareil : ils se retrouvent sur chaque appareil connecté au compte, et l'appli marche toujours hors ligne.</p>
      <p class="hint${ACC.err ? ' warn' : ''}" id="acc-st">${st}</p>
      <div class="row-btns"><button type="button" class="btn small" data-act="acc-sync"${ACC.busy ? ' disabled' : ''}>Synchroniser</button><button type="button" class="btn small" data-act="acc-logout">${UI.confirm === 'acc-logout' ? 'Confirmer la déconnexion' : 'Se déconnecter'}</button></div>
      ${UI.confirm === 'acc-logout' ? '<p class="hint">Les données restent sur cet appareil, mais ne sont plus synchronisées.</p>' : ''}
    </section>`;
  }
  if (ACC.codeSent) return `<section class="panel" id="acc-panel"><h2>Compte</h2>
    <p>Un code a été envoyé à <b>${esc(ACC.email)}</b>.</p>
    <label class="field" for="acc-code"><span>Code reçu par e-mail</span><input type="text" id="acc-code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" pattern="[0-9]*"></label>
    <p class="err" id="acc-err" hidden></p>
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-verify">Valider</button><button type="button" class="btn small" data-act="acc-resend">Renvoyer</button><button type="button" class="btn small" data-act="acc-change">Changer d'adresse</button></div>
    <p class="hint">Le lien du même e-mail marche aussi, s'il est ouvert sur cet appareil. Pas d'e-mail ? Regarder dans les indésirables.</p>
  </section>`;
  return `<section class="panel" id="acc-panel"><h2>Compte</h2>
    <p>Avec un compte, ton bar, tes listes, tes notes et tes créations te suivent sur tous tes appareils. Sans compte, tout reste sur cet appareil.</p>
    <label class="field" for="acc-email"><span>E-mail</span><input type="email" id="acc-email" autocomplete="username" value="${esc(ACC.email)}"></label>
    <label class="field" for="acc-pass"><span>Mot de passe</span><input type="password" id="acc-pass" autocomplete="current-password" minlength="6"></label>
    <p class="err" id="acc-err" hidden></p>
    <div class="row-btns"><button type="button" class="btn small primary" data-act="acc-login">Se connecter</button><button type="button" class="btn small" data-act="acc-signup">Créer un compte</button>${ACC_EMAIL_CODE ? '<button type="button" class="btn small" data-act="acc-send">Recevoir un code par e-mail</button>' : ''}</div>
    <p class="hint">Les données déjà sur cet appareil sont ajoutées au compte.</p>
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
      if (pw.length < 6) { accErr('Le mot de passe a au moins 6 caractères.'); return true; }
      b.disabled = true;
      try {
        const ok = await accPassword(em, pw, a === 'acc-signup');
        if (ok) { toast(a === 'acc-signup' ? 'Compte créé' : 'Connecté'); if (UI.view === 'data' && !sheetState) render(); }
        else { b.disabled = false; accErr('Compte créé : ouvrir le lien de confirmation reçu par e-mail, puis se connecter.'); }
      } catch (e) { b.disabled = false; accErr(e.message); }
      return true;
    }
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
    case 'acc-logout':
      if (UI.confirm !== 'acc-logout') { UI.confirm = 'acc-logout'; accRefreshPanel(); return true; }
      UI.confirm = null; await accLogout(); toast('Déconnecté : les données restent sur cet appareil'); if (UI.view === 'data' && !sheetState) render(); return true;
  }
  return false;
}
// Entrée dans les champs du panneau Compte : même effet que le bouton.
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || !['acc-email', 'acc-pass', 'acc-code'].includes(e.target.id)) return;
  e.preventDefault(); const b = document.querySelector(e.target.id === 'acc-code' ? '[data-act="acc-verify"]' : '[data-act="acc-login"]'); if (b) b.click();
});
