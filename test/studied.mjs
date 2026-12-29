// The page studies a position while the player thinks. Whatever they play then, the coach has to have an answer.
import {POSITIONS, coach, load, ok} from './lib.mjs'
const PUZZLES = load('puzzles.js', 'PUZZLES')
const studied = await coach(true), cold = await coach()
let asked = 0, silent = 0, same = 0, mates = 0
const all = [...PUZZLES.map(p => p.fen), ...POSITIONS.filter((_, i) => i % 4 === 0).map(p => p.fen)]
for (const [i, fen] of all.entries()) {
  const {moves} = cold('view', fen), m = moves[i * 7 % moves.length].squares, one = PUZZLES[i]?.theme === 'mate1'
  try {
    for (let k = i % 3; k >= 0; k--) studied('study', fen)
    const a = studied('judge', fen, m); studied('slip', fen, m); asked++
    if (one) { mates++; if (a.rating === cold('judge', fen, m).rating) same++ }
  } catch (e) { silent++; console.log('no answer', fen, m, String(e)); if (silent > 5) break }
}
ok(`answers after studying: ${asked} positions, ${silent} without an answer`, asked > 500 && !silent)
ok(`a missed checkmate in one gets the same verdict, studied or not: ${same} of ${mates}`, mates > 50 && same >= .97 * mates)
