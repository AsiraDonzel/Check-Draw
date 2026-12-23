import type { Color, GameState, MoveInput, PT, RacingState } from '../engine/types';
import { buildFen, kingSquare, other, parseFen, pieceAt, rcToSq, sqToRC, turnOf } from '../engine/chess';
import type { Grid } from '../engine/chess';

/* ================================================================== */
/* Racing Kings variant module — classic only, NO deck                 */
/*                                                                     */
/* Non-standard setup (kings on b1/b8). First king to reach the far    */
/* back rank wins at once. There is NO check/checkmate: the king may   */
/* move into "attacked" squares, kings can never be captured, and the  */
/* two kings may never stand adjacent (that adjacency bubble is the    */
/* main blocking weapon). No castling. Promotion/en passant standard,  */
/* and promoted pieces never win — only the king finishes.             */
/*                                                                     */
/* Move generation is grid-based pseudo-legal (like Fog of War)        */
/* because chess.js would wrongly enforce check and allow castling.    */
/* ================================================================== */

export const isRacing = (s: Pick<GameState, 'variant'> | RacingState | null | undefined): boolean => {
  if (!s) return false;
  if ('variant' in s) return s.variant === 'racing';
  return 'positions' in s && !!s && Object.keys(s).length === 1;
};

export interface RacingMove {
  from: string;
  to: string;
  promotion?: PT;
  captured?: PT;
  piece: PT;
  enPassant?: boolean;
}

/** Non-standard Racing Kings starting FEN: RKQBBNNR / rkqbbnnr with kings on b1/b8, no castling. */
export const RACING_START_FEN = 'rkqbbnnr/pppppppp/8/8/8/8/PPPPPPPP/RKQBBNNR w - - 0 1';

/** The non-standard initial setup (FEN). */
export const setupPosition = (): string => RACING_START_FEN;

const inBoard = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const KNIGHT_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KING_OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/* ------------------------------ king geometry ------------------------------ */

export const chebyshevSq = (a: string, b: string): number => {
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2));
};

/** Are two king squares adjacent (incl. diagonally)? */
export const kingsAdjacent = (a: string, b: string): boolean => chebyshevSq(a, b) <= 1;

/** All on-board squares adjacent to `sq` (incl. `sq` itself is excluded; neighbours only). */
export function neighboursOf(sq: string): string[] {
  const [r, c] = sqToRC(sq);
  const out: string[] = [];
  for (const [dr, dc] of KING_OFF) {
    if (inBoard(r + dr, c + dc)) out.push(rcToSq(r + dr, c + dc));
  }
  return out;
}

/** Squares a king of `color` may never step onto because they are adjacent to (or onto) the enemy king. */
export function enemyKingZone(state: Pick<GameState, 'fen'>, color: Color): Set<string> {
  const ek = kingSquare(state.fen, other(color));
  const zone = new Set<string>();
  if (!ek) return zone;
  zone.add(ek);
  for (const s of neighboursOf(ek)) zone.add(s);
  return zone;
}

/** Finish rank row for `color` (grid row): White races to rank 8 (row 0), Black to rank 1 (row 7). */
export const finishRowOf = (color: Color): number => (color === 'w' ? 0 : 7);

/** Chebyshev distance from `color`'s king to the nearest square on its finish rank, ignoring blockers. */
export function distanceToFinish(state: Pick<GameState, 'fen'>, color: Color): number {
  const ks = kingSquare(state.fen, color);
  if (!ks) return 99;
  const [r] = sqToRC(ks);
  return Math.abs(finishRowOf(color) - r);
}

/** Winning colour if a king stands on its finish rank, else null. (White checked first; both-at-once cannot occur in legal play.) */
export function isWin(state: Pick<GameState, 'fen'>): Color | null {
  const wk = kingSquare(state.fen, 'w');
  if (wk && sqToRC(wk)[0] === 0) return 'w';
  const bk = kingSquare(state.fen, 'b');
  if (bk && sqToRC(bk)[0] === 7) return 'b';
  return null;
}

/**
 * Shortest king path (BFS, 8-directional) from `color`'s king to any square on its
 * finish rank. Squares must be empty or occupied by a capturable enemy piece
 * (never the enemy king); own pieces block, and squares inside the enemy king's
 * adjacency zone are impassable. Returns the squares after the king's start,
 * ending on the finish rank, or null when no path exists.
 */
