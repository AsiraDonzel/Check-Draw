import { describe, expect, it } from 'vitest';
import { applyMove, createGame } from './game';
import { getAIMove } from './ai';
import {
  applyTurnSequence,
  canResolveCheck,
  formatN,
  generateLegalTurnSequences,
  getNextN,
  getTurnN,
  isCheckmate,
  isLegalSingleMove,
  isKingInCheck,
  progLegalMoves,
} from '../variants/progressiveMarseillais';
import type { ProgOpts } from '../variants/progressiveMarseillais';
import { parseFen, pieceAt } from './chess';
import type { GameState, MoveInput } from './types';

const progGame = (fen: string, opts: ProgOpts = {}, prog: Partial<NonNullable<GameState['prog']>> = {}): GameState => {
  const s = createGame('extra', () => 0.5, fen, 'progressive', true, undefined, 10, opts);
  Object.assign(s.prog!, prog);
  return s;
};
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const applySeq = (s: GameState, seq: MoveInput[]): GameState => applyTurnSequence(s, seq);

describe('Progressive / Marseillais turn numbers', () => {
  it("Marseillais: White's first turn is 1 move, then 2 for both colours", () => {
    let s = progGame(START);
    expect(getTurnN(s)).toBe(1);
    expect(getNextN(s)).toBe(2);
    s = applyMove(s, { from: 'e2', to: 'e4' })!;
    expect(s.prog!.turnIndex).toBe(1);
    expect(s.prog!.turnN).toBe(2);
    expect(s.prog!.movesRemaining).toBe(2);
    s = applyMove(s, { from: 'e7', to: 'e5' })!;
    expect(s.prog!.turnIndex).toBe(1);
    expect(s.prog!.movesRemaining).toBe(1);
    s = applyMove(s, { from: 'd7', to: 'd5' })!;
    expect(s.prog!.turnIndex).toBe(2);
    expect(s.prog!.turnN).toBe(2);
    expect(s.prog!.movesRemaining).toBe(2);
    expect(s.history.map((h) => h.text)).toEqual(['e4', 'e5', 'd5']);
  });

  it('Progressive: N escalates 1,2,3,4,5,6 across turns', () => {
    let s = progGame('4k2n/8/8/8/8/8/8/4K2N w - - 0 1', { submode: 'progressive' });
    const seen: number[] = [getTurnN(s)];
    const play = (n: number, moves: [string, string][]) => {
      expect(s.prog!.movesRemaining).toBe(n);
      for (const [from, to] of moves) {
        s = applyMove(s, { from, to })!;
        expect(s).not.toBeNull();
      }
      seen.push(getTurnN(s));
    };
    play(1, [['h1', 'f2']]);
    play(2, [
      ['h8', 'f7'],
      ['f7', 'h8'],
    ]);
    play(3, [
      ['f2', 'h1'],
      ['h1', 'f2'],
      ['f2', 'h1'],
    ]);
    play(4, [
      ['h8', 'f7'],
      ['f7', 'h8'],
      ['h8', 'f7'],
      ['f7', 'h8'],
    ]);
    expect(seen).toEqual([1, 2, 3, 4, 5]);
    expect(getNextN(s)).toBe(6);
  });

  it('N display caps at 10+ while the internal count keeps rising', () => {
    expect(formatN(3)).toBe('3');
    expect(formatN(10)).toBe('10');
    expect(formatN(13)).toBe('10+');
  });

  it('generateLegalTurnSequences returns full legal sequences', () => {
    const s = progGame('4k2n/8/8/8/8/8/8/4K2N w - - 0 1');
    const seqs = generateLegalTurnSequences(s, 'w', 1, true);
    expect(seqs.length).toBe(progLegalMoves(s).length);
    expect(seqs.length > 0).toBe(true);
  });
});

