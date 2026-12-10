/* Depuis la 0.66, un appareil neuf démarre vide. Les tests écrits avant reposaient sur l'ancien jeu d'essai :
   on le recharge ici, à l'identique (bar de 18 bouteilles, Favoris, À essayer, trois notes, un avis). */
export async function withExample(p) {
  await p.evaluate(() => {
    S.owned = OLD_EXAMPLE.owned.slice();
    S.lists.find(l => l.id === 'fav').items = OLD_EXAMPLE.fav.slice();
    S.lists.find(l => l.id === 'try').items = OLD_EXAMPLE.try.slice();
    S.ratings = { ...OLD_EXAMPLE.ratings };
    S.notes = { negroni: { text: OLD_EXAMPLE.note, pub: false, at: Date.now() } };
    save(); render();
  });
}
