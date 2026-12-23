import { describe, expect, it } from 'vitest';
import { applyMove, applyPlacement, createGame, drawCard } from './game';
import { getLegalMoves, legalSwaps, placementOptions, resolveCard, startTurn, swapResult } from './cards';
import { buildDeck } from './deck';
import type { Card, GameState } from './types';
import { humanColorOf, START_FEN } from './chess';

const card = (kind: Card['kind'], value?: number): Card => ({ id: `${kind}-t`, kind, value });

/** a state in which `drawer` has just moved and holds `c` */
function drawnState(fen: string, drawer: 'w' | 'b', c: Card, extra: Partial<GameState> = {}): GameState {
  const base = createGame('extra', () => 0.5, fen);
  return { ...base, mode: 'draw', drawer, drawn: c, ...extra };
}

const IN_CHECK_BLACK = '4k3/8/8/8/8/8/P7/4R1K1 b - - 0 1'; // black king e8 checked by Re1

describe('deck', () => {
  it('has 52 cards', () => {
    expect(buildDeck()).toHaveLength(52);
  });
});

describe('fizzle logic', () => {
  it('Capture Order fizzles when no legal capture exists', () => {
    const s = drawnState(START_FEN.replace(' w ', ' b '), 'w', card('capture'));
    const r = resolveCard(s, s.drawn!);
    expect(r.status).toBe('fizzled');
    expect(r.state.constraint).toBeNull();
    expect(r.state.discard).toHaveLength(1);
  });

  it('Capture Order applies when a capture exists', () => {
    const fen = 'rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2';
    const s = drawnState(fen, 'w', card('capture'));
    const r = resolveCard(s, s.drawn!);
    expect(r.status).toBe('resolved');
    expect(getLegalMoves(r.state).every((m) => m.isCapture())).toBe(true);
  });

  it('Copycat uses the piece type the drawer just moved', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1';
    const s = drawnState(fen, 'w', card('copycat'), { lastMovedType: 'n' });
    const r = resolveCard(s, s.drawn!);
    expect(r.status).toBe('resolved');
    expect(getLegalMoves(r.state).every((m) => m.piece === 'n')).toBe(true);
  });
});

describe('check priority', () => {
  it('forcing cards fizzle if they cannot answer check', () => {
    for (const k of ['capture', 'pawn', 'checkOrder', 'quiet'] as const) {
      const s = drawnState(IN_CHECK_BLACK, 'w', card(k));
      const r = resolveCard(s, s.drawn!);
      if (k === 'quiet') {
        // quiet moves exist (king steps) → legal and answers the check
        expect(r.status).toBe('resolved');
        expect(getLegalMoves(r.state).every((m) => !m.isCapture())).toBe(true);
      } else {
        expect(r.status).toBe('fizzled');
      }
    }
  });

  it('extra-turn Reverse fizzles when the opponent is in check', () => {
    const s = drawnState(IN_CHECK_BLACK, 'w', card('reverse'));
    expect(resolveCard(s, s.drawn!).status).toBe('fizzled');
  });

  it('extra-turn Reverse gives the drawer another move otherwise', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const s = drawnState(fen, 'w', card('reverse'));
    const r = resolveCard(s, s.drawn!);
    expect(r.status).toBe('resolved');
    expect(r.state.fen.split(' ')[1]).toBe('w');
  });
});

describe('Wild constraint', () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  it('asks for a choice, then restricts the next player to that piece type', () => {
    const s = drawnState(fen, 'w', card('wild'));
    expect(resolveCard(s, s.drawn!).status).toBe('needsChoice');
    const r = resolveCard(s, s.drawn!, { pieceType: 'n' });
    expect(r.status).toBe('resolved');
    const moves = getLegalMoves(r.state);
    expect(moves.length).toBe(4);
    expect(moves.every((m) => m.piece === 'n')).toBe(true);
  });
  it('fizzles if the type has no legal move', () => {
    const s = drawnState('7k/8/8/8/8/5K2/8/7R b - - 0 1', 'w', card('wild'));
    const r = resolveCard(s, s.drawn!, { pieceType: 'q' });
    expect(r.status).toBe('fizzled');
  });
});

describe('pending special placements', () => {
  it('Add Supports sets a pending effect for the drawer', () => {
    const s = drawnState(START_FEN.replace(' w ', ' b '), 'w', card('supports'));
    const r = resolveCard(s, s.drawn!);
    expect(r.state.pending.w).toBe('supports');
  });

  it('pending placement fizzles when the player starts their turn in check', () => {
    const base = createGame('extra', () => 0.5, IN_CHECK_BLACK);
    const s = startTurn({ ...base, pending: { w: null, b: 'supports' } });
    expect(s.mode).toBe('move');
    expect(s.pending.b).toBeNull();
  });

  it('enters placement mode and only offers own back two ranks', () => {
    const base = createGame('extra', () => 0.5, '4k3/pppppppp/8/8/8/8/PPPPPPPP/4K3 w - - 0 1');
    const s = startTurn({ ...base, pending: { w: 'minor', b: null } });
    expect(s.mode).toBe('placement');
    const opts = placementOptions(s.fen, 'w', 'minor');
    const squares = opts.flatMap((o) => o.squares);
    expect(squares.length).toBeGreaterThan(0);
    expect(squares.every((q) => q[1] === '1' || q[1] === '2')).toBe(true);
    const placed = applyPlacement(s, opts[0].type, opts[0].squares[0])!;
    expect(placed.mode).toBe('draw');
    expect(placed.pending.w).toBeNull();
  });

  it('placement may not give check', () => {
    // black king on f2: a white rook on f1 would give check, so it must not be offered
    const opts = placementOptions('8/8/8/8/8/8/5k2/K7 w - - 0 1', 'w', 'supports');
    const sq = opts.flatMap((o) => o.squares.map((s) => `${o.type}${s}`));
    expect(sq).not.toContain('rf1');
    expect(sq.length).toBeGreaterThan(0);
  });
});

