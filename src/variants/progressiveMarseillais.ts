import type { Color, GameState, MoveInput, ProgState, ProgSubmode, PT } from '../engine/types';
import { FILES, buildFen, kingSquare, other, parseFen, pieceAt, rcToSq, sanitizeCastling, sqToRC, turnOf } from '../engine/chess';
import type { Grid } from '../engine/chess';
import { insuffMaterialFen } from './fogOfWar';

/* ================================================================== */
/* Progressive / Marseillais (Multi-Move Chess) — classic only, NO deck */
/*                                                                     */
/* Each turn the mover makes N consecutive single moves. Marseillais:  */
/* White's first turn N=1, then N=2 for everyone. Progressive: N grows */
/* by 1 every turn (W1=1, B1=2, W2=3, ...). With Passing Through Check */
/* ON, intermediate moves may leave the mover's king in check as long  */
/* as the turn ends with it resolved; OFF, every single move must end  */
/* king-safe. Checkmate is judged after EVERY single move: the side   */
/* in check loses iff no legal sequence of 1..(their next N) moves    */
/* resolves the check. Castling is standard and never legal out of    */
/* check; promotion is immediate (the new piece may move again this   */
/* turn); en passant applies to the immediately preceding single move.*/
/* ================================================================== */

export const isProg = (s: Pick<GameState, 'variant'> | ProgState | null | undefined): boolean => {
  if (!s) return false;
  if ('variant' in s) return s.variant === 'progressive';
  return 'turnIndex' in s;
};

export interface ProgMove {
  from: string;
  to: string;
  promotion?: PT;
  captured?: PT;
  piece: PT;
  enPassant?: boolean;
  castling?: 'k' | 'q';
}

export interface ProgSequence {
  moves: ProgMove[];
}

export interface ProgOpts {
  submode?: ProgSubmode;
  passingThrough?: boolean;
  captureKing?: boolean;
}

/* ------------------------------ turn numbers ------------------------------ */

/** N for a given 0-based global turn index. */
export const turnNForIndex = (submode: ProgSubmode, turnIndex: number): number =>
  submode === 'progressive' ? turnIndex + 1 : turnIndex === 0 ? 1 : 2;

/** Colour to move on a given 0-based global turn index (turn 0 = White). */
export const colorOfTurn = (turnIndex: number): Color => (turnIndex % 2 === 0 ? 'w' : 'b');

/** Number of moves for the current turn. */
export function getTurnN(state: Pick<GameState, 'prog'>): number {
  const p = state.prog;
  if (!p) return 1;
  return p.turnN ?? turnNForIndex(p.submode, p.turnIndex);
}

/** Number of moves for the opponent's next turn (checkmate look-ahead). */
export function getNextN(state: Pick<GameState, 'prog'>): number {
  const p = state.prog;
  if (!p) return 2;
  return turnNForIndex(p.submode, p.turnIndex + 1);
}

/** Display form of N: capped at "10+" (internal value keeps escalating). */
export const formatN = (n: number): string => (n > 10 ? '10+' : String(n));

export function createProgState(fen: string, opts: ProgOpts = {}): ProgState {
  const st: ProgState = {
    submode: opts.submode ?? 'marseillais',
    passingThrough: opts.passingThrough ?? true,
    captureKing: opts.captureKing ?? false,
    turnIndex: 0,
    turnN: 1,
    movesRemaining: 1,
    movesMadeThisTurn: 0,
    turnMoves: [],
    lastTurnSummary: null,
    lastSingleMove: null,
    positions: {},
  };
  st.positions = { [positionKey({ fen })]: 1 };
  return st;
}

const progOf = (state: Pick<GameState, 'fen' | 'prog'>): ProgState => state.prog ?? createProgState(state.fen);

/** Position identity for threefold: board + side to move + en passant. */
export function positionKey(state: Pick<GameState, 'fen'>): string {
  const p = state.fen.split(' ');
  return `${p[0]} ${p[1] ?? 'w'} ${p[3] ?? '-'}`;
}

