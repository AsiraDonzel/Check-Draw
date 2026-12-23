import { Chess } from 'chess.js';
import type { Move } from 'chess.js';
import type { AnyMoveInput, Card, CardChoice, Color, Difficulty, GameState, MoveInput, PT } from './types';
import { PIECE_VALUE, inCheck, kingSquare, legalMoves, other, parseFen, rcToSq, sqToRC, squareColor, turnOf, tryLoad } from './chess';
import { getLegalMoves, legalSwaps, placementOptions, placementResult, swapResult } from './cards';
import {
  afterSwap,
  applyRoyalMove,
  applyRoyalPlacement,
  createRoyalState,
  freshQueenSquares,
  isExposed,
  isRoyal,
  queenInCheck,
  queenSquare,
  swapResultRoyal,
  threeCheckOn,
} from '../variants/royalQueen';
import { allowedPromotions, isCastlingAvailable, isMono } from '../variants/monoArmy';
import { isRush } from '../variants/threeCheck';
import { crazyLegalMoves, isCrazy, pawnDropAllowed, positionKey as crazyPositionKey } from '../variants/crazyhouse';
import type { CrazyLegalMove } from '../variants/crazyhouse';
import { computeVisibility, fogLegalMoves, isFog, pieceRangeOnGrid, positionKey as fogPositionKey, visibleEnemyPieces } from '../variants/fogOfWar';
import type { FogMove } from '../variants/fogOfWar';
import { isKingInCheck as progKingInCheck, isProg, progLegalMoves, properAttackSquares, turnNForIndex } from '../variants/progressiveMarseillais';
import type { ProgMove } from '../variants/progressiveMarseillais';
import { distanceToFinish, enemyKingZone, isRacing, racingLegalMoves, shortestKingPath, positionKey as racingPositionKey } from '../variants/racingKings';
import type { RacingMove } from '../variants/racingKings';
import { applyDrop, applyMove } from './game';
export { draftAI } from '../variants/monoArmy';
import type { RoyalState } from './types';

/* ================================================================== */
/* Evaluation                                                          */
/* ================================================================== */

type EvalLevel = 'material' | 'basic' | 'strong' | 'full';

const PST: Record<string, number[]> = {
  p: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
  n: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  b: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  r: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
  q: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  k: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
  K: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
};

const KN_OFF = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const ORTH = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const PASSED_BONUS = [0, 5, 10, 20, 35, 60, 100, 0];

type Board = ReturnType<Chess['board']>;

/** Static evaluation in centipawns from WHITE's point of view. */
export function evaluate(chess: Chess, level: EvalLevel): number {
  const board: Board = chess.board();
  let score = 0;

  if (level === 'material') {
    for (const row of board)
      for (const p of row) if (p) score += p.color === 'w' ? PIECE_VALUE[p.type] : -PIECE_VALUE[p.type];
    return score;
  }

  let npm = 0;
  for (const row of board) for (const p of row) if (p && p.type !== 'p' && p.type !== 'k') npm += PIECE_VALUE[p.type];
  const endgame = npm < 2600;

  const pawnCount: number[][] = [new Array(8).fill(0), new Array(8).fill(0)]; // [w,b][file]
  const pawnRows: number[][][] = [[[], [], [], [], [], [], [], []], [[], [], [], [], [], [], [], []]];
  const bishops = [0, 0];
  const kings: [number, number][] = [[0, 0], [0, 0]];
  // lowest-valued attacker per square, by colour (full only)
  const attacked: number[][] = [new Array(64).fill(9999), new Array(64).fill(9999)];
  let mobility = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const ci = p.color === 'w' ? 0 : 1;
      const sign = ci === 0 ? 1 : -1;
      const idx = ci === 0 ? r * 8 + c : (7 - r) * 8 + c;
      const table = p.type === 'k' && endgame ? PST.K : PST[p.type];
      score += sign * (PIECE_VALUE[p.type] + table[idx]);
      if (p.type === 'p') {
        pawnCount[ci][c]++;
        pawnRows[ci][c].push(r);
        if (level === 'full') {
          const dr = ci === 0 ? -1 : 1;
          for (const dc of [-1, 1]) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], 100);
          }
        }
      } else if (p.type === 'b') bishops[ci]++;
      else if (p.type === 'k') kings[ci] = [r, c];

      if (level === 'full' && (p.type === 'n' || p.type === 'b' || p.type === 'r' || p.type === 'q')) {
        const val = PIECE_VALUE[p.type];
        let cnt = 0;
        if (p.type === 'n') {
          for (const [dr, dc] of KN_OFF) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || rr > 7 || cc < 0 || cc > 7) continue;
            attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], val);
            if (!board[rr][cc] || board[rr][cc]!.color !== p.color) cnt++;
          }
          mobility += sign * (cnt - 4) * 4;
        } else {
          const dirs = p.type === 'b' ? DIAG : p.type === 'r' ? ORTH : [...DIAG, ...ORTH];
          for (const [dr, dc] of dirs) {
            let rr = r + dr;
            let cc = c + dc;
            while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8) {
              attacked[ci][rr * 8 + cc] = Math.min(attacked[ci][rr * 8 + cc], val);
              const t = board[rr][cc];
              if (t) {
                if (t.color !== p.color) cnt++;
                break;
              }
              cnt++;
              rr += dr;
              cc += dc;
            }
          }
          const w = p.type === 'q' ? 1 : p.type === 'r' ? 2 : 3;
          mobility += sign * (cnt - (p.type === 'q' ? 10 : 6)) * w;
        }
      }
    }
  }

  if (bishops[0] >= 2) score += 30;
  if (bishops[1] >= 2) score -= 30;
  if (level === 'basic') return score;

  // pawn structure
  for (let ci = 0; ci < 2; ci++) {
    const sign = ci === 0 ? 1 : -1;
    for (let f = 0; f < 8; f++) {
      const n = pawnCount[ci][f];
      if (!n) continue;
      if (n > 1) score -= sign * 12 * (n - 1);
      const left = f > 0 ? pawnCount[ci][f - 1] : 0;
      const right = f < 7 ? pawnCount[ci][f + 1] : 0;
      if (!left && !right) score -= sign * 12;
      if (level === 'full') {
        // passed pawn: no enemy pawn ahead on same/adjacent files
        for (const r of pawnRows[ci][f]) {
          let passed = true;
          for (let ff = Math.max(0, f - 1); ff <= Math.min(7, f + 1) && passed; ff++) {
            for (const er of pawnRows[1 - ci][ff]) {
              if (ci === 0 ? er < r : er > r) {
                passed = false;
                break;
              }
            }
          }
          if (passed) {
            const adv = ci === 0 ? 7 - r : r;
            score += sign * (PASSED_BONUS[adv] + (endgame ? PASSED_BONUS[adv] / 2 : 0));
          }
        }
      }
    }
  }

  // king safety (middlegame): pawn shield and open files
  if (!endgame) {
    for (let ci = 0; ci < 2; ci++) {
      const sign = ci === 0 ? 1 : -1;
      const [kr, kc] = kings[ci];
      let shield = 0;
      for (let f = Math.max(0, kc - 1); f <= Math.min(7, kc + 1); f++) {
        const rows = pawnRows[ci][f];
        if (rows.length === 0) shield -= 15;
        else if (rows.some((pr) => Math.abs(pr - kr) <= 2 && (ci === 0 ? pr < kr : pr > kr))) shield += 10;
      }
      score += sign * shield;
    }
  }

  if (level === 'full') {
    score += mobility;
    // threats: pieces attacked by cheaper pieces
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.type === 'p' || p.type === 'k') continue;
        const ci = p.color === 'w' ? 0 : 1;
        const sign = ci === 0 ? 1 : -1;
        const att = attacked[1 - ci][r * 8 + c];
        const val = PIECE_VALUE[p.type];
        if (att < val) score -= sign * Math.floor((val - att) / 6);
        else if (att < 9999 && attacked[ci][r * 8 + c] === 9999) score -= sign * 8; // attacked and undefended
      }
    }
    // rooks on open files
    for (let r = 0; r < 8; r++)
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.type === 'r') {
          const ci = p.color === 'w' ? 0 : 1;
          const sign = ci === 0 ? 1 : -1;
          if (pawnCount[ci][c] === 0) score += sign * (pawnCount[1 - ci][c] === 0 ? 20 : 10);
        }
      }
  }
  return score;
}

/* ================================================================== */
/* Search                                                              */
/* ================================================================== */

const MATE = 100000;
const INF = 1_000_000;

interface SearchConfig {
  maxDepth: number;
  timeMs: number;
  quiescence: boolean;
  useTT: boolean;
  killers: boolean;
  level: EvalLevel;
  /** moves within this many centipawns of the best are chosen at random */
  margin: number;
  /** Three-Check race context (absent on Easy / non-rush games) */
  rush?: { target: number; counts: { w: number; b: number } };
}

interface TTEntry {
  depth: number;
  score: number;
  flag: 0 | 1 | 2; // exact, lower, upper
  move?: string;
}

const key = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '');

class Searcher {
  chess: Chess;
  deadline: number;
  stopped = false;
  nodes = 0;
  tt = new Map<string, TTEntry>();
  killers: string[][] = [];
  cfg: SearchConfig;
  rushCounts: { w: number; b: number };

  constructor(fen: string, cfg: SearchConfig) {
    this.chess = new Chess(fen);
    this.cfg = cfg;
    this.deadline = Date.now() + cfg.timeMs;
    this.rushCounts = cfg.rush ? { ...cfg.rush.counts } : { w: 0, b: 0 };
  }

  /** After make(): credit `mover` if the move gave a countable check. Returns true if credited. */
  private rushAfterMake(m: Move, mover: Color): boolean {
    if (!this.cfg.rush) return false;
    const castled = m.flags.includes('k') || m.flags.includes('q');
    if (this.chess.isCheck() && !this.chess.isCheckmate() && (m.piece !== 'k' || castled)) {
      this.rushCounts[mover]++;
      return true;
    }
    return false;
  }

  private rushWon(mover: Color): boolean {
    return !!this.cfg.rush && this.rushCounts[mover] >= this.cfg.rush.target;
  }

