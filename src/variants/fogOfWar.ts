import type { Color, FogState, GameState, PT } from '../engine/types';
import { FILES, buildFen, kingSquare, other, parseFen, pieceAt, rcToSq, sqToRC, squareColor, turnOf } from '../engine/chess';
import type { Grid } from '../engine/chess';

/* ================================================================== */
/* Fog of War (Dark Chess) variant module — classic only, NO deck      */
/*                                                                     */
/* Standard start, pseudo-legal movement with NO check/checkmate and   */
/* NO castling: you may move into attacked squares; the game ends by   */
/* capturing the enemy king. Each side sees only the union of its      */
/* pieces' movement ranges (sliders stop at — and include — the first  */
/* piece of either colour). En passant and promotion are standard.     */
/* ================================================================== */

export const isFog = (s: Pick<GameState, 'variant'> | FogState | null | undefined): boolean => {
  if (!s) return false;
  if ('variant' in s) return s.variant === 'fog';
  return 'positions' in s && !('checkCount' in s); // bare FogState (RushState also has positions, but carries checkCount)
};

export interface FogMove {
  from: string;
  to: string;
  promotion?: PT;
  captured?: PT;
  piece: PT;
  enPassant?: boolean;
}

const inBoard = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const KNIGHT_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KING_OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Movement range of the piece on `square`: squares it could move to or attack (incl. the first blocker square). */
export function getPieceRange(state: Pick<GameState, 'fen'>, square: string): Set<string> {
  const { grid } = parseFen(state.fen);
  return pieceRangeOnGrid(grid, square);
}

export function pieceRangeOnGrid(grid: Grid, square: string): Set<string> {
  const out = new Set<string>();
  const pc = pieceAt(grid, square);
  if (!pc) return out;
  const [r, c] = sqToRC(square);
  const add = (rr: number, cc: number) => {
    if (inBoard(rr, cc)) out.add(rcToSq(rr, cc));
  };
  if (pc.type === 'p') {
    const dir = pc.color === 'w' ? -1 : 1;
    const startRow = pc.color === 'w' ? 6 : 1;
    add(r + dir, c);
    if (r === startRow && inBoard(r + dir, c) && !grid[r + dir][c] && inBoard(r + 2 * dir, c) && !grid[r + 2 * dir][c]) {
      add(r + 2 * dir, c);
    }
    add(r + dir, c - 1);
    add(r + dir, c + 1);
    return out;
  }
  if (pc.type === 'n' || pc.type === 'k') {
    for (const [dr, dc] of pc.type === 'n' ? KNIGHT_OFF : KING_OFF) add(r + dr, c + dc);
    return out;
  }
  const dirs = pc.type === 'b' ? DIAG : pc.type === 'r' ? ORTH : [...DIAG, ...ORTH];
  for (const [dr, dc] of dirs) {
    let rr = r + dr;
    let cc = c + dc;
    while (inBoard(rr, cc)) {
      out.add(rcToSq(rr, cc));
      if (grid[rr][cc]) break; // first piece seen (either colour); nothing beyond it
      rr += dr;
      cc += dc;
    }
  }
  return out;
}

/** Total visibility for `color`: union of all its pieces' ranges, plus its own piece squares (always known). */
export function computeVisibility(state: Pick<GameState, 'fen'>, color: Color): Set<string> {
  const { grid } = parseFen(state.fen);
  const out = new Set<string>();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pcColor: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      if (pcColor !== color) continue;
      const sq = rcToSq(r, c);
      out.add(sq);
      for (const s of pieceRangeOnGrid(grid, sq)) out.add(s);
    }
  }
  return out;
}

/** Enemy pieces standing on squares visible to `color`. */
export function visibleEnemyPieces(state: Pick<GameState, 'fen'>, color: Color): { square: string; piece: PT }[] {
  const vis = computeVisibility(state, color);
  const { grid } = parseFen(state.fen);
  const out: { square: string; piece: PT }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pcColor: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      if (pcColor === color) continue;
      const sq = rcToSq(r, c);
      if (vis.has(sq)) out.push({ square: sq, piece: ch.toLowerCase() as PT });
    }
  }
  return out;
}

