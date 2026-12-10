/* Zeste : recettes proches (« Dans le même esprit » sur la fiche, « Pour vous » sur l'accueil).
   Tout se calcule sur l'appareil, à partir de ce que l'appli sait déjà de chaque recette :
   - le profil de goût (sucré, acide, amer, astringent, force) : environ la moitié de la ressemblance ;
   - les ingrédients en commun, pondérés par leur rareté (le citron et le sirop de sucre, partout, comptent peu ;
     le Campari et le vermouth rouge rapprochent vraiment un Negroni d'un Boulevardier) ;
   - l'alcool de base (gin, rhum… ; sans alcool d'un côté et alcool de l'autre éloigne) ;
   - les moods en commun et la méthode, qui départagent le reste.
   Une recette sans profil de goût se rabat sur le reste, avec les mêmes proportions entre eux. */
'use strict';

const NEAR = { min: .5, floor: .4, gap: .15, fiche: 8, home: 14, perSeed: 4, seedMin: 4, lowMax: 2 };
/* Poids des cinq composantes (leur somme vaut 1). */
const NEAR_W = { taste: .45, ings: .25, base: .15, tags: .1, method: .05 };

/* Caractéristiques d'une recette, gardées tant que la recette (l'objet) ne change pas. */
const nearCache = new WeakMap();
function nearFeat(r) {
  let f = nearCache.get(r); if (f) return f;
  const fl = r.flavor || {}, keys = TASTE.map(([k]) => k).filter(k => fl[k] != null && fl[k] !== '' && Number.isFinite(+fl[k]));
  const ings = new Set(), alc = new Map();
  (r.ings || []).forEach(row => {
    if (row.opt || STAPLES.includes(row.id)) return;
    const i = S.ings[row.id];
    /* Le groupe de substitution réunit les équivalents (gin London dry et gin Plymouth) ; à défaut, l'ingrédient lui-même. */
    ings.add(i && i.cat ? 'c:' + norm(i.cat) : 'i:' + row.id);
    /* Alcool pur apporté par l'ingrédient (« à compléter » : environ 90 mL), regroupé par sorte : gin, rhum… ou vin rouge, vermouth. */
    if (!i || !(+i.abv > 0)) return;
    const ml = row.unit === 'à compléter' ? 90 : (ML[row.unit] != null ? qMid(row) * ML[row.unit] : 0);
    const key = i.fam === 'Spiritueux' ? (i.sub || i.cat || row.id) : norm(i.cat || i.name);
    alc.set(key, (alc.get(key) || 0) + ml * i.abv / 100);
  });
  /* L'alcool de base : ce qui apporte au moins 30 % de l'alcool (le vin rouge de la sangria, pas son trait de brandy). */
  const tot = [...alc.values()].reduce((a, b) => a + b, 0), base = new Set([...alc].filter(([, v]) => tot && v >= tot * .3).map(([k]) => k));
  const na = isNA(r);
  if (!base.size) base.add('(sans alcool)');
  f = { na, hot: (r.tags || []).includes('Chaud'), taste: keys.length >= 3 ? Object.fromEntries(keys.map(k => [k, +fl[k]])) : null, ings, base, tags: new Set(r.tags || []), method: r.method || '' };
  nearCache.set(r, f);
  return f;
}
/* Rareté de chaque ingrédient dans l'ensemble des recettes (idf) : un ingrédient présent partout ne rapproche rien. */
function nearIdf(pool) {
  const df = new Map(), n = pool.length || 1;
  pool.forEach(r => nearFeat(r).ings.forEach(k => df.set(k, (df.get(k) || 0) + 1)));
  const w = new Map(); df.forEach((d, k) => w.set(k, Math.log(1 + n / d)));
  return w;
}
const jacc = (a, b) => { if (!a.size && !b.size) return 1; let i = 0; a.forEach(x => { if (b.has(x)) i++; }); return i / (a.size + b.size - i); };
/* Ressemblance de deux recettes, de 0 à 1. */
function nearSim(a, b, idf) {
  const A = nearFeat(a), B = nearFeat(b);
  let taste = null;
  if (A.taste && B.taste) {
    const ks = Object.keys(A.taste).filter(k => k in B.taste);
    /* Un écart moyen de 2,5 points (sur 5) ou plus ne ressemble plus du tout. */
    if (ks.length >= 3) taste = Math.max(0, 1 - ks.reduce((s, k) => s + Math.abs(A.taste[k] - B.taste[k]), 0) / ks.length / 2.5);
  }
  let inter = 0, union = 0;
  new Set([...A.ings, ...B.ings]).forEach(k => { const w = idf.get(k) || 1; union += w; if (A.ings.has(k) && B.ings.has(k)) inter += w; });
  const parts = { ings: union ? inter / union : 0, base: jacc(A.base, B.base), tags: jacc(A.tags, B.tags), method: A.method && A.method === B.method ? 1 : 0 };
  const rest = 1 - NEAR_W.taste, sum = taste == null ? Object.keys(parts).reduce((s, k) => s + parts[k] * NEAR_W[k] / rest, 0)
    : taste * NEAR_W.taste + Object.keys(parts).reduce((s, k) => s + parts[k] * NEAR_W[k], 0);
  /* Une boisson chaude ne remplace pas une boisson froide ; le sans alcool reste proche du sans alcool. */
  return sum * (A.hot !== B.hot ? .7 : 1) * (A.na !== B.na ? .85 : 1);
}
/* Recettes proposées : jamais une version personnelle (« Ma version ») ni une recette en double de l'hôte. */
const nearPool = () => S.recipes.filter(r => !r.ver);
const nearOk = (a, own) => { const x = analyze(a, own); return !x.miss.length; };