  /** Three-Check race terms from White's point of view: tally differential (heavier near the target) + check potential. */
  private rushBonusWhite(): number {
    if (!this.cfg.rush) return 0;
    const { target } = this.cfg.rush;
    const cw = this.rushCounts.w;
    const cb = this.rushCounts.b;
    const prog = Math.max(cw, cb) / target;
    let bonus = (cw - cb) * (25 + 110 * prog * prog);
    // check potential: checking-capable pieces each side carries
    const pot = { w: 0, b: 0 };
    const wts: Partial<Record<string, number>> = { q: 3, r: 2, b: 1, n: 1 };
    for (const row of this.chess.board())
      for (const p of row) if (p && wts[p.type]) pot[p.color as Color] += wts[p.type]!;
    bonus += (pot.w - pot.b) * (4 + 10 * prog);
    return bonus;
  }

  private staticEval(): number {
    const s = evaluate(this.chess, this.cfg.level) + this.rushBonusWhite();
    return this.chess.turn() === 'w' ? s : -s;
  }

  private order(moves: Move[], ply: number, ttMove?: string): Move[] {
    const ks = this.cfg.killers ? this.killers[ply] ?? [] : [];
    const scored = moves.map((m) => {
      let s = 0;
      if (ttMove && key(m) === ttMove) s += 1_000_000;
      if (m.captured) s += 10_000 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
      if (m.promotion) s += 9_000 + PIECE_VALUE[m.promotion];
      if (!m.captured && ks.includes(key(m))) s += 5_000;
      if (m.san.endsWith('+')) s += 50;
      return { m, s };
    });
    scored.sort((a, b) => b.s - a.s);
    return scored.map((x) => x.m);
  }

  private make(m: Move) {
    this.chess.move({ from: m.from, to: m.to, promotion: m.promotion });
  }

  private timeUp(): boolean {
    if ((++this.nodes & 127) === 0 && Date.now() > this.deadline) this.stopped = true;
    return this.stopped;
  }

  quiesce(alpha: number, beta: number, qd: number): number {
    if (this.timeUp()) return 0;
    const stand = this.staticEval();
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (qd <= 0) return alpha;
    const moves = this.chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion);
    for (const m of this.order(moves, 0)) {
      const mover = this.chess.turn();
      this.make(m);
      const inc = this.rushAfterMake(m, mover);
      const score = this.rushWon(mover) ? MATE : -this.quiesce(-beta, -alpha, qd - 1);
      if (inc) this.rushCounts[mover]--;
      this.chess.undo();
      if (this.stopped) return 0;
      if (score >= beta) return score;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  negamax(depth: number, alpha: number, beta: number, ply: number): number {
    if (this.timeUp()) return 0;
    const chess = this.chess;
    if (chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) return 0;
    const alpha0 = alpha;
    let ttMove: string | undefined;
    let hash = '';
    if (this.cfg.useTT) {
      hash = chess.hash() + (this.cfg.rush ? `|${this.rushCounts.w},${this.rushCounts.b}` : '');
      const e = this.tt.get(hash);
      if (e) {
        ttMove = e.move;
        if (e.depth >= depth) {
          if (e.flag === 0) return e.score;
          if (e.flag === 1) alpha = Math.max(alpha, e.score);
          else beta = Math.min(beta, e.score);
          if (alpha >= beta) return e.score;
        }
      }
    }
    const moves = chess.moves({ verbose: true });
    if (moves.length === 0) return chess.isCheck() ? -MATE + ply : 0;
    if (depth <= 0) return this.cfg.quiescence ? this.quiesce(alpha, beta, 6) : this.staticEval();

    let best = -INF;
    let bestMove: Move | undefined;
    const mover = chess.turn();
    for (const m of this.order(moves, ply, ttMove)) {
      this.make(m);
      const inc = this.rushAfterMake(m, mover);
      const score = this.rushWon(mover) ? MATE - ply : -this.negamax(depth - 1, -beta, -alpha, ply + 1);
      if (inc) this.rushCounts[mover]--;
      chess.undo();
      if (this.stopped) return 0;
      if (score > best) {
        best = score;
        bestMove = m;
      }
      if (score > alpha) alpha = score;
      if (alpha >= beta) {
        if (this.cfg.killers && !m.captured) {
          const ks = (this.killers[ply] ??= []);
          if (!ks.includes(key(m))) ks.unshift(key(m));
          ks.length = Math.min(ks.length, 2);
        }
        break;
      }
    }
    if (this.cfg.useTT && bestMove) {
      const flag = best <= alpha0 ? 2 : best >= beta ? 1 : 0;
      this.tt.set(hash, { depth, score: best, flag, move: key(bestMove) });
      if (this.tt.size > 200_000) this.tt.clear();
    }
    return best;
  }

  /** Iterative deepening over the (possibly constrained) root move list. */
  run(rootInputs: MoveInput[] | null): { move: MoveInput; score: number; depth: number } | null {
    const all = this.chess.moves({ verbose: true });
    let root = rootInputs
      ? all.filter((m) => rootInputs.some((r) => r.from === m.from && r.to === m.to && (!m.promotion || (r.promotion ?? 'q') === m.promotion)))
      : all;
    if (root.length === 0) return null;
    if (root.length === 1) {
      const m = root[0];
      return { move: { from: m.from, to: m.to, promotion: m.promotion as PT | undefined }, score: 0, depth: 0 };
    }
    let result: { move: Move; score: number; depth: number; cands: { m: Move; s: number }[] } | null = null;
    for (let depth = 1; depth <= this.cfg.maxDepth; depth++) {
      let alpha = -INF;
      const scores: { m: Move; s: number }[] = [];
      let completed = true;
      const rootMover = this.chess.turn();
      for (const m of root) {
        this.make(m);
        const inc = this.rushAfterMake(m, rootMover);
        const lo = Math.max(-INF, alpha - this.cfg.margin);
        const score = this.rushWon(rootMover) ? MATE - 1 : -this.negamax(depth - 1, -INF, -lo, 1);
        if (inc) this.rushCounts[rootMover]--;
        this.chess.undo();
        if (this.stopped) {
          completed = false;
          break;
        }
        scores.push({ m, s: score });
        if (score > alpha) alpha = score;
      }
      if (!completed) {
        if (!result) {
          // not even depth 1 finished: fall back to the best seen so far
          const sofar = scores.sort((a, b) => b.s - a.s)[0];
          result = { move: sofar?.m ?? root[0], score: sofar?.s ?? 0, depth: 0, cands: [] };
        }
        break;
      }
      scores.sort((a, b) => b.s - a.s);
      result = { move: scores[0].m, score: scores[0].s, depth, cands: scores };
      root = scores.map((x) => x.m); // best first next iteration
      if (Math.abs(scores[0].s) > MATE - 100) break; // forced mate found
      if (Date.now() > this.deadline) break;
    }
    if (!result) return null;
    let pick = result.move;
    if (this.cfg.margin > 0 && result.cands.length > 1) {
      const top = result.cands.filter((c) => c.s >= result.score - this.cfg.margin && Math.abs(c.s) < MATE - 100);
      if (top.length) pick = top[Math.floor(Math.random() * top.length)].m;
    }
    return { move: { from: pick.from, to: pick.to, promotion: pick.promotion as PT | undefined }, score: result.score, depth: result.depth };
  }
}

const TIERS: Record<'advanced' | 'super' | 'ultimate', SearchConfig> = {
  advanced: { maxDepth: 2, timeMs: 4000, quiescence: false, useTT: false, killers: false, level: 'basic', margin: 0 },
  super: { maxDepth: 4, timeMs: 2000, quiescence: true, useTT: false, killers: false, level: 'strong', margin: 0 },
  ultimate: { maxDepth: 12, timeMs: 1500, quiescence: true, useTT: true, killers: true, level: 'full', margin: 8 },
};

/** Score (from the point of view of the side to move in `fen`) of the best reply, optionally restricted. */
function searchScore(fen: string, root: MoveInput[] | null, cfg: SearchConfig): number {
  const s = new Searcher(fen, cfg);
  const r = s.run(root);
  if (!r) {
    const c = new Chess(fen);
    return c.isCheckmate() ? -MATE : 0;
  }
  // single-root shortcut returns score 0: evaluate statically in that case
  if (r.depth === 0 && root && root.length === 1) {
    const c = new Chess(fen);
    c.move({ from: r.move.from, to: r.move.to, promotion: r.move.promotion });
    const st = evaluate(c, cfg.level);
    return c.turn() === 'w' ? -st : st; // from mover's view
  }
  return r.score;
}

/** Cheap per-choice search config for tiers when evaluating card choices. */
function choiceConfig(d: Difficulty, budgetMs: number): SearchConfig | null {
  switch (d) {
    case 'advanced':
      return { ...TIERS.advanced, maxDepth: 1, timeMs: 1500 };
    case 'super':
      return { ...TIERS.super, maxDepth: 2, timeMs: Math.min(400, budgetMs) };
    case 'ultimate':
      return { ...TIERS.ultimate, maxDepth: 4, timeMs: Math.max(60, Math.min(300, budgetMs)), margin: 0 };
    default:
      return null;
  }
}

const rand = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

const toInput = (m: Move): MoveInput => ({ from: m.from, to: m.to, promotion: m.promotion as PT | undefined });

/* ================================================================== */
/* Public API                                                          */
/* ================================================================== */

/* ================================================================== */
/* Royal Queen variant AI                                              */
/* ================================================================== */

export interface VariantContext {
  turn: Color;
  /** square of the side-to-move's royal queen */
  royalSquare: string | null;
  exposureCounter: { w: number; b: number };
  isExposed: { w: boolean; b: boolean };
  checkCount: number;
  /** three-check win enabled for this game */
  threeCheck: boolean;
  /** Mono-Army context (present only in mono games): drafted armies, castling, promotions */
  mono?: {
    army: { w: Partial<Record<PT, number>>; b: Partial<Record<PT, number>> };
    castling: { w: { kingside: boolean; queenside: boolean }; b: { kingside: boolean; queenside: boolean } };
    promotions: { w: PT[]; b: PT[] };
  };
  /** Three-Check context (present only in rush games) */
  rush?: {
    targetCheckCount: number;
    /** per-color tallies (player = side to move is `turn`) */
    checkCount: { w: number; b: number };
    playerCheckCount: number;
    aiCheckCount: number;
  };
  /** Crazyhouse context (present only in crazyhouse games) */
  crazy?: {
    reserves: { w: PT[]; b: PT[] };
    castling: string;
    halfmove: number;
  };
  /** Fog of War context (present only in fog games): true board + side-to-move visibility */
  fog?: {
    fullFen: string;
    visibility: string[];
    enemyKingVisible: boolean;
  };
  /** Progressive / Marseillais context (present only in progressive games) */
  prog?: {
    currentN: number;
    movesRemaining: number;
    passingThrough: boolean;
    opponentNextN: number;
  };
  /** Racing Kings context (present only in racing games): both kings + finish distances */
  racing?: {
    whiteKing: string | null;
    blackKing: string | null;
    distW: number;
    distB: number;
  };
}

export function buildVariantContext(state: GameState): VariantContext {
  const royal = state.royal ?? createRoyalState(state.fen);
  const turn = turnOf(state.fen);
  return {
    turn,
    royalSquare: queenSquare(state.fen, turn),
    exposureCounter: { ...royal.exposureCounter },
    isExposed: { w: isExposed(royal, 'w'), b: isExposed(royal, 'b') },
    checkCount: royal.checkCount,
    threeCheck: threeCheckOn(state),
    mono: isMono(state) && state.mono
      ? {
          army: state.mono.army,
          castling: { w: isCastlingAvailable(state, 'w'), b: isCastlingAvailable(state, 'b') },
          promotions: { w: allowedPromotions(state, 'w'), b: allowedPromotions(state, 'b') },
        }
      : undefined,
    rush: isRush(state) && state.rush
      ? {
          targetCheckCount: state.rush.target,
          checkCount: { ...state.rush.checkCount },
          playerCheckCount: state.rush.checkCount[turn],
          aiCheckCount: state.rush.checkCount[other(turn)],
        }
      : undefined,
    crazy: isCrazy(state) && state.crazy
      ? {
          reserves: { w: [...state.crazy.reserve.w], b: [...state.crazy.reserve.b] },
          castling: parseFen(state.fen).castling,
          halfmove: parseFen(state.fen).half,
        }
      : undefined,
    fog: isFog(state)
      ? {
          fullFen: state.fen,
          visibility: [...computeVisibility(state, turn)],
          enemyKingVisible: visibleEnemyPieces(state, turn).some((e) => e.piece === 'k'),
        }
      : undefined,
    prog: isProg(state) && state.prog
      ? {
          currentN: state.prog.turnN,
          movesRemaining: state.prog.movesRemaining,
          passingThrough: state.prog.passingThrough,
          opponentNextN: turnNForIndex(state.prog.submode, state.prog.turnIndex + 1),
        }
      : undefined,
    racing: isRacing(state)
      ? {
          whiteKing: kingSquare(state.fen, 'w'),
          blackKing: kingSquare(state.fen, 'b'),
          distW: distanceToFinish(state, 'w'),
          distB: distanceToFinish(state, 'b'),
        }
      : undefined,
  };
}

const ROYAL_VALUES: Record<PT, number> = { q: 100000, k: 350, r: 500, b: 330, n: 320, p: 100 };
const ROYAL_MATE = 1_000_000;

/** Royal Queen evaluation from White's point of view. */
export function evaluateRoyal(state: GameState): number {
  const royal: RoyalState = state.royal ?? createRoyalState(state.fen);
  const { grid } = parseFen(state.fen);
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (!cell) continue;
      const color: Color = cell === cell.toUpperCase() ? 'w' : 'b';
      const type = cell.toLowerCase() as PT;
      const sign = color === 'w' ? 1 : -1;
      const idx = color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const pst = type === 'k' ? PST.k[idx] * 0.2 : PST[type][idx];
      score += sign * (ROYAL_VALUES[type] + pst);
    }
  }
  const wq = queenSquare(state.fen, 'w');
  const bq = queenSquare(state.fen, 'b');
  // giving check forces a reply; when the three-check win is on it also
  // advances the count toward an immediate win
  const checkBonus = threeCheckOn(state) ? 60 + royal.checkCount * 70 : 25;
  if (wq && queenInCheck(state.fen, 'w')) score -= checkBonus;
  if (bq && queenInCheck(state.fen, 'b')) score += checkBonus;
  // exposure clock: approaching Exposed is bad for the owner, good for the hunter
  score -= royal.exposureCounter.w * 18 + (isExposed(royal, 'w') ? 240 : 0);
  score += royal.exposureCounter.b * 18 + (isExposed(royal, 'b') ? 240 : 0);
  // fresh squares available to roam to
  score += freshQueenSquares(state, 'w').length * 4 - freshQueenSquares(state, 'b').length * 4;
  // a queen pinned near the edge/corner runs out of fresh squares sooner
  const edge = (sq: string | null) => (!sq ? 0 : sq[0] === 'a' || sq[0] === 'h' || sq[1] === '1' || sq[1] === '8' ? (sq[0] === 'a' || sq[0] === 'h') && (sq[1] === '1' || sq[1] === '8') ? 2 : 1 : 0);
  score -= edge(wq) * 18;
  score += edge(bq) * 18;
  return score;
}

