import { legalMoves, parseFen, pieceAt, squareColor } from '../engine/chess';
import type { Color, Difficulty, DraftFile, GameState, MonoDraft, MonoPresetId, MonoState, PT } from '../engine/types';

/* ================================================================== */
/* Mono-Army variant module                                            */
/*                                                                     */
/* The king and queen are fixed (K e1/e8, Q d1/d8); the other six      */
/* back-rank squares (a, b, c, f, g, h) are drafted from an 8-token    */
/* budget (R=2, B=1, N=1 tokens; max 4 rooks; points R=5, B=3, N=3).   */
/* A build is legal when tokens <= 8, rooks <= 4, pieces <= 6, and     */
/* either every token is spent or every square is filled — so pure     */
/* swarms (6N/6B, 6 tokens) and Rook Wall (4R, 8 tokens, 2 squares     */
/* empty) are legal. Bishops must alternate square colors: their       */
/* dark/light counts may differ by at most one. Castling needs a       */
/* drafted rook on the corner square; promotion is limited to the      */
/* queen plus the piece types present in the drafted army.             */
/*                                                                     */
/* Mono-Army reuses the classic chess.js core (king-royal), so this    */
/* module only covers drafting, setup, castling availability and       */
/* promotion eligibility. The deck works unchanged on top.             */
/* ================================================================== */

export const isMono = (s: Pick<GameState, 'variant'> | MonoState | null | undefined): boolean => {
  if (!s) return false;
  if ('army' in s) return true;
  return s.variant === 'mono' || s.variant === 'monoDeck';
};

export const monoHasDeck = (variant: GameState['variant']): boolean => variant === 'monoDeck';

export const DRAFT_FILES: DraftFile[] = ['a', 'b', 'c', 'f', 'g', 'h'];
export const TOKEN_BUDGET = 8;
export const MAX_ROOKS = 4;
export const TOKEN_COST: Partial<Record<PT, number>> = { r: 2, b: 1, n: 1 };
export const POINTS: Partial<Record<PT, number>> = { r: 5, b: 3, n: 3 };

export interface DraftCounts {
  r: number;
  b: number;
  n: number;
}

export interface DraftReport {
  valid: boolean;
  reasons: string[];
  counts: DraftCounts;
  tokens: number;
  points: number;
  pieces: number;
  emptyFiles: DraftFile[];
  bishopDark: number;
  bishopLight: number;
  castling: { kingside: boolean; queenside: boolean };
}

const rankOf = (color: Color) => (color === 'w' ? '1' : '8');

export function countsOf(draft: MonoDraft): DraftCounts {
  const c: DraftCounts = { r: 0, b: 0, n: 0 };
  for (const f of DRAFT_FILES) {
    const t = draft[f];
    if (t === 'r' || t === 'b' || t === 'n') c[t]++;
  }
  return c;
}

/** Validate abstract piece counts (optionally with an explicit dark/light bishop split). */
export function validateBuildCounts(counts: DraftCounts, bishopDark?: number, bishopLight?: number): DraftReport {
  const reasons: string[] = [];
  const tokens = counts.r * 2 + counts.b + counts.n;
  const points = counts.r * 5 + counts.b * 3 + counts.n * 3;
  const pieces = counts.r + counts.b + counts.n;
  const dark = bishopDark ?? Math.ceil(counts.b / 2);
  const light = bishopLight ?? counts.b - dark;
  if (counts.r > MAX_ROOKS) reasons.push(`Too many rooks: ${counts.r} drafted, maximum ${MAX_ROOKS}.`);
  if (tokens > TOKEN_BUDGET) reasons.push(`Over budget: ${tokens}/${TOKEN_BUDGET} tokens.`);
  if (pieces > 6) reasons.push(`Too many pieces: ${pieces}, the back rank holds 6 drafted squares.`);
  if (tokens < TOKEN_BUDGET && pieces < 6) reasons.push('Unspent tokens and empty squares: spend all 8 tokens or fill all 6 squares.');
  if (Math.abs(dark - light) > 1) reasons.push(`Bishops must alternate square colors (${dark} dark / ${light} light).`);
  return {
    valid: reasons.length === 0,
    reasons,
    counts: { ...counts },
    tokens,
    points,
    pieces,
    emptyFiles: [],
    bishopDark: dark,
    bishopLight: light,
    castling: { kingside: counts.r >= 2, queenside: counts.r >= 1 },
  };
}

