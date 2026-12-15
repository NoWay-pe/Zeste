/* Zeste : mode préparation. La recette en plein écran, lisible à distance derrière le bar, écran allumé tant qu'elle est ouverte.
   En tête : le verre, la glace, le nombre de verres (le même + / − que la fiche) et les ingrédients, avec les quantités
   déjà ajustées au verre de Ma verrerie. Puis les étapes, toutes à la suite : toucher une étape la valide et met la suivante
   en évidence ; sous chaque étape, les quantités des ingrédients qu'elle cite. Rien n'est enregistré : l'avancement s'efface à la fermeture.
   Sert aussi pour les préparations maison (sirops, infusions). */
'use strict';

const MK = { cur: 0, wake: null, asking: false };
const mkType = kind => kind === 'p' ? 'pmake' : 'make';
const mkObj = (kind, id) => kind === 'p' ? S.preps.find(x => x.id === id) : S.recipes.find(x => x.id === id);

/* Les mots trop courants ne suffisent pas à reconnaître un ingrédient dans une étape (« sirop », « jus », « eau »…). */
const MK_VAGUE = new Set(['sirop', 'jus', 'eau', 'vin', 'creme', 'liqueur', 'sucre', 'biere', 'lait', 'the', 'cafe', 'glace', 'feuilles', 'feuille', 'zeste', 'tranche', 'rondelle', 'quartier', 'blanc', 'rouge', 'sec', 'doux']);
/* Façons de nommer un ingrédient dans une étape : son nom, son groupe de substitution, sa sorte de spiritueux (« le rhum »,
   « le whisky »), et le premier mot parlant de son nom (« vermouth » pour « Vermouth rouge »). Un mot trop courant
   (« sirop », « jus ») ne compte que s'il désigne un seul ingrédient de la recette (« le sirop » quand il n'y en a qu'un). */