describe('Progressive / Marseillais passing through check', () => {
  const CHECK_FEN = '4r1k1/8/8/8/8/8/8/R3K3 w - - 0 1'; // Re8 checks Ke1 down the e-file; Ra1 idles
  const prog2 = { turnIndex: 1, turnN: 2, movesRemaining: 2 };

  it('turn must not end in check: a non-resolving final move is rejected', () => {
    let s = progGame(CHECK_FEN, {}, prog2);
    expect(isKingInCheck(s.fen, 'w')).toBe(true);
    s = applyMove(s, { from: 'a1', to: 'a2' })!; // move 1: still in check, allowed (passing ON)
    expect(s).not.toBeNull();
    expect(s.prog!.movesRemaining).toBe(1);
    expect(applyMove(s, { from: 'a2', to: 'a3' })).toBeNull(); // would end the turn in check
    const done = applyMove(s, { from: 'e1', to: 'd1' })!; // resolving final move
    expect(done).not.toBeNull();
    expect(done.prog!.turnIndex).toBe(2);
    expect(isKingInCheck(done.fen, 'w')).toBe(false);
  });

  it('passing through check OFF rejects any move leaving the king in check', () => {
    const s = progGame(CHECK_FEN, { passingThrough: false }, prog2);
    expect(isLegalSingleMove(s, { from: 'a1', to: 'a2' }, false)).toBe(false);
    expect(applyMove(s, { from: 'a1', to: 'a2' })).toBeNull();
    expect(isLegalSingleMove(s, { from: 'e1', to: 'd1' }, false)).toBe(true);
    // and with the flag ON the same idle move is legal mid-turn
    const on = progGame(CHECK_FEN, { passingThrough: true }, prog2);
    expect(isLegalSingleMove(on, { from: 'a1', to: 'a2' }, true)).toBe(true);
  });

  it('canResolveCheck / isCheckmate reflect the ≤N resolving-sequence definition', () => {
    const s = progGame(CHECK_FEN, {}, prog2);
    expect(canResolveCheck(s, 'w', 2)).toBe(true); // Kd1 resolves in 1
    expect(canResolveCheck(s, 'w', 1)).toBe(true);
    expect(isCheckmate(s, 'w', 2)).toBe(false);
  });
});

describe('Progressive / Marseillais checkmate timing', () => {
  // Smothered mate: Nd8-f7# — Kh8 is boxed in by its own Rg8/g7/h7, and the knight
  // check cannot be blocked, captured, or walked away from within any number of moves.
  const MATE_FEN = '3N2rk/6pp/4P3/8/8/8/8/K7 w - - 0 1';
  const prog3 = { submode: 'progressive' as const, turnIndex: 2, turnN: 3, movesRemaining: 3 };
  const { submode, ...progFields } = prog3;

  it('mate on move 1 of 3 ends the game at once; moves 2 and 3 are not played', () => {
    const s = progGame(MATE_FEN, { submode }, progFields);
    const after = applyMove(s, { from: 'd8', to: 'f7' })!;
    expect(after.result?.type).toBe('checkmate');
    expect(after.result?.winner).toBe('w');
    expect(after.result?.reason).toBe('Checkmate on move 1 of 3');
    expect(after.mode).toBe('over');
    expect(after.prog!.movesMadeThisTurn).toBe(1);
    expect(applyMove(after, { from: 'a1', to: 'a2' })).toBeNull();
    // the mated side truly has no resolving sequence within their next N
    expect(isCheckmate(after, 'b', 4)).toBe(true);
  });

  it('mate on move 2 of 3 ends the game; move 3 is not played', () => {
    const s = progGame(MATE_FEN, { submode }, progFields);
    const mid = applyMove(s, { from: 'a1', to: 'a2' })!;
    expect(mid.result).toBeNull();
    const done = applyMove(mid, { from: 'd8', to: 'f7' })!;
    expect(done.result?.type).toBe('checkmate');
    expect(done.result?.winner).toBe('w');
    expect(done.result?.reason).toBe('Checkmate on move 2 of 3');
    expect(done.prog!.movesMadeThisTurn).toBe(2);
  });

  it('stalemate at the start of a turn is a draw', () => {
    // Black's king and both pawn files are completely boxed in (zero pseudo-legal moves, not in check).
    let s = progGame('kp2K3/pp6/pp6/pp6/pp6/pp6/pp6/pp5R w - - 0 1', {}, { turnIndex: 0, turnN: 1, movesRemaining: 1 });
    s = applyMove(s, { from: 'h1', to: 'h2' })!;
    expect(s.result?.type).toBe('stalemate');
  });
});

