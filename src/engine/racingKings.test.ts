import { describe, expect, it } from 'vitest';
import { applyMove, createGame } from './game';
import { getAIMove } from './ai';
import {
  RACING_START_FEN,
  distanceToFinish,
  enemyKingZone,
  finishRacingEvent,
  isDraw,
  isLegalMove,
  isWin,
  kingPathClear,
  racingLegalMoves,
  setupPosition,
  shortestKingPath,
} from '../variants/racingKings';
import { kingSquare, parseFen, pieceAt } from './chess';
import type { GameState } from './types';

const rg = (fen: string): GameState => createGame('extra', () => 0.5, fen, 'racing');
const at = (s: GameState, sq: string) => pieceAt(parseFen(s.fen).grid, sq);
const cheb = (a: string, b: string) => {
  const f = (x: string) => 'abcdefgh'.indexOf(x[0]);
  const r = (x: string) => Number(x[1]);
  return Math.max(Math.abs(f(a) - f(b)), Math.abs(r(a) - r(b)));
};
const hasMove = (s: GameState, from: string, to: string) => racingLegalMoves(s).some((m) => m.from === from && m.to === to);

describe('Racing Kings setup', () => {
  it('uses the non-standard setup with kings on b1/b8', () => {
    const s = createGame('extra', () => 0.5, undefined, 'racing');
    expect(s.fen).toBe(RACING_START_FEN);
    expect(setupPosition()).toBe(RACING_START_FEN);
    expect(kingSquare(s.fen, 'w')).toBe('b1');
    expect(kingSquare(s.fen, 'b')).toBe('b8');
    expect(at(s, 'a1')?.type).toBe('r');
    expect(at(s, 'c1')?.type).toBe('q');
    expect(at(s, 'd1')?.type).toBe('b');
    expect(at(s, 'e1')?.type).toBe('b');
    expect(at(s, 'f1')?.type).toBe('n');
    expect(at(s, 'g1')?.type).toBe('n');
    expect(at(s, 'h1')?.type).toBe('r');
    expect(at(s, 'c8')?.type).toBe('q');
    expect(at(s, 'e8')?.type).toBe('b');
    expect(at(s, 'a2')?.type).toBe('p');
    expect(at(s, 'h7')?.type).toBe('p');
    expect(s.fen.split(' ')[2]).toBe('-'); // no castling rights ever
    expect(s.racing).toBeTruthy();
  });

  it('custom FENs are honoured as-is', () => {
    const s = rg('8/8/8/8/4K3/8/8/4k3 w - - 0 1');
    expect(kingSquare(s.fen, 'w')).toBe('e4');
  });
});

describe('Racing Kings win detection', () => {
  it('White king reaching rank 8 wins immediately', () => {
    const s = rg('8/2K5/8/8/8/8/k7/8 w - - 0 1'); // WK c7, BK a2
    expect(isWin(s)).toBe(null);
    const ns = applyMove(s, { from: 'c7', to: 'c8' });
    expect(ns?.result?.winner).toBe('w');
    expect(ns?.result?.via).toBe('race-finish');
    expect(ns?.mode).toBe('over');
    expect(isWin(ns!)).toBe('w');
  });

  it('Black king reaching rank 1 wins immediately', () => {
    const s = rg('8/8/8/8/8/8/2k5/7K b - - 0 1'); // BK c2, WK h1
    const ns = applyMove(s, { from: 'c2', to: 'c1' });
    expect(ns?.result?.winner).toBe('b');
    expect(ns?.result?.via).toBe('race-finish');
    expect(ns?.result?.reason).toContain('rank 1');
  });

  it('a king already on the finish rank at turn start means the game is over', () => {
    expect(isWin(rg('2K5/8/8/8/8/8/k7/8 b - - 0 1'))).toBe('w');
    expect(isWin(rg('8/8/8/8/8/8/8/2k1K3 w - - 0 1'))).toBe('b');
    const s = rg('2K5/8/8/8/8/8/k7/8 b - - 0 1');
    expect(finishRacingEvent(s, 'b').result?.winner).toBe('w');
  });

  it('only the king wins: pawn promotion on the last rank does not end the game', () => {
    const s = rg('8/P7/8/8/8/8/2k5/K7 w - - 0 1'); // WP a7, WK a1, BK c2
    for (const pr of ['q', 'r', 'b', 'n'] as const) {
      expect(hasMove(s, 'a7', 'a8')).toBe(true);
      const ns = applyMove(s, { from: 'a7', to: 'a8', promotion: pr });
      expect(ns?.result).toBe(null);
      expect(at(ns!, 'a8')?.type).toBe(pr);
      expect(isWin(ns!)).toBe(null);
    }
  });
});

