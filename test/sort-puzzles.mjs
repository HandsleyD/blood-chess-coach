// Labels the puzzles in web/puzzles.js with their themes, and adds new ones where a theme has few:
//   node test/sort-puzzles.mjs [new-puzzles.jsonl [WANTED]]
// New ones come from lichess-puzzles.mjs or make-puzzles.py. Old puzzles keep their ids, as browsers remember those.
import {readFileSync, writeFileSync} from 'node:fs'
import {coach, load} from './lib.mjs'
const file = new URL('../web/puzzles.js', import.meta.url), ask = await coach(), all = load('puzzles.js', 'PUZZLES')
const themes = p => ask('themes', p.fen, p.line.join(' ')).themes
for (const p of all) p.also = themes(p)
const [, , more, wanted = 20] = process.argv, have = t => all.filter(p => p.also.includes(t)).length
if (more) {
  const known = new Set(all.map(p => p.fen.split(' ')[0]))
  const fresh = readFileSync(more, 'utf8').trim().split('\n').map(JSON.parse).filter(p => !known.has(p.fen.split(' ')[0]))
  for (const p of fresh) p.also = themes(p)
  // The rarest theme first. Of its puzzles, the easiest first, or if that isn't known the shortest.
  const count = t => fresh.filter(p => p.also.includes(t)).length + have(t)
  for (const t of [...new Set(fresh.flatMap(p => p.also))].sort((a, b) => count(a) - count(b)))
    for (const p of fresh.filter(p => p.also.includes(t)).sort((a, b) => a.rating - b.rating || a.line.length - b.line.length)) {
      if (have(t) >= wanted) break
      if (p.id) continue
      p.id = `${p.theme}-${Math.max(...all.filter(x => x.theme === p.theme).map(x => +x.id.split('-')[1])) + 1}`
      all.push(p)
    }
}
const kinds = ['mate1', 'mate2', 'mate3', 'win']
all.sort((a, b) => kinds.indexOf(a.theme) - kinds.indexOf(b.theme) || a.id.split('-')[1] - b.id.split('-')[1])
const line = ({id, theme, fen, line, also}) => `  ${JSON.stringify({id, theme, fen, line, ...also.length && {also}}).replace(/([:,])(?=["[])/g, '$1 ')},`
writeFileSync(file, `// Puzzles from computer-played games, in which Stockfish 16 checked that each has one clearly best answer, and from
// Lichess's public-domain collection (https://database.lichess.org/#puzzles).
// \`line\` alternates the solver's moves and the opponent's. \`also\` lists its themes, found by src/themes.blood.
// Keep ids stable: browsers remember them.
const PUZZLES = [\n${all.map(line).join('\n')}\n]\n`)
console.log(all.length, 'puzzles', Object.fromEntries([...new Set(all.flatMap(p => p.also))].map(t => [t, have(t)])))