interface RoyalSearchCtx {
  deadline: number;
  stopped: boolean;
  nodes: number;
  tt: Map<string, { depth: number; score: number }>;
}

const royalKey = (s: GameState) => {
  const r = s.royal;
  return `${s.fen}|${r?.exposureCounter.w ?? 0},${r?.exposureCounter.b ?? 0}|${r?.checkCount ?? 0}|${r?.queenHistory.w.join('.')}|${r?.queenHistory.b.join('.')}`;
};

/** Successor for search: cards/constraint are consumed by the move itself; normalize to a bare move state. */
function royalSuccessor(state: GameState, m: MoveInput): GameState | null {
  const ns = applyRoyalMove(state, m);
  if (!ns) return null;
  return { ...ns, mode: 'move', drawer: null, drawn: null, drawnNullified: false, constraint: null };
}

function royalOrder(moves: ReturnType<typeof getLegalMoves>): ReturnType<typeof getLegalMoves> {
  const score = (m: ReturnType<typeof getLegalMoves>[number]) => {
    let s = 0;
    if (m.captured === 'q') s += 1_000_000;
    else if (m.captured) s += 10_000 + 10 * ROYAL_VALUES[m.captured as PT];
    if (m.promotion) s += 9_000;
    if (m.san.includes('+')) s += 400;
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}

function searchRoyal(state: GameState, depth: number, alpha: number, beta: number, ply: number, ctx: RoyalSearchCtx): number {
  if (ctx.stopped) return 0;
  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
    ctx.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? ROYAL_MATE - ply : -(ROYAL_MATE - ply);
  }
  const inCheckNow = queenInCheck(state.fen, turn);
  if (depth <= 0 && !inCheckNow) {
    const s = evaluateRoyal(state);
    return turn === 'w' ? s : -s;
  }
  const effDepth = depth <= 0 ? 1 : depth;
  const key = royalKey(state);
  const hit = ctx.tt.get(key);
  if (hit && hit.depth >= effDepth) return hit.score;
  const moves = royalOrder(getLegalMoves(state));
  if (!moves.length) return 0;
  let best = -Infinity;
  for (const m of moves) {
    const ns = royalSuccessor(state, { from: m.from, to: m.to, promotion: m.promotion as PT | undefined });
    if (!ns) continue;
    const sc = -searchRoyal(ns, effDepth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx.stopped && Number.isFinite(best)) ctx.tt.set(key, { depth: effDepth, score: best });
  return best;
}

function getAIMoveRoyal(state: GameState, difficulty: Difficulty, _ctx?: VariantContext): MoveInput {
  const moves = getLegalMoves(state);
  if (moves.length === 0) throw new Error('no legal moves');
  if (moves.length === 1) return toInput(moves[0]);
  const inputs = moves.map(toInput);
  if (difficulty === 'easy') {
    if (Math.random() < 0.9) return rand(inputs);
    let best = inputs[0];
    let bestScore = -Infinity;
    const me = turnOf(state.fen);
    for (const mv of inputs) {
      const ns = royalSuccessor(state, mv);
      if (!ns) continue;
      const sc = ns.result?.winner === me ? ROYAL_MATE : evaluateRoyal(ns) * (me === 'w' ? 1 : -1);
      if (sc > bestScore) {
        bestScore = sc;
        best = mv;
      }
    }
    return best;
  }
  const cfg =
    difficulty === 'medium'
      ? { maxDepth: 1, timeMs: 800, margin: 0 }
      : difficulty === 'advanced'
        ? { maxDepth: 2, timeMs: 2000, margin: 0 }
        : difficulty === 'super'
          ? { maxDepth: 4, timeMs: 2000, margin: 0 }
          : { maxDepth: 6, timeMs: 1500, margin: 8 };
  const searchCtx: RoyalSearchCtx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: new Map() };
  let bestMove: MoveInput | null = null;
  let bestScores: { m: MoveInput; s: number }[] = [];
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores: { m: MoveInput; s: number }[] = [];
    let completed = true;
    for (const m of royalOrder(moves)) {
      const mv = toInput(m);
      const ns = royalSuccessor(state, mv);
      if (!ns) continue;
      const sc = -searchRoyal(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, searchCtx);
      if (searchCtx.stopped) {
        completed = false;
        break;
      }
      scores.push({ m: mv, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    bestScores = scores;
    bestMove = scores[0].m;
    if (Math.abs(scores[0].s) > ROYAL_MATE - 1000) break;
    if (Date.now() > searchCtx.deadline) break;
  }
  if (!bestMove) return rand(inputs);
  if (cfg.margin > 0 && bestScores.length > 1) {
    const pool = bestScores.filter((x) => x.s >= bestScores[0].s - cfg.margin && Math.abs(x.s) < ROYAL_MATE - 1000);
    if (pool.length) return rand(pool).m;
  }
  return bestMove;
}

/** Best achievable eval (drawer POV) for the opponent after they play each candidate move; opponent maximizes their own POV. */
function opponentBestAfter(state: GameState, candidates: MoveInput[], drawer: Color): number {
  let bestForDrawer = Infinity;
  for (const mv of candidates) {
    const ns = royalSuccessor(state, mv);
    if (!ns) continue;
    let drawerScore: number;
    if (ns.result?.winner === drawer) drawerScore = ROYAL_MATE;
    else if (ns.result?.winner) drawerScore = -ROYAL_MATE;
    else drawerScore = evaluateRoyal(ns) * (drawer === 'w' ? 1 : -1);
    if (drawerScore < bestForDrawer) bestForDrawer = drawerScore;
  }
  return bestForDrawer;
}

function chooseCardChoiceRoyal(state: GameState, card: Card, difficulty: Difficulty): CardChoice {
  const drawer = state.drawer as Color;
  const opp = other(drawer);
  const oppMoves = getLegalMoves({ ...state, constraint: null });
  if (card.kind === 'wild') {
    const types = ALL_TYPES.filter((t) => oppMoves.some((m) => m.piece === t));
    if (!types.length) return { pieceType: 'p' };
    if (difficulty === 'easy') return { pieceType: rand(types) };
    let best: PT = types[0];
    let bestScore = Infinity;
    const oppQueenInCheck = queenInCheck(state.fen, opp);
    for (const t of types) {
      const cands = oppMoves.filter((m) => m.piece === t).map(toInput);
      let sc = opponentBestAfter(state, cands, drawer);
      // forcing the queen herself is valuable when every queen move wastes freshness
      if (t === 'q') {
        const hist = (state.royal ?? createRoyalState(state.fen)).queenHistory[opp];
        const allStale = cands.every((m) => hist.includes(m.to));
        if (allStale || oppQueenInCheck) sc -= difficulty === 'medium' ? 40 : 150;
      }
      if (sc < bestScore) {
        bestScore = sc;
        best = t;
      }
    }
    return { pieceType: best };
  }
  if (card.kind === 'color') {
    const byColor = (['light', 'dark'] as const).filter((col) => oppMoves.some((m) => squareColor(m.from) === col));
    if (!byColor.length) return { squareColor: 'light' };
    if (difficulty === 'easy') return { squareColor: rand(byColor) };
    let best: 'light' | 'dark' = byColor[0];
    let bestScore = Infinity;
    for (const col of byColor) {
      const cands = oppMoves.filter((m) => squareColor(m.from) === col).map(toInput);
      const sc = opponentBestAfter(state, cands, drawer);
      if (sc < bestScore) {
        bestScore = sc;
        best = col;
      }
    }
    return { squareColor: best };
  }
  if (card.kind === 'swap') {
    const swaps = legalSwaps(state.fen, drawer, state);
    if (!swaps.length) return {};
    if (difficulty === 'easy') return { swap: rand(swaps) };
    let best = swaps[0];
    let bestScore = -Infinity;
    for (const pair of swaps) {
      const r = swapResultRoyal(state, pair[0], pair[1], drawer);
      if (!r) continue;
      const qs: Partial<Record<Color, string>> = {};
      (['w', 'b'] as Color[]).forEach((col) => {
        const q = queenSquare(r.fen, col);
        if (q) qs[col] = q;
      });
      const ns = afterSwap({ ...state, fen: r.fen }, drawer, r.changedQueens, qs);
      const sc = ns.result?.winner === drawer ? ROYAL_MATE : evaluateRoyal(ns) * (drawer === 'w' ? 1 : -1);
      if (sc > bestScore) {
        bestScore = sc;
        best = pair;
      }
    }
    return { swap: best };
  }
  return {};
}

function choosePlacementRoyal(state: GameState, difficulty: Difficulty): { type: PT; square: string } {
  const player = turnOf(state.fen);
  const kind = state.pending[player]!;
  const opts = placementOptions(state.fen, player, kind, state);
  const flat = opts.flatMap((o) => o.squares.map((square) => ({ type: o.type, square })));
  if (difficulty === 'easy') return rand(flat);
  let best = flat[0];
  let bestScore = -Infinity;
  for (const c of flat) {
    const ns = applyRoyalPlacement({ ...state, mode: 'placement' }, c.type, c.square);
    if (!ns) continue;
    const sc = evaluateRoyal(ns) * (player === 'w' ? 1 : -1);
    if (sc > bestScore) {
      bestScore = sc;
      best = c;
    }
  }
  return best;
}

/* ================================================================== */
/* Crazyhouse variant AI                                               */
/* ================================================================== */

const CRAZY_MATE = 1_000_000;
/** A reserve piece is worth ~70% of its board value: deployable at will, but not yet on the board. */
const RESERVE_FACTOR = 0.7;
const DROP_POTENTIAL: Partial<Record<PT, number>> = { q: 30, r: 16, b: 12, n: 12, p: 8 };

/** Crazyhouse evaluation from White's point of view: board eval + reserve value + drop potential + castling + king safety. */
export function evaluateCrazy(state: GameState, level: EvalLevel = 'strong'): number {
  const chess = tryLoad(state.fen);
  if (!chess) return 0;
  let score = evaluate(chess, level);
  const reserve = state.crazy?.reserve ?? { w: [], b: [] };
  let reserveScore = 0;
  for (const t of reserve.w) reserveScore += PIECE_VALUE[t] * RESERVE_FACTOR;
  for (const t of reserve.b) reserveScore -= PIECE_VALUE[t] * RESERVE_FACTOR;
  score += reserveScore;
  // Drop potential: a held piece that has somewhere legal to land is worth a little extra.
  const { grid } = parseFen(state.fen);
  const empties: string[] = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (!grid[r][c]) empties.push(rcName(r, c));
  const potential = (pieces: PT[]): number => {
    let bonus = 0;
    for (const t of new Set(pieces)) {
      const hasSquare = empties.some((sq) => t !== 'p' || pawnDropAllowed(sq));
      if (hasSquare) bonus += DROP_POTENTIAL[t] ?? 0;
    }
    return bonus;
  };
  score += potential(reserve.w) - potential(reserve.b);
  // Castling rights.
  const cast = parseFen(state.fen).castling;
  if (cast !== '-') {
    for (const ch of cast) score += ch === ch.toUpperCase() ? 14 : -14;
  }
  // King safety, weighted up: drop-checks and drop-mates are hard to see coming.
  const probe = (color: Color): boolean => {
    const parts = state.fen.split(' ');
    parts[1] = color;
    const c = tryLoad(parts.join(' '));
    return !!c && c.isCheck();
  };
  if (probe('w')) score -= 50;
  if (probe('b')) score += 50;
  return score;
}

const rcName = (r: number, c: number): string => `${'abcdefgh'[c]}${8 - r}`;

const toAnyMove = (m: CrazyLegalMove): AnyMoveInput =>
  m.type === 'drop' ? { drop: m.piece, to: m.to } : { from: m.from, to: m.to, promotion: m.promotion };

/** Successor for search: normalized bare move state (no cards in Crazyhouse). */
function crazySuccessor(state: GameState, m: CrazyLegalMove): GameState | null {
  const ns = m.type === 'drop' ? applyDrop(state, { drop: m.piece, to: m.to }) : applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });
  if (!ns) return null;
  return { ...ns, mode: 'move', drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };
}

