// The computer's 20 steps, and how it matches the player: node test/level.mjs
import {START, coach, load, ok} from './lib.mjs'
const LEVEL = load('level.js', 'LEVEL'), ask = await coach(true)
ok('a win moves up, a loss down, and a draw with an equal not at all', LEVEL.after({at: 6, games: 0}, 6, 1).at > 8 && LEVEL.after({at: 6, games: 0}, 6, 0).at < 4 && LEVEL.after({at: 6, games: 0}, 6, .5).at === 6)
ok('later games count for less, but always for something', LEVEL.after({at: 6, games: 50}, 6, 1).at === 6.75)
ok('it stays on the ladder', LEVEL.after({at: 1, games: 0}, 1, 0).at === 1 && LEVEL.after({at: 20, games: 0}, 20, 1).at === 20)
ok('nonsense is not read', [null, {}, {at: 99, games: 1}, {at: 'x', games: 1}, {at: 5, games: -1}, {at: NaN, games: 0}].every(x => LEVEL.read(x).at === LEVEL.NEW.at))
// Players of every strength end up with close games.
let seed = 7
const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
for (const real of [3, 8, 13, 18]) {
  let won = 0, played = 0, off = 0
  for (let run = 0; run < 400; run++) for (let n = 0, skill = {...LEVEL.NEW}; n < 30; n++) {
    const step = LEVEL.step(skill), win = random() < 1 / (1 + 10 ** ((step - real) * .3)) ? 1 : 0
    if (n >= 8) { won += win; played++; off += Math.abs(step - real) }
    skill = LEVEL.after(skill, step, win)
  }
  ok(`a player worth level ${real} soon wins ${Math.round(100 * won / played)}% of games, and meets levels ${(off / played).toFixed(1)} away`, Math.abs(won / played - .5) < .07 && off / played < 1.6)
}
// The real thing: steps far apart must be far apart in strength.
const game = (white, black, n) => {
  let fen = START
  for (let i = 0; i < 200; i++) {
    const v = ask('view', fen), w = fen.split(' ')[1] === 'w'
    if (v.status !== 'playing') return v.status === 'checkmate' ? w ? 0 : 1 : .5
    fen = ask('play', fen, (i < 4 ? v.moves[(n * 7 + i * 5) % v.moves.length] : ask('climb', fen, w ? white : black, n * 1000 + i)).squares).fen
  }
  const lead = ask('weigh', fen).score * (fen.split(' ')[1] === 'w' ? 1 : -1)
  return lead > 300 ? 1 : lead < -300 ? 0 : .5
}
for (const [low, high] of [[1, 5], [5, 9], [9, 13], [12, 16]]) {
  let score = 0
  for (let n = 0; n < 24; n++) score += n % 2 ? game(high, low, n >> 1) : 1 - game(low, high, n >> 1)
  ok(`level ${high} beats level ${low}: ${score} of 24`, score >= 17)
}
ok('every step has a legal answer', Array.from({length: 20}, (_, i) => ask('climb', START, i + 1, 3)).every(m => m.squares))
