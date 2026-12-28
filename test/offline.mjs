// Opens the site from a small server, then cuts the connection: node test/offline.mjs
import {createServer} from 'node:http'
import {readFileSync, readdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {ok} from './lib.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const web = new URL('../web/', import.meta.url), BASE = '/blood-chess-coach/'   // a folder, as on GitHub Pages
const TYPES = {html: 'text/html', js: 'text/javascript', json: 'application/json', woff2: 'font/woff2', png: 'image/png'}
let version = 'one', broken = false
const server = createServer((q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(BASE.length) || 'index.html'
  try {
    if (broken && name === 'openings.js') throw Error()
    let body = readFileSync(new URL(name, web))
    if (name === 'sw.js') body = body.toString().replace("'local'", `'${version}'`)
    if (name === 'index.html') body = body.toString().replace('<title>Blood Chess', `<title>Blood Chess ${version}`)
    r.writeHead(200, {'content-type': TYPES[name.split('.').pop()] || 'text/plain'}).end(body)
  } catch { r.writeHead(404).end() }
})
await new Promise(done => server.listen(0, done))
const PAGE = `http://localhost:${server.address().port}${BASE}`
const browser = await chromium.launch(), context = await browser.newContext({viewport: {width: 390, height: 844}})
const page = await context.newPage(), errors = [], outside = []
page.on('pageerror', e => errors.push(e.message))
page.on('request', r => { if (/^http/.test(r.url()) && !r.url().startsWith(PAGE)) outside.push(r.url()) })
const says = (id, pattern) => page.waitForFunction(([id, p]) => new RegExp(p).test(document.getElementById(id).innerText), [id, pattern], {timeout: 10000})
const stores = () => page.evaluate(() => caches.keys())
const until = async (what, test) => { for (let i = 0; i < 100; i++) { if (await test()) return true; await page.waitForTimeout(50) } return false }
const update = () => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}) })
const title = async () => { await page.reload(); await says('head', 'Your move'); return page.title() }
try {
  const sw = readFileSync(new URL('sw.js', web), 'utf8'), listed = [...sw.match(/FILES = \[([^\]]*)/)[1].matchAll(/'([^']+)'/g)].map(m => m[1])
  const files = readdirSync(web, {recursive: true}).filter(f => /\.\w+$/.test(f) && !['index.html', 'sw.js', 'fonts/LICENSE.txt'].includes(f))
  ok('every file of the site is kept', files.length === listed.length - 1 && files.every(f => listed.includes(f)))

  await page.goto(PAGE); await says('head', 'Your move')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.click('[data-s=e2]'); await page.click('[data-s=e4]'); await says('key', 'Black played')
  await context.setOffline(true); server.closeAllConnections()
  await page.goto(PAGE + '?from=home'); await says('head', 'Your move')
  ok('it opens without a connection, with the game as it was', /e4/.test(await page.innerText('#moves')))
  await page.click('[data-s=d2]'); await page.click('[data-s=d3]'); await says('key', 'Black played')
  ok('the coach works', await page.locator('#moves li').count() === 2)
  await page.click('#to-puzzles'); await says('say', 'your move'); await page.click('#to-end'); await says('key', 'best play')
  await page.click('#to-play'); await says('head', 'Your move'); await page.click('#new'); await says('head', 'Your move first'); await page.click('#learn')
  ok('so do puzzles, endgames and openings', await page.locator('#book [data-id]').count() === 60)
  ok('the fonts are there', await page.evaluate(async () => { const all = await Promise.all(['16px Figtree', '16px Anton', '16px "JetBrains Mono"'].map(f => document.fonts.load(f))); return all.every(f => f.length && f[0].status === 'loaded') }))
  ok(`nothing comes from other sites ${outside}`, !outside.length)

  await context.setOffline(false)
  version = 'two'; broken = true; await update(); await page.waitForTimeout(300)
  ok('an update that fails halfway changes nothing', /one/.test(await title()))
  broken = false; await update()
  ok('a new version replaces the old one', await until('', async () => (await stores()).join() === 'blood-chess-two') && /two/.test(await title()))
  await context.setOffline(true); server.closeAllConnections()
  ok('and works without a connection too', /two/.test(await title()))

  const cdp = await context.newCDPSession(page), {errors: wrong} = await cdp.send('Page.getAppManifest'), {installabilityErrors} = await cdp.send('Page.getInstallabilityErrors')
  ok(`it can be installed ${installabilityErrors.map(e => e.errorId)}`, !wrong.length && !installabilityErrors.filter(e => e.errorId !== 'in-incognito').length)
  ok(`no errors ${errors}`, !errors.length)
} catch (e) { ok(`offline: ${String(e.message).slice(0, 300)}`, false) }
await browser.close(); server.close()