function crazyOrder(moves: CrazyLegalMove[]): CrazyLegalMove[] {
  const score = (m: CrazyLegalMove): number => {
    let s = 0;
    if (m.type === 'move') {
      if (m.captured) s += 10_000 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
      if (m.promotion) s += 9_000 + PIECE_VALUE[m.promotion];
    } else {
      // Drops: prefer dropping valuable pieces, central squares first.
      s += 2_000 + PIECE_VALUE[m.piece] * 0.7;
      const file = 'abcdefgh'.indexOf(m.to[0]);
      const rank = Number(m.to[1]);
      s += (rank >= 3 && rank <= 6 ? 60 : 0) + (file >= 2 && file <= 5 ? 40 : 0);
    }
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}

/**
 * Drop filter for deeper plies (the root keeps every drop): a drop survives
 * pruning only if it gives check, answers a check, attacks a piece worth
 * 300+, or advances a dropped pawn to its seventh/second rank. This keeps
 * the huge drops × empty-squares branching factor tractable.
 */
function dropUseful(state: GameState, ns: GameState, m: CrazyLegalMove): boolean {
  if (m.type !== 'drop') return true;
  const mover = turnOf(state.fen);
  if (ns.result?.winner === mover) return true;
  const after = tryLoad(ns.fen);
  if (after?.isCheck()) return true; // gives check (or mate, handled above)
  if (inCheck(state.fen)) return true; // answering check: any legal drop blocks or covers
  if (m.piece === 'p' && (mover === 'w' ? m.to[1] === '7' : m.to[1] === '2')) return true;
  // Attacks a high-value piece from the drop square?
  const parts = ns.fen.split(' ');
  parts[1] = mover;
  const probe = tryLoad(parts.join(' '));
  if (probe) {
    for (const pm of probe.moves({ verbose: true })) {
      if (pm.from === m.to && pm.captured && PIECE_VALUE[pm.captured as PT] >= 300) return true;
    }
  }
  return false;
}

interface CrazySearchCtx {
  deadline: number;
  stopped: boolean;
  nodes: number;
  tt: Map<string, { depth: number; score: number }>;
  level: EvalLevel;
  prune: boolean;
}

function searchCrazy(state: GameState, depth: number, alpha: number, beta: number, ply: number, ctx: CrazySearchCtx): number {
  if (ctx.stopped) return 0;
  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
    ctx.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? CRAZY_MATE - ply : -(CRAZY_MATE - ply);
  }
  if (depth <= 0) {
    const s = evaluateCrazy(state, ctx.level);
    return turn === 'w' ? s : -s;
  }
  const key = crazyPositionKey(state);
  const hit = ctx.tt.get(key);
  if (hit && hit.depth >= depth) return hit.score;
  const moves = crazyOrder(crazyLegalMoves(state));
  if (!moves.length) return inCheck(state.fen) ? -CRAZY_MATE + ply : 0;
  let best = -Infinity;
  for (const m of moves) {
    const ns = crazySuccessor(state, m);
    if (!ns) continue;
    if (ctx.prune && ply >= 1 && m.type === 'drop' && !dropUseful(state, ns, m)) continue;
    const sc = -searchCrazy(ns, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx.stopped && Number.isFinite(best)) {
    ctx.tt.set(key, { depth, score: best });
    if (ctx.tt.size > 200_000) ctx.tt.clear();
  }
  return best;
}

/** Depth-1 greedy for Medium (and Easy's occasional good move): material+reserve eval, mate huge, checking moves bonused. */
function greedyCrazy(state: GameState, moves: CrazyLegalMove[]): AnyMoveInput {
  const me = turnOf(state.fen);
  let bestScore = -Infinity;
  let best: CrazyLegalMove[] = [];
  for (const m of moves) {
    const ns = crazySuccessor(state, m);
    if (!ns) continue;
    let s: number;
    if (ns.result?.winner === me) s = CRAZY_MATE;
    else if (ns.result?.winner) s = -CRAZY_MATE;
    else {
      s = evaluateCrazy(ns, 'basic') * (me === 'w' ? 1 : -1);
      const c = tryLoad(ns.fen);
      if (c?.isCheck()) s += 150; // drop-checks and checking moves are prized
    }
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  return toAnyMove(rand(best.length ? best : moves));
}

function getAIMoveCrazy(state: GameState, difficulty: Difficulty): AnyMoveInput {
  const moves = crazyLegalMoves(state);
  if (moves.length === 0) throw new Error('no legal moves');
  if (moves.length === 1) return toAnyMove(moves[0]);
  if (difficulty === 'easy') {
    if (Math.random() < 0.9) return toAnyMove(rand(moves));
    return greedyCrazy(state, moves);
  }
  if (difficulty === 'medium') return greedyCrazy(state, moves);
  // Ultimate is capped at depth 4 (not 5): the drops × empty-squares
  // branching factor makes depth 5 blow the ~1.5s budget; TT + drop
  // pruning carry the strength instead.
  const cfg =
    difficulty === 'advanced'
      ? { maxDepth: 2, timeMs: 2000, level: 'basic' as EvalLevel, prune: false }
      : difficulty === 'super'
        ? { maxDepth: 3, timeMs: 2000, level: 'strong' as EvalLevel, prune: true }
        : { maxDepth: 4, timeMs: 1500, level: 'full' as EvalLevel, prune: true };
  const ctx: CrazySearchCtx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: new Map(), level: cfg.level, prune: cfg.prune };
  const ordered = crazyOrder(moves);
  let bestMove: AnyMoveInput | null = null;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores: { m: CrazyLegalMove; s: number }[] = [];
    let completed = true;
    for (const m of ordered) {
      const ns = crazySuccessor(state, m);
      if (!ns) continue;
      const sc = ns.result?.winner === turnOf(state.fen) ? CRAZY_MATE - 1 : -searchCrazy(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx);
      if (ctx.stopped) {
        completed = false;
        break;
      }
      scores.push({ m, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    bestMove = toAnyMove(scores[0].m);
    ordered.length = 0;
    ordered.push(...scores.map((x) => x.m));
    if (Math.abs(scores[0].s) > CRAZY_MATE - 1000) break;
    if (Date.now() > ctx.deadline) break;
  }
  return bestMove ?? greedyCrazy(state, moves);
}

/* ================================================================== */
/* Fog of War variant AI (full-information by default)                 */
/* ================================================================== */

const FOG_MATE = 1_000_000;

const chebyshev = (a: string, b: string): number => {
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  return Math.max(Math.abs(r1 - r2), Math.abs(c1 - c2));
};

/** Fog evaluation from White's POV: standard board eval (no check/mate terms exist) + king hunt + king safety + visibility asymmetry. */
export function evaluateFog(state: GameState, level: EvalLevel = 'strong'): number {
  const chess = tryLoad(state.fen);
  let score: number;
  if (chess) {
    score = evaluate(chess, level);
  } else {
    // Fallback (e.g. a king already missing): plain material from the grid.
    score = 0;
    const { grid } = parseFen(state.fen);
    for (const row of grid)
      for (const ch of row) {
        if (!ch) continue;
        const v = PIECE_VALUE[ch.toLowerCase() as PT];
        score += ch === ch.toUpperCase() ? v : -v;
      }
  }
  const wk = kingSquare(state.fen, 'w');
  const bk = kingSquare(state.fen, 'b');
  if (!wk || !bk) return score;
  const { grid } = parseFen(state.fen);
  let wSeeBk = 0;
  let bSeeWk = 0;
  let wSeeWk = 0;
  let bSeeBk = 0;
  let minDistW = 99;
  let minDistB = 99;
  const visW = new Set<string>();
  const visB = new Set<string>();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const color: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      const sq = rcToSq(r, c);
      const range = pieceRangeOnGrid(grid, sq);
      if (color === 'w') {
        range.forEach((s) => visW.add(s));
        visW.add(sq);
        if (range.has(bk)) wSeeBk++;
        if (range.has(wk)) wSeeWk++;
        minDistW = Math.min(minDistW, chebyshev(sq, bk));
      } else {
        range.forEach((s) => visB.add(s));
        visB.add(sq);
        if (range.has(wk)) bSeeWk++;
        if (range.has(bk)) bSeeBk++;
        minDistB = Math.min(minDistB, chebyshev(sq, wk));
      }
    }
  }
  // King hunt: see the enemy king, and get pieces close to it.
  score += 22 * wSeeBk - 6 * Math.min(minDistW, 14);
  score -= 22 * bSeeWk - 6 * Math.min(minDistB, 14);
  // King safety margin: own pieces covering the king help; enemy pieces seeing it hurt.
  score += 14 * wSeeWk - 14 * bSeeBk;
  // Visibility asymmetry: prefer seeing more of the enemy than they see of us.
  score += (visW.size - visB.size) * 1.5;
  // Imminent capture: the side to move can take the enemy king next ply.
  const turn = turnOf(state.fen);
  if (turn === 'w' && wSeeBk > 0) score += 140;
  if (turn === 'b' && bSeeWk > 0) score -= 140;
  return score;
}

function fogSuccessor(state: GameState, m: FogMove): GameState | null {
  const ns = applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });
  if (!ns) return null;
  return { ...ns, mode: 'move', drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };
}

