/* Zeste : anti-gaspi du bar. Ce qui s'abîme reçoit une date, et Zeste prévient avant qu'il soit trop tard, avec les recettes qui le finissent.
   Chargé après data.js, avant app.js : ce fichier ne définit que des fonctions (S, save, esc, ingName… viennent d'app.js).

   S.fresh : { idIngrédient: { at: 'AAAA-MM-JJ' (ouvert ou préparé le), p: idPréparation (préparé maison), ok: 'AAAA-MM-JJ' (« Encore bon » : pas de rappel avant) } }.
   Synchronisé avec les préférences du compte ; jamais montré aux invités d'une party (la lentille le remplace par un objet vide).
   Durées : KEEP (catalogue, colonne keep_days ; copie de secours KEEP_DAYS dans data.js) pour un ingrédient ouvert,
   keepDays d'une préparation maison (PREP_KEEP_DAYS pour celles du catalogue, en secours).
   Le rappel reste dans l'appli, sans notification : un petit bloc sur l'accueil et une pastille dans Mon bar.
   Il commence au dernier quart de la durée, entre 1 et 3 jours avant la fin ; « Encore bon » le repousse d'autant. */
'use strict';

let KEEP = { ...KEEP_DAYS };
/* Adresse où signaler une durée fausse ou une correction (redirection OVH vers la boîte de Noé). */
const ZESTE_CONTACT = 'contact@zeste-cocktail.fr';
/* Mise en garde : les durées sont des estimations, pas une garantie. Courte sur les fiches et l'accueil, complète dans Mentions. */
const keepWarnHTML = () => `<p class="hint keep-warn">Durées estimées, non vérifiées une à une : elles ne garantissent pas qu'un produit est encore bon. Au moindre doute (odeur, aspect, goût), ne pas le consommer. <button class="linkish" data-act="keep-about">En savoir plus</button></p>`;
const keepAboutHTML = () => `<section class="panel" id="conservation"><h2>Durées de conservation</h2>
    <p>Les rappels « À utiliser bientôt » s'appuient sur des durées de conservation estimées : des moyennes pour un produit ouvert, bien refermé et gardé au réfrigérateur (ou, pour une préparation maison, la durée indiquée dans sa recette). Elles n'ont pas été vérifiées une à une, et ne garantissent en rien qu'un produit est encore bon avant la date affichée : cela dépend du produit, de la marque, de l'hygiène et de la conservation.</p>
    <p>Au moindre doute (odeur, aspect, goût), ne pas consommer le produit. La date et les indications de l'emballage priment toujours sur celles de Zeste.</p>
    <p class="hint">Une durée qui semble fausse, ou une correction à faire ? ${ZESTE_CONTACT ? `La signaler à <a href="mailto:${esc(ZESTE_CONTACT)}">${esc(ZESTE_CONTACT)}</a>.` : 'La signaler à Zeste.'}</p></section>`;
/* Lien « En savoir plus » : la page Mentions, à la section des durées (depuis une fiche, la fiche se ferme). */
function keepAbout() {
  if (sheetState) { closeSheetRaw(); UI.view = 'about'; render(); replaceNav(); } else navView('about');
  const s = $('#conservation'); if (s) s.scrollIntoView();
}
/* Catalogue en ligne reçu : la colonne keep_days remplace la copie de secours, dès qu'elle existe (une valeur vide = jamais daté). */
function keepApply(rows) {
  const has = rows.some(i => i && Object.prototype.hasOwnProperty.call(i, 'keep_days'));
  KEEP = has ? Object.fromEntries(rows.filter(i => i && !i.retired && +i.keep_days > 0).map(i => [i.id, Math.round(+i.keep_days)])) : { ...KEEP_DAYS };
}
const KEEP_BOUGHT = ['oeuf', 'blanc-oeuf', 'jaune-oeuf']; // datés à l'achat, pas à l'ouverture
/* Durée d'une préparation maison : son champ keepDays (0 = pas de rappel), sinon celle du catalogue en secours. */
const prepKeep = p => !p ? 0 : Object.prototype.hasOwnProperty.call(p, 'keepDays') ? (+p.keepDays > 0 ? Math.round(+p.keepDays) : 0) : (PREP_KEEP_DAYS[p.id] || 0);

/* ---------- dates : jours du calendrier local, au format AAAA-MM-JJ ---------- */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = k => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k || ''); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : NaN; };
const numDay = n => new Date(n * 864e5).toISOString().slice(0, 10);
const dayLong = n => new Date(n * 864e5).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const jours = n => `${n} ${plural(n, 'jour')}`;
const freshLead = days => Math.min(3, Math.max(1, Math.round(days / 4)));

