// Brings in games played elsewhere: from Lichess or Chess.com by username, or from text in PGN, the format that every
// chess program can save. The browser asks the site itself, and only for public games.
const IMPORT = {
  MOST: 20,
  /** Reads the games in a PGN text, as [{tags, moves}]. Comments, clock times, marks and side lines are left out. */
  parse: text => {
    const all = [], TOKEN = /\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]|\{([^}]*)(?:\}|$)|;[^\n]*|([()])|\$\d+|(1-0|0-1|1\/2-1\/2|\*)(?=\s|$|[[({;])|((?:O-O|0-0)(?:-[O0])?)|\d+\.*|([^\s(){};[\]$]+)|./gs
    let game = null, depth = 0
    for (const [, tag, value, note, bracket, result, castles, word] of text.matchAll(TOKEN)) {
      if (tag && (depth = 0, !game || game.over || game.moves.length)) all.push(game = {tags: {}, moves: [], over: false})
      if (tag) game.tags[tag] = value.replace(/\\(.)/g, '$1')
      else if (bracket) depth = Math.max(0, depth + (bracket === '(' ? 1 : -1))
      else if (depth) continue
      else if (note !== undefined) {
        const [, h, m, s] = note.match(/\[%clk (\d{1,3}):(\d\d):(\d\d(?:\.\d+)?)\]/) || []
        if (s && game?.moves.length) (game.clocks ??= [])[game.moves.length - 1] = h * 3600 + m * 60 + +s
      }
      else if (result) { if (game) { game.over = true; game.tags.Result ??= result } }
      else if (castles || word) {
        if (!game || game.over) all.push(game = {tags: {}, moves: [], over: false})
        const san = castles ? castles.replace(/0/g, 'O') : word.replace(/^\.+/, '').replace(/[!?+#]+$/, '')
        if (san && san !== 'e.p.') game.moves.push(san)
      }
    }
    return all.filter(g => g.moves.length)
  },
  /** The games worth keeping, newest first. `name` is the player's; without it, it's the one name that is in every game.
      A game whose `side` is empty still needs the player to say which side was theirs. */
  sort: (parsed, name = '') => {
    const same = (a, b) => a.toLowerCase() === b.toLowerCase(), names = g => [g.tags.White || '', g.tags.Black || '']
    const common = parsed.length > 1 ? names(parsed[0]).filter(n => /[^?\s]/.test(n) && parsed.every(g => names(g).some(x => same(x, n)))) : []
    const me = parsed.some(g => names(g).some(n => name && same(n, name))) ? name : common.length === 1 ? common[0] : ''
    return parsed.filter(g => /^(standard|from position|)$/i.test(g.tags.Variant || '')).map(({tags, moves, clocks}) => {
      const [white, black] = [tags.White || 'White', tags.Black || 'Black'], date = (tags.UTCDate || tags.Date || '').replace(/\./g, '-')
      return {
        id: tags.GameId || tags.Link || [white, black, date, tags.UTCTime, ...moves].join(' '), white: white.slice(0, 40), black: black.slice(0, 40),
        side: me && same(white, me) ? 'w' : me && same(black, me) ? 'b' : '', result: tags.Result || '*', date: /^\d{4}-\d\d-\d\d$/.test(date) ? date : '',
        time: tags.UTCTime || '', start: tags.FEN || '', moves: moves.slice(0, 600),
        // What the clock showed after each move, in seconds, if the game had one.
        ...clocks && /^\d{1,5}(\+\d{1,3})?$/.test(tags.TimeControl) && {control: tags.TimeControl, clocks: Array.from(clocks.slice(0, 600), c => c ?? null)},
      }
    }).filter(g => g.side || !me).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, IMPORT.MOST)
  },
  /** Fetches a player's latest games as PGN. Fails with 'missing' if there is no such player. */
  fetch: async (site, name) => {
    const get = async (url, kind) => {
      const r = await fetch(url, {credentials: 'omit', referrerPolicy: 'no-referrer'})
      if (r.status === 404 || r.status === 410) throw Error('missing')
      if (!r.ok) throw Error(r.status === 429 ? 'busy' : 'failed')
      return r[kind]()
    }
    const who = encodeURIComponent(name)
    if (site === 'lichess') return get(`https://lichess.org/api/games/user/${who}?max=${IMPORT.MOST}&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence&clocks=true`, 'text')
    // Chess.com keeps a list for each month, so this goes back until there are enough.
    const {archives} = await get(`https://api.chess.com/pub/player/${who.toLowerCase()}/games/archives`, 'json'), found = []
    for (const url of archives.slice(-6).reverse()) {
      if (!url.startsWith('https://api.chess.com/')) continue
      const {games} = await get(url, 'json')
      found.push(...games.filter(g => g.rules === 'chess' && g.pgn).sort((a, b) => b.end_time - a.end_time).map(g => g.pgn))
      if (found.length >= IMPORT.MOST) break
    }
    return found.slice(0, IMPORT.MOST).join('\n\n')
  },
}