/* « Dans le même esprit » : les recettes les plus proches de r, hors elle-même, sa version, son original
   et ses variantes (déjà affichées à part sur la fiche). À ressemblance égale, ce qui est réalisable passe devant. */
function nearTo(r, max) {
  const pool = nearPool(), idf = nearIdf(pool), own = ownedSet(), skip = new Set([r.id]);
  [myVersionOf(r), parentOf(r), ...allVariantsOf(r)].forEach(x => { if (x) skip.add(x.id); });
  if (r.ver && r.parent) skip.add(r.parent);
  const all = pool.filter(x => !skip.has(x.id)).map(x => ({ r: x, s: nearSim(r, x, idf) }));
  /* Seuil : 0,5 en général ; pour une recette isolée (vin chaud, sangria), les plus proches jusqu'à 0,4,
     sans s'éloigner de plus de 0,15 de la plus proche. */
  const best = all.reduce((m, o) => Math.max(m, o.s), 0), min = Math.max(NEAR.floor, Math.min(NEAR.min, best - NEAR.gap));
  return all.filter(o => o.s >= min)
    .map(o => ({ ...o, k: o.s + (nearOk(o.r, own) ? .03 : 0) }))
    .sort((a, b) => b.k - a.k || a.r.name.localeCompare(b.r.name, 'fr'))
    .slice(0, max || NEAR.fiche).map(o => o.r);
}
function nearHTML(r) {
  const list = nearTo(r); if (!list.length) return '';
  const own = ownedSet();
  return `<section class="sec near"><div class="shead"><h2>Dans le même esprit</h2></div><p class="hint">D'après le goût, l'alcool de base et les ingrédients.</p><div class="rgrid">${list.map(x => rcardHTML(x, own)).join('')}</div></section>`;
}

/* « Pour vous » : à partir des recettes notées 4 ★ et plus, leurs voisines pas encore notées.
   Une recette notée 1 ou 2 ★ éloigne ses voisines (le score baisse, sans les écarter tout à fait :
   on peut aimer une recette très proche d'une recette détestée, si c'est un seul ingrédient qui ne plaisait pas).
   Chaque carte dit de quelle recette elle vient ; au plus 4 cartes par recette d'origine quand il y en a plusieurs. */
function forYou(max) {
  const rt = S.ratings || {}, pool = nearPool();
  const seeds = S.recipes.filter(r => rt[r.id] >= NEAR.seedMin), low = S.recipes.filter(r => rt[r.id] > 0 && rt[r.id] <= NEAR.lowMax);
  if (!seeds.length) return [];
  const idf = nearIdf(pool), own = ownedSet(), seen = new Set(seeds.map(r => r.id));
  /* Une recette dont l'utilisateur a déjà fait sa version, ou déjà notée, n'est plus une découverte. */
  S.recipes.forEach(r => { if (r.ver && r.parent) seen.add(r.parent); if (rt[r.id]) seen.add(r.id); });
  const out = [];
  pool.forEach(x => {
    if (seen.has(x.id)) return;
    let best = 0, from = null, bad = 0;
    seeds.forEach(sd => { const s = nearSim(sd, x, idf) * (rt[sd.id] >= 5 ? 1 : .94); if (s > best) { best = s; from = sd; } });
    low.forEach(l => { bad = Math.max(bad, nearSim(l, x, idf)); });
    const s = best - .35 * Math.max(0, bad - .4);
    if (from && s >= NEAR.min) out.push({ r: x, from, s, k: s + (nearOk(x, own) ? .03 : 0) });
  });
  out.sort((a, b) => b.k - a.k || a.r.name.localeCompare(b.r.name, 'fr'));
  const per = new Map(), cap = seeds.length > 1 ? NEAR.perSeed : Infinity, res = [];
  for (const o of out) {
    const n = per.get(o.from.id) || 0; if (n >= cap) continue;
    per.set(o.from.id, n + 1); res.push(o); if (res.length >= (max || NEAR.home)) break;
  }
  return res;
}
/* « Proche de Negroni », « Proche d'Americano » : sans article, le genre des noms de cocktails variant. */
const nearFrom = n => (/^[aeiouy]/.test(norm(n)) ? "Proche d'" : 'Proche de ') + n;
