"""Makes test/positions.json: moves from varied games, each graded by Stockfish.

Needs the Python package `chess` and Stockfish. The tests only need the file it makes.
Run: python make-positions.py /path/to/stockfish > positions.json
"""
import json, random, sys
from multiprocessing import Pool
import chess, chess.engine

PER_WORKER, WORKERS, NODES = 60, 4, 400_000

def capped(score):
    return max(-1000, min(1000, score.score(mate_score=100_000)))

def work(seed):
    rng, out = random.Random(seed), []
    with chess.engine.SimpleEngine.popen_uci(sys.argv[1]) as fish:
        quick, deep = chess.engine.Limit(nodes=4000), chess.engine.Limit(nodes=NODES)
        while len(out) < PER_WORKER:
            board = chess.Board()
            for _ in range(rng.randint(4, 70)):
                if board.is_game_over(): break
                if rng.random() < .15: move = rng.choice(list(board.legal_moves))
                else: move = rng.choice(fish.analyse(board, quick, multipv=3))['pv'][0]
                board.push(move)
            if board.is_game_over() or board.legal_moves.count() < 2: continue
            info = fish.analyse(board, deep)
            top, best = capped(info['score'].relative), info['pv'][0]
            if abs(top) > 700: continue   # nothing left to learn in a decided game
            # Half are plausible moves and half are random ones, so good and bad moves both turn up.
            if rng.random() < .5: move = rng.choice(fish.analyse(board, quick, multipv=4))['pv'][0]
            else: move = rng.choice(list(board.legal_moves))
            after = board.copy(); after.push(move)
            got = -capped(fish.analyse(after, deep)['score'].relative)
            out.append({'fen': board.fen(), 'move': move.uci(), 'best': best.uci(), 'loss': 0 if move == best else max(0, top - got)})
    return out

if __name__ == '__main__':
    with Pool(WORKERS) as pool:
        rows = [row for part in pool.map(work, range(WORKERS)) for row in part]
    print('[\n' + ',\n'.join(json.dumps(r) for r in rows) + '\n]')
