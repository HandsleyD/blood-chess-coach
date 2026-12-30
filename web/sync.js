// Keeps progress in an account, so that it's safe and the same on every device. Everything still works without one.
// The database is described in supabase/schema.sql: a player can only reach their own rows, so the key here is public.
const SYNC = {
  URL: 'https://hgbwycrjfdgshycunomt.supabase.co', KEY: 'sb_publishable_TZHWAbKckBdWVO2mxvER2w_5smCSLo1',

  /** A value as text, the same whatever order its keys are in: the database puts them in its own. */
  flat: x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v),
  /** Merges what two devices made of `base`, what they last had in common. If only one of them changed something, that
      counts, even if it was taken away. If both did, `both` decides. */
  three: (base, mine, theirs, both) => {
    const [b, m, t] = [base, mine, theirs].map(SYNC.flat)
    return m === t || t === b ? mine : m === b ? theirs : mine === undefined ? theirs : theirs === undefined ? mine : both(mine, theirs)
  },
  each: (base, mine, theirs, both) => {
    const out = {}
    for (const k of new Set([...Object.keys(mine || {}), ...Object.keys(theirs || {})])) {
      const v = SYNC.three(base?.[k], mine?.[k], theirs?.[k], both)
      if (v !== undefined) out[k] = v
    }
    return out
  },
  first: m => m,
  merge: {
    progress: (b, m, t) => ({
      ...Object.fromEntries(['won', 'lines', 'days', 'back'].map(k => [k, SYNC.each(b?.[k], m[k], t?.[k], SYNC.first)])),
      past: STATS.merge(m.past, STATS.read(t?.past)),
      skill: LEVEL.read(SYNC.three(b?.skill, m.skill, t?.skill, (m, t) => t.games > m.games ? t : m)),
      safe: SAFETY.read(SYNC.three(b?.safe, m.safe, t?.safe, (m, t) => t.n > m.n ? t : m)),
      // A page from before this existed knows nothing of it, which doesn't mean it's gone.
      guard: SAFETY.read_game(!t?.guard ? m.guard : SYNC.three(b?.guard, m.guard, t.guard, (m, t) => t.n + t.calm > m.n + m.calm ? t : m)),
      day: SYNC.three(b?.day, m.day, t?.day, (m, t) => !m || !t ? m || t : t.date !== m.date ? t.date > m.date ? t : m
        : t.ids.join() === m.ids.join() ? {...m, won: {...t.won, ...m.won}} : Object.keys(t.won).length > Object.keys(m.won).length ? t : m) ?? null,
      // The later date is the more recent practice.
      mistakes: SYNC.each(b?.mistakes, m.mistakes, t?.mistakes, (m, t) => t.due > m.due ? t : m),
    }),
    games: (b, m, t) => SYNC.each(b, m, t, (m, t) => !m.bad && t.bad ? t : m),
  },

  /** Asks the server something. Fails with `offline` if it can't be reached, else with its `status` and a reason. */
  ask: async (path, {method = 'GET', body, token, headers = {}} = {}) => {
    let r
    try {
      r = await fetch(SYNC.URL + path, {method, body: body && JSON.stringify(body), headers: {apikey: SYNC.KEY, ...body && {'Content-Type': 'application/json'}, ...token && {Authorization: `Bearer ${token}`}, ...headers}})
    } catch { throw Object.assign(Error('offline'), {offline: true}) }
    const text = await r.text()
    let x = null
    try { x = text && JSON.parse(text) } catch {}
    if (!r.ok) throw Object.assign(Error(x?.msg || x?.message || x?.error_description || `error ${r.status}`), {status: r.status, code: x?.error_code || x?.code || '', offline: r.status >= 500})
    return x
  },
  /** What the server says when signing in goes wrong, in plain words. */
  why: e => e.offline ? 'The account can\'t be reached just now. Your progress is safe in this browser. Try again later.'
    : ({
      invalid_credentials: 'That email and password don\'t belong together. If you\'re new here, choose Create an account.',
      email_not_confirmed: 'Your email isn\'t confirmed yet. Open the link in the email you were sent, then sign in.',
      user_already_exists: 'There\'s already an account with that email. Sign in instead.', email_exists: 'There\'s already an account with that email. Sign in instead.',
      weak_password: 'That password is too easy to guess. Choose a longer one.', same_password: 'That\'s your old password. Choose a new one.',
      over_email_send_rate_limit: 'Too many emails were sent in the last hour. Try again later.', over_request_rate_limit: 'Too many tries. Wait a few minutes.',
      email_address_not_authorized: 'This site can\'t send email to that address yet.', email_address_invalid: 'That email address doesn\'t work.',
    })[e.code] || (e.status === 429 ? 'Too many tries. Wait a few minutes.' : `That didn't work: ${e.message}.`),
  session: x => x?.access_token ? {access: x.access_token, refresh: x.refresh_token, until: Date.now() + (+x.expires_in || 3600) * 1000, ...x.user && {id: x.user.id, email: x.user.email}} : null,
  /** What a link from an email brings along in the page's address, or null. */
  link: hash => {
    const x = Object.fromEntries(new URLSearchParams(hash.slice(1)))
    return x.access_token && x.refresh_token ? {type: x.type, session: SYNC.session(x)} : x.error_description || x.error ? {error: x.error_code === 'otp_expired' ? 'That link has expired or was already used.' : x.error_description || x.error} : null
  },
}
