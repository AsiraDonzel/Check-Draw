import type { Move } from 'chess.js';
import type {
  Card,
  CardChoice,
  Color,
  Constraint,
  GameState,
  LogEntry,
  PendingKind,
  PT,
  ResolveResult,
} from './types';
import { CARD_SPECS, cardName } from './deck';
import {
  afterSwap,
  isRoyal,
  legalMovesFiltered,
  placementResultRoyal,
  queenInCheck,
  queenSquare,
  swapResultRoyal,
} from '../variants/royalQueen';
import type { RoyalSwapResult } from '../variants/royalQueen';
import { allowedPromotions, isMono } from '../variants/monoArmy';
import { finishRushEvent, isRush } from '../variants/threeCheck';
import {
  PIECE_NAMES,
  buildFen,
  flipTurn,
  inCheck,
  legalMoves,
  other,
  parseFen,
  pieceAt,
  positionAfterEdit,
  rcToSq,
  sqToRC,
  squareColor,
  turnOf,
} from './chess';

/* ------------------------------------------------------------------ */
/* Piece swap                                                          */
/* ------------------------------------------------------------------ */

/**
 * Result of swapping squares a and b, made by `drawer`. Null when illegal:
 * - drawer's king would be in check
 * - the swap would checkmate (or stalemate) the opponent — cards can never end the game
 * - pawn lands on a back rank, or the swap is a no-op
 */
export function swapResult(fen: string, a: string, b: string, drawer: Color, state?: GameState) {
  if (state && isRoyal(state)) {
    const r = swapResultRoyal(state, a, b, drawer);
    return r ? ({ fen: r.fen, changedQueens: r.changedQueens } as unknown as ReturnType<typeof positionAfterEdit>) : null;
  }
  const { grid } = parseFen(fen);
  const pa = pieceAt(grid, a);
  const pb = pieceAt(grid, b);
  if (!pa || !pb || a === b) return null;
  if (pa.type === pb.type && pa.color === pb.color) return null;
  const res = positionAfterEdit(
    fen,
    (g) => {
      const [r1, c1] = sqToRC(a);
      const [r2, c2] = sqToRC(b);
      const t = g[r1][c1];
      g[r1][c1] = g[r2][c2];
      g[r2][c2] = t;
    },
    other(drawer),
  );
  if (!res) return null;
  if (res.chess.isCheckmate() || res.chess.isStalemate()) return null;
  return res;
}

export function occupiedSquares(fen: string): string[] {
  const { grid } = parseFen(fen);
  const out: string[] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c]) out.push(rcToSq(r, c));
  return out;
}

export function legalSwaps(fen: string, drawer: Color, state?: GameState): [string, string][] {
  const sqs = occupiedSquares(fen);
  const out: [string, string][] = [];
  for (let i = 0; i < sqs.length; i++) {
    for (let j = i + 1; j < sqs.length; j++) {
      if (swapResult(fen, sqs[i], sqs[j], drawer, state)) out.push([sqs[i], sqs[j]]);
    }
  }
  return out;
}

export function swapPartners(fen: string, a: string, drawer: Color, state?: GameState): string[] {
  return occupiedSquares(fen).filter((s) => s !== a && swapResult(fen, a, s, drawer, state));
}

/* ------------------------------------------------------------------ */
/* Placement (Add Supports / Add Minor Piece)                          */
/* ------------------------------------------------------------------ */

export const PLACEABLE: Record<PendingKind, PT[]> = {
  supports: ['r', 'b', 'n'],
  minor: ['n', 'b'],
};

export function backRankSquares(player: Color): string[] {
  const ranks = player === 'w' ? [1, 2] : [8, 7];
  const out: string[] = [];
  for (const r of ranks) for (const f of 'abcdefgh') out.push(`${f}${r}`);
  return out;
}

