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

/* Faits de l'année y d'après le carnet de d. Même forme que ficheCompute (fiche.js), avec kind 'year'. */
function yearCompute(y, d) {
  const all = carnetAll(d), E = all.filter(e => new Date(e.t).getFullYear() === y).reverse(); // dans l'ordre de l'année
  if (E.length < YEAR_MIN) return null;
  const rec = new Map(d.recipes.map(r => [r.id, r])), seed = 'y' + y, pick = (k, arr) => arr[fHash(seed + k) % arr.length];
  const nameOf = e => (rec.get(e.r) || {}).name || e.nm || 'Recette supprimée';
  const facts = [], add = (k, theme, score, big, t, rid) => { if (score > 0) facts.push({ k, theme, score, big: big == null ? '' : String(big), named: t, anon: t, rid }); };
  const G = E.reduce((a, e) => a + e.n, 0), known = E.filter(e => rec.get(e.r));
  const na = r => r.ings.every(i => !(d.ings[i.id] && +d.ings[i.id].abv));
  const month = e => new Date(e.t).getMonth();

  // Par recette : nombre de fois (entrées), verres, mois.
  const byR = new Map();
  E.forEach(e => { const x = byR.get(e.r) || { r: e.r, n: nameOf(e), k: 0, g: 0, months: new Set(), rcp: rec.get(e.r) }; x.k++; x.g += e.n; x.months.add(month(e)); byR.set(e.r, x); });
  const top = [...byR.values()].sort((a, b) => b.k - a.k || b.g - a.g);
  const firstEver = new Map(); all.forEach(e => firstEver.set(e.r, e.t)); // all : du plus récent au plus ancien, la dernière écriture est la plus ancienne
  const firsts = top.filter(x => new Date(firstEver.get(x.r)).getFullYear() === y);

  // ----- Cocktails -----
  if (top[0].k >= 3 && (!top[1] || top[0].k > top[1].k)) {
    const t = pick('star', [`Cocktail de l'année : ${top[0].n}, préparé ${top[0].k} fois`, `${top[0].n}, le plus préparé de l'année : ${top[0].k} fois`]);
    add('star', 'cocktails', .6 + Math.min(.3, (top[0].k - (top[1] ? top[1].k : 0)) / top[0].k), `${top[0].k}×`, t, top[0].r);
  }
  { const l = top.filter(x => x.months.size >= 6).sort((a, b) => b.months.size - a.months.size)[0];
    if (l) { const t = l.months.size === 12 ? `${l.n}, préparé chaque mois de l'année` : `${l.n}, fidèle au poste : préparé ${l.months.size} mois sur 12`; add('loyal', 'cocktails', .45 + .03 * l.months.size, `${l.months.size}/12`, t, l.r); } }
  /* Découverte : première fois cette année, notée 4,5 ★ ou plus. Deux candidates, pour le cas où la première est déjà le cocktail de l'année. */
  firsts.filter(x => x.rcp && (d.ratings || {})[x.r] >= 4.5).sort((a, b) => (d.ratings[b.r] - d.ratings[a.r]) || b.k - a.k).slice(0, 2).forEach((r5, i) => {
    const m = MOIS[new Date(firstEver.get(r5.r)).getMonth()], t = pick('disc', [`Coup de cœur de l'année : ${r5.n}, découvert en ${m}`, `Découverte de l'année : ${r5.n}, noté ${fmtRating(d.ratings[r5.r])} ★`]);
    add('disc', 'cocktails', .65 - i * .01, '★', t, r5.r);
  });
  { const mine = top.filter(x => x.rcp && x.rcp.src !== 'builtin' && !x.rcp.ver && x.rcp.origin === 'Original'), k = mine.reduce((a, x) => a + x.k, 0);
    if (k >= 3) { const t = mine.length > 1 ? `${mine.length} créations maison préparées, ${mine[0].n} en tête` : `Création maison : ${mine[0].n}, préparée ${k} fois`; add('house', 'cocktails', .5 + .02 * Math.min(10, k), mine.length > 1 ? mine.length : `${k}×`, t); } }
  { const k = top.filter(x => x.rcp && x.rcp.ver).reduce((a, x) => a + x.k, 0);
    if (k >= 3) add('version', 'cocktails', .4 + .02 * Math.min(10, k), `${k}×`, `${k} cocktails préparés en version personnelle`); }

  // ----- Goûts -----
  const spirits = new Map();
  known.forEach(e => { const r = rec.get(e.r), subs = new Set(); r.ings.forEach(row => { const i = d.ings[row.id]; if (i && i.fam === 'Spiritueux' && SPIRIT_ART[i.sub] && (row.unit === 'ml' || row.unit === 'cl')) subs.add(i.sub); }); subs.forEach(s => spirits.set(s, (spirits.get(s) || 0) + e.n)); });
  const sp = [...spirits].sort((a, b) => b[1] - a[1]);
  if (sp[0] && sp[0][1] >= 5 && (!sp[1] || sp[0][1] >= sp[1][1] * 1.3)) {
    const t = pick('spirit', [`${cap1(SPIRIT_ART[sp[0][0]])}, alcool de l'année : dans ${sp[0][1]} cocktails`, `Alcool de l'année : ${SPIRIT_ART[sp[0][0]]}, dans ${sp[0][1]} cocktails`]);
    add('spirit', 'gouts', .5 + Math.min(.3, sp[1] ? sp[0][1] / sp[1][1] - 1.3 : .3), sp[0][1], t);
  }
  if (sp[1] && sp[1][1] >= 5 && sp[0][1] <= sp[1][1] * 1.1) {
    const a = SPIRIT_ART[sp[0][0]].replace(/^l[ea] /, ''), b = SPIRIT_ART[sp[1][0]].replace(/^l[ea] /, '');
    add('duel', 'gouts', .55 + (1.1 - sp[0][1] / sp[1][1]), '', `Duel ${a} contre ${b} : ${sp[0][1]} cocktails à ${sp[1][1]}`);
  }
  { const nNA = known.filter(e => na(rec.get(e.r))).reduce((a, e) => a + e.n, 0), p = Math.round(nNA / G * 100);
    if (nNA === G && known.length === E.length) add('allna', 'gouts', .9, '0 %', 'Année 100 % sans alcool');
    else if (p >= 25) add('na', 'gouts', .4 + p / 200, `${p} %`, pick('na', [`${p} % de cocktails sans alcool`, `Sans alcool : ${p} % des cocktails de l'année`])); }
  { const avg = (list, k, wt) => { let s = 0, n = 0; list.forEach(x => { const v = x.r.flavor && x.r.flavor[k]; if (v != null) { s += v * (wt ? x.k : 1); n += wt ? x.k : 1; } }); return n ? s / n : null; };
    const gl = known.map(e => ({ r: rec.get(e.r), k: e.n })), cat = RECIPES.map(r => ({ r }));
    const best = [['am', 'amère'], ['su', 'sucrée'], ['ac', 'acidulée']].map(([k, l]) => { const a = avg(gl, k, true), c = avg(cat, k); return { l, d: a != null && c != null ? a - c : 0 }; }).sort((a, b) => b.d - a.d)[0];
    if (best.d >= .7) add('profile', 'gouts', .3 + best.d / 5, '', pick('profile', [`Année plutôt ${best.l}`, `Le goût de l'année : plutôt ${best.l}`])); }
  { const tags = new Map(); known.forEach(e => rec.get(e.r).tags.forEach(t => tags.set(t, (tags.get(t) || 0) + e.n)));
    const t = [...tags].filter(([x]) => !/^Univers/.test(x)).sort((a, b) => b[1] - a[1])[0];
    if (t && t[1] / G > .4) { const p = Math.round(t[1] / G * 100); add('mood', 'gouts', .3 + (t[1] / G - .4), '', `Tendance de l'année : ${t[0].toLowerCase()}, ${p} % des cocktails`); } }

  // ----- Moments -----
  const curve = Array(12).fill(0); E.forEach(e => { curve[month(e)] += e.n; });
  const active = curve.filter(Boolean), mean = G / active.length, pk = curve.indexOf(Math.max(...curve));
  const peakOk = active.length >= 3 && curve[pk] >= 5 && curve[pk] >= mean * 1.5;
  if (peakOk) add('month', 'moments', .4 + Math.min(.3, curve[pk] / mean / 10), '', `${cap1(MOIS[pk])}, le mois le plus animé : ${curve[pk]} cocktails`);
  { const wd = Array(7).fill(0); E.forEach(e => { wd[new Date(e.t).getDay()] += e.n; }); const j = wd.indexOf(Math.max(...wd)), p = Math.round(wd[j] / G * 100);
    if (p >= 35) add('weekday', 'moments', .35 + (p - 35) / 100, `${p} %`, `Le ${JOURS[j]}, jour préféré : ${p} % des cocktails`); }
  { const sea = ms => { const m = new Map(); E.filter(e => ms.includes(month(e))).forEach(e => m.set(e.r, (m.get(e.r) || 0) + 1)); const s = [...m].sort((a, b) => b[1] - a[1]); return s[0] && s[0][1] >= 3 && (!s[1] || s[0][1] > s[1][1]) ? s[0][0] : null; };
    const su = sea([5, 6, 7]), wi = sea([0, 1, 11]);
    if (su && wi && su !== wi) add('season', 'moments', .55, '', `${byR.get(su).n} l'été, ${byR.get(wi).n} l'hiver`); }
  { const e = E[0], dt = new Date(e.t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }).replace(/^1 /, '1er ');
    add('first', 'moments', .22, '', `Premier cocktail de l'année : ${nameOf(e)}, le ${dt}`); }

  // ----- Coulisses -----
  { const ml = {}; known.forEach(e => { const r = rec.get(e.r), f = batchBase(r) ? BATCH_GLASS / batchBase(r) : 1; r.ings.forEach(row => { if (CITRUS[row.id] && (row.unit === 'ml' || row.unit === 'cl')) ml[row.id] = (ml[row.id] || 0) + qMid(row) * (row.unit === 'cl' ? 10 : 1) * e.n * f; }); });
    const tot = Object.values(ml).reduce((a, x) => a + x, 0), c = Object.entries(ml).sort((a, b) => b[1] - a[1])[0];
    if (tot >= 500 && c) { const n = Math.round(c[1] / CITRUS[c[0]][0]); add('citrus', 'coulisses', .35 + Math.min(.3, tot / 5000), n, `Environ ${n} ${CITRUS[c[0]][2]} pressés`); } }
  { const cnt = m => known.filter(e => rec.get(e.r).method === m).reduce((a, e) => a + e.n, 0), sh = cnt('Shaker'), bl = cnt('Blender');
    const egg = known.filter(e => rec.get(e.r).ings.some(i => i.id === 'blanc-oeuf')).reduce((a, e) => a + e.n, 0);
    const c = [[sh >= 20, sh / 20, sh, `Le shaker a servi pour ${sh} cocktails`], [bl >= 6, bl / 6, bl, `Le blender a rugi ${bl} fois`], [egg >= 4, egg / 4, egg, `${egg} blancs d'œufs montés en mousse`]].filter(x => x[0]).sort((a, b) => b[1] - a[1])[0];
    if (c) add('tech', 'coulisses', .35 + Math.min(.3, (c[1] - 1) / 5), c[2], c[3]); }
  { const g = new Map(); known.forEach(e => { const r = rec.get(e.r); if (!r.garn) return; const k = r.garn.split('-')[0]; if (GARN_WORD[k]) g.set(k, (g.get(k) || 0) + e.n); });
    const tot = [...g.values()].reduce((a, x) => a + x, 0), s = [...g].sort((a, b) => b[1] - a[1]).slice(0, 2);
    if (tot >= 20) add('garnish', 'coulisses', .35 + Math.min(.25, tot / 150), '', 'Côté décor : ' + fJoin(s.map(([k, n]) => `${n} ${GARN_WORD[k][n > 1 ? 1 : 0]}`))); }

  // ----- Culture -----
  { const ys = top.map(x => x.rcp && fYear(x.rcp.source) ? { n: x.n, y: fYear(x.rcp.source), k: x.k } : null).filter(Boolean);
    if (ys.length >= 4) { const old = ys.slice().sort((a, b) => a.y - b.y)[0]; add('time', 'culture', .4 + Math.min(.3, (2000 - old.y) / 300), old.y, `Le plus ancien de l'année : ${old.n}, né en ${old.y}`); } }
  { const pl = []; top.forEach(x => { const p = x.rcp && fPlace(x.rcp.source); if (p && !pl.includes(p)) pl.push(p); });
    if (pl.length >= 4) add('world', 'culture', .4 + .02 * pl.length, pl.length, `De ${pl[0]} à ${pl[1]} : ${pl.length} lieux d'origine`); }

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
    curve, named: out, anon: out, est: out.some(f => f.k === 'citrus')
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
