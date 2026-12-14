/* Zeste : Zeste party, une soirée en direct entre un hôte et ses invités.
   Chargé après compte.js et qr.js, avant app.js : ce fichier ne définit que des fonctions, appelées par app.js.

   Serveur : fonctions SQL party_* (supabase/party.sql). L'hôte (compte connecté) lance la party et publie une « vitrine » :
   une copie filtrée de son bar, de ses créations, de ses listes, etc., selon ses réglages (profiles.privacy). Les invités n'ont pas
   besoin de compte : ils rejoignent avec le lien (QR code) ou le code à 6 caractères, et reçoivent un secret gardé sur l'appareil.
   Ils ne lisent jamais les données du compte de l'hôte, seulement la vitrine. Les avis privés et la liste de courses n'en font jamais partie.

   Côté invité, « Chez l'hôte » est une lentille posée sur les données de l'appareil : S devient un Proxy dont certaines clés
   (recettes, bar, ingrédients, préparations, verrerie) viennent de la vitrine ; les autres (notes, listes, étoiles…) restent celles
   de l'invité. Les vraies données sont dans PT.my : realS() les donne toujours, setRealS() les remplace.
   Formulaires, écran Données et liste de courses ferment la lentille : rien de l'hôte ne peut s'y mélanger.

   Échanges : interrogation du serveur, appli ouverte seulement (hôte toutes les 5 s, invité toutes les 30 s). Une réponse
   « rien de neuf » fait une vingtaine d'octets ; la vitrine n'est renvoyée que par parties, quand une partie a changé. */
'use strict';

const PARTY_FMT = 1; // format de la vitrine ; une appli trop ancienne pour la vitrine reçue demande une mise à jour
const PT = {
  host: null,   // party de l'hôte connecté : vue du serveur (st 'ok'), ou { st: 'ended', … }
  prof: null,   // profil de l'hôte : { name, privacy }
  sent: {},     // parties de la vitrine déjà publiées (JSON canonique), pour n'envoyer que ce qui change
  g: null,      // invité : { secret, id, host, name, wishes, open, fmt, start, ends, v, pv, parts, list, served, at, lens, ended }
  my: null,     // vraies données de l'appareil quand la lentille est posée
  L: null,      // lentille : { host, ratings, notes, lists, menu, preview }
  preview: false,
  screen: 'main', join: null, draft: null, pour: null, recap: null, fiche: null,
  timer: null, busy: false, lastPoll: 0, fails: 0, fullAt: 0, skew: 0, pubT: null, pubBusy: null, wake: null, seenPend: null
};
const realS = () => PT.my || S;
function setRealS(d) { if (PT.my) { PT.my = d; lensApply(); } else S = d; partySchedule(); }

/* ---------- petits outils ---------- */
const P_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
const pStr = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const pArr = v => Array.isArray(v) ? v : [];
const pObj = v => v && typeof v === 'object' && !Array.isArray(v) ? v : {};
const pNow = () => Date.now() + PT.skew;
const pHM = d => d.getHours() + ' h' + (d.getMinutes() ? ' ' + String(d.getMinutes()).padStart(2, '0') : '');
function pWhen(sec) {
  const d = new Date(sec * 1000), n = new Date(pNow()), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(n)) / 864e5), t = pHM(d);
  return diff === 0 ? 'à ' + t : diff === 1 ? 'demain à ' + t : diff === -1 ? 'hier à ' + t : 'le ' + d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + ' à ' + t;
}
function pAgo(sec) { const m = Math.floor((pNow() / 1000 - sec) / 60); return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : pWhen(sec); }
const pCode = c => c ? c.slice(0, 3) + '-' + c.slice(3) : '';
/* Pré-soirée : party lancée à l'avance, avant l'heure prévue de la soirée. */
const pPre = ev => !!ev && pNow() / 1000 < ev;
const pEvent = () => PT.preview ? (hostLive() ? PT.host.event : null) : PT.g && !PT.g.ended ? PT.g.event : null;
const pLocal = sec => { const d = new Date(sec * 1000 - new Date(sec * 1000).getTimezoneOffset() * 60e3); return d.toISOString().slice(0, 16); };
const partyLink = t => location.origin + location.pathname + '#/party/' + t;
const hostLive = () => !!(PT.host && PT.host.st === 'ok');
const guestLive = () => !!(PT.g && !PT.g.ended);
const partyLens = () => !!PT.my;
const lensId = id => id.startsWith('h:') ? id.slice(2) : id; // identifiant connu de l'hôte

/* ---------- serveur ---------- */
async function partyRpc(fn, args, asHost) {
  const o = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args || {}) };
  if (asHost) return (await accFetch('rest/v1/rpc/' + fn, o)).json();
  // Invité : clé publique seule (rôle anon), jamais la session d'un éventuel compte.
  const res = await fetch(`${SB.url}/rest/v1/rpc/${fn}`, { ...o, cache: 'no-store', headers: { ...o.headers, apikey: SB.key } });
  if (!res.ok) { let m = ''; try { m = (await res.json()).message || ''; } catch (e) { } throw new Error(m || 'erreur ' + res.status); }
  return res.json();
}
async function partyStore() {
  try { await idbSet('party', { g: PT.g, hostId: hostLive() ? PT.host.id : null, sent: hostLive() ? PT.sent : {} }); } catch (e) { }
}
const pNetMsg = e => !navigator.onLine || /fetch|network|load failed/i.test(e.message) ? 'Pas de connexion : réessayer une fois en ligne.' : 'Le serveur a refusé la demande (' + e.message + ').';

