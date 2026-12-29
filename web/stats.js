// What the progress page is worked out from: finished games against the computer, and games brought in from elsewhere.
//
// A finished game is {t, r, n, b, l, s}: when it ended, the result (1, 0.5, 0, or null if it was left undecided), how
// many of the player's moves the coach judged, how many of those were mistakes (also those taken back), the strength
// that was picked, and the computer's step if the game was played at the player's own level. `c` is the clock, if there was one, and `h` is
// what CLOCK.split made of it.
const STATS = {
  MOST: 500,
  /** Reads saved games, leaving out what makes no sense. */
  read: list => (Array.isArray(list) ? list : []).filter(x => x && Number.isInteger(x.t) && x.t > 1.7e12 && x.t < Date.now() + 864e5 &&
    [0, .5, 1, null].includes(x.r) && Number.isInteger(x.n) && Number.isInteger(x.b) && x.b >= 0 && x.b <= x.n && x.n < 2000 &&
    ['me', '1', '2', '3', '4'].includes(x.l) && (x.c === undefined || CLOCK.is(x.c)) && (x.h === undefined || STATS.is_split(x.h)) && (x.s === undefined || Number.isInteger(x.s) && x.s >= 1 && x.s <= LEVEL.TOP))
    .map(({t, r, n, b, l, s, c, h}) => ({t, r, n, b, l, ...s && {s}, ...c && {c}, ...h && {h: h.slice(0, 7)}})).slice(-STATS.MOST),
  is_split: h => Array.isArray(h) && h.length === 7 && h.every(v => Number.isInteger(v) && v >= 0 && v < 1000) && [0, 2, 4].every(k => h[k + 1] <= h[k]),
  /** Habits over games with a clock, given as {h, r}: how often each kind of move goes wrong, and what stands out. A kind only stands
      out if it goes wrong clearly more often than unhurried moves do, and there are enough moves to tell. */
  habits: games => {
    const [quick, calm, short] = [0, 2, 4].map(k => { const n = games.reduce((s, x) => s + x.h[k], 0), b = games.reduce((s, x) => s + x.h[k + 1], 0); return {n, b, rate: n ? 10 * b / n : 0} })
    const enough = games.length >= 3 && calm.n >= 30, worse = x => x.n >= 20 && x.b >= 3 && x.rate >= 1.4 * calm.rate, lost = games.filter(x => x.r === 0)
    return {
      quick, calm, short, enough, rushing: !enough || quick.n < 20 ? null : worse(quick), pressed: enough && worse(short),
      ran_short: games.filter(x => x.h[4]).length, lost: lost.length, unused: lost.filter(x => x.h[6] > 50).length,
    }
  },
  /** Both lists as one, by time, with each game once. */
  merge: (a, b) => [...new Map([...b, ...a].map(x => [x.t, x])).values()].sort((x, y) => x.t - y.t).slice(-STATS.MOST),
  /** Mistakes in every ten moves, over some games. */
  rate: games => 10 * games.reduce((sum, x) => sum + x.b, 0) / games.reduce((sum, x) => sum + x.n, 0),
  /** Compares the latest games with as many before them, or says nothing if there are too few. */
  trend: games => {
    const k = Math.min(10, games.length >> 1)
    if (k < 3) return null
    const now = STATS.rate(games.slice(-k)), before = STATS.rate(games.slice(-2 * k, -k))
    return {k, now, before, way: Math.abs(now - before) < Math.max(.1, .15 * before) ? 'same' : now < before ? 'fewer' : 'more'}
  },
  /** The longest run of days in a row. */
  longest: days => {
    let best = 0
    for (const d of Object.keys(days).filter(d => days[d])) {
      const at = new Date(`${d}T12:00`), on = n => days[DAILY.date(-n, at)]
      if (on(-1)) continue
      let n = 1
      while (on(n)) n++
      best = Math.max(best, n)
    }
    return best
  },
}
