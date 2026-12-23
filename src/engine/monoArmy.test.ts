import { describe, expect, it } from 'vitest';
import { applyMove, createGame } from './game';
import { getLegalMoves } from './cards';
import type { GameState, MonoDraft } from './types';
import {
  PRESETS,
  allowedPromotions,
  arrangementForCounts,
  draftAI,
  generateArmyFromDraft,
  isCastlingAvailable,
  mirrorDraft,
  setupBoard,
  validateBuildCounts,
  validateDraft,
} from '../variants/monoArmy';

const std = PRESETS.standard.draft;

function monoGame(white: MonoDraft, black: MonoDraft = PRESETS.standard.draft, variant: 'mono' | 'monoDeck' = 'mono'): GameState {
  return createGame('extra', () => 0.5, undefined, variant, true, { w: white, b: black });
}

describe('Mono-Army draft validation', () => {
  it('Standard build = 8 tokens, 6 pieces, 22 points', () => {
    const r = validateDraft(std, 'w');
    expect(r.valid).toBe(true);
    expect(r.tokens).toBe(8);
    expect(r.pieces).toBe(6);
    expect(r.points).toBe(22);
    expect(r.counts).toEqual({ r: 2, b: 2, n: 2 });
  });

  it('Balanced build (2R + 4N) = 8 tokens, 22 points', () => {
    const r = validateDraft(PRESETS.balanced.draft, 'w');
    expect(r.valid).toBe(true);
    expect(r.tokens).toBe(8);
    expect(r.points).toBe(22);
    expect(r.counts).toEqual({ r: 2, b: 0, n: 4 });
  });

  it('Rook Wall (4R) = 8 tokens, 4 pieces, 2 empty back-rank squares', () => {
    const r = validateDraft(PRESETS.rookwall.draft, 'w');
    expect(r.valid).toBe(true);
    expect(r.tokens).toBe(8);
    expect(r.pieces).toBe(4);
    expect(r.points).toBe(20);
    expect(r.emptyFiles).toEqual(['c', 'f']);
    const g = monoGame(PRESETS.rookwall.draft, PRESETS.rookwall.draft);
    expect(g.mono?.emptySquares).toContain('c1');
    expect(g.mono?.emptySquares).toContain('f1');
    expect(g.fen.split(' ')[0].split('/')[7]).toBe('RR1QK1RR');
  });

  it('Knight Swarm (6N) = 6 tokens, 6 pieces, 2 tokens unused', () => {
    const r = validateDraft(PRESETS.knightswarm.draft, 'w');
    expect(r.valid).toBe(true);
    expect(r.tokens).toBe(6);
    expect(r.pieces).toBe(6);
    expect(r.points).toBe(18);
  });

  it('Bishop Battery (6B) = 6 tokens, 18 points, bishops split 3/3', () => {
    const r = validateDraft(PRESETS.bishopbattery.draft, 'w');
    expect(r.valid).toBe(true);
    expect(r.tokens).toBe(6);
    expect(r.points).toBe(18);
    expect(r.bishopDark).toBe(3);
    expect(r.bishopLight).toBe(3);
  });

  it('5R = 10 tokens -> rejected (over budget and over rook cap)', () => {
    const r = validateBuildCounts({ r: 5, b: 0, n: 0 });
    expect(r.tokens).toBe(10);
    expect(r.valid).toBe(false);
    expect(r.reasons.some((x) => x.includes('Over budget'))).toBe(true);
    expect(r.reasons.some((x) => x.includes('Too many rooks'))).toBe(true);
  });

  it('6R = 12 tokens -> rejected (over budget and over rook cap)', () => {
    const r = validateBuildCounts({ r: 6, b: 0, n: 0 });
    expect(r.tokens).toBe(12);
    expect(r.valid).toBe(false);
    expect(r.reasons.some((x) => x.includes('Over budget'))).toBe(true);
    expect(r.reasons.some((x) => x.includes('Too many rooks'))).toBe(true);
  });

  it('bishops all on one color -> rejected (color balance)', () => {
    const byCounts = validateBuildCounts({ r: 0, b: 6, n: 0 }, 6, 0);
    expect(byCounts.valid).toBe(false);
    expect(byCounts.reasons.some((x) => x.includes('alternate'))).toBe(true);
    // placement form: three white bishops parked on dark squares (a1, c1, g1)
    const byPlacement = validateDraft({ a: 'b', b: 'n', c: 'b', f: 'n', g: 'b', h: 'r' }, 'w');
    expect(byPlacement.valid).toBe(false);
    expect(byPlacement.bishopDark).toBe(3);
    expect(byPlacement.bishopLight).toBe(0);
  });

  it('unspent tokens with empty squares -> rejected', () => {
    const r = validateDraft({ a: 'r', b: 'n' }, 'w');
    expect(r.valid).toBe(false);
    expect(r.reasons.some((x) => x.includes('Unspent tokens'))).toBe(true);
  });

  it('every preset validates for both colors', () => {
    for (const p of Object.values(PRESETS)) {
      expect(validateDraft(p.draft, 'w').valid).toBe(true);
      expect(validateDraft(p.draft, 'b').valid).toBe(true);
    }
  });

  it('arrangementForCounts always yields a legal placement', () => {
    for (const counts of [
      { r: 2, b: 2, n: 2 },
      { r: 4, b: 0, n: 0 },
      { r: 0, b: 6, n: 0 },
      { r: 3, b: 2, n: 0 },
      { r: 1, b: 1, n: 4 },
      { r: 0, b: 3, n: 3 },
    ]) {
      for (const color of ['w', 'b'] as const) {
        const d = arrangementForCounts(counts, color, () => 0.42);
        expect(d, JSON.stringify(counts)).toBeTruthy();
        expect(validateDraft(d!, color).valid).toBe(true);
      }
    }
  });

  it('generateArmyFromDraft summarizes the army', () => {
    const a = generateArmyFromDraft(PRESETS.rookwall.draft, 'w');
    expect(a.counts).toEqual({ r: 4, b: 0, n: 0 });
    expect(a.types).toEqual(['r']);
    expect(a.emptyFiles).toEqual(['c', 'f']);
  });
});

