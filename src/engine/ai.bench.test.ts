import { describe, expect, it } from 'vitest';
import { createGame, applyMove, drawCard } from './game';
import { getAIMove, chooseCardChoice, choosePlacement } from './ai';
import { getLegalMoves, resolveCard, startTurn } from './cards';
import type { Difficulty, GameState } from './types';

const levels: Difficulty[] = ['easy', 'medium', 'advanced', 'super', 'ultimate'];

describe('AI', () => {
  it('always returns a legal, constraint-respecting move (all tiers)', () => {
    for (const d of levels) {
      const s = createGame('extra', () => 0.3);
      const t0 = Date.now();
      const mv = getAIMove(s, d);
      const legal = getLegalMoves(s).some((m) => m.from === mv.from && m.to === mv.to);
      expect(legal).toBe(true);
      console.log(d, 'took', Date.now() - t0, 'ms');
    }
  }, 30000);

  it('respects a Wild constraint', () => {
    const s = createGame('extra', () => 0.3);
    const after = applyMove(s, { from: 'e2', to: 'e4' })!;
    const drawn: GameState = { ...after, drawn: { id: 'w', kind: 'wild' }, drawer: 'w' };
    const r = resolveCard(drawn, drawn.drawn!, { pieceType: 'n' });
    for (const d of levels) {
      const mv = getAIMove(r.state, d);
      expect(['b8', 'g8']).toContain(mv.from);
    }
  }, 30000);

  it('plays a full self-play game with cards without illegal states', () => {
    let s = createGame('extra', Math.random);
    let guard = 0;
    while (s.mode !== 'over' && guard++ < 160) {
      if (s.mode === 'placement') {
        const p = choosePlacement(s, 'advanced');
        const { applyPlacement } = require_game();
        s = applyPlacement(s, p.type, p.square)!;
        expect(s).toBeTruthy();
        continue;
      }
      if (s.mode === 'move') {
        const mv = getAIMove(s, guard % 2 ? 'medium' : 'advanced');
        s = applyMove(s, mv)!;
        expect(s).toBeTruthy();
        continue;
      }
      if (s.mode === 'draw') {
        s = drawCard(s);
        if (s.drawnNullified) {
          const { finishNullified } = require_cards();
          s = finishNullified(s);
          continue;
        }
        let r = resolveCard(s, s.drawn!);
        if (r.status === 'needsChoice') r = resolveCard(s, s.drawn!, chooseCardChoice(s, s.drawn!, 'advanced'));
        expect(r.status === 'invalid').toBe(false);
        s = r.state;
      }
    }
    expect(guard).toBeGreaterThan(10);
    expect(startTurn(s)).toBeTruthy();
  }, 120000);
});

import * as gameMod from './game';
import * as cardsMod from './cards';
function require_game() {
  return gameMod;
}
function require_cards() {
  return cardsMod;
}