/* ------------------------------ attack tests ------------------------------ */

const inBoard = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
const KNIGHT_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const KING_OFF = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Proper attack squares of the piece on `square` (pawns attack diagonally only). */
export function properAttackSquares(grid: Grid, square: string): Set<string> {
  const out = new Set<string>();
  const pc = pieceAt(grid, square);
  if (!pc) return out;
  const [r, c] = sqToRC(square);
  const add = (rr: number, cc: number) => {
    if (inBoard(rr, cc)) out.add(rcToSq(rr, cc));
  };
  if (pc.type === 'p') {
    const dir = pc.color === 'w' ? -1 : 1;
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
      if (grid[rr][cc]) break;
      rr += dr;
      cc += dc;
    }
  }
  return out;
}

/** Is `sq` attacked by any `by`-coloured piece on `grid`? */
export function isSquareAttacked(grid: Grid, sq: string, by: Color): boolean {
  const [tr, tc] = sqToRC(sq);
  const want = (type: PT): string => (by === 'w' ? type.toUpperCase() : type);
  // pawns: a white pawn attacks upward, so it sits one row below the target
  const pawnRow = by === 'w' ? tr + 1 : tr - 1;
  for (const dc of [-1, 1]) if (inBoard(pawnRow, tc + dc) && grid[pawnRow][tc + dc] === want('p')) return true;
  for (const [dr, dc] of KNIGHT_OFF) if (inBoard(tr + dr, tc + dc) && grid[tr + dr][tc + dc] === want('n')) return true;
  for (const [dr, dc] of KING_OFF) if (inBoard(tr + dr, tc + dc) && grid[tr + dr][tc + dc] === want('k')) return true;
  for (const [dr, dc] of DIAG) {
    let rr = tr + dr;
    let cc = tc + dc;
    while (inBoard(rr, cc)) {
      const ch = grid[rr][cc];
      if (ch) {
        if (ch === want('b') || ch === want('q')) return true;
        break;
      }
      rr += dr;
      cc += dc;
    }
  }
  for (const [dr, dc] of ORTH) {
    let rr = tr + dr;
    let cc = tc + dc;
    while (inBoard(rr, cc)) {
      const ch = grid[rr][cc];
      if (ch) {
        if (ch === want('r') || ch === want('q')) return true;
        break;
      }
      rr += dr;
      cc += dc;
    }
  }
  return false;
}

/** Is `color`'s king attacked in `fen`? (False if the king is off the board.) */
export function isKingInCheck(fen: string, color: Color): boolean {
  const ks = kingSquare(fen, color);
  if (!ks) return false;
  const { grid } = parseFen(fen);
  return isSquareAttacked(grid, ks, other(color));
}

/** Enemy pieces currently attacking `color`'s king. */
function attackersOf(fen: string, color: Color): { square: string; piece: PT }[] {
  const ks = kingSquare(fen, color);
  if (!ks) return [];
  const { grid } = parseFen(fen);
  const enemy = other(color);
  const out: { square: string; piece: PT }[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pc: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      if (pc !== enemy) continue;
      const sq = rcToSq(r, c);
      if (properAttackSquares(grid, sq).has(ks)) out.push({ square: sq, piece: ch.toLowerCase() as PT });
    }
  }
  return out;
}

const withTurn = (fen: string, color: Color): string => {
  const parts = fen.split(' ');
  parts[1] = color;
  return parts.join(' ');
};

/* ------------------------------ move application ------------------------------ */

/**
 * Resulting FEN after a single move. Castling rights are preserved/updated
 * properly (king/rook moves and home-square rook captures strip them),
 * en passant is set only on a double-step, and the turn flips to the opponent
 * (callers rewrite the turn back to the mover for intermediate moves).
 */
