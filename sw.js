/* Zeste : fonctionnement hors ligne.
   Changer VERSION à chaque mise en ligne : les appareils proposent alors la mise à jour. */
const VERSION = 'zeste-0.73.0';
const ASSETS = [
  './', 'index.html', 'app.css', 'app.js', 'compte.js', 'qr.js', 'party.js', 'fiche.js', 'proches.js', 'prepa.js', 'gaspi.js', 'glace.js', 'carnet.js', 'accueil.js', 'communaute.js', 'tendances.js', 'audience.js', 'data.js', 'infos.js', 'manifest.webmanifest',
  'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-192.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  "fonts/big-shoulders-display-latin-700-normal.woff2",  "fonts/big-shoulders-display-latin-800-normal.woff2",  "fonts/karla-latin-400-normal.woff2",  "fonts/karla-latin-500-normal.woff2",  "fonts/karla-latin-600-normal.woff2",  "fonts/karla-latin-700-normal.woff2",  "fonts/spline-sans-mono-latin-400-normal.woff2",  "fonts/spline-sans-mono-latin-500-normal.woff2",  "fonts/pridi-latin-600-lettres.woff2"
];

self.addEventListener('install', e => {
  // cache: 'reload' contourne le cache HTTP du navigateur : sinon une nouvelle version pourrait enregistrer d'anciens fichiers.
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('zeste-') && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

/* Photos des recettes (dossier photos/ du site et stockage Supabase) : cache à part, gardé d'une version à l'autre,
   pour ne pas les retélécharger à chaque mise à jour de l'appli. */
const PHOTO_CACHE = 'photos-zeste';
const isPhoto = u => (u.origin === location.origin && /\/photos\/[^/]+\.(jpe?g|png|webp)$/.test(u.pathname)) || /\.supabase\.co$/.test(u.hostname) && (u.pathname.startsWith('/storage/v1/object/public/photos/') || u.pathname.startsWith('/storage/v1/object/public/user-photos/'));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isPhoto(url)) {
    /* Stockage Supabase : un nom de fichier par photo envoyée, donc jamais modifié : le cache suffit.
       Dossier photos/ : une photo peut être remplacée sous le même nom, donc le cache sert tout de suite
       et la photo est revérifiée en arrière-plan. */
    const fixed = url.origin !== location.origin;
    e.respondWith(caches.open(PHOTO_CACHE).then(c => c.match(req, { ignoreSearch: true }).then(hit => {
      // Photos du stockage : toujours demandées en CORS, pour pouvoir servir aussi le dessin de la fiche partagée (canvas).
      const net = () => fetch(fixed ? new Request(req.url, { mode: 'cors', credentials: 'omit' }) : req).then(res => { if (res.ok) c.put(req, res.clone()); return res; });
      if (hit) { if (!fixed) e.waitUntil(net().catch(() => { })); return hit; }
      return net();
    })));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(VERSION).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => req.mode === 'navigate' ? caches.match('index.html') : Response.error()))
  );
});
