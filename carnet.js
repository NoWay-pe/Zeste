/* Zeste : carnet privé et « Mon année Zeste ».
   Le carnet garde ce qui a été préparé : la recette, la date et le nombre de verres. Une entrée s'ajoute par « Ajouter au carnet »
   sur la fiche, ou d'elle-même avec « Terminé » en mode préparation (message avec Annuler). Il vit dans l'onglet Carnet de la page
   Listes, se synchronise avec le compte (section « carnet ») et ne passe jamais dans une party : chez un invité, la lentille
   le remplace par un carnet vide, et rien ne s'y ajoute.
   Un verre « Servi » pendant une party n'y entre pas : il est pour un invité.

   « Mon année Zeste » : chaque mois de janvier, une fiche des faits marquants de l'année civile écoulée, dessinée par le moteur
   de la fiche de la soirée (fiche.js), dès 10 entrées dans l'année. Calculée à chaque ouverture, jamais enregistrée.
   Mêmes règles que la fiche de la soirée : un fait sans intérêt n'apparaît pas, aucune quantité d'alcool, aucun mot de record.
   Chargé après glace.js, avant app.js : ce fichier ne définit que des fonctions et des constantes. */
'use strict';

const CARNET_MAX = 5000; // au-delà, les plus anciennes entrées sont oubliées (environ 20 octets compressés par entrée)
const YEAR_MIN = 10;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_C = ['Janv.', 'Févr.', 'Mars', 'Avril', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

/* Entrées gardées : { r: id de la recette, t: date (ms), n: verres, nm: nom au moment de l'ajout }. Une entrée illisible est oubliée. */
function carnetClean(v) {
  const out = {};
  Object.entries(isPlainObj(v) ? v : {}).forEach(([id, e]) => {
    if (!/^[a-z0-9]{4,24}$/.test(id) || !isPlainObj(e) || typeof e.r !== 'string' || !e.r || e.r.length > 120 || !(+e.t > 0)) return;
    out[id] = { r: e.r, t: Math.round(+e.t), n: Math.max(1, Math.min(999, Math.round(+e.n) || 1)), nm: String(e.nm || '').slice(0, 80) };
  });
  const ids = Object.keys(out);
  if (ids.length > CARNET_MAX) ids.sort((a, b) => out[a].t - out[b].t).slice(0, ids.length - CARNET_MAX).forEach(id => delete out[id]);
  return out;
}
const carnetOn = () => !partyLens();
/* Entrées, les plus récentes d'abord. */
const carnetAll = (d = S) => Object.entries(pObj(d.carnet)).map(([id, e]) => ({ id, ...e })).sort((a, b) => b.t - a.t || (a.id < b.id ? 1 : -1));
const carnetOf = id => carnetAll().filter(e => e.r === id);
/* Verres préparés : le nombre de verres choisi ; pour une recette au volume, le volume en verres de 15 cL. */
const carnetGlasses = r => { const c = servCfg(r), a = servAmt(r); return c.vol ? Math.max(1, Math.round(a / BATCH_GLASS)) : a; };

function carnetAdd(r) {
  if (!carnetOn() || !r || r.host) return null;
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n = carnetGlasses(r);
  S.carnet = carnetClean({ ...S.carnet, [id]: { r: r.id, t: Date.now(), n, nm: r.name } });
  save();
  toast(`Ajouté au carnet${n > 1 ? ` : ${n} verres` : ''}`, { label: 'Annuler', fn: () => carnetDel(id, true) });
  carnetRefresh();
  return id;
}
function carnetDel(id, quiet) {
  const e = S.carnet && S.carnet[id]; if (!e) return;
  delete S.carnet[id]; save(); carnetRefresh();
  if (!quiet) toast(`${e.nm || 'Entrée'} : retiré du carnet`, { label: 'Annuler', fn: () => { S.carnet[id] = e; save(); carnetRefresh(); } });
}
/* Écran à jour après un ajout ou un retrait : la fiche ouverte (ligne « Préparé… ») ou l'onglet Carnet. L'accueil n'en montre rien. */
function carnetRefresh() {
  if (sheetState && sheetState.type === 'detail') { const x = $('#carnet-row'); if (x) x.outerHTML = carnetRowHTML(S.recipes.find(r => r.id === sheetState.id)); }
  else if (!sheetState && UI.view === 'lists' && UI.listTab === 'carnet') renderLists($('#view'));
}

/* ---------- dates ---------- */
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
function carnetWhen(t, withDay) {
  const d = new Date(t), now = new Date(), y = new Date(now); y.setDate(y.getDate() - 1);
  if (sameDay(d, now)) return "aujourd'hui";
  if (sameDay(d, y)) return 'hier';
  const s = d.toLocaleDateString('fr-FR', { ...(withDay ? { weekday: 'long' } : {}), day: 'numeric', month: 'long', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
  return 'le ' + s.replace(/^1 /, '1er ').replace(/ 1 /, ' 1er ');
}

/* ---------- fiche d'une recette : « Ajouter au carnet » et « Préparé 6 fois, la dernière le 3 décembre » ---------- */
function carnetRowHTML(r) {
  if (!r || r.host || !carnetOn()) return '';
  const l = carnetOf(r.id), n = l.length;
  const txt = !n ? 'Jamais noté au carnet.' : n === 1 ? `Préparé une fois, ${carnetWhen(l[0].t)}.` : `Préparé ${n} fois, la dernière ${carnetWhen(l[0].t)}.`;
  return `<div class="carnet-row o4" id="carnet-row"><button class="btn small" data-act="carnet-add" data-id="${esc(r.id)}">Ajouter au carnet</button><span class="hint">${esc(cap1(txt))}</span></div>`;
}

/* ---------- onglet Carnet de la page Listes ---------- */
function carnetTabHTML() {
  const all = carnetAll(), shown = all.slice(0, UI.carnetN || 150), yr = yearState();
  const head = `<p class="hint">Ce qui a été préparé : « Ajouter au carnet » sur une fiche, ou « Terminé » en mode préparation. Privé, jamais montré en party.</p>`;
  const year = yr.open && yr.ok ? `<div class="note-banner year"><p><b>Mon année Zeste ${yr.y}</b> : les faits marquants du carnet, en une fiche à partager.</p><div class="row-btns"><button class="btn small primary" data-act="year-open">Voir la fiche</button></div></div>`
    : `<p class="hint year-hint">${yr.open ? `Mon année Zeste ${yr.y} : il faut au moins ${YEAR_MIN} entrées dans l'année (${yr.n} pour ${yr.y}).` : `Chaque mois de janvier, « Mon année Zeste » rassemble les faits marquants de l'année écoulée, dès ${YEAR_MIN} entrées.`}</p>`;
  if (!all.length) return `<section class="sec carnet">${head}<p class="muted">Carnet vide pour le moment.</p>${year}</section>`;
  const recs = new Map(S.recipes.map(r => [r.id, r])), groups = [];
  shown.forEach(e => { const d = new Date(e.t), k = d.getFullYear() * 12 + d.getMonth(); let g = groups[groups.length - 1]; if (!g || g.k !== k) groups.push(g = { k, d, l: [] }); g.l.push(e); });
  const row = e => {
    const r = recs.get(e.r), when = cap1(carnetWhen(e.t, true).replace(/^le /, '')), sub = `${when}${e.n > 1 ? ` · ${e.n} verres` : ''}`;
    const main = r ? `<button class="lrow" data-act="open" data-id="${esc(r.id)}"><span class="lthumb" style="--c:${okColor(r.color)}">${visual(r)}</span><span class="lname">${esc(r.name)}<small>${esc(sub)}</small></span><span></span></button>`
      : `<div class="lrow gone"><span class="lthumb"></span><span class="lname">${esc(e.nm || 'Recette supprimée')}<small>${esc(sub)} · recette supprimée</small></span><span></span></div>`;
    return `<div class="crow">${main}<button class="btn small ghost" data-act="carnet-del" data-id="${esc(e.id)}" aria-label="Retirer ${esc(r ? r.name : e.nm || 'cette entrée')} du carnet">Retirer</button></div>`;
  };
  return `<section class="sec carnet">${head}${year}
    ${groups.map(g => `<div class="shead"><h2>${esc(cap1(g.d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })))}</h2><span class="count">${g.l.length}</span></div><div class="lrows">${g.l.map(row).join('')}</div>`).join('')}
    ${all.length > shown.length ? `<div class="row-btns"><button class="btn small" data-act="carnet-more">Voir les entrées plus anciennes (${all.length - shown.length})</button></div>` : ''}</section>`;
}

/* ---------- Mon année Zeste ---------- */
/* Disponible du 1er au 31 janvier, pour l'année civile écoulée (Noé : pas de bilan d'une année sans son mois de décembre). */
function yearState(now = new Date()) {
  const open = now.getMonth() === 0, y = open ? now.getFullYear() - 1 : now.getFullYear();
  const n = carnetAll().filter(e => new Date(e.t).getFullYear() === y).length;
  return { open, y, n, ok: n >= YEAR_MIN };
}
/* Accueil, en janvier : un petit bandeau tant que la fiche n'a pas été ouverte (ou écartée) sur l'appareil. */
function yearHomeHTML() {
  if (!carnetOn()) return '';
  const yr = yearState();
  if (!yr.open || !yr.ok || +S.yearSeen === yr.y) return '';
  return `<div class="note-banner year"><p><b>Mon année Zeste ${yr.y}</b> est prête : les faits marquants du carnet, en une fiche à partager.</p><div class="row-btns"><button class="btn small ghost" data-act="year-later">Plus tard</button><button class="btn small primary" data-act="year-open">Voir</button></div></div>`;
}
function yearOpen() {
  const yr = yearState(); if (!yr.open || !yr.ok) { toast(`« Mon année Zeste » arrive en janvier, dès ${YEAR_MIN} entrées dans l'année.`); return; }
  const f = yearCompute(yr.y, S); if (!f) { toast('Fiche impossible à préparer.'); return; }
  if (+S.yearSeen !== yr.y) { S.yearSeen = yr.y; save(); if (!sheetState && UI.view === 'home') render(); }
  openFiche(f);
}

/* Faits de l'année y d'après le carnet de d. Même forme que ficheCompute (fiche.js), avec kind 'year'.
   Une trentaine de faits possibles, 2 ou 3 tournures chacun (choisies d'après l'année, toujours les mêmes pour une année donnée).
   Rotation : les faits de la fiche de l'année d'avant (recalculée, rien n'est gardé) sont moins bien notés. prev : false pour ce calcul-là. */
const GLASS_ART = { 'Coupe': 'la coupe', 'Martini': 'le verre à martini', 'Old fashioned': "l'old fashioned", 'Highball': 'le highball', 'Verre à vin': 'le verre à vin', 'Flûte': 'la flûte', 'Hurricane': 'le hurricane', 'Mug cuivre': 'le mug en cuivre', 'Timbale': 'la timbale', 'Irish coffee': "le verre à irish coffee", 'Tasse': 'la tasse', 'Shooter': 'le shooter' };
const METHOD_TXT = { 'Shaker': 'au shaker', 'Verre à mélange': 'au verre à mélange', 'Dans le verre': 'directement dans le verre', 'Blender': 'au blender' };
/* Couleur dominante des verres : nom d'après la teinte (couleurs des recettes). */
function hueName(hex) {
  const [h, sat, l] = hexToHsl(hex);
  if (sat < 18 || l > 88) return 'clair';
  if (h < 15 || h >= 345) return 'rouge';
  if (h < 45) return l < 38 ? 'ambré' : 'orange';
  if (h < 70) return 'jaune';
  if (h < 170) return 'vert';
  if (h < 250) return 'bleu';
  if (h < 290) return 'violet';
  return 'rose';
}
const COLOR_TXT = { clair: ['Une année cristalline', 'de cocktails clairs'], rouge: ['Une année en rouge', 'de cocktails rouges'], ambré: ['Une année ambrée', 'de cocktails ambrés'], orange: ['Une année orange', 'de cocktails orangés'], jaune: ['Une année en jaune', 'de cocktails jaunes'], vert: ['Une année en vert', 'de cocktails verts'], bleu: ['Une année en bleu', 'de cocktails bleus'], violet: ['Une année violette', 'de cocktails violets'], rose: ['Une année en rose', 'de cocktails roses'] };

function yearCompute(y, d, prev = true) {
  const all = carnetAll(d), inYear = yy => all.filter(e => new Date(e.t).getFullYear() === yy).reverse(); // dans l'ordre de l'année
  const E = inYear(y);
  if (E.length < YEAR_MIN) return null;
  const rec = new Map(d.recipes.map(r => [r.id, r])), seed = 'y' + y, pick = (k, arr) => arr[fHash(seed + k) % arr.length];
  const nameOf = e => (rec.get(e.r) || {}).name || e.nm || 'Recette supprimée';
  const facts = [], add = (k, theme, score, big, t, rid) => { if (score > 0) facts.push({ k, theme, score, big: big == null ? '' : String(big), named: t, anon: t, rid }); };
  const G = E.reduce((a, e) => a + e.n, 0), known = E.filter(e => rec.get(e.r)), sumN = l => l.reduce((a, e) => a + e.n, 0);
  const na = r => r.ings.every(i => !(d.ings[i.id] && +d.ings[i.id].abv));
  const month = e => new Date(e.t).getMonth(), pc = n => Math.round(n / G * 100);
  const dateTxt = t => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');

  // Par recette : nombre de fois (entrées), verres, mois.
  const byR = new Map();
  E.forEach(e => { const x = byR.get(e.r) || { r: e.r, n: nameOf(e), k: 0, g: 0, months: new Set(), rcp: rec.get(e.r) }; x.k++; x.g += e.n; x.months.add(month(e)); byR.set(e.r, x); });
  const top = [...byR.values()].sort((a, b) => b.k - a.k || b.g - a.g);
  const firstEver = new Map(); all.forEach(e => firstEver.set(e.r, e.t)); // all : du plus récent au plus ancien, la dernière écriture est la plus ancienne
  const firsts = top.filter(x => new Date(firstEver.get(x.r)).getFullYear() === y);
  const own = x => x.rcp && x.rcp.src !== 'builtin' && !x.rcp.ver && x.rcp.origin === 'Original';

  // ----- Cocktails -----
  if (top[0].k >= 3 && (!top[1] || top[0].k > top[1].k)) {
    const t = pick('star', [`Cocktail de l'année : ${top[0].n}, préparé ${top[0].k} fois`, `${top[0].n}, le plus préparé de l'année : ${top[0].k} fois`, `${top[0].n} en tête de l'année, ${top[0].k} fois au comptoir`]);
    add('star', 'cocktails', .6 + Math.min(.3, (top[0].k - (top[1] ? top[1].k : 0)) / top[0].k), `${top[0].k}×`, t, top[0].r);
  }
  { const l = top.filter(x => x.months.size >= 6).sort((a, b) => b.months.size - a.months.size)[0];
    if (l) { const t = l.months.size === 12 ? pick('loyal', [`${l.n}, préparé chaque mois de l'année`, `Douze mois sur douze : ${l.n}`]) : pick('loyal', [`${l.n}, fidèle au poste : préparé ${l.months.size} mois sur 12`, `${l.months.size} mois sur 12 avec ${l.n}`]);
      add('loyal', 'cocktails', .45 + .03 * l.months.size, `${l.months.size}/12`, t, l.r); } }
  /* Découverte : première fois cette année, notée 4,5 ★ ou plus. Deux candidates, pour le cas où la première est déjà le cocktail de l'année. */
  firsts.filter(x => x.rcp && (d.ratings || {})[x.r] >= 4.5).sort((a, b) => (d.ratings[b.r] - d.ratings[a.r]) || b.k - a.k).slice(0, 2).forEach((r5, i) => {
    const m = MOIS[new Date(firstEver.get(r5.r)).getMonth()];
    add('disc', 'cocktails', .65 - i * .01, '★', pick('disc', [`Coup de cœur de l'année : ${r5.n}, découvert en ${m}`, `Découverte de l'année : ${r5.n}, noté ${fmtRating(d.ratings[r5.r])} ★`, `Goûté pour la première fois en ${m}, adopté : ${r5.n}`]), r5.r);
  });
  { // Retrouvailles : une recette revenue après au moins 6 mois sans (entrées des années d'avant comprises).
    let best = null; const asc = all.slice().reverse(), last = new Map();
    asc.forEach(e => { const p = last.get(e.r); if (p != null && new Date(e.t).getFullYear() === y) { const gap = (e.t - p) / 864e5; if (gap >= 180 && (!best || gap > best.gap)) best = { r: e.r, gap, n: nameOf(e) }; } last.set(e.r, e.t); });
    if (best) { const mo = Math.round(best.gap / 30.4); add('reunion', 'cocktails', .5 + Math.min(.2, mo / 60), `${mo} mois`, pick('reunion', [`Retrouvailles : ${best.n}, de retour après ${mo} mois`, `${best.n} est revenu après ${mo} mois d'absence`]), best.r); } }
  { const mine = top.filter(own), k = mine.reduce((a, x) => a + x.k, 0);
    if (k >= 3) { const t = mine.length > 1 ? pick('house', [`${mine.length} créations maison préparées, ${mine[0].n} en tête`, `${mine.length} créations maison au comptoir, dont ${mine[0].n}`]) : pick('house', [`Création maison : ${mine[0].n}, préparée ${k} fois`, `${mine[0].n}, la création maison, ${k} fois au comptoir`]);
      add('house', 'cocktails', .5 + .02 * Math.min(10, k), mine.length > 1 ? mine.length : `${k}×`, t, mine.length > 1 ? null : mine[0].r); } }
  { const k = top.filter(x => x.rcp && x.rcp.ver).reduce((a, x) => a + x.k, 0);
    if (k >= 3) add('version', 'cocktails', .4 + .02 * Math.min(10, k), `${k}×`, pick('version', [`${k} cocktails préparés en version personnelle`, `Recettes ajustées : ${k} cocktails en version personnelle`])); }
  { // Une nouvelle recette chaque mois (ou presque).
    const m = new Set(firsts.map(x => new Date(firstEver.get(x.r)).getMonth())).size;
    if (m >= 8) add('monthly', 'cocktails', .45 + .02 * m, `${m}/12`, m === 12 ? pick('monthly', ["Une nouvelle recette chaque mois de l'année", 'Douze mois, douze premières fois au moins']) : pick('monthly', [`Une nouvelle recette ${m} mois sur 12`, `${m} mois sur 12 avec au moins une première fois`])); }

  // ----- Goûts -----
  const spirits = new Map();
  known.forEach(e => { const r = rec.get(e.r), subs = new Set(); r.ings.forEach(row => { const i = d.ings[row.id]; if (i && i.fam === 'Spiritueux' && SPIRIT_ART[i.sub] && (row.unit === 'ml' || row.unit === 'cl')) subs.add(i.sub); }); subs.forEach(s => spirits.set(s, (spirits.get(s) || 0) + e.n)); });
  const sp = [...spirits].sort((a, b) => b[1] - a[1]);
  if (sp[0] && sp[0][1] >= 5 && (!sp[1] || sp[0][1] >= sp[1][1] * 1.3)) {
    const t = pick('spirit', [`${cap1(SPIRIT_ART[sp[0][0]])}, alcool de l'année : dans ${sp[0][1]} cocktails`, `Alcool de l'année : ${SPIRIT_ART[sp[0][0]]}, dans ${sp[0][1]} cocktails`, `${cap1(SPIRIT_ART[sp[0][0]])} a mené l'année : ${sp[0][1]} cocktails`]);
    add('spirit', 'gouts', .5 + Math.min(.3, sp[1] ? sp[0][1] / sp[1][1] - 1.3 : .3), sp[0][1], t);
  }
  if (sp[1] && sp[1][1] >= 5 && sp[0][1] <= sp[1][1] * 1.1) {
    const a = SPIRIT_ART[sp[0][0]].replace(/^l[ea] /, ''), b = SPIRIT_ART[sp[1][0]].replace(/^l[ea] /, '');
    add('duel', 'gouts', .55 + (1.1 - sp[0][1] / sp[1][1]), '', pick('duel', [`Duel ${a} contre ${b} : ${sp[0][1]} cocktails à ${sp[1][1]}`, `Au coude à coude : ${a} ${sp[0][1]}, ${b} ${sp[1][1]}`]));
  }
  { // Bouteille de l'année : liqueur, vin, vermouth ou bitter le plus présent (les spiritueux ont leur propre fait).
    const b = new Map(); known.forEach(e => new Set(rec.get(e.r).ings.map(i => i.id)).forEach(id => { const i = d.ings[id]; if (i && ['Liqueurs', 'Vins & vermouths', 'Bitters'].includes(i.fam)) b.set(id, (b.get(id) || 0) + e.n); }));
    const s = [...b].sort((a, c) => c[1] - a[1]);
    if (s[0] && s[0][1] >= 8 && (!s[1] || s[0][1] >= s[1][1] * 1.2)) { const nm = d.ings[s[0][0]].name; add('bottle', 'gouts', .45 + Math.min(.2, s[0][1] / 100), s[0][1], pick('bottle', [`Bouteille de l'année : ${nm}, dans ${s[0][1]} cocktails`, `${nm}, la bouteille la plus sollicitée : ${s[0][1]} cocktails`])); } }
  { const nNA = sumN(known.filter(e => na(rec.get(e.r)))), p = pc(nNA);
    if (nNA === G && known.length === E.length) add('allna', 'gouts', .9, '0 %', pick('allna', ['Année 100 % sans alcool', 'Zéro alcool, toute l\'année']));
    else if (p >= 25) add('na', 'gouts', .4 + p / 200, `${p} %`, pick('na', [`${p} % de cocktails sans alcool`, `Sans alcool : ${p} % des cocktails de l'année`])); }
  { // Dry January : un mois de janvier sans alcool (au moins 3 entrées).
    const jan = known.filter(e => month(e) === 0);
    if (jan.length >= 3 && jan.every(e => na(rec.get(e.r))) && known.some(e => !na(rec.get(e.r)))) add('dry', 'gouts', .6, '0 %', pick('dry', ['Dry January réussi : janvier 100 % sans alcool', 'Janvier 100 % sans alcool'])); }
  { const avg = (list, k, wt) => { let s = 0, n = 0; list.forEach(x => { const v = x.r.flavor && x.r.flavor[k]; if (v != null) { s += v * (wt ? x.k : 1); n += wt ? x.k : 1; } }); return n ? s / n : null; };
    const gl = known.map(e => ({ r: rec.get(e.r), k: e.n })), cat = RECIPES.map(r => ({ r }));
    const best = [['am', 'amère'], ['su', 'sucrée'], ['ac', 'acidulée']].map(([k, l]) => { const a = avg(gl, k, true), c = avg(cat, k); return { l, d: a != null && c != null ? a - c : 0 }; }).sort((a, b) => b.d - a.d)[0];
    if (best.d >= .7) add('profile', 'gouts', .3 + best.d / 5, '', pick('profile', [`Année plutôt ${best.l}`, `Le goût de l'année : plutôt ${best.l}`])); }
  { const tags = new Map(); known.forEach(e => rec.get(e.r).tags.forEach(t => tags.set(t, (tags.get(t) || 0) + e.n)));
    const t = [...tags].filter(([x]) => !/^Univers/.test(x)).sort((a, b) => b[1] - a[1])[0];
    if (t && t[1] / G > .4) { const p = pc(t[1]); add('mood', 'gouts', .3 + (t[1] / G - .4), '', pick('mood', [`Tendance de l'année : ${t[0].toLowerCase()}, ${p} % des cocktails`, `${p} % des cocktails classés « ${t[0]} »`])); } }
  { // Couleur de l'année : teinte dominante des verres.
    const c = new Map(); known.forEach(e => { const h = hueName(okColor(rec.get(e.r).color)); c.set(h, (c.get(h) || 0) + e.n); });
    const s = [...c].sort((a, b) => b[1] - a[1])[0], p = s ? pc(s[1]) : 0;
    if (p >= 40) add('color', 'gouts', .4 + (p - 40) / 120, `${p} %`, pick('color', [`${COLOR_TXT[s[0]][0]} : ${p} % ${COLOR_TXT[s[0]][1]}`, `Couleur de l'année : ${s[0]}, ${p} % des verres`])); }
  { // Classiques ou créations.
    const old = sumN(known.filter(e => { const yy = fYear(rec.get(e.r).source); return yy && yy < 1950; })), mine = sumN(E.filter(e => { const x = byR.get(e.r); return own(x) || (x.rcp && x.rcp.ver); }));
    const po = pc(old), pm = pc(mine);
    if (pm >= 30) add('creative', 'gouts', .45 + (pm - 30) / 100, `${pm} %`, pick('creative', [`Esprit créatif : ${pm} % de recettes maison`, `${pm} % des cocktails sortis de recettes personnelles`]));
    else if (po >= 50) add('classic', 'gouts', .4 + (po - 50) / 100, `${po} %`, pick('classic', [`Année classique : ${po} % de cocktails nés avant 1950`, `${po} % de grands classiques d'avant 1950`])); }

  // ----- Moments -----
  const curve = Array(12).fill(0); E.forEach(e => { curve[month(e)] += e.n; });
  const active = curve.filter(Boolean), mean = G / active.length, pk = curve.indexOf(Math.max(...curve));
  const peakOk = active.length >= 3 && curve[pk] >= 5 && curve[pk] >= mean * 1.5;
  if (peakOk) add('month', 'moments', .4 + Math.min(.3, curve[pk] / mean / 10), '', pick('month', [`${cap1(MOIS[pk])}, le mois le plus animé : ${curve[pk]} cocktails`, `Pic de l'année en ${MOIS[pk]} : ${curve[pk]} cocktails`]));
  { // Mois le plus curieux : le plus de recettes différentes.
    const m = Array.from({ length: 12 }, (_, i) => new Set(E.filter(e => month(e) === i).map(e => e.r)).size), i = m.indexOf(Math.max(...m)), s2 = m.slice().sort((a, b) => b - a)[1];
    if (m[i] >= 5 && m[i] >= s2 + 2) add('curious', 'moments', .4 + .02 * m[i], m[i], pick('curious', [`Mois le plus curieux : ${MOIS[i]}, ${m[i]} recettes différentes`, `${cap1(MOIS[i])}, ${m[i]} recettes différentes : le mois des essais`])); }
  { const wd = Array(7).fill(0); E.forEach(e => { wd[new Date(e.t).getDay()] += e.n; }); const j = wd.indexOf(Math.max(...wd)), p = pc(wd[j]);
    if (p >= 35) add('weekday', 'moments', .35 + (p - 35) / 100, `${p} %`, pick('weekday', [`Le ${JOURS[j]}, jour préféré : ${p} % des cocktails`, `${p} % des cocktails un ${JOURS[j]}`])); }
  { const sea = ms => { const m = new Map(); E.filter(e => ms.includes(month(e))).forEach(e => m.set(e.r, (m.get(e.r) || 0) + 1)); const s = [...m].sort((a, b) => b[1] - a[1]); return s[0] && s[0][1] >= 3 && (!s[1] || s[0][1] > s[1][1]) ? s[0][0] : null; };
    const su = sea([5, 6, 7]), wi = sea([0, 1, 11]);
    if (su && wi && su !== wi) add('season', 'moments', .55, '', pick('season', [`${byR.get(su).n} l'été, ${byR.get(wi).n} l'hiver`, `${byR.get(su).n} pour l'été, ${byR.get(wi).n} pour l'hiver`])); }
  { const e = E[0]; add('first', 'moments', .22, '', pick('first', [`Premier cocktail de l'année : ${nameOf(e)}, le ${dateTxt(e.t)}`, `L'année a commencé le ${dateTxt(e.t)}, avec ${nameOf(e)}`])); }
  { const e = E[E.length - 1], dd = new Date(e.t);
    if (dd.getMonth() === 11) { const eve = dd.getDate() === 31; add('last', 'moments', eve ? .4 : .2, '', eve ? pick('last', [`Cocktail du réveillon : ${nameOf(e)}`, `Le 31 décembre, l'année s'est terminée sur ${nameOf(e)}`]) : `Dernier cocktail de l'année : ${nameOf(e)}, le ${dateTxt(e.t)}`); } }

  // ----- Coulisses -----
  { const ml = {}; known.forEach(e => { const r = rec.get(e.r), f = batchBase(r) ? BATCH_GLASS / batchBase(r) : 1; r.ings.forEach(row => { if (CITRUS[row.id] && (row.unit === 'ml' || row.unit === 'cl')) ml[row.id] = (ml[row.id] || 0) + qMid(row) * (row.unit === 'cl' ? 10 : 1) * e.n * f; }); });
    const tot = Object.values(ml).reduce((a, x) => a + x, 0), c = Object.entries(ml).sort((a, b) => b[1] - a[1])[0];
    if (tot >= 500 && c) { const n = Math.round(c[1] / CITRUS[c[0]][0]); add('citrus', 'coulisses', .35 + Math.min(.3, tot / 5000), n, pick('citrus', [`Environ ${n} ${CITRUS[c[0]][2]} pressés`, `${n} ${CITRUS[c[0]][2]} pressés, à peu près`])); } }
  { const cnt = m => sumN(known.filter(e => rec.get(e.r).method === m)), sh = cnt('Shaker'), bl = cnt('Blender');
    const egg = sumN(known.filter(e => rec.get(e.r).ings.some(i => i.id === 'blanc-oeuf')));
    const c = [[sh >= 20, sh / 20, sh, pick('shaker', [`Le shaker a servi pour ${sh} cocktails`, `${sh} cocktails secoués au shaker`])], [bl >= 6, bl / 6, bl, `Le blender a rugi ${bl} fois`], [egg >= 4, egg / 4, egg, `${egg} blancs d'œufs montés en mousse`]].filter(x => x[0]).sort((a, b) => b[1] - a[1])[0];
    if (c) add('tech', 'coulisses', .35 + Math.min(.3, (c[1] - 1) / 5), c[2], c[3]); }
  { // Méthode de l'année, quand l'une domine nettement (sauf le shaker, déjà dans le fait précédent).
    const m = new Map(); known.forEach(e => { const x = rec.get(e.r).method; if (METHOD_TXT[x]) m.set(x, (m.get(x) || 0) + e.n); });
    const s = [...m].sort((a, b) => b[1] - a[1])[0], p = s ? pc(s[1]) : 0;
    if (s && s[0] !== 'Shaker' && p >= 50) add('method', 'coulisses', .35 + (p - 50) / 100, `${p} %`, pick('method', [`Méthode de l'année : ${METHOD_TXT[s[0]]}, ${p} % des cocktails`, `${p} % des cocktails préparés ${METHOD_TXT[s[0]]}`])); }
  { // Verre préféré.
    const g = new Map(); known.forEach(e => { const x = rec.get(e.r).glass; if (GLASS_ART[x]) g.set(x, (g.get(x) || 0) + e.n); });
    const s = [...g].sort((a, b) => b[1] - a[1]), p = s[0] ? pc(s[0][1]) : 0;
    if (s[0] && s.length >= 2 && p >= 40) add('glass', 'coulisses', .35 + (p - 40) / 100, `${p} %`, pick('glass', [`Verre préféré : ${GLASS_ART[s[0][0]]}, ${p} % des cocktails`, `${cap1(GLASS_ART[s[0][0]])} a le plus servi : ${p} % des cocktails`])); }
  { // Préparation maison la plus utilisée (recettes faites avec une préparation maison, d'après le bar actuel).
    const home = new Map(), ow = new Set(d.owned || []); known.forEach(e => analyze(rec.get(e.r), ow).home.forEach(p => home.set(p, (home.get(p) || 0) + e.n)));
    const h = [...home].sort((a, b) => b[1] - a[1])[0];
    if (h && h[1] >= 5) { const p = (d.preps || []).find(x => x.id === h[0]); if (p) { const nm = p.name.replace(/\s*\([^)]*\)/g, ''); add('home', 'coulisses', .45 + Math.min(.2, h[1] / 100), `${h[1]}×`, pick('home', [`Fait maison : ${nm}, dans ${h[1]} cocktails`, `${nm} maison, ${h[1]} fois à l'œuvre`])); } } }
  { const g = new Map(); known.forEach(e => { const r = rec.get(e.r); if (!r.garn) return; const k = r.garn.split('-')[0]; if (GARN_WORD[k]) g.set(k, (g.get(k) || 0) + e.n); });
    const tot = [...g.values()].reduce((a, x) => a + x, 0), s = [...g].sort((a, b) => b[1] - a[1]).slice(0, 2);
    if (tot >= 20) add('garnish', 'coulisses', .35 + Math.min(.25, tot / 150), '', 'Côté décor : ' + fJoin(s.map(([k, n]) => `${n} ${GARN_WORD[k][n > 1 ? 1 : 0]}`))); }

  // ----- Culture -----
  { const ys = top.map(x => x.rcp && fYear(x.rcp.source) ? { n: x.n, y: fYear(x.rcp.source), k: x.k, r: x.r } : null).filter(Boolean);
    if (ys.length >= 4) { const old = ys.slice().sort((a, b) => a.y - b.y)[0]; add('time', 'culture', .4 + Math.min(.3, (2000 - old.y) / 300), old.y, pick('time', [`Le plus ancien de l'année : ${old.n}, né en ${old.y}`, `Voyage dans le temps : ${old.n}, une recette de ${old.y}`]), old.r); } }
  { const pl = []; top.forEach(x => { const p = x.rcp && fPlace(x.rcp.source); if (p && !pl.includes(p)) pl.push(p); });
    if (pl.length >= 4) add('world', 'culture', .4 + .02 * pl.length, pl.length, pick('world', [`De ${pl[0]} à ${pl[1]} : ${pl.length} lieux d'origine`, `Tour du monde : ${pl.length} lieux d'origine, de ${pl[0]} à ${pl[1]}`])); }

  // ----- Bilan : par rapport à l'année d'avant (dès qu'elle a sa fiche) -----
  const P = inYear(y - 1);
  if (P.length >= YEAR_MIN) {
    const kPrev = new Set(P.map(e => e.r)).size, dk = byR.size - kPrev;
    const naP = sumN(P.filter(e => rec.get(e.r) && na(rec.get(e.r)))) / Math.max(1, sumN(P)), naN = sumN(known.filter(e => na(rec.get(e.r)))) / G;
    const dn = Math.round((naN - naP) * 100);
    if (dk >= 3) add('more', 'bilan', .5 + Math.min(.25, dk / 40), `+${dk}`, pick('more', [`${dk} recettes différentes de plus qu'en ${y - 1}`, `Plus curieux qu'en ${y - 1} : ${byR.size} recettes différentes contre ${kPrev}`]));
    if (dn >= 10) add('naup', 'bilan', .5 + Math.min(.25, dn / 100), `+${dn} pts`, pick('naup', [`Plus de sans alcool qu'en ${y - 1} : ${Math.round(naN * 100)} % contre ${Math.round(naP * 100)} %`, `Le sans alcool gagne du terrain : ${Math.round(naN * 100)} % des cocktails, ${Math.round(naP * 100)} % en ${y - 1}`]));
  }

  // Rotation : un fait déjà sur la fiche de l'année d'avant passe derrière.
  if (prev) { const f0 = yearCompute(y - 1, d, false); if (f0) { const seen = new Set(f0.named.map(x => x.k)); facts.forEach(f => { if (seen.has(f.k)) f.score -= .3; }); } }

  // Parties organisées dans l'année : bilans gardés (glace.js) et fiches des soirées gardées avec les listes.
  const parties = new Set();
  Object.entries(pObj(d.shop && d.shop.party)).forEach(([id, x]) => { if (x && new Date(+x.at * 1000).getFullYear() === y) parties.add(String(id)); });
  (d.lists || []).forEach(l => { const f = l.fiche; if (f && f.id != null && new Date((+f.day || +f.start) * 1000).getFullYear() === y) parties.add(String(f.id)); });

  // Bandeau : recettes différentes, puis premières fois (ou mois le plus animé), puis parties organisées (ou mois, ou jour préféré).
  const wd = Array(7).fill(0); E.forEach(e => { wd[new Date(e.t).getDay()] += e.n; }); const dj = wd.indexOf(Math.max(...wd));
  const cells = [[String(byR.size), byR.size > 1 ? 'recettes différentes' : 'recette']], inBand = new Set();
  const monthCell = () => { inBand.add('month'); return [MOIS_C[pk], 'mois phare']; };
  cells.push(firsts.length && firsts.length < byR.size ? [String(firsts.length), firsts.length > 1 ? 'premières fois' : 'première fois'] : monthCell());
  if (parties.size) cells.push([String(parties.size), parties.size > 1 ? 'parties organisées' : 'party organisée']);
  else if (!inBand.has('month')) cells.push(monthCell());
  else { inBand.add('weekday'); cells.push([cap1(JOURS[dj]), 'jour préféré']); }
  // Choix : au plus 2 par thème, 5 faits (la courbe des mois prend une place), une recette sur un seul fait, rien de ce que montre déjà le bandeau.
  const out = [], th = {}, rs = new Set();
  facts.filter(f => !inBand.has(f.k)).sort((a, b) => b.score - a.score).forEach(f => {
    if (out.length >= 5 || (th[f.theme] || 0) >= 2 || (f.rid && rs.has(f.rid))) return;
    out.push({ k: f.k, big: f.big, t: f.named }); th[f.theme] = (th[f.theme] || 0) + 1; if (f.rid) rs.add(f.rid);
  });
  const c1 = top[0].rcp ? okColor(top[0].rcp.color) : '#8A2F6E';
  return {
    kind: 'year', v: FICHE_V, id: seed, year: y, at: Date.now(), host: '', title: '', sub: 'De janvier à décembre', glasses: G, kinds: byR.size, cells,
    start: Math.floor(new Date(y, 0, 1).getTime() / 1000), end: Math.floor(new Date(y, 11, 31, 23, 59).getTime() / 1000), day: Math.floor(new Date(y, 0, 1).getTime() / 1000),
    accent: fAccent(c1), ribbon: fRibbon(E.flatMap(e => { const r = rec.get(e.r); return Array(Math.min(e.n, 4)).fill(r ? okColor(r.color) : '#C9C2C6'); })),
    curve, named: out, anon: out, est: out.some(f => f.k === 'citrus'), cand: facts.map(f => f.k) // cand : faits possibles cette année (pour les tests)
  };
}

/* ---------- actions ---------- */
function carnetAct(a, b) {
  switch (a) {
    case 'carnet-add': carnetAdd(S.recipes.find(r => r.id === b.dataset.id)); return true;
    case 'carnet-del': carnetDel(b.dataset.id); return true;
    case 'carnet-more': UI.carnetN = (UI.carnetN || 150) + 300; renderLists($('#view')); return true;
    case 'year-open': yearOpen(); return true;
    case 'year-later': { const yr = yearState(); S.yearSeen = yr.y; save(); render(); return true; }
  }
  return false;
}
