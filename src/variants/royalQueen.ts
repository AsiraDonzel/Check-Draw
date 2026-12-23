import type { Move } from 'chess.js';
import { other, parseFen, sqToRC, rcToSq, buildFen, squareColor } from '../engine/chess';
import type { FenParts, Grid } from '../engine/chess';
import type { Color, GameState, MoveInput, PT, RoyalState, Variant } from '../engine/types';

/* ================================================================== */
/* Royal Queen variant module                                          */
/*                                                                     */
/* The queen is the royal piece: lose her (captured, mated with no     */
/* legal response, or checked three times) and you lose. The king is   */
/* a normal 1-square piece that can be captured. No castling, and     */
/* pawns promote only to rook/bishop/knight.                           */
/*                                                                     */
/* chess.js hard-wires king-royalty, so Royal Queen move generation    */
/* lives here: pseudo-legal generation for every piece, filtered by   */
/* "your queen must not be left under attack". The classic variant     */
/* never touches this module.                                          */
/* ================================================================== */

export const isRoyal = (s: Pick<GameState, 'variant'> | Variant | null | undefined): boolean => {
  const v = typeof s === 'string' || s == null ? s : s.variant;
  return v === 'royal' || v === 'royalDeck';
};

export const hasDeck = (s: Pick<GameState, 'variant'> | Variant | null | undefined): boolean => !isRoyal(s) || (typeof s === 'string' ? s === 'royalDeck' : s?.variant === 'royalDeck');

/** Three-check win on/off (undefined = on, for pre-option saves). */
export const threeCheckOn = (s: Pick<GameState, 'threeCheckEnabled'> | null | undefined): boolean => s?.threeCheckEnabled !== false;

/** FEN with castling stripped (castling does not exist in Royal Queen). */
export function stripCastling(fen: string): string {
  const p = fen.split(' ');
  p[2] = '-';
  return p.join(' ');
}

export function startingFenForVariant(fen: string, variant: Variant): string {
  // Only Royal Queen strips castling; classic-core variants (mono via setupBoard, rush) keep theirs.
  return variant === 'royal' || variant === 'royalDeck' ? stripCastling(fen) : fen;
}

/* ------------------------------ pieces on a grid ------------------------------ */

type Piece = { type: PT; color: Color };

function queenSquareInGrid(grid: Grid, color: Color): string | null {
  const ch = color === 'w' ? 'Q' : 'q';
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c] === ch) return rcToSq(r, c);
  return null;
}

export function queenSquare(fen: string, color: Color): string | null {
  return queenSquareInGrid(parseFen(fen).grid, color);
}
export const royalQueenSquare = queenSquare;

export function squareAttacked(grid: Grid, sq: string, by: Color): boolean {
  const [tr, tc] = sqToRC(sq);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (!cell) continue;
      const pColor: Color = cell === cell.toUpperCase() ? 'w' : 'b';
      if (pColor !== by) continue;
      const type = cell.toLowerCase() as PT;
      const dr = tr - r;
      const dc = tc - c;
      if (dr === 0 && dc === 0) continue;
      const adr = Math.abs(dr);
      const adc = Math.abs(dc);
      if (type === 'p') {
        const dir = by === 'w' ? -1 : 1;
        if (dr === dir && adc === 1) return true;
      } else if (type === 'n') {
        if ((adr === 1 && adc === 2) || (adr === 2 && adc === 1)) return true;
      } else if (type === 'k') {
        if (Math.max(adr, adc) === 1) return true;
      } else {
        const diag = adr === adc;
        const straight = dr === 0 || dc === 0;
        if (type === 'b' && !diag) continue;
        if (type === 'r' && !straight) continue;
        if (type === 'q' && !diag && !straight) continue;
        const sr = Math.sign(dr);
        const sc = Math.sign(dc);
        let clear = true;
        let rr = r + sr;
        let cc = c + sc;
        while (rr !== tr || cc !== tc) {
          if (grid[rr][cc]) {
            clear = false;
            break;
          }
          rr += sr;
          cc += sc;
        }
        if (clear) return true;
      }
    }
  }
  return false;
}

