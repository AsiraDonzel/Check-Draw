import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { useGameController } from './ui/useGameController';
import Board from './ui/Board';
import CardDraw from './ui/CardDraw';
import RulesModal from './ui/RulesModal';
import StartScreen from './ui/StartScreen';
import OnlineLobby from './ui/OnlineLobby';
import OnlineGame from './ui/OnlineGame';
import type { OnlinePrefs, Snap } from './ui/onlineClient';
import { Confetti, Toasts } from './ui/Effects';
import { ColorPicker, PlacementPanel, PromotionPicker, WildPicker } from './ui/Prompts';
import { CardLog, DIFFICULTY_LABEL, EffectBanner, FogFeed, HistoryPanel, PilePanel, PlayerBar, ProgHud, RacingHud, ReservePanel, RoyalHud, RushHud } from './ui/Panels';
import { inCheck, kingSquare, legalMoves, parseFen, pieceAt, turnOf, other } from './engine/chess';
import { Chess } from 'chess.js';
import { isRoyal, queenInCheck, queenSquare } from './variants/royalQueen';
import { allowedPromotions, armyBadge, canCastleNow, isMono } from './variants/monoArmy';
import { isRush } from './variants/threeCheck';
import { isCrazy, reserveSummary } from './variants/crazyhouse';
import { computeVisibility, isFog } from './variants/fogOfWar';
import { colorOfTurn, formatN, isKingInCheck as progKingInCheck, isProg, progLegalMoves, turnNForIndex } from './variants/progressiveMarseillais';
import { distanceToFinish, enemyKingZone, isRacing, shortestKingPath } from './variants/racingKings';
import type { PT, Settings } from './engine/types';

