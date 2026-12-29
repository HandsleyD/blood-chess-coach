// What the progress page is worked out from: node test/stats.mjs
import {readFileSync} from 'node:fs'
import {ok} from './lib.mjs'
const web = f => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8')
const {STATS, DAILY} = new Function(`${web('daily.js')};${web('level.js')};${web('stats.js')};${web('clock.js')};return {STATS, DAILY}`)()
const T = Date.now() - 1e9, game = (i, b = 2, n = 20) => ({t: T + i, r: 1, n, b, l: 'me', s: 6}), many = (...bs) => bs.map((b, i) => game(i, b))
ok('good games are read as they were', JSON.stringify(STATS.read([game(1), {t: T, r: null, n: 12, b: 0, l: '2'}])) === JSON.stringify([game(1), {t: T, r: null, n: 12, b: 0, l: '2'}]))
ok('nonsense is left out', STATS.read([null, 1, {}, {...game(1), b: 30}, {...game(1), r: 2}, {...game(1), t: 5}, {...game(1), s: 99}, {...game(1), l: '<b>'}, {...game(1), n: 1e9}]).length === 0 && STATS.read('x').length === 0)
ok('only what is known is kept', !('evil' in STATS.read([{...game(1), evil: 1}])[0]))
ok('two histories become one, by time, with each game once', STATS.merge(many(1, 2, 3), [game(1, 2), game(-5), game(9)]).map(x => x.t - T).join() === '-5,0,1,2,9')
ok('a long history drops its oldest games', STATS.merge(Array.from({length: 600}, (_, i) => game(i)), []).length === STATS.MOST)
ok('long games weigh more than short ones', STATS.rate([game(0, 0, 10), game(1, 6, 50)]) === 1)
ok('it says nothing about a trend before six games', STATS.trend(many(1, 1, 1, 1, 1)) === null)
ok('it tells better from worse', STATS.trend(many(4, 4, 4, 1, 1, 1)).way === 'fewer' && STATS.trend(many(1, 1, 1, 4, 4, 4)).way === 'more')
ok('a small change is not called one', STATS.trend(many(10, 10, 10, 9, 10, 10)).way === 'same' && STATS.trend(many(0, 0, 0, 0, 0, 0)).way === 'same')
ok('it compares ten games with the ten before at most', STATS.trend(many(...Array(50).fill(1))).k === 10)
const on = (...ago) => Object.fromEntries(ago.map(a => [DAILY.date(a), 1]))
ok('the longest run is found', STATS.longest({}) === 0 && STATS.longest(on(3)) === 1 && STATS.longest(on(0, 1, 5, 6, 7, 8, 20)) === 4)
// Habits with a clock.
const h = (...h) => ({h, r: 0}), three = x => [x, x, x]
ok('rushing shows when quick moves go wrong more often', STATS.habits(three(h(10, 3, 20, 2, 0, 0, 60))).rushing === true)
ok('but not just because many moves are quick', STATS.habits(three(h(40, 4, 10, 1, 0, 0, 10))).rushing === false)
ok('few games or few quick moves say nothing', STATS.habits([h(30, 9, 60, 1, 0, 0, 5)]).rushing === null && STATS.habits(three(h(2, 2, 30, 1, 0, 0, 5))).rushing === null)
ok('time trouble shows', STATS.habits(three(h(10, 1, 20, 2, 10, 4, 0))).pressed && STATS.habits(three(h(10, 1, 20, 2, 10, 4, 0))).ran_short === 3)
ok('losses with time unused are counted', (x => x.unused === 2 && x.lost === 3)(STATS.habits([h(1, 0, 9, 1, 0, 0, 51), h(1, 0, 9, 1, 0, 0, 80), h(1, 0, 9, 1, 0, 0, 50), {...h(1, 0, 9, 1, 0, 0, 90), r: 1}])))
ok('no games, no trouble', STATS.habits([]).rushing === null)
ok('a saved split is checked', STATS.read([{...game(1), h: [1, 0, 9, 1, 0, 0, 50]}])[0].h.length === 7 && !STATS.read([{...game(1), h: [1, 2, 9, 1, 0, 0, 50]}, {...game(1), h: '<b>'}, {...game(1), h: [1]}]).length)