export function progFenAfter(fen: string, move: ProgMove): { fen: string; capturedType?: PT } {
  const p = parseFen(fen);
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
  // castling: haul the rook across too
  if (move.castling === 'k') {
    p.grid[fr][5] = p.grid[fr][7];
    p.grid[fr][7] = null;
  } else if (move.castling === 'q') {
    p.grid[fr][3] = p.grid[fr][0];
    p.grid[fr][0] = null;
  }
  // castling rights
  const pieceType = pieceCh.toLowerCase() as PT;
  let rights = p.castling === '-' ? '' : p.castling;
  const strip = (ch: string) => {
    rights = rights.replace(ch, '');
  };
  if (pieceType === 'k') {
    if (mover === 'w') {
      strip('K');
      strip('Q');
    } else {
      strip('k');
      strip('q');
    }
  }
  const homeRook: Record<string, string> = { a1: 'Q', h1: 'K', a8: 'q', h8: 'k' };
  if (pieceType === 'r' && homeRook[move.from]) strip(homeRook[move.from]);
  if (capturedType === 'r' && homeRook[move.to]) strip(homeRook[move.to]);
  p.castling = sanitizeCastling(p.grid, rights || '-');
  const isDouble = pieceType === 'p' && Math.abs(tr - fr) === 2;
  p.ep = isDouble ? rcToSq((fr + tr) / 2, fc) : '-';
  p.half = pieceType === 'p' || capturedType ? 0 : p.half + 1;
  if (mover === 'b') p.full += 1;
  p.turn = other(mover);
  return { fen: buildFen(p), capturedType };
}

/* ------------------------------ move generation ------------------------------ */

/** Pseudo-legal moves for `color` in `fen` (castling generated under standard conditions; no self-check filtering yet). */
function pseudoMovesFen(fen: string, color: Color): ProgMove[] {
  const p = parseFen(fen);
  const { grid } = p;
  const ep = p.ep;
  const moves: ProgMove[] = [];
  const push = (from: string, to: string, piece: PT, captured?: PT, promotion?: PT, enPassant?: boolean, castling?: 'k' | 'q') => {
    moves.push({ from, to, piece, captured, promotion, enPassant, castling });
  };
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pc: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      if (pc !== color) continue;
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
  // Castling: standard conditions evaluated at the moment of the attempt —
  // rights present, squares between empty, king not in check now, and the
  // king's transit/destination squares not attacked. (A king currently in
  // check — including after passing through check earlier this turn — can
  // never castle.)
  const enemy = other(color);
  const row = color === 'w' ? 7 : 0;
  const kingCh = color === 'w' ? 'K' : 'k';
  const rookCh = color === 'w' ? 'R' : 'r';
  const rights = p.castling === '-' ? '' : p.castling;
  const ksRight = color === 'w' ? 'K' : 'k';
  const qsRight = color === 'w' ? 'Q' : 'q';
  const eSq = rcToSq(row, 4);
  if (grid[row][4] === kingCh && !isSquareAttacked(grid, eSq, enemy)) {
    const safe = (cc: number) => !isSquareAttacked(grid, rcToSq(row, cc), enemy);
    if (
      rights.includes(ksRight) &&
      grid[row][7] === rookCh &&
      !grid[row][5] &&
      !grid[row][6] &&
      safe(5) &&
      safe(6)
    ) {
      push(eSq, rcToSq(row, 6), 'k', undefined, undefined, undefined, 'k');
    }
    if (
      rights.includes(qsRight) &&
      grid[row][0] === rookCh &&
      !grid[row][3] &&
      !grid[row][2] &&
      !grid[row][1] &&
      safe(3) &&
      safe(2)
    ) {
      push(eSq, rcToSq(row, 2), 'k', undefined, undefined, undefined, 'q');
    }
  }
  return moves;
}

interface LegalOpts {
  passingThrough: boolean;
  captureKing: boolean;
  /** this single move completes the turn, so it must end king-safe regardless of passingThrough */
  mustEndSafe: boolean;
}

