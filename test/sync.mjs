// Accounts: how two devices are merged, then two browsers against a stand-in for the server: node test/sync.mjs
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {ok} from './lib.mjs'
const read = f => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8')
const {SYNC, STATS, LEVEL, SAFETY} = new Function(`${['level.js', 'stats.js', 'clock.js', 'safety.js', 'sync.js'].map(read).join('\n')}; return {SYNC, STATS, LEVEL, SAFETY}`)()

const none = {won: {}, lines: {}, days: {}, back: {}, past: [], skill: {...LEVEL.NEW}, safe: {...SAFETY.NEW}, guard: {...SAFETY.GAME}, day: null, mistakes: {}}
const m = SYNC.merge.progress, slip = (id, due, box = 0) => ({id, due, box})
const a = {...none, won: {x: 1}, days: {'2026-01-01': 1}, mistakes: {p: slip('p', 5), q: slip('q', 5)}, back: {z: 1}}
ok('the same in another order is the same', SYNC.flat({a: 1, b: {c: 2, d: 3}}) === SYNC.flat({b: {d: 3, c: 2}, a: 1}) && SYNC.flat([1, 2]) !== SYNC.flat([2, 1]))
let r = m(undefined, a, {...none, won: {y: 1}, mistakes: {p: slip('p', 9, 1)}})
ok('a first meeting keeps what both have', r.won.x && r.won.y && r.mistakes.q && r.mistakes.p.box === 1)
ok('without anything in the account, nothing changes', SYNC.flat(m(undefined, a, undefined)) === SYNC.flat(a))
const noticed = {...none, guard: SAFETY.played(SAFETY.GAME, true, true)}, {guard: _, ...older} = noticed
ok('an account saved by an older page keeps the score from games', m(noticed, noticed, older).guard.saw === 1 && m(none, none, noticed).guard.saw === 1)
r = m(a, {...a, mistakes: {p: a.mistakes.p}, won: {x: 1, y: 1}}, {...a, back: {}, won: {x: 1, w: 1}})
ok('what one device took away stays away, and both add', !r.mistakes.q && !r.back.z && Object.keys(r.won).sort().join() === 'w,x,y')
r = m(a, {...a, mistakes: {p: a.mistakes.p}}, {...a, mistakes: {...a.mistakes, q: slip('q', 99, 2)}})
ok('but not if the other went on with it', r.mistakes.q.box === 2)
const day = (date, ids, won) => ({date, ids, won, lean: []})
ok('a day\'s practice adds up', Object.keys(m(undefined, {...none, day: day('2026-01-02', ['a', 'b'], {a: 1})}, {...none, day: day('2026-01-02', ['a', 'b'], {b: 1})}).day.won).length === 2)
ok('and the later day counts', m(undefined, {...none, day: day('2026-01-02', ['a'], {})}, {...none, day: day('2026-01-03', ['b'], {})}).day.date === '2026-01-03')
r = m(a, {...a, skill: {...LEVEL.NEW, games: 3}}, {...a, skill: {...LEVEL.NEW, games: 7}})
ok('the level comes from where more was played', r.skill.games === 7)
ok('merging twice changes nothing more', SYNC.flat(m(r, r, r)) === SYNC.flat(r))
ok('links from emails are read', SYNC.link('#access_token=a&refresh_token=b&expires_in=3600&type=recovery').type === 'recovery' && /expired/.test(SYNC.link('#error=access_denied&error_code=otp_expired&error_description=x').error) && SYNC.link('') === null && SYNC.link('#top') === null)