/** Validate a drafted placement for `color` (square colors are judged on that side's back rank). */
export function validateDraft(draft: MonoDraft, color: Color = 'w'): DraftReport {
  const counts = countsOf(draft);
  let bishopDark = 0;
  let bishopLight = 0;
  for (const f of DRAFT_FILES) {
    if (draft[f] !== 'b') continue;
    if (squareColor(`${f}${rankOf(color)}`) === 'dark') bishopDark++;
    else bishopLight++;
  }
  const rep = validateBuildCounts(counts, bishopDark, bishopLight);
  rep.emptyFiles = DRAFT_FILES.filter((f) => !draft[f]);
  rep.castling = { kingside: draft.h === 'r', queenside: draft.a === 'r' };
  // illegal piece types slipped into the draft map
  for (const f of DRAFT_FILES) {
    const t = draft[f];
    if (t && t !== 'r' && t !== 'b' && t !== 'n') rep.reasons.push(`Square ${f}${rankOf(color)} holds ${t.toUpperCase()} — only rook, bishop or knight can be drafted.`);
  }
  rep.valid = rep.reasons.length === 0;
  return rep;
}

export interface ArmySummary {
  counts: DraftCounts;
  types: PT[];
  tokens: number;
  points: number;
  pieces: number;
  emptyFiles: DraftFile[];
}

/** Summarize a draft placement into its army composition. */
export function generateArmyFromDraft(draft: MonoDraft, color: Color = 'w'): ArmySummary {
  const rep = validateDraft(draft, color);
  const types: PT[] = [];
  if (rep.counts.r > 0) types.push('r');
  if (rep.counts.b > 0) types.push('b');
  if (rep.counts.n > 0) types.push('n');
  return { counts: rep.counts, types, tokens: rep.tokens, points: rep.points, pieces: rep.pieces, emptyFiles: rep.emptyFiles };
}

/* ------------------------------ presets ------------------------------ */

export const PRESETS: Record<MonoPresetId, { name: string; blurb: string; draft: MonoDraft }> = {
  standard: { name: 'Standard', blurb: '2R + 2N + 2B — the full mixed army', draft: { a: 'r', b: 'n', c: 'b', f: 'b', g: 'n', h: 'r' } },
  balanced: { name: 'Balanced', blurb: '2R + 4N — rooks plus knight mass', draft: { a: 'r', b: 'n', c: 'n', f: 'n', g: 'n', h: 'r' } },
  rookwall: { name: 'Rook Wall', blurb: '4R — endgame dominance, two squares empty', draft: { a: 'r', b: 'r', g: 'r', h: 'r' } },
  knightswarm: { name: 'Knight Swarm', blurb: '6N — pure fork density, no castling', draft: { a: 'n', b: 'n', c: 'n', f: 'n', g: 'n', h: 'n' } },
  bishopbattery: { name: 'Bishop Battery', blurb: '6B — both colors covered, no castling', draft: { a: 'b', b: 'b', c: 'b', f: 'b', g: 'b', h: 'b' } },
};

export const PRESET_ORDER: MonoPresetId[] = ['standard', 'balanced', 'rookwall', 'knightswarm', 'bishopbattery'];

/** Mirror mode: the second player's draft matches the first's file for file (square colors swap, balance is preserved). */
export function mirrorDraft(draft: MonoDraft): MonoDraft {
  return { ...draft };
}

/* ------------------------------ arrangement ------------------------------ */

const shuffle = <T,>(arr: T[], rng: () => number): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/**
 * Arrange abstract counts onto back-rank files for `color`: rooks prefer the
 * corners (castling), bishops split evenly across square colors. Retries with
 * shuffled placements until the result validates; returns null if impossible.
 */
export function arrangementForCounts(counts: DraftCounts, color: Color = 'w', rng: () => number = Math.random): MonoDraft | null {
  const rank = rankOf(color);
  const darkFiles = DRAFT_FILES.filter((f) => squareColor(`${f}${rank}`) === 'dark');
  const lightFiles = DRAFT_FILES.filter((f) => squareColor(`${f}${rank}`) === 'light');
  for (let attempt = 0; attempt < 200; attempt++) {
    const draft: MonoDraft = {};
    const free = new Set<DraftFile>(DRAFT_FILES);
    // rooks: corners first, then anywhere
    const rookSpots: DraftFile[] = [];
    if (counts.r >= 1) rookSpots.push('a');
    if (counts.r >= 2) rookSpots.push('h');
    const extraRooks = Math.max(0, counts.r - rookSpots.length);
    rookSpots.push(...shuffle(DRAFT_FILES.filter((f) => f !== 'a' && f !== 'h'), rng).slice(0, extraRooks));
    for (const f of rookSpots) {
      draft[f] = 'r';
      free.delete(f);
    }
    // bishops: as even a color split as the remaining files allow
    const shuffledDark = shuffle(darkFiles.filter((f) => free.has(f)), rng);
    const shuffledLight = shuffle(lightFiles.filter((f) => free.has(f)), rng);
    let wantDark = Math.min(Math.ceil(counts.b / 2), shuffledDark.length);
    let wantLight = Math.min(counts.b - wantDark, shuffledLight.length);
    wantDark = Math.min(counts.b - wantLight, shuffledDark.length);
    let placedB = 0;
    for (const f of shuffledDark.slice(0, wantDark)) {
      draft[f] = 'b';
      free.delete(f);
      placedB++;
    }
    for (const f of shuffledLight.slice(0, wantLight)) {
      draft[f] = 'b';
      free.delete(f);
      placedB++;
    }
    if (placedB < counts.b) {
      // one color ran out of free files: fill bishops anywhere left
      for (const f of shuffle([...free], rng)) {
        if (placedB >= counts.b) break;
        draft[f] = 'b';
        free.delete(f);
        placedB++;
      }
    }
    // knights fill whatever remains
    let placedN = 0;
    for (const f of shuffle([...free], rng)) {
      if (placedN >= counts.n) break;
      draft[f] = 'n';
      free.delete(f);
      placedN++;
    }
    if (placedN < counts.n) continue;
    const rep = validateDraft(draft, color);
    const got = countsOf(draft);
    if (got.r === counts.r && got.b === counts.b && got.n === counts.n && rep.valid) return draft;
  }
  return null;
}

