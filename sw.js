/* EPS'Cards Prof : fonctionnement hors connexion.
   Ce fichier ne gère que les fichiers de l'application : il ne touche jamais à localStorage ni à IndexedDB. */
const PREFIXE = 'epscards-prof';
const CACHE = PREFIXE + '-v4'; /* à augmenter à chaque nouvelle version de l'application */
const FICHIERS = ['./', 'index.html', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];

/* Caches de cette application seulement (y compris l'ancien, sans numéro) */
const aNous = nom => nom === PREFIXE || nom.startsWith(PREFIXE + '-v');

/* Une réponse redirigée ne peut pas être resservie à une navigation : on la recopie */
const nette = async r => r.redirected ? new Response(await r.blob(), {status: r.status, statusText: r.statusText, headers: r.headers}) : r;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    /* Tout est téléchargé avant d'écrire : un seul échec annule l'installation et l'ancienne version reste en place */
    const reponses = await Promise.all(FICHIERS.map(async f => {
      const r = await fetch(f, {cache: 'reload'});
      if (!r.ok) throw new Error('Fichier indisponible : ' + f);
      return nette(r);
    }));
    try {
      const c = await caches.open(CACHE);
      await Promise.all(reponses.map((r, i) => c.put(FICHIERS[i], r)));
    } catch (erreur) {
      await caches.delete(CACHE);
      throw erreur;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const noms = await caches.keys();
    await Promise.all(noms.filter(n => aNous(n) && n !== CACHE).map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const demande = e.request;
  if (demande.method !== 'GET' || new URL(demande.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const local = await c.match(demande, {ignoreSearch: true});
    if (local) return local;
    try {
      const r = await fetch(demande);
      if (r.status === 200) e.waitUntil(c.put(demande, r.clone()).catch(() => {}));
      return r;
    } catch (erreur) {
      if (demande.mode === 'navigate') {
        const page = await c.match('index.html');
        if (page) return page;
      }
      return new Response('Indisponible hors connexion', {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}});
    }
  })());
});
