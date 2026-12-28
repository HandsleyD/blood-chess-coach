// Plays every puzzle and opening through the Blood rules: node test/lessons.mjs
import {START, coach, load} from './lib.mjs'
const PUZZLES = load('puzzles.js', 'PUZZLES'), OPENINGS = load('openings.js', 'OPENINGS')
const ask = await coach()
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
for (const o of OPENINGS) {
  let fen = START, why = ''
  for (const [san, reason] of o.line) {
    const r = ask('play', fen, san)
    if (r.error || r.san.replace(/[+#]/, '') !== san || !reason) { why = `${san}: ${r.error || r.san}`; break }
    fen = r.fen
  }
  if (!why && fen.split(' ')[1] !== o.side) why = 'must stop on the player\'s turn'
  if (why) { bad++; console.log(o.id, why) }
}
console.log(`${PUZZLES.length} puzzles, ${OPENINGS.length} openings, ${bad} bad`)
process.exitCode = bad ? 1 : 0