/** All legal abstract builds under the token/rook/piece/bishop constraints. */
export function allLegalBuilds(): DraftCounts[] {
  const out: DraftCounts[] = [];
  for (let r = 0; r <= MAX_ROOKS; r++)
    for (let b = 0; b <= 6; b++)
      for (let n = 0; n <= 6; n++) {
        const c = { r, b, n };
        if (validateBuildCounts(c).valid) out.push(c);
      }
  return out;
}

/* ------------------------------ setup ------------------------------ */

function backRankString(draft: MonoDraft, color: Color): string {
  const upper = color === 'w';
  const cell = (f: string): string => {
    if (f === 'd') return upper ? 'Q' : 'q';
    if (f === 'e') return upper ? 'K' : 'k';
    const t = draft[f as DraftFile];
    if (!t) return '';
    return upper ? t.toUpperCase() : t;
  };
  let s = '';
  let empties = 0;
  for (const f of 'abcdefgh') {
    const ch = cell(f);
    if (!ch) empties++;
    else {
      if (empties) s += empties;
      empties = 0;
      s += ch;
    }
  }
  if (empties) s += empties;
  return s;
}

/** Castling rights string for a pair of drafts (rook drafted on the corner file). */
export function castlingRights(white: MonoDraft, black: MonoDraft): string {
  let s = '';
  if (white.h === 'r') s += 'K';
  if (white.a === 'r') s += 'Q';
  if (black.h === 'r') s += 'k';
  if (black.a === 'r') s += 'q';
  return s || '-';
}

/** Build the Mono-Army starting FEN from both players' drafts. */
export function setupBoard(whiteDraft: MonoDraft, blackDraft: MonoDraft): string {
  const placement = [
    backRankString(blackDraft, 'b'),
    'pppppppp',
    '8',
    '8',
    '8',
    '8',
    'PPPPPPPP',
    backRankString(whiteDraft, 'w'),
  ].join('/');
  return `${placement} w ${castlingRights(whiteDraft, blackDraft)} - 0 1`;
}

/** Initial MonoState (army counts + intentionally empty squares) from both drafts. */
export function createMonoState(whiteDraft: MonoDraft, blackDraft: MonoDraft): MonoState {
  const armyOf = (d: MonoDraft): Partial<Record<PT, number>> => {
    const c = countsOf(d);
    const out: Partial<Record<PT, number>> = {};
    if (c.r) out.r = c.r;
    if (c.b) out.b = c.b;
    if (c.n) out.n = c.n;
    return out;
  };
  return {
    army: { w: armyOf(whiteDraft), b: armyOf(blackDraft) },
    emptySquares: [
      ...DRAFT_FILES.filter((f) => !whiteDraft[f]).map((f) => `${f}1`),
      ...DRAFT_FILES.filter((f) => !blackDraft[f]).map((f) => `${f}8`),
    ],
  };
}

/** Compact army summary for HUD badges, e.g. "4R", "6N", "2R 2N 2B". */
export function armyBadge(army: Partial<Record<PT, number>>): string {
  const parts: string[] = [];
  if (army.r) parts.push(`${army.r}R`);
  if (army.n) parts.push(`${army.n}N`);
  if (army.b) parts.push(`${army.b}B`);
  return parts.join(' ') || '—';
}

/* ------------------------------ castling & promotion ------------------------------ */

