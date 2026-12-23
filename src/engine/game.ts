import { Chess } from 'chess.js';
import type { Card, Color, DropInput, GameState, MonoDraft, MoveInput, PT, ReverseMode, Variant } from './types';
import { buildDeck, shuffle } from './deck';
import type { Rng } from './deck';
import { FILES, START_FEN, other, turnOf } from './chess';
import { addLog, getLegalMoves, placementResult, startTurn } from './cards';
import { applyRoyalMove, applyRoyalPlacement, createRoyalState, isRoyal, startingFenForVariant } from '../variants/royalQueen';
import { PRESETS, createMonoState, setupBoard } from '../variants/monoArmy';
import { createRushState, finishRushEvent, isRush } from '../variants/threeCheck';
import { addToReserve, createCrazyState, dropNotation, dropResultFen, finishCrazyEvent, isCrazy, isLegalDrop } from '../variants/crazyhouse';
import { createFogState, finishFogEvent, fogFenAfter, fogLegalMoves, isFog } from '../variants/fogOfWar';
import { applyProgMove, createProgState, isProg } from '../variants/progressiveMarseillais';
import type { ProgOpts } from '../variants/progressiveMarseillais';
import { RACING_START_FEN, createRacingState, finishRacingEvent, isRacing, racingFenAfter, racingLegalMoves } from '../variants/racingKings';

export interface MonoDrafts {
  w: MonoDraft;
  b: MonoDraft;
}

export function createGame(reverseMode: ReverseMode, rng: Rng = Math.random, fen: string = START_FEN, variant: Variant = 'classic', threeCheck = true, monoDrafts?: MonoDrafts, rushTarget = 10, progOpts?: ProgOpts): GameState {
  const royalGame = variant === 'royal' || variant === 'royalDeck';
  const monoGame = variant === 'mono' || variant === 'monoDeck';
  const rushGame = variant === 'rush' || variant === 'rushDeck';
  const crazyGame = variant === 'crazyhouse';
  const fogGame = variant === 'fog';
  const progGame = variant === 'progressive';
  const racingGame = variant === 'racing';
  const monoFen = monoGame ? setupBoard(monoDrafts?.w ?? PRESETS.standard.draft, monoDrafts?.b ?? PRESETS.standard.draft) : null;
  // Racing Kings has its own non-standard setup (kings on b1/b8); a custom FEN is honoured as-is.
  const racingFen = racingGame ? (fen === START_FEN ? RACING_START_FEN : fen) : null;
  const startFen = monoFen ?? racingFen ?? startingFenForVariant(fen, variant);
  const base: GameState = {
    fen: startFen,
    deck: shuffle(buildDeck(), rng),
    discard: [],
    drawn: null,
    drawnNullified: false,
    drawer: null,
    mode: 'move',
    pending: { w: null, b: null },
    constraint: null,
    skipFor: null,
    history: [],
    log: [],
    captured: { w: [], b: [] },
    lastMove: null,
    lastMovedType: null,
    reverseCount: 0,
    reverseMode,
    redrawChain: 0,
    result: null,
    ply: 0,
    variant,
    threeCheckEnabled: royalGame ? threeCheck : undefined,
    royal: royalGame ? createRoyalState(startingFenForVariant(fen, variant)) : null,
    mono: monoGame ? createMonoState(monoDrafts?.w ?? PRESETS.standard.draft, monoDrafts?.b ?? PRESETS.standard.draft) : null,
    rush: rushGame ? createRushState(startFen, rushTarget) : null,
    crazy: crazyGame ? createCrazyState(startFen) : null,
    fog: fogGame ? createFogState(startFen) : null,
    prog: progGame ? createProgState(startFen, progOpts) : null,
    racing: racingGame ? createRacingState(startFen) : null,
    lastDrop: null,
  };
  return startTurn(base);
}

/**
 * Central move resolution: the standard chess move, with the active variant
 * module consulted before (legality / exposure snapshot) and after (exposure
 * + check counters, variant win conditions). Classic games use chess.js.
 */