/** Legal outcome of placing `type` on `sq`, or null. Cannot check, mate, stalemate or expose own king. */
export function placementResult(fen: string, player: Color, type: PT, sq: string, state?: GameState) {
  if (state && isRoyal(state)) {
    const r = placementResultRoyal(state, player, type, sq);
    return r ? ({ fen: r.fen, chess: undefined } as unknown as ReturnType<typeof positionAfterEdit>) : null;
  }
  const { grid } = parseFen(fen);
  if (pieceAt(grid, sq)) return null;
  if (!backRankSquares(player).includes(sq)) return null;
  const res = positionAfterEdit(
    fen,
    (g) => {
      const [r, c] = sqToRC(sq);
      g[r][c] = player === 'w' ? type.toUpperCase() : type;
    },
    other(player),
  );
  if (!res) return null;
  if (res.chess.isCheckmate()) return null; // placements may never mate
  if (!isRush(state) && res.chess.isCheck()) return null; // no check (and therefore no checkmate) — except Three-Check, where a checking placement counts
  if (res.chess.isStalemate()) return null;
  return res;
}

export function placementOptions(fen: string, player: Color, kind: PendingKind, state?: GameState): { type: PT; squares: string[] }[] {
  const out: { type: PT; squares: string[] }[] = [];
  for (const type of PLACEABLE[kind]) {
    const squares = backRankSquares(player).filter((sq) => placementResult(fen, player, type, sq, state));
    if (squares.length) out.push({ type, squares });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Constraints                                                         */
/* ------------------------------------------------------------------ */

export function constraintMatches(c: Constraint, m: Move): boolean {
  switch (c.kind) {
    case 'capture':
      return m.isCapture();
    case 'pawn':
      return m.piece === 'p';
    case 'copycat':
    case 'wild':
      return m.piece === c.pieceType;
    case 'quiet':
      return !m.isCapture();
    case 'color':
      return squareColor(m.from) === c.squareColor;
    case 'check':
      return m.san.includes('+') || m.san.includes('#');
  }
}

export function constraintText(c: Constraint): string {
  const who = c.target === 'w' ? 'White' : 'Black';
  switch (c.kind) {
    case 'capture':
      return `${who} must capture`;
    case 'pawn':
      return `${who} must move a pawn`;
    case 'copycat':
      return `${who} must move a ${PIECE_NAMES[c.pieceType!]}`;
    case 'wild':
      return `${who} must move a ${PIECE_NAMES[c.pieceType!]}`;
    case 'quiet':
      return `${who} must make a non-capturing move`;
    case 'color':
      return `${who} must move a piece standing on a ${c.squareColor} square`;
    case 'check':
      return `${who} must give check`;
  }
}

/** Is the side to move in check (king in classic, royal queen in Royal Queen)? */
export function sideInCheck(state: GameState): boolean {
  return isRoyal(state) ? queenInCheck(state.fen, turnOf(state.fen)) : inCheck(state.fen);
}

/** All legal moves for the side to move, with any active card constraint applied (falls back to all if none satisfy it). */
export function getLegalMoves(state: GameState): Move[] {
  let all = isRoyal(state) ? legalMovesFiltered(state) : legalMoves(state.fen);
  // Mono-Army: promotion limited to the queen + drafted-army piece types.
  if (isMono(state)) {
    const allowed = allowedPromotions(state, turnOf(state.fen));
    all = all.filter((m) => !m.promotion || allowed.includes(m.promotion as PT));
  }
  const c = state.constraint;
  if (!c || c.target !== turnOf(state.fen)) return all;
  const filtered = all.filter((m) => constraintMatches(c, m));
  return filtered.length ? filtered : all;
}

/** True when `player` (the one on move) has a pending placement that will actually be carried out. */
export function pendingWillExecute(state: GameState, player: Color): boolean {
  const kind = state.pending[player];
  if (!kind) return false;
  if (isRoyal(state) ? queenInCheck(state.fen, player) : inCheck(state.fen)) return false;
  return placementOptions(state.fen, player, kind, state).length > 0;
}

/* ------------------------------------------------------------------ */
/* State helpers                                                       */
/* ------------------------------------------------------------------ */

export function addLog(state: GameState, entry: Omit<LogEntry, 'id'>): GameState {
  const id = (state.log[0]?.id ?? 0) + 1;
  return { ...state, log: [{ id, ...entry }, ...state.log].slice(0, 60) };
}

const colorName = (c: Color) => (c === 'w' ? 'White' : 'Black');
const pendingLabel = (k: PendingKind) => (k === 'supports' ? 'Add Supports' : 'Add Minor Piece');

/**
 * Called whenever a new turn begins. Resolves the "pending special" decision:
 * if the player is in check, or has no legal placement, the pending effect fizzles.
 */
export function startTurn(state: GameState): GameState {
  if (state.result) return { ...state, mode: 'over' };
  const turn = turnOf(state.fen);
  let s: GameState = { ...state, mode: 'move' };
  const kind = s.pending[turn];
  if (kind) {
    if (sideInCheck(s)) {
      s = { ...s, pending: { ...s.pending, [turn]: null } };
      s = addLog(s, { by: turn, text: `${pendingLabel(kind)} fizzled — ${colorName(turn)} is in check and must answer it.`, fizzled: true });
    } else if (placementOptions(s.fen, turn, kind, s).length === 0) {
      s = { ...s, pending: { ...s.pending, [turn]: null } };
      s = addLog(s, { by: turn, text: `${pendingLabel(kind)} fizzled — no legal square.`, fizzled: true });
    } else {
      s = { ...s, mode: 'placement' };
    }
  }
  return s;
}

function finish(
  state: GameState,
  card: Card,
  message: string,
  fizzled: boolean,
  patch: Partial<GameState> = {},
): GameState {
  const drawer = state.drawer;
  let s: GameState = {
    ...state,
    ...patch,
    discard: [...state.discard, card],
    drawn: null,
    drawnNullified: false,
    drawer: null,
    redrawChain: 0,
    mode: 'move',
  };
  s = addLog(s, { by: drawer, card, text: message, fizzled });
  return startTurn(s);
}

/** A Skip-nullified card: it is discarded with no effect. */
export function finishNullified(state: GameState): GameState {
  const card = state.drawn!;
  return finish(state, card, `${cardName(card)} nullified by Skip — no effect.`, true);
}

/* ------------------------------------------------------------------ */
/* resolveCard — the single, pure entry point for human AND AI         */
/* ------------------------------------------------------------------ */

const CONSTRAINT_KIND: Partial<Record<Card['kind'], Constraint['kind']>> = {
  capture: 'capture',
  pawn: 'pawn',
  copycat: 'copycat',
  quiet: 'quiet',
  color: 'color',
  checkOrder: 'check',
  wild: 'wild',
};

export function resolveCard(state: GameState, card: Card, choice?: CardChoice): ResolveResult {
  const drawer = state.drawer as Color;
  const opp = other(drawer);
  const who = colorName(drawer);
  const name = cardName(card);

  const fizzled = (why: string): ResolveResult => ({
    state: finish(state, card, `${name} fizzled — ${why}`, true),
    status: 'fizzled',
    message: why,
  });
  const resolved = (msg: string, patch: Partial<GameState> = {}, extra: Partial<ResolveResult> = {}): ResolveResult => ({
    state: finish(state, card, msg, false, patch),
    status: 'resolved',
    message: msg,
    ...extra,
  });

  switch (card.kind) {
    case 'number':
      return resolved(`${name}: no effect.`);

    case 'skip':
      return resolved(`Skip: ${colorName(opp)}'s next card will be nullified.`, { skipFor: opp });

    case 'reverse': {
      if (state.reverseMode === 'rotate') {
        return resolved('Reverse: swap sides — each player now controls the other colour.', { reverseCount: state.reverseCount + 1 });
      }
      if (isRoyal(state)) {
        if (queenInCheck(state.fen, opp)) return fizzled(`${colorName(opp)} is in check.`);
        const p = parseFen(state.fen);
        const fen = buildFen({ ...p, turn: drawer, castling: '-', ep: '-' });
        const extraMoves = legalMovesFiltered({ ...state, fen, mode: 'move', result: null });
        if (extraMoves.length === 0) return fizzled('no legal extra move.');
        return resolved(`Reverse: ${who} takes another turn!`, { fen });
      }
      if (inCheck(state.fen)) return fizzled(`${colorName(opp)} is in check.`);
      const flipped = flipTurn(state.fen);
      if (!flipped) return fizzled('an extra turn is not possible here.');
      if (flipped.chess.isCheckmate() || flipped.chess.isStalemate()) return fizzled('no legal extra move.');
      return resolved(`Reverse: ${who} takes another turn!`, { fen: flipped.fen });
    }

    case 'redraw': {
      if (state.redrawChain >= 10) return fizzled('too many redraws in a row.');
      const s = addLog(
        { ...state, discard: [...state.discard, card], drawn: null, drawnNullified: false, redrawChain: state.redrawChain + 1, mode: 'draw' },
        { by: drawer, card, text: 'Redraw: discard and draw again.' },
      );
      return { state: s, status: 'redraw', message: 'Redraw: drawing again…' };
    }

    case 'swap': {
      const swaps = legalSwaps(state.fen, drawer, state);
      if (swaps.length === 0) return fizzled('no legal swap exists.');
      if (!choice?.swap) return { state, status: 'needsChoice', choice: 'swap', message: 'Choose two pieces to swap.' };
      const [a, b] = choice.swap;
      const res = swapResult(state.fen, a, b, drawer, state);
      if (!res) return { state, status: 'invalid', message: 'That swap is illegal (check or checkmate).' };
      const { grid } = parseFen(state.fen);
      const pa = pieceAt(grid, a)!;
      const pb = pieceAt(grid, b)!;
      const givesRoyalCheck = isRoyal(state) && queenInCheck(res.fen, opp);
      const givesRushCheck = isRush(state) && !!(res as { chess?: { isCheck(): boolean } }).chess?.isCheck();
      const msg = `Piece Swap: ${PIECE_NAMES[pa.type]} (${a}) ⇄ ${PIECE_NAMES[pb.type]} (${b}).${givesRoyalCheck || givesRushCheck ? ' Check!' : ''}`;
      const out = resolved(msg, { fen: res.fen, lastMove: null }, { swap: { a, b } });
      if (isRoyal(state)) {
        // Swapping the queen is not a queen move: note her new square in the
        // history but never reset the exposure counter. A delivered check
        // counts toward the three-check win and can end the game now.
        const changed = (res as unknown as RoyalSwapResult).changedQueens ?? [];
        const qs: Partial<Record<Color, string>> = {};
        (['w', 'b'] as Color[]).forEach((col) => {
          const q = queenSquare(res.fen, col);
          if (q) qs[col] = q;
        });
        return { ...out, state: afterSwap(out.state, drawer, changed, qs) };
      }
      if (isRush(state)) {
        // Three-Check: a swap delivering check credits the drawer (+1, may win now).
        const rc = (res as { chess?: { isCheck(): boolean; isCheckmate(): boolean } }).chess;
        const gave = !!rc && rc.isCheck() && !rc.isCheckmate();
        return { ...out, state: finishRushEvent(out.state, drawer, gave) };
      }
      return out;
    }

    case 'supports':
    case 'minor': {
      const kind: PendingKind = card.kind;
      const msg = `${name}: ${who} will place a piece on their next turn instead of moving.`;
      return resolved(msg, { pending: { ...state.pending, [drawer]: kind } });
    }

    default: {
      const ckind = CONSTRAINT_KIND[card.kind];
      if (!ckind) return fizzled('unknown card.');
      const c: Constraint = { kind: ckind, target: opp, source: card.kind };

      if (card.kind === 'checkOrder' && (isRoyal(state) ? queenInCheck(state.fen, opp) : inCheck(state.fen))) {
        return fizzled(`${colorName(opp)} is in check and must answer it.`);
      }
      if (card.kind === 'wild') {
        if (!choice?.pieceType) return { state, status: 'needsChoice', choice: 'pieceType', message: 'Name a piece type.' };
        c.pieceType = choice.pieceType;
      }
      if (card.kind === 'color') {
        if (!choice?.squareColor) return { state, status: 'needsChoice', choice: 'squareColor', message: 'Name a square color.' };
        c.squareColor = choice.squareColor;
      }
      if (card.kind === 'copycat') {
        if (!state.lastMovedType) return fizzled('there is no moved piece to copy.');
        c.pieceType = state.lastMovedType;
      }
      if (pendingWillExecute(state, opp)) {
        return fizzled(`${colorName(opp)} will place a piece instead of moving.`);
      }
      const matching = (isRoyal(state) ? legalMovesFiltered(state) : legalMoves(state.fen)).filter((m) => constraintMatches(c, m));
      if (matching.length === 0) {
        return fizzled(`${colorName(opp)} has no legal move that satisfies it.`);
      }
      return resolved(`${name}${c.pieceType ? ` (${PIECE_NAMES[c.pieceType]})` : ''}${c.squareColor ? ` (${c.squareColor})` : ''}: ${constraintText(c)}.`, {
        constraint: c,
      });
    }
  }
}

export { CARD_SPECS };
