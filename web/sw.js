// Keeps the whole site on the device, so that it opens without a connection.
//
// Every version gets a store of its own, filled completely before it is used, so files of two versions never mix.
// GitHub Pages puts the commit in place of VERSION (see .github/workflows/pages.yml), which is how browsers notice
// a new version. It downloads in the background and shows the next time the page is opened.
const VERSION = 'local'
const STORE = `blood-chess-${VERSION}`
const FILES = ['./', 'coach-wasm.js', 'puzzles.js', 'openings.js', 'endgames.js', 'daily.js', 'level.js', 'stats.js', 'clock.js', 'safety.js', 'themes.js', 'import.js', 'backup.js', 'sync.js', 'manifest.json',
  'fonts/anton.woff2', 'fonts/figtree.woff2', 'fonts/jetbrainsmono.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-mask-512.png']

addEventListener('install', e => e.waitUntil((async () => {
  const store = await caches.open(STORE)
  await store.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))
  await skipWaiting()
})()))

addEventListener('activate', e => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('blood-chess-') && name !== STORE) await caches.delete(name)
  await clients.claim()
})()))

addEventListener('fetch', e => {
  const {request} = e
  if (request.method !== 'GET' || !request.url.startsWith(registration.scope)) return
  e.respondWith((async () => {
    const store = await caches.open(STORE), page = request.mode === 'navigate'
    const kept = await store.match(page ? './' : request, {ignoreSearch: true})
    return kept || fetch(request)
  })())
})
