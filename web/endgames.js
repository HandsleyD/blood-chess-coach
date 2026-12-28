// Endgame lessons. `kind` is the piece that decides the ending: q, r or p, always White's. `aim` is what the
// player is after, and the player is whoever moves first. Keep the ids: saved progress uses them.
const ENDGAMES = [
  {id: 'end-queen-finish', name: 'Queen: finish it off', about: 'Checkmate a king on the edge', kind: 'q', aim: 'win', fen: '6k1/1Q6/8/5K2/8/8/8/8 w - - 0 1',
    how: 'The other king is stuck on the edge. Bring your own king up, then give checkmate with the queen next to it. Watch for stalemate: if the king has no move and isn\'t in check, it\'s a draw.',
    tip: 'The queen needs your king beside her to give checkmate.'},
  {id: 'end-queen', name: 'Queen: the whole job', about: 'Checkmate from the middle of the board', kind: 'q', aim: 'win', fen: '8/8/4k3/8/8/8/8/3QK3 w - - 0 1',
    how: 'Use the queen like a fence. Make the other king\'s space smaller without giving pointless checks. Once it\'s on the edge, leave it a square to move to and walk your king over.',
    tip: 'Make the king\'s space smaller, or bring your own king closer.'},
  {id: 'end-rook-finish', name: 'Rook: finish it off', about: 'Checkmate a king on the edge', kind: 'r', aim: 'win', fen: '3k4/7R/8/4K3/8/8/8/8 w - - 0 1',
    how: 'The rook already holds the king on the edge. Checkmate comes when the kings face each other with one square between them and the rook gives check along the edge.',
    tip: 'Get your king opposite theirs, and check only when they face each other.'},
  {id: 'end-rook-box', name: 'Rook: push it back', about: 'Drive the king one row at a time', kind: 'r', aim: 'win', fen: '8/3k4/7R/8/4K3/8/8/8 w - - 0 1',
    how: 'The rook cuts the board in two. When the kings face each other, a check from the side forces the other king back a row. When they don\'t, improve your king or make a waiting move with the rook.',
    tip: 'Keep the rook\'s fence up, and let your king do the walking.'},
  {id: 'end-rook', name: 'Rook: the whole job', about: 'Checkmate from the middle of the board', kind: 'r', aim: 'win', fen: '8/8/8/4k3/8/8/8/K6R w - - 0 1',
    how: 'Three steps: fence the king in with the rook, bring your king up to guard the rook, then squeeze until there\'s no room left. It takes patience, and you have fifty moves.',
    tip: 'Fence the king in, then bring your own king up.'},
  {id: 'end-race', name: 'Pawn: win the race', about: 'Can the king catch the pawn?', kind: 'p', aim: 'win', fen: '8/8/8/8/P4k2/8/6K1/8 w - - 0 1',
    how: 'Picture a square with one side running from the pawn to the end of the board. If the other king can step into it, it catches the pawn. Here every move counts.',
    tip: 'Your king is too far away to help. Think about who gets there first.'},
  {id: 'end-escort', name: 'Pawn: king first', about: 'Your king clears the way', kind: 'p', aim: 'win', fen: '4k3/8/3K4/4P3/8/8/8/8 w - - 0 1',
    how: 'A pawn that runs ahead of its king gets stuck. Put your king in front of it, so that it controls the squares the pawn has to cross.',
    tip: 'The king goes in front of the pawn.'},
  {id: 'end-opposition', name: 'Pawn: the opposition', about: 'Make the other king give way', kind: 'p', aim: 'win', fen: '8/8/4k3/8/4K3/8/4P3/8 w - - 0 1',
    how: 'The kings face each other, and whoever has to move must give way. That\'s called the opposition. Right now it\'s your move, so find a way to hand the turn to Black.',
    tip: 'You want this same position with Black to move.'},
  {id: 'end-pawn', name: 'Pawn: the whole job', about: 'From the start square to a queen', kind: 'p', aim: 'win', fen: '6k1/8/8/8/8/8/4P3/4K3 w - - 0 1',
    how: 'Leave the pawn at home and march your king up in front of it. Take the opposition when the kings meet, and only push the pawn when that helps your king.',
    tip: 'King first, pawn later.'},
  {id: 'end-hold', name: 'Hold the draw', about: 'Stop a pawn that has its king\'s help', kind: 'p', aim: 'draw', fen: '8/8/4k3/8/4PK2/8/8/8 b - - 0 1',
    how: 'You\'re a pawn down, but you can save this. Face the white king whenever you can, so that it can\'t get past. When you have to go back, go straight back in front of the pawn.',
    tip: 'Face the white king if you can. If not, step straight back in front of the pawn.'},
  {id: 'end-corner', name: 'Hold the corner', about: 'Why a pawn on the edge is weak', kind: 'p', aim: 'draw', fen: '8/4k3/8/PK6/8/8/8/8 b - - 0 1',
    how: 'A pawn on the edge can\'t win if your king reaches the corner in front of it, because nothing can chase you out. Hurry over.',
    tip: 'Head for the corner in front of the pawn.'},
]

