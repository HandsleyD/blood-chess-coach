// Checks how games from elsewhere are read and fetched: node test/import.mjs [file.pgn]
import {readFileSync} from 'node:fs'
import {load, ok} from './lib.mjs'
const IMPORT = load('import.js', 'IMPORT')
if (process.argv[2]) { console.log(IMPORT.sort(IMPORT.parse(readFileSync(process.argv[2], 'utf8')))); process.exit() }
const moves = text => IMPORT.parse(text).map(g => g.moves.join(' ')).join(' / ')
ok('plain moves', moves('1. e4 e5 2. Nf3 Nc6') === 'e4 e5 Nf3 Nc6' && moves('1.e4 e5 2.Nf3 Nc6 1-0') === 'e4 e5 Nf3 Nc6' && moves('e4 e5') === 'e4 e5')
ok('comments, clocks, marks and side lines are left out',
  moves('1. e4! {[%clk 0:02:59.9]} 1... e5?! $6 {a (b) 1. d4} (1... c5 2. Nf3 (2. c3 d5) 2... d6) 2. Nf3 ; the rest of the line 2... f6\n2... Nc6+ 3. Bb5# *') === 'e4 e5 Nf3 Nc6 Bb5')
ok('castling with zeros and letters, and promotions', moves('1. 0-0 O-O-O 2. 0-0-0+ e8=Q+ 3. exd8Q# 0-1') === 'O-O O-O-O O-O-O e8=Q exd8Q')
ok('several games, with or without a result', moves('[White "A"]\n[Black "B"]\n\n1. e4 e5 1/2-1/2\n\n[White "C"]\n\n1. d4\n\n[White "D"]\n[Result "0-1"]\n\n1. c4 c5 0-1 1. g3 g6') === 'e4 e5 / d4 / c4 c5 / g3 g6')
const timed = c => IMPORT.sort(IMPORT.parse(`[White "Ann"]\n[Black "Bob"]\n[TimeControl "${c}"]\n\n1. e4 {[%clk 0:03:00]} (1. d4 {[%clk 9:09:09]}) 1... e5 { [%eval 0.2] [%clk 0:02:59.9] } 2. Nf3 {nice} Nc6 {[%clk 1:00:01]} *`), 'Ann')[0]
ok('clock times are read, also with gaps', JSON.stringify(timed('180+2').clocks) === '[180,179.9,null,3601]' && timed('180+2').control === '180+2')
ok('games by post have no clock', !timed('1/86400').clocks && !timed('-').clocks)
ok('unclosed or odd text does no harm', ['', '(', '{', '[White "', ') ) 1. e4', '[]', '\u0000\ufeff', '%'.repeat(9)].every(t => Array.isArray(IMPORT.parse(t))))
let t = performance.now(); IMPORT.parse('[White "' + '\\"'.repeat(2e5)); IMPORT.parse('{'.repeat(3e4)); IMPORT.parse('1. e4 e5 '.repeat(1e5))
ok(`nor does very long text: ${Math.round(performance.now() - t)} ms`, performance.now() - t < 3000)
const theirs = IMPORT.sort(IMPORT.parse('[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "2026.12.01"]\n[White "Ann"]\n[Black "Bob"]\n[Result "0-1"]\n[CurrentPosition "x"]\n[UTCDate "2026.12.01"]\n[UTCTime "20:16:35"]\n[Link "https://www.chess.com/game/live/1"]\n\n1. e4 {[%clk 0:02:59.9]} 1... e5 {[%clk 0:02:58]} 2. Nf3 {[%clk 0:02:57.1]} 0-1\n'), 'ann')[0]
ok('a game as Chess.com writes it', theirs.moves.join(' ') === 'e4 e5 Nf3' && theirs.id === 'https://www.chess.com/game/live/1' && theirs.side === 'w' && theirs.result === '0-1' && theirs.time === '20:16:35')
const game = (White, Black, more = {}) => ({tags: {White, Black, ...more}, moves: ['e4', 'e5']})
ok('your name decides the side, whatever its case', IMPORT.sort([game('Ann', 'Bob')], 'bOB')[0].side === 'b' && IMPORT.sort([game('Ann', 'Bob')])[0].side === '' && IMPORT.sort([game('Ann', 'Bob')], 'Cy')[0].side === '')
ok('without a name, it is the one in every game', IMPORT.sort([game('Ann', 'Bob'), game('Cy', 'ann')]).map(g => g.side).join() === 'w,b' && IMPORT.sort([game('Ann', 'Bob'), game('Ann', 'Bob')])[0].side === '')
ok('newest first, and at most 20', (a => a.length === 20 && a[0].date === '2026-01-30')(IMPORT.sort(Array.from({length: 30}, (_, i) => game('Ann', `B${i}`, {UTCDate: `2026.01.${String(i + 1).padStart(2, '0')}`})), 'Ann')))
ok('other kinds of chess are left out', IMPORT.sort([game('Ann', 'Bob', {Variant: 'Chess960'}), game('Ann', 'Cy', {Variant: 'Standard'}), game('Ann', 'Di', {Variant: 'Atomic'})], 'Ann').length === 1)
// Stand-ins for the two sites.
const asked = [], answers = {}
globalThis.fetch = async url => { asked.push(url); const a = answers[url]; return {status: a === undefined ? 404 : a.status || 200, ok: a !== undefined && !a.status, json: async () => a, text: async () => a} }
const base = 'https://api.chess.com/pub/player/ann/games', month = (n, count, rules = 'chess') => ({games: Array.from({length: count}, (_, i) => ({rules, pgn: `${n}.${i}`, end_time: n * 100 + i}))})
answers[`${base}/archives`] = {archives: [`${base}/2026/01`, `${base}/2026/02`, `${base}/2026/03`]}
answers[`${base}/2026/03`] = month(3, 8); answers[`${base}/2026/02`] = {games: [...month(2, 15).games, ...month(2, 5, 'chess960').games]}
const got = (await IMPORT.fetch('chesscom', 'Ann')).split('\n\n')
ok('Chess.com: the latest months, newest first, no further than needed', got.length === 20 && got[0] === '3.7' && got[8] === '2.14' && asked.length === 3)
const fails = (site, name) => IMPORT.fetch(site, name).then(() => '', e => e.message)
answers['https://lichess.org/api/games/user/busy?max=20&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence&clocks=true'] = {status: 429}
ok('unknown players and a busy site are told apart', await fails('chesscom', 'nobody') === 'missing' && await fails('lichess', 'nobody') === 'missing' && await fails('lichess', 'busy') === 'busy')
