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
  if (!why && ask('themes', p.fen, p.line.join(' ')).themes.join() !== (p.also || []).join()) why = 'has the wrong themes: run test/sort-puzzles.mjs'
  if (why) { bad++; console.log(p.id, why) }
}
if (new Set(PUZZLES.map(p => p.id)).size !== PUZZLES.length) { bad++; console.log('duplicate ids') }
let branches = 0
for (const o of OPENINGS) for (const b of [o, ...(o.also || [])]) {
  let fen = START, why = ''
  const line = b === o ? o.line : [...o.line.slice(0, b.from), ...b.line]
  if (b !== o) {
    branches++
    // A branch starts with a different move by the computer, and no two branches may start alike.
    if (b.from % 2 === (o.side === 'b') * 1) why = 'must branch on the computer\'s move'
    if ([o.line[b.from][0], ...o.also.filter(x => x !== b && x.from === b.from).map(x => x.line[0][0])].includes(b.line[0][0])) why = 'starts like another line'
    if (!b.name || !b.plan) why = 'needs a name and a plan'
  }
  for (const [san, reason] of line) {
    const r = ask('play', fen, san)
    if (r.error || r.san.replace(/[+#]/, '') !== san || !reason) { why = `${san}: ${r.error || r.san}`; break }
    fen = r.fen
  }
  if (!why && fen.split(' ')[1] !== o.side) why = 'must stop on the player\'s turn'
  if (why) { bad++; console.log(o.id, b.name, why) }
}
// Endgame lessons: winnable or drawn as they claim, and won or held when both sides play their best.
const ENDGAMES = load('endgames.js', 'ENDGAMES'), ENDING = load('endgames.js', 'ENDING'), tables = {}
for (const l of ENDGAMES) {
  const table = tables[l.kind] ??= ask('table', l.kind).table, win = l.aim === 'win', start = ENDING.value(table, l.fen)
  let fen = l.fen, why = win === start > 0 ? '' : 'has the wrong result', status = 'playing'
  const seen = [fen], play = m => { const r = ask('play', fen, m.squares); fen = r.fen; status = ask('view', fen, ...seen).status; seen.push(fen) }
  const worth = m => ENDING.after(table, fen, m.squares), queen = m => m.squares.endsWith('q')
  for (let n = 0; !why && n < 80 && status === 'playing'; n++) {
    const moves = ask('view', fen).moves, own = n % 2 === 0
    if (win && own) {
      // A new queen only counts if it's safe.
      if (moves.some(queen) && ENDING.value(table, fen) === 1) { if (n + 1 !== start) why = `took ${n + 1} half-moves, not ${start}`; break }
      play(moves.filter(m => !m.squares[4] && worth(m)).sort((a, b) => worth(a) - worth(b))[0])
      if (l.kind !== 'p' && status === 'checkmate' && n + 2 !== start) why = `took ${n + 1} half-moves, not ${start - 1}`
    } else if (win) play(ENDING.stubborn(table, fen, moves)[0])
    else if (own) { const good = moves.filter(m => !worth(m)); if (good.length) play(good[n % good.length]); else why = 'cannot be held' }
    else play(await ENDING.trickiest(table, fen, moves, async m => { const next = ask('play', fen, m.squares).fen; return {fen: next, moves: ask('view', next).moves} }, seen))
  }
  if (!why && win && l.kind !== 'p' && status !== 'checkmate') why = `ended in ${status}`
  if (process.argv[2]) console.log(l.id, start, seen.length - 1, 'half-moves', status)
  if (why) { bad++; console.log(l.id, why) }
}
console.log(`${PUZZLES.length} puzzles, ${OPENINGS.length} openings with ${branches} more branches, ${ENDGAMES.length} endgame lessons, ${bad} bad`)
process.exitCode = bad ? 1 : 0
