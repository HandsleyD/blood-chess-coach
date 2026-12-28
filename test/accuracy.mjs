// Compares the coach's verdicts with Stockfish's grades in positions.json, and asks it to solve the puzzles.
import {Worker, isMainThread, parentPort, workerData} from 'node:worker_threads'
import {POSITIONS, coach, load, ok} from './lib.mjs'
const PUZZLES = load('puzzles.js', 'PUZZLES')

if (isMainThread) {
  const N = 4, parts = await Promise.all(Array.from({length: N}, (_, part) => new Promise((done, fail) =>
    new Worker(new URL(import.meta.url), {workerData: {part, N}}).on('message', done).on('error', fail))))
  const rows = parts.flatMap(p => p.rows), solved = parts.flatMap(p => p.solved)
  const serious = rows.filter(r => r.loss >= 250), fine = rows.filter(r => r.loss < 60)
  const caught = serious.filter(r => r.bad), alarms = fine.filter(r => r.bad)
  const agree = rows.filter(r => r.choice === r.best), right = solved.filter(s => s.right)
  const share = (a, b) => `${a.length} of ${b.length} (${Math.round(100 * a.length / b.length)}%)`
  if (process.argv.includes('--list')) {
    for (const r of serious.filter(r => !r.bad)) console.log('missed', r.loss, r.fen, r.move, '|', r.text)
    for (const r of alarms) console.log('false alarm', r.loss, r.fen, r.move, '|', r.text)
    for (const s of solved.filter(s => !s.right)) console.log('unsolved', s.id, s.got)
  }
  ok(`stops you after serious mistakes: ${share(caught, serious)}, at least 90%`, caught.length >= .9 * serious.length)
  ok(`stops you after good moves: ${share(alarms, fine)}, at most 4%`, alarms.length <= .04 * fine.length)
  ok(`suggests the same move as Stockfish: ${share(agree, rows)}, at least 40%`, agree.length >= .4 * rows.length)
  ok(`solves its own puzzles: ${share(right, solved)}, at least 95%`, right.length >= .95 * solved.length)
} else {
  const ask = await coach(), {part, N} = workerData, mine = (_, i) => i % N === part
  parentPort.postMessage({
    rows: POSITIONS.filter(mine).map(p => { const a = ask('judge', p.fen, p.move); return {...p, bad: a.bad, choice: a.best, text: a.text} }),
    solved: PUZZLES.filter(mine).map(p => { const got = ask('hint', p.fen).squares; return {id: p.id, got, right: got === p.line[0]} }),
  })
}