// The stand-in: accounts, keys that run out, and rows that change only if their number is still the same.
const users = [], rows = new Map(), keys = new Map(), seen = {rest: 0, writes: 0, clash: 0}
let down = false, life = 3600, meddle = null, confirm_first = true
const enter = u => { const access = `a${Math.random()}`, refresh = `r${Math.random()}`; keys.set(access, u); keys.set(refresh, u); return {access_token: access, refresh_token: refresh, expires_in: life, user: {id: u.id, email: u.email}} }
const shuffled = x => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort((a, b) => a.length - b.length || (a < b ? 1 : -1)).map(k => [k, shuffled(x[k])])) : x
const serve = async route => {
  const q = route.request(), url = new URL(q.url()), say = (status, x) => route.fulfill({status, body: x === undefined ? '' : JSON.stringify(x), headers: {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}})
  if (q.method() === 'OPTIONS') return say(200)
  if (down) return route.abort()
  const body = q.postDataJSON(), path = url.pathname, me = keys.get(q.headers().authorization?.slice(7)), at = k => url.searchParams.get(k)
  if (q.headers().apikey !== SYNC.KEY) return say(401, {message: 'no key'})
  if (path === '/auth/v1/signup') { const u = {id: `u${users.length}`, ...body, ready: !confirm_first}; users.push(u); return say(200, confirm_first ? {id: u.id, email: u.email} : enter(u)) }
  if (path === '/auth/v1/token') {
    if (at('grant_type') === 'refresh_token') { const u = keys.get(body.refresh_token); keys.delete(body.refresh_token); return u ? say(200, enter(u)) : say(400, {error_code: 'refresh_token_not_found', msg: 'gone'}) }
    const u = users.find(u => u.email === body.email && u.password === body.password)
    return !u ? say(400, {error_code: 'invalid_credentials', msg: 'x'}) : u.ready ? say(200, enter(u)) : say(400, {error_code: 'email_not_confirmed', msg: 'x'})
  }
  if (path === '/auth/v1/recover') return say(200, {})
  if (!me) return say(401, {message: 'JWT expired'})
  if (path === '/auth/v1/user') { if (body) me.password = body.password; return say(200, {id: me.id, email: me.email}) }
  if (path === '/auth/v1/logout') return say(204)
  if (path === '/rest/v1/rpc/delete_account') { users.splice(users.indexOf(me), 1); for (const k of rows.keys()) if (k.startsWith(me.id)) rows.delete(k); return say(204) }
  seen.rest++
  const id = `${me.id} ${at('kind')?.slice(3) || body?.kind}`
  if (q.method() === 'GET') return say(200, [...rows].filter(([k]) => at('kind') ? k === id : k.startsWith(`${me.id} `)).map(([, x]) => shuffled(x)))
  if (meddle) { meddle(id); meddle = null }
  seen.writes++
  if (q.method() === 'POST') { if (rows.has(id)) return say(409, {code: '23505'}); rows.set(id, body); return say(201, [{rev: body.rev}]) }
  if (rows.get(id)?.rev !== +at('rev').slice(3)) { seen.clash++; return say(200, []) }
  rows.set(id, body); say(200, [{rev: body.rev}])
}
const TYPES = {html: 'text/html', js: 'text/javascript', json: 'application/json'}
const server = createServer((q, r) => { const f = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; try { r.writeHead(200, {'content-type': TYPES[f.split('.').pop()] || 'application/octet-stream'}).end(readFileSync(new URL(`../web/${f}`, import.meta.url))) } catch { r.writeHead(404).end() } })
await new Promise(done => server.listen(0, done))
const PAGE = `http://localhost:${server.address().port}/`, {chromium} = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), errors = []
const device = async (before = {}) => {
  const c = await browser.newContext({viewport: {width: 390, height: 844}, serviceWorkers: 'block'}), p = await c.newPage()
  p.on('pageerror', e => errors.push(e.message))
  await c.route(/^https:/, r => r.request().url().startsWith(SYNC.URL) ? serve(r) : r.abort())
  await p.addInitScript(x => { if (/^http/.test(location.protocol) && !localStorage.length) for (const k in x) localStorage.setItem(k, JSON.stringify(x[k])) }, before)
  await p.goto(PAGE); await said(p, 'head', 'Your move')
  return p
}
const said = (p, id, pattern) => p.waitForFunction(([id, x]) => new RegExp(x).test(document.getElementById(id).textContent), [id, pattern], {timeout: 12000}).catch(async () => { throw Error(`expected "${pattern}", #${id} says: ${await p.innerText(`#${id}`)}`) })
const panel = async p => { if (!await p.evaluate(() => document.getElementById('account').open)) await p.click('#to-account') }
const sign_in = async (p, email, password) => {
  await panel(p)
  await p.fill('#email', email); await p.fill('#sign-in [name=password]', password); await p.click('#enter')
}
const store = (p, k) => p.evaluate(k => JSON.parse(localStorage.getItem(k)), k), solved = async p => Object.keys((await store(p, 'chess-coach-puzzles')).won).sort().join()
const push = async p => { await panel(p); await p.click('#sync'); await said(p, 'synced', 'Saved to your account'); await p.click('#account-close') }
const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', bad = {id: FEN.split(' ').slice(0, 4).join(' '), fen: FEN, best: 'e2e4', san: 'g4', rating: 'blunder', box: 0, due: 1, ideas: {missed: [], allowed: ['mate']}}
try {
  const p = await device({'chess-coach-puzzles': {won: {'mate1-1': 1}}, 'chess-coach-mistakes': [bad]})
  ok('nothing is asked of the server without an account', !seen.rest && await p.isVisible('#to-account'))
  ok('signing in is offered at the top, on one row with room to spare', await p.evaluate(async () => {
    await document.fonts.ready; document.body.style.width = '360px'
    const all = [...document.querySelectorAll('h1, #to-stats, #to-account')].map(e => e.getBoundingClientRect()), fits = Math.max(...all.map(r => r.top)) < Math.min(...all.map(r => r.bottom)) && all[1].left - all[0].right >= 16
    document.body.style.width = ''; return fits
  }))
  await p.click('#to-stats'); ok('the progress page says where it\'s kept', await p.isVisible('#unsafe')); await p.click('#unsafe-go')
  ok('and leads to the account', await p.isVisible('#sign-in') && await p.isHidden('#stats')); await p.click('#swap')
  ok('a new account asks for a new password', await p.getAttribute('#sign-in [name=password]', 'autocomplete') === 'new-password' && await p.isHidden('#forgot') && /only used for signing in/.test(await p.innerText('#sign-in')))
  await p.fill('#email', 'ann@example.com'); await p.fill('#sign-in [name=password]', 'short'); await p.click('#enter')
  ok('a short password isn\'t sent', !users.length)
  await p.fill('#sign-in [name=password]', 'long enough'); await p.click('#enter'); await said(p, 'synced', 'open the link')
  await sign_in(p, 'ann@example.com', 'long enough'); await said(p, 'synced', 'isn\'t confirmed')
  users[0].ready = true
  await sign_in(p, 'ann@example.com', 'wrong pass'); await said(p, 'synced', 'don\'t belong together')
  await sign_in(p, 'ann@example.com', 'long enough'); await said(p, 'synced', 'Saved to your account')
  ok('progress from before goes to the account', rows.get('u0 progress').data.won['mate1-1'] === 1 && Object.keys(rows.get('u0 progress').data.mistakes).length === 1)
  if (process.env.SHOT) { await p.screenshot({path: process.env.SHOT}) }

  const q = await device({'chess-coach-puzzles': {won: {'mate1-2': 1}}})
  if (process.env.SHOT) { await q.screenshot({path: process.env.SHOT.replace('.png', '3.png')}); await panel(q); await q.screenshot({path: process.env.SHOT.replace('.png', '2.png')}) }
  await sign_in(q, 'ann@example.com', 'long enough'); await said(q, 'synced', 'Saved to your account')
  ok('a second device gets it, and adds its own', await solved(q) === 'mate1-1,mate1-2' && (await store(q, 'chess-coach-mistakes')).length === 1)
  await push(p)
  ok('which comes back to the first', await solved(p) === 'mate1-1,mate1-2')
  const quiet = seen.writes; await push(p); await push(q)
  ok('nothing is written when nothing changed', seen.writes === quiet)

  // Removing a mistake on one device removes it on the other.
  ok('signed in, it says so', await p.innerText('#to-account') === 'Account' && await p.isHidden('#unsafe'))
  await p.click('#to-puzzles'); await p.selectOption('#theme', 'mine'); await said(p, 'say', 'You played g4')
  await p.click('[data-s=e2]'); await p.click('[data-s=e4]'); await said(p, 'head', 'Right'); await p.click('#remove'); await push(p); await push(q)
  ok('what is removed on one is removed on the other', !(await store(q, 'chess-coach-mistakes')).length && !(await store(p, 'chess-coach-mistakes')).length)

  // Saved by itself a few seconds after a change, and another device got in between.
  meddle = id => { const x = rows.get(id); rows.set(id, {...x, rev: x.rev + 1, data: {...x.data, won: {...x.data.won, 'mate1-9': 1}}}) }
  await q.click('#to-puzzles'); await said(q, 'say', 'your move')
  const line = await q.evaluate(() => PUZZLES.find(z => z.id === 'mate1-3').line[0])
  await q.click('[data-id=mate1-3]'); await said(q, 'say', 'your move'); await q.click(`[data-s=${line.slice(0, 2)}]`); await q.click(`[data-s=${line.slice(2, 4)}]`); await said(q, 'head', 'Solved')
  for (let i = 0; i < 60 && !rows.get('u0 progress').data.won['mate1-3']; i++) await q.waitForTimeout(150)
  ok('it saves by itself, and loses nothing when two devices save at once', seen.clash === 1 && Object.keys(rows.get('u0 progress').data.won).sort().join() === 'mate1-1,mate1-2,mate1-3,mate1-9')

  // Out of reach, then back with a key that ran out.
  down = true; await panel(q); await q.click('#sync'); await said(q, 'synced', 'safe in this browser')
  down = false; await q.evaluate(() => { const x = JSON.parse(localStorage.getItem('chess-coach-account')); x.until = 0; localStorage.setItem('chess-coach-account', JSON.stringify(x)) })
  await q.reload(); await said(q, 'synced', 'Saved to your account')
  ok('a key that ran out is renewed', (await store(q, 'chess-coach-account')).until > Date.now())
  await q.evaluate(() => { const x = JSON.parse(localStorage.getItem('chess-coach-account')); x.until = 0; x.refresh = 'gone'; localStorage.setItem('chess-coach-account', JSON.stringify(x)) })
  await q.reload(); await said(q, 'synced', 'Sign in again')
  ok('and says so where it\'s seen', await q.innerText('#to-account') === 'Sign in')
  ok('a key that\'s refused asks to sign in again, and keeps the progress', (await solved(q)).includes('mate1-3') && await store(q, 'chess-coach-account') === null)

  // A link from an email signs in, asks for a new password, and leaves the address clean.
  const x = enter(users[0]), l = await device()
  await l.goto('about:blank'); await l.goto(`${PAGE}#access_token=${x.access_token}&refresh_token=${x.refresh_token}&expires_in=3600&type=recovery`); await said(l, 'synced', 'choose a new password')
  ok('a reset link leads to a new password', !l.url().includes('token') && await l.isVisible('#renew'))
  await l.fill('#new-password', 'even longer one'); await l.click('#renew button'); await said(l, 'synced', 'is saved')
  ok('which counts from then on', users[0].password === 'even longer one' && (await solved(l)).includes('mate1-1'))

  // Another player on the same browser.
  confirm_first = false
  await panel(p); await p.click('#sign-out'); await said(p, 'synced', 'signed out')
  await p.click('#swap'); await p.fill('#email', 'bob@example.com'); await p.fill('#sign-in [name=password]', 'long enough')
  p.once('dialog', d => d.dismiss()); await p.click('#enter'); await said(p, 'synced', 'nothing was changed')
  ok('a different account doesn\'t take over unasked', (await solved(p)).includes('mate1-1') && !rows.has('u1 progress'))
  ok('without a confirmation email, a new account works at once', users[1]?.email === 'bob@example.com')
  p.once('dialog', d => d.accept()); await sign_in(p, 'bob@example.com', 'long enough'); await said(p, 'synced', 'Saved to your account')
  ok('and when it does, nothing is mixed', await solved(p) === '' && !Object.keys(rows.get('u1 progress').data.won).length && Object.keys(rows.get('u0 progress').data.won).length === 4)
  p.once('dialog', d => d.accept()); await p.click('#close-account'); await said(p, 'synced', 'is deleted')
  ok('an account can be deleted', users.length === 1 && !rows.has('u1 progress') && await p.isVisible('#sign'))
  await p.click('#account-close')
  const over = await device({'chess-coach': {fens: ['7k/5Q2/6K1/8/8/8/8/8 w - - 0 1'], log: [], side: 'w', level: '1', flip: false}})
  await over.click('[data-s=f7]'); await over.click('[data-s=g7]'); await said(over, 'head', 'You win')
  ok('a finished game offers to save', await over.isVisible('#keep-safe') && await p.isHidden('#keep-safe'))
  if (process.env.SHOT) await over.screenshot({path: process.env.SHOT.replace('.png', '4.png')})
  ok('it fits a phone', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
} catch (e) { ok(`accounts: ${String(e.message).slice(0, 400)}`, false) }
ok(`no errors ${errors}`, !errors.length)
await browser.close(); server.close()