export function queenInCheck(fen: string, color: Color): boolean {
  const { grid } = parseFen(fen);
  const sq = queenSquareInGrid(grid, color);
  return !!sq && squareAttacked(grid, sq, other(color));
}

/** Is the side to move's royal queen currently in check? */
export function sideQueenInCheck(state: GameState): boolean {
  return queenInCheck(state.fen, parseFen(state.fen).turn);
}

export const isExposed = (royal: RoyalState | null | undefined, color: Color): boolean =>
  !!royal && royal.exposureCounter[color] >= 4;

export function createRoyalState(fen: string): RoyalState {
  const { grid } = parseFen(fen);
  const wq = queenSquareInGrid(grid, 'w');
  const bq = queenSquareInGrid(grid, 'b');
  return {
    queenHistory: { w: wq ? [wq] : ['d1'], b: bq ? [bq] : ['d8'] },
    exposureCounter: { w: 0, b: 0 },
    checkCount: 0,
    lastCheckBy: null,
  };
}

/* ------------------------------ exposure & checks ------------------------------ */

/**
 * Exposure counter after `color` moves a piece of type `pieceType` to `to`.
 * A queen move is "fresh" when it lands outside her last-4 history and is not
 * a response to check; only a fresh move resets the counter to 0. Every other
 * turn by the owner (any other move, a stale queen move, or a check-response
 * queen move) increments it, clamped at 4 (= Exposed).
 */
export function updateExposure(
  royal: RoyalState,
  color: Color,
  pieceType: PT,
  to: string,
  wasInCheck: boolean,
): RoyalState {
  const hist = royal.queenHistory[color];
  let counter = royal.exposureCounter[color];
  let newHist = hist;
  if (pieceType === 'q') {
    const fresh = !hist.includes(to);
    newHist = [to, ...hist.filter((s) => s !== to)].slice(0, 4);
    counter = fresh && !wasInCheck ? 0 : Math.min(4, counter + 1);
  } else {
    counter = Math.min(4, counter + 1);
  }
  return {
    ...royal,
    queenHistory: { ...royal.queenHistory, [color]: newHist },
    exposureCounter: { ...royal.exposureCounter, [color]: counter },
  };
}

/** Record that `sq` is now occupied by `color`'s queen (e.g. after a swap) without touching the counter. */
export function noteQueenOccupied(royal: RoyalState, color: Color, sq: string): RoyalState {
  const hist = royal.queenHistory[color];
  if (hist[0] === sq) return royal;
  return {
    ...royal,
    queenHistory: { ...royal.queenHistory, [color]: [sq, ...hist.filter((s) => s !== sq)].slice(0, 4) },
  };
}

/**
 * If `mover`'s move left the enemy royal queen in check in `fenAfter`,
 * increment the (global) check count. Three total checks wins for the
 * player who delivered the third.
 */
export function updateCheckCount(royal: RoyalState, fenAfter: string, mover: Color, enabled = true): RoyalState {
  if (!enabled || !queenInCheck(fenAfter, other(mover))) return royal;
  return { ...royal, checkCount: Math.min(3, royal.checkCount + 1), lastCheckBy: mover };
}

/* ------------------------------ move generation ------------------------------ */

interface Pseudo {
  from: string;
  to: string;
  piece: PT;
  captured?: PT;
  promotion?: PT;
  epCapture?: boolean;
  doublePush?: boolean;
}

const KNIGHT_DELTAS: [number, number][] = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
const KING_DELTAS: [number, number][] = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const DIAG_DIRS: [number, number][] = [[-1,-1],[-1,1],[1,-1],[1,1]];
const ORTH_DIRS: [number, number][] = [[-1,0],[1,0],[0,-1],[0,1]];
const PROMOTIONS: PT[] = ['r', 'b', 'n'];

function pieceOf(grid: Grid, r: number, c: number): Piece | null {
  const cell = grid[r][c];
  if (!cell) return null;
  return { type: cell.toLowerCase() as PT, color: cell === cell.toUpperCase() ? 'w' : 'b' };
}

