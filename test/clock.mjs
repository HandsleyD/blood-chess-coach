// The chess clock: node test/clock.mjs
import {load, ok, START} from './lib.mjs'
const CLOCK = load('clock.js', 'CLOCK')
ok('every choice starts with the right time', CLOCK.TIMES.every(id => { const c = CLOCK.start(id); return CLOCK.is(id) && c.left.w === parseInt(id) * 60000 && c.left.b === c.left.w }) && CLOCK.start('3+2').add === 2000)
ok('time is shown in minutes and seconds, and tenths at the end', [300000, 61999, 10000, 9999, 50, 0, -5].map(CLOCK.show).join() === '5:00,1:01,0:10,0:09.9,0:00.0,0:00.0,0:00.0')
// Games of 100 moves: the computer must not run out of time, even without seconds added.
for (const id of CLOCK.TIMES) {
  const c = CLOCK.start(id), {add} = c
  let longest = 0
  for (let n = 0; n < 200; n += 2) { const w = CLOCK.wait(c, 'w', n, 1) + 50; longest = Math.max(longest, w); c.left.w += add - w }
  ok(`${id}: 100 moves leave the computer ${CLOCK.show(c.left.w)}, and none takes over ${(longest / 1000).toFixed(1)} s`, c.left.w > 5000 && longest < 5000)
}
ok('it knows who can still win', CLOCK.can_win(START, 'b') && !CLOCK.can_win('4k3/8/8/8/8/8/8/4KQ2 w - - 0 1', 'b') && !CLOCK.can_win('4kb2/8/8/8/8/8/8/4KQ2 w - - 0 1', 'b') &&
  CLOCK.can_win('4kbn1/8/8/8/8/8/8/4KQ2 w - - 0 1', 'b') && CLOCK.can_win('4k3/7p/8/8/8/8/8/4KQ2 w - - 0 1', 'b'))
// Where the time went.
ok('lengths of time are put in words', [400, 1000, 9400, 59400, 59600, 80000].map(CLOCK.words).join() === 'under a second,1 second,9 seconds,59 seconds,1 min 0 sec,1 min 20 sec')
ok('what a move took follows from the clock', JSON.stringify(CLOCK.spent([180, 180, 175, 178, 177, 100], '180+2')) === '[null,null,{"ms":7000,"left":175000},{"ms":4000,"left":178000},{"ms":0,"left":177000},{"ms":80000,"left":100000}]')
ok('gaps in the clock times are left out', CLOCK.spent([9, 9, null, 8, 7], '9').map(m => +!!m).join() === '0,0,0,1,0')
const game = (...all) => { let left = 300000; return all.map(([s, slip = false], n) => ({i: 2 * n, ms: s * 1000, left: left -= s * 1000, slip})) }
const s = CLOCK.study(game([10], [10], [2, true], [10], [60], [11], [12, true], [10]), 300000)
ok('it finds rushed mistakes and long thinks', s.usual === 10000 && s.slips === 2 && s.hasty.map(m => m.i).join() === '4' && s.long.map(m => m.i).join() === '8' && !s.short && !s.careful)
const late = CLOCK.study(game([60], [60], [60], [60], [40], [3, true], [2, true]), 300000)
ok('it finds where time got short, and doesn\'t call that rushing', late.short.i === 8 && late.short.slips === 2 && !late.hasty.length)
ok('it sees that care was taken', CLOCK.study(game([5], [5], [20, true], [5], [15, true], [5]), 300000).careful)
ok('a few moves say nothing', CLOCK.study(game([1], [1]), 300000) === null)
ok('a game in short counts quick, unhurried and late moves, and the mistakes in each', CLOCK.split(game([10], [10], [2, true], [10], [60], [11], [12, true], [10]), 300000).join() === '1,1,7,1,0,0,58' && CLOCK.split(game([60], [60], [60], [60], [40], [3, true], [2, true]), 300000).join() === '0,0,4,0,3,2,5')