/* État d'un ingrédient daté du bar : null s'il n'est pas daté (ou plus dans le bar). st : 'ok', 'soon' (à utiliser bientôt), 'check' (date passée). */
function freshInfo(id) {
  const e = (S.fresh || {})[id]; if (!e || !S.owned.includes(id)) return null;
  const at = dayNum(e.at); if (!Number.isFinite(at)) return null;
  const p = e.p ? (S.preps || []).find(x => x.id === e.p) || null : null;
  const days = (p && prepKeep(p)) || KEEP[id] || 0, now = dayNum(dayKey()), age = Math.max(0, now - at);
  const o = { id, e, p, at, age, days, st: 'ok' };
  if (!days) return o;
  o.lead = freshLead(days); o.end = at + days; o.left = o.end - now;
  const later = e.ok && now < dayNum(e.ok);
  if (!later) o.st = o.left <= 0 ? 'check' : o.left <= o.lead ? 'soon' : 'ok';
  return o;
}
/* Ingrédients à signaler, la date passée d'abord, puis la fin la plus proche. */
function freshDue() {
  if (typeof partyLens === 'function' && partyLens()) return [];
  return Object.keys(S.fresh || {}).map(freshInfo).filter(x => x && x.st !== 'ok')
    .sort((a, b) => (a.st === 'check' ? 0 : 1) - (b.st === 'check' ? 0 : 1) || a.left - b.left || ingName(a.id).localeCompare(ingName(b.id), 'fr'));
}
const freshVerb = (x, past) => x.p ? (past ? 'préparé' : 'Préparé') : KEEP_BOUGHT.includes(x.id) ? (past ? 'acheté' : 'Acheté') : (past ? 'ouvert' : 'Ouvert');
const freshAgo = x => x.age === 0 ? "aujourd'hui" : x.age === 1 ? 'hier' : `il y a ${jours(x.age)}`;
function freshBadge(id) {
  const x = freshInfo(id); if (!x || x.st === 'ok') return '';
  return x.st === 'check' ? '<span class="fresh-b check">À vérifier</span>' : '<span class="fresh-b soon">À utiliser</span>';
}

