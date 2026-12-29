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
