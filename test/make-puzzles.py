"""Makes new puzzles for web/puzzles.js from computer-played games, checked by Stockfish.

Every solver move must be the only good answer: the only mate (or the only fastest one), or the only move that wins.
Needs the Python package `chess` and Stockfish. Prints one JSON object per line, without ids.
Run: python make-puzzles.py /path/to/stockfish SECONDS SEED > new-puzzles.jsonl
"""
import json, random, sys, time
from multiprocessing import Pool
import chess, chess.engine

VALUE = {1: 1, 2: 3, 3: 3, 4: 5, 5: 9, 6: 0}
QUICK, MIDDLE, DEEP = (chess.engine.Limit(nodes=n) for n in (3000, 25_000, 400_000))

def lead(b, side):
    return sum(VALUE[p.piece_type] * (1 if p.color == side else -1) for p in b.piece_map().values())

def two(fish, b, limit):
    """The best move, its score, and the score of the second best (None if there is no other move)."""
    info = fish.analyse(b, limit, multipv=2)
    return info[0]['pv'][0], info[0]['score'].relative, info[1]['score'].relative if len(info) > 1 else None

def mates(fish, b):
    """The line of a forced mate in one to three in which every solver move is the only one that fast."""
    line, b = [], b.copy()
    while True:
        move, best, other = two(fish, b, DEEP)
        if not best.is_mate() or best.mate() <= 0: return None
        n = best.mate()
        if other is not None and other.is_mate() and 0 < other.mate() <= n: return None
        if n == 1:   # any mate in one is right there, so there must be just one
            if sum(1 for m in b.legal_moves if ends(b, m)) != 1: return None
        line.append(move.uci()); b.push(move)
        if b.is_checkmate(): return line
        if len(line) > 5: return None
        reply = fish.play(b, DEEP).move
        line.append(reply.uci()); b.push(reply)

def ends(b, m):
    b.push(m); r = b.is_checkmate(); b.pop(); return r

def wins(fish, b):
    """A line of one to three solver moves that wins at least two points, each move being the only one that wins."""
    side, before, line, at = b.turn, lead(b, b.turn), [], b.copy()
    while len(line) < 5:
        move, best, other = two(fish, at, DEEP)
        if best.is_mate() or best.score() < 200: break
        if other is None or other.score(mate_score=9999) > min(80, best.score() - 200): break
        line.append(move.uci()); at.push(move)
        if at.is_game_over(): break
        reply = fish.play(at, DEEP).move
        after = at.copy(); after.push(reply)
        gain = lead(after, side) - before
        line.append(reply.uci()); at.push(reply)
        # Stop once the material is won and Stockfish agrees that it stays won.
        if gain >= 2 and fish.analyse(at, MIDDLE)['score'].relative.score(mate_score=9999) >= 200:
            return line[:-1]
    return None

def work(job):
    seed, seconds = job
    rng, out, seen, stop = random.Random(seed), [], set(), time.time() + seconds
    with chess.engine.SimpleEngine.popen_uci(sys.argv[1]) as fish:
        while time.time() < stop:
            b, last = chess.Board(), 0
            for ply in range(120):
                if b.is_game_over() or time.time() > stop: break
                if ply >= 8:
                    move, best, other = two(fish, b, QUICK)
                    sharp = other is not None and best.score(mate_score=9999) - other.score(mate_score=9999) > 150
                    mate = best.is_mate() and 0 < best.mate() <= 3
                    if (sharp or mate) and ply - last > 5 and b.epd() not in seen:
                        seen.add(b.epd())
                        line = mates(fish, b) if mate else wins(fish, b) if best.score(mate_score=9999) < 1200 else None
                        if line:
                            last = ply
                            out.append({'theme': f'mate{(len(line) + 1) // 2}' if mate else 'win', 'fen': b.fen(), 'line': line})
                if rng.random() < .12: b.push(rng.choice(list(b.legal_moves)))
                else: b.push(rng.choice(fish.analyse(b, QUICK, multipv=3))['pv'][0])
    return out

if __name__ == '__main__':
    seconds, seed = float(sys.argv[2]), int(sys.argv[3])
    with Pool(4) as pool:
        for part in pool.imap_unordered(work, [(seed + i, seconds) for i in range(4)]):
            for p in part: print(json.dumps(p))
