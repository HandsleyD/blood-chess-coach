# blood-chess-coach

A chess game for learning, written in [Blood](https://github.com/anomalyco/blood). It comments on every move
you make. After a bad one it stops, explains the problem and offers to take the move back.

```text
> Ne4

Blunder: Ne4. Black can take the knight on e4 you just moved, with dxe4. Nothing is protecting it.
Overall it costs you about a knight or bishop.

You might want to take that back. Type y to try again, n to play on, or hint to see a better move.
```

## Play in the browser

Open `web/index.html`. It needs no install and works from disk. You can click, drag, tap or use the arrow keys and
Enter. The game is saved in your browser.

**Learn an opening** appears at the start of a game. It teaches ten openings, five for each colour, with the reason for
every move. If you leave the line, it offers to take you back. At the end you can play it again from memory.

**Puzzles** has 57 positions: checkmate in one, checkmate in two, and winning material. They come from
computer-played games, and Stockfish checked that each has one clearly best answer. A wrong move goes back with a
comment. Seeing the answer means the puzzle doesn't count as solved until you do it unaided.

After changing the Blood code, run `./build-web.sh` to rebuild `web/coach-wasm.js`. That needs `wasm-ld`, which comes
with LLVM's `lld`.

## Play in the terminal

You need Blood 0.0.25 and Clang 16 or newer. On macOS or Linux, see
[Blood's install steps](https://github.com/anomalyco/blood#get-started).

```sh
blood build app.main -o ./chess-coach
./chess-coach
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

Reasons are checked on the board: pieces that can be won, forks, pins, missed checkmates and checkmate threats.
When none fits, the coach says it has no simple reason.

It isn't always right. On 172 test positions, compared with Stockfish 16, it paused on 45 of 49 moves that
lost 2 pawns or more, and on 2 of 86 moves that were fine. Quiet long-term plans are beyond it.

## Code

| File | Purpose |
|---|---|
| `src/chess.blood` | Rules, legal moves, FEN and move notation |
| `src/engine.blood` | Scores positions and picks the computer's moves |
| `src/coach.blood` | Rates and explains moves |
| `src/game.blood` | A game as text in, text out |
| `src/main.blood` | The terminal program |
| `src/web.blood` | What the browser can ask the coach |
| `web/index.html` | The browser board |
| `web/puzzles.js` | The puzzles |
| `web/openings.js` | The openings and their explanations |
| `check-lessons.mjs` | Plays every puzzle and opening through the Blood rules |

Run `blood test --release`, and `node check-lessons.mjs` after changing puzzles or openings. The move generator is tested against
[published move counts](https://www.chessprogramming.org/Perft_Results).

## Look

The drop, the red and the rough marker style nod to the [Blood](https://github.com/anomalyco/blood) language. The artwork
is this project's own, and the project isn't affiliated with Blood's makers.