describe('Progressive / Marseillais special rules', () => {
  it('castling is legal on move 2 of a turn (standard conditions met)', () => {
    let s = progGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', {}, { turnIndex: 2, turnN: 2, movesRemaining: 2 });
    s = applyMove(s, { from: 'a1', to: 'a2' })!;
    s = applyMove(s, { from: 'e1', to: 'g1' })!;
    expect(s).not.toBeNull();
    expect(pieceAt(parseFen(s.fen).grid, 'g1')).toEqual({ type: 'k', color: 'w' });
    expect(pieceAt(parseFen(s.fen).grid, 'f1')).toEqual({ type: 'r', color: 'w' });
    expect(s.history.map((h) => h.text)).toEqual(['Ra2', 'O-O']);
  });

  it('castling is illegal while in check — at turn start and mid-turn after passing through check', () => {
    const fen = '4r1k1/8/8/8/8/8/8/4K2R w K - 0 1'; // Re8 checks Ke1; K-right present, path clear
    let s = progGame(fen, {}, { turnIndex: 1, turnN: 2, movesRemaining: 2 });
    expect(progLegalMoves(s).some((m) => m.castling)).toBe(false);
    expect(applyMove(s, { from: 'e1', to: 'g1' })).toBeNull();
    s = applyMove(s, { from: 'h1', to: 'h2' })!; // passing through check (still in check)
    expect(s).not.toBeNull();
    expect(applyMove(s, { from: 'e1', to: 'g1' })).toBeNull(); // king currently in check: no castling out
  });

  it('promotion on move 1: the promoted piece can move on move 2', () => {
    let s = progGame('4k3/P7/8/8/8/8/8/4K3 w - - 0 1', {}, { turnIndex: 1, turnN: 2, movesRemaining: 2 });
    s = applyMove(s, { from: 'a7', to: 'a8', promotion: 'q' })!;
    expect(pieceAt(parseFen(s.fen).grid, 'a8')).toEqual({ type: 'q', color: 'w' });
    s = applyMove(s, { from: 'a8', to: 'a4' })!; // the new queen moves again this turn
    expect(s).not.toBeNull();
    expect(pieceAt(parseFen(s.fen).grid, 'a4')).toEqual({ type: 'q', color: 'w' });
    expect(s.prog!.turnIndex).toBe(2);
  });

  it('en passant: opponent double-steps on the LAST move of their turn -> capturable on move 1', () => {
    let s = progGame('4k1n1/3p4/8/4P3/8/8/8/4K3 b - - 0 1', {}, { turnIndex: 1, turnN: 2, movesRemaining: 2 });
    s = applyMove(s, { from: 'g8', to: 'f6' })!;
    s = applyMove(s, { from: 'd7', to: 'd5' })!; // double-step ends Black's turn
    expect(s.prog!.turnIndex).toBe(2);
    const taken = applyMove(s, { from: 'e5', to: 'd6' })!;
    expect(taken).not.toBeNull();
    expect(pieceAt(parseFen(taken.fen).grid, 'd5')).toBeNull();
    expect(pieceAt(parseFen(taken.fen).grid, 'd6')).toEqual({ type: 'p', color: 'w' });
  });

  it('en passant: opponent double-steps on move 1 -> their move 2 is the next move, so it expires', () => {
    let s = progGame('4k1n1/3p4/8/4P3/8/8/8/4K3 b - - 0 1', {}, { turnIndex: 1, turnN: 2, movesRemaining: 2 });
    s = applyMove(s, { from: 'd7', to: 'd5' })!;
    s = applyMove(s, { from: 'g8', to: 'f6' })!;
    expect(s.prog!.turnIndex).toBe(2);
    expect(applyMove(s, { from: 'e5', to: 'd6' })).toBeNull();
  });

  it('50-move rule: 100 single moves without a pawn move or capture is a draw', () => {
    const s = progGame('4k2n/8/8/8/8/8/8/4K2N w - - 99 60');
    const after = applyMove(s, { from: 'h1', to: 'f2' })!;
    expect(after.result?.type).toBe('draw');
    expect(after.result?.reason).toBe('Fifty-move rule');
  });

  it('threefold repetition across multi-move turns is a draw', () => {
    let s = progGame('r3k3/8/8/8/8/8/8/R3K3 w - - 0 1');
    const seq: MoveInput[] = [
      { from: 'a1', to: 'a2' }, // W1 (1 move)
      { from: 'a8', to: 'a7' }, { from: 'a7', to: 'a8' }, // B1
      { from: 'a2', to: 'a1' }, { from: 'a1', to: 'a2' }, // W2
      { from: 'a8', to: 'a7' }, { from: 'a7', to: 'a8' }, // B2
      { from: 'a2', to: 'a1' }, { from: 'a1', to: 'a2' }, // W3
      { from: 'a8', to: 'a7' }, { from: 'a7', to: 'a8' }, // B3
      { from: 'a2', to: 'a1' }, { from: 'a1', to: 'a2' }, // W4
      { from: 'a8', to: 'a7' }, { from: 'a7', to: 'a8' }, // B4 -> third occurrence at the turn boundary
    ];
    for (const mv of seq) {
      s = applyMove(s, mv)!;
      expect(s).not.toBeNull();
      if (s.result) break;
    }
    expect(s.result?.type).toBe('draw');
    expect(s.result?.reason).toBe('Threefold repetition');
  });
});

