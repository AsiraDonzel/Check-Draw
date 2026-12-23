import { describe, expect, it } from 'vitest';
import { applyMove, createGame } from './game';
import { getLegalMoves, resolveCard } from './cards';
import { humanColorOf } from './chess';
import {
  applyRoyalMove,
  isExposed,
  legalMovesFiltered,
  queenInCheck,
  updateExposure,
} from '../variants/royalQueen';
import type { Card, GameState } from './types';

const card = (kind: Card['kind'], value?: number): Card => ({ id: `${kind}-t`, kind, value });

function royalGame(fen: string, variant: 'royal' | 'royalDeck' = 'royal'): GameState {
  return createGame('extra', () => 0.5, fen, variant);
}

function withRoyal(state: GameState, patch: Partial<NonNullable<GameState['royal']>>): GameState {
  return { ...state, royal: { ...state.royal!, ...patch } };
}

describe('Royal Queen wins', () => {
  it('queen with no legal response to check ends as a capture, never "checkmate"', () => {
    // Rh8+ traps the black queen on a8: the rook covers rank 8 (Be5 defends it),
    // Nc6 covers a7, Ba6 covers b7 (Ra1 defends a6)
    const s = royalGame('q7/8/B1N4R/1B2B3/8/8/8/R2QK3 w - - 0 1');
    const after = applyMove(s, { from: 'h6', to: 'h8' })!;
    expect(after.result?.type).toBe('queen-capture');
    expect(after.result?.type).not.toBe('checkmate');
    expect(after.result?.winner).toBe('w');
    expect(after.result?.via).toBe('mate');
    expect(after.mode).toBe('over');
  });

  it('queen with no legal move and not in check is a stalemate draw', () => {
    // Bb6-equivalents: Ba6 covers b7 (and Ra1 defends it), Bc7 + Nc6 cover b8/a7, own pawn c8 blocks the rank
    const s = royalGame('q1p5/2B5/B1N5/1B6/8/8/8/1R1QK3 w - - 0 1');
    const after = applyMove(s, { from: 'b1', to: 'a1' })!;
    expect(queenInCheck(after.fen, 'b')).toBe(false);
    expect(after.result?.type).toBe('stalemate');
    expect(after.result?.winner).toBeUndefined();
  });

  it('reaching checkCount 3 wins immediately, even with legal responses available', () => {
    const s2 = withRoyal(royalGame('4q3/8/8/8/8/8/8/3QR1K1 w - - 0 1'), { checkCount: 2, lastCheckBy: 'w' });
    const after = applyMove(s2, { from: 'e1', to: 'e7' })!;
    expect(after.result?.type).toBe('three-check');
    expect(after.result?.winner).toBe('w');
    expect(after.mode).toBe('over');
    expect(legalMovesFiltered(after)).toHaveLength(0);
  });

  it('with three-check off, a third check does not end the game and the count stays put', () => {
    const off = createGame('extra', () => 0.5, '4q3/8/8/8/8/8/8/3QR1K1 w - - 0 1', 'royal', false);
    expect(off.threeCheckEnabled).toBe(false);
    const s2 = withRoyal(off, { checkCount: 2, lastCheckBy: 'w' });
    const after = applyMove(s2, { from: 'e1', to: 'e7' })!;
    expect(after.result).toBeNull();
    expect(after.royal?.checkCount).toBe(2);
    expect(after.mode).toBe('move'); // royal classic: straight to the next turn
  });

  it('a deck swap that delivers the third check ends the game mid-resolution', () => {
    const base = royalGame('4q3/4b3/8/8/8/8/1P6/R2QK3 b - - 0 1', 'royalDeck');
    const s: GameState = {
      ...withRoyal(base, { checkCount: 2 }),
      mode: 'draw',
      drawer: 'w',
      drawn: card('swap'),
    };
    // swap Ra1 with the e7 bishop: rook lands on e7 checking the queen on e8
    const r = resolveCard(s, s.drawn!, { swap: ['a1', 'e7'] });
    expect(r.status).toBe('resolved');
    expect(r.state.result?.type).toBe('three-check');
    expect(r.state.result?.winner).toBe('w');
    expect(r.state.mode).toBe('over');
  });
});