const mkClean = t => norm(String(t || '').replace(/\(.*?\)/g, '')).replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim();
function mkTerms(rows) {
  const first = rows.map(row => { const i = S.ings[row.id] || {}; return mkClean(i.name).split(/[\s'-]+/)[0] || ''; });
  return rows.map((row, j) => {
    const i = S.ings[row.id] || {}, name = mkClean(i.name), out = new Set([name, mkClean(i.cat)]);
    const w = name.split(/[\s'-]+/).find(x => x.length >= 4 && !MK_VAGUE.has(x)); if (w) out.add(w);
    if (first[j].length >= 3 && first.filter(x => x === first[j]).length === 1) out.add(first[j]);
    if (i.fam === 'Spiritueux' && i.sub) mkClean(i.sub).split(/\s*&\s*/).forEach(x => { if (x.length >= 3 && x !== 'autres') out.add(x); });
    return [...out].filter(t => t.length >= 3);
  });
}
const MK_CUT = /\b(demi-)?(zestes?|rondelles?|tranches?|quartiers?|ecorces?|twists?|spirales?|lamelles?|morceaux?|cerises?|fruits?) (de |d')[a-z]+( (vert|jaune|sanguine|rose)\b)?/g;
const mkHas = (txt, term) => new RegExp(`(^|[^a-z0-9])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?([^a-z0-9]|$)`).test(txt);
/* Ingrédients cités par une étape. « Tous les ingrédients » : tous, sauf ceux qui viennent après « sauf » / « excepté »
   et ceux servis « à compléter » ou facultatifs. Pour un ingrédient versé (mL, cL), les découpes de garniture sont ignorées :
   « décorer d'un zeste de citron » ne parle pas du jus de citron. */
function mkUsed(rows, terms, t) {
  const n = mkClean(t), cut = n.replace(MK_CUT, ' '), m = /\b(tous|l'ensemble des|les autres) (les )?ingredients\b(.*)/.exec(n);
  const has = (txt, j) => terms[j].some(w => mkHas(txt, w)), poured = row => row.unit === 'ml' || row.unit === 'cl';
  if (m) {
    const ex = /\b(sauf|excepte|hormis|a part)\b(.*)/.exec(m[3]), exTxt = ex ? ex[2] : '';
    return rows.filter((row, j) => row.unit !== 'à compléter' && !row.opt && !(exTxt && has(exTxt, j)));
  }
  return rows.filter((row, j) => has(poured(row) ? cut : n, j));
}
/* Durées citées dans une étape (« 20 min », « 2 heures »), mises en évidence : chacun lance son minuteur. */
const mkStepHTML = t => esc(t).replace(/(\d+(?:[,.]\d+)?(?:\s?(?:à|-|–)\s?\d+(?:[,.]\d+)?)?\s?(?:min(?:utes?)?|h(?:eures?)?|s(?:econdes?)?|jours?|semaines?)\b)/g, '<b class="mk-dur">$1</b>');

function openMake(kind, id, keep) {
  const sh = $('#sheet'), st = keep ? sh.scrollTop : 0, o = mkObj(kind, id);
  if (!o) { closeSheet(); return; }
  if (!keep) keepSheetScroll();
  if (!keep) MK.cur = 0; // l'avancement ne survit pas à la fermeture
  sheetState = { type: mkType(kind), id };
  const fit = kind === 'r' ? fitOf(o) : null, rows = fit ? fit.rows : o.ings, k = servK(o), cfg = servCfg(o), amt = servAmt(o);
  const a = analyze(o, ownedSet()), steps = (o.steps || []).filter(s => String(s).trim()).map(zZ), cur = Math.min(MK.cur, steps.length);
  /* En tête : verre et glace (recette) ou volume obtenu (préparation maison), bord du verre et garniture. */
  const facts = [];
  if (kind === 'r') {
    if (batchBase(o)) facts.push(fit.g && fit.state === 'von' ? `${fit.g.name} · ${mlTxt(fit.g.ml)}` : o.glass || '');
    else facts.push(fit.g && fit.state === 'on' ? `${fit.g.name} · ${mlTxt(fit.g.ml)}` : o.glass || '', iceLabel(fit.ice || iceOf(o)));
    if (o.rim) facts.push('Bord : ' + rimLabel(o.rim));
    const gl = garnLabel(o); if (gl) facts.push('Garniture : ' + gl);
  } else if (o.makes && S.ings[o.makes]) facts.push('Donne : ' + S.ings[o.makes].name);
  const ingHTML = rows.map((row, i) => {
    const s = a.rows[i], note = s.st === 'sub' ? `<small class="mk-sub">À remplacer par ${esc(ingName(s.by))}</small>` : s.st === 'miss' ? '<small class="mk-miss">Manquant</small>' : s.st === 'home' ? '<small>Préparation maison</small>' : row.opt ? '<small>Facultatif</small>' : '';
    return `<li class="${s.st}"><span class="mk-q">${esc(fmtQty(row, k))}</span><span class="mk-n">${esc(rowName(row))}${note}</span></li>`;
  }).join('');
  /* Sous chaque étape, les quantités des ingrédients qu'elle cite, pour ne pas remonter à la liste. */
  const terms = mkTerms(rows);
  const stepsHTML = steps.map((t, i) => {
    const used = mkUsed(rows, terms, t);
    /* Un ingrédient remplacé (absent du bar, substitut présent) apparaît sous le nom du substitut, comme dans la liste. */
    const nm = row => { const x = a.rows[rows.indexOf(row)]; return x && x.st === 'sub' ? (row.unit === ZEST ? zDe(ingName(x.by)) : ingName(x.by)) : rowName(row); };
    const q = used.length ? `<span class="mk-uses">${used.map(row => `<span><b>${esc(fmtQty(row, k))}</b> ${esc(nm(row))}</span>`).join('')}</span>` : '';
    const state = i < cur ? 'done' : i === cur ? 'now' : '';
    return `<li class="${state}"><button type="button" class="mk-step" data-act="make-step" data-v="${i}" aria-pressed="${i < cur}"${i === cur ? ' aria-current="step"' : ''}><span class="mk-num" aria-hidden="true">${i < cur ? '✓' : i + 1}</span><span class="mk-t">${mkStepHTML(t)}${q}</span></button></li>`;
  }).join('');
  /* Pendant une party, chez l'hôte : « Servi » marque le verre (et les envies) sans repasser par la liste. */
  const serve = kind === 'r' && hostLive() && PT.host.code && !partyLens();
  const done = steps.length && cur >= steps.length;
  sh.innerHTML = `
  <div class="sheet-bar"><div class="sheet-bar-in"><button class="btn ghost" data-act="back">‹ ${kind === 'p' ? 'Préparation' : 'Fiche'}</button><span class="grow"></span><span class="mk-prog mono" aria-live="polite">${steps.length ? `${cur}/${steps.length}` : ''}</span></div></div>
  <div class="sheet-body"><article class="inner wide make" style="--c:${kind === 'p' ? prepColor(o) : okColor(o.color)}">
    <header class="mk-head"><p class="eyebrow"><span class="orig">Mode préparation</span></p><h1>${esc(o.name)}</h1>
      ${facts.filter(Boolean).length ? `<p class="mk-facts">${facts.filter(Boolean).map(f => `<span>${esc(f)}</span>`).join('')}</p>` : ''}</header>
    <section class="mk-ings" aria-label="Ingrédients">
      <div class="mk-serv">${kind === 'p' ? stepperHTML('make-serv', o, amt, 'Volume') : stepperHTML('make-serv', o, amt, cfg.vol ? 'Volume' : 'Nombre de verres')}</div>
      <ul class="mk-list">${ingHTML}</ul>
    </section>
    <section class="mk-steps" aria-label="Étapes">
      ${steps.length ? `<p class="hint">${tapVerb()} une étape une fois faite.</p><ol class="mk-ol">${stepsHTML}</ol>` : '<p class="hint">Aucune étape renseignée pour cette recette.</p>'}
      <div class="mk-end${done ? ' ready' : ''}">${serve ? `<button class="btn primary big" data-act="make-serve" data-id="${esc(o.id)}">Servi</button><button class="btn big" data-act="make-done">Terminé</button><p class="hint">« Servi » marque le verre pour la party : pour qui, et combien.</p>` : `<button class="btn primary big" data-act="make-done">Terminé</button>`}</div>
    </section>
  </article></div>`;
  showSheet(); sh.scrollTop = st;
  if (!keep) pushNav();
  makeWake(true);
}

/* Écran allumé pendant la préparation (Wake Lock, si le navigateur le permet). Le navigateur le rend quand l'appli passe
   en arrière-plan : il est redemandé au retour, tant que le mode préparation est ouvert. */
const makeOpen = () => !!(sheetState && (sheetState.type === 'make' || sheetState.type === 'pmake'));
async function makeWake(on) {
  if (!('wakeLock' in navigator)) return;
  if (!on) { if (MK.wake) { const w = MK.wake; MK.wake = null; w.release().catch(() => { }); } return; }
  if (MK.wake || MK.asking || document.visibilityState !== 'visible') return;
  MK.asking = true; // une seule demande à la fois : chaque nouvel affichage de l'écran rappelle makeWake
  try { const w = await navigator.wakeLock.request('screen'); if (!makeOpen() || MK.wake) { w.release().catch(() => { }); return; } MK.wake = w; w.addEventListener('release', () => { if (MK.wake === w) MK.wake = null; }); } catch (e) { }
  finally { MK.asking = false; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && makeOpen()) makeWake(true); });

/* Étape touchée : faite (avec toutes celles d'avant) ; une étape déjà faite redevient l'étape en cours. */
function makeStep(i) {
  if (!makeOpen()) return;
  MK.cur = i < MK.cur ? i : i + 1;
  openMake(sheetState.type === 'pmake' ? 'p' : 'r', sheetState.id, true);
  const now = $('#sheet .mk-ol li.now') || $('#sheet .mk-end');
  if (now) { const r = now.getBoundingClientRect(); if (r.bottom > window.innerHeight - 24 || r.top < 80) now.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
}
function makeAct(a, b) {
  if (!makeOpen()) return false;
  const kind = sheetState.type === 'pmake' ? 'p' : 'r', o = mkObj(kind, sheetState.id);
  switch (a) {
    case 'make-serv': { if (!o) return true; const c = servCfg(o); UI.serv[o.id] = clampServ(c, servAmt(o) + (+b.dataset.v) * c.step); openMake(kind, o.id, true); return true; }
    case 'make-step': makeStep(+b.dataset.v); return true;
    /* « Terminé » : la recette entre au carnet (message avec Annuler). « Servi », pendant une party, ne l'y met pas : le verre est pour un invité. */
    case 'make-done': makeWake(false); closeSheet(); if (kind === 'r' && o) carnetAdd(o); return true;
    case 'make-serve': if (o) { openPourPick(o.id); if (PT.pour) PT.pour.after = 'make'; } return true;
  }
  return false;
}
/* Au clavier (ordinateur) : Espace ou → valide l'étape en cours, ← revient d'une étape. */
document.addEventListener('keydown', e => {
  if (!makeOpen() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !$('#pick').hidden || !$('#share').hidden) return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  if (e.target.closest && e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return; // le bouton fait son travail
  const n = document.querySelectorAll("#sheet .mk-ol li").length;
  if ((e.key === ' ' || e.key === 'ArrowRight') && MK.cur < n) { e.preventDefault(); makeStep(MK.cur); }
  else if (e.key === 'ArrowLeft' && MK.cur > 0) { e.preventDefault(); makeStep(MK.cur - 1); }
});
