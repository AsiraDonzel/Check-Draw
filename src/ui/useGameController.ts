import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AnyMoveInput, Card, CardChoice, ChoiceKind, Color, DropInput, GameState, MonoDraft, MoveInput, PT, Settings } from '../engine/types';
import { applyDrop, applyMove, applyPlacement, createGame, drawCard } from '../engine/game';
import { finishNullified, getLegalMoves, placementOptions, resolveCard, sideInCheck, swapPartners, swapResult } from '../engine/cards';
import { askAI, disposeAI } from '../engine/aiClient';
import { CARD_SPECS, cardName } from '../engine/deck';
import { PIECE_NAMES, humanColorOf, other, parseFen, pieceAt, turnOf } from '../engine/chess';
import { PRESETS, draftAI, mirrorDraft } from '../variants/monoArmy';
import { createCrazyState, emptySquares, generateDropMoves, isCrazy } from '../variants/crazyhouse';
import { fogLegalMoves, isFog, visibleEnemyPieces } from '../variants/fogOfWar';
import { createProgState, isKingInCheck as progKingInCheck, isProg, progLegalMoves } from '../variants/progressiveMarseillais';
import { createRacingState, isRacing, racingLegalMoves } from '../variants/racingKings';
import type { FogFeedItem } from './Panels';
import { play, setSoundEnabled, unlockAudio } from './sound';
import type { CardViewState } from './CardDraw';
import type { ToastItem } from './Effects';

const KEY = 'checkdraw.save.v1';

type Prompt =
  | { kind: 'wild' | 'color'; resolve: (c: CardChoice) => void }
  | { kind: 'swap'; first: string | null; second: string | null; resolve: (c: CardChoice) => void };

interface Save {
  settings: Settings;
  game: GameState | null;
  /** undo stack: snapshots taken just before each of the human's moves */
  past?: GameState[];
  /** redo stack */
  future?: GameState[];
}

const isValidGame = (g: unknown): g is GameState =>
  !!g && typeof (g as GameState).fen === 'string' && Array.isArray((g as GameState).deck);

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const defaultSettings = (): Settings => ({
  difficulty: 'medium',
  reverseMode: 'rotate',
  hardMode: false,
  animations: !reducedMotion(),
  sound: true,
  colorblind: false,
  playerColor: 'w',
  variant: 'classic',
  threeCheck: true,
  monoDraftMode: 'independent',
  monoDraft: { ...PRESETS.standard.draft },
  monoPreset: 'standard',
  rushTarget: 10,
});

function loadSave(): Save | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Save;
    if (!s.settings) return null;
    // Deck combinations were removed: legacy royalDeck/monoDeck/rushDeck saves convert to the no-deck variants.
    const normVariant = (v: unknown) => (v === 'royalDeck' ? 'royal' : v === 'monoDeck' ? 'mono' : v === 'rushDeck' ? 'rush' : v);
    if (s.settings) (s.settings as { variant?: unknown }).variant = normVariant(s.settings.variant);
    if (s.game && isValidGame(s.game)) s.game.variant = normVariant(s.game.variant) as GameState['variant'];
    if (!s.game || !isValidGame(s.game)) s.game = null;
    s.past = Array.isArray(s.past) ? s.past.filter(isValidGame) : [];
    s.future = Array.isArray(s.future) ? s.future.filter(isValidGame) : [];
    for (const g of [...s.past, ...s.future]) g.variant = normVariant(g.variant) as GameState['variant'];
    // Defensive: a crazyhouse save must always carry its tracking state.
    const fixCrazy = (g: GameState) => {
      if (g.variant === 'crazyhouse' && !g.crazy) g.crazy = createCrazyState(g.fen);
    };
    if (s.game) fixCrazy(s.game);
    [...s.past, ...s.future].forEach(fixCrazy);
    // Defensive: a progressive save must always carry its tracking state.
    const fixProg = (g: GameState) => {
      if (g.variant === 'progressive' && !g.prog) {
        g.prog = createProgState(g.fen, {
          submode: s.settings?.progSubmode ?? 'marseillais',
          passingThrough: s.settings?.progPassingThrough ?? true,
          captureKing: s.settings?.progCaptureKing ?? false,
        });
      }
    };
    if (s.game) fixProg(s.game);
    [...s.past, ...s.future].forEach(fixProg);
    // Defensive: a racing save must always carry its tracking state.
    const fixRacing = (g: GameState) => {
      if (g.variant === 'racing' && !g.racing) g.racing = createRacingState(g.fen);
    };
    if (s.game) fixRacing(s.game);
    [...s.past, ...s.future].forEach(fixRacing);
    return s;
  } catch {
    return null;
  }
}

