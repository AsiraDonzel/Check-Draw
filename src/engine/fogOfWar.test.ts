import { describe, expect, it } from 'vitest';
import { applyMove, createGame } from './game';
import { getAIMove } from './ai';
import { computeVisibility, fogLegalMoves, getPieceRange, isDraw, isMoveLegal, isWin, visibleEnemyPieces } from '../variants/fogOfWar';
import { parseFen, pieceAt } from './chess';
import type { GameState } from './types';

const fogGame = (fen: string): GameState => createGame('extra', () => 0.5, fen, 'fog');
const sorted = (s: Set<string>) => [...s].sort();
const cheb = (a: string, b: string) => {
  const f = (sq: string) => 'abcdefgh'.indexOf(sq[0]);
  const r = (sq: string) => Number(sq[1]);
  return Math.max(Math.abs(f(a) - f(b)), Math.abs(r(a) - r(b)));
};

describe('Fog of War visibility ranges', () => {
  it("pawn on e4 sees e5, d5, f5 (no double-step off start rank)", () => {
    const s = fogGame('4k3/8/8/8/4P3/8/8/4K3 w - - 0 1');
    expect(sorted(getPieceRange(s, 'e4'))).toEqual(['d5', 'e5', 'f5']);
  });

  it('pawn on its starting rank also sees the double-step square (when clear)', () => {
    const s = fogGame('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1');
    const range = getPieceRange(s, 'e2');
    expect(range.has('e3')).toBe(true);
    expect(range.has('e4')).toBe(true);
    expect(range.has('d3')).toBe(true);
    expect(range.has('f3')).toBe(true);
    // blocked forward pawn: sees the blocker ahead (forward-1), but not the double-step square beyond it; diagonals still seen
    const blocked = fogGame('4k3/8/8/8/8/4p3/4P3/4K3 w - - 0 1');
    const br = getPieceRange(blocked, 'e2');
    expect(br.has('e3')).toBe(true);
    expect(br.has('e4')).toBe(false);
    expect(br.has('d3')).toBe(true);
  });

  it("knight's range is all 8 L-squares, unblocked by intervening pieces", () => {
    const s = fogGame('4k3/8/8/8/3N4/8/8/4K3 w - - 0 1');
    expect(sorted(getPieceRange(s, 'd4'))).toEqual(['b3', 'b5', 'c2', 'c6', 'e2', 'e6', 'f3', 'f5']);
    // surrounding own pieces do not block a knight
    const crowded = fogGame('4k3/8/8/2PPP3/2PNP3/2PPP3/8/4K3 w - - 0 1');
    expect(getPieceRange(crowded, 'd4').size).toBe(8);
  });

  it('bishop is blocked by the first piece on each diagonal (sees it, not beyond)', () => {
    const s = fogGame('4k3/8/8/8/8/4p3/3P4/2B1K3 w - - 0 1'); // Bc1, own pawn d2 blocks NE... d2 own, black pawn e3 beyond
    const range = getPieceRange(s, 'c1');
    expect(range.has('b2')).toBe(true);
    expect(range.has('a3')).toBe(true);
    expect(range.has('d2')).toBe(true); // first piece seen
    expect(range.has('e3')).toBe(false); // beyond the blocker
  });

  it('rook is blocked by the first piece on rank/file', () => {
    const s = fogGame('4k3/8/8/8/8/8/8/R1P1K3 w - - 0 1'); // Ra1, own pawn c1
    const range = getPieceRange(s, 'a1');
    expect(range.has('b1')).toBe(true);
    expect(range.has('c1')).toBe(true);
    expect(range.has('d1')).toBe(false);
    expect(range.has('a8')).toBe(true); // open file to the edge
  });

  it("queen's range combines rook + bishop blocking", () => {
    const s = fogGame('4k3/8/8/8/3Q4/8/8/4K3 w - - 0 1');
    const range = getPieceRange(s, 'd4');
    for (const sq of ['d8', 'a4', 'h4', 'a7', 'h8', 'b2', 'b6']) expect(range.has(sq)).toBe(true);
  });

  it("king's range is all 8 adjacent squares", () => {
    const s = fogGame('4k3/8/8/8/3K4/8/8/8 w - - 0 1');
    expect(sorted(getPieceRange(s, 'd4'))).toEqual(['c3', 'c4', 'c5', 'd3', 'd5', 'e3', 'e4', 'e5']);
  });

  it('total visibility is the union of all own piece ranges (plus own squares)', () => {
    const s = fogGame('4k3/8/8/8/8/8/4P3/4K1N1 w - - 0 1');
    const vis = computeVisibility(s, 'w');
    const union = new Set<string>();
    for (const sq of ['e2', 'e1', 'g1']) {
      union.add(sq);
      getPieceRange(s, sq).forEach((x) => union.add(x));
    }
    expect(sorted(vis)).toEqual(sorted(union));
  });

  it('enemy pieces outside total visibility are not visible; lit ones are', () => {
    const s = fogGame('7q/8/8/8/8/8/4p3/4K1N1 w - - 0 1'); // black Qh8 (fog), black pawn e2 (king-adjacent)
    const vis = visibleEnemyPieces(s, 'w');
    expect(vis).toEqual([{ square: 'e2', piece: 'p' }]);
  });
});

