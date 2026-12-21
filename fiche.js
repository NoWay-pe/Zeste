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
const GARN_WORD = { zest: ['Zeste exprimé', 'Zestes exprimés'], wheel: ['rondelle', 'rondelles'], wedge: ['quartier', 'quartiers'], mint: ['brin de menthe', 'brins de menthe'], cherry: ['cerise', 'cerises'], olive: ['olive', 'olives'], berry: ['mûre', 'mûres'], pineapple: ["quartier d'ananas", "quartiers d'ananas"], coffee: ['grains de café', 'grains de café'], celery: ['branche de céleri', 'branches de céleri'] };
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

/* Espaces insécables à la française (avant « : », « % », dans « 23 h 41 », « 68 cL »), et coupure aux seules espaces ordinaires. */
const fGlue = t => String(t).replace(/ (:|%|h\b|cL\b|L\b)/g, '\u00a0$1').replace(/\bh (\d)/g, 'h\u00a0$1').replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»');
function fWrap(ctx, t, max) {
  const out = []; let cur = '';
  t.split(/ +/).forEach(w => { const n = cur ? cur + ' ' + w : w; if (cur && ctx.measureText(n).width > max) { out.push(cur); cur = w; } else cur = n; });
  if (cur) out.push(cur); return out;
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
    v: FICHE_V, id: R.id, at: Date.now(), host, title: pStr(R.title, 40), start: t0, end: t1, day: ficheDay(R, t0), guests: nGuests, glasses: N, kinds: byR.size,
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

/* Palette des fiches image (soirée et recette). Deux thèmes, mêmes rôles, mêmes rôles : fond, blocs neutres, bloc teinté, bloc sombre (bandeau, bloc étroit), accent des chiffres. */
function cardPalette(A, dark) {
  const ah = hexToHsl(A)[0];
  return dark
    ? { bg: hslToHex(ah, 14, 7), surf: hslToHex(ah, 10, 13), tint: mixHex(hslToHex(ah, 60, 66), hslToHex(ah, 14, 7), .17), dark: hslToHex(ah, 16, 18), lite: hslToHex(ah, 72, 76), acc: hslToHex(ah, 62, 70), fg: '#EEE9EC', muted: '#A79EA4' }
    : { bg: hslToHex(ah, 22, 95), surf: '#FFFFFF', tint: mixHex(A, '#FFFFFF', .13), dark: hslToHex(ah, 26, 13), lite: hslToHex(ah, 72, 76), acc: A, fg: CARD.fg, muted: CARD.muted };
}

/* ---------- image ----------
   Mise en page en blocs, façon infographie : en-tête (titre à gauche, anneau des verres à droite), bandeau de chiffres sombre,
   grille asymétrique des faits (un grand bloc couleur, un bloc étroit sombre, puis des demi-blocs et des blocs pleine largeur),
   courbe de la soirée dans son propre bloc, puis le pied. Palette limitée, dérivée de l'accent : fond clair teinté, blanc,
   teinte claire, sombre teinté, accent ; les couleurs du ruban ne servent qu'à l'anneau. */
async function ficheDraw(f, named, dark) {
  const W = 1080, H = 1920, M = 60, G = 22, cw = W - 2 * M, A = f.accent, ah = hexToHsl(A)[0];
  const C = cardPalette(A, dark);
  const css = getComputedStyle(document.documentElement), fam = k => css.getPropertyValue(k).trim() || 'sans-serif';
  const FD = fam('--font-display'), FB = fam('--font-body'), FZ = fam('--font-brand');
  await Promise.all([`800 100px ${FD}`, `500 30px ${FB}`, `600 30px ${FB}`, `700 30px ${FB}`, `600 46px ${FZ}`].map(x => document.fonts.load(x, 'Zeste 0123 ' + f.host).catch(() => { })));
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); ctx.textBaseline = 'alphabetic';
  /* Étincelle à quatre branches : repère des faits sans chiffre. */
  const sparkle = (x, y, r, c) => { ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 - Math.PI / 2, d = i % 2 ? r * .3 : r; ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } ctx.closePath(); ctx.fillStyle = c; ctx.fill(); };
  const box = (x, y, w, h, r, c) => { ctx.fillStyle = c; rrect(ctx, x, y, w, h, r); ctx.fill(); };
  const fitSize = (t, font, max, from, to) => { let s = from; for (; s > to; s -= 2) { ctx.font = font(s); if (ctx.measureText(t).width <= max) break; } return s; };
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);

  // ----- En-tête : pastille penchée, titre, date ; anneau des verres servis à droite. -----
  const R = 158, cx = W - M - R, cy = 262;
  ctx.save(); ctx.translate(M + 6, 118); ctx.rotate(-.06);
  ctx.font = `700 25px ${FB}`; const bt = f.kind === 'year' ? 'MON ANNÉE ZESTE' : 'LA SOIRÉE EN CHIFFRES', bw = ctx.measureText(bt).width + 40;
  box(0, -36, bw, 52, 26, A); ctx.fillStyle = '#FFFFFF'; ctx.fillText(bt, 20, -1); ctx.restore();
  const TW = cx - R - 40 - M, host = f.host.toUpperCase(), title = (f.title || '').toUpperCase(), one = f.kind === 'year' ? String(f.year) : title || 'CHEZ ' + host, disp = s => `800 ${s}px ${FD}`;
  let ty = 198, lines = [one], ts = fitSize(one, disp, TW, 168, 60);
  if (ts < 112 && !title) { lines = ['CHEZ', host]; ts = Math.min(168, fitSize(host, disp, TW, 168, 56)); }
  else if (ts < 112) {
    // Nom de la party choisi par l'hôte : sur 2 lignes (3 si besoin), coupées entre les mots, en gardant de la place pour la date.
    const words = title.split(' ');
    for (const k of [2, 3]) {
      const target = title.length / k, ls = [''];
      words.forEach(w => { const cur = ls[ls.length - 1]; if (cur && cur.length + w.length / 2 > target && ls.length < k) ls.push(w); else ls[ls.length - 1] = cur ? cur + ' ' + w : w; });
      lines = ls; ts = Math.min(k === 2 ? 110 : 76, ...ls.map(l => fitSize(l, disp, TW, 168, 48)));
      if (k === 3 || ts >= 76) break;
    }
  }
  ctx.fillStyle = C.fg; ctx.font = disp(ts);
  lines.forEach((l, i) => ctx.fillText(fitText(ctx, l, TW), M - 4, ty + ts * .8 + i * ts * .9));
  ty += ts * .8 + (lines.length - 1) * ts * .9;
  const day = f.kind === 'year' ? f.sub : new Date((f.day || f.start) * 1000).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  ctx.font = `600 34px ${FB}`; ctx.fillStyle = C.muted; ctx.fillText(fitText(ctx, cap1(day), TW), M, ty + 58);
  // Anneau : un arc par verre servi, dans l'ordre de la soirée.
  const rb = f.ribbon.length ? f.ribbon : ['#D8D2D5'], n = rb.length, gap = n > 1 ? Math.min(.05, .9 / n) : 0, step = Math.PI * 2 / n;
  ctx.lineWidth = 50; ctx.lineCap = 'butt';
  rb.forEach((c, i) => { const a0 = -Math.PI / 2 + i * step + gap / 2; ctx.beginPath(); ctx.arc(cx, cy, R - 25, a0, a0 + step - gap); ctx.strokeStyle = c; ctx.stroke(); });
  ctx.textAlign = 'center'; ctx.fillStyle = C.fg; ctx.font = disp(fitSize(String(f.glasses), disp, 170, 112, 60)); ctx.fillText(String(f.glasses), cx, cy + 30);
  ctx.font = `600 25px ${FB}`; ctx.fillStyle = C.muted; ctx.fillText(plural(f.glasses, 'cocktail'), cx, cy + 66); ctx.textAlign = 'left';

  // ----- Bandeau de chiffres -----
  const sy = 462, sh = 150, dur = Math.max(0, f.end - f.start), mins = Math.round(dur / 60);
  const hh = Math.floor(mins / 60), qq = Math.round(mins % 60 / 15) * 15;
  const durT = mins < 60 ? `${Math.max(1, mins)} min` : qq === 60 ? `${hh + 1} h` : `${hh} h${qq ? ' ' + qq : ''}`;
  const cells = f.cells || [[String(f.guests), plural(f.guests, 'invité')], [durT, 'de service'], f.kinds ? [String(f.kinds), f.kinds > 1 ? 'recettes différentes' : 'recette'] : [pHM(new Date(f.start * 1000)), 'premier verre']];
  box(M, sy, cw, sh, 34, C.dark);
  cells.forEach(([v, l], i) => {
    const x = M + i * cw / 3, w = cw / 3;
    if (i) { ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(x, sy + 34, 2, sh - 68); }
    ctx.textAlign = 'center'; ctx.font = disp(fitSize(v, disp, w - 40, 72, 40)); ctx.fillStyle = '#FFFFFF'; ctx.fillText(v, x + w / 2, sy + 86);
    ctx.font = `600 25px ${FB}`; ctx.fillStyle = C.lite; ctx.fillText(l, x + w / 2, sy + 124); ctx.textAlign = 'left';
  });

  // ----- Faits : grille asymétrique -----
  const list = (named ? f.named : f.anon).slice(), byBig = list.filter(x => x.big), order = [];
  const take = pref => { const x = pref.find(y => !order.includes(y)) || list.find(y => !order.includes(y)); if (x) order.push(x); };
  take(byBig); take(byBig); list.forEach(x => { if (!order.includes(x)) order.push(x); });
  const rows = [], N = order.length;
  if (N === 1) rows.push([['hero', 1]]);
  else if (N) { rows.push([['hero', .64], ['side', .36]]); let i = 2; while (i < N) { if (N - i === 1) { rows.push([['wide', 1]]); i++; } else { rows.push(rows.length % 2 ? [['tint', .5], ['plain', .5]] : [['plain', .5], ['tint', .5]]); i += 2; } } }
  const ST = {
    hero: { bg: A, num: '#FFFFFF', txt: '#FFFFFF', ns: 176, fs: 42 }, side: { bg: C.dark, num: C.lite, txt: '#FFFFFF', ns: 100, fs: 34 },
    tint: { bg: C.tint, num: C.acc, txt: C.fg, ns: 96, fs: 36 }, plain: { bg: C.surf, num: C.acc, txt: C.fg, ns: 96, fs: 36 }, wide: { bg: C.surf, num: C.acc, txt: C.fg, ns: 120, fs: 37 }
  };
  const PAD = 36, top0 = sy + sh + G, curveH = f.curve.length ? 224 : 0, bottom0 = 1742 - (curveH ? curveH + G : 0);
  // Mesure d'un bloc : hauteur voulue pour un fait, à l'échelle k.
  const plan = (x, st, w, k) => {
    const s = ST[st], wide = st === 'wide' && x.big, nw = wide ? 270 : w - 2 * PAD;
    const ns = x.big ? fitSize(x.big, disp, nw, Math.round(s.ns * k), 40) : 0, fs = Math.round(s.fs * k * (x.big ? 1 : 1.14)), lh = Math.round(fs * 1.27);
    ctx.font = disp(ns || 40); const bw = wide ? Math.max(150, ctx.measureText(x.big).width + 48) : 0;
    ctx.font = `600 ${fs}px ${FB}`; const tw = w - 2 * PAD - bw, ls = fWrap(ctx, fGlue(x.t), tw).slice(0, 4);
    const head = x.big ? (wide ? 0 : ns * .8 + 22) : 96;
    return { x, st, ns, fs, lh, ls, wide, h: Math.max(wide ? ns * .8 + 2 * PAD : 0, 2 * PAD + head + ls.length * lh) };
  };
  let k = 1, laid;
  for (; k >= .7; k -= .05) {
    let i = 0; laid = rows.map(r => { const cellsR = r.map(([st, p]) => plan(order[i++], st, cw * p - (r.length > 1 ? G / 2 : 0), k)); return { cells: cellsR, h: Math.max(...cellsR.map(c => Math.max(c.h, c.st === 'hero' ? 290 : c.st === 'side' ? 290 : 190))) }; });
    if (laid.reduce((a, r) => a + r.h, 0) + G * (laid.length - 1) <= bottom0 - top0) break;
  }
  while (laid.length && laid.reduce((a, r) => a + r.h, 0) + G * (laid.length - 1) > bottom0 - top0) laid.pop();
  const used = laid.reduce((a, r) => a + r.h, 0) + G * Math.max(0, laid.length - 1), extra = bottom0 - top0 - used;
  const grow = laid.length ? Math.min(110, extra / laid.length) : 0;
  let y = top0 + Math.max(0, (extra - grow * laid.length) / 2);
  /* Les rangées ont leur hauteur : les phrases grossissent pour remplir leur bloc (4 lignes au plus),
     à la même taille dans les blocs d'une même rangée. */
  const cellW = (r, c) => r.cells.length > 1 ? (c.st === 'hero' ? cw * .64 : c.st === 'side' ? cw * .36 : cw * .5) - G / 2 : cw;
  const fits = (c, w, h, fs) => {
    const lh = Math.round(fs * 1.24); ctx.font = disp(c.ns || 40);
    const bw = c.wide ? Math.max(150, ctx.measureText(c.x.big).width + 48) : 0, head = c.wide ? 0 : c.x.big ? c.ns * .8 + 26 : 96;
    ctx.font = `600 ${fs}px ${FB}`; const ls = fWrap(ctx, fGlue(c.x.t), w - 2 * PAD - bw);
    return ls.length <= 4 && ls.every(l => ctx.measureText(l).width <= w - 2 * PAD - bw) && head + ls.length * lh <= h - 2 * PAD ? { ls, lh } : null;
  };
  laid.forEach(r => {
    r.h += grow;
    /* Bloc pleine largeur : il grossit sans passer à une ligne de plus (une phrase coupée en deux paraît étrange en grand). */
    const best = r.cells.map(c => { const w = cellW(r, c); let fs = c.fs; for (let t = c.fs + 2; t <= (c.wide ? 44 : 52); t += 2) { const x = fits(c, w, r.h, t); if (x && (!c.wide || x.ls.length <= c.ls.length)) fs = t; else break; } return fs; });
    const fs = Math.min(...best);
    r.cells.forEach(c => { const w = cellW(r, c), x = fits(c, w, r.h, fs); if (x && fs >= c.fs) Object.assign(c, { fs, ls: x.ls, lh: x.lh }); });
  });
  laid.forEach(r => {
    let x = M;
    r.cells.forEach(c => {
      const s = ST[c.st], w = cellW(r, c);
      box(x, y, w, r.h, 34, s.bg);
      if (c.wide) {
        ctx.font = disp(c.ns); ctx.fillStyle = s.num; ctx.fillText(c.x.big, x + PAD, y + r.h / 2 + c.ns * .36);
        const tx = x + PAD + Math.max(150, ctx.measureText(c.x.big).width + 48);
        ctx.font = `600 ${c.fs}px ${FB}`; ctx.fillStyle = s.txt; const ty0 = y + (r.h - c.ls.length * c.lh) / 2 + c.fs * .95;
        c.ls.forEach((l, j) => ctx.fillText(l, tx, ty0 + j * c.lh));
      } else {
        let yy = y + PAD;
        if (c.x.big) { ctx.font = disp(c.ns); ctx.fillStyle = s.num; ctx.fillText(c.x.big, x + PAD - 2, yy + c.ns * .8); }
        else sparkle(x + PAD + 26, yy + 26, 26, s.num);
        // Texte calé en bas du bloc : le chiffre en haut, la phrase en bas, comme une carte.
        ctx.font = `600 ${c.fs}px ${FB}`; ctx.fillStyle = s.txt;
        const tb = y + r.h - PAD - (c.ls.length - 1) * c.lh - c.fs * .25;
        c.ls.forEach((l, j) => ctx.fillText(l, x + PAD, tb + j * c.lh));
      }
      x += w + G;
    });
    y += r.h + G;
  });

  // ----- Courbe de la soirée (dès 2 h de service) -----
  if (curveH) {
    const by = 1742 - curveH; box(M, by, cw, curveH, 34, C.surf);
    ctx.font = `700 24px ${FB}`; ctx.fillStyle = C.muted; ctx.fillText(f.kind === 'year' ? 'COCKTAILS PAR MOIS' : 'VERRES PAR DEMI-HEURE', M + PAD, by + PAD + 18);
    const n = f.curve.length, mx = Math.max(...f.curve, 1), x0 = M + PAD, x1 = M + cw - PAD, y0 = by + 92, y1 = by + curveH - 62;
    const px = i => x0 + (n > 1 ? i * (x1 - x0) / (n - 1) : (x1 - x0) / 2), py = v => y1 - v / mx * (y1 - y0);
    ctx.beginPath(); ctx.moveTo(px(0), y1); f.curve.forEach((v, i) => ctx.lineTo(px(i), py(v))); ctx.lineTo(px(n - 1), y1); ctx.closePath(); ctx.fillStyle = C.tint; ctx.fill();
    ctx.beginPath(); f.curve.forEach((v, i) => i ? ctx.lineTo(px(i), py(v)) : ctx.moveTo(px(i), py(v))); ctx.strokeStyle = C.acc; ctx.lineWidth = 6; ctx.lineJoin = 'round'; ctx.stroke();
    const pk = f.curve.indexOf(mx), lbl = f.kind === 'year' ? `Pointe en ${MOIS[pk]}` : `Pointe à ${pHM(new Date((f.start + pk * 1800) * 1000))}`;
    ctx.fillStyle = C.acc; ctx.beginPath(); ctx.arc(px(pk), py(mx), 10, 0, Math.PI * 2); ctx.fill();
    ctx.font = `700 26px ${FB}`; const lw = ctx.measureText(lbl).width, lx = Math.min(x1 - lw, Math.max(x0 + 330, px(pk) + 18));
    ctx.fillText(lbl, lx, y0 - 16); // au-dessus de la courbe, à droite du titre du bloc
    const [ta, tb] = f.kind === 'year' ? ['Janvier', 'Décembre'] : [pHM(new Date(f.start * 1000)), pHM(new Date(f.end * 1000))];
    ctx.font = `600 23px ${FB}`; ctx.fillStyle = C.muted; ctx.fillText(ta, x0, y1 + 40);
    ctx.textAlign = 'right'; ctx.fillText(tb, x1, y1 + 40); ctx.textAlign = 'left';
  }

  // ----- Pied : marque, adresse, mentions -----
  const fy = 1822;
  ctx.save(); ctx.translate(M, fy - 37); ctx.scale(1.9, 1.9); ctx.strokeStyle = C.fg; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.stroke(new Path2D('M3 5h18L12 15z')); ctx.stroke(new Path2D('M12 15v6M8 21h8')); ctx.restore();
  ctx.font = `600 46px ${FZ}`; ctx.fillStyle = C.fg; ctx.fillText('Zeste', M + 56, fy);
  const site = (location.host + location.pathname).replace(/(index\.html)?$/, '').replace(/\/$/, '');
  ctx.font = `600 26px ${FB}`; ctx.fillStyle = C.muted; ctx.textAlign = 'right'; ctx.fillText(fitText(ctx, site, cw - 260), W - M, fy - 3); ctx.textAlign = 'left';
  const vol = f.est && laid.some(r => r.cells.some(c => ['spirit', 'duel', 'citrus'].includes(c.x.k)));
  ctx.font = `400 21px ${FB}`;
  ctx.fillText("L'abus d'alcool est dangereux pour la santé. À consommer avec modération.", M, fy + 46);
  if (vol) ctx.fillText('Volumes estimés d\'après les recettes.', M, fy + 76);
  return cv;
}