export default function App() {
  const c = useGameController();
  const { settings, game } = c;
  const [rules, setRules] = useState(false);
  const [confirmQuit, setConfirmQuit] = useState(false);
  // Online view: only ever entered from the start screen, so the local/AI
  // controller (and its saved game) is untouched while playing online.
  const [onlineView, setOnlineView] = useState<{ kind: 'lobby' } | { kind: 'game'; gameId: string; snap: Snap | null } | null>(null);
  const [initialRoomCode] = useState(() => {
    try {
      const m = window.location.hash.match(/room=([A-Za-z0-9]{6,8})/i);
      return m ? m[1].toUpperCase() : null;
    } catch {
      return null;
    }
  });
  /** Crazyhouse: piece that just landed in a reserve (slot glow) */
  const [landed, setLanded] = useState<{ color: Color; type: PT } | null>(null);
  const reserveLens = useRef<{ w: number; b: number }>({ w: 0, b: 0 });
  useEffect(() => {
    const res = game?.crazy?.reserve;
    if (!res) return;
    (['w', 'b'] as const).forEach((col) => {
      if (res[col].length > reserveLens.current[col]) {
        setLanded({ color: col, type: res[col][res[col].length - 1] });
        const id = window.setTimeout(() => setLanded(null), 1100);
        return () => window.clearTimeout(id);
      }
    });
    reserveLens.current = { w: res.w.length, b: res.b.length };
  }, [game?.crazy?.reserve]);

  const human = c.humanColor;
  const ai = other(human);

  const derived = useMemo(() => {
    if (!game) return null;
    const turn = turnOf(game.fen);
    const royal = isRoyal(game);
    const checkSquare = royal
      ? queenInCheck(game.fen, turn)
        ? queenSquare(game.fen, turn)
        : null
      : isFog(game) || isRacing(game)
        ? null // Fog of War / Racing Kings have no check state
        : inCheck(game.fen)
          ? kingSquare(game.fen, turn)
          : null;
    const winnerSquare = game.result?.winner
      ? isFog(game)
        ? null // the captured king is gone; the banner carries the moment
        : royal
        ? game.result.type === 'queen-capture' || game.result.type === 'three-check'
          ? queenSquare(game.fen, other(game.result.winner))
          : null
        : game.result.type === 'checkmate'
          ? kingSquare(game.fen, game.result.winner)
          : null
      : null;
    const castlingKings = new Set<string>();
    if (isMono(game) && !game.result) {
      (['w', 'b'] as const).forEach((col) => {
        if (canCastleNow(game, col)) {
          const ks = kingSquare(game.fen, col);
          if (ks) castlingKings.add(ks);
        }
      });
    }
    if (isCrazy(game) && !game.result) {
      // castling badge: show on a king whose castling move is legal right now
      (['w', 'b'] as const).forEach((col) => {
        const parts = game.fen.split(' ');
        parts[1] = col;
        const canCastle = legalMoves(parts.join(' ')).some((m) => m.piece === 'k' && (m.flags.includes('k') || m.flags.includes('q')));
        if (canCastle) {
          const ks = kingSquare(game.fen, col);
          if (ks) castlingKings.add(ks);
        }
      });
    }
    if (isProg(game) && game.prog && !game.result) {
      (['w', 'b'] as const).forEach((col) => {
        const parts = game.fen.split(' ');
        parts[1] = col;
        const canCastle = progLegalMoves({ fen: parts.join(' '), prog: game.prog }).some((m) => m.castling);
        if (canCastle) {
          const ks = kingSquare(game.fen, col);
          if (ks) castlingKings.add(ks);
        }
      });
    }
    return { turn, checkSquare, winnerSquare, castlingKings };
  }, [game?.fen, game?.result]);

  const targets = useMemo(() => {
    const t = new Set<string>();
    const cap = new Set<string>();
    const movable = new Set<string>();
    const fresh = new Set<string>();
    const stale = new Set<string>();
    if (c.selected) {
      for (const m of c.legal) {
        if (m.from !== c.selected) continue;
        (m.isCapture() ? cap : t).add(m.to);
      }
      // Royal Queen: when the queen herself is selected, split her destinations
      // into fresh squares (reset exposure) and already-visited squares.
      if (game?.royal && isRoyal(game)) {
        const { grid } = parseFen(game.fen);
        const pc = pieceAt(grid, c.selected);
        if (pc && pc.type === 'q' && pc.color === human) {
          const hist = game.royal.queenHistory[human];
          for (const m of c.legal) {
            if (m.from !== c.selected) continue;
            (hist.includes(m.to) ? stale : fresh).add(m.to);
          }
        }
      }
    }
    if (game?.constraint && c.humanTurn) for (const m of c.legal) movable.add(m.from);
    if (c.prompt?.kind === 'swap') c.swapPartnerSet.forEach((s) => t.add(s));
    return { t, cap, movable, fresh, stale };
  }, [c.selected, c.legal, c.prompt, c.swapPartnerSet, game?.constraint, game?.royal, game?.fen, c.humanTurn, human]);

  const glow = useMemo(() => {
    const s = new Set<string>();
    if (game?.mode === 'placement' && c.humanTurn) {
      const opts = c.placeType ? c.placeOpts.filter((o) => o.type === c.placeType) : c.placeOpts;
      opts.forEach((o) => o.squares.forEach((q) => s.add(q)));
      if (c.placeSq) {
        s.clear();
        s.add(c.placeSq);
      }
    }
    // Three-Check threat warning: opponent at N-1 can give check next turn —
    // glow every opponent piece that has a checking reply.
    if (game?.rush && !game.result && c.humanTurn && turnOf(game.fen) === human && game.rush.checkCount[ai] >= game.rush.target - 1) {
      const parts = game.fen.split(' ');
      parts[1] = ai;
      const oppFen = parts.join(' ');
      for (const m of legalMoves(oppFen)) {
        const ch = new Chess(oppFen);
        ch.move({ from: m.from, to: m.to, promotion: m.promotion });
        if (ch.isCheck()) s.add(m.from);
      }
    }
    // Crazyhouse: legal drop squares for the selected reserve piece glow green.
    if (game && isCrazy(game) && c.dropPiece) {
      c.dropInfo.legal.forEach((q) => s.add(q));
    }
    return s;
  }, [game?.mode, game?.rush, game?.fen, game?.result, c.humanTurn, c.placeOpts, c.placeType, c.placeSq, c.dropPiece, c.dropInfo, human, ai]);

  const fogInfo = useMemo(() => {
    if (!game || !isFog(game) || game.result) return null;
    const vis = computeVisibility(game, human);
    const crown = kingSquare(game.fen, human);
    const enemyKingSq = kingSquare(game.fen, ai);
    let threat: Set<string> | undefined;
    if (settings.fogThreatWarning && crown) {
      threat = new Set<string>();
      const f = 'abcdefgh'.indexOf(crown[0]);
      const r = Number(crown[1]);
      for (let dr = -1; dr <= 1; dr++)
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const sq = `${'abcdefgh'[f + dc] ?? ''}${r + dr}`;
          if (sq.length === 2 && f + dc >= 0 && f + dc < 8 && r + dr >= 1 && r + dr <= 8 && !vis.has(sq)) threat.add(sq);
        }
    }
    return { vis, crown, spotted: !!enemyKingSq && vis.has(enemyKingSq), threat };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.fen, game?.variant, game?.result, settings.fogThreatWarning, human, ai]);

  const toggle = (
    <div className="flex items-center gap-1.5">
      <button className="icon-btn" onClick={() => c.updateSettings({ sound: !settings.sound })} aria-pressed={settings.sound} title="Toggle sound">
        {settings.sound ? '🔊' : '🔈'}
      </button>
      <button className="icon-btn" onClick={() => c.updateSettings({ animations: !settings.animations })} aria-pressed={settings.animations} title="Toggle animations">
        {settings.animations ? '✨' : '⏸'}
      </button>
      <button className="icon-btn" onClick={() => c.updateSettings({ colorblind: !settings.colorblind })} aria-pressed={settings.colorblind} title="Colorblind-safe palette">
        🎨
      </button>
    </div>
  );

  const rootClass = clsx('app', !settings.animations && 'no-anim');

  if (c.screen === 'start' || !game || !derived) {
    if (onlineView?.kind === 'lobby') {
      return (
        <div className={rootClass} data-cb={settings.colorblind}>
          <OnlineLobby
            initialCode={initialRoomCode}
            onBack={() => setOnlineView(null)}
            applyPrefs={(p: OnlinePrefs) =>
              c.updateSettings({
                ...(p.sound !== undefined ? { sound: p.sound } : {}),
                ...(p.animations !== undefined ? { animations: p.animations } : {}),
                ...(p.colorblind !== undefined ? { colorblind: p.colorblind } : {}),
                ...(p.difficulty ? { difficulty: p.difficulty as Settings['difficulty'] } : {}),
              })
            }
            onEnterGame={(gid, snap) => setOnlineView({ kind: 'game', gameId: gid, snap: snap ?? null })}
          />
          {rules && <RulesModal variant={game?.variant ?? settings.variant ?? 'classic'} threeCheck={game?.threeCheckEnabled ?? settings.threeCheck ?? true} onClose={() => setRules(false)} />}
        </div>
      );
    }
    if (onlineView?.kind === 'game') {
      return (
        <div className={rootClass} data-cb={settings.colorblind}>
          <OnlineGame
            gameId={onlineView.gameId}
            initialSnap={onlineView.snap}
            settings={settings}
            onExit={() => setOnlineView({ kind: 'lobby' })}
            onSwitchGame={(gid) => setOnlineView({ kind: 'game', gameId: gid, snap: null })}
          />
          {rules && <RulesModal variant={game?.variant ?? settings.variant ?? 'classic'} threeCheck={game?.threeCheckEnabled ?? settings.threeCheck ?? true} onClose={() => setRules(false)} />}
        </div>
      );
    }
    return (
      <div className={rootClass} data-cb={settings.colorblind}>
        <StartScreen initial={settings} onStart={c.startGame} onRules={() => setRules(true)} onPlayOnline={() => setOnlineView({ kind: 'lobby' })} />
        {rules && <RulesModal variant={game?.variant ?? settings.variant ?? 'classic'} threeCheck={game?.threeCheckEnabled ?? settings.threeCheck ?? true} onClose={() => setRules(false)} />}
      </div>
    );
  }

  const { turn, checkSquare, winnerSquare, castlingKings } = derived;
  const rc = game.reverseCount;
  const hard = settings.hardMode && game.reverseMode === 'rotate';
  // Rotate mode swaps who controls which colour on every Reverse: the board
  // turns so your (new) pieces are nearest you and stay upright. Hard mode
  // keeps the board where it was — you swap colours but stay seated.
  const baseFlip = hard ? settings.playerColor === 'b' : human === 'b';
  const angle = (settings.playerColor === 'b' ? 180 : 0) + (!hard && game.reverseMode === 'rotate' ? 180 * rc : 0);
  const visualFlip = Math.round(angle / 180) % 2 !== 0;
  const over = !!game.result;
  const humanToMove = turn === human;
  const royalGame = isRoyal(game);
  const monoGame = isMono(game);
  const rushGame = isRush(game);
  const crazyGame = isCrazy(game);
  const fogGame = isFog(game);
  const progGame = isProg(game);
  const racingGame = isRacing(game);
  const deckActive = !royalGame && !monoGame && !rushGame && !crazyGame && !fogGame && !progGame && !racingGame;
  const raceWon = racingGame && game.result?.via === 'race-finish';
  // Racing Kings: when the human's king is selected, show the enemy king's
  // adjacency zone as red ✕ squares (and, if enabled, the shortest path home).
  // NOTE: plain consts, not hooks — this code sits below App's early return.
  const racingKingSelected = racingGame && c.selected !== null && kingSquare(game.fen, human) === c.selected;
  const adjacencyBlocked = racingKingSelected && !over ? enemyKingZone(game, human) : undefined;
  const racePathPreview = racingKingSelected && !over && settings.racingPathPreview ? (shortestKingPath(game, human) ?? undefined) : undefined;
  const intentionalEmpty = new Set(game.mono?.emptySquares ?? []);
  const exposedSquares = new Set<string>();
  if (game.royal) {
    (['w', 'b'] as const).forEach((col) => {
      if (game.royal!.exposureCounter[col] >= 4) {
        const q = queenSquare(game.fen, col);
        if (q) exposedSquares.add(q);
      }
    });
  }
  const captureFx = game.result?.type === 'queen-capture' ? (game.result.via === 'exposed' ? 'swoop' : 'shatter') : null;
  const ghost = c.placeType && c.placeSq ? { square: c.placeSq, type: c.placeType, color: human } : null;

  const statusText = over
    ? 'Game over'
    : c.prompt?.kind === 'swap'
      ? 'Choose two pieces to swap'
      : c.awaitingDraw
        ? 'You moved — click the deck to draw your card'
        : c.cardView || game.mode === 'draw'
        ? 'Drawing a card…'
        : game.mode === 'placement' && humanToMove
          ? 'Placement mode — add a piece'
          : c.dropPiece && crazyGame && humanToMove
            ? `Drop your ${c.dropPiece.toUpperCase()} — click a glowing square (Esc cancels)`
            : game.royal && game.royal.exposureCounter[human] >= 4 && humanToMove
            ? 'Your queen is EXPOSED — move her to a fresh square'
            : racingGame && humanToMove
              ? distanceToFinish(game, human) <= 1
                ? 'Your king is one step from the finish rank — bring it home!'
                : `Your move — your king is ${distanceToFinish(game, human)} moves from rank ${human === 'w' ? 8 : 1}`
            : fogGame && fogInfo?.spotted && humanToMove
              ? 'Enemy king spotted — capture it!'
            : progGame && game.prog && humanToMove && progKingInCheck(game.fen, human)
              ? `Your king is in check — resolve by end of turn (${game.prog.movesRemaining} move${game.prog.movesRemaining === 1 ? '' : 's'} remaining)`
            : progGame && game.prog && humanToMove
              ? `Turn ${game.prog.turnIndex + 1} — your move ${game.prog.movesMadeThisTurn + 1} of ${formatN(game.prog.turnN)}`
            : progGame && game.prog && !humanToMove
              ? c.thinking
                ? `AI is making its ${formatN(game.prog.turnN)} moves…`
                : 'AI to move'
            : humanToMove
            ? 'Your move'
            : c.thinking
              ? 'AI is thinking…'
              : 'AI to move';

  const discardTopRaw = game.discard.length ? game.discard[game.discard.length - 1] : null;
  const hideTop = !!c.cardView && discardTopRaw?.id === c.cardView.card.id;
  const discardTop = hideTop ? (game.discard.length > 1 ? game.discard[game.discard.length - 2] : null) : discardTopRaw;
  const discardCount = game.discard.length - (hideTop ? 1 : 0);

  const resultText = game.result
    ? game.result.via === 'race-finish'
      ? game.result.reason
      : game.result.via === 'king-capture'
      ? game.result.winner === human
        ? 'You captured the enemy king!'
        : 'The AI captured your king'
      : game.result.via === 'drop'
      ? game.result.winner === human
        ? 'Drop mate — you win!'
        : 'The AI delivered drop mate'
      : game.result.type === 'checkmate'
      ? game.result.winner === human
        ? 'You win!'
        : 'The AI wins'
      : game.result.type === 'queen-capture'
        ? game.result.winner === human
          ? 'You captured the royal queen!'
          : 'The AI captured your queen'
        : game.result.type === 'three-check'
          ? game.result.via === 'rush-target'
            ? game.result.reason
            : game.result.winner === human
              ? 'Three checks — you win!'
              : 'The AI gave three checks'
          : game.result.reason
    : '';

  const placementKind = game.pending[human];

  return (
    <div className={rootClass} data-cb={settings.colorblind}>
      <header className="topbar">
        <div className="flex items-center gap-2 min-w-0">
          <button type="button" className="btn-ghost !py-1.5 !px-3 text-sm online-back-btn" onClick={c.quit} title="Back to match setup">
            ← Back to Setup
          </button>
          <span className="text-2xl">♞</span>
          <h1 className="font-extrabold text-lg tracking-tight truncate">
            Check <span className="text-amber-300">&amp;</span> Draw
          </h1>
          <span className="chip hidden sm:inline-flex">{DIFFICULTY_LABEL[settings.difficulty]}</span>
          {royalGame && <span className="chip hidden md:inline-flex">Royal Queen</span>}
          {monoGame && <span className="chip hidden md:inline-flex">Mono-Army</span>}
          {rushGame && <span className="chip hidden md:inline-flex">Three-Check</span>}
          {crazyGame && <span className="chip hidden md:inline-flex">Crazyhouse · Drop Chess</span>}
          {fogGame && <span className="chip hidden md:inline-flex">Fog of War</span>}
          {progGame && <span className="chip hidden md:inline-flex">Progressive · Multi-Move</span>}
          {racingGame && <span className="chip hidden md:inline-flex">🏁 Racing Kings</span>}
          {deckActive && <span className="chip hidden md:inline-flex">{game.reverseMode === 'rotate' ? (hard ? 'Rotation · hard' : 'Rotation') : 'Extra turn'}</span>}
        </div>
        <div className="flex items-center gap-2">
          {toggle}
          <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => setRules(true)}>
            📖 Rules
          </button>
          <button className="btn-ghost !py-1.5 !px-3 text-sm" onClick={() => setConfirmQuit(true)}>
            ↺ Restart
          </button>
        </div>
      </header>

      <main className={clsx('layout', c.shake && 'shake')}>
        <section className="board-col">
          <PlayerBar name={`AI · ${DIFFICULTY_LABEL[settings.difficulty]}`} color={ai} captured={crazyGame ? [] : game.captured[human]} active={!over && turn === ai} thinking={c.thinking} badge={crazyGame && game.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[ai]) || '—'}` : monoGame && game.mono ? armyBadge(game.mono.army[ai]) : rushGame && game.rush ? `${game.rush.checkCount[ai]}/${game.rush.target} checks` : progGame && game.prog ? `${formatN(turn === ai ? game.prog.turnN : turnNForIndex(game.prog.submode, game.prog.turnIndex + 1))} moves` : racingGame ? `To rank ${ai === 'w' ? 8 : 1}: ${distanceToFinish(game, ai)} moves` : undefined} exposure={game.royal?.exposureCounter[ai]} />
          {rushGame && game.rush && (
            <div className="rush-target-bar" aria-label={`Target ${game.rush.target} checks`}>
              🎯 Target: {game.rush.target} checks — You {game.rush.checkCount[human]} · AI {game.rush.checkCount[ai]}
            </div>
          )}
          {progGame && game.prog && (
            <div className="prog-turn-bar" aria-live="polite">
              <span>
                Turn {game.prog.turnIndex + 1} — {turn === human ? 'You make' : 'AI makes'} {formatN(game.prog.turnN)} move{game.prog.turnN === 1 ? '' : 's'}
                {game.prog.turnN > 1 && ` (${game.prog.movesRemaining} left)`}
              </span>
              {game.prog.submode === 'progressive' && (
                <span className="prog-next-preview">
                  Next: {colorOfTurn(game.prog.turnIndex + 1) === 'w' ? 'White' : 'Black'} {formatN(turnNForIndex(game.prog.submode, game.prog.turnIndex + 1))},{' '}
                  {colorOfTurn(game.prog.turnIndex + 2) === 'w' ? 'White' : 'Black'} {formatN(turnNForIndex(game.prog.submode, game.prog.turnIndex + 2))}
                </span>
              )}
            </div>
          )}
          {racingGame && (
            <div className="race-bar" aria-live="polite">
              <span>🏁 You ({human === 'w' ? 'White' : 'Black'}): king {kingSquare(game.fen, human) ?? '—'} — {distanceToFinish(game, human)} to rank {human === 'w' ? 8 : 1}</span>
              <span className="race-bar-vs">·</span>
              <span>AI ({ai === 'w' ? 'White' : 'Black'}): king {kingSquare(game.fen, ai) ?? '—'} — {distanceToFinish(game, ai)} to rank {ai === 'w' ? 8 : 1}</span>
            </div>
          )}
          <div className="board-holder">
            {progGame && game.prog && !over && <div key={game.prog.turnIndex} className="prog-turn-flash" aria-hidden />}
            <Board
              fen={game.fen}
              angle={angle}
              baseFlip={baseFlip}
              visualFlip={visualFlip}
              animations={settings.animations}
              selected={c.selected}
              targets={targets.t}
              captureTargets={targets.cap}
              movable={targets.movable}
              lastMove={game.lastMove}
              checkSquare={checkSquare}
              glow={glow}
              pulse={c.pulse}
              ghost={ghost}
              winnerSquare={winnerSquare}
              dim={over}
              interactive={c.humanTurn || c.prompt?.kind === 'swap'}
              turn={turn}
              exposedSquares={exposedSquares}
              freshTargets={targets.fresh}
              staleTargets={targets.stale}
              captureFx={captureFx}
              intentionalEmpty={intentionalEmpty}
              castlingKings={castlingKings}
              dropBad={crazyGame && c.dropPiece ? c.dropInfo.illegal : undefined}
              dropSquare={crazyGame ? game.lastDrop ?? null : null}
              fogViewer={fogGame && fogInfo ? human : null}
              fogVisible={fogInfo?.vis}
              fogThreat={fogInfo?.threat}
              lastSeen={fogGame && settings.fogLastSeen && fogInfo ? c.lastSeenEnemies : undefined}
              crownSquare={fogInfo?.crown ?? null}
              finishLine={racingGame}
              raceWon={raceWon}
              adjacencyBlocked={adjacencyBlocked}
              pathPreview={racePathPreview}
              onDropSquare={
                crazyGame
                  ? (sq, t) => {
                      const piece = t ?? c.dropPiece;
                      if (piece) c.doDrop({ drop: piece, to: sq });
                    }
                  : undefined
              }
              onSquareClick={c.onSquareClick}
            />
            {c.prompt?.kind === 'swap' && (
              <div className="board-banner">
                🔀 Piece Swap — {!c.prompt.first ? 'tap the first piece' : !c.prompt.second ? 'now tap the piece to swap it with' : 'swapping…'}
              </div>
            )}
            {over && (
              <div className="over-banner">
                {game.result!.type === 'queen-capture' && settings.animations && <div className="capture-flash" aria-hidden />}
                {game.result!.winner === human && <Confetti />}
                <div className={clsx('over-card', game.result!.via === 'rush-target' && 'rush-win-card', game.result!.via === 'drop' && 'drop-win-card', game.result!.via === 'king-capture' && 'king-win-card', game.result!.via === 'race-finish' && 'race-win-card')}>
                  <div className="over-title">
                    {game.result!.via === 'race-finish'
                      ? `RACING KINGS — ${game.result!.winner === 'w' ? 'WHITE' : 'BLACK'} WINS!`
                      : game.result!.via === 'king-capture'
                      ? 'KING CAPTURED!'
                      : game.result!.via === 'drop'
                      ? 'DROP MATE!'
                      : game.result!.type === 'checkmate'
                        ? 'Checkmate!'
                      : game.result!.type === 'queen-capture'
                        ? 'Queen Captured!'
                        : game.result!.type === 'three-check'
                          ? game.result!.via === 'rush-target'
                            ? 'CHECK RUSH!'
                            : 'Three-Check Win!'
                          : game.result!.type === 'stalemate'
                            ? 'Stalemate'
                            : 'Draw'}
                  </div>
                  <div className="text-lg font-semibold mb-1">{resultText}</div>
                  {progGame && game.result!.type === 'checkmate' && game.result!.reason.includes('on move') && (
                    <div className="text-sm text-amber-200 mb-3">{game.result!.reason}</div>
                  )}
                  {game.result!.type === 'queen-capture' && game.result!.via === 'exposed' && (
                    <div className="text-sm text-red-300 mb-3">She was Exposed — a free capture.</div>
                  )}
                  {game.result!.type === 'queen-capture' && game.result!.via === 'mate' && (
                    <div className="text-sm text-slate-300 mb-3">No legal response — the queen falls.</div>
                  )}
                  <div className="flex gap-2 justify-center flex-wrap mt-2">
                    <button className="btn-primary" onClick={() => c.startGame(settings, human)}>
                      ▶ Play again
                    </button>
                    <button className="btn-ghost" onClick={c.quit}>
                      ← Back to Setup
                    </button>
                  </div>
                </div>
              </div>
            )}
            {c.promo && <PromotionPicker color={human} types={royalGame ? ['r', 'b', 'n'] : monoGame ? allowedPromotions(game, human) : undefined} onCancel={() => c.setPromo(null)} onPick={(t) => { const p = c.promo!; c.setPromo(null); c.doMove({ from: p.from, to: p.to, promotion: t }); }} />}
          </div>
          <PlayerBar name="You" color={human} captured={crazyGame ? [] : game.captured[ai]} active={!over && turn === human} badge={crazyGame && game.crazy ? `Reserve: ${reserveSummary(game.crazy.reserve[human]) || '—'}${humanToMove && !over ? ' · your turn' : ''}` : monoGame && game.mono ? `${armyBadge(game.mono.army[human])}${humanToMove && !over ? ' · your turn' : ''}` : progGame && game.prog ? `${formatN(game.prog.turnN)} moves this turn${humanToMove && !over ? ` · ${game.prog.movesRemaining} left` : ''}` : racingGame ? `To rank ${human === 'w' ? 8 : 1}: ${distanceToFinish(game, human)} moves` : humanToMove && !over ? 'your turn' : undefined} exposure={game.royal?.exposureCounter[human]} />
        </section>

        <aside className="side-col">
          <div className="panel">
            <div className="turn-pill" data-human={humanToMove}>
              <div className="turn-slider" style={{ transform: humanToMove ? 'translateX(0)' : 'translateX(100%)' }} />
              <span className={clsx(humanToMove && 'on')}>You ({human === 'w' ? 'White' : 'Black'})</span>
              <span className={clsx(!humanToMove && 'on')}>AI ({ai === 'w' ? 'White' : 'Black'})</span>
            </div>
            <div className="mt-2 text-sm font-medium flex items-center gap-2" aria-live="polite">
              <span className={clsx('status-dot', (c.thinking || c.busy) && 'status-busy')} />
              {statusText}
              {c.thinking && <span className="text-sky-300 text-xs">thinking…</span>}
            </div>
            <div className="flex gap-2 mt-3">
              <button type="button" className="btn-ghost flex-1 !py-1.5" disabled={!c.canUndo} onClick={c.undo} title="Take back your last move (Ctrl+Z)">
                Undo
              </button>
              <button type="button" className="btn-ghost flex-1 !py-1.5" disabled={!c.canRedo} onClick={c.redo} title="Redo (Ctrl+Shift+Z)">
                Redo
              </button>
            </div>
          </div>

          {c.awaitingDraw && (
            <div className="panel draw-panel" aria-live="polite">
              <div className="font-bold text-amber-200">Your card draw</div>
              <p className="text-[13px] text-slate-300 my-1.5">You made the move — now draw your card yourself.</p>
              <button type="button" className="btn-primary w-full" onClick={c.clickDraw}>
                Draw a card
              </button>
              <p className="text-[11px] text-slate-400 mt-1.5">or click the deck</p>
            </div>
          )}

          {game.mode === 'placement' && c.humanTurn && placementKind && (
            <PlacementPanel
              color={human}
              kindLabel={placementKind === 'supports' ? 'Add Supports' : 'Add Minor Piece'}
              options={c.placeOpts}
              type={c.placeType}
              square={c.placeSq}
              onType={c.setPlaceType}
              onConfirm={c.confirmPlacement}
              onCancel={() => c.setPlaceType(null)}
            />
          )}

          <EffectBanner game={game} human={human} />
          {progGame && <ProgHud game={game} human={human} />}
          {racingGame && <RacingHud game={game} human={human} />}
          {fogGame && <FogFeed items={c.fogFeed} />}
          {royalGame && <RoyalHud game={game} human={human} />}
          {rushGame && <RushHud game={game} human={human} />}
          {crazyGame && game.crazy && (
            <ReservePanel color={ai} reserve={game.crazy.reserve[ai]} mine={false} interactive={false} landedType={landed?.color === ai ? landed.type : null} />
          )}
          {crazyGame && game.crazy && (
            <ReservePanel
              color={human}
              reserve={game.crazy.reserve[human]}
              mine
              interactive={c.humanTurn && game.mode === 'move'}
              selectedType={c.dropPiece}
              landedType={landed?.color === human ? landed.type : null}
              onSelect={(t) => c.selectReservePiece(t)}
            />
          )}
          {deckActive && <PilePanel deckCount={game.deck.length} discardCount={discardCount} discardTop={discardTop} pulse={c.deckPulse} awaitingDraw={c.awaitingDraw} onDeckClick={c.clickDraw} />}
          {deckActive && <CardLog game={game} human={human} />}
          <HistoryPanel game={game} />
        </aside>
      </main>

      {c.cardView && (
        <CardDraw view={c.cardView} animations={settings.animations}>
          {c.prompt?.kind === 'wild' && (
            <WildPicker
              color={human}
              types={
                monoGame
                  ? (['p', 'n', 'b', 'r', 'q', 'k'] as const).filter((t) =>
                      parseFen(game.fen).grid.some((row) =>
                        row.some((cell) => cell && cell.toLowerCase() === t && (cell === cell.toUpperCase() ? 'w' : 'b') === ai),
                      ),
                    ) as PT[]
                  : undefined
              }
              onPick={(t) => c.answerPrompt({ pieceType: t })}
            />
          )}
          {c.prompt?.kind === 'color' && <ColorPicker onPick={(q) => c.answerPrompt({ squareColor: q })} />}
        </CardDraw>
      )}

      <Toasts items={c.toasts} />
      {rules && <RulesModal variant={game?.variant ?? settings.variant ?? 'classic'} threeCheck={game?.threeCheckEnabled ?? settings.threeCheck ?? true} onClose={() => setRules(false)} />}
      {confirmQuit && (
        <div className="modal-back" onClick={() => setConfirmQuit(false)}>
          <div className="prompt-box" role="dialog" aria-label="Restart game" onClick={(e) => e.stopPropagation()}>
            <h3>Restart game?</h3>
            <p className="text-sm text-slate-300 my-3">The current game will be lost. (To take back just a move, use Undo instead.)</p>
            <div className="flex gap-2">
              <button
                className="btn-primary flex-1"
                onClick={() => {
                  setConfirmQuit(false);
                  c.quit();
                }}
              >
                Restart
              </button>
              <button className="btn-ghost flex-1" onClick={() => setConfirmQuit(false)}>
                Keep playing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
