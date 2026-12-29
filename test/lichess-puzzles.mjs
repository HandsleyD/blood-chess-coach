// Picks puzzles for each theme from Lichess's puzzle file, which is public domain (https://database.lichess.org/#puzzles):
//   node test/lichess-puzzles.mjs lichess_db_puzzle.csv [EACH] > new-puzzles.jsonl
// Only well-liked ones that Lichess and src/themes.blood give the same theme, spread evenly from easy to fairly hard.
import {readFileSync} from 'node:fs'
import {coach} from './lib.mjs'
const ask = await coach(), EASY = 700, HARD = 1700, each = +(process.argv[3] || 24)
const TAGS = {fork: ['fork'], pin: ['pin'], skewer: ['skewer'], discovered: ['discoveredAttack'], defender: ['capturingDefender', 'deflection'],
  trapped: ['trappedPiece'], backrank: ['backRankMate'], sacrifice: ['sacrifice'], queening: ['promotion']}
const need = Object.fromEntries(Object.keys(TAGS).map(t => [t, Array.from({length: each}, (_, i) => EASY + (HARD - EASY) * (i + .5) / each)]))
for (const row of readFileSync(process.argv[2], 'utf8').split('\n').slice(1)) {
  const [, before, moves = '', rating, , liked, plays, tags = ''] = row.split(','), line = moves.split(' '), has = tags.split(' ')
  if (line.length > 6 || liked < 92 || plays < 2000) continue
  for (const t in TAGS) {
    const slot = need[t].findIndex(r => Math.abs(r - rating) <= (HARD - EASY) / each / 2)
    if (slot < 0 || !TAGS[t].some(x => has.includes(x))) continue
    const {fen, error} = ask('play', before, line[0])
    if (error || !ask('themes', fen, line.slice(1).join(' ')).themes.includes(t)) continue
    const theme = has.includes('mate') ? `mate${line.length / 2}` : 'win'
    if (theme !== 'win') {   // Lichess allows any checkmate at the end, but here there must be just one
      const last = line.slice(1, -1).reduce((f, m) => ask('play', f, m).fen, fen)
      if (ask('view', last).moves.filter(m => m.san.endsWith('#')).length !== 1) continue
    }
    need[t].splice(slot, 1)
    console.log(JSON.stringify({theme, fen, line: line.slice(1), rating: +rating}))
    break
  }
}
console.error('still missing', JSON.stringify(Object.fromEntries(Object.entries(need).map(([t, x]) => [t, x.length]))))