function genPseudo(state: GameState, color: Color): Pseudo[] {
  const parts = parseFen(state.fen);
  const { grid } = parts;
  const royal = state.royal ?? createRoyalState(state.fen);
  const enemy = other(color);
  const ownQueenInCheck = queenInCheck(state.fen, color);
  const enemyExposed = isExposed(royal, enemy);
  const out: Pseudo[] = [];

  const canCaptureEnemyQueen = enemyExposed || ownQueenInCheck;

  const tryAdd = (from: string, r: number, c: number, piece: PT, extra: Partial<Pseudo> = {}) => {
    if (r < 0 || r > 7 || c < 0 || c > 7) return;
    const target = pieceOf(grid, r, c);
    if (target && target.color === color) return;
    if (target && target.type === 'q' && target.color === enemy && !canCaptureEnemyQueen) return;
    out.push({ from, to: rcToSq(r, c), piece, captured: target?.type, ...extra });
  };

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = pieceOf(grid, r, c);
      if (!p || p.color !== color) continue;
      const from = rcToSq(r, c);
      if (p.type === 'n') {
        for (const [dr, dc] of KNIGHT_DELTAS) tryAdd(from, r + dr, c + dc, 'n');
      } else if (p.type === 'k') {
        for (const [dr, dc] of KING_DELTAS) tryAdd(from, r + dr, c + dc, 'k');
      } else if (p.type === 'b' || p.type === 'r' || p.type === 'q') {
        const dirs = p.type === 'b' ? DIAG_DIRS : p.type === 'r' ? ORTH_DIRS : [...DIAG_DIRS, ...ORTH_DIRS];
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
            tryAdd(from, nr, nc, p.type);
            if (pieceOf(grid, nr, nc)) break; // any occupant blocks the slide (even a queen we may not capture)
            nr += dr;
            nc += dc;
          }
        }
      } else if (p.type === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;
        const addPawn = (tr: number, tc: number, extra: Partial<Pseudo>) => {
          if (tr === promoRow) {
            for (const pr of PROMOTIONS) out.push({ from, to: rcToSq(tr, tc), piece: 'p', promotion: pr, ...extra });
          } else {
            out.push({ from, to: rcToSq(tr, tc), piece: 'p', ...extra });
          }
        };
        const oneR = r + dir;
        if (oneR >= 0 && oneR <= 7 && !pieceOf(grid, oneR, c)) {
          addPawn(oneR, c, {});
          const twoR = r + 2 * dir;
          if (r === startRow && !pieceOf(grid, twoR, c)) addPawn(twoR, c, { doublePush: true });
        }
        for (const dc of [-1, 1]) {
          const tr = r + dir;
          const tc = c + dc;
          if (tr < 0 || tr > 7 || tc < 0 || tc > 7) continue;
          const target = pieceOf(grid, tr, tc);
          const to = rcToSq(tr, tc);
          if (target && target.color === enemy) {
            if (target.type === 'q' && !canCaptureEnemyQueen) continue;
            addPawn(tr, tc, { captured: target.type });
          } else if (!target && parts.ep === to) {
            addPawn(tr, tc, { captured: 'p', epCapture: true });
          }
        }
      }
    }
  }
  return out;
}

function applyPseudo(grid: Grid, mv: Pseudo): Grid {
  const g = grid.map((row) => [...row]);
  const [r1, c1] = sqToRC(mv.from);
  const [r2, c2] = sqToRC(mv.to);
  const cell = g[r1][c1]!;
  g[r1][c1] = null;
  if (mv.epCapture) g[r1][c2] = null;
  let placed = cell;
  if (mv.promotion) placed = cell === cell.toUpperCase() ? mv.promotion.toUpperCase() : mv.promotion;
  g[r2][c2] = placed;
  return g;
}

function fenAfterMove(parts: FenParts, mover: Color, mv: Pseudo, gridAfter: Grid): string {
  const [r1] = sqToRC(mv.from);
  const [r2, c2] = sqToRC(mv.to);
  const ep = mv.doublePush ? rcToSq((r1 + r2) / 2, c2) : '-';
  const half = mv.piece === 'p' || mv.captured ? 0 : parts.half + 1;
  const full = parts.full + (mover === 'b' ? 1 : 0);
  return buildFen({ grid: gridAfter, turn: other(mover), castling: '-', ep, half, full });
}

const PIECE_LETTER: Record<PT, string> = { p: '', n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };

