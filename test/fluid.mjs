// Measures how the page feels, in a browser whose page is slowed four times to stand in
// for a phone. The worker that thinks is not slowed, so a real phone's verdicts take longer.
// Run it with nothing else running. Set PAGE to a file: address to measure another version.
import {createRequire} from 'node:module'
import {ok} from './lib.mjs'
const {chromium} = createRequire(import.meta.url)('playwright')
const PAGE = process.env.PAGE || new URL('../web/index.html', import.meta.url).href
const browser = await chromium.launch()
const page = await (await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true})).newPage()
await page.route(/^https?:/, r => r.abort())   // fonts come from the network, which is not what this measures
const cdp = await page.context().newCDPSession(page)
await cdp.send('Emulation.setCPUThrottlingRate', {rate: 4})
await page.addInitScript(() => {
  window.taps = []; window.blocks = []
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.interactionId) taps.push(e.duration) }).observe({type: 'event', durationThreshold: 16})
  new PerformanceObserver(l => { for (const e of l.getEntries()) blocks.push(e.duration) }).observe({type: 'longtask'})
  // When each thing first shows after the last tap.
  window.seen = {}
  new MutationObserver(() => {
    if (!document.getElementById('key')) return
    const t = performance.now(), head = document.getElementById('head').innerText, key = document.getElementById('key').innerText
    if (!seen.ready && document.querySelectorAll('.sq svg').length === 32 && /Your move/.test(head)) seen.ready = t
    if (!window.from) return
    if (!seen.moved && !document.querySelector(`[data-s=${from}] svg`)) seen.moved = t - at
    if (!seen.verdict && /Excellent|Good|Not the|Mistake|Blunder/.test(head)) seen.verdict = t - at
    if (!seen.reply && /played/.test(key)) seen.reply = t - at
  }).observe(document, {subtree: true, childList: true, characterData: true, attributes: true})
  addEventListener('pointerdown', e => {
    const s = e.target.closest?.('.sq')?.dataset.s
    if (s && window.want === s) { window.at = performance.now(); window.from = window.lift; window.seen = {} }
  }, true)
})
const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1], f = Math.round

const loads = []
for (let i = 0; i < 3; i++) {
  await page.goto(PAGE); await page.waitForFunction(() => seen.ready)
  loads.push(await page.evaluate(() => seen.ready))
}
ok(`ready to play ${f(mid(loads))} ms after opening, at most 1000`, mid(loads) <= 1000)

await page.evaluate(() => { taps.length = blocks.length = 0 })
const times = {moved: [], verdict: [], reply: []}
for (const [a, b] of [['d2', 'd4'], ['g1', 'f3'], ['c2', 'c3'], ['e2', 'e3'], ['b1', 'd2'], ['h2', 'h3']]) {
  const can = await page.evaluate(([a, b]) => document.querySelector(`[data-s=${a}] svg`) && !document.querySelector(`[data-s=${b}] svg`), [a, b])
  if (!can) continue
  await page.waitForFunction(() => !document.getElementById('hint').disabled)
  await page.waitForTimeout(250)
  await page.tap(`[data-s=${a}]`)
  await page.waitForTimeout(500)   // a quick player: half a second between lifting and placing
  await page.evaluate(([a, b]) => { window.lift = a; window.want = b }, [a, b])
  await page.tap(`[data-s=${b}]`)
  await page.waitForFunction(() => window.seen.verdict, null, {timeout: 20000})
  if (await page.isVisible('#retract')) await page.click('#keep')
  await page.waitForFunction(() => window.seen.reply, null, {timeout: 20000})
  const seen = await page.evaluate(() => window.seen)
  for (const k in times) times[k].push(seen[k])
}
const {taps, blocks} = await page.evaluate(() => ({taps, blocks}))
ok(`your piece moves ${f(mid(times.moved))} ms after the tap, at most 50`, mid(times.moved) <= 50)
ok(`the coach's verdict takes ${f(mid(times.verdict))} ms, slowest ${f(Math.max(...times.verdict))}, at most 150 usually`, mid(times.verdict) <= 150)
ok(`the computer has replied after ${f(mid(times.reply))} ms, at most 500`, mid(times.reply) <= 500)
ok(`taps show on screen within ${f(Math.max(0, ...taps))} ms at worst, at most 120`, Math.max(0, ...taps) <= 120)
ok(`the page never freezes for long: ${f(Math.max(0, ...blocks))} ms at worst, at most 100`, Math.max(0, ...blocks) <= 100)

// Dragging a piece about: how many frames come late.
await page.waitForFunction(() => !document.getElementById('hint').disabled)
const box = await page.locator('[data-s=a2]').boundingBox(), x = box.x + 20, y = box.y + 20
await page.mouse.move(x, y); await page.mouse.down()
await page.evaluate(() => { window.gaps = []; let last = performance.now(); const tick = t => { gaps.push(t - last); last = t; requestAnimationFrame(tick) }; requestAnimationFrame(tick) })
for (let i = 0; i < 60; i++) { await page.mouse.move(x + 90 * Math.sin(i / 6), y - 100 + 70 * Math.cos(i / 6)); await page.waitForTimeout(12) }
const gaps = await page.evaluate(() => gaps.slice(3)), late = gaps.filter(g => g > 34).length
await page.mouse.up()
ok(`dragging is smooth: ${late} of ${gaps.length} frames late, at most 5%`, late <= .05 * gaps.length)
await page.waitForFunction(() => !document.getElementById('hint').disabled)

// The coach thinks while the player does, so a hint is ready by the time it's asked for.
await page.waitForTimeout(1000)
const nudged = await page.evaluate(async () => { const t = performance.now(); document.getElementById('hint').click(); while (!/A nudge/.test(document.getElementById('head').innerText)) await new Promise(r => setTimeout(r, 1)); return performance.now() - t })
ok(`a hint is there ${f(nudged)} ms after the tap, at most 100`, nudged <= 100)

// The endgame tab works out a whole ending before it starts.
const opened = await page.evaluate(async () => { const t = performance.now(); document.getElementById('to-end').click(); while (!/best play/.test(document.getElementById('key').innerText)) await new Promise(r => setTimeout(r, 5)); return performance.now() - t })
ok(`an endgame lesson is ready ${f(opened)} ms after the tap, at most 400`, opened <= 400)
const book = await page.evaluate(async () => { document.getElementById('to-play').click(); document.getElementById('new').click(); while (document.getElementById('learn').hidden || document.getElementById('lesson').hidden) await new Promise(r => setTimeout(r, 5)); const t = performance.now(); document.getElementById('learn').click(); document.getElementById('book').getBoundingClientRect(); return performance.now() - t })
ok(`the list of openings opens in ${f(book)} ms, at most 100`, book <= 100)
await browser.close()