export function resolveMove(state: GameState, input: MoveInput): GameState | null {
  if (isRoyal(state)) return applyRoyalMove(state, input);
  return applyMove(state, input);
}

/** Apply a normal chess move (must be inside the constrained legal set). Returns null if illegal. */
export function applyMove(state: GameState, input: MoveInput): GameState | null {
  if (isRoyal(state)) return applyRoyalMove(state, input);
  if (isFog(state)) return applyFogMove(state, input);
  if (isProg(state)) return applyProgMove(state, input);
  if (isRacing(state)) return applyRacingMove(state, input);
  if (state.mode !== 'move' || state.result) return null;
  const promo = input.promotion ?? 'q';
  const legal = getLegalMoves(state).find(
    (m) => m.from === input.from && m.to === input.to && (!m.promotion || m.promotion === promo),
  );
  if (!legal) return null;
  const chess = new Chess(state.fen);
  const m = chess.move({ from: input.from, to: input.to, promotion: legal.promotion });
  const mover = m.color as Color;
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (m.captured) captured[other(mover)].push(m.captured as PT);
  // Crazyhouse: the captured piece (type at capture — a promoted queen stays
  // a queen) joins the mover's reserve in the mover's colour.
  const crazyNext = isCrazy(state) && m.captured ? addToReserve(state, mover, m.captured as PT) : state.crazy;

  const ply = state.ply + 1;
  // no-deck variants on the classic core (mono/rush classic) skip the draw phase
  const deckMode = state.variant === undefined || state.variant === 'classic' || state.variant === 'royalDeck' || state.variant === 'monoDeck' || state.variant === 'rushDeck';
  let s: GameState = {
    ...state,
    fen: chess.fen(),
    history: [...state.history, { ply, color: mover, text: m.san, from: m.from, to: m.to }],
    captured,
    lastMove: { from: m.from, to: m.to },
    lastMovedType: m.piece as PT,
    constraint: null,
    ply,
    crazy: crazyNext,
    lastDrop: null,
    mode: deckMode ? 'draw' : 'move',
    drawer: deckMode ? mover : null,
  };

  if (isCrazy(state)) {
    // Crazyhouse terminal state must count the opponent's DROPS as replies,
    // so chess.js's own mate/stalemate verdicts are not authoritative here.
    s = finishCrazyEvent(s, mover, chess, { drop: false });
    if (s.result?.type === 'checkmate') {
      s = addLog(s, { by: mover, text: `Checkmate! ${mover === 'w' ? 'White' : 'Black'} wins.` });
    } else if (s.result?.type === 'stalemate') {
      s = addLog(s, { by: null, text: 'Stalemate — the game is a draw.' });
    } else if (s.result) {
      s = addLog(s, { by: null, text: `Draw — ${s.result.reason}.` });
    }
  } else if (chess.isCheckmate()) {
    s = { ...s, mode: 'over', drawer: null, result: { type: 'checkmate', winner: mover, reason: 'Checkmate' } };
    s = addLog(s, { by: mover, text: `Checkmate! ${mover === 'w' ? 'White' : 'Black'} wins — no card is drawn.` });
  } else if (isRush(state)) {
    // Three-Check: count the check (never for king moves — castling counts via
    // the rook; never for a Check-Order-forced check), then repetition.
    // Checkmate above already took priority over the tally.
    const viaCheckOrder = state.constraint?.kind === 'check' && state.constraint.target === mover;
    const castled = m.flags.includes('k') || m.flags.includes('q');
    const gaveCheck = chess.isCheck() && (m.piece !== 'k' || castled) && !viaCheckOrder;
    s = finishRushEvent(s, mover, gaveCheck);
    if (!s.result && chess.isStalemate()) {
      s = { ...s, mode: 'over', drawer: null, result: { type: 'stalemate', reason: 'Stalemate' } };
      s = addLog(s, { by: null, text: 'Stalemate — the game is a draw.' });
    } else if (!s.result && (chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves())) {
      s = { ...s, mode: 'over', drawer: null, result: { type: 'draw', reason: chess.isInsufficientMaterial() ? 'Insufficient material' : 'Fifty-move rule' } };
      s = addLog(s, { by: null, text: `Draw — ${s.result!.reason}.` });
    }
  } else if (chess.isStalemate()) {
    s = { ...s, mode: 'over', drawer: null, result: { type: 'stalemate', reason: 'Stalemate' } };
    s = addLog(s, { by: null, text: 'Stalemate — the game is a draw.' });
  } else if (chess.isInsufficientMaterial() || chess.isDrawByFiftyMoves()) {
    s = { ...s, mode: 'over', drawer: null, result: { type: 'draw', reason: chess.isInsufficientMaterial() ? 'Insufficient material' : 'Fifty-move rule' } };
    s = addLog(s, { by: null, text: `Draw — ${s.result!.reason}.` });
  }
  return s;
}

