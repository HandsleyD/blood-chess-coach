# Blood Chess

A chess game for learning, written in [Blood](https://github.com/anomalyco/blood). It comments on every move
you make. After a bad one it stops, explains the problem and offers to take the move back.

```text
> Ne4

Blunder: Ne4. Black can take the knight on e4 you just moved, with dxe4. Nothing is protecting it.
Overall it costs you about a knight or bishop.

You might want to take that back. Type y to try again, n to play on, or hint to see a better move.
```

## Play in the browser

Play it at **https://handsleyd.github.io/blood-chess-coach/**, or open `web/index.html`. It needs no install and works from disk. You can click, drag, tap or use the arrow keys and
Enter. The game is saved in your browser.

**Learn an opening** appears at the start of a game. It teaches 60 openings, 29 for White and 31 for Black, with the
reason for every move. Stockfish checked every line, and the risky gambits say so. Each opening has two to four lines: the computer varies its replies, and picks
ones you haven't learned yet first. If you leave the line, it offers to take you back. At the end you can play it again from memory.

**Review game** goes back over your moves, during or after a game. A graph shows who was ahead, and the key moments list
your costliest moves with better ones. You can try again from any point, and the full game stays available until you start
a new one.

**My mistakes**, under Puzzles, turns your own mistakes and blunders into puzzles, including the ones you took back. Any
good move solves one. It returns after a day and then three days, and counts as learned after three right answers. A
wrong try or a hint starts it over.

**Puzzles** has 57 positions: checkmate in one, checkmate in two, and winning material. They come from
computer-played games, and Stockfish checked that each has one clearly best answer. A wrong move goes back with a
comment. Seeing the answer means the puzzle doesn't count as solved until you do it unaided.

**Endgames** has 11 lessons: checkmate with a queen or a rook, turning a pawn into a queen, and holding a draw against
one. The computer defends as well as possible. Blood works out each of these endings completely, so the verdicts are
exact: the page says how many moves are left, and puts back any move that throws the result away.

**Offline:** the live site keeps itself on your device after the first visit, so it opens without a connection. To install
it on an iPhone, open it in Safari and choose Share, then Add to Home Screen. On Android and in desktop Chrome, use Install
in the browser's menu. A new version downloads in the background and appears the next time you open it.

After changing the Blood code, run `./build-web.sh` to rebuild `web/coach-wasm.js`. That needs `wasm-ld`, which comes
with LLVM's `lld`.

## Play in the terminal

You need Blood 0.0.25 and Clang 16 or newer. On macOS or Linux, see
[Blood's install steps](https://github.com/anomalyco/blood#get-started).

```sh
blood build app.main -o ./blood-chess
./blood-chess
```

| Option | Meaning |
|---|---|
| `--black` | Play Black |
| `--level 1`, `2` or `3` | How strong the computer is (default 2) |
| `--fen "POSITION"` | Start from a position in FEN |

Type moves as `e4`, `Nf3`, `O-O` or `g1f3`. The other commands are `hint`, `back`, `moves`, `board`, `help` and `quit`.

## How it judges a move

The engine looks 5 half-moves ahead, further where there are captures and checks. It compares your move with the
best one it found. Losing about 1.5 pawns or more is a mistake, and 2.5 or more is a blunder. Both pause the game.

Reasons are checked on the board: pieces that can be won, forks, pins, threats, protection, open lines and checkmates.
When none of those fits a slip, the coach looks one move deeper, then follows the likely line and says what is lost.
Small losses are worded as "may". If there is still no clear reason, it says so.

It isn't always right. On the 240 test positions, graded by Stockfish 16, it paused on 55 of 58 moves that lost 2.5
pawns or more, and on 3 of 102 that were fine. Quiet long-term plans are beyond it.

## Code

| File | Purpose |
|---|---|
| `src/chess.blood` | Rules, legal moves, FEN and move notation |
| `src/engine.blood` | Scores positions and picks the computer's moves |
| `src/coach.blood` | Rates and explains moves |
| `src/endgame.blood` | Works out simple endings completely |
| `src/game.blood` | A game as text in, text out |
| `src/main.blood` | The terminal program |
| `src/web.blood` | What the browser can ask the coach |
| `web/index.html` | The browser board |
| `web/sw.js`, `web/manifest.json` | Offline use and installing |
| `web/puzzles.js` | The puzzles |
| `web/openings.js` | The openings and their explanations |
| `web/endgames.js` | The endgame lessons |
| `test.sh`, `test/` | All the tests, described below |

## Tests

`./test.sh` runs everything in under a minute. It needs Blood, Node, and Playwright with Chromium.

| Test | What it checks |
|---|---|
| `blood test --release` | The rules, against [published move counts](https://www.chessprogramming.org/Perft_Results), and the advice |
| `node test/lessons.mjs` | Every puzzle and opening is legal and complete, and every endgame lesson works out as it says |
| `node test/accuracy.mjs` | Verdicts against Stockfish's grades in `test/positions.json`. Add `--list` to see the ones it gets wrong |
| `node test/offline.mjs` | The site without a connection, and updating to a new version |
| `node test/ui.mjs` | The page: moves, drags, keyboard, phone, layout, openings, endgames, review, practice, puzzles and saved games |
| `node test/speed.mjs` | How long the engine takes. Run it with nothing else running |
| `node test/fluid.mjs` | How fast the page responds and how smoothly it moves. Run it on its own too |

The time limits suit an ordinary computer, so a slow one may miss them. `test/make-positions.py` makes a new set of
graded positions, and needs Stockfish.

## Look

The drop, the red and the rough marker style nod to the [Blood](https://github.com/anomalyco/blood) language. The artwork
is this project's own, and the project isn't affiliated with Blood's makers.