describe('Royal Queen exposure', () => {
  it('resets only on a fresh, non-check-response queen move', () => {
    const royal = { queenHistory: { w: ['d1'], b: ['d8'] }, exposureCounter: { w: 2, b: 0 }, checkCount: 0, lastCheckBy: null };
    expect(updateExposure(royal, 'w', 'q', 'e2', false).exposureCounter.w).toBe(0);
    expect(updateExposure(royal, 'w', 'q', 'd1', false).exposureCounter.w).toBe(3);
    expect(updateExposure(royal, 'w', 'r', 'a1', false).exposureCounter.w).toBe(3);
  });

  it('a check-response move onto a fresh square does not reset the counter', () => {
    // Rd8 checks Qd1; Qe2 is fresh but is a check response
    const s = withRoyal(royalGame('3r3q/8/8/8/8/8/8/3QK3 w - - 0 1'), {
      queenHistory: { w: ['d1'], b: ['d8'] },
      exposureCounter: { w: 2, b: 0 },
    });
    expect(queenInCheck(s.fen, 'w')).toBe(true);
    const after = applyMove(s, { from: 'd1', to: 'e2' })!;
    expect(after.royal?.exposureCounter.w).toBe(3);
    expect(after.royal?.queenHistory.w).toEqual(['e2', 'd1']);
  });

  it('shuffling Qd1-e2-d1-e2 (non-fresh moves) reaches Exposed', () => {
    // Alternate queen shuffles with black king shuffles; the first Qe2 is fresh,
    // the next four queen moves are not, so the counter climbs 1,2,3,4.
    let s = royalGame('4k2q/8/8/8/8/8/8/3QK3 w - - 0 1');
    // move the black queen out of the way square-wise: she sits on h8, king e8 shuffles
    const seq: [string, string][] = [
      ['d1', 'e2'], ['e8', 'f8'],
      ['e2', 'd1'], ['f8', 'e8'],
      ['d1', 'e2'], ['e8', 'f8'],
      ['e2', 'd1'], ['f8', 'e8'],
      ['d1', 'e2'],
    ];
    for (const [f, t] of seq) {
      const ns = applyMove(s, { from: f, to: t });
      expect(ns, `${f}-${t}`).toBeTruthy();
      s = ns!;
    }
    expect(s.royal?.exposureCounter.w).toBe(4);
    expect(isExposed(s.royal, 'w')).toBe(true);
  });

  it('an exposed queen under attack can be captured and the game ends', () => {
    const s = withRoyal(royalGame('3qr3/8/8/8/8/8/4Q3/4K3 b - - 0 1'), {
      queenHistory: { w: ['e2'], b: ['d8'] },
      exposureCounter: { w: 4, b: 0 },
    });
    const after = applyMove(s, { from: 'e8', to: 'e2' })!;
    expect(after.result?.type).toBe('queen-capture');
    expect(after.result?.via).toBe('exposed');
    expect(after.result?.winner).toBe('b');
  });

  it('a non-exposed queen cannot be captured except as a check response', () => {
    // Black rook on e8, white queen e2 not exposed: Re2xe2 is not generated
    const s = withRoyal(royalGame('3qr3/8/8/8/8/8/4Q3/4K3 b - - 0 1'), {
      queenHistory: { w: ['e2'], b: ['d8'] },
      exposureCounter: { w: 1, b: 0 },
    });
    const moves = legalMovesFiltered(s);
    expect(moves.some((m) => m.from === 'e8' && m.to === 'e2')).toBe(false);
  });
});

