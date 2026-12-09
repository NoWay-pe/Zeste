/* Zeste : fiche de la soirée (« La soirée en chiffres »), à la fin d'une Zeste party, chez l'hôte seulement.
   Chargé après party.js, avant app.js : ce fichier ne définit que des fonctions.

   Des faits choisis, pas un tableau de chiffres : chaque fait possible (38 au plan, ruban, courbe et bornes compris) est calculé
   d'après les verres « Servi » du journal de la party (party_recap) et les données de l'hôte, reçoit une note selon l'écart à son seuil,
   et la fiche garde les 4 à 6 meilleurs : au plus 2 par thème, un même invité sur 2 faits au plus. Les faits des 5 dernières fiches
   de l'hôte sont moins bien notés, pour que deux fiches ne se ressemblent pas.
   Jamais de score d'alcool : aucun volume par personne, aucun mot de record ; les faits par personne parlent de curiosité ou de sans alcool.
   Deux versions : avec les prénoms (pour le groupe) ou sans (story publique, par défaut). Les faits qui ne vont qu'avec des prénoms disparaissent
   de la seconde. Image 1080 × 1920 en thème clair, comme les fiches recettes. Données de la fiche gardées avec la liste de la soirée. */
'use strict';

const FICHE_V = 1;
const SPIRIT_ART = { 'Gin': 'le gin', 'Rhum & cachaça': 'le rhum', 'Whisky': 'le whisky', 'Tequila & mezcal': 'la tequila', 'Vodka': 'la vodka', 'Brandy & cognac': 'le cognac' };
const GLASS_PL = { 'Coupe': 'coupes', 'Martini': 'verres à martini', 'Old fashioned': 'old fashioned', 'Highball': 'highballs', 'Verre à vin': 'verres à vin', 'Flûte': 'flûtes', 'Hurricane': 'hurricanes', 'Mug cuivre': 'mugs en cuivre', 'Timbale': 'timbales', 'Irish coffee': 'verres à irish coffee', 'Tasse': 'tasses', 'Shooter': 'shooters' };
const CITRUS = { 'citron-vert': [25, 'citron vert', 'citrons verts'], 'citron': [40, 'citron', 'citrons'], 'orange': [80, 'orange', 'oranges'], 'pamplemousse': [150, 'pamplemousse', 'pamplemousses'] };
const GARN_WORD = { zest: ['zeste exprimé', 'zestes exprimés'], wheel: ['rondelle', 'rondelles'], wedge: ['quartier', 'quartiers'], mint: ['brin de menthe', 'brins de menthe'], cherry: ['cerise', 'cerises'], olive: ['olive', 'olives'], berry: ['mûre', 'mûres'], pineapple: ["quartier d'ananas", "quartiers d'ananas"], coffee: ['grains de café', 'grains de café'], celery: ['branche de céleri', 'branches de céleri'] };
const cap1 = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const fJoin = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' et ' + a[a.length - 1];
const fCl = ml => ml >= 1000 ? fr(Math.round(ml / 100) / 10) + ' L' : Math.round(ml / 10) + ' cL';
const fHash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const fYear = src => { const m = /\b(1[6-9]\d\d|20[0-2]\d)\b/.exec(src || ''); return m ? +m[1] : null; };
function fPlace(src) {
  src = String(src || '');
  const par = [...src.matchAll(/\(([^()]+)\)/g)].map(m => m[1].trim()).find(x => !/\d/.test(x));
  if (par) return par;
  const m = /\b(?:in|à|de|aux?)\s+([A-ZÀ-Ý][\wÀ-ÿ' -]+?)(?:,|$|\s+(?:après|dans|en|vers|fin|années))/.exec(src);
  return m && !/\d/.test(m[1]) ? m[1].trim() : null;
}

/* Jour de la soirée : la date prévue, sinon celle du premier verre (un verre servi avant 6 h compte pour la veille). */
const ficheDay = (R, t0) => +R.event || t0 - 6 * 3600;

/* ---------- calcul ---------- */
/* R : journal de la party (party_recap) ; d : données de l'hôte ; hist : clés des faits des dernières fiches (5 au plus). */
function ficheCompute(R, d, hist) {
  const host = R.name || '', seed = R.id || String(R.start), pick = (k, arr) => arr[fHash(seed + k) % arr.length];
  const rec = new Map(d.recipes.map(r => [r.id, r])), names = new Map(pArr(R.guests).map(g => [g.id, g.n]));
  const served = pArr(R.list).filter(w => w.s).sort((a, b) => a.s - b.s || a.id - b.id);
  const N = served.reduce((a, w) => a + w.k, 0);
  if (!N) return null;
  const own = new Set([...(pArr(pObj(R.snap).owned).length ? pObj(R.snap).owned : d.owned || []), ...STAPLES]);
  const na = r => !!r && r.ings.every(i => !(d.ings[i.id] && +d.ings[i.id].abv)), hm = t => pHM(new Date(t * 1000));
  const facts = [], add = (k, theme, score, big, named, anon, who) => { if (score > 0) facts.push({ k, theme, score, big: big == null ? '' : String(big), named, anon, who: who || [] }); };
  const t0 = served[0].s, t1 = served[served.length - 1].s;

  // Par recette.
  const byR = new Map();
  served.forEach(w => { const x = byR.get(w.r) || { r: w.r, n: w.n, k: 0, rcp: rec.get(w.r) }; x.k += w.k; byR.set(w.r, x); });
  const top = [...byR.values()].sort((a, b) => b.k - a.k);
  // Par invité (verres pour lesquels l'hôte a indiqué l'invité).
  const byG = new Map();
  served.filter(w => w.g && names.has(w.g)).forEach(w => { const x = byG.get(w.g) || []; x.push(w); byG.set(w.g, x); });
  const gName = id => names.get(id);

  // ----- Cocktails -----
  if (top[0].k >= 3 && (!top[1] || top[0].k > top[1].k)) {
    const s = .5 + Math.min(.4, (top[0].k - (top[1] ? top[1].k : 0)) / top[0].k);
    const t = pick('star', [`${top[0].n}, servi ${top[0].k} fois`, `${top[0].n} en tête : ${top[0].k} verres`, `Cocktail star : ${top[0].n}, ${top[0].k} verres`]);
    add('star', 'cocktails', s, `${top[0].k}×`, t, t);
  }
  { // Boule de neige : 3 invités ou plus demandent la même recette dans le quart d'heure qui suit la première envie.
    const wishes = pArr(R.list).filter(w => w.w && w.g).sort((a, b) => a.w - b.w), best = { n: 0 };
    new Set(wishes.map(w => w.r)).forEach(r => {
      const l = wishes.filter(w => w.r === r), first = l[0].w, inq = l.filter(w => w.w - first <= 900), who = [...new Set(inq.map(w => w.g))];
      if (who.length > best.n) Object.assign(best, { n: who.length, name: l[0].n, mins: Math.max(1, Math.round((inq[inq.length - 1].w - first) / 60)) });
    });
    if (best.n >= 3) { const t = pick('snow', [`${best.name} a fait des émules : ${best.n} envies en ${best.mins} minutes`, `Effet boule de neige : ${best.n} envies de ${best.name} en ${best.mins} minutes`]); add('snow', 'cocktails', .6 + .05 * (best.n - 3), best.n, t, t); }
  }
  { // Tournée : au moins 3 verres d'une recette cochés « Servi » ensemble.
    const g = new Map(); served.forEach(w => { const k = w.r + '@' + w.s, x = g.get(k) || { n: w.n, s: w.s, k: 0 }; x.k += w.k; g.set(k, x); });
    const t = [...g.values()].sort((a, b) => b.k - a.k)[0];
    if (t && t.k >= 3 && !(t.n === top[0].n && t.k === top[0].k)) { const x = `Tournée de ${t.k} ${t.n} à ${hm(t.s)}`; add('round', 'cocktails', .45 + .04 * t.k, t.k, x, x); }
  }
  const mine = top.filter(x => x.rcp && x.rcp.src !== 'builtin' && !x.rcp.ver && x.rcp.origin === 'Original' && x.rcp.by !== 'other');
  if (mine[0] && mine[0].k >= 2) { const t = pick('house', [`${mine[0].n}, la création de ${host}, servi ${mine[0].k} fois`, `Création maison : ${mine[0].n}, ${mine[0].k} verres`]); add('house', 'cocktails', .5 + .04 * mine[0].k, `${mine[0].k}×`, t, t); }
  const nVer = top.filter(x => x.rcp && x.rcp.ver).reduce((a, x) => a + x.k, 0);
  if (nVer >= 3) { const t = `${nVer} cocktails servis dans la version de ${host}`; add('version', 'cocktails', .45 + .02 * nVer, nVer, t, t); }
  { // Enfin goûté : une recette de la liste « À essayer ».
    const tryL = new Set([...pArr(pObj(R.snap).try), ...((d.lists.find(l => l.id === 'try') || {}).items || [])]);
    const x = top.find(y => tryL.has(y.r));
    if (x) {
      const w = served.find(y => y.r === x.r && y.g && names.has(y.g)), base = `${x.n} sort enfin de la liste À essayer de ${host}`;
      add('tried', 'cocktails', .6, '', w ? `Grâce à ${gName(w.g)}, ${base}` : base, base, w ? [w.g] : []);
    }
  }
  { // Coup de cœur : recette notée 4,5 ★ ou plus pendant la soirée.
    const before = pObj(pObj(R.snap).ratings);
    if (R.snap && R.snap.ratings) { const id = Object.keys(d.ratings || {}).find(id => d.ratings[id] >= 4.5 && !(before[id] >= 4.5) && rec.has(id)); if (id) { const t = `Nouveau coup de cœur de ${host} : ${rec.get(id).name}`; add('heart', 'cocktails', .6, '★', t, t); } }
  }
  { const left = [...new Map(pArr(R.list).filter(w => !w.s).map(w => [w.r, w.n])).values()];
    if (left.length) { const t = `${left.length} ${plural(left.length, 'envie')} ${left.length > 1 ? 'attendent' : 'attend'} la prochaine soirée : ${fJoin(left.slice(0, 3))}${left.length > 3 ? '…' : ''}`; add('later', 'cocktails', .35 + .05 * Math.min(4, left.length), left.length, t, t); } }
  { const orig = top.filter(x => x.rcp && x.rcp.origin === 'Original').reduce((a, x) => a + x.k, 0), p = Math.round(orig / N * 100);
    if (N >= 5 && p >= 40) { const t = pick('creative', [`Soirée créative : ${p} % de créations`, `${p} % de recettes originales, loin des classiques`]); add('creative', 'cocktails', .35 + (p - 40) / 100, `${p} %`, t, t); } }

  // ----- Goûts -----
  const spirits = new Map(); let alcGlasses = 0;
  served.forEach(w => {
    const r = rec.get(w.r); if (!r) return;
    const f = batchBase(r) ? 150 / batchBase(r) : 1; // recette au volume : la part d'un verre
    let any = false;
    r.ings.forEach(row => { const i = d.ings[row.id], ml = row.unit === 'ml' ? qMid(row) : row.unit === 'cl' ? qMid(row) * 10 : 0; if (i && i.fam === 'Spiritueux' && SPIRIT_ART[i.sub] && ml) { spirits.set(i.sub, (spirits.get(i.sub) || 0) + ml * f * w.k); any = true; } });
    if (!na(r)) alcGlasses += w.k; else if (any) alcGlasses += w.k;
  });
  const sp = [...spirits].sort((a, b) => b[1] - a[1]);
  if (sp[0] && sp[0][1] >= 200 && (!sp[1] || sp[0][1] >= sp[1][1] * 1.2)) {
    const t = pick('spirit', [`${cap1(SPIRIT_ART[sp[0][0]])} a mené la danse : ${fCl(sp[0][1])}`, `Spiritueux de la soirée : ${SPIRIT_ART[sp[0][0]]}, ${fCl(sp[0][1])}`]);
    add('spirit', 'gouts', .5 + Math.min(.35, sp[1] ? sp[0][1] / sp[1][1] - 1.2 : .35), fCl(sp[0][1]), t, t);
  }
  if (sp[1] && sp[1][1] >= 150 && sp[0][1] <= sp[1][1] * 1.1) {
    const a = SPIRIT_ART[sp[0][0]].replace(/^l[ea] /, ''), b = SPIRIT_ART[sp[1][0]].replace(/^l[ea] /, ''), t = `Duel ${a} contre ${b} : ${fCl(sp[0][1])} à ${fCl(sp[1][1])}`;
    add('duel', 'gouts', .55 + (1.1 - sp[0][1] / sp[1][1]), '', t, t);
  }
  const known = served.filter(w => rec.get(w.r));
  { // Profil : un goût nettement au-dessus de la moyenne du catalogue.
    const avg = (list, k, wt) => { let s = 0, n = 0; list.forEach(x => { const v = (x.r || x).flavor && (x.r || x).flavor[k]; if (v != null) { s += v * (wt ? x.k : 1); n += wt ? x.k : 1; } }); return n ? s / n : null; };
    const gl = known.map(w => ({ r: rec.get(w.r), k: w.k })), cat = RECIPES;
    const best = [['am', 'amère'], ['su', 'sucrée'], ['ac', 'acidulée']].map(([k, l]) => { const a = avg(gl, k, true), c = avg(cat, k); return { l, d: a != null && c != null ? a - c : 0 }; }).sort((a, b) => b.d - a.d)[0];
    if (N >= 4 && best.d >= .8) { const t = pick('profile', [`Soirée plutôt ${best.l}`, `Le goût de la soirée : plutôt ${best.l}`]); add('profile', 'gouts', .3 + best.d / 5, '', t, t); }
  }
  { // Deux camps : amer contre sucré.
    const camp = [...byG].map(([g, l]) => { let am = 0, su = 0, n = 0; l.forEach(w => { const r = rec.get(w.r); if (r && r.flavor) { am += (r.flavor.am || 0) * w.k; su += (r.flavor.su || 0) * w.k; n += w.k; } }); return n ? (am / n >= 3 && am > su ? 'am' : su / n >= 3 && su > am ? 'su' : '') : ''; });
    const a = camp.filter(x => x === 'am').length, s = camp.filter(x => x === 'su').length;
    if (a >= 2 && s >= 2) { const t = `Team amer contre team sucré : ${a} à ${s}`; add('camps', 'gouts', .5, '', t, t); }
  }
  { const tags = new Map(); known.forEach(w => rec.get(w.r).tags.forEach(t => tags.set(t, (tags.get(t) || 0) + w.k)));
    const t = [...tags].filter(([x]) => !/^Univers/.test(x)).sort((a, b) => b[1] - a[1])[0];
    if (N >= 4 && t && t[1] / N > .5) { const p = Math.round(t[1] / N * 100), x = pick('mood', [`Tendance de la soirée : ${t[0].toLowerCase()}, ${p} % des verres`, `${p} % des verres classés « ${t[0]} »`]); add('mood', 'gouts', .3 + (t[1] / N - .5), '', x, x); } }
  const nNA = known.filter(w => na(rec.get(w.r))).reduce((a, w) => a + w.k, 0);
  if (N >= 3 && nNA === N) add('allna', 'gouts', .9, '0 %', 'Soirée 100 % sans alcool', 'Soirée 100 % sans alcool');
  { const late = known.filter(w => { const h = new Date(w.s * 1000).getHours(); return h < 6 && w.s - t0 > 3600; }), n = late.reduce((a, w) => a + w.k, 0), m = late.filter(w => na(rec.get(w.r))).reduce((a, w) => a + w.k, 0);
    if (n >= 4 && m / n > .5 && nNA < N) { const t = `Après minuit, ${m} verres sur ${n} sans alcool`; add('relay', 'gouts', .5 + (m / n - .5), `${m}/${n}`, t, t); } }

  // ----- Invités -----
  const gl = [...byG].map(([g, l]) => ({ g, l, n: l.reduce((a, w) => a + w.k, 0), kinds: new Set(l.map(w => w.r)), allNA: l.every(w => na(rec.get(w.r))) }));
  { const sam = gl.filter(x => x.allNA);
    if (sam.length && sam.length < gl.length) { const nm = sam.map(x => gName(x.g)); add('sam', 'invites', .55, '', `${sam.length > 1 ? 'Les Sam' : 'Le Sam'} de la soirée : ${fJoin(nm)}`, `${sam.length} ${plural(sam.length, 'invité')} au sans alcool toute la soirée`, sam.map(x => x.g)); } }
  { const all = pArr(R.guests).filter(g => g.gone !== 'removed');
    if (all.length >= 3 && all.every(g => byG.has(g.id))) { const t = pick('cheers', ['Tout le monde a eu au moins un verre', 'Personne n\'est reparti sans son verre']); add('cheers', 'invites', .45, '', t, t); } }
  { const c = gl.slice().sort((a, b) => b.kinds.size - a.kinds.size);
    if (c[0] && c[0].kinds.size >= 3 && (!c[1] || c[0].kinds.size >= c[1].kinds.size + 2)) add('curious', 'invites', .55 + .03 * c[0].kinds.size, c[0].kinds.size, `Le plus curieux : ${gName(c[0].g)}, ${c[0].kinds.size} cocktails différents`, null, [c[0].g]); }
  { let best = null, second = 0;
    gl.forEach(x => { const m = new Map(); x.l.forEach(w => m.set(w.r, (m.get(w.r) || 0) + w.k)); const [r, k] = [...m].sort((a, b) => b[1] - a[1])[0]; if (!best || k > best.k) { second = best ? best.k : 0; best = { g: x.g, r, k, n: x.l.find(w => w.r === r).n }; } else second = Math.max(second, k); });
    if (best && best.k >= 3 && best.k > second) add('stubborn', 'invites', .5, `${best.k}×`, `Le borné : ${gName(best.g)}, ${best.k} fois ${best.n}`, null, [best.g]); }
  { const f = gl.map(x => ({ g: x.g, n: [...x.kinds].filter(r => (d.ratings || {})[r] >= 4.5).length })).sort((a, b) => b.n - a.n)[0];
    if (f && f.n >= 3) add('flair', 'invites', .5 + .03 * f.n, '', `Le flair : ${gName(f.g)} a choisi ${f.n} coups de cœur de ${host}`, null, [f.g]); }
  { let tw = null;
    gl.forEach((a, i) => gl.slice(i + 1).forEach(b => { if (a.kinds.size >= 3 && a.kinds.size === b.kinds.size && [...a.kinds].every(r => b.kinds.has(r)) && (!tw || a.kinds.size > tw.n)) tw = { a: a.g, b: b.g, n: a.kinds.size }; }));
    if (tw) add('twins', 'invites', .55, '', `Les jumeaux : ${gName(tw.a)} et ${gName(tw.b)}, mêmes ${tw.n} cocktails`, null, [tw.a, tw.b]); }

  // ----- Moments -----
  { const w = served[0], n = w.g && names.get(w.g);
    add('first', 'moments', .22, hm(w.s), n ? `Coup d'envoi : ${n}, ${w.n} à ${hm(w.s)}` : `Coup d'envoi : ${w.n} à ${hm(w.s)}`, `Coup d'envoi : ${w.n} à ${hm(w.s)}`, n ? [w.g] : []); }
  if (served.length > 1 && t1 > t0) { const w = served[served.length - 1], n = w.g && names.get(w.g);
    add('last', 'moments', .2, hm(w.s), n ? `Le mot de la fin : ${w.n} pour ${n}, à ${hm(w.s)}` : `Le mot de la fin : ${w.n} à ${hm(w.s)}`, `Le mot de la fin : ${w.n} à ${hm(w.s)}`, n ? [w.g] : []); }
  const curve = t1 - t0 >= 7200;
  if (!curve) { const h = new Map(); served.forEach(w => { const k = new Date(w.s * 1000).getHours(); h.set(k, (h.get(k) || 0) + w.k); });
    const s = [...h].sort((a, b) => b[1] - a[1]);
    if (s[0] && s[0][1] >= 6 && s[0][1] <= N * .7 && (!s[1] || s[0][1] >= s[1][1] * 1.5)) { const t = `Coup de feu à ${s[0][0]} h : ${s[0][1]} cocktails en une heure`; add('rush', 'moments', .45, `${s[0][1]}`, t, t); } }
  { const dl = served.filter(w => w.w && w.s >= w.w).map(w => w.s - w.w);
    if (dl.length >= 3) { const m = dl.reduce((a, x) => a + x, 0) / dl.length / 60; if (m < 5) { const t = m < 1 ? "Service éclair : moins d'une minute entre l'envie et le verre" : `Service éclair : ${Math.round(m)} ${plural(Math.round(m), 'minute')} entre l'envie et le verre`; add('fast', 'moments', .5 + (5 - m) / 10, '', t, t); } } }

  // ----- Coulisses -----
  { const before = new Set(pArr(pObj(R.snap).owned)), now = new Set(d.owned || []);
    const used = new Set(known.flatMap(w => rec.get(w.r).ings.map(i => i.id)));
    const gone = [...before].find(id => !now.has(id) && used.has(id) && d.ings[id]);
    if (gone) { const t = `${d.ings[gone].name} n'a pas passé la nuit`; add('empty', 'coulisses', .6, '', t, t); } }
  { let subs = 0; const home = new Map();
    known.forEach(w => { const a = analyze(rec.get(w.r), own); if (a.rows.some(x => x.st === 'sub')) subs += w.k; a.home.forEach(p => home.set(p, (home.get(p) || 0) + w.k)); });
    if (subs >= 3) { const t = `Système D : ${subs} cocktails avec un substitut`; add('subst', 'coulisses', .4 + .02 * subs, subs, t, t); }
    const h = [...home].sort((a, b) => b[1] - a[1])[0];
    if (h && h[1] >= 3) { const p = (d.preps || []).find(x => x.id === h[0]), nm = p ? p.name.replace(/\s*\([^)]*\)/g, '') : 'La préparation maison'; const t = `Fait maison : ${nm}, dans ${h[1]} verres`; add('home', 'coulisses', .45 + .02 * h[1], `${h[1]}×`, t, t); } }
  { const ml = {}; known.forEach(w => rec.get(w.r).ings.forEach(row => { if (CITRUS[row.id] && (row.unit === 'ml' || row.unit === 'cl')) ml[row.id] = (ml[row.id] || 0) + qMid(row) * (row.unit === 'cl' ? 10 : 1) * w.k * (batchBase(rec.get(w.r)) ? 150 / batchBase(rec.get(w.r)) : 1); }));
    const tot = Object.values(ml).reduce((a, x) => a + x, 0), c = Object.entries(ml).sort((a, b) => b[1] - a[1])[0];
    if (tot >= 200 && c) { const n = Math.max(2, Math.round(c[1] / CITRUS[c[0]][0])), t = `Environ ${n} ${CITRUS[c[0]][2]} pressés`; add('citrus', 'coulisses', .35 + Math.min(.3, tot / 2000), n, t, t); } }
  { const sh = known.filter(w => rec.get(w.r).method === 'Shaker').reduce((a, w) => a + w.k, 0), bl = known.filter(w => rec.get(w.r).method === 'Blender').reduce((a, w) => a + w.k, 0);
    const egg = known.filter(w => rec.get(w.r).ings.some(i => i.id === 'blanc-oeuf')).reduce((a, w) => a + w.k, 0);
    const c = [[sh >= 10, sh / 10, sh, `Le shaker a travaillé : ${sh} cocktails`], [bl >= 3, bl / 3, bl, `Le blender a rugi ${bl} fois`], [egg >= 2, egg / 2, egg, `${egg} blancs d'œufs montés en mousse`]].filter(x => x[0]).sort((a, b) => b[1] - a[1])[0];
    if (c) add('tech', 'coulisses', .35 + Math.min(.3, (c[1] - 1) / 5), c[2], c[3], c[3]); }
  { const g = new Map(); known.forEach(w => { const r = rec.get(w.r); if (!r.garn) return; const k = r.garn.split('-')[0]; if (GARN_WORD[k]) g.set(k, (g.get(k) || 0) + w.k); });
    const tot = [...g.values()].reduce((a, x) => a + x, 0), s = [...g].sort((a, b) => b[1] - a[1]).slice(0, 2);
    if (tot >= 10) { const t = 'Côté décor : ' + fJoin(s.map(([k, n]) => `${n} ${GARN_WORD[k][n > 1 ? 1 : 0]}`)); add('garnish', 'coulisses', .35 + Math.min(.25, tot / 60), '', t, t); } }
  if (N >= 15) { const g = new Map(); known.forEach(w => { const r = rec.get(w.r); if (GLASS_PL[r.glass]) g.set(r.glass, (g.get(r.glass) || 0) + w.k); });
    const s = [...g].sort((a, b) => b[1] - a[1])[0], t = `La plonge : ${N} verres${s && s[1] >= 3 ? `, dont ${s[1]} ${GLASS_PL[s[0]]}` : ''}`; add('dishes', 'coulisses', .35 + Math.min(.3, N / 100), N, t, t); }

  // ----- Culture -----
  { const ys = top.map(x => x.rcp && fYear(x.rcp.source) ? { n: x.n, y: fYear(x.rcp.source), k: x.k } : null).filter(Boolean);
    if (ys.length >= 3) { const old = ys.slice().sort((a, b) => a.y - b.y)[0], avg = Math.round(ys.reduce((a, x) => a + x.y * x.k, 0) / ys.reduce((a, x) => a + x.k, 0)); const t = `Le plus ancien : ${old.n}, ${old.y} · en moyenne, des cocktails nés en ${avg}`; add('time', 'culture', .4 + Math.min(.3, (2000 - old.y) / 300), old.y, t, t); } }
  { const pl = []; top.forEach(x => { const p = x.rcp && fPlace(x.rcp.source); if (p && !pl.includes(p)) pl.push(p); });
    if (pl.length >= 3) { const t = `De ${pl[0]} à ${pl[1]} : ${pl.length} lieux d'origine`; add('world', 'culture', .4 + .03 * pl.length, pl.length, t, t); } }

  // Choix : rotation, au plus 2 par thème, un invité sur 2 faits au plus, 4 à 6 faits (5 avec la courbe).
  const recent = new Set(pArr(hist).flat());
  facts.forEach(f => { if (recent.has(f.k)) f.score -= .3; });
  const choose = named => {
    const out = [], th = {}, gu = {}, max = curve ? 5 : 6;
    facts.filter(f => named ? f.named : f.anon).sort((a, b) => b.score - a.score).forEach(f => {
      if (out.length >= max || (th[f.theme] || 0) >= 2) return;
      const who = named ? f.who : [];
      if (who.some(g => (gu[g] || 0) >= 2)) return;
      out.push({ k: f.k, big: f.big, t: named ? f.named : f.anon }); th[f.theme] = (th[f.theme] || 0) + 1; who.forEach(g => { gu[g] = (gu[g] || 0) + 1; });
    });
    return out;
  };
  // Courbe : verres par demi-heure.
  const pts = curve ? Array.from({ length: Math.floor((t1 - t0) / 1800) + 1 }, () => 0) : [];
  if (curve) served.forEach(w => { pts[Math.floor((w.s - t0) / 1800)] += w.k; });
  const nGuests = pArr(R.guests).filter(g => g.gone !== 'removed').length;
  const c1 = top[0].rcp ? okColor(top[0].rcp.color) : '#8A2F6E';
  return {
    v: FICHE_V, id: R.id, at: Date.now(), host, start: t0, end: t1, day: ficheDay(R, t0), guests: nGuests, glasses: N,
    accent: fAccent(c1), ribbon: fRibbon(served.flatMap(w => { const r = rec.get(w.r); return Array(Math.min(w.k, 6)).fill(r ? okColor(r.color) : '#C9C2C6'); })),
    curve: pts, named: choose(true), anon: choose(false), est: facts.some(f => ['spirit', 'duel', 'citrus'].includes(f.k))
  };
}

/* ---------- couleurs : accent lisible, ruban harmonisé ----------
   L'accent sert aux textes (foncé, L ≤ 38 %), le ruban est clair (L ≥ 60 %) : ils ne se doublent jamais. Le ruban garde 6 teintes au plus,
   à saturation et luminosité ramenées dans une même plage, pour que des verres très différents restent assortis. */
function fAccent(hex) {
  let [h, s] = hexToHsl(hex);
  if (s < 18) return '#8A2F6E';
  /* Jaunes et verts-jaunes foncés virent au kaki : ramenés vers l'ambre ou le vert. */
  if (h >= 46 && h < 66) h = 36; else if (h >= 66 && h < 88) h = 100;
  return hslToHex(h, Math.min(68, Math.max(42, s)), 34);
}
function fRibbon(cols) {
  if (cols.length > 72) { const k = cols.length / 72; cols = Array.from({ length: 72 }, (_, i) => cols[Math.floor(i * k)]); }
  const hs = cols.map(c => hexToHsl(c)), q = h => Math.round(h / 20) * 20 % 360;
  const freq = new Map(); hs.filter(x => x[1] >= 18).forEach(x => freq.set(q(x[0]), (freq.get(q(x[0])) || 0) + 1));
  const keep = [...freq].sort((a, b) => b[1] - a[1]).slice(0, 6).map(x => x[0]);
  const near = h => keep.reduce((b, k) => Math.min(Math.abs(k - h), 360 - Math.abs(k - h)) < Math.min(Math.abs(b - h), 360 - Math.abs(b - h)) ? k : b, keep[0]);
  return hs.map(([h, s]) => s < 18 || !keep.length ? hslToHex(h, 8, 84) : hslToHex(near(q(h)), 52, 70));
}

/* ---------- image ---------- */
async function ficheDraw(f, named) {
  const { W, H, M, fg, muted, bg } = CARD, cw = W - 2 * M, A = f.accent;
  const css = getComputedStyle(document.documentElement), fam = k => css.getPropertyValue(k).trim() || 'sans-serif';
  const FD = fam('--font-display'), FB = fam('--font-body'), FM = fam('--font-mono');
  await Promise.all([`800 100px ${FD}`, `500 30px ${FB}`, `700 30px ${FB}`, `500 30px ${FM}`].map(x => document.fonts.load(x, 'Zeste 0123 ' + f.host).catch(() => { })));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = mixHex(A, bg, .05); ctx.fillRect(0, 0, W, H);
  // Ruban : un trait par verre servi, dans l'ordre de la soirée.
  const rb = f.ribbon, sw = cw / Math.max(rb.length, 1);
  ctx.save(); rrect(ctx, M, 150, cw, 34, 17); ctx.clip();
  rb.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(M + i * sw, 150, Math.ceil(sw) + 1, 34); });
  ctx.restore();
  let y = CARD.top + 40;
  ctx.font = `700 29px ${FB}`; ctx.fillStyle = A; ctx.fillText('LA SOIRÉE EN CHIFFRES', M, y); y += 20;
  let size = 128; const title = ('Chez ' + f.host).toUpperCase();
  for (; size > 80; size -= 6) { ctx.font = `800 ${size}px ${FD}`; if (ctx.measureText(title).width <= cw) break; }
  ctx.fillStyle = fg; ctx.fillText(fitText(ctx, title, cw), M - 3, y + size * .82); y += size * .94 + 8;
  const day = new Date((f.day || f.start) * 1000).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  ctx.font = `500 33px ${FB}`; ctx.fillStyle = muted; ctx.fillText(cap1(day), M, y + 34); y += 74;
  ctx.fillStyle = mixHex(A, CARD.line, .35); ctx.fillRect(M, y, cw, 2); y += 30;

  // Faits : chiffre (ou mot court) à gauche, phrase à droite.
  /* Mise en page mesurée d'abord : les faits sont centrés dans la place libre, avec un écart régulier. */
  const list = named ? f.named : f.anon, bottom = f.curve.length ? 1330 : 1500, BW = 250;
  ctx.font = `500 37px ${FB}`;
  const rows = []; let used = 0;
  list.forEach(x => { const lines = wrapText(ctx, x.t, cw - BW).slice(0, 3), h = Math.max(x.big ? 92 : 0, lines.length * 48); if (y + used + h <= bottom) { rows.push({ x, lines, h }); used += h; } });
  const gap = Math.max(24, Math.min(64, (bottom - y - used) / Math.max(1, rows.length)));
  y += Math.max(0, (bottom - y - used - gap * (rows.length - 1)) / 2 - 40);
  rows.forEach(({ x, lines, h }) => {
    if (x.big) {
      let bs = 88; for (; bs > 44; bs -= 4) { ctx.font = `800 ${bs}px ${FD}`; if (ctx.measureText(x.big).width <= BW - 30) break; }
      ctx.fillStyle = A; ctx.fillText(x.big, M, y + Math.min(h, 92) * .5 + bs * .36);
    } else { ctx.fillStyle = A; ctx.fillRect(M, y + h / 2 - 3, 56, 6); }
    ctx.font = `500 37px ${FB}`; ctx.fillStyle = fg;
    const lx = M + BW, ly = y + (h - lines.length * 48) / 2;
    lines.forEach((l, i) => ctx.fillText(l, lx, ly + 37 + i * 48));
    y += h + gap;
  });

  // Courbe de la soirée (dès 2 h de service) : verres par demi-heure, heure de pointe annotée.
  if (f.curve.length) {
    const top = 1350, ch = 110, n = f.curve.length, mx = Math.max(...f.curve, 1), px = i => M + (n > 1 ? i * cw / (n - 1) : cw / 2), py = v => top + 72 + ch - v / mx * ch;
    ctx.font = `600 24px ${FB}`; ctx.fillStyle = muted; ctx.fillText('VERRES PAR DEMI-HEURE', M, top + 22);
    ctx.beginPath(); ctx.moveTo(px(0), py(0)); f.curve.forEach((v, i) => ctx.lineTo(px(i), py(v))); ctx.lineTo(px(n - 1), py(0)); ctx.closePath();
    ctx.fillStyle = mixHex(A, bg, .2); ctx.fill();
    ctx.beginPath(); f.curve.forEach((v, i) => i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))); ctx.strokeStyle = A; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
    const pk = f.curve.indexOf(mx), lbl = `Pointe à ${pHM(new Date((f.start + pk * 1800) * 1000))}`;
    ctx.fillStyle = A; ctx.beginPath(); ctx.arc(px(pk), py(mx), 9, 0, Math.PI * 2); ctx.fill();
    ctx.font = `600 26px ${FB}`; const lw = ctx.measureText(lbl).width; ctx.fillText(lbl, Math.min(W - M - lw, Math.max(M, px(pk) - lw / 2)), py(mx) - 18);
  }

  // Bornes, puis pied (marque, adresse, mention légale).
  const by = CARD.bottom - 8;
  ctx.font = `500 29px ${FB}`; ctx.fillStyle = muted;
  const t0 = pHM(new Date(f.start * 1000)), t1 = pHM(new Date(f.end * 1000));
  ctx.fillText(fitText(ctx, `${t0 === t1 ? 'À ' + t0 : `De ${t0} à ${t1}`} · ${f.guests} ${plural(f.guests, 'invité')} · ${f.glasses} ${plural(f.glasses, 'cocktail')}`, cw), M, by);
  if (f.est && list.some(x => ['spirit', 'duel', 'citrus'].includes(x.k))) { ctx.font = `400 22px ${FB}`; ctx.fillText('Volumes : estimation d\'après les recettes.', M, by + 36); }
  const fy = CARD.bottom + 92;
  ctx.save(); ctx.translate(M, fy - 37); ctx.scale(1.9, 1.9); ctx.strokeStyle = fg; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D('M3 5h18L12 15z')); ctx.stroke(new Path2D('M12 15v6M8 21h8')); ctx.restore();
  ctx.font = `800 46px ${FD}`; ctx.fillStyle = fg; ctx.fillText('ZESTE', M + 56, fy);
  const site = (location.host + location.pathname).replace(/(index\.html)?$/, '').replace(/\/$/, '');
  ctx.font = `500 26px ${FB}`; ctx.fillStyle = muted; ctx.textAlign = 'right'; ctx.fillText(fitText(ctx, site, cw - 260), W - M, fy - 3); ctx.textAlign = 'left';
  ctx.font = `400 21px ${FB}`; ctx.fillText("L'abus d'alcool est dangereux pour la santé. À consommer avec modération.", M, fy + 48);
  return cv;
}