/** Apply a Fog of War move (pseudo-legal: no castling, no self-check restriction, kings capturable). Returns null if illegal. */
export function applyFogMove(state: GameState, input: MoveInput): GameState | null {
  if (state.mode !== 'move' || state.result) return null;
  const promo = input.promotion ?? 'q';
  const m = fogLegalMoves(state).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));
  if (!m) return null;
  const mover = turnOf(state.fen);
  const { fen, capturedType } = fogFenAfter(state, m);
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (capturedType) captured[other(mover)].push(capturedType);
  const san =
    m.piece === 'p'
      ? `${m.captured ? `${FILES[m.from.charCodeAt(0) - 97]}x` : ''}${m.to}${m.promotion ? `=${m.promotion.toUpperCase()}` : ''}`
      : `${m.piece.toUpperCase()}${m.captured ? 'x' : ''}${m.to}`;
  const ply = state.ply + 1;
  let s: GameState = {
    ...state,
    fen,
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
  s = finishFogEvent(s, mover, capturedType);
  if (s.result?.via === 'king-capture') {
    s = addLog(s, { by: mover, text: `King captured! ${mover === 'w' ? 'White' : 'Black'} wins.` });
  } else if (s.result?.type === 'stalemate') {
    s = addLog(s, { by: null, text: 'Stalemate — the game is a draw.' });
  } else if (s.result) {
    s = addLog(s, { by: null, text: `Draw — ${s.result.reason}.` });
  }
  return s;
}

