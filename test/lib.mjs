// Shared by the tests: loads the page's data files and runs the coach the way the page does.
import {readFileSync} from 'node:fs'
const web = file => new URL(`../web/${file}`, import.meta.url)
export const load = (file, name) => new Function(`${readFileSync(file.includes('/') ? file : web(file), 'utf8')}; return ${name}`)()
export const POSITIONS = JSON.parse(readFileSync(new URL('positions.json', import.meta.url)))
export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Starts a coach, with lent memory if asked, like the page's worker. Set COACH_WASM to a file to test another build. */
export const coach = async lend => {
  const bytes = Buffer.from(load(process.env.COACH_WASM || 'coach-wasm.js', 'COACH_WASM'), 'base64')
  const {instance: {exports: e}} = await WebAssembly.instantiate(bytes, {})
  e.__wasm_call_ctors?.()
  const SIZE = lend ? e.coach_memory() : 0, lent = lend && e.blood_alloc(SIZE * 8, 16) >>> 0
  const wipe = () => new Uint8Array(e.memory.buffer, lent, SIZE * 8).fill(0)
  if (lend) wipe()
  const ask = (...lines) => {
    const q = new TextEncoder().encode(lines.join('\n')), ROOM = lines[0] === 'table' ? 1 << 20 : 65536, p = e.blood_alloc(q.length, 16) >>> 0, out = e.blood_alloc(ROOM, 16) >>> 0
    new Uint8Array(e.memory.buffer, p, q.length).set(q)
    const n = (lend ? e.coach_think(p, q.length, lent, SIZE, out, ROOM) : e.coach_ask(p, q.length, out, ROOM)) >>> 0
    const answer = JSON.parse(new TextDecoder().decode(new Uint8Array(e.memory.buffer, out, n)))
    e.blood_free(p, q.length); e.blood_free(out, ROOM)
    return answer
  }
  /** Studies a position afresh until it has looked `depth` ahead, as the page does while the player thinks. */
  ask.study = (fen, depth) => { wipe(); for (let i = 0, a; ; i++) { a = ask('study', fen); if (a.error || a.depth >= depth || Math.abs(a.score) > 90000 || i > 500) return a } }
  ask.memory = () => e.memory.buffer.byteLength
  return ask
}

let failed = 0
export const ok = (name, passed) => { if (!passed) { failed++; process.exitCode = 1 } console.log(`${passed ? 'ok  ' : 'FAIL'} ${name}`) }
