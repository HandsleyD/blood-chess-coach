// The chess clock. A game's clock is {id, add, left: {w, b}}: the time it was set to, such as '5+3' for five minutes and
// three seconds more after each move, and what each side has left. Times are in milliseconds.
const CLOCK = {
  TIMES: ['3+2', '5+0', '5+3', '10+0', '10+5', '15+10'],
  is: id => /^\d{1,2}\+\d{1,2}$/.test(id),
  start: id => { const [min, add] = id.split('+').map(Number); return {id, add: add * 1000, mark: min * 60000, left: {w: min * 60000, b: min * 60000}} },
  name: id => { const [min, add] = id.split('+'); return `${min} min${+add ? ` + ${add} sec` : ''}` },
  /** Minutes and seconds, and tenths when it gets close. */
  show: ms => {
    const s = Math.max(0, ms) / 1000, two = n => String(n).padStart(2, '0')
    return s < 10 ? `0:${(Math.floor(s * 10) / 10).toFixed(1).padStart(4, '0')}` : `${Math.floor(s / 60)}:${two(Math.floor(s) % 60)}`
  },
  /** How long the computer takes over a move: about as long as fits the game, less in the opening and when time is short. */
  wait: ({id, left}, side, made, random = Math.random()) => {
    const usual = made < 6 ? 700 : Math.min(3000, Math.max(900, parseInt(id) * 400))
    return Math.max(250, Math.min(usual * (.4 + 1.2 * random), left[side] / 15))
  },
  /** A length of time in words. */
  words: ms => ms < 1000 ? 'under a second' : ms < 59500 ? `${Math.round(ms / 1000)} second${Math.round(ms / 1000) === 1 ? '' : 's'}` : `${Math.floor(Math.round(ms / 1000) / 60)} min ${Math.round(ms / 1000) % 60} sec`,
  /** What each move took, from what the clock showed after it: [{ms, left}], or null where that isn't known. `control` is as in
      PGN, such as '180+2'. The first two moves say nothing, since clocks start differently. */
  spent: (clocks, control) => {
    const add = +(control.split('+')[1] || 0)
    return clocks.map((c, i) => i < 2 || c == null || clocks[i - 2] == null ? null : {ms: Math.max(0, Math.round((clocks[i - 2] + add - c) * 1000)), left: Math.round(c * 1000)})
  },
  /** Where a player's time went. `moves` are theirs, as {i, ms, left, slip}, and `base` is what they started with. Finds what a move
      usually took, mistakes made in half that or less with time to spare, the longest thinks, and where time got short. */
  study: (moves, base) => {
    if (moves.length < 5) return null
    const middle = all => [...all].sort((a, b) => a - b)[all.length >> 1], usual = middle(moves.map(m => m.ms)), slips = moves.filter(m => m.slip), short = m => m.left < base * .1
    const first = moves.findIndex(short), late = first < 0 ? [] : moves.slice(first + 1)
    return {
      usual, slips: slips.length, hasty: slips.filter(m => m.ms <= usual / 2 && !short(m)),
      long: moves.filter(m => m.ms >= Math.max(3 * usual, base * .04)).sort((a, b) => b.ms - a.ms).slice(0, 2).sort((a, b) => a.i - b.i),
      short: first < 0 ? null : {i: moves[first].i, slips: late.filter(m => m.slip).length},
      careful: slips.length > 1 && !slips.some(m => m.ms <= usual / 2) && middle(slips.map(m => m.ms)) >= usual, left: moves.at(-1).left,
    }
  },
  /** One game in short, for finding habits over many: how many moves were quick (half the usual time or less), unhurried, and made
      with under a tenth of the time left, each followed by how many of them were mistakes. Then the time left at the end, in percent. */
  split: (moves, base) => {
    const s = CLOCK.study(moves, base), out = [0, 0, 0, 0, 0, 0]
    if (!s) return null
    for (const m of moves) { const k = m.left < base * .1 ? 4 : m.ms <= s.usual / 2 ? 0 : 2; out[k]++; if (m.slip) out[k + 1]++ }
    return [...out, Math.max(0, Math.min(999, Math.round(100 * s.left / base)))]
  },
  /** Whether a side could still give checkmate: a lone king can't, nor with just one knight or bishop. */
  can_win: (fen, side) => {
    const own = fen.split(' ')[0].replace(side === 'w' ? /[^A-Z]/g : /[^a-z]/g, '').toLowerCase().replace('k', '')
    return /[pqr]/.test(own) || own.length > 1
  },
}
