// Times the coach on every sixth position. Run it with nothing else running.
import {statSync, readFileSync, readdirSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {POSITIONS, START, coach, ok} from './lib.mjs'
/** How much slower this computer is than the one the limits were set on, by timing a fixed job that took 92 ms there.
    Limits grow by that much, up to double, so that the test judges the coach and not the computer. */
const pace = (() => {
  const job = () => {
    const a = new Uint32Array(1 << 16), t = performance.now()
    for (let i = 0, x = 1; i < 2e7; i++) { x = Math.imul(x ^ x >>> 15, 0x2c1b3c6d) + i | 0; a[x & 65535] ^= x; x ^= a[x >>> 16] }
    return performance.now() - t
  }
  return Math.min(2, Math.max(1, Array.from({length: 7}, job).sort((a, b) => a - b)[3] / 92))
})()
console.log(`     this computer is ${pace.toFixed(2)} times slower than the one the limits were set on`)
const slower = limits => limits.map(ms => Math.round(ms * pace))
const woken = performance.now()
const ask = await coach(), start = performance.now() - woken, some = POSITIONS.filter((_, i) => i % 6 === 0)
for (const p of some.slice(0, 5)) ask('judge', p.fen, p.move)   // lets the browser engine finish compiling
const time = (name, set, run) => {
  const limits = slower(set)
  const ms = some.map(p => { const t = performance.now(); run(p); return performance.now() - t }).sort((a, b) => a - b)
  const [mid, slow] = [ms[ms.length >> 1], ms[Math.floor(ms.length * .95)]], f = x => x < 10 ? x.toFixed(1) : Math.round(x)
  ok(`${name}: usually ${f(mid)} ms, slowest ${f(ms.at(-1))} ms (limits: ${limits[0]} usually, ${limits[1]} for 95%)`, mid <= limits[0] && slow <= limits[1])
}
time('lists the legal moves', [5, 15], p => ask('view', p.fen))
time('judges a move', [30, 80], p => ask('judge', p.fen, p.move))
// What the page does: it studies the position while the player thinks, in short steps.
const lent = await coach(true), steps = [], verdicts = [], hints = [], depths = []
for (const p of POSITIONS.slice(0, 120)) {
  lent.study(p.fen, 1)
  let found
  for (let i = 0; i < 40; i++) { const t = performance.now(); found = lent('study', p.fen); steps.push(performance.now() - t) }
  depths.push(found.depth)
  let t = performance.now(); lent('judge', p.fen, p.move); verdicts.push(performance.now() - t)
  t = performance.now(); lent('hint', p.fen); hints.push(performance.now() - t)
}
for (const [name, all, set] of [['studies for one step', steps, [10, 20]], ['judges a move it studied', verdicts, [40, 110]], ['has a hint it studied', hints, [10, 20]]]) {
  all.sort((a, b) => a - b)
  const limits = slower(set), usual = all[all.length >> 1], slow = all[Math.floor(all.length * .95)]
  ok(`${name}: usually ${usual.toFixed(1)} ms, slowest ${Math.round(all.at(-1))} ms (limits: ${limits[0]} usually, ${limits[1]} for 95%)`, usual <= limits[0] && slow <= limits[1])
}
depths.sort((a, b) => a - b)
ok(`looks ${depths[60]} half-moves ahead in 40 steps, at least 9`, depths[60] >= 9)
time('finds a hint', [80, 220], p => ask('hint', p.fen))
time('replies on Easy', [5, 20], p => ask('reply', p.fen, 1, 7))
time('replies on Medium', [8, 40], p => ask('reply', p.fen, 2, 7))
time('replies on Hard', [15, 70], p => ask('reply', p.fen, 3, 7))
time('replies on Expert', [180, 450], p => ask('reply', p.fen, 4, 7))
time('replies on level 19 of 20, the slowest', [50, 160], p => ask('climb', p.fen, 19, 7))
for (const [kind, name, limit] of [['q', 'queen', 200], ['r', 'rook', 140], ['p', 'pawn', 80]]) {
  const runs = [0, 0, 0].map(() => { const t = performance.now(); ask('table', kind); return performance.now() - t }).sort((a, b) => a - b)
  ok(`works out every ${name} ending: ${Math.round(runs[1])} ms, at most ${limit}`, runs[1] <= limit)
}
ok(`the coach is awake in ${Math.round(start)} ms, at most 150`, start <= 150)
const web = new URL('../web/', import.meta.url), files = readdirSync(web, {recursive: true}).filter(f => /\.\w+$/.test(f) && !/icons|LICENSE/.test(f)), kb = n => Math.round(n / 1024)
const whole = files.reduce((n, f) => n + statSync(new URL(f, web)).size, 0), sent = files.reduce((n, f) => n + gzipSync(readFileSync(new URL(f, web))).length, 0)
ok(`the whole page is ${kb(whole)} KB, or ${kb(sent)} KB as sent, at most 320`, sent <= 320 * 1024)
const before = ask.memory()
for (let i = 0; i < 300; i++) ask('view', START)
for (const p of some) ask('judge', p.fen, p.move)
ok(`memory stays level: ${Math.round(ask.memory() / 1048576)} MB`, ask.memory() === before && before < 16 * 1048576)