describe('Fog of War moves & captures', () => {
  it('capturing a visible piece removes it and updates visibility immediately', () => {
    const s = fogGame('4k3/8/8/3p4/2B5/8/8/4K3 w - - 0 1');
    expect(visibleEnemyPieces(s, 'w').some((e) => e.square === 'd5')).toBe(true);
    const after = applyMove(s, { from: 'c4', to: 'd5' })!;
    expect(after).not.toBeNull();
    expect(pieceAt(parseFen(after.fen).grid, 'd5')).toEqual({ type: 'b', color: 'w' });
    expect(visibleEnemyPieces(after, 'w').some((e) => e.square === 'd5')).toBe(false);
  });

  it('capture by an invisible piece applies; capturer visible only if its landing square is lit', () => {
    // knight lands on d5, which the c4 bishop covers -> visible afterwards
    const lit = fogGame('4k3/8/5n2/3P4/2B5/8/8/4K3 b - - 0 1');
    expect(visibleEnemyPieces(lit, 'w').some((e) => e.piece === 'n')).toBe(false); // Nf6 hidden before
    const afterLit = applyMove(lit, { from: 'f6', to: 'd5' })!;
    expect(pieceAt(parseFen(afterLit.fen).grid, 'd5')).toEqual({ type: 'n', color: 'b' });
    expect(visibleEnemyPieces(afterLit, 'w')).toEqual([{ square: 'd5', piece: 'n' }]);

    // knight lands on e4, outside white visibility -> stays hidden
    const fogged = fogGame('4k3/8/5n2/8/4P3/8/8/4K3 b - - 0 1');
    const afterFog = applyMove(fogged, { from: 'f6', to: 'e4' })!;
    expect(pieceAt(parseFen(afterFog.fen).grid, 'e4')).toEqual({ type: 'n', color: 'b' });
    expect(visibleEnemyPieces(afterFog, 'w')).toEqual([]);
  });

  it('moving into an attacked square is legal (no self-check restriction)', () => {
    const s = fogGame('4r1k1/8/8/8/8/8/4P3/K7 w - - 0 1'); // rook e8 covers the e-file
    expect(isMoveLegal(s, { from: 'e2', to: 'e3' })).toBe(true);
    const after = applyMove(s, { from: 'e2', to: 'e3' })!;
    expect(after).not.toBeNull();
    expect(pieceAt(parseFen(after.fen).grid, 'e3')?.type).toBe('p');
  });

  it('castling is rejected (never generated; resulting FEN castling is always "-")', () => {
    const s = fogGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    expect(isMoveLegal(s, { from: 'e1', to: 'g1' })).toBe(false);
    expect(isMoveLegal(s, { from: 'e1', to: 'c1' })).toBe(false);
    expect(applyMove(s, { from: 'e1', to: 'g1' })).toBeNull();
    const after = applyMove(s, { from: 'a1', to: 'a2' })!;
    expect(parseFen(after.fen).castling).toBe('-');
  });

  it('en passant works normally', () => {
    const s = fogGame('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1');
    const doubled = applyMove(s, { from: 'd7', to: 'd5' })!;
    expect(parseFen(doubled.fen).ep).toBe('d6');
    expect(isMoveLegal(doubled, { from: 'e5', to: 'd6' })).toBe(true);
    const captured = applyMove(doubled, { from: 'e5', to: 'd6' })!;
    expect(pieceAt(parseFen(captured.fen).grid, 'd5')).toBeNull();
    expect(pieceAt(parseFen(captured.fen).grid, 'd6')).toEqual({ type: 'p', color: 'w' });
    expect(captured.captured.b).toContain('p');
  });

  it('promotion offers Q/R/B/N', () => {
    const s = fogGame('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
    const promos = fogLegalMoves(s).filter((m) => m.from === 'a7' && m.to === 'a8').map((m) => m.promotion).sort();
    expect(promos).toEqual(['b', 'n', 'q', 'r']);
    const after = applyMove(s, { from: 'a7', to: 'a8', promotion: 'n' })!;
    expect(pieceAt(parseFen(after.fen).grid, 'a8')).toEqual({ type: 'n', color: 'w' });
  });

  it('capturing the enemy king ends the game immediately (KING CAPTURED)', () => {
    const s = fogGame('3k4/8/8/8/8/8/8/3QK3 w - - 0 1');
    const after = applyMove(s, { from: 'd1', to: 'd8' })!;
    expect(after.result?.via).toBe('king-capture');
    expect(after.result?.winner).toBe('w');
    expect(after.mode).toBe('over');
    expect(isWin(after)).toBe(true);
  });
});

describe('Fog of War draws', () => {
  it('stalemate: no legal moves is a draw', () => {
    // White king + two full files of white pawns walled to the back rank: every pawn is
    // forward-blocked by the next own pawn, diagonals are own/empty, back-rank pawns cannot move.
    const s = fogGame('PP2k3/PP6/PP6/PP6/PP6/PP6/PP6/KP6 w - - 0 1');
    expect(fogLegalMoves(s)).toEqual([]);
    expect(isDraw(s)).toBe(true);
  });

  it('threefold repetition on the true board is a draw', () => {
    let s = fogGame('4k2n/8/8/8/8/8/8/4K2N w - - 0 1');
    const cycle = [
      { from: 'h1', to: 'f2' },
      { from: 'h8', to: 'f7' },
      { from: 'f2', to: 'h1' },
      { from: 'f7', to: 'h8' },
    ];
    for (let round = 0; round < 2; round++) for (const mv of cycle) s = applyMove(s, mv)!;
    expect(s.result?.type).toBe('draw');
    expect(s.result?.reason).toBe('Threefold repetition');
  });

  it('fifty-move rule draws at halfmove 100', () => {
    const s = fogGame('4k2n/8/8/8/8/8/8/4K2N w - - 99 60');
    const after = applyMove(s, { from: 'h1', to: 'f2' })!;
    expect(after.result?.type).toBe('draw');
    expect(after.result?.reason).toBe('Fifty-move rule');
  });

  it('insufficient material (bare kings) draws', () => {
    const s = fogGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
    const after = applyMove(s, { from: 'e1', to: 'e2' })!;
    expect(after.result?.type).toBe('draw');
    expect(after.result?.reason).toBe('Insufficient material');
  });
});

describe('Fog of War AI', () => {
  it('AI at all difficulties only makes legal fog moves and never castles', () => {
    const positions = [
      fogGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'),
      fogGame('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
      fogGame('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1'),
    ];
    for (const s of positions) {
      for (const diff of ['easy', 'medium', 'advanced', 'super', 'ultimate'] as const) {
        const mv = getAIMove(s, diff);
        expect(mv.from === 'e1' && (mv.to === 'g1' || mv.to === 'c1'), `${diff} tried to castle`).toBe(false);
        const ns = applyMove(s, mv);
        expect(ns, `${diff} produced illegal move ${JSON.stringify(mv)}`).not.toBeNull();
      }
    }
  });

  it('AI never misses a legal king capture — at every difficulty', () => {
    const s = fogGame('4k3/8/8/8/8/8/8/3qK3 b - - 0 1'); // black queen d1 can take Ke1
    for (const diff of ['easy', 'medium', 'advanced', 'super', 'ultimate'] as const) {
      const mv = getAIMove(s, diff);
      expect(mv.from, diff).toBe('d1');
      expect(mv.to, diff).toBe('e1');
    }
  });

  it('AI at Super and Ultimate hunts the enemy king (moves a piece closer)', () => {
    const s = fogGame('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1'); // Qa1, Ke1 vs Ke8
    for (const diff of ['super', 'ultimate'] as const) {
      const mv = getAIMove(s, diff);
      expect(mv.from).toBe('a1');
      expect(cheb(mv.to, 'e8') < cheb('a1', 'e8'), diff).toBe(true);
    }
  });
});
