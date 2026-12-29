// The chess clock. A game's clock is {id, add, left: {w, b}}: the time it was set to, such as '5+3' for five minutes and
// three seconds more after each move, and what each side has left. Times are in milliseconds.
const CLOCK = {
  TIMES: ['3+2', '5+0', '5+3', '10+0', '10+5', '15+10'],
  is: id => /^\d{1,2}\+\d{1,2}$/.test(id),
  start: id => { const [min, add] = id.split('+').map(Number); return {id, add: add * 1000, left: {w: min * 60000, b: min * 60000}} },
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
  /** Whether a side could still give checkmate: a lone king can't, nor with just one knight or bishop. */
  can_win: (fen, side) => {
    const own = fen.split(' ')[0].replace(side === 'w' ? /[^A-Z]/g : /[^a-z]/g, '').toLowerCase().replace('k', '')
    return /[pqr]/.test(own) || own.length > 1
  },
}
