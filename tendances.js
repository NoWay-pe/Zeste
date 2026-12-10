/* Zeste : tendances de l'accueil, « Les plus aimés » et « Préparés en ce moment » (voir supabase/tendances.sql).
   Chargé avant app.js : ce fichier ne définit que des fonctions et des constantes, appelées par app.js et communaute.js.

   La base calcule chaque nuit des totaux sur les comptes qui l'acceptent (étoiles et carnet synchronisés, 5 comptes au moins par
   recette) et les range dans la table publique « trends ». L'appareil la lit avec le catalogue, seulement si elle a changé
   (empreinte : dernière date et nombre de lignes), et la garde dans IndexedDB (clé 'trends'). Il n'envoie rien de plus.
   Une rangée n'apparaît qu'à partir de 8 recettes ; avant, l'accueil reste comme avant.
   Réglage dans Données › Compte : « Compter les étoiles et le carnet de ce compte dans les tendances » (profiles.trends, activé par défaut). */
'use strict';

const TR = { rows: [], stamp: '' };
const TR_MIN = 8; // recettes au moins pour montrer une rangée
async function trLoadCached() {
  try { const c = await idbGet('trends'); if (c && c.stamp && Array.isArray(c.rows)) { TR.rows = c.rows; TR.stamp = c.stamp; } } catch (e) { }
}
/* Relit la table si l'empreinte a changé. Renvoie true si elle a changé (une base sans tendances.sql répond une erreur : rien ne change). */
async function trRefresh() {
  let stamp;
  try {
    const res = await sbGet('trends?select=computed_at&order=computed_at.desc&limit=1', { Prefer: 'count=exact' });
    const rows = await res.json(), total = (res.headers.get('content-range') || '').split('/')[1] || '?';
    stamp = `trends:${rows[0] ? rows[0].computed_at : ''}:${total}`;
  } catch (e) { return false; }
  if (stamp === TR.stamp) return false;
  const rows = await (await sbGet('trends?select=kind,recipe_id,accounts,score,rank&order=kind.asc,rank.asc')).json();
  if (!Array.isArray(rows)) return false;
  TR.rows = rows.filter(x => x && ['liked', 'made'].includes(x.kind) && typeof x.recipe_id === 'string' && +x.accounts >= 5); TR.stamp = stamp;
  try { await idbSet('trends', { stamp, rows: TR.rows }); } catch (e) { }
  return true;
}
/* Recettes d'une rangée, dans l'ordre, présentes dans le catalogue de l'appareil. */
function trList(kind) {
  return TR.rows.filter(x => x.kind === kind).sort((a, b) => a.rank - b.rank)
    .map(x => ({ x, r: S.recipes.find(r => r.id === x.recipe_id) })).filter(o => o.r);
}
function trHomeHTML() {
  const liked = trList('liked'), made = trList('made');
  const row = (title, list, sub) => list.length >= TR_MIN ? hrow(title, list.slice(0, 14).map(o => hcard(o.r, sub(o.x)))) : '';
  return row('Les plus aimés', liked, x => `${fmtRating(x.score)} ★ · ${x.accounts} notes`)
    + row('Préparés en ce moment', made, x => `${x.accounts} ${plural(x.accounts, 'membre')} ce mois-ci`);
}
const trShown = () => ['liked', 'made'].some(k => trList(k).length >= TR_MIN);

/* ---------- réglage dans Compte ---------- */
function trSettingHTML() {
  if (!cmLogged() || CM.trends === null) return '';
  return `<label class="chk-line cm-ok" for="tr-on"><input type="checkbox" id="tr-on" data-act="tr-toggle"${CM.trends ? ' checked' : ''}> <span>Compter les étoiles et le carnet de ce compte dans les tendances</span></label>
    <p class="hint">Seuls des totaux sont publiés, une fois par nuit, à partir de 5 comptes par recette : personne ne voit qui a noté ou préparé quoi. Les créations perso ne sont jamais comptées. <button type="button" class="linkish" data-act="view" data-v="privacy">Confidentialité</button></p>`;
}
async function trAct(a, b) {
  if (a !== 'tr-toggle') return false;
  const on = !!b.checked; b.disabled = true;
  try {
    const rows = await (await accFetch(`rest/v1/profiles?id=eq.${encodeURIComponent(ACC.s.uid)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ trends: on, updated_at: new Date().toISOString() }) })).json();
    if (!rows.length) throw new Error('profil introuvable, se reconnecter');
    CM.trends = rows[0].trends !== false;
    toast(CM.trends ? 'Étoiles et carnet comptés dans les tendances (dès le calcul de cette nuit)' : 'Plus compté dans les tendances (dès le calcul de cette nuit)');
  } catch (e) { b.checked = !on; toast(cmMsg(e)); }
  b.checked = !!CM.trends; b.disabled = false;
  return true;
}
