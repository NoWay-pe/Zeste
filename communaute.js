/* Zeste : publications pour tous (communauté), voir supabase/communaute.sql.
   Chargé avant app.js : ce fichier ne définit que des fonctions et des constantes, appelées par app.js et compte.js.

   - Catalogue : les recettes publiées (community_recipes, lisibles sans compte) rejoignent le catalogue de l'appareil comme recettes
     de départ (src 'builtin', community: true), marquées « Création de <nom> ». Comme pour le catalogue, une empreinte (dernière date
     et nombre de recettes visibles) dit s'il faut relire la liste ; la dernière reçue est gardée dans IndexedDB (clé 'community').
     Une recette retirée disparaît du catalogue ; si elle était dans une liste, notée, commentée ou aux courses, l'appareil en garde
     une copie (keptOf 'cm:<id>'), comme une recette gardée après une party.
   - Créateur : « Publier pour tous » sur une création perso (fiche), avec la certification et la licence accordée à Zeste. La création
     garde l'identifiant de sa publication (pubId, synchronisé avec le compte) et l'empreinte de ce qui a été envoyé (pubSig) ; l'état
     (en attente, correction demandée, refusée, publiée) se lit dans ses demandes (community_requests, lisibles par leur auteur).
     L'auteur ne voit pas de doublon : la copie publiée n'entre pas dans son catalogue, sa création reste la référence.
   - Modération (modérateurs et admin, is_moderator()) : écran Modération (Données), file « À valider » et signalements. La photo
     d'une recette validée est copiée par l'appli du modérateur dans l'espace public « photos », dossier communaute/.
   - Pastille sur Données : décisions pas encore vues (créateur), demandes et signalements en attente (modération). Pas d'e-mail.
   Interrogations sobres : au démarrage, à la connexion, puis au retour dans l'appli après 10 minutes (comme le catalogue). */
'use strict';

const CM = { rows: [], stamp: '', name: null, trends: null, mod: false, mine: [], own: {}, queue: [], reports: [], mrecs: {}, loadedAt: 0, checkedAt: 0, busy: null };
const CM_DIR = '/storage/v1/object/public/photos/communaute/';
const CM_ID = /^cm-[a-z0-9]{10}$/;
const CM_UUID = /^[0-9a-f-]{36}$/;
const CM_REPORT = [['photo', "Photo qui n'est pas de l'auteur, générée par IA, ou choquante"], ['texte', 'Texte inapproprié'], ['dangereuse', 'Recette dangereuse'], ['usurpation', "Se fait passer pour quelqu'un"], ['autre', 'Autre']];
const CM_CODES = { photo: 'Photo non libre ou générée par IA', incomplete: 'Recette incomplète', doublon: "Doublon d'un classique", inapproprie: 'Contenu inapproprié', correction: 'Correction à faire', droits: "Enfreint les droits de quelqu'un", personnel: 'Motif personnel sérieux', autre: 'Autre' };
const CM_DECIDE_CODES = ['correction', 'photo', 'incomplete', 'doublon', 'inapproprie', 'autre'];
const CM_REMOVE_CODES = ['droits', 'personnel', 'autre'];
const cmFmtDate = t => t ? new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const cmLogged = () => typeof ACC !== 'undefined' && !!ACC.s;

/* ---------- catalogue : recettes publiées ---------- */
const cmPhotoOk = p => typeof p === 'string' && p.startsWith(SB.url + CM_DIR) && /\/communaute\/cm-[a-z0-9]{10}(-[0-9]+)?\.(jpe?g|png|webp)$/.test(p) ? p : '';
/* Recette publiée, revue champ par champ comme une vitrine de party : une ligne mal formée ne doit rien casser.
   preview : aperçu pour la modération (photo encore dans le dossier du compte). */
function cmRecipe(row, preview) {
  if (!row || !CM_ID.test(row.id || '')) return null;
  const x = pObj(row.data), name = pStr(x.name, 80).trim(); if (!name) return null;
  const who = pStr(row.author_name, 30).trim();
  const r = {
    id: row.id, name, src: 'builtin', community: true, cmAuthor: CM_UUID.test(row.author || '') ? row.author : '', cmAt: Date.parse(row.published_at) || 0,
    origin: 'Original', by: 'other', author: who, source: '', url: '',
    method: pStr(x.method, 40), glass: pStr(x.glass, 40), garn: pStr(x.garn, 40), garnish: pStr(x.garnish, 200), rim: pStr(x.rim, 80),
    color: okColor(x.color), photo: preview ? cmPhotoOk(x.photo) || okPhoto(x.photo) : cmPhotoOk(x.photo), flavor: pFlavor(x.flavor),
    tags: normTags(pArr(x.tags).map(t => pStr(t, 40)).filter(Boolean).slice(0, 20)), ings: pArr(x.ings).slice(0, 30).map(pRow).filter(Boolean),
    steps: pArr(x.steps).map(s => pStr(s, 600)).filter(Boolean).slice(0, 30), note: pStr(x.note, 3000), parent: ''
  };
  if (!r.ings.length) return null;
  const sub = pStr(x.subtitle, 120); if (sub) r.subtitle = sub;
  if (r.photo) {
    ['photoPx', 'photoPy'].forEach(k => { if (x[k] != null && Number.isFinite(+x[k])) r[k] = Math.max(-1, Math.min(1, +x[k])); });
    r.photoCredit = { by: who || 'un ancien membre' };
  }
  if (+pObj(x.batch).ml >= 10) r.batch = { ml: Math.min(50000, Math.round(+x.batch.ml)) };
  if (['sans', 'peu', 'glacons', 'pilee'].includes(x.ice)) r.ice = x.ice;
  if (typeof x.easy === 'boolean') r.easy = x.easy;
  const p = pStr(x.parent, 80), pb = P_ID.test(p) && BUILTIN.get(p); if (pb && !pb.community) r.parent = p;
  return r;
}
/* Remet les recettes publiées dans RECIPES et BUILTIN (après le catalogue, qui les remplace). */
function cmApply() {
  for (let i = RECIPES.length - 1; i >= 0; i--) if (RECIPES[i].community) { BUILTIN.delete(RECIPES[i].id); delete PHOTOS[RECIPES[i].id]; delete PHOTO_STATUS[RECIPES[i].id]; RECIPES.splice(i, 1); }
  CM.rows.forEach(row => {
    const r = cmRecipe(row); if (!r || BUILTIN.has(r.id)) return;
    RECIPES.push(r); BUILTIN.set(r.id, r);
    if (r.photo) { PHOTOS[r.id] = r.photo; PHOTO_STATUS[r.id] = 'ok'; } // validée par la modération, licence accordée à Zeste
  });
}
/* Clé du catalogue de l'appareil : catalogue officiel et recettes publiées (upgrade() resynchronise quand elle change). */
const catKey = () => CAT_STAMP + (CM.stamp ? '#' + CM.stamp : '');
async function cmLoadCached() {
  try { const c = await idbGet('community'); if (c && c.stamp && Array.isArray(c.rows)) { CM.rows = c.rows; CM.stamp = c.stamp; cmApply(); } } catch (e) { }
}
async function cmRemoteStamp() {
  const res = await sbGet('community_recipes?select=updated_at&hidden=is.false&order=updated_at.desc&limit=1', { Prefer: 'count=exact' });
  const rows = await res.json(), total = (res.headers.get('content-range') || '').split('/')[1] || '?';
  return `community:${rows[0] ? rows[0].updated_at : ''}:${total}`;
}
/* Relit la liste si l'empreinte a changé. Renvoie true si elle a changé (une base sans communaute.sql répond une erreur : rien ne change). */
async function cmRefresh() {
  let stamp;
  try { stamp = await cmRemoteStamp(); } catch (e) { return false; }
  if (stamp === CM.stamp) return false;
  const rows = await (await sbGet('community_recipes?select=id,author,author_name,data,published_at,updated_at&hidden=is.false&order=published_at.asc')).json();
  if (!Array.isArray(rows)) return false;
  CM.rows = rows; CM.stamp = stamp; cmApply();
  try { await idbSet('community', { stamp, rows }); } catch (e) { }
  return true;
}

