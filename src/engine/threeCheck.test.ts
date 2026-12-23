import { describe, expect, it } from 'vitest';
import { applyMove, applyPlacement, createGame } from './game';
import { resolveCard } from './cards';
import { getAIMove } from './ai';
import type { Card, Color, GameState } from './types';
import { targetConfig } from '../variants/threeCheck';

const card = (kind: Card['kind'], value?: number): Card => ({ id: `${kind}-t`, kind, value });

function rushGame(fen: string, target = 10, counts?: { w: number; b: number }, variant: 'rush' | 'rushDeck' = 'rush'): GameState {
  const g = createGame('extra', () => 0.5, fen, variant, true, undefined, target);
  if (!counts) return g;
  return { ...g, rush: { ...g.rush!, checkCount: counts } };
}

const withCounts = (s: GameState, w: number, b: number): GameState => ({ ...s, rush: { ...s.rush!, checkCount: { w, b } } });

describe('Three-Check counting & wins', () => {
  it('player at 9 checks giving the 10th wins immediately, no response phase', () => {
    const s = rushGame('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 10, { w: 9, b: 0 });
    const after = applyMove(s, { from: 'd1', to: 'd8' })!;
    expect(after.result?.type).toBe('three-check');
    expect(after.result?.via).toBe('rush-target');
    expect(after.result?.winner).toBe('w');
    expect(after.mode).toBe('over');
    expect(after.rush?.checkCount.w).toBe(10);
  });

  it('checkmate on a would-be target check wins as checkmate', () => {
    const s = rushGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 10, { w: 9, b: 0 });
    const after = applyMove(s, { from: 'a1', to: 'a8' })!;
    expect(after.result?.type).toBe('checkmate');
    expect(after.result?.winner).toBe('w');
  });

  it('a player at N-1 who is checkmated loses', () => {
    const s = rushGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 10, { w: 0, b: 9 });
    const after = applyMove(s, { from: 'a1', to: 'a8' })!;
    expect(after.result?.type).toBe('checkmate');
    expect(after.result?.winner).toBe('w');
  });

  it('castling that gives check counts +1', () => {
    const s = rushGame('5k2/8/8/8/8/8/8/R3K2R w KQ - 0 1', 10, { w: 0, b: 0 });
    const after = applyMove(s, { from: 'e1', to: 'g1' })!;
    expect(after.rush?.checkCount.w).toBe(1); // Rf1+ along the f-file
    expect(after.result).toBeNull();
  });

  it('discovered check counts +1', () => {
    const s = rushGame('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 10, { w: 2, b: 0 });
    const after = applyMove(s, { from: 'e4', to: 'c5' })!; // rook e-file opens on e8
    expect(after.rush?.checkCount.w).toBe(3);
  });

  it('double check counts exactly +1', () => {
    const s = rushGame('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 10, { w: 3, b: 0 });
    const after = applyMove(s, { from: 'e4', to: 'd6' })!; // Nd6+ and Re1+ at once
    expect(after.rush?.checkCount.w).toBe(4);
    expect(after.result).toBeNull();
  });

  it('a king move never increments (even uncovering a rook line)', () => {
    const s = rushGame('4k3/8/8/8/8/8/4K3/4R3 w - - 0 1', 10, { w: 3, b: 0 });
    const after = applyMove(s, { from: 'e2', to: 'd2' })!;
    expect(after.rush?.checkCount.w).toBe(3);
    expect(after.result).toBeNull();
  });

  it('illegal moves are rejected and never count', () => {
    const s = rushGame('4k3/8/8/8/4N3/8/8/4R1K1 w - - 0 1', 10, { w: 3, b: 0 });
    expect(applyMove(s, { from: 'e4', to: 'e6' })).toBeNull(); // knight cannot slide
    expect(applyMove(s, { from: 'e8', to: 'e7' })).toBeNull(); // opponent's king
    expect(s.rush?.checkCount.w).toBe(3);
  });

  it('a quiet move counts nothing', () => {
    const s = rushGame('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 10, { w: 1, b: 1 });
    const after = applyMove(s, { from: 'd1', to: 'd2' })!;
    expect(after.rush?.checkCount).toEqual({ w: 1, b: 1 });
  });
});

describe('Three-Check draws', () => {
  it('position repeating three times is a draw even while tallies differ', () => {
    let s = rushGame('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 10, { w: 5, b: 7 });
    const seq: [string, string][] = [
      ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
      ['g1', 'f3'], ['g8', 'f6'], ['f3', 'g1'], ['f6', 'g8'],
    ];
    for (const [f, t] of seq) {
      const ns = applyMove(s, { from: f, to: t });
      expect(ns, `${f}-${t}`).toBeTruthy();
      s = ns!;
    }
    expect(s.result?.type).toBe('draw');
    expect(s.result?.reason).toBe('Threefold repetition');
    expect(s.rush?.checkCount).toEqual({ w: 5, b: 7 }); // tallies untouched by repetition logic
  });
});

describe('Three-Check + Deck', () => {
  it('Check Order forces a check but grants no tally credit', () => {
    const base = rushGame('4k3/8/8/8/8/8/8/3QK3 w - - 0 1', 10, { w: 9, b: 0 }, 'rushDeck');
    const s: GameState = { ...base, constraint: { kind: 'check', target: 'w', source: 'checkOrder' } };
    const after = applyMove(s, { from: 'd1', to: 'd8' })!;
    expect(after.rush?.checkCount.w).toBe(9);
    expect(after.result).toBeNull();
    expect(after.mode).toBe('draw'); // deck mode continues to the card draw
  });

  it('a Piece Swap delivering check credits the drawer +1', () => {
    const base = rushGame('4k3/4b3/8/8/8/8/8/R3K3 w - - 0 1', 10, { w: 0, b: 0 }, 'rushDeck');
    const s: GameState = { ...base, mode: 'draw', drawer: 'w', drawn: card('swap') };
    const r = resolveCard(s, s.drawn!, { swap: ['a1', 'e7'] });
    expect(r.status).toBe('resolved');
    expect(r.state.rush?.checkCount.w).toBe(1); // rook lands on e7 checking e8
  });

  it('a swap reaching the target ends the game mid-resolution', () => {
    const base = rushGame('4k3/4b3/8/8/8/8/8/R3K3 w - - 0 1', 10, { w: 9, b: 0 }, 'rushDeck');
    const s: GameState = { ...base, mode: 'draw', drawer: 'w', drawn: card('swap') };
    const r = resolveCard(s, s.drawn!, { swap: ['a1', 'e7'] });
    expect(r.state.result?.type).toBe('three-check');
    expect(r.state.result?.winner).toBe('w');
    expect(r.state.mode).toBe('over');
  });

  it('a checking placement (Add Supports) counts +1', () => {
    const base = rushGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 10, { w: 0, b: 0 }, 'rushDeck');
    const s: GameState = { ...base, mode: 'placement', pending: { w: 'supports', b: null } };
    const after = applyPlacement(s, 'r', 'e2')!;
    expect(after.rush?.checkCount.w).toBe(1); // Re2+ up the e-file
    expect(after.result).toBeNull();
  });
});

describe('Three-Check target & AI', () => {
  it('slider targets propagate to game state (5, 10, 15) and clamp', () => {
    for (const n of [5, 10, 15]) {
      const g = createGame('extra', () => 0.5, undefined, 'rush', true, undefined, n);
      expect(g.rush?.target).toBe(n);
    }
    expect(targetConfig(99).target).toBe(15);
    expect(targetConfig(1).target).toBe(5);
    expect(targetConfig(10).target).toBe(10);
  });

  it('AI at N-1 prioritizes a target-reaching check over a queen capture', () => {
    // Qxd5 wins a queen but is not check; any checking move (Qd8+, Qa4+, ...)
    // reaches the target and wins on the spot, so the AI must pick one.
    const s = rushGame('4k3/8/8/3q4/8/8/8/3QK3 w - - 0 1', 5, { w: 4, b: 0 });
    const mv = getAIMove(s, 'medium');
    expect(mv.from).toBe('d1');
    expect(mv.to).not.toBe('d5'); // not the greedy capture
    const after = applyMove(s, mv)!;
    expect(after.result?.type).toBe('three-check'); // chosen move reaches the target
  });

  it('AI still takes checkmate over tally progress', () => {
    const s = rushGame('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 10, { w: 9, b: 0 });
    const mv = getAIMove(s, 'advanced');
    expect(mv.from).toBe('a1');
    expect(mv.to).toBe('a8');
  });
});

// keep Color import referenced for typed helpers above
export type { Color };