function sanBase(mv: Pseudo): string {
  let s = PIECE_LETTER[mv.piece];
  if (mv.captured) {
    if (mv.piece === 'p') s += mv.from[0];
    s += 'x';
  }
  s += mv.to;
  if (mv.promotion) s += `=${PIECE_LETTER[mv.promotion]}`;
  return s;
}

/** chess.js-Move-shaped object so existing UI/AI/card code can consume royal moves unchanged. */
export function toMoveObject(mv: Pseudo, fenBefore: string, fenAfter: string, givesCheck: boolean): Move {
  const captured = mv.captured;
  const m = {
    color: parseFen(fenBefore).turn,
    piece: mv.piece,
    from: mv.from,
    to: mv.to,
    san: sanBase(mv) + (givesCheck ? '+' : ''),
    flags: mv.epCapture ? 'e' : captured ? 'c' : mv.promotion ? 'p' : mv.doublePush ? 'b' : 'n',
    before: fenBefore,
    after: fenAfter,
    captured,
    promotion: mv.promotion,
    isCapture: () => !!captured,
    isPromotion: () => !!mv.promotion,
    isEnPassant: () => !!mv.epCapture,
    isKingsideCastling: () => false,
    isQueensideCastling: () => false,
  };
  return m as unknown as Move;
}

/** All fully legal Royal Queen moves for the side to move (queen-safety filtered, no castling). */
export function legalMovesFiltered(state: GameState): Move[] {
  if (state.result) return [];
  const parts = parseFen(state.fen);
  const turn = parts.turn;
  const enemy = other(turn);
  const out: Move[] = [];
  for (const mv of genPseudo(state, turn)) {
    const g2 = applyPseudo(parts.grid, mv);
    const qsq = queenSquareInGrid(g2, turn);
    if (qsq && squareAttacked(g2, qsq, enemy)) continue;
    const fenAfter = fenAfterMove(parts, turn, mv, g2);
    const givesCheck = queenInCheck(fenAfter, enemy);
    out.push(toMoveObject(mv, state.fen, fenAfter, givesCheck));
  }
  return out;
}

/** Squares `color`'s queen could move to (pseudo-legal queen destinations), regardless of turn. */
export function queenDestinations(fen: string, color: Color): string[] {
  const parts = parseFen(fen);
  const { grid } = parts;
  const qsq = queenSquareInGrid(grid, color);
  if (!qsq) return [];
  const [r, c] = sqToRC(qsq);
  const out: string[] = [];
  for (const [dr, dc] of [...DIAG_DIRS, ...ORTH_DIRS]) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
      const t = pieceOf(grid, nr, nc);
      if (t && t.color === color) break;
      out.push(rcToSq(nr, nc));
      if (t) break;
      nr += dr;
      nc += dc;
    }
  }
  return out;
}

export function freshQueenSquares(state: GameState, color: Color): string[] {
  const hist = state.royal?.queenHistory[color] ?? [];
  return queenDestinations(state.fen, color).filter((s) => !hist.includes(s));
}

/* ------------------------------ move & placement resolution ------------------------------ */