/** All pseudo-legal Fog moves for the side to move (no castling, no self-check restriction — kings are capturable). */
export function fogLegalMoves(state: Pick<GameState, 'fen'>): FogMove[] {
  const fen = state.fen;
  const parts = fen.split(' ');
  const ep = parts[3] ?? '-';
  const turn = turnOf(fen);
  const { grid } = parseFen(fen);
  const moves: FogMove[] = [];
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
            // en passant: the captured pawn sits beside the mover, on the destination file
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
  return moves;
}

/** Standard legality minus self-check, plus no castling (castle-shaped king moves are simply never generated). */
export function isMoveLegal(state: Pick<GameState, 'fen'>, move: { from: string; to: string; promotion?: PT }): boolean {
  const promo = move.promotion ?? 'q';
  return fogLegalMoves(state).some((m) => m.from === move.from && m.to === move.to && (!m.promotion || m.promotion === promo));
}

/** Position identity for threefold: true board, side to move, en passant (castling does not exist in Fog). */
export function positionKey(state: Pick<GameState, 'fen'>): string {
  const p = state.fen.split(' ');
  return `${p[0]} ${p[1] ?? 'w'} ${p[3] ?? '-'}`;
}

export function createFogState(fen: string): FogState {
  return { positions: { [positionKey({ fen })]: 1 } };
}

export function noteFogPosition(state: GameState): GameState {
  if (!state.fog || state.result) return state;
  const key = positionKey(state);
  const count = (state.fog.positions[key] ?? 0) + 1;
  const next: GameState = { ...state, fog: { positions: { ...state.fog.positions, [key]: count } } };
  if (count >= 3) {
    return { ...next, result: { type: 'draw', reason: 'Threefold repetition' }, mode: 'over' };
  }
  return next;
}

/** Standard insufficient-material test on the true board (chess.js needs kings present, so this is grid-based). */
export function insuffMaterialFen(fen: string): boolean {
  const { grid } = parseFen(fen);
  const minors: { type: PT; sq: string }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const t = ch.toLowerCase() as PT;
      if (t === 'p' || t === 'r' || t === 'q') return false;
      if (t === 'b' || t === 'n') minors.push({ type: t, sq: rcToSq(r, c) });
    }
  }
  if (minors.length <= 1) return true;
  return minors.length === 2 && minors.every((m) => m.type === 'b') && squareColor(minors[0].sq) === squareColor(minors[1].sq);
}

/** Resulting FEN after a legal Fog move. Castling is always '-', en passant set only on a double-step. */
export function fogFenAfter(state: Pick<GameState, 'fen'>, move: FogMove): { fen: string; capturedType?: PT } {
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
 * End-of-move Fog bookkeeping: king capture wins at once; then stalemate
 * (opponent has no legal moves), threefold, fifty-move, insufficient material.
 */
export function finishFogEvent(state: GameState, mover: Color, capturedType?: PT): GameState {
  if (state.result) return state;
  if (capturedType === 'k') {
    return {
      ...state,
      mode: 'over',
      result: { type: 'checkmate', winner: mover, via: 'king-capture', reason: `King captured — ${mover === 'w' ? 'White' : 'Black'} wins!` },
    };
  }
  if (fogLegalMoves(state).length === 0) {
    return { ...state, mode: 'over', result: { type: 'stalemate', reason: 'Stalemate' } };
  }
  let s = noteFogPosition(state);
  if (s.result) return s;
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Fifty-move rule' } };
  }
  if (insuffMaterialFen(s.fen)) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Insufficient material' } };
  }
  return s;
}

/** True if either king is off the board (captured). */
export function isWin(state: Pick<GameState, 'fen'>): boolean {
  return !kingSquare(state.fen, 'w') || !kingSquare(state.fen, 'b');
}

export function isDraw(state: GameState): boolean {
  if (state.result?.winner) return false;
  if (state.result) return true;
  if (fogLegalMoves(state).length === 0) return true;
  if ((state.fog?.positions[positionKey(state)] ?? 0) >= 3) return true;
  const p = parseFen(state.fen);
  if (p.half >= 100) return true;
  return insuffMaterialFen(state.fen);
}

export { FILES };