/** Apply a Racing Kings move (standard movement, no check/castling, kings uncapturable, king adjacency enforced). Returns null if illegal. */
export function applyRacingMove(state: GameState, input: MoveInput): GameState | null {
  if (state.mode !== 'move' || state.result) return null;
  const promo = input.promotion ?? 'q';
  const m = racingLegalMoves(state).find((x) => x.from === input.from && x.to === input.to && (!x.promotion || x.promotion === promo));
  if (!m) return null;
  const mover = turnOf(state.fen);
  const { fen, capturedType } = racingFenAfter(state, m);
  const captured = { w: [...state.captured.w], b: [...state.captured.b] };
  if (capturedType) captured[other(mover)].push(capturedType);
  const san =
    m.piece === 'p'
      ? `${m.captured ? `${FILES[m.from.charCodeAt(0) - 97]}x` : ''}${m.to}${m.promotion ? `=${m.promotion.toUpperCase()}` : ''}`
      : `${m.piece.toUpperCase()}${m.captured ? 'x' : ''}${m.to}`;
  const ply = state.ply + 1;
  let s: GameState = {
    ...state,
    fen,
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
  s = finishRacingEvent(s, mover);
  if (s.result?.via === 'race-finish') {
    s = addLog(s, { by: mover, text: `Racing Kings! ${mover === 'w' ? 'White' : 'Black'} king reached the finish rank.` });
  } else if (s.result?.type === 'stalemate') {
    s = addLog(s, { by: null, text: 'Stalemate — the game is a draw.' });
  } else if (s.result) {
    s = addLog(s, { by: null, text: `Draw — ${s.result.reason}.` });
  }
  return s;
}

/** Apply a Crazyhouse drop: place a reserve piece on an empty square instead of moving. Returns null if illegal. */
export function applyDrop(state: GameState, input: DropInput): GameState | null {
  if (!isCrazy(state) || state.mode !== 'move' || state.result) return null;
  const mover = turnOf(state.fen);
  if (!isLegalDrop(state, { piece: input.drop, to: input.to }, mover)) return null;
  const res = dropResultFen(state.fen, mover, input.drop, input.to);
  if (!res) return null;
  const reserve = { w: [...(state.crazy!.reserve.w)], b: [...(state.crazy!.reserve.b)] };
  const idx = reserve[mover].indexOf(input.drop);
  if (idx < 0) return null;
  reserve[mover].splice(idx, 1);
  const ply = state.ply + 1;
  let s: GameState = {
    ...state,
    fen: res.fen,
    crazy: { reserve, positions: state.crazy!.positions },
    history: [...state.history, { ply, color: mover, text: dropNotation(input.drop, input.to), from: input.to, to: input.to }],
    lastMove: { from: input.to, to: input.to },
    lastDrop: input.to,
    lastMovedType: input.drop,
    constraint: null,
    ply,
    mode: 'move',
    drawer: null,
  };
  s = finishCrazyEvent(s, mover, res.chess, { drop: true });
  if (s.result?.type === 'checkmate') {
    s = addLog(s, { by: mover, text: `Drop mate! ${mover === 'w' ? 'White' : 'Black'} wins.` });
  } else if (s.result?.type === 'stalemate') {
    s = addLog(s, { by: null, text: 'Stalemate — the game is a draw.' });
  } else if (s.result) {
    s = addLog(s, { by: null, text: `Draw — ${s.result.reason}.` });
  }
  return s;
}

/** Apply a pending placement (replaces the move). Returns null if illegal. */
export function applyPlacement(state: GameState, type: PT, sq: string): GameState | null {
  if (isRoyal(state)) return applyRoyalPlacement(state, type, sq);
  if (state.mode !== 'placement') return null;
  const player = turnOf(state.fen);
  const res = placementResult(state.fen, player, type, sq, state);
  if (!res) return null;
  const deckMode = state.variant === undefined || state.variant === 'classic' || state.variant === 'royalDeck' || state.variant === 'monoDeck' || state.variant === 'rushDeck';
  const ply = state.ply + 1;
  let s: GameState = {
    ...state,
    fen: res.fen,
    pending: { ...state.pending, [player]: null },
    constraint: null,
    lastMove: { from: sq, to: sq },
    lastMovedType: type,
    history: [...state.history, { ply, color: player, text: `+${type.toUpperCase()}@${sq}`, from: sq, to: sq }],
    ply,
    mode: deckMode ? 'draw' : 'move',
    drawer: deckMode ? player : null,
  };
  if (isRush(state)) {
    const rc = (res as { chess?: Chess }).chess;
    s = finishRushEvent(s, player, !!rc && rc.isCheck() && !rc.isCheckmate());
  }
  return s;
}

/** Draw the top card (reshuffling the discard pile if needed). */
export function drawCard(state: GameState, rng: Rng = Math.random): GameState {
  let s = state;
  if (s.deck.length === 0) {
    s = addLog({ ...s, deck: shuffle(s.discard, rng), discard: [] }, { by: null, text: 'Deck empty — discard pile reshuffled.' });
  }
  const [card, ...rest] = s.deck as [Card, ...Card[]];
  const nullified = s.skipFor !== null && s.skipFor === s.drawer;
  return { ...s, deck: rest, drawn: card, drawnNullified: nullified, skipFor: nullified ? null : s.skipFor };
}