/* ---------- appareil : upgrade() ---------- */
// Utilisée quelque part sur l'appareil : liste, étoiles, avis, courses, variante ou version.
function cmUsed(d, id) {
  return (d.lists || []).some(l => (l.items || []).includes(id)) || (d.ratings && d.ratings[id] != null)
    || !!(d.notes && d.notes[id] && String(d.notes[id].text || '').trim()) || (d.shop && pArr(d.shop.recs).some(x => x.id === id))
    || d.recipes.some(x => x.parent === id && x.id !== id);
}
/* Dans upgrade(), quand le catalogue a changé : copies de ses propres publications retirées, recettes disparues gardées ou oubliées.
   Rien n'est jugé tant que la liste des publications n'a jamais été reçue. */
function cmPrune(d) {
  if (!CM.stamp) return;
  const mine = new Set(d.recipes.filter(r => r.pubId).map(r => r.pubId));
  d.recipes = d.recipes.filter(r => {
    if (!r.community || r.src !== 'builtin') return true;
    if (mine.has(r.id)) return false; // sa propre création publiée : elle reste la référence, sans doublon
    if (BUILTIN.has(r.id)) return true;
    if (!cmUsed(d, r.id)) return false;
    delete r.src; delete r.community; delete r.edited; delete r.cmAuthor;
    r.keptOf = 'cm:' + r.id; r.created = Date.now();
    return true;
  });
}
/* Recette publiée à ajouter à l'appareil : false pour la copie de sa propre création. */
const cmWanted = (d, b) => !b.community || !d.recipes.some(r => r.pubId === b.id);
/* Copie gardée d'une recette revenue au catalogue (masquée puis réaffichée) : elle redevient la recette publiée si rien n'y a changé. */
function cmBack(d, k, b) {
  const r = d.recipes[k];
  if (!b.community || r.keptOf !== 'cm:' + b.id) return false;
  if (verCore(r) !== verCore(b) || r.photo !== b.photo) return false;
  d.recipes[k] = clone(b); return true;
}