/* ---------- changements ---------- */
/* Case du bar cochée ou décochée. Un ingrédient qui s'abîme est daté d'office, avec « Pas encore ouvert » dans le message pour annuler. */
function freshOnOwn(id, on, quiet) {
  if (partyLens()) return; // bar de l'hôte vu par un invité : rien à dater
  S.fresh = S.fresh || {};
  if (!on) { delete S.fresh[id]; return; }
  if (!KEEP[id] || S.fresh[id]) return;
  S.fresh[id] = { at: dayKey() };
  if (quiet) return;
  const bought = KEEP_BOUGHT.includes(id);
  toast(`${ingName(id)} : daté d'aujourd'hui, se garde environ ${jours(KEEP[id])}${bought ? ' au réfrigérateur' : ' une fois ouvert'}.`, { label: bought ? 'Ne pas dater' : 'Pas encore ouvert', fn: () => { delete S.fresh[id]; save(); freshRefresh(); } });
}
/* Préparation maison faite aujourd'hui : l'ingrédient obtenu entre dans le bar, daté, rattaché à la préparation (sa durée). */
function freshPrepMade(p) {
  if (!p || !p.makes || !S.ings[p.makes]) return;
  S.fresh = S.fresh || {};
  const add = !S.owned.includes(p.makes);
  if (add) S.owned = [...S.owned, p.makes];
  S.fresh[p.makes] = { at: dayKey(), p: p.id };
  save();
  toast(`${add ? `${ingName(p.makes)} ajouté au bar, d` : 'D'}até d'aujourd'hui${prepKeep(p) ? ` : à finir d'ici ${jours(prepKeep(p))}` : ''}`);
}
function freshSetDate(id, v, prep) {
  S.fresh = S.fresh || {};
  const n = dayNum(v), now = dayNum(dayKey());
  if (!v) { delete S.fresh[id]; save(); return true; }
  if (!Number.isFinite(n) || n > now || n < now - 3650) { toast("Choisir une date passée, ou celle d'aujourd'hui."); return false; }
  const e = { at: v }; const o = S.fresh[id]; if (prep) e.p = prep; else if (o && o.p) e.p = o.p;
  S.fresh[id] = e; save(); return true;
}
/* « Encore bon » : plus de rappel pendant le délai du rappel (1 à 3 jours). « Jeté » : retiré du bar, sans rien proposer d'autre. */
function freshAct(a, id) {
  const x = freshInfo(id);
  if (a === 'fresh-ok') { if (!x) return; S.fresh[id].ok = numDay(dayNum(dayKey()) + (x.lead || 1)); save(); toast(`Rappel repoussé de ${jours(x.lead || 1)}`); }
  else if (a === 'fresh-gone') {
    const was = S.fresh[id] ? clone(S.fresh[id]) : null;
    S.owned = S.owned.filter(k => k !== id); delete S.fresh[id]; save();
    toast(`${ingName(id)} retiré du bar`, { label: 'Annuler', fn: () => { if (!S.owned.includes(id)) S.owned = [...S.owned, id]; if (was) S.fresh[id] = was; save(); freshRefresh(); } });
  }
  else if (a === 'fresh-today') { if (!S.owned.includes(id)) S.owned = [...S.owned, id]; const o = S.fresh[id]; S.fresh[id] = { at: dayKey(), ...(o && o.p ? { p: o.p } : {}) }; save(); }
  else if (a === 'fresh-clear') { delete S.fresh[id]; save(); }
  else if (a === 'prep-made') { freshPrepMade((S.preps || []).find(p => p.id === id)); }
  else if (a === 'keep-about') { keepAbout(); return true; }
  else return false;
  freshRefresh();
  return true;
}
/* Après un changement : la feuille ouverte (fiche d'ingrédient ou de préparation), sinon l'écran. */
function freshRefresh() {
  if (sheetState && sheetState.type === 'ing') openIngInfo(sheetState.id, true);
  else if (sheetState && sheetState.type === 'prep') openPrep(sheetState.id, true);
  else if (!sheetState) { const y = window.scrollY; render(); window.scrollTo(0, y); }
}

/* ---------- affichage ---------- */
/* Fiche d'un ingrédient du bar : date d'ouverture, modifiable sur place, et où en est la bouteille. */
function freshIngHTML(id) {
  if (partyLens() || !S.owned.includes(id)) return '';
  const e = (S.fresh || {})[id], x = freshInfo(id);
  if (!KEEP[id] && !e) return '';
  const bought = KEEP_BOUGHT.includes(id), lbl = x && x.p ? 'Préparé le' : bought ? 'Acheté le' : 'Ouvert le';
  let line;
  if (!x) line = `Pas de date : aucun rappel. Se garde environ ${jours(KEEP[id])} ${bought ? 'au réfrigérateur' : 'une fois ouvert'}.`;
  else if (!x.days) line = `${freshVerb(x)} ${freshAgo(x)}.`;
  else if (x.st === 'check') line = `${freshVerb(x)} ${freshAgo(x)}, pour environ ${jours(x.days)} : à vérifier avant de s'en servir.`;
  else if (x.st === 'soon') line = `À utiliser bientôt : encore ${jours(x.left)}, jusqu'au ${dayLong(x.end)}.`;
  else line = `Se garde environ ${jours(x.days)}${x.p ? '' : bought ? ' au réfrigérateur' : ' une fois ouvert'} : à finir d'ici le ${dayLong(x.end)}.`;
  return `<section class="sec fresh-sec"><h2>Fraîcheur</h2>
    <div class="fresh-row"><label for="fr-at">${lbl}</label><input type="date" id="fr-at" data-fresh="${esc(id)}" value="${esc(e ? e.at : '')}" max="${dayKey()}">
      ${e && e.at === dayKey() ? '' : `<button class="btn small" data-act="fresh-today" data-id="${esc(id)}">${bought ? "Acheté aujourd'hui" : "Ouvert aujourd'hui"}</button>`}${e && !(x && x.p) ? `<button class="btn small ghost" data-act="fresh-clear" data-id="${esc(id)}">${bought ? 'Ne pas dater' : 'Pas encore ouvert'}</button>` : ''}</div>
    <p class="hint${x && x.st !== 'ok' ? ' warn' : ''}">${esc(line)}${x && x.p ? ` <button class="linkish" data-act="open-prep" data-id="${esc(x.p.id)}">${esc(x.p.name)}</button>` : ''}</p>
    ${x && x.st === 'check' ? freshBtns(id) : ''}${keepWarnHTML()}</section>`;
}
const freshBtns = id => `<div class="row-btns"><button class="btn small" data-act="fresh-ok" data-id="${esc(id)}">Encore bon</button><button class="btn small ghost danger" data-act="fresh-gone" data-id="${esc(id)}">Jeté</button></div>`;
/* Fiche d'une préparation maison : « Préparée le », qui date l'ingrédient obtenu. */
function freshPrepHTML(p) {
  if (partyLens()) return '';
  const days = prepKeep(p);
  if (!p.makes || !S.ings[p.makes]) return `<section class="sec fresh-sec o5"><h2>Préparée le</h2><p class="hint">Pour dater cette préparation, indiquer l'ingrédient obtenu (bouton Modifier).</p></section>`;
  const e = (S.fresh || {})[p.makes], mine = e && e.p === p.id && S.owned.includes(p.makes), x = mine ? freshInfo(p.makes) : null;
  if (!mine) return `<section class="sec fresh-sec o5"><h2>Préparée le</h2><div class="row-btns"><button class="btn small" data-act="prep-made" data-id="${esc(p.id)}">Préparée aujourd'hui</button></div>
    <p class="hint">${esc(`${S.owned.includes(p.makes) ? '' : `${ingName(p.makes)} entre alors dans le bar. `}${days ? `Zeste rappelle de la finir avant ${jours(days)}.` : 'Sans durée de conservation (bouton Modifier), aucun rappel.'}`)}</p>${days ? keepWarnHTML() : ''}</section>`;
  const line = !x.days ? `Préparée ${freshAgo(x)}. Sans durée de conservation (bouton Modifier), aucun rappel.`
    : x.st === 'check' ? `Préparée ${freshAgo(x)}, pour environ ${jours(x.days)} : à vérifier avant de s'en servir.`
    : x.st === 'soon' ? `À utiliser bientôt : encore ${jours(x.left)}, jusqu'au ${dayLong(x.end)}.`
    : `Se garde environ ${jours(x.days)} : à finir d'ici le ${dayLong(x.end)}.`;
  return `<section class="sec fresh-sec o5"><h2>Préparée le</h2>
    <div class="fresh-row"><input type="date" id="fr-at" aria-label="Préparée le" data-fresh="${esc(p.makes)}" data-prep="${esc(p.id)}" value="${esc(e.at)}" max="${dayKey()}">${e.at === dayKey() ? '' : `<button class="btn small" data-act="prep-made" data-id="${esc(p.id)}">Refaite aujourd'hui</button>`}</div>
    <p class="hint${x.st !== 'ok' ? ' warn' : ''}">${esc(line)}</p>${x.st === 'check' ? freshBtns(p.makes) : ''}${x.days ? keepWarnHTML() : ''}</section>`;
}
/* Accueil : un seul petit bloc, quel que soit le nombre d'ingrédients (3 lignes au plus), et une rangée de recettes qui les utilisent. */
function freshHomeHTML(an) {
  const L = freshDue(); if (!L.length) return '';
  const uses = (r, id) => r.ings.some(row => !row.opt && row.id === id);
  const line = x => {
    const t = x.st === 'check' ? `${freshVerb(x, true)} ${freshAgo(x)}, à vérifier` : `${freshVerb(x, true)} ${freshAgo(x)}, encore ${jours(x.left)}`;
    return `<li class="soon-i ${x.st}"><span class="soon-w"><button class="soon-n" data-act="ing-info" data-id="${esc(x.id)}">${esc(ingName(x.id))}</button><span class="soon-t">${esc(t)}</span></span>${x.st === 'check' ? `<span class="soon-b"><button class="btn small" data-act="fresh-ok" data-id="${esc(x.id)}">Encore bon</button><button class="btn small ghost danger" data-act="fresh-gone" data-id="${esc(x.id)}">Jeté</button></span>` : ''}</li>`;
  };
  const shown = L.slice(0, 3), rest = L.slice(3), ids = L.map(x => x.id);
  const ok = r => !an.get(r.id).miss.length;
  const recs = S.recipes.filter(r => !r.ver && ids.some(id => uses(r, id))).map(r => ({ r, k: ids.filter(id => uses(r, id)).length, first: ids.find(id => uses(r, id)) }))
    .sort((a, b) => (ok(b.r) ? 1 : 0) - (ok(a.r) ? 1 : 0) || b.k - a.k || ids.indexOf(a.first) - ids.indexOf(b.first) || (S.ratings[b.r.id] || 0) - (S.ratings[a.r.id] || 0) || byRecName(a.r, b.r)).slice(0, 12);
  // Sous chaque carte : réalisable ou non, et l'ingrédient qu'elle finit quand il y en a plusieurs.
  const sub = o => [ok(o.r) ? 'Réalisable' : 'Manque ' + an.get(o.r.id).miss.length, ids.length > 1 ? ingName(o.first) : ''].filter(Boolean).join(' · ');
  return `<section class="hsec fresh-home"><div class="shead"><h2>${L.every(x => x.st === 'check') ? 'À vérifier' : 'À utiliser bientôt'}</h2></div>
    <ul class="soon-l">${shown.map(line).join('')}</ul>
    ${rest.length ? `<p class="hint soon-more">Et aussi : ${rest.map(x => `<button class="linkish" data-act="ing-info" data-id="${esc(x.id)}">${esc(ingName(x.id))}</button>`).join(', ')}.</p>` : ''}
    <p class="hint keep-warn">Durées estimées : au moindre doute, ne pas consommer. <button class="linkish" data-act="keep-about">En savoir plus</button></p>
    ${recs.length ? `<div class="hrow" data-row="soon">${recs.map(o => hcard(o.r, sub(o))).join('')}</div>` : ''}
  </section>`;
}
