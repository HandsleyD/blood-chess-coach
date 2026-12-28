"""Fits the values in src/scores.blood to Stockfish's opinion of many positions.

Needs the Python packages `chess` and `numpy`, and Stockfish.
Run: python make-scores.py gather /path/to/stockfish SECONDS SEED > positions.txt
     python make-scores.py fit positions.txt... > ../src/scores.blood
"""
import random, sys, time
from multiprocessing import Pool

def play(job):
    """Plays loose games and notes each calm position with its score for White."""
    import chess, chess.engine
    path, seconds, seed = job
    rng, out, stop = random.Random(seed), [], time.time() + seconds
    with chess.engine.SimpleEngine.popen_uci(path) as fish:
        quick, grade = chess.engine.Limit(nodes=1500), chess.engine.Limit(nodes=6000)
        while time.time() < stop:
            b = chess.Board()
            for _ in range(rng.randint(2, 8)):
                if not b.is_game_over(): b.push(rng.choice(list(b.legal_moves)))
            while not b.is_game_over() and b.fullmove_number < 90 and time.time() < stop:
                info = fish.analyse(b, quick if rng.random() < .5 else grade)
                move = info['pv'][0]
                calm = not b.is_check() and not b.is_capture(move) and not move.promotion
                if calm and info['nodes'] > 3000 and not info['score'].is_mate():
                    out.append(f"{b.fen()};{info['score'].white().score()}")
                b.push(rng.choice(list(b.legal_moves)) if rng.random() < .15 else move)
    return out

def features(lines):
    import numpy as np
    n, idx, sign, phase, castle, turn, goal = len(lines), [], [], [], [], [], []
    heavy = {'n': 320, 'b': 330, 'r': 500, 'q': 900}
    for l in lines:
        fen, score = l.strip().split(';')
        board, side, rights = fen.split(' ')[:3]
        row, sg, h, r, f = [], [], 0, 7, 0
        for c in board:
            if c == '/': r, f = r - 1, 0
            elif c.isdigit(): f += int(c)
            else:
                k, white = 'pnbrqk'.index(c.lower()), c.isupper()
                row.append(k * 64 + (r if white else 7 - r) * 8 + f); sg.append(1 if white else -1)
                h += heavy.get(c.lower(), 0); f += 1
        pad = 32 - len(row)
        idx.append(row + [0] * pad); sign.append(sg + [0] * pad); phase.append(min(h, FULL) / FULL)
        castle.append(('K' in rights or 'Q' in rights) - ('k' in rights or 'q' in rights)); turn.append(1 if side == 'w' else -1); goal.append(int(score))
    f32 = lambda x: np.array(x, dtype=np.float32)
    return np.array(idx), f32(sign), f32(phase), f32(castle), f32(turn), f32(goal)

SAME = [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11]
FULL = 6400   # the value of all pieces but pawns and kings at the start, as in src/engine.blood
SCALE = 500   # tanh(score / SCALE) is what gets fitted, so that clearly won positions count for less
GROUPS = [(0, 9), (9, 23), (23, 38), (38, 66), (66, 82), (82, 90), (90, 98), (98, 112)]

def count(line):
    from reasons import reasons
    return reasons(line.split(';')[0])