/* ---------- compte : nom affiché, rôle, demandes ---------- */
async function cmRpc(f, body) {
  const res = await accFetch('rest/v1/rpc/' + f, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const t = await res.text(); return t ? JSON.parse(t) : null;
}
function cmMsg(e) {
  const m = String((e && e.message) || e || '');
  if (/nom affiché requis/.test(m)) return "Choisir d'abord un nom affiché.";
  if (/trop de demandes/.test(m)) return '5 demandes au plus en attente de validation : attendre une réponse de la modération.';
  if (/recette invalide/.test(m)) return 'Recette refusée : un nom, 1 à 30 ingrédients, 30 étapes au plus, et une photo envoyée avec le compte.';
  if (/certification/.test(m)) return 'Cocher la case de certification.';
  if (/déjà signalée/.test(m)) return 'Recette déjà signalée depuis ce compte.';
  if (/trop de signalements/.test(m)) return "20 signalements par jour au plus : réessayer demain, ou écrire à " + ZESTE_CONTACT + '.';
  if (/motif requis/.test(m)) return 'Indiquer un motif (10 caractères au moins).';
  if (/déjà en cours/.test(m)) return 'Une demande de retrait est déjà en cours.';
  if (/introuvable/.test(m)) return "Recette introuvable : elle a peut-être été retirée entre-temps.";
  if (/public_name/.test(m)) return 'Nom affiché refusé : 2 à 30 caractères, sans mot réservé.';
  if (/réservé à la modération/.test(m)) return 'Réservé à la modération.';
  if (!navigator.onLine || /fetch|network/i.test(m)) return 'Hors ligne : réessayer une fois en ligne.';
  return m || 'erreur inconnue';
}
/* Mêmes règles que name_ok() dans la base : 2 à 30 caractères, ni chevron ni double espace, pas de mot réservé. */
const CM_RESERVED = /\b(zeste|admin[a-z]*|moderat[a-z]*|support|officiel[a-z]*|staff)\b/;
function cmNameErr(n) {
  if (n.length < 2 || n.length > 30) return 'Le nom affiché a de 2 à 30 caractères.';
  if (/[<>\u0000-\u001f\u007f]/.test(n)) return 'Les caractères < et > ne sont pas acceptés.';
  if (CM_RESERVED.test(norm(n).replace(/œ/g, 'oe').replace(/æ/g, 'ae'))) return 'Ce nom contient un mot réservé (Zeste, admin, modérateur, support, officiel, staff).';
  return '';
}
const cmNameClean = v => String(v || '').replace(/\s+/g, ' ').trim();
async function cmSaveName(v) {
  const n = cmNameClean(v);
  if (n === (CM.name || '')) return true;
  if (!n && Object.keys(CM.own).length) throw new Error('Un nom affiché reste nécessaire tant que des recettes sont publiées.');
  const e = n ? cmNameErr(n) : ''; if (e) throw new Error(e);
  const rows = await (await accFetch(`rest/v1/profiles?id=eq.${encodeURIComponent(ACC.s.uid)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ public_name: n || null, updated_at: new Date().toISOString() }) })).json();
  if (!rows.length) throw new Error('profil introuvable, se reconnecter');
  CM.name = rows[0].public_name || '';
  return true;
}
/* Ses demandes et ses recettes publiées (seulement s'il a déjà proposé une recette). */
async function cmMineLoad() {
  const uid = ACC.s.uid;
  if (!realS().recipes.some(r => r.pubId)) { CM.mine = []; CM.own = {}; return; }
  const [mine, own] = await Promise.all([
    accFetch(`rest/v1/community_requests?select=id,recipe_id,kind,state,code,answer,created_at,decided_at&author=eq.${uid}&order=created_at.desc&limit=200`).then(r => r.json()),
    accFetch(`rest/v1/community_recipes?select=id,hidden,published_at&author=eq.${uid}`).then(r => r.json())]);
  CM.mine = mine; CM.own = Object.fromEntries(own.map(x => [x.id, x]));
}
/* File de la modération : demandes en attente, signalements ouverts, recettes concernées et masquées (y compris celles que le catalogue ne montre plus). */
async function cmModLoad() {
  const [queue, reports] = await Promise.all([
    accFetch('rest/v1/community_requests?select=id,author,author_name,recipe_id,kind,data,note,created_at&state=eq.pending&order=created_at.asc&limit=100').then(r => r.json()),
    accFetch('rest/v1/community_reports?select=id,recipe_id,reason,note,created_at&state=eq.open&order=created_at.desc&limit=500').then(r => r.json())]);
  const ids = [...new Set([...reports.map(x => x.recipe_id), ...queue.filter(q => q.kind !== 'publish').map(q => q.recipe_id)])].filter(x => CM_ID.test(x));
  const recs = await (await accFetch(`rest/v1/community_recipes?select=id,author,author_name,data,hidden,published_at&or=(hidden.is.true${ids.length ? `,id.in.(${ids.join(',')})` : ''})`)).json();
  CM.queue = queue; CM.reports = reports; CM.mrecs = Object.fromEntries(recs.map(r => [r.id, r]));
}
/* Après connexion, au démarrage, et au retour dans l'appli après 10 minutes. */
function cmCheck(force) {
  if (!cmLogged()) { Object.assign(CM, { name: null, trends: null, mod: false, mine: [], own: {}, queue: [], reports: [], mrecs: {}, loadedAt: 0 }); cmBadge(); return Promise.resolve(); }
  if (CM.busy) return CM.busy;
  if (!force && Date.now() - CM.checkedAt < 60e3) return Promise.resolve();
  CM.busy = (async () => {
    try {
      // select=* : une base sans tendances.sql n'a pas encore la colonne trends (tendances.js).
      const [prof, mod] = await Promise.all([accFetch('rest/v1/profiles?select=*').then(r => r.json()), cmRpc('is_moderator')]);
      const pr = prof[0] || {};
      CM.name = pr.public_name || ''; CM.trends = 'trends' in pr ? pr.trends !== false : null; CM.mod = mod === true;
      await cmMineLoad();
      if (CM.mod) await cmModLoad(); else { CM.queue = []; CM.reports = []; CM.mrecs = {}; }
      CM.loadedAt = Date.now();
    } catch (e) { /* base sans communaute.sql, ou hors ligne : rien à montrer */ }
    finally { CM.checkedAt = Date.now(); CM.busy = null; cmBadge(); cmRefreshUI(); }
  })();
  return CM.busy;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cmLogged() && Date.now() - CM.checkedAt > 10 * 60e3) cmCheck(); });
/* Réaffiche ce qui montre l'état (Données, Modération, fiche d'une création), sans toucher à un formulaire ouvert. */
function cmRefreshUI() {
  if (sheetState && sheetState.type === 'detail' && !UI.cmPub && !UI.cmReport && !UI.cmRemove) { const r = S.recipes.find(x => x.id === sheetState.id); if (r && (r.pubId || cmCanPub(r))) { restoring = true; openDetail(r.id, true); restoring = false; } }
  else if (!sheetState && ['data', 'mod'].includes(UI.view)) { const y = window.scrollY; render(); window.scrollTo(0, y); }
}

/* ---------- pastille ---------- */
// Décisions arrivées depuis la dernière visite de Données (créateur).
const cmNews = () => CM.mine.filter(q => ['accepted', 'changes', 'refused'].includes(q.state) && Date.parse(q.decided_at) > (realS().cmSeen || 0));
function cmReportGroups() {
  const g = new Map();
  CM.reports.forEach(x => { if (!g.has(x.recipe_id)) g.set(x.recipe_id, []); g.get(x.recipe_id).push(x); });
  return [...g.entries()].map(([id, list]) => ({ id, list, rec: CM.mrecs[id] || null }));
}
const cmModCount = () => CM.mod ? CM.queue.length + cmReportGroups().length : 0;
function cmBadge() {
  const n = cmNews().length + cmModCount();
  document.querySelectorAll('.data-badge').forEach(b => { b.textContent = n; b.hidden = !n; });
  document.querySelectorAll('[data-act="view"][data-v="data"]').forEach(b => { if (b.classList.contains('top-btn')) b.setAttribute('aria-label', n ? `Données et réglages : ${n} ${plural(n, 'nouveauté')}` : 'Données et réglages'); });
}
/* Données affichées : les décisions sont vues. */
function cmSeen() {
  if (!cmNews().length) return;
  realS().cmSeen = Date.now(); save(); cmBadge();
}

/* ---------- créateur ---------- */
// Création perso publiable : la sienne (ni version, ni copie gardée, ni recette d'un autre barman).
const cmCanPub = r => !!r && isMine(r) && r.origin === 'Original' && r.by !== 'other' && !r.ver && !r.keptOf && !r.host && !partyLens();
/* Ce qui part : la recette telle qu'affichée, sans l'avis, les étoiles ni rien du compte. */
function cmData(r) {
  const d = { name: String(r.name || '').trim().slice(0, 80) };
  ['subtitle', 'method', 'glass', 'garn', 'garnish', 'rim', 'color', 'note', 'ice'].forEach(k => { if (r[k]) d[k] = r[k]; });
  d.flavor = r.flavor || {}; d.tags = r.tags || []; d.steps = r.steps || [];
  d.ings = (r.ings || []).map(i => { const o = { id: i.id, qty: i.qty, unit: i.unit }; ['qty2', 'opt', 'sub', 'tip'].forEach(k => { if (i[k]) o[k] = i[k]; }); if (i.alts && i.alts.length) o.alts = i.alts; return o; });
  if (r.batch) d.batch = r.batch;
  if (typeof r.easy === 'boolean') d.easy = r.easy;
  if (r.photo) { d.photo = r.photo; ['photoPx', 'photoPy'].forEach(k => { if (r[k]) d[k] = r[k]; }); }
  const p = r.parent && BUILTIN.get(r.parent); if (p && !p.community) d.parent = r.parent;
  return clone(d);
}
// Ingrédients créés sur l'appareil, inconnus des autres : à remplacer avant de publier.
function cmMissing(r) {
  const base = new Set(INGREDIENTS.map(i => i[0]));
  return [...new Set((r.ings || []).flatMap(i => [i.id, ...(i.alts || []).map(altId)]).filter(x => x && !base.has(x)))];
}
/* État de la publication d'une création. */
function cmState(r) {
  const reqs = CM.mine.filter(q => q.recipe_id === r.pubId);
  return {
    pub: CM.own[r.pubId] || null,
    pend: reqs.find(q => q.state === 'pending' && q.kind !== 'remove') || null,
    rem: reqs.find(q => q.state === 'pending' && q.kind === 'remove') || null,
    last: reqs.find(q => q.kind !== 'remove' && ['accepted', 'changes', 'refused'].includes(q.state)) || null,
    lastRem: reqs.find(q => q.kind === 'remove' && ['accepted', 'refused'].includes(q.state)) || null
  };
}
const cmAnswer = q => `${q.code ? esc(CM_CODES[q.code] || q.code) : ''}${q.answer ? `${q.code ? ' : ' : ''}« ${esc(q.answer)} »` : ''}`;
const cmErrHTML = '<p class="err" id="cm-err" hidden></p>';
function cmErr(m) { const e = $('#cm-err'); if (e) { e.textContent = m; e.hidden = !m; } }
const cmBtn = (act, id, label, cls) => `<button type="button" class="btn small${cls ? ' ' + cls : ''}" data-act="${act}" data-id="${esc(id)}">${label}</button>`;
function cmPubForm(r) {
  if (!cmLogged()) return `<p>Un compte est nécessaire pour publier : la recette est signée de son nom affiché.</p><div class="row-btns">${cmBtn('cm-login', r.id, 'Se connecter', 'primary')}${cmBtn('cm-pub-cancel', r.id, 'Annuler')}</div>`;
  const miss = cmMissing(r);
  if (miss.length) return `<p class="warn">${miss.length > 1 ? 'Ces ingrédients ont été créés' : 'Cet ingrédient a été créé'} sur cet appareil et ${miss.length > 1 ? 'sont inconnus' : 'est inconnu'} des autres : <b>${miss.map(x => esc(ingName(x))).join(', ')}</b>. ${miss.length > 1 ? 'Les' : 'Le'} remplacer par un ingrédient du catalogue (Modifier) pour publier.</p><div class="row-btns">${cmBtn('edit', r.id, 'Modifier')}${cmBtn('cm-pub-cancel', r.id, 'Annuler')}</div>`;
  const name = CM.name
    ? `<p>Signée « Création de <b>${esc(CM.name)}</b> ». <button type="button" class="linkish" data-act="cm-go-data">Changer le nom affiché</button></p>`
    : `<label class="field" for="cm-name-pub"><span>Nom affiché (2 à 30 caractères)</span><input type="text" id="cm-name-pub" maxlength="30" autocomplete="nickname" placeholder="Prénom, pseudo ou nom du bar"></label><p class="hint">Montré sur la recette : « Création de … ». Jamais l'adresse e-mail.</p>`;
  return `<p>Ce qui part : la recette telle qu'affichée ici (ingrédients, étapes, notes, profil de goût, mood)${r.photo ? ', sa photo' : ''} et le nom affiché. Ni les étoiles, ni l'avis, ni l'adresse e-mail.</p>
    ${name}
    <label class="chk-line cm-ok" for="cm-ok"><input type="checkbox" id="cm-ok"> <span>Cette recette${r.photo ? ' et sa photo sont' : ' est'} de moi, ou j'ai le droit de ${r.photo ? 'les' : 'la'} partager.${r.photo ? " La photo n'est pas générée par, ou en partie par, une IA autre que pour un travail de retouche." : ''} J'accorde à Zeste une licence gratuite, non exclusive et sans limite de durée pour ${r.photo ? 'les' : 'la'} publier dans l'appli.</span></label>
    <p class="hint">La modération de Zeste relit chaque recette avant qu'elle soit visible de tous. Une fois publiée, elle reste en ligne, même après la suppression du compte (sans le nom) ; son retrait se demande avec un motif. <button type="button" class="linkish" data-act="view" data-v="terms">Conditions d'utilisation</button></p>
    ${cmErrHTML}
    <div class="row-btns">${cmBtn('cm-pub-send', r.id, 'Envoyer à la modération', 'primary')}${cmBtn('cm-pub-cancel', r.id, 'Annuler')}</div>`;
}
function cmOwnHTML(r) {
  const sec = body => `<section class="sec cm-sec" id="cm-sec"><h2>Publier pour tous</h2>${body}</section>`;
  if (UI.cmPub === r.id) return sec(cmPubForm(r));
  if (!r.pubId) return sec(`<p class="hint">Proposer cette création à tous les utilisateurs de Zeste, après relecture par la modération.</p><div class="row-btns">${cmBtn('cm-pub-open', r.id, 'Publier pour tous')}</div>`);
  if (!cmLogged()) return sec(`<p class="hint">Proposée pour publication. Se connecter au compte qui l'a proposée pour voir son état.</p>`);
  if (!CM.loadedAt) return sec('<p class="hint">État de la publication : chargement…</p>');
  const s = cmState(r), changed = !!r.pubSig && r.pubSig !== canon(cmData(r)), out = [];
  if (s.pub) {
    out.push(`<p>Publiée pour tous${s.pub.published_at ? ' depuis le ' + cmFmtDate(s.pub.published_at) : ''}${CM.name ? ` : « Création de <b>${esc(CM.name)}</b> »` : ''}.</p>`);
    if (s.pub.hidden) out.push('<p class="warn">Masquée après des signalements, en attente de la décision de la modération.</p>');
    if (s.pend) out.push(`<p class="hint">Modification envoyée le ${cmFmtDate(s.pend.created_at)}, en attente de validation : la version publiée reste en ligne en attendant.</p><div class="row-btns">${cmBtn('cm-cancel', s.pend.id, 'Annuler la modification')}</div>`);
    else if (s.last && s.last.state !== 'accepted' && Date.parse(s.last.decided_at) > Date.parse(s.pub.published_at || 0)) out.push(`<p class="hint">Dernière modification ${s.last.state === 'changes' ? 'à corriger' : 'refusée'} : ${cmAnswer(s.last)}</p>`);
    if (!s.pend && changed) out.push(`<p class="hint">La recette a changé depuis son envoi.</p><div class="row-btns">${cmBtn('cm-pub-open', r.id, 'Envoyer la modification')}</div>`);
    if (s.rem) out.push(`<p class="hint">Demande de retrait envoyée le ${cmFmtDate(s.rem.created_at)}, en attente.</p>`);
    else if (UI.cmRemove === r.id) out.push(`<label class="field" for="cm-rem-note"><span>Motif du retrait</span><textarea id="cm-rem-note" rows="3" maxlength="1000"></textarea></label>
      <p class="hint">Le retrait est toujours accepté si la recette enfreint les droits de quelqu'un, ou pour un motif personnel sérieux (harcèlement, données personnelles). Retirée, elle reste chez ceux qui l'avaient gardée dans une liste.</p>${cmErrHTML}
      <div class="row-btns">${cmBtn('cm-remove-send', r.id, 'Demander le retrait', 'danger')}${cmBtn('cm-remove-cancel', r.id, 'Annuler')}</div>`);
    else {
      if (s.lastRem && s.lastRem.state === 'refused') out.push(`<p class="hint">Retrait refusé : ${cmAnswer(s.lastRem) || 'sans motif précisé'}</p>`);
      out.push(`<div class="row-btns">${cmBtn('cm-remove-open', r.id, 'Demander le retrait', 'ghost')}</div>`);
    }
    return sec(out.join(''));
  }
  if (s.pend) return sec(`<p>En attente de validation, envoyée le ${cmFmtDate(s.pend.created_at)}.</p>${changed ? `<p class="hint">La recette a changé depuis son envoi.</p>` : ''}<div class="row-btns">${changed ? cmBtn('cm-pub-open', r.id, 'Envoyer la version à jour') : ''}${cmBtn('cm-cancel', s.pend.id, 'Retirer la demande')}</div>`);
  if (s.last && s.last.state === 'changes') return sec(`<p class="warn">Correction demandée par la modération : ${cmAnswer(s.last)}</p><div class="row-btns">${cmBtn('edit', r.id, 'Modifier')}${cmBtn('cm-pub-open', r.id, 'Envoyer la recette corrigée', 'primary')}</div>`);
  if (s.last && s.last.state === 'refused') return sec(`<p class="warn">Refusée par la modération : ${cmAnswer(s.last)}</p><div class="row-btns">${cmBtn('cm-pub-open', r.id, 'Proposer de nouveau')}</div>`);
  if (s.last && s.last.state === 'accepted') return sec(`<p class="hint">Retirée du catalogue de tous.</p><div class="row-btns">${cmBtn('cm-pub-open', r.id, 'Publier de nouveau')}</div>`);
  return sec(`<p class="hint">Proposer cette création à tous les utilisateurs de Zeste, après relecture par la modération.</p><div class="row-btns">${cmBtn('cm-pub-open', r.id, 'Publier pour tous')}</div>`);
}
/* Fiche d'une recette publiée : origine et « Signaler ». */
function cmCommunityHTML(r) {
  const head = `<p class="hint">Recette proposée par ${r.author ? esc(r.author) : 'un ancien membre'}${r.cmAt ? ', publiée le ' + cmFmtDate(r.cmAt) : ''}, relue par la modération de Zeste.</p>`;
  if (UI.cmReport !== r.id) return `<section class="sec cm-sec">${head}<div class="row-btns">${cmBtn('cm-report-open', r.id, 'Signaler', 'ghost')}</div></section>`;
  if (!cmLogged()) return `<section class="sec cm-sec">${head}<p>Un compte est nécessaire pour signaler une recette, ou écrire à <a href="mailto:${ZESTE_CONTACT}?subject=${encodeURIComponent('Signalement : ' + r.name + ' (' + r.id + ')')}">${ZESTE_CONTACT}</a>.</p><div class="row-btns">${cmBtn('cm-login', r.id, 'Se connecter')}${cmBtn('cm-report-cancel', r.id, 'Annuler')}</div></section>`;
  return `<section class="sec cm-sec" id="cm-sec"><h2>Signaler cette recette</h2>
    <label class="field" for="cm-rep-why"><span>Motif</span><select id="cm-rep-why">${opts(CM_REPORT, 'photo')}</select></label>
    <label class="field" for="cm-rep-note"><span>Précision (facultatif)</span><textarea id="cm-rep-note" rows="2" maxlength="500"></textarea></label>
    <p class="hint">Lu par la modération de Zeste. L'auteur ne sait pas qui a signalé. Après plusieurs signalements, la recette est masquée en attendant la décision.</p>${cmErrHTML}
    <div class="row-btns">${cmBtn('cm-report-send', r.id, 'Envoyer le signalement', 'danger')}${cmBtn('cm-report-cancel', r.id, 'Annuler')}</div></section>`;
}
function cmBlockHTML(r) {
  if (!r || r.host) return '';
  if (r.community) return cmCommunityHTML(r);
  if (cmCanPub(r) || r.pubId) return cmOwnHTML(r);
  const why = cmWhyNot(r);
  return why ? `<section class="sec cm-sec" id="cm-sec"><h2>Publier pour tous</h2><p class="hint">${why}</p></section>` : '';
}
/* Recette perso qui ne peut pas être publiée : dire pourquoi plutôt que de cacher le bloc sans explication. */
function cmWhyNot(r) {
  if (!isMine(r) || r.community || partyLens()) return '';
  if (r.ver) return 'Publication impossible : cette recette est « ma version » d\'une recette existante, même renommée. Seule une création peut être publiée : « Créer une variante », plus bas, en fait une création à part, rattachée à l\'original, avec les mêmes ajustements.';
  if (r.keptOf) return 'Publication impossible : cette recette a été gardée depuis une autre source (party ou publication), elle n\'est pas une création de ce compte.';
  if (r.origin !== 'Original') return 'Publication impossible : la recette est indiquée comme « Classique ». Seule une création originale peut être publiée (Modifier, puis Original et Par moi).';
  if (r.by === 'other') return 'Publication impossible : la recette est indiquée comme créée par quelqu\'un d\'autre. Seule une création de son auteur peut être publiée (Modifier, puis Par moi).';
  return '';
}
async function cmSubmit(id, b) {
  let r = realS().recipes.find(x => x.id === id); if (!r) return;
  if (!cmLogged()) { cmErr('Se connecter d\'abord.'); return; }
  if (cmMissing(r).length) { cmErr('Ingrédients inconnus des autres : les remplacer pour publier.'); return; }
  const nf = $('#cm-name-pub');
  if (nf) { const n = cmNameClean(nf.value), e = cmNameErr(n); if (e) { cmErr(e); nf.focus(); return; } }
  if (!($('#cm-ok') || {}).checked) { cmErr('Cocher la case pour certifier que la recette peut être partagée.'); return; }
  b.disabled = true;
  try {
    if (nf) await cmSaveName(nf.value);
    if (!CM.name) throw new Error('nom affiché requis');
    // Photo prise sur l'appareil : elle part d'abord dans l'espace du compte (synchronisation).
    if (typeof r.photo === 'string' && r.photo.startsWith('data:')) {
      await accSync(); r = realS().recipes.find(x => x.id === id);
      if (!r || r.photo.startsWith('data:')) throw new Error('photo pas encore envoyée avec le compte : réessayer en ligne');
    }
    const d = cmData(r), j = await cmRpc('community_submit', { p_data: d, p_consent: true, p_recipe: r.pubId || null });
    r.pubId = j.recipe; r.pubSig = canon(d); save();
    UI.cmPub = null; await cmMineLoad().catch(() => { });
    toast(j.kind === 'update' ? 'Modification envoyée : la version publiée reste en ligne en attendant' : 'Envoyée à la modération : visible de tous après validation');
    if (sheetState && sheetState.id === id) openDetail(id, true);
  } catch (e) { b.disabled = false; cmErr(cmMsg(e)); }
}

/* ---------- modération ---------- */
async function cmCopyPhoto(url, rid) {
  if (!url.startsWith(SB.url + '/storage/v1/object/public/user-photos/')) throw new Error("photo hors de l'espace des comptes");
  const res = await fetch(url, { cache: 'no-store' }); if (!res.ok) throw new Error('photo introuvable');
  const blob = await res.blob(), type = /^image\/(png|webp)$/.test(blob.type) ? blob.type : 'image/jpeg', ext = type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg';
  const name = `communaute/${rid}-${Date.now()}.${ext}`;
  await accFetch(`storage/v1/object/photos/${name}`, { method: 'POST', headers: { 'Content-Type': type, 'cache-control': 'max-age=31536000', 'x-upsert': 'true' }, body: blob });
  return SB.url + '/storage/v1/object/public/photos/' + name;
}
function cmDropPhoto(url) {
  if (!cmPhotoOk(url)) return Promise.resolve();
  return accFetch('storage/v1/object/photos/' + url.slice((SB.url + '/storage/v1/object/public/photos/').length), { method: 'DELETE' }).catch(() => { });
}
const cmPubPhoto = id => { const x = CM.mrecs[id] || CM.rows.find(y => y.id === id); return x ? pStr(pObj(x.data).photo, 500) : ''; };
async function cmDecide(id, decision, b) {
  const q = CM.queue.find(x => x.id === id); if (!q) return;
  const code = decision === 'accept' && q.kind !== 'remove' ? null : (($(`#md-code-${id}`) || {}).value || 'autre');
  const answer = (($(`#md-ans-${id}`) || {}).value || '').trim().slice(0, 1000);
  b.closest('.mod-card').querySelectorAll('button').forEach(x => { x.disabled = true; });
  try {
    let photo = null; const old = cmPubPhoto(q.recipe_id);
    if (decision === 'accept' && q.kind !== 'remove') {
      const p = pStr(pObj(q.data).photo, 500);
      if (p && !p.includes(CM_DIR)) photo = await cmCopyPhoto(p, q.recipe_id);
    }
    await cmRpc('community_decide', { p_id: id, p_decision: decision, p_code: code, p_answer: answer || null, p_photo: photo });
    if (decision === 'accept') { const now = q.kind === 'remove' ? '' : photo || pStr(pObj(q.data).photo, 500); if (old && old !== now) await cmDropPhoto(old); }
    else if (photo) await cmDropPhoto(photo);
    toast({ accept: q.kind === 'remove' ? 'Retrait accepté' : 'Recette publiée', changes: 'Correction demandée', refuse: q.kind === 'remove' ? 'Retrait refusé' : 'Recette refusée' }[decision]);
    await cmAfterMod();
  } catch (e) { toast(cmMsg(e)); b.closest('.mod-card').querySelectorAll('button').forEach(x => { x.disabled = false; }); }
}
async function cmModerate(rid, action, b) {
  if (action === 'remove' && UI.confirm !== 'cm-remove:' + rid) { UI.confirm = 'cm-remove:' + rid; render(); return; }
  UI.confirm = null; b.disabled = true;
  try {
    const old = cmPubPhoto(rid);
    await cmRpc('community_moderate', { p_recipe: rid, p_action: action });
    if (action === 'remove' && old) await cmDropPhoto(old);
    toast({ hide: 'Recette masquée', show: 'Recette réaffichée, signalements classés', close: 'Signalements classés', remove: 'Recette retirée du catalogue' }[action]);
    await cmAfterMod();
  } catch (e) { b.disabled = false; toast(cmMsg(e)); }
}
async function cmResetName(uid, b) {
  if (UI.confirm !== 'cm-name:' + uid) { UI.confirm = 'cm-name:' + uid; render(); return; }
  UI.confirm = null; b.disabled = true;
  try { await cmRpc('community_reset_name', { p_user: uid }); toast('Nom affiché remis à zéro'); await cmAfterMod(); }
  catch (e) { b.disabled = false; toast(cmMsg(e)); }
}
async function cmAfterMod() {
  await cmModLoad().catch(() => { });
  cmBadge(); if (UI.view === 'mod' && !sheetState) { const y = window.scrollY; render(); window.scrollTo(0, y); }
  refreshCatalog();
}
/* Aperçu compact de la fiche, telle qu'elle apparaîtra. */
function cmPreviewHTML(r) {
  if (!r) return '<p class="warn">Recette illisible : à refuser (recette incomplète).</p>';
  const meta = [r.method, r.glass, garnLabel(r)].filter(Boolean).map(esc).join(' · ');
  return `<div class="mod-prev" style="--c:${okColor(r.color)}">
    ${r.photo ? `<img src="${esc(r.photo)}" alt="Photo de la recette" loading="lazy">` : '<p class="hint">Sans photo.</p>'}
    <div><h3>${esc(r.name)}</h3>${r.subtitle ? `<p class="subtitle">${esc(r.subtitle)}</p>` : ''}<p class="hint">${meta}</p>
    <ul class="plain">${r.ings.map(i => `<li>${esc(fmtQty(i, 1))} ${esc(rowName(i))}${i.opt ? ' (facultatif)' : ''}</li>`).join('')}</ul>
    ${r.steps.length ? `<ol>${r.steps.map(s => `<li>${esc(zZ(s))}</li>`).join('')}</ol>` : '<p class="hint">Sans étapes.</p>'}
    ${r.note ? `<p class="hint">Notes : ${esc(zZ(r.note))}</p>` : ''}${r.tags.length ? `<p class="hint">Mood : ${r.tags.map(esc).join(', ')}</p>` : ''}</div></div>`;
}
function cmQueueCard(q) {
  const rm = q.kind === 'remove', live = CM.mrecs[q.recipe_id];
  const r = rm ? cmRecipe(live, true) : cmRecipe({ id: q.recipe_id, author_name: q.author_name, data: q.data }, true);
  const kind = { publish: 'Nouvelle recette', update: 'Modification d\'une recette publiée', remove: 'Demande de retrait' }[q.kind];
  const codes = (rm ? CM_REMOVE_CODES : CM_DECIDE_CODES).map(c => [c, CM_CODES[c]]);
  const name = q.author_name ? `<b>${esc(q.author_name)}</b>` : 'un compte sans nom affiché';
  return `<article class="mod-card" id="mq-${q.id}">
    <p class="eyebrow">${kind} · ${name} · ${cmFmtDate(q.created_at)}</p>
    ${rm ? `<p>Motif de l'auteur : « ${esc(q.note || '')} »</p>` : ''}
    ${q.kind === 'update' && live ? '<p class="hint">La version publiée reste en ligne tant que la modification n\'est pas validée.</p>' : ''}
    ${rm && !live ? '<p class="hint">Recette déjà retirée.</p>' : cmPreviewHTML(r)}
    <div class="mod-decide">
      <label class="field" for="md-code-${q.id}"><span>${rm ? 'Motif (pour accepter ou refuser)' : 'Motif (correction ou refus)'}</span><select id="md-code-${q.id}">${opts(codes, rm ? 'personnel' : 'correction')}</select></label>
      <label class="field" for="md-ans-${q.id}"><span>Réponse à l'auteur (facultatif)</span><textarea id="md-ans-${q.id}" rows="2" maxlength="1000"></textarea></label>
      <div class="row-btns">${cmBtn('cm-dec', q.id, rm ? 'Accepter le retrait' : 'Valider et publier', 'primary').replace('data-id', 'data-v="accept" data-id')}${rm ? '' : cmBtn('cm-dec', q.id, 'Demander une correction').replace('data-id', 'data-v="changes" data-id')}${cmBtn('cm-dec', q.id, 'Refuser', 'danger').replace('data-id', 'data-v="refuse" data-id')}</div>
      ${q.author_name && !rm ? `<div class="row-btns">${cmBtn('cm-reset-name', q.author, UI.confirm === 'cm-name:' + q.author ? 'Confirmer : remettre le nom à zéro' : 'Nom choquant : le remettre à zéro', 'ghost')}</div>` : ''}
    </div></article>`;
}
function cmReportCard(g) {
  const x = g.rec, r = x && cmRecipe(x, true), id = g.id;
  const why = Object.fromEntries(CM_REPORT);
  const act = (a, l, cls) => cmBtn('cm-modact', id, l, cls).replace('data-id', `data-v="${a}" data-id`);
  return `<article class="mod-card">
    <p class="eyebrow">${r ? esc(r.name) : esc(id)} · ${x && x.author_name ? 'Création de ' + esc(x.author_name) : 'ancien membre'}${x && x.hidden ? ' · <b>masquée</b>' : ''}</p>
    ${g.list.length ? `<ul class="plain">${g.list.map(y => `<li><b>${esc(why[y.reason] || y.reason)}</b> · ${cmFmtDate(y.created_at)}${y.note ? ` · « ${esc(y.note)} »` : ''}</li>`).join('')}</ul>` : '<p class="hint">Masquée par la modération, sans signalement ouvert.</p>'}
    <details><summary>Aperçu de la fiche</summary>${cmPreviewHTML(r)}</details>
    <div class="row-btns">${x && x.hidden ? act('show', 'Réafficher') : act('hide', 'Masquer')}${g.list.length ? act('close', 'Classer sans suite') : ''}${act('remove', UI.confirm === 'cm-remove:' + id ? 'Confirmer le retrait' : 'Retirer du catalogue', 'danger')}${x && x.author && x.author_name ? cmBtn('cm-reset-name', x.author, UI.confirm === 'cm-name:' + x.author ? 'Confirmer : remettre le nom à zéro' : 'Remettre le nom à zéro', 'ghost') : ''}</div>
  </article>`;
}
function renderMod(m) {
  if (!CM.mod) { m.innerHTML = `<h1 class="view">Modération</h1><div class="about"><section class="panel"><p>Réservé aux comptes de la modération.</p><div class="row-btns"><button class="btn small" data-act="view" data-v="data">← Données</button></div></section></div>`; return; }
  const groups = cmReportGroups(), hidden = Object.values(CM.mrecs).filter(x => x.hidden && !groups.some(g => g.id === x.id)).map(x => ({ id: x.id, list: [], rec: x }));
  m.innerHTML = `<h1 class="view">Modération</h1>
  <div class="about mod">
  <p class="hint">Recettes proposées par les membres, à relire avant qu'elles soient visibles de tous, et signalements. Chaque décision est envoyée à l'auteur dans l'appli. <button type="button" class="linkish" data-act="cm-mod-refresh">Actualiser</button></p>
  <section class="panel"><div class="shead"><h2>À valider</h2><span class="count">${CM.queue.length}</span></div>${CM.queue.length ? CM.queue.map(cmQueueCard).join('') : '<p class="hint">Rien à valider.</p>'}</section>
  <section class="panel"><div class="shead"><h2>Signalements</h2><span class="count">${groups.length}</span></div>${groups.length ? groups.map(cmReportCard).join('') : '<p class="hint">Aucun signalement ouvert.</p>'}</section>
  ${hidden.length ? `<section class="panel"><div class="shead"><h2>Masquées</h2><span class="count">${hidden.length}</span></div>${hidden.map(cmReportCard).join('')}</section>` : ''}
  <section class="panel"><p class="hint">Nommer un modérateur : requête SQL dans Supabase (voir le README). Les signalements et les demandes traitées sont effacés au bout d'un an.</p><div class="row-btns"><button class="btn small" data-act="view" data-v="data">← Données</button><button class="btn small" data-act="view" data-v="terms">Conditions d'utilisation</button></div></section>
  </div>`;
}

/* ---------- écran Données ---------- */
function cmNameHTML() {
  if (!cmLogged() || CM.name === null) return '';
  return `<div class="cm-name"><label class="field" for="cm-name"><span>Nom affiché</span><input type="text" id="cm-name" maxlength="30" autocomplete="nickname" value="${esc(CM.name)}" placeholder="Prénom, pseudo ou nom du bar"></label><button type="button" class="btn small" data-act="cm-name-save">Enregistrer</button></div>
    <p class="hint">Montré sur les recettes publiées pour tous (« Création de … »), jamais l'adresse e-mail. Facultatif, sauf pour publier.</p><p class="err" id="cm-name-err" hidden></p>`;
}
function cmDataPanels() {
  if (!cmLogged()) return '';
  const pubs = realS().recipes.filter(r => r.pubId), news = new Set(cmNews().map(q => q.recipe_id));
  const label = r => { const s = cmState(r); return s.pub ? (s.pub.hidden ? 'Masquée' : s.pend ? 'Publiée, modification en attente' : 'Publiée') : s.pend ? 'En attente de validation' : s.last ? { changes: 'Correction demandée', refused: 'Refusée', accepted: 'Retirée' }[s.last.state] : 'Proposée'; };
  const mine = pubs.length && CM.loadedAt ? `<section class="panel"><h2>Mes publications</h2><ul class="plain cm-list">${pubs.map(r => `<li><button type="button" class="linkish" data-act="open" data-id="${esc(r.id)}">${esc(r.name)}</button> · ${label(r)}${news.has(r.pubId) ? ' <span class="new-dot">nouveau</span>' : ''}</li>`).join('')}</ul></section>` : '';
  const n = cmModCount();
  const mod = CM.mod ? `<section class="panel"><h2>Modération</h2><p class="hint">${CM.queue.length} ${plural(CM.queue.length, 'recette')} à valider, ${cmReportGroups().length} ${plural(cmReportGroups().length, 'recette signalée')}.</p><div class="row-btns"><button type="button" class="btn small${n ? ' primary' : ''}" data-act="view" data-v="mod">Ouvrir la modération</button></div></section>` : '';
  return mine + mod;
}

/* ---------- Conditions d'utilisation ---------- */
function renderTerms(m) {
  const sec = (t, body) => `<section class="panel"><h2>${t}</h2>${body}</section>`;
  m.innerHTML = `<h1 class="view">Conditions d'utilisation</h1>
  <div class="about" id="conditions">
  <p class="legal-big">L'abus d'alcool est dangereux pour la santé. À consommer avec modération.</p>
  ${sec('Objet', `<p>Zeste est une appli gratuite de recettes de cocktails, éditée par ${EDITOR} (voir <button type="button" class="linkish" data-act="view" data-v="about">Mentions légales</button>). L'utiliser revient à accepter ces conditions. Elle s'adresse aux personnes majeures.</p>`)}
  ${sec('Compte', `<p>Le compte est facultatif. Il est personnel : son titulaire répond de ce qui est fait avec lui et garde son mot de passe pour lui. Il se supprime à tout moment depuis Données › Compte.</p>`)}
  ${sec('Publier une recette', `<p>Avec un compte, une création perso peut être proposée à tous (« Publier pour tous »). Elle est signée du nom affiché choisi dans le compte, jamais de l'adresse e-mail. En la proposant, son auteur certifie que la recette et sa photo sont de lui, ou qu'il a le droit de les partager, et que la photo n'est pas générée par, ou en partie par, une IA autre que pour un travail de retouche.</p>
    <p><b>Licence accordée à Zeste.</b> L'auteur garde ses droits et peut publier sa recette ailleurs. Il accorde à Zeste une licence gratuite, non exclusive et sans limite de durée pour reproduire et afficher la recette et sa photo dans l'appli (catalogue, fiches de partage), et pour les adapter à l'affichage (recadrage, réduction de la photo). Cette licence ne permet pas à d'autres de les réutiliser hors de Zeste.</p>`)}
  ${sec('Ce qui n\'est pas accepté', `<ul class="plain">
    <li>Une photo ou un texte dont l'auteur n'a pas les droits.</li>
    <li>Une photo générée par, ou en partie par, une IA.</li>
    <li>Un contenu illégal, haineux, violent, sexuel, ou qui vise une personne.</li>
    <li>Des données personnelles d'autrui (nom, adresse, photo d'une personne sans son accord).</li>
    <li>Une recette dangereuse, ou qui pousse à boire vite ou beaucoup.</li>
    <li>Un nom affiché qui se fait passer pour quelqu'un d'autre, ou utilise un mot réservé (Zeste, admin, modérateur…).</li>
    <li>La publicité et la copie d'un classique déjà au catalogue.</li></ul>`)}
  ${sec('Modération', `<p>Chaque recette est relue par la modération de Zeste avant d'être visible de tous. Elle peut être validée, renvoyée pour correction, ou refusée avec un motif ; l'auteur voit la décision dans l'appli. Une modification repasse par la modération, la version publiée restant en ligne en attendant. Un nom affiché contraire à ces règles peut être remis à zéro.</p>`)}
  ${sec('Signaler', `<p>Chacun peut signaler une recette publiée (bouton « Signaler » sur sa fiche, avec un compte) ou écrire à <a href="mailto:${ZESTE_CONTACT}">${ZESTE_CONTACT}</a>. Après plusieurs signalements de comptes différents, la recette est masquée en attendant la décision de la modération, qui peut la réafficher ou la retirer.</p>`)}
  ${sec('Retrait', `<p>Une recette publiée ne se retire pas librement : son auteur en demande le retrait depuis sa fiche, avec un motif, et la modération répond. Le retrait est toujours accepté si la recette enfreint les droits de quelqu'un, ou pour un motif personnel sérieux (harcèlement, données personnelles). Ceux qui avaient gardé la recette dans une liste en gardent une copie sur leur appareil.</p>
    <p>À la suppression du compte, les recettes publiées restent dans le catalogue, sans le nom de leur auteur : « Création d'un ancien membre ».</p>`)}
  ${sec('Responsabilité', `<p>Les recettes, degrés estimés, durées de conservation et quantités de la soirée sont donnés à titre indicatif. Zeste fait de son mieux pour qu'ils soient justes, sans pouvoir le garantir ; une erreur se signale à <a href="mailto:${ZESTE_CONTACT}">${ZESTE_CONTACT}</a>. Les recettes publiées par les membres restent sous la responsabilité de leur auteur.</p>`)}
  ${sec('Évolution et droit applicable', `<p>Ces conditions peuvent évoluer ; la version en vigueur est toujours ici. Elles relèvent du droit français.</p><p class="hint">Version du 16 décembre 2026.</p>`)}
  <section class="panel"><div class="row-btns"><button class="btn small" data-act="view" data-v="data">← Données</button><button class="btn small" data-act="view" data-v="privacy">Confidentialité</button></div></section>
  </div>`;
}

/* ---------- actions ---------- */
function cmReopen(id) { if (sheetState && sheetState.type === 'detail' && sheetState.id === id) { openDetail(id, true); const s = $('#cm-sec'); if (s) s.scrollIntoView({ block: 'nearest' }); } }
async function cmAct(a, b) {
  const id = b.dataset.id;
  switch (a) {
    case 'cm-pub-open': UI.cmPub = id; UI.cmReport = null; UI.cmRemove = null; cmReopen(id); if (cmLogged() && !CM.loadedAt) cmCheck(true); return true;
    case 'cm-pub-cancel': UI.cmPub = null; cmReopen(id); return true;
    case 'cm-pub-send': await cmSubmit(id, b); return true;
    case 'cm-login': UI.cmPub = null; UI.cmReport = null; ACC.then = 0; if (sheetState) closeSheetRaw(); navView('data'); { const f = $('#acc-email'); if (f) f.focus(); } return true;
    case 'cm-go-data': UI.cmPub = null; if (sheetState) closeSheetRaw(); navView('data'); { const f = $('#cm-name'); if (f) f.focus(); } return true;
    case 'cm-cancel': {
      b.disabled = true;
      try { await cmRpc('community_cancel', { p_id: +id }); toast('Demande retirée'); await cmMineLoad(); } catch (e) { toast(cmMsg(e)); }
      if (sheetState && sheetState.type === 'detail') openDetail(sheetState.id, true);
      return true;
    }
    case 'cm-remove-open': UI.cmRemove = id; cmReopen(id); { const t = $('#cm-rem-note'); if (t) t.focus(); } return true;
    case 'cm-remove-cancel': UI.cmRemove = null; cmReopen(id); return true;
    case 'cm-remove-send': {
      const r = realS().recipes.find(x => x.id === id), note = (($('#cm-rem-note') || {}).value || '').trim();
      if (note.length < 10) { cmErr('Indiquer un motif (10 caractères au moins).'); return true; }
      b.disabled = true;
      try { await cmRpc('community_remove_request', { p_recipe: r.pubId, p_note: note }); UI.cmRemove = null; await cmMineLoad(); toast('Demande de retrait envoyée'); cmReopen(id); }
      catch (e) { b.disabled = false; cmErr(cmMsg(e)); }
      return true;
    }
    case 'cm-report-open': UI.cmReport = id; UI.cmPub = null; cmReopen(id); return true;
    case 'cm-report-cancel': UI.cmReport = null; cmReopen(id); return true;
    case 'cm-report-send': {
      const why = ($('#cm-rep-why') || {}).value || 'autre', note = (($('#cm-rep-note') || {}).value || '').trim().slice(0, 500);
      b.disabled = true;
      try {
        const j = await cmRpc('community_report', { p_recipe: id, p_reason: why, p_note: note || null });
        UI.cmReport = null; toast(j && j.hidden ? 'Signalement envoyé : la recette est masquée en attendant la modération' : 'Signalement envoyé, merci');
        if (j && j.hidden) refreshCatalog(); else cmReopen(id);
      } catch (e) { b.disabled = false; cmErr(cmMsg(e)); }
      return true;
    }
    case 'cm-name-save': {
      const f = $('#cm-name'), er = $('#cm-name-err'), show = m => { if (er) { er.textContent = m; er.hidden = !m; } };
      if (!f) return true;
      b.disabled = true;
      try { await cmSaveName(f.value); show(''); toast(CM.name ? 'Nom affiché enregistré' : 'Nom affiché retiré'); f.value = CM.name; refreshCatalog(); }
      catch (e) { show(cmMsg(e)); }
      b.disabled = false; return true;
    }
    case 'cm-dec': await cmDecide(+id, b.dataset.v, b); return true;
    case 'cm-modact': await cmModerate(id, b.dataset.v, b); return true;
    case 'cm-reset-name': await cmResetName(id, b); return true;
    case 'cm-mod-refresh': b.disabled = true; await cmModLoad().catch(e => toast(cmMsg(e))); cmBadge(); render(); return true;
  }
  return false;
}
// Entrée dans le champ du nom affiché : même effet que « Enregistrer ».
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !e.target || e.target.id !== 'cm-name') return;
  e.preventDefault(); const b = document.querySelector('[data-act="cm-name-save"]'); if (b) b.click();
});
document.addEventListener('input', e => { if (e.target && ['cm-name-pub', 'cm-rem-note', 'cm-rep-note', 'cm-ok'].includes(e.target.id)) cmErr(''); });
