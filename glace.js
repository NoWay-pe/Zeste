/* Zeste : glace et agrumes. Combien de glace et d'agrumes demandent des verres, pour la liste de courses et pour le repère de la Zeste party.
   Chargé avant app.js : ce fichier ne définit que des fonctions (fitOf, iceFor, ML, qMid, batchBase… viennent d'app.js).

   Glace d'un verre = glace de travail (shaker, verre à mélange, blender) + glace de service (dans le verre, selon sa contenance et r.ice).
   Agrumes d'un verre = jus (rendement moyen : citron vert 25 mL, citron jaune 40 mL, orange 80 mL) + fruits coupés + garniture.
   Une recette au volume (r.batch) compte par verre de 150 mL servi.
   Repère de la party : à la fin de chaque party, l'hôte garde un petit bilan (S.shop.party, synchronisé avec la liste de courses,
   jamais partagé) : personnes (hôte compris), durée réelle du service, glace et agrumes des verres « Servi ». Dès deux parties,
   l'écran de lancement et la pré-soirée en tirent une moyenne par personne sur les 5 dernières : une estimation, que l'hôte ajuste. */
'use strict';

const ICE_WORK = { 'Shaker': 200, 'Verre à mélange': 150 };
const BATCH_GLASS = 150;
const CITRUS_KEYS = ['lime', 'lemon', 'orange'];
const CITRUS_JUICE = { 'citron-vert': ['lime', 25], 'citron': ['lemon', 40], 'orange': ['orange', 80] };
const CITRUS_FRUIT = { 'lime-quartiers': 'lime', 'citron-entier': 'lemon', 'orange-entiere': 'orange' };
const CITRUS_WORD = { lime: ['citron vert', 'citrons verts'], lemon: ['citron jaune', 'citrons jaunes'], orange: ['orange', 'oranges'] };
/* Contenance moyenne d'un type de verre (milieu de la fourchette courante), quand Ma verrerie n'en a pas. */
const glassMlOf = type => { const m = /(\d+) à (\d+)/.exec(GLASS_HINT[type] || ''); return m ? (+m[1] + +m[2]) / 2 : 250; };

/* Glace pour un verre (ou 150 mL d'une recette au volume), en grammes. */
function iceGrams(r, fit) {
  const f = fit || fitOf(r), batch = batchBase(r);
  const type = !batch && f.g ? f.g.type : r.glass, ml = !batch && f.g ? f.g.ml : glassMlOf(type);
  const ice = f.ice || iceFor(r, type);
  let g = 0;
  if (!batch) {
    if (ICE_WORK[r.method]) g += ICE_WORK[r.method];
    else if (r.method === 'Blender') { const bl = (r.steps || []).map(norm).filter(t => /mixer|blender/.test(t) && /\bglaces?\b|\bglacons?\b/.test(t)); if (bl.length) g += bl.every(t => /quelques glacons/.test(t)) ? 60 : 150; }
  }
  // Part de la contenance prise par la glace (0,92 g/mL, glaçons ou glace pilée tassée) : un verre bas ou un verre à vin ne se remplit pas de glace.
  const wine = type === 'Verre à vin', short = SHORT_TYPES.includes(type);
  g += ice === 'peu' ? 60 : ice === 'glacons' ? ml * (wine ? .25 : short ? .35 : .45) : ice === 'pilee' ? ml * (wine ? .3 : .55) : 0;
  return g;
}
/* Agrumes pour un verre (ou 150 mL d'une recette au volume), en fruits : { lime, lemon, orange }. Un quartier, une tranche ou un Zeste = 1/8 de fruit. */
function citrusOf(r, rows) {
  const o = { lime: 0, lemon: 0, orange: 0 }, b = batchBase(r), k = b ? BATCH_GLASS / b : 1;
  (rows || r.ings).forEach(row => {
    if (row.opt) return;
    const j = CITRUS_JUICE[row.id], f = CITRUS_FRUIT[row.id];
    if (j && ML[row.unit] != null && row.unit !== 'à compléter') o[j[0]] += qMid(row) * ML[row.unit] / j[1] * k;
    else if (f) o[f] += qMid(row) * (['quartier', 'tranche', 'zeste'].includes(row.unit) ? 1 / 8 : 1) * k;
  });
  const [cut, fruit, dry] = String(r.garn || '').split('-'), gf = { lime: 'lime', lemon: 'lemon', orange: 'orange' }[fruit];
  if (gf && !dry && ['wheel', 'wedge', 'zest'].includes(cut)) o[gf] += 1 / 8;
  return o;
}
/* Total pour des recettes : [{ r, n }] avec n verres (ou n mL pour une recette au volume). */
function iceCitrus(list) {
  const t = { ice: 0, lime: 0, lemon: 0, orange: 0 };
  list.forEach(({ r, n }) => {
    const f = fitOf(r), g = batchBase(r) ? n / BATCH_GLASS : n, c = citrusOf(r, batchBase(r) ? null : f.rows);
    t.ice += iceGrams(r, f) * g; CITRUS_KEYS.forEach(k => { t[k] += c[k] * g; });
  });
  return t;
}
const kgTxt = g => { const kg = g / 1000; return (kg < 10 ? fr(Math.max(.1, Math.round(kg * 10) / 10)) : String(Math.round(kg))) + ' kg'; };
const citrusTxt = (k, n) => `${fr(n)} ${CITRUS_WORD[k][n >= 2 ? 1 : 0]}`;