/** Legal single moves for `color` in `fen` under the variant filters. */
export function legalMovesFen(fen: string, color: Color, opts: LegalOpts): ProgMove[] {
  let moves = pseudoMovesFen(fen, color);
  if (!opts.captureKing) moves = moves.filter((m) => m.captured !== 'k');
  const needSafe = !opts.passingThrough || opts.mustEndSafe;
  if (needSafe) {
    moves = moves.filter((m) => !isKingInCheck(progFenAfter(fen, m).fen, color));
  }
  return moves;
}

/** Legal single moves for the side to move in a progressive game state (fen turn = mover). */
export function progLegalMoves(state: Pick<GameState, 'fen' | 'prog'>): ProgMove[] {
  const prog = progOf(state);
  const color = turnOf(state.fen);
  return legalMovesFen(state.fen, color, {
    passingThrough: prog.passingThrough,
    captureKing: prog.captureKing,
    mustEndSafe: prog.movesRemaining <= 1,
  });
}

/** Is `move` a legal single move in `state` under the given passing-through-check flag? */
export function isLegalSingleMove(state: Pick<GameState, 'fen' | 'prog'>, move: MoveInput, passingThrough: boolean): boolean {
  const prog = progOf(state);
  const promo = move.promotion ?? 'q';
  const color = turnOf(state.fen);
  return legalMovesFen(state.fen, color, {
    passingThrough,
    captureKing: prog.captureKing,
    mustEndSafe: prog.movesRemaining <= 1,
  }).some((m) => m.from === move.from && m.to === move.to && (!m.promotion || m.promotion === promo));
}

/** En passant is available iff the immediately preceding single move was a double-step (fen ep square set). */
export function enPassantAvailable(state: Pick<GameState, 'fen'>): boolean {
  return parseFen(state.fen).ep !== '-';
}

/* ------------------------------ checkmate look-ahead ------------------------------ */

/** Moves that can plausibly change the check state: king moves, captures of attackers, blocks, ep capture of an attacker pawn. */
function resolvingCandidates(fen: string, color: Color, captureKing: boolean): ProgMove[] {
  const attackers = attackersOf(fen, color);
  if (!attackers.length) return [];
  const ks = kingSquare(fen, color)!;
  const [kr, kc] = sqToRC(ks);
  const attackerSquares = new Set(attackers.map((a) => a.square));
  const blockSquares = new Set<string>();
  for (const a of attackers) {
    if (a.piece === 'b' || a.piece === 'r' || a.piece === 'q') {
      const [ar, ac] = sqToRC(a.square);
      const dr = Math.sign(kr - ar);
      const dc = Math.sign(kc - ac);
      let rr = ar + dr;
      let cc = ac + dc;
      while (rr !== kr || cc !== kc) {
        blockSquares.add(rcToSq(rr, cc));
        rr += dr;
        cc += dc;
      }
    }
  }
  return pseudoMovesFen(fen, color).filter((m) => {
    if (!captureKing && m.captured === 'k') return false;
    if (m.piece === 'k') return true;
    if (m.to && attackerSquares.has(m.to)) return true;
    if (blockSquares.has(m.to)) return true;
    if (m.enPassant) {
      const [fr, fc] = sqToRC(m.from);
      const [, tc] = sqToRC(m.to);
      if (attackerSquares.has(rcToSq(fr, tc))) return true;
    }
    return false;
  });
}

/**
 * Can `color` reach a position where their king is safe within `maxMoves`
 * consecutive legal single moves (passing through check as flagged)?
 */
