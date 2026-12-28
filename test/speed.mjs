// Times the coach on every sixth position. Run it with nothing else running.
import {POSITIONS, START, coach, ok} from './lib.mjs'
const ask = await coach(), some = POSITIONS.filter((_, i) => i % 6 === 0)
for (const p of some.slice(0, 5)) ask('judge', p.fen, p.move)   // lets the browser engine finish compiling
const time = (name, limits, run) => {
  const ms = some.map(p => { const t = performance.now(); run(p); return performance.now() - t }).sort((a, b) => a - b)
  const [mid, slow] = [ms[ms.length >> 1], ms[Math.floor(ms.length * .95)]], f = x => x < 10 ? x.toFixed(1) : Math.round(x)
  ok(`${name}: usually ${f(mid)} ms, slowest ${f(ms.at(-1))} ms (limits: ${limits[0]} usually, ${limits[1]} for 95%)`, mid <= limits[0] && slow <= limits[1])
}
time('lists the legal moves', [5, 15], p => ask('view', p.fen))
time('judges a move', [90, 350], p => ask('judge', p.fen, p.move))
time('finds a hint', [220, 900], p => ask('hint', p.fen))
time('replies on Easy', [5, 20], p => ask('reply', p.fen, 1, 7))
time('replies on Medium', [8, 40], p => ask('reply', p.fen, 2, 7))
time('replies on Hard', [25, 120], p => ask('reply', p.fen, 3, 7))
const before = ask.memory()
for (let i = 0; i < 300; i++) ask('view', START)
ok(`memory stays level: ${Math.round(ask.memory() / 1048576)} MB`, ask.memory() === before && before < 64 * 1048576)