/* ---------- liste de courses ---------- */
/* Équivalent en bouteilles d'un total en mL, toujours arrondi au-dessus ; les jus d'agrumes en fruits. */
function bottleTxt(id, ml) {
  if (!(ml > 0)) return '';
  const j = CITRUS_JUICE[id]; if (j) { const n = Math.ceil(ml / j[1]); return `≈ ${n} ${CITRUS_WORD[j[0]][n > 1 ? 1 : 0]}`; }
  const i = S.ings[id]; if (!i) return '';
  const beer = /biere|stout/.test(norm(i.name + ' ' + i.cat));
  const size = ['Spiritueux', 'Liqueurs'].includes(i.fam) ? 700 : i.fam === 'Vins & vermouths' ? (beer ? 330 : 750) : ['Softs & eaux', 'Jus & purées'].includes(i.fam) ? 1000 : 0;
  if (!size) return '';
  const n = Math.ceil(ml / size - 1e-9), what = beer ? plural(n, 'bouteille') + ' de 33 cL' : size === 1000 ? plural(n, 'bouteille') + ' ou ' + plural(n, 'brique') + ' de 1 L' : plural(n, 'bouteille') + ` de ${size / 10} cL`;
  return `${n} ${what}`;
}
function shopIceHTML(items) {
  const t = iceCitrus(items.map(({ x, r }) => ({ r, n: batchBase(r) ? x.amt : x.amt / servCfg(r).base })));
  const rows = [t.ice >= 50 ? `<li><i class="dot ice"></i><span>Glace <b class="qty">≈ ${esc(kgTxt(t.ice))}</b><small>Shaker, verre à mélange et glace dans les verres</small></span></li>` : '',
    ...CITRUS_KEYS.filter(k => t[k] >= .05).map(k => { const n = Math.ceil(t[k] - 1e-9); return `<li><i class="dot ice"></i><span>${esc(cap1(CITRUS_WORD[k][n > 1 ? 1 : 0]))} <b class="qty">≈ ${n}</b><small>Jus et garnitures</small></span></li>`; })].filter(Boolean);
  return rows.length ? `<h3 class="lbl">Glace et agrumes</h3><ul class="shop-ice">${rows.join('')}</ul><p class="hint">Estimation : selon les verres, la glace varie, et certains agrumes donnent bien plus de jus que d'autres.</p>` : '';
}