def fit(paths):
    import numpy as np
    lines = sorted({l for p in paths for l in open(p) if ';' in l})
    random.Random(1).shuffle(lines)
    idx, sign, phase, castle, turn, goal = features(lines)
    with Pool(4) as pool: extra = np.array(pool.map(count, lines, chunksize=2000), dtype=np.float32)
    n, cut, m = len(lines), len(lines) * 9 // 10, extra.shape[1]
    base = np.repeat([100, 320, 330, 500, 900, 0], 64).astype(np.float32)
    # The squares' values, castling, the turn, then the reasons' values: each for the middlegame, then the ending.
    w, o = np.concatenate([base, base, [30, 10], np.zeros(2 * m)]).astype(np.float32), 770
    mean, spread, want = np.zeros_like(w), np.zeros_like(w), np.tanh(goal / SCALE)
    def guess(s):
        middle = (w[:384][idx[s]] * sign[s]).sum(1) + extra[s] @ w[o:o + m] + w[768] * castle[s]
        ending = (w[384:768][idx[s]] * sign[s]).sum(1) + extra[s] @ w[o + m:]
        return middle * phase[s] + ending * (1 - phase[s]) + w[769] * turn[s]
    rng, step, epochs = np.random.default_rng(1), 0, 30
    for epoch in range(epochs):
        order, rate = rng.permutation(cut), 3 * .03 ** (epoch / epochs)
        for at in range(0, cut, 4096):
            s = order[at:at + 4096]; step += 1
            t = np.tanh(guess(s) / SCALE)
            g = (t - want[s]) * (1 - t * t) / len(s)
            early, late = g * phase[s], g * (1 - phase[s])
            G = np.zeros_like(w)
            G[:384] = np.bincount(idx[s].ravel(), (early[:, None] * sign[s]).ravel(), 384)
            G[384:768] = np.bincount(idx[s].ravel(), (late[:, None] * sign[s]).ravel(), 384)
            G[768], G[769] = (early * castle[s]).sum(), (g * turn[s]).sum()
            G[o:o + m], G[o + m:] = early @ extra[s], late @ extra[s]
            # Pull squares towards their piece's average, so that rare ones don't run wild.
            t2 = w[:768].reshape(12, 64); G[:768] += (2e-6 * (t2 - t2.mean(1, keepdims=True))).ravel()
            # Left and right share what they learn, except for kings, which castle to different sides.
            g2 = G[:768].reshape(12, 8, 8); g2[SAME] = (g2[SAME] + g2[SAME][:, :, ::-1]) / 2
            for part in (o, o + m):
                # One square more or less makes little difference to a piece's freedom, or to a king under fire.
                for a, b in GROUPS[:5]:
                    d = np.diff(w[part + a:part + b]) * 2e-5
                    G[part + a:part + b - 1] -= d; G[part + a + 1:part + b] += d
                G[part:part + m] += 1e-6 * w[part:part + m]
            mean = .9 * mean + .1 * G; spread = .999 * spread + .001 * G * G
            w = w - rate * mean / (1 - .9 ** step) / (np.sqrt(spread / (1 - .999 ** step)) + 1e-8)
    rest = np.arange(cut, n)
    print(f'{n} positions, error {np.abs(np.tanh(guess(rest) / SCALE) - want[rest]).mean():.4f}. Set CASTLE to {w[768]:.0f} and TURN to {w[769]:.0f} in src/engine.blood.', file=sys.stderr)
    # A king's average means nothing, as both sides always have one.
    t = w[:768].reshape(12, 64).copy(); t[5] -= t[5].mean(); t[11] -= t[11].mean()
    rows = np.round(t).astype(int)
    print('/// What each piece is worth on each square, in centipawns, fitted to Stockfish\'s opinion of many positions by')
    print('/// `test/make-scores.py`. Rows run from the own side\'s first rank up, files from a to h.')
    print('namespace scores\n')
    for name, part in (('MIDDLE', rows[:6]), ('ENDING', rows[6:])):
        print(f'/// Pawn, knight, bishop, rook, queen and king in the {"middlegame" if name == "MIDDLE" else "ending"}.')
        print(f'pub const {name}: [i64; 384] = [')
        for piece in part:
            for r in range(8): print('    ' + ', '.join(str(x) for x in piece[r * 8:r * 8 + 8]) + ',')
        print(']')
    print('\n/// What `engine.judge` adds for each reason to like a position: in the middlegame, then in the ending.')
    print(f'pub const REASONS: [i64; {2 * m}] = [')
    for part in (o, o + m):
        for a, b in GROUPS: print('    ' + ', '.join(str(int(round(x))) for x in w[part + a:part + b]) + ',')
    print(']')

if __name__ == '__main__':
    if sys.argv[1] == 'fit': fit(sys.argv[2:])
    else:
        with Pool(4) as pool:
            for part in pool.imap_unordered(play, [(sys.argv[2], float(sys.argv[3]), int(sys.argv[4]) + i) for i in range(4)]):
                for line in part: print(line)