/* ---------- fenêtre de la fiche : aperçu, prénoms oui ou non, partage ---------- */
const FICHE = { f: null, named: false, n: 0 };
async function openFiche(f) {
  if (!f) return;
  closeShare(); FICHE.f = f;
  const p = $('#share'), n = ++FICHE.n;
  p.querySelector('.share-in').innerHTML = `<p class="crop-t" id="share-t">La soirée en chiffres</p>
    <div class="share-prev fiche" id="share-prev"><span class="hint">Préparation de la fiche…</span></div>
    <div class="pset"><span>Prénoms des invités</span><div class="seg mini">${[['0', 'Non'], ['1', 'Oui']].map(([v, l]) => `<button data-act="fiche-named" data-v="${v}" class="${(FICHE.named ? '1' : '0') === v ? 'on' : ''}" aria-pressed="${(FICHE.named ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
    <p class="hint">${FICHE.named ? 'Avec les prénoms : pour le groupe de la soirée.' : 'Sans prénoms : pour une story publique.'}</p>
    <div class="share-btns"><button class="btn primary" data-act="share-img" disabled>Partager la fiche</button><button class="btn ghost" data-act="share-close">Fermer</button></div>`;
  p.hidden = false; lockScroll();
  const btn = p.querySelector('[data-act="share-img"]');
  try {
    const cv = await ficheDraw(f, FICHE.named), blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', .92));
    if (FICHE.n !== n || p.hidden) return;
    if (!blob) throw new Error('image');
    if (SHARE.url) URL.revokeObjectURL(SHARE.url);
    const day = new Date((f.day || f.start) * 1000).toISOString().slice(0, 10);
    SHARE.file = new File([blob], `zeste-soiree-${day}.jpg`, { type: 'image/jpeg' }); SHARE.url = URL.createObjectURL(blob);
    $('#share-prev').innerHTML = `<img src="${SHARE.url}" alt="La soirée en chiffres, chez ${esc(f.host)}">`;
    if (!canShareFile(SHARE.file)) btn.textContent = 'Télécharger la fiche';
    btn.disabled = false;
  } catch (e) { if (FICHE.n === n) $('#share-prev').innerHTML = '<span class="hint">La fiche n\'a pas pu être préparée.</span>'; }
}
/* Clés des faits des dernières fiches (rotation) : fiches gardées avec les listes, et fiches vues sur cet appareil. */
async function ficheHistory(exceptId) {
  let seen = []; try { seen = pArr(await idbGet('partyFiches')); } catch (e) { }
  const fromLists = realS().lists.filter(l => l.fiche && l.fiche.id !== exceptId).map(l => ({ id: l.fiche.id, at: l.fiche.at, keys: [...pArr(l.fiche.named), ...pArr(l.fiche.anon)].map(x => x.k) }));
  const all = new Map(); [...seen, ...fromLists].filter(x => x.id !== exceptId).forEach(x => all.set(x.id, x));
  return [...all.values()].sort((a, b) => b.at - a.at).slice(0, 5).map(x => x.keys);
}
async function ficheRemember(f) {
  try { const seen = pArr(await idbGet('partyFiches')).filter(x => x.id !== f.id); seen.unshift({ id: f.id, at: f.at, keys: [...new Set([...f.named, ...f.anon].map(x => x.k))] }); await idbSet('partyFiches', seen.slice(0, 10)); } catch (e) { }
}

/* Fiche relue depuis une liste (données synchronisées) : forme vérifiée avant de dessiner. */
function ficheClean(f) {
  f = pObj(f); const hex = c => /^#[0-9a-f]{6}$/i.test(c || ''), num = x => Number.isFinite(+x) ? +x : 0;
  const facts = l => pArr(l).slice(0, 6).map(x => ({ k: pStr(pObj(x).k, 20), big: pStr(pObj(x).big, 12), t: pStr(pObj(x).t, 200) })).filter(x => x.t);
  if (f.v !== FICHE_V || !num(f.start)) return null;
  return {
    v: FICHE_V, id: f.id, at: num(f.at), host: pStr(f.host, 20), start: num(f.start), end: num(f.end) || num(f.start), day: num(f.day) || num(f.start),
    guests: Math.max(0, Math.round(num(f.guests))), glasses: Math.max(0, Math.round(num(f.glasses))), accent: hex(f.accent) ? f.accent : '#8A2F6E',
    ribbon: pArr(f.ribbon).filter(hex).slice(0, 72), curve: pArr(f.curve).slice(0, 400).map(x => Math.max(0, num(x))),
    named: facts(f.named), anon: facts(f.anon), est: !!f.est
  };
}
/* Journal reçu à la fin de la party (chez l'hôte) : fiche calculée une fois, puis ouverte d'elle-même la première fois. */
async function partyFicheReady() {
  const R = PT.recap; if (!R || R.st !== 'ok' || R.live) return;
  if (!PT.fiche || PT.fiche.id !== R.id) {
    const kept = realS().lists.find(l => l.fiche && l.fiche.id === R.id);
    PT.fiche = kept ? ficheClean(kept.fiche) : ficheCompute(R, realS(), await ficheHistory(R.id));
    if (!PT.fiche) return;
    if (!kept) ficheRemember(PT.fiche);
    if (sheetState && sheetState.type === 'party') openParty(true);
  }
  let shown = null; try { shown = await idbGet('partyFicheShown'); } catch (e) { }
  if (shown === R.id || !$('#share').hidden) return;
  try { await idbSet('partyFicheShown', R.id); } catch (e) { }
  openFiche(PT.fiche);
}