export function useGameController() {
  const saved = useMemo(loadSave, []);
  const [settings, setSettings] = useState<Settings>(() => ({ ...defaultSettings(), ...(saved?.settings ?? {}) }));
  const [game, setGame] = useState<GameState | null>(saved?.game ?? null);
  const [screen, setScreen] = useState<'start' | 'game'>(saved?.game ? 'game' : 'start');
  const [busy, setBusy] = useState(false);
  const [thinking, setThinking] = useState(false);
  /** true while the human's card draw is paused, waiting for a click on the deck */
  const [awaitingDraw, setAwaitingDraw] = useState(false);
  const [past, setPast] = useState<GameState[]>(saved?.past ?? []);
  const [future, setFuture] = useState<GameState[]>(saved?.future ?? []);
  const [cardView, setCardView] = useState<CardViewState | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [pulseSq, setPulseSq] = useState<string[]>([]);
  const [deckPulse, setDeckPulse] = useState(false);
  const [shake, setShake] = useState(false);

  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  /** Crazyhouse: reserve piece type currently selected for dropping */
  const [dropPiece, setDropPiece] = useState<PT | null>(null);
  /** Fog of War notification feed + last-seen enemy markers */
  const [fogFeed, setFogFeed] = useState<FogFeedItem[]>([]);
  const [lastSeenEnemies, setLastSeenEnemies] = useState<Map<string, PT>>(new Map());
  const fogPrevRef = useRef<{ fen: string; historyLen: number; enemies: Map<string, PT>; capHuman: number; capOpp: number } | null>(null);
  const fogIdRef = useRef(0);
  const [placeType, setPlaceType] = useState<PT | null>(null);
  const [placeSq, setPlaceSq] = useState<string | null>(null);

  const gameRef = useRef<GameState | null>(game);
  const settingsRef = useRef(settings);
  const runRef = useRef(0);
  const timers = useRef(new Set<number>());
  const toastId = useRef(0);
  const promptRef = useRef<Prompt | null>(null);
  promptRef.current = prompt;
  const pastRef = useRef(past);
  pastRef.current = past;
  const futureRef = useRef(future);
  futureRef.current = future;
  const awaitingDrawRef = useRef(false);
  awaitingDrawRef.current = awaitingDraw;
  const drawWaitRef = useRef<{ resolve: () => void } | null>(null);

  /* ------------------------------ helpers ------------------------------ */
  const commit = useCallback((g: GameState | null) => {
    gameRef.current = g;
    setGame(g);
  }, []);

  const sleep = useCallback(
    (ms: number) =>
      new Promise<void>((res) => {
        const id = window.setTimeout(() => {
          timers.current.delete(id);
          res();
        }, ms);
        timers.current.add(id);
      }),
    [],
  );
  const tm = (ms: number) => (settingsRef.current.animations ? ms : Math.round(ms * 0.25));

  const toast = useCallback((text: string, kind: ToastItem['kind'] = 'info') => {
    const id = ++toastId.current;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    const tid = window.setTimeout(() => {
      timers.current.delete(tid);
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 2800);
    timers.current.add(tid);
  }, []);

  const cancelAll = useCallback(() => {
    runRef.current++;
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current.clear();
    // release anything the (now stale) async flow is waiting on, so it can
    // observe the dead token and exit instead of hanging forever
    const dw = drawWaitRef.current;
    drawWaitRef.current = null;
    dw?.resolve();
    const pr = promptRef.current;
    if (pr && pr.kind !== 'swap') pr.resolve({});
    setToasts([]);
    setBusy(false);
    setThinking(false);
    setAwaitingDraw(false);
    setCardView(null);
    setPrompt(null);
    setPulseSq([]);
    setDeckPulse(false);
  }, []);

  const afterMoveFx = (prev: GameState, next: GameState) => {
    const capt = next.captured.w.length + next.captured.b.length > prev.captured.w.length + prev.captured.b.length;
    play(capt ? 'capture' : 'move');
    // Crazyhouse: a captured piece landing in the reserve gets a soft chime.
    if (capt && isCrazy(next)) play('reserve');
    if (capt && settingsRef.current.animations) {
      setShake(true);
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        setShake(false);
      }, 260);
      timers.current.add(id);
    }
  };

  /* ------------------------------ card flow ------------------------------ */
  const processDraw = async (token: number) => {
    const alive = () => runRef.current === token;
    let g = gameRef.current!;
    const human = humanColorOf(settingsRef.current.playerColor, g);
    const drawer = g.drawer as Color;
    const mine = drawer === human;

    // The human draws by clicking the deck themselves — pause here until
    // they do. (The AI draws automatically.)
    if (mine && !g.drawn) {
      setAwaitingDraw(true);
      await new Promise<void>((resolve) => {
        drawWaitRef.current = { resolve };
      });
      drawWaitRef.current = null;
      setAwaitingDraw(false);
      if (!alive()) return;
      g = gameRef.current!;
    }

    if (!g.drawn) {
      g = drawCard(g);
      commit(g);
    }
    const card = g.drawn as Card;
    const spec = CARD_SPECS[card.kind];

    setDeckPulse(true);
    play('card');
    setCardView({ card, phase: 'enter' });
    await sleep(tm(650));
    setDeckPulse(false);
    setCardView({ card, phase: 'flip' });
    await sleep(tm(700));
    if (!alive()) return;
    setCardView({ card, phase: 'show', caption: `${mine ? 'You' : 'AI'} drew ${cardName(card)}` });
    if (spec.tier !== 'number') play('chime');
    await sleep(tm(1200));
    if (!alive()) return;

    // Skip-nullified draw
    if (g.drawnNullified) {
      setCardView({ card, phase: 'show', stamp: 'NULLIFIED', nullified: true, fizzled: true, caption: 'Skip nullifies this card' });
      play('fizzle');
      toast(`${mine ? 'Your' : "AI's"} ${cardName(card)} was nullified by Skip`, 'fizzle');
      await sleep(tm(1300));
      if (!alive()) return;
      g = finishNullified(g);
      commit(g);
      setCardView((v) => (v ? { ...v, phase: 'exit' } : v));
      await sleep(tm(550));
      setCardView(null);
      return;
    }

    let res = resolveCard(g, card);
    let cardGone = false;
    while (res.status === 'needsChoice' || res.status === 'invalid') {
      let choice: CardChoice;
      const kind = (res.choice ?? 'swap') as ChoiceKind;
      if (mine) {
        if (kind === 'swap') {
          if (!cardGone) {
            setCardView((v) => (v ? { ...v, phase: 'exit' } : v));
            await sleep(tm(550));
            setCardView(null);
            cardGone = true;
          }
        }
        choice = await new Promise<CardChoice>((resolve) => {
          setPrompt(kind === 'swap' ? { kind: 'swap', first: null, second: null, resolve } : { kind: kind === 'pieceType' ? 'wild' : 'color', resolve });
        });
      } else {
        setThinking(true);
        const t0 = Date.now();
        choice = await askAI<CardChoice>({ op: 'choice', state: g, difficulty: settingsRef.current.difficulty, card });
        const wait = 500 - (Date.now() - t0);
        if (wait > 0) await sleep(wait);
        setThinking(false);
      }
      if (!alive()) return;
      res = resolveCard(g, card, choice);
    }

    const fizz = res.status === 'fizzled';
    const who = mine ? 'You' : 'AI';
    if (res.status === 'redraw') {
      toast(`${who}: Redraw — drawing again`, 'info');
      commit(res.state);
      setCardView((v) => (v ? { ...v, phase: 'exit' } : v));
      await sleep(tm(550));
      setCardView(null);
      return;
    }

    if (res.swap) {
      const { a, b } = res.swap;
      if (!cardGone) {
        setCardView((v) => (v ? { ...v, caption: res.message } : v));
        await sleep(tm(1000));
        setCardView((v) => (v ? { ...v, phase: 'exit' } : v));
        await sleep(tm(550));
        setCardView(null);
      }
      toast(`${who}: ${res.message}`, mine ? 'info' : 'ai');
      setPulseSq([a, b]);
      await sleep(tm(750));
      if (!alive()) return;
      play('card');
      commit(res.state);
      await sleep(tm(900));
      setPulseSq([]);
    } else {
      setCardView({
        card,
        phase: fizz ? 'fizzle' : 'show',
        fizzled: fizz,
        stamp: card.kind === 'skip' && !fizz ? 'SKIP' : undefined,
        caption: fizz ? `Fizzled — ${res.message}` : res.message,
      });
      if (fizz) {
        play('fizzle');
        toast(`Fizzled — ${res.message}`, 'fizzle');
      } else if (!mine) toast(`AI played ${cardName(card)}: ${res.message}`, 'ai');
      else toast(res.message, 'info');
      await sleep(tm(fizz ? 1300 : 1500));
      if (!alive()) return;
      commit(res.state);
      setCardView((v) => (v ? { ...v, phase: 'exit' } : v));
      await sleep(tm(550));
      setCardView(null);
      if (res.state.reverseCount !== g.reverseCount) {
        play('card');
        if (res.state.reverseMode === 'rotate') {
          const now = humanColorOf(settingsRef.current.playerColor, res.state);
          toast(`Sides swapped — you now control the ${now === 'w' ? 'White' : 'Black'} pieces`, 'info');
        }
        await sleep(tm(900));
      }
    }
    const top = res.state.log[0];
    if (top && !top.card && top.fizzled) toast(top.text, 'fizzle');
  };

  /* ------------------------------ AI turn ------------------------------ */
  const aiTurn = async (token: number) => {
    const alive = () => runRef.current === token;
    const g = gameRef.current!;
    const diff = settingsRef.current.difficulty;
    setThinking(true);
    const t0 = Date.now();
    if (g.mode === 'placement') {
      const p = await askAI<{ type: PT; square: string }>({ op: 'placement', state: g, difficulty: diff });
      const wait = 600 - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive()) return;
      setThinking(false);
      const ng = applyPlacement(g, p.type, p.square);
      if (!ng) throw new Error('AI produced an illegal placement');
      toast(`AI added a ${PIECE_NAMES[p.type]} on ${p.square}`, 'ai');
      play('chime');
      commit(ng);
      await sleep(tm(500));
    } else if (isProg(g)) {
      // Progressive AI returns a full N-move sequence; play it out move by move.
      const seq = await askAI<MoveInput[]>({ op: 'move', state: g, difficulty: diff });
      const wait = 550 - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive()) return;
      setThinking(false);
      if (!Array.isArray(seq) || !seq.length) throw new Error('AI produced no moves');
      let cur = g;
      for (let i = 0; i < seq.length; i++) {
        const ng = applyMove(cur, seq[i]);
        if (!ng) throw new Error('AI produced an illegal move');
        afterMoveFx(cur, ng);
        cur = ng;
        commit(cur);
        if (cur.result) break;
        if (i < seq.length - 1) await sleep(tm(420));
        if (!alive()) return;
      }
      const summary = cur.prog?.lastTurnSummary;
      if (!cur.result && summary && summary.color !== humanColorOf(settingsRef.current.playerColor, cur)) {
        toast(`AI: ${summary.moves.join(', ')}`, 'ai');
        play('turn');
      }
      await sleep(tm(450));
    } else {
      const mv = await askAI<AnyMoveInput>({ op: 'move', state: g, difficulty: diff });
      const wait = 550 - (Date.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive()) return;
      setThinking(false);
      const ng = 'drop' in mv ? applyDrop(g, mv) : applyMove(g, mv);
      if (!ng) throw new Error('AI produced an illegal move');
      if ('drop' in mv) {
        play('drop');
        toast(`AI dropped a ${PIECE_NAMES[mv.drop]} on ${mv.to}`, 'ai');
      } else {
        afterMoveFx(g, ng);
      }
      commit(ng);
      await sleep(tm(450));
    }
  };

  /* ------------------------------ driver ------------------------------ */
  const drive = useCallback(async () => {
    const token = ++runRef.current;
    const alive = () => runRef.current === token;
    setBusy(true);
    try {
      while (alive()) {
        const g = gameRef.current;
        if (!g || g.result || g.mode === 'over') break;
        if (g.mode === 'draw') {
          await processDraw(token);
          continue;
        }
        if (turnOf(g.fen) === humanColorOf(settingsRef.current.playerColor, g)) break;
        await aiTurn(token);
      }
    } catch (e) {
      console.error(e);
      toast('Something went wrong; please restart the game.', 'fizzle');
    } finally {
      if (alive()) {
        setBusy(false);
        setThinking(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------ lifecycle ------------------------------ */
  useEffect(() => {
    settingsRef.current = settings;
    setSoundEnabled(settings.sound);
  }, [settings]);

  useEffect(() => {
    if (gameRef.current && screen === 'game') void drive();
    return () => {
      cancelAll();
      disposeAI();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (game && screen === 'game') localStorage.setItem(KEY, JSON.stringify({ settings, game, past, future } satisfies Save));
      else localStorage.setItem(KEY, JSON.stringify({ settings, game: null, past: [], future: [] } satisfies Save));
    } catch {
      /* storage unavailable */
    }
  }, [game, settings, screen, past, future]);

  // reset local selection on every position change; announce check
  const fen = game?.fen;
  const result = game?.result;
  useEffect(() => {
    setSelected(null);
    setPromo(null);
    setDropPiece(null);
    setPlaceType(null);
    setPlaceSq(null);
    if (fen && !result && game && isProg(game) && game.prog) {
      // Progressive: announce check once, at the start of the human's turn.
      const human = humanColorOf(settingsRef.current.playerColor, game);
      if (turnOf(game.fen) === human && game.prog.movesMadeThisTurn === 0 && progKingInCheck(game.fen, human)) {
        toast(`Check! Resolve it this turn (${game.prog.movesRemaining} move${game.prog.movesRemaining === 1 ? '' : 's'}).`, 'check');
        play('check');
      }
    } else if (fen && !result && game && isRacing(game)) {
      // Racing Kings has no check at all — never announce one.
    } else if (fen && !result && game && sideInCheck(game)) {
      toast('Check!', 'check');
      play('check');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  // Fog of War: derive feed events + last-seen markers by diffing visibility between positions.
  useEffect(() => {
    if (!game || !isFog(game)) {
      fogPrevRef.current = null;
      return;
    }
    const human = humanColorOf(settingsRef.current.playerColor, game);
    const opp = other(human);
    const enemiesNow = new Map<string, PT>(visibleEnemyPieces(game, human).map((e) => [e.square, e.piece]));
    const prev = fogPrevRef.current;
    fogPrevRef.current = {
      fen: game.fen,
      historyLen: game.history.length,
      enemies: enemiesNow,
      capHuman: game.captured[human].length,
      capOpp: game.captured[opp].length,
    };
    if (!prev) {
      setLastSeenEnemies(new Map());
      return;
    }
    if (prev.fen === game.fen) return;
    if (game.history.length < prev.historyLen) {
      // undo / restart: reset silently
      setFogFeed([]);
      setLastSeenEnemies(new Map());
      return;
    }
    const events: FogFeedItem[] = [];
    const push = (text: string, tone: FogFeedItem['tone']) => events.push({ id: ++fogIdRef.current, text, tone });
    const last = game.history[game.history.length - 1];
    if (game.captured[human].length > prev.capHuman && last && last.color !== human) {
      const t = game.captured[human][game.captured[human].length - 1];
      if (t === 'k') push(`Your king was captured on ${last.to}!`, 'bad');
      else push(`Your ${PIECE_NAMES[t]} on ${last.to} was captured.`, 'bad');
    }
    if (game.captured[opp].length > prev.capOpp && last && last.color === human) {
      const t = game.captured[opp][game.captured[opp].length - 1];
      if (t === 'k') push(`You captured the enemy king on ${last.to}!`, 'good');
      else push(`You captured a ${PIECE_NAMES[t]} on ${last.to}.`, 'good');
    }
    if (game.result?.via !== 'king-capture') {
      for (const [sq, pt] of enemiesNow) {
        const before = prev.enemies.get(sq);
        if (before !== pt) {
          if (before) push(`Enemy piece on ${sq} disappeared.`, 'info');
          push(`Enemy piece appeared on ${sq}.`, 'info');
        }
      }
      for (const sq of prev.enemies.keys()) {
        if (!enemiesNow.has(sq)) push(`Enemy piece on ${sq} disappeared.`, 'info');
      }
    }
    setLastSeenEnemies((prevMap) => {
      const m = new Map(prevMap);
      for (const sq of enemiesNow.keys()) m.delete(sq);
      for (const [sq, pt] of prev.enemies) if (!enemiesNow.has(sq)) m.set(sq, pt);
      return m;
    });
    if (events.length) setFogFeed((f) => [...f, ...events].slice(-8));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game]);

  useEffect(() => {
    if (!result) return;
    if (result.type === 'checkmate' || result.type === 'queen-capture' || result.type === 'three-check') play(result.winner === humanColorOf(settingsRef.current.playerColor, gameRef.current) ? 'win' : 'lose');
  }, [result]);

  /* ------------------------------ actions ------------------------------ */
  const updateSettings = (p: Partial<Settings>) => setSettings((s) => ({ ...s, ...p }));

  const startGame = (s: Settings, colorChoice: Color | 'auto') => {
    unlockAudio();
    cancelAll();
    pastRef.current = [];
    futureRef.current = [];
    setPast([]);
    setFuture([]);
    const playerColor: Color = colorChoice === 'auto' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;
    const ns = { ...s, playerColor };
    settingsRef.current = ns;
    setSettings(ns);
    const monoVariant = ns.variant === 'mono' || ns.variant === 'monoDeck';
    let monoDrafts: { w: MonoDraft; b: MonoDraft } | undefined;
    if (monoVariant) {
      const hd = ns.monoDraft ?? { ...PRESETS.standard.draft };
      const aiColor: Color = playerColor === 'w' ? 'b' : 'w';
      const mode = ns.monoDraftMode ?? 'independent';
      const ad = mode === 'mirror' ? mirrorDraft(hd) : draftAI(ns.difficulty, hd, aiColor);
      monoDrafts = playerColor === 'w' ? { w: hd, b: ad } : { w: ad, b: hd };
    }
    commit(createGame(ns.reverseMode, Math.random, undefined, ns.variant ?? 'classic', ns.threeCheck ?? true, monoDrafts, ns.rushTarget ?? 10, {
      submode: ns.progSubmode ?? 'marseillais',
      passingThrough: ns.progPassingThrough ?? true,
      captureKing: ns.progCaptureKing ?? false,
    }));
    setScreen('game');
    void drive();
  };

  const quit = () => {
    cancelAll();
    pastRef.current = [];
    futureRef.current = [];
    setPast([]);
    setFuture([]);
    commit(null);
    setScreen('start');
  };

  /** Colour the human controls right now (swaps on every Rotate-mode Reverse). */
  const humanColor = humanColorOf(settings.playerColor, game);

  const humanTurn = !!game && !game.result && !busy && !prompt && turnOf(game.fen) === humanColor;

  const legal = useMemo(() => {
    if (!game || !humanTurn || game.mode !== 'move') return [];
    // Fog of War: pseudo-legal moves (no castling, no self-check) adapted to the Move shape the UI consumes.
    if (isFog(game)) {
      return fogLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        san: '',
        flags: '',
        isCapture: () => !!m.captured,
      })) as unknown as ReturnType<typeof getLegalMoves>;
    }
    // Progressive / Marseillais: single moves for the current step of the multi-move turn.
    if (isProg(game)) {
      return progLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        san: '',
        flags: m.castling ?? '',
        isCapture: () => !!m.captured,
      })) as unknown as ReturnType<typeof getLegalMoves>;
    }
    // Racing Kings: pseudo-legal race moves (no castling/check filter) adapted to the Move shape.
    if (isRacing(game)) {
      return racingLegalMoves(game).map((m) => ({
        from: m.from,
        to: m.to,
        promotion: m.promotion,
        piece: m.piece,
        captured: m.captured,
        san: '',
        flags: '',
        isCapture: () => !!m.captured,
      })) as unknown as ReturnType<typeof getLegalMoves>;
    }
    return getLegalMoves(game);
  }, [game, humanTurn]);

  /**
   * Crazyhouse drop squares for the currently selected reserve piece:
   * legal squares (green) and illegal empty squares (grey/red).
   */
  const dropInfo = useMemo(() => {
    const empty = { legal: new Set<string>(), illegal: new Set<string>() };
    if (!game || !humanTurn || !dropPiece || !isCrazy(game)) return empty;
    const me = humanColorOf(settings.playerColor, game);
    const legal = new Set(generateDropMoves(game, me).filter((d) => d.piece === dropPiece).map((d) => d.to));
    const illegal = new Set(emptySquares(game.fen).filter((sq) => !legal.has(sq)));
    return { legal, illegal };
  }, [game, humanTurn, dropPiece, settings.playerColor]);

  const placeOpts = useMemo(() => {
    if (!game || !humanTurn || game.mode !== 'placement') return [];
    const player = turnOf(game.fen);
    return placementOptions(game.fen, player, game.pending[player]!, game);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, humanTurn]);

  /* --------------------------- undo / redo --------------------------- */
  /** Snapshot the position before a human move/placement so it can be taken back. A fresh move invalidates redo. */
  const pushHistory = (snapshot: GameState) => {
    const np = [...pastRef.current, snapshot];
    pastRef.current = np;
    setPast(np);
    futureRef.current = [];
    setFuture([]);
  };

  const canUndo = past.length > 0 && !thinking && !prompt && (!busy || awaitingDraw);
  const canRedo = future.length > 0 && !thinking && !prompt && !busy;

  const undo = () => {
    if (thinking || prompt || (busy && !awaitingDraw)) return;
    const stack = pastRef.current;
    const cur = gameRef.current;
    if (!cur || !stack.length) return;
    const target = stack[stack.length - 1];
    cancelAll();
    const np = stack.slice(0, -1);
    const nf = [...futureRef.current, cur];
    pastRef.current = np;
    setPast(np);
    futureRef.current = nf;
    setFuture(nf);
    setSelected(null);
    setDropPiece(null);
    setPromo(null);
    setPlaceType(null);
    setPlaceSq(null);
    commit(target);
    toast('Undone — back to your previous turn', 'info');
    // snapshots are taken at the start of a human turn, but be defensive:
    // if the restored state is mid-draw or the AI's move, let the driver run
    if (target.mode === 'draw' || (!target.result && turnOf(target.fen) !== humanColorOf(settingsRef.current.playerColor, target))) void drive();
  };

  const redo = () => {
    if (busy || thinking || prompt) return;
    const stack = futureRef.current;
    const cur = gameRef.current;
    if (!cur || !stack.length) return;
    const target = stack[stack.length - 1];
    cancelAll();
    const nf = stack.slice(0, -1);
    const np = [...pastRef.current, cur];
    futureRef.current = nf;
    setFuture(nf);
    pastRef.current = np;
    setPast(np);
    setSelected(null);
    setDropPiece(null);
    setPromo(null);
    setPlaceType(null);
    setPlaceSq(null);
    commit(target);
    toast('Redone', 'info');
    if (target.mode === 'draw' || (!target.result && turnOf(target.fen) !== humanColorOf(settingsRef.current.playerColor, target))) void drive();
  };

  const undoRef = useRef(undo);
  undoRef.current = undo;
  const redoRef = useRef(redo);
  redoRef.current = redo;

  // Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z or Ctrl+Y redo; Escape deselects (Crazyhouse drop selection)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDropPiece(null);
        setSelected(null);
        return;
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undoRef.current();
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        redoRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /** Clicking the deck (or the Draw button) while a human draw is pending. */
  const clickDraw = useCallback(() => {
    const w = drawWaitRef.current;
    if (!w) return;
    drawWaitRef.current = null;
    setAwaitingDraw(false);
    w.resolve();
  }, []);

  const doMove = (m: MoveInput) => {
    const g = gameRef.current;
    if (!g) return;
    const ng = applyMove(g, m);
    if (!ng) return;
    // Progressive: one undo snapshot per full turn (taken before its first single move).
    const progFirstSingle = isProg(g) && g.prog ? g.prog.movesRemaining >= g.prog.turnN : true;
    if (progFirstSingle) pushHistory(g);
    afterMoveFx(g, ng);
    commit(ng);
    if (isProg(ng) && ng.prog && g.prog && ng.prog.turnIndex !== g.prog.turnIndex && !ng.result) {
      play('turn');
      const summary = ng.prog.lastTurnSummary;
      toast(summary ? `${summary.color === 'w' ? 'White' : 'Black'}: ${summary.moves.join(', ')} — turn complete` : 'Turn complete', 'info');
    }
    void drive();
  };

  const doDrop = (d: DropInput) => {
    const g = gameRef.current;
    if (!g) return;
    const ng = applyDrop(g, d);
    if (!ng) {
      toast('Illegal drop', 'fizzle');
      return;
    }
    pushHistory(g);
    setDropPiece(null);
    setSelected(null);
    play('drop');
    toast(`You dropped a ${PIECE_NAMES[d.drop]} on ${d.to}`, 'good');
    commit(ng);
    void drive();
  };

  /** Click a reserve piece to select it for dropping (click again to deselect). */
  const selectReservePiece = (t: PT | null) => {
    if (!humanTurn) return;
    setSelected(null);
    setDropPiece((cur) => (cur === t ? null : t));
  };

  const confirmPlacement = () => {
    const g = gameRef.current;
    if (!g || !placeType || !placeSq) return;
    const ng = applyPlacement(g, placeType, placeSq);
    if (!ng) return;
    pushHistory(g);
    play('chime');
    toast(`You added a ${PIECE_NAMES[placeType]} on ${placeSq}`, 'good');
    commit(ng);
    void drive();
  };

  const swapPartnerSet = useMemo(() => {
    if (!game || prompt?.kind !== 'swap' || !prompt.first || prompt.second) return new Set<string>();
    return new Set(swapPartners(game.fen, prompt.first, humanColor, game));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.fen, prompt]);

  const swapClick = (sq: string) => {
    const g = gameRef.current;
    const p = promptRef.current;
    if (!g || !p || p.kind !== 'swap' || p.second) return;
    const me = humanColorOf(settingsRef.current.playerColor, g);
    const { grid } = parseFen(g.fen);
    if (!pieceAt(grid, sq)) {
      toast('Click a piece to swap', 'info');
      return;
    }
    if (!p.first || sq === p.first) {
      if (sq === p.first) {
        setPrompt({ ...p, first: null });
        return;
      }
      if (swapPartners(g.fen, sq, me, g).length === 0) {
        toast('That piece has no legal swap partner', 'fizzle');
        return;
      }
      setPrompt({ ...p, first: sq });
      return;
    }
    if (swapResult(g.fen, p.first, sq, me, g)) {
      const first = p.first;
      setPrompt({ ...p, second: sq });
      const id = window.setTimeout(() => {
        timers.current.delete(id);
        setPrompt(null);
        p.resolve({ swap: [first, sq] });
      }, tm(550));
      timers.current.add(id);
    } else if (swapPartners(g.fen, sq, me, g).length > 0) {
      setPrompt({ ...p, first: sq });
    } else {
      toast('Illegal swap: your king would be in check, or it would be checkmate', 'fizzle');
    }
  };

  const answerPrompt = (c: CardChoice) => {
    const p = promptRef.current;
    if (!p || p.kind === 'swap') return;
    setPrompt(null);
    p.resolve(c);
  };

  const onSquareClick = (sq: string) => {
    const g = gameRef.current;
    if (!g) return;
    if (prompt?.kind === 'swap') return swapClick(sq);
    if (!humanTurn) return;
    if (g.mode === 'placement') {
      if (placeType && placeOpts.find((o) => o.type === placeType)?.squares.includes(sq)) setPlaceSq(sq);
      return;
    }
    if (g.mode !== 'move') return;
    // Crazyhouse: a reserve piece is selected — clicking a legal drop square drops it.
    if (dropPiece && isCrazy(g)) {
      if (dropInfo.legal.has(sq)) {
        doDrop({ drop: dropPiece, to: sq });
        return;
      }
      const { grid } = parseFen(g.fen);
      if (!pieceAt(grid, sq)) toast('That square is not a legal drop', 'fizzle');
      return;
    }
    if (selected) {
      const mv = legal.filter((m) => m.from === selected && m.to === sq);
      if (mv.length) {
        if (mv[0].promotion) setPromo({ from: selected, to: sq });
        else doMove({ from: selected, to: sq });
        return;
      }
    }
    if (legal.some((m) => m.from === sq)) setSelected(selected === sq ? null : sq);
    else {
      const { grid } = parseFen(g.fen);
      const pc = pieceAt(grid, sq);
      if (pc && pc.color === humanColorOf(settings.playerColor, g) && g.constraint) toast('That piece cannot move under the active card', 'fizzle');
      setSelected(null);
    }
  };

  const pulse = useMemo(() => {
    const s = new Set<string>(pulseSq);
    if (prompt?.kind === 'swap') {
      if (prompt.first) s.add(prompt.first);
      if (prompt.second) s.add(prompt.second);
    }
    return s;
  }, [pulseSq, prompt]);

  return {
    settings,
    updateSettings,
    game,
    screen,
    busy,
    thinking,
    cardView,
    prompt,
    toasts,
    deckPulse,
    shake,
    pulse,
    selected,
    promo,
    setPromo,
    placeType,
    setPlaceType: (t: PT | null) => {
      setPlaceType(t);
      setPlaceSq(null);
    },
    placeSq,
    setPlaceSq,
    placeOpts,
    legal,
    humanTurn,
    dropPiece,
    dropInfo,
    fogFeed,
    lastSeenEnemies,
    selectReservePiece,
    doDrop,
    swapPartnerSet,
    humanColor,
    awaitingDraw,
    clickDraw,
    canUndo,
    canRedo,
    undo,
    redo,
    startGame,
    quit,
    doMove,
    confirmPlacement,
    answerPrompt,
    onSquareClick,
    other,
  };
}