export function shortestKingPath(state: Pick<GameState, 'fen'>, color: Color): string[] | null {
  const ks = kingSquare(state.fen, color);
  if (!ks) return null;
  const goalRow = finishRowOf(color);
  if (sqToRC(ks)[0] === goalRow) return [];
  const { grid } = parseFen(state.fen);
  const zone = enemyKingZone(state, color);
  const prev = new Map<string, string | null>();
  prev.set(ks, null);
  const queue: string[] = [ks];
  let goal: string | null = null;
  while (queue.length) {
    const cur = queue.shift()!;
    if (sqToRC(cur)[0] === goalRow) {
      goal = cur;
      break;
    }
    for (const nb of neighboursOf(cur)) {
      if (prev.has(nb) || zone.has(nb)) continue;
      const pc = pieceAt(grid, nb);
      if (pc && pc.color === color) continue; // own piece blocks
      // enemy pieces (except the king, already in the zone) are capturable stepping stones
      prev.set(nb, cur);
      queue.push(nb);
    }
  }
  if (!goal) return null;
  const path: string[] = [];
  let cur: string | null = goal;
  while (cur && cur !== ks) {
    path.unshift(cur);
    cur = prev.get(cur) ?? null;
  }
  return path;
}

/** True if the king has a shortest path whose every square is currently empty. */
export function kingPathClear(state: Pick<GameState, 'fen'>, color: Color): boolean {
  const path = shortestKingPath(state, color);
  if (!path || path.length === 0) return false;
  const { grid } = parseFen(state.fen);
  return path.every((sq) => {
    const [r, c] = sqToRC(sq);
    return !grid[r][c];
  });
}

/* ------------------------------ move generation ------------------------------ */

/**
 * All legal Racing Kings moves for the side to move: standard piece movement
 * (incl. promotion Q/R/B/N and en passant), NO castling, NO self-check filter,
 * king captures excluded, and king moves into the enemy king's adjacency zone excluded.
 */
export function racingLegalMoves(state: Pick<GameState, 'fen'>): RacingMove[] {
  const fen = state.fen;
  const ep = fen.split(' ')[3] ?? '-';
  const turn = turnOf(fen);
  const { grid } = parseFen(fen);
  const moves: RacingMove[] = [];
  const push = (from: string, to: string, piece: PT, captured?: PT, promotion?: PT, enPassant?: boolean) => {
    moves.push({ from, to, piece, captured, promotion, enPassant });
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      if (color !== turn) continue;
      const type = ch.toLowerCase() as PT;
      const from = rcToSq(r, c);
      if (type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;
        const fwdR = r + dir;
        if (inBoard(fwdR, c) && !grid[fwdR][c]) {
          const to = rcToSq(fwdR, c);
          if (fwdR === promoRow) for (const pr of ['q', 'r', 'b', 'n'] as PT[]) push(from, to, 'p', undefined, pr);
          else push(from, to, 'p');
          const dblR = r + 2 * dir;
          if (r === startRow && inBoard(dblR, c) && !grid[dblR][c]) push(from, rcToSq(dblR, c), 'p');
        }
        for (const dc of [-1, 1]) {
          const cc = c + dc;
          if (!inBoard(fwdR, cc)) continue;
          const to = rcToSq(fwdR, cc);
          const target = grid[fwdR][cc];
          if (target) {
            const tc: Color = target === target.toUpperCase() ? 'w' : 'b';
            if (tc !== color) {
              if (fwdR === promoRow) for (const pr of ['q', 'r', 'b', 'n'] as PT[]) push(from, to, 'p', target.toLowerCase() as PT, pr);
              else push(from, to, 'p', target.toLowerCase() as PT);
            }
          } else if (to === ep) {
            const capSq = rcToSq(r, cc);
            const cap = pieceAt(grid, capSq);
            if (cap && cap.type === 'p' && cap.color !== color) push(from, to, 'p', 'p', undefined, true);
          }
        }
        continue;
      }
      if (type === 'n' || type === 'k') {
        for (const [dr, dc] of type === 'n' ? KNIGHT_OFF : KING_OFF) {
          const rr = r + dr;
          const cc = c + dc;
          if (!inBoard(rr, cc)) continue;
          const t = grid[rr][cc];
          if (!t) push(from, rcToSq(rr, cc), type);
          else {
            const tc: Color = t === t.toUpperCase() ? 'w' : 'b';
            if (tc !== color) push(from, rcToSq(rr, cc), type, t.toLowerCase() as PT);
          }
        }
        continue;
      }
      const dirs = type === 'b' ? DIAG : type === 'r' ? ORTH : [...DIAG, ...ORTH];
      for (const [dr, dc] of dirs) {
        let rr = r + dr;
        let cc = c + dc;
        while (inBoard(rr, cc)) {
          const t = grid[rr][cc];
          const to = rcToSq(rr, cc);
          if (!t) {
            push(from, to, type);
          } else {
            const tc: Color = t === t.toUpperCase() ? 'w' : 'b';
            if (tc !== color) push(from, to, type, t.toLowerCase() as PT);
            break;
          }
          rr += dr;
          cc += dc;
        }
      }
    }
  }
  // Racing Kings filters: kings can never be captured, and a king may never
  // move adjacent to (or onto) the enemy king.
  const zone = enemyKingZone(state, turn);
  return moves.filter((m) => m.captured !== 'k' && !(m.piece === 'k' && zone.has(m.to)));
}

