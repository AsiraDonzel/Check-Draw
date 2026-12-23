// Online game screen: renders the server-filtered snapshot (never the
// authoritative state) with the same Board/Panels/RulesModal as Play vs AI.
// Every action is an intent sent to the server harness, which re-validates
// it with the real engine before broadcasting the next filtered view.
// Legal-move highlighting is computed locally from the view for UX only.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import Board from './Board';
import CardDraw from './CardDraw';
import type { CardViewState, CardPhase } from './CardDraw';
import RulesModal from './RulesModal';
import DraftPanel from './DraftPanel';
import { PlacementPanel, PromotionPicker, WildPicker, ColorPicker } from './Prompts';
import { CardLog, EffectBanner, FogFeed, HistoryPanel, PilePanel, PlayerBar, ProgHud, RacingHud, ReservePanel, RoyalHud, RushHud } from './Panels';
import type { FogFeedItem } from './Panels';
import { Confetti, Toasts } from './Effects';
import type { ToastItem } from './Effects';
import { play } from './sound';
import { onlineClient, roomShareLink, VARIANT_NAMES } from './onlineClient';
import type { Snap } from './onlineClient';
import { inCheck, kingSquare, legalMoves, parseFen, pieceAt, turnOf, other, PIECE_NAMES } from '../engine/chess';
import { getLegalMoves, placementOptions, swapPartners, swapResult } from '../engine/cards';
import { cardName } from '../engine/deck';
import { isRoyal, queenInCheck, queenSquare } from '../variants/royalQueen';
import { allowedPromotions, armyBadge, canCastleNow, isMono, PRESETS, validateDraft } from '../variants/monoArmy';
import type { MonoDraft } from '../engine/types';
import { isRush } from '../variants/threeCheck';
import { generateDropMoves, emptySquares, isCrazy, reserveSummary } from '../variants/crazyhouse';
import { isFog } from '../variants/fogOfWar';
import { colorOfTurn, formatN, isProg, progLegalMoves, turnNForIndex } from '../variants/progressiveMarseillais';
import { distanceToFinish, enemyKingZone, isRacing, racingLegalMoves, shortestKingPath } from '../variants/racingKings';
import type { Color, GameState, PT, Settings } from '../engine/types';
import { Chess } from 'chess.js';

const EMOTES = ['Good game!', 'Nice move!', 'Oops!', 'Thinking…', 'Well played!', '🤝', '👀'];

interface LegalLike {
  from: string;
  to: string;
  promotion?: PT;
  piece: PT;
  captured?: PT;
  flags?: string;
  isCapture: () => boolean;
}

function fmtClock(ms: number, baseSec: number): string {
  if (baseSec <= 0) return '∞';
  const clamped = Math.max(0, ms);
  const m = Math.floor(clamped / 60000);
  const s = Math.floor((clamped % 60000) / 1000);
  const ss = String(s).padStart(2, '0');
  if (clamped < 20000) return `${m}:${ss}.${Math.floor((clamped % 1000) / 100)}`;
  return `${m}:${ss}`;
}

