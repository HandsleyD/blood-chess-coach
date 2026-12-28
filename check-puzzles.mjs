// Plays every puzzle through the Blood rules: node check-puzzles.mjs
import {readFileSync} from 'node:fs'
const load = (file, name) => new Function(`${readFileSync(new URL(`web/${file}`, import.meta.url), 'utf8')}; return ${name}`)()
const PUZZLES = load('puzzles.js', 'PUZZLES')
const {instance: {exports: e}} = await WebAssembly.instantiate(Buffer.from(load('coach-wasm.js', 'COACH_WASM'), 'base64'), {})
e.__wasm_call_ctors?.()
const ROOM = 65536
const ask = (...lines) => {
  const q = new TextEncoder().encode(lines.join('\n')), p = e.blood_alloc(q.length, 16) >>> 0, out = e.blood_alloc(ROOM, 16) >>> 0
  new Uint8Array(e.memory.buffer, p, q.length).set(q)
  const n = e.coach_ask(p, q.length, out, ROOM) >>> 0
  const answer = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, out, n)))
  e.blood_free(p, q.length); e.blood_free(out, ROOM)
  return answer
}
let bad = 0
for (const p of PUZZLES) {
  let fen = p.fen, why = p.line.length % 2 ? '' : 'must end on the solver\'s move'
  for (const m of p.line) {
    const r = ask('play', fen, m)
    if (r.error) { why = `${m}: ${r.error}`; break }
    fen = r.fen
  }
  const status = ask('view', fen).status
  if (!why && p.theme.startsWith('mate') && (status !== 'checkmate' || p.line.length !== p.theme.at(-1) * 2 - 1)) why = `ends in ${status}`
  if (why) { bad++; console.log(p.id, why) }
}
if (new Set(PUZZLES.map(p => p.id)).size !== PUZZLES.length) { bad++; console.log('duplicate ids') }
console.log(`${PUZZLES.length} puzzles, ${bad} bad`)
process.exitCode = bad ? 1 : 0
