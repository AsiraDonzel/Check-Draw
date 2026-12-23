export type Color = 'w' | 'b';
export type PT = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Difficulty = 'easy' | 'medium' | 'advanced' | 'super' | 'ultimate';
export type ReverseMode = 'rotate' | 'extra';
/** Game variant: classic Check & Draw (deck), Royal Queen, Mono-Army, Three-Check (rush), Crazyhouse, Fog of War, Progressive/Marseillais, Racing Kings (all classic-only, no deck). 'royalDeck'/'monoDeck'/'rushDeck' are legacy-only (deck combos removed; old saves are normalized on load). */
export type Variant = 'classic' | 'royal' | 'royalDeck' | 'mono' | 'monoDeck' | 'rush' | 'rushDeck' | 'crazyhouse' | 'fog' | 'progressive' | 'racing';

export type ProgSubmode = 'marseillais' | 'progressive';

/** Mono-Army draft: back-rank files a,b,c,f,g,h mapped to drafted piece types (r/b/n only). Missing file = intentionally empty. */
export type DraftFile = 'a' | 'b' | 'c' | 'f' | 'g' | 'h';
export type MonoDraft = Partial<Record<DraftFile, PT>>;
export type DraftMode = 'independent' | 'mirror' | 'preset' | 'custom';
export type MonoPresetId = 'standard' | 'balanced' | 'rookwall' | 'knightswarm' | 'bishopbattery';

/** Mono-Army tracking state (see variants/monoArmy.ts). Present only in mono games. */
export interface MonoState {
  /** drafted piece counts per color (r/b/n keys) */
  army: { w: Partial<Record<PT, number>>; b: Partial<Record<PT, number>> };
  /** back-rank squares left intentionally empty by the draft (e.g. 'c1', 'f8') */
  emptySquares: string[];
}

/** Three-Check (Check Rush) tracking state (see variants/threeCheck.ts). Present only in rush games. */
export interface RushState {
  /** checks needed to win, 5..15 */
  target: number;
  /** per-player check tallies */
  checkCount: { w: number; b: number };
  /** position-identity occurrences for threefold repetition (counters ignored) */
  positions: Record<string, number>;
}

/** Crazyhouse tracking state (see variants/crazyhouse.ts). Present only in crazyhouse games. */
export interface CrazyState {
  /** captured pieces held for dropping, per player (piece types; kings never held) */
  reserve: { w: PT[]; b: PT[] };
  /** position-identity occurrences for threefold repetition (identity INCLUDES reserves) */
  positions: Record<string, number>;
}

/** Fog of War tracking state (see variants/fogOfWar.ts). Present only in fog games. */
export interface FogState {
  /** true-board position-identity occurrences for threefold repetition */
  positions: Record<string, number>;
}

/** Progressive / Marseillais (Multi-Move Chess) tracking state (see variants/progressiveMarseillais.ts). Present only in progressive games. */
export interface ProgState {
  submode: ProgSubmode;
  /** intermediate moves may leave own king in check (must still resolve by turn end); default ON */
  passingThrough: boolean;
  /** capturing the king ends the game; default OFF (standard checkmate) */
  captureKing: boolean;
  /** 0-based global turn index (turn 0 = White's first turn) */
  turnIndex: number;
  /** N for the current turn */
  turnN: number;
  /** single moves still to make in the current turn */
  movesRemaining: number;
  /** single moves already made in the current turn */
  movesMadeThisTurn: number;
  /** SAN texts of the current turn's single moves so far */
  turnMoves: string[];
  /** summary of the most recently completed turn (for the HUD/toasts) */
  lastTurnSummary?: { color: Color; moves: string[]; n: number } | null;
  /** the most recent single move (en passant is judged against this) */
  lastSingleMove: { from: string; to: string; piece: PT; double: boolean } | null;
  /** position-identity occurrences at turn boundaries (board + side to move + en passant) */
  positions: Record<string, number>;
}

/** Racing Kings tracking state (see variants/racingKings.ts). Present only in racing games. */
export interface RacingState {
  /** position-identity occurrences for threefold repetition (board + side to move + en passant) */
  positions: Record<string, number>;
}

export type CardKind =
  | 'number'
  | 'skip'
  | 'reverse'
  | 'wild'
  | 'swap'
  | 'supports'
  | 'minor'
  | 'capture'
  | 'pawn'
  | 'copycat'
  | 'redraw'
  | 'quiet'
  | 'color'
  | 'checkOrder';

export interface Card {
  id: string;
  kind: CardKind;
  value?: number;
}

export type ConstraintKind = 'capture' | 'pawn' | 'copycat' | 'quiet' | 'color' | 'check' | 'wild';

export interface Constraint {
  kind: ConstraintKind;
  /** the player who must obey the constraint */
  target: Color;
  pieceType?: PT;
  squareColor?: 'light' | 'dark';
  source: CardKind;
}

export type PendingKind = 'supports' | 'minor';
export type Mode = 'move' | 'placement' | 'draw' | 'over';

export interface HistoryEntry {
  ply: number;
  color: Color;
  text: string;
  from?: string;
  to?: string;
}