/* ---------- réglages de l'hôte : ce qui est montré aux invités ---------- */
const PV_DEF = { bar: true, hide: [], preps: true, recipes: true, glasses: true, lists: true, ratings: true, notes: 'public', menu: '', wishes: true };
const pvOf = p => ({ ...PV_DEF, ...pObj(p) });
async function partyProfile() {
  if (PT.prof || !ACC.s) return PT.prof;
  try {
    // select=* : une base sans communaute.sql n'a pas la colonne public_name.
    const pr = (await (await accFetch('rest/v1/profiles?select=*')).json())[0] || {};
    // Nom affiché du compte (réglé dans Données), sinon prénom de la dernière party. Proposé seulement : le changer ici ne touche pas au nom affiché.
    PT.prof = { name: (pr.public_name || pr.display_name || '').slice(0, 20), privacy: pvOf(pr.privacy) };
  } catch (e) { PT.prof = null; throw e; }
  return PT.prof;
}
async function partySavePrivacy(pv) {
  await accFetch(`rest/v1/profiles?id=eq.${encodeURIComponent(ACC.s.uid)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ privacy: pv, updated_at: new Date().toISOString() }) });
  if (PT.prof) PT.prof.privacy = pv;
}

/* Vitrine : ce que voient les invités, en parties indépendantes (chacune n'est renvoyée que si elle change).
   Les photos encore sur l'appareil (data:) ne partent pas : elles suivent une fois envoyées avec la synchronisation. */
function partyParts(d, pv) {
  const P = {}, hide = new Set(pArr(pv.hide));
  const recs = pv.recipes ? d.recipes.filter(r => r.src !== 'builtin') : [], shared = new Set([...BUILTIN.keys(), ...recs.map(r => r.id)]);
  if (pv.bar) P.bar = (d.owned || []).filter(id => !hide.has(id));
  if (pv.preps) { const v = SYNC.preps.get(d); if (Object.keys(v.items).length || v.removed.length) P.preps = v; }
  if (recs.length) P.recipes = Object.fromEntries(recs.map(r => {
    const o = clone(r); ['id', 'src', 'edited', 'created'].forEach(k => delete o[k]);
    if (!/^(https:|photos\/)/.test(o.photo || '')) { delete o.photo; delete o.photoPx; delete o.photoPy; delete o.photoCredit; }
    return [r.id, o];
  }));
  const used = new Set([...(P.bar || []), ...recs.flatMap(r => r.ings.flatMap(i => [i.id, ...(i.alts || []).map(altId)])), ...(d.preps || []).flatMap(p => [p.makes, ...p.ings.map(i => i.id)])]);
  const ings = Object.fromEntries(Object.entries(d.ings).filter(([id, i]) => i && i.custom && used.has(id)).map(([id, i]) => [id, { name: i.name, cat: i.cat, fam: i.fam, sub: i.sub, abv: i.abv }]));
  if (Object.keys(ings).length) P.ings = ings;
  const lists = (d.lists || []).filter(l => pv.lists === true || pArr(pv.lists).includes(l.id)).map(l => ({ id: l.id, name: l.name, items: l.items.filter(i => shared.has(i)) })).filter(l => l.items.length);
  if (lists.length) P.lists = lists;
  if (pv.ratings && Object.keys(d.ratings || {}).length) P.ratings = Object.fromEntries(Object.entries(d.ratings).filter(([id, v]) => shared.has(id) && +v > 0));
  if (pv.notes === 'public') { const n = Object.fromEntries(Object.entries(d.notes || {}).filter(([id, x]) => x && x.pub && shared.has(id) && String(x.text || '').trim()).map(([id, x]) => [id, String(x.text).trim().slice(0, 2000)])); if (Object.keys(n).length) P.notes = n; }
  if (pv.glasses && (d.glasses || []).length) P.glasses = d.glasses.map(g => ({ id: g.id, type: g.type, name: g.name, ml: g.ml, def: !!g.def }));
  if (pv.menu && lists.some(l => l.id === pv.menu)) P.meta = { menu: pv.menu };
  return P;
}

/* Publication : seulement les parties qui ont changé depuis le dernier envoi, quelques secondes après la dernière modification. */
function partySchedule() { if (!hostLive() || !PT.prof) return; clearTimeout(PT.pubT); PT.pubT = setTimeout(partyPublish, 2500); }
async function partyPublish() {
  if (!hostLive() || !PT.prof) return;
  if (PT.pubBusy) { partySchedule(); return; }
  const parts = partyParts(realS(), PT.prof.privacy), diff = {}, next = {};
  Object.keys(parts).forEach(k => { next[k] = canon(parts[k]); if (next[k] !== PT.sent[k]) diff[k] = parts[k]; });
  Object.keys(PT.sent).forEach(k => { if (!(k in parts)) diff[k] = null; });
  if (!Object.keys(diff).length) return;
  PT.pubBusy = (async () => {
    try {
      const j = await partyRpc('party_publish', { p_parts: diff, p_fmt: PARTY_FMT }, true);
      if (j.st === 'ok') { PT.sent = next; partyStore(); } else hostApply({ st: 'none' });
    } catch (e) { if (/trop grande|invalide/.test(e.message)) toast('Vitrine de la party trop lourde : partager moins de listes ou de créations.'); }
    finally { PT.pubBusy = null; }
  })();
  return PT.pubBusy;
}

/* ---------- lentille « chez l'hôte » (invité, ou aperçu de l'hôte) ---------- */
function pRow(i) {
  if (!i || !P_ID.test(i.id)) return null;
  const o = { id: i.id, qty: +i.qty || 0, unit: pStr(i.unit, 20) };
  if (+i.qty2 > 0) o.qty2 = +i.qty2;
  if (i.opt) o.opt = true; if (i.sub) o.sub = true;
  const tip = pStr(i.tip, 300); if (tip) o.tip = tip;
  const alts = pArr(i.alts).map(a => typeof a === 'string' ? (P_ID.test(a) ? a : null) : a && P_ID.test(a.id) ? { id: a.id, qty: +a.qty || 0, unit: pStr(a.unit, 20) } : null).filter(Boolean).slice(0, 10);
  o.alts = alts;
  return o;
}
const pUrl = u => /^https?:\/\//i.test(u || '') ? pStr(u, 500) : '';
function pFlavor(f) { f = pObj(f); return Object.fromEntries(TASTE.map(([k]) => [k, f[k] == null || !Number.isFinite(+f[k]) ? null : Math.max(0, Math.min(5, Math.round(+f[k])))])); }
/* Recette de l'hôte, revue champ par champ (types, longueurs) : une vitrine mal formée ne doit rien casser chez l'invité. */
function pRecipe(id, x, mapId, host) {
  x = pObj(x); const name = pStr(x.name, 80).trim(); if (!name || !P_ID.test(id)) return null;
  const r = {
    id: 'h:' + id, name, src: 'party', host: true, origin: x.origin === 'Classique' ? 'Classique' : 'Original', by: 'other',
    author: x.by === 'other' && pStr(x.author, 80) ? pStr(x.author, 80) : host, source: pStr(x.source, 80), url: pUrl(x.url),
    method: pStr(x.method, 40), glass: pStr(x.glass, 40), garn: pStr(x.garn, 40), garnish: pStr(x.garnish, 200), rim: pStr(x.rim, 80),
    color: okColor(x.color), photo: okPhoto(x.photo), flavor: pFlavor(x.flavor),
    tags: normTags(pArr(x.tags).map(t => pStr(t, 40)).filter(Boolean).slice(0, 20)), ings: pArr(x.ings).slice(0, 40).map(pRow).filter(Boolean),
    steps: pArr(x.steps).map(s => pStr(s, 600)).filter(Boolean).slice(0, 30), note: pStr(x.note, 3000), parent: ''
  };
  const sub = pStr(x.subtitle, 120); if (sub) r.subtitle = sub;
  if (r.photo) { ['photoPx', 'photoPy'].forEach(k => { if (Number.isFinite(+x[k]) && x[k] != null) r[k] = Math.max(-1, Math.min(1, +x[k])); }); const c = pObj(x.photoCredit); if (pStr(c.by, 80)) r.photoCredit = { by: pStr(c.by, 80), lic: pStr(c.lic, 40), url: pUrl(c.url) }; }
  if (+pObj(x.batch).ml >= 10) r.batch = { ml: Math.min(50000, Math.round(+x.batch.ml)) };
  if (['sans', 'peu', 'glacons', 'pilee'].includes(x.ice)) r.ice = x.ice;
  if (typeof x.easy === 'boolean') r.easy = x.easy;
  const p = pStr(x.parent, 80); if (P_ID.test(p) && p !== id) r.parent = mapId(p);
  r.hostVer = !!x.ver && !!r.parent;
  r.hostOf = r.hostVer ? `Version de ${host}` : r.origin === 'Classique' ? `Classique · recette de ${host}` : r.author !== host ? `Original · ${r.author} · chez ${host}` : `Création de ${host}`;
  return r;
}
function pPrep(id, x) {
  x = pObj(x); const name = pStr(x.name, 80).trim(); if (!name) return null;
  const o = { name, makes: P_ID.test(x.makes) ? x.makes : '', kind: pStr(x.kind, 40) || 'Autres', batch: { ml: Math.max(10, Math.min(50000, Math.round(+pObj(x.batch).ml) || 500)) },
    ings: pArr(x.ings).slice(0, 40).map(pRow).filter(Boolean), steps: pArr(x.steps).map(s => pStr(s, 600)).filter(Boolean).slice(0, 30),
    keep: pStr(x.keep, 300), note: pStr(x.note, 3000), source: pStr(x.source, 120), src: 'party', edited: true };
  if (/^#[0-9a-f]{6}$/i.test(x.color || '')) o.color = x.color;
  return o;
}
/* Construit la lentille depuis une vitrine. src : { host, parts, preview }. */
function lensBuild(my, src) {
  const P = pObj(src.parts), host = pStr(src.host, 20) || "l'hôte";
  const hp = pObj(P.recipes), hids = new Set(Object.keys(hp).filter(k => P_ID.test(k)));
  const mapId = id => hids.has(id) ? 'h:' + id : id;
  const hostRecs = [...hids].map(id => pRecipe(id, hp[id], mapId, host)).filter(Boolean);
  const base = new Set(INGREDIENTS.map(i => i[0]));
  const hIngs = Object.fromEntries(Object.entries(pObj(P.ings)).filter(([id, i]) => P_ID.test(id) && !base.has(id) && i && pStr(i.name, 60).trim()).map(([id, i]) => {
    const name = pStr(i.name, 60).trim(); return [id, { name, cat: pStr(i.cat, 60) || name, fam: pStr(i.fam, 40) || 'Mes ingrédients', sub: pStr(i.sub, 40), abv: Math.max(0, Math.min(100, +i.abv || 0)), custom: true }];
  }));
  const pd = { preps: clone(PREPS), prepsRemoved: [] }, pp = pObj(P.preps);
  SYNC.preps.set(pd, { items: Object.fromEntries(Object.entries(pObj(pp.items)).filter(([id]) => P_ID.test(id)).map(([id, x]) => [id, pPrep(id, x)]).filter(e => e[1])), removed: pArr(pp.removed).filter(x => typeof x === 'string') });
  const ov = {
    recipes: [...hostRecs, ...my.recipes], ings: { ...my.ings, ...hIngs },
    owned: pArr(P.bar).filter(id => typeof id === 'string' && P_ID.test(id)),
    preps: pd.preps, prepsRemoved: pd.prepsRemoved,
    glasses: pArr(P.glasses).filter(g => g && P_ID.test(g.id) && (GLASSES.includes(g.type) || g.type === VESSEL) && +g.ml >= 30 && +g.ml <= 5000).slice(0, 60).map(g => ({ id: g.id, type: g.type, name: pStr(g.name, 60) || g.type, ml: Math.round(+g.ml), def: !!g.def })),
    glassPick: {}, views: {}, fresh: {}, carnet: {} // ni les dates de l'anti-gaspi ni le carnet ne passent dans une party
  };
  const num = Object.fromEntries(Object.entries(pObj(P.ratings)).filter(([id, v]) => P_ID.test(id) && +v >= .5 && +v <= 5).map(([id, v]) => [mapId(id), Math.round(+v * 2) / 2]));
  const notes = Object.fromEntries(Object.entries(pObj(P.notes)).filter(([id, t]) => P_ID.test(id) && typeof t === 'string' && t.trim()).map(([id, t]) => [mapId(id), t.slice(0, 2000)]));
  const lists = pArr(P.lists).slice(0, 50).map(l => ({ id: pStr(pObj(l).id, 80), name: pStr(pObj(l).name, 40).trim(), items: pArr(pObj(l).items).filter(i => typeof i === 'string' && P_ID.test(i)).slice(0, 500).map(mapId) })).filter(l => l.name && l.items.length);
  const L = { host, ratings: num, notes, lists, menu: pStr(pObj(P.meta).menu, 80), preview: !!src.preview, shared: Object.keys(P) };
  return { S: lensProxy(my, ov), L };
}
function lensProxy(my, ov) {
  const own = k => Object.prototype.hasOwnProperty.call(ov, k);
  return new Proxy(my, {
    get: (t, k) => own(k) ? ov[k] : t[k],
    set: (t, k, v) => { if (own(k)) ov[k] = v; else t[k] = v; return true; },
    has: (t, k) => own(k) || k in t,
    deleteProperty: (t, k) => { if (own(k)) delete ov[k]; else delete t[k]; return true; },
    ownKeys: t => [...new Set([...Reflect.ownKeys(t), ...Reflect.ownKeys(ov)])],
    getOwnPropertyDescriptor: (t, k) => own(k) ? { value: ov[k], writable: true, enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(t, k)
  });
}
function lensSrc() { return PT.preview ? { host: PT.prof ? PT.prof.name : '', parts: partyParts(realS(), PT.prof ? PT.prof.privacy : PV_DEF), preview: true } : PT.g && !PT.g.ended ? { host: PT.g.host, parts: PT.g.parts } : null; }
/* Pose (ou repose, après une nouvelle vitrine) la lentille sur les vraies données. */
function lensApply() { const src = lensSrc(); if (!src) { lensOff(); return; } const my = realS(), x = lensBuild(my, src); PT.my = my; PT.L = x.L; S = x.S; }
function lensOff() { if (PT.my) S = PT.my; PT.my = null; PT.L = null; }
/* Appelé par les formulaires, l'écran Données et la liste de courses : retour aux données de l'appareil. */
function partyExitLens() {
  if (!PT.my) return;
  lensOff(); PT.preview = false;
  if (PT.g) { PT.g.lens = false; partyStore(); }
}
function partySetLens(on) {
  if (on) { if (PT.g) PT.g.lens = true; lensApply(); } else partyExitLens();
  if (PT.g) partyStore();
  partyRefresh(true);
}

/* ---------- interrogation du serveur ---------- */
const partyInterval = () => hostLive() ? 5000 : guestLive() ? 30000 : 0;
function partyPlan(ms) {
  clearTimeout(PT.timer); PT.timer = null;
  if (document.visibilityState !== 'visible') return;
  const base = partyInterval(); if (!base) return;
  PT.timer = setTimeout(partyPoll, ms != null ? ms : base * Math.min(8, 2 ** PT.fails));
  if (!(sheetState && sheetState.type === 'party')) partyWake(false);
}
async function partyPoll() {
  if (PT.busy) return;
  PT.busy = true;
  try {
    if (hostLive()) {
      // Toutes les 60 s, écran de la party ouvert : état complet (dernière activité des invités).
      const full = sheetState && sheetState.type === 'party' && Date.now() - PT.fullAt > 60e3;
      const j = await partyRpc('party_host_poll', { p_v: full ? null : PT.host.v }, true);
      if (full) PT.fullAt = Date.now();
      hostApply(j);
    } else if (guestLive()) {
      const g = PT.g, j = await partyRpc('party_poll', { p_secret: g.secret, p_v: g.v == null ? null : g.v, p_pv: g.pv || null });
      guestApply(j);
    }
    const back = PT.fails > 0;
    PT.fails = 0; PT.lastPoll = Date.now();
    if (back) { partyBanner(); partySheetRefresh(); } // connexion retrouvée
  } catch (e) {
    PT.fails++;
    if (/non connecté|session expirée/.test(e.message)) { PT.host = null; partyRefresh(); }
    else if (PT.fails === 1) { partyBanner(); if (hostLive()) partySheetRefresh(); }
  } finally { PT.busy = false; partyPlan(); }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') { clearTimeout(PT.timer); PT.timer = null; partyWake(false); return; }
  if (!partyInterval()) return;
  partyPlan(Date.now() - PT.lastPoll > partyInterval() ? 0 : null);
  if (sheetState && sheetState.type === 'party') partyWake(true);
});
window.addEventListener('online', () => { if (partyInterval()) partyPlan(0); });

function hostApply(j) {
  const was = PT.host;
  if (!j || j.st === 'none') { PT.host = null; PT.sent = {}; }
  else if (j.st === 'ended') { PT.host = { st: 'ended', id: j.id, start: j.start, end: j.end }; if (!PT.recap || PT.recap.id !== j.id) PT.recap = null; }
  else if (j.st === 'ok' && j.list) { PT.host = j; PT.skew = j.now * 1000 - Date.now(); }
  else return; // rien de neuf
  if (!hostLive() && PT.preview) partyExitLens();
  const pend = hostLive() ? PT.host.list.filter(w => !w.s) : [];
  if (PT.seenPend && hostLive()) {
    const fresh = pend.filter(w => !PT.seenPend.has(w.id));
    if (fresh.length) { const g = PT.host.guests.find(x => x.id === fresh[0].g); toast(fresh.length > 1 ? `${fresh.length} nouvelles envies` : `Nouvelle envie : ${fresh[0].n}${g ? ' (' + g.n + ')' : ''}`); }
  }
  PT.seenPend = new Set(pend.map(w => w.id));
  if (!was || !PT.host || was.st !== PT.host.st) partyStore();
  partyRefresh();
  // Party finie (bouton, heure de fin, ou autre appareil de l'hôte) : journal et fiche de la soirée, sans attendre de rouvrir l'écran.
  if (PT.host && PT.host.st === 'ended' && !PT.recap && ACC.s) partyLoadRecap();
}
async function partyLoadRecap() {
  if (PT.recapBusy) return PT.recapBusy;
  PT.recapBusy = (async () => {
    try { const R = await partyRpc('party_recap', {}, true); if (PT.host && PT.host.st === 'ended' && R.id === PT.host.id) { PT.recap = R; PT.loadErr = ''; } }
    catch (e) { PT.loadErr = pNetMsg(e); }
  })();
  await PT.recapBusy; PT.recapBusy = null;
  partyRefresh();
  if (PT.recap) partyFicheReady();
}
function guestApply(j) {
  const g = PT.g; if (!g) return;
  if (j.st !== 'ok') { guestGone(j); return; }
  let parts = false;
  g.at = Date.now();
  if ('list' in j) {
    Object.assign(g, { host: j.name, title: pStr(j.title, 40), open: j.open, wishes: j.wishes, fmt: j.fmt, start: j.start, ends: j.ends, event: j.event, list: pArr(j.list), served: pArr(j.served), v: j.v });
    PT.skew = j.now * 1000 - Date.now();
  }
  if (j.pv) {
    const np = { ...g.parts };
    Object.entries(pObj(j.parts)).forEach(([k, v]) => { if (/^[a-z]{1,12}$/.test(k)) np[k] = v; });
    Object.keys(np).forEach(k => { if (!(k in j.pv)) delete np[k]; });
    g.parts = np; g.pv = j.pv; parts = true;
  }
  if ('list' in j || parts) { partyStore(); if (parts && PT.my && !PT.preview) lensApply(); partyRefresh(parts); }
  else partyBanner();
}
function guestGone(j) {
  const g = PT.g; if (!g) return;
  const lens = !!PT.my && !PT.preview;
  if (j.st === 'ended') { g.ended = { served: pArr(j.served), at: Date.now() }; g.parts = {}; g.pv = null; toast(`La party chez ${g.host} est terminée.`); }
  else { PT.g = null; toast(j.st === 'removed' ? "Accès à la party retiré par l'hôte." : "Cette party n'existe plus."); }
  if (lens) lensOff();
  partyStore(); partyRefresh(true);
}

/* Après un changement : badge, bandeau, écran de la party ou fiche ouverte. Sans formulaire en cours, rien n'est perdu. */
function partyRefresh(full) {
  partyBadge();
  if (!sheetState) {
    // Saisie en cours (recherche, filtres) : seul le bandeau change, pour ne pas faire perdre le curseur.
    const a = document.activeElement, typing = a && a.matches('#view input, #view textarea');
    if (!typing && (full || UI.view === 'home')) { const y = window.scrollY; render(); window.scrollTo(0, y); } else partyBanner();
    return;
  }
  if (sheetState.type === 'party') { const a = document.activeElement; if (!(a && a.matches('#sheet input, #sheet select, #sheet textarea'))) openParty(true); return; }
  if (sheetState.type === 'detail') {
    const r = S.recipes.find(x => x.id === sheetState.id);
    if (!r) { if (full) closeSheet(); return; }
    if (full) { const a = document.activeElement; if (!(a && a.id === 'my-note')) openDetail(r.id, true); return; }
    const blk = document.getElementById('party-blk'), html = partyDetailBlock(r);
    if (blk) blk.outerHTML = html || '<div id="party-blk" hidden></div>';
  }
}
/* Fenêtre de la party redessinée, sauf saisie en cours (formulaire, prénom). */
function partySheetRefresh() { if (!sheetState || sheetState.type !== 'party') return; const a = document.activeElement; if (!(a && a.matches('#sheet input, #sheet select, #sheet textarea'))) openParty(true); }
function partyBadge() {
  const n = hostLive() ? PT.host.list.filter(w => !w.s).length : 0, on = hostLive() || guestLive() || PT.preview;
  document.querySelectorAll('.party-badge').forEach(b => { b.textContent = n; b.hidden = !n; });
  document.querySelectorAll('[data-act="party-open"]').forEach(b => { b.classList.toggle('live', on); b.setAttribute('aria-label', n ? `Zeste party : ${n} ${plural(n, 'envie')}` : 'Zeste party'); });
}
/* Bandeau en haut des écrans : où l'on est (chez l'hôte ou chez soi), et l'état de la connexion. */
function partyBannerHTML() {
  if (PT.preview) return `<div class="party-bar" id="party-bar"><p><span><b>Aperçu invité.</b> Ce que voient les invités.</span></p><button class="btn small" data-act="party-preview-off">Quitter l'aperçu</button></div>`;
  const g = PT.g;
  if (g && g.ended) return `<div class="party-bar off" id="party-bar"><p><span>Party chez <b>${esc(g.host)}</b> terminée.</span></p><button class="btn small" data-act="party-open">Voir les cocktails servis</button></div>`;
  if (g) {
    const stale = !navigator.onLine || (g.at && Date.now() - g.at > 95e3);
    const old = stale && g.at ? `<span class="hint warn">Hors ligne : bar de ${esc(g.host)} ${esc(pWhen(g.at / 1000).replace(/^à /, 'à '))}.</span>` : '';
    const upd = g.fmt > PARTY_FMT ? `<span class="hint warn">Mettre à jour Zeste pour tout voir.</span>` : '';
    const pre = pPre(g.event) ? `<span class="hint">Soirée ${esc(pWhen(g.event))}</span>` : '';
    if (PT.my) return `<div class="party-bar" id="party-bar"><p><span>Chez <b>${esc(g.host)}</b></span>${pre}${old}${upd}</p><div class="row-btns"><button class="btn small ghost" data-act="party-lens" data-v="0">Chez moi</button><button class="btn small primary" data-act="party-open">Envies</button></div></div>`;
    return `<div class="party-bar off" id="party-bar"><p><span>Party chez <b>${esc(g.host)}</b> en cours.</span>${old}</p><button class="btn small primary" data-act="party-lens" data-v="1">Voir chez ${esc(g.host)}</button></div>`;
  }
  if (PT.host && PT.host.st === 'ended' && UI.view === 'home') return `<div class="party-bar off" id="party-bar"><p><span>Party terminée : cocktails servis et soirée en chiffres.</span></p><button class="btn small primary" data-act="party-open">Ouvrir</button></div>`;
  if (hostLive() && UI.view === 'home') { const n = PT.host.list.filter(w => !w.s).length; return `<div class="party-bar off" id="party-bar"><p><span>Party en cours · code <b class="mono">${esc(pCode(PT.host.code))}</b>${n ? ` · <b>${n} ${plural(n, 'envie')}</b>` : ''}</span></p><button class="btn small primary" data-act="party-open">Ouvrir</button></div>`; }
  return '';
}
function partyBanner() {
  const el = document.getElementById('party-bar'), html = partyBannerHTML();
  if (el) { if (html) el.outerHTML = html; else el.remove(); }
  else if (html && !sheetState && !['data', 'shop', ...DATA_VIEWS].includes(UI.view)) $('#view').insertAdjacentHTML('afterbegin', html);
}

/* ---------- démarrage ---------- */
async function partyBoot() {
  try {
    const d = await idbGet('party');
    if (d && d.g && d.g.secret) { PT.g = d.g; PT.g.parts = pObj(PT.g.parts); PT.g.list = pArr(PT.g.list); }
    if (d && d.hostId) { PT.host = { st: 'ok', id: d.hostId, v: null, list: [], guests: [] }; PT.sent = pObj(d.sent); }
  } catch (e) { }
  if (PT.g && PT.g.lens && !PT.g.ended) lensApply();
}
/* Après le démarrage : la party de l'hôte (aussi celle lancée depuis un autre de ses appareils), puis l'interrogation régulière. */
async function partyAfterBoot() {
  partyBadge();
  if (ACC.s && !PT.g) {
    try { hostApply(await partyRpc('party_host_poll', {}, true)); if (hostLive()) { await partyProfile().catch(() => { }); partySchedule(); } } catch (e) { if (PT.host && !PT.host.list.length) PT.host = null; }
  } else if (PT.host && !ACC.s) PT.host = null;
  partyLinked();
  if (guestLive()) partyPoll(); else partyPlan();
}
/* Lien d'invitation : #/party/<jeton>, retiré aussitôt de l'adresse (comme les liens de recette). */
function partyLinked() {
  const m = /^#\/party\/([A-Za-z0-9_-]{22})$/.exec(location.hash); if (!m) return;
  const fresh = !(history.state && history.state.z), busy = sheetState && ['form', 'colled', 'pform'].includes(sheetState.type);
  // Lien ouvert dans l'appli déjà lancée : nouvelle entrée d'historique, qui devient la racine (l'accueil), comme au démarrage.
  if (fresh && !busy && UI.view !== 'home') { UI.view = 'home'; render(); }
  history.replaceState(fresh ? navState() : history.state, '', location.pathname + location.search);
  if (busy) { toast("Formulaire en cours : terminer avant d'ouvrir l'invitation."); return; }
  if (hostLive() && PT.host.token === m[1]) { openParty(); return; }
  partyPeek({ p_token: m[1] });
}
window.addEventListener('hashchange', partyLinked);

/* ---------- invité : rejoindre, envies, quitter ---------- */
const P_ERR = { unknown: 'Code inconnu, ou party terminée.', limit: "Trop d'essais : réessayer dans quelques minutes.", full: "Les arrivées sont fermées pour le moment : demander à l'hôte de les rouvrir.", name: "Ce prénom est déjà pris dans cette party : en choisir un autre (ou ajouter une initiale).", off: "Les envies sont désactivées par l'hôte.", ended: 'La party est terminée.', removed: "Accès à la party retiré par l'hôte.", left: 'Party quittée.' };
async function partyPeek(key) {
  if (hostLive()) { toast('Une party est en cours sur ce compte : la terminer avant d\'en rejoindre une autre.'); openParty(); return; }
  let j;
  try { j = await partyRpc('party_peek', key); } catch (e) { toast(pNetMsg(e)); return; }
  if (j.st !== 'ok') { PT.joinErr = P_ERR[j.st] || P_ERR.unknown; if (sheetState && sheetState.type === 'party') openParty(true); else toast(PT.joinErr); return; }
  if (PT.g && !PT.g.ended && PT.g.id === j.id) { toast(`Déjà dans la party chez ${PT.g.host}`); openParty(); return; }
  let last = ''; try { last = (await idbGet('partyName')) || ''; } catch (e) { }
  PT.join = { key, peek: j, name: last }; PT.joinErr = ''; PT.screen = 'join';
  openParty(sheetState && sheetState.type === 'party');
}
async function partyJoin() {
  const inp = $('#pj-name'), name = (inp ? inp.value : '').trim().replace(/\s+/g, ' ');
  if (!name) { partyErr('Saisir un prénom ou un surnom.'); return; }
  const J = PT.join; let j;
  try { j = await partyRpc('party_join', { p_token: J.key.p_token || null, p_code: J.key.p_code || null, p_name: name }); } catch (e) { partyErr(pNetMsg(e)); return; }
  if (j.st !== 'ok') { partyErr(P_ERR[j.st] || P_ERR.unknown); return; }
  if (PT.g && !PT.g.ended) partyRpc('party_leave', { p_secret: PT.g.secret }).catch(() => { });
  PT.g = { secret: j.secret, id: j.id, name: j.name, host: J.peek.name, title: pStr(J.peek.title, 40), wishes: J.peek.wishes, open: true, fmt: J.peek.fmt, ends: J.peek.ends, v: null, pv: null, parts: {}, list: [], served: [], at: 0, lens: true };
  try { await idbSet('partyName', j.name); } catch (e) { }
  PT.join = null; PT.screen = 'main';
  await partyStore();
  try { const r = await partyRpc('party_poll', { p_secret: PT.g.secret }); guestApply(r); PT.lastPoll = Date.now(); } catch (e) { }
  // L'accueil d'abord : rendu depuis l'écran Données, la lentille serait aussitôt retirée.
  if (PT.g && !PT.g.ended) { UI.view = 'home'; lensApply(); closeSheetRaw(); window.scrollTo(0, 0); replaceNav(); toast(`Bienvenue chez ${PT.g.host}`); }
  partyPlan();
}
async function partyWish(id, on) {
  const g = PT.g; if (!guestLive() || PT.preview) return;
  const hid = lensId(id), r = S.recipes.find(x => x.id === id || x.id === 'h:' + hid), w = g.list.find(x => x.r === hid);
  const name = r ? r.name : w ? w.n : ''; if (!name) return;
  let j;
  try { j = await partyRpc('party_wish', { p_secret: g.secret, p_recipe: hid, p_name: name, p_on: on }); } catch (e) { toast(pNetMsg(e)); return; }
  if (j.st === 'limit') { toast("5 envies en attente au plus : attendre qu'une soit servie."); return; }
  if (j.st !== 'ok') { if (P_ERR[j.st] && j.st !== 'off') guestGone(j.st === 'ended' ? { st: 'ended', served: g.served } : j); else toast(P_ERR[j.st] || P_ERR.unknown); if (j.st === 'off') { g.wishes = false; partyRefresh(); } return; }
  guestApply(j);
  toast(on ? `Envie envoyée à ${g.host}` : 'Envie retirée');
}
async function partyLeave() {
  const g = PT.g; if (!g) return;
  if (!g.ended) partyRpc('party_leave', { p_secret: g.secret }).catch(() => { });
  PT.g = null; lensOff(); PT.screen = 'main'; await partyStore(); partyPlan();
  closeSheetRaw(); toast('Party quittée');
}
/* Liste « Soirée du … chez … » des cocktails servis, parmi ceux qui existent sur l'appareil. */
/* Liste « Soirée du … chez … » des cocktails servis, parmi ceux qui existent sur l'appareil. Chez l'hôte, la fiche de la soirée y est gardée. */
function partyKeepList(served, host, day, fiche, title) {
  const d = realS(), ids = [...new Set(pArr(served).map(x => x.r))].filter(id => d.recipes.some(r => r.id === id));
  if (fiche && d.lists.some(l => l.fiche && l.fiche.id === fiche.id)) { toast('Déjà gardée dans Listes'); return; }
  if (!ids.length && !fiche) { toast('Aucun des cocktails servis ne se trouve dans le catalogue.'); return; }
  const date = new Date((day || Date.now() / 1000) * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  const name = title ? `${title} (${date})` : `Soirée du ${date}` + (host ? ` chez ${host}` : '');
  if (!fiche && d.lists.some(l => l.name === name && canon(l.items) === canon(ids))) { toast('Déjà gardée dans Listes'); return; }
  const l = { id: 'l-' + Date.now().toString(36), name, fixed: false, items: ids }; if (fiche) l.fiche = fiche;
  d.lists.push(l); save();
  toast(`Liste « ${name} » créée`);
  return true;
}

/* « Garder la recette » : copie d'une création (ou d'une version) de l'hôte dans le catalogue de l'appareil, comme recette d'un autre barman.
   Les ingrédients propres à l'hôte sont copiés s'ils n'existent pas sur l'appareil ; rien ne reste lié à la party. */
const partyKeptKey = r => pStr(PT.L && PT.L.host, 20) + '|' + lensId(r.id);
function partyKeepRecipe(id) {
  const r = S.recipes.find(x => x.id === id); if (!r || !r.host || !PT.my || PT.preview) return;
  const d = realS(), key = partyKeptKey(r), host = PT.L.host;
  if (d.recipes.some(x => x.keptOf === key)) { toast('Déjà dans mon catalogue'); return; }
  const c = clone(r);
  ['host', 'hostVer', 'hostOf', 'src'].forEach(k => delete c[k]);
  c.id = 'r-' + Date.now().toString(36); c.created = Date.now(); c.keptOf = key;
  if (r.hostVer) { c.name = `${r.name} · version de ${host}`.slice(0, 80); c.origin = 'Original'; c.by = 'other'; c.author = host; }
  if (c.origin === 'Original') { c.by = 'other'; c.author = c.author || host; } else { c.by = ''; c.author = ''; c.source = c.source || `Recette de ${host}`; }
  /* Variante d'une recette du catalogue : le lien est gardé ; d'une autre création de l'hôte : il ne mène nulle part sur l'appareil. */
  if (!c.parent || /^h:/.test(c.parent) || !d.recipes.some(x => x.id === c.parent)) c.parent = '';
  c.ings.flatMap(row => [row.id, ...pArr(row.alts).map(altId)]).forEach(i => { if (i && !d.ings[i] && S.ings[i]) d.ings[i] = clone(S.ings[i]); });
  d.recipes.push(c); save(); lensApply(); partyBanner();
  toast('Recette gardée dans mon catalogue');
  if (sheetState && sheetState.type === 'detail' && sheetState.id === id) openDetail(id, true);
}

/* ---------- hôte : lancer, régler, servir, terminer ---------- */
/* Fin de la party : comptée depuis la soirée prévue (ev), sinon depuis maintenant ; 7 jours au plus après le lancement. */
function pEnds(v, ev) {
  const base = ev ? ev * 1000 : Date.now(), max = Math.floor(Date.now() / 1000) + 7 * 86400 - 600;
  if (v === 'morning') { const d = new Date(base); d.setHours(6, 0, 0, 0); if (d - base < 4 * 3600e3) d.setDate(d.getDate() + 1); return Math.min(max, Math.floor(d / 1000)); }
  return Math.min(max, Math.floor(base / 1000) + (+v || 6) * 3600);
}
/* Soirée prévue saisie dans le formulaire : secondes, 0 si vide, null si invalide (message déjà affiché). */
function pEventInput() {
  const v = ($('#pf-event') || {}).value || ''; if (!v) return 0;
  const t = Math.floor(new Date(v).getTime() / 1000), now = pNow() / 1000;
  if (!Number.isFinite(t)) { partyErr('Date de la soirée invalide.'); return null; }
  if (t < now - 3600) { partyErr('La soirée prévue est déjà passée : laisser le champ vide pour une party tout de suite.'); return null; }
  if (t > now + 6 * 86400) { partyErr('Une party se lance 6 jours à l\'avance au plus.'); return null; }
  return t;
}
function partyReadForm() {
  const sh = $('#sheet'), on = id => { const x = sh.querySelector('#' + id); return !!(x && x.checked); };
  const lists = [...sh.querySelectorAll('[data-plist]')].filter(x => x.checked).map(x => x.dataset.plist);
  const all = realS().lists.length && lists.length === realS().lists.length;
  return {
    name: (($('#pf-name') || {}).value || '').trim().replace(/\s+/g, ' '),
    title: (($('#pf-title') || {}).value || '').trim().replace(/\s+/g, ' ').slice(0, 40),
    pv: { bar: on('pf-bar'), hide: [...sh.querySelectorAll('[data-phide]')].filter(x => x.checked).map(x => x.dataset.phide), preps: on('pf-preps'), recipes: on('pf-recipes'), glasses: on('pf-glasses'), ratings: on('pf-ratings'), notes: on('pf-notes') ? 'public' : 'none', lists: all ? true : lists, menu: ($('#pf-menu') || {}).value || '', wishes: on('pf-wishes') },
    ends: ($('#pf-ends') || {}).value || 'morning', event: pEventInput()
  };
}
/* Fermer la fenêtre de la party (retour dans l'historique, comme le bouton retour), puis changer d'écran. */
function partyLeaveSheet(then) {
  if (sheetState && history.state && history.state.z && history.state.sheet) { window.addEventListener('popstate', () => setTimeout(then, 0), { once: true }); history.back(); }
  else { if (sheetState) closeSheetRaw(); then(); }
}
/* « Se connecter » : écran Données, panneau Compte. */
function partyGoLogin() { ACC.then = Date.now(); partyLeaveSheet(() => { navView('data'); requestAnimationFrame(() => { const p = $('#acc-panel'); if (p) p.scrollIntoView({ block: 'start' }); }); }); }
/* « Voir chez … » : Données, À propos et Courses montrent toujours les données de l'appareil ; depuis ces écrans, retour à l'accueil. */
function partyShowHost() { partyLeaveSheet(() => { if (['data', 'shop', ...DATA_VIEWS].includes(UI.view)) navView('home'); partySetLens(true); }); }
function partyErr(m) { const e = $('#pf-err'); if (e) { e.textContent = m; e.hidden = !m; if (m) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else if (m) toast(m); }
async function partyLaunch(b) {
  const f = partyReadForm();
  if (!f.name) { partyErr('Saisir un prénom ou un surnom : il est montré aux invités.'); return; }
  if (f.name.length > 20) { partyErr('20 caractères au plus pour le prénom.'); return; }
  if (f.event === null) return;
  b.disabled = true;
  try {
    if (canon(f.pv) !== canon(PT.prof.privacy)) await partySavePrivacy(f.pv);
    const d = realS(), parts = partyParts(d, f.pv);
    /* État de départ, pour la fiche de la soirée : bouteilles (« n'a pas passé la nuit »), étoiles (« nouveau coup de cœur »), liste À essayer. */
    const snap = { owned: (d.owned || []).slice(0, 2000), ratings: d.ratings || {}, try: ((d.lists.find(l => l.id === 'try') || {}).items || []).slice(0, 500) };
    let j = await partyRpc('party_start', { p_name: f.name, p_ends: pEnds(f.ends, f.event), p_event: f.event || null, p_wishes: f.pv.wishes, p_fmt: PARTY_FMT, p_parts: parts, p_snap: canon(snap).length < 90000 ? snap : { owned: snap.owned.slice(0, 500) }, ...(f.title ? { p_title: f.title } : {}) }, true);
    if (j.st === 'running') { j = await partyRpc('party_host_poll', {}, true); toast('Une party était déjà lancée depuis un autre appareil'); }
    PT.prof.name = f.name;
    PT.sent = Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, canon(v)]));
    PT.screen = 'main'; PT.fullAt = Date.now();
    hostApply(j); partyStore(); partyPlan(); partySchedule();
    if (sheetState && sheetState.type === 'party') $('#sheet').scrollTop = 0;
  } catch (e) { b.disabled = false; partyErr(/nom invalide/.test(e.message) ? 'Prénom ou surnom invalide.' : /trop grande/.test(e.message) ? 'Trop de données à partager : retirer des listes ou des créations.' : pNetMsg(e)); }
}
/* « Ce qui est partagé », party en cours : réglages enregistrés et vitrine republiée. */
async function partySaveShare(b) {
  const f = partyReadForm();
  if (!f.name) { partyErr('Saisir un prénom ou un surnom.'); return; }
  if (f.event === null) return;
  b.disabled = true;
  try {
    await partySavePrivacy(f.pv);
    const set = {}, h = PT.host;
    if (f.name !== h.name) set.name = f.name;
    if (f.title !== (h.title || '')) set.title = f.title || null;
    if (f.pv.wishes !== h.wishes) set.wishes = f.pv.wishes;
    if ((f.event || null) !== (h.event || null) && !(f.event && h.event && Math.abs(f.event - h.event) < 60)) {
      set.event = f.event || null;
      /* Soirée déplacée après la fin prévue : la fin passe au lendemain matin. */
      if (f.event && h.ends < f.event + 3 * 3600) set.ends = Math.min(pEnds('morning', f.event), h.start + 7 * 86400);
    }
    if (Object.keys(set).length) { hostApply(await partyRpc('party_set', { p: set }, true)); PT.prof.name = f.name; }
    await partyPublish();
    PT.screen = 'main'; openParty(true); toast('Réglages enregistrés');
  } catch (e) { b.disabled = false; partyErr(/soirée invalide/.test(e.message) ? 'Date de la soirée impossible : elle doit précéder la fin de la party.' : pNetMsg(e)); }
}
async function partyHostCall(fn, args) {
  try { const j = await partyRpc(fn, args, true); hostApply(j); return j; }
  catch (e) { toast(pNetMsg(e)); return null; }
}
/* Fiche calculée mais pas encore gardée dans une liste : effacer le journal la perdrait. */
const partyFicheAtRisk = () => !!(PT.fiche && PT.recap && PT.fiche.id === PT.recap.id && !realS().lists.some(l => l.fiche && l.fiche.id === PT.fiche.id));
/* « Servi » depuis la fiche : pour qui (facultatif) et combien de verres. */
function openPourPick(id) {
  const r = realS().recipes.find(x => x.id === id); if (!r || !hostLive()) return;
  const h = PT.host, wanting = new Set(h.list.filter(w => !w.s && w.r === id && w.g).map(w => w.g));
  const cfg = servCfg(r);
  PT.pour = { id, name: r.name, sel: new Set(wanting), n: Math.max(wanting.size, cfg.vol ? 1 : servAmt(r)) };
  renderPourPick();
  $('#pick').hidden = false; lockScroll(); PICK.b = document.querySelector('[data-act="party-pour"]');
}
function renderPourPick() {
  const P = PT.pour, h = PT.host, here = h.guests.filter(g => !g.gone), want = new Set(h.list.filter(w => !w.s && w.r === P.id && w.g).map(w => w.g));
  P.n = Math.max(P.n, P.sel.size, 1);
  $('#pick .pick-in').innerHTML = `<p class="pick-t">Servi : ${esc(P.name)}</p>
    ${here.length ? `<p class="pick-e">Pour qui ? Facultatif.</p>` + here.map(g => `<button type="button" class="pick-o${P.sel.has(g.id) ? ' on' : ''}" role="option" aria-selected="${P.sel.has(g.id)}" data-act="party-pour-tog" data-id="${g.id}"><span>${esc(g.n)}${want.has(g.id) ? '<small class="pick-s">Envie en attente</small>' : ''}</span></button>`).join('') : '<p class="pick-e">Aucun invité pour le moment.</p>'}
    <div class="pick-f"><span class="stepper" role="group" aria-label="Nombre de verres"><button data-act="party-pour-n" data-v="-1" aria-label="Un verre de moins"${P.n <= Math.max(1, P.sel.size) ? ' disabled' : ''}>−</button><span class="stepper-v"><b>${P.n}</b> ${plural(P.n, 'verre')}</span><button data-act="party-pour-n" data-v="1" aria-label="Un verre de plus"${P.n >= 30 ? ' disabled' : ''}>+</button></span><button type="button" class="btn small primary" data-act="party-pour-ok">Valider</button></div>`;
}

