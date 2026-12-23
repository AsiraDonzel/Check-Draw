import { Chess } from 'chess.js';
import type { Move } from 'chess.js';
import type { Color, GameState, PT } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const FILES = 'abcdefgh';

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/**
 * The colour the human currently controls. In 'rotate' Reverse mode each
 * Reverse swaps sides: the human takes the opponent's pieces and vice versa,
 * so the controlled colour flips with every Reverse played. Derived purely
 * from the game state, so undo/redo (which restore older states) restore
 * the correct colour automatically.
 */
export function humanColorOf(initial: Color, game: Pick<GameState, 'reverseCount' | 'reverseMode'> | null): Color {
  if (!game || game.reverseMode !== 'rotate') return initial;
  return game.reverseCount % 2 === 1 ? other(initial) : initial;
}

export const PIECE_NAMES: Record<PT, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export const PIECE_VALUE: Record<PT, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

export function squareColor(sq: string): 'light' | 'dark' {
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]) - 1;
  return (f + r) % 2 === 0 ? 'dark' : 'light';
}

/** grid[row][col]; row 0 = rank 8, col 0 = file a. Upper case = white. */
export type Grid = (string | null)[][];

export interface FenParts {
  grid: Grid;
  turn: Color;
  castling: string;
  ep: string;
  half: number;
  full: number;
}

export function parseFen(fen: string): FenParts {
  const [place, turn, castling, ep, half, full] = fen.split(' ');
  const grid: Grid = place.split('/').map((row) => {
    const out: (string | null)[] = [];
    for (const ch of row) {
      if (/\d/.test(ch)) for (let i = 0; i < Number(ch); i++) out.push(null);
      else out.push(ch);
    }
    return out;
  });
  return { grid, turn: turn as Color, castling: castling ?? '-', ep: ep ?? '-', half: Number(half ?? 0), full: Number(full ?? 1) };
}

export function buildFen(p: FenParts): string {
  const place = p.grid
    .map((row) => {
      let s = '';
      let n = 0;
      for (const c of row) {
        if (c === null) n++;
        else {
          if (n) s += n;
          n = 0;
          s += c;
        }
      }
      if (n) s += n;
      return s;
    })
    .join('/');
  return `${place} ${p.turn} ${p.castling || '-'} ${p.ep} ${p.half} ${p.full}`;
}

export const sqToRC = (sq: string): [number, number] => [8 - Number(sq[1]), FILES.indexOf(sq[0])];
export const rcToSq = (r: number, c: number): string => `${FILES[c]}${8 - r}`;

export function pieceAt(grid: Grid, sq: string): { type: PT; color: Color } | null {
  const [r, c] = sqToRC(sq);
  const ch = grid[r][c];
  if (!ch) return null;
  return { type: ch.toLowerCase() as PT, color: ch === ch.toUpperCase() ? 'w' : 'b' };
}

export function sanitizeCastling(grid: Grid, castling: string): string {
  let out = '';
  const at = (sq: string) => grid[sqToRC(sq)[0]][sqToRC(sq)[1]];
  if (castling.includes('K') && at('e1') === 'K' && at('h1') === 'R') out += 'K';
  if (castling.includes('Q') && at('e1') === 'K' && at('a1') === 'R') out += 'Q';
  if (castling.includes('k') && at('e8') === 'k' && at('h8') === 'r') out += 'k';
  if (castling.includes('q') && at('e8') === 'k' && at('a8') === 'r') out += 'q';
  return out || '-';
}

export function turnOf(fen: string): Color {
  return fen.split(' ')[1] as Color;
}

export function tryLoad(fen: string): Chess | null {
  try {
    return new Chess(fen);
  } catch {
    return null;
  }
}

export function legalMoves(fen: string): Move[] {
  const c = tryLoad(fen);
  return c ? c.moves({ verbose: true }) : [];
}

export function inCheck(fen: string): boolean {
  const c = tryLoad(fen);
  return !!c && c.isCheck();
}

export function kingSquare(fen: string, color: Color): string | null {
  const { grid } = parseFen(fen);
  const target = color === 'w' ? 'K' : 'k';
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (grid[r][c] === target) return rcToSq(r, c);
  return null;
}

/**
 * Build a modified position. `sideToMove` will be on move afterwards.
 * Validation: both kings present, no pawns on the back ranks, and the side NOT to move
 * must not be in check (such a position would be illegal). Returns null if invalid.
 * En-passant is cleared and castling rights are re-sanitised.
 */
export function positionAfterEdit(
  fen: string,
  edit: (grid: Grid) => void,
  sideToMove: Color,
): { fen: string; chess: Chess } | null {
  const p = parseFen(fen);
  edit(p.grid);
  let wk = 0;
  let bk = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = p.grid[r][c];
      if (ch === 'K') wk++;
      if (ch === 'k') bk++;
      if ((ch === 'P' || ch === 'p') && (r === 0 || r === 7)) return null;
    }
  }
  if (wk !== 1 || bk !== 1) return null;
  p.castling = sanitizeCastling(p.grid, p.castling);
  p.ep = '-';
  p.half = 0;
  const notToMove = other(sideToMove);
  const probe = tryLoad(buildFen({ ...p, turn: notToMove }));
  if (!probe || probe.isCheck()) return null;
  p.turn = sideToMove;
  const finalFen = buildFen(p);
  const chess = tryLoad(finalFen);
  if (!chess) return null;
  return { fen: finalFen, chess };
}

export function flipTurn(fen: string): { fen: string; chess: Chess } | null {
  const t = turnOf(fen);
  return positionAfterEdit(fen, () => {}, other(t));
}

export function describeMove(m: Move): string {
  return m.san;
}