function fogOrder(state: GameState, moves: FogMove[]): FogMove[] {
  const enemyKing = kingSquare(state.fen, other(turnOf(state.fen)));
  const score = (m: FogMove): number => {
    let s = 0;
    if (m.captured === 'k') s += 10_000_000;
    else if (m.captured) s += 10_000 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
    if (m.promotion) s += 9_000 + PIECE_VALUE[m.promotion];
    if (enemyKing) s += Math.max(0, chebyshev(m.from, enemyKing) - chebyshev(m.to, enemyKing)) * 20;
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}

interface FogSearchCtx {
  deadline: number;
  stopped: boolean;
  nodes: number;
  tt: Map<string, { depth: number; score: number }>;
  level: EvalLevel;
}

function searchFog(state: GameState, depth: number, alpha: number, beta: number, ply: number, ctx: FogSearchCtx): number {
  if (ctx.stopped) return 0;
  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
    ctx.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? FOG_MATE - ply : -(FOG_MATE - ply);
  }
  if (depth <= 0) {
    const s = evaluateFog(state, ctx.level);
    return turn === 'w' ? s : -s;
  }
  const key = fogPositionKey(state);
  const hit = ctx.tt.get(key);
  if (hit && hit.depth >= depth) return hit.score;
  const moves = fogOrder(state, fogLegalMoves(state));
  if (!moves.length) return 0; // stalemate (applyFogMove normally sets the result already)
  let best = -Infinity;
  for (const m of moves) {
    const ns = fogSuccessor(state, m);
    if (!ns) continue;
    const sc = -searchFog(ns, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx.stopped && Number.isFinite(best)) {
    ctx.tt.set(key, { depth, score: best });
    if (ctx.tt.size > 200_000) ctx.tt.clear();
  }
  return best;
}

/** Depth-1 greedy for Medium (and Easy's occasional good move): king capture first, then Fog eval. */
function greedyFog(state: GameState, moves: FogMove[]): MoveInput {
  const me = turnOf(state.fen);
  let bestScore = -Infinity;
  let best: FogMove[] = [];
  for (const m of moves) {
    const ns = fogSuccessor(state, m);
    if (!ns) continue;
    let s: number;
    if (ns.result?.winner === me) s = FOG_MATE;
    else if (ns.result?.winner) s = -FOG_MATE;
    else s = evaluateFog(ns, 'basic') * (me === 'w' ? 1 : -1);
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  const pick = rand(best.length ? best : moves);
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}

function getAIMoveFog(state: GameState, difficulty: Difficulty): MoveInput {
  const moves = fogLegalMoves(state);
  if (moves.length === 0) throw new Error('no legal moves');
  // Every tier takes a legal king capture immediately (full-information AI).
  const kingCap = moves.find((m) => m.captured === 'k');
  if (kingCap) return { from: kingCap.from, to: kingCap.to, promotion: kingCap.promotion };
  if (moves.length === 1) {
    const m = moves[0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }
  if (difficulty === 'easy') {
    // Cheap partial-info stand-in: mostly random (no systematic hunting), occasionally greedy.
    if (Math.random() < 0.9) {
      const m = rand(moves);
      return { from: m.from, to: m.to, promotion: m.promotion };
    }
    return greedyFog(state, moves);
  }
  if (difficulty === 'medium') return greedyFog(state, moves);
  const cfg =
    difficulty === 'advanced'
      ? { maxDepth: 2, timeMs: 2000, level: 'basic' as EvalLevel }
      : difficulty === 'super'
        ? { maxDepth: 4, timeMs: 2000, level: 'strong' as EvalLevel }
        : { maxDepth: 6, timeMs: 1500, level: 'full' as EvalLevel };
  const ctx: FogSearchCtx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: new Map(), level: cfg.level };
  const ordered = fogOrder(state, moves);
  const me = turnOf(state.fen);
  let bestMove: MoveInput | null = null;
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores: { m: FogMove; s: number }[] = [];
    let completed = true;
    for (const m of ordered) {
      const ns = fogSuccessor(state, m);
      if (!ns) continue;
      const sc = ns.result?.winner === me ? FOG_MATE - 1 : -searchFog(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx);
      if (ctx.stopped) {
        completed = false;
        break;
      }
      scores.push({ m, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    const top = scores[0].m;
    bestMove = { from: top.from, to: top.to, promotion: top.promotion };
    ordered.length = 0;
    ordered.push(...scores.map((x) => x.m));
    if (Math.abs(scores[0].s) > FOG_MATE - 1000) break;
    if (Date.now() > ctx.deadline) break;
  }
  return bestMove ?? greedyFog(state, moves);
}

/* ================================================================== */
/* Progressive / Marseillais variant AI (full N-move sequences)        */
/* ================================================================== */

const PROG_MATE = 1_000_000;

function progAttackerCount(state: GameState, kingColor: Color): number {
  const ks = kingSquare(state.fen, kingColor);
  if (!ks) return 99;
  const { grid } = parseFen(state.fen);
  const enemy = other(kingColor);
  let n = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const pc: Color = ch === ch.toUpperCase() ? 'w' : 'b';
      if (pc !== enemy) continue;
      if (properAttackSquares(grid, rcToSq(r, c)).has(ks)) n++;
    }
  }
  return n;
}

/** Progressive evaluation from White's POV: standard eval + promotion threat + king safety scaled by each side's upcoming N. */
export function evaluateProg(state: GameState, level: EvalLevel = 'strong'): number {
  const chess = tryLoad(state.fen);
  let score: number;
  if (chess) {
    score = evaluate(chess, level);
  } else {
    score = 0;
    const { grid } = parseFen(state.fen);
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const ch = grid[r][c];
        if (!ch) continue;
        const t = ch.toLowerCase() as PT;
        const idx = ch === ch.toUpperCase() ? r * 8 + c : (7 - r) * 8 + c;
        const pst = t === 'k' ? PST.k[idx] * 0.2 : PST[t][idx];
        score += (ch === ch.toUpperCase() ? 1 : -1) * (PIECE_VALUE[t] + pst);
      }
    }
  }
  const prog = state.prog;
  const { grid } = parseFen(state.fen);
  // Promotion threat: pawns about to queen (White ranks 6/7, Black ranks 3/2) are much more valuable.
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (ch === 'P') score += r === 1 ? 130 : r === 2 ? 55 : 0;
      else if (ch === 'p') score -= r === 6 ? 130 : r === 5 ? 55 : 0;
    }
  }
  // King safety relative to the owner's upcoming N: more enemy moves next turn = more danger.
  if (prog) {
    const turn = turnOf(state.fen);
    const nW = turn === 'w' ? prog.turnN : turnNForIndex(prog.submode, prog.turnIndex + 1);
    const nB = turn === 'b' ? prog.turnN : turnNForIndex(prog.submode, prog.turnIndex + 1);
    const wgt = (n: number) => (n >= 4 ? 36 : n === 3 ? 30 : n === 2 ? 24 : 12);
    score -= progAttackerCount(state, 'w') * wgt(nW);
    score += progAttackerCount(state, 'b') * wgt(nB);
  }
  return score;
}