export function hasResolvingSequenceFen(fen: string, color: Color, maxMoves: number, prog: Pick<ProgState, 'passingThrough' | 'captureKing'>): boolean {
  if (!isKingInCheck(fen, color)) return true;
  if (maxMoves <= 0) return false;
  const startFen = withTurn(fen, color);
  // one move: full legal generation filtered to moves ending king-safe
  const oneMove = () =>
    legalMovesFen(startFen, color, { passingThrough: prog.passingThrough, captureKing: prog.captureKing, mustEndSafe: true }).length > 0;
  if (maxMoves === 1) return oneMove();
  if (!prog.passingThrough) return oneMove(); // every move must end safe, so extra moves add nothing beyond the first
  const memo = new Set<string>();
  let nodes = 0;
  const dfs = (curFen: string, left: number): boolean => {
    if (!isKingInCheck(curFen, color)) return true;
    if (left <= 0) return false;
    if (++nodes > 80_000) return false;
    const key = `${curFen}|${left}`;
    if (memo.has(key)) return false;
    memo.add(key);
    if (left === 1) {
      return legalMovesFen(curFen, color, { passingThrough: true, captureKing: prog.captureKing, mustEndSafe: true }).length > 0;
    }
    const cands = resolvingCandidates(curFen, color, prog.captureKing);
    // strong candidates first: captures of attackers, then king moves, then blocks
    const score = (m: ProgMove): number => (m.captured === 'k' ? 0 : m.piece === 'k' ? 2 : m.to && blockSquaresOf(curFen, color).has(m.to) ? 1 : 3);
    const blockSquaresOf = (f: string, c: Color) => {
      const s = new Set<string>();
      const ksq = kingSquare(f, c);
      if (!ksq) return s;
      const [kr2, kc2] = sqToRC(ksq);
      for (const a of attackersOf(f, c)) {
        if (a.piece === 'b' || a.piece === 'r' || a.piece === 'q') {
          const [ar, ac] = sqToRC(a.square);
          const dr = Math.sign(kr2 - ar);
          const dc = Math.sign(kc2 - ac);
          let rr = ar + dr;
          let cc = ac + dc;
          while (rr !== kr2 || cc !== kc2) {
            s.add(rcToSq(rr, cc));
            rr += dr;
            cc += dc;
          }
        }
      }
      return s;
    };
    cands.sort((x, y) => score(x) - score(y));
    for (const m of cands) {
      const nf = progFenAfter(curFen, m).fen;
      if (!isKingInCheck(nf, color)) return true;
      if (dfs(withTurn(nf, color), left - 1)) return true;
      if (nodes > 80_000) return false;
    }
    return false;
  };
  return dfs(startFen, maxMoves);
}

/** Checkmate per the variant definition: in check, and no legal sequence of 1..nextN moves resolves it. */
export function isCheckmate(state: Pick<GameState, 'fen' | 'prog'>, color: Color, nextN: number): boolean {
  if (!isKingInCheck(state.fen, color)) return false;
  const prog = progOf(state);
  return !hasResolvingSequenceFen(state.fen, color, nextN, prog);
}

/** Convenience: can `color` resolve their current check within `maxMoves` moves? */
export function canResolveCheck(state: Pick<GameState, 'fen' | 'prog'>, color: Color, maxMoves: number): boolean {
  return hasResolvingSequenceFen(state.fen, color, maxMoves, progOf(state));
}

/** Stalemate at the start of the side-to-move's turn: no legal moves and not in check. */
export function isStalemate(state: Pick<GameState, 'fen' | 'prog'>): boolean {
  return progLegalMoves(state).length === 0 && !isKingInCheck(state.fen, turnOf(state.fen));
}

export function isDraw(state: GameState): boolean {
  if (state.result?.winner) return false;
  if (state.result) return true;
  if (parseFen(state.fen).half >= 100) return true;
  if (insuffMaterialFen(state.fen)) return true;
  if (state.prog && (state.prog.positions[positionKey(state)] ?? 0) >= 3) return true;
  return isStalemate(state);
}

/* ------------------------------ sequences ------------------------------ */

