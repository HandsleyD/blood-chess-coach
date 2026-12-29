// The ideas that puzzles and mistakes are sorted by. src/themes.blood finds them. Each has its name in a list, its name
// for a single case, and what it is.
const THEMES = {
  free: ['Hanging pieces', 'hanging piece', 'A piece isn\'t protected well enough, so you can simply take it.'],
  fork: ['Forks', 'fork', 'One piece attacks two things at once, and only one of them can be saved.'],
  pin: ['Pins', 'pin', 'A piece can\'t move, because its own king stands behind it.'],
  skewer: ['Skewers', 'skewer', 'A valuable piece has to step aside, and what stood behind it is lost.'],
  discovered: ['Discovered attacks', 'discovered attack', 'One piece moves out of the way, and the piece behind it attacks.'],
  defender: ['Removing a defender', 'removed defender', 'Take the piece that protects something, or lure it away.'],
  trapped: ['Trapped pieces', 'trapped piece', 'A piece is attacked and has no safe square left.'],
  backrank: ['Back-rank checkmates', 'back-rank checkmate', 'The king is boxed in behind its own men.'],
  sacrifice: ['Sacrifices', 'sacrifice', 'Give something up now to get more back, or to checkmate.'],
  queening: ['Making a queen', 'new queen', 'Get a pawn to the far end of the board.'],
  mate: ['Checkmates', 'checkmate', 'The king is attacked and can\'t get away.'],
}
/** What mistakes have in common: the themes that turn up in at least three, the most frequent first. */
const common = mistakes => Object.keys(THEMES).map(id => {
  const missed = mistakes.filter(m => m.ideas?.missed.includes(id)).length, allowed = mistakes.filter(m => m.ideas?.allowed.includes(id)).length
  return {id, missed, allowed, all: mistakes.filter(m => m.ideas?.missed.includes(id) || m.ideas?.allowed.includes(id)).length}
}).filter(x => x.all >= 3).sort((a, b) => b.all - a.all)