describe('Progressive / Marseillais Capture-the-King toggle', () => {
  it('ON: capturing the king ends the game as KING CAPTURED', () => {
    const s = progGame('3k4/8/8/8/8/8/8/3QK3 w - - 0 1', { captureKing: true });
    const after = applyMove(s, { from: 'd1', to: 'd8' })!;
    expect(after.result?.via).toBe('king-capture');
    expect(after.result?.winner).toBe('w');
    expect(after.mode).toBe('over');
  });

  it('OFF (default): the king can never be captured', () => {
    const s = progGame('3k4/8/8/8/8/8/8/3QK3 w - - 0 1', { captureKing: false });
    expect(progLegalMoves(s).some((m) => m.captured === 'k')).toBe(false);
    expect(applyMove(s, { from: 'd1', to: 'd8' })).toBeNull();
  });
});

describe('Progressive / Marseillais AI', () => {
  const MATE1 = '3N2rk/6pp/4P3/8/8/8/8/K7 w - - 0 1'; // Nd8-f7 is mate in 1
  const DIFFS = ['easy', 'medium', 'advanced', 'super', 'ultimate'] as const;

  it('AI never misses mate-in-1 at any difficulty', () => {
    for (const diff of DIFFS) {
      const s = progGame(MATE1, {}, { turnIndex: 1, turnN: 2, movesRemaining: 2 });
      const seq = getAIMove(s, diff) as unknown as MoveInput[];
      expect(Array.isArray(seq), diff).toBe(true);
      expect(seq[0].from, diff).toBe('d8');
      expect(seq[0].to, diff).toBe('f7');
      const after = applySeq(s, seq);
      expect(after.result?.winner, diff).toBe('w');
    }
  });

  it('AI at Advanced+ finds mate-in-2 (Qh5 then Qxh7#)', () => {
    const fen = '6k1/5ppp/3p4/8/1B6/8/8/3QK2R w - - 0 1';
    for (const diff of ['advanced', 'super', 'ultimate'] as const) {
      const s = progGame(fen, {}, { turnIndex: 1, turnN: 2, movesRemaining: 2 });
      const seq = getAIMove(s, diff) as unknown as MoveInput[];
      const after = applySeq(s, seq);
      expect(after.result?.type, diff).toBe('checkmate');
      expect(after.result?.winner, diff).toBe('w');
      const last = seq[seq.length - 1];
      expect(seq.length, diff).toBe(2);
      expect(['h7', 'd8', 'b8'].includes(last.to), diff).toBe(true); // several mate-in-2 lines exist (Qxh7#, Qd8#, Qb8#)
    }
  });

  it('AI never ends its turn in check (in check at turn start, all difficulties)', () => {
    for (const diff of DIFFS) {
      const s = progGame('4r1k1/8/8/8/8/8/8/R3K1N1 w - - 0 1', {}, { turnIndex: 3, turnN: 2, movesRemaining: 2 });
      const seq = getAIMove(s, diff) as unknown as MoveInput[];
      const after = applySeq(s, seq);
      expect(after.result?.winner === 'b', diff).toBe(false);
      if (!after.result) {
        expect(isKingInCheck(after.fen, 'w'), diff).toBe(false);
        expect(after.prog!.turnIndex, diff).toBe(4);
      }
    }
  });

  it('AI never castles out of check', () => {
    for (const diff of DIFFS) {
      const s = progGame('4r1k1/8/8/8/8/8/8/4K2R w K - 0 1', {}, { turnIndex: 3, turnN: 2, movesRemaining: 2 });
      const seq = getAIMove(s, diff) as unknown as MoveInput[];
      for (const mv of seq) expect(mv.from === 'e1' && mv.to === 'g1', `${diff} castled out of check`).toBe(false);
      const after = applySeq(s, seq);
      expect(after.result?.winner === 'b', diff).toBe(false);
    }
  });

  it('Ultimate answers within budget at Progressive N=5', () => {
    const s = progGame('r3k2r/ppp2ppp/8/8/8/8/PPP2PPP/R3K2R w KQkq - 0 1', { submode: 'progressive' }, { turnIndex: 4, turnN: 5, movesRemaining: 5 });
    const t0 = Date.now();
    const seq = getAIMove(s, 'ultimate') as unknown as MoveInput[];
    const elapsed = Date.now() - t0;
    expect(elapsed < 5000).toBe(true);
    expect(seq.length >= 1).toBe(true);
    const after = applySeq(s, seq);
    expect(after.result?.winner === 'b').toBe(false);
  });
});