export default function OnlineGame({
  gameId,
  initialSnap,
  settings,
  onExit,
  onSwitchGame,
}: {
  gameId: string;
  initialSnap?: Snap | null;
  settings: Settings;
  onExit: () => void;
  onSwitchGame: (gameId: string) => void;
}) {
  const [snap, setSnap] = useState<Snap | null>(initialSnap ?? null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [dropPiece, setDropPiece] = useState<PT | null>(null);
  const [placeType, setPlaceType] = useState<PT | null>(null);
  const [placeSq, setPlaceSq] = useState<string | null>(null);
  const [swapFirst, setSwapFirst] = useState<string | null>(null);
  const [swapSecond, setSwapSecond] = useState<string | null>(null);
  const [chatText, setChatText] = useState('');
  const [resignArm, setResignArm] = useState(false);
  const [leaveArm, setLeaveArm] = useState(false);
  const [reviewIdx, setReviewIdx] = useState<number | null>(null);
  const [cardAnim, setCardAnim] = useState<{ card: GameState['drawn'] & object; cardId: string; phase: CardPhase } | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [localDraft, setLocalDraft] = useState<MonoDraft>(() => ({ ...PRESETS.standard.draft }));

  const snapRef = useRef<Snap | null>(snap);
  snapRef.current = snap;
  const resolveSentRef = useRef<Set<string>>(new Set());
  const chatLogRef = useRef<HTMLDivElement>(null);
  const toastIdRef = useRef(0);

  const toast = useCallback((text: string, kind: ToastItem['kind'] = 'info') => {
    const id = ++toastIdRef.current;
    setToasts((t) => [...t.slice(-3), { id, text, kind }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const sendIntent = useCallback(async (intent: Record<string, unknown>) => {
    const res = await onlineClient.intent(gameId, intent);
    if (!res.ok && res.err) {
      setNotice(res.err);
      window.setTimeout(() => setNotice(null), 4000);
    }
    return res;
  }, [gameId]);

  const fetchSnap = useCallback(async () => {
    const res = await onlineClient.call('getGame', { gameId });
    if (res.ok && res.snap) {
      setSnap(res.snap as unknown as Snap);
      setLoadErr(null);
    } else {
      setLoadErr(res.err ?? 'Could not load this game.');
    }
  }, [gameId]);

  // Subscribe + initial load + reconnect refetch.
  useEffect(() => {
    const unsub = onlineClient.subscribe((ev) => {
      if (ev.t === 'snap') {
        const s = ev.snap as Snap;
        if (s && s.gameId === gameId) {
          const cur = snapRef.current;
          if (!cur || s.seq >= cur.seq) setSnap(s);
        }
      } else if (ev.t === 'matched' && typeof ev.gameId === 'string' && ev.gameId !== gameId) {
        onSwitchGame(ev.gameId);
      } else if (ev.t === 'reconnected') {
        void fetchSnap();
      }
    });
    void fetchSnap();
    return unsub;
  }, [gameId, fetchSnap, onSwitchGame]);

  // Clock ticker for smooth countdown extrapolation.
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  // Waiting-room poll.
  const status = snap?.status ?? null;
  useEffect(() => {
    if (status !== 'waiting') return;
    const id = window.setInterval(() => { void fetchSnap(); }, 3000);
    return () => window.clearInterval(id);
  }, [status, fetchSnap]);

  // Reset local selection when the phase changes away from my action.
  const game = snap?.state ?? null;
  const human: Color = snap?.controlColor ?? 'w';
  const base: Color = snap?.myBase ?? 'w';
  const oppBase: Color = other(base);
  const turn: Color | null = game ? turnOf(game.fen) : null;
  const myMoveTurn = !!game && !game.result && snap?.status === 'active' && game.mode === 'move' && turn === human;
  const myPlacement = !!game && !game.result && snap?.status === 'active' && game.mode === 'placement' && turn === human;
  const amDrawer = !!game && game.mode === 'draw' && game.drawer === human;
  const awaitingDraw = amDrawer && !game.drawn && !game.result;

  useEffect(() => {
    setSelected(null);
    setDropPiece(null);
    setPromo(null);
  }, [snap?.seq]);
  useEffect(() => {
    if (!myPlacement) { setPlaceType(null); setPlaceSq(null); }
  }, [myPlacement]);
  useEffect(() => {
    if (!(snap?.choiceKind === 'swap')) { setSwapFirst(null); setSwapSecond(null); }
  }, [snap?.choiceKind]);

  // Sound on meaningful changes.
  const prevSnapRef = useRef<Snap | null>(null);
  useEffect(() => {
    const prev = prevSnapRef.current;
    prevSnapRef.current = snap;
    if (!snap || !prev || !snap.state || !prev.state) return;
    if (snap.state.history.length > prev.state.history.length) {
      const cap = snap.state.captured.w.length + snap.state.captured.b.length > prev.state.captured.w.length + prev.state.captured.b.length;
      play(cap ? 'capture' : 'move');
    }
    if (snap.state.drawn && prev.state.drawn?.id !== snap.state.drawn.id) play('card');
    if (snap.result && !prev.result) {
      if (snap.result.winnerBase === null) play('turn');
      else play(snap.result.winnerBase === snap.myBase ? 'win' : 'lose');
    }
  }, [snap]);

  // Chat autoscroll.
  useEffect(() => {
    const el = chatLogRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [snap?.chat.length]);

  // Escape cancels selection / drop arming (mirrors the local controller).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setDropPiece(null);
      setSelected(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* ------------------------------ card animation ------------------------------ */
  const drawnCard = game?.drawn ?? null;
  const drawnId = drawnCard?.id ?? null;
  const drawnNullified = !!game?.drawnNullified;
  useEffect(() => {
    if (!drawnCard || !drawnId) return;
    if (cardAnim?.cardId === drawnId) return;
    setCardAnim({ card: drawnCard, cardId: drawnId, phase: 'enter' });
    const t1 = window.setTimeout(() => setCardAnim((a) => (a && a.cardId === drawnId ? { ...a, phase: 'flip' } : a)), 550);
    const t2 = window.setTimeout(() => setCardAnim((a) => (a && a.cardId === drawnId ? { ...a, phase: 'show' } : a)), 1250);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawnId]);
  useEffect(() => {
    if (drawnId) return;
    setCardAnim((a) => {
      if (!a || a.phase === 'exit') return a;
      const id = window.setTimeout(() => setCardAnim((cur) => (cur && cur.cardId === a.cardId ? null : cur)), 450);
      window.setTimeout(() => window.clearTimeout(id), 600);
      return { ...a, phase: 'exit' };
    });
  }, [drawnId]);

  // Drawer auto-resolves a choice-free card shortly after the reveal; if the
  // server answers needsChoice, the picker UI takes over.
  useEffect(() => {
    if (!cardAnim || cardAnim.phase !== 'show' || !amDrawer || !drawnId) return;
    if (snap?.choiceKind) return;
    if (resolveSentRef.current.has(drawnId)) return;
    const delay = settings.animations ? 1150 : 350;
    const id = window.setTimeout(() => {
      if (resolveSentRef.current.has(drawnId)) return;
      resolveSentRef.current.add(drawnId);
      void sendIntent({ kind: 'resolve' });
    }, delay);
    return () => window.clearTimeout(id);
  }, [cardAnim?.phase, cardAnim?.cardId, amDrawer, snap?.choiceKind, drawnId, settings.animations, sendIntent]);

  /* ------------------------------ legal moves (UX only) ------------------------------ */
  const legal: LegalLike[] = useMemo(() => {
    if (!game || !myMoveTurn || !snap) return [];
    if (isFog(game)) {
      return (snap.fog?.legalMoves ?? []).map((m) => ({
        from: m.from, to: m.to, promotion: m.promotion, piece: m.piece, captured: m.captured,
        flags: '', isCapture: () => !!m.captured,
      }));
    }
    if (isProg(game)) {
      return progLegalMoves(game).map((m) => ({
        from: m.from, to: m.to, promotion: m.promotion, piece: m.piece, captured: m.captured,
        flags: m.castling ?? '', isCapture: () => !!m.captured,
      }));
    }
    if (isRacing(game)) {
      return racingLegalMoves(game).map((m) => ({
        from: m.from, to: m.to, promotion: m.promotion, piece: m.piece, captured: m.captured,
        flags: '', isCapture: () => !!m.captured,
      }));
    }
    return getLegalMoves(game).map((m) => ({
      from: m.from, to: m.to, promotion: m.promotion, piece: m.piece, captured: m.captured,
      flags: m.flags ?? '', isCapture: () => !!m.captured,
    }));
  }, [game, myMoveTurn, snap]);

  const placeOpts = useMemo(() => {
    if (!game || !myPlacement) return [];
    const player = turnOf(game.fen);
    const kind = game.pending[player];
    return kind ? placementOptions(game.fen, player, kind, game) : [];
  }, [game, myPlacement]);

  const dropInfo = useMemo(() => {
    const empty = { legal: new Set<string>(), illegal: new Set<string>() };
    if (!game || !myMoveTurn || !dropPiece || !isCrazy(game)) return empty;
    const legalSet = new Set(generateDropMoves(game, human).filter((d) => d.piece === dropPiece).map((d) => d.to));
    const illegal = new Set(emptySquares(game.fen).filter((sq) => !legalSet.has(sq)));
    return { legal: legalSet, illegal };
  }, [game, myMoveTurn, dropPiece, human]);

  const targets = useMemo(() => {
    const t = new Set<string>();
    const cap = new Set<string>();
    const movable = new Set<string>();
    const fresh = new Set<string>();
    const stale = new Set<string>();
    if (selected) {
      for (const m of legal) {
        if (m.from !== selected) continue;
        (m.isCapture() ? cap : t).add(m.to);
      }
      if (game?.royal && isRoyal(game)) {
        const { grid } = parseFen(game.fen);
        const pc = pieceAt(grid, selected);
        if (pc && pc.type === 'q' && pc.color === human) {
          const hist = game.royal.queenHistory[human];
          for (const m of legal) {
            if (m.from !== selected) continue;
            (hist.includes(m.to) ? stale : fresh).add(m.to);
          }
        }
      }
    }
    if (game?.constraint && myMoveTurn) for (const m of legal) movable.add(m.from);
    if (snap?.choiceKind === 'swap' && amDrawer && drawnCard) {
      if (!swapFirst) {
        // first pick: any piece with a legal swap partner glows
        const { grid } = parseFen(game.fen);
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
          if (!grid[r][c]) continue;
          const sq = 'abcdefgh'[c] + String(8 - r);
          if (swapPartners(game.fen, sq, human, game).length) t.add(sq);
        }
      } else if (!swapSecond) {
        t.add(swapFirst);
        swapPartners(game.fen, swapFirst, human, game).forEach((s) => t.add(s));
      }
    }
    return { t, cap, movable, fresh, stale };
  }, [selected, legal, game, human, myMoveTurn, snap?.choiceKind, amDrawer, drawnCard, swapFirst, swapSecond]);

  const glow = useMemo(() => {
    const s = new Set<string>();
    if (game?.mode === 'placement' && myPlacement) {
      const opts = placeType ? placeOpts.filter((o) => o.type === placeType) : placeOpts;
      opts.forEach((o) => o.squares.forEach((q) => s.add(q)));
      if (placeSq) { s.clear(); s.add(placeSq); }
    }
    if (game?.rush && !game.result && myMoveTurn && game.rush.checkCount[oppBase] >= game.rush.target - 1) {
      const parts = game.fen.split(' ');
      parts[1] = oppBase;
      const oppFen = parts.join(' ');
      for (const m of legalMoves(oppFen)) {
        const ch = new Chess(oppFen);
        ch.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (ch.isCheck()) s.add(m.from);
      }
    }
    if (game && isCrazy(game) && dropPiece) dropInfo.legal.forEach((q) => s.add(q));
    return s;
  }, [game, myPlacement, myMoveTurn, placeOpts, placeType, placeSq, dropPiece, dropInfo, oppBase]);

  const pulse = useMemo(() => {
    const s = new Set<string>();
    if (swapFirst) s.add(swapFirst);
    if (swapSecond) s.add(swapSecond);
    return s;
  }, [swapFirst, swapSecond]);

  /* ------------------------------ interactions ------------------------------ */
  const onSquareClick = (sq: string) => {
    if (!game || reviewIdx !== null) return;
    if (snap?.choiceKind === 'swap' && amDrawer && drawnCard) {
      const { grid } = parseFen(game.fen);
      if (!pieceAt(grid, sq)) { toast('Click a piece to swap', 'info'); return; }
      if (!swapFirst || sq === swapFirst) {
        if (sq === swapFirst) { setSwapFirst(null); return; }
        if (swapPartners(game.fen, sq, human, game).length === 0) { toast('That piece has no legal swap partner', 'fizzle'); return; }
        setSwapFirst(sq);
        return;
      }
      if (swapResult(game.fen, swapFirst, sq, human, game)) {
        const a = swapFirst, b = sq;
        setSwapSecond(sq);
        window.setTimeout(() => {
          void sendIntent({ kind: 'resolve', choice: { swap: [a, b] } });
          setSwapFirst(null);
          setSwapSecond(null);
        }, 450);
      } else if (swapPartners(game.fen, sq, human, game).length > 0) {
        setSwapFirst(sq);
      } else {
        toast('Illegal swap: your king would be in check, or it would be checkmate', 'fizzle');
      }
      return;
    }
    if (myPlacement) {
      if (placeType && placeOpts.find((o) => o.type === placeType)?.squares.includes(sq)) setPlaceSq(sq);
      return;
    }
    if (!myMoveTurn) return;
    if (dropPiece && isCrazy(game)) {
      if (dropInfo.legal.has(sq)) {
        setDropPiece(null);
        setSelected(null);
        play('drop');
        void sendIntent({ kind: 'drop', drop: dropPiece, to: sq });
        return;
      }
      const { grid } = parseFen(game.fen);
      if (!pieceAt(grid, sq)) toast('That square is not a legal drop', 'fizzle');
      return;
    }
    if (selected) {
      const mv = legal.filter((m) => m.from === selected && m.to === sq);
      if (mv.length) {
        if (mv[0].promotion) setPromo({ from: selected, to: sq });
        else {
          setSelected(null);
          void sendIntent({ kind: 'move', from: selected, to: sq });
        }
        return;
      }
    }
    if (legal.some((m) => m.from === sq)) setSelected(selected === sq ? null : sq);
    else {
      const pc = pieceAt(parseFen(game.fen).grid, sq);
      if (pc && pc.color === human && game.constraint) toast('That piece cannot move under the active card', 'fizzle');
      setSelected(null);
    }
  };

  const sendChat = async (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const res = await onlineClient.call('chat', { gameId, text: text.slice(0, 200) });
    if (!res.ok && res.err) {
      setNotice(res.err);
      window.setTimeout(() => setNotice(null), 3000);
    }
  };

  /* ------------------------------ derived display ------------------------------ */
  const oppName = snap?.opponent?.username ?? snap?.players?.[oppBase]?.username ?? 'Opponent';
  const myName = snap?.players?.[base]?.username ?? 'You';
  const oppMeta = snap?.opponent ?? snap?.players?.[oppBase] ?? null;
  const myMeta = snap?.players?.[base] ?? null;
  const royalGame = game ? isRoyal(game) : false;
  const monoGame = game ? isMono(game) : false;
  const rushGame = game ? isRush(game) : false;
  const crazyGame = game ? isCrazy(game) : false;
  const fogGame = game ? isFog(game) : false;
  const progGame = game ? isProg(game) : false;
  const racingGame = game ? isRacing(game) : false;
  const deckActive = !!game && !royalGame && !monoGame && !rushGame && !crazyGame && !fogGame && !progGame && !racingGame;
  const over = !!game?.result || snap?.status === 'finished';

  const checkSquare = useMemo(() => {
    if (!game || !turn || game.result) return null;
    if (royalGame) return queenInCheck(game.fen, turn) ? queenSquare(game.fen, turn) : null;
    if (fogGame || racingGame) return null;
    return inCheck(game.fen) ? kingSquare(game.fen, turn) : null;
  }, [game, turn, royalGame, fogGame, racingGame]);

  const winnerSquare = useMemo(() => {
    if (!game?.result?.winner || fogGame) return null;
    if (royalGame) {
      return game.result.type === 'queen-capture' || game.result.type === 'three-check'
        ? queenSquare(game.fen, other(game.result.winner))
        : null;
    }
    return game.result.type === 'checkmate' ? kingSquare(game.fen, game.result.winner) : null;
  }, [game, royalGame, fogGame]);

  const castlingKings = useMemo(() => {
    const s = new Set<string>();
    if (!game || game.result) return s;
    if (isMono(game)) {
      (['w', 'b'] as const).forEach((col) => {
        if (canCastleNow(game, col)) {
          const ks = kingSquare(game.fen, col);
          if (ks) s.add(ks);
        }
      });
    }
    return s;
  }, [game]);

  const fogVis = useMemo(() => (snap?.fog ? new Set(snap.fog.visible) : null), [snap?.fog]);
  const fogInfo = useMemo(() => {
    if (!game || !fogGame) return null;
    const vis = fogVis ?? new Set<string>();
    const crown = kingSquare(game.fen, human);
    const enemyKingSq = kingSquare(game.fen, oppBase);
    let threat: Set<string> | undefined;
    if (settings.fogThreatWarning && crown) {
      threat = new Set<string>();
      const f = 'abcdefgh'.indexOf(crown[0]);
      const r = Number(crown[1]);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const sq = `${'abcdefgh'[f + dc] ?? ''}${r + dr}`;
          if (sq.length === 2 && f + dc >= 0 && f + dc < 8 && r + dr >= 1 && r + dr <= 8 && !vis.has(sq)) threat.add(sq);
        }
      }
    }
    return { vis, crown, spotted: !!enemyKingSq && vis.has(enemyKingSq), threat };
  }, [game, fogGame, fogVis, human, oppBase, settings.fogThreatWarning]);

  const lastSeenMap = useMemo(() => {
    if (!fogGame || !settings.fogLastSeen || !snap?.fog) return undefined;
    return new Map(Object.entries(snap.fog.lastSeen) as [string, PT][]);
  }, [fogGame, settings.fogLastSeen, snap?.fog]);

  // Fog notifications derived from the (redacted) event log.
  const fogFeed: FogFeedItem[] = useMemo(() => {
    if (!fogGame || !snap) return [];
    return snap.events
      .filter((e) => e.type === 'move' || e.type === 'card_effect')
      .slice(-8)
      .map((e, i) => ({
        id: e.seq || i,
        text: e.actor === snap.myBase ? `You: ${e.text}` : `${oppName}: ${e.text}`,
        tone: (e.actor === snap.myBase ? 'good' : 'ai') as FogFeedItem['tone'],
      }));
  }, [fogGame, snap, oppName]);

  const clockFor = (color: Color): { text: string; running: boolean; ms: number } => {
    const c = snap?.clocks;
    if (!c || c.baseSec <= 0) return { text: '∞', running: false, ms: -1 };
    let ms = color === 'w' ? c.wMs : c.bMs;
    const running = c.running === color;
    if (running) ms -= Math.max(0, nowTick - c.serverNow);
    return { text: fmtClock(ms, c.baseSec), running, ms };
  };

  const ghost = placeType && placeSq ? { square: placeSq, type: placeType, color: human } : null;
  const angle = (base === 'b' ? 180 : 0) + (game && game.reverseMode === 'rotate' ? 180 * game.reverseCount : 0);
  const visualFlip = Math.round(angle / 180) % 2 !== 0;
  const baseFlip = human === 'b';
  const racingKingSelected = racingGame && !!game && selected !== null && kingSquare(game.fen, human) === selected;
  const adjacencyBlocked = racingKingSelected && game && !over ? enemyKingZone(game, human) : undefined;
  const racePathPreview = racingKingSelected && game && !over && settings.racingPathPreview ? (shortestKingPath(game, human) ?? undefined) : undefined;
  const intentionalEmpty = new Set(game?.mono?.emptySquares ?? []);
  const exposedSquares = new Set<string>();
  if (game?.royal) {
    (['w', 'b'] as const).forEach((col) => {
      if (game.royal!.exposureCounter[col] >= 4) {
        const q = queenSquare(game.fen, col);
        if (q) exposedSquares.add(q);
      }
    });
  }
  const captureFx = game?.result?.type === 'queen-capture' ? (game.result.via === 'exposed' ? 'swoop' : 'shatter') : null;

  const statusText = !snap
    ? 'Connecting…'
    : snap.status === 'waiting'
      ? 'Waiting for an opponent to join…'
      : over
        ? 'Game over'
        : snap.status === 'drafting'
          ? 'Drafting phase'
          : awaitingDraw
            ? 'You moved — click the deck to draw your card'
            : game?.mode === 'draw'
              ? `${oppName} is drawing a card…`
              : myPlacement
                ? 'Placement mode — add a piece'
                : snap.choiceKind === 'swap' && amDrawer
                  ? 'Piece Swap — choose two pieces'
                  : dropPiece && crazyGame && myMoveTurn
                    ? `Drop your ${dropPiece.toUpperCase()} — click a glowing square (Esc cancels)`
                    : game?.royal && game.royal.exposureCounter[human] >= 4 && myMoveTurn
                      ? 'Your queen is EXPOSED — move her to a fresh square'
                      : racingGame && game && myMoveTurn
                        ? distanceToFinish(game, human) <= 1
                          ? 'Your king is one step from the finish rank — bring it home!'
                          : `Your move — your king is ${distanceToFinish(game, human)} moves from rank ${human === 'w' ? 8 : 1}`
                        : fogGame && fogInfo?.spotted && myMoveTurn
                          ? 'Enemy king spotted — capture it!'
                          : progGame && game?.prog && myMoveTurn
                            ? `Turn ${game.prog.turnIndex + 1} — your move ${game.prog.movesMadeThisTurn + 1} of ${formatN(game.prog.turnN)}`
                            : myMoveTurn
                              ? 'Your move'
                              : `${oppName} to move`;

  const placementKind = game && myPlacement ? game.pending[human] : null;
  const discardTop = game?.discard.length ? game.discard[game.discard.length - 1] : null;
  const oppOnline = !!oppMeta?.online;

  /* ------------------------------ render ------------------------------ */
  if (!snap) {
    return (
      <div className={clsx('app online-game-loading', !settings.animations && 'no-anim')} data-cb={settings.colorblind}>
        <p>Connecting to your game…</p>
        {loadErr && <p className="online-err">{loadErr}</p>}
        <button type="button" className="btn-ghost" onClick={onExit}>← Back to lobby</button>
      </div>
    );
  }

  if (snap.status === 'waiting') {
    const link = roomShareLink(snap.code);
    return (
      <div className={clsx('app', !settings.animations && 'no-anim')} data-cb={settings.colorblind}>
        <div className="online-waiting-card panel">
          <h2 className="online-title">Room {snap.code}</h2>
          <p className="text-sm text-slate-300">Share this link or code — your opponent joins straight into this game:</p>
          <input className="online-link-input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="Room link" />
          <div className="online-waiting-pulse" aria-hidden>⏳ Waiting for an opponent…</div>
          <button type="button" className="btn-ghost" onClick={onExit}>← Back to lobby (room stays open 30 min)</button>
        </div>
      </div>
    );
  }

  if (snap.status === 'abandoned') {
    return (
      <div className={clsx('app', !settings.animations && 'no-anim')} data-cb={settings.colorblind}>
        <div className="online-waiting-card panel">
          <h2 className="online-title">Game abandoned</h2>
          <p className="text-sm text-slate-300">This game never got going (for example, the room expired before an opponent joined).</p>
          <button type="button" className="btn-primary" onClick={onExit}>Back to Lobby</button>
        </div>
      </div>
    );
  }

  if (snap.status === 'drafting' && snap.drafts) {
    const mode = snap.drafts.mode;
    const mineSubmitted = snap.drafts.mineSubmitted;
    const iAmWhiteForMirror = snap.myBase === 'w';
    const canSubmit = !mineSubmitted && !(mode === 'mirror' && !iAmWhiteForMirror) && validateDraft(localDraft, snap.myBase).valid;
    return (
      <div className={clsx('app', !settings.animations && 'no-anim')} data-cb={settings.colorblind}>
        <div className="online-draft-wrap panel">
          <h2 className="online-title">🎖️ Mono-Army draft — {snap.tc.label}</h2>
          <p className="text-sm text-slate-300">
            {mode === 'mirror'
              ? iAmWhiteForMirror
                ? 'You are White and designing the shared army — Black will receive the mirror image of your build.'
                : 'White is designing the shared army. Yours will mirror theirs — nothing to pick.'
              : 'Draft your army in secret. Both builds are revealed together when both players submit.'}{' '}
            Drafts are hidden: your opponent cannot see yours until both are in.
          </p>
          <div className="flex gap-2 flex-wrap my-2 text-[12px]">
            <span className="chip">You ({snap.myBase === 'w' ? 'White' : 'Black'}): {mineSubmitted ? 'submitted ✓' : 'drafting…'}</span>
            <span className="chip">{oppName}: {snap.drafts.submitted[oppBase] ? 'submitted ✓' : 'drafting…'}</span>
          </div>
          {!(mode === 'mirror' && !iAmWhiteForMirror) && (
            <>
              <DraftPanel
                color={snap.myBase}
                draft={localDraft}
                mode={mode === 'mirror' ? 'mirror' : 'independent'}
                preset={snap.config.presetId as never}
                onDraft={setLocalDraft}
                onPreset={(id) => setLocalDraft({ ...PRESETS[id].draft })}
              />
              <button type="button" className="btn-primary w-full mt-3" disabled={!canSubmit} onClick={() => void sendIntent({ kind: 'draft', draft: localDraft })}>
                {mineSubmitted ? 'Submitted — waiting for opponent…' : 'Submit Draft'}
              </button>
            </>
          )}
          <button type="button" className="btn-ghost mt-2" onClick={onExit}>← Leave (draft keeps your seat)</button>
        </div>
      </div>
    );
  }

  const reviewFen = reviewIdx !== null && snap.fens[reviewIdx] ? snap.fens[reviewIdx] : null;
  const boardFen = reviewFen ?? game?.fen ?? '';
  const resultTitle = (() => {
    const r = game?.result;
    if (snap.result?.endReason === 'resign') return 'Resignation';
    if (snap.result?.endReason === 'timeout') return 'Timeout';
    if (snap.result?.endReason === 'draw_agreed') return 'Draw Agreed';
    if (!r) return 'Game Over';
    const wName = snap.result?.winnerBase ? (snap.players[snap.result.winnerBase]?.username ?? 'White') : '';
    if (r.via === 'race-finish') return `RACING KINGS — ${wName.toUpperCase()} WINS!`;
    if (r.via === 'king-capture') return 'KING CAPTURED!';
    if (r.via === 'drop') return 'DROP MATE!';
    if (r.type === 'checkmate') return 'Checkmate!';
    if (r.type === 'queen-capture') return 'Queen Captured!';
    if (r.type === 'three-check') return r.via === 'rush-target' ? 'CHECK RUSH!' : 'Three-Check Win!';
    if (r.type === 'stalemate') return 'Stalemate';
    return 'Draw';
  })();
  const oppClock = clockFor(oppBase);
  const myClock = clockFor(base);
  const cardView: CardViewState | null = cardAnim && drawnCard
    ? {
        card: cardAnim.card,
        phase: cardAnim.phase,
        stamp: drawnNullified ? 'NULLIFIED' : undefined,
        fizzled: drawnNullified || cardAnim.phase === 'fizzle',
        nullified: drawnNullified,
        caption: drawnNullified
          ? 'Skip nullifies this card'
          : amDrawer
            ? `You drew ${cardName(cardAnim.card)}`
            : `${oppName} drew ${cardName(cardAnim.card)}`,
      }
    : null;

  return (
    <div className={clsx('app', !settings.animations && 'no-anim')} data-cb={settings.colorblind}>
      <header className="topbar">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-2xl">♞</span>
          <h1 className="font-extrabold text-lg tracking-tight truncate">Check <span className="text-amber-300">&amp;</span> Draw</h1>
          <span className="chip hidden sm:inline-flex">🌐 Online · {VARIANT_NAMES[snap.variant] ?? snap.variant}</span>
          {snap.rankedEff && <span className="chip hidden md:inline-flex">🏅 Ranked</span>}
          <span className="chip hidden md:inline-flex" title="Room code">{snap.code}</span>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => setRules(true)}>📖 Rules</button>
          {!over ? (
            <button className="btn-ghost !py-1.5 !px-3 text-sm online-back-btn" onClick={() => setLeaveArm((v) => !v)} aria-expanded={leaveArm} title="Leaving does not resign — your clock keeps running and you can resume from the lobby">← Leave Match</button>
          ) : (
            <button className="btn-ghost !py-1.5 !px-3 text-sm online-back-btn" onClick={onExit}>← Back to Lobby</button>
          )}
        </div>
      </header>
      {leaveArm && !over && (
        <div className="online-leave-pop" role="alertdialog" aria-label="Leave this match?">
          <p><b>Leave this match?</b><br /><span>Your clock keeps running and you can resume from the lobby. Resigning ends the game and counts as a loss.</span></p>
          <div className="flex gap-2 flex-wrap">
            <button type="button" className="btn-ghost !py-1.5" onClick={() => { setLeaveArm(false); void sendIntent({ kind: 'resign' }).then(() => onExit()); }}>🏳️ Resign &amp; Leave</button>
            <button type="button" className="btn-ghost !py-1.5" onClick={() => setLeaveArm(false)}>Stay</button>
          </div>
        </div>
      )}

      <main className="layout">
        <section className="board-col">
          <div className="online-nameplate-row">
            <PlayerBar
              name={`${oppName}${oppMeta ? ` · ${oppMeta.elo} Elo` : ''}`}
              color={oppBase}
              captured={crazyGame ? [] : (game?.captured[base] ?? [])}
              active={!over && turn === oppBase && reviewIdx === null}
              badge={crazyGame && game?.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[oppBase]) || '—'}` : monoGame && game?.mono ? armyBadge(game.mono.army[oppBase]) : rushGame && game?.rush ? `${game.rush.checkCount[oppBase]}/${game.rush.target} checks` : progGame && game?.prog ? `${formatN(turn === oppBase ? game.prog.turnN : turnNForIndex(game.prog.submode, game.prog.turnIndex + 1))} moves` : racingGame && game ? `To rank ${oppBase === 'w' ? 8 : 1}: ${distanceToFinish(game, oppBase)} moves` : undefined}
              exposure={game?.royal?.exposureCounter[oppBase]}
            />
            <div className={clsx('online-clock', oppClock.running && 'online-clock-active', oppClock.ms >= 0 && oppClock.ms < 30000 && 'online-clock-low')}>
              <span className={clsx('online-dot', oppOnline ? 'on' : 'off')} title={oppOnline ? 'Online' : 'Disconnected'} aria-label={oppOnline ? 'online' : 'disconnected'} />
              {oppClock.text}
            </div>
          </div>
          {rushGame && game?.rush && (
            <div className="rush-target-bar" aria-label={`Target ${game.rush.target} checks`}>
              🎯 Target: {game.rush.target} checks — You {game.rush.checkCount[base]} · {oppName} {game.rush.checkCount[oppBase]}
            </div>
          )}
          {progGame && game?.prog && (
            <div className="prog-turn-bar" aria-live="polite">
              <span>Turn {game.prog.turnIndex + 1} — {turn === human ? 'You make' : `${oppName} makes`} {formatN(game.prog.turnN)} move{game.prog.turnN === 1 ? '' : 's'}{game.prog.turnN > 1 && ` (${game.prog.movesRemaining} left)`}</span>
            </div>
          )}
          {racingGame && game && (
            <div className="race-bar" aria-live="polite">
              <span>🏁 You ({base === 'w' ? 'White' : 'Black'}): king {kingSquare(game.fen, base) ?? '—'} — {distanceToFinish(game, base)} to rank {base === 'w' ? 8 : 1}</span>
              <span className="race-bar-vs">·</span>
              <span>{oppName} ({oppBase === 'w' ? 'White' : 'Black'}): king {kingSquare(game.fen, oppBase) ?? '—'} — {distanceToFinish(game, oppBase)} to rank {oppBase === 'w' ? 8 : 1}</span>
            </div>
          )}
          {!oppOnline && snap.status === 'active' && reviewIdx === null && (
            <div className="online-disc-banner" role="status">⚠️ {oppName} disconnected — their clock keeps running. Waiting for them to reconnect…</div>
          )}
          <div className="board-holder">
            <Board
              fen={boardFen}
              angle={angle}
              baseFlip={baseFlip}
              visualFlip={visualFlip}
              animations={settings.animations}
              selected={reviewIdx !== null ? null : selected}
              targets={reviewIdx !== null ? new Set() : targets.t}
              captureTargets={reviewIdx !== null ? new Set() : targets.cap}
              movable={reviewIdx !== null ? new Set() : targets.movable}
              lastMove={reviewIdx !== null ? null : (game?.lastMove ?? null)}
              checkSquare={reviewIdx !== null ? null : checkSquare}
              glow={reviewIdx !== null ? new Set() : glow}
              pulse={reviewIdx !== null ? new Set() : pulse}
              ghost={reviewIdx !== null ? null : ghost}
              winnerSquare={reviewIdx !== null ? null : winnerSquare}
              dim={over && reviewIdx === null}
              interactive={reviewIdx === null && (myMoveTurn || myPlacement || snap.choiceKind === 'swap')}
              turn={reviewIdx !== null ? (turn ?? base) : (turn ?? base)}
              exposedSquares={exposedSquares}
              freshTargets={targets.fresh}
              staleTargets={targets.stale}
              captureFx={reviewIdx !== null ? null : captureFx}
              intentionalEmpty={intentionalEmpty}
              castlingKings={castlingKings}
              dropBad={crazyGame && dropPiece && reviewIdx === null ? dropInfo.illegal : undefined}
              dropSquare={crazyGame && reviewIdx === null ? (game?.lastDrop ?? null) : null}
              fogViewer={!reviewFen && fogGame && fogInfo ? human : null}
              fogVisible={!reviewFen ? fogInfo?.vis : undefined}
              fogThreat={!reviewFen ? fogInfo?.threat : undefined}
              lastSeen={!reviewFen && fogGame && settings.fogLastSeen ? lastSeenMap : undefined}
              crownSquare={!reviewFen ? (fogInfo?.crown ?? null) : null}
              finishLine={racingGame}
              raceWon={racingGame && game?.result?.via === 'race-finish'}
              adjacencyBlocked={reviewIdx !== null ? undefined : adjacencyBlocked}
              pathPreview={reviewIdx !== null ? undefined : racePathPreview}
              onDropSquare={
                crazyGame && reviewIdx === null
                  ? (sq, t) => {
                      const piece = t ?? dropPiece;
                      if (piece) {
                        setDropPiece(null);
                        void sendIntent({ kind: 'drop', drop: piece, to: sq });
                      }
                    }
                  : undefined
              }
              onSquareClick={onSquareClick}
            />
            {snap.choiceKind === 'swap' && amDrawer && (
              <div className="board-banner">
                🔀 Piece Swap — {!swapFirst ? 'tap the first piece' : !swapSecond ? 'now tap the piece to swap it with' : 'swapping…'}
              </div>
            )}
            {over && reviewIdx === null && (
              <div className="over-banner">
                {game?.result?.type === 'queen-capture' && settings.animations && <div className="capture-flash" aria-hidden />}
                {snap.result?.winnerBase === base && <Confetti />}
                <div className={clsx('over-card', game?.result?.via === 'rush-target' && 'rush-win-card', game?.result?.via === 'drop' && 'drop-win-card', game?.result?.via === 'king-capture' && 'king-win-card', game?.result?.via === 'race-finish' && 'race-win-card')}>
                  <div className="over-title">{resultTitle}</div>
                  <div className="text-lg font-semibold mb-1">
                    {snap.result?.winnerBase === null ? 'Drawn game' : snap.result?.winnerBase === base ? 'You win!' : `${oppName} wins`}
                  </div>
                  <div className="text-sm text-slate-300 mb-1">{snap.result?.text}</div>
                  {snap.rankedEff && (
                    <div className={clsx('online-elo-change', snap.result && snap.result.myEloDelta > 0 ? 'plus' : snap.result && snap.result.myEloDelta < 0 ? 'minus' : '')}>
                      {snap.result && snap.result.myEloDelta > 0 ? `+${snap.result.myEloDelta} Elo` : snap.result && snap.result.myEloDelta < 0 ? `${snap.result.myEloDelta} Elo` : 'Elo ±0'}
                      {myMeta ? ` · now ${myMeta.elo}` : ''}
                    </div>
                  )}
                  {!snap.rankedEff && <div className="text-[12px] text-slate-400">Unranked game — no Elo change.</div>}
                  <div className="flex gap-2 justify-center flex-wrap mt-2">
                    <button className="btn-primary" onClick={() => void sendIntent({ kind: 'rematch' })}>
                      {snap.rematchBy[oppBase] ? '🤝 Accept Rematch' : snap.rematchBy[base] ? '🤝 Rematch requested…' : '🤝 Rematch'}
                    </button>
                    {snap.fens.length > 1 && <button className="btn-ghost" onClick={() => setReviewIdx(snap.fens.length - 1)}>🔍 Review</button>}
                    <button className="btn-ghost" onClick={onExit}>New Opponent</button>
                    <button className="btn-ghost" onClick={onExit}>Lobby</button>
                  </div>
                </div>
              </div>
            )}
            {promo && (
              <PromotionPicker
                color={human}
                types={royalGame ? ['r', 'b', 'n'] : monoGame && game ? allowedPromotions(game, human) : undefined}
                onCancel={() => setPromo(null)}
                onPick={(t) => { const p = promo; setPromo(null); setSelected(null); void sendIntent({ kind: 'move', from: p.from, to: p.to, promotion: t }); }}
              />
            )}
          </div>

          {reviewIdx !== null && (
            <div className="panel online-review-bar" role="status">
              <button type="button" className="btn-ghost !py-1" disabled={reviewIdx <= 0} onClick={() => setReviewIdx((i) => Math.max(0, (i ?? 0) - 1))}>◀ Prev</button>
              <span>Position {reviewIdx + 1} / {snap.fens.length}</span>
              <button type="button" className="btn-ghost !py-1" disabled={reviewIdx >= snap.fens.length - 1} onClick={() => setReviewIdx((i) => Math.min(snap.fens.length - 1, (i ?? 0) + 1))}>Next ▶</button>
              <button type="button" className="btn-primary !py-1" onClick={() => setReviewIdx(null)}>Exit Review</button>
            </div>
          )}

          <div className="online-nameplate-row">
            <PlayerBar
              name={`${myName} (You)${myMeta ? ` · ${myMeta.elo} Elo` : ''}`}
              color={base}
              captured={crazyGame ? [] : (game?.captured[oppBase] ?? [])}
              active={!over && turn === human && reviewIdx === null}
              badge={crazyGame && game?.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[base]) || '—'}${myMoveTurn && !over ? ' · your turn' : ''}` : monoGame && game?.mono ? `${armyBadge(game.mono.army[base])}${myMoveTurn && !over ? ' · your turn' : ''}` : progGame && game?.prog ? `${formatN(game.prog.turnN)} moves this turn${myMoveTurn && !over ? ` · ${game.prog.movesRemaining} left` : ''}` : racingGame && game ? `To rank ${base === 'w' ? 8 : 1}: ${distanceToFinish(game, base)} moves` : myMoveTurn && !over ? 'your turn' : undefined}
              exposure={game?.royal?.exposureCounter[base]}
            />
            <div className={clsx('online-clock', myClock.running && 'online-clock-active', myClock.ms >= 0 && myClock.ms < 30000 && 'online-clock-low')}>
              <span className="online-dot on" title="You" aria-label="you" />
              {myClock.text}
            </div>
          </div>
        </section>

        <aside className="side-col">
          <div className="panel">
            <div className="turn-pill" data-human={myMoveTurn || myPlacement}>
              <div className="turn-slider" style={{ transform: myMoveTurn || myPlacement ? 'translateX(0)' : 'translateX(100%)' }} />
              <span className={clsx((myMoveTurn || myPlacement) && 'on')}>You ({base === 'w' ? 'White' : 'Black'})</span>
              <span className={clsx(!(myMoveTurn || myPlacement) && !over && 'on')}>{oppName} ({oppBase === 'w' ? 'White' : 'Black'})</span>
            </div>
            <div className="mt-2 text-sm font-medium flex items-center gap-2" aria-live="polite">
              <span className={clsx('status-dot', !oppOnline && 'status-busy')} />
              {statusText}
            </div>
            {notice && <div className="online-notice-inline" role="alert">{notice}</div>}
            {!over && snap.status === 'active' && (
              <div className="flex gap-2 mt-3 flex-wrap">
                {snap.drawOfferBy === oppBase ? (
                  <>
                    <button type="button" className="btn-primary flex-1 !py-1.5" onClick={() => void sendIntent({ kind: 'acceptDraw' })}>🤝 Accept Draw</button>
                    <button type="button" className="btn-ghost flex-1 !py-1.5" onClick={() => void sendIntent({ kind: 'declineDraw' })}>Decline</button>
                  </>
                ) : (
                  <button type="button" className="btn-ghost flex-1 !py-1.5" disabled={snap.drawOfferBy === base} onClick={() => void sendIntent({ kind: 'offerDraw' })}>
                    {snap.drawOfferBy === base ? 'Draw offered…' : '½ Offer Draw'}
                  </button>
                )}
                {resignArm ? (
                  <>
                    <button type="button" className="btn-primary flex-1 !py-1.5" onClick={() => { setResignArm(false); void sendIntent({ kind: 'resign' }); }}>Confirm resign</button>
                    <button type="button" className="btn-ghost flex-1 !py-1.5" onClick={() => setResignArm(false)}>Keep playing</button>
                  </>
                ) : (
                  <button type="button" className="btn-ghost flex-1 !py-1.5" onClick={() => setResignArm(true)}>🏳️ Resign</button>
                )}
              </div>
            )}
            <p className="text-[11px] text-slate-500 mt-2">Leaving keeps your clock running — resume anytime from the lobby. The server checks every move; clocks are server-side.</p>
          </div>

          {awaitingDraw && (
            <div className="panel draw-panel" aria-live="polite">
              <div className="font-bold text-amber-200">Your card draw</div>
              <p className="text-[13px] text-slate-300 my-1.5">You made the move — now draw your card (the server shuffles and deals secretly).</p>
              <button type="button" className="btn-primary w-full" onClick={() => void sendIntent({ kind: 'draw' })}>Draw a card</button>
              <p className="text-[11px] text-slate-400 mt-1.5">or click the deck</p>
            </div>
          )}

          {myPlacement && placementKind && (
            <PlacementPanel
              color={human}
              kindLabel={placementKind === 'supports' ? 'Add Supports' : 'Add Minor Piece'}
              options={placeOpts}
              type={placeType}
              square={placeSq}
              onType={(t) => { setPlaceType(t); setPlaceSq(null); }}
              onConfirm={() => {
                if (!placeType || !placeSq) return;
                play('chime');
                setPlaceType(null);
                setPlaceSq(null);
                void sendIntent({ kind: 'place', type: placeType, square: placeSq });
              }}
              onCancel={() => { setPlaceType(null); setPlaceSq(null); }}
            />
          )}

          {game && <EffectBanner game={game} human={human} oppLabel={oppName} />}
          {progGame && game && <ProgHud game={game} human={human} oppLabel={oppName} />}
          {racingGame && game && <RacingHud game={game} human={human} oppLabel={oppName} />}
          {fogGame && <FogFeed items={fogFeed} />}
          {royalGame && game && <RoyalHud game={game} human={human} oppLabel={oppName} />}
          {rushGame && game && <RushHud game={game} human={human} oppLabel={oppName} />}
          {crazyGame && game?.crazy && (
            <ReservePanel color={oppBase} reserve={game.crazy.reserve[oppBase]} mine={false} interactive={false} oppLabel={oppName} />
          )}
          {crazyGame && game?.crazy && (
            <ReservePanel
              color={base}
              reserve={game.crazy.reserve[base]}
              mine
              interactive={myMoveTurn && game.mode === 'move'}
              selectedType={dropPiece}
              onSelect={(t) => { setSelected(null); setDropPiece((cur) => (cur === t ? null : t)); }}
            />
          )}
          {deckActive && game && (
            <PilePanel
              deckCount={game.deck.length}
              discardCount={game.discard.length}
              discardTop={discardTop}
              pulse={!!cardAnim}
              awaitingDraw={awaitingDraw}
              onDeckClick={() => { if (awaitingDraw) void sendIntent({ kind: 'draw' }); }}
            />
          )}
          {deckActive && game && <CardLog game={game} human={human} oppLabel={oppName} />}
          {game && <HistoryPanel game={game} />}

          <div className="panel online-chat">
            <div className="panel-title">💬 Chat</div>
            <div className="online-chat-log" ref={chatLogRef} aria-live="polite">
              {snap.chat.length === 0 ? (
                <div className="text-[12px] text-slate-400">Be friendly — {oppName} can see these.</div>
              ) : snap.chat.map((m, i) => (
                <div key={i} className={clsx('online-chat-msg', m.byBase === base && 'mine')}>
                  <b>{m.username}:</b> <span>{m.text}</span>
                </div>
              ))}
            </div>
            <div className="online-emotes">
              {EMOTES.map((e) => (
                <button key={e} type="button" className="opt !py-1 !px-2 text-[12px]" onClick={() => void sendChat(e)}>{e}</button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(ev) => { ev.preventDefault(); const v = chatText; setChatText(''); void sendChat(v); }}
            >
              <input
                className="online-chat-input"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder={`Message ${oppName}…`}
                maxLength={200}
                aria-label={`Message ${oppName}`}
              />
              <button type="submit" className="btn-ghost !py-1.5" disabled={!chatText.trim()}>Send</button>
            </form>
            <p className="online-privacy-sm">Chat is shown to {oppName} and stored on the game server with the game record.</p>
          </div>
        </aside>
      </main>

      {cardView && (
        <CardDraw view={cardView} animations={settings.animations} passthrough={snap.choiceKind === 'swap' && amDrawer}>
          {snap.choiceKind === 'pieceType' && amDrawer && (
            <WildPicker
              color={human}
              types={monoGame ? undefined : undefined}
              onPick={(t) => void sendIntent({ kind: 'resolve', choice: { pieceType: t } })}
            />
          )}
          {snap.choiceKind === 'squareColor' && amDrawer && (
            <ColorPicker onPick={(q) => void sendIntent({ kind: 'resolve', choice: { squareColor: q } })} />
          )}
          {snap.choiceKind === 'swap' && amDrawer && (
            <div className="prompt-box" role="dialog" aria-label="Choose two pieces to swap">
              <h3>🔀 Piece Swap</h3>
              <p className="text-xs text-slate-300">{!swapFirst ? 'Tap your first piece on the board…' : 'Now tap the piece to swap it with.'}</p>
            </div>
          )}
        </CardDraw>
      )}

      <Toasts items={toasts} />
      {rules && <RulesModal variant={game?.variant ?? snap.variant} threeCheck={game?.threeCheckEnabled ?? (snap.config.threeCheck as boolean | undefined) ?? true} onClose={() => setRules(false)} />}
    </div>
  );
}