function progOrder(moves: ProgMove[]): ProgMove[] {
  const score = (m: ProgMove): number => {
    let s = 0;
    if (m.captured === 'k') s += 10_000_000;
    else if (m.captured) s += 10_000 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
    if (m.promotion) s += 9_000 + PIECE_VALUE[m.promotion];
    if (m.castling) s += 600;
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}

interface ProgSeqCtx {
  deadline: number;
  nodes: number;
  stopped: boolean;
  branchRoot: number;
  branchDeep: number;
  maxSeqs: number;
}

interface ProgSeqResult {
  seq: MoveInput[];
  state: GameState;
}

/** Generate complete legal turn sequences (pruned by branch caps + deadline) via successive single-move applications. */
function genSequences(state: GameState, ctx: ProgSeqCtx): ProgSeqResult[] {
  const out: ProgSeqResult[] = [];
  const startTurn = state.prog?.turnIndex ?? 0;
  const rec = (cur: GameState, acc: MoveInput[]) => {
    if (ctx.stopped || out.length >= ctx.maxSeqs) return;
    if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
      ctx.stopped = true;
      return;
    }
    if (cur.result || (cur.prog && cur.prog.turnIndex !== startTurn)) {
      if (acc.length) out.push({ seq: acc, state: cur });
      return;
    }
    const moves = progOrder(progLegalMoves(cur));
    const limit = acc.length === 0 ? ctx.branchRoot : ctx.branchDeep;
    for (const m of moves.slice(0, limit)) {
      const input: MoveInput = { from: m.from, to: m.to, promotion: m.promotion };
      const ns = applyMove(cur, input);
      if (!ns) continue;
      rec(ns, [...acc, input]);
      if (ctx.stopped || out.length >= ctx.maxSeqs) return;
    }
  };
  rec(state, []);
  return out;
}

/** Score a sequence-final state from `me`'s point of view (mate/king-capture huge, draws 0). */
function progScoreFinal(state: GameState, me: Color, level: EvalLevel): number {
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === me ? PROG_MATE : -PROG_MATE;
  }
  let s = evaluateProg(state, level) * (me === 'w' ? 1 : -1);
  if (progKingInCheck(state.fen, other(me))) s += 70; // checking the enemy king is pressure (mate itself is handled above)
  return s;
}

/** Best reply value (opponent POV) over their pruned N-move sequences; uses the TT when provided. */
function progOpponentBest(state: GameState, opp: Color, level: EvalLevel, ctx: ProgSeqCtx, tt?: Map<string, number>): number {
  const key = tt ? `${state.fen}|${state.prog?.turnIndex ?? 0}|${state.prog?.movesRemaining ?? 0}` : '';
  const hit = tt?.get(key);
  if (hit !== undefined) return hit;
  const seqs = genSequences(state, ctx);
  let best = -Infinity;
  for (const s of seqs) {
    const v = progScoreFinal(s.state, opp, level);
    if (v > best) best = v;
  }
  if (!Number.isFinite(best)) best = 0;
  if (tt && !ctx.stopped) {
    tt.set(key, best);
    if (tt.size > 200_000) tt.clear();
  }
  return best;
}

/** Greedy single-by-single sequence (Medium; also the fallback when search finds nothing). */
function greedyProgSequence(state: GameState): MoveInput[] {
  const me = turnOf(state.fen);
  const startTurn = state.prog?.turnIndex ?? 0;
  const seq: MoveInput[] = [];
  let cur = state;
  for (let guard = 0; guard < 40; guard++) {
    if (cur.result || (cur.prog && cur.prog.turnIndex !== startTurn)) break;
    const moves = progLegalMoves(cur);
    if (!moves.length) break;
    let bestScore = -Infinity;
    let best: MoveInput[] = [];
    for (const m of progOrder(moves)) {
      const input: MoveInput = { from: m.from, to: m.to, promotion: m.promotion };
      const ns = applyMove(cur, input);
      if (!ns) continue;
      let s: number;
      if (ns.result?.winner === me) s = PROG_MATE;
      else if (ns.result?.winner) s = -PROG_MATE;
      else if (ns.result) s = 0;
      else {
        s = evaluateProg(ns, 'basic') * (me === 'w' ? 1 : -1);
        if (progKingInCheck(ns.fen, other(me))) s += 90; // prized checks mid-turn
      }
      if (s > bestScore) {
        bestScore = s;
        best = [input];
      } else if (s === bestScore) best.push(input);
    }
    const pick = rand(best.length ? best : moves.map((m) => ({ from: m.from, to: m.to, promotion: m.promotion })));
    const ns = applyMove(cur, pick);
    if (!ns) break;
    seq.push(pick);
    cur = ns;
  }
  return seq;
}

function randomProgSequence(state: GameState): MoveInput[] {
  const startTurn = state.prog?.turnIndex ?? 0;
  const seq: MoveInput[] = [];
  let cur = state;
  for (let guard = 0; guard < 40; guard++) {
    if (cur.result || (cur.prog && cur.prog.turnIndex !== startTurn)) break;
    const moves = progLegalMoves(cur);
    if (!moves.length) break;
    const m = rand(moves);
    const input: MoveInput = { from: m.from, to: m.to, promotion: m.promotion };
    const ns = applyMove(cur, input);
    if (!ns) break;
    seq.push(input);
    cur = ns;
  }
  return seq;
}

/**
 * Progressive AI: always returns a full legal N-move sequence (possibly
 * shorter when a move mates or captures the king — the game ends there).
 * Mate-in-1 is taken at EVERY tier; Easy plays random legal singles;
 * Medium is greedy move-by-move; Advanced+ searches whole sequences
 * (Super/Ultimate also price in the opponent's best N-move reply).
 */
function getAIMoveProg(state: GameState, difficulty: Difficulty): AnyMoveInput {
  const me = turnOf(state.fen);
  const rootMoves = progLegalMoves(state);
  if (rootMoves.length === 0) throw new Error('no legal moves');
  const ordered = progOrder(rootMoves);
  // Mate-in-1 guard (any single move that checkmates — or captures the king when enabled).
  for (const m of ordered) {
    const input: MoveInput = { from: m.from, to: m.to, promotion: m.promotion };
    const ns = applyMove(state, input);
    if (ns?.result?.winner === me) return [input] as unknown as AnyMoveInput;
  }
  if (difficulty === 'easy') return randomProgSequence(state) as unknown as AnyMoveInput;
  if (difficulty === 'medium') return greedyProgSequence(state) as unknown as AnyMoveInput;

  const prog = state.prog;
  const n = prog?.movesRemaining ?? 1;
  const big = n >= 4;
  const cfg =
    difficulty === 'advanced'
      ? { timeMs: 2000, level: 'basic' as EvalLevel, branchRoot: n <= 2 ? 100 : 16, branchDeep: n <= 2 ? 100 : 12, maxSeqs: 6000, reply: false, replyTopK: 0 }
      : difficulty === 'super'
        ? { timeMs: 2000, level: 'strong' as EvalLevel, branchRoot: n <= 2 ? 100 : 20, branchDeep: n <= 2 ? 100 : 12, maxSeqs: 6000, reply: true, replyTopK: 60 }
        : { timeMs: 1800, level: 'full' as EvalLevel, branchRoot: big ? 14 : n === 3 ? 18 : 100, branchDeep: big ? 9 : n === 3 ? 12 : 100, maxSeqs: 6000, reply: true, replyTopK: 120 };
  const ctx: ProgSeqCtx = {
    deadline: Date.now() + cfg.timeMs,
    nodes: 0,
    stopped: false,
    branchRoot: cfg.branchRoot,
    branchDeep: cfg.branchDeep,
    maxSeqs: cfg.maxSeqs,
  };
  const seqs = genSequences(state, ctx);
  if (!seqs.length) return greedyProgSequence(state) as unknown as AnyMoveInput;
  const scored = seqs.map((s) => ({ ...s, base: progScoreFinal(s.state, me, cfg.level) }));
  scored.sort((a, b) => b.base - a.base);
  if (Math.abs(scored[0].base) > PROG_MATE - 1000) return scored[0].seq as unknown as AnyMoveInput;
  if (!cfg.reply) return scored[0].seq as unknown as AnyMoveInput;
  // Price in the opponent's best N-move reply for the most promising sequences.
  const opp = other(me);
  const tt = difficulty === 'ultimate' ? new Map<string, number>() : undefined;
  const replyCtx: ProgSeqCtx = {
    deadline: ctx.deadline,
    nodes: 0,
    stopped: false,
    branchRoot: big ? 10 : 16,
    branchDeep: big ? 7 : 10,
    maxSeqs: 2500,
  };
  let bestSeq = scored[0].seq;
  let bestVal = -Infinity;
  const topK = Math.min(cfg.replyTopK, scored.length);
  for (let i = 0; i < topK; i++) {
    const cand = scored[i];
    let val = cand.base;
    if (!cand.state.result) {
      const oppBest = progOpponentBest(cand.state, opp, cfg.level, replyCtx, tt);
      val = oppBest >= PROG_MATE - 1000 ? -PROG_MATE + i : cand.base - 0.9 * oppBest;
    }
    if (val > bestVal) {
      bestVal = val;
      bestSeq = cand.seq;
    }
    if (replyCtx.stopped || Date.now() > ctx.deadline) break;
  }
  return bestSeq as unknown as AnyMoveInput;
}