/* ---------- fenêtre de la fiche : aperçu, prénoms oui ou non, partage ---------- */
const FICHE = { f: null, named: false, dark: null, n: 0 };
/* Thème de la fiche : celui de l'appli (réglage, sinon le système), tant que le choix n'est pas changé dans la fenêtre. */
const appDark = () => { const t = document.documentElement.dataset.theme; return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; };
async function openFiche(f) {
  if (!f) return;
  closeShare(); FICHE.f = f; const dark = FICHE.dark == null ? appDark() : FICHE.dark;
  const p = $('#share'), n = ++FICHE.n;
  const yr = f.kind === 'year', ttl = yr ? 'Mon année Zeste ' + f.year : 'La soirée en chiffres';
  p.querySelector('.share-in').innerHTML = `<p class="crop-t" id="share-t">${esc(ttl)}</p>
    <div class="share-prev fiche" id="share-prev"><span class="hint">Préparation de la fiche…</span></div>
    ${yr ? '<p class="hint">Faits tirés du carnet : rien n\'est publié sans passer par « Partager ».</p>' : `<div class="pset"><span>Prénoms des invités</span><div class="seg mini">${[['0', 'Non'], ['1', 'Oui']].map(([v, l]) => `<button data-act="fiche-named" data-v="${v}" class="${(FICHE.named ? '1' : '0') === v ? 'on' : ''}" aria-pressed="${(FICHE.named ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
    <p class="hint">${FICHE.named ? 'Avec les prénoms : pour le groupe de la soirée.' : 'Sans prénoms : pour une story publique.'}</p>`}
    <div class="pset"><span>Thème</span><div class="seg mini">${[['0', 'Clair'], ['1', 'Sombre']].map(([v, l]) => `<button data-act="fiche-dark" data-v="${v}" class="${(dark ? '1' : '0') === v ? 'on' : ''}" aria-pressed="${(dark ? '1' : '0') === v}">${l}</button>`).join('')}</div></div>
    <div class="share-btns"><button class="btn primary" data-act="share-img" disabled>Partager la fiche</button><button class="btn ghost" data-act="share-close">Fermer</button></div>`;
  p.hidden = false; lockScroll();
  const btn = p.querySelector('[data-act="share-img"]');
  try {
    const cv = await ficheDraw(f, FICHE.named, dark), blob = await new Promise(res => cv.toBlob(res, 'image/jpeg', .92));
    if (FICHE.n !== n || p.hidden) return;
    if (!blob) throw new Error('image');
    if (SHARE.url) URL.revokeObjectURL(SHARE.url);
    const day = new Date((f.day || f.start) * 1000).toISOString().slice(0, 10);
    SHARE.file = new File([blob], yr ? `zeste-annee-${f.year}.jpg` : `zeste-soiree-${day}.jpg`, { type: 'image/jpeg' }); SHARE.url = URL.createObjectURL(blob);
    $('#share-prev').innerHTML = `<img src="${SHARE.url}" alt="${esc(yr ? ttl : 'La soirée en chiffres, ' + (f.title || 'chez ' + f.host))}">`;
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
    v: FICHE_V, id: f.id, at: num(f.at), host: pStr(f.host, 20), title: pStr(f.title, 40), start: num(f.start), end: num(f.end) || num(f.start), day: num(f.day) || num(f.start),
    guests: Math.max(0, Math.round(num(f.guests))), glasses: Math.max(0, Math.round(num(f.glasses))), kinds: Math.max(0, Math.round(num(f.kinds))), accent: hex(f.accent) ? f.accent : '#8A2F6E',
    ribbon: pArr(f.ribbon).filter(hex).slice(0, 72), curve: pArr(f.curve).slice(0, 400).map(x => Math.max(0, num(x))),
    named: facts(f.named), anon: facts(f.anon), est: !!f.est
  };
}
/* Journal reçu à la fin de la party (chez l'hôte) : fiche calculée une fois, puis ouverte d'elle-même la première fois. */
/* Un seul appel à la fois : le journal peut arriver par deux chemins presque en même temps (écran rouvert, interrogation). */
function partyFicheReady() {
  if (!PT.ficheBusy) PT.ficheBusy = ficheReadyOnce().finally(() => { PT.ficheBusy = null; });
  return PT.ficheBusy;
}
async function ficheReadyOnce() {
  const R = PT.recap; if (!R || R.st !== 'ok' || R.live) return;
  partyStatsKeep(R); // bilan de glace et d'agrumes, pour le repère des prochaines parties (glace.js)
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