/** All legal complete turn sequences for `color` (raw FEN level; used by tests and the spec API). */
export function generateLegalTurnSequences(state: Pick<GameState, 'fen' | 'prog'>, color: Color, n: number, passingThrough: boolean): ProgSequence[] {
  const prog = progOf(state);
  const oppNextN = getNextN(state);
  const out: ProgSequence[] = [];
  const rec = (fen: string, rem: number, acc: ProgMove[]) => {
    const moves = legalMovesFen(fen, color, {
      passingThrough,
      captureKing: prog.captureKing,
      mustEndSafe: rem <= 1,
    });
    if (!moves.length) {
      // cannot complete the sequence: valid only if some moves were made and the king is safe (turn ends early)
      if (acc.length > 0 && !isKingInCheck(fen, color)) out.push({ moves: acc });
      return;
    }
    for (const m of moves) {
      const { fen: nf } = progFenAfter(fen, m);
      const nacc = [...acc, m];
      if (m.captured === 'k') {
        out.push({ moves: nacc });
        continue;
      }
      const opp = other(color);
      if (isKingInCheck(nf, opp) && !hasResolvingSequenceFen(nf, opp, oppNextN, prog)) {
        out.push({ moves: nacc }); // mate delivered: remaining moves are not played
        continue;
      }
      if (rem <= 1) {
        out.push({ moves: nacc });
      } else {
        rec(withTurn(nf, color), rem - 1, nacc);
      }
    }
  };
  rec(withTurn(state.fen, color), Math.max(1, n), []);
  return out;
}

/* ------------------------------ single-move resolution ------------------------------ */

const nameOf = (c: Color) => (c === 'w' ? 'White' : 'Black');

function sanFor(move: ProgMove, afterFen: string, mover: Color): string {
  let san: string;
  if (move.castling === 'k') san = 'O-O';
  else if (move.castling === 'q') san = 'O-O-O';
  else if (move.piece === 'p')
    san = `${move.captured ? `${FILES[move.from.charCodeAt(0) - 97]}x` : ''}${move.to}${move.promotion ? `=${move.promotion.toUpperCase()}` : ''}`;
  else san = `${move.piece.toUpperCase()}${move.captured ? 'x' : ''}${move.to}`;
  if (move.captured !== 'k' && isKingInCheck(afterFen, other(mover))) san += '+';
  return san;
}

function completeTurn(s: GameState, mover: Color): GameState {
  const prog = s.prog!;
  const opp = other(mover);
  const idx = prog.turnIndex + 1;
  const newN = turnNForIndex(prog.submode, idx);
  const prog2: ProgState = {
    ...prog,
    turnIndex: idx,
    turnN: newN,
    movesRemaining: newN,
    movesMadeThisTurn: 0,
    turnMoves: [],
    lastTurnSummary: { color: mover, moves: [...prog.turnMoves], n: prog.turnN },
  };
  let s2: GameState = { ...s, prog: prog2 };
  // Defensive start-of-turn checkmate check (normally already caught after the mating move).
  if (isKingInCheck(s2.fen, opp) && !hasResolvingSequenceFen(s2.fen, opp, newN, prog2)) {
    return { ...s2, mode: 'over', result: { type: 'checkmate', winner: mover, reason: 'Checkmate' } };
  }
  if (progLegalMoves(s2).length === 0) {
    return { ...s2, mode: 'over', result: { type: 'stalemate', reason: 'Stalemate' } };
  }
  const key = positionKey(s2);
  const count = (prog2.positions[key] ?? 0) + 1;
  const positions = { ...prog2.positions, [key]: count };
  s2 = { ...s2, prog: { ...prog2, positions } };
  if (count >= 3) {
    return { ...s2, mode: 'over', result: { type: 'draw', reason: 'Threefold repetition' } };
  }
  return s2;
}

