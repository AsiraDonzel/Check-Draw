import type { Chess } from 'chess.js';
import type { Color, CrazyState, GameState, PT } from '../engine/types';
import { FILES, buildFen, legalMoves, other, parseFen, pieceAt, rcToSq, sanitizeCastling, sqToRC, tryLoad, turnOf } from '../engine/chess';

/* ================================================================== */
/* Crazyhouse (Drop Chess) variant module — classic only, NO deck      */
/*                                                                     */
/* Standard chess, but captured pieces change colour and join the      */
/* capturer's reserve; instead of moving, a player may drop a reserve  */
/* piece on any empty square (pawns never on ranks 1/8). Drops never   */
/* create castling rights. Checkmate (with drops counted as replies)   */
/* is the only win. Threefold repetition is reserve-aware; the         */
/* fifty-move clock resets on captures, pawn moves and drops;          */
/* insufficient material draws only when both reserves are empty.      */
/* ================================================================== */

export const isCrazy = (s: Pick<GameState, 'variant'> | CrazyState | null | undefined): boolean => {
  if (!s) return false;
  if ('reserve' in s) return true;
  return s.variant === 'crazyhouse';
};

/** A drop move: place `piece` (from the mover's reserve) on `to`. */
export interface CrazyDrop {
  type: 'drop';
  piece: PT;
  to: string;
}

/** A normal chess move in Crazyhouse terms. */
export interface CrazyMoveObj {
  type: 'move';
  from: string;
  to: string;
  promotion?: PT;
  captured?: PT;
  piece: PT;
}

export type CrazyLegalMove = CrazyDrop | CrazyMoveObj;

/** Pawns may never be dropped on rank 1 or rank 8 (every other piece may). */
export const pawnDropAllowed = (square: string): boolean => square[1] !== '1' && square[1] !== '8';

export const emptySquares = (fen: string): string[] => {
  const { grid } = parseFen(fen);
  const out: string[] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!grid[r][c]) out.push(rcToSq(r, c));
  return out;
};

/** Position identity for threefold repetition: board, turn, castling, en passant AND both reserves (as sorted multisets). */
export function positionKey(state: Pick<GameState, 'fen' | 'crazy'>): string {
  const p = state.fen.split(' ');
  const res = state.crazy?.reserve ?? { w: [], b: [] };
  const pack = (a: PT[]) => [...a].sort().join('');
  return `${p[0]} ${p[1] ?? 'w'} ${p[2] ?? '-'} ${p[3] ?? '-'} |w:${pack(res.w)}|b:${pack(res.b)}`;
}

export function createCrazyState(fen: string): CrazyState {
  const st: CrazyState = { reserve: { w: [], b: [] }, positions: {} };
  st.positions[positionKey({ fen, crazy: st })] = 1;
  return st;
}

/** New CrazyState with `capturedPiece` (type at the moment of capture) added to `color`'s reserve. */
export function addToReserve(state: GameState, color: Color, capturedPiece: PT): CrazyState {
  const cur = state.crazy ?? createCrazyState(state.fen);
  return {
    ...cur,
    positions: cur.positions,
    reserve: { ...cur.reserve, [color]: [...cur.reserve[color], capturedPiece] },
  };
}

/** FEN after dropping `piece` of `color` on `to`, with the opponent to move. En passant cleared, halfmove reset, castling only ever filtered (drops never create rights). */
export function dropResultFen(fen: string, color: Color, piece: PT, to: string): { fen: string; chess: Chess } | null {
  const p = parseFen(fen);
  const [r, c] = sqToRC(to);
  if (p.grid[r][c]) return null;
  p.grid[r][c] = color === 'w' ? piece.toUpperCase() : piece;
  p.castling = sanitizeCastling(p.grid, p.castling);
  p.ep = '-';
  p.half = 0;
  if (color === 'b') p.full += 1;
  p.turn = other(color);
  const out = buildFen(p);
  const chess = tryLoad(out);
  return chess ? { fen: out, chess } : null;
}

/** True when the drop is legal for `color`: piece held in reserve, target empty, pawn-rank rule respected, own king not left in check. */
export function isLegalDrop(state: GameState, drop: { piece: PT; to: string }, color: Color): boolean {
  const reserve = state.crazy?.reserve[color] ?? [];
  if (!reserve.includes(drop.piece)) return false;
  if (drop.piece === 'k') return false;
  const { grid } = parseFen(state.fen);
  if (pieceAt(grid, drop.to)) return false;
  if (drop.piece === 'p' && !pawnDropAllowed(drop.to)) return false;
  const res = dropResultFen(state.fen, color, drop.piece, drop.to);
  if (!res) return false;
  // Probe with `color` to move: isCheck() then answers for the mover's king.
  const parts = res.fen.split(' ');
  parts[1] = color;
  const probe = tryLoad(parts.join(' '));
  return !!probe && !probe.isCheck();
}