/* ---------- repère de la Zeste party ---------- */
/* Bilan d'une party terminée (journal party_recap, données de l'hôte). null si trop peu de verres pour en tirer quelque chose. */
function partyStats(R, d) {
  const served = pArr(R.list).filter(w => w.s && +w.k > 0).sort((a, b) => a.s - b.s);
  const N = served.reduce((a, w) => a + +w.k, 0), g = pArr(R.guests).filter(x => x.gone !== 'removed').length + 1; // l'hôte boit aussi
  if (N < 4 || g < 2) return null;
  // Durée réelle du service : du premier verre jusqu'à 90 % des verres servis (la fin tranquille ne compte pas).
  let c = 0, t90 = served[0].s;
  for (const w of served) { c += +w.k; t90 = w.s; if (c >= .9 * N) break; }
  const rec = new Map(d.recipes.map(r => [r.id, r])), list = served.filter(w => rec.has(w.r)).map(w => ({ r: rec.get(w.r), n: +w.k }));
  const known = list.reduce((a, x) => a + x.n, 0); if (!known) return null;
  const t = iceCitrus(list), k = N / known; // verres de recettes supprimées depuis : comptés comme la moyenne des autres
  return { at: served[0].s, g, min: Math.max(15, Math.round((t90 - served[0].s) / 60)), n: N, ice: Math.round(t.ice * k), ...Object.fromEntries(CITRUS_KEYS.map(x => [x, Math.round(t[x] * k * 100) / 100])) };
}
/* Fin de party chez l'hôte : bilan gardé une fois (par id), 10 au plus. */
function partyStatsKeep(R) {
  if (!R || R.st !== 'ok' || R.live || !R.id) return;
  const d = realS(); if (!isPlainObj(d.shop.party)) d.shop.party = {};
  if (d.shop.party[R.id]) return;
  const o = partyStats(R, d); if (!o) return;
  d.shop.party[R.id] = o;
  Object.entries(d.shop.party).sort((a, b) => b[1].at - a[1].at).slice(10).forEach(([id]) => delete d.shop.party[id]);
  save();
}
/* Moyenne par personne sur les 5 dernières parties : { n (parties), g (personnes en moyenne), min, ice, lime, lemon, orange }. */
function partyEstimate() {
  const L = Object.values(pObj(realS().shop && realS().shop.party)).filter(x => x && +x.g > 0 && +x.at > 0).sort((a, b) => b.at - a.at).slice(0, 5);
  if (L.length < 2) return { n: L.length };
  const G = L.reduce((a, x) => a + +x.g, 0), per = k => L.reduce((a, x) => a + (+x[k] || 0), 0) / G;
  return { n: L.length, g: G / L.length, min: L.reduce((a, x) => a + +x.min, 0) / L.length, ice: per('ice'), lime: per('lime'), lemon: per('lemon'), orange: per('orange') };
}
const durTxt = min => { const q = Math.round(min / 30) * 30; return q < 60 ? `${Math.max(15, Math.round(min / 15) * 15)} min` : `${Math.floor(q / 60)} h${q % 60 ? ' 30' : ''}`; };
/* Bloc « Glace et agrumes » chez l'hôte (lancement et pré-soirée). def : nombre de personnes proposé (hôte compris). */
function partyIceHTML(def) {
  const E = partyEstimate();
  if (E.n < 2) return `<section class="panel p-ice"><h2>Glace et agrumes</h2><p class="hint">Après deux parties, Zeste pourra estimer la glace et les agrumes à prévoir, d'après ce qui a été servi.${E.n ? ' Une partie terminée pour l\'instant.' : ''}</p></section>`;
  const n = Math.max(1, Math.min(99, UI.iceN || def || Math.round(E.g) || 6)), per = CITRUS_KEYS.filter(k => E[k] >= .05);
  const one = v => fr(Math.round(v * 10) / 10);
  const perTxt = [`${one(E.ice / 1000)} kg de glace`, ...per.map(k => `${one(E[k])} ${CITRUS_WORD[k][E[k] >= 2 ? 1 : 0]}`)];
  const tot = [`environ ${kgTxt(E.ice * n)} de glace`, ...per.map(k => citrusTxt(k, Math.ceil(E[k] * n - 1e-9)))];
  return `<section class="panel p-ice"><h2>Glace et agrumes</h2>
    <p class="hint">Estimation d'après les ${E.n} dernières parties : ${esc(fJoin(perTxt))} par personne, hôte compris, pour des soirées d'environ ${esc(durTxt(E.min))} de service.</p>
    <div class="pset"><span>Personnes, hôte compris</span><span class="stepper" role="group" aria-label="Nombre de personnes"><button data-act="party-ice-n" data-v="-1" aria-label="Une personne de moins"${n <= 1 ? ' disabled' : ''}>−</button><span class="stepper-v"><b>${n}</b></span><button data-act="party-ice-n" data-v="1" aria-label="Une personne de plus"${n >= 99 ? ' disabled' : ''}>+</button></span></div>
    <p class="p-ice-t">Pour ${n} ${plural(n, 'personne')} : ${esc(fJoin(tot))}.</p>
    <p class="hint">Selon la soirée, les invités boiront peut-être plus ou moins : à ajuster. Le jus varie aussi d'un agrume à l'autre.</p></section>`;
}