describe('Royal Queen + deck adaptations', () => {
  it('Wild naming the queen forces her move; freshness follows the exposure rules', () => {
    const base = royalGame('3q3k/8/8/8/8/8/8/Q3K3 b - - 0 1', 'royalDeck');
    const s: GameState = { ...base, mode: 'draw', drawer: 'w', drawn: card('wild') };
    const r = resolveCard(s, s.drawn!, { pieceType: 'q' });
    expect(r.status).toBe('resolved');
    expect(r.state.constraint).toMatchObject({ kind: 'wild', pieceType: 'q', target: 'b' });
    const forced = getLegalMoves(r.state);
    expect(forced.length).toBeGreaterThan(0);
    expect(forced.every((m) => m.piece === 'q')).toBe(true);
    // black queen d8 -> e8 is fresh (history [d8]) and not a check response: counter resets from 3
    const s2 = withRoyal(r.state, { exposureCounter: { w: 0, b: 3 }, queenHistory: { w: ['a1'], b: ['d8'] } });
    expect(queenInCheck(s2.fen, 'b')).toBe(false);
    const after = applyMove(s2, { from: 'd8', to: 'e8' })!;
    expect(after.royal?.exposureCounter.b).toBe(0);
  });

  it('a Wild-forced queen move in check does not reset exposure', () => {
    const checked = withRoyal(royalGame('3q3k/8/8/8/8/8/8/3RK3 b - - 0 1', 'royalDeck'), {
      queenHistory: { w: ['d2'], b: ['d8'] },
      exposureCounter: { w: 0, b: 2 },
    });
    expect(queenInCheck(checked.fen, 'b')).toBe(true);
    // Qe8 is fresh (history only d8) but it answers check, so no reset
    const after = applyRoyalMove(checked, { from: 'd8', to: 'e8' })!;
    expect(after).toBeTruthy();
    expect(after.royal?.exposureCounter.b).toBe(3);
  });

  it('Piece Swap on the queen does not reset exposure (history still notes the square)', () => {
    const base = royalGame('3q3k/8/4b3/8/8/8/8/Q3K3 b - - 0 1', 'royalDeck');
    const s: GameState = {
      ...withRoyal(base, { exposureCounter: { w: 3, b: 0 }, queenHistory: { w: ['a1'], b: ['d8'] } }),
      mode: 'draw',
      drawer: 'w',
      drawn: card('swap'),
    };
    const r = resolveCard(s, s.drawn!, { swap: ['a1', 'e6'] });
    expect(r.status).toBe('resolved');
    expect(r.state.royal?.exposureCounter.w).toBe(3);
    expect(r.state.royal?.queenHistory.w[0]).toBe('e6');
  });

  it('rotate Reverse in deck mode still swaps controlled colour', () => {
    const g = royalGame('4q2k/8/8/8/8/8/8/3QK3 w - - 0 1', 'royalDeck');
    expect(humanColorOf('w', { ...g, reverseMode: 'rotate', reverseCount: 1 })).toBe('b');
  });
});

describe('Royal Queen movement restrictions', () => {
  it('pawn promotion offers rook, bishop and knight only — never queen', () => {
    const s = royalGame('k6q/4P3/8/8/8/8/8/3QK3 w - - 0 1');
    const promos = legalMovesFiltered(s).filter((m) => m.from === 'e7' && m.to === 'e8').map((m) => m.promotion);
    expect(promos.sort()).toEqual(['b', 'n', 'r']);
    expect(promos).not.toContain('q');
  });

  it('castling is illegal even with the FEN castling rights present', () => {
    const s = royalGame('r3k2r/8/8/8/8/8/3Q4/R3K2R w KQkq - 0 1');
    const kingMoves = legalMovesFiltered(s).filter((m) => m.from === 'e1').map((m) => m.to);
    expect(kingMoves).not.toContain('g1');
    expect(kingMoves).not.toContain('c1');
    expect(kingMoves).toContain('e2');
  });

  it('the king is a normal capturable piece', () => {
    const s = royalGame('4k2q/8/8/8/8/8/4r3/3QK3 b - - 0 1');
    const moves = legalMovesFiltered(s);
    expect(moves.some((m) => m.from === 'e2' && m.to === 'e1')).toBe(true); // rook captures the white king
  });
});