/* ---------- écran de la party (feuille) ---------- */
const P_PART_LBL = { bar: 'le bar', preps: 'les préparations maison', recipes: 'les créations et les versions', lists: 'des listes', ratings: 'les étoiles', notes: 'les avis publics', glasses: 'la verrerie', meta: 'la carte de la soirée' };
const pShared = keys => { const l = pArr(keys).filter(k => P_PART_LBL[k]).map(k => P_PART_LBL[k]); return l.length ? l.join(', ').replace(/, ([^,]*)$/, ' et $1') : ''; };
function openParty(keep) {
  const sh = $('#sheet'), y = keep ? sh.scrollTop : 0;
  if (!keep) { keepSheetScroll(); if (!PT.join) PT.screen = PT.screen === 'join' ? 'main' : PT.screen; }
  sheetState = { type: 'party' };
  sh.innerHTML = `<div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="back">‹ Retour</button><span class="grow"></span></div></div>
    <div class="sheet-body"><div class="inner party-page">${partyScreenHTML()}</div></div>`;
  showSheet(); sh.scrollTop = y;
  if (!keep) { pushNav(); partyFirstLoad(); }
  partyWake(hostLive() && PT.screen === 'main');
  const f = sh.querySelector('[autofocus]'); if (f && !keep) f.focus({ preventScroll: true });
}
/* À l'ouverture : profil de l'hôte, état complet de sa party, ou récapitulatif d'une party terminée. */
async function partyFirstLoad() {
  if (!ACC.s || PT.g) return;
  const before = canon([PT.prof, PT.host && PT.host.v, PT.recap && PT.recap.id]);
  try {
    await partyProfile();
    if (!PT.host || hostLive()) { hostApply(await partyRpc('party_host_poll', {}, true)); PT.fullAt = Date.now(); }
    if (PT.host && PT.host.st === 'ended' && !PT.recap) await partyLoadRecap();
  } catch (e) { PT.loadErr = pNetMsg(e); }
  if (sheetState && sheetState.type === 'party' && canon([PT.prof, PT.host && PT.host.v, PT.recap && PT.recap.id]) !== before) openParty(true);
  if (PT.host && PT.host.st === 'ended' && PT.recap) partyFicheReady();
}
function partyScreenHTML() {
  if (PT.screen === 'join' && PT.join) return joinHTML();
  if (PT.screen === 'form' && hostLive() && PT.prof) return formHTML(true);
  if (PT.screen === 'launch' && ACC.s && PT.prof && !PT.host) return formHTML(false);
  if (PT.g) return PT.g.ended ? guestEndedHTML() : guestHTML();
  if (hostLive()) return hostHTML();
  if (PT.host && PT.host.st === 'ended') return hostEndedHTML();
  return noneHTML();
}
/* Nom affiché de la party : celui choisi par l'hôte, sinon « Chez <prénom> ». */
const pTitle = o => (o && o.title) || 'Chez ' + ((o && o.name) || '');
/* Titre d'écran : un nom de party long passe en plus petit, pour ne pas occuper tout l'écran. */
const pH1 = t => `<h1 class="view${t.length > 20 ? ' long' : ''}">${esc(t)}</h1>`;
const pIntro = '<p class="lead">Une soirée entre amis : les invités voient le bar de l\'hôte et ce qu\'il permet de faire, puis envoient leurs envies. L\'hôte les sert, et coche « Servi ».</p>';
function noneHTML() {
  const err = PT.joinErr ? `<p class="err">${esc(PT.joinErr)}</p>` : '';
  const host = !ACC.s ? `<p>Un compte est nécessaire pour lancer une party (les invités n'en ont pas besoin).</p><div class="row-btns"><button class="btn small" data-act="party-login">Se connecter</button></div>`
    : !PT.prof ? `<p class="hint">${esc(PT.loadErr || 'Chargement…')}</p>`
    : `<p class="hint">Code et QR code à montrer aux invités. Rien n'est partagé sans réglage : le choix se fait juste avant.</p><div class="row-btns"><button class="btn primary" data-act="party-launch-open">Lancer une party</button></div>`;
  return `<p class="eyebrow">Zeste party</p><h1 class="view">Party</h1>${pIntro}
    <div class="party-grid"><section class="panel"><h2>Rejoindre une party</h2>
      <label class="field" for="pj-code"><span>Code de la party</span><input type="text" id="pj-code" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="K7P-M3Q"></label>${err}
      <div class="row-btns"><button class="btn small primary" data-act="party-code">Rejoindre</button></div>
      <p class="hint">Ou scanner le QR code de l'hôte avec l'appareil photo du téléphone.</p></section>
    <section class="panel"><h2>Recevoir chez soi</h2>${host}</section></div>`;
}
function joinHTML() {
  const J = PT.join, p = J.peek, sh = pShared(p.parts);
  return `<p class="eyebrow">Zeste party${p.title ? ` · chez ${esc(p.name)}` : ''}</p>${pH1(pTitle(p))}
    <p>${sh ? `Partagé par l'hôte : ${esc(sh)}.` : "L'hôte ne partage rien pour l'instant."} Fin prévue ${esc(pWhen(p.ends))}.</p>
    <section class="panel pj-panel"><label class="field" for="pj-name"><span>Prénom ou surnom</span><input type="text" id="pj-name" maxlength="20" autocomplete="given-name" value="${esc(J.name)}" autofocus></label>
      <p class="hint">Visible par l'hôte et les autres invités. Le prénom peut apparaître sur la fiche de la soirée partagée par l'hôte.</p>
      <p class="err" id="pf-err" hidden></p>
      <div class="row-btns"><button class="btn primary" data-act="party-join">Rejoindre</button><button class="btn" data-act="party-join-cancel">Annuler</button></div>
      ${PT.g && !PT.g.ended ? `<p class="hint warn">La party chez ${esc(PT.g.host)} sera quittée.</p>` : ''}
      <p class="hint">Pas besoin de compte. Seuls le prénom et les envies sont envoyés à l'hôte ; les données de l'appareil restent sur l'appareil.</p>
      ${J.key.p_token && !isStandalone() ? `<p class="hint pj-app">Zeste déjà installé sur l'écran d'accueil ? Ouvrir l'appli et saisir le code affiché sous le QR de l'hôte (Party › Rejoindre une party) : le QR code ouvre le navigateur, pas l'appli.</p>` : ''}</section>`;
}
/* Texte sous « Nom de la party » : suit le prénom saisi au-dessus (jamais un exemple sans rapport). */
function pfTitleHint(name) {
  const n = String(name || '').trim().replace(/\s+/g, ' ');
  return `Sans nom, la party s'appelle ${n ? `« Chez ${esc(n)} »` : '« Chez » suivi du prénom ou surnom'}.`;
}
function partyFormInput(t) {
  if (t.id !== 'pf-name' || !$('#pf-title-h')) return false;
  $('#pf-title-h').innerHTML = pfTitleHint(t.value); return true;
}
function formHTML(edit) {
  const d = realS(), pv = PT.prof.privacy, ck = (id, on, lbl, hint) => `<label class="chk"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span>${lbl}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  const lists = d.lists.filter(l => l.items.length), menuOpts = [['', 'Aucune'], ...lists.map(l => [l.id, l.name])];
  const owned = (d.owned || []).map(id => [id, ingName(id)]).sort((a, b) => a[1].localeCompare(b[1], 'fr')), hide = new Set(pArr(pv.hide));
  const nOwn = d.recipes.filter(r => r.src !== 'builtin').length, nPub = Object.values(d.notes || {}).filter(n => n && n.pub && String(n.text || '').trim()).length;
  return `<p class="eyebrow">Zeste party</p><h1 class="view">${edit ? 'Ce qui est partagé' : 'Lancer une party'}</h1>
    <section class="panel"><label class="field" for="pf-name"><span>Prénom ou surnom</span><input type="text" id="pf-name" maxlength="20" autocomplete="given-name" value="${esc(edit ? PT.host.name : PT.prof.name)}"></label>
      <p class="hint">Montré aux invités sur leurs envies et sur les créations partagées.</p>
      <label class="field" for="pf-title"><span>Nom de la party <small>facultatif</small></span><input type="text" id="pf-title" maxlength="40" autocomplete="off" value="${esc(edit ? PT.host.title || '' : '')}" placeholder="Soirée d'Halloween, Anniversaire de Léa…"></label>
      <p class="hint" id="pf-title-h">${pfTitleHint(edit ? PT.host.name : PT.prof.name)}</p></section>
    <section class="panel"><h2>Montré aux invités</h2>
      ${ck('pf-bar', pv.bar, 'Le bar', `${(d.owned || []).length} ingrédients : les invités voient ce qui est réalisable.`)}
      ${owned.length ? `<details class="pf-hide"><summary>Bouteilles à ne pas proposer${hide.size ? ` (${hide.size})` : ''}</summary><p class="hint">Gardées dans le bar, mais comptées comme absentes chez les invités (bouteille rare, presque vide…).</p><div class="chk-grid">${owned.map(([id, n]) => `<label class="chk"><input type="checkbox" data-phide="${esc(id)}"${hide.has(id) ? ' checked' : ''}><span>${esc(n)}</span></label>`).join('')}</div></details>` : ''}
      ${ck('pf-preps', pv.preps, 'Les préparations maison')}
      ${ck('pf-recipes', pv.recipes, 'Les créations et les versions', nOwn ? `${nOwn} ${plural(nOwn, 'recette')}, avec leur photo.` : 'Aucune pour le moment.')}
      ${ck('pf-glasses', pv.glasses, 'Ma verrerie', 'Les recettes s\'ajustent aux verres de l\'hôte.')}
      ${ck('pf-ratings', pv.ratings, 'Les étoiles')}
      ${ck('pf-notes', pv.notes === 'public', 'Les avis publics', `${nPub} ${plural(nPub, 'avis')}. Les avis privés ne quittent jamais le compte.`)}
      ${lists.length ? `<h3 class="lbl">Listes</h3><div class="chk-grid">${lists.map(l => `<label class="chk"><input type="checkbox" data-plist="${esc(l.id)}"${pv.lists === true || pArr(pv.lists).includes(l.id) ? ' checked' : ''}><span>${esc(l.name)}<small>${l.items.length} ${plural(l.items.length, 'recette')}</small></span></label>`).join('')}</div>
      <label class="field" for="pf-menu"><span>Carte de la soirée</span><select id="pf-menu">${opts(menuOpts, pv.menu || '')}</select></label><p class="hint">Une liste mise en avant en haut de l'écran des invités.</p>` : ''}
      <p class="hint">Jamais partagés : l'e-mail, les avis privés, la liste de courses, les notes des recettes non partagées.</p></section>
    <section class="panel"><h2>Déroulement</h2>
      ${ck('pf-wishes', pv.wishes, 'Les invités peuvent envoyer des envies')}
      <label class="field" for="pf-event"><span>Soirée prévue <small>facultatif</small></span><input type="datetime-local" id="pf-event" value="${edit && PT.host.event ? pLocal(PT.host.event) : ''}" min="${pLocal(pNow() / 1000 - 3600)}" max="${pLocal(pNow() / 1000 + 6 * 86400)}"></label>
      <p class="hint">Pour lancer la party quelques jours avant. D'ici là, les invités voient aussi les cocktails à un ingrédient près chez l'hôte, et leurs envies aident à faire les courses.</p>
      ${edit ? '' : `<label class="field" for="pf-ends"><span>Fin de la party</span><select id="pf-ends">${opts([['morning', 'Le matin, à 6 h'], ['3', '3 h après le début'], ['6', '6 h après le début'], ['12', '12 h après le début'], ['24', '24 h après le début'], ['72', '3 jours après le début']], 'morning')}</select></label>
      <p class="hint">Début : la soirée prévue, sinon le lancement. À la fin, les invités n'ont plus accès à rien. Tout est effacé du serveur 48 h après.</p>`}</section>
    ${edit ? '' : partyIceHTML()}
    <p class="err" id="pf-err" hidden></p>
    <div class="row-btns"><button class="btn primary" data-act="${edit ? 'party-share-save' : 'party-launch'}">${edit ? 'Enregistrer' : 'Lancer la party'}</button><button class="btn" data-act="party-form-cancel">Annuler</button></div>`;
}
function hostHTML() {
  const h = PT.host;
  if (!h.code && !h.list.length && h.v == null) return `<p class="eyebrow">Zeste party</p><h1 class="view">Party</h1><p class="hint">${esc(PT.loadErr || 'Chargement…')}</p>`;
  const pend = h.list.filter(w => !w.s), served = h.list.filter(w => w.s).sort((a, b) => b.s - a.s);
  const gName = id => { const g = h.guests.find(x => x.id === id); return g ? g.n : 'Invité retiré'; };
  const has = id => realS().recipes.some(r => r.id === id);
  const groups = []; pend.forEach(w => { let g = groups.find(x => x.r === w.r); if (!g) groups.push(g = { r: w.r, n: w.n, items: [] }); g.items.push(w); });
  const rname = (r, n) => has(r) ? `<button class="pw-name" data-act="open" data-id="${esc(r)}">${esc(n)}</button>` : `<span class="pw-name">${esc(n)}</span>`;
  /* Envie d'une recette qu'il manque de quoi faire (pré-soirée surtout) : ce qui manque, et « Ajouter aux courses ». */
  const own = ownedSet(), lack = id => { const r = realS().recipes.find(x => x.id === id); if (!r) return ''; const a = analyze(r, own); if (!a.miss.length) return '';
    return `<span class="pw-miss">Manque : ${esc(a.miss.map(ingName).join(', '))}</span>${shopIn(id) ? '<span class="pw-shop hint">Dans les courses</span>' : `<button class="btn small ghost" data-act="party-shop" data-id="${esc(id)}">Ajouter aux courses</button>`}`; };
  const pre = pPre(h.event);
  const wishes = !groups.length ? `<p class="hint">${h.wishes ? 'Aucune envie en attente. Elles arrivent ici, avec le prénom de chaque invité.' : 'Envies désactivées : les invités voient le bar, sans pouvoir envoyer d\'envie.'}</p>`
    : groups.map(g => { const k = g.items.reduce((a, w) => a + w.k, 0), who = g.items.filter(w => w.g);
      return `<div class="pw">${rname(g.r, g.n)}<span class="count">× ${k}</span><span class="pw-who${who.length > 1 ? ' many' : ''}">${who.length > 1 ? who.map(w => `<button class="chip" data-act="party-serve" data-ids="${w.id}" title="Servi pour ${esc(gName(w.g))}">${esc(gName(w.g))}</button>`).join('') : esc(who.map(w => gName(w.g)).join(', '))}</span><button class="btn small primary" data-act="party-serve" data-ids="${g.items.map(w => w.id).join(',')}">${who.length > 1 ? 'Tout servir' : 'Servi'}</button>${lack(g.r)}</div>`; }).join('') + (groups.some(g => g.items.filter(w => w.g).length > 1) ? `<p class="hint">${tapVerb()} un prénom pour servir une seule personne.</p>` : '');
  const servedHTML = served.length ? `<details class="pw-served"><summary>Servis récemment (${served.length})</summary>${served.map(w => `<div class="pw done">${rname(w.r, w.n)}<span class="pw-who">${esc([w.g ? gName(w.g) : w.k > 1 ? `${w.k} verres` : '', pWhen(w.s)].filter(Boolean).join(' · '))}</span><button class="btn small ghost" data-act="party-unserve" data-ids="${w.id}">Annuler</button></div>`).join('')}</details>` : '';
  const here = h.guests.filter(g => !g.gone);
  const guests = h.guests.length ? h.guests.map(g => `<div class="pg${g.gone ? ' gone' : ''}"><span class="pg-n">${esc(g.n)}</span><span class="hint">${g.gone ? (g.gone === 'removed' ? 'Accès retiré' : 'A quitté la party') : `Depuis ${esc(pHM(new Date(g.at * 1000)))} · actif ${esc(pAgo(g.seen))}`}</span>${g.gone ? '' : `<button class="btn small ghost danger" data-act="party-rm" data-id="${g.id}">${UI.confirm === 'party-rm:' + g.id ? 'Confirmer' : 'Retirer'}</button>`}</div>`).join('')
    : '<p class="hint">Personne pour le moment. Les invités apparaissent ici dès leur arrivée.</p>';
  const url = h.token ? partyLink(h.token) : '';
  const maxEnd = h.start + 7 * 86400;
  return `<p class="eyebrow">Zeste party · ${pre ? `soirée ${esc(pWhen(h.event))}` : `fin ${esc(pWhen(h.ends))}`}</p>${pH1(pTitle(h))}
    ${pre ? `<p class="party-pre">Pré-soirée : les invités préparent leurs envies, y compris les cocktails à un ingrédient près.</p>` : ''}
    <div class="party-grid">
      <section class="panel party-hero">
        ${h.open ? `<button class="party-qr" data-act="party-qr" aria-label="Agrandir le QR code">${qrSVG(url, "QR code d'invitation")}</button>
        <p class="party-code mono" aria-label="Code ${esc(h.code.split('').join(' '))}">${esc(pCode(h.code))}</p>
        <p class="hint">À scanner avec l'appareil photo, ou à saisir dans Zeste (bouton Party, « Rejoindre une party »). Pas besoin de compte.</p>
        <div class="row-btns">${navigator.share ? '<button class="btn small" data-act="party-share">Partager le lien</button>' : ''}<button class="btn small" data-act="party-copy">Copier le lien</button><button class="btn small" data-act="party-qr">Plein écran</button></div>`
        : `<p class="party-closed"><b>Arrivées fermées.</b> Le code et le lien ne marchent plus ; les invités déjà là restent.</p><div class="row-btns"><button class="btn small primary" data-act="party-set" data-k="open" data-v="1">Rouvrir les arrivées</button></div>`}
      </section>
      <section class="panel"><div class="shead"><h2>Envies</h2>${pend.length ? `<span class="count">${pend.length}</span>` : ''}</div>${PT.fails ? `<p class="hint warn">Connexion perdue${PT.lastPoll ? ` : liste à jour à ${esc(pHM(new Date(PT.lastPoll)))}` : ''}. Nouvel essai tout seul.</p>` : ''}${wishes}${servedHTML}</section>
      <section class="panel"><div class="shead"><h2>Invités</h2><span class="count">${here.length}</span></div>${guests}</section>
      ${pre ? partyIceHTML(here.length + 1) : ''}
      <section class="panel"><h2>Réglages</h2>
        <div class="pset"><span>Arrivées</span><div class="seg mini">${[['1', 'Ouvertes'], ['0', 'Fermées']].map(([v, l]) => `<button data-act="party-set" data-k="open" data-v="${v}" class="${(h.open ? '1' : '0') === v ? 'on' : ''}" aria-pressed="${(h.open ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
        <div class="pset"><span>Envies</span><div class="seg mini">${[['1', 'Activées'], ['0', 'Désactivées']].map(([v, l]) => `<button data-act="party-set" data-k="wishes" data-v="${v}" class="${(h.wishes ? '1' : '0') === v ? 'on' : ''}" aria-pressed="${(h.wishes ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
        <div class="pset"><span>Fin ${esc(pWhen(h.ends))}</span><div class="row-btns">${[1, 3].map(n => `<button class="btn small" data-act="party-extend" data-v="${n}"${h.ends + n * 3600 > maxEnd ? ' disabled' : ''}>+ ${n} h</button>`).join('')}</div></div>
        <div class="row-btns"><button class="btn small" data-act="party-form">Ce qui est partagé</button><button class="btn small" data-act="party-preview">Aperçu invité</button><button class="btn small" data-act="party-new-code">${UI.confirm === 'party-new-code' ? 'Confirmer : nouveau code' : 'Nouveau code'}</button></div>
        ${UI.confirm === 'party-new-code' ? '<p class="hint">L\'ancien code et l\'ancien lien ne marcheront plus. Les invités déjà là restent.</p>' : ''}
      </section>
    </div>
    <div class="row-btns party-end"><button class="btn danger" data-act="party-end">${UI.confirm === 'party-end' ? 'Confirmer : terminer la party' : 'Terminer la party'}</button></div>
    ${UI.confirm === 'party-end' ? '<p class="hint">Les invités perdent l\'accès au bar. La liste des cocktails servis reste disponible ici.</p>' : ''}`;
}
function servedListHTML(served, names) {
  const s = pArr(served).slice().sort((a, b) => b.k - a.k);
  return s.length ? `<ul class="p-served">${s.map(x => `<li><span>${esc(x.n)}</span><span class="count">× ${x.k}</span></li>`).join('')}</ul>` : `<p class="hint">Aucun cocktail marqué « Servi »${names ? '' : ' pendant la party'}.</p>`;
}
function hostEndedHTML() {
  const R = PT.recap, h = PT.host;
  if (!R) return `<p class="eyebrow">Zeste party</p><h1 class="view">Party terminée</h1><p class="hint">${esc(PT.loadErr || 'Chargement…')}</p>`;
  const agg = []; pArr(R.list).filter(w => w.s).forEach(w => { const x = agg.find(a => a.r === w.r); if (x) x.k += w.k; else agg.push({ r: w.r, n: w.n, k: w.k }); });
  const nG = pArr(R.guests).length, f = PT.fiche && PT.fiche.id === R.id ? PT.fiche : null, kept = realS().lists.find(l => l.fiche && l.fiche.id === R.id);
  const n = f ? f.anon.length : 0;
  return `<p class="eyebrow">Zeste party · ${R.title ? esc(pStr(R.title, 40)) + ' · ' : ''}${esc(pWhen(R.start))}</p><h1 class="view">Party terminée</h1>
    <p>${nG} ${plural(nG, 'invité')}, fin ${esc(pWhen(R.end || h.end))}.</p>
    ${f ? `<section class="panel party-fiche"><h2>La soirée en chiffres</h2>
      <p>${f.glasses} ${plural(f.glasses, 'cocktail')} et ${n ? `${n} ${n > 1 ? 'faits marquants' : 'fait marquant'}` : 'les grandes lignes'}, en image à partager : avec ou sans les prénoms des invités.</p>
      <div class="row-btns"><button class="btn primary" data-act="party-fiche">Voir et partager</button></div>
      <p class="hint">La fiche reste sur cet appareil : Zeste ne l'envoie à personne.</p></section>` : ''}
    <section class="panel"><h2>Cocktails servis</h2>${servedListHTML(agg)}${agg.length ? `<div class="row-btns">${kept ? `<button class="btn small" data-act="view" data-v="lists">Liste gardée : ${esc(kept.name)}</button>` : `<button class="btn small" data-act="party-keep-list" data-who="host">${f ? 'Garder la liste et la fiche' : 'Créer une liste avec ces cocktails'}</button>`}</div>` : ''}</section>
    <p class="hint">Le journal de la party est effacé du serveur 48 h après la fin${f && !kept ? ', et la fiche avec lui si elle n\'est pas gardée' : ''}.</p>
    <div class="row-btns"><button class="btn" data-act="party-forget">${UI.confirm === 'party-forget' ? 'Confirmer : effacer' : 'Effacer maintenant'}</button><button class="btn primary" data-act="party-launch-open">${UI.confirm === 'party-launch-open' ? 'Confirmer : nouvelle party' : 'Lancer une nouvelle party'}</button></div>
    ${['party-forget', 'party-launch-open'].includes(UI.confirm) ? '<p class="hint warn">La fiche de la soirée sera perdue : « Garder la liste et la fiche » la conserve dans Listes.</p>' : ''}`;
}
function guestHTML() {
  const g = PT.g, mine = g.list.filter(w => w.m && !w.s), others = g.list.filter(w => !w.m && !w.s), served = g.list.filter(w => w.s);
  const open = (r, n) => { const id = S.recipes.some(x => x.id === 'h:' + r) ? 'h:' + r : r; return PT.my && S.recipes.some(x => x.id === id) ? `<button class="pw-name" data-act="open" data-id="${esc(id)}">${esc(n)}</button>` : `<span class="pw-name">${esc(n)}</span>`; };
  const groups = []; others.forEach(w => { let x = groups.find(y => y.r === w.r); if (!x) groups.push(x = { r: w.r, n: w.n, who: [] }); x.who.push(w.g || 'Un invité'); });
  const pre = pPre(g.event);
  return `<p class="eyebrow">Zeste party · ${g.title ? `chez ${esc(g.host)} · ` : ''}${pre ? `soirée ${esc(pWhen(g.event))}` : `fin ${esc(pWhen(g.ends))}`}</p>${pH1(pTitle({ title: g.title, name: g.host }))}
    <p class="hint">Prénom affiché : <b>${esc(g.name)}</b>.</p>
    ${pre ? `<p class="party-pre">Avant la soirée : les envies aident ${esc(g.host)} à faire ses courses. Les cocktails à un ingrédient près peuvent aussi être demandés.</p>` : ''}
    <div class="seg" role="group" aria-label="Bar affiché"><button data-act="party-lens" data-v="1" class="${PT.my ? 'on' : ''}" aria-pressed="${!!PT.my}">Chez ${esc(g.host)}</button><button data-act="party-lens" data-v="0" class="${PT.my ? '' : 'on'}" aria-pressed="${!PT.my}">Chez moi</button></div>
    <p class="hint">${PT.my ? `Les recettes « réalisables » le sont avec le bar de ${esc(g.host)}.` : 'Les recettes « réalisables » le sont avec mon bar.'}</p>
    <div class="party-grid">
      <section class="panel"><div class="shead"><h2>Mes envies</h2>${mine.length ? `<span class="count">${mine.length}</span>` : ''}</div>
        ${!g.wishes ? `<p class="hint">Envies désactivées par l'hôte.</p>` : mine.length ? mine.map(w => `<div class="pw">${open(w.r, w.n)}<span class="pw-who">${esc(pAgo(w.t))}</span><button class="btn small ghost" data-act="party-wish" data-id="${esc(w.r)}" data-v="0">Retirer</button></div>`).join('')
        : `<p class="hint">Aucune envie pour l'instant. Sur la fiche d'un cocktail réalisable chez ${esc(g.host)}, le bouton « Envie » la lui envoie.</p>`}
        ${PT.my ? '' : `<div class="row-btns"><button class="btn small" data-act="party-lens" data-v="1">Voir ce qui est réalisable chez ${esc(g.host)}</button></div>`}</section>
      <section class="panel"><h2>Les envies de tous</h2>${groups.length ? groups.map(x => `<div class="pw">${open(x.r, x.n)}<span class="pw-who">${esc(x.who.join(', '))}</span></div>`).join('') : '<p class="hint">Aucune autre envie en attente.</p>'}
        ${served.length ? `<h3 class="lbl">Servis récemment</h3>${served.map(w => `<div class="pw done">${open(w.r, w.n)}<span class="pw-who">${esc([w.m ? 'Pour moi' : w.g, pAgo(w.t)].filter(Boolean).join(' · '))}</span></div>`).join('')}` : ''}</section>
    </div>
    <div class="row-btns party-end"><button class="btn danger" data-act="party-leave">${UI.confirm === 'party-leave' ? 'Confirmer : quitter la party' : 'Quitter la party'}</button></div>`;
}
function guestEndedHTML() {
  const g = PT.g, served = g.ended.served;
  return `<p class="eyebrow">Zeste party</p><h1 class="view">La party est terminée.</h1><p>${g.title ? `${esc(g.title)}, chez ${esc(g.host)}` : `Party chez ${esc(g.host)}`}.</p>
    <section class="panel"><h2>Cocktails servis</h2>${servedListHTML(served)}${served.length ? `<div class="row-btns"><button class="btn small" data-act="party-keep-list" data-who="guest">Créer une liste avec ces cocktails</button></div><p class="hint">Seuls les cocktails du catalogue entrent dans la liste.</p>` : ''}</section>
    <div class="row-btns"><button class="btn primary" data-act="party-leave">Fermer</button></div>`;
}
/* QR code en grand (dans la fenêtre de partage) : plus facile à scanner de loin. */
function openPartyQR() {
  const h = PT.host; if (!hostLive() || !h.token) return;
  const p = $('#share');
  // Plein écran blanc, quel que soit le thème : le QR se lit mieux, même dans une pièce sombre.
  p.querySelector('.share-in').innerHTML = `<p class="pick-t" id="share-t">${esc(pTitle(h))}</p><div class="party-qr big">${qrSVG(partyLink(h.token), "QR code d'invitation")}</div><p class="party-code mono big">${esc(pCode(h.code))}</p><p class="qr-hint">Scanner avec l'appareil photo, ou saisir le code dans Zeste&nbsp;: Party › Rejoindre une&nbsp;party.</p><div class="row-btns"><button class="btn" data-act="share-close">Fermer</button></div>`;
  p.classList.add('qr-full'); p.hidden = false; lockScroll(); partyWake(true);
}
/* Écran allumé tant que le code ou les envies sont affichés (Wake Lock, si le navigateur le permet). */
async function partyWake(on) {
  if (!('wakeLock' in navigator)) return;
  if (!on) { if (PT.wake) { const w = PT.wake; PT.wake = null; w.release().catch(() => { }); } return; }
  if (PT.wake || document.visibilityState !== 'visible') return;
  try { PT.wake = await navigator.wakeLock.request('screen'); PT.wake.addEventListener('release', () => { PT.wake = null; }); } catch (e) { }
}

/* ---------- fiche recette : bloc « Chez l'hôte » (invité) ou « Party » (hôte) ---------- */
function partyDetailBlock(r) {
  if (PT.my && PT.L) {
    const L = PT.L, host = L.host, g = PT.g, hid = lensId(r.id), a = analyze(r, ownedSet()), can = !a.miss.length, near = a.miss.length === 1 && pPre(pEvent());
    const rt = L.ratings[r.id], note = L.notes[r.id];
    const list = g && !L.preview ? g.list : [], mine = list.find(w => w.m && !w.s && w.r === hid), others = list.filter(w => !w.m && !w.s && w.r === hid).map(w => w.g || 'un invité');
    let act;
    if (L.preview) act = can || near ? `<button class="btn primary" disabled>♥ Envie</button><p class="hint">Aperçu : les invités envoient leurs envies avec ce bouton.</p>` : '';
    else if (!g.wishes) act = `<p class="hint">Envies désactivées par l'hôte.</p>`;
    else if (mine) act = `<div class="row-btns"><button class="btn primary on" data-act="party-wish" data-id="${esc(r.id)}" data-v="0" aria-pressed="true">♥ Envie envoyée</button><button class="btn small ghost" data-act="party-wish" data-id="${esc(r.id)}" data-v="0">Retirer</button></div>`;
    else act = can || near ? `<button class="btn primary" data-act="party-wish" data-id="${esc(r.id)}" data-v="1">♥ Envie</button>` : '';
    const keep = r.host && !L.preview ? (realS().recipes.some(x => x.keptOf === partyKeptKey(r)) ? '<p class="hint">Recette gardée dans mon catalogue.</p>' : `<div class="row-btns"><button class="btn small" data-act="party-keep-recipe" data-id="${esc(r.id)}">Garder la recette</button></div><p class="hint">Une copie dans mon catalogue, à garder après la party.</p>`) : '';
    return `<section class="sec party-blk o4" id="party-blk"><h2>Chez ${esc(host)}</h2>
      <p class="avail ${can ? 'ok' : 'miss'}">${can ? `Réalisable chez ${esc(host)}.` : `Manque chez ${esc(host)} : ${esc(a.miss.map(ingName).join(', '))}.`}${near && !L.preview ? ` Avant la soirée, une envie permet à ${esc(host)} de l'ajouter à ses courses.` : ''}</p>
      ${rt ? `<p class="p-rate">${starsHTML(rt)} <span class="hint">${fmtRating(rt)}/5, note de ${esc(host)}</span></p>` : ''}
      ${note ? `<blockquote class="p-note">${esc(note)}<cite>Avis de ${esc(host)}</cite></blockquote>` : ''}
      ${act}${others.length ? `<p class="hint">Aussi envie : ${esc(others.join(', '))}.</p>` : ''}${keep}</section>`;
  }
  if (hostLive() && PT.host.code) {
    const h = PT.host, pend = h.list.filter(w => !w.s && w.r === r.id), served = h.list.filter(w => w.s && w.r === r.id);
    const gName = id => { const g = h.guests.find(x => x.id === id); return g ? g.n : 'invité retiré'; };
    return `<section class="sec party-blk o4" id="party-blk"><h2>Party</h2>
      ${pend.length ? `<p>Envie de : <b>${esc(pend.map(w => w.g ? gName(w.g) : 'un invité').join(', '))}</b></p>` : ''}
      <div class="row-btns"><button class="btn primary" data-act="party-pour" data-id="${esc(r.id)}">Servi</button></div>
      ${served.length ? `<p class="hint">Servi ${esc(served.slice(-3).map(w => pWhen(w.s) + (w.g ? ' pour ' + gName(w.g) : '')).join(', '))}.</p>` : ''}</section>`;
  }
  return '';
}

/* ---------- accueil et bar, chez l'hôte ---------- */
function renderPartyHome(m) {
  const L = PT.L, host = esc(L.host), own = ownedSet(), an = new Map(S.recipes.map(r => [r.id, analyze(r, own)]));
  const ok = r => !an.get(r.id).miss.length;
  const verOf = new Map(S.recipes.filter(r => r.host && r.hostVer && r.parent).map(r => [r.parent, r]));
  const best = r => verOf.get(r.id) || r, uniq = l => [...new Set(l.map(best))];
  const rate = r => L.ratings[r.id] || 0, byRate = (a, b) => rate(b) - rate(a) || a.name.localeCompare(b.name, 'fr');
  const sub = r => rate(r) ? fmtRating(rate(r)) + ' ★' : r.host ? (r.hostVer ? 'Sa version' : 'Création') : r.method;
  const byId = new Map(S.recipes.map(r => [r.id, r])), listRecs = l => uniq(l.items.map(id => byId.get(id)).filter(Boolean));
  const menu = L.lists.find(l => l.id === L.menu);
  const ready = uniq(S.recipes.filter(ok)).sort(byRate), favs = uniq(S.recipes.filter(r => rate(r) >= 4)).sort(byRate);
  const mine = S.recipes.filter(r => r.host).sort(byRate), na = ready.filter(isNA);
  const bc = findColl('grandes-quantites'), batch = bc ? uniq(collRecipes(bc)).filter(ok) : [];
  const g = PT.g, wanted = g && !L.preview ? [...new Set(g.list.filter(w => !w.s).map(w => w.r))].map(id => byId.get('h:' + id) || byId.get(id)).filter(Boolean) : [];
  const nOwned = S.owned.length, near = pPre(pEvent()) ? uniq(S.recipes.filter(r => an.get(r.id).miss.length === 1)).sort(byRate) : [];
  const ttl = L.preview ? PT.host && PT.host.title : g && g.title;
  m.innerHTML = `<header class="party-head"><p class="eyebrow">Zeste party${ttl ? ' · ' + esc(ttl) : ''}</p><h1 class="view">Chez ${host}</h1>
    <p class="lead">${L.shared.includes('bar') ? `${nOwned} ${plural(nOwned, 'ingrédient')} dans le bar, <b>${ready.length}</b> ${plural(ready.length, 'cocktail')} ${ready.length > 1 ? 'réalisables' : 'réalisable'}.` : `${host} ne montre pas son bar : toutes les recettes sont comptées comme manquantes.`}</p></header>
    ${menu ? hrow(`Carte de la soirée : ${esc(menu.name)}`, listRecs(menu).map(r => hcard(r, ok(r) ? sub(r) : 'Manque ' + an.get(r.id).miss.length))) : ''}
    ${hrow('Envies du moment', wanted.map(r => hcard(r, 'Envie en attente')))}
    ${hrow(`Réalisables chez ${host}`, ready.slice(0, 16).map(r => hcard(r, sub(r))), `<button class="btn small ghost" data-act="go-cat" data-v="ok">Tout voir</button>`)}
    ${hrow(`À un ingrédient près chez ${host}`, near.slice(0, 16).map(r => hcard(r, 'Manque ' + ingName(an.get(r.id).miss[0]))))}
    ${hrow(`Préférés de ${host}`, favs.slice(0, 16).map(r => hcard(r, sub(r))))}
    ${hrow(`Créations de ${host}`, mine.map(r => hcard(r, ok(r) ? sub(r) : 'Manque ' + an.get(r.id).miss.length)))}
    ${hrow('Sans alcool', na.slice(0, 16).map(r => hcard(r, sub(r))))}
    ${hrow('Pour la tablée', batch.slice(0, 16).map(r => hcard(r, 'À partager')))}
    ${L.lists.filter(l => l !== menu).map(l => hrow(`Liste de ${host} : ${esc(l.name)}`, listRecs(l).map(r => hcard(r, ok(r) ? sub(r) : 'Manque ' + an.get(r.id).miss.length)))).join('')}
    <p class="hint">Le catalogue, les filtres et la recherche marchent aussi avec le bar de ${host}.</p>`;
}
function renderPartyBar(m) {
  const L = PT.L, host = esc(L.host), fams = new Map();
  S.owned.forEach(id => { const i = S.ings[id]; const f = (i && i.fam) || 'Mes ingrédients'; if (!fams.has(f)) fams.set(f, []); fams.get(f).push(ingName(id)); });
  const preps = S.preps.filter(p => p.ings.length && p.ings.every(row => rowStatusBase(row, ownedSet()).st !== 'miss'));
  m.innerHTML = `<h1 class="view">Bar de ${host}</h1>
    ${L.shared.includes('bar') ? [...fams].sort((a, b) => a[0].localeCompare(b[0], 'fr')).map(([f, l]) => `<section class="panel"><h2>${esc(f)}</h2><div class="chips">${l.sort((a, b) => a.localeCompare(b, 'fr')).map(n => `<span class="chip static">${esc(n)}</span>`).join('')}</div></section>`).join('') : `<p class="hint">${host} ne montre pas son bar.</p>`}
    ${L.shared.includes('bar') && preps.length ? `<section class="panel"><h2>Préparations maison possibles</h2><div class="chips">${preps.map(p => `<button class="chip" data-act="open-prep" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join('')}</div></section>` : ''}
    ${S.glasses.length ? `<section class="panel"><h2>Verrerie</h2><ul class="p-served">${S.glasses.map(g => `<li><span>${esc(g.name)}</span><span class="hint">${esc(g.type)} · ${esc(mlTxt(g.ml))}</span></li>`).join('')}</ul></section>` : ''}
    <p class="hint">Bar affiché en lecture seule. Mon bar : bouton « Chez moi » en haut de l'écran.</p>`;
}

/* ---------- actions (attributs data-act « party-… ») ---------- */
async function partyAct(a, b) {
  const id = b.dataset.id;
  switch (a) {
    case 'party-open': if (sheetState && sheetState.type === 'party') return true; if (!$('#pick').hidden) closePick(); PT.joinErr = ''; if (PT.screen !== 'join') PT.screen = 'main'; openParty(); return true;
    case 'party-code': {
      const v = (($('#pj-code') || {}).value || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
      if (!/^[2-9A-HJKMNP-Z]{6}$/.test(v)) { PT.joinErr = 'Le code a 6 caractères (lettres et chiffres), par exemple K7P-M3Q.'; openParty(true); return true; }
      b.disabled = true; await partyPeek({ p_code: v }); b.disabled = false; return true;
    }
    case 'party-join': b.disabled = true; await partyJoin(); b.disabled = false; return true;
    case 'party-join-cancel': PT.join = null; PT.screen = 'main'; openParty(true); return true;
    case 'party-lens': if (b.dataset.v === '1' && sheetState && sheetState.type === 'party') partyShowHost(); else partySetLens(b.dataset.v === '1'); return true;
    case 'party-wish': b.disabled = true; await partyWish(id, b.dataset.v === '1'); b.disabled = false; return true;
    case 'party-leave': if (PT.g && !PT.g.ended && UI.confirm !== 'party-leave') { UI.confirm = 'party-leave'; openParty(true); return true; } UI.confirm = null; await partyLeave(); return true;
    case 'party-keep-list': {
      if (b.dataset.who === 'guest' && PT.g && PT.g.ended) partyKeepList(PT.g.ended.served, PT.g.host, PT.g.event || PT.g.start, null, PT.g.title);
      else if (PT.recap) {
        const R = PT.recap, s = pArr(R.list).filter(w => w.s).sort((x, y) => x.s - y.s), f = PT.fiche && PT.fiche.id === R.id ? PT.fiche : null;
        if (partyKeepList(s.map(w => ({ r: w.r })), R.name, f ? f.day : s.length ? ficheDay(R, s[0].s) : R.start, f, pStr(R.title, 40))) openParty(true);
      }
      return true;
    }
    case 'party-login': partyGoLogin(); return true;
    case 'party-launch-open':
      if (!ACC.s) { partyGoLogin(); return true; }
      UI.iceN = 0; // nouveau lancement : le nombre de personnes du repère repart de la moyenne
      if (PT.g) { toast(PT.g.ended ? 'Fermer d\'abord le récapitulatif de la party précédente.' : 'Quitter d\'abord la party en cours chez ' + PT.g.host + '.'); return true; }
      if (PT.host && PT.host.st === 'ended') {
        if (partyFicheAtRisk() && UI.confirm !== 'party-launch-open') { UI.confirm = 'party-launch-open'; openParty(true); return true; }
        UI.confirm = null; await partyRpc('party_forget', {}, true).catch(() => { }); PT.host = null; PT.recap = null;
      }
      try { await partyProfile(); } catch (e) { toast(pNetMsg(e)); return true; }
      PT.screen = 'launch'; openParty(true); $('#sheet').scrollTop = 0; return true;
    case 'party-form': try { await partyProfile(); } catch (e) { toast(pNetMsg(e)); return true; } PT.screen = 'form'; openParty(true); $('#sheet').scrollTop = 0; return true;
    case 'party-form-cancel': PT.screen = 'main'; openParty(true); return true;
    case 'party-launch': await partyLaunch(b); if (sheetState && sheetState.type === 'party') openParty(true); return true;
    case 'party-share-save': await partySaveShare(b); return true;
    case 'party-qr': openPartyQR(); return true;
    case 'party-ice-n': { // repère glace et agrumes : seul le bloc change (le formulaire de lancement garde ce qui est saisi)
      const el = document.querySelector('.p-ice'), cur = +((el && el.querySelector('.stepper-v b')) || {}).textContent || 6;
      UI.iceN = Math.max(1, Math.min(99, cur + (+b.dataset.v || 0)));
      if (el) el.outerHTML = partyIceHTML(); return true;
    }
    case 'party-copy': try { await navigator.clipboard.writeText(partyLink(PT.host.token)); toast('Lien copié'); } catch (e) { toast('Copie refusée par le navigateur'); } return true;
    case 'party-share': navigator.share({ title: 'Zeste party', text: `${PT.host.title ? `${PT.host.title}, chez ${PT.host.name}` : `Party chez ${PT.host.name}`} : code ${pCode(PT.host.code)}`, url: partyLink(PT.host.token) }).catch(() => { }); return true;
    case 'party-set': { const k = b.dataset.k, v = b.dataset.v === '1'; if (PT.host[k] === v) return true; await partyHostCall('party_set', { p: { [k]: v } }); if (k === 'wishes' && PT.prof) partySavePrivacy({ ...PT.prof.privacy, wishes: v }).catch(() => { }); return true; }
    case 'party-extend': await partyHostCall('party_set', { p: { ends: Math.min(PT.host.ends + (+b.dataset.v) * 3600, PT.host.start + 7 * 86400) } }); return true;
    case 'party-new-code': if (UI.confirm !== 'party-new-code') { UI.confirm = 'party-new-code'; openParty(true); return true; } UI.confirm = null; if (await partyHostCall('party_set', { p: { new_code: true } })) toast('Nouveau code'); return true;
    case 'party-rm': if (UI.confirm !== 'party-rm:' + id) { UI.confirm = 'party-rm:' + id; openParty(true); return true; } UI.confirm = null; await partyHostCall('party_remove_guest', { p_guest: +id }); return true;
    case 'party-end': if (UI.confirm !== 'party-end') { UI.confirm = 'party-end'; openParty(true); return true; } UI.confirm = null; if (await partyHostCall('party_end', {})) toast('Party terminée'); return true;
    case 'party-fiche': if (PT.fiche) openFiche(PT.fiche); return true;
    case 'party-shop': { const d = realS(), r = d.recipes.find(x => x.id === id); if (!r) return true; partyExitLens(); shopSet(r, servAmt(r)); save(); toast('Ajouté à la liste de courses'); openParty(true); return true; }
    case 'party-keep-recipe': partyKeepRecipe(id); return true;
    case 'party-forget': if (partyFicheAtRisk() && UI.confirm !== 'party-forget') { UI.confirm = 'party-forget'; openParty(true); return true; } UI.confirm = null; await partyRpc('party_forget', {}, true).catch(() => { }); PT.host = null; PT.recap = null; partyStore(); openParty(true); return true;
    case 'party-serve': case 'party-unserve': await partyHostCall('party_serve', { p_ids: b.dataset.ids.split(',').map(Number), p_on: a === 'party-serve' }); return true;
    case 'party-pour': openPourPick(id); return true;
    case 'party-pour-tog': { const P = PT.pour, g = +id; if (P.sel.has(g)) P.sel.delete(g); else P.sel.add(g); renderPourPick(); return true; }
    case 'party-pour-n': PT.pour.n = Math.max(Math.max(1, PT.pour.sel.size), Math.min(30, PT.pour.n + (+b.dataset.v))); renderPourPick(); return true;
    case 'party-pour-ok': { const P = PT.pour; closePick(); if (await partyHostCall('party_pour', { p_recipe: P.id, p_name: P.name, p_n: P.n, p_guests: [...P.sel] })) { toast(`${P.name} : servi`); if (P.after === 'make' && makeOpen()) closeSheet(); } return true; }
    case 'party-preview':
      try { await partyProfile(); } catch (e) { toast(pNetMsg(e)); return true; }
      PT.preview = true; lensApply(); closeSheetRaw(); UI.view = 'home'; render(); window.scrollTo(0, 0); replaceNav(); return true;
    case 'party-preview-off': partyExitLens(); render(); return true;
  }
  return false;
}
