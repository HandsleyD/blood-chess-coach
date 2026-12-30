// Turns progress into a file and back. A backup is only ever added to what's here: loading one never loses anything.
// Files can come from anywhere, so nothing from them is kept that wasn't checked: see `read`.
const BACKUP = {
  write: (game, done, mistakes, now = new Date()) => JSON.stringify({
    app: 'blood-chess', version: 1, saved: now.toISOString(),
    game: {start: game.fens[0], side: game.side, level: game.level, moves: game.log.map(m => [m.squares, m.rating || ''])},
    solved: Object.keys(done.won).filter(id => done.won[id]), lines: Object.keys(done.lines).filter(id => done.lines[id]),
    days: Object.keys(done.days).filter(d => done.days[d]),
    skill: done.skill, past: done.past, safe: done.safe, guard: done.guard,
    mistakes: mistakes.map(({fen, best, san, rating, box, due}) => ({fen, best, san, rating, box, due})),
  }, null, 1),
  /** What a file holds, checked, or null if it isn't a backup. `ids` and `lines` are the puzzles and lines there are. */
  read: (text, ids, lines) => {
    let b
    try { b = JSON.parse(text) } catch { return null }
    if (b?.app !== 'blood-chess' || b.version !== 1) return null
    const list = x => Array.isArray(x) ? x : [], is = (pattern, x) => typeof x === 'string' && pattern.test(x)
    const FEN = /^[pnbrqkPNBRQK1-8/]{17,71} [wb] (-|[KQkq]{1,4}) (-|[a-h][36]) \d{1,3} \d{1,4}$/, MOVE = /^([a-h][1-8]){2}[qrbn]?$/
    const RATINGS = ['best', 'good', 'inaccuracy', 'mistake', 'blunder', 'book', '']
    const m = b.game, moves = list(m?.moves)
    return {
      skill: LEVEL.read(b.skill), past: STATS.read(b.past), safe: SAFETY.read(b.safe), guard: SAFETY.read_game(b.guard), solved: list(b.solved).filter(id => ids.has(id)), lines: list(b.lines).filter(id => lines.has(id)),
      days: list(b.days).filter(d => is(/^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, d) && d <= new Date().toLocaleDateString('sv')),
      mistakes: list(b.mistakes).filter(m => m && is(FEN, m.fen) && is(MOVE, m.best) && is(/^[a-hKQRBNO1-8x=+#-]{2,10}$/, m.san) &&
        ['mistake', 'blunder'].includes(m.rating) && Number.isInteger(m.box) && m.box >= 0 && Number.isFinite(m.due))
        .map(({fen, best, san, rating, box, due}) => ({id: fen.split(' ').slice(0, 4).join(' '), fen, best, san, rating, box, due})),
      game: moves.length && moves.length < 1000 && is(FEN, m.start) && ['w', 'b'].includes(m.side) && ['me', '1', '2', '3', '4'].includes(m.level) &&
        moves.every(x => Array.isArray(x) && is(MOVE, x[0]) && RATINGS.includes(x[1])) ? {start: m.start, side: m.side, level: m.level, moves} : null,
    }
  },
}