export interface LogEntry {
  id: number;
  by: Color | null;
  card?: Card;
  text: string;
  fizzled?: boolean;
}

export interface GameResult {
  type: 'checkmate' | 'stalemate' | 'draw' | 'queen-capture' | 'three-check';
  winner?: Color;
  reason: string;
  /** how a queen-capture win happened: direct capture, exposed capture, or mate-equivalent (no legal response); 'rush-target' = Three-Check target reached; 'drop' = Crazyhouse drop-delivered mate; 'king-capture' = Fog of War king captured; 'race-finish' = Racing Kings king reached the back rank */
  via?: 'capture' | 'exposed' | 'mate' | 'rush-target' | 'drop' | 'king-capture' | 'race-finish';
}

/** Royal Queen tracking state (see variants/royalQueen.ts). Present only in royal modes. */
export interface RoyalState {
  /** last 4 squares each queen occupied, deduplicated, most recent first */
  queenHistory: { w: string[]; b: string[] };
  /** turns since a fresh queen move, per queen owner, clamped 0..4 */
  exposureCounter: { w: number; b: number };
  /** total checks delivered (by either player) that left a royal queen in check */
  checkCount: number;
  /** who delivered the most recent check, if any */
  lastCheckBy: Color | null;
}

export interface MoveInput {
  from: string;
  to: string;
  promotion?: PT;
}

/** A Crazyhouse drop: place a reserve piece on an empty square. */
export interface DropInput {
  drop: PT;
  to: string;
}

export type AnyMoveInput = MoveInput | DropInput;

export interface GameState {
  fen: string;
  deck: Card[];
  discard: Card[];
  /** card currently drawn and awaiting resolution */
  drawn: Card | null;
  drawnNullified: boolean;
  /** the player who has to draw / resolve (the player who just moved) */
  drawer: Color | null;
  mode: Mode;
  pending: { w: PendingKind | null; b: PendingKind | null };
  constraint: Constraint | null;
  skipFor: Color | null;
  history: HistoryEntry[];
  log: LogEntry[];
  captured: { w: PT[]; b: PT[] };
  lastMove: { from: string; to: string } | null;
  lastMovedType: PT | null;
  reverseCount: number;
  reverseMode: ReverseMode;
  redrawChain: number;
  result: GameResult | null;
  ply: number;
  /** active variant; undefined in saves from before Royal Queen existed (= 'classic') */
  variant?: Variant;
  /** three-check win enabled (Royal Queen only); undefined = on */
  threeCheckEnabled?: boolean;
  /** Royal Queen tracking; null/absent in classic games */
  royal?: RoyalState | null;
  /** Mono-Army tracking; null/absent in non-mono games */
  mono?: MonoState | null;
  /** Three-Check tracking; null/absent in non-rush games */
  rush?: RushState | null;
  /** Crazyhouse tracking; null/absent in non-crazyhouse games */
  crazy?: CrazyState | null;
  /** Fog of War tracking; null/absent in non-fog games */
  fog?: FogState | null;
  /** Progressive / Marseillais tracking; null/absent in non-progressive games */
  prog?: ProgState | null;
  /** Racing Kings tracking; null/absent in non-racing games */
  racing?: RacingState | null;
  /** square of the most recent Crazyhouse drop (for the drop burst animation); null after any normal move */
  lastDrop?: string | null;
}

export interface CardChoice {
  pieceType?: PT;
  squareColor?: 'light' | 'dark';
  swap?: [string, string];
}

export type ChoiceKind = 'pieceType' | 'squareColor' | 'swap';

export interface ResolveResult {
  state: GameState;
  status: 'resolved' | 'fizzled' | 'needsChoice' | 'invalid' | 'redraw';
  message: string;
  choice?: ChoiceKind;
  swap?: { a: string; b: string };
}

export interface Settings {
  difficulty: Difficulty;
  reverseMode: ReverseMode;
  hardMode: boolean;
  animations: boolean;
  sound: boolean;
  colorblind: boolean;
  playerColor: Color;
  variant: Variant;
  /** three-check win (Royal Queen only); undefined = on */
  threeCheck?: boolean;
  /** Mono-Army draft mode (mono variants only) */
  monoDraftMode?: DraftMode;
  /** Mono-Army human draft placement by file */
  monoDraft?: MonoDraft | null;
  /** last Mono-Army preset picked by the human */
  monoPreset?: MonoPresetId;
  /** Three-Check target (5..15, default 10) */
  rushTarget?: number;
  /** Fog of War assist: dotted threat border around fog squares next to your king (default off) */
  fogThreatWarning?: boolean;
  /** Fog of War assist: last-seen enemy ghost markers (default off) */
  fogLastSeen?: boolean;
  /** Progressive / Marseillais sub-mode (default 'marseillais') */
  progSubmode?: ProgSubmode;
  /** Progressive: passing through check allowed (default ON; undefined = on) */
  progPassingThrough?: boolean;
  /** Progressive: capturing the king wins (default OFF) */
  progCaptureKing?: boolean;
  /** Racing Kings: show faint shortest-path arrows when the king is selected (default OFF) */
  racingPathPreview?: boolean;
}