/** All legal drops for `color` (empty when the reserve is empty). */
export function generateDropMoves(state: GameState, color: Color): CrazyDrop[] {
  const reserve = state.crazy?.reserve[color] ?? [];
  if (!reserve.length) return [];
  const types = [...new Set(reserve)];
  const out: CrazyDrop[] = [];
  for (const piece of types) {
    for (const to of emptySquares(state.fen)) {
      if (piece === 'p' && !pawnDropAllowed(to)) continue;
      if (isLegalDrop(state, { piece, to }, color)) out.push({ type: 'drop', piece, to });
    }
  }
  return out;
}

/** Every legal Crazyhouse action for the side to move: normal chess moves plus drops. */
export function crazyLegalMoves(state: GameState): CrazyLegalMove[] {
  const normals: CrazyLegalMove[] = legalMoves(state.fen).map((m) => ({
    type: 'move' as const,
    from: m.from,
    to: m.to,
    promotion: m.promotion as PT | undefined,
    captured: m.captured as PT | undefined,
    piece: m.piece as PT,
  }));
  return [...normals, ...generateDropMoves(state, turnOf(state.fen))];
}

/** Record the current position (reserve-aware); a third occurrence is a draw. */
export function noteCrazyPosition(state: GameState): GameState {
  if (!state.crazy || state.result) return state;
  const key = positionKey(state);
  const count = (state.crazy.positions[key] ?? 0) + 1;
  const next: GameState = { ...state, crazy: { ...state.crazy, positions: { ...state.crazy.positions, [key]: count } } };
  if (count >= 3) {
    return { ...next, result: { type: 'draw', reason: 'Threefold repetition' }, mode: 'over' };
  }
  return next;
}

/**
 * End-of-action Crazyhouse bookkeeping (normal move or drop by `mover`):
 * terminal state first — mate/stalemate judged against ALL of the
 * opponent's replies including drops — then threefold, the fifty-move
 * rule (halfmove >= 100; drops and pawn moves/captures reset the clock),
 * and insufficient material (only when both reserves are empty).
 */
export function finishCrazyEvent(state: GameState, mover: Color, chessAfter: Chess, opts: { drop: boolean }): GameState {
  if (state.result) return state;
  const oppReplies = crazyLegalMoves(state);
  if (oppReplies.length === 0) {
    if (chessAfter.isCheck()) {
      return {
        ...state,
        mode: 'over',
        result: {
          type: 'checkmate',
          winner: mover,
          ...(opts.drop ? { via: 'drop' as const } : {}),
          reason: opts.drop ? `Drop mate! ${mover === 'w' ? 'White' : 'Black'} wins.` : 'Checkmate',
        },
      };
    }
    return { ...state, mode: 'over', result: { type: 'stalemate', reason: 'Stalemate' } };
  }
  let s = noteCrazyPosition(state);
  if (s.result) return s;
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Fifty-move rule' } };
  }
  const reservesEmpty = (s.crazy?.reserve.w.length ?? 0) === 0 && (s.crazy?.reserve.b.length ?? 0) === 0;
  if (reservesEmpty && chessAfter.isInsufficientMaterial()) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Insufficient material' } };
  }
  return s;
}

/** Winning result of a finished crazyhouse state, or null. */
export function isWin(state: GameState): { winner: Color; kind: NonNullable<GameState['result']>['type'] } | null {
  const r = state.result;
  if (r?.winner) return { winner: r.winner, kind: r.type };
  return null;
}

export function isDraw(state: GameState): boolean {
  return !!state.result && !state.result.winner;
}

/** SAN-style drop notation for the history panel, e.g. `Q@d5`, `P@e4`. */
export const dropNotation = (piece: PT, to: string): string => `${piece.toUpperCase()}@${to}`;

const RESERVE_ORDER: PT[] = ['q', 'r', 'b', 'n', 'p'];

/** Compact reserve summary like `Q N P P` (most valuable first, one letter per piece). */
export function reserveSummary(reserve: PT[]): string {
  return [...reserve]
    .sort((a, b) => RESERVE_ORDER.indexOf(a) - RESERVE_ORDER.indexOf(b))
    .map((t) => t.toUpperCase())
    .join(' ');
}

export { FILES };
