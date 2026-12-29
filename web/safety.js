// Keeps score of the "Is it safe?" drill, in which the player says whether a move leaves something to be taken.
// `back` holds the ones they got wrong, as {fen, move, at}: each returns once `at` answers have been given.
const SAFETY = {
  NEW: {n: 0, right: 0, row: 0, miss: {}, back: []},
  /** How a piece can fall (see `safety` in src/coach.blood), to follow "You most often overlook". */
  WHY: {
    moved: 'pieces that land where they can be taken',
    guard: 'pieces that lose their guard, because the piece you move was protecting them',
    ignored: 'pieces that were already in danger before your move',
    opened: 'pieces that come under attack when you open a line',
  },
  /** The score after an answer to a position `x`, given as {fen, move, why}, where `why` is empty for a safe move. */
  after: (s, {fen, move, why}, right) => {
    const n = s.n + 1, miss = {...s.miss}, back = s.back.filter(b => b.fen !== fen || b.move !== move)
    if (!right) { miss[why || 'alarm'] = (miss[why || 'alarm'] || 0) + 1; back.push({fen, move, at: n + 4}) }
    return {n, right: s.right + right, row: right ? s.row + 1 : 0, miss, back: back.slice(-20)}
  },
  due: s => s.back.find(b => b.at <= s.n),
  /** What stands out in the wrong answers, once there are enough of them. */
  habit: s => {
    const all = Object.entries(s.miss).sort((a, b) => b[1] - a[1]), sum = all.reduce((t, x) => t + x[1], 0)
    if (sum < 5 || all[0][1] < .4 * sum || all[0][1] === all[1]?.[1]) return ''
    return all[0][0] === 'alarm' ? 'You most often see danger in moves that are safe.' : `You most often overlook ${SAFETY.WHY[all[0][0]]}.`
  },
  /** A saved score, checked. */
  read: s => {
    const is = v => Number.isInteger(v) && v >= 0
    if (!s || ![s.n, s.right, s.row].every(is) || s.right > s.n || s.row > s.right) return {...SAFETY.NEW}
    const miss = Object.fromEntries([...Object.keys(SAFETY.WHY), 'alarm'].filter(k => is(s.miss?.[k]) && s.miss[k]).map(k => [k, s.miss[k]]))
    const back = (Array.isArray(s.back) ? s.back : []).filter(b => b && /^[pnbrqkPNBRQK1-8/]{17,71} [wb] [KQkq-]{1,4} (-|[a-h][36]) \d{1,3} \d{1,4}$/.test(b.fen) && /^([a-h][1-8]){2}[qrbn]?$/.test(b.move) && is(b.at))
    return {n: s.n, right: s.right, row: s.row, miss, back: back.map(({fen, move, at}) => ({fen, move, at})).slice(-20)}
  },
}
