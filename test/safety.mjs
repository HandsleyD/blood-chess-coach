// "Is it safe?": the score, then the verdicts, checked against counting the material by playing captures out.
import {coach, load, ok, POSITIONS} from './lib.mjs'
const S = load('safety.js', 'SAFETY'), x = {fen: '4k3/8/8/8/8/5N2/8/4K3 w - - 0 1', move: 'f3e5', why: 'guard'}
let s = S.after(S.NEW, x, false)
ok('a wrong answer counts and comes back', s.n === 1 && !s.right && s.miss.guard === 1 && s.back.length === 1 && !S.due(s))
for (let i = 0; i < 4; i++) s = S.after(s, {...x, move: `f3h${i + 1}`}, true)
ok('after four others', S.due(s)?.move === 'f3e5' && s.row === 4)
ok('and is gone once it\'s right', !S.after(s, x, true).back.length)
ok('nothing changes the first score', S.NEW.n === 0 && !S.NEW.back.length)
ok('a habit shows only with enough wrong answers', S.habit(s) === '' && /lose their guard/.test(S.habit({miss: {guard: 4, moved: 1}})) && /safe/.test(S.habit({miss: {alarm: 5}})) && S.habit({miss: {guard: 3, moved: 3}}) === '')
ok('a saved score is checked', S.read(JSON.parse(JSON.stringify(s))).back.length === 1 && S.read({n: 1, right: 2, row: 0}).n === 0 && S.read(null).n === 0 && !S.read({n: 1, right: 0, row: 0, back: [{fen: '<b>', move: 'a1a2', at: 1}]}).back.length)

let q = S.GAME
for (let i = 0; i < 24; i++) q = S.played(q, true, i > 11)
q = S.played(S.played(q, false, true), false, false)
ok('in games, it counts what was noticed', q.n === 24 && q.saw === 12 && q.calm === 2 && q.right === 1 && q.last === '0'.repeat(8) + '1'.repeat(12) && S.GAME.n === 0)
ok('and says so', /noticed 12 of the 24 times.*last 10, you noticed 10\..*danger in 1 of 2 safe/.test(S.says(q)) && S.says(S.GAME) === '')
ok('a saved score from games is checked', S.read_game(JSON.parse(JSON.stringify(q))).saw === 12 && S.read_game({...q, saw: 99}).n === 0 && S.read_game({...q, last: '<b>'}).n === 0 && S.read_game(undefined).n === 0)
const falls = {verdict: 'loses', falls: ['e5']}, calm = {verdict: 'safe', falls: []}, bad = {bad: true, answer: 'c6e5', rating: 'blunder'}, good = {bad: false, answer: 'a7a6', rating: 'good'}
ok('it asks whenever something can be won, but not about a fair sacrifice', S.asks(falls, bad, true, 0, 1) && !S.asks(falls, {...bad, bad: false}, true, 9, 0) && !S.asks(falls, {...bad, answer: 'd8h4'}, true, 9, 0))
ok('and now and then about a safe move', S.asks(calm, good, true, 3, .1) && !S.asks(calm, good, true, 2, .1) && !S.asks(calm, good, true, 3, .5) && !S.asks(calm, good, false, 3, .1) && !S.asks({verdict: 'unclear', falls: []}, good, true, 3, .1))
ok('the answer has to name the piece', S.hit(['e5'], 'e5') && !S.hit(['e5'], '') && !S.hit(['e5'], 'a1') && S.hit([], '') && !S.hit([], 'e5'))

const ask = await coach(), WORTH = {p: 100, n: 320, b: 330, r: 500, q: 900, k: 0}
const at = (fen, sq) => { let f = 0; for (const c of fen.split(' ')[0].split('/')[8 - sq[1]]) { if (c > '0' && c < '9') f += +c; else if ('abcdefgh'[f++] === sq[0]) return c; if (f > 'abcdefgh'.indexOf(sq[0])) return '' } return '' }
/** The most the side to move can win by captures on one square, trying every one of them. */
const wins = (fen, sq) => {
  const prey = WORTH[at(fen, sq).toLowerCase()]
  return Math.max(0, ...ask('view', fen).moves.filter(m => m.squares.slice(2, 4) === sq && !'qrbn'.includes(m.squares[4] || '-')).map(m => prey - wins(ask('play', fen, m.squares).fen, sq)))
}
let wrong = 0, tried = 0
const kinds = {}
for (const p of POSITIONS.slice(0, 40)) for (const m of ask('view', p.fen).moves.filter((_, i) => i % 5 === 0 && !_.squares[4])) {
  const v = ask('safe', p.fen, m.squares), to = m.squares.slice(2, 4), {fen} = ask('play', p.fen, m.squares), got = WORTH[at(p.fen, to).toLowerCase()] || (m.san.includes('x') ? 100 : 0)
  const next = ask('view', fen)
  if (next.status !== 'playing' || next.moves.some(m => m.squares[4])) continue   // promotions muddle the count
  tried++; kinds[v.why || v.verdict] = (kinds[v.why || v.verdict] || 0) + 1
  const own = 'abcdefgh'.split('').flatMap(f => [1, 2, 3, 4, 5, 6, 7, 8].map(r => f + r)).filter(q => { const c = at(fen, q); return c && c < 'a' === (p.fen.split(' ')[1] === 'w') && !/k/i.test(c) })
  const lost = own.filter(q => wins(fen, q) - got >= 100)
  const fine = own.every(q => wins(fen, q) <= (q === to ? got + 49 : 0))
  if (v.verdict === 'loses' ? v.falls.join() !== lost.sort((a, b) => a[1] - b[1] || (a < b ? -1 : 1)).join() || !v.text || !v.falls.includes(v.taker.slice(2, 4)) : v.verdict === 'safe' ? !fine : lost.length) { wrong++; console.log(p.fen, m.san, JSON.stringify(v), lost.join()) }
}
ok(`${tried} verdicts agree with playing every capture out, but for ${wrong}: ${JSON.stringify(kinds)}`, tried > 200 && !wrong)