/** Is castling (either side) currently available to `color` — rights present and rook on the corner? */
export function isCastlingAvailable(state: GameState, color: Color): { kingside: boolean; queenside: boolean } {
  const clear = { kingside: false, queenside: false };
  const { grid, castling } = parseFen(state.fen);
  const rookAt = (sq: string) => {
    const p = pieceAt(grid, sq);
    return !!p && p.type === 'r' && p.color === color;
  };
  if (color === 'w') {
    clear.kingside = castling.includes('K') && rookAt('h1');
    clear.queenside = castling.includes('Q') && rookAt('a1');
  } else {
    clear.kingside = castling.includes('k') && rookAt('h8');
    clear.queenside = castling.includes('q') && rookAt('a8');
  }
  return clear;
}

/** Can `color` castle right now (a legal castling move exists in this position)? */
export function canCastleNow(state: GameState, color: Color): boolean {
  const avail = isCastlingAvailable(state, color);
  if (!avail.kingside && !avail.queenside) return false;
  const kingFrom = color === 'w' ? 'e1' : 'e8';
  const fen = state.fen.split(' ');
  fen[1] = color;
  return legalMoves(fen.join(' ')).some((m) => m.piece === 'k' && m.from === kingFrom && Math.abs(m.to.charCodeAt(0) - m.from.charCodeAt(0)) === 2);
}

/** Promotion choices for `color`: queen always, plus drafted-army piece types. */
export function allowedPromotions(state: GameState, color: Color): PT[] {
  const army = state.mono?.army[color];
  const out: PT[] = ['q'];
  if (!army) return ['q', 'r', 'b', 'n'];
  if (army.r) out.push('r');
  if (army.b) out.push('b');
  if (army.n) out.push('n');
  return out;
}

/* ------------------------------ drafting AI ------------------------------ */

const PRESET_COUNTS: Record<MonoPresetId, DraftCounts> = {
  standard: { r: 2, b: 2, n: 2 },
  balanced: { r: 2, b: 0, n: 4 },
  rookwall: { r: 4, b: 0, n: 0 },
  knightswarm: { r: 0, b: 0, n: 6 },
  bishopbattery: { r: 0, b: 6, n: 0 },
};

/** Heuristic matchup score of a build against the opponent's drafted counts. */
export function buildMatchScore(mine: DraftCounts, opp: DraftCounts | null): number {
  const rep = validateBuildCounts(mine);
  let score = rep.points * 10;
  score -= rep.pieces < 6 ? (6 - rep.pieces) * 14 : 0; // empty back-rank squares
  if (mine.r >= 2) score += 10; // castling both wings
  else if (mine.r === 1) score += 4;
  if (mine.b > 0 && mine.b < 6) score += 6; // bishops of both colors handled by validation; mixed armies cover more
  if (opp) {
    score += mine.n * opp.r * 3; // knights fork slow rooks
    score += mine.b * opp.n * 3; // bishops outrange knights on diagonals
    score += mine.r * opp.b * 2; // rooks batter bishops on open files
    score += mine.r * opp.r * 1; // rook exchanges favor the rook-rich side's rights? slight
    if (opp.r === 0) score += 8; // enemy cannot castle
    if (opp.n >= 5) score += mine.b * 4; // swarm insurance: diagonal control
    if (opp.b >= 5) score += mine.n * 4;
  }
  return score;
}

/**
 * Draft an army for the AI. Easy always takes Standard; tiers widen the pool.
 * `opponentDraft` (the human's placement, if known) steers the counter-picks
 * at Super/Ultimate. The result is always a legal placement for `color`.
 */
export function draftAI(difficulty: Difficulty, opponentDraft?: MonoDraft | null, color: Color = 'w'): MonoDraft {
  const oppCounts = opponentDraft ? countsOf(opponentDraft) : null;
  const pick = (pool: MonoPresetId[]): DraftCounts => PRESET_COUNTS[pool[Math.floor(Math.random() * pool.length)]];
  const bestOf = (builds: DraftCounts[]): DraftCounts =>
    builds.reduce((best, c) => (buildMatchScore(c, oppCounts) > buildMatchScore(best, oppCounts) ? c : best), builds[0]);

  let counts: DraftCounts;
  switch (difficulty) {
    case 'easy':
      counts = PRESET_COUNTS.standard;
      break;
    case 'medium':
      counts = pick(['standard', 'balanced']);
      break;
    case 'advanced':
      counts = pick(['balanced', 'rookwall', 'standard']);
      break;
    case 'super':
      counts = bestOf(PRESET_ORDER.map((p) => PRESET_COUNTS[p]));
      break;
    case 'ultimate':
      counts = bestOf(allLegalBuilds());
      break;
  }
  const arranged = arrangementForCounts(counts, color, Math.random);
  if (arranged && validateDraft(arranged, color).valid) return arranged;
  // absolute fallback: the Standard arrangement (legal for either color by file)
  return arrangementForCounts(PRESET_COUNTS.standard, color, () => 0.5) ?? { ...PRESETS.standard.draft };
}
