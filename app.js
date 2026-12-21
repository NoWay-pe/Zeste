/* Zeste : logique de l'application. Les données de départ sont dans data.js. */
'use strict';

const APP_VERSION = '0.73.1';
const KEY = 'zeste-v1';
const UNITS = [['ml', 'mL'], ['cl', 'cL'], ['oz', 'oz (→ mL)'], ['cup', 'cup (→ mL)'], 'g', ['', 'sans unité'], 'trait', 'goutte', 'c. de bar', 'c. à café', 'c. à soupe', 'pièce', 'feuille', 'brin', 'quartier', 'tranche', ['zeste', 'Zeste'], 'pincée', 'à compléter'];
const UNIT_LBL = { ml: 'mL', cl: 'cL', oz: 'oz', zeste: 'Zeste' }; // unités affichées (SI : litre en L majuscule ; Zeste avec la majuscule de l'appli)
const PLURAL_UNITS = ['trait', 'goutte', 'pièce', 'feuille', 'brin', 'quartier', 'tranche', 'zeste', 'pincée'];
/* Unité « Zeste » : l'ingrédient est le fruit (Pamplemousse), la fiche affiche « 1 Zeste de pamplemousse ». Compte à l'entier, au moins 1. */
const ZEST = 'zeste';
/* Tout « zeste » des textes de recette s'écrit avec la majuscule de l'appli : « Exprimer un Zeste de citron ». Pas « zester », « zesteur ». */
const zZ = s => String(s == null ? '' : s).replace(/(?<![\p{L}\p{N}_])zeste(s?)(?![\p{L}\p{N}_])/gu, 'Zeste$1');
/* « de pamplemousse », « d'orange » : nom de l'ingrédient en minuscule (sauf sigle ou nom propre en majuscules), après un Zeste. */
const zDe = n => { n = String(n || ''); const l = /^\p{Lu}\p{Lu}/u.test(n) ? n : n.charAt(0).toLowerCase() + n.slice(1); return (/^[aeiouàâäéèêëîïôöûüœ]/i.test(l) ? "d'" : 'de ') + l; };
/* Nom affiché à côté d'une quantité : « de pamplemousse » pour un Zeste, le nom de l'ingrédient sinon. */
const rowName = row => row && row.unit === ZEST ? zDe(ingName(row.id)) : ingName(row.id);
const ML = { ml: 1, cl: 10, trait: .9, goutte: .05, 'c. de bar': 5, 'c. à café': 5, 'c. à soupe': 15, 'à compléter': 60 };
const DIL = { 'Shaker': .25, 'Verre à mélange': .2, 'Dans le verre': .1, 'Dans un pichet': .1, 'À la casserole': 0, 'Blender': .4 };
/* « À compléter » : le verre est rempli jusqu'à sa contenance habituelle (glace comprise pour les verres servis sur glace),
   moins le volume des autres ingrédients, avec au moins 30 ml. Estimations moyennes, en ml de liquide. */
const GLASS_FILL = { 'Coupe': 150, 'Martini': 140, 'Old fashioned': 200, 'Highball': 240, 'Verre à vin': 250, 'Flûte': 150, 'Hurricane': 380, 'Mug cuivre': 250, 'Timbale': 250, 'Irish coffee': 230, 'Tasse': 200 };
const FILL_MIN = 30;
const TASTE = [['su', 'Sucré'], ['ac', 'Acide'], ['am', 'Amer'], ['as', 'Astringent'], ['fo', 'Force']];
const TAG_SUGG = ['Apéritif', 'Digestif', 'Rafraîchissant', 'Réconfortant', 'Festif', 'Estival', 'Hivernal', 'Fin de soirée', 'Fruité', 'Herbacé', 'Floral', 'Crémeux', 'Pétillant', 'Brunch', 'Tiki', 'Univers JV', 'Univers ciné'];
/* Tags : toujours dans l'ordre de TAG_SUGG (puis alphabétique), quel que soit l'ordre des clics ; « Amer » est retiré, le profil de goût le dit déjà. */
const TAG_DROP = ['Amer'];
const normTags = t => [...new Set((t || []).filter(x => x && !TAG_DROP.includes(x)))].sort((a, b) => { const i = TAG_SUGG.indexOf(a), j = TAG_SUGG.indexOf(b); return (i < 0 ? 99 : i) - (j < 0 ? 99 : j) || a.localeCompare(b, 'fr'); });
RECIPES.forEach(r => { r.tags = normTags(r.tags); });
const ORIGIN_F = [['', 'Toutes'], ['classic', 'Classiques'], ['zeste', 'Cocktails Zeste'], ['community', 'Communauté'], ['mine', 'Mes créations'], ['other', "Originaux d'autres barmen"]];
const FAM_MAP = { 'Liqueurs & apéritifs': 'Liqueurs', 'Agrumes & jus': 'Jus & purées', 'Softs': 'Softs & eaux', 'Frais & autres': 'Épicerie' };
const FAM_IDS = FAMILIES.map(f => f.id);
const PLACES = FAMILIES.flatMap(f => f.subs ? f.subs.map(s => [f.id + '|' + s, f.id + ' › ' + s]) : [[f.id + '|', f.id]]);
const BUILTIN = new Map(RECIPES.map(r => [r.id, r]));
const SWATCHES = [['#E8F1F2', 'Cristal'], ['#F6EBC8', 'Crème'], ['#FFE14D', 'Citron'], ['#FFC21A', 'Jaune doré'], ['#C8E04A', 'Citron vert'], ['#7CC242', 'Menthe'], ['#9FB33A', 'Chartreuse'], ['#FF9A1F', 'Orange'],
  ['#FF6A1A', 'Orange amer'], ['#D98A2B', 'Ambre'], ['#9A4A1E', 'Acajou'], ['#3B2416', 'Café'], ['#E2232E', 'Rouge vif'], ['#B0162E', 'Rubis'], ['#F04E7A', 'Grenadine'], ['#FF8FB8', 'Rose'],
  ['#7A1745', 'Mûre'], ['#8A4FD8', 'Violette'], ['#1E9BEA', 'Curaçao'], ['#18C2B0', 'Lagon']];
const TF_DEFAULT = () => ({ su: [0, 5], ac: [0, 5], am: [0, 5], as: [0, 5], fo: [0, 5] });
const F_DEFAULT = () => ({ method: '', glass: '', tag: '', origin: '', level: '', base: '', alc: '', ings: [], ingMode: 'all', tf: TF_DEFAULT() });

const clone = o => JSON.parse(JSON.stringify(o));
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const okColor = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#C9A227';
// Photo valable : prise sur l'appareil (data:), du dossier photos/ du site, ou envoyée dans le stockage Supabase (mode admin, ou photo d'une création envoyée avec le compte).
const okPhoto = p => typeof p === 'string' && (p.startsWith('data:image/') || /^photos\/[a-z0-9-]+\.(jpe?g|png|webp)$/.test(p) || /^https:\/\/wrmmhvtteqqrawtqviaq\.supabase\.co\/storage\/v1\/object\/public\/(photos(?:\/communaute)?|user-photos\/[0-9a-f-]{36})\/[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/.test(p)) ? p : '';
const fr = n => { const r = Math.round(n * 100) / 100; return String(r).replace('.', ','); };
const plural = (n, w) => n > 1 ? w + 's' : w;
const opts = (arr, sel) => arr.map(v => Array.isArray(v) ? `<option value="${esc(v[0])}"${v[0] === sel ? ' selected' : ''}>${esc(v[1])}</option>` : `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');

/* ---------- données ---------- */
function builtinIngs() {
  const o = {};
  INGREDIENTS.forEach(([id, name, cat, fam, sub, abv]) => o[id] = { name, cat, fam, sub, abv });
  return o;
}
/* Appareil neuf : le catalogue complet, et rien d'autre (bar vide, listes vides, ni étoile ni avis). */
function seed() {
  return {
    v: 2, dataVersion: DATA_VERSION, ings: builtinIngs(), recipes: clone(RECIPES), removed: [],
    owned: [],
    lists: [{ id: 'fav', name: 'Favoris', fixed: true, items: [] }, { id: 'try', name: 'À essayer', fixed: true, items: [] }],
    ratings: {}, collections: [], notes: {},
    unit: 'ml', shop: { recs: [] }, preps: clone(PREPS), prepsRemoved: [], glasses: [], glassPick: {}, fresh: {}, carnet: {}
  };
}
/* Données d'exemple d'avant la 1.0 (bar, listes, étoiles et avis pré-remplis, drapeau « example »). Un appareil qui les a encore
   exactement telles quelles les perd à la mise à jour ; s'il en a changé une seule, tout est gardé : on ne sait plus ce qui est à lui.
   Le reste (créations, verrerie, réglages…) n'est jamais touché. */
const OLD_EXAMPLE = {
  owned: ['gin', 'vodka', 'rhum-blanc', 'bourbon', 'campari', 'vermouth-rouge', 'triple-sec', 'creme-cassis', 'angostura', 'citron', 'citron-vert', 'sirop-sucre', 'eau-gazeuse', 'tonic', 'menthe', 'prosecco', 'orange', 'cola'],
  fav: ['negroni', 'daiquiri'], try: ['last-word', 'mai-tai'], ratings: { negroni: 5, daiquiri: 4, bramble: 4.5 },
  note: 'Parfait en apéro. Avec un vermouth plus vanillé, il devient plus rond. À tester avec un gin plus agrumes.'
};
function dropOldExample(d) {
  if (!('example' in d)) return;
  const was = d.example; delete d.example;
  if (!was) return;
  const sorted = a => JSON.stringify([...new Set(a || [])].sort()), items = id => ((d.lists || []).find(l => l.id === id) || {}).items;
  const n = d.notes || {}, nk = Object.keys(n);
  const intact = sorted(d.owned) === sorted(OLD_EXAMPLE.owned) && same(items('fav'), OLD_EXAMPLE.fav) && same(items('try'), OLD_EXAMPLE.try)
    && same(d.ratings, OLD_EXAMPLE.ratings) && nk.length === 1 && nk[0] === 'negroni' && n.negroni && n.negroni.text === OLD_EXAMPLE.note && !n.negroni.pub;
  if (!intact) return;
  d.owned = []; d.ratings = {}; d.notes = {};
  d.lists.forEach(l => { if (l.id === 'fav' || l.id === 'try') l.items = []; });
}
/* Change l'identifiant d'une recette partout où il est cité (listes, notes, vues, courses, variantes). */
function renameRecipe(d, from, to) {
  const r = d.recipes.find(x => x.id === from); if (!r) return;
  r.id = to;
  (d.lists || []).forEach(l => { l.items = (l.items || []).map(i => i === from ? to : i); });
  ['ratings', 'notes', 'views'].forEach(k => { if (d[k] && Object.prototype.hasOwnProperty.call(d[k], from)) { d[k][to] = d[k][from]; delete d[k][from]; } });
  if (d.shop && Array.isArray(d.shop.recs)) d.shop.recs.forEach(x => { if (x.id === from) x.id = to; });
  d.recipes.forEach(x => { if (x.parent === from) x.parent = to; });
}
function upgrade(d) {
  if (!d.notes || typeof d.notes !== 'object') d.notes = {};
  if (!d.ratings || typeof d.ratings !== 'object') d.ratings = {};
  if (!Array.isArray(d.owned)) d.owned = [];
  if (!Array.isArray(d.lists)) d.lists = [];
  if (!Array.isArray(d.removed)) d.removed = [];
  if (!Array.isArray(d.collections)) d.collections = [];
  if (!d.views || typeof d.views !== 'object') d.views = {};
  if (!d.unit) d.unit = 'ml';
  if (!d.shop || !Array.isArray(d.shop.recs)) d.shop = { recs: [] };
  if (!Array.isArray(d.preps)) d.preps = [];
  if (!Array.isArray(d.prepsRemoved)) d.prepsRemoved = [];
  if (!Array.isArray(d.glasses)) d.glasses = [];
  if (!d.glassPick || typeof d.glassPick !== 'object') d.glassPick = {};
  dropOldExample(d);
  // Anti-gaspi : dates des ingrédients du bar (voir gaspi.js) ; une date illisible est oubliée.
  if (!isPlainObj(d.fresh)) d.fresh = {};
  d.carnet = carnetClean(d.carnet); // carnet.js : entrées illisibles oubliées
  Object.keys(d.fresh).forEach(id => { const e = d.fresh[id]; if (!isPlainObj(e) || !Number.isFinite(dayNum(e.at))) delete d.fresh[id]; });
  d.recipes.forEach(r => {
    delete r.iba;
    if (r.origin === 'Ma création') { r.origin = 'Original'; r.by = 'me'; }
    else if (r.origin === 'Autre barman') { r.origin = 'Original'; r.by = 'other'; }
    else if (r.origin !== 'Original') r.origin = 'Classique';
    if (r.origin === 'Original' && !r.by) r.by = r.author ? 'other' : 'me';
    if (r.method === 'Direct dans le verre') r.method = 'Dans le verre';
    if (r.garn == null) r.garn = '';
    if (r.rim == null) r.rim = '';
    if (r.parent != null && typeof r.parent !== 'string') delete r.parent;
  });
  if (d.v === 1) {
    // Recettes d'exemple de la première version : on garde celles qui ont une photo, on remplace les autres par la version complète.
    d.recipes = d.recipes.map(r => {
      const b = BUILTIN.get(r.id); if (!b) return r;
      if (okPhoto(r.photo)) return Object.assign(r, { src: 'builtin', edited: true, garn: b.garn, rim: b.rim, garnish: b.garnish });
      return clone(b);
    });
    d.v = 2; d.dataVersion = 0;
  }
  if (d.dataVersion !== DATA_VERSION || (d.catStamp || '') !== catKey()) {
    // Les recettes du catalogue ne se suppriment plus : celles supprimées avant reviennent (sauf celles retirées du catalogue).
    d.removed = [];
    // Ingrédients remplacés (ING_RENAMED dans data.js) : recettes, préparations, bar et liste d'ingrédients.
    Object.entries(ING_RENAMED).forEach(([from, to]) => {
      const fix = rows => (rows || []).forEach(x => { if (x.id === from) x.id = to; if (Array.isArray(x.alts)) x.alts = x.alts.map(a => a === from ? to : a); });
      d.recipes.forEach(r => fix(r.ings)); d.preps.forEach(p => { fix(p.ings); if (p.makes === from) p.makes = to; });
      if (Array.isArray(d.owned)) d.owned = [...new Set(d.owned.map(x => x === from ? to : x))];
      delete d.ings[from];
    });
    // Recettes modifiées puis reprises dans le catalogue : elles reprennent la version du catalogue (voir SYNCED_EDITS dans data.js).
    const keepPhoto = {};
    Object.keys(SYNCED_EDITS).filter(v => +v > (d.dataVersion || 0) && +v <= DATA_VERSION).forEach(v => SYNCED_EDITS[v].forEach(id => {
      const r = d.recipes.find(x => x.id === id && x.src === 'builtin');
      if (!r || !r.edited) return;
      if (typeof r.photo === 'string' && r.photo.startsWith('data:')) keepPhoto[id] = r.photo;
      r.edited = false;
    }));
    const base = builtinIngs();
    Object.keys(d.ings).forEach(id => {
      if (base[id]) return;
      const i = d.ings[id];
      i.fam = FAM_MAP[i.fam] || i.fam;
      if (!FAM_IDS.includes(i.fam)) i.fam = 'Mes ingrédients';
      if (i.sub == null) i.sub = '';
      i.custom = true;
    });
    Object.assign(d.ings, base);
    RECIPES.forEach(b => {
      if (!cmWanted(d, b)) return; // sa propre création publiée pour tous : pas de doublon (communaute.js)
      const k = d.recipes.findIndex(r => r.id === b.id);
      if (k < 0) {
        if (d.removed.includes(b.id)) return;
        /* Recette déjà créée par l'utilisateur sous le même nom (une création reprise dans le catalogue) :
           sa version devient la recette de départ, marquée comme modifiée, au lieu d'un doublon. */
        /* Création reprise dans le catalogue (même nom, ou un des anciens noms listés dans « aka ») : elle devient la recette
           du catalogue, relue, au lieu d'un doublon. Ses liens (listes, notes, courses, variantes) suivent ; une photo prise
           dans l'appli est conservée. */
        const names = [b.name, ...(b.aka || [])].map(norm);
        // Jamais pour une recette publiée par un membre : un nom commun (« Gin fizz maison ») ne doit pas avaler une création.
        const own = !b.community && d.recipes.find(r => r.src !== 'builtin' && names.includes(norm(r.name)));
        if (own) {
          renameRecipe(d, own.id, b.id);
          const mine = typeof own.photo === 'string' && own.photo.startsWith('data:') ? own.photo : '';
          Object.keys(own).forEach(k => delete own[k]); Object.assign(own, clone(b));
          if (mine) { own.photo = mine; delete own.photoCredit; own.edited = true; }
        }
        else d.recipes.push(clone(b));
      }
      else if (d.recipes[k].src === 'builtin' && !d.recipes[k].edited) d.recipes[k] = clone(b);
      else if (cmBack(d, k, b)) { /* copie gardée d'une recette publiée revenue au catalogue */ }
      else if (d.recipes[k].src === 'builtin') {
        /* Recette de départ modifiée par l'utilisateur : le reste de la recette ne change pas, mais la photo suit celle du catalogue
           tant qu'elle vient du dossier photos/ (nouvelle photo, photo remplacée ou retirée, crédit mis à jour).
           Une photo prise par l'utilisateur (enregistrée dans ses données) est conservée. */
        const r = d.recipes[k];
        const mine = okPhoto(r.photo) && !(typeof r.photo === 'string' && r.photo.startsWith('photos/'));
        if (!mine) {
          r.photo = b.photo || '';
          if (b.photoCredit) r.photoCredit = clone(b.photoCredit); else delete r.photoCredit;
        }
      }
      /* Lien de variante : une recette de départ déjà modifiée par l'utilisateur le reçoit tant qu'il ne l'a jamais touché.
         Une fois le formulaire enregistré, le champ existe toujours (vide si le lien a été retiré) et n'est plus remplacé. */
      const cur = d.recipes.find(r => r.id === b.id);
      if (cur && b.parent && cur.src === 'builtin' && !Object.prototype.hasOwnProperty.call(cur, 'parent')) cur.parent = b.parent;
    });
    d.recipes = d.recipes.filter(r => !(RETIRED_IDS.includes(r.id) && r.src === 'builtin' && !r.edited));
    cmPrune(d); // recettes publiées retirées : gardées si elles servent, sinon oubliées
    Object.keys(keepPhoto).forEach(id => { const r = d.recipes.find(x => x.id === id); if (r) { r.photo = keepPhoto[id]; r.edited = true; } });
    // Préparations maison de départ : ajoutées, ou mises à jour tant qu'elles n'ont pas été modifiées ; une préparation supprimée ne revient pas.
    PREPS.forEach(b => {
      const k = d.preps.findIndex(x => x.id === b.id);
      if (k < 0) {
        if (d.prepsRemoved.includes(b.id)) return;
        const own = d.preps.find(x => x.src !== 'builtin' && norm(x.name) === norm(b.name) && !PREPS.some(y => y.id === x.id));
        if (own) Object.assign(own, { id: b.id, src: 'builtin', edited: true }); else d.preps.push(clone(b));
      }
      else if (d.preps[k].src === 'builtin' && !d.preps[k].edited) d.preps[k] = clone(b);
    });
    // Vocabulaire : « shaker » plutôt que « secouer », y compris dans les recettes de départ déjà modifiées par l'utilisateur.
    const shk = t => typeof t === 'string' ? t.replace(/\bSecouer\b/g, 'Shaker').replace(/\bsecouer\b/g, 'shaker').replace(/\bon secoue\b/g, 'on shake') : t;
    d.recipes.forEach(r => { if (r.src === 'builtin') { if (Array.isArray(r.steps)) r.steps = r.steps.map(shk); r.note = shk(r.note); } });
    // Étape de garniture des recettes de départ : ajoutée aussi aux recettes modifiées dont les étapes n'en parlent pas.
    d.recipes.forEach(r => { if (r.src === 'builtin') addGarnishStep(r); });
    d.dataVersion = DATA_VERSION; d.catStamp = catKey();
  }
  /* Version publique : une recette de départ déjà enregistrée sur l'appareil ne garde pas une photo du dossier photos/ dont la licence n'est pas validée.
     Les photos ajoutées par l'utilisateur (données enregistrées dans la sauvegarde) ne sont pas concernées. */
  if (PUBLIC_RELEASE) d.recipes.forEach(r => {
    if (r.src === 'builtin' && typeof r.photo === 'string' && r.photo.startsWith('photos/') && photoState(r.id) !== 'ok') { r.photo = ''; delete r.photoCredit; }
  });
  // À chaque chargement : tags dans l'ordre fixe. La force n'est plus recalculée : elle reste celle de la recette (estimée à la création, modifiable).
  d.recipes.forEach(r => { r.tags = normTags(r.tags); });
  if (myVersionsOK()) toMyVersions(d);
  return d;
}
/* ---------- « Ma version » d'une recette du catalogue ----------
   Hors mode admin, une recette du catalogue ne se modifie plus : « Créer ma version » en fait une copie personnelle (ver: true),
   liée à l'original (parent), qui reste visible et suit les corrections du catalogue. Une seule version par recette, d'id 'mv-<id>'
   (le même sur tous les appareils, pour que la synchro ne crée pas de doublon).
   Les recettes du catalogue modifiées avant la 0.56 deviennent des versions : la recette modifiée est copiée en « ma version »,
   l'original reprend la version du catalogue. Si rien d'autre que la photo du catalogue n'a changé, l'original est simplement rétabli.
   L'admin garde la modification directe (pour publier) : la conversion attend que la base ait confirmé que le compte n'est pas admin. */
const myVersionsOK = () => typeof ACC === 'undefined' || !ACC.s || (ADMIN.checked && !ADMIN.ok);
const myVersionOf = r => (r && S.recipes.find(x => x.ver && x.parent === r.id && x.id !== r.id)) || null;
const VER_KEYS = ['name', 'subtitle', 'origin', 'by', 'author', 'source', 'url', 'method', 'glass', 'garn', 'garnish', 'rim', 'color', 'flavor', 'tags', 'ings', 'steps', 'note', 'batch', 'easy', 'parent'];
/* Contenu comparable d'une recette : les valeurs vides (null, '', false, []) sont ignorées, à toutes les profondeurs,
   car le formulaire enregistre des champs vides que le catalogue omet. */
const verPrune = x => Array.isArray(x) ? x.map(verPrune)
  : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, verPrune(v)]).filter(([, v]) => !(v == null || v === '' || v === false || (Array.isArray(v) && !v.length))))
  : typeof x === 'string' ? x.trim() : x;
const verCore = r => canon(verPrune(Object.fromEntries(VER_KEYS.map(k => [k, r[k]]))));
function toMyVersions(d) {
  let n = 0;
  d.recipes.slice().forEach(r => {
    if (r.src !== 'builtin' || !r.edited) return;
    const b = BUILTIN.get(r.id); if (!b) return;
    const k = d.recipes.indexOf(r), userPhoto = typeof r.photo === 'string' && r.photo.startsWith('data:');
    if (!userPhoto && verCore(Object.assign({}, r, { parent: r.parent || b.parent })) === verCore((x => (addGarnishStep(x), x))(clone(b)))) { d.recipes[k] = clone(b); return; }
    const taken = new Set(d.recipes.map(x => x.id)); let id = 'mv-' + r.id;
    for (let i = 2; taken.has(id); i++) id = 'mv-' + r.id + '-' + i;
    const v = clone(r); delete v.src; delete v.edited;
    Object.assign(v, { id, ver: true, parent: r.id, created: r.created || 0 });
    if (norm(v.name) === norm(b.name)) v.name = b.name + ' (ma version)';
    d.recipes[k] = clone(b); d.recipes.splice(k + 1, 0, v);
    // L'avis et la note portaient sur la recette modifiée : ils sont repris sur la version (et gardés sur l'original).
    if (d.ratings && d.ratings[r.id] != null && d.ratings[id] == null) d.ratings[id] = d.ratings[r.id];
    if (d.notes && d.notes[r.id] && !d.notes[id]) d.notes[id] = clone(d.notes[r.id]);
    n++;
  });
  return n;
}

/* ---------- stockage : IndexedDB, sur l'appareil ---------- */
let storageOK = true, S = seed(), saveT = null;
const IDB = { db: null };
function idbOpen() { return new Promise((res, rej) => { const r = indexedDB.open('zeste', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
function idbGet(k) { return new Promise((res, rej) => { const q = IDB.db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
function idbSet(k, v) { return new Promise((res, rej) => { const tx = IDB.db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); }
const validData = d => !!(d && (d.v === 1 || d.v === 2) && Array.isArray(d.recipes) && d.ings && typeof d.ings === 'object');
async function load() {
  try {
    IDB.db = IDB.db || await idbOpen();
    const d = await idbGet('state');
    if (validData(d)) { const u = upgrade(d); await idbSet('state', u); return u; }
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (validData(o)) { const n = upgrade(o); await idbSet('state', n); return n; } } catch (e) { }
  } catch (e) { storageOK = false; }
  return seed();
}
function save() { clearTimeout(saveT); saveT = setTimeout(flushSave, 250); updateShopBadge(); accSchedule(); partySchedule(); }
async function flushSave() {
  clearTimeout(saveT); saveT = null;
  if (!IDB.db) { storageOK = false; return; }
  try { await idbSet('state', realS()); storageOK = true; }
  catch (e) { storageOK = false; toast("Sauvegarde impossible : l'espace de stockage est plein ou bloqué. Une sauvegarde peut être téléchargée depuis l'onglet Données."); }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveT) flushSave(); });
window.addEventListener('pagehide', () => { if (saveT) flushSave(); });

/* ---------- catalogue en ligne (Supabase) ----------
   Le catalogue de départ (ingrédients, recettes, collections, préparations) vient de la base Supabase du projet.
   Lecture publique ; l'écriture est réservée à l'admin par les règles de la base (RLS), pas par l'appli.
   Le dernier catalogue reçu est gardé sur l'appareil (IndexedDB, clé 'catalog') : l'appli marche hors ligne avec.
   data.js reste la copie de secours, utilisée tant qu'aucun catalogue n'a été reçu.
   La clé « publishable » est publique par nature : elle ne donne que les droits accordés par les règles de la base. */
const SB = { url: 'https://wrmmhvtteqqrawtqviaq.supabase.co', key: 'sb_publishable__6ibx6J7Ay9FBJLO-ScceA_fYMK97yh' };
const CAT_TABLES = ['ingredients', 'recipes', 'collections', 'preps'];
let CAT_STAMP = '', CAT_AT = 0, CAT_ROWS = null, catChecking = null, catCheckedAt = 0;
/* Collections calculées (« Sans shaker », « Cocktails Zeste ») : leur filtre est du code, qui ne se range pas dans la base.
   Il reste défini dans data.js et est rattaché à la collection du même id. */
const COLL_FILTERS = Object.fromEntries(COLLECTIONS.filter(c => typeof c.filter === 'function').map(c => [c.id, c.filter]));
async function sbGet(path, headers) {
  const res = await fetch(`${SB.url}/rest/v1/${path}`, { headers: { apikey: SB.key, ...(headers || {}) }, cache: 'no-store' });
  if (!res.ok) throw new Error('Supabase ' + res.status);
  return res;
}
/* Empreinte du catalogue en ligne : dernière modification et nombre de lignes de chaque table
   (une ligne supprimée change le nombre ; une modification change la date). */
async function remoteStamp() {
  const parts = await Promise.all(CAT_TABLES.map(async tb => {
    const res = await sbGet(`${tb}?select=updated_at&order=updated_at.desc&limit=1`, { Prefer: 'count=exact' });
    const rows = await res.json(), total = (res.headers.get('content-range') || '').split('/')[1] || '?';
    return `${tb}:${rows[0] ? rows[0].updated_at : ''}:${total}`;
  }));
  return parts.join('|');
}
const validCatalog = c => !!(c && c.stamp && CAT_TABLES.every(tb => Array.isArray(c[tb])) && c.recipes.length && c.ingredients.length);
/* Remplace le catalogue de data.js par celui de la base (mêmes tableaux, modifiés sur place). */
function applyCatalog(c) {
  const byPos = (a, b) => (a.position == null ? 1e9 : a.position) - (b.position == null ? 1e9 : b.position) || String(a.id).localeCompare(String(b.id));
  const rows = tb => c[tb].slice().sort(byPos);
  INGREDIENTS.splice(0, INGREDIENTS.length, ...rows('ingredients').map(i => [i.id, i.name, i.base || i.name, i.family || 'Mes ingrédients', i.subfamily || '', i.abv == null ? 0 : +i.abv]));
  keepApply(c.ingredients);
  Object.keys(PHOTO_STATUS).forEach(k => delete PHOTO_STATUS[k]);
  const recs = rows('recipes');
  RECIPES.splice(0, RECIPES.length, ...recs.filter(r => !r.retired).map(r => {
    const x = { ...(r.data || {}), id: r.id, name: r.name, src: 'builtin' };
    if (x.photoStatus) PHOTO_STATUS[r.id] = x.photoStatus;
    delete x.photoStatus; x.tags = normTags(x.tags); if (!Array.isArray(x.ings)) x.ings = []; if (!Array.isArray(x.steps)) x.steps = [];
    return x;
  }));
  recs.filter(r => r.retired && !RETIRED_IDS.includes(r.id)).forEach(r => RETIRED_IDS.push(r.id));
  COLLECTIONS.splice(0, COLLECTIONS.length, ...rows('collections').filter(x => !x.retired).map(x => { const o = { ...(x.data || {}), id: x.id }; if (COLL_FILTERS[x.id]) o.filter = COLL_FILTERS[x.id]; return o; }));
  PREPS.splice(0, PREPS.length, ...rows('preps').filter(x => !x.retired).map(x => ({ ...(x.data || {}), id: x.id, src: 'builtin' })));
  Object.keys(PHOTOS).forEach(k => delete PHOTOS[k]);
  RECIPES.forEach(r => { if (typeof r.photo === 'string' && (r.photo.startsWith('photos/') || r.photo.startsWith(SB.url + '/storage/'))) PHOTOS[r.id] = r.photo; });
  if (PUBLIC_RELEASE) RECIPES.forEach(r => { if (r.photo && photoState(r.id) !== 'ok') { r.photo = ''; delete r.photoCredit; } });
  BUILTIN.clear(); RECIPES.forEach(r => BUILTIN.set(r.id, r));
  CAT_STAMP = c.stamp; CAT_AT = c.at || 0; CAT_ROWS = c;
  cmApply(); // recettes publiées par les membres (communaute.js)
}
/* Au démarrage, avant de charger les données de l'appareil : dernier catalogue reçu. */
async function loadCachedCatalog() {
  try { IDB.db = IDB.db || await idbOpen(); const c = await idbGet('catalog'); if (validCatalog(c)) applyCatalog(c); } catch (e) { }
  await cmLoadCached(); await trLoadCached();
}
/* En arrière-plan : si le catalogue en ligne a changé, il est téléchargé, gardé et appliqué
   (les recettes modifiées par l'utilisateur et ses créations ne sont pas touchées, comme pour une nouvelle version de data.js). */
function refreshCatalog(manual) {
  if (catChecking) return catChecking;
  catChecking = (async () => {
    let first = false, cat = false, failed = false;
    try {
      if (!navigator.onLine) throw new Error('offline');
      // Recettes publiées par les membres (communaute.js) : vérifiées en même temps, même si le catalogue ne répond pas.
      // Tendances (tendances.js) : de simples totaux, qui ne demandent qu'un nouvel affichage de l'accueil.
      const [stamp, cm, tr] = await Promise.all([remoteStamp().catch(() => null), cmRefresh().catch(() => false), trRefresh().catch(() => false)]);
      catCheckedAt = Date.now();
      if (stamp === null) failed = true;
      else if (stamp !== CAT_STAMP) {
        try {
          const [ingredients, recipes, collections, preps] = await Promise.all(CAT_TABLES.map(tb => sbGet(`${tb}?select=*&order=position.asc.nullslast`).then(r => r.json())));
          const c = { stamp, at: Date.now(), ingredients, recipes, collections, preps };
          if (!validCatalog(c)) throw new Error('catalogue vide');
          first = !CAT_STAMP;
          applyCatalog(c); cat = true;
          try { await idbSet('catalog', c); } catch (e) { }
        } catch (e) { failed = true; }
      }
      if (!cat && !cm) {
        if (tr && !sheetState && UI.view === 'home') render();
        if (manual) toast(failed ? 'Catalogue en ligne injoignable : le catalogue actuel est conservé' : 'Le catalogue est à jour');
        return;
      }
      setRealS(upgrade(realS())); save();
      if (!sheetState) render(); else if (sheetState.type === 'detail' && !S.recipes.some(r => r.id === sheetState.id)) closeSheetRaw();
      // Une nouvelle recette publiée par un membre ne fait pas de message : seulement un catalogue officiel mis à jour.
      if (manual || (cat && !first)) toast('Catalogue mis à jour');
    } catch (e) { if (manual) toast('Catalogue en ligne injoignable : le catalogue actuel est conservé'); }
    finally { catChecking = null; }
  })();
  return catChecking;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S && Date.now() - catCheckedAt > 10 * 60 * 1000) refreshCatalog(); });

/* ---------- mode admin : publier dans le catalogue en ligne ----------
   Un admin est un compte Zeste comme les autres (panneau Compte) : c'est la base qui dit s'il a les droits (fonction is_admin,
   règles RLS sur le catalogue). Après chaque connexion, et à chaque démarrage, l'appli pose la question à la base et n'affiche
   les commandes d'admin que si la réponse est oui. Elle ne fait qu'afficher les commandes : les droits sont vérifiés par la base. */
const SB_PHOTO = SB.url + '/storage/v1/object/public/photos/';
const ADMIN = { ok: false };
async function authPost(path, body, token) {
  const res = await fetch(`${SB.url}/auth/v1/${path}`, { method: 'POST', headers: { apikey: SB.key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(body || {}) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error_description || j.msg || j.message || 'erreur ' + res.status);
  return j;
}
/* Au démarrage, après accLoad. Avant la 0.54, le mode admin avait sa propre connexion (IndexedDB, clé 'admin') :
   elle devient la connexion au compte, sans avoir à se reconnecter. */
async function adminLoad() {
  try {
    const old = await idbGet('admin');
    if (old && old.refresh_token && !ACC.s) {
      try { const j = await authPost('token?grant_type=refresh_token', { refresh_token: old.refresh_token }); await accSetSession({ ...accSession(j, old.email), admin: !!old.admin }); } catch (e) { }
    }
    if (old) await idbSet('admin', null);
  } catch (e) { }
  ADMIN.ok = !!(ACC.s && ACC.s.admin);
}
/* Demande à la base si le compte connecté est admin (réponse gardée avec la session, pour l'affichage hors ligne). */
async function adminCheck() {
  if (!ACC.s) { ADMIN.ok = false; ADMIN.checked = false; return false; }
  let ok;
  try { ok = (await (await sbAuthed('rest/v1/rpc/is_admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })).json()) === true; }
  catch (e) { cmCheck(true); return ADMIN.ok; }
  const was = ADMIN.ok; ADMIN.ok = ok; ADMIN.checked = true;
  if (ok) loadReviewPhotos().catch(() => { });
  if (ACC.s && !!ACC.s.admin !== ok) await accSetSession({ ...ACC.s, admin: ok });
  cmCheck(true); // nom affiché, rôle de modérateur, demandes (communaute.js)
  if (!ok && toMyVersions(realS())) { save(); if (!sheetState) render(); }
  if (was !== ok && UI.view === 'data' && !sheetState) render();
  return ok;
}
/* ---------- photos à revoir (licence non validée) ----------
   Elles sont copiées dans l'espace privé « photos-revue » de la base (supabase/photos-revue.sql), lisible par les admins seuls :
   avant la 1.0, un bouton du panneau « Photos avant la 1.0 » (Données) les y copie depuis le dossier photos/ du site. À la 1.0,
   leurs fichiers quittent le site public, et le mode admin les affiche depuis cet espace, avec la mention « à vérifier ».
   Les images sont lues avec le jeton du compte et gardées en mémoire le temps de la session (adresses blob:), jamais enregistrées. */
const REVIEW = new Map(); // id de recette → adresse blob: de la photo privée
const reviewSrc = r => (PUBLIC_RELEASE && ADMIN.ok && r && r.src === 'builtin' && REVIEW.get(r.id)) || '';
const reviewIds = () => Object.keys(PHOTOS).filter(id => photoState(id) !== 'ok' && /^photos\/[a-z0-9-]+\.(jpe?g|png|webp)$/.test(PHOTOS[id]) && BUILTIN.has(id));
const reviewName = id => id + PHOTOS[id].slice(PHOTOS[id].lastIndexOf('.'));
async function reviewHave() {
  const res = await sbAuthed('storage/v1/object/list/photos-revue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: '', limit: 1000 }) });
  return new Set((await res.json()).map(o => o.name));
}
async function shelterPhotos() {
  const have = await reviewHave(), todo = reviewIds().filter(id => !have.has(reviewName(id))); let n = 0;
  for (const id of todo) {
    const res = await fetch(PHOTOS[id], { cache: 'no-store' }); if (!res.ok) throw new Error(`${PHOTOS[id]} introuvable`);
    const blob = await res.blob();
    await sbAuthed(`storage/v1/object/photos-revue/${reviewName(id)}`, { method: 'POST', headers: { 'Content-Type': blob.type || 'image/jpeg', 'x-upsert': 'true' }, body: blob });
    n++; const st = $('#shelter-st'); if (st) st.textContent = `Copie en cours : ${n} sur ${todo.length}…`;
  }
  return n;
}
async function loadReviewPhotos() {
  if (!PUBLIC_RELEASE || !ADMIN.ok || REVIEW.size) return;
  const have = await reviewHave(); let n = 0;
  for (const id of reviewIds()) {
    if (!have.has(reviewName(id)) || !ADMIN.ok) continue;
    const res = await sbAuthed(`storage/v1/object/authenticated/photos-revue/${reviewName(id)}`);
    REVIEW.set(id, URL.createObjectURL(await res.blob())); n++;
  }
  if (n && !sheetState) render();
}
async function sbAuthed(path, opts) {
  const tok = await accToken(), o = opts || {};
  const res = await fetch(`${SB.url}/${path}`, { ...o, headers: { apikey: SB.key, Authorization: 'Bearer ' + tok, ...(o.headers || {}) } });
  if (!res.ok) { let m = ''; try { const j = await res.json(); m = j.message || j.error || ''; } catch (e) { } throw new Error(m || 'erreur ' + res.status); }
  return res;
}
const slugId = s => norm(s).replace(/&/g, ' and ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'recette';
const maxPos = tb => Math.max(-1, ...((CAT_ROWS && CAT_ROWS[tb]) || []).map(r => +r.position).filter(Number.isFinite), tb === 'recipes' ? RECIPES.length - 1 : tb === 'preps' ? PREPS.length - 1 : -1);
async function uploadPhoto(dataUrl, id) {
  const blob = await (await fetch(dataUrl)).blob(), path = `${id}-${Date.now().toString(36)}.jpg`;
  await sbAuthed(`storage/v1/object/photos/${path}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'cache-control': 'max-age=31536000', 'x-upsert': 'true' }, body: blob });
  return SB_PHOTO + path;
}
/* Publie une recette, les ingrédients créés sur l'appareil qu'elle utilise et les préparations maison créées sur l'appareil qui les donnent. Renvoie son id dans le catalogue.
   Une création perso devient un « Cocktail Zeste » ; une nouvelle recette reçoit un id lisible tiré de son nom. */
async function publishRecipe(rec, o) {
  if (!ADMIN.ok) throw new Error('mode admin non connecté');
  const isNew = !BUILTIN.has(rec.id), taken = new Set([...BUILTIN.keys(), ...((CAT_ROWS && CAT_ROWS.recipes) || []).map(r => r.id)]);
  let id = rec.id;
  if (isNew) { const b = slugId(rec.name); id = b; for (let k = 2; taken.has(id); k++) id = b + '-' + k; }
  const known = new Set(INGREDIENTS.map(i => i[0])), rowIds = rows => rows.flatMap(i => [i.id, ...(i.alts || []).map(altId)]);
  // Préparations maison créées sur l'appareil qui donnent un ingrédient de la recette (ou d'une de ces préparations) : publiées avec elle.
  const preps = [], seen = new Set(), todo = rowIds(rec.ings);
  while (todo.length) {
    const x = todo.shift(); if (seen.has(x)) continue; seen.add(x);
    S.preps.filter(p => p.makes === x && p.src !== 'builtin' && !preps.includes(p)).forEach(p => { preps.push(p); todo.push(...rowIds(p.ings)); });
  }
  const need = [...new Set([...rowIds(rec.ings), ...preps.flatMap(p => [p.makes, ...rowIds(p.ings)])])].filter(x => x && !known.has(x) && S.ings[x]);
  if (need.length) {
    let pos = maxPos('ingredients');
    await sbAuthed('rest/v1/ingredients?on_conflict=id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify(need.map(x => { const i = S.ings[x]; return { id: x, name: i.name, base: i.cat || i.name, family: i.fam || 'Mes ingrédients', subfamily: i.sub || '', abv: +i.abv || 0, position: ++pos, retired: false }; })) });
  }
  let photo = rec.photo || '';
  if (photo.startsWith('data:')) photo = await uploadPhoto(photo, id);
  const data = clone(rec); ['id', 'name', 'edited', 'created', 'ver'].forEach(k => delete data[k]);
  data.src = 'builtin'; data.photo = photo;
  if (data.origin === 'Original' && data.by === 'me') { data.by = 'other'; data.author = 'Zeste'; }
  if (photo && o.credit && o.credit.by) data.photoCredit = o.credit; else delete data.photoCredit;
  if (photo && o.status) data.photoStatus = o.status; else delete data.photoStatus;
  if (preps.length) {
    const takenP = new Set([...PREPS.map(p => p.id), ...((CAT_ROWS && CAT_ROWS.preps) || []).map(p => p.id)]); let pos = maxPos('preps');
    const pRows = preps.map(p => {
      const b = 'prep-' + slugId(p.name); let pid = b; for (let k = 2; takenP.has(pid); k++) pid = b + '-' + k; takenP.add(pid);
      const d = clone(p); ['id', 'name', 'src', 'edited', 'created'].forEach(k => delete d[k]);
      return { local: p.id, row: { id: pid, name: p.name, data: d, position: ++pos, retired: false } };
    });
    await sbAuthed('rest/v1/preps?on_conflict=id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify(pRows.map(x => x.row)) });
    // Sur l'appareil, la préparation prend l'id du catalogue et devient une préparation de départ non modifiée.
    pRows.forEach(({ local, row }) => { const p = S.preps.find(x => x.id === local); if (p) Object.assign(p, { id: row.id, src: 'builtin', edited: false }); });
  }
  const row = { id, name: rec.name, data, retired: false }; if (isNew) row.position = maxPos('recipes') + 1;
  await sbAuthed('rest/v1/recipes?on_conflict=id', { method: 'POST', headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify([row]) });
  return id;
}
function publishAfterSave(rec, o) {
  toast('Publication dans le catalogue en ligne…');
  const oldId = rec.id;
  (async () => {
    try {
      const id = await publishRecipe(rec, o);
      if (id !== oldId) renameRecipe(S, oldId, id);
      const loc = S.recipes.find(x => x.id === id); if (loc) { loc.src = 'builtin'; loc.edited = false; }
      save(); await refreshCatalog();
      if (sheetState && sheetState.type !== 'form' && (sheetState.id === oldId || sheetState.id === id)) { restoring = true; openDetail(id, true); restoring = false; } else if (!sheetState) render();
      toast('Publiée dans le catalogue en ligne');
    } catch (e) { toast('Publication impossible (' + e.message + '). La recette reste enregistrée sur cet appareil.'); }
  })();
}
async function retireRecipe(id) {
  await sbAuthed(`rest/v1/recipes?id=eq.${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ retired: true }) });
  await refreshCatalog();
}
function adminPanel() {
  if (!ADMIN.ok) return '';
  return `<section class="panel"><h2>Mode admin</h2><p>Ce compte a les droits d'admin : les recettes enregistrées peuvent être publiées dans le catalogue en ligne (case « Publier » du formulaire), ou retirées depuis leur fiche.</p></section>`;
}
function pubSection(r, old) {
  if (!ADMIN.ok) return '';
  const c = r.photoCredit || {}, st = PHOTO_STATUS[r.id] || '', on = !!(old && old.src === 'builtin');
  return `<section class="sec admin-pub"><h2>Catalogue en ligne</h2>
    <label class="chk-line" for="rf-pub"><input type="checkbox" id="rf-pub"${on ? ' checked' : ''}> Publier dans le catalogue en ligne</label>
    <p class="hint">Visible sur tous les appareils à leur prochaine ouverture. Une création perso est publiée comme « Cocktail Zeste ». Les ingrédients et les préparations maison créés pour elle sont publiés avec.</p>
    <div class="pub-credit"><label class="field" for="rf-pc-by"><span>Photo : auteur</span><input type="text" id="rf-pc-by" value="${esc(c.by || '')}" autocomplete="off"></label>
    <label class="field" for="rf-pc-lic"><span>Licence</span><input type="text" id="rf-pc-lic" value="${esc(c.lic || '')}" placeholder="ex. Licence Unsplash" autocomplete="off"></label>
    <label class="field" for="rf-pc-url"><span>Lien vers la photo d'origine</span><input type="url" id="rf-pc-url" value="${esc(c.url || '')}" placeholder="https://…" autocomplete="off"></label>
    <label class="field" for="rf-pc-st"><span>Statut de la photo</span><select id="rf-pc-st">${opts([['ok', 'Utilisable publiquement'], ['test', 'Essais seulement'], ['', 'À vérifier']], st || 'ok')}</select></label></div>
  </section>`;
}

/* ---------- appli installable et mises à jour ---------- */
let deferredInstall = null, swReg = null;
const BOOT_AT = Date.now();
/* Déménagement vers zeste-cocktail.fr : les données de l'appareil (localStorage, IndexedDB) sont liées à l'adresse du site
   et ne suivent pas. Sur l'ancienne adresse, un bandeau invite à se connecter à un compte avant d'ouvrir la nouvelle :
   les données y sont alors retrouvées à la connexion. Après la bascule, l'ancienne adresse redirige vers la nouvelle,
   mais l'appli déjà ouverte ou installée continue de tourner depuis son cache : le bandeau y reste visible. */
const NEW_SITE = 'https://zeste-cocktail.fr/';
const OLD_HOST = /\.github\.io$/i.test(location.hostname);
function moveBanner() {
  if (!OLD_HOST) return '';
  const signed = typeof ACC !== 'undefined' && !!ACC.s;
  return signed
    ? `<div class="note-banner move"><p><b>Zeste déménage sur zeste-cocktail.fr.</b> Les données de cet appareil sont enregistrées dans le compte : elles seront retrouvées en se connectant au même compte sur la nouvelle adresse${isStandalone() ? ", puis en y installant l'appli" : ''}.</p><div class="row-btns"><a class="btn small primary" href="${NEW_SITE}" target="_blank" rel="noopener">Ouvrir</a></div></div>`
    : `<div class="note-banner move"><p><b>Zeste déménage sur zeste-cocktail.fr.</b> Les données de cet appareil (bar, listes, notes, créations) ne suivront pas d'elles-mêmes : se connecter ici à un compte Zeste (ou en créer un) les enregistre, et elles seront retrouvées sur la nouvelle adresse.</p><div class="row-btns"><button class="btn small primary" data-act="move-login">Se connecter</button></div></div>`;
}
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isSamsung = () => /SamsungBrowser/i.test(navigator.userAgent);
/* Écran tactile en pointeur principal (téléphone, tablette) : « Toucher », sinon « Cliquer sur » (ordinateur, même à écran tactile). */
const tapVerb = () => { try { return matchMedia('(pointer: coarse)').matches ? 'Toucher' : 'Cliquer sur'; } catch (e) { return 'Toucher'; } };
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; if (UI.view === 'catalogue' || UI.view === 'data') render(); });
window.addEventListener('appinstalled', () => { deferredInstall = null; toast('Zeste est installée'); render(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    swReg = reg;
    // Au lancement de l'appli, une nouvelle version s'applique d'elle-même ; ensuite, un bandeau la propose.
    const offer = w => { if (Date.now() - BOOT_AT < 20000 && !sheetState) w.postMessage({ type: 'SKIP_WAITING' }); else $('#update').hidden = false; };
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
  }).catch(() => { });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (reloading) return; reloading = true; flushSave().finally(() => location.reload()); });
}
/* Panneau Appli de Données : comment installer sur cet appareil (accueil.js). */
function installBlock() { return installHow().html; }

/* ---------- état de l'interface ---------- */
const UI = { view: 'home', q: '', avail: 'all', f: F_DEFAULT(), sort: 'name', filtersOpen: false, barQ: '', open: new Set(), listTab: 'mine', confirm: null, serv: {}, barTab: 'ings', keep: new Set(), newList: null };
let sheetState = null, rowN = 0;
const STAPLES = ['eau']; // toujours disponible
const ownedSet = () => new Set([...S.owned, ...STAPLES]);
const ingName = id => S.ings[id] ? S.ings[id].name : id;
const findIng = name => { const k = norm(name); if (!k) return null; return Object.keys(S.ings).find(id => norm(S.ings[id].name) === k) || null; };
const fmtRating = v => String(v).replace('.', ',');

/* ---------- illustrations : verres, garnitures, rim ---------- */
const GLASS = {
  'Coupe': { o: 'M6 12H54Q50 36 30 38Q10 36 6 12Z', l: 'M9.5 18H50.5Q46.5 33.5 30 35Q13.5 33.5 9.5 18Z', stem: [30, 38, 30, 71], base: [18, 72, 42, 72], rim: [6, 12, 54], lt: 18 },
  'Martini': { o: 'M5 10H55L30 38Z', l: 'M11 15H49L30 36.5Z', stem: [30, 38, 30, 71], base: [18, 72, 42, 72], rim: [5, 10, 55], lt: 15 },
  'Old fashioned': { o: 'M12 30L14.5 72H45.5L48 30', l: 'M13.2 44L14.6 70.5H45.4L46.8 44Z', ice: [21, 47, 14, 13], thick: [14.5, 72, 45.5, 72], rim: [12, 30, 48], lt: 44 },
  'Highball': { o: 'M17 8L18.5 74H41.5L43 8', l: 'M17.4 24L18.6 72.5H41.4L42.6 24Z', ice: [24, 32, 12, 11], thick: [18.5, 74, 41.5, 74], rim: [17, 8, 43], lt: 24 },
  'Verre à vin': { o: 'M14 8Q11 38 30 41Q49 38 46 8', l: 'M13.2 21Q12.8 37 30 39Q47.2 37 46.8 21Z', stem: [30, 41, 30, 71], base: [19, 72, 41, 72], rim: [14, 8, 46], lt: 21 },
  'Flûte': { o: 'M22 4Q19.5 40 30 45Q40.5 40 38 4', l: 'M21.4 13Q20.4 39 30 43Q39.6 39 38.6 13Z', stem: [30, 45, 30, 71], base: [21, 72, 39, 72], rim: [22, 4, 38], lt: 13 },
  'Hurricane': { o: 'M17 6Q14 22 19 32Q23 40 20 50Q19 56 25 58H35Q41 56 40 50Q37 40 41 32Q46 22 43 6', l: 'M16.2 15Q15.6 24 19.6 32.4Q23.6 40.6 20.6 50Q19.9 55.6 25.4 56.5H34.6Q40.1 55.6 39.4 50Q36.4 40.6 40.4 32.4Q44.4 24 43.8 15Z', stem: [30, 58, 30, 71], base: [20, 72, 40, 72], rim: [17, 6, 43], lt: 15 },
  'Mug cuivre': { o: 'M13 22L15.5 72H44.5L47 22', l: 'M13.5 32L15.6 70.5H44.4L46.5 32Z', handle: 'M46.6 30Q58 31 57 45Q56 57 45 57', rim: [13, 22, 47], lt: 32 },
  'Timbale': { o: 'M14 20L16 72H44L46 20', l: 'M14.3 27L16.1 70.5H43.9L45.7 27Z', ice: [20, 30, 20, 9], thick: [16, 72, 44, 72], rim: [14, 20, 46], lt: 27 },
  'Irish coffee': { o: 'M16 10L18 46Q19 50 23 50H37Q41 50 42 46L44 10', l: 'M16.4 16L18.3 45.5Q19.2 48.6 23 48.6H37Q40.8 48.6 41.7 45.5L43.6 16Z', stem: [30, 50, 30, 69], base: [21, 70, 39, 70], handle: 'M43.5 16Q53 17 52 28Q51 38 42.3 38', rim: [16, 10, 44], lt: 16 },
  'Tasse': { o: 'M11 38L13 66Q14 72 20 72H40Q46 72 47 66L49 38', l: 'M11.4 44L13.2 65.5Q14.2 70.6 20 70.6H40Q45.8 70.6 46.8 65.5L48.6 44Z', handle: 'M48.6 44Q58 45 57 54Q56 63 46.8 62', rim: [11, 38, 49], lt: 44 },
  'Shooter': { o: 'M20 38L22 72H38L40 38', l: 'M20.6 46L22.2 70.5H37.8L39.4 46Z', thick: [22, 72, 38, 72], rim: [20, 38, 40], lt: 46 },
  /* Pas un verre de recette : le grand contenant de Ma verrerie (carafe, pichet, jarre, bol à punch), pour les recettes données au volume. */
  'Grand contenant': { o: 'M24 6V18Q11 28 11 50Q11 72 30 72Q49 72 49 50Q49 28 36 18V6', l: 'M14.6 34Q12.4 41 12.4 50Q12.4 70.6 30 70.6Q47.6 70.6 47.6 50Q47.6 41 45.4 34Z', rim: [24, 6, 36], lt: 34 }
};
const FRUIT = Object.fromEntries(GARNISH_FRUITS.map(([k, l, c]) => [k, c]));
/* Agrume déshydraté (garniture « …-dry », ex. wheel-orange-dry) : couleur plus sombre et ambrée, chair moins translucide. */
const dryCol = h => { const m = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), b = [138, 82, 34]; return '#' + m.map((v, i) => Math.round(v * .6 + b[i] * .4).toString(16).padStart(2, '0')).join(''); };
function garnLabelKey(k) {
  if (!k) return '';
  const [cut, fruit, dry] = k.split('-');
  const c = GARNISH_CUTS.find(x => x[0] === cut), f = GARNISH_FRUITS.find(x => x[0] === fruit);
  if (c && f) return `${c[1]} ${f[0] === 'orange' ? "d'orange" : 'de ' + f[1]}${dry === 'dry' ? (cut === 'wheel' ? ' déshydratée' : ' déshydraté') : ''}`;
  const o = GARNISH_OTHERS.find(x => x[0] === k); return o ? o[1] : '';
}
function garnLabel(r) {
  const a = garnLabelKey(r.garn), b = (r.garnish || '').trim();
  if (a && b) return zZ(a + ', ' + b.charAt(0).toLowerCase() + b.slice(1));
  return zZ(a || b);
}
/* Bord du verre : une clé de RIMS (sel, sucre…) ou un texte libre (ex. « Speculoos »), affiché tel quel. */
const isRimKey = k => RIMS.some(x => x[0] === k);
const rimLabel = k => isRimKey(k) ? RIMS.find(x => x[0] === k)[1] : String(k || '').trim();
function currentRim() { const k = $('#rf-rim').value; return k === '*' ? $('#rf-rimtxt').value.trim() : k; }
function garnSVG(key, G) {
  if (!key) return '';
  const [, y, x2] = G.rim, cx = (G.rim[0] + G.rim[2]) / 2, lt = G.lt;
  const [cut, fruit, dry] = key.split('-'), D = dry === 'dry', F = D ? dryCol(FRUIT[fruit] || '#7DB83A') : FRUIT[fruit] || '#7DB83A';
  if (cut === 'wheel') {
    const X = x2 - 1, Y = y - 1;
    let s = `<g><circle cx="${X}" cy="${Y}" r="7.4" fill="${F}"/><circle cx="${X}" cy="${Y}" r="5.9" fill="${D ? '#F3C77A' : '#FFFFFF'}" fill-opacity="${D ? '.7' : '.55'}"/>`;
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; s += `<line x1="${X}" y1="${Y}" x2="${(X + Math.cos(a) * 5.9).toFixed(2)}" y2="${(Y + Math.sin(a) * 5.9).toFixed(2)}" stroke="${F}" stroke-width=".8"/>`; }
    return s + `<circle cx="${X}" cy="${Y}" r="1.1" fill="${F}"/></g>`;
  }
  if (cut === 'wedge') return `<g><path d="M${x2 - 7.5} ${y - 5}A8.5 8.5 0 0 1 ${x2 + 7.5} ${y - 5}L${x2} ${y + 1.5}Z" fill="${F}" fill-opacity=".55"/><path d="M${x2 - 7.5} ${y - 5}A8.5 8.5 0 0 1 ${x2 + 7.5} ${y - 5}" fill="none" stroke="${F}" stroke-width="2.4" stroke-linecap="round"/><path d="M${x2} ${y + 1}L${x2 - 3.5} ${y - 7.5}M${x2} ${y + 1}L${x2 + 3.5} ${y - 7.5}" stroke="#FFFFFF" stroke-opacity=".7" stroke-width=".7"/></g>`;
  if (cut === 'zest') return `<path d="M${x2 - 3} ${y - 1.5}c5 -3.5 8.5 .5 5.5 5c-3 4 .5 8.5 4.5 7.5" fill="none" stroke="${F}" stroke-width="2.6" stroke-linecap="round"/>`;
  switch (key) {
    case 'cherry': return `<g><path d="M${x2 - 2} ${y + 1.6}q1 -7 6.5 -10" fill="none" stroke="#6B4A2A" stroke-width=".9" stroke-linecap="round"/><circle cx="${x2 - 2}" cy="${y + 3.6}" r="3.5" fill="#B3172E"/><circle cx="${x2 - 3.2}" cy="${y + 2.5}" r=".95" fill="#FFFFFF" fill-opacity=".6"/></g>`;
    case 'mint': return `<g transform="translate(${x2 - 6} ${y + 1.5})"><path d="M0 0V-10" stroke="#2F6E35" stroke-width=".8"/><g fill="#3E9A4A"><ellipse cx="-2.7" cy="-3.8" rx="3.1" ry="1.5" transform="rotate(-32 -2.7 -3.8)"/><ellipse cx="2.7" cy="-5.4" rx="3.1" ry="1.5" transform="rotate(32 2.7 -5.4)"/><ellipse cx="-2.3" cy="-8.3" rx="2.7" ry="1.3" transform="rotate(-38 -2.3 -8.3)"/><ellipse cx="2.1" cy="-9.6" rx="2.5" ry="1.25" transform="rotate(38 2.1 -9.6)"/><ellipse cx="0" cy="-11.4" rx="1.3" ry="2.3"/></g></g>`;
    case 'coffee': return [-4.2, 0, 4.2].map((d, i) => `<g transform="rotate(${[-20, 10, 30][i]} ${cx + d} ${lt + (i === 1 ? .4 : 1.3)})"><ellipse cx="${cx + d}" cy="${lt + (i === 1 ? .4 : 1.3)}" rx="2" ry="1.35" fill="#3A2210"/><line x1="${cx + d - 1.5}" y1="${lt + (i === 1 ? .4 : 1.3)}" x2="${cx + d + 1.5}" y2="${lt + (i === 1 ? .4 : 1.3)}" stroke="#7A5232" stroke-width=".45"/></g>`).join('');
    case 'olive': return `<g><line x1="${x2 + 4}" y1="${y - 8}" x2="${cx - 2}" y2="${lt + 12}" stroke="#9A7A4A" stroke-width=".9" stroke-linecap="round"/><ellipse cx="${cx + 1.2}" cy="${lt + 7}" rx="3.2" ry="2.5" fill="#8FA33A" stroke="#6D7F2A" stroke-width=".5"/><circle cx="${cx + 2.6}" cy="${lt + 6.4}" r="1" fill="#C8302A"/></g>`;
    case 'berry': return `<g fill="#3A1030"><ellipse cx="${x2 - 1}" cy="${y - 7.4}" rx="1.2" ry="2" fill="#4E9A3A"/>${[[0, 0], [-2.2, -.6], [2.2, -.6], [-1.1, -2.5], [1.1, -2.5], [-1.1, 1.8], [1.1, 1.8], [0, -4]].map(([a, b]) => `<circle cx="${x2 - 1 + a}" cy="${y - 2 + b}" r="1.45"/>`).join('')}<circle cx="${x2 - 2.6}" cy="${y - 3.2}" r=".5" fill="#FFFFFF" fill-opacity=".5"/></g>`;
    case 'pineapple': return `<g><path d="M${x2 + 2} ${y - 7}l-3.4 -6.4M${x2 + 2} ${y - 7}l0 -7.4M${x2 + 2} ${y - 7}l3.4 -6.4" stroke="#4E9A3A" stroke-width="1.5" stroke-linecap="round"/><path d="M${x2 - 5.5} ${y + 1}L${x2 + 7.5} ${y + 1}L${x2 + 2} ${y - 7.5}Z" fill="#F2C94C" stroke="#C99A2A" stroke-width=".6" stroke-linejoin="round"/><line x1="${x2 - 5.5}" y1="${y + 1}" x2="${x2 + 7.5}" y2="${y + 1}" stroke="#A8782A" stroke-width="1.6"/></g>`;
    case 'celery': return `<g><line x1="${x2 - 7}" y1="${lt + 18}" x2="${x2 + 2}" y2="${y - 10}" stroke="#9CCB6A" stroke-width="3.2" stroke-linecap="round"/><line x1="${x2 - 6.6}" y1="${lt + 17}" x2="${x2 + 1.8}" y2="${y - 9}" stroke="#D2EBAE" stroke-width=".9"/><g fill="#5DA03E"><ellipse cx="${x2 + .5}" cy="${y - 13}" rx="1.6" ry="2.6" transform="rotate(-25 ${x2 + .5} ${y - 13})"/><ellipse cx="${x2 + 4}" cy="${y - 12}" rx="1.6" ry="2.6" transform="rotate(30 ${x2 + 4} ${y - 12})"/><ellipse cx="${x2 + 2.4}" cy="${y - 15}" rx="1.4" ry="2.3"/></g></g>`;
  }
  return '';
}
function rimSVG(rim, G) {
  if (!rim) return '';
  const key = isRimKey(rim), [x1, y, x2] = G.rim, end = key && rim.includes('moitie') ? (x1 + x2) / 2 : x2, col = !key ? '#C98A4B' : rim.startsWith('sel') ? '#FFFFFF' : '#F6E7B8';
  const row = (dy, off) => `<line x1="${x1 + .6}" y1="${y + dy}" x2="${end}" y2="${y + dy}" stroke="#A9A291" stroke-width="2.9" stroke-linecap="round" stroke-dasharray=".01 1.6" stroke-dashoffset="${off}"/><line x1="${x1 + .6}" y1="${y + dy}" x2="${end}" y2="${y + dy}" stroke="${col}" stroke-width="2.1" stroke-linecap="round" stroke-dasharray=".01 1.6" stroke-dashoffset="${off}"/>`;
  return row(-.5, 0) + row(1.1, .8);
}
function glassSVG(g, color, garn, rim) {
  const G = GLASS[g] || GLASS['Coupe'], ln = (a, w) => `<line x1="${a[0]}" y1="${a[1]}" x2="${a[2]}" y2="${a[3]}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`;
  let s = `<svg class="glass" viewBox="-6 -14 72 94" aria-hidden="true"><path d="${G.l}" fill="${color}"/>`;
  if (G.ice) s += `<rect x="${G.ice[0]}" y="${G.ice[1]}" width="${G.ice[2]}" height="${G.ice[3]}" rx="2" fill="#FFFFFF" fill-opacity=".28" stroke="#FFFFFF" stroke-opacity=".5"/>`;
  if (garn === 'olive' || garn === 'celery') s += garnSVG(garn, G);
  s += `<path d="${G.o}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (G.stem) s += ln(G.stem, 1.6); if (G.base) s += ln(G.base, 1.8); if (G.thick) s += ln(G.thick, 3.2);
  if (G.handle) s += `<path d="${G.handle}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`;
  s += rimSVG(rim, G);
  if (garn && garn !== 'olive' && garn !== 'celery') s += garnSVG(garn, G);
  return s + '</svg>';
}
function garnIcon(key) {
  if (!key) return `<svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="8" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".45"/><line x1="9.5" y1="20.5" x2="20.5" y2="9.5" stroke="currentColor" stroke-width="1.4" opacity=".45"/></svg>`;
  const G = { rim: [26, 28, 38], lt: 27 };
  return `<svg viewBox="26.5 13 21 23" aria-hidden="true"><line x1="27" y1="28" x2="43" y2="28" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity=".35"/>${garnSVG(key, G)}</svg>`;
}
/* Ligne d'ingrédient : étiquette « Facultatif » bien visible, et lien direct vers la préparation maison
   (son nom n'est ajouté que s'il diffère de celui de l'ingrédient, souvent identique). */
const DICE_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px"><rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor"/><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/></svg>';
const OPT_TAG = '<span class="opt-tag">Facultatif</span>';
const homeLink = (prepId, ingId) => {
  const pn = prepName(prepId), same = norm(pn) === norm(ingName(ingId));
  return `<button type="button" class="ing-link" data-act="open-prep" data-id="${esc(prepId)}">À faire maison${same ? '' : ' : ' + esc(pn)}</button>`;
};
/* Proportions des photos du catalogue déjà chargées : une vue reconstruite (retour en arrière…) les reçoit dès le départ,
   sinon l'image s'afficherait un instant avec le cadrage par défaut avant son évènement « load ». */
const PHOTO_R = new Map();
const visual = r => { const src = okPhoto(r.photo) || reviewSrc(r); if (!src) return glassSVG(r.glass, okColor(r.color), r.garn, r.rim);
  const k = PHOTO_R.get(src);
  const st = [k ? `--r:${k}` : '', +r.photoPx ? `--px:${+r.photoPx}` : '', +r.photoPy ? `--py:${+r.photoPy}` : ''].filter(Boolean).join(';');
  return `<img src="${src}" data-rid="${esc(r.id)}" alt="" loading="lazy" decoding="async"${st ? ` style="${st}"` : ''}>`; };
/* Proportions réelles de chaque photo affichée (voir « Photos » dans app.css) : sert au cadrage paysage / portrait des photos en croix. */
document.addEventListener('load', e => {
  const i = e.target; if (!i || i.tagName !== 'IMG' || !i.naturalHeight) return;
  const k = (i.naturalWidth / i.naturalHeight).toFixed(4); i.style.setProperty('--r', k);
  const src = i.getAttribute('src'); if (src && src.startsWith('photos/')) PHOTO_R.set(src, k);
}, true);
/* Photo introuvable (fichier retiré de la version publique, ou hors ligne sans que la photo ait été mise en cache) : retour à l'illustration du verre. */
document.addEventListener('error', e => {
  const i = e.target; if (!i || i.tagName !== 'IMG' || !i.dataset || !i.dataset.rid) return;
  const r = S.recipes.find(x => x.id === i.dataset.rid); if (!r) return;
  i.insertAdjacentHTML('afterend', glassSVG(r.glass, okColor(r.color), r.garn, r.rim)); i.remove();
}, true);

/* ---------- disponibilité, substitutions, dosage ---------- */
// Un remplaçant est soit un identifiant (même dosage), soit { id, qty, unit } (autre dosage).
const altId = a => typeof a === 'string' ? a : a.id;
const altTxt = (a, k) => typeof a === 'string' || !a.qty ? ingName(altId(a)) : `${fmtQty(a, k)} ${rowName(a)}`;
function rowStatusBase(row, owned) {
  if (owned.has(row.id)) return { st: 'ok' };
  for (const a of (row.alts || [])) if (owned.has(altId(a))) return { st: 'sub', by: altId(a) };
  if (row.sub) { const cat = S.ings[row.id] && S.ings[row.id].cat; for (const o of owned) if (o !== row.id && S.ings[o] && S.ings[o].cat === cat) return { st: 'sub', by: o }; }
  return { st: row.opt ? 'opt' : 'miss' };
}
/* Préparations maison réalisables avec le bar : un ingrédient manquant qu'une préparation sait produire
   (« Ingrédient obtenu ») n'est plus manquant, il est à faire maison. */
const _homeCache = new WeakMap();
function homeMap(owned) {
  let m = _homeCache.get(owned); if (m) return m;
  m = new Map();
  (S.preps || []).forEach(p => { if (p.makes && !m.has(p.makes) && p.ings.length && p.ings.every(row => rowStatusBase(row, owned).st !== 'miss')) m.set(p.makes, p); });
  _homeCache.set(owned, m); return m;
}
function homeFor(row, owned) {
  const m = homeMap(owned); if (!m.size) return null;
  const ids = [row.id, ...(row.alts || []).map(altId)];
  for (const id of ids) if (m.has(id)) return m.get(id);
  if (row.sub) { const cat = S.ings[row.id] && S.ings[row.id].cat; for (const [id, p] of m) if (S.ings[id] && S.ings[id].cat === cat) return p; }
  return null;
}
function rowStatus(row, owned) {
  const b = rowStatusBase(row, owned);
  if (b.st === 'miss') { const h = homeFor(row, owned); if (h) return { st: 'home', prep: h.id }; }
  return b;
}
function analyze(r, owned) {
  const miss = [], home = []; let subs = 0;
  const rows = r.ings.map(row => { const s = rowStatus(row, owned); if (s.st === 'miss') miss.push(row.id); if (s.st === 'sub') subs++; if (s.st === 'home' && !home.includes(s.prep)) home.push(s.prep); return s; });
  return { rows, miss, subs, home };
}
const prepName = id => { const p = S.preps.find(x => x.id === id); return p ? p.name : id; }
/* Recherche par ingrédient : l'ingrédient lui-même, un équivalent du même groupe, ou un remplaçant prévu. */
function ingMatch(r, id) {
  /* La recette contient l'ingrédient, un ingrédient du même groupe de substitution (Gin London dry ↔ Gin Plymouth),
     ou le propose en remplacement. Le groupe doit être identique : « Gin » ne rapproche ni « Gingembre » ni « Ginger beer »,
     « Eau gazeuse » ne rapproche pas « Eau » (plate), « Crème » ne rapproche pas « Crème de cacao ». */
  const cat = norm(S.ings[id] && S.ings[id].cat);
  return r.ings.some(x => x.id === id || (!!cat && S.ings[x.id] && norm(S.ings[x.id].cat) === cat) || (x.alts || []).some(a => altId(a) === id));
}
function resolveIng(txt) {
  const k = norm(txt); if (!k) return null;
  const exact = findIng(txt); if (exact) return exact;
  const ids = Object.keys(S.ings).filter(id => norm(S.ings[id].name).includes(k));
  return ids.length === 1 ? ids[0] : (ids.find(id => norm(S.ings[id].name).startsWith(k)) || ids[0] || null);
}
function addFilterIng() {
  const inp = $('#f-ing-i'); if (!inp) return;
  const id = resolveIng(inp.value);
  if (!id) { toast('Ingrédient introuvable : choisir un nom dans la liste.'); return; }
  if (!UI.f.ings.includes(id)) UI.f.ings.push(id);
  renderCatalogue($('#view')); const n = $('#f-ing-i'); if (n) n.focus({ preventScroll: true });
}
/* Sans alcool : aucun ingrédient alcoolisé. */
const isNA = r => r.ings.every(i => !(S.ings[i.id] && +S.ings[i.id].abv));
/* Facile : peu d'ingrédients, pas de blanc d'œuf ni de blender. */
/* Niveau « Facile » : réglé dans la recette (r.easy, vrai ou faux) ; sans réglage, il se déduit des ingrédients.
   Automatique : jamais facile avec un blender ou un œuf ; sinon 4 ingrédients au plus quand tout se fait dans le verre, le pichet
   ou la casserole (sans shaker ni verre à mélange), 3 au plus pour les autres méthodes. L'eau et les ingrédients facultatifs ne comptent pas. */
const DIRECT = ['Dans le verre', 'Dans un pichet', 'À la casserole'];
function isEasy(r) {
  if (typeof r.easy === 'boolean') return r.easy;
  const main = r.ings.filter(i => !i.opt && !STAPLES.includes(i.id));
  if (r.method === 'Blender' || main.some(i => ['blanc-oeuf', 'jaune-oeuf'].includes(i.id))) return false;
  return DIRECT.includes(r.method) ? main.length <= 4 : main.length <= 3;
}
function origLabel(r) {
  if (r.hostOf) return r.hostOf; // recette de l'hôte d'une Zeste party
  if (r.ver) return 'Ma version';
  if (r.community) return r.author ? 'Création de ' + r.author : "Création d'un ancien membre"; // publiée pour tous (communaute.js)
  if (isZeste(r)) return 'Cocktail Zeste';
  if (r.origin === 'Original') return 'Original · ' + (r.by === 'other' ? (r.author || 'Autre barman') : 'Ma création');
  return r.source ? 'Classique · ' + r.source : 'Classique';
}
function statusPill(a) {
  if (!a.miss.length) return a.home.length ? ['sub', 'Avec préparation maison'] : a.subs ? ['sub', 'Avec substitut'] : ['ok', 'Réalisable'];
  return a.miss.length === 1 ? ['one', 'Manque 1'] : ['many', `Manque ${a.miss.length}`];
}
/* Force (0 à 5) estimée d'après le degré, quand tous les ingrédients ont un degré connu : simple suggestion, la force reste modifiable.
   Seuils calés sur les forces saisies à la main dans le catalogue : < 0,5 % → 0 ; < 7 → 1 ; < 13 → 2 ; < 19 → 3 ; < 28 → 4 ; sinon 5. */
const FORCE_TH = [7, 13, 19, 28];
function autoForce(r, ings) {
  ings = ings || S.ings;
  if (!r.ings.length || r.ings.some(row => !ings[row.id] || !Number.isFinite(+ings[row.id].abv))) return null;
  const a = estAbv(r, ings, true); if (a == null) return null;
  return a < .5 ? 0 : 1 + FORCE_TH.filter(t => a >= t).length;
}
function estAbv(r, ings, raw, fillMl) {
  ings = ings || S.ings;
  let alc = 0, vol = 0; const fills = [];
  r.ings.forEach(row => {
    if (row.unit === 'à compléter') { fills.push(row); return; }
    const f = ML[row.unit]; if (f == null) return; const ml = qMid(row) * f, i = ings[row.id]; vol += ml; alc += ml * ((i && +i.abv) || 0) / 100;
  });
  if (fills.length) {
    // Le reste du verre est partagé entre les ingrédients « à compléter » (souvent un seul).
    const each = Math.max(FILL_MIN, (fillMl || GLASS_FILL[r.glass] || 200) - vol) / fills.length;
    fills.forEach(row => { const i = ings[row.id]; vol += each; alc += each * ((i && +i.abv) || 0) / 100; });
  }
  if (!vol) return null;
  const d = DIL[r.method] != null ? DIL[r.method] : .15, v = alc / (vol * (1 + d)) * 100;
  return raw ? v : Math.round(v);
}
// Unités américaines saisies dans le formulaire : converties en ml à l'enregistrement (1 oz = 30 ml, 1 cup = 240 ml, arrondi à 5 ml).
function usToMl(q, unit) { const ml = q * (unit === 'cup' ? 240 : 30); return ml >= 20 ? Math.round(ml / 5) * 5 : Math.round(ml); }
// Fractions usuelles des recettes américaines : ⅛ ¼ ⅓ ½ ⅔ ¾ (à la plus proche).
const FRACS = [[0, ''], [1 / 8, '⅛'], [1 / 4, '¼'], [1 / 3, '⅓'], [1 / 2, '½'], [2 / 3, '⅔'], [3 / 4, '¾'], [1, '']];
function fmtFrac(x) {
  let w = Math.floor(x); const f = x - w;
  const best = FRACS.reduce((m, c) => Math.abs(c[0] - f) < Math.abs(m[0] - f) ? c : m);
  if (best[0] === 1) w += 1;
  return w ? (best[1] && best[0] < 1 ? `${w} ${best[1]}` : `${w}`) : (best[1] && best[0] < 1 ? best[1] : '0');
}
const fmtCup = fmtFrac, fmtOz = fmtFrac;
/* Fourchette : row.qty2 (> qty) donne la quantité maximale, ex. « 3 à 6 dashs ». */
const hasRange = row => row.unit !== 'à compléter' && +row.qty2 > +row.qty && +row.qty > 0;
const qMid = row => hasRange(row) ? (+row.qty + +row.qty2) / 2 : (+row.qty || 0);
const qMax = row => hasRange(row) ? +row.qty2 : (+row.qty || 0);
function fmtQty(row, k) {
  if (hasRange(row)) {
    const a = fmtQty({ ...row, qty2: 0 }, k), b = fmtQty({ ...row, qty: row.qty2, qty2: 0 }, k);
    const sp = t => { const i = t.search(/[A-Za-zÀ-ÿ]/); return i < 0 ? [t, ''] : [t.slice(0, i).trim(), t.slice(i)]; };
    const [na, ua] = sp(a), [nb, ub] = sp(b), base = u => u.replace(/(es|s)$/, '');
    return base(ua) === base(ub) ? `${na} à ${nb} ${ub}`.trim() : `${a} à ${b}`;
  }
  let q = (+row.qty || 0) * (k || 1);
  /* Volume réglé librement (carafe, pichet) : arrondi à ce qui se mesure, pas de « 438,75 mL ». */
  if (k && k !== Math.round(k) && q) {
    const ml = row.unit === 'cl' ? q * 10 : q, st = (v, s) => Math.max(s, Math.round(v / s) * s);
    if (row.unit === 'ml' || row.unit === 'cl') { const m = st(ml, ml < 15 ? 2.5 : ml < 100 ? 5 : ml < 1000 ? 10 : 50); q = row.unit === 'cl' ? m / 10 : m; }
    else if (row.unit === 'g') q = st(q, q < 20 ? 1 : q < 200 ? 5 : 10);
    else if (row.unit === ZEST) q = Math.max(1, Math.round(q)); // un Zeste ne se coupe pas en deux
    else if (row.unit !== 'à compléter') q = st(q, q < 3 ? .5 : 1); // 30 feuilles, pas 30,5
  }
  if (row.unit === 'à compléter') return 'Compléter';
  if (row.unit === 'ml' || row.unit === 'cl') {
    const ml = row.unit === 'cl' ? q * 10 : q;
    if (S.unit === 'cl') return ml >= 1000 ? fr(ml / 1000) + ' L' : fr(ml / 10) + ' cL';
    if (S.unit === 'oz') { const oz = ml / 29.574; if (oz >= 8) { const c = oz / 8; return fmtCup(c) + (c >= 1.0625 ? ' cups' : ' cup'); } return fmtOz(oz) + ' oz'; }
    return ml >= 1000 ? fr(ml / 1000) + ' L' : fr(ml) + ' mL';
  }
  if (!row.unit) return fr(q); // sans unité : « 2 » concombre, « 1 » citron
  const u = UNIT_LBL[row.unit] || row.unit;
  return fr(q) + ' ' + (PLURAL_UNITS.includes(row.unit) ? plural(q, u) : u);
}
const starsHTML = n => `<span class="stars" aria-label="${fmtRating(n)} sur 5"><span class="s-bg">★★★★★</span><span class="s-fg" style="width:${n / 5 * 100}%">★★★★★</span></span>`;
const tfActive = ([a, b]) => a > 0 || b < 5;
const tfText = ([a, b]) => a === 0 && b === 5 ? 'Tous' : a === b ? `= ${a}` : a === 0 ? `≤ ${b}` : b === 5 ? `≥ ${a}` : `${a} à ${b}`;
const filterCount = () => ['method', 'glass', 'tag', 'origin', 'level', 'base', 'alc'].filter(k => UI.f[k]).length + (UI.f.ings.length ? 1 : 0) + TASTE.filter(([k]) => tfActive(UI.f.tf[k])).length;

let toastT, noteT = null;
/* Message en bas de l'écran. act : { label, fn } ajoute un bouton (« Annuler », « Pas encore ouvert »…), et le message reste plus longtemps. */
function toast(msg, act) {
  const t = $('#toast'); t.textContent = msg;
  if (act) { const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-b'; b.textContent = act.label; b.onclick = () => { clearTimeout(toastT); t.hidden = true; act.fn(); }; t.append(' ', b); }
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, act ? 6000 : 2600);
}
function noteHint(n) { const d = n && n.at && n.text ? ' · Modifié le ' + new Date(n.at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : ''; return (n && n.pub ? "Public : visible par les invités d'une Zeste party, et plus tard par la communauté." : 'Privé : visible seulement depuis ce compte, jamais partagé.') + d; }
function autosize(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 2) + 'px'; }
function flushNote() { if (noteT) { clearTimeout(noteT); noteT = null; save(); } }
function lockScroll() { document.body.classList.add('locked'); }
function unlockScroll() { if (!sheetState && $('#crop').hidden && $('#pick').hidden && $('#share').hidden) document.body.classList.remove('locked'); }

/* ---------- vues ---------- */
/* Mention de santé publique, Mentions légales et Confidentialité, en bas de chaque écran. */
const LEGAL_VIEWS = ['about', 'privacy', 'terms'];
// Écrans rangés sous Données : sans la lentille d'une party ni le bas de page.
const DATA_VIEWS = [...LEGAL_VIEWS, 'mod'];
const legalHTML = () => `<p class="legal">L'abus d'alcool est dangereux pour la santé. À consommer avec modération.<br><button type="button" class="btn link small" data-act="view" data-v="about">Mentions légales</button> · <button type="button" class="btn link small" data-act="view" data-v="privacy">Confidentialité</button> · <button type="button" class="btn link small" data-act="view" data-v="terms">Conditions d'utilisation</button></p>`;
function render() {
  if (['data', 'shop', ...DATA_VIEWS].includes(UI.view)) partyExitLens(); // données de l'appareil seulement
  const cur = DATA_VIEWS.includes(UI.view) ? 'data' : UI.view;
  document.querySelectorAll('[data-act="view"][data-v]').forEach(b => { const on = b.dataset.v === cur; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  const m = $('#view');
  // Les rangées horizontales de l'accueil gardent leur position de défilement d'un affichage à l'autre.
  const rows = {}; m.querySelectorAll('.hrow[data-row]').forEach(el => rows[el.dataset.row] = el.scrollLeft);
  if (UI.view === 'home') { if (partyLens()) renderPartyHome(m); else renderHome(m); m.querySelectorAll('.hrow[data-row]').forEach(el => { if (rows[el.dataset.row]) el.scrollLeft = rows[el.dataset.row]; }); }
  else if (UI.view === 'catalogue') renderCatalogue(m);
  else if (UI.view === 'bar') { if (partyLens()) renderPartyBar(m); else renderBar(m); }
  else if (UI.view === 'lists') renderLists(m);
  else if (UI.view === 'shop') renderShop(m);
  else if (UI.view === 'about') renderAbout(m);
  else if (UI.view === 'privacy') renderPrivacy(m);
  else if (UI.view === 'terms') renderTerms(m);
  else if (UI.view === 'mod') renderMod(m);
  else renderData(m);
  if (!DATA_VIEWS.includes(UI.view)) m.insertAdjacentHTML('beforeend', legalHTML());
  { const pb = partyBannerHTML(); if (pb && !['data', 'shop', ...DATA_VIEWS].includes(UI.view)) m.insertAdjacentHTML('afterbegin', pb); }
  updateShopBadge(); partyBadge(); cmBadge(); audScreen();
}

const SEARCH_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
function renderCatalogue(m) {
  const own = ownedSet(), all = S.recipes.map(r => analyze(r, own));
  const nOk = all.filter(a => !a.miss.length).length, nOne = all.filter(a => a.miss.length === 1).length;
  const tags = normTags(S.recipes.flatMap(r => r.tags));
  const nf = filterCount();
  m.innerHTML = `
  ${moveBanner()}
  <h1 class="view">Catalogue</h1>
  ${tipFilters()}
  <div class="cat-layout">
    <aside class="filters${UI.filtersOpen ? '' : ' closed'}" aria-label="Filtres">
      <div class="fhead"><h2>Filtres</h2><div class="row-btns"><button class="btn small ghost" data-act="clear-filters" id="f-clear" style="visibility:${nf ? 'visible' : 'hidden'}">Effacer</button><button class="btn small ghost fclose" data-act="toggle-filters">Fermer</button></div></div>
      <div class="field"><span>Ingrédients</span>
        <div class="ed-chips">${UI.f.ings.map(id => `<span class="ed-chip">${esc(ingName(id))}<button type="button" data-act="f-ing-rm" data-id="${esc(id)}" aria-label="Retirer ${esc(ingName(id))}">×</button></span>`).join('')}</div>
        <div class="ed-add"><input type="text" id="f-ing-i" aria-label="Ajouter un ingrédient au filtre" list="dl-fing" placeholder="ex. Gin, citron vert…" autocomplete="off"><button type="button" class="btn small" data-act="f-ing-add">Ajouter</button></div>
        <datalist id="dl-fing">${[...new Set(S.recipes.flatMap(r => r.ings.map(i => i.id)))].filter(id => S.ings[id]).map(ingName).sort((a, b) => a.localeCompare(b, 'fr')).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
        ${UI.f.ings.length > 1 ? `<div class="seg mini" role="group" aria-label="Combinaison" style="align-self:flex-start">${[['all', 'Tous ces ingrédients'], ['any', 'Au moins un']].map(([v, l]) => `<button type="button" data-act="f-ing-mode" data-v="${v}" class="${UI.f.ingMode === v ? 'on' : ''}" aria-pressed="${UI.f.ingMode === v}">${l}</button>`).join('')}</div>` : ''}
        <p class="hint">Les équivalents comptent aussi : chercher le Cointreau trouve les recettes au triple sec.</p>
      </div>
      <div class="tf"><h3 class="lbl">Profil de goût</h3>
        <p class="hint">Chaque cocktail est noté de 0 à 5 sur chaque goût. Il suffit de régler l'intervalle voulu, par exemple Force de 0 à 2 et Astringent de 4 à 5.</p>
        ${TASTE.map(([k, l]) => { const [a, b] = UI.f.tf[k]; return `<div class="tf-row${tfActive([a, b]) ? ' active' : ''}" data-k="${k}"><span>${l}</span><div class="dual" style="--a:${a};--b:${b}"><span class="fill"></span><input type="range" class="dr" data-k="${k}" data-e="0" min="0" max="5" step="1" value="${a}" aria-label="${l} minimum"><input type="range" class="dr" data-k="${k}" data-e="1" min="0" max="5" step="1" value="${b}" aria-label="${l} maximum"></div><span class="tv">${tfText([a, b])}</span></div>`; }).join('')}
      </div>
      <label class="field" for="cf-alc"><span>Alcool</span><select id="cf-alc">${opts([['', 'Avec et sans alcool'], ['na', 'Sans alcool'], ['alc', 'Avec alcool']], UI.f.alc)}</select></label>
      <label class="field" for="cf-base"><span>Alcool de base</span><select id="cf-base">${opts([['', 'Tous'], ...FAMILIES[0].subs.map(x => [x, x])], UI.f.base)}</select></label>
      <label class="field" for="cf-level"><span>Niveau</span><select id="cf-level">${opts([['', 'Tous'], ['easy', 'Facile : peu d’ingrédients, sans technique']], UI.f.level)}</select></label>
      <label class="field" for="cf-origin"><span>Origine</span><select id="cf-origin">${opts(ORIGIN_F, UI.f.origin)}</select></label>
      <label class="field" for="cf-method"><span>Méthode</span><select id="cf-method">${opts([['', 'Toutes'], ...METHODS.map(x => [x, x])], UI.f.method)}</select></label>
      <label class="field" for="cf-glass"><span>Verre</span><select id="cf-glass">${opts([['', 'Tous'], ...GLASSES.map(x => [x, x])], UI.f.glass)}</select></label>
      <label class="field" for="cf-tag"><span>Mood / tag</span><select id="cf-tag">${opts([['', 'Tous'], ...tags.map(x => [x, x])], UI.f.tag)}</select></label>
    </aside>
    <div class="cat-main">
      <div class="cat-search"><label class="search" for="cf-q">${SEARCH_ICON}<input id="cf-q" type="search" placeholder="Nom, barman, ingrédient, tag…" value="${esc(UI.q)}" autocomplete="off"></label></div>
      <div class="seg seg-avail" role="group" aria-label="Disponibilité">${[['all', 'Tous', all.length], ['ok', 'Réalisables', nOk], ['one', 'Manque 1', nOne]].map(([v, l, n]) => `<button data-act="avail" data-v="${v}" class="${UI.avail === v ? 'on' : ''}" aria-pressed="${UI.avail === v}">${l}<span class="n">${n}</span></button>`).join('')}</div>
      <div class="ctl-row">
        <button class="btn small btn-filters" data-act="toggle-filters" aria-expanded="${UI.filtersOpen}">Filtres<span id="nf-badge">${nf ? ` · ${nf}` : ''}</span></button>
        <button class="btn small" data-act="random" title="Ouvrir une recette au hasard parmi les résultats affichés (tous, ou seulement les réalisables)">${DICE_ICON} Au hasard</button>
        <label class="sort" for="cf-sort">Trier par <select id="cf-sort">${opts([['name', 'Nom'], ['rating', 'Ma note'], ['ready', 'Le plus faisable'], ['recent', 'Ajout récent']], UI.sort)}</select></label>
      </div>
      ${UI.f.ings.length ? `<div class="chips f-active"><span class="hint">${UI.f.ings.length > 1 ? (UI.f.ingMode === 'all' ? 'Avec tous ces ingrédients :' : 'Avec au moins un de :') : 'Avec :'}</span>${UI.f.ings.map(id => `<button class="chip on" data-act="f-ing-rm" data-id="${esc(id)}" aria-label="Retirer ${esc(ingName(id))}">${esc(ingName(id))} ×</button>`).join('')}</div>` : ''}
      <div id="results" class="grid"></div>
    </div>
  </div>`;
  renderResults();
}
function refreshFilterBadge() {
  const nf = filterCount(), b = $('#nf-badge'), c = $('#f-clear');
  if (b) b.textContent = nf ? ` · ${nf}` : ''; if (c) c.style.visibility = nf ? 'visible' : 'hidden';
}
/* Mots d'une recherche ou d'un texte : sans accents ni majuscules, coupés à la ponctuation ; les lettres élidées (d', l', j'…) sont retirées,
   pour que « jus d'o » se lise « jus o » et corresponde à « Jus d'orange » (lu « jus orange »). */
const searchToks = s => norm(s).replace(/(^|[^a-z0-9])[a-z]['’‘`]/g, '$1 ').split(/[^a-z0-9]+/).filter(Boolean);
const PHRASE_LINKS = ['de', 'du', 'des', 'a', 'au', 'aux', 'la', 'le', 'les', 'en'];
const isPhraseQuery = q => { const w = searchToks(q); return w.length > 1 && (/(^|[^a-z0-9])[a-z]['’‘`]/.test(norm(q)) || w.slice(0, -1).some(x => PHRASE_LINKS.includes(x))); };
/* Les mots q se suivent dans t, chacun au début d'un mot de t. */
const phraseIn = (t, q) => { for (let i = 0; i + q.length <= t.length; i++) if (q.every((w, k) => t[i + k].startsWith(w))) return true; return false; };
const SEARCH_TIERS = ['', "Dans l'auteur ou la source", 'Dans les ingrédients', 'Ailleurs (tags, garniture, notes…)'];
/* Recherche validée (touche Entrée ou « Rechercher » du clavier) qui vise un ingrédient : il passe dans le filtre des ingrédients
   (plus complet : il compte aussi les remplacements) et la recherche est vidée. Voir les conditions ci-dessous. */
function searchToIngFilter() {
  const words = searchToks(UI.q), res = (UI.lastResults || []).map(id => S.recipes.find(r => r.id === id)).filter(Boolean);
  if (!words.length || !res.length) return false;
  const used = [...new Set(S.recipes.flatMap(r => r.ings.map(i => i.id)))].filter(id => S.ings[id] && !UI.f.ings.includes(id));
  /* Ingrédient visé : son nom contient l'expression cherchée. S'il y en a plusieurs : le nom exact, sinon le seul dont le nom
     contient les mots entiers (« gin » vise un « Gin … », pas « Gingembre »), sinon le nom le plus court s'il est seul de sa longueur. */
  const cand = used.map(id => ({ id, t: searchToks(ingName(id)) })).filter(c => phraseIn(c.t, words)).sort((a, b) => a.t.length - b.t.length);
  const whole = cand.filter(c => c.t.some((x, i) => words.every((w, k) => c.t[i + k] === w)));
  const pick = l => l.length === 1 || (l.length > 1 && l[0].t.length < l[1].t.length) ? l[0].id : null;
  const exact = cand.filter(c => c.t.join(' ') === words.join(' '));
  const id = exact.length === 1 ? exact[0].id : whole.length ? pick(whole) : pick(cand); if (!id) return false;
  /* Le filtre ne doit rien faire perdre : toutes les recettes trouvées (par leur nom, leur source, leurs ingrédients…)
     doivent contenir cet ingrédient ou un de ses remplaçants. Ainsi « limoncello » passe en filtre : le Limoncello Spritz en contient. */
  if (!res.every(r => ingMatch(r, id))) return false;
  UI.f.ings.push(id); UI.q = '';
  const inp = $('#cf-q'); if (inp) inp.blur();
  renderCatalogue($('#view')); toast(`« ${ingName(id)} » ajouté au filtre des ingrédients`);
  return true;
}
function renderResults() {
  const el = $('#results'); if (!el) return;
  const own = ownedSet(), words = searchToks(UI.q), F = UI.f;
  let list = S.recipes.map(r => ({ r, a: analyze(r, own) })).filter(({ r, a }) => {
    if (UI.avail === 'ok' && a.miss.length) return false;
    if (UI.avail === 'one' && a.miss.length !== 1) return false;
    if (F.method && r.method !== F.method) return false;
    if (F.glass && r.glass !== F.glass) return false;
    if (F.tag && !r.tags.includes(F.tag)) return false;
    if (F.origin === 'classic' && r.origin !== 'Classique') return false;
    if (F.origin === 'mine' && !(r.origin === 'Original' && r.by !== 'other')) return false;
    if (F.origin === 'zeste' && !isZeste(r)) return false;
    if (F.origin === 'community' && !r.community) return false;
    if (F.origin === 'other' && !(r.origin === 'Original' && r.by === 'other' && !isZeste(r) && !r.community)) return false;
    if (F.level === 'easy' && !isEasy(r)) return false;
    if (F.alc === 'na' && !isNA(r)) return false;
    if (F.ings.length) { const hits = F.ings.map(id => ingMatch(r, id)); if (F.ingMode === 'any' ? !hits.some(Boolean) : !hits.every(Boolean)) return false; }
    if (F.alc === 'alc' && isNA(r)) return false;
    if (F.base && !r.ings.some(i => S.ings[i.id] && S.ings[i.id].fam === 'Spiritueux' && S.ings[i.id].sub === F.base)) return false;
    for (const [k] of TASTE) { if (!tfActive(F.tf[k])) continue; const v = r.flavor[k], [lo, hi] = F.tf[k]; if (v == null || v < lo || v > hi) return false; }
    if (words.length) {
      /* Recherche par début de mot (« co » ne trouve plus « cocktail » ni un « co » au milieu d'un mot), sans le nom du verre.
         Chaque mot cherché a un rang : 0 = dans le nom, 1 = dans l'auteur ou la source, 2 = dans un ingrédient, 3 = ailleurs (tags, garniture, notes…).
         Le rang de la recette est le pire de ses mots ; les résultats sont groupés par rang (cf. SEARCH_TIERS). */
      const toks = searchToks;
      const nameT = toks(r.name + ' ' + (r.subtitle || '')), ingTs = r.ings.map(i => toks((i.unit === ZEST ? 'zeste ' : '') + rowName(i))), ingT = ingTs.flat();
      const srcT = toks([r.author, r.source || ''].join(' '));
      const otherT = toks([isNA(r) ? 'sans alcool mocktail' : '', garnLabel(r), origLabel(r), r.method, ...r.tags, S.notes[r.id] ? S.notes[r.id].text : '', (parentOf(r) || {}).name || ''].join(' '));
      /* Rang de l'expression entière (mots qui se suivent, chacun pris en début de mot) et rang mot par mot. */
      const pt = phraseIn(nameT, words) ? 0 : phraseIn(srcT, words) ? 1 : ingTs.some(t => phraseIn(t, words)) ? 2 : phraseIn(otherT, words) ? 3 : -1;
      let wt = 0;
      for (const w of words) {
        const has = t => t.some(x => x.startsWith(w));
        const k = has(nameT) ? 0 : has(srcT) ? 1 : has(ingT) ? 2 : has(otherT) ? 3 : -1;
        if (k < 0) { wt = -1; break; }
        wt = Math.max(wt, k);
      }
      if (pt < 0 && wt < 0) return false;
      a._pt = pt; a._wt = wt;
    } else a._tier = 0;
    return true;
  });
  /* Mots liés par une apostrophe ou un petit mot (« jus d'o », « jus de citron ») : on cherche l'expression entière, et seules ces recettes
     restent si elle se trouve quelque part. Mots simplement juxtaposés (« gin citron ») : chacun peut être trouvé séparément. */
  if (words.length) {
    const phrase = isPhraseQuery(UI.q) && list.some(x => x.a._pt >= 0);
    list = list.filter(x => (phrase ? x.a._pt : x.a._wt) >= 0); list.forEach(x => { x.a._tier = phrase ? x.a._pt : x.a._wt; });
  }
  const byName = (x, y) => x.r.name.localeCompare(y.r.name, 'fr');
  if (words.length) { const by = list.slice().sort(UI.sort === 'rating' ? (x, y) => (S.ratings[y.r.id] || 0) - (S.ratings[x.r.id] || 0) || byName(x, y) : UI.sort === 'ready' ? (x, y) => x.a.miss.length - y.a.miss.length || byName(x, y) : UI.sort === 'recent' ? (x, y) => (y.r.created || 0) - (x.r.created || 0) || byName(x, y) : byName); list = by.sort((x, y) => x.a._tier - y.a._tier); }
  else if (UI.sort === 'rating') list.sort((x, y) => (S.ratings[y.r.id] || 0) - (S.ratings[x.r.id] || 0) || byName(x, y));
  else if (UI.sort === 'ready') list.sort((x, y) => x.a.miss.length - y.a.miss.length || byName(x, y));
  else if (UI.sort === 'recent') list.sort((x, y) => (y.r.created || 0) - (x.r.created || 0) || byName(x, y));
  else list.sort(byName);
  UI.lastResults = list.map(x => x.r.id); UI.lastTiers = words.length ? list.map(x => x.a._tier) : [];
  /* Recherche : un intertitre annonce chaque groupe (source, ingrédients, ailleurs) ; les résultats trouvés dans le nom viennent en tête, sans intertitre. */
  const seps = words.length;
  el.innerHTML = list.length ? list.map(({ r, a }, j) => {
    const [cls, txt] = statusPill(a), rt = S.ratings[r.id] || 0;
    const sep = seps && a._tier > 0 && (j === 0 || list[j - 1].a._tier !== a._tier) ? `<p class="res-sep"><span>${SEARCH_TIERS[a._tier]}</span></p>` : '';
    return sep + `<button class="card" data-act="open" data-id="${esc(r.id)}" style="--c:${okColor(r.color)}">
      <span class="cv">${visual(r)}<span class="pill ${cls}">${txt}</span></span>
      <span class="cb"><span class="cname">${esc(r.name)}</span>${r.subtitle ? `<span class="csub">${esc(r.subtitle)}</span>` : ''}<span class="cmeta">${esc(r.method)} · ${esc(r.glass)}</span>${parentOf(r) ? `<span class="cvar">${r.ver ? 'Ma version de' : 'Variante de'} ${esc(parentOf(r).name)}</span>` : ''}
      <span class="crow">${rt ? starsHTML(rt) : '<span class="unrated">Pas encore noté</span>'}${isNA(r) ? '<span class="otag">Sans alcool</span>' : r.origin === 'Original' ? `<span class="otag">${isZeste(r) ? 'Zeste' : r.by === 'other' ? 'Original' : 'Ma création'}</span>` : ''}</span></span></button>`;
  }).join('') : `<div class="empty"><p>Aucun cocktail ne correspond.</p><button class="btn small" data-act="clear-all">Tout réafficher</button></div>`;
}

/* ---------- accueil ---------- */
const fmtHour = d => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', ' h ');
/* L'heure affichée suit l'horloge ; au changement de moment de la journée, l'accueil se recompose. */
function tickClock() {
  if (UI.view !== 'home' || document.visibilityState !== 'visible') return;
  const now = new Date(), key = moment(hourOf(now)).key + (now.getHours() < 6 && !UI.lateOk ? '-late' : '');
  if (key !== UI.homeKey && !sheetState) { render(); return; }
  document.querySelectorAll('.now-h').forEach(el => el.textContent = fmtHour(now));
}
setInterval(tickClock, 10000);
document.addEventListener('visibilitychange', tickClock);
const SPIRITS = ['Gin', 'Rhum & cachaça', 'Whisky', 'Tequila & mezcal', 'Vodka', 'Brandy & cognac'];
const SPIRIT_LABEL = { 'Gin': 'Gin', 'Rhum & cachaça': 'Rhum', 'Whisky': 'Whisky', 'Tequila & mezcal': 'Tequila', 'Vodka': 'Vodka', 'Brandy & cognac': 'Cognac' };
function daySeed(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
/* Accueil : une recette avec une photo affichée a plus de chances de passer devant (tirage pondéré et graine du jour :
   l'ordre ne bouge pas d'un affichage à l'autre dans la journée). w = poids d'une recette avec photo, 1 pour les autres.
   Une recette sans photo garde sa chance : avec 3 recettes sur 10 en photo, w = 2 en met un peu moins de la moitié dans les premières
   cartes, et w = 10 donne une photo au cocktail du moment environ 8 fois sur 10 (tests/nouveautes/accueil-photos.mjs). */
const HOME_PIC = { row: 2, feat: 10 };
const hasPic = r => !!(okPhoto(r.photo) || reviewSrc(r));
function picShuffled(arr, seed, w) {
  let x = (seed ^ 0x9e3779b9) >>> 0 || 1;
  return arr.map(r => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; const u = ((x >>> 8) + 1) / 16777218; return { r, k: Math.pow(u, 1 / (hasPic(r) ? w : 1)) }; })
    .sort((a, b) => b.k - a.k).map(o => o.r);
}
/* Heure décimale (11 h 30 = 11.5) : le créneau du midi commence à la demie. */
const hourOf = d => d.getHours() + d.getMinutes() / 60;
function moment(h) {
  const hasTag = (r, t) => t.some(x => r.tags.includes(x));
  const light = r => r.flavor.fo == null || r.flavor.fo <= 2;
  if (h >= 6 && h < 11.5) return { key: 'matin', title: 'Ce matin', lead: 'Des recettes de brunch, légères et fruitées.', pick: r => hasTag(r, ['Brunch']) || (hasTag(r, ['Fruité']) && light(r)) };
  if (h >= 11.5 && h < 14) return { key: 'midi', title: 'Ce midi', lead: 'Des verres légers pour ouvrir l’appétit avant le déjeuner.', pick: r => hasTag(r, ['Apéritif', 'Brunch', 'Pétillant']) && light(r) };
  if (h >= 14 && h < 17) return { key: 'aprem', title: 'Cet après-midi', lead: 'Des verres frais et peu alcoolisés pour la journée.', pick: r => hasTag(r, ['Rafraîchissant', 'Estival', 'Pétillant']) && light(r) };
  if (h >= 17 && h < 21) return { key: 'apero', title: 'L’heure de l’apéro', lead: 'Amers, bulles et spritz pour ouvrir l’appétit.', pick: r => hasTag(r, ['Apéritif']) };
  if (h >= 21 && h < 24) return { key: 'soiree', title: 'Ce soir', lead: 'Des classiques pour la soirée et la fin de repas.', pick: r => hasTag(r, ['Festif', 'Digestif', 'Tiki', 'Fin de soirée']) };
  return { key: 'nuit', title: 'Fin de soirée', lead: 'À cette heure, plutôt sans alcool.', pick: r => isNA(r) };
}
function hcard(r, sub) {
  return `<button class="hcard" data-act="open" data-id="${esc(r.id)}" style="--c:${okColor(r.color)}"><span class="cv">${visual(r)}${isNA(r) ? '<span class="na-pill">Sans alcool</span>' : ''}</span><span class="hname">${esc(r.name)}</span>${sub ? `<span class="hsub">${esc(sub)}</span>` : ''}</button>`;
}
const hrow = (title, items, more) => items.length ? `<section class="hsec"><div class="shead"><h2>${title}</h2>${more || ''}</div><div class="hrow" data-row="${esc(title)}">${items.join('')}</div></section>` : '';
function renderHome(m) {
  const now = new Date(), h = now.getHours(), M = moment(hourOf(now)), own = ownedSet(), seed = daySeed(now.toDateString() + M.key);
  const an = new Map(S.recipes.map(r => [r.id, analyze(r, own)]));
  const ok = r => !an.get(r.id).miss.length;
  const pool = S.recipes.filter(M.pick);
  /* Cocktail du moment : d'abord un réalisable, et parmi eux une photo pèse beaucoup (HOME_PIC.feat) ; rangées : un peu (HOME_PIC.row). */
  const tier = list => { const f = picShuffled(list, seed + 7, HOME_PIC.feat)[0]; return f ? [f, ...picShuffled(list.filter(r => r !== f), seed, HOME_PIC.row)] : []; };
  const okPool = pool.filter(ok), picks = okPool.length ? [...tier(okPool), ...picShuffled(pool.filter(r => !ok(r)), seed, HOME_PIC.row)] : tier(pool);
  const feat = picks[0];
  const late = (h < 6) && !UI.lateOk;
  const ready = picShuffled(S.recipes.filter(ok), seed, HOME_PIC.row).sort((a, b) => (S.ratings[b.id] || 0) - (S.ratings[a.id] || 0));
  const naList = picShuffled(S.recipes.filter(isNA), seed, HOME_PIC.row);
  const near = picShuffled(S.recipes.filter(r => an.get(r.id).miss.length === 1), seed, HOME_PIC.row);
  const bc = findColl('grandes-quantites'), batch = bc ? collRecipes(bc) : [];
  const seen = Object.entries(S.views || {}).sort((a, b) => b[1].t - a[1].t).map(([id]) => S.recipes.find(r => r.id === id)).filter(Boolean);
  const top = S.recipes.filter(r => S.ratings[r.id]).sort((a, b) => S.ratings[b.id] - S.ratings[a.id] || a.name.localeCompare(b.name, 'fr'));
  const tags = Object.entries(S.recipes.reduce((o, r) => { r.tags.forEach(t => o[t] = (o[t] || 0) + 1); return o; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 12).map(x => x[0]);
  const hour = fmtHour(now);
  UI.homeKey = M.key + (late ? '-late' : '');
  const abv = feat ? estAbv(feat) : null;
  m.innerHTML = `
  ${late ? `<div class="late" role="note"><div><b>Il est <span class="now-h">${esc(hour)}</span>.</b> Un verre d’eau entre deux cocktails, et pas de volant ce soir. Besoin d’en parler ? Alcool Info Service répond au <b>0 980 980 930</b> de 8 h à 23 h, tous les jours (appel anonyme et non surtaxé). En dehors de ces horaires, leur site propose questions-réponses et forums : <a href="https://www.alcool-info-service.fr" target="_blank" rel="noopener">alcool-info-service.fr</a>, rubrique « En parler ».</div><button class="btn small" data-act="late-ok">Compris</button></div>` : ''}
  ${!S.owned.length ? `<div class="note-banner"><p><b>Le bar est vide.</b> Avec ses bouteilles, l'accueil montre ce qui est réalisable.</p><button class="btn small primary" data-act="go-bar">Remplir le bar</button></div>` : ''}
  ${moveBanner()}
  ${installNagHTML()}
  ${tipParty()}
  ${yearHomeHTML()}
  ${feat ? `<section class="moment" style="--c:${okColor(feat.color)}">
    <button class="moment-v" data-act="open" data-id="${esc(feat.id)}" aria-label="${esc(feat.name)}">${visual(feat)}</button>
    <div class="moment-t" data-act="open" data-id="${esc(feat.id)}"><p class="eyebrow">${esc(M.title)} · <span class="now-h">${esc(hour)}</span></p><h1>${esc(feat.name)}</h1><p class="lead">${esc(M.lead)}</p>
      <p class="hint">${esc(feat.method)} · ${esc(feat.glass)}${abv != null ? ` · ≈ ${abv} % vol.` : ''} · ${ok(feat) ? 'réalisable avec le bar' : 'manquant : ' + esc(an.get(feat.id).miss.map(ingName).join(', '))}</p></div>
  </section>` : ''}
  ${freshHomeHTML(an)}
  ${hrow(`Aussi pour ${M.key === 'apero' ? 'l’apéro' : M.key === 'matin' ? 'ce matin' : M.key === 'midi' ? 'ce midi' : M.key === 'aprem' ? 'cet après-midi' : M.key === 'soiree' ? 'ce soir' : 'la fin de soirée'}`, picks.slice(1, 13).map(r => hcard(r, ok(r) ? 'Réalisable' : 'Manque ' + an.get(r.id).miss.length)))}
  ${hrow('Réalisables avec le bar', ready.slice(0, 14).map(r => hcard(r, S.ratings[r.id] ? fmtRating(S.ratings[r.id]) + ' ★' : r.method)), `<button class="btn small ghost" data-act="go-cat" data-v="ok">Tout voir</button>`)}
  ${trHomeHTML()}
  ${hrow('Pour vous', forYou().map(o => hcard(o.r, nearFrom(o.from.name))))}
  ${hrow('À un ingrédient près', near.slice(0, 14).map(r => hcard(r, 'Manque : ' + ingName(an.get(r.id).miss[0]))), `<button class="btn small ghost" data-act="go-cat" data-v="one">Tout voir</button>`)}
  ${hrow('Sans alcool', naList.slice(0, 14).map(r => hcard(r, r.source || r.author || r.method)), `<button class="btn small ghost" data-act="go-na">Tout voir</button>`)}
  ${hrow('Pour la tablée', batch.slice(0, 14).map(r => hcard(r, r.tags.includes('Chaud') ? 'Chaud' : 'À partager')), `<button class="btn small ghost" data-act="open-coll" data-id="grandes-quantites">Tout voir</button>`)}
  ${hrow('Consultés récemment', seen.slice(0, 14).map(r => hcard(r, r.method)))}
  <section class="hsec"><div class="shead"><h2>Explorer</h2></div>
    <div class="explore"><div class="chips"><button class="chip big" data-act="go-ing">Chercher par ingrédients</button></div><h3 class="lbl">Par alcool</h3><div class="chips">${SPIRITS.map(s => `<button class="chip big" data-act="go-base" data-v="${esc(s)}">${esc(SPIRIT_LABEL[s])}</button>`).join('')}</div>
    <h3 class="lbl">Par mood</h3><div class="chips">${tags.map(t => `<button class="chip" data-act="go-tag" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    <h3 class="lbl">Par niveau</h3><div class="chips"><button class="chip" data-act="go-easy">Facile : peu d’ingrédients, sans technique</button><button class="chip" data-act="go-na">Sans alcool</button></div></div>
  </section>
  ${hrow('Collections', allColls().map(c => { const it = collRecipes(c); return `<button class="hcard coll-mini" data-act="open-coll" data-id="${esc(c.id)}"><span class="mosaic">${it.slice(0, 4).map(r => `<span style="--c:${okColor(r.color)}">${visual(r)}</span>`).join('')}</span><span class="hname">${esc(c.name)}</span><span class="hsub">${esc(c.curator || '')}</span></button>`; }), `<button class="btn small ghost" data-act="go-colls">Tout voir</button>`)}
  ${hrow('Mieux notés', top.slice(0, 14).map(r => hcard(r, fmtRating(S.ratings[r.id]) + ' ★')))}
  ${trShown() ? '' : '<p class="pro-note">Bientôt : les recettes les plus aimées et les plus préparées par l’ensemble des utilisateurs, dès qu’elles seront assez nombreuses pour que personne ne soit reconnaissable.</p>'}`;
}

/* ---------- mon bar ---------- */
const CHEV_R = '<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
function renderBar(m) {
  const tabs = `<div class="seg tabs" role="tablist" aria-label="Mon bar">${[['ings', 'Ingrédients'], ['preps', 'Préparations maison'], ['glasses', 'Ma verrerie']].map(([v, l]) => `<button role="tab" data-act="bar-tab" data-v="${v}" class="${UI.barTab === v ? 'on' : ''}" aria-selected="${UI.barTab === v}">${l}</button>`).join('')}</div>`;
  if (UI.barTab === 'preps') { m.innerHTML = `<h1 class="view">Mon bar</h1>${tabs}${renderPrepsTab()}`; return; }
  if (UI.barTab === 'glasses') { m.innerHTML = `<h1 class="view">Mon bar</h1>${tabs}${renderGlassesTab()}`; return; }
  const cats = [...new Set(Object.values(S.ings).map(i => i.cat))].sort((a, b) => a.localeCompare(b, 'fr'));
  m.innerHTML = `<h1 class="view">Mon bar</h1>${tabs}
  <div class="bar-layout">
    <div class="bar-side">
      <div id="bartop" class="bar-top"></div>
      <details class="addbox"><summary>Ajouter un ingrédient</summary>
        <div class="fgrid">
          <label class="field" for="ni-name"><span>Nom</span><input id="ni-name" type="text" placeholder="ex. Sirop de cannelle maison"></label>
          <label class="field" for="ni-cat"><span>Groupe de substitution</span><input id="ni-cat" type="text" list="dl-cats2" placeholder="ex. Sirop de cannelle"></label>
          <label class="field ofield" for="ni-place"><span>Rangement</span><select id="ni-place">${opts(PLACES, 'Mes ingrédients|')}</select></label>
          <label class="field" for="ni-abv"><span>% vol.</span><input id="ni-abv" type="number" min="0" max="100" step="any" value="0"></label>
        </div>
        <datalist id="dl-cats2">${cats.map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist>
        <p class="err" id="ni-err" hidden></p>
        <button class="btn primary small" data-act="add-ing">Ajouter et cocher « je l'ai »</button>
        <p class="hint" style="margin-top:8px">Deux ingrédients du même groupe de substitution peuvent se remplacer quand la recette le permet.</p>
      </details>
    </div>
    <div class="bar-main">
      <label class="search" for="bar-q">${SEARCH_ICON}<input id="bar-q" type="search" placeholder="Chercher un ingrédient" value="${esc(UI.barQ)}" autocomplete="off"></label>
      <div id="barlist" class="bar-main"></div>
    </div>
  </div>`;
  renderBarTop(); renderBarList();
}
function renderBarTop() {
  const el = $('#bartop'); if (!el) return;
  const own = ownedSet(), cur = S.recipes.map(r => analyze(r, own).miss.length);
  const nOk = cur.filter(n => !n).length, nOne = cur.filter(n => n === 1).length;
  const used = new Set(S.recipes.flatMap(r => r.ings.map(i => i.id)));
  const gains = [...used].filter(id => !own.has(id) && S.ings[id]).map(id => {
    const o2 = new Set(own); o2.add(id);
    return { id, won: S.recipes.filter((r, i) => cur[i] > 0 && !analyze(r, o2).miss.length) };
  }).filter(g => g.won.length).sort((a, b) => b.won.length - a.won.length || ingName(a.id).localeCompare(ingName(b.id), 'fr')).slice(0, 6);
  el.innerHTML = `<div class="stats"><div><b>${S.owned.length}</b><span>${plural(S.owned.length, 'ingrédient')}</span></div><div><b>${nOk}</b><span>${plural(nOk, 'réalisable')}</span></div><div><b>${nOne}</b><span>à 1 ingrédient près</span></div></div>
  ${gains.length ? `<section class="sec unlock"><h2>À acheter en priorité</h2><p class="hint">Les ingrédients qui débloquent le plus de recettes.</p><ol>${gains.map(g => `<li><span class="gain">+${g.won.length}</span><span>${esc(ingName(g.id))}<small>${esc(g.won.slice(0, 4).map(r => r.name).join(', '))}${g.won.length > 4 ? '…' : ''}</small></span><button class="btn small" data-act="own-add" data-id="${esc(g.id)}">Je l'ai</button></li>`).join('')}</ol></section>` : ''}`;
}
function ownRow(id, own) {
  const i = S.ings[id], cat = i.cat !== i.name ? i.cat : '', abv = +i.abv ? fr(+i.abv) + ' %' : '';
  return `<div class="own"><label class="own-chk" for="own-${esc(id)}"><input type="checkbox" id="own-${esc(id)}" data-own="${esc(id)}"${own.has(id) ? ' checked' : ''}><span class="sr">Dans mon bar : ${esc(i.name)}</span></label><button type="button" class="own-i" data-act="ing-info" data-id="${esc(id)}" title="Voir la fiche de cet ingrédient"><span class="own-t">${abv ? `<span class="abv"><small>${esc(abv)}</small></span>` : ''}${cat ? `<span class="cat"><small>${esc(cat)}</small></span>` : ''}<span class="nm">${esc(i.name)}${i.custom ? '<span class="perso">perso</span>' : ''}${freshBadge(id)}</span></span>${CHEV_R}</button></div>`;
}
function accHTML(key, title, ids, own, body, cls) {
  const n = ids.filter(id => own.has(id)).length, open = UI.barQ ? true : UI.open.has(key);
  return `<details class="acc${cls ? ' ' + cls : ''}" data-acc="${esc(key)}"${open ? ' open' : ''}><summary>${CHEV_R}<span class="grow">${esc(title)}</span><span class="cnt"><b>${n}</b> / ${ids.length}</span></summary><div class="acc-body">${body}</div></details>`;
}
function renderBarList() {
  const el = $('#barlist'); if (!el) return;
  const own = ownedSet(), q = norm(UI.barQ);
  const ids = Object.keys(S.ings).filter(id => !STAPLES.includes(id)).filter(id => !q || norm(S.ings[id].name + ' ' + S.ings[id].cat).includes(q));
  const byName = (a, b) => S.ings[a].name.localeCompare(S.ings[b].name, 'fr');
  const fams = [...FAM_IDS, ...new Set(ids.map(id => S.ings[id].fam).filter(f => !FAM_IDS.includes(f)))];
  const html = fams.map(fid => {
    const items = ids.filter(id => S.ings[id].fam === fid).sort(byName); if (!items.length) return '';
    const F = FAMILIES.find(f => f.id === fid);
    let body;
    if (F && F.subs) {
      const groups = [...F.subs, 'Autres'];
      body = groups.map(sub => {
        const sids = items.filter(id => sub === 'Autres' ? !F.subs.includes(S.ings[id].sub) : S.ings[id].sub === sub);
        return sids.length ? accHTML('s:' + fid + '|' + sub, sub, sids, own, sids.map(id => ownRow(id, own)).join(''), 'sub') : '';
      }).join('');
    } else body = items.map(id => ownRow(id, own)).join('');
    return accHTML('f:' + fid, fid, items, own, body);
  }).join('');
  el.innerHTML = html || `<p class="muted">Aucun ingrédient trouvé. Il peut être créé avec « Ajouter un ingrédient ».</p>`;
  el.querySelectorAll('.own-t').forEach(t => ownRowObs.observe(t));
}
/* Ligne du bar (mobile) : le groupe se met à droite, à côté de la 2e ligne du nom. Si la suite du nom ne tient pas à côté de lui
   et passe dessous, le nom serait coupé en deux par le groupe : il est alors placé sous le nom complet.
   Recalculé quand la largeur de la ligne change (ouverture d'une catégorie, rotation de l'écran…). */
const ownRowObs = new ResizeObserver(es => es.forEach(e => fitOwnRow(e.target)));
function fitOwnRow(t) {
  const cat = t.querySelector('.cat'), nm = t.querySelector('.nm'), w = t.clientWidth;
  if (!cat || !nm || !w || +t.dataset.w === w) return;
  t.dataset.w = w; t.insertBefore(cat, nm);
  const chk = t.closest('.own').querySelector('.own-chk'); chk.style.paddingTop = ''; chk.classList.remove('on-name');
  if (getComputedStyle(cat).float === 'none') return;
  const rg = document.createRange(); rg.selectNodeContents(nm);
  let ls = rg.getClientRects(), last = ls[ls.length - 1];
  if (last && last.top >= cat.getBoundingClientRect().bottom - 1) { t.append(cat); ls = rg.getClientRects(); last = ls[ls.length - 1]; }
  // La case est centrée sur le nom (une ou plusieurs lignes), pas sur toute la ligne avec le groupe.
  if (!ls.length) return;
  const box = chk.querySelector('input'), mid = (ls[0].top + last.bottom) / 2;
  chk.classList.add('on-name'); chk.style.paddingTop = Math.max(0, mid - chk.getBoundingClientRect().top - box.offsetHeight / 2) + 'px';
}
function updateAccCounts(input) {
  let d = input.closest('details.acc');
  while (d) {
    const boxes = d.querySelectorAll('input[data-own]'), c = d.querySelector(':scope>summary .cnt');
    if (c) c.innerHTML = `<b>${[...boxes].filter(x => x.checked).length}</b> / ${boxes.length}`;
    d = d.parentElement && d.parentElement.closest('details.acc');
  }
}


/* ---------- fiche d'un ingrédient ---------- */
function openIngInfo(id, keep) {
  const i = S.ings[id], sh = $('#sheet'); if (!i) { closeSheet(); return; }
  if (!keep) keepSheetScroll();
  sheetState = { type: 'ing', id };
  const inf = INFOS[id], have = ownedSet().has(id), abv = +i.abv || 0, st = keep ? sh.scrollTop : 0;
  const same = Object.keys(S.ings).filter(x => x !== id && !STAPLES.includes(x) && S.ings[x].cat === i.cat).sort((a, b) => S.ings[a].name.localeCompare(S.ings[b].name, 'fr'));
  const mine = S.preps.filter(p => p.makes === id), own = ownedSet();
  const recs = S.recipes.filter(r => ingMatch(r, id)).sort(byRecName), nR = recs.length;
  const LIM = 6, showAll = UI.ingMore === id || nR <= LIM + 2, shown = showAll ? recs : recs.slice(0, LIM);
  const place = [i.fam, i.sub].filter(Boolean).join(' › ');
  const block = (t, txt) => txt ? `<section class="sec"><h2>${t}</h2><p class="ing-txt">${esc(txt)}</p></section>` : '';
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="back">‹ Retour</button><span class="grow"></span><button class="btn small${have ? '' : ' primary'}" data-act="own-tog" data-id="${esc(id)}" aria-pressed="${have}">${have ? '✓ Dans mon bar' : "Je l'ai"}</button></div></div>
  <div class="sheet-body"><article class="inner detail ing-page" style="--c:var(--accent)">
    <header class="dhead"><p class="eyebrow"><span class="orig">${esc(place || 'Ingrédient')}</span></p><h1>${esc(i.name)}</h1></header>
    <dl class="facts"><div><dt>Degré d'alcool</dt><dd class="mono">${abv ? esc(fr(abv)) + ' % vol.' : 'Sans alcool'}</dd></div><div><dt>Groupe de substitution</dt><dd>${esc(i.cat)}</dd></div></dl>
    ${freshIngHTML(id)}
    ${inf ? block('Origine', inf[0]) + block('Conservation', inf[1]) + block('Dans un cocktail', inf[2]) : `${block('Dans un cocktail', INFO_FAMILY[i.fam] || '')}<p class="hint">Pas de fiche détaillée : cet ingrédient a été ajouté à la main.</p>`}
    ${nR ? `<section class="sec"><div class="shead"><h2>Les recettes</h2><span class="count">${nR}</span></div><div class="lrows">${shown.map(r => lrowHTML(r, own)).join('')}</div>
      <div class="row-btns">${showAll ? '' : `<button class="btn" data-act="ing-more" data-id="${esc(id)}">Voir les ${nR - LIM} autres</button>`}${nR > 1 ? `<button class="btn ghost" data-act="ing-search" data-id="${esc(id)}">Filtrer le catalogue</button>` : ''}</div></section>` : ''}
    ${mine.length ? `<section class="sec"><h2>Recette maison</h2><div class="lrows">${mine.map(prepRow).join('')}</div></section>` : ''}
    ${same.length ? `<section class="sec"><h2>Peut se remplacer par</h2><p class="hint">Les ingrédients du même groupe de substitution, quand la recette l'accepte.</p><div class="chips">${same.map(x => `<button class="chip" data-act="ing-info" data-id="${esc(x)}">${esc(S.ings[x].name)}</button>`).join('')}</div></section>` : ''}
  </article></div>`;
  showSheet(); sh.scrollTop = st;
  if (!keep) pushNav();
}

/* ---------- préparations maison : sirops, liqueurs, spiritueux infusés ---------- */
const PREP_COL = { 'Sirops & cordials': '#FFE14D', 'Liqueurs': '#FF9A1F', 'Spiritueux infusés': '#C8E04A', 'Autres': '#E8F1F2' };
const PREP_COL_ID = { 'prep-sirop-sucre': '#E8F1F2', 'prep-sirop-sucre-riche': '#F6EBC8', 'prep-sirop-miel': '#D98A2B', 'prep-sirop-rose': '#FF8FB8', 'prep-sirop-gingembre': '#FFE14D', 'prep-sirop-cannelle': '#9A4A1E', 'prep-sirop-vanille': '#F6EBC8', 'prep-grenadine': '#E2232E', 'prep-shrub-framboise': '#F04E7A', 'prep-limoncello': '#FFE14D', 'prep-vodka-vanille': '#F6EBC8', 'prep-vodka-citron': '#F6EBC8', 'prep-orgeat': '#F6EBC8' };
const prepColor = p => okColor(p.color || PREP_COL_ID[p.id] || PREP_COL[p.kind] || PREP_COL.Autres);
const jarSVG = c => `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.4 12h9.2V20a1 1 0 0 1-1 1H8.4a1 1 0 0 1-1-1z" fill="${c}" stroke="none"/><path d="M9 3h6v3l1.6 2.4V20a1 1 0 0 1-1 1H8.4a1 1 0 0 1-1-1V8.4L9 6z"/><path d="M7.4 12h9.2"/></svg>`;
const mlTxt = ml => fmtQty({ qty: ml, unit: 'ml' });
function prepRow(p) {
  const sub = [p.makes && S.ings[p.makes] ? 'Pour ' + S.ings[p.makes].name : '', p.batch ? '≈ ' + mlTxt(p.batch.ml) : ''].filter(Boolean).join(' · ');
  return `<button class="lrow prow" data-act="open-prep" data-id="${esc(p.id)}"><span class="lthumb prep-ico" style="--c:${prepColor(p)}" aria-hidden="true">${jarSVG(prepColor(p))}</span><span class="lname">${esc(p.name)}<small>${esc(sub)}</small></span><span></span></button>`;
}
function renderPrepsTab() {
  const kinds = [...PREP_KINDS]; S.preps.forEach(p => { const k = p.kind || 'Autres'; if (!kinds.includes(k)) kinds.push(k); });
  const body = kinds.map(k => { const ps = S.preps.filter(p => (p.kind || 'Autres') === k).sort(byRecName); return ps.length ? `<section class="sec"><div class="shead"><h2>${esc(k)}</h2><span class="count">${ps.length}</span></div><div class="lrows">${ps.map(prepRow).join('')}</div></section>` : ''; }).join('');
  return `<div class="ctl-row preps-top"><p class="pro-note grow">Sirops, liqueurs et spiritueux infusés à faire soi-même, avec le volume obtenu et la conservation.</p><button class="btn primary" data-act="prep-new">Ajouter une préparation</button></div>
  <div class="preps-grid">${body || '<p class="muted">Aucune préparation pour l\'instant.</p>'}</div>`;
}
function openPrep(id, keep) {
  const sh = $('#sheet'), st = keep ? sh.scrollTop : 0, p = S.preps.find(x => x.id === id);
  if (!p) { closeSheet(); return; }
  if (!keep) keepSheetScroll();
  sheetState = { type: 'prep', id };
  const a = analyze(p, ownedSet()), k = servK(p), c = servCfg(p), amt = servAmt(p), del = UI.confirm === 'pdel:' + id;
  const rowsHTML = p.ings.map((row, i) => {
    const s2 = a.rows[i], info = [], ing = S.ings[row.id];
    if (s2.st === 'sub') info.push(`Substitut disponible : ${esc(ingName(s2.by))}`);
    if (s2.st === 'home') info.push(homeLink(s2.prep, row.id));
    if (row.sub && ing) info.push(`Tout « ${esc(ing.cat)} » convient`);
    if (row.alts && row.alts.length) info.push(`Ou : ${esc(row.alts.map(x => altTxt(x, k)).join(' ; '))}`);
    return `<li><span class="dot ${s2.st === 'ok' ? '' : s2.st}" aria-label="${{ ok: 'Dans le bar', sub: 'Substitut disponible', home: 'À faire maison', miss: 'Manquant', opt: 'Facultatif, absent' }[s2.st]}"></span><span class="q">${esc(fmtQty(row, k))}</span><span class="nm"><button class="ing-link" data-act="ing-info" data-id="${esc(row.id)}" title="Voir la fiche de cet ingrédient">${esc(rowName(row))}</button>${row.opt ? OPT_TAG : ''}${row.tip ? `<small class="ing-tip" title="Conseil">${esc(row.tip)}</small>` : ''}${info.length ? `<small>${info.join(' · ')}</small>` : ''}</span></li>`;
  }).join('');
  const mk = p.makes && S.ings[p.makes];
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="back">‹ Retour</button><span class="grow"></span><button class="btn small primary" data-act="prepare" data-v="p" data-id="${esc(id)}" title="La préparation en grand, étape par étape, écran allumé">Préparer</button>${partyLens() ? '' : `<button class="btn small" data-act="prep-edit" data-id="${esc(id)}">Modifier</button><button class="btn small ghost danger" data-act="prep-del" data-id="${esc(id)}">${del ? 'Confirmer' : 'Supprimer'}</button>`}</div></div>
  <div class="sheet-body"><article class="inner wide detail prep-page" style="--c:${prepColor(p)}">
    <div class="d-left cols dz">
      <header class="dhead o1"><span class="pbar" aria-hidden="true"></span><p class="eyebrow"><span class="orig">Préparation maison · ${esc(p.kind || 'Autres')}</span></p><h1>${esc(p.name)}</h1></header>
      <dl class="facts o2"><div><dt>Volume obtenu</dt><dd class="mono">≈ ${esc(mlTxt(amt))}</dd></div><div><dt>Ingrédient obtenu</dt><dd>${mk ? `<button class="ing-link" data-act="ing-info" data-id="${esc(p.makes)}">${esc(mk.name)}</button>` : '—'}</dd></div>${p.keep ? `<div class="wide"><dt>Conservation</dt><dd>${esc(p.keep)}</dd></div>` : ''}${p.source ? `<div class="wide"><dt>Source</dt><dd>${esc(p.source)}</dd></div>` : ''}</dl>
      ${freshPrepHTML(p)}
      ${p.note ? `<section class="sec o5"><h2>Notes</h2><ul class="notes">${zZ(p.note).split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    </div>
    <div class="d-right cols dz">
      <section class="sec ings-sec o3"><div class="shead"><h2>Ingrédients</h2><div class="seg mini" role="group" aria-label="Unité">${['ml', 'cl', 'oz'].map(u => `<button data-act="unit" data-v="${u}" class="${S.unit === u ? 'on' : ''}" aria-pressed="${S.unit === u}">${UNIT_LBL[u]}</button>`).join('')}</div></div>
        ${servRow(p, 'pserv', 'pserv-set')}
        <ul class="ings">${rowsHTML}</ul>
        <p class="legend"><span><i class="dot"></i>Dans le bar</span><span><i class="dot sub"></i>Substitut dispo</span><span><i class="dot home"></i>À faire maison</span><span><i class="dot miss"></i>Manquant</span><span><i class="dot opt"></i>Facultatif</span></p></section>
      ${p.steps.length ? `<section class="sec o4"><h2>Préparation</h2><ol class="steps">${p.steps.map(x => `<li><span>${esc(zZ(x))}</span></li>`).join('')}</ol></section>` : ''}
    </div>
  </article></div>`;
  showSheet(); sh.scrollTop = st;
  if (!keep) pushNav();
}
function openPrepForm(id) {
  partyExitLens(); // un formulaire travaille sur les données de l'appareil, jamais sur celles de l'hôte
  const src = id ? S.preps.find(x => x.id === id) : null;
  const p = src ? clone(src) : { name: '', kind: PREP_KINDS[0], makes: '', batch: null, ings: [], steps: [], keep: '', note: '', source: '' };
  sheetState = { type: 'pform', id: id || null }; rowN = 0; UI.confirm = null;
  const rows = p.ings.length ? p.ings : [null, null, null], ml = p.batch ? p.batch.ml : 0, big = ml >= 1000;
  const cats = [...new Set(Object.values(S.ings).map(i => i.cat))].sort((x, y) => x.localeCompare(y, 'fr'));
  const kind = PREP_KINDS.includes(p.kind) ? p.kind : (p.kind || PREP_KINDS[0]), kinds = PREP_KINDS.includes(kind) ? PREP_KINDS : [...PREP_KINDS, kind];
  const sh = $('#sheet');
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="${id ? 'back-detail' : 'close'}">Annuler</button><span class="grow sheet-title">${id ? 'Modifier la préparation' : 'Nouvelle préparation'}</span><button class="btn primary small" data-act="prep-save">Enregistrer</button></div></div>
  <div class="sheet-body"><form class="inner form" id="pform" novalidate>
    <datalist id="dl-ings">${Object.values(S.ings).map(i => i.name).sort((x, y) => x.localeCompare(y, 'fr')).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <datalist id="dl-cats">${cats.map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist>
    <section class="sec"><h2>L'essentiel</h2>
      <label class="field" for="pf-name"><span>Nom</span><input type="text" id="pf-name" value="${esc(p.name)}" placeholder="ex. Sirop de gingembre" autocomplete="off"></label>
      <div class="field"><span>Type</span><input type="hidden" id="pf-kind" value="${esc(kind)}"><div class="chips">${kinds.map(k => `<button type="button" class="chip${k === kind ? ' on' : ''}" data-act="pick-chip" data-for="pf-kind" data-v="${esc(k)}" aria-pressed="${k === kind}">${esc(k)}</button>`).join('')}</div></div>
      <label class="field" for="pf-makes"><span>Ingrédient obtenu (facultatif)</span><input type="text" id="pf-makes" list="dl-ings" value="${esc(p.makes && S.ings[p.makes] ? S.ings[p.makes].name : '')}" placeholder="ex. Sirop de gingembre" autocomplete="off"><small class="hint">Celui que cette préparation remplace dans les recettes : sa fiche renvoie alors vers cette recette.</small></label>
      <div class="field"><span>Volume obtenu</span><div class="batch-vol"><input type="text" inputmode="decimal" id="pf-vol" aria-label="Volume obtenu" value="${ml ? esc(big ? fr(ml / 1000) : ml) : ''}" placeholder="ex. 500"><select id="pf-vol-u" aria-label="Unité du volume">${opts([['L', 'L'], ['cl', 'cL'], ['ml', 'mL']], big ? 'L' : 'ml')}</select></div><small class="hint">Les quantités ci-dessous sont celles de ce volume ; sur la fiche, le volume se règle ensuite.</small></div>
      <div class="field"><span>Couleur</span>
        <input type="hidden" id="rf-color" value="${prepColor(p)}">
        <div class="swatches" role="group" aria-label="Couleur de la préparation">${SWATCHES.map(([c, n]) => `<button type="button" class="sw${c.toLowerCase() === prepColor(p).toLowerCase() ? ' on' : ''}" data-act="swatch" data-v="${c}" style="--sw:${c}" title="${n}" aria-label="${n}"></button>`).join('')}</div>
        <details class="custom-c"${SWATCHES.some(([c]) => c.toLowerCase() === prepColor(p).toLowerCase()) ? '' : ' open'}><summary>Couleur personnalisée</summary>
          <div class="hsl">${[['h', 'Teinte', 0, 360], ['s', 'Intensité', 0, 100], ['l', 'Clarté', 10, 90]].map(([k, l, mn, mx]) => `<label class="slider" for="cc-${k}"><span>${l}</span><input type="range" class="cr" id="cc-${k}" min="${mn}" max="${mx}" step="1"><span></span></label>`).join('')}</div>
        </details>
      </div>
    </section>
    <section class="sec"><h2>Ingrédients</h2>
      <p class="hint">Un nom inconnu crée un nouvel ingrédient. Pour une infusion, indiquer le spiritueux et la plante comme n'importe quel ingrédient.</p>
      <div id="frows" class="frows">${rows.map(rowHTML).join('')}</div>
      <div><button type="button" class="btn small" data-act="row-add">+ Ajouter un ingrédient</button></div>
    </section>
    <section class="sec"><h2>Préparation</h2>
      <label class="field" for="pf-steps"><span>Une étape par ligne</span><textarea id="pf-steps" rows="5">${esc(p.steps.join('\n'))}</textarea></label>
      <label class="field" for="pf-keep"><span>Conservation</span><input type="text" id="pf-keep" value="${esc(p.keep || '')}" placeholder="ex. Au réfrigérateur : 2 semaines" autocomplete="off"></label>
      <label class="field" for="pf-days"><span>Se garde, en jours <small>facultatif</small></span><input type="text" inputmode="numeric" id="pf-days" value="${prepKeep(p) || ''}" placeholder="ex. 14" autocomplete="off"><small class="hint">Une fois la préparation datée (« Préparée aujourd'hui »), Zeste rappelle de la finir avant cette durée. Un rappel, pas une garantie : au moindre doute, ne pas consommer.</small></label>
      <label class="field" for="pf-note"><span>Notes (une par ligne)</span><textarea id="pf-note" rows="3" placeholder="Variantes, astuces…">${esc(p.note || '')}</textarea></label>
      <label class="field" for="pf-source"><span>Source (facultatif)</span><input type="text" id="pf-source" value="${esc(p.source || '')}" placeholder="Auteur, livre, site…" autocomplete="off"></label>
    </section>
    <p class="err" id="pf-err" hidden></p>
    <div><button type="button" class="btn primary" data-act="prep-save">Enregistrer la préparation</button></div>
  </form></div>`;
  sh.querySelectorAll('.frow').forEach(checkNew);
  syncHSL(); showSheet(); sh.scrollTop = 0; pushNav();
}
function savePrep() {
  const sh = $('#sheet'), g = x => sh.querySelector('#' + x), errs = [];
  const name = g('pf-name').value.trim(); if (!name) errs.push('Le nom est requis.');
  const R = readIngRows(sh); errs.push(...R.errs);
  const q = parseFloat(String(g('pf-vol').value).replace(',', '.')), ml = q * ({ L: 1000, cl: 10, ml: 1 }[g('pf-vol-u').value] || 1);
  if (!(ml >= 10)) errs.push('Indiquer le volume obtenu, par exemple 500 mL.');
  const dTxt = g('pf-days').value.trim(), keepDays = dTxt ? +dTxt : 0;
  if (dTxt && !(Number.isInteger(keepDays) && keepDays >= 1 && keepDays <= 365)) errs.push('Indiquer une durée de conservation entre 1 et 365 jours, ou laisser vide.');
  const mkTxt = g('pf-makes').value.trim(); let makes = '';
  if (mkTxt) { makes = findIng(mkTxt) || (R.newIngs[norm(mkTxt)] && R.newIngs[norm(mkTxt)].id) || ''; if (!makes) errs.push("L'ingrédient obtenu doit être choisi dans la liste des ingrédients."); }
  const e = g('pf-err');
  if (errs.length) { e.textContent = errs.join('\n'); e.hidden = false; e.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  Object.values(R.newIngs).forEach(({ id, data }) => S.ings[id] = data);
  const old = sheetState.id && S.preps.find(x => x.id === sheetState.id);
  const rec = Object.assign({}, old || {}, {
    id: old ? old.id : 'p-' + Date.now().toString(36), name, kind: g('pf-kind').value, color: okColor(g('rf-color').value), makes, batch: { ml: Math.round(ml) }, ings: R.ings,
    steps: g('pf-steps').value.split('\n').map(x => x.trim()).filter(Boolean), keep: g('pf-keep').value.trim(), keepDays, note: g('pf-note').value.trim(), source: g('pf-source').value.trim(), created: old ? old.created : Date.now()
  });
  if (old && old.src === 'builtin') { rec.src = 'builtin'; rec.edited = true; }
  if (old) S.preps[S.preps.indexOf(old)] = rec; else S.preps.push(rec);
  save(); toast(old ? 'Préparation mise à jour' : 'Préparation ajoutée');
  if (old) history.back(); else { render(); restoring = true; openPrep(rec.id); restoring = false; replaceNav(); }
}

/* ---------- listes et collections ---------- */
function lrowHTML(r, own) {
  const a = analyze(r, own), rt = S.ratings[r.id] || 0, nt = S.notes[r.id] && String(S.notes[r.id].text || '').trim();
  return `<button class="lrow" data-act="open" data-id="${esc(r.id)}"><span class="lthumb" style="--c:${okColor(r.color)}">${visual(r)}</span><span class="lname">${esc(r.name)}<small>${esc(r.method)} · ${statusPill(a)[1]}</small>${nt ? `<span class="lnote">${esc(nt)}</span>` : ''}</span>${rt ? starsHTML(rt) : '<span></span>'}</button>`;
}
function renderLists(m) {
  const own = ownedSet();
  const tabs = `<div class="seg tabs" role="tablist" aria-label="Listes">${[['mine', 'Mes listes'], ['coll', 'Collections'], ...(carnetOn() ? [['carnet', 'Carnet']] : [])].map(([v, l]) => `<button role="tab" data-act="list-tab" data-v="${v}" class="${UI.listTab === v ? 'on' : ''}" aria-selected="${UI.listTab === v}">${l}</button>`).join('')}</div>`;
  if (UI.listTab === 'coll') { m.innerHTML = `<h1 class="view">Listes</h1>${tabs}${renderCollTab()}`; return; }
  if (UI.listTab === 'carnet' && carnetOn()) { m.innerHTML = `<h1 class="view">Listes</h1>${tabs}${carnetTabHTML()}`; return; }
  const rated = S.recipes.filter(r => S.ratings[r.id]).sort((a, b) => S.ratings[b.id] - S.ratings[a.id] || a.name.localeCompare(b.name, 'fr'));
  m.innerHTML = `<h1 class="view">Listes</h1>${tabs}
  <div class="lists-grid">
  ${S.lists.map(l => {
    const items = l.items.map(id => S.recipes.find(r => r.id === id)).filter(Boolean), del = UI.confirm === 'list:' + l.id;
    return `<section class="sec"><div class="shead"><h2>${esc(l.name)}</h2><span class="count">${items.length}</span>${l.fiche ? `<button class="btn small ghost" data-act="fiche-open" data-list="${esc(l.id)}">La soirée en chiffres</button>` : ''}${items.length ? `<button class="btn small ghost" data-act="shop-list" data-list="${esc(l.id)}">Ajouter aux courses</button>` : ''}${l.fixed ? '' : `<button class="btn small ghost danger" data-act="del-list" data-list="${esc(l.id)}">${del ? 'Confirmer la suppression' : 'Supprimer'}</button>`}</div>
    ${items.length ? `<div class="lrows">${items.map(r => lrowHTML(r, own)).join('')}</div>` : `<p class="muted">Liste vide. Les recettes s'ajoutent depuis leur fiche.</p>`}</section>`;
  }).join('')}
  <section class="sec"><div class="shead"><h2>Mieux notés</h2><span class="count">${rated.length}</span></div>
  ${rated.length ? `<div class="lrows">${rated.map(r => lrowHTML(r, own)).join('')}</div>` : `<p class="muted">Les recettes notées apparaissent ici.</p>`}</section>
  <section class="sec"><h2>Nouvelle liste</h2><div class="inline-form"><input id="nl-name" type="text" aria-label="Nom de la nouvelle liste" placeholder="ex. Soirée ciné, Hiver, Pour les potes"><button class="btn primary small" data-act="add-list">Créer</button></div></section>
  </div>`;
}
/* collections : intégrées (data.js) et créées sur l'appareil */
const allColls = () => [...COLLECTIONS, ...(S.collections || [])];
const findColl = cid => allColls().find(c => c.id === cid);
const byRecName = (a, b) => a.name.localeCompare(b.name, 'fr');
/* Variantes : `parent` est l'id de la recette de base. Un lien vers une recette supprimée est ignoré. */
const parentOf = r => (r && r.parent && r.parent !== r.id && S.recipes.find(x => x.id === r.parent)) || null;
const variantsOf = r => S.recipes.filter(x => x.parent === r.id && x.id !== r.id).sort(byRecName);
/* Recette créée sur l'appareil (pas une recette du catalogue) : seule celle-ci peut être supprimée. */
const isMine = r => r.src !== 'builtin' && !r.host && !BUILTIN.has(r.id);
/* Toutes les recettes dérivées : variantes directes, puis variantes de variantes (ex. les Espresso Martini sous le Martini). */
const allVariantsOf = r => { const ids = descendantIds(r.id); ids.delete(r.id); const direct = variantsOf(r);
  return [...direct, ...S.recipes.filter(x => ids.has(x.id) && !direct.includes(x)).sort(byRecName)]; };
function descendantIds(id) {
  const out = new Set(), todo = [id];
  while (todo.length) { const c = todo.pop(); S.recipes.forEach(x => { if (x.parent === c && !out.has(x.id)) { out.add(x.id); todo.push(x.id); } }); }
  return out;
}
function collBlocks(c) {
  if (c.blocks && c.blocks.length) return c.blocks;
  const ids = c.ids || (typeof c.filter === 'function' ? S.recipes.filter(c.filter).sort(byRecName).map(r => r.id) : []);
  return [{ type: 'recipes', title: '', ids, cols: 3 }];
}
function collRecipes(c) {
  const seen = new Set(), out = [];
  collBlocks(c).forEach(b => { if (b.type === 'recipes') (b.ids || []).forEach(id => { const r = S.recipes.find(x => x.id === id); if (r && !seen.has(id)) { seen.add(id); out.push(r); } }); });
  return out;
}
const paras = t => String(t || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
function collCard(c) {
  const it = collRecipes(c);
  return `<button class="coll" data-act="open-coll" data-id="${esc(c.id)}"><span class="mosaic">${it.slice(0, 4).map(r => `<span style="--c:${okColor(r.color)}">${visual(r)}</span>`).join('')}</span><span class="coll-b"><span class="curator">${esc(c.curator || '')}</span><strong>${esc(c.name)}</strong><p>${esc(c.desc || '')}</p><span class="coll-meta">${it.length} ${plural(it.length, 'recette')}</span></span></button>`;
}
function renderCollTab() {
  const groups = [...COLL_GROUPS];
  allColls().forEach(c => { const g = c.group || 'Mes collections'; if (!groups.includes(g)) groups.push(g); });
  return `<div class="ctl-row"><p class="pro-note grow">Collections proposées par Zeste. Bientôt, des bars et des créateurs de contenu pourront publier les leurs ici.</p><button class="btn primary desk-only" data-act="coll-new">Créer une collection</button></div>
  <div class="coll-groups">${groups.map(g => { const cs = allColls().filter(c => (c.group || 'Mes collections') === g); return cs.length ? `<section class="coll-group"><div class="shead"><h2>${esc(g)}</h2><span class="count">${cs.length}</span></div><div class="coll-grid">${cs.map(collCard).join('')}</div></section>` : ''; }).join('')}</div>`;
}
function rcardHTML(r, own) {
  const a = analyze(r, own), [cls, txt] = statusPill(a);
  const mi = r.ings.map((row, i) => { const st = a.rows[i].st; return `<span class="mi ${st}"><i class="dot ${st === 'ok' ? '' : st}"></i><span>${esc(ingName(row.id))}${st === 'sub' ? ' → ' + esc(ingName(a.rows[i].by)) : st === 'home' ? ' (maison)' : ''}</span></span>`; }).join('');
  return `<button class="rcard" data-act="open" data-id="${esc(r.id)}" style="--c:${okColor(r.color)}"><span class="cv">${visual(r)}<span class="pill ${cls}">${txt}</span></span><span class="rcard-b"><span class="cname">${esc(r.name)}</span><span class="cmeta">${esc(r.method)} · ${esc(r.glass)}</span><span class="mini-ings">${mi}</span></span></button>`;
}
function openCollection(cid, keep) {
  const c = findColl(cid); if (!c) return closeSheet();
  const own = ownedSet(), recs = collRecipes(c), saved = S.lists.find(l => l.from === cid), sh = $('#sheet'), mine = !COLLECTIONS.includes(c);
  const an = recs.map(r => analyze(r, own)), nOk = an.filter(x => !x.miss.length).length, nOne = an.filter(x => x.miss.length === 1).length;
  const need = new Map();
  recs.forEach((r, k) => r.ings.forEach((row, i) => {
    if (row.opt || STAPLES.includes(row.id)) return;
    const st = an[k].rows[i].st, e = need.get(row.id) || { st: 'ok', recs: [] };
    if (st === 'miss') e.st = 'miss'; else if ((st === 'sub' || st === 'home') && e.st !== 'miss') e.st = 'sub';
    e.recs.push(r.name); need.set(row.id, e);
  }));
  const list = st => [...need].filter(([, e]) => e.st === st).sort((x, y) => y[1].recs.length - x[1].recs.length || ingName(x[0]).localeCompare(ingName(y[0]), 'fr'));
  const shopUl = (arr, cls) => `<ul>${arr.map(([id, e]) => `<li><i class="dot ${cls}"></i><span>${esc(ingName(id))}<small>${e.recs.length} ${plural(e.recs.length, 'recette')} : ${esc(e.recs.slice(0, 3).join(', '))}${e.recs.length > 3 ? '…' : ''}</small></span></li>`).join('')}</ul>`;
  const miss = list('miss'), sub = list('sub'), ok = list('ok');
  sheetState = { type: 'coll', id: cid };
  const blocks = collBlocks(c).map(b => {
    if (b.type === 'text') return `<section class="blk-text">${b.title ? `<h2>${esc(b.title)}</h2>` : ''}${paras(b.text)}</section>`;
    if (b.type === 'tip') return `<aside class="blk-tip"><h3 class="lbl">Astuce</h3>${paras(b.text)}</aside>`;
    const rs = (b.ids || []).map(id => S.recipes.find(r => r.id === id)).filter(Boolean);
    return `<section class="sec">${b.title ? `<h2>${esc(b.title)}</h2>` : ''}<div class="rgrid c${b.cols || 3}">${rs.map(r => rcardHTML(r, own)).join('')}</div></section>`;
  }).join('');
  const del = UI.confirm === 'cdel:' + cid;
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="close">‹ Retour</button><span class="grow"></span>${mine ? `<button class="btn small desk-only" data-act="coll-edit" data-id="${esc(cid)}">Modifier</button><button class="btn small ghost danger" data-act="coll-del" data-id="${esc(cid)}">${del ? 'Confirmer' : 'Supprimer'}</button>` : ''}<button class="btn small${saved ? '' : ' primary'}" data-act="save-coll" data-id="${esc(cid)}">${saved ? 'Mettre à jour la copie' : 'Enregistrer dans mes listes'}</button></div></div>
  <div class="sheet-body"><div class="coll-page">
    <header class="coll-hero"><span class="curator">${esc(c.curator || '')}</span><h1>${esc(c.name)}</h1>${c.desc ? `<p class="lead">${esc(c.desc)}</p>` : ''}
      <div class="coll-sum"><span><b>${recs.length}</b> ${plural(recs.length, 'recette')}</span><span><b>${nOk}</b> ${plural(nOk, 'réalisable')} avec le bar</span><span><b>${nOne}</b> à 1 ingrédient près</span><span><b>${miss.length}</b> ${plural(miss.length, 'ingrédient')} ${plural(miss.length, 'manquant')}</span></div></header>
    <div class="coll-body">
      <div class="blocks">${blocks}</div>
      <aside class="coll-side panel shop"><h2>Ingrédients</h2><p class="hint">Tout ce qu'il faut pour cette collection, du plus utile au moins utile.</p>
        <button class="btn small" data-act="shop-coll" data-id="${esc(cid)}">Ajouter aux courses</button>
        ${miss.length ? `<h3 class="lbl">Manquants (${miss.length})</h3>${shopUl(miss, 'miss')}` : '<p class="avail ok">Rien ne manque : tout est dans le bar.</p>'}
        ${sub.length ? `<h3 class="lbl">Remplaçables (${sub.length})</h3>${shopUl(sub, 'sub')}` : ''}
        ${ok.length ? `<details><summary class="lbl" style="cursor:pointer">Dans le bar (${ok.length})</summary>${shopUl(ok, '')}</details>` : ''}
      </aside>
    </div>
  </div></div>`;
  showSheet(); if (!keep) { sh.scrollTop = 0; pushNav(); }
}

/* ---------- éditeur de collection (sur ordinateur) ---------- */
function openCollEditor(cid) {
  partyExitLens(); // un formulaire travaille sur les données de l'appareil, jamais sur celles de l'hôte
  const src = cid && (S.collections || []).find(c => c.id === cid);
  const draft = src ? clone(src) : { id: 'c-' + Date.now().toString(36), name: '', curator: 'Moi', group: 'Mes collections', desc: '', blocks: [{ type: 'recipes', title: '', ids: [], cols: 3 }] };
  sheetState = { type: 'colled', id: cid || null, draft };
  renderCollEditor(true); pushNav();
}
function renderCollEditor(top) {
  const d = sheetState.draft, sh = $('#sheet'), st = sh.scrollTop;
  const groups = [...new Set([...COLL_GROUPS, 'Mes collections', ...allColls().map(c => c.group).filter(Boolean)])];
  const tools = i => `<span class="row-btns"><button type="button" class="btn small ghost" data-act="ed-up" data-bk="${i}" aria-label="Monter le bloc"${i ? '' : ' disabled'}>↑</button><button type="button" class="btn small ghost" data-act="ed-down" data-bk="${i}" aria-label="Descendre le bloc"${i < d.blocks.length - 1 ? '' : ' disabled'}>↓</button><button type="button" class="btn small ghost danger" data-act="ed-del" data-bk="${i}">Retirer</button></span>`;
  const blk = (b, i) => {
    if (b.type === 'text') return `<div class="ed-blk"><div class="ed-blk-h"><span class="lbl">Bloc de texte</span>${tools(i)}</div>
      <label class="field" for="ed-t${i}"><span>Titre</span><input type="text" id="ed-t${i}" data-bk="${i}" data-f="title" value="${esc(b.title)}" placeholder="ex. Un peu d'histoire"></label>
      <label class="field" for="ed-x${i}"><span>Texte (une ligne vide sépare les paragraphes)</span><textarea id="ed-x${i}" data-bk="${i}" data-f="text" rows="5">${esc(b.text)}</textarea></label></div>`;
    if (b.type === 'tip') return `<div class="ed-blk"><div class="ed-blk-h"><span class="lbl">Astuce</span>${tools(i)}</div>
      <label class="field" for="ed-x${i}"><span>Texte de l'astuce</span><textarea id="ed-x${i}" data-bk="${i}" data-f="text" rows="3">${esc(b.text)}</textarea></label></div>`;
    return `<div class="ed-blk"><div class="ed-blk-h"><span class="lbl">Bloc de recettes</span>${tools(i)}</div>
      <label class="field" for="ed-t${i}"><span>Titre (facultatif)</span><input type="text" id="ed-t${i}" data-bk="${i}" data-f="title" value="${esc(b.title)}" placeholder="ex. Les incontournables"></label>
      <div class="field"><span>Recettes par ligne sur grand écran</span><div class="seg mini" role="group" aria-label="Recettes par ligne" style="align-self:flex-start">${[2, 3, 4].map(n => `<button type="button" data-act="ed-cols" data-bk="${i}" data-v="${n}" class="${(b.cols || 3) === n ? 'on' : ''}" aria-pressed="${(b.cols || 3) === n}">${n}</button>`).join('')}</div></div>
      <div class="ed-chips">${(b.ids || []).map((id, k) => `<span class="ed-chip">${esc((S.recipes.find(r => r.id === id) || { name: id }).name)}<button type="button" data-act="ed-rm" data-bk="${i}" data-k="${k}" aria-label="Retirer">×</button></span>`).join('') || '<span class="hint">Aucune recette pour l\'instant.</span>'}</div>
      <div class="ed-add"><input type="text" id="ed-a${i}" class="ed-add-i" data-bk="${i}" list="dl-recs" placeholder="Nom d'une recette" autocomplete="off"><button type="button" class="btn small" data-act="ed-add" data-bk="${i}">Ajouter</button></div></div>`;
  };
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="${sheetState.id ? 'ed-cancel' : 'close'}">Annuler</button><span class="grow sheet-title">${sheetState.id ? 'Modifier la collection' : 'Nouvelle collection'}</span><button class="btn primary small" data-act="ed-save">Enregistrer</button></div></div>
  <div class="sheet-body"><div class="inner wide form">
    <datalist id="dl-recs">${[...S.recipes].sort(byRecName).map(r => `<option value="${esc(r.name)}"></option>`).join('')}</datalist>
    <datalist id="dl-groups">${groups.map(g => `<option value="${esc(g)}"></option>`).join('')}</datalist>
    <div class="cols col-a">
      <section class="sec"><h2>La collection</h2>
        <label class="field" for="ed-name"><span>Nom</span><input type="text" id="ed-name" data-f="name" value="${esc(d.name)}" placeholder="ex. Cocktails d'hiver"></label>
        <label class="field" for="ed-cur"><span>Proposée par</span><input type="text" id="ed-cur" data-f="curator" value="${esc(d.curator)}" placeholder="ex. Bar Le Zinc"></label>
        <label class="field" for="ed-grp"><span>Catégorie</span><input type="text" id="ed-grp" data-f="group" list="dl-groups" value="${esc(d.group)}"></label>
        <label class="field" for="ed-desc"><span>Présentation courte</span><textarea id="ed-desc" data-f="desc" rows="3">${esc(d.desc)}</textarea></label>
      </section>
      <section class="panel"><h2>Publier pour tous</h2><p class="hint">La collection est enregistrée sur cet appareil. Pour la rendre visible par tous les utilisateurs, son code doit être ajouté au site.</p><div><button type="button" class="btn small" data-act="ed-export">Copier le code de la collection</button></div></section>
      <p class="err" id="ed-err" hidden></p>
    </div>
    <div class="cols col-b">
      <section class="sec"><h2>Contenu</h2><p class="hint">La page se lit de haut en bas, bloc par bloc. Elle s'adapte seule au téléphone : les recettes passent alors sur une colonne.</p>
        <div class="ed-blocks">${d.blocks.map(blk).join('') || '<p class="hint">Aucun bloc.</p>'}</div>
        <div class="ed-tools"><button type="button" class="btn small" data-act="ed-new" data-v="recipes">+ Bloc de recettes</button><button type="button" class="btn small" data-act="ed-new" data-v="text">+ Bloc de texte</button><button type="button" class="btn small" data-act="ed-new" data-v="tip">+ Astuce</button></div>
      </section>
    </div>
  </div></div>`;
  showSheet(); sh.scrollTop = top ? 0 : st;
}
function edAddRecipe(i) {
  const inp = $('#ed-a' + i); if (!inp) return;
  const k = norm(inp.value), r = S.recipes.find(x => norm(x.name) === k);
  if (!r) { toast('Recette introuvable : choisir un nom dans la liste.'); return; }
  const b = sheetState.draft.blocks[i]; b.ids = b.ids || [];
  if (!b.ids.includes(r.id)) b.ids.push(r.id);
  renderCollEditor(); const n = $('#ed-a' + i); if (n) n.focus();
}
function saveCollEditor() {
  const d = sheetState.draft, err = $('#ed-err');
  const errs = [];
  if (!d.name.trim()) errs.push('Le nom de la collection est requis.');
  if (!d.blocks.some(b => b.type === 'recipes' && (b.ids || []).length)) errs.push('Au moins une recette est requise.');
  if (errs.length) { err.textContent = errs.join('\n'); err.hidden = false; err.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  d.name = d.name.trim(); d.group = (d.group || '').trim() || 'Mes collections';
  S.collections = S.collections || [];
  const k = S.collections.findIndex(c => c.id === d.id);
  if (k >= 0) S.collections[k] = d; else S.collections.push(d);
  save(); toast(k >= 0 ? 'Collection mise à jour' : 'Collection créée');
  if (k >= 0) history.back(); else { restoring = true; openCollection(d.id); restoring = false; replaceNav(); }
}

/* ---------- données ---------- */
function renderData(m) {
  m.innerHTML = `<h1 class="view">Données</h1>
  <div class="data-grid">
  ${accPanel()}
  ${cmDataPanels()}
  <section class="panel"><h2>Sur cet appareil</h2>
    <p>${ACC.s ? "Les recettes, le bar, les notes et les listes sont aussi enregistrés sur cet appareil, dans ce navigateur : l'appli marche hors ligne." : "Les recettes, le bar, les notes et les listes sont enregistrés sur cet appareil, dans ce navigateur. Rien n'est envoyé en ligne sans compte."}</p>
    <p class="hint" id="st-size">Calcul de l'espace utilisé…</p>
    ${storageOK ? '' : `<p class="warn">Ce navigateur bloque l'enregistrement : les modifications seront perdues à la fermeture. Penser à télécharger une sauvegarde ci-dessous.</p>`}
  </section>
  <section class="panel"><h2>Appli</h2>${installBlock()}<p class="hint">Version ${APP_VERSION} · ${S.recipes.length} recettes, ${Object.keys(S.ings).length} ingrédients</p><p class="hint">Catalogue : ${CAT_STAMP ? `en ligne, reçu le ${new Date(CAT_AT).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}` : 'copie intégrée à l\'appli'}.</p><div class="row-btns"><button type="button" class="btn small" data-act="cat-refresh">Vérifier les nouveautés</button></div></section>
  <section class="panel"><h2>Ma verrerie</h2><p class="hint">${(S.glasses || []).length ? `${S.glasses.length} ${plural(S.glasses.length, 'verre')} : les recettes s'ajustent à leur contenance.` : "Indiquer la contenance de ses verres pour que les recettes s'ajustent et les remplissent."}</p><div class="row-btns"><button class="btn small" data-act="go-glasses">${(S.glasses || []).length ? 'Gérer Ma verrerie' : 'Ajouter mes verres'}</button></div></section>
  ${adminPanel()}
  <section class="panel"><h2>À propos</h2><p class="hint">Éditeur, sources des recettes, crédits des photos, polices ; données enregistrées et droits.</p><div class="row-btns"><button class="btn small" data-act="view" data-v="about">Mentions légales</button><button class="btn small" data-act="view" data-v="privacy">Confidentialité</button><button class="btn small" data-act="view" data-v="terms">Conditions d'utilisation</button><button class="btn small" data-act="intro-replay">Revoir la présentation</button></div>
    ${reportHTML()}</section>
  ${photoReviewPanel()}
  <section class="panel"><h2>Sauvegarder</h2>
    <p class="hint">Un fichier de sauvegarde permet de ne rien perdre, ou de passer sur un autre appareil. Les photos sont incluses.</p>
    <div class="row-btns"><button class="btn primary small" data-act="dl-exp">Télécharger une sauvegarde</button><button class="btn small" data-act="copy-exp">Copier en texte</button></div>
  </section>
  <section class="panel"><h2>Restaurer</h2>
    <p class="hint">Remplace toutes les données actuelles${ACC.s ? ' (aussi dans le compte)' : ''} par une sauvegarde : un fichier téléchargé ici, ou le texte copié depuis l'ancienne version de Zeste.</p>
    <div><button type="button" class="btn small" data-act="imp-pick">Choisir un fichier de sauvegarde</button><input type="file" id="imp-file" class="file-hidden" tabindex="-1" aria-hidden="true" accept=".json,application/json,text/plain"></div>
    <p class="hint" id="imp-name">${UI.impName ? esc('Fichier prêt : ' + UI.impName) : ''}</p>
    <label class="field" for="imp-text"><span>Ou coller le texte d'une sauvegarde</span><textarea id="imp-text" rows="4"></textarea></label>
    <p class="err" id="imp-err" hidden></p>
    <div class="row-btns"><button class="btn small danger" data-act="import">${UI.confirm === 'import' ? 'Confirmer : remplacer les données' : 'Restaurer'}</button></div>
  </section>
  <section class="panel"><h2>Tout effacer</h2>
    <p class="hint">Efface le bar, les listes, les étoiles, les avis, les créations, la verrerie et le carnet de cet appareil, et recharge le catalogue.${ACC.s ? ' Avec un compte connecté, ils sont aussi effacés du compte.' : ''}</p>
    <div class="row-btns"><button class="btn small danger" data-act="reset">${UI.confirm === 'reset' ? 'Confirmer : tout effacer' : 'Tout effacer'}</button></div>
  </section>
  </div>`;
  shelterStatus(); cmSeen();
  const el = $('#st-size');
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { if (el) el.textContent = `Espace utilisé : ${fr((e.usage || 0) / 1048576)} Mo.`; }).catch(() => { if (el) el.textContent = ''; });
  else if (el) el.textContent = '';
}

/* Suivi des licences de photos, visible seulement pendant le développement (voir PHOTO_STATUS dans data.js). */
/* Texte d'état de la mise à l'abri : combien des photos à revoir sont déjà dans l'espace privé. */
function shelterStatus() {
  if (!$('#shelter-st')) return;
  const ids = reviewIds();
  reviewHave().then(have => {
    const n = ids.filter(id => have.has(reviewName(id))).length, st = $('#shelter-st'); if (!st) return;
    UI.shelter = n === ids.length ? `Les ${n} photos sont à l'abri.` : `${n} sur ${ids.length} à l'abri.`; st.textContent = UI.shelter;
  }).catch(e => { const st = $('#shelter-st'); if (st) st.textContent = /not found|introuvable/i.test(e.message) ? "Espace privé absent : lancer d'abord supabase/photos-revue.sql." : 'État inconnu (hors ligne ?).'; });
}
function photoReviewPanel() {
  if (PUBLIC_RELEASE) return '';
  const g = { ok: [], test: [], unverified: [] };
  Object.keys(PHOTOS).forEach(id => { const r = BUILTIN.get(id); if (r) g[photoState(id)].push(r); });
  const line = r => { const c = r.photoCredit; return `<li><b>${esc(r.name)}</b> · ${c && c.by ? esc(c.by) + (c.lic ? ' (' + esc(c.lic) + ')' : '') : 'sans crédit'}</li>`; };
  const n = g.ok.length;
  return `<section class="panel"><h2>Photos avant la 1.0</h2>
    <p class="hint">${n} validée${n > 1 ? 's' : ''}, ${g.test.length} pour les essais seulement, ${g.unverified.length} à vérifier. Seules les photos validées seront dans la version publique : les autres reviendront à l'illustration du verre.</p>
    ${g.test.length ? `<h3 class="lbl">Pour les essais seulement</h3><ul class="pstat">${g.test.map(line).join('')}</ul>` : ''}
    ${g.unverified.length ? `<h3 class="lbl">À vérifier</h3><ul class="pstat">${g.unverified.map(line).join('')}</ul>` : ''}
    ${ADMIN.ok && reviewIds().length ? `<h3 class="lbl">Mise à l'abri</h3>
    <p class="hint">À la 1.0, ces photos quittent le site public. Copiées avant dans l'espace privé de la base, elles restent visibles en mode admin, le temps de les remplacer.</p>
    <p class="hint" id="shelter-st">${UI.shelter || 'Vérification de l\'espace privé…'}</p>
    <div class="row-btns"><button class="btn small" data-act="photos-shelter">Copier les photos dans l'espace privé</button></div>` : ''}
  </section>`;
}

/* ---------- à propos et crédits ---------- */
/* « Signaler un problème » : un e-mail pré-rempli vers l'adresse de contact, avec la version et l'appareil (rien d'autre, et la personne
   le relit avant de l'envoyer). Aucun outil de suivi d'erreurs : ce serait un traceur tiers. */
function reportURL() {
  const tail = `Zeste ${APP_VERSION} · ${isStandalone() ? 'appli installée' : 'navigateur'} · écran ${innerWidth} × ${innerHeight}\n${navigator.userAgent}`;
  const body = `Le problème (écran, ce qui était attendu, ce qui s'est passé) :\n\n\n\n—\nInformations techniques, à garder pour aider à comprendre :\n${tail}`;
  return `mailto:${ZESTE_CONTACT}?subject=${encodeURIComponent('Zeste : signaler un problème')}&body=${encodeURIComponent(body)}`;
}
const reportHTML = () => `<p class="hint">Un bug, une recette fausse, une photo à créditer ? <a href="${esc(reportURL())}" data-report>Signaler un problème</a> par e-mail à ${esc(ZESTE_CONTACT)}.</p>`;
/* Éditeur et hébergeur (loi pour la confiance dans l'économie numérique), sources, crédits, santé. */
const EDITOR = 'Noé PERRIER';
function renderAbout(m) {
  const photos = `<section class="panel"><h2>Photos</h2>
    <p>Les photos sous licence libre sont créditées sous chaque image, sur la fiche de la recette (auteur, source et licence).</p>
    ${PUBLIC_RELEASE ? '<p class="hint">Les photos sans mention ont été réalisées pour Zeste.</p>' : '<p class="hint">Version de développement : certaines photos n\'ont pas encore de licence validée.</p>'}</section>`;
  m.innerHTML = `<h1 class="view">Mentions légales</h1>
  <div class="about">
  <p class="legal-big">L'abus d'alcool est dangereux pour la santé. À consommer avec modération.</p>
  <section class="panel" id="editeur"><h2>Éditeur</h2>
    <p>Zeste est édité par ${EDITOR}, à titre personnel et non professionnel, qui en est aussi le directeur de la publication. Contact : <a href="mailto:${ZESTE_CONTACT}">${ZESTE_CONTACT}</a>.</p>
    <p>Zeste est gratuit, sans publicité, et ne vend pas d'alcool. Il s'adresse aux personnes majeures.</p></section>
  <section class="panel"><h2>Hébergement</h2>
    <p>Site : GitHub Pages, de GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis.</p>
    <p>Base de données, comptes et photos : Supabase, Inc., serveurs en Irlande (Union européenne). Détails dans <button class="linkish" data-act="view" data-v="privacy">Confidentialité</button>.</p></section>
  <section class="panel"><h2>Recettes</h2>
    <p>La source de chaque recette (auteur, bar, ouvrage) figure en haut de sa fiche, avec un lien quand il existe. Les recettes classiques appartiennent à la tradition des bars.</p>
    <p class="hint">Les marques citées appartiennent à leurs propriétaires. Zeste n'est lié à aucune d'elles.</p>
  </section>
  ${photos}
  ${keepAboutHTML()}
  <section class="panel"><h2>Polices</h2><p>Big Shoulders Display, Karla, Spline Sans Mono et Pridi, sous licence SIL Open Font License (<a href="fonts/OFL.txt" target="_blank" rel="noopener">auteurs et texte de la licence</a>).</p></section>
  <section class="panel"><h2>Appli</h2><p class="hint">Zeste, version ${APP_VERSION}.</p>
    ${reportHTML()}
    <div class="row-btns"><button class="btn small" data-act="view" data-v="data">← Données</button><button class="btn small" data-act="view" data-v="privacy">Confidentialité</button></div></section>
  </div>`;
}
/* Confidentialité : les informations de l'article 13 du RGPD, dans l'ordre où on les cherche. */
function renderPrivacy(m) {
  const sec = (id, t, body) => `<section class="panel"${id ? ` id="${id}"` : ''}><h2>${t}</h2>${body}</section>`;
  m.innerHTML = `<h1 class="view">Confidentialité</h1>
  <div class="about" id="confidentialite">
  ${sec('', 'En bref', `<p>Zeste n'affiche aucune publicité et ne dépose aucun cookie. Une mesure d'audience anonyme (Umami, données stockées dans l'Union européenne) compte les visites et les écrans ouverts, et peut être refusée en un geste : voir <button type="button" class="linkish" data-act="aud-see">Mesure d'audience</button>. À part elle, rien n'est chargé chez un tiers : les polices viennent de Zeste, les photos de sa base. Sans cookie de suivi, aucun bandeau de consentement n'est nécessaire.</p>
    <p>Le compte est facultatif : sans lui, l'appli fonctionne entièrement sur l'appareil.</p>`)}
  ${sec('', 'Responsable', `<p>${EDITOR}, éditeur de Zeste. Pour toute question ou demande : <a href="mailto:${ZESTE_CONTACT}">${ZESTE_CONTACT}</a>.</p>`)}
  ${sec('', 'Sans compte', `<p>Les données (bar, listes, étoiles, avis, créations, photos, verrerie, carnet) restent sur l'appareil, dans le stockage du navigateur. Seul le catalogue de recettes est téléchargé depuis la base en ligne de Zeste.</p>
    <p>Comme pour tout site, l'hébergeur du site et celui de la base reçoivent l'adresse IP et le type de navigateur pour répondre, et les gardent un temps dans leurs journaux techniques. Zeste ne s'en sert pas.</p>`)}
  ${sec('', 'Avec un compte', `<p>L'adresse e-mail sert à la connexion, à la confirmation de l'adresse, au mot de passe oublié, au code de suppression du compte et à l'avertissement avant l'effacement d'un compte inutilisé ; ces e-mails partent par Brevo. Le mot de passe n'est jamais enregistré en clair.</p>
    <p>Les données perso (bar, listes, étoiles, avis, créations, préparations maison, collections, liste de courses, réglages, verrerie, carnet) sont enregistrées dans la base de Zeste, lisibles par le compte seul. Les photos des créations sont rangées à une adresse longue et non publiée, que connaissent seulement ceux à qui la recette est montrée (invités d'une party compris).</p>
    <p>Le compte se supprime depuis Données › Compte › Supprimer le compte, après confirmation par un code envoyé par e-mail : tout ce qui est enregistré en ligne est alors effacé (données, photos, party en cours). Les données de l'appareil restent, sans compte.</p>`)}
  ${sec('', 'Zeste party', `<p>L'hôte choisit ce que voient ses invités : bar, créations, listes, étoiles, avis publics. Les avis privés, la liste de courses et l'adresse e-mail ne sont jamais partagés. Les invités n'ont pas besoin de compte : seuls leur prénom et leurs envies sont envoyés à l'hôte. Un code de party erroné garde l'adresse IP une heure, pour limiter les essais. Tout le journal de la party est effacé du serveur 48 h après la fin, ou tout de suite à la demande de l'hôte.</p>
    <p>La fiche de la soirée est calculée sur l'appareil de l'hôte et n'est envoyée nulle part par Zeste : l'hôte la partage lui-même s'il le souhaite. Elle est sans prénoms par défaut.</p>`)}
  ${sec('publications', 'Publications pour tous', `<p>Une création proposée à tous est signée du nom affiché choisi dans le compte (jamais de l'adresse e-mail) ; une fois validée par la modération, la recette, sa photo et ce nom sont visibles par tous les utilisateurs de Zeste, même sans compte. La modération voit les demandes (avec la date de la certification et le motif d'un retrait) et les signalements, sans connaître l'adresse e-mail de personne. L'auteur d'une recette ne sait pas qui l'a signalée.</p>
    <p>À la suppression du compte, les recettes publiées restent dans le catalogue, sans le nom : « Création d'un ancien membre ». Les demandes en attente partent avec le compte. Détails dans les <button class="linkish" data-act="view" data-v="terms">Conditions d'utilisation</button>.</p>`)}
  ${sec('tendances', 'Tendances', `<p>Les rangées « Les plus aimés » et « Préparés en ce moment » de l'accueil sont calculées une fois par nuit, dans la base, à partir des étoiles et du carnet des comptes : seules les recettes du catalogue comptent (jamais les créations perso), et une recette n'apparaît qu'à partir de 5 comptes. Seuls des totaux sont publiés (nombre de comptes, moyenne des étoiles) : personne ne voit qui a noté ou préparé quoi. Sans compte, rien n'est compté.</p>
    <p>Chaque compte peut s'y opposer à tout moment, dans Données › Compte : la case « Compter les étoiles et le carnet de ce compte dans les tendances » se décoche, et le calcul de la nuit suivante ne le compte plus.</p>`)}
  ${sec('audience', "Mesure d'audience", `<p>Pour savoir combien de personnes utilisent Zeste, combien de temps, quels écrans servent et si l'on y revient, chaque écran ou fenêtre ouvert est compté par Umami, avec des données stockées dans l'Union européenne. Partent seulement : le nom de l'écran (« bar », « recette »… jamais quelle recette, ni le contenu de l'appli, ni un lien de party), la langue, la taille de l'écran, le navigateur, le système, le type d'appareil, le pays (déduit de l'adresse IP), le site d'où vient la visite et si l'appli est installée.</p>
    <p>Aucun cookie n'est déposé et rien n'est lié au compte. L'adresse IP n'est pas conservée : Umami s'en sert, avec le navigateur, pour calculer un identifiant de visiteur haché qui change chaque mois et ne permet pas de retrouver qui que ce soit. Seuls des totaux sont consultés. Le réglage « Ne pas me pister » (Do Not Track) du navigateur est respecté.</p>
    <p class="hint">Les appareils de l'équipe (administration, modération) ne sont jamais comptés.</p>
    <div id="aud-panel">${audPanelHTML()}</div>`)}
  ${sec('', 'Pourquoi, et sur quelle base', `<ul class="plain">
    <li><b>Compte, synchronisation, party, e-mails de sécurité, publications</b> : pour fournir le service demandé (exécution du contrat).</li>
    <li><b>Modération et signalements</b> : pour garder un catalogue sûr et répondre aux obligations d'un hébergeur de contenus (intérêt légitime, obligation légale).</li>
    <li><b>Tendances de l'accueil</b> : pour faire découvrir les recettes appréciées, à partir de totaux anonymes, avec opposition possible à tout moment (intérêt légitime).</li>
    <li><b>Effacement des comptes inutilisés depuis 2 ans</b> : pour ne pas garder de données sans raison (obligation légale de limiter la durée de conservation).</li>
    <li><b>Mesure d'audience</b> : pour savoir comment Zeste est utilisé et l'améliorer, à partir de statistiques anonymes, avec opposition à tout moment (intérêt légitime).</li>
    <li><b>Limite des essais de code, journaux techniques</b> : pour protéger le service contre les abus (intérêt légitime).</li></ul>`)}
  ${sec('', 'Prestataires', `<ul class="plain">
    <li><b>Supabase</b> : base de données, comptes et photos, serveurs en Irlande (Union européenne).</li>
    <li><b>Brevo</b> (France) : envoi des e-mails du compte.</li>
    <li><b>GitHub</b> (États-Unis) : hébergement du site (GitHub Pages).</li>
    <li><b>Umami</b> : mesure d'audience sans cookie, données stockées dans l'Union européenne.</li>
    <li><b>OVH</b> (France) : nom de domaine et boîte ${ZESTE_CONTACT}.</li></ul>
    <p class="hint">Supabase, GitHub et Umami sont des sociétés américaines : un accès depuis les États-Unis reste possible, encadré par les clauses contractuelles types de la Commission européenne ou le cadre de protection des données UE–États-Unis. Aucune donnée n'est vendue ni cédée.</p>`)}
  ${sec('', 'Durées', `<ul class="plain">
    <li>Données du compte : jusqu'à la suppression du compte, ou après 2 ans sans utilisation. Dans ce cas, un e-mail prévient un mois avant l'effacement, et il suffit d'ouvrir Zeste avec le compte pour le garder. Compte jamais confirmé : 30 jours.</li>
    <li>Journal d'une party : 48 h après la fin. Code de party erroné : 1 h.</li>
    <li>Tendances : remplacées chaque nuit ; seules les préparations du carnet des 30 derniers jours comptent pour « Préparés en ce moment ».</li>
    <li>Recette publiée : tant qu'elle n'est pas retirée (le nom part avec le compte). Demandes traitées et signalements : 1 an.</li>
    <li>Mesure d'audience : l'identifiant de visiteur change chaque mois ; les totaux, anonymes, restent consultables selon l'offre d'Umami.</li>
    <li>E-mails reçus à ${ZESTE_CONTACT} : le temps de traiter la demande.</li></ul>`)}
  ${sec('droits', 'Droits', `<p>Chacun peut accéder à ses données, les corriger, les effacer, les récupérer, s'opposer à un traitement ou en demander la limitation. La plupart se font directement dans l'appli : tout est visible et modifiable, Données › Sauvegarder donne une copie complète (fichier .json), et le compte se supprime en libre-service.</p>
    <p>Pour le reste, écrire à <a href="mailto:${ZESTE_CONTACT}">${ZESTE_CONTACT}</a> ; la réponse arrive sous un mois. En cas de désaccord, une réclamation peut être adressée à la CNIL (<a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener">cnil.fr/fr/plaintes</a>).</p>`)}
  <section class="panel"><div class="row-btns"><button class="btn small" data-act="view" data-v="data">← Données</button><button class="btn small" data-act="view" data-v="about">Mentions légales</button></div></section>
  </div>`;
}

/* ---------- feuilles ---------- */
function showSheet() { $('#sheet').hidden = false; lockScroll(); if (!makeOpen()) makeWake(false); audScreen(); }
function closeSheetRaw() { flushNote(); const sh = $('#sheet'); sh.hidden = true; sh.innerHTML = ''; sheetState = null; UI.confirm = null; makeWake(false); unlockScroll(); render(); }

/* ---------- navigation et bouton « retour » du téléphone ----------
   L'accueil est la racine : un onglet se place juste au-dessus, chaque fiche ouverte s'empile.
   Le retour revient donc à l'écran précédent, puis à l'accueil, et ne quitte l'appli que depuis l'accueil. */
let restoring = false;
const navDepth = () => (history.state && history.state.z && history.state.i) || 0;
function navState(inc) { return { z: 1, i: navDepth() + (inc || 0), view: UI.view, sheet: sheetState ? { type: sheetState.type, id: sheetState.id || null, back: sheetState.back || null } : null }; }
function pushNav() { if (!restoring) history.pushState(navState(1), ''); }
/* replaceNav garde le marqueur « ing » (entrée créée par un clic sur un ingrédient : l'accueil ne doit pas faire « retour » vers la fiche)
   et, sur les autres entrées (fiches), les filtres à restaurer. L'entrée « ing » perd les siens : elle n'en a plus besoin une fois remplacée. */
function replaceNav() { const s = history.state || {}, x = navState(); if (s.ing) x.ing = true; else if (s.filt) { x.filt = s.filt; if (s.filtFirst) x.filtFirst = true; } if (s.scroll) x.scroll = s.scroll; history.replaceState(x, ''); }
function applyFilt(b) { UI.f = structuredClone(b.f); UI.q = b.q; UI.avail = b.avail; }
/* On quitte une feuille (collection, par exemple) pour une autre : sa position est gardée dans l'entrée d'historique, le retour la remet. */
function keepSheetScroll() { if (!restoring && sheetState && history.state && history.state.z) history.replaceState({ ...history.state, scroll: $('#sheet').scrollTop }, ''); }
function closeSheet() { if (history.state && history.state.z && history.state.sheet) history.back(); else closeSheetRaw(); }
function goBack() { closeSheet(); }
function navView(v) {
  /* Réappuyer sur l'onglet courant remonte en haut de la page, sans toucher aux filtres. */
  if (v === UI.view && !sheetState) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  const fromHome = UI.view === 'home';
  UI.view = v; window.scrollTo(0, 0); render();
  if (v === 'home') { const d = navDepth(); if (!fromHome && d > 0) { if (UI.filtBase) { applyFilt(UI.filtBase); UI.filtBase = null; } history.go(-d); } else replaceNav(); }
  else if (fromHome) pushNav(); else replaceNav();
}
window.addEventListener('popstate', e => {
  const st = e.state; if (!st || !st.z) return;
  if (st.filt) { applyFilt(st.filt); if (st.filtFirst) UI.filtBase = null; }
  if (!$('#pick').hidden) closePick();
  if (!$('#crop').hidden) closeCrop();
  if (!$('#share').hidden) closeShare();
  applyNav(st);
});
/* Remet l'écran décrit par une entrée d'historique (retour du téléphone, ou rechargement de la page). */
function applyNav(st) {
  restoring = true;
  try {
    UI.view = st.view || 'home';
    const sh = st.sheet;
    if (!sh) { if (sheetState) closeSheetRaw(); else render(); }
    else {
      render();
      if (sh.type === 'detail') openDetail(sh.id, false, sh.back);
      else if (sh.type === 'coll') openCollection(sh.id);
      else if (sh.type === 'form') openForm(sh.id);
      else if (sh.type === 'colled') openCollEditor(sh.id);
      else if (sh.type === 'prep') openPrep(sh.id);
      else if (sh.type === 'pform') openPrepForm(sh.id);
      else if (sh.type === 'ing') openIngInfo(sh.id);
      else if (sh.type === 'party') openParty();
      else if (sh.type === 'make') openMake('r', sh.id);
      else if (sh.type === 'pmake') openMake('p', sh.id);
      if (st.scroll) { const box = $('#sheet'), y = st.scroll; box.scrollTop = y; requestAnimationFrame(() => { box.scrollTop = y; }); }
    }
  } finally { restoring = false; }
}

/* ---------- formulaire en cours et rechargement de la page ----------
   Une actualisation (sur mobile, un glissement vers le bas suffit) ne doit pas faire perdre une recette en cours de saisie.
   Quand la page est quittée avec un formulaire ouvert, il est copié tel quel (valeurs comprises) dans sessionStorage,
   propre à l'onglet et conservé au rechargement. Au redémarrage, l'écran est rouvert d'après l'historique, puis le formulaire est remis. */
const FORM_TYPES = ['form', 'pform', 'colled'], DRAFT_KEY = 'zeste-brouillon';
function keepDraft() {
  if (!sheetState || !FORM_TYPES.includes(sheetState.type)) return;
  const sh = $('#sheet');
  sh.querySelectorAll('input, textarea, select').forEach(el => {
    if (el.tagName === 'TEXTAREA') el.textContent = el.value;
    else if (el.tagName === 'SELECT') [...el.options].forEach(o => o.toggleAttribute('selected', o.selected));
    else if (el.type === 'checkbox' || el.type === 'radio') el.toggleAttribute('checked', el.checked);
    else if (el.type !== 'file') el.setAttribute('value', el.value);
  });
  const st = {}; Object.keys(sheetState).forEach(k => { if (!(sheetState[k] instanceof Map)) st[k] = sheetState[k]; });
  try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ st, html: sh.innerHTML, scroll: sh.scrollTop, rowN })); }
  catch (e) { try { sessionStorage.removeItem(DRAFT_KEY); } catch (e2) { } }
}
window.addEventListener('pagehide', keepDraft);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') keepDraft(); });
/* Au démarrage : reprend l'écran d'avant le rechargement et, si c'était un formulaire, son contenu. */
function restoreAfterReload(st) {
  let d = null;
  try { d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null'); sessionStorage.removeItem(DRAFT_KEY); } catch (e) { }
  if (!st || !st.z || (!st.sheet && (st.view || 'home') === 'home')) return false;
  applyNav(st);
  if (d && d.st && sheetState && st.sheet && d.st.type === sheetState.type && (d.st.id || null) === (sheetState.id || null)) {
    const sh = $('#sheet');
    sh.innerHTML = d.html; Object.assign(sheetState, d.st); rowN = Math.max(rowN, +d.rowN || 0);
    sh.scrollTop = d.scroll || 0; requestAnimationFrame(() => { sh.scrollTop = d.scroll || 0; });
  }
  return true;
}

function rateHTML(id, rt) {
  const st = '<span>★</span>'.repeat(5);
  return `<div class="rate"><div class="rate-stars" role="slider" tabindex="0" aria-label="Note" aria-valuemin="0" aria-valuemax="5" aria-valuenow="${rt}" aria-valuetext="${rt ? fmtRating(rt) + ' sur 5' : 'Pas de note'}" data-id="${esc(id)}" data-v="${rt}"><span class="r-bg">${st}</span><span class="r-fg" style="width:${rt / 5 * 100}%">${st}</span></div><span class="rate-l">${rt ? fmtRating(rt) + '/5' : 'Pas encore noté'}</span>${rt ? `<button class="btn link small" data-act="rate-clear" data-id="${esc(id)}">Effacer</button>` : ''}</div>`;
}
/* Source de la recette : le texte (source ou auteur) est dans le bandeau au-dessus du titre ; s'il y a un lien (http ou https),
   c'est ce texte qui devient cliquable. */
const sourceURL = r => /^https?:\/\//i.test(r.url || '') ? r.url : '';
/* Crédit d'une photo sous licence libre ; le lien n'est affiché que s'il commence par http(s). */
const creditWho = c => /^https?:\/\//.test(c.url || '') ? `<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.by)}</a>` : esc(c.by);
/* Lien vers le texte de la licence, quand elle est reconnue (CC BY, BY-SA, BY-ND, BY-NC…, CC0, Unsplash). */
function licURL(lic) {
  const t = String(lic || '').trim(), m = /^CC (BY(?:-NC)?(?:-SA|-ND)?) (\d\.\d)$/i.exec(t);
  if (m) return `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/deed.fr`;
  if (/^CC0( 1\.0)?$/i.test(t)) return 'https://creativecommons.org/publicdomain/zero/1.0/deed.fr';
  if (/^licence unsplash$/i.test(t)) return 'https://unsplash.com/license';
  return '';
}
const licHTML = lic => { const u = licURL(lic); return u ? `<a href="${u}" target="_blank" rel="noopener noreferrer license">${esc(lic)}</a>` : esc(lic); };
function creditHTML(r) {
  const c = r.photoCredit; if (!c || !c.by || !okPhoto(r.photo)) return photoFlagHTML(r);
  return `<p class="photo-credit">Photo : ${creditWho(c)}${c.lic ? ' · ' + licHTML(c.lic) : ''}</p>` + photoFlagHTML(r);
}
/* En développement seulement : rappelle le statut de licence d'une photo du dossier photos/ (PHOTO_STATUS dans data.js). */
function photoFlagHTML(r) {
  if (reviewSrc(r) && !okPhoto(r.photo)) return '<p class="photo-credit photo-flag">Photo à vérifier, visible en mode admin seulement : elle n\'est pas dans la version publique.</p>';
  if (PUBLIC_RELEASE || r.src !== 'builtin' || !/^photos\//.test(r.photo || '')) return '';
  const s = photoState(r.id); if (s === 'ok') return '';
  return `<p class="photo-credit photo-flag">${s === 'test' ? 'Photo pour les essais seulement : elle sera retirée de la version publique.' : 'Licence de la photo à vérifier : elle ne sera pas dans la version publique tant qu\'elle n\'est pas validée.'}</p>`;
}
const SERV_PRESETS = [1, 2, 4, 8, 12];
/* Une recette est donnée pour un verre, ou pour un volume (pichet, carafe) quand r.batch = { ml }.
   Le réglage de la fiche et de la liste de courses porte sur des verres, ou sur un volume en ml. */
const batchBase = r => (r && r.batch && +r.batch.ml > 0) ? +r.batch.ml : 0;
const fmtVol = ml => fr(ml / 1000) + ' L';
function servCfg(r) {
  const b = batchBase(r);
  if (!b) return { vol: false, base: 1, step: 1, min: 1, max: 60, presets: SERV_PRESETS, fmt: n => `${n} ${plural(n, 'verre')}` };
  const step = b <= 1000 ? 250 : b <= 5000 ? 500 : 1000;
  return { vol: true, base: b, step, min: step, max: 50000, fmt: fmtVol, presets: [...new Set([b / 2, b, b * 2, b * 5].map(v => Math.round(v / 10) * 10))].filter(v => v >= step) };
}
const servAmt = r => { const a = UI.serv[r.id]; if (a > 0) return a;
  if (r.glass && batchBase(r)) { const f = fitOf(r); if (f.state === 'von') return clampServ(servCfg(r), f.vol); } // recette au volume : celui de la carafe
  return servCfg(r).base; };
const servK = r => servAmt(r) / servCfg(r).base;
const clampServ = (c, v) => Math.max(c.min, Math.min(c.max, v));
const stepperHTML = (act, r, amt, label) => { const c = servCfg(r); return `<span class="stepper" role="group" aria-label="${esc(label)}"><button data-act="${act}" data-id="${esc(r.id)}" data-v="-1" aria-label="${c.vol ? 'Moins' : 'Un verre de moins'}"${amt <= c.min ? ' disabled' : ''}>−</button><span class="stepper-v">${c.vol ? `<b>${esc(c.fmt(amt))}</b>` : `<b>${amt}</b> ${plural(amt, 'verre')}`}</span><button data-act="${act}" data-id="${esc(r.id)}" data-v="1" aria-label="${c.vol ? 'Plus' : 'Un verre de plus'}"${amt >= c.max ? ' disabled' : ''}>+</button></span>`; };
const presetsHTML = (act, c, amt) => `<span class="seg mini" role="group" aria-label="${c.vol ? 'Choisir un volume' : 'Choisir un nombre de verres'}">${c.presets.map(n => `<button data-act="${act}" data-v="${n}" class="${n === c.base ? 'base ' : ''}${amt === n ? 'on' : ''}" aria-pressed="${amt === n}"${n === c.base ? ' title="Quantité de la recette"' : ''}>${c.vol ? esc(fmtVol(n)) : n}</button>`).join('')}</span>`;
function servRow(r, a1 = 'serv', a2 = 'serv-set') {
  const c = servCfg(r), amt = servAmt(r);
  return `<div class="serv-row">${stepperHTML(a1, r, amt, c.vol ? 'Volume' : 'Nombre de verres')}${presetsHTML(a2, c, amt)}</div>`;
}

/* ---------- verrerie : la recette s'ajuste à la contenance du verre ----------
   S.glasses : les verres de l'utilisateur, [{ id, type (un des GLASSES), name, ml, def }] ; un verre par défaut par type.
   S.glassPick : verre choisi sur une fiche, { idRecette: idVerre | 'orig' } ('orig' : recette d'origine, sans ajustement).
   Le volume servi = ingrédients + dilution (selon la méthode) ; il vise la contenance × le remplissage, qui dépend de la glace
   dans le verre (r.ice : 'sans', 'glacons', 'pilee' ; deviné d'après les étapes quand il n'est pas renseigné).
   Les allongeurs (eau gazeuse, tonic, soda, vin effervescent…) absorbent l'écart quand ils le peuvent : le reste de la recette
   ne bouge pas, pour ne pas doubler l'alcool d'un highball servi dans un grand verre. « À compléter » remplit le verre de lui-même.
   Les recettes données pour un volume (r.batch : pichet, bol) ne s'ajustent pas. */
const ICE = [['sans', 'Sans glace'], ['peu', 'Quelques glaçons'], ['glacons', 'Sur glaçons'], ['pilee', 'Sur glace pilée']];
const ICE_FILL = { sans: .8, peu: .7, glacons: .6, pilee: .5 };
/* Verres qu'on ne remplit pas : un verre à vin se sert au tiers sans glace. */
const TYPE_FILL = { 'Verre à vin': { sans: .35, peu: .4, glacons: .5, pilee: .45 }, 'Tasse': { sans: .95 }, 'Shooter': { sans: .9 } }; // une tasse se remplit presque jusqu'au bord
/* Alcool pur au-delà duquel la recette n'est plus augmentée (36 mL, environ 3 verres standard), sauf si l'original en contient déjà plus. */
const ALC_MAX = 36;
const VOL_DIL = { 'Shaker': .25, 'Verre à mélange': .18, 'Dans le verre': .1, 'Dans un pichet': .05, 'À la casserole': 0, 'Blender': .9 };
const ICE_TYPES = ['Highball', 'Old fashioned', 'Hurricane', 'Mug cuivre', 'Timbale'], NEAT_TYPES = ['Coupe', 'Martini', 'Flûte', 'Tasse', 'Irish coffee', 'Shooter'];
/* Verres des cocktails courts (old fashioned sur glace ou un gros glaçon, julep en timbale) : ils restent bas dans le verre, c'est voulu.
   Une tasse, elle, se remplit : un vin chaud de 150 mL dans une grande tasse est augmenté (dans la limite d'alcool).
   La recette n'y est jamais augmentée, seulement réduite si le verre est trop petit. */
const SHORT_TYPES = ['Old fashioned', 'Timbale'];
const FIT_MIN = .5, FIT_MAX = 2;
/* Émulsifiants : volume d'une pièce (œuf compté « 1 ») et mousse ajoutée au shaker, en part de leur volume. */
const EMUL = { 'blanc-oeuf': { ml: 30, foam: 1 }, 'aquafaba': { foam: 1 }, 'oeuf': { ml: 50, foam: .5 }, 'jaune-oeuf': { ml: 18, foam: .3 }, 'fee-foamer': { foam: 0 } };
/* Grands contenants de Ma verrerie (carafe, pichet, jarre, bol à punch) : une recette donnée au volume (r.batch) prend le volume du récipient, rempli à 90 % pour servir sans renverser. */
const VESSEL = 'Grand contenant', VESSEL_FILL = .9, GLASS_TYPES = [...GLASSES, VESSEL];
const fitType = r => batchBase(r) ? VESSEL : r.glass;
const vesselMl = g => Math.max(250, Math.round(g.ml * VESSEL_FILL / 50) * 50);
/* Glace servie dans le verre, d'après les étapes : on écarte celles du shaker, du verre à mélange et du blender. */
function inferIce(r) {
  let ice = '';
  (r.steps || []).forEach(s => {
    let t = norm(s).replace(/glace (a la |a )?vanille|boules? de glace/g, '');
    if (/shaker|verre a melange|mixer|blender/.test(t)) return; // glace du shaker, du verre à mélange ou du blender : pas dans le verre
    if (/sans (glace|glacons)\b/.test(t)) { if (!ice) ice = 'sans'; t = t.replace(/sans (glace|glacons)\b/g, ''); }
    if (/carafe|pichet|^remuer/.test(t) || !/\bglaces?\b|\bglacons?\b/.test(t)) return;
    if (/pilee|concassee/.test(t)) ice = 'pilee';
    else if (/quelques glacons|un peu de glace|un ou deux glacons|deux ou trois glacons/.test(t)) { if (ice !== 'pilee') ice = 'peu'; }
    else if (ice !== 'pilee' && ice !== 'peu') ice = 'glacons';
  });
  return ice;
}
/* Sans indication : d'après la méthode et le type de verre (un highball se sert sur glaçons, une coupe sans). */
const iceGuess = r => inferIce(r) || (['Blender', 'À la casserole'].includes(r.method) ? 'sans' : ICE_TYPES.includes(r.glass) ? 'glacons' : 'sans');
const iceOf = r => ICE.some(([k]) => k === r.ice) ? r.ice : iceGuess(r);
const iceLabel = k => (ICE.find(([x]) => x === k) || ICE[0])[1];
/* Glace dans un verre d'un autre type que celui de la recette : celle de la recette, sauf contre-sens évident. */
function iceFor(r, type) {
  const ice = iceOf(r);
  if (type === r.glass) return ice;
  if (ice === 'sans' && ICE_TYPES.includes(type)) return 'glacons';
  if (ice !== 'sans' && NEAT_TYPES.includes(type)) return 'sans';
  return ice;
}
const LONG_RE = /gazeu|soda|tonic|ginger (beer|ale)|cola|limonade|bitter lemon|kombucha|energisant|prosecco|champagne|cremant|cava|petillant|effervescent|biere|stout|cidre/;
function isLong(id) {
  const i = S.ings[id]; if (!i) return false;
  return (i.fam === 'Softs & eaux' || i.fam === 'Vins & vermouths') && LONG_RE.test(norm(i.name + ' ' + i.cat));
}
const myGlasses = type => (S.glasses || []).filter(g => g.type === type);
const defGlass = type => { const l = myGlasses(type); return l.find(g => g.def) || l[0] || null; };
/* Quantité ajustée, arrondie à ce qui se mesure : 5 ml (2,5 ml sous 15 ml), traits, cuillères et pièces entiers (ou ½ sous 1,5). */
function fitQ(q, unit, k) {
  q = +q || 0; if (!q || k === 1) return q;
  const v = q * k;
  if (unit === 'ml' || unit === 'cl') { const ml = unit === 'cl' ? v * 10 : v, s = ml < 15 ? 2.5 : 5, out = Math.max(s, Math.round(ml / s) * s); return unit === 'cl' ? out / 10 : out; }
  if (unit === 'g') { const s = v < 20 ? 1 : 5; return Math.max(s, Math.round(v / s) * s); }
  if (unit === 'à compléter') return q;
  if (unit === ZEST) return Math.max(1, Math.round(v));
  return v < .5 ? Math.max(.25, Math.round(v * 4) / 4) : v < 1.5 ? Math.round(v * 2) / 2 : Math.round(v); // ¼ de pincée reste ¼, pas ½
}
function fitRow(row, k) {
  if (k === 1) return row;
  const o = { ...row, qty: fitQ(row.qty, row.unit, k) };
  if (hasRange(row)) o.qty2 = fitQ(row.qty2, row.unit, k);
  if (row.alts && row.alts.length) o.alts = row.alts.map(a => typeof a === 'object' && a.qty ? { ...a, qty: fitQ(a.qty, a.unit, k) } : a);
  return o;
}
/* Ajustement d'une recette à un verre { type, ml }. Renvoie { rows, k (rapport des volumes servis), kr, capped, ice, fillMl }. */
function fitTo(r, g) {
  const ice = iceFor(r, g.type), fillMl = g.ml * ((TYPE_FILL[g.type] || {})[ice] || ICE_FILL[ice]);
  /* Au blender, l'eau de fonte dépend de la glace mixée avec : aucune, quelques glaçons, ou beaucoup (boisson frappée). */
  const blend = (r.steps || []).map(norm).filter(t => /mixer|blender/.test(t) && /\bglaces?\b|\bglacons?\b/.test(t));
  const dil = r.method === 'Dans le verre' && ice === 'sans' ? 0 : r.method === 'Blender' ? (!blend.length ? 0 : blend.every(t => /quelques glacons/.test(t)) ? .3 : VOL_DIL.Blender) : VOL_DIL[r.method] != null ? VOL_DIL[r.method] : .15;
  let rest = 0, len = 0, fill = false, alcR = 0, alcL = 0, foam = 0;
  const shaken = ['Shaker', 'Blender'].includes(r.method);
  /* Ingrédient servi à côté (ex. le prosecco du Porn Star Martini) : hors du verre, il ne compte pas et ne change pas. */
  const aside = new Set(r.ings.filter(row => (r.steps || []).some(s => { const t = norm(s); return /a cote|a part\b/.test(t) && t.includes(norm(ingName(row.id)).split(' ')[0]); })).map(row => row.id));
  r.ings.forEach(row => {
    if (aside.has(row.id)) return;
    if (row.unit === 'à compléter') { fill = true; return; }
    const i = S.ings[row.id] || {};
    /* En grammes : environ 0,8 mL par gramme (yaourt, chocolat…), sauf le sucre, les épices et les herbes, qui ne prennent guère de place. */
    /* Émulsifiants : un blanc d'œuf compté « 1 » fait environ 30 mL ; shaké, il monte en mousse (environ son volume en plus).
       Quelques gouttes de Fee Foamer ne comptent pas en liquide mais donnent une mousse d'environ 25 mL. */
    const em = EMUL[row.id];
    if (em && shaken) foam += row.id === 'fee-foamer' ? 25 : (em.ml && (!row.unit || row.unit === 'pièce') ? qMid(row) * em.ml : qMid(row) * (ML[row.unit] || 0)) * em.foam;
    const f = em && em.ml && (!row.unit || row.unit === 'pièce') ? em.ml : row.unit === 'g' ? (['Sirops & sucres', 'Herbes & épices'].includes(i.fam) ? null : .8) : ML[row.unit]; if (f == null) return;
    const v = qMid(row) * f, a = v * (+i.abv || 0) / 100;
    if (isLong(row.id)) { len += v; alcL += a; } else { rest += v; alcR += a; }
  });
  const base = rest * (1 + dil) + foam, now = base + len, out = { rows: r.ings, k: 1, kr: 1, capped: false, ice, fillMl };
  if (!now) return out;
  /* Boisson chaude versée sur la glace (cà phê sữa đá) : la glace fond et remplit le verre d'elle-même, la recette n'est pas augmentée. */
  const hot = ice !== 'sans' && r.ings.some(row => /chaud/.test(norm(ingName(row.id)))) && !(r.steps || []).some(s => /refroidi|froid/.test(norm(s)));
  const hi = SHORT_TYPES.includes(g.type) || hot ? 1 : FIT_MAX;
  const clamp = k => { const c = Math.max(FIT_MIN, Math.min(hi, k)); if (c !== k && hi === FIT_MAX) out.capped = true; return c; };
  let kr, kl;
  if (fill) { kr = base ? Math.max(FIT_MIN, Math.min(1, (fillMl - FILL_MIN) / base)) : 1; kl = 1; }
  else if (len && base) {
    const want = fillMl - base;
    if (want >= len * .6 && want <= len * 1.8) { kr = 1; kl = Math.min(hi === 1 ? 1 : 9, want / len); } else kr = kl = clamp(fillMl / now);
  } else kr = kl = clamp(fillMl / now);
  const lim = Math.max(ALC_MAX, alcR + alcL);
  if (kr > 1 && alcR && alcR * kr + alcL * kl > lim) { kr = Math.max(1, (lim - alcL * kl) / alcR); out.capped = false; out.alc = true; }
  if (kl > 1 && alcL && alcR * kr + alcL * kl > lim) { kl = Math.max(1, (lim - alcR * kr) / alcL); out.alc = true; }
  if (Math.abs(kr - 1) <= .1) kr = 1; // écart de 10 % au plus : la recette d'origine convient
  if (Math.abs(kl - 1) <= .1) kl = 1;
  out.kr = kr;
  out.k = (base * kr + len * kl) / now;
  out.rows = r.ings.map(row => fitRow(row, row.unit === 'à compléter' || aside.has(row.id) ? 1 : isLong(row.id) ? kl : kr));
  return out;
}
/* État de la fiche : 'vnone', 'voff', 'von' pour une recette au volume (carafe ou pichet), 'none' (aucun verre de ce type), 'off' (recette d'origine), 'on'. */
function fitOf(r) {
  const none = { rows: r.ings, k: 1, kr: 1 };
  const pick = (S.glassPick || {})[r.id], t = fitType(r);
  const g = (pick && pick !== 'orig' && (S.glasses || []).find(x => x.id === pick && (x.type === VESSEL) === (t === VESSEL))) || defGlass(t);
  if (batchBase(r)) return { ...none, state: !g ? 'vnone' : pick === 'orig' ? 'voff' : 'von', g, vol: g ? vesselMl(g) : 0 };
  if (!g) return { ...none, state: 'none' };
  if (pick === 'orig') return { ...none, state: 'off', g };
  return { ...fitTo(r, g), state: 'on', g };
}
const fitRecipe = (r, f) => f.rows === r.ings ? r : { ...r, ings: f.rows };
const kTxt = k => '×' + fr(Math.round(k * 10) / 10);
const GLASS_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12l-1.5 17a1 1 0 0 1-1 .9h-7a1 1 0 0 1-1-.9z"/><path d="M6.6 9h10.8"/></svg>';
/* Zone du verre sur la fiche : le verre utilisé, l'ajustement, et l'ouverture du choix des verres. */
function fitHTML(r, f) {
  if (f.state === 'vnone') return `<div class="fit"><button class="fit-g" data-act="fit-open" data-id="${esc(r.id)}" aria-haspopup="dialog">${GLASS_ICON}<span class="fit-n">Volume de la recette<small>${esc(fmtVol(batchBase(r)))}</small></span></button><p class="hint fit-h">Aucun grand contenant (carafe, pichet, jarre, bol à punch) dans Ma verrerie. <button class="linkish" data-act="go-glasses">En ajouter un</button></p></div>`;
  if (f.state === 'von' || f.state === 'voff') {
    const on = f.state === 'von', manual = on && UI.serv[r.id] > 0 && UI.serv[r.id] !== f.vol;
    const hint = on ? `${manual ? `Ce récipient se remplit avec ${esc(fmtVol(f.vol))}` : 'Rempli à 90 % pour servir sans renverser'} · <button class="linkish" data-act="fit-off" data-id="${esc(r.id)}">Volume de la recette (${esc(fmtVol(batchBase(r)))})</button>`
      : `<button class="linkish" data-act="fit-on" data-id="${esc(r.id)}">Ajuster à ce récipient (${esc(fmtVol(f.vol))})</button>`;
    return `<div class="fit"><button class="fit-g" data-act="fit-open" data-id="${esc(r.id)}" aria-haspopup="dialog" aria-label="Changer de récipient (actuel : ${esc(f.g.name)}, ${esc(mlTxt(f.g.ml))})">${GLASS_ICON}<span class="fit-n">${esc(f.g.name)} · ${esc(mlTxt(f.g.ml))}</span><span class="fit-b${on ? ' on' : ''}">${on ? 'Volume ajusté' : 'Volume de la recette'}</span></button><p class="hint fit-h">${hint}</p></div>`;
  }
  if (f.state === 'none') return `<div class="fit"><button class="fit-g" data-act="fit-open" data-id="${esc(r.id)}" aria-haspopup="dialog">${GLASS_ICON}<span class="fit-n">${esc(r.glass)}<small>Recette d'origine</small></span></button><p class="hint fit-h">Aucun verre de ce type dans Ma verrerie : les quantités sont celles de la recette. <button class="linkish" data-act="go-glasses">Ajouter mes verres</button></p></div>`;
  const g = f.g, other = g.type !== r.glass;
  const same = f.state === 'on' && f.rows.every((x, i) => x === r.ings[i]);
  const what = f.state === 'off' ? "Recette d'origine" : same ? 'Bonne mesure' : f.k === 1 ? 'Ajustée' : `Ajustée ${kTxt(f.k)}`;
  const hint = f.state === 'off' ? `<button class="linkish" data-act="fit-on" data-id="${esc(r.id)}">Ajuster à ce verre</button>`
    : `${esc(iceLabel(f.ice))}${same ? ' · les quantités de la recette conviennent à ce verre' : ''}${f.alc ? ' · ajustement limité pour ne pas dépasser environ 3 verres standard d\'alcool' : f.capped ? ' · ajustement limité : ce verre est très différent de celui de la recette' : ''}${same ? '' : ` · <button class="linkish" data-act="fit-off" data-id="${esc(r.id)}">Voir la recette d'origine</button>`}`;
  return `<div class="fit"><button class="fit-g" data-act="fit-open" data-id="${esc(r.id)}" aria-haspopup="dialog" aria-label="Changer de verre (actuel : ${esc(g.name)}, ${esc(mlTxt(g.ml))})">${GLASS_ICON}<span class="fit-n">${esc(g.name)} · ${esc(mlTxt(g.ml))}${other ? `<small>${esc(g.type)} au lieu de ${esc(r.glass)}</small>` : ''}</span><span class="fit-b${f.state === 'on' && f.k !== 1 ? ' on' : ''}">${esc(what)}</span></button><p class="hint fit-h">${hint}</p></div>`;
}
/* Surfenêtre du choix du verre : les verres du type de la recette, puis, à la demande, tous les autres. */
function openFit(r, all) {
  const p = $('#pick'), f = fitOf(r), cur = f.g ? f.g.id : '';
  const opt = g => `<button type="button" class="pick-o${g.id === cur && (f.state === 'on' || f.state === 'von') ? ' on' : ''}" role="option" aria-selected="${g.id === cur}" data-act="fit-pick" data-id="${esc(r.id)}" data-v="${esc(g.id)}"><span>${esc(g.name)}<small class="pick-s">${esc(mlTxt(g.ml))}</small></span></button>`;
  const vol = fitType(r) === VESSEL, isOn = f.state === 'on' || f.state === 'von';
  const mine = myGlasses(fitType(r)), others = vol ? [] : GLASSES.filter(t => t !== r.glass).map(t => [t, myGlasses(t)]).filter(([, l]) => l.length);
  let h = `<p class="pick-t">${esc(fitType(r))}</p>` + (mine.length ? mine.map(opt).join('') : `<p class="pick-e">${vol ? 'Aucun grand contenant' : 'Aucun verre de ce type'} dans Ma verrerie.</p>`);
  h += `<button type="button" class="pick-o${isOn ? '' : ' on'}" role="option" data-act="fit-pick" data-id="${esc(r.id)}" data-v="orig"><span>${vol ? 'Volume de la recette' : "Recette d'origine"}<small class="pick-s">${vol ? esc(fmtVol(batchBase(r))) : 'Sans ajustement'}</small></span></button>`;
  if (all) h += others.length ? others.map(([t, l]) => `<p class="pick-t">${esc(t)}</p>` + l.map(opt).join('')).join('') : '<p class="pick-e">Aucun verre d\'un autre type dans Ma verrerie.</p>';
  h += `<div class="pick-f">${all || !others.length ? '' : `<button type="button" class="btn small" data-act="fit-all" data-id="${esc(r.id)}">Utiliser un autre type de verre</button>`}<button type="button" class="btn small ghost" data-act="go-glasses">Gérer Ma verrerie</button></div>`;
  p.querySelector('.pick-in').innerHTML = h; PICK.b = document.querySelector('[data-act="fit-open"]');
  p.hidden = false; lockScroll();
  const on = p.querySelector('.pick-o.on') || p.querySelector('.pick-o'); if (on) { on.focus({ preventScroll: true }); if (!all) on.scrollIntoView({ block: 'nearest' }); }
}

/* Onglet « Ma verrerie » du bar : les verres de l'utilisateur, par type, avec leur contenance. */
const GLASS_HINT = { 'Coupe': '150 à 250', 'Martini': '150 à 250', 'Old fashioned': '250 à 350', 'Highball': '300 à 450', 'Verre à vin': '350 à 550', 'Flûte': '150 à 200', 'Hurricane': '400 à 600', 'Mug cuivre': '400 à 550', 'Timbale': '250 à 400', 'Irish coffee': '230 à 300', 'Tasse': '200 à 300', 'Shooter': '40 à 70', [VESSEL]: '1000 à 2500' };
function renderGlassesTab() {
  const types = GLASS_TYPES.filter(t => myGlasses(t).length), add = UI.glassAdd || GLASSES[0];
  const row = g => { const n = myGlasses(g.type).length, d = defGlass(g.type) === g; return `<li class="glass-row">
    <span class="glass-ic">${glassSVG(g.type, '#E8C47A', '', '')}</span>
    <input type="text" class="gl-name" data-glass="${esc(g.id)}" data-f="name" value="${esc(g.name)}" aria-label="Nom du verre" maxlength="40">
    <span class="gl-ml"><input type="text" inputmode="numeric" data-glass="${esc(g.id)}" data-f="ml" value="${esc(g.ml)}" aria-label="Contenance de ${esc(g.name)} en mL"><span>mL</span></span>
    ${n > 1 ? `<button class="icon-btn gl-def${d ? ' on' : ''}" data-act="glass-def" data-id="${esc(g.id)}" aria-pressed="${d}" title="${d ? 'Verre par défaut' : 'Utiliser par défaut'}" aria-label="${d ? esc(g.name) + ' : verre par défaut' : 'Utiliser ' + esc(g.name) + ' par défaut'}">${d ? '★' : '☆'}</button>` : ''}
    <button class="icon-btn" data-act="glass-del" data-id="${esc(g.id)}" aria-label="Retirer ${esc(g.name)}">×</button></li>`; };
  return `<div class="glasses">
    <p class="pro-note">Avec la contenance de chaque verre, les recettes s'ajustent pour le remplir, glace comprise. Plusieurs verres d'un même type : celui par défaut (★) est utilisé, les autres se choisissent sur la fiche. Un grand contenant (carafe, pichet, jarre, bol à punch) règle le volume des recettes à préparer en grande quantité.</p>
    <section class="panel gl-add"><h2>Ajouter un verre</h2>
      <div class="fgrid">
        <label class="field ofield" for="gl-type"><span>Type</span><select id="gl-type">${opts(GLASS_TYPES, add)}</select></label>
        <label class="field" for="gl-name"><span>Nom</span><input id="gl-name" type="text" maxlength="40" placeholder="ex. ${esc(add === VESSEL ? 'Bol à punch' : add)} du buffet" autocomplete="off"></label>
        <label class="field" for="gl-ml"><span>Contenance (mL)</span><input id="gl-ml" type="text" inputmode="numeric" placeholder="ex. ${esc((GLASS_HINT[add] || '200').split(' ')[0])}" autocomplete="off"></label>
      </div>
      <p class="hint" id="gl-hint">Contenance jusqu'au bord : remplir le verre d'eau, puis la verser dans un verre doseur. Courant pour ce type : ${esc(GLASS_HINT[add] || '')} mL.</p>
      <p class="err" id="gl-err" hidden></p>
      <div class="row-btns"><button class="btn primary small" data-act="glass-add">Ajouter</button></div>
    </section>
    ${types.length ? types.map(t => `<section class="sec gl-type"><h2>${esc(t)}</h2><ul class="glass-list">${myGlasses(t).map(row).join('')}</ul></section>`).join('') : '<p class="hint">Aucun verre pour l\'instant : les recettes gardent leurs quantités d\'origine.</p>'}
  </div>`;
}
function addGlass() {
  const type = $('#gl-type').value, name = $('#gl-name').value.trim().replace(/\s+/g, ' ') || type, ml = Math.round(parseFloat(String($('#gl-ml').value).replace(',', '.'))), err = $('#gl-err');
  if (!(ml >= 20 && ml <= 10000)) { err.textContent = 'Indiquer une contenance entre 20 mL et 10 L.'; err.hidden = false; $('#gl-ml').focus(); return; }
  S.glasses = S.glasses || [];
  S.glasses.push({ id: 'g-' + Date.now().toString(36), type, name, ml, def: !myGlasses(type).length });
  UI.glassAdd = type; save(); toast(`${name} ajouté à Ma verrerie`); renderBar($('#view'));
}

/* ---------- liste de courses : une seule liste, globale, gardée sur l'appareil ---------- */
/* Cumule les quantités par ingrédient (en ml pour les liquides), selon les verres choisis pour chaque recette. */
function shopTotals(recs, kOf) {
  const own = ownedSet(), tot = new Map();
  recs.forEach(r => {
    const a = analyze(r, own), k = kOf(r);
    fitOf(r).rows.forEach((row, i) => {
      if (row.opt || STAPLES.includes(row.id)) return;
      const st = a.rows[i].st, e = tot.get(row.id) || { st: 'ok', qty: {}, recs: [] };
      if (st === 'miss') e.st = 'miss'; else if (st === 'home' && e.st !== 'miss') { e.st = 'home'; e.prep = a.rows[i].prep; } else if (st === 'sub' && e.st !== 'miss' && e.st !== 'home') e.st = 'sub';
      if (row.unit === 'à compléter') e.fill = true;
      else { const u = row.unit === 'cl' ? 'ml' : row.unit; e.qty[u] = (e.qty[u] || 0) + qMax(row) * (row.unit === 'cl' ? 10 : 1) * k; }
      if (!e.recs.includes(r.name)) e.recs.push(r.name);
      tot.set(row.id, e);
    });
  });
  return tot;
}
const shopQty = e => [...Object.entries(e.qty).map(([u, q]) => fmtQty({ qty: q, unit: u })), ...(e.fill ? ['à compléter'] : [])].join(' + ');
const shopRecs = () => S.shop.recs.map(x => ({ x, r: S.recipes.find(r => r.id === x.id) })).filter(o => o.r);
const shopIn = id => S.shop.recs.find(x => x.id === id);
const shopDefault = r => batchBase(r) || 1;
function shopSet(r, amt) { const v = clampServ(servCfg(r), amt), e = shopIn(r.id); if (e) e.amt = v; else S.shop.recs.push({ id: r.id, amt: v }); }
function shopAddMany(recs) { let n = 0; recs.forEach(r => { if (!shopIn(r.id)) { shopSet(r, shopDefault(r)); n++; } }); save(); return n; }
function shopRemove(id) { S.shop.recs = S.shop.recs.filter(x => x.id !== id); save(); }
const shopAmtTxt = (r, a) => servCfg(r).vol ? `${fmtVol(a)} ${r.name}` : `${a} × ${r.name}`;
function updateShopBadge() {
  const n = S && S.shop ? shopRecs().length : 0;
  document.querySelectorAll('.shop-badge:not(.party-badge):not(.data-badge)').forEach(b => { b.textContent = n; b.hidden = !n; });
}
/* Ouvre la liste de courses, y compris depuis une feuille (fiche, collection) qu'on referme au passage. */
function goShop() {
  if (sheetState) { closeSheetRaw(); UI.view = 'shop'; render(); window.scrollTo(0, 0); replaceNav(); }
  else navView('shop');
}
function refreshShop() { const y = window.scrollY; renderShop($('#view')); window.scrollTo(0, y); updateShopBadge(); }
function shopAddByName() {
  const inp = $('#shop-add-i'); if (!inp) return; const k = norm(inp.value); if (!k) return;
  const part = S.recipes.filter(r => norm(r.name).includes(k));
  const r = S.recipes.find(x => norm(x.name) === k) || (part.length === 1 ? part[0] : null);
  if (!r) { toast('Recette introuvable : choisir un nom dans la liste.'); return; }
  if (shopIn(r.id)) { toast('Déjà dans la liste de courses'); return; }
  shopSet(r, shopDefault(r)); save(); refreshShop(); const n = $('#shop-add-i'); if (n) n.focus({ preventScroll: true });
}
function renderShop(m) {
  const items = shopRecs(), recs = items.map(o => o.r);
  const tot = shopTotals(recs, r => shopIn(r.id).amt / servCfg(r).base);
  const group = g => [...tot].filter(([, e]) => e.st === g).sort((x, y) => ingName(x[0]).localeCompare(ingName(y[0]), 'fr'));
  const btl = (id, e) => { const t = bottleTxt(id, e.qty.ml); return t ? `<span class="btl">${esc(t)}</span>` : ''; };
  const li = (arr, cls) => `<ul>${arr.map(([id, e]) => `<li><i class="dot ${cls}"></i><span>${esc(ingName(id))} <b class="qty">${esc(shopQty(e))}</b>${btl(id, e)}<small>${esc(e.recs.slice(0, 3).join(', '))}${e.recs.length > 3 ? '…' : ''}</small></span></li>`).join('')}</ul>`;
  const miss = group('miss'), home = group('home'), sub = group('sub'), ok = group('ok');
  const glass = items.filter(o => !batchBase(o.r)).map(o => o.x.amt), common = glass.length && glass.every(a => a === glass[0]) ? glass[0] : 0;
  const rows = items.map(({ x, r }) => `<div class="srec"><span class="lthumb" style="--c:${okColor(r.color)}">${visual(r)}</span><button class="lname srec-n" data-act="open" data-id="${esc(r.id)}">${esc(r.name)}</button>${stepperHTML('shop-serv', r, x.amt, (servCfg(r).vol ? 'Volume pour ' : 'Verres pour ') + r.name)}<button class="icon-btn srm" data-act="shop-rm" data-id="${esc(r.id)}" aria-label="Retirer ${esc(r.name)} de la liste">×</button></div>`).join('');
  const addable = S.recipes.filter(r => !shopIn(r.id)).sort(byRecName);
  m.innerHTML = `<h1 class="view">Liste de courses</h1>
  <div class="coll-page"><div class="coll-body">
    <div class="blocks"><section class="sec">
      <p class="hint">Une seule liste pour tout l'appareil : les recettes ajoutées s'y cumulent, avec les quantités à acheter. Ce qui est déjà dans le bar est mis de côté.</p>
      ${items.length ? `<div class="shead"><h2>Combien de verres ?</h2>${glass.length ? presetsHTML('shop-all', servCfg({}), common) : ''}</div>
        ${glass.length ? '<p class="hint">Le choix du haut s\'applique à toutes les recettes servies au verre ; chaque recette se règle ensuite séparément.</p>' : ''}
        <div class="srecs">${rows}</div>` : `<p class="muted">La liste est vide. Une recette s'ajoute depuis sa fiche ; toutes celles d'une liste ou d'une collection s'ajoutent d'un seul geste depuis la page Listes.</p>`}
      <div class="inline-form"><input id="shop-add-i" type="text" list="dl-shop" placeholder="Ajouter une recette du catalogue" aria-label="Ajouter une recette à la liste de courses" autocomplete="off"><button class="btn small" data-act="shop-add-name">Ajouter</button></div>
      <datalist id="dl-shop">${addable.map(r => `<option value="${esc(r.name)}"></option>`).join('')}</datalist>
    </section></div>
    <aside class="coll-side panel shop"><div class="row-btns"><button class="btn small" data-act="shop-copy">Copier la liste</button>${items.length ? `<button class="btn small ghost danger" data-act="shop-clear">${UI.confirm === 'shop-clear' ? 'Confirmer : tout retirer' : 'Vider la liste'}</button>` : ''}</div>
      <h2>Ingrédients</h2>
      ${miss.length ? `<h3 class="lbl">À acheter (${miss.length})</h3>${li(miss, 'miss')}` : (items.length ? '<p class="avail ok">Rien à acheter : tout est dans le bar.</p>' : '<p class="muted">Rien pour l\'instant.</p>')}
      ${home.length ? `<h3 class="lbl">À faire maison (${home.length})</h3><ul>${home.map(([id, e]) => `<li><i class="dot home"></i><span>${esc(ingName(id))} <b class="qty">${esc(shopQty(e))}</b><small><button type="button" class="ing-link" data-act="open-prep" data-id="${esc(e.prep)}">${esc(prepName(e.prep))}</button> · ${esc(e.recs.slice(0, 3).join(', '))}${e.recs.length > 3 ? '…' : ''}</small></span></li>`).join('')}</ul>` : ''}
      ${sub.length ? `<h3 class="lbl">Remplaçables (${sub.length})</h3>${li(sub, 'sub')}` : ''}
      ${shopIceHTML(items)}
      ${ok.length ? `<details data-keep="shop-ok"${UI.keep.has('shop-ok') ? ' open' : ''}><summary class="lbl" style="cursor:pointer">Dans le bar (${ok.length})</summary>${li(ok, '')}</details>` : ''}
    </aside>
  </div></div>`;
}
function openDetail(id, keep, back) {
  const sh = $('#sheet'), st = keep ? sh.scrollTop : 0, r = S.recipes.find(x => x.id === id);
  if (!r) { closeSheet(); return; }
  if (!keep) { keepSheetScroll(); UI.newList = null; UI.cmPub = UI.cmReport = UI.cmRemove = null; }
  if (back === undefined && keep && sheetState) back = sheetState.back;
  sheetState = { type: 'detail', id, back: back || null };
  if (!keep) { S.views = S.views || {}; const v = S.views[id] || { n: 0 }; v.n++; v.t = Date.now(); S.views[id] = v; save(); }
  const fit = fitOf(r), rf = fitRecipe(r, fit);
  const a = analyze(r, ownedSet()), abv = estAbv(rf, null, false, fit.fillMl), rt = S.ratings[r.id] || 0, del = UI.confirm === 'del:' + r.id, nt = S.notes[r.id] || { text: '', pub: false }, pv = nt.pub ? '1' : '0';
  const top = !!String(nt.text || '').trim(), gl = garnLabel(r), par = parentOf(r), myv = myVersionOf(r), vars = allVariantsOf(r).filter(v => v !== myv), mine = isMine(r);
  /* Recette de l'hôte d'une Zeste party : lecture seule (ni note, ni liste, ni modification sur l'appareil de l'invité). */
  const ro = !!r.host, where = partyLens() ? 'chez ' + PT.L.host : 'avec le bar';
  /* Hors mode admin, une recette du catalogue ne se modifie pas : « Créer ma version », ou « Ma version » si elle existe déjà. */
  const editBtn = ro ? '' : (ADMIN.ok && !r.community) || !isShared(r) ? `<button class="btn small" data-act="edit" data-id="${esc(r.id)}">Modifier</button>`
    : myv ? `<button class="btn small" data-act="open" data-id="${esc(myv.id)}">Ma version</button>`
    : `<button class="btn small" data-act="my-version" data-id="${esc(r.id)}" title="Copie personnelle de la recette, à ajuster ; l'original reste visible">Créer ma version</button>`;
  const avis = cls => `<section class="sec mynote${top ? ' top' : ''} ${cls}"><div class="shead"><h2>Mon avis</h2><div class="seg mini" role="group" aria-label="Visibilité de l'avis">${[['0', 'Privé'], ['1', 'Public']].map(([v, l]) => `<button data-act="note-vis" data-id="${esc(r.id)}" data-v="${v}" class="${pv === v ? 'on' : ''}" aria-pressed="${pv === v}">${l}</button>`).join('')}</div></div>
      <label class="sr" for="my-note">Mon avis sur ce cocktail</label><textarea id="my-note" data-id="${esc(r.id)}" rows="${top ? 2 : 4}" placeholder="Ressenti, ajustements, accords…">${esc(nt.text)}</textarea>
      <p class="hint" id="note-st">${esc(noteHint(S.notes[r.id]))}</p></section>`;
  const homeTxt = a.home.length ? ` ${a.home.length > 1 ? 'Préparations' : 'Une préparation'} à faire maison : ${a.home.map(prepName).join(', ')}.` : '';
  const availTxt = !a.miss.length ? (a.subs ? `Réalisable ${where}, avec ${a.subs} ${plural(a.subs, 'substitution')}.` : `Réalisable ${where}.`) + homeTxt : `Manquant${partyLens() ? ' ' + where : ''} : ${a.miss.map(ingName).join(', ')}.` + homeTxt;
  const kServ = servK(r);
  const sx = shopIn(r.id), amtNow = servAmt(r), cfgNow = servCfg(r);
  const shopHTML = ro ? '' : `<div class="shop-add">${sx ? `<span class="hint">Dans la liste de courses : <b>${esc(cfgNow.fmt(sx.amt))}</b></span>${sx.amt !== amtNow ? `<button class="btn small" data-act="shop-add" data-id="${esc(r.id)}">Passer à ${esc(cfgNow.fmt(amtNow))}</button>` : ''}<button class="btn small ghost" data-act="shop-rm" data-id="${esc(r.id)}">Retirer</button><button class="btn small ghost" data-act="go-shop">Voir la liste</button>` : `<button class="btn small" data-act="shop-add" data-id="${esc(r.id)}">Ajouter aux courses (${esc(cfgNow.fmt(amtNow))})</button>`}</div>`;
  const rowsHTML = rf.ings.map((row, i) => {
    const s = a.rows[i], info = [], ing = S.ings[row.id];
    if (s.st === 'sub') info.push(`Substitut disponible : ${esc(ingName(s.by))}`);
    if (s.st === 'home') info.push(homeLink(s.prep, row.id));
    if (row.sub && ing) info.push(`Tout « ${esc(ing.cat)} » convient`);
    if (row.alts && row.alts.length) info.push(`Ou : ${esc(row.alts.map(a => altTxt(a, kServ)).join(' ; '))}`);
    return `<li><span class="dot ${s.st === 'ok' ? '' : s.st}" aria-label="${{ ok: 'Dans le bar', sub: 'Substitut disponible', home: 'À faire maison', miss: 'Manquant', opt: 'Facultatif, absent' }[s.st]}"></span><span class="q">${esc(fmtQty(row, kServ))}</span><span class="nm"><button class="ing-link" data-act="ing-info" data-id="${esc(row.id)}" title="Voir la fiche de cet ingrédient">${esc(rowName(row))}</button>${row.opt ? OPT_TAG : ''}${row.tip ? `<small class="ing-tip" title="Conseil">${esc(row.tip)}</small>` : ''}${info.length ? `<small>${info.join(' · ')}</small>` : ''}</span></li>`;
  }).join('');
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost back-c" data-act="back" aria-label="${back ? 'Retour à la collection' : 'Retour'}">‹ <span>${back ? 'Collection' : 'Retour'}</span></button><span class="grow"></span><button class="btn small primary" data-act="prepare" data-v="r" data-id="${esc(r.id)}" title="La recette en grand, étape par étape, écran allumé">Préparer</button>${ro ? '' : `<button class="btn small" data-act="share" data-id="${esc(r.id)}" aria-label="Partager" title="Partager">${SHARE_ICON}</button>`}${editBtn}${ADMIN.ok && isShared(r) && !r.community && !partyLens() ? `<button class="btn small ghost danger" data-act="retire" data-id="${esc(r.id)}">${UI.confirm === 'retire:' + r.id ? 'Confirmer le retrait' : 'Retirer'}</button>` : ''}${mine ? `<button class="btn small ghost danger" data-act="del" data-id="${esc(r.id)}">${del ? 'Confirmer' : 'Supprimer'}</button>` : ''}</div></div>
  ${tipPrep()}
  <div class="sheet-body"><article class="inner wide detail" style="--c:${okColor(r.color)}">
    <div class="d-left cols dz">
      <div class="d-hero dhero o1">${visual(r)}</div>${creditHTML(r)}
      <section class="sec o6"><h2>Profil de goût</h2>${TASTE.every(([k]) => r.flavor[k] == null) ? '<p class="hint">Profil de goût non renseigné.</p>' : `<div class="taste">${TASTE.map(([k, l]) => { const v = r.flavor[k]; return `<div class="taste-row"><span>${l}</span><span class="pips${v == null ? ' unk' : ''}">${[1, 2, 3, 4, 5].map(n => `<i class="${v != null && n <= v ? 'on' : ''}"></i>`).join('')}</span><span class="tv">${v == null ? '—' : v}</span></div>`; }).join('')}</div>`}</section>
      ${top || ro ? '' : avis('o8')}
      ${r.tags.length ? `<section class="sec o9"><h2>Mood</h2><div class="chips">${r.tags.map(t => `<button class="chip" data-act="by-tag" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div></section>` : ''}
    </div>
    <div class="d-right cols dz">
      <div class="d-head dz">
      <header class="dhead o2"><p class="eyebrow"><span class="orig">${sourceURL(r) ? `<a href="${esc(sourceURL(r))}" target="_blank" rel="noopener noreferrer" title="Voir la source">${esc(origLabel(r))}</a>` : esc(origLabel(r))}</span></p><h1>${esc(r.name)}</h1>${r.subtitle ? `<p class="subtitle">${esc(r.subtitle)}</p>` : ''}${par ? `<p class="variant-of">${r.ver ? 'Ma version de' : 'Variante de'} <button type="button" class="variant-link" data-act="open" data-id="${esc(par.id)}">${esc(par.name)}</button>${r.ver ? ' (voir l\'original)' : ''}</p>` : ''}${myv ? `<p class="variant-of">Ma version : <button type="button" class="variant-link" data-act="open" data-id="${esc(myv.id)}">${esc(myv.name)}</button></p>` : ''}${ro ? '' : rateHTML(r.id, rt)}${top && !ro ? avis('') : ''}</header>
      <dl class="facts o3"><div><dt>Méthode</dt><dd>${esc(r.method)}${isEasy(r) ? ' · Facile' : ''}</dd></div><div><dt>Verre</dt><dd>${esc(r.glass)}</dd></div><div class="wide"><dt>Garniture</dt><dd>${esc(gl || 'Aucune')}</dd></div>${r.rim ? `<div><dt>Bord du verre</dt><dd>${esc(rimLabel(r.rim))}</dd></div>` : ''}<div title="Estimation après dilution par la glace"${r.rim ? '' : ' class="wide"'}><dt>Degré estimé</dt><dd class="mono">${isNA(r) ? 'Sans alcool' : abv == null ? '—' : `≈ ${abv} % vol.`}</dd></div></dl>
      ${partyDetailBlock(r)}
      ${ro ? '' : `<div class="o4 lists-pick"><div class="chips" aria-label="Listes">${S.lists.map(l => { const on = l.items.includes(r.id); return `<button class="chip ${on ? 'on' : ''}" data-act="tog-list" data-list="${esc(l.id)}" data-id="${esc(r.id)}" aria-pressed="${on}">${on ? '✓ ' : '+ '}${esc(l.name)}</button>`; }).join('')}<button class="chip chip-new" data-act="new-list-open" data-id="${esc(r.id)}" aria-expanded="${UI.newList === r.id}">+ Nouvelle liste</button></div>
        ${UI.newList === r.id ? `<div class="inline-form"><input id="nl-detail" type="text" aria-label="Nom de la nouvelle liste" placeholder="Nom de la liste" maxlength="40" autocomplete="off"><button class="btn primary small" data-act="new-list-ok" data-id="${esc(r.id)}">Créer et ajouter</button><button class="btn small ghost" data-act="new-list-cancel" data-id="${esc(r.id)}">Annuler</button></div>` : ''}</div>`}
      ${carnetRowHTML(r)}
    </div>
      <section class="sec ings-sec o5"><div class="shead"><h2>Ingrédients</h2><div class="seg mini" role="group" aria-label="Unité">${['ml', 'cl', 'oz'].map(u => `<button data-act="unit" data-v="${u}" class="${S.unit === u ? 'on' : ''}" aria-pressed="${S.unit === u}">${UNIT_LBL[u]}</button>`).join('')}</div></div>
        <div class="serv-row">${stepperHTML('serv', r, amtNow, cfgNow.vol ? 'Volume' : 'Nombre de verres')}${fitHTML(r, fit)}</div>
        ${shopHTML}
        <p class="avail ${a.miss.length ? 'miss' : 'ok'}">${esc(availTxt)}</p>
        <ul class="ings">${rowsHTML}</ul>
        <p class="legend"><span><i class="dot"></i>${partyLens() ? esc(where.replace(/^c/, 'C')) : 'Dans le bar'}</span><span><i class="dot sub"></i>Substitut dispo</span><span><i class="dot home"></i>À faire maison</span><span><i class="dot miss"></i>Manquant</span><span><i class="dot opt"></i>Facultatif</span></p></section>
      ${r.steps.length ? `<section class="sec o7"><h2>Préparation</h2><ol class="steps">${r.steps.map(s => `<li><span>${esc(zZ(s))}</span></li>`).join('')}</ol></section>` : ''}
      ${r.note ? `<section class="sec o10"><h2>Notes de la recette</h2><ul class="notes">${zZ(r.note).split('\n').map(x => x.trim()).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    </div>
    <div class="d-full o11">
      ${cmBlockHTML(r)}
      ${vars.length ? `<section class="sec"><div class="shead"><h2>Variantes</h2><span class="count">${vars.length}</span></div><p class="hint">Recettes dérivées de celle-ci : un autre alcool, un ingrédient en moins ou en plus. Utile pour trouver une alternative.</p><div class="rgrid">${vars.map(v => v.parent === r.id ? rcardHTML(v, ownedSet()) : `<div class="subvar">${rcardHTML(v, ownedSet())}<span class="subvar-of">Variante de ${esc((parentOf(v) || {}).name || '')}</span></div>`).join('')}</div></section>` : ''}
      ${ro ? '' : `<div class="row-btns"><button class="btn" data-act="new-variant" data-id="${esc(r.id)}">Créer une variante</button></div>`}
      ${nearHTML(r)}
    </div>
  </article></div>`;
  showSheet(); const nta = $('#my-note'); if (nta) autosize(nta); sh.scrollTop = st;
  if (UI.newList === id) { const nl = $('#nl-detail'); if (nl) nl.focus({ preventScroll: true }); }
  if (!keep) pushNav();
}

/* ---------- partage : lien et fiche image ----------
   Tout ce qui concerne le format des liens tient dans shareLink (fabrication) et linkedId (lecture) : l'adresse du site n'est
   écrite nulle part, elle vient de la page en cours. Seules les recettes du catalogue ont un lien : une recette personnelle
   n'existe que sur l'appareil de son auteur (ce sera possible avec les comptes). */
const isShared = r => BUILTIN.has(r.id);
const shareLink = r => location.origin + location.pathname + '#/recette/' + encodeURIComponent(r.id);
function linkedId() {
  const m = /^#\/recette\/([^/?&#]+)/.exec(location.hash); if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch (e) { return ''; }
}
/* Ouvre la recette désignée par l'adresse, au démarrage ou quand un lien arrive dans l'appli déjà ouverte.
   Le « # » est retiré aussitôt : l'adresse reste celle de l'appli et le retour ramène à l'accueil. */
function openLinked() {
  const id = linkedId(); if (id == null) return;
  history.replaceState(history.state && history.state.z ? history.state : navState(), '', location.pathname + location.search);
  const r = S.recipes.find(x => x.id === id);
  if (!r) { toast('Lien non reconnu : cette recette ne fait pas partie du catalogue.'); return; }
  if (sheetState && ['form', 'colled', 'pform'].includes(sheetState.type)) { toast(`Formulaire en cours : « ${r.name} » n'a pas été ouvert.`); return; }
  if (!$('#share').hidden) closeShare();
  if (!$('#pick').hidden) closePick();
  if (sheetState && sheetState.type === 'detail' && sheetState.id === id) return;
  openDetail(id);
}
window.addEventListener('hashchange', openLinked);

/* Fiche image : 1080 × 1920 (9:16, le format des stories), toujours en thème clair.
   Les 230 px du haut et les 340 px du bas restent sans contenu important : les applis de stories y placent leurs boutons. */
const CARD = { W: 1080, H: 1920, M: 84, top: 230, bottom: 1580, bg: '#F4F2F3', s2: '#ECE7EA', fg: '#1C171A', muted: '#6A5F66', line: '#DDD5DA' };
function mixHex(a, b, t) {
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return '#' + x.map((v, i) => Math.round(v * t + y[i] * (1 - t)).toString(16).padStart(2, '0')).join('');
}
function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); if (/^https?:/.test(src)) i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = rej; i.src = src; }); }
function rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function fitText(ctx, t, max) { if (ctx.measureText(t).width <= max) return t; while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1).trimEnd(); return t + '…'; }
function wrapText(ctx, t, max) {
  const out = []; let cur = '';
  t.split(/\s+/).forEach(w => { const n = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(n).width > max) { out.push(cur); cur = w; } else cur = n; });
  if (cur) out.push(cur); return out;
}
async function drawCard(r, dark) {
  /* Même charte que la fiche de la soirée (fiche.js) : fond teinté, blocs arrondis, pastille penchée, accent tiré de la couleur du cocktail,
     clair ou sombre. Haut : nom ; puis la photo (ou le verre dessiné) avec, à côté, l'essentiel et le profil de goût ;
     puis les ingrédients et la préparation, dont le texte s'ajuste à la place qui reste. */
  const W = 1080, H = 1920, M = 60, G = 22, PAD = 36, cw = W - 2 * M, col = okColor(r.color), A = fAccent(col), C = cardPalette(A, dark);
  const css = getComputedStyle(document.documentElement), fam = k => css.getPropertyValue(k).trim() || 'sans-serif';
  const FD = fam('--font-display'), FB = fam('--font-body'), FM = fam('--font-mono'), FZ = fam('--font-brand');
  await Promise.all([`800 100px ${FD}`, `500 30px ${FB}`, `600 30px ${FB}`, `italic 400 30px ${FB}`, `500 30px ${FM}`, `600 46px ${FZ}`].map(f => document.fonts.load(f, r.name + ' Zeste 0123').catch(() => { })));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); ctx.textBaseline = 'alphabetic';
  const disp = s => `800 ${s}px ${FD}`, box = (x, y, w, h, c) => { ctx.fillStyle = c; rrect(ctx, x, y, w, h, 34); ctx.fill(); };
  const label = (t, x, y, c) => { ctx.font = `700 23px ${FB}`; ctx.fillStyle = c; ctx.fillText(t, x, y); };
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);

  // ----- Pastille (origine) et nom -----
  ctx.save(); ctx.translate(M + 6, 118); ctx.rotate(-.06);
  ctx.font = `700 25px ${FB}`; const bt = fitText(ctx, origLabel(r).toUpperCase(), 700), bw = ctx.measureText(bt).width + 40;
  ctx.fillStyle = A; rrect(ctx, 0, -36, bw, 52, 26); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.fillText(bt, 20, -1); ctx.restore();
  const name = r.name.toUpperCase(); let size = 176, lines;
  for (; ; size -= 6) { ctx.font = disp(size); lines = wrapText(ctx, name, cw); if ((lines.length <= 1 && size <= 176) || (lines.length <= 2 && size <= 140) || size <= 84) break; }
  lines = lines.slice(0, 3);
  let y = 176;
  ctx.fillStyle = C.fg; ctx.font = disp(size);
  lines.forEach((l, i) => ctx.fillText(i === 2 ? fitText(ctx, l, cw) : l, M - 4, y + size * .8 + i * size * .9));
  y += size * .8 + (lines.length - 1) * size * .9;
  if (r.subtitle) { ctx.font = `italic 400 33px ${FB}`; ctx.fillStyle = C.muted; ctx.fillText(fitText(ctx, r.subtitle, cw), M, y + 50); y += 50; }
  y += 40;

  // ----- Mesures : ingrédients, préparation, colonne de droite -----
  const rows = r.ings.slice(), garn = garnLabel(r), qty = rows.map(row => fmtQty(row, 1));
  const two = rows.length > 6, perCol = two ? Math.ceil(rows.length / 2) : rows.length, RH = 50;
  const ingH = 2 * PAD + 40 + Math.min(perCol, 9) * RH + (garn || r.rim ? 50 : 0);
  const abv = estAbv(r), cfg = servCfg(r), na = isNA(r);
  const facts = [[r.method, isEasy(r) ? 'méthode · facile' : 'méthode'], [r.glass, 'verre'], cfg.vol ? [fmtVol(cfg.base), 'au total'] : null, [na ? 'Sans alcool' : abv == null ? '—' : `≈ ${abv} % vol.`, na ? 'pour tous' : 'degré estimé']].filter(Boolean);
  const taste = TASTE.some(([k]) => r.flavor && r.flavor[k] != null);
  const BH = 140, colH = taste ? 2 * PAD + 40 + TASTE.length * 40 : 300;
  /* Préparation : lignes à une taille donnée, et hauteur du bloc qu'elles demandent. La photo cède la place aux étapes, jusqu'à la colonne de droite. */
  const steps = (r.steps || []).filter(Boolean).map(zZ), bottom = 1742, STW = cw - 2 * PAD - 54;
  const stepLines = fs => { ctx.font = `500 ${fs}px ${FB}`; return steps.map(t => fWrap(ctx, fGlue(t), STW)); };
  const stepNeed = fs => { const lh = Math.round(fs * 1.3); return 2 * PAD + 44 + stepLines(fs).reduce((a, l) => a + l.length * lh + 14, 0) - 14; };
  const stepMin = steps.length ? Math.min(stepNeed(36), 600) : 0;
  const ph = Math.max(colH, Math.min(620, bottom - y - BH - G - ingH - stepMin - (steps.length ? 2 : 1) * G));

  // ----- Bandeau sombre : méthode, verre, volume, degré (comme le bandeau de la fiche de la soirée) -----
  box(M, y, cw, BH, C.dark);
  facts.forEach(([v, l], i) => {
    const w = cw / facts.length, x = M + i * w;
    if (i) { ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(x, y + 30, 2, BH - 60); }
    ctx.textAlign = 'center'; let fs = 36; for (; fs > 24; fs -= 2) { ctx.font = `700 ${fs}px ${FB}`; if (ctx.measureText(v).width <= w - 36) break; }
    ctx.fillStyle = '#FFFFFF'; ctx.fillText(fitText(ctx, v, w - 30), x + w / 2, y + 72);
    ctx.font = `600 23px ${FB}`; ctx.fillStyle = C.lite; ctx.fillText(l, x + w / 2, y + 108); ctx.textAlign = 'left';
  });
  y += BH + G;

  // ----- Photo ou verre dessiné, et profil de goût à côté -----
  const pw = taste ? Math.round(cw * .56 - G / 2) : cw, rx = M + pw + G, rw = cw - pw - G;
  const photo = okPhoto(r.photo) ? await loadImg(r.photo).catch(() => null) : null, c = r.photoCredit;
  ctx.save(); rrect(ctx, M, y, pw, ph, 34); ctx.clip();
  ctx.fillStyle = dark ? mixHex(col, C.bg, .22) : mixHex(col, '#FFFFFF', .28); ctx.fillRect(M, y, pw, ph);
  if (photo) {
    const k = Math.max(pw / photo.naturalWidth, ph / photo.naturalHeight), dw = photo.naturalWidth * k, dh = photo.naturalHeight * k;
    ctx.drawImage(photo, M + (pw - dw) / 2, y + (ph - dh) / 2, dw, dh);
    if (c && c.by) { const t = `Photo : ${c.by}${c.lic ? ' · ' + c.lic : ''}`; ctx.font = `500 20px ${FB}`; const tw = Math.min(pw - 40, ctx.measureText(t).width);
      ctx.fillStyle = 'rgba(0,0,0,.5)'; rrect(ctx, M + 16, y + ph - 50, tw + 24, 34, 17); ctx.fill(); ctx.fillStyle = '#FFFFFF'; ctx.fillText(fitText(ctx, t, pw - 40), M + 28, y + ph - 26); }
  } else {
    const svg = glassSVG(r.glass, col, r.garn, r.rim).replace('<svg class="glass"', `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="940" style="color:${dark ? '#EEE9EC' : CARD.fg}"`);
    const g = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)).catch(() => null);
    if (g) { const gh = Math.min(ph * .82, pw * .94 * 94 / 72), gw = gh * 72 / 94; ctx.drawImage(g, M + (pw - gw) / 2, y + (ph - gh) / 2, gw, gh); }
  }
  ctx.restore();
  if (taste) {
    const ty = y, th = ph; box(rx, ty, rw, th, C.tint);
    /* Titre et lignes centrés ensemble dans le bloc, pastilles un peu plus grandes quand il y a de la place. */
    const avail = th - 2 * PAD - 40, rowH = Math.min(60, avail / TASTE.length), off = (avail - rowH * TASTE.length) / 2, big = rowH >= 52;
    label('PROFIL DE GOÛT', rx + PAD, ty + PAD + 16 + off, C.muted);
    const pr = big ? 12 : 10, pg = big ? 34 : 30, px0 = rx + rw - PAD - 4 * pg - pr;
    TASTE.forEach(([k, l], i) => {
      const v = r.flavor[k], yy = ty + PAD + 40 + off + i * rowH + rowH / 2;
      ctx.font = `600 ${big ? 30 : 27}px ${FB}`; ctx.fillStyle = C.fg; ctx.fillText(l, rx + PAD, yy + 10);
      for (let n = 1; n <= 5; n++) { ctx.beginPath(); ctx.arc(px0 + (n - 1) * pg, yy, pr, 0, Math.PI * 2); ctx.fillStyle = v != null && n <= v ? C.acc : dark ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.1)'; ctx.fill(); }
    });
  }
  y += ph + G;

  // ----- Ingrédients -----
  box(M, y, cw, ingH, C.surf);
  label('INGRÉDIENTS', M + PAD, y + PAD + 16, C.muted);
  const colW = two ? (cw - 2 * PAD - 30) / 2 : cw - 2 * PAD;
  ctx.font = `500 27px ${FM}`; const qw = Math.min(two ? 150 : 230, Math.max(0, ...qty.map(q => ctx.measureText(q).width))) + 24;
  rows.slice(0, two ? 18 : 9).forEach((row, i) => {
    const cI = two && i >= perCol ? 1 : 0, x0 = M + PAD + cI * (colW + 30), yy = y + PAD + 40 + (i - cI * perCol) * RH + 36;
    if (i - cI * perCol >= 9) return;
    ctx.font = `500 27px ${FM}`; ctx.fillStyle = C.acc; ctx.fillText(fitText(ctx, qty[i], qw - 20), x0, yy);
    ctx.font = `500 ${two ? 29 : 32}px ${FB}`; ctx.fillStyle = C.fg; ctx.fillText(fitText(ctx, rowName(row) + (row.opt ? ' (facultatif)' : ''), colW - qw), x0 + qw, yy);
  });
  if (garn || r.rim) {
    const yy = y + ingH - PAD - 4, t = [garn ? 'Garniture : ' + garn : '', r.rim ? 'Bord : ' + rimLabel(r.rim) : ''].filter(Boolean).join(' · ');
    ctx.font = `italic 400 28px ${FB}`; ctx.fillStyle = C.muted; ctx.fillText(fitText(ctx, t, cw - 2 * PAD), M + PAD, yy);
  }
  y += ingH + G;

  // ----- Préparation : numéros dans l'accent, texte à la plus grande taille qui tient ; sinon coupé, avec « … » -----
  if (steps.length && bottom - y >= 150) {
    const sh = bottom - y; box(M, y, cw, sh, C.tint);
    label('PRÉPARATION', M + PAD, y + PAD + 16, C.muted);
    let fs = 40; while (fs > 24 && stepNeed(fs) > sh) fs -= 2;
    const lh = Math.round(fs * 1.3), plan = stepLines(fs), maxY = y + sh - PAD;
    const flat = []; let yy = y + PAD + 44 + fs * .95;
    plan.forEach((ls, i) => { ls.forEach((l, j) => { flat.push({ i, j, l, y: yy }); yy += lh; }); yy += 14; });
    const shown = flat.filter(x => x.y <= maxY), cut = shown.length < flat.length;
    shown.forEach((x, n) => {
      if (!x.j) { ctx.fillStyle = C.acc; ctx.font = disp(Math.round(fs * 1.25)); ctx.fillText(String(x.i + 1), M + PAD, x.y + 2); }
      ctx.font = `500 ${fs}px ${FB}`; ctx.fillStyle = C.fg;
      ctx.fillText(cut && n === shown.length - 1 ? fitText(ctx, x.l + ' …', STW) : x.l, M + PAD + 54, x.y);
    });
  }

  // ----- Pied -----
  const fy = 1822;
  ctx.save(); ctx.translate(M, fy - 37); ctx.scale(1.9, 1.9); ctx.strokeStyle = C.fg; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D('M3 5h18L12 15z')); ctx.stroke(new Path2D('M12 15v6M8 21h8')); ctx.restore();
  ctx.font = `600 46px ${FZ}`; ctx.fillStyle = C.fg; ctx.fillText('Zeste', M + 56, fy);
  const site = (location.host + location.pathname).replace(/(index\.html)?$/, '').replace(/\/$/, '');
  ctx.font = `600 26px ${FB}`; ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.fillText(fitText(ctx, site, cw - 260), W - M, fy - 3); ctx.textAlign = 'left';
  if (!na) { ctx.font = `400 21px ${FB}`; ctx.fillText("L'abus d'alcool est dangereux pour la santé. À consommer avec modération.", M, fy + 46); }
  return cv;
}

/* Fenêtre de partage. L'image est fabriquée dès l'ouverture : le partage doit partir directement du geste (clic) sur le bouton,
   sans attente entre les deux, sinon le téléphone le refuse. */
const SHARE = { id: null, file: null, url: '', dark: null };
const SHARE_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>';
const canShareFile = f => { try { return !!(f && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
async function openShare(id) {
  const r = S.recipes.find(x => x.id === id), p = $('#share'); if (!r) return;
  closeShare(); SHARE.id = id;
  const link = isShared(r), dark = SHARE.dark == null ? appDark() : SHARE.dark;
  p.querySelector('.share-in').innerHTML = `<p class="crop-t" id="share-t">Partager « ${esc(r.name)} »</p>
  <div class="share-prev" id="share-prev"><span class="hint">Préparation de la fiche…</span></div>
  <div class="pset"><span>Thème</span><div class="seg mini">${[['0', 'Clair'], ['1', 'Sombre']].map(([v, l]) => `<button data-act="share-dark" data-v="${v}" class="${(dark ? '1' : '0') === v ? 'on' : ''}" aria-pressed="${(dark ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
  <div class="share-btns"><button class="btn primary" data-act="share-img" disabled>Partager la fiche</button>
  ${link ? `${navigator.share ? '<button class="btn" data-act="share-link">Partager le lien</button>' : ''}<button class="btn" data-act="share-copy">Copier le lien</button>` : ''}
  <button class="btn ghost" data-act="share-close">Fermer</button></div>
  ${link ? '' : '<p class="hint">Recette personnelle : elle n\'existe que sur cet appareil, le partage se fait donc par la fiche image. Le lien arrivera avec les comptes.</p>'}`;
  p.hidden = false; lockScroll();
  const btn = p.querySelector('[data-act="share-img"]'); btn.focus({ preventScroll: true });
  try {
    const cv = await drawCard(r, dark), blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', .92));
    if (SHARE.id !== id || p.hidden) return;
    if (!blob) throw new Error('image');
    SHARE.file = new File([blob], `zeste-${makeId(r.name, [])}.jpg`, { type: 'image/jpeg' }); SHARE.url = URL.createObjectURL(blob);
    $('#share-prev').innerHTML = `<img src="${SHARE.url}" alt="Fiche de la recette ${esc(r.name)}">`;
    if (!canShareFile(SHARE.file)) btn.textContent = 'Télécharger la fiche';
    btn.disabled = false;
  } catch (e) {
    if (SHARE.id !== id) return;
    $('#share-prev').innerHTML = '<span class="hint">La fiche n\'a pas pu être préparée.</span>';
  }
}
function closeShare() { const p = $('#share'); if (SHARE.url) URL.revokeObjectURL(SHARE.url); SHARE.id = null; SHARE.file = null; SHARE.url = ''; if (p.hidden) return; p.hidden = true; p.classList.remove('qr-full'); p.querySelector('.share-in').innerHTML = ''; unlockScroll(); }
function saveShareImg() { const a = document.createElement('a'); a.href = SHARE.url; a.download = SHARE.file.name; document.body.appendChild(a); a.click(); a.remove(); toast('Fiche téléchargée'); }
function shareImg() {
  const f = SHARE.file; if (!f) return;
  if (!canShareFile(f)) { saveShareImg(); return; }
  /* L'image part seule : accompagnée d'un texte ou d'un lien, certaines applis (sur iPhone surtout) ne gardent que le texte. */
  navigator.share({ files: [f] }).catch(e => { if (e && e.name !== 'AbortError') saveShareImg(); });
}
function shareUrl() {
  const r = S.recipes.find(x => x.id === SHARE.id); if (!r) return;
  navigator.share({ title: r.name + ' · Zeste', text: `${r.name}, une recette de cocktail sur Zeste`, url: shareLink(r) }).catch(e => { if (e && e.name !== 'AbortError') copyShareUrl(); });
}
async function copyShareUrl() {
  const r = S.recipes.find(x => x.id === SHARE.id); if (!r) return; const url = shareLink(r);
  try { await navigator.clipboard.writeText(url); }
  catch (e) { const t = document.createElement('textarea'); t.value = url; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (x) { } t.remove(); if (!ok) { toast('Copie impossible sur cet appareil'); return; } }
  toast('Lien copié');
}

/* ---------- formulaire ---------- */
function altRowHTML(a) {
  const o = typeof a === 'string' || !a ? { id: a && a } : a, ing = o.id && S.ings[o.id];
  return `<div class="alt-row"><input type="text" class="f-aid" list="dl-ings" placeholder="Remplaçant (choisir dans la liste)" aria-label="Ingrédient de remplacement" value="${esc(ing ? ing.name : '')}" autocomplete="off">
    <input type="number" class="f-aq" inputmode="decimal" step="any" min="0" placeholder="Idem" aria-label="Dose du remplaçant (vide : même dose)" value="${o.qty ? esc(o.qty) : ''}">
    <select class="f-au" aria-label="Unité du remplaçant">${opts(UNITS.filter(u => u !== 'à compléter'), o.unit == null ? 'ml' : o.unit)}</select>
    <button type="button" class="icon-btn" data-act="alt-del" aria-label="Retirer ce remplaçant">×</button></div>`;
}
function rowHTML(row) {
  const n = ++rowN, ing = row && S.ings[row.id];
  return `<div class="frow">
    <div class="frow-main">
      <input type="text" class="f-ing" id="ri-n${n}" list="dl-ings" placeholder="Ingrédient" aria-label="Ingrédient" value="${esc(ing ? ing.name : '')}" autocomplete="off">
      <input type="number" class="f-qty" id="ri-q${n}" inputmode="decimal" step="any" min="0" placeholder="Qté" aria-label="Quantité" value="${row && row.unit !== 'à compléter' ? esc(row.qty) : ''}">
      <select class="f-unit" id="ri-u${n}" aria-label="Unité">${opts(UNITS, row ? row.unit : 'ml')}</select>
      <button type="button" class="icon-btn" data-act="row-del" aria-label="Retirer cet ingrédient">×</button>
    </div>
    <div class="frow-range"><label for="ri-q2${n}">Fourchette : jusqu'à</label><input type="number" class="f-qty2" id="ri-q2${n}" inputmode="decimal" step="any" min="0" placeholder="Qté max" aria-label="Quantité maximale (facultatif), pour indiquer par exemple 3 à 6" value="${row && hasRange(row) ? esc(row.qty2) : ''}"><span class="hint">facultatif, ex. 3 à 6 dashs</span></div>
    <div class="frow-new" hidden><span class="hint-new">Nouvel ingrédient : à préciser</span>
      <input type="text" class="f-cat" id="ri-c${n}" list="dl-cats" placeholder="Groupe de substitution" aria-label="Groupe de substitution">
      <select class="f-fam" id="ri-f${n}" aria-label="Rangement dans le bar">${opts(PLACES, 'Mes ingrédients|')}</select>
      <input type="number" class="f-abv" id="ri-a${n}" min="0" max="100" step="any" placeholder="% vol." aria-label="Degré d'alcool">
    </div>
    <div class="frow-tip"><input type="text" class="f-tip" id="ri-t${n}" maxlength="120" placeholder="Marque ou profil conseillé (facultatif), ex. gin herbacé, Henri Bardouin" aria-label="Marque ou profil conseillé pour cet ingrédient" value="${esc(row && row.tip || '')}" autocomplete="off"></div>
    <div class="frow-opts">
      <label for="ri-s${n}"><input type="checkbox" class="f-sub" id="ri-s${n}"${row && row.sub ? ' checked' : ''}> Tout son groupe convient</label>
      <label for="ri-o${n}"><input type="checkbox" class="f-opt" id="ri-o${n}"${row && row.opt ? ' checked' : ''}> Facultatif</label>
    </div>
    <div class="frow-alts"><div class="alt-list">${(row && row.alts || []).map(altRowHTML).join('')}</div><button type="button" class="btn small ghost" data-act="alt-add">+ Remplaçant</button></div>
  </div>`;
}
function checkNew(fr) { const v = fr.querySelector('.f-ing').value.trim(); fr.querySelector('.frow-new').hidden = !v || !!findIng(v); }
const CUT_KEYS = GARNISH_CUTS.map(c => c[0]);
function openForm(id, variantOf, keep, ver) {
  partyExitLens(); // un formulaire travaille sur les données de l'appareil, jamais sur celles de l'hôte
  const base = !id && variantOf ? S.recipes.find(r => r.id === variantOf) : null;
  const src = id ? S.recipes.find(r => r.id === id) : null;
  ver = !!((ver && base) || (src && src.ver));
  const r = src ? clone(src) : { name: '', origin: 'Original', by: 'me', author: '', method: 'Shaker', glass: 'Coupe', garn: '', garnish: '', rim: '', color: '#FFC21A', photo: '', flavor: { su: null, ac: null, am: null, as: null, fo: null }, tags: [], ings: [], steps: [], note: '' };
  /* Nouvelle variante : on part de la recette de base (à modifier), comme création personnelle liée à elle. */
  /* On ne reprend que ce qui fait la recette : ingrédients, préparation, méthode, verre, garniture, couleur et profil de goût. */
  if (base) {
    ['ings', 'steps', 'method', 'glass', 'garn', 'garnish', 'rim', 'color', 'flavor'].forEach(k => { r[k] = clone(base[k]); });
    /* Variante d'une « ma version » : le contenu ajusté vient de la version, mais elle est rattachée à l'original (une version n'est
       qu'une copie, une variante d'elle serait la variante d'une recette que personne d'autre n'a). */
    const orig = !ver && base.ver && base.parent ? S.recipes.find(x => x.id === base.parent) : null;
    Object.assign(r, { parent: (orig || base).id }, keep || { name: (orig || base).name + ' (variante)' });
    /* Ma version : copie complète de la recette (origine, notes, photo comprises), à ajuster. */
    if (ver) {
      ['subtitle', 'origin', 'by', 'author', 'source', 'url', 'tags', 'note', 'batch', 'easy', 'photo', 'photoPx', 'photoPy'].forEach(k => { if (base[k] !== undefined) r[k] = clone(base[k]); else delete r[k]; });
      r.name = base.name + ' (ma version)';
    }
  }
  /* Recette de base possible : toutes, sauf elle-même et ses propres variantes (pas de boucle). Un nom porté par deux recettes est précisé par l'id. */
  const noParent = new Set(id ? [id, ...descendantIds(id)] : []);
  const pCand = S.recipes.filter(x => !noParent.has(x.id)).sort(byRecName), pCount = {};
  pCand.forEach(x => pCount[norm(x.name)] = (pCount[norm(x.name)] || 0) + 1);
  const pLabel = x => pCount[norm(x.name)] > 1 ? `${x.name} (${x.id})` : x.name, pmap = new Map(pCand.map(x => [norm(pLabel(x)), x.id]));
  const pCur = r.parent && pCand.find(x => x.id === r.parent);
  sheetState = { type: 'form', id: id || null, ver: ver ? r.parent : null, photo: okPhoto(r.photo), photoPx: +r.photoPx || 0, photoPy: +r.photoPy || 0, pmap }; rowN = 0; UI.confirm = null;
  const rows = r.ings.length ? r.ings : [null, null, null], bm = batchBase(r);
  const cats = [...new Set(Object.values(S.ings).map(i => i.cat))].sort((a, b) => a.localeCompare(b, 'fr'));
  const tagsAll = [...new Set([...TAG_SUGG, ...S.recipes.flatMap(x => x.tags)])];
  const [gcut, gfruit, gdry] = (r.garn || '').split('-'), cut = r.garn ? gcut : 'none', fruit = CUT_KEYS.includes(gcut) ? gfruit : 'lime';
  const rimK = !r.rim || isRimKey(r.rim) ? (r.rim || '') : '*';
  const gTiles = [['none', 'Aucune'], ...GARNISH_CUTS, ...GARNISH_OTHERS];
  const sh = $('#sheet');
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="${id || base ? 'back-detail' : 'close'}" data-id="${esc(id || (base && base.id) || '')}">Annuler</button><span class="grow sheet-title">${id ? (ver ? 'Modifier ma version' : 'Modifier la recette') : ver ? 'Ma version' : base ? 'Nouvelle variante' : 'Nouvelle recette'}</span><button class="btn primary small" data-act="form-save">Enregistrer</button></div></div>
  <div class="sheet-body"><form class="inner wide form" id="rform" novalidate>
    <datalist id="dl-ings">${Object.values(S.ings).map(i => i.name).sort((a, b) => a.localeCompare(b, 'fr')).map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <datalist id="dl-cats">${cats.map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist>
    <datalist id="dl-recipes">${pCand.map(x => `<option value="${esc(pLabel(x))}"></option>`).join('')}</datalist>
    <div class="cols col-a">
    <section class="sec"><h2>L'essentiel</h2>
      <label class="field" for="rf-name"><span>Nom</span><input type="text" id="rf-name" value="${esc(r.name)}" placeholder="ex. Hugo Spritz" autocomplete="off"></label>
      <label class="field" for="rf-sub"><span>Sous-titre ou autre nom (facultatif)</span><input type="text" id="rf-sub" value="${esc(r.subtitle || '')}" placeholder="ex. Cucumber agua fresca" autocomplete="off"><small class="hint">Affiché sous le nom, et retrouvé par la recherche.</small></label>
      ${ver ? `<p class="hint">Version personnelle de ${esc((pCur || {}).name || '')} : l'original reste visible dans l'appli, avec un lien vers cette version.</p>` : ''}<label class="field" for="rf-parent"${ver ? ' hidden' : ''}><span>Variante de (facultatif)</span><input type="text" id="rf-parent" list="dl-recipes" value="${esc(pCur ? pLabel(pCur) : '')}" placeholder="ex. Margarita" autocomplete="off"><small class="hint">Choisir la recette de base dans la liste : la fiche affichera « Variante de … » avec un lien vers elle, et la recette de base listera ses variantes. Effacer le champ pour retirer le lien.</small></label>
      <div class="photo-box" id="photo-box">
        <div class="photo-prev" id="photo-prev" style="--c:${okColor(r.color)}"></div>
        <div class="photo-ctrl">
          <button type="button" class="btn small" data-act="photo-pick">Choisir une photo</button><input type="file" id="rf-photo" accept="image/*" class="file-hidden" tabindex="-1" aria-hidden="true">
          <button type="button" class="btn small" data-act="photo-crop" id="photo-crop" hidden>Recadrer</button>
          <button type="button" class="btn small ghost danger" data-act="photo-del" id="photo-del" hidden>Retirer la photo</button>
          <p class="hint">Une image peut aussi être glissée sur cette zone. Sans photo, l'illustration reprend la couleur, le verre, la garniture et le bord choisis.</p>
        </div>
      </div>
      <div class="field"><span>Couleur</span>
        <input type="hidden" id="rf-color" value="${okColor(r.color)}">
        <div class="swatches" role="group" aria-label="Couleur du cocktail">${SWATCHES.map(([c, n]) => `<button type="button" class="sw${c.toLowerCase() === okColor(r.color).toLowerCase() ? ' on' : ''}" data-act="swatch" data-v="${c}" style="--sw:${c}" title="${n}" aria-label="${n}"></button>`).join('')}</div>
        <details class="custom-c"${SWATCHES.some(([c]) => c.toLowerCase() === okColor(r.color).toLowerCase()) ? '' : ' open'}><summary>Couleur personnalisée</summary>
          <div class="hsl">${[['h', 'Teinte', 0, 360], ['s', 'Intensité', 0, 100], ['l', 'Clarté', 10, 90]].map(([k, l, mn, mx]) => `<label class="slider" for="cc-${k}"><span>${l}</span><input type="range" class="cr" id="cc-${k}" min="${mn}" max="${mx}" step="1"><span></span></label>`).join('')}</div>
        </details>
      </div>
      <div class="field"><span>Origine</span>
        <input type="hidden" id="rf-origin" value="${r.origin === 'Classique' ? 'Classique' : 'Original'}">
        <div class="seg" role="group" aria-label="Origine" style="max-width:320px">${['Classique', 'Original'].map(v => { const on = (r.origin === 'Classique' ? 'Classique' : 'Original') === v; return `<button type="button" data-act="orig" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}">${v}</button>`; }).join('')}</div>
        <div class="obys" id="orig-by" ${r.origin === 'Classique' ? 'hidden' : ''}>
          <label for="rf-by-me"><input type="radio" name="rf-by" id="rf-by-me" value="me"${r.by !== 'other' ? ' checked' : ''}> Par moi</label>
          <label for="rf-by-other"><input type="radio" name="rf-by" id="rf-by-other" value="other"${r.by === 'other' ? ' checked' : ''}> Par quelqu'un d'autre</label>
        </div>
        <label class="field" for="rf-author" id="orig-src" ${r.origin === 'Original' && r.by !== 'other' ? 'hidden' : ''}><span>Source</span><input type="text" id="rf-author" value="${esc(r.origin === 'Original' ? r.author : r.source || '')}" placeholder="Barman, bar, livre, site…"></label>
        <label class="field" for="rf-url"><span>Lien (facultatif)</span><input type="url" id="rf-url" inputmode="url" autocomplete="off" value="${esc(r.url || '')}" placeholder="https://…"></label>
      </div>
    </section>
    <section class="sec"><h2>Le service</h2>
      <div class="field"><span>Méthode</span><input type="hidden" id="rf-method" value="${esc(r.method)}">
        <div class="chips">${METHODS.map(m => `<button type="button" class="chip${m === r.method ? ' on' : ''}" data-act="pick-chip" data-for="rf-method" data-v="${esc(m)}" aria-pressed="${m === r.method}">${esc(m)}</button>`).join('')}</div></div>
      <div class="field"><span>Niveau</span><input type="hidden" id="rf-level" value="${typeof r.easy === 'boolean' ? (r.easy ? 'easy' : 'hard') : 'auto'}">
        <div class="seg" role="group" aria-label="Niveau" style="max-width:420px">${[['auto', 'Automatique'], ['easy', 'Facile'], ['hard', 'Pas facile']].map(([v, l]) => { const on = (typeof r.easy === 'boolean' ? (r.easy ? 'easy' : 'hard') : 'auto') === v; return `<button type="button" data-act="level-set" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}">${l}</button>`; }).join('')}</div>
        <p class="hint">Automatique : facile si la recette compte peu d'ingrédients (4 au plus dans le verre, le pichet ou la casserole, 3 au plus pour les autres méthodes), sans blender ni œuf.</p></div>
      <div class="field"><span>Verre</span><input type="hidden" id="rf-glass" value="${esc(r.glass)}">
        <div class="gtiles">${GLASSES.map(gl => `<button type="button" class="gt${gl === r.glass ? ' on' : ''}" data-act="pick-glass" data-v="${esc(gl)}" aria-pressed="${gl === r.glass}"><span class="gt-v"></span><span class="gt-l">${esc(gl)}</span></button>`).join('')}</div></div>
      <div class="field"><span>Glace dans le verre</span><input type="hidden" id="rf-ice" value="${esc(r.ice || '')}">
        <div class="chips" id="rf-ices">${ICE.map(([k, l]) => { const on = k === iceOf(r); return `<button type="button" class="chip${on ? ' on' : ''}" data-act="pick-ice" data-v="${k}" aria-pressed="${on}">${l}</button>`; }).join('')}</div>
        <p class="hint">Sert à ajuster les quantités à la contenance des verres de chacun.</p></div>
      <div class="field"><span>Garniture</span><input type="hidden" id="rf-gcut" value="${esc(cut)}"><input type="hidden" id="rf-gfruit" value="${esc(fruit)}">
        <div class="gtiles small" id="gtiles">${gTiles.map(([k, l]) => `<button type="button" class="gt${k === cut ? ' on' : ''}" data-act="pick-garn" data-v="${k}" aria-pressed="${k === cut}"><span class="gt-v"></span><span class="gt-l">${esc(l)}</span></button>`).join('')}</div>
        <div class="chips" id="gfruits"${CUT_KEYS.includes(cut) ? '' : ' hidden'}>${GARNISH_FRUITS.map(([k, l]) => `<button type="button" class="chip${k === fruit ? ' on' : ''}" data-act="pick-gfruit" data-v="${k}" aria-pressed="${k === fruit}">${l.charAt(0).toUpperCase() + l.slice(1)}</button>`).join('')}<label class="chip-chk" for="rf-gdry"><input type="checkbox" id="rf-gdry"${gdry === 'dry' ? ' checked' : ''}> Déshydraté</label></div>
        <label class="field" for="rf-garnish"><span>Autre garniture, non dessinée</span><input type="text" id="rf-garnish" value="${esc(r.garnish)}" placeholder="ex. muscade râpée, fleur comestible"></label>
      </div>
      <div class="field"><span>Bord du verre</span><input type="hidden" id="rf-rim" value="${esc(rimK)}">
        <div class="chips">${[...RIMS, ['*', 'Autre']].map(([k, l]) => `<button type="button" class="chip${k === rimK ? ' on' : ''}" data-act="pick-chip" data-for="rf-rim" data-v="${k}" aria-pressed="${k === rimK}">${l}</button>`).join('')}</div>
        <label class="field" for="rf-rimtxt"${rimK === '*' ? '' : ' hidden'}><span>Givrage</span><input type="text" id="rf-rimtxt" value="${esc(rimK === '*' ? r.rim : '')}" placeholder="ex. speculoos, cacao, piment" maxlength="40"></label></div>
    </section>
    </div>
    <div class="cols col-b">
    <section class="sec"><h2>Ingrédients</h2>
      <div class="field"><span>Quantités données pour</span>
        <input type="hidden" id="rf-batch" value="${bm ? 'volume' : 'verre'}">
        <div class="seg" role="group" aria-label="Quantités données pour" style="max-width:320px">${[['verre', 'Un verre'], ['volume', 'Un volume']].map(([v, l]) => { const on = (bm ? 'volume' : 'verre') === v; return `<button type="button" data-act="batch-mode" data-v="${v}" class="${on ? 'on' : ''}" aria-pressed="${on}">${l}</button>`; }).join('')}</div>
        <div class="batch-vol" id="batch-vol"${bm ? '' : ' hidden'}><input type="text" inputmode="decimal" id="rf-batch-qty" aria-label="Volume obtenu" value="${bm ? esc(fr(bm / 1000)) : ''}" placeholder="ex. 2"><select id="rf-batch-unit" aria-label="Unité du volume">${opts([['L', 'L'], ['cl', 'cL'], ['ml', 'mL']], 'L')}</select></div>
        <p class="hint">« Un volume » sert aux boissons préparées en pichet ou en carafe : on indique le volume obtenu (par exemple 2 L d'agua de Jamaica) et les quantités ci-dessous sont celles de ce volume, sans calcul pour un verre. Sur la fiche, le volume se règle ensuite.</p>
      </div>
      <p class="hint">Un nom inconnu crée un nouvel ingrédient. La case « tout son groupe convient » accepte n'importe quelle référence équivalente, par exemple une autre liqueur d'orange. Pour un soda qui allonge le verre, utiliser l'unité « à compléter ».</p>
      <div id="frows" class="frows">${rows.map(rowHTML).join('')}</div>
      <div><button type="button" class="btn small" data-act="row-add">+ Ajouter un ingrédient</button></div>
    </section>
    <section class="sec"><h2>Profil de goût</h2><p class="hint">De 0 à 5, pour les filtres du catalogue. Un goût difficile à évaluer peut rester non renseigné (—).</p><div class="sliders">${TASTE.map(([k, l]) => { const v = r.flavor[k], u = v == null;
      /* Choix par cases (« — » = non renseigné, puis 0 à 5) : plus simple au doigt qu'un curseur, surtout sur iPhone. */
      const seg = [['', '—', 'Non renseigné'], ...[0, 1, 2, 3, 4, 5].map(n => [String(n), String(n), String(n)])].map(([val, txt, aria]) => { const on = val === '' ? u : !u && String(v) === val; return `<button type="button" class="tsg${on ? ' on' : ''}${val === '' ? ' unk-b' : ''}" data-act="taste-set" data-k="${k}" data-v="${val}" aria-pressed="${on}" aria-label="${l} : ${aria}">${txt}</button>`; }).join('');
      return `<div class="tsl" id="sl-${k}"><span class="tsl-l" id="tl-${k}">${l}</span><input type="hidden" id="rf-${k}" value="${u ? 0 : v}"><input type="checkbox" id="uk-${k}" class="uk" data-k="${k}" hidden${u ? ' checked' : ''}><div class="tseg" role="group" aria-labelledby="tl-${k}">${seg}</div></div>`; }).join('')}</div><p class="hint">${(() => { const fo = r.ings.length ? autoForce(r) : null, a = fo != null ? estAbv(r) : null; return fo != null ? `Force estimée d'après les ingrédients : ${fo} (≈ ${a} % vol.). ` : ''; })()}Laissée sur —, la force est estimée à l'enregistrement d'après le degré des ingrédients ; elle reste modifiable ensuite.</p></section>
    <section class="sec"><h2>Mood et tags</h2>
      <label class="field" for="rf-tags"><span>Tags, séparés par des virgules</span><input type="text" id="rf-tags" value="${esc(r.tags.join(', '))}" autocomplete="off"></label>
      <div class="chips">${tagsAll.map(t => `<button type="button" class="chip ${r.tags.includes(t) ? 'on' : ''}" data-act="tag-sugg" data-v="${esc(t)}">${esc(t)}</button>`).join('')}</div>
    </section>
    <section class="sec"><h2>Préparation</h2>
      <label class="field" for="rf-steps"><span>Une étape par ligne</span><textarea id="rf-steps" rows="5">${esc(r.steps.join('\n'))}</textarea></label>
      <label class="field" for="rf-note"><span>Notes (une par ligne)</span><textarea id="rf-note" rows="3" placeholder="Variantes, astuces, origine de l'idée…">${esc(r.note)}</textarea></label>
    </section>
    ${pubSection(r, id ? S.recipes.find(x => x.id === id) : null)}
    <p class="err" id="rf-err" hidden></p>
    <div><button type="button" class="btn primary" data-act="form-save">Enregistrer la recette</button></div>
    </div>
  </form></div>`;
  sh.querySelectorAll('.frow').forEach(checkNew);
  updatePrev(); syncHSL(); showSheet(); sh.scrollTop = 0; if (keep) replaceNav(); else pushNav();
}
function currentGarn() {
  const c = $('#rf-gcut') ? $('#rf-gcut').value : 'none';
  if (c === 'none' || !c) return '';
  return CUT_KEYS.includes(c) ? c + '-' + ($('#rf-gfruit').value || 'lime') + ($('#rf-gdry') && $('#rf-gdry').checked ? '-dry' : '') : c;
}
function syncOrig() { const o = $('#rf-origin').value === 'Original', other = $('#rf-by-other').checked; $('#orig-by').hidden = !o; $('#orig-src').hidden = o && !other; }
function updatePrev() {
  const p = $('#photo-prev'); if (!p) return;
  const c = okColor($('#rf-color').value), g = $('#rf-glass').value, garn = currentGarn(), rim = currentRim();
  p.style.setProperty('--c', c);
  p.innerHTML = sheetState.photo ? `<img src="${sheetState.photo}" alt="Photo du cocktail"${sheetState.photoPx || sheetState.photoPy ? ` style="--px:${sheetState.photoPx || 0};--py:${sheetState.photoPy || 0}"` : ''}>` : glassSVG(g, c, garn, rim);
  $('#photo-del').hidden = !sheetState.photo;
  $('#photo-crop').hidden = !sheetState.photo;
  document.querySelectorAll('[data-act="pick-glass"]').forEach(t => t.querySelector('.gt-v').innerHTML = glassSVG(t.dataset.v, c));
  const fruit = ($('#rf-gfruit').value || 'lime') + ($('#rf-gdry') && $('#rf-gdry').checked ? '-dry' : '');
  document.querySelectorAll('[data-act="pick-garn"]').forEach(t => { const k = t.dataset.v; t.querySelector('.gt-v').innerHTML = garnIcon(k === 'none' ? '' : CUT_KEYS.includes(k) ? k + '-' + fruit : k); });
}
function hexToHsl(h) { const r = parseInt(h.slice(1, 3), 16) / 255, g = parseInt(h.slice(3, 5), 16) / 255, b = parseInt(h.slice(5, 7), 16) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let H = 0, Sa = 0; const L = (mx + mn) / 2; if (d) { Sa = d / (1 - Math.abs(2 * L - 1)); H = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; H *= 60; if (H < 0) H += 360; } return [Math.round(H), Math.round(Sa * 100), Math.round(L * 100)]; }
function hslToHex(h, s, l) { s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return '#' + [f(0), f(8), f(4)].map(x => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); }
function paintHSL() { const w = document.querySelector('.hsl'); if (!w) return; w.style.setProperty('--h', $('#cc-h').value); w.style.setProperty('--s', $('#cc-s').value + '%'); w.style.setProperty('--l', $('#cc-l').value + '%'); }
function syncHSL() { if (!$('#cc-h')) return; const [h, s, l] = hexToHsl(okColor($('#rf-color').value)); $('#cc-h').value = h; $('#cc-s').value = s; $('#cc-l').value = Math.min(90, Math.max(10, l)); paintHSL(); }
function setColor(c, fromSwatch) { $('#rf-color').value = c; document.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x.dataset.v.toLowerCase() === c.toLowerCase())); if (fromSwatch) syncHSL(); updatePrev(); }
function pickIn(container, b, sel) { container.querySelectorAll(sel).forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); }

/* ---------- listes déroulantes maison ---------- */
const CHEV = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
function selTitle(sel) { const a = sel.getAttribute('aria-label'); if (a) return a; const lb = sel.closest('label'); if (!lb) return ''; const s = lb.querySelector(':scope>span'); return (s ? s.textContent : (lb.firstChild && lb.firstChild.textContent) || '').trim(); }
function syncCsel(b) { const sel = b.previousElementSibling, o = sel.options[sel.selectedIndex]; b.innerHTML = `<span>${esc(o ? o.textContent : '')}</span>${CHEV}`; }
function enhanceSelects() { document.querySelectorAll('select:not([data-enh])').forEach(sel => { sel.dataset.enh = '1'; sel.classList.add('sr'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true'); const b = document.createElement('button'); b.type = 'button'; b.className = 'csel'; b.dataset.act = 'csel'; b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-label', selTitle(sel)); sel.after(b); syncCsel(b); }); }
const PICK = {};
function openPick(b) {
  const sel = b.previousElementSibling, p = $('#pick'); PICK.b = b;
  p.querySelector('.pick-in').innerHTML = `<p class="pick-t">${esc(b.getAttribute('aria-label'))}</p>` + [...sel.options].map((o, i) => `<button type="button" class="pick-o${i === sel.selectedIndex ? ' on' : ''}" role="option" aria-selected="${i === sel.selectedIndex}" data-act="pick-opt" data-i="${i}">${esc(o.textContent)}</button>`).join('');
  p.hidden = false; lockScroll();
  const on = p.querySelector('.pick-o.on') || p.querySelector('.pick-o'); if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest' }); }
}
function closePick() { $('#pick').hidden = true; unlockScroll(); const b = PICK.b; PICK.b = null; if (b && b.isConnected) b.focus({ preventScroll: true }); }

/* ---------- photo : recadrage 4:3 et glisser-déposer ---------- */
const CROP = { ptr: new Map() };
/* Recadrage : le cadre reste fixe au centre, la photo se déplace (un doigt) et se zoome (deux doigts, molette ou curseur).
   La photo couvre toujours le cadre : on ne peut pas laisser de vide.
   Toutes les photos (catalogue en mode admin, ou gardées sur l'appareil) au format « en croix » (voir docs/photos.md) : bande paysage 800 × 600 au centre
   et colonne portrait (3:4) de 600 à 1067 px de haut (à 1067, aussi large que le paysage), qui peut glisser à gauche ou à droite à l'intérieur du paysage
   pour un verre décentré (décalage gardé dans la recette : photoPx), et le paysage monter ou descendre dans le portrait (photoPy). Coins hors des deux cadres : couleur unie.
   La photo d'origine et le réglage restent en mémoire tant que la recette n'est pas enregistrée (« Recadrer »). */
function cropGeo() {
  const W = CROP.W, H = CROP.H;
  if (!CROP.cross) return { bw: W, bh: H, ph: H, pw: W, dx: 0, by: 0, L: 0, R: W, T: 0, B: H, BT: 0, outH: 600 };
  /* Le paysage est centré dans le cadre ; le portrait peut monter ou descendre (pyRel, -1 = vers le haut)
     et glisser à gauche ou à droite (pxRel) autour de lui. Taille calculée pour que le portrait tienne dans le cadre
     même décalé au maximum : rien ne bouge d'autre quand on déplace le portrait. */
  const hr = CROP.hr, bw = Math.min(W * .9, H * .9 / (2 * hr - .75)), bh = .75 * bw, ph = hr * bw, pw = .75 * ph, dx = CROP.pxRel * (bw - pw) / 2, dy = CROP.pyRel * (ph - bh) / 2;
  return { bw, bh, ph, pw, dx, dy, L: (W - bw) / 2, R: (W + bw) / 2, T: (H - ph) / 2 + dy, B: (H + ph) / 2 + dy, BT: (H - bh) / 2, outH: Math.round(800 * hr) };
}
function openCrop(src, st) {
  const img = new Image();
  if (/^https?:/.test(src)) img.crossOrigin = 'anonymous';
  img.onload = () => {
    // Format en croix pour toutes les photos, publiées ou gardées sur l'appareil.
    CROP.cross = true; CROP.src = src; CROP.img = img; CROP.ptr.clear();
    CROP.hr = st && st.hr ? st.hr : 1.25; CROP.pxRel = st && st.pxRel ? st.pxRel : 0; CROP.pyRel = st && st.pyRel ? st.pyRel : 0;
    const f = $('#crop-frame'); f.classList.toggle('cross', CROP.cross); $('#crop-cross-rows').hidden = !CROP.cross;
    $('#crop-ch').value = Math.round(800 * CROP.hr); $('#crop-px').value = CROP.pxRel; $('#crop-py').value = CROP.pyRel;
    $('#crop-hint').textContent = CROP.cross ? 'Faire glisser la photo pour centrer le verre ; le haut du verre (bord, garniture) doit rester dans le paysage. Zoomer à deux doigts ou avec le curseur ; dézoomer au maximum ajuste la hauteur du portrait.' : 'Faire glisser la photo pour choisir le cadrage, zoomer à deux doigts ou avec le curseur. Elle sera enregistrée au format 4:3.';
    $('#crop-img').src = src; $('#crop').hidden = false; lockScroll();
    requestAnimationFrame(() => {
      CROP.W = f.clientWidth; CROP.H = f.clientHeight;
      const g = cropGeo(), iw = img.naturalWidth, ih = img.naturalHeight;
      cropLimits(g);
      if (st && st.bandW) { CROP.s = Math.max(CROP.smin, g.bw / st.bandW); CROP.x = CROP.W / 2 - st.cx * CROP.s; CROP.y = CROP.H / 2 - st.cy * CROP.s; }
      else { CROP.s = CROP.smin; CROP.x = (CROP.W - iw * CROP.s) / 2; CROP.y = (CROP.H - ih * CROP.s) / 2; }
      drawCrop();
    });
  };
  img.onerror = () => toast('Image illisible. Formats conseillés : JPEG ou PNG.');
  img.src = src;
}
const CROP_HR_MAX = 4 / 3; // portrait de 1067 px de haut : 800 de large, comme le paysage
/* Hauteur du portrait qui montre le plus de photo : le paysage prend toute sa largeur et le portrait toute sa hauteur
   (photo de 3:4 à 4:3 : hauteur / largeur de la photo ; au-delà, 600 ou 1067 px). Plus haut, c'est la hauteur du portrait
   qui limite le dézoom ; plus bas, c'est la largeur du paysage. */
const cropHrBest = () => Math.min(CROP_HR_MAX, Math.max(.75, CROP.img.naturalHeight / CROP.img.naturalWidth));
/* Mesure du dézoom, comparable quel que soit le réglage de la hauteur : largeur de photo dans le paysage (bandW), ramenée à
   la largeur de photo dans le portrait quand celui-ci est plus bas que cropHrBest. */
const cropMeasure = (bandW, hr) => bandW * Math.min(1, hr / cropHrBest());
const cropBandOf = (m, hr) => m / Math.min(1, hr / cropHrBest());
/* Limites du zoom pour le cadre actuel. smin : la photo couvre juste le paysage en largeur et le portrait en hauteur.
   mAbs : le plus grand dézoom possible (portrait à cropHrBest), le zoom maximum en montre 8 fois moins. */
function cropLimits(g) {
  const iw = CROP.img.naturalWidth, ih = CROP.img.naturalHeight;
  CROP.smin = Math.max((g.R - g.L) / iw, (g.B - g.T) / ih);
  CROP.mAbs = Math.min(iw, ih / cropHrBest());
  CROP.smax = g.bw / cropBandOf(CROP.mAbs / 8, CROP.hr);
}
/* Échelle s demandée, le point (ix, iy) de la photo restant au point (X, Y) du cadre. Sous le minimum, le portrait
   change de hauteur (curseur Hauteur) vers cropHrBest pour montrer plus de photo, sans jamais laisser de vide :
   il raccourcit si sa hauteur limite, il s'élargit (jusqu'à la largeur du paysage) si c'est la largeur du paysage.
   Renvoie true si le cadre a changé (le geste à deux doigts repart alors de la nouvelle position). */
function scaleCropAt(s, X, Y, ix, iy) {
  let moved = false;
  if (s < CROP.smin) {
    const bandW = cropGeo().bw / s, m = cropMeasure(bandW, CROP.hr), best = cropHrBest(), iw = CROP.img.naturalWidth, ih = CROP.img.naturalHeight;
    // Pas du curseur Hauteur : 1 px sur 800.
    const hr = CROP.hr > best ? Math.max(best, Math.min(CROP.hr, Math.round(800 * ih / m) / 800))
      : Math.min(best, Math.max(CROP.hr, Math.round(800 * best * m / iw) / 800));
    if (hr !== CROP.hr) {
      CROP.hr = hr; $('#crop-ch').value = Math.round(800 * hr); moved = true;
      const g = cropGeo(); cropLimits(g); s = g.bw / cropBandOf(m, hr);
    }
  }
  CROP.s = Math.min(CROP.smax, Math.max(CROP.smin, s)); CROP.x = X - ix * CROP.s; CROP.y = Y - iy * CROP.s; drawCrop();
  return moved;
}
function drawCrop() {
  const i = CROP.img; if (!i) return; const g = cropGeo();
  cropLimits(g);
  CROP.s = Math.min(CROP.smax, Math.max(CROP.smin, CROP.s));
  const w = i.naturalWidth * CROP.s, h = i.naturalHeight * CROP.s;
  // La photo couvre toujours le cadre (bande paysage en largeur, colonne portrait en hauteur).
  CROP.x = Math.min(g.L, Math.max(g.R - w, CROP.x)); CROP.y = Math.min(g.T, Math.max(g.B - h, CROP.y));
  const el = $('#crop-img'); el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.transform = `translate(${CROP.x}px,${CROP.y}px)`;
  $('#crop-zoom').value = Math.log(CROP.mAbs / cropMeasure(g.bw / CROP.s, CROP.hr)) / Math.log(8);
  const ov = $('#crop-ov'); if (!ov) return;
  if (!CROP.cross) { ov.innerHTML = ''; return; }
  const cx = CROP.W / 2, pl = cx + g.dx - g.pw / 2, pr = cx + g.dx + g.pw / 2, by0 = g.BT, by1 = by0 + g.bh, f = v => v.toFixed(1);
  const poly = [[pl, g.T], [pr, g.T], [pr, by0], [g.R, by0], [g.R, by1], [pr, by1], [pr, g.B], [pl, g.B], [pl, by1], [g.L, by1], [g.L, by0], [pl, by0]].map(([a, b]) => `${f(a)},${f(b)}`).join(' L');
  const lab = (x, y, txt, col) => `<text x="${f(x)}" y="${f(y)}" font-size="10" font-weight="500" letter-spacing=".04em" fill="${col}" filter="url(#crop-sh)">${txt}</text>`;
  ov.setAttribute('viewBox', `0 0 ${CROP.W} ${CROP.H}`);
  ov.innerHTML = `<defs><filter id="crop-sh" x="-10%" y="-40%" width="120%" height="180%"><feDropShadow dx="0" dy="0" stdDeviation="1.2" flood-color="#000" flood-opacity=".8"/></filter></defs>
    <path d="M0,0H${CROP.W}V${CROP.H}H0Z M${poly}Z" fill="rgb(0 0 0 / .55)" fill-rule="evenodd"/>
    <rect x="${f(pl)}" y="${f(g.T)}" width="${f(g.pw)}" height="${f(g.ph)}" fill="none" stroke="#fff" stroke-width="1.5"/>
    <rect x="${f(g.L)}" y="${f(by0)}" width="${f(g.bw)}" height="${f(g.bh)}" fill="none" stroke="#FFC21A" stroke-width="1.5" stroke-dasharray="6 4"/>
    ${lab(pl + 6, g.T + 14, 'PORTRAIT', '#fff')}${lab(g.L + 6, by1 - 7, 'PAYSAGE', '#FFC21A')}`;
}
/* Zoom autour d'un point du cadre (centre par défaut) : ce point reste sous le doigt. */
function zoomCropAt(s, px, py) {
  if (!CROP.img) return; const X = px == null ? CROP.W / 2 : px, Y = py == null ? CROP.H / 2 : py;
  scaleCropAt(s, X, Y, (X - CROP.x) / CROP.s, (Y - CROP.y) / CROP.s);
}
/* Curseur : 0 = le plus grand dézoom (hauteur du portrait ajustée au besoin), 1 = zoom maximum. */
function zoomCrop(v) {
  if (CROP.img) zoomCropAt(cropGeo().bw / cropBandOf(CROP.mAbs / Math.pow(8, v), CROP.hr));
}
/* Hauteur du portrait : la largeur de photo couverte par le paysage ne change pas, le centre non plus. */
function setCropHeight(h) {
  if (!CROP.img) return; const g0 = cropGeo(), bandW = g0.bw / CROP.s, cx = (CROP.W / 2 - CROP.x) / CROP.s, cy = (CROP.H / 2 - CROP.y) / CROP.s;
  CROP.hr = Math.min(CROP_HR_MAX, h / 800); const g = cropGeo(); CROP.s = g.bw / bandW; CROP.x = CROP.W / 2 - cx * CROP.s; CROP.y = CROP.H / 2 - cy * CROP.s; drawCrop();
}
function closeCrop() { $('#crop').hidden = true; $('#crop-img').removeAttribute('src'); CROP.img = null; CROP.ptr.clear(); const ov = $('#crop-ov'); if (ov) ov.innerHTML = ''; unlockScroll(); }
function finishCrop() {
  if (!CROP.img) return;
  const g = cropGeo(), H = g.outH, k = 800 / g.bw * CROP.s; // pixels du fichier par pixel de la photo
  const c = document.createElement('canvas'), ctx = c.getContext('2d'); c.width = 800; c.height = H;
  // Le fichier commence au bord gauche du paysage et au haut du portrait.
  ctx.drawImage(CROP.img, (g.L - CROP.x) / CROP.s, (g.T - CROP.y) / CROP.s, 800 / k, H / k, 0, 0, 800, H);
  let px = 0, py = 0;
  if (CROP.cross) {
    // Coins hors des deux cadres : couleur unie (moyenne des coins), qui ne pèse presque rien.
    const pw = .75 * H, off = CROP.pxRel * (800 - pw) / 2, offY = -CROP.pyRel * (H - 600) / 2, pl = Math.round(400 + off - pw / 2), pr = Math.round(400 + off + pw / 2);
    const bt = Math.round((H - 600) / 2 + offY), bb = bt + 600; // bande paysage dans le fichier
    const boxes = [[0, 0, pl, bt], [pr, 0, 800 - pr, bt], [0, bb, pl, H - bb], [pr, bb, 800 - pr, H - bb]].filter(b => b[2] >= 1 && b[3] >= 1);
    if (boxes.length) {
      let r = 0, gg = 0, b = 0, n = 0;
      boxes.forEach(([x, y, w, h]) => { const d = ctx.getImageData(x, y, w, h).data; for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } });
      if (n) { ctx.fillStyle = `rgb(${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)})`; boxes.forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h)); }
    }
    px = Math.round(off) / 800; py = Math.round(offY) / H;
  }
  sheetState.photo = c.toDataURL('image/jpeg', .82); sheetState.photoPx = px; sheetState.photoPy = py;
  sheetState.photoSrc = CROP.src; sheetState.cropSt = { cx: (CROP.W / 2 - CROP.x) / CROP.s, cy: (CROP.H / 2 - CROP.y) / CROP.s, bandW: g.bw / CROP.s, hr: CROP.hr, pxRel: CROP.pxRel, pyRel: CROP.pyRel, cross: CROP.cross };
  closeCrop(); updatePrev();
}
function readImageFile(f) {
  if (!f || !/^image\//.test(f.type)) { toast("Ce fichier n'est pas une image."); return; }
  const rd = new FileReader(); rd.onload = () => { if (sheetState) { sheetState.cropSt = null; } openCrop(rd.result); }; rd.onerror = () => toast('Image illisible. Formats conseillés : JPEG ou PNG.'); rd.readAsDataURL(f);
}
(() => {
  const fr = document.getElementById('crop-frame');
  /* Un doigt : déplacer ; deux doigts : zoomer et déplacer. À chaque doigt posé ou levé, le geste repart de la position actuelle
     (sinon la photo sautait en passant d'un à deux doigts). */
  const base = () => {
    const p = [...CROP.ptr.values()];
    if (!p.length) { CROP.drag = null; return; }
    const mx = p.reduce((a, q) => a + q.x, 0) / p.length, my = p.reduce((a, q) => a + q.y, 0) / p.length;
    CROP.drag = { mx, my, x: CROP.x, y: CROP.y, s: CROP.s, d: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 };
  };
  const pos = e => { const r = fr.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  fr.addEventListener('pointerdown', e => { if (!CROP.img) return; try { fr.setPointerCapture(e.pointerId); } catch (err) { } CROP.ptr.set(e.pointerId, pos(e)); base(); });
  fr.addEventListener('pointermove', e => {
    if (!CROP.drag || !CROP.ptr.has(e.pointerId)) return; CROP.ptr.set(e.pointerId, pos(e));
    const p = [...CROP.ptr.values()], b = CROP.drag;
    const mx = p.reduce((a, q) => a + q.x, 0) / p.length, my = p.reduce((a, q) => a + q.y, 0) / p.length;
    if (p.length > 1 && b.d) {
      if (scaleCropAt(b.s * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / b.d, mx, my, (b.mx - b.x) / b.s, (b.my - b.y) / b.s)) base();
      return;
    }
    CROP.x = b.x + mx - b.mx; CROP.y = b.y + my - b.my;
    drawCrop();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(tp => fr.addEventListener(tp, e => { if (CROP.ptr.delete(e.pointerId)) base(); }));
  fr.addEventListener('wheel', e => { if (!CROP.img) return; e.preventDefault(); const r = fr.getBoundingClientRect(); zoomCropAt(CROP.s * (e.deltaY < 0 ? 1.08 : 1 / 1.08), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const formOpen = () => sheetState && sheetState.type === 'form';
  let depth = 0;
  document.addEventListener('dragenter', e => { if (!hasFiles(e)) return; depth++; if (formOpen()) { const b = $('#photo-box'); if (b) b.classList.add('drag'); } });
  document.addEventListener('dragleave', e => { if (!hasFiles(e)) return; depth = Math.max(0, depth - 1); if (!depth) { const b = $('#photo-box'); if (b) b.classList.remove('drag'); } });
  document.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  document.addEventListener('drop', e => {
    if (!hasFiles(e)) return; e.preventDefault(); depth = 0;
    const b = $('#photo-box'); if (b) b.classList.remove('drag');
    if (formOpen()) readImageFile([...e.dataTransfer.files].find(f => /^image\//.test(f.type)) || e.dataTransfer.files[0]);
  });
})();

/* ---------- note en demi-étoiles, au glisser ---------- */
const RATE = { el: null, hover: null };
function rateVal(el, x) { const r = el.getBoundingClientRect(); const p = Math.min(Math.max(x - r.left, 0), r.width) / r.width; return Math.max(.5, Math.ceil(p * 10) / 2); }
function paintRate(el, v) {
  el.querySelector('.r-fg').style.width = (v / 5 * 100) + '%';
  const l = el.parentElement.querySelector('.rate-l'); if (l) l.textContent = v ? fmtRating(v) + '/5' : 'Pas encore noté';
}
function commitRate(id, v) {
  if (v) S.ratings[id] = v; else delete S.ratings[id];
  save(); openDetail(id, true);
}
document.addEventListener('pointerdown', e => {
  const el = e.target.closest('.rate-stars'); if (!el || e.button > 0) return;
  e.preventDefault(); el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true });
  RATE.el = el; RATE.v = rateVal(el, e.clientX); paintRate(el, RATE.v);
});
document.addEventListener('pointermove', e => {
  if (RATE.el) { RATE.v = rateVal(RATE.el, e.clientX); paintRate(RATE.el, RATE.v); return; }
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest('.rate-stars');
  if (el) { RATE.hover = el; paintRate(el, rateVal(el, e.clientX)); }
  else if (RATE.hover) { paintRate(RATE.hover, +RATE.hover.dataset.v || 0); RATE.hover = null; }
});
document.addEventListener('pointerup', () => { if (!RATE.el) return; const el = RATE.el, v = RATE.v; RATE.el = null; RATE.hover = null; commitRate(el.dataset.id, v); });
document.addEventListener('pointercancel', () => { if (RATE.el) { paintRate(RATE.el, +RATE.el.dataset.v || 0); RATE.el = null; } });

/* ---------- enregistrement d'une recette ---------- */
function makeId(name, taken) { const base = norm(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'ing'; let id = base, i = 2; while (taken[id]) id = base + '-' + (i++); return id; }
function parsePlace(v) { const [fam, sub] = String(v || 'Mes ingrédients|').split('|'); return { fam: FAM_IDS.includes(fam) ? fam : 'Mes ingrédients', sub: sub || '' }; }
/* Lit les lignes d'ingrédients d'un formulaire (recette ou préparation) : renvoie les ingrédients, les nouveaux ingrédients à créer et les erreurs. */
function readIngRows(sh) {
  const errs = [];
  const newIngs = {}, taken = Object.assign({}, S.ings), rows = [], unknown = [];
  const resolve = n => { const id = findIng(n); if (id) return id; const k = norm(n); return newIngs[k] ? newIngs[k].id : null; };
  sh.querySelectorAll('.frow').forEach(frw => {
    const n = frw.querySelector('.f-ing').value.trim(); if (!n) return;
    let id = resolve(n);
    if (!id) {
      id = makeId(n, taken); taken[id] = 1;
      const abv = parseFloat(String(frw.querySelector('.f-abv').value).replace(',', '.'));
      newIngs[norm(n)] = { id, data: Object.assign({ name: n, cat: frw.querySelector('.f-cat').value.trim() || n, abv: isFinite(abv) ? Math.min(100, Math.max(0, abv)) : 0, custom: true }, parsePlace(frw.querySelector('.f-fam').value)) };
    }
    rows.push({ frw, id });
  });
  const ings = rows.map(({ frw, id }) => {
    const alts = [...frw.querySelectorAll('.alt-row')].map(ar => {
      const nm = ar.querySelector('.f-aid').value.trim(); if (!nm) return null;
      const aid = findIng(nm); if (!aid) { unknown.push(nm); return null; } if (aid === id) return null;
      const aq = parseFloat(String(ar.querySelector('.f-aq').value).replace(',', '.')), au = ar.querySelector('.f-au').value;
      if (!(aq > 0)) return aid;
      const aus = au === 'oz' || au === 'cup';
      return { id: aid, qty: aus ? usToMl(aq, au) : aq, unit: aus ? 'ml' : au };
    }).filter(Boolean);
    const q = parseFloat(String(frw.querySelector('.f-qty').value).replace(',', '.')), unit = frw.querySelector('.f-unit').value;
    const us = unit === 'oz' || unit === 'cup', okq = isFinite(q) && q > 0;
    const q2 = parseFloat(String(frw.querySelector('.f-qty2').value).replace(',', '.')), q2ok = okq && unit !== 'à compléter' && isFinite(q2) && q2 > q;
    if (frw.querySelector('.f-qty2').value.trim() && !q2ok && okq && unit !== 'à compléter') errs.push(`« ${frw.querySelector('.f-ing').value.trim()} » : la quantité maximale doit être supérieure à la quantité.`);
    const tip = frw.querySelector('.f-tip').value.trim().replace(/\s+/g, ' ');
    return Object.assign({ id, qty: unit === 'à compléter' ? 0 : (okq ? (us ? usToMl(q, unit) : q) : 0), unit: us ? 'ml' : unit, sub: frw.querySelector('.f-sub').checked, opt: frw.querySelector('.f-opt').checked, alts: alts.filter((a, i) => alts.findIndex(b => altId(b) === altId(a)) === i) }, q2ok ? { qty2: us ? usToMl(q2, unit) : q2 } : {}, tip ? { tip } : {});
  });
  if (!ings.length) errs.push('Au moins un ingrédient est requis.');
  if (ings.some(i => !i.qty && i.unit !== 'à compléter')) errs.push('Chaque ingrédient doit avoir une quantité, ou l’unité « à compléter ».');
  if (unknown.length) errs.push(`Remplaçants inconnus : ${unknown.join(', ')}. Ils doivent être choisis dans la liste des ingrédients (ou créés d'abord comme ingrédient de la recette ou dans Mon bar).`);
  return { ings, newIngs, errs };
}
function saveForm() {
  const sh = $('#sheet'), g = x => sh.querySelector('#' + x), errs = [];
  const name = g('rf-name').value.trim(); if (!name) errs.push('Le nom du cocktail est requis.');
  const R = readIngRows(sh); errs.push(...R.errs); const ings = R.ings, newIngs = R.newIngs;
  const url = g('rf-url').value.trim();
  if (url && !/^https?:\/\//i.test(url)) errs.push('Le lien doit commencer par http:// ou https://.');
  let parent = ''; const pTxt = g('rf-parent').value.trim();
  if (pTxt) { parent = (sheetState.pmap && sheetState.pmap.get(norm(pTxt))) || ''; if (!parent) errs.push('« Variante de » : aucune recette de l\'appli ne porte ce nom. Choisir une recette dans la liste, ou effacer le champ.'); }
  let batch = null;
  if (g('rf-batch').value === 'volume') {
    const q = parseFloat(String(g('rf-batch-qty').value).replace(',', '.')), ml = q * ({ L: 1000, cl: 10, ml: 1 }[g('rf-batch-unit').value] || 1);
    if (!(ml >= 10)) errs.push('Indiquer le volume obtenu, par exemple 2 L.'); else batch = { ml: Math.round(ml) };
  }
  const e = g('rf-err');
  if (errs.length) { e.textContent = errs.join('\n'); e.hidden = false; e.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
  Object.values(newIngs).forEach(({ id, data }) => S.ings[id] = data);
  const tags = normTags(g('rf-tags').value.split(',').map(s => s.trim()).filter(Boolean));
  const flavor = {}; TASTE.forEach(([k]) => flavor[k] = g('uk-' + k).checked ? null : +g('rf-' + k).value);
  // Force non renseignée : estimée d'après les ingrédients (indicative, modifiable ensuite).
  if (flavor.fo == null) { const fo = autoForce({ ings, method: g('rf-method').value, glass: g('rf-glass').value }); if (fo != null) flavor.fo = fo; }
  const old = sheetState.id && S.recipes.find(r => r.id === sheetState.id);
  const orig = g('rf-origin').value === 'Classique' ? 'Classique' : 'Original', by = orig === 'Original' ? ((sh.querySelector('input[name=rf-by]:checked') || {}).value || 'me') : '';
  const srcTxt = g('rf-author').value.trim();
  const rec = Object.assign({}, old || {}, {
    id: old ? old.id : 'r-' + Date.now().toString(36), name, origin: orig, by, author: by === 'other' ? srcTxt : '', source: orig === 'Classique' ? srcTxt : '', url,
    method: g('rf-method').value, glass: g('rf-glass').value, garn: currentGarn(), garnish: g('rf-garnish').value.trim(), rim: currentRim(),
    color: okColor(g('rf-color').value), photo: sheetState.photo || '', flavor, tags, ings, parent,
    steps: g('rf-steps').value.split('\n').map(s => s.trim()).filter(Boolean), note: g('rf-note').value.trim(), created: old ? old.created : Date.now()
  });
  if (rec.photo && sheetState.photoPx) rec.photoPx = sheetState.photoPx; else delete rec.photoPx;
  if (rec.photo && sheetState.photoPy) rec.photoPy = sheetState.photoPy; else delete rec.photoPy;
  if (batch) rec.batch = batch; else delete rec.batch;
  rec.ice = g('rf-ice').value || iceGuess(rec);
  { const sub = g('rf-sub').value.trim(); if (sub) rec.subtitle = sub; else delete rec.subtitle; }
  { const lv = g('rf-level').value; if (lv === 'easy') rec.easy = true; else if (lv === 'hard') rec.easy = false; else delete rec.easy; }
  if (old && old.photo !== rec.photo) delete rec.photoCredit; // le crédit appartient à l'ancienne photo
  if (old && old.src === 'builtin') { rec.src = 'builtin'; rec.edited = true; }
  if (!old && sheetState.ver && parent === sheetState.ver) {
    const taken = new Set(S.recipes.map(x => x.id)); let vid = 'mv-' + parent;
    for (let i = 2; taken.has(vid); i++) vid = 'mv-' + parent + '-' + i;
    rec.id = vid; rec.ver = true;
    const b = S.recipes.find(x => x.id === parent); if (b && b.photoCredit && rec.photo && rec.photo === b.photo) rec.photoCredit = clone(b.photoCredit);
  }
  if (old && old.ver && parent !== old.parent) delete rec.ver;
  if (old) S.recipes[S.recipes.indexOf(old)] = rec; else S.recipes.push(rec);
  const pub = ADMIN.ok && g('rf-pub') && g('rf-pub').checked ? { credit: g('rf-pc-by').value.trim() ? { by: g('rf-pc-by').value.trim(), lic: g('rf-pc-lic').value.trim(), url: g('rf-pc-url').value.trim() } : null, status: g('rf-pc-st').value } : null;
  save(); toast(old ? 'Recette mise à jour' : rec.ver ? 'Version enregistrée' : 'Recette ajoutée au catalogue');
  if (old) history.back(); else { render(); restoring = true; openDetail(rec.id); restoring = false; replaceNav(); }
  if (pub) publishAfterSave(rec, pub);
}

/* ---------- nouvelle liste créée depuis une fiche recette ---------- */
function newListFromRecipe(id) {
  const inp = $('#nl-detail'), n = inp ? inp.value.trim().replace(/\s+/g, ' ') : '';
  if (!n) { if (inp) inp.focus(); return; }
  let l = S.lists.find(x => norm(x.name) === norm(n)), created = false;
  if (!l) { l = { id: 'l-' + Date.now().toString(36), name: n, fixed: false, items: [] }; S.lists.push(l); created = true; }
  if (!l.items.includes(id)) l.items.push(id);
  UI.newList = null; save(); toast(created ? `Liste « ${l.name} » créée, recette ajoutée` : `Ajoutée à « ${l.name} »`); openDetail(id, true);
}

/* ---------- événements ---------- */
document.addEventListener('click', async e => {
  if (e.target.id === 'pick') { closePick(); return; }
  if (e.target.id === 'share') { closeShare(); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, id = b.dataset.id;
  if (!['del', 'del-list', 'import', 'reset', 'coll-del', 'prep-del', 'shop-clear', 'retire', 'acc-logout', 'party-rm', 'party-end', 'party-new-code', 'party-leave', 'party-launch-open', 'party-forget'].includes(a)) UI.confirm = null;
  if (a.startsWith('acc-') && await accAction(a, b)) return;
  if (a.startsWith('party-') && await partyAct(a, b)) return;
  if (a.startsWith('make-') && makeAct(a, b)) return;
  if (a.startsWith('intro-') && introAct(a, b)) return;
  if (a.startsWith('cm-') && await cmAct(a, b)) return;
  if (a.startsWith('tr-') && await trAct(a, b)) return;
  if (a.startsWith('aud-') && audAct(a)) return;
  switch (a) {
    case 'view': navView(b.dataset.v); break;
    case 'new': openForm(null); break;
    case 'open': openDetail(id, false, sheetState && sheetState.type === 'coll' ? sheetState.id : null); break;
    case 'close': closeSheet(); break;
    case 'back': goBack(); break;
    case 'back-detail': history.back(); break;
    case 'edit': openForm(id); break;
    case 'new-variant': openForm(null, id); break;
    case 'my-version': { const b = S.recipes.find(x => x.id === id), mv = myVersionOf(b); if (mv) openDetail(mv.id); else openForm(null, id, null, true); break; }
    case 'random': { const ids = UI.lastResults || []; if (!ids.length) { toast('Aucune recette parmi les résultats'); break; } openDetail(ids[Math.floor(Math.random() * ids.length)]); break; }
    case 'avail': UI.avail = b.dataset.v; renderCatalogue($('#view')); break;
    case 'toggle-filters': UI.filtersOpen = !UI.filtersOpen; { const f = $('.filters'); if (f) f.classList.toggle('closed', !UI.filtersOpen); const t = $('.btn-filters'); if (t) t.setAttribute('aria-expanded', UI.filtersOpen); } break;
    case 'clear-filters': UI.f = F_DEFAULT(); renderCatalogue($('#view')); break;
    case 'clear-all': UI.f = F_DEFAULT(); UI.q = ''; UI.avail = 'all'; renderCatalogue($('#view')); break;
    case 'late-ok': UI.lateOk = true; render(); break;
    case 'go-cat': UI.f = F_DEFAULT(); UI.q = ''; UI.avail = b.dataset.v; navView('catalogue'); break;
    case 'go-base': UI.f = F_DEFAULT(); UI.f.base = b.dataset.v; UI.q = ''; UI.avail = 'all'; navView('catalogue'); break;
    case 'go-tag': UI.f = F_DEFAULT(); UI.f.tag = b.dataset.v; UI.q = ''; UI.avail = 'all'; navView('catalogue'); break;
    case 'f-ing-add': addFilterIng(); break;
    case 'f-ing-rm': UI.f.ings = UI.f.ings.filter(x => x !== id); renderCatalogue($('#view')); break;
    case 'f-ing-mode': UI.f.ingMode = b.dataset.v; renderCatalogue($('#view')); break;
    case 'go-ing': UI.f = F_DEFAULT(); UI.q = ''; UI.avail = 'all'; UI.filtersOpen = true; navView('catalogue'); setTimeout(() => { const i = $('#f-ing-i'); if (i) { i.scrollIntoView({ block: 'center' }); i.focus(); } }, 50); break;
    case 'ing-more': UI.ingMore = b.dataset.id; openIngInfo(b.dataset.id, true); break;
    case 'ing-search': { /* on empile une entrée d'historique : « retour » ramène à la fiche d'où l'on vient */
      /* La fiche garde en mémoire les filtres d'avant ; l'entrée ajoutée porte ceux de l'ingrédient. Le retour les remet tels quels (cf. popstate). */
      const snap = () => ({ f: structuredClone(UI.f), q: UI.q, avail: UI.avail });
      if (history.state && history.state.z) { const first = !UI.filtBase; if (first) UI.filtBase = snap(); history.replaceState({ ...history.state, filt: snap(), ...(first ? { filtFirst: true } : {}) }, ''); }
      UI.f = F_DEFAULT(); UI.f.ings = [id]; UI.q = ''; UI.avail = 'all'; closeSheetRaw(); UI.view = 'catalogue'; render(); window.scrollTo(0, 0);
      history.pushState({ ...navState(1), ing: true, filt: snap() }, ''); break; }
    case 'go-na': UI.f = F_DEFAULT(); UI.f.alc = 'na'; UI.q = ''; UI.avail = 'all'; navView('catalogue'); break;
    case 'go-easy': UI.f = F_DEFAULT(); UI.f.level = 'easy'; UI.q = ''; UI.avail = 'all'; navView('catalogue'); break;
    case 'go-colls': UI.listTab = 'coll'; navView('lists'); break;
    case 'by-tag': UI.f = F_DEFAULT(); UI.f.tag = b.dataset.v; UI.filtersOpen = true; UI.q = ''; UI.avail = 'all'; closeSheetRaw(); { const fromHome = !history.state || history.state.view === 'home'; UI.view = 'catalogue'; render(); if (fromHome) replaceNav(); else replaceNav(); } break;
    case 'go-bar': navView('bar'); break;
    case 'photos-shelter': {
      b.disabled = true;
      shelterPhotos().then(n => { b.disabled = false; UI.shelter = ''; toast(n ? `${n} ${plural(n, 'photo')} ${n > 1 ? 'copiées' : 'copiée'} dans l'espace privé` : 'Toutes les photos sont déjà à l\'abri'); shelterStatus(); })
        .catch(e => { toast('Copie impossible : ' + e.message); b.disabled = false; });
      break;
    }
    case 'rate-clear': commitRate(id, 0); break;
    case 'tog-list': { const l = S.lists.find(x => x.id === b.dataset.list); if (!l) break; l.items = l.items.includes(id) ? l.items.filter(x => x !== id) : [...l.items, id]; save(); openDetail(id, true); break; }
    case 'note-vis': { flushNote(); const cur = S.notes[id] || { text: '', at: Date.now() }; S.notes[id] = Object.assign({}, cur, { pub: b.dataset.v === '1' }); save(); openDetail(id, true); break; }
    case 'unit': S.unit = b.dataset.v; save(); if (sheetState.type === 'prep') openPrep(sheetState.id, true); else openDetail(sheetState.id, true); break;
    case 'serv': { const r = S.recipes.find(x => x.id === sheetState.id), c = servCfg(r); UI.serv[r.id] = clampServ(c, servAmt(r) + (+b.dataset.v) * c.step); openDetail(r.id, true); break; }
    case 'fit-open': case 'fit-all': { const r = S.recipes.find(x => x.id === id); if (r) openFit(r, a === 'fit-all'); break; }
    case 'fit-pick': { S.glassPick = S.glassPick || {}; const r = S.recipes.find(x => x.id === id), v = b.dataset.v;
      if (v === 'orig') S.glassPick[id] = 'orig'; else if (r && defGlass(fitType(r)) && defGlass(fitType(r)).id === v) delete S.glassPick[id]; else S.glassPick[id] = v;
      delete UI.serv[id]; save(); closePick(); openDetail(id, true); break; }
    case 'fit-on': S.glassPick = S.glassPick || {}; delete S.glassPick[id]; delete UI.serv[id]; save(); openDetail(id, true); break;
    case 'fit-off': S.glassPick = S.glassPick || {}; S.glassPick[id] = 'orig'; delete UI.serv[id]; save(); openDetail(id, true); break;
    case 'go-glasses': if (!$('#pick').hidden) closePick(); UI.barTab = 'glasses'; if (sheetState) { closeSheetRaw(); UI.view = 'bar'; render(); window.scrollTo(0, 0); replaceNav(); } else if (UI.view === 'bar') renderBar($('#view')); else navView('bar'); break;
    case 'glass-add': addGlass(); break;
    case 'glass-def': { const g = (S.glasses || []).find(x => x.id === id); if (!g) break; S.glasses.forEach(x => { if (x.type === g.type) x.def = x === g; }); save(); renderBar($('#view')); break; }
    case 'glass-del': { const g = (S.glasses || []).find(x => x.id === id); if (!g) break; S.glasses = S.glasses.filter(x => x !== g);
      if (g.def) { const n = defGlass(g.type); if (n) n.def = true; }
      Object.keys(S.glassPick || {}).forEach(k => { if (S.glassPick[k] === g.id) delete S.glassPick[k]; });
      save(); toast(`${g.name} retiré de Ma verrerie`); renderBar($('#view')); break; }
    case 'serv-set': { const rid = sheetState.id; UI.serv[rid] = +b.dataset.v; openDetail(rid, true); break; }
    case 'pserv': { const p = S.preps.find(x => x.id === sheetState.id), c = servCfg(p); UI.serv[p.id] = clampServ(c, servAmt(p) + (+b.dataset.v) * c.step); openPrep(p.id, true); break; }
    case 'pserv-set': { const pid = sheetState.id; UI.serv[pid] = +b.dataset.v; openPrep(pid, true); break; }
    case 'go-shop': goShop(); break;
    case 'shop-add': {
      const r = S.recipes.find(x => x.id === id); if (!r) break;
      const had = !!shopIn(id); shopSet(r, servAmt(r)); save(); toast(had ? 'Liste de courses mise à jour' : 'Ajouté à la liste de courses'); openDetail(id, true); break;
    }
    case 'shop-rm': { shopRemove(id); if (sheetState && sheetState.type === 'detail') openDetail(sheetState.id, true); else refreshShop(); break; }
    case 'shop-list': {
      const l = S.lists.find(x => x.id === b.dataset.list); if (!l) break;
      const n = shopAddMany(l.items.map(i => S.recipes.find(r => r.id === i)).filter(Boolean));
      toast(n ? `${n} ${plural(n, 'recette')} ${plural(n, 'ajoutée')} à la liste de courses` : 'Déjà dans la liste de courses'); goShop(); break;
    }
    case 'shop-coll': {
      const c = findColl(id); if (!c) break;
      const n = shopAddMany(collRecipes(c));
      toast(n ? `${n} ${plural(n, 'recette')} ${plural(n, 'ajoutée')} à la liste de courses` : 'Déjà dans la liste de courses'); goShop(); break;
    }
    case 'shop-add-name': shopAddByName(); break;
    case 'shop-all': { const n = +b.dataset.v; S.shop.recs.forEach(e => { const r = S.recipes.find(x => x.id === e.id); if (r && !batchBase(r)) e.amt = n; }); save(); refreshShop(); break; }
    case 'shop-serv': { const r = S.recipes.find(x => x.id === id), e = shopIn(id); if (!r || !e) break; const c = servCfg(r); e.amt = clampServ(c, e.amt + (+b.dataset.v) * c.step); save(); refreshShop(); break; }
    case 'shop-clear':
      if (UI.confirm === 'shop-clear') { S.shop.recs = []; UI.confirm = null; save(); toast('Liste de courses vidée'); }
      else UI.confirm = 'shop-clear';
      refreshShop(); break;
    case 'shop-copy': {
      const items = shopRecs(); if (!items.length) { toast('La liste de courses est vide'); break; }
      const tot = shopTotals(items.map(o => o.r), r => shopIn(r.id).amt / servCfg(r).base), need = [...tot].filter(([, e]) => e.st === 'miss').sort((x, y) => ingName(x[0]).localeCompare(ingName(y[0]), 'fr'));
      if (!need.length) { toast('Rien à acheter : tout est dans le bar'); break; }
      const txt = `Liste de courses\nPour : ${items.map(o => shopAmtTxt(o.r, o.x.amt)).join(', ')}\n` + need.map(([iid, e]) => `- ${ingName(iid)} : ${shopQty(e)}`).join('\n');
      try { navigator.clipboard.writeText(txt).then(() => toast('Liste copiée'), () => toast('Copie refusée par le navigateur')); } catch (err) { toast('Copie refusée par le navigateur'); }
      break; }
    case 'new-list-open': UI.newList = id; openDetail(id, true); break;
    case 'new-list-cancel': UI.newList = null; openDetail(id, true); break;
    case 'new-list-ok': newListFromRecipe(id); break;
    case 'bar-tab': UI.barTab = b.dataset.v; renderBar($('#view')); break;
    case 'ing-info': openIngInfo(id); break;
    case 'own-tog': { const on = !S.owned.includes(id); S.owned = on ? [...S.owned, id] : S.owned.filter(x => x !== id); freshOnOwn(id, on); save(); openIngInfo(id, true); break; }
    case 'open-prep': openPrep(id); break;
    case 'carnet-add': case 'carnet-del': case 'carnet-more': case 'year-open': case 'year-later': carnetAct(a, b); break;
    case 'fresh-ok': case 'fresh-gone': case 'fresh-today': case 'fresh-clear': case 'prep-made': case 'keep-about': freshAct(a, id); break;
    case 'prepare': openMake(b.dataset.v, id); break;
    case 'prep-new': openPrepForm(null); break;
    case 'prep-edit': openPrepForm(id); break;
    case 'prep-save': savePrep(); break;
    case 'prep-del':
      if (UI.confirm === 'pdel:' + id) {
        const p = S.preps.find(x => x.id === id);
        if (p && (p.src === 'builtin' || PREPS.some(x => x.id === id)) && !S.prepsRemoved.includes(id)) S.prepsRemoved.push(id);
        S.preps = S.preps.filter(x => x.id !== id); delete UI.serv[id];
        save(); closeSheet(); toast('Préparation supprimée');
      } else { UI.confirm = 'pdel:' + id; openPrep(id, true); }
      break;
    case 'del':
      if (UI.confirm === 'del:' + id) {
        const r = S.recipes.find(x => x.id === id);
        if (!r || !isMine(r)) { UI.confirm = null; openDetail(id, true); break; } // les recettes du catalogue ne se suppriment pas
        S.recipes = S.recipes.filter(x => x.id !== id); S.recipes.forEach(x => { if (x.parent === id) x.parent = ''; }); S.lists.forEach(l => l.items = l.items.filter(x => x !== id)); delete S.ratings[id]; delete S.notes[id]; S.shop.recs = S.shop.recs.filter(x => x.id !== id);
        save(); closeSheet(); toast('Recette supprimée');
      } else { UI.confirm = 'del:' + id; openDetail(id, true); }
      break;
    case 'row-add': { $('#frows').insertAdjacentHTML('beforeend', rowHTML(null)); $('#frows').lastElementChild.querySelector('.f-ing').focus(); break; }
    case 'alt-add': { const l = b.closest('.frow-alts').querySelector('.alt-list'); l.insertAdjacentHTML('beforeend', altRowHTML(null)); l.lastElementChild.querySelector('.f-aid').focus(); break; }
    case 'alt-del': b.closest('.alt-row').remove(); break;
    case 'row-del': b.closest('.frow').remove(); break;
    case 'tag-sugg': {
      const inp = $('#rf-tags'), t = b.dataset.v; let tags = inp.value.split(',').map(s => s.trim()).filter(Boolean);
      tags = normTags(tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t]); inp.value = tags.join(', '); b.classList.toggle('on', tags.includes(t)); break;
    }
    case 'photo-pick': $('#rf-photo').click(); break;
    case 'photo-crop': if (sheetState && sheetState.photo) { const st = sheetState.cropSt; if (sheetState.photoSrc && st) openCrop(sheetState.photoSrc, st); else openCrop(sheetState.photo); } break;
    case 'photo-del': sheetState.photo = ''; sheetState.photoSrc = ''; sheetState.cropSt = null; sheetState.photoPx = 0; sheetState.photoPy = 0; $('#rf-photo').value = ''; updatePrev(); break;
    case 'crop-ok': finishCrop(); break;
    case 'crop-cancel': closeCrop(); break;
    case 'share': openShare(id); break;
    case 'share-img': shareImg(); break;
    case 'share-link': shareUrl(); break;
    case 'share-copy': copyShareUrl(); break;
    case 'share-close': closeShare(); break;
    case 'fiche-named': FICHE.named = b.dataset.v === '1'; openFiche(FICHE.f); break;
    case 'share-dark': { const sid = SHARE.id; SHARE.dark = b.dataset.v === '1'; if (sid) openShare(sid); break; }
    case 'fiche-dark': FICHE.dark = b.dataset.v === '1'; openFiche(FICHE.f); break;
    case 'fiche-open': { const l = S.lists.find(x => x.id === b.dataset.list), f = l && ficheClean(l.fiche); if (f) openFiche(f); else toast('Fiche illisible.'); break; }
    case 'csel': openPick(b); break;
    case 'pick-opt': { const cb = PICK.b; if (!cb) { closePick(); break; } const sel = cb.previousElementSibling; sel.selectedIndex = +b.dataset.i; closePick(); syncCsel(cb); sel.dispatchEvent(new Event('change', { bubbles: true })); break; }
    case 'swatch': setColor(b.dataset.v, true); break;
    case 'pick-chip': $('#' + b.dataset.for).value = b.dataset.v; pickIn(b.parentElement, b, '.chip'); if (b.dataset.for === 'rf-rim') { const t = $('#rf-rimtxt'); t.closest('label').hidden = b.dataset.v !== '*'; if (b.dataset.v === '*') t.focus(); updatePrev(); } break;
    case 'pick-glass': $('#rf-glass').value = b.dataset.v; pickIn(b.parentElement, b, '.gt'); updatePrev();
      if (!$('#rf-ice').value) { const k = iceGuess({ glass: b.dataset.v, method: $('#rf-method').value, steps: $('#rf-steps').value.split('\n') }), c = $('#rf-ices').querySelector(`[data-v="${k}"]`); if (c) pickIn(c.parentElement, c, '.chip'); } break;
    case 'pick-ice': $('#rf-ice').value = b.dataset.v; pickIn(b.parentElement, b, '.chip'); break;
    case 'pick-garn': $('#rf-gcut').value = b.dataset.v; pickIn(b.parentElement, b, '.gt'); $('#gfruits').hidden = !CUT_KEYS.includes(b.dataset.v); updatePrev(); break;
    case 'taste-set': { const k = b.dataset.k, val = b.dataset.v; $('#uk-' + k).checked = val === ''; if (val !== '') $('#rf-' + k).value = val;
      b.parentElement.querySelectorAll('.tsg').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); break; }
    case 'retire':
      if (UI.confirm === 'retire:' + id) {
        UI.confirm = null; toast('Retrait du catalogue en ligne…');
        try { await retireRecipe(id); toast('Recette retirée du catalogue en ligne'); closeSheet(); } catch (err) { toast('Retrait impossible (' + err.message + ')'); openDetail(id, true); }
      } else { UI.confirm = 'retire:' + id; openDetail(id, true); }
      break;
    case 'cat-refresh': refreshCatalog(true).then(() => { if (UI.view === 'data' && !sheetState) render(); }); break;
    case 'pick-gfruit': $('#rf-gfruit').value = b.dataset.v; pickIn(b.parentElement, b, '.chip'); updatePrev(); break;
    case 'form-save': saveForm(); break;
    case 'orig': $('#rf-origin').value = b.dataset.v; pickIn(b.parentElement, b, 'button'); syncOrig(); break;
    case 'level-set': $('#rf-level').value = b.dataset.v; pickIn(b.parentElement, b, 'button'); break;
    case 'batch-mode': $('#rf-batch').value = b.dataset.v; pickIn(b.parentElement, b, 'button'); $('#batch-vol').hidden = b.dataset.v !== 'volume'; if (b.dataset.v === 'volume') $('#rf-batch-qty').focus(); break;
    case 'own-add': if (!S.owned.includes(id)) { S.owned.push(id); freshOnOwn(id, true, true); } save(); renderBarTop(); renderBarList(); toast(`${ingName(id)} ajouté au bar${KEEP[id] && S.fresh[id] ? ", daté d'aujourd'hui" : ''}`, KEEP[id] && S.fresh[id] ? { label: KEEP_BOUGHT.includes(id) ? 'Ne pas dater' : 'Pas encore ouvert', fn: () => { delete S.fresh[id]; save(); freshRefresh(); } } : null); break;
    case 'add-ing': {
      const n = $('#ni-name').value.trim(), err = $('#ni-err');
      if (!n) { err.textContent = 'Le nom de l\'ingrédient est requis.'; err.hidden = false; break; }
      if (findIng(n)) { err.textContent = 'Cet ingrédient existe déjà dans la liste.'; err.hidden = false; break; }
      const abv = parseFloat(String($('#ni-abv').value).replace(',', '.')), place = parsePlace($('#ni-place').value);
      const nid = makeId(n, S.ings); S.ings[nid] = Object.assign({ name: n, cat: $('#ni-cat').value.trim() || n, abv: isFinite(abv) ? Math.min(100, Math.max(0, abv)) : 0, custom: true }, place);
      S.owned.push(nid); UI.open.add('f:' + place.fam); if (place.sub) UI.open.add('s:' + place.fam + '|' + place.sub);
      save(); renderBar($('#view')); toast(`${n} ajouté et coché`); break;
    }
    case 'list-tab': UI.listTab = b.dataset.v; renderLists($('#view')); break;
    case 'open-coll': openCollection(id); break;
    case 'coll-new': openCollEditor(null); break;
    case 'coll-edit': openCollEditor(id); break;
    case 'coll-del':
      if (UI.confirm === 'cdel:' + id) { S.collections = S.collections.filter(c => c.id !== id); UI.confirm = null; save(); closeSheet(); toast('Collection supprimée'); }
      else { UI.confirm = 'cdel:' + id; openCollection(id, true); }
      break;
    case 'ed-cancel': history.back(); break;
    case 'ed-save': saveCollEditor(); break;
    case 'ed-new': sheetState.draft.blocks.push(b.dataset.v === 'recipes' ? { type: 'recipes', title: '', ids: [], cols: 3 } : { type: b.dataset.v, title: '', text: '' }); renderCollEditor(); break;
    case 'ed-del': sheetState.draft.blocks.splice(+b.dataset.bk, 1); renderCollEditor(); break;
    case 'ed-up': case 'ed-down': { const bl = sheetState.draft.blocks, i = +b.dataset.bk, j = a === 'ed-up' ? i - 1 : i + 1; if (j < 0 || j >= bl.length) break; [bl[i], bl[j]] = [bl[j], bl[i]]; renderCollEditor(); break; }
    case 'ed-cols': sheetState.draft.blocks[+b.dataset.bk].cols = +b.dataset.v; renderCollEditor(); break;
    case 'ed-rm': sheetState.draft.blocks[+b.dataset.bk].ids.splice(+b.dataset.k, 1); renderCollEditor(); break;
    case 'ed-add': edAddRecipe(+b.dataset.bk); break;
    case 'ed-export': {
      const txt = JSON.stringify(sheetState.draft, null, 2);
      try { navigator.clipboard.writeText(txt).then(() => toast('Code de la collection copié'), () => toast('Copie refusée par le navigateur')); } catch (err) { toast('Copie refusée par le navigateur'); }
      break;
    }
    case 'save-coll': {
      const c = findColl(id); if (!c) break;
      const items = collRecipes(c).map(r => r.id), ex = S.lists.find(l => l.from === id);
      if (ex) ex.items = items; else S.lists.push({ id: 'l-' + Date.now().toString(36), name: c.name, fixed: false, from: id, items });
      save(); toast(ex ? 'Copie mise à jour' : `« ${c.name} » ajoutée aux listes`); openCollection(id, true); break;
    }
    case 'add-list': {
      const n = $('#nl-name').value.trim(); if (!n) { $('#nl-name').focus(); break; }
      S.lists.push({ id: 'l-' + Date.now().toString(36), name: n, fixed: false, items: [] }); save(); renderLists($('#view')); toast(`Liste « ${n} » créée`); break;
    }
    case 'del-list': {
      const lid = b.dataset.list;
      if (UI.confirm === 'list:' + lid) { S.lists = S.lists.filter(l => l.id !== lid); UI.confirm = null; save(); toast('Liste supprimée'); }
      else UI.confirm = 'list:' + lid;
      renderLists($('#view')); break;
    }
    case 'dl-exp': {
      const blob = new Blob([JSON.stringify(S)], { type: 'application/json' }), l = document.createElement('a');
      l.href = URL.createObjectURL(blob); l.download = `zeste-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(l); l.click(); setTimeout(() => { URL.revokeObjectURL(l.href); l.remove(); }, 2000);
      toast('Sauvegarde téléchargée'); break;
    }
    case 'copy-exp': {
      try { navigator.clipboard.writeText(JSON.stringify(S)).then(() => toast('Sauvegarde copiée en texte'), () => toast('Copie refusée par le navigateur : utiliser plutôt le téléchargement')); }
      catch (err) { toast('Copie refusée par le navigateur : utiliser plutôt le téléchargement'); }
      break;
    }
    case 'imp-pick': $('#imp-file').click(); break;
    case 'install': { if (!deferredInstall) break; const ev = deferredInstall; deferredInstall = null; ev.prompt(); try { await ev.userChoice; } catch (err) { } render(); break; }
    case 'move-login': navView('data'); break;
    case 'install-later': S.installDismissed = true; save(); render(); break;
    case 'apply-update': if (swReg && swReg.waiting) swReg.waiting.postMessage({ type: 'SKIP_WAITING' }); else location.reload(); break;
    case 'import': {
      const txt = ($('#imp-text').value.trim() || UI.impText || '').trim(), er = $('#imp-err');
      if (!txt) { er.textContent = 'Aucune sauvegarde : choisir un fichier ou coller un texte.'; er.hidden = false; UI.confirm = null; break; }
      let d; try { d = JSON.parse(txt); } catch (x) { er.textContent = 'Ce texte n\'est pas une sauvegarde lisible (JSON invalide).'; er.hidden = false; UI.confirm = null; break; }
      if (!validData(d)) { er.textContent = 'Format non reconnu : il faut une sauvegarde de Zeste.'; er.hidden = false; UI.confirm = null; break; }
      if (UI.confirm !== 'import') { UI.confirm = 'import'; b.textContent = 'Confirmer : remplacer les données'; break; }
      S = upgrade(Object.assign({ unit: 'ml', ratings: {}, notes: {}, owned: [], lists: [{ id: 'fav', name: 'Favoris', fixed: true, items: [] }, { id: 'try', name: 'À essayer', fixed: true, items: [] }] }, d, { example: false })); // une sauvegarde restaurée est gardée telle quelle, même l'ancien exemple
      UI.confirm = null; UI.impText = ''; UI.impName = ''; flushSave(); render(); toast(`${S.recipes.length} recettes restaurées`); break;
    }
    case 'reset':
      if (UI.confirm === 'reset') { const intro = realS().intro; S = seed(); if (intro) S.intro = intro; UI.confirm = null; save(); UI.view = 'catalogue'; render(); toast('Données effacées'); }
      else { UI.confirm = 'reset'; renderData($('#view')); }
      break;
  }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'my-note') { autosize(t); const id = t.dataset.id, cur = S.notes[id] || { pub: false }; S.notes[id] = { text: t.value, pub: !!cur.pub, at: Date.now() }; if (!t.value.trim() && !cur.pub) delete S.notes[id]; clearTimeout(noteT); noteT = setTimeout(() => { noteT = null; save(); const h = $('#note-st'); if (h) h.textContent = noteHint(S.notes[id]); }, 500); return; }
  if (t.dataset.f && sheetState && sheetState.type === 'colled') { const d = sheetState.draft; if (t.dataset.bk != null) d.blocks[+t.dataset.bk][t.dataset.f] = t.value; else d[t.dataset.f] = t.value; return; }
  if (typeof partyFormInput === 'function' && partyFormInput(t)) return;
  if (t.id === 'rf-rimtxt') { updatePrev(); return; }
  if (t.id === 'crop-zoom') { zoomCrop(+t.value); return; }
  if (t.id === 'crop-ch') { setCropHeight(+t.value); return; }
  if (t.id === 'crop-px') { CROP.pxRel = +t.value; drawCrop(); return; }
  if (t.id === 'crop-py') { CROP.pyRel = +t.value; drawCrop(); return; }
  if (t.classList.contains('cr')) { paintHSL(); setColor(hslToHex(+$('#cc-h').value, +$('#cc-s').value, +$('#cc-l').value), false); return; }
  if (t.classList.contains('dr')) {
    const k = t.dataset.k, row = t.closest('.tf-row'), [lo, hi] = row.querySelectorAll('.dr');
    let a = +lo.value, b = +hi.value;
    if (a > b) { if (t.dataset.e === '0') { b = a; hi.value = b; } else { a = b; lo.value = a; } }
    UI.f.tf[k] = [a, b];
    row.querySelector('.dual').style.setProperty('--a', a); row.querySelector('.dual').style.setProperty('--b', b);
    row.querySelector('.tv').textContent = tfText([a, b]); row.classList.toggle('active', tfActive([a, b]));
    refreshFilterBadge(); renderResults(); return;
  }
  if (t.id === 'cf-q') { UI.q = t.value; renderResults(); return; }
  if (t.id === 'bar-q') { UI.barQ = t.value; renderBarList(); return; }
  if (t.classList.contains('f-ing')) { checkNew(t.closest('.frow')); return; }
  if (t.id && t.id.startsWith('rf-') && t.type === 'range') { const k = t.id.slice(3); $('#ro-' + k).textContent = t.value; const u = $('#uk-' + k); if (u && u.checked) { u.checked = false; $('#sl-' + k).classList.remove('unk'); } }
});
document.addEventListener('change', e => {
  /* Nouvelle recette : choisir une recette de base dans « Variante de » reprend sa recette (si aucun ingrédient n'est encore saisi). */
  if (e.target.id === 'rf-parent' && sheetState && sheetState.type === 'form' && !sheetState.id) {
    const pid = sheetState.pmap && sheetState.pmap.get(norm(e.target.value));
    const filled = [...document.querySelectorAll('#rform .f-ing')].some(x => x.value.trim());
    if (pid && !filled) {
      const g = x => ($('#' + x) || {}).value || '';
      const keep = { name: g('rf-name') || ((S.recipes.find(x => x.id === pid) || {}).name || '') + ' (variante)', subtitle: g('rf-sub'), note: g('rf-note') };
      const st = $('#sheet').scrollTop; openForm(null, pid, keep); $('#sheet').scrollTop = st;
      toast('Recette de base reprise : il reste à la modifier');
    } else if (pid && filled) toast('Les ingrédients déjà saisis sont conservés');
    return;
  }
  const t = e.target;
  if (t.name === 'rf-by') { syncOrig(); return; }
  if (t.id === 'rf-gdry') { updatePrev(); return; }
  if (t.dataset.glass) {
    const g = (S.glasses || []).find(x => x.id === t.dataset.glass); if (!g) return;
    if (t.dataset.f === 'ml') { const v = Math.round(parseFloat(String(t.value).replace(',', '.'))); if (v >= 30 && v <= 2000) g.ml = v; else { t.value = g.ml; toast('Contenance entre 30 et 2000 mL'); return; } }
    else { const v = t.value.trim().replace(/\s+/g, ' '); if (v) g.name = v; else t.value = g.name; }
    save(); return;
  }
  if (t.id === 'gl-type') { UI.glassAdd = t.value; const h = $('#gl-hint'); if (h) h.textContent = `Contenance jusqu'au bord : remplir le verre d'eau, puis la verser dans un verre doseur. Courant pour ce type : ${GLASS_HINT[t.value] || ''} mL.`; const n = $('#gl-name'); if (n) n.placeholder = `ex. ${t.value === VESSEL ? 'Bol à punch' : t.value} du buffet`; return; }
  if (t.dataset.own) { const id = t.dataset.own; S.owned = t.checked ? [...new Set([...S.owned, id])] : S.owned.filter(x => x !== id); freshOnOwn(id, t.checked); save(); renderBarTop(); updateAccCounts(t); const nm = t.closest('.own') && t.closest('.own').querySelector('.nm'); if (nm) { const b = nm.querySelector('.fresh-b'); if (b) b.remove(); nm.insertAdjacentHTML('beforeend', freshBadge(id)); } return; }
  if (t.dataset.fresh) { if (freshSetDate(t.dataset.fresh, t.value, t.dataset.prep)) freshRefresh(); else t.value = ((S.fresh || {})[t.dataset.fresh] || {}).at || ''; return; }
  switch (t.id) {
    case 'cf-method': UI.f.method = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-glass': UI.f.glass = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-tag': UI.f.tag = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-origin': UI.f.origin = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-alc': UI.f.alc = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-base': UI.f.base = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-level': UI.f.level = t.value; refreshFilterBadge(); renderResults(); break;
    case 'cf-sort': UI.sort = t.value; renderResults(); break;
    case 'rf-photo': { const f = t.files && t.files[0]; if (f) readImageFile(f); t.value = ''; break; }
    case 'imp-file': {
      const f = t.files && t.files[0]; if (!f) break;
      const rd = new FileReader(); rd.onload = () => { UI.impText = rd.result; UI.impName = f.name; const n = $('#imp-name'); if (n) n.textContent = 'Fichier prêt : ' + f.name; toast('Fichier chargé, prêt à restaurer'); }; rd.readAsText(f); t.value = ''; break;
    }
  }
});
document.addEventListener('toggle', e => { const d = e.target; if (!d.dataset) return; if (d.dataset.keep) { if (d.open) UI.keep.add(d.dataset.keep); else UI.keep.delete(d.dataset.keep); return; } if (!d.dataset.acc || UI.barQ) return; if (d.open) UI.open.add(d.dataset.acc); else UI.open.delete(d.dataset.acc); }, true);
document.addEventListener('submit', e => e.preventDefault());
/* Touche « Rechercher » des claviers de téléphone : certains (Android) ne la signalent pas comme une touche Entrée au keydown,
   mais le champ de recherche reçoit alors l'événement « search ». Après un passage au filtre, la recherche est vide :
   le second appel (keydown puis search) ne fait rien. */
document.addEventListener('search', e => { if (e.target && e.target.id === 'cf-q') searchToIngFilter(); }, true);
document.addEventListener('keydown', e => {
  const rs = e.target.closest && e.target.closest('.rate-stars');
  if (rs) {
    const v = +rs.dataset.v || 0, m = { ArrowRight: .5, ArrowUp: .5, ArrowLeft: -.5, ArrowDown: -.5 }[e.key];
    if (m != null) { e.preventDefault(); commitRate(rs.dataset.id, Math.min(5, Math.max(0, v + m))); setTimeout(() => { const n = $('.rate-stars'); if (n) n.focus(); }, 0); return; }
    if (e.key === 'Delete' || e.key === 'Backspace' || e.key === '0') { e.preventDefault(); commitRate(rs.dataset.id, 0); return; }
  }
  if (e.key === 'Enter' && e.target.id === 'f-ing-i') { e.preventDefault(); addFilterIng(); return; }
  if ((e.key === 'Enter' || e.keyCode === 13) && e.target.id === 'cf-q') { if (searchToIngFilter()) e.preventDefault(); return; }
  if (e.key === 'Enter' && e.target.id === 'shop-add-i') { e.preventDefault(); shopAddByName(); return; }
  if (e.target.id === 'nl-detail') {
    if (e.key === 'Enter') { e.preventDefault(); newListFromRecipe(sheetState.id); return; }
    if (e.key === 'Escape') { e.preventDefault(); UI.newList = null; openDetail(sheetState.id, true); return; }
  }
  if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('ed-add-i')) { e.preventDefault(); edAddRecipe(+e.target.dataset.bk); return; }
  if (e.key === 'Escape') { if (!$('#share').hidden) closeShare(); else if (!$('#pick').hidden) closePick(); else if (!$('#crop').hidden) closeCrop(); else if (sheetState) closeSheet(); }
});

/* ---------- suggestions des champs de saisie ----------
   Les suggestions natives des <datalist> ignorent les accents selon les navigateurs (« pina » ne propose pas « Piña Colada »).
   On garde les <datalist> comme source, mais on affiche nos propres suggestions, filtrées sans tenir compte des accents ni de la casse. */
const AC = { inp: null, box: null, items: [], i: -1 };
function acOptions(inp) {
  const dl = document.getElementById(inp.dataset.acl);
  return dl ? [...dl.options].map(o => o.value).filter(Boolean) : [];
}
function acClose() { if (AC.box) AC.box.remove(); AC.box = null; AC.items = []; AC.i = -1; if (AC.inp) AC.inp.setAttribute('aria-expanded', 'false'); }
function acPlace() {
  if (!AC.box || !AC.inp) return;
  const r = AC.inp.getBoundingClientRect(), below = window.innerHeight - r.bottom;
  Object.assign(AC.box.style, { left: r.left + 'px', width: Math.max(r.width, 200) + 'px' });
  if (below < 220 && r.top > below) { AC.box.style.top = ''; AC.box.style.bottom = (window.innerHeight - r.top + 4) + 'px'; }
  else { AC.box.style.bottom = ''; AC.box.style.top = (r.bottom + 4) + 'px'; }
}
function acOpen(inp) {
  const k = norm(inp.value);
  const all = acOptions(inp);
  if (!k) { acClose(); return; }
  const words = k.split(/\s+/);
  const hit = all.filter(v => { const n = norm(v); return words.every(w => n.includes(w)); });
  const rank = v => { const n = norm(v); return n === k ? 0 : n.startsWith(k) ? 1 : n.split(/[^a-z0-9]+/).some(w => w.startsWith(words[0])) ? 2 : 3; };
  const list = hit.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, 'fr')).slice(0, 8);
  if (!list.length || (list.length === 1 && norm(list[0]) === k && list[0] === inp.value)) { acClose(); return; }
  AC.inp = inp; AC.items = list; AC.i = -1;
  if (!AC.box) { AC.box = document.createElement('ul'); AC.box.className = 'ac-box'; AC.box.id = 'ac-box'; AC.box.setAttribute('role', 'listbox'); document.body.appendChild(AC.box); }
  AC.box.innerHTML = list.map((v, j) => `<li role="option" id="ac-${j}" data-j="${j}">${esc(v)}</li>`).join('');
  inp.setAttribute('aria-expanded', 'true'); inp.setAttribute('aria-controls', 'ac-box');
  acPlace();
}
function acMark() { if (!AC.box) return; [...AC.box.children].forEach((li, j) => li.classList.toggle('on', j === AC.i)); if (AC.inp) AC.inp.setAttribute('aria-activedescendant', AC.i >= 0 ? 'ac-' + AC.i : ''); }
function acPick(j) {
  const inp = AC.inp, v = AC.items[j]; if (!inp || v == null) return;
  inp.value = v; acClose();
  inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true }));
  inp.focus();
}
// Un champ relié à une <datalist> passe sur nos suggestions au premier focus.
document.addEventListener('focusin', e => {
  const t = e.target;
  if (t && t.tagName === 'INPUT' && t.hasAttribute('list')) { t.dataset.acl = t.getAttribute('list'); t.removeAttribute('list'); t.setAttribute('role', 'combobox'); t.setAttribute('aria-autocomplete', 'list'); t.setAttribute('autocomplete', 'off'); }
}, true);
document.addEventListener('input', e => { const t = e.target; if (t && t.dataset && t.dataset.acl && e.isTrusted) acOpen(t); }, true);
document.addEventListener('keydown', e => {
  if (!AC.box || e.target !== AC.inp) return;
  const n = AC.items.length;
  if (e.key === 'ArrowDown') { e.preventDefault(); AC.i = (AC.i + 1) % n; acMark(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); AC.i = (AC.i - 1 + n) % n; acMark(); }
  else if (e.key === 'Enter' && AC.i >= 0) { e.preventDefault(); e.stopImmediatePropagation(); acPick(AC.i); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); acClose(); }
  else if (e.key === 'Tab' && n && norm(AC.inp.value)) { if (AC.i < 0 && n === 1) acPick(0); else acClose(); }
}, true);
document.addEventListener('pointerdown', e => {
  if (!AC.box) return;
  const li = e.target.closest && e.target.closest('.ac-box li');
  if (li) { e.preventDefault(); acPick(+li.dataset.j); return; }
  if (e.target !== AC.inp) acClose();
}, true);
document.addEventListener('focusout', e => { if (e.target === AC.inp) setTimeout(() => { if (document.activeElement !== AC.inp) acClose(); }, 0); }, true);
window.addEventListener('resize', acPlace);
document.addEventListener('scroll', () => { if (AC.box) acPlace(); }, true);

function syncTopbarH() { const t = document.querySelector('.topbar'); if (t) document.documentElement.style.setProperty('--topbar-h', t.offsetHeight + 'px'); }
window.addEventListener('resize', syncTopbarH);
new MutationObserver(enhanceSelects).observe(document.body, { childList: true, subtree: true });
(async () => {
  const navAtStart = history.state;
  await loadCachedCatalog(); await accLoad(); await adminLoad();
  S = await load(); introCountOpen(); await partyBoot(); render(); restoreAfterReload(navAtStart); enhanceSelects(); replaceNav(); syncTopbarH(); openLinked(); introBoot();
  refreshCatalog();
  accAfterBoot(); partyAfterBoot();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { });
})();