function finishProgSingle(s: GameState, mover: Color, capturedType?: PT): GameState {
  if (s.result) return s;
  const prog = s.prog!;
  if (capturedType === 'k') {
    return {
      ...s,
      mode: 'over',
      result: { type: 'checkmate', winner: mover, via: 'king-capture', reason: `King captured — ${nameOf(mover)} wins!` },
    };
  }
  const opp = other(mover);
  const oppNextN = turnNForIndex(prog.submode, prog.turnIndex + 1);
  // Checkmate is evaluated after EVERY single move: remaining moves are forfeited.
  if (isKingInCheck(s.fen, opp) && !hasResolvingSequenceFen(s.fen, opp, oppNextN, prog)) {
    const reason = prog.turnN > 1 ? `Checkmate on move ${prog.movesMadeThisTurn} of ${prog.turnN}` : 'Checkmate';
    return { ...s, mode: 'over', result: { type: 'checkmate', winner: mover, reason } };
  }
  if (parseFen(s.fen).half >= 100) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Fifty-move rule' } };
  }
  if (insuffMaterialFen(s.fen)) {
    return { ...s, mode: 'over', result: { type: 'draw', reason: 'Insufficient material' } };
  }
  if (prog.movesRemaining > 0) {
    // Mid-turn: hand the move back to the mover (fen turn = mover) so the
    // board/UI/driver all see the same player still to move.
    const fenMid = withTurn(s.fen, mover);
    const sMid: GameState = { ...s, fen: fenMid };
    const cont = progLegalMoves(sMid);
    if (cont.length === 0) {
      if (isKingInCheck(fenMid, mover)) {
        return { ...sMid, mode: 'over', result: { type: 'checkmate', winner: opp, reason: 'Checkmate' } };
      }
      // Cannot complete the sequence: the turn ends early (not stalemate).
      return completeTurn({ ...s, prog: { ...prog, movesRemaining: 0 } }, mover);
    }
    if (isKingInCheck(fenMid, mover) && !hasResolvingSequenceFen(fenMid, mover, prog.movesRemaining, prog)) {
      return { ...sMid, mode: 'over', result: { type: 'checkmate', winner: opp, reason: 'Checkmate' } };
    }
    return sMid;
  }
  return completeTurn(s, mover);
}

/** Apply one single move inside a progressive turn. Returns null if illegal. */
export function applyProgMove(state: GameState, input: MoveInput): GameState | null {
  if (state.mode !== 'move' || state.result) return null;
  const baseProg = state.prog ?? createProgState(state.fen);
  const prog = isProg(state) ? baseProg : baseProg;
  const withProg: GameState = { ...state, prog };
  const promo = input.promotion ?? 'q';
  const m = progLegalMoves(withProg).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));
  if (!m) return null;
  const mover = turnOf(state.fen);
  const { fen: afterFen, capturedType } = progFenAfter(state.fen, m);
  const san = sanFor(m, afterFen, mover);
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (capturedType) captured[other(mover)].push(capturedType);
  const [fr] = sqToRC(m.from);
  const [tr] = sqToRC(m.to);
  const prog2: ProgState = {
    ...prog,
    movesRemaining: Math.max(0, prog.movesRemaining - 1),
    movesMadeThisTurn: prog.movesMadeThisTurn + 1,
    turnMoves: [...prog.turnMoves, san],
    lastSingleMove: { from: m.from, to: m.to, piece: m.piece, double: m.piece === 'p' && Math.abs(tr - fr) === 2 },
  };
  const ply = state.ply + 1;
  const s: GameState = {
    ...state,
    fen: afterFen,
    prog: prog2,
    captured,
    history: [...state.history, { ply, color: mover, text: san, from: m.from, to: m.to }],
    lastMove: { from: m.from, to: m.to },
    lastDrop: null,
    lastMovedType: m.piece,
    constraint: null,
    ply,
    mode: 'move',
    drawer: null,
  };
  return finishProgSingle(s, mover, capturedType);
}

/** Apply a complete turn sequence at once (composes single moves; stops early on mate/king capture). */
export function applyTurnSequence(state: GameState, sequence: (MoveInput | ProgMove)[]): GameState {
  let s = state;
  for (const mv of sequence) {
    const ns = applyProgMove(s, { from: mv.from, to: mv.to, promotion: mv.promotion });
    if (!ns) break;
    s = ns;
    if (s.result) break;
  }
  return s;
}
