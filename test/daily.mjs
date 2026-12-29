// Checks which positions daily practice picks, and how it counts days in a row: node test/daily.mjs
import {execFileSync} from 'node:child_process'
import {load, ok} from './lib.mjs'
const DAILY = load('daily.js', 'DAILY'), PUZZLES = load('puzzles.js', 'PUZZLES')
if (process.env.TZ && process.argv[2] === 'dates') {
  // Every hour of two years: the dates must go back one day at a time, also when the clocks change.
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2028, 0, 1); t += 36e5) {
    const now = new Date(t), seen = [0, 1, 2, 3].map(ago => DAILY.date(ago, now)), days = seen.map(d => Date.parse(d) / 864e5)
    if (days.some((d, i) => i && days[i - 1] - d !== 1) || seen[0] !== `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`) { console.log(now, seen); process.exit(1) }
  }
  process.exit()
}
const zones = ['UTC', 'Europe/London', 'America/New_York', 'Asia/Kolkata', 'Pacific/Auckland', 'America/Santiago', 'Pacific/Kiritimati', 'Australia/Lord_Howe']
const wrong = zones.filter(TZ => { try { execFileSync(process.execPath, [process.argv[1], 'dates'], {env: {...process.env, TZ}}); return false } catch { return true } })
ok(`dates are right in ${zones.length} time zones, also when the clocks change ${wrong}`, !wrong.length)

const now = new Date(2026, 11, 29, 9), on = (...ago) => Object.fromEntries(ago.map(a => [DAILY.date(a, now), 1])), row = (...ago) => DAILY.streak(on(...ago), now)
ok('days in a row are counted', row() === 0 && row(0) === 1 && row(0, 1, 2) === 3 && row(0, 2, 3) === 1)
ok('today not being done yet doesn\'t break a row, but a missed day does', row(1, 2) === 2 && row(2, 3) === 0)

const kind = id => PUZZLES.find(p => p.id === id)?.theme, due = n => Array.from({length: n}, (_, i) => ({id: `m${i}`, due: 100 - i}))
const pick = more => DAILY.pick({due: [], back: {}, puzzles: PUZZLES, won: {}, ...more})
ok('a first day has five new puzzles, from easier to harder', pick().map(kind).join() === 'mate1,win,mate2,win,mate3')
ok('mistakes come first, the longest due before others, and at most three', (a => a.length === 5 && a.slice(0, 3).join() === 'm8,m7,m6' && a.slice(3).every(kind))(pick({due: due(9)})))
const back = {'mate3-1': 1, 'win-1': 1, 'mate2-1': 1}
ok('then up to two that needed help', (a => a[0] === 'm0' && back[a[1]] && back[a[2]] && !back[a[3]] && a.length === 5)(pick({due: due(1), back})))
const all = Object.fromEntries(PUZZLES.map(p => [p.id, 1])), {'win-5': _, ...most} = all
let right = true
for (let i = 0; i < 500; i++) for (const won of [{}, all, most]) {
  const a = pick({won, due: due(i % 5), back: i % 2 ? back : {}})
  if (a.length !== 5 || new Set(a).size !== 5 || won === most && !(i % 2) && !a.includes('win-5')) right = false
}
ok('there are always five different ones, new ones as long as there are any', right)