describe('Piece Swap legality', () => {
  it('rejects a swap that exposes the drawer king', () => {
    const fen = '4r2k/8/8/8/8/8/4B3/4K3 b - - 0 1'.replace(' b ', ' b ');
    // drawer is white; swapping K and B puts the king on e2 facing the rook
    expect(swapResult(fen, 'e1', 'e2', 'w')).toBeNull();
  });

  it('rejects a swap that would be checkmate', () => {
    const fen = '6rk/5bpp/8/8/8/8/8/N3K3 b - - 0 1';
    expect(swapResult(fen, 'a1', 'f7', 'w')).toBeNull();
  });

  it('every swap offered is legal for the drawer and never mates', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const swaps = legalSwaps(fen, 'w');
    expect(swaps.length).toBeGreaterThan(100);
    for (const [a, b] of swaps.slice(0, 40)) {
      const r = swapResult(fen, a, b, 'w')!;
      expect(r.chess.isCheckmate()).toBe(false);
      expect(r.fen.split(' ')[1]).toBe('b');
    }
  });

  it('asks the drawer to choose when legal swaps exist', () => {
    const s = drawnState('7k/8/8/8/8/8/8/K7 b - - 0 1', 'w', card('swap'));
    expect(resolveCard(s, s.drawn!).status).toBe('needsChoice');
  });

  it('resolves a legal swap chosen by the player', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
    const s = drawnState(fen, 'w', card('swap'));
    const r = resolveCard(s, s.drawn!, { swap: ['b1', 'g1'] });
    expect(r.status).toBe('invalid'); // same piece type & color → no-op
    const r2 = resolveCard(s, s.drawn!, { swap: ['b1', 'c1'] });
    expect(r2.status).toBe('resolved');
    expect(r2.state.fen.startsWith('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RBNQKBNR')).toBe(true);
  });
});

describe('checkmate override', () => {
  it('a checkmating move ends the game immediately and draws no card', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1';
    const s = createGame('extra', () => 0.5, fen);
    const deckBefore = s.deck.length;
    const after = applyMove(s, { from: 'h5', to: 'f7' })!;
    expect(after.mode).toBe('over');
    expect(after.result?.type).toBe('checkmate');
    expect(after.result?.winner).toBe('w');
    expect(after.deck.length).toBe(deckBefore);
    expect(after.drawn).toBeNull();
  });

  it('normal move leads to draw phase and a card is drawn', () => {
    const s = createGame('extra', () => 0.5);
    const m = applyMove(s, { from: 'e2', to: 'e4' })!;
    expect(m.mode).toBe('draw');
    const d = drawCard(m);
    expect(d.drawn).not.toBeNull();
    expect(d.deck.length).toBe(51);
  });
});

describe('rotate-mode colour swap', () => {
  it('flips the controlled colour on every Reverse in rotate mode only', () => {
    const base = createGame('rotate', () => 0.5);
    expect(humanColorOf('w', base)).toBe('w');
    const once = { ...base, reverseCount: 1 };
    expect(humanColorOf('w', once)).toBe('b');
    expect(humanColorOf('b', once)).toBe('w');
    expect(humanColorOf('w', { ...base, reverseCount: 2 })).toBe('w');
    expect(humanColorOf('w', { ...base, reverseMode: 'extra', reverseCount: 1 })).toBe('w');
    expect(humanColorOf('w', null)).toBe('w');
  });

  it('a rotate Reverse increments the count (and so swaps control) in the resolved state', () => {
    const s = drawnState(START_FEN.replace(' w ', ' b '), 'w', card('reverse'));
    // drawnState builds an 'extra' game; override to rotate mode
    const r = resolveCard({ ...s, reverseMode: 'rotate' }, s.drawn!);
    expect(r.status).toBe('resolved');
    expect(r.state.reverseCount).toBe(1);
    expect(humanColorOf('w', r.state)).toBe('b');
  });
});

describe('Skip', () => {
  it('nullifies the next draw by the target player', () => {
    const s = drawnState(START_FEN.replace(' w ', ' b '), 'w', card('skip'));
    const r = resolveCard(s, s.drawn!);
    expect(r.state.skipFor).toBe('b');
    const moved = applyMove(r.state, { from: 'e7', to: 'e5' })!;
    const d = drawCard(moved);
    expect(d.drawnNullified).toBe(true);
    expect(d.skipFor).toBeNull();
  });
});