/** Is `move` a legal Racing Kings move in `state`? (Promotion defaults to queen.) */
export function isLegalMove(state: Pick<GameState, 'fen'>, move: MoveInput): boolean {
  const promo = move.promotion ?? 'q';
  return racingLegalMoves(state).some((m) => m.from === move.from && m.to === move.to && (!m.promotion || m.promotion === promo));
}

/** Position identity for threefold: board + side to move + en passant (no castling in Racing Kings). */
export function positionKey(state: Pick<GameState, 'fen'>): string {
  const p = state.fen.split(' ');
  return `${p[0]} ${p[1] ?? 'w'} ${p[3] ?? '-'}`;
}

export function createRacingState(fen: string): RacingState {
  return { positions: { [positionKey({ fen })]: 1 } };
}

export function noteRacingPosition(state: GameState): GameState {
  if (!state.racing || state.result) return state;
  const key = positionKey(state);
  const count = (state.racing.positions[key] ?? 0) + 1;
  const next: GameState = { ...state, racing: { positions: { ...state.racing.positions, [key]: count } } };
  if (count >= 3) {
    return { ...next, result: { type: 'draw', reason: 'Threefold repetition' }, mode: 'over' };
  }
  return next;
}

/** Resulting FEN after a legal Racing Kings move. Castling is always '-', en passant set only on a double-step. */
export function racingFenAfter(state: Pick<GameState, 'fen'>, move: RacingMove): { fen: string; capturedType?: PT } {
  const p = parseFen(state.fen);
  const [fr, fc] = sqToRC(move.from);
  const [tr, tc] = sqToRC(move.to);
  const pieceCh = p.grid[fr][fc]!;
  const mover: Color = pieceCh === pieceCh.toUpperCase() ? 'w' : 'b';
  let capturedType: PT | undefined;
  const targetCh = p.grid[tr][tc];
  if (targetCh) capturedType = targetCh.toLowerCase() as PT;
  p.grid[fr][fc] = null;
  if (move.enPassant) {
    p.grid[fr][tc] = null;
    capturedType = 'p';
  }
  const placedType = move.promotion ?? (pieceCh.toLowerCase() as PT);
  p.grid[tr][tc] = mover === 'w' ? placedType.toUpperCase() : placedType;
  const isDouble = move.piece === 'p' && Math.abs(tr - fr) === 2;
  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : '-';
  p.castling = '-';
  p.half = move.piece === 'p' || capturedType ? 0 : p.half + 1;
  if (mover === 'b') p.full += 1;
  p.turn = other(mover);
  return { fen: buildFen(p), capturedType };
}

/**
 * End-of-move Racing Kings bookkeeping: a king on its finish rank wins at
 * once (no reply); then stalemate (opponent has no legal moves), threefold,
 * and the fifty-move rule (100 single moves without pawn move/capture).
 * Bare kings can still race, so there is no insufficient-material draw.
 */
export function finishRacingEvent(state: GameState, mover: Color): GameState {
  if (state.result) return state;
  const winner = isWin(state);
  if (winner) {
    const rank = winner === 'w' ? 8 : 1;
    return {
      ...state,
      mode: 'over',
      result: {
        type: 'checkmate',
        winner,
        via: 'race-finish',
        reason: `${winner === 'w' ? 'White' : 'Black'} king reached rank ${rank}!`,
      },
    };
  }
  void mover;
  if (racingLegalMoves(state).length === 0) {
    return { ...state, mode: 'over', result: { type: 'stalemate', reason: 'Stalemate' } };
  }
  let s = noteRacingPosition(state);
  if (s.result) return s;
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Fifty-move rule' } };
  }
  return s;
}

export function isDraw(state: GameState): boolean {
  if (state.result?.winner) return false;
  if (state.result) return true;
  if (parseFen(state.fen).half >= 100) return true;
  if (state.racing && (state.racing.positions[positionKey(state)] ?? 0) >= 3) return true;
  return racingLegalMoves(state).length === 0;
}

/** Grid type re-export for the AI/UI helpers built on this module. */
export type { Grid };
