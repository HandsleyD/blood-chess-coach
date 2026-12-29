// Daily practice: which positions make up a day's set, and how many days in a row were finished.
// Days are written as calendar dates where the player is, such as 2026-12-29, so clock changes don't matter.
const DAILY = {
  SIZE: 5,
  /** The date some days ago. Counting from noon is safe on days that are an hour shorter or longer. */
  date: (ago = 0, now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - ago, 12).toLocaleDateString('sv'),
  /** Days in a row up to today, or up to yesterday if today isn't finished yet. */
  streak: (days, now) => {
    const first = days[DAILY.date(0, now)] ? 0 : 1
    let n = 0
    while (days[DAILY.date(first + n, now)]) n++
    return n
  },
  /** Picks a day's positions: up to three mistakes that are due, up to two puzzles that needed help on an earlier
      day, and then unsolved puzzles, from easier to harder. Those that win material are on a theme from `weak`, if any. */
  pick: ({due, back, puzzles, won, weak = []}, random = Math.random) => {
    const ids = [...due].sort((a, b) => a.due - b.due).slice(0, 3).map(m => m.id)
    ids.push(...puzzles.filter(p => back[p.id]).slice(0, Math.min(2, DAILY.SIZE - ids.length)).map(p => p.id))
    for (const kind of ['mate1', weak[0] || 'win', 'mate2', weak[1] || 'win', 'mate3'].slice(0, DAILY.SIZE - ids.length)) {
      const left = puzzles.filter(p => !ids.includes(p.id)), fresh = left.filter(p => !won[p.id])
      const from = [fresh.filter(p => p.theme === kind || p.also?.includes(kind)), fresh, left].find(all => all.length)
      ids.push(from[Math.floor(random() * from.length)].id)
    }
    return ids
  },
}
