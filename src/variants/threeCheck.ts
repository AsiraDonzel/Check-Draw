import type { Color, GameState, RushState } from '../engine/types';

/* ================================================================== */
/* Three-Check (Check Rush) variant module                             */
/*                                                                     */
/* Standard chess (king-royal, chess.js core) plus a race: the first   */
/* player to give N checks total (default 10, slider 5-15) wins        */
/* immediately — no response phase. Checkmate still wins outright and  */
/* takes priority over the tally. Each resolved move (chess move,      */
/* card-forced move, placement, swap) counts at most one check for     */
/* its mover, evaluated on the resulting position. King moves never    */
/* count (castling can, via the rook). Threefold repetition is judged  */
/* by position identity alone, ignoring the tallies.                   */
/* ================================================================== */

export const isRush = (s: Pick<GameState, 'variant'> | RushState | null | undefined): boolean => {
  if (!s) return false;
  if ('target' in s) return true;
  return s.variant === 'rush' || s.variant === 'rushDeck';
};

export const rushHasDeck = (variant: GameState['variant']): boolean => variant === 'rushDeck';

export interface RushConfig {
  target: number;
}

export const RUSH_MIN = 5;
export const RUSH_MAX = 15;

/** Clamp/normalize a requested target (slider presets: Blitz 5, Standard 10, Marathon 15). */
export function targetConfig(n: number): RushConfig {
  const t = Math.round(Number.isFinite(n) ? n : 10);
  return { target: Math.max(RUSH_MIN, Math.min(RUSH_MAX, t)) };
}

export const rushTargetOf = (state: GameState): number => state.rush?.target ?? 10;

/** Position identity for threefold repetition: board, side to move, castling, en passant. */
export function positionKey(fen: string): string {
  const p = fen.split(' ');
  return `${p[0]} ${p[1] ?? 'w'} ${p[2] ?? '-'} ${p[3] ?? '-'}`;
}

export function createRushState(fen: string, target: number): RushState {
  return {
    target: targetConfig(target).target,
    checkCount: { w: 0, b: 0 },
    positions: { [positionKey(fen)]: 1 },
  };
}

/**
 * Count (or not) the check produced by `mover`'s just-resolved move.
 * `gaveCheck` is computed by the caller from the resulting position
 * (opponent king in check, not mate, not a plain king move, and not a
 * Check-Order-forced check). Reaching the target ends the game now.
 */
export function updateCheckCount(state: GameState, mover: Color, gaveCheck: boolean): GameState {
  if (!state.rush || !gaveCheck || state.result) return state;
  const rush: RushState = {
    ...state.rush,
    checkCount: { ...state.rush.checkCount, [mover]: state.rush.checkCount[mover] + 1 },
  };
  if (rush.checkCount[mover] >= rush.target) {
    return {
      ...state,
      rush,
      result: {
        type: 'three-check',
        winner: mover,
        via: 'rush-target',
        reason: `${mover === 'w' ? 'White' : 'Black'} reached ${rush.target} checks — Check Rush!`,
      },
      mode: 'over',
      drawer: null,
    };
  }
  return { ...state, rush };
}

/** Record the current position for threefold purposes; a third occurrence is a draw (tallies ignored). */
export function notePosition(state: GameState): GameState {
  if (!state.rush || state.result) return state;
  const key = positionKey(state.fen);
  const count = (state.rush.positions[key] ?? 0) + 1;
  const rush: RushState = { ...state.rush, positions: { ...state.rush.positions, [key]: count } };
  if (count >= 3) {
    return {
      ...state,
      rush,
      result: { type: 'draw', reason: 'Threefold repetition' },
      mode: 'over',
      drawer: null,
    };
  }
  return { ...state, rush };
}

/**
 * End-of-move rush bookkeeping: tally first (a target win beats a
 * simultaneous third repetition), then repetition.
 */
export function finishRushEvent(state: GameState, mover: Color, gaveCheck: boolean): GameState {
  let s = updateCheckCount(state, mover, gaveCheck);
  if (!s.result) s = notePosition(s);
  return s;
}

/** Winning result of a finished rush state, or null. */
export function isWin(state: GameState): { winner: Color; kind: NonNullable<GameState['result']>['type'] } | null {
  const r = state.result;
  if (r?.winner) return { winner: r.winner, kind: r.type };
  return null;
}

export function isDraw(state: GameState): boolean {
  return !!state.result && !state.result.winner;
}