describe('Mono-Army castling', () => {
  it('castling is illegal in Knight Swarm and Bishop Battery', () => {
    const ns = monoGame(PRESETS.knightswarm.draft);
    expect(isCastlingAvailable(ns, 'w')).toEqual({ kingside: false, queenside: false });
    expect(ns.fen.split(' ')[2]).not.toContain('K');
    const bb = monoGame(PRESETS.bishopbattery.draft);
    expect(isCastlingAvailable(bb, 'w')).toEqual({ kingside: false, queenside: false });
    expect(bb.fen.split(' ')[2]).not.toContain('Q');
  });

  it('castling is available in Standard (corner rooks drafted)', () => {
    const g = monoGame(std);
    expect(isCastlingAvailable(g, 'w')).toEqual({ kingside: true, queenside: true });
    expect(g.fen.split(' ')[2]).toContain('K');
    expect(g.fen.split(' ')[2]).toContain('Q');
  });

  it('Rook Wall castles only if a rook was placed on a1/h1', () => {
    const noCorner = monoGame({ b: 'r', c: 'r', f: 'r', g: 'r' });
    expect(isCastlingAvailable(noCorner, 'w')).toEqual({ kingside: false, queenside: false });
    const corners = monoGame(PRESETS.rookwall.draft);
    expect(isCastlingAvailable(corners, 'w')).toEqual({ kingside: true, queenside: true });
  });

  it('an actual castle move is generated when the path is clear', () => {
    const base = monoGame(std);
    const s: GameState = { ...base, fen: '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1' };
    const castles = getLegalMoves(s).filter((m) => m.piece === 'k' && Math.abs(m.to.charCodeAt(0) - m.from.charCodeAt(0)) === 2);
    expect(castles.map((m) => m.to).sort()).toEqual(['c1', 'g1']);
  });
});

describe('Mono-Army promotion', () => {
  it('promotion offers only queen + drafted piece types', () => {
    const ns = monoGame(PRESETS.knightswarm.draft, PRESETS.bishopbattery.draft);
    expect(allowedPromotions(ns, 'w')).toEqual(['q', 'n']);
    expect(allowedPromotions(ns, 'b')).toEqual(['q', 'b']);
    const stdGame = monoGame(std);
    expect(allowedPromotions(stdGame, 'w')).toEqual(['q', 'r', 'b', 'n']);
  });

  it('legal moves filter promotions to the drafted types', () => {
    const base = monoGame(PRESETS.knightswarm.draft, PRESETS.bishopbattery.draft);
    const s: GameState = { ...base, fen: '7k/4P3/8/8/8/8/8/4K3 w - - 0 1' };
    const promos = getLegalMoves(s).filter((m) => m.from === 'e7' && m.promotion).map((m) => m.promotion).sort();
    expect(promos).toEqual(['n', 'q']);
  });
});

describe('Mono-Army mirror & drafting AI', () => {
  it('mirror mode forces the second draft to match the first', () => {
    const m = mirrorDraft(std);
    expect(m).toEqual(std);
    expect(validateDraft(m, 'b').valid).toBe(true);
    expect(generateArmyFromDraft(m, 'b').counts).toEqual(generateArmyFromDraft(std, 'w').counts);
  });

  it('AI drafting always produces a legal build (all difficulties, both colors)', () => {
    for (const diff of ['easy', 'medium', 'advanced', 'super', 'ultimate'] as const) {
      for (const color of ['w', 'b'] as const) {
        for (let i = 0; i < 5; i++) {
          const d = draftAI(diff, std, color);
          expect(validateDraft(d, color).valid, `${diff}/${color}`).toBe(true);
        }
      }
    }
  });

  it('mono classic moves skip the card draw phase; mono deck keeps it', () => {
    const after = applyMove(monoGame(std), { from: 'e2', to: 'e4' })!;
    expect(after.mode).toBe('move');
    expect(after.drawer).toBeNull();
    const afterDeck = applyMove(monoGame(std, std, 'monoDeck'), { from: 'e2', to: 'e4' })!;
    expect(afterDeck.mode).toBe('draw');
    expect(afterDeck.drawer).toBe('w');
  });

  it('setupBoard builds K/Q fixed, drafted rank, pawns and rights', () => {
    const fen = setupBoard(std, PRESETS.knightswarm.draft);
    const [placement, turn, castling] = fen.split(' ');
    expect(turn).toBe('w');
    expect(placement.split('/')[7]).toBe('RNBQKBNR');
    expect(placement.split('/')[0]).toBe('nnnqknnn'); // black: n n n q k n n n
    expect(castling).toBe('KQ'); // white rooks on corners; black swarm has none
  });
});