function matchesConstraint(m: Move, c: NonNullable<GameState['constraint']>): boolean {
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

/** Resolve a chess move under Royal Queen rules. Returns null if illegal. */
export function applyRoyalMove(state: GameState, input: MoveInput): GameState | null {
  if (state.mode !== 'move' || state.result) return null;
  const promo: PT = input.promotion ?? 'r';
  const legal = legalMovesFiltered(state).find(
    (m) => m.from === input.from && m.to === input.to && (!m.promotion || m.promotion === promo),
  );
  if (!legal) return null;
  if (state.constraint && state.constraint.target === parseFen(state.fen).turn) {
    const constrained = legalMovesFiltered(state).filter((m) => matchesConstraint(m, state.constraint!));
    if (constrained.length && !constrained.some((m) => m.from === legal.from && m.to === legal.to && m.promotion === legal.promotion)) return null;
  }

  const mover = parseFen(state.fen).turn;
  const enemy = other(mover);
  const wasInCheck = queenInCheck(state.fen, mover);
  const enemyWasExposed = isExposed(state.royal, enemy);

  const parts = parseFen(state.fen);
  const pseudo: Pseudo = {
    from: legal.from,
    to: legal.to,
    piece: legal.piece,
    captured: legal.captured,
    promotion: legal.promotion,
    epCapture: legal.isEnPassant(),
  };
  const g2 = applyPseudo(parts.grid, pseudo);
  const newFen = fenAfterMove(parts, mover, pseudo, g2);

  let royal = updateExposure(state.royal ?? createRoyalState(state.fen), mover, legal.piece, legal.to, wasInCheck);
  royal = updateCheckCount(royal, newFen, mover, threeCheckOn(state));

  const capturedRec = { w: [...state.captured.w], b: [...state.captured.b] };
  if (legal.captured) capturedRec[enemy].push(legal.captured);

  const enemyInCheck = queenInCheck(newFen, enemy);
  const capturedQueen = legal.captured === 'q';
  const enemyLegalCount = capturedQueen
    ? 0
    : legalMovesFiltered({ ...state, fen: newFen, royal, mode: 'move', result: null }).length;

  let result: GameState['result'] = null;
  let san = legal.san;
  if (capturedQueen) {
    result = { type: 'queen-capture', winner: mover, via: enemyWasExposed ? 'exposed' : 'capture', reason: `${mover === 'w' ? 'White' : 'Black'} captured the royal queen` };
  } else if (enemyInCheck && enemyLegalCount === 0) {
    result = { type: 'queen-capture', winner: mover, via: 'mate', reason: `${enemy === 'w' ? 'White' : 'Black'}'s queen has no legal response and is captured` };
    san = san.replace(/\+$/, '') + '#';
  } else if (threeCheckOn(state) && royal.checkCount >= 3) {
    result = { type: 'three-check', winner: mover, reason: `${mover === 'w' ? 'White' : 'Black'} gave three checks to the royal queen` };
  } else if (!enemyInCheck && enemyLegalCount === 0) {
    result = { type: 'stalemate', reason: 'Stalemate — the queen has no legal move' };
  } else if (parts.half + (legal.piece === 'p' || legal.captured ? 0 : 1) >= 100) {
    result = { type: 'draw', reason: 'Fifty-move rule' };
  }

  const ply = state.ply + 1;
  const deckMode = state.variant === 'royalDeck';
  return {
    ...state,
    fen: newFen,
    royal,
    result,
    history: [...state.history, { ply, color: mover, text: san, from: legal.from, to: legal.to }],
    captured: capturedRec,
    lastMove: { from: legal.from, to: legal.to },
    lastMovedType: legal.piece,
    constraint: null,
    ply,
    mode: result ? 'over' : deckMode ? 'draw' : 'move',
    drawer: result ? null : deckMode ? mover : null,
    drawn: null,
    drawnNullified: false,
  };
}

export function backRankSquaresRoyal(player: Color): string[] {
  const ranks = player === 'w' ? [1, 2] : [8, 7];
  const out: string[] = [];
  for (const r of ranks) for (const f of 'abcdefgh') out.push(`${f}${r}`);
  return out;
}

/** Result of adding a piece in Royal Queen deck mode. Null when illegal (incl. giving check). */
export function placementResultRoyal(state: GameState, player: Color, type: PT, sq: string): { fen: string } | null {
  const parts = parseFen(state.fen);
  if (pieceOf(parts.grid, ...sqToRC(sq))) return null;
  if (!backRankSquaresRoyal(player).includes(sq)) return null;
  if (type === 'q' || type === 'k') return null; // no card may add a queen (or king)
  const g2 = parts.grid.map((row) => [...row]);
  const [r, c] = sqToRC(sq);
  g2[r][c] = player === 'w' ? type.toUpperCase() : type;
  const fen2 = buildFen({ ...parts, grid: g2, turn: other(player), castling: '-', ep: '-', half: 0 });
  if (queenInCheck(fen2, player)) return null;
  if (queenInCheck(fen2, other(player))) return null; // placement may not give check
  const enemyLegal = legalMovesFiltered({ ...state, fen: fen2, mode: 'move', result: null });
  if (enemyLegal.length === 0) return null; // nor stalemate the opponent
  return { fen: fen2 };
}

export function applyRoyalPlacement(state: GameState, type: PT, sq: string): GameState | null {
  if (state.mode !== 'placement' || state.result) return null;
  const player = parseFen(state.fen).turn;
  const res = placementResultRoyal(state, player, type, sq);
  if (!res) return null;
  const royal = updateExposure(state.royal ?? createRoyalState(state.fen), player, type, sq, false);
  const ply = state.ply + 1;
  return {
    ...state,
    fen: res.fen,
    royal,
    pending: { ...state.pending, [player]: null },
    constraint: null,
    lastMove: { from: sq, to: sq },
    lastMovedType: type,
    history: [...state.history, { ply, color: player, text: `+${type.toUpperCase()}@${sq}`, from: sq, to: sq }],
    ply,
    mode: 'draw',
    drawer: player,
  };
}

/* ------------------------------ swap (deck mode) ------------------------------ */

export interface RoyalSwapResult {
  fen: string;
  /** colours whose queen changed square in the swap (history must be noted, counter untouched) */
  changedQueens: Color[];
}

export function swapResultRoyal(state: GameState, a: string, b: string, drawer: Color): RoyalSwapResult | null {
  const parts = parseFen(state.fen);
  const pa = pieceOf(parts.grid, ...sqToRC(a));
  const pb = pieceOf(parts.grid, ...sqToRC(b));
  if (!pa || !pb || a === b) return null;
  if (pa.type === pb.type && pa.color === pb.color) return null;
  const g2 = parts.grid.map((row) => [...row]);
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  const t = g2[r1][c1];
  g2[r1][c1] = g2[r2][c2];
  g2[r2][c2] = t;
  // no pawns on back ranks; both queens must still exist
  for (let c = 0; c < 8; c++) {
    const top = g2[0][c];
    const bot = g2[7][c];
    if ((top && top.toLowerCase() === 'p') || (bot && bot.toLowerCase() === 'p')) return null;
  }
  if (!queenSquareInGrid(g2, 'w') || !queenSquareInGrid(g2, 'b')) return null;
  const fen2 = buildFen({ ...parts, grid: g2, turn: other(drawer), castling: '-', ep: '-', half: 0 });
  if (queenInCheck(fen2, drawer)) return null; // may not leave your own queen in check
  const opp = other(drawer);
  const oppLegal = legalMovesFiltered({ ...state, fen: fen2, mode: 'move', result: null });
  if (oppLegal.length === 0) return null; // cards may not mate (or stalemate) directly
  const changedQueens: Color[] = [];
  (['w', 'b'] as Color[]).forEach((col) => {
    if (queenSquareInGrid(parts.grid, col) !== queenSquareInGrid(g2, col)) changedQueens.push(col);
  });
  return { fen: fen2, changedQueens };
}

/**
 * After a swap in deck mode: note queen occupations, count a delivered check,
 * and end the game immediately if that was the third check.
 */
export function afterSwap(state: GameState, drawer: Color, changedQueens: Color[], queenSquaresAfter: Partial<Record<Color, string>>): GameState {
  let royal = state.royal ?? createRoyalState(state.fen);
  for (const col of changedQueens) {
    const sq = queenSquaresAfter[col];
    if (sq) royal = noteQueenOccupied(royal, col, sq);
  }
  const before = royal.checkCount;
  royal = updateCheckCount(royal, state.fen, drawer, threeCheckOn(state));
  let s: GameState = { ...state, royal };
  if (threeCheckOn(state) && royal.checkCount >= 3 && royal.checkCount !== before) {
    s = {
      ...s,
      result: { type: 'three-check', winner: drawer, reason: `${drawer === 'w' ? 'White' : 'Black'} gave three checks to the royal queen` },
      mode: 'over',
      drawer: null,
    };
  }
  return s;
}

/* ------------------------------ terminal helpers ------------------------------ */

/** Winning result of a finished royal state, or null. */
export function isWin(state: GameState): { winner: Color; kind: NonNullable<GameState['result']>['type'] } | null {
  const r = state.result;
  if (r?.winner) return { winner: r.winner, kind: r.type };
  return null;
}

export function isDraw(state: GameState): boolean {
  return !!state.result && !state.result.winner;
}