/** Reads the tables that Blood works out (see src/endgame.blood). A value of 0 means White can't win; otherwise
 *  it counts the half-moves left, plus one: to checkmate, or to a safe queen or rook for a pawn. */
const ENDING = {
  pieces(fen) {
    const out = {}
    fen.split(' ')[0].split('/').forEach((row, r) => {
      let f = 0
      for (const c of row) { if (c > '0' && c < '9') f += +c; else out[c] = (7 - r) * 8 + f++ }
    })
    return out
  },
  at(table, white, {K, k, ...rest}) {
    const p = Object.values(rest)[0]
    return p === undefined ? 0 : table.charCodeAt((white ? 0 : 262144) + K * 4096 + k * 64 + p) - 35
  },
  value(table, fen) { return this.at(table, fen.split(' ')[1] === 'w', this.pieces(fen)) },
  /** The value after a move, given as squares such as e2e4. Not for promotions. */
  after(table, fen, squares) {
    const on = this.pieces(fen), white = fen.split(' ')[1] === 'w'
    const [from, to] = [0, 2].map(i => squares.charCodeAt(i) - 97 + (squares[i + 1] - 1) * 8)
    for (const p in on) if (on[p] === to) delete on[p]
    for (const p in on) if (on[p] === from) on[p] = to
    return this.at(table, !white, on)
  },
  /** How many of White's own moves are left. */
  moves: (kind, value) => kind === 'p' ? Math.ceil(value / 2) : Math.floor(value / 2),
  /** Black's most stubborn moves in a lost ending. */
  stubborn(table, fen, moves) {
    const all = moves.map(m => [m, this.after(table, fen, m.squares) || 999]), top = Math.max(...all.map(a => a[1]))
    return all.filter(a => a[1] === top).map(a => a[0])
  },
  /** White's trickiest move in a drawn ending: the one that leaves the fewest right answers. `answers` gives the
   *  legal moves after a move, as {fen, moves}, and `seen` holds the earlier positions. */
  async trickiest(table, fen, moves, answers, seen) {
    let best = null, low = Infinity
    for (const m of moves) {
      const next = await answers(m), right = next.moves.filter(a => !this.after(table, next.fen, a.squares))
      const lost = right.some(a => { const left = this.pieces(next.fen), to = a.squares.charCodeAt(2) - 97 + (a.squares[3] - 1) * 8; return left.P === to })
      const again = seen.filter(f => f.split(' ').slice(0, 2).join() === next.fen.split(' ').slice(0, 2).join()).length
      const score = (next.moves.length ? right.length / next.moves.length : 2) + (lost ? 2 : 0) + again - (m.san[0] === 'K' ? 0 : .01)
      if (score < low) { low = score; best = m }
    }
    return best
  },
}