/* ================================================================== */
/* Racing Kings variant AI (race-first evaluation)                    */
/*                                                                     */
/* The evaluation is rebuilt around the race, NOT material/king-      */
/* safety: Chebyshev distance of each king to its finish rank         */
/* dominates (non-linear), then shortest-path clearance and blocking, */
/* then a small material term. Search is snapshot negamax over the    */
/* variant's legal moves (applyMove successors) with a TT on          */
/* Ultimate. Every tier takes an immediate finish-line win.           */
/* ================================================================== */

const RACE_MATE = 1_000_000;
/** Non-linear finish-distance terms by Chebyshev distance (index = distance). Being 1-2 away is worth far more than 4 away. */
const RACE_DIST = [1600, 1150, 760, 480, 280, 140, 60, 0];

export function evaluateRacing(state: GameState): number {
  const distW = distanceToFinish(state, 'w');
  const distB = distanceToFinish(state, 'b');
  let score = (RACE_DIST[Math.min(7, distW)] ?? 0) - (RACE_DIST[Math.min(7, distB)] ?? 0);
  // Tempo: the side to move who is one step from home finishes first unless blocked.
  const turn = turnOf(state.fen);
  if (turn === 'w' && distW === 1) score += 260;
  if (turn === 'b' && distB === 1) score -= 260;
  // Race lead: strictly closer king with the move is on course to win the race.
  if (distW < distB) score += 30;
  else if (distB < distW) score -= 30;
  const { grid } = parseFen(state.fen);
  // Path clearance + blocking for both kings.
  const pathTerm = (color: Color): number => {
    const path = shortestKingPath(state, color);
    if (!path) return -340; // boxed in: own pieces / enemy adjacency wall the king off entirely
    if (path.length === 0) return 200; // already home (terminal normally)
    let enemyBlockers = 0;
    let clear = true;
    for (const sq of path) {
      const [r, c] = sqToRC(sq);
      const ch = grid[r][c];
      if (ch) {
        clear = false;
        const pc: Color = ch === ch.toUpperCase() ? 'w' : 'b';
        if (pc !== color) enemyBlockers++;
      }
    }
    // Real path length vs raw Chebyshev: detours around own pieces cost race time.
    let v = -(path.length - distanceToFinish(state, color)) * 45;
    v -= enemyBlockers * 35; // must spend a tempo capturing through
    if (clear) v += 45;
    return v;
  };
  score += pathTerm('w') - pathTerm('b');
  // Blocking potential: my pieces (and my king's adjacency bubble) sitting on the enemy king's gate squares.
  const epW = shortestKingPath(state, 'b');
  if (epW) {
    const zoneW = enemyKingZone(state, 'w');
    let covered = 0;
    for (const sq of epW) {
      if (zoneW.has(sq)) covered++;
    }
    score += covered * 22;
  }
  const epB = shortestKingPath(state, 'w');
  if (epB) {
    const zoneB = enemyKingZone(state, 'b');
    let covered = 0;
    for (const sq of epB) {
      if (zoneB.has(sq)) covered++;
    }
    score -= covered * 22;
  }
  // Material only insofar as pieces clear paths or block the enemy: small weight.
  let mat = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (!ch) continue;
      const v = PIECE_VALUE[ch.toLowerCase() as PT];
      mat += ch === ch.toUpperCase() ? v : -v;
    }
  }
  score += mat * 0.08;
  return score;
}

function racingSuccessor(state: GameState, m: RacingMove): GameState | null {
  const ns = applyMove(state, { from: m.from, to: m.to, promotion: m.promotion });
  if (!ns) return null;
  return { ...ns, mode: 'move', drawer: null, drawn: null, drawnNullified: false, constraint: null, pending: { w: null, b: null } };
}

function racingOrder(state: GameState, moves: RacingMove[]): RacingMove[] {
  const me = turnOf(state.fen);
  const myDist = distanceToFinish(state, me);
  const enemyPath = new Set(shortestKingPath(state, other(me)) ?? []);
  const score = (m: RacingMove): number => {
    let s = 0;
    if (m.piece === 'k') {
      const [r, c] = sqToRC(m.to);
      const nd = Math.abs((me === 'w' ? 0 : 7) - r);
      s += (myDist - nd) * 900; // king steps toward the finish first
      if (m.captured) s += 800 + PIECE_VALUE[m.captured];
    } else if (m.captured) {
      s += 10_000 + 10 * PIECE_VALUE[m.captured] - PIECE_VALUE[m.piece] / 10;
    }
    if (enemyPath.has(m.to)) s += 1400; // block the enemy king's route
    if (m.promotion) s += 9000 + PIECE_VALUE[m.promotion];
    if (m.piece === 'p') {
      const adv = me === 'w' ? 6 - sqToRC(m.from)[0] : sqToRC(m.from)[0] - 1;
      s += adv * 12; // advanced pawns clear/block late
    }
    return s;
  };
  return [...moves].sort((a, b) => score(b) - score(a));
}

interface RacingSearchCtx {
  deadline: number;
  stopped: boolean;
  nodes: number;
  tt: Map<string, { depth: number; score: number }>;
}

function searchRacing(state: GameState, depth: number, alpha: number, beta: number, ply: number, ctx: RacingSearchCtx): number {
  if (ctx.stopped) return 0;
  if ((++ctx.nodes & 255) === 0 && Date.now() > ctx.deadline) {
    ctx.stopped = true;
    return 0;
  }
  const turn = turnOf(state.fen);
  if (state.result) {
    if (!state.result.winner) return 0;
    return state.result.winner === turn ? RACE_MATE - ply : -(RACE_MATE - ply);
  }
  if (depth <= 0) {
    const s = evaluateRacing(state);
    return turn === 'w' ? s : -s;
  }
  const k = racingPositionKey(state);
  const hit = ctx.tt.get(k);
  if (hit && hit.depth >= depth) return hit.score;
  const moves = racingOrder(state, racingLegalMoves(state));
  if (!moves.length) return 0; // stalemate (finishRacingEvent normally sets the result already)
  let best = -Infinity;
  for (const m of moves) {
    const ns = racingSuccessor(state, m);
    if (!ns) continue;
    const sc = -searchRacing(ns, depth - 1, -beta, -alpha, ply + 1, ctx);
    if (ctx.stopped) return 0;
    if (sc > best) best = sc;
    if (sc > alpha) alpha = sc;
    if (alpha >= beta) break;
  }
  if (!ctx.stopped && Number.isFinite(best)) {
    ctx.tt.set(k, { depth, score: best });
    if (ctx.tt.size > 200_000) ctx.tt.clear();
  }
  return best;
}

/** Depth-1 greedy for Medium (and Easy's occasional good move): race evaluation, finish-line win first. */
function greedyRacing(state: GameState, moves: RacingMove[]): MoveInput {
  const me = turnOf(state.fen);
  let bestScore = -Infinity;
  let best: RacingMove[] = [];
  for (const m of moves) {
    const ns = racingSuccessor(state, m);
    if (!ns) continue;
    let s: number;
    if (ns.result?.winner === me) s = RACE_MATE;
    else if (ns.result?.winner) s = -RACE_MATE;
    else if (ns.result) s = 0;
    else s = evaluateRacing(ns) * (me === 'w' ? 1 : -1);
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  const pick = rand(best.length ? best : moves);
  return { from: pick.from, to: pick.to, promotion: pick.promotion };
}

function getAIMoveRacing(state: GameState, difficulty: Difficulty): MoveInput {
  const moves = racingLegalMoves(state);
  if (moves.length === 0) throw new Error('no legal moves');
  const me = turnOf(state.fen);
  // Every tier takes an immediate king-to-finish-rank win.
  for (const m of moves) {
    if (m.piece !== 'k') continue;
    const ns = racingSuccessor(state, m);
    if (ns?.result?.winner === me) return { from: m.from, to: m.to, promotion: m.promotion };
  }
  if (moves.length === 1) {
    const m = moves[0];
    return { from: m.from, to: m.to, promotion: m.promotion };
  }
  if (difficulty === 'easy') {
    // Mostly random (no blocking understanding); occasionally the greedy race move.
    if (Math.random() < 0.85) {
      const m = rand(moves);
      return { from: m.from, to: m.to, promotion: m.promotion };
    }
    return greedyRacing(state, moves);
  }
  if (difficulty === 'medium') return greedyRacing(state, moves);
  const cfg =
    difficulty === 'advanced'
      ? { maxDepth: 2, timeMs: 2000, margin: 0 }
      : difficulty === 'super'
        ? { maxDepth: 4, timeMs: 2000, margin: 0 }
        : { maxDepth: 6, timeMs: 1500, margin: 8 };
  const ctx: RacingSearchCtx = { deadline: Date.now() + cfg.timeMs, stopped: false, nodes: 0, tt: new Map() };
  const ordered = racingOrder(state, moves);
  let bestMove: MoveInput | null = null;
  let bestScores: { m: RacingMove; s: number }[] = [];
  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    let alpha = -Infinity;
    const scores: { m: RacingMove; s: number }[] = [];
    let completed = true;
    for (const m of ordered) {
      const ns = racingSuccessor(state, m);
      if (!ns) continue;
      const sc = ns.result?.winner === me ? RACE_MATE - 1 : -searchRacing(ns, depth - 1, -Infinity, -alpha === Infinity ? Infinity : -alpha, 1, ctx);
      if (ctx.stopped) {
        completed = false;
        break;
      }
      scores.push({ m, s: sc });
      if (sc > alpha) alpha = sc;
    }
    if (!completed || !scores.length) break;
    scores.sort((a, b) => b.s - a.s);
    bestScores = scores;
    const top = scores[0].m;
    bestMove = { from: top.from, to: top.to, promotion: top.promotion };
    ordered.length = 0;
    ordered.push(...scores.map((x) => x.m));
    if (Math.abs(scores[0].s) > RACE_MATE - 1000) break;
    if (Date.now() > ctx.deadline) break;
  }
  if (!bestMove) return greedyRacing(state, moves);
  if (cfg.margin > 0 && bestScores.length > 1) {
    const pool = bestScores.filter((x) => x.s >= bestScores[0].s - cfg.margin && Math.abs(x.s) < RACE_MATE - 1000);
    if (pool.length) {
      const pick = rand(pool).m;
      return { from: pick.from, to: pick.to, promotion: pick.promotion };
    }
  }
  return bestMove;
}