describe('Racing Kings legality', () => {
  it('the king may move into an attacked square (there is no check)', () => {
    const s = rg('4r3/8/8/8/4K3/8/6k1/8 w - - 0 1'); // WK e4 under Re8's file
    expect(hasMove(s, 'e4', 'e5')).toBe(true);
    const ns = applyMove(s, { from: 'e4', to: 'e5' });
    expect(ns).toBeTruthy();
    expect(ns?.result).toBe(null);
    // and may capture a defended piece
    const s2 = rg('4r3/8/8/4r3/4K3/8/6k1/8 w - - 0 1'); // defended Re5
    expect(hasMove(s2, 'e4', 'e5')).toBe(true);
    expect(isLegalMove(s2, { from: 'e4', to: 'e5' })).toBe(true);
  });

  it('king moves adjacent to the enemy king are illegal (incl. diagonals)', () => {
    const s = rg('8/8/4k3/8/4K3/8/8/8 w - - 0 1'); // WK e4, BK e6
    expect(hasMove(s, 'e4', 'e5')).toBe(false);
    expect(hasMove(s, 'e4', 'd5')).toBe(false);
    expect(hasMove(s, 'e4', 'f5')).toBe(false);
    expect(applyMove(s, { from: 'e4', to: 'e5' })).toBe(null);
    expect(hasMove(s, 'e4', 'e3')).toBe(true); // retreating is fine
    const zone = enemyKingZone(s, 'w');
    expect(zone.has('e5')).toBe(true);
    expect(zone.has('d5')).toBe(true);
    expect(zone.has('e6')).toBe(true);
  });

  it('kings cannot be captured by any piece', () => {
    // king onto the enemy king
    const s = rg('8/8/8/4k3/4K3/8/8/8 w - - 0 1'); // adjacent seeded kings
    expect(hasMove(s, 'e4', 'e5')).toBe(false);
    expect(applyMove(s, { from: 'e4', to: 'e5' })).toBe(null);
    // queen capturing down the file
    const s2 = rg('4k3/8/8/8/8/8/8/4Q2K w - - 0 1');
    expect(racingLegalMoves(s2).some((m) => m.to === 'e8' && m.captured === 'k')).toBe(false);
    expect(applyMove(s2, { from: 'e1', to: 'e8' })).toBe(null);
    // pawn capturing the king (with promotion entries)
    const s3 = rg('3k4/4P3/8/8/8/8/8/4K3 w - - 0 1');
    expect(racingLegalMoves(s3).some((m) => m.from === 'e7' && m.to === 'd8')).toBe(false);
  });

  it('castling is rejected / never generated', () => {
    const s = rg('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(racingLegalMoves(s).some((m) => m.piece === 'k' && Math.abs('abcdefgh'.indexOf(m.to[0]) - 'abcdefgh'.indexOf(m.from[0])) === 2)).toBe(false);
    expect(applyMove(s, { from: 'e1', to: 'g1' })).toBe(null);
    expect(applyMove(s, { from: 'e1', to: 'c1' })).toBe(null);
  });

  it('standard movement restrictions still apply (own pieces block; sliders stop)', () => {
    const s = createGame('extra', () => 0.5, undefined, 'racing');
    expect(hasMove(s, 'a1', 'a2')).toBe(false); // own pawn
    expect(hasMove(s, 'a1', 'b1')).toBe(false); // own king
    expect(hasMove(s, 'e1', 'h4')).toBe(false); // bishop blocked by own pawns
    expect(hasMove(s, 'a2', 'a4')).toBe(true); // pawn double-step
  });

  it('en passant is standard', () => {
    const s = rg('8/8/8/2kPp3/8/8/8/4K3 w - e6 0 1'); // WP d5, black pawn e5 just doubled
    expect(hasMove(s, 'd5', 'e6')).toBe(true);
    const ns = applyMove(s, { from: 'd5', to: 'e6' });
    expect(at(ns!, 'e5')).toBe(null);
    expect(at(ns!, 'e6')?.type).toBe('p');
  });
});

describe('Racing Kings draws', () => {
  it('stalemate: no legal moves is a draw', () => {
    // WK a1 boxed by own pawn chains on the a/b files (pawns on the finish rank cannot move).
    const s = rg('PP5k/PP6/PP6/PP6/PP6/PP6/PP6/KP6 w - - 0 1');
    expect(racingLegalMoves(s).length).toBe(0);
    expect(isDraw(s)).toBe(true);
    expect(finishRacingEvent(s, 'b').result?.type).toBe('stalemate');
  });

  it('threefold repetition is a draw', () => {
    let s = rg('k6r/8/8/8/4K3/8/8/R7 w - - 0 1'); // WK e4, BK a8, WR a1, BR h8
    const seq: [string, string][] = [
      ['a1', 'a2'], ['h8', 'h7'], ['a2', 'a1'], ['h7', 'h8'],
      ['a1', 'a2'], ['h8', 'h7'], ['a2', 'a1'], ['h7', 'h8'],
    ];
    for (let i = 0; i < seq.length; i++) {
      const ns = applyMove(s, { from: seq[i][0], to: seq[i][1] });
      expect(ns).toBeTruthy();
      s = ns!;
      if (i < seq.length - 1) expect(s.result).toBe(null);
    }
    expect(s.result?.type).toBe('draw');
    expect(s.result?.reason).toContain('Threefold');
  });

  it('fifty-move rule: 100 single moves without pawn move/capture is a draw', () => {
    const s = rg('k7/8/8/8/4K3/8/8/R7 w - - 99 60');
    const ns = applyMove(s, { from: 'a1', to: 'a2' });
    expect(ns?.result?.type).toBe('draw');
    expect(ns?.result?.reason).toContain('Fifty');
  });

  it('bare kings are NOT an automatic draw (they can still race)', () => {
    const s = rg('k7/8/8/8/4K3/8/8/8 w - - 0 1');
    expect(isDraw(s)).toBe(false);
    expect(finishRacingEvent(s, 'w').result).toBe(null);
  });
});

describe('Racing Kings distance + path helpers', () => {
  it('distance to finish is Chebyshev (rank distance) and updates after king moves', () => {
    const s = rg('k7/8/8/8/4K3/8/8/8 w - - 0 1'); // WK e4, BK a8
    expect(distanceToFinish(s, 'w')).toBe(4);
    expect(distanceToFinish(s, 'b')).toBe(7);
    const ns = applyMove(s, { from: 'e4', to: 'e5' });
    expect(distanceToFinish(ns!, 'w')).toBe(3);
    const start = createGame('extra', () => 0.5, undefined, 'racing');
    expect(distanceToFinish(start, 'w')).toBe(7);
    expect(distanceToFinish(start, 'b')).toBe(7);
  });

  it('shortest paths respect own-piece walls and the enemy king zone', () => {
    const start = createGame('extra', () => 0.5, undefined, 'racing'); // rank-2 own pawn wall
    expect(shortestKingPath(start, 'w')).toBe(null);
    expect(kingPathClear(start, 'w')).toBe(false);
    const open = rg('8/8/8/8/8/8/8/1K5k w - - 0 1'); // WK b1, BK h1
    const path = shortestKingPath(open, 'w');
    expect(path?.length).toBe(7);
    expect(path?.[path.length - 1][1]).toBe('8');
    expect(kingPathClear(open, 'w')).toBe(true);
  });
});

describe('Racing Kings AI', () => {
  const tiers = ['easy', 'medium', 'advanced', 'super', 'ultimate'] as const;

  it('never misses an immediate king-to-finish-rank win (all tiers)', () => {
    const s = rg('8/2K5/8/8/8/8/k7/8 w - - 0 1'); // WK c7 -> any rank-8 square wins
    for (const d of tiers) {
      const mv = getAIMove(s, d, undefined) as { from: string; to: string };
      expect(mv.from).toBe('c7');
      expect(mv.to[1]).toBe('8');
      expect(applyMove(s, mv)?.result?.winner).toBe('w');
    }
    const sb = rg('8/8/8/8/8/8/2k5/7K b - - 0 1'); // BK c2 -> any rank-1 square wins
    for (const d of tiers) {
      const mv = getAIMove(sb, d, undefined) as { from: string; to: string };
      expect(mv.from).toBe('c2');
      expect(mv.to[1]).toBe('1');
      expect(applyMove(sb, mv)?.result?.winner).toBe('b');
    }
  });

  it('never moves its king adjacent to the enemy king and never captures the king (all tiers)', () => {
    const s = rg('8/8/4k3/8/4K3/8/8/4Q2K w - - 0 1'); // WK e4, BK e6, WQ e1
    // note: queen on e1 also "aims" up the e-file at nothing capturable here
    for (const d of tiers) {
      const mv = getAIMove(s, d, undefined) as { from: string; to: string; promotion?: string };
      expect(mv.to === 'e6').toBe(false);
      const ns = applyMove(s, mv);
      expect(ns).toBeTruthy();
      const wk = kingSquare(ns!.fen, 'w')!;
      const bk = kingSquare(ns!.fen, 'b')!;
      expect(cheb(wk, bk) > 1).toBe(true);
    }
    const s2 = rg('4k3/8/8/8/8/8/8/4Q2K w - - 0 1'); // Qe1 aims at Ke8: capture must never be chosen
    for (const d of tiers) {
      const mv = getAIMove(s2, d, undefined) as { from: string; to: string };
      expect(mv.to).not.toBe('e8');
    }
  });

  it('Super and Ultimate route the king toward the finish rank', () => {
    // WK b4 with own pawn b5 blocking the b-file; BK h5 far away.
    const s = rg('8/8/8/1P5k/1K6/8/8/8 w - - 0 1');
    for (const d of ['super', 'ultimate'] as const) {
      const mv = getAIMove(s, d, undefined) as { from: string; to: string };
      const ns = applyMove(s, mv);
      expect(ns).toBeTruthy();
      expect(ns!.lastMovedType).toBe('k');
      expect(distanceToFinish(ns!, 'w')).toBe(3);
    }
  });

  it('Ultimate keeps the enemy king blocked from its finish rank when it is one step away', () => {
    // Seeded test-only adjacency: WK b1's bubble covers every rank-1 square
    // BK b2 could step to (a1/b1/c1); White to move must not abandon it.
    const s = rg('8/8/8/8/8/8/1k6/RK6 w - - 0 1'); // BK b2, WK b1, WR a1
    const mv = getAIMove(s, 'ultimate', undefined) as { from: string; to: string };
    const ns = applyMove(s, mv);
    expect(ns).toBeTruthy();
    expect(ns!.result).toBe(null);
    const bkReplies = racingLegalMoves(ns!);
    expect(bkReplies.some((m) => m.piece === 'k' && m.to[1] === '1')).toBe(false);
  });

  it('AI moves are always legal racing moves from the starting position (all tiers)', () => {
    const s = createGame('extra', () => 0.5, undefined, 'racing');
    for (const d of tiers) {
      const mv = getAIMove(s, d, undefined) as { from: string; to: string };
      expect(isLegalMove(s, mv)).toBe(true);
    }
  });
});
