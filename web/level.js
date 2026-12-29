// Matching the computer to the player. Its strength has 20 steps, each beating the one below in about two games out of
// three (see `LADDER` in src/engine.blood). `skill` is where on that ladder the player seems to stand.
const LEVEL = {
  TOP: 20,
  NEW: {at: 6, games: 0},
  /** The step to play next. */
  step: skill => Math.min(LEVEL.TOP, Math.max(1, Math.round(skill.at))),
  /** The player's place after a game on `step`: 1 for a win, 0.5 for a draw and 0 for a loss. The first games move it
      a lot, and later ones less. An expected result moves it less than a surprise. */
  after: ({at, games}, step, result) => {
    const expected = 1 / (1 + 10 ** ((step - at) * .25)), most = Math.max(1.5, 8 / (1 + games * .4))
    return {at: Math.min(LEVEL.TOP, Math.max(1, at + most * (result - expected))), games: games + 1}
  },
  /** Reads a saved place, or starts anew if it makes no sense. */
  read: x => Number.isFinite(x?.at) && x.at >= 1 && x.at <= LEVEL.TOP && Number.isInteger(x.games) && x.games >= 0 ? {at: x.at, games: x.games} : {...LEVEL.NEW},
}