/** Pick a move for the side to move. Only ever chooses among the (card-constrained) legal moves. */
export function getAIMove(state: GameState, difficulty: Difficulty, variantContext?: VariantContext): AnyMoveInput {
  if (isRoyal(state)) return getAIMoveRoyal(state, difficulty, variantContext ?? buildVariantContext(state));
  if (isCrazy(state)) return getAIMoveCrazy(state, difficulty);
  if (isFog(state)) return getAIMoveFog(state, difficulty);
  if (isProg(state)) return getAIMoveProg(state, difficulty);
  if (isRacing(state)) return getAIMoveRacing(state, difficulty);
  const moves = getLegalMoves(state);
  if (moves.length === 0) throw new Error('no legal moves');
  if (moves.length === 1) return toInput(moves[0]);
  const inputs = moves.map(toInput);

  if (difficulty === 'easy') {
    if (Math.random() < 0.9) return rand(inputs);
    return greedy(state.fen, moves);
  }
  // Three-Check race context: every tier above Easy plays the tally.
  const rushCtx =
    isRush(state) && state.rush ? { target: state.rush.target, counts: { ...state.rush.checkCount } } : undefined;
  if (difficulty === 'medium') return greedy(state.fen, moves, rushCtx);

  const r = new Searcher(state.fen, rushCtx ? { ...TIERS[difficulty], rush: rushCtx } : TIERS[difficulty]).run(inputs);
  return r ? r.move : rand(inputs);
}

/** Depth-1: choose the move with the best immediate material score. */
function greedy(fen: string, moves: Move[], rush?: { target: number; counts: { w: number; b: number } }): MoveInput {
  const chess = new Chess(fen);
  const me = chess.turn();
  let bestScore = -INF;
  let best: Move[] = [];
  for (const m of moves) {
    chess.move({ from: m.from, to: m.to, promotion: m.promotion });
    let s = evaluate(chess, 'material') * (me === 'w' ? 1 : -1);
    if (chess.isCheckmate()) s += 50_000;
    else if (rush) {
      const castled = m.flags.includes('k') || m.flags.includes('q');
      if (chess.isCheck() && (m.piece !== 'k' || castled)) {
        // a check that reaches the target wins on the spot; other checks still progress the race
        s += rush.counts[me] + 1 >= rush.target ? 50_000 : 120 + 30 * rush.counts[me];
      }
    }
    chess.undo();
    if (s > bestScore) {
      bestScore = s;
      best = [m];
    } else if (s === bestScore) best.push(m);
  }
  return toInput(rand(best));
}

const ALL_TYPES: PT[] = ['p', 'n', 'b', 'r', 'q', 'k'];

/** Choose what a card that needs a decision should decide. All options are legal; the card may still fizzle. */
export function chooseCardChoice(state: GameState, card: Card, difficulty: Difficulty): CardChoice {
  if (isRoyal(state)) return chooseCardChoiceRoyal(state, card, difficulty);
  const fen = state.fen; // opponent (the human) is to move
  const aiColor = state.drawer as Color;
  if (card.kind === 'wild') {
    const moves = legalMoves(fen);
    const counts = new Map<PT, number>();
    for (const m of moves) counts.set(m.piece as PT, (counts.get(m.piece as PT) ?? 0) + 1);
    const types = ALL_TYPES.filter((t) => counts.has(t));
    if (types.length === 0) return { pieceType: 'p' };
    if (difficulty === 'easy') return { pieceType: rand(types) };
    if (difficulty === 'medium') {
      const min = Math.min(...types.map((t) => counts.get(t)!));
      return { pieceType: rand(types.filter((t) => counts.get(t) === min)) };
    }
    const cfg = choiceConfig(difficulty, 1500 / types.length)!;
    let best = types[0];
    let bestScore = INF;
    for (const t of types) {
      const root = moves.filter((m) => m.piece === t).map(toInput);
      const s = searchScore(fen, root, cfg) + (difficulty === 'ultimate' ? Math.random() * 6 : 0);
      if (s < bestScore) {
        bestScore = s;
        best = t;
      }
    }
    return { pieceType: best };
  }

  if (card.kind === 'color') {
    const moves = legalMoves(fen);
    const colors: ('light' | 'dark')[] = ['light', 'dark'];
    const opts = colors.filter((c) => moves.some((m) => squareColor(m.from) === c));
    if (opts.length === 0) return { squareColor: 'light' };
    if (difficulty === 'easy') return { squareColor: rand(opts) };
    if (difficulty === 'medium') {
      const cnt = (c: 'light' | 'dark') => moves.filter((m) => squareColor(m.from) === c).length;
      return { squareColor: cnt('light') <= cnt('dark') ? 'light' : 'dark' };
    }
    const cfg = choiceConfig(difficulty, 700)!;
    let best = opts[0];
    let bestScore = INF;
    for (const c of opts) {
      const s = searchScore(fen, moves.filter((m) => squareColor(m.from) === c).map(toInput), cfg);
      if (s < bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return { squareColor: best };
  }

  if (card.kind === 'swap') {
    const swaps = legalSwaps(fen, aiColor);
    if (swaps.length === 0) return {};
    if (difficulty === 'easy') return { swap: rand(swaps) };
    // rank by static evaluation, from the AI's point of view
    const level: EvalLevel = difficulty === 'medium' ? 'basic' : difficulty === 'advanced' ? 'basic' : 'strong';
    const ranked = swaps
      .map((pair) => {
        const res = swapResult(fen, pair[0], pair[1], aiColor)!;
        let st = evaluate(res.chess, level) * (aiColor === 'w' ? 1 : -1);
        if (isRush(state) && state.rush && res.chess.isCheck() && !res.chess.isCheckmate()) {
          // a checking swap credits the drawer — huge if it reaches the target
          st += state.rush.checkCount[aiColor] + 1 >= state.rush.target ? 50_000 : 350 + 120 * state.rush.checkCount[aiColor];
        }
        return { pair, fen: res.fen, st };
      })
      .sort((a, b) => b.st - a.st);
    if (difficulty === 'medium') return { swap: ranked[0].pair };
    const top = ranked.slice(0, difficulty === 'advanced' ? 30 : difficulty === 'super' ? 20 : 16);
    const cfg = choiceConfig(difficulty, 1400 / top.length)!;
    let best = top[0];
    let bestScore = -INF;
    for (const c of top) {
      const s = -searchScore(c.fen, null, cfg);
      if (s > bestScore) {
        bestScore = s;
        best = c;
      }
    }
    return { swap: best.pair };
  }
  return {};
}

/** Choose a placement (type + square) for a pending Add Supports / Add Minor Piece. */
export function choosePlacement(state: GameState, difficulty: Difficulty): { type: PT; square: string } {
  if (isRoyal(state)) return choosePlacementRoyal(state, difficulty);
  const player = turnOf(state.fen);
  const kind = state.pending[player]!;
  const opts = placementOptions(state.fen, player, kind);
  const flat = opts.flatMap((o) => o.squares.map((square) => ({ type: o.type, square })));
  if (difficulty === 'easy') return rand(flat);
  const level: EvalLevel = difficulty === 'medium' || difficulty === 'advanced' ? 'basic' : 'strong';
  const enemy = other(player);
  const ranked = flat
    .map((c) => {
      const res = placementResult(state.fen, player, c.type, c.square)!;
      const unsafe = res.chess.isAttacked(c.square as never, enemy) ? 1 : 0;
      const st = evaluate(res.chess, level) * (player === 'w' ? 1 : -1) - unsafe * 60;
      return { ...c, fen: res.fen, st };
    })
    .sort((a, b) => b.st - a.st);
  if (difficulty === 'medium') return ranked[0];
  const top = ranked.slice(0, difficulty === 'advanced' ? 20 : 14);
  const cfg = choiceConfig(difficulty, 1200 / top.length)!;
  let best = top[0];
  let bestScore = -INF;
  for (const c of top) {
    const s = -searchScore(c.fen, null, cfg);
    if (s > bestScore) {
      bestScore = s;
      best = c;
    }
  }
  return best;
}

export type AIRequest =
  | { op: 'move'; state: GameState; difficulty: Difficulty }
  | { op: 'choice'; state: GameState; difficulty: Difficulty; card: Card }
  | { op: 'placement'; state: GameState; difficulty: Difficulty };

export function handleAIRequest(req: AIRequest): unknown {
  switch (req.op) {
    case 'move':
      return getAIMove(req.state, req.difficulty);
    case 'choice':
      return chooseCardChoice(req.state, req.card, req.difficulty);
    case 'placement':
      return choosePlacement(req.state, req.difficulty);
  }
}
