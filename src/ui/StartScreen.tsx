import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import type { Color, Difficulty, DraftMode, PT, ReverseMode, Settings, Variant } from '../engine/types';
import { PRESETS, setupBoard, validateDraft } from '../variants/monoArmy';
import { computeVisibility } from '../variants/fogOfWar';
import { RACING_START_FEN, distanceToFinish } from '../variants/racingKings';
import { parseFen } from '../engine/chess';
import { pieceSrc } from './pieces';
import DraftPanel from './DraftPanel';

/* ================================================================== */
/* Lobby / start screen — split-stage tabletop redesign.               */
/* Pure presentation layer: every setting below maps 1:1 onto the      */
/* Settings object the game controller already consumes.               */
/* ================================================================== */

const STANDARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FOG_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1';

const LEVELS: { id: Difficulty; name: string; blurb: string; telemetry: string; badgePiece: PT; badgeLabel: string }[] = [
  { id: 'easy', name: 'Easy', blurb: 'Mostly random moves. Blunders often.', telemetry: 'lookahead depth 0 · random + luck · blunders frequent', badgePiece: 'p', badgeLabel: 'Wooden pawn' },
  { id: 'medium', name: 'Medium', blurb: 'Greedy one-move lookahead.', telemetry: 'lookahead depth 1 · greedy · blunders occasional', badgePiece: 'n', badgeLabel: 'Glass knight' },
  { id: 'advanced', name: 'Advanced', blurb: 'Depth-2 alpha-beta search.', telemetry: 'lookahead depth 2 · alpha-beta · blunders rare', badgePiece: 'r', badgeLabel: 'Brass rook' },
  { id: 'super', name: 'Super', blurb: 'Deeper search, quiescence, smart eval.', telemetry: 'lookahead depth 3–4 · quiescence · blunders very rare', badgePiece: 'q', badgeLabel: 'Obsidian queen' },
  { id: 'ultimate', name: 'Ultimate', blurb: 'Iterative deepening, TT, ~1.5s thinking.', telemetry: 'iterative depth 5+ · transposition table · ~1.5 s', badgePiece: 'k', badgeLabel: 'Radiant engine king' },
];

function Emblem({ id }: { id: Variant }) {
  const s = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  switch (id) {
    case 'classic':
      return (
        <svg {...s}>
          <rect x="3" y="7" width="8" height="12" rx="1.6" transform="rotate(-14 7 13)" />
          <rect x="13" y="7" width="8" height="12" rx="1.6" transform="rotate(14 17 13)" />
          <path d="M12 8v8M10 10l2-2 2 2" />
        </svg>
      );
    case 'royal':
      return (
        <svg {...s}>
          <path d="M4 17L5.5 8l4 3.5L12 6l2.5 5.5 4-3.5L20 17" />
          <path d="M4.5 20h15" />
          <circle cx="12" cy="4.4" r="1.1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'mono':
      return (
        <svg {...s}>
          <ellipse cx="12" cy="7" rx="7" ry="3" />
          <path d="M5 7v4c0 1.7 3.1 3 7 3s7-1.3 7-3V7" />
          <path d="M5 12v4c0 1.7 3.1 3 7 3s7-1.3 7-3v-4" />
        </svg>
      );
    case 'rush':
      return (
        <svg {...s}>
          <path d="M4.5 13.5L10 19 19.5 6.5" />
          <path d="M4 5l1.2 1.6L4 8.2 2.8 6.6z" fill="currentColor" stroke="none" />
          <path d="M20 4l1.2 1.6L20 7.2l-1.2-1.6z" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'crazyhouse':
      return (
        <svg {...s}>
          <path d="M4 4.5h16M4 19.5h16M6 4.5v13M18 4.5v13" opacity="0.55" />
          <path d="M12 6v8M8.8 11.2L12 14.4l3.2-3.2" />
        </svg>
      );
    case 'fog':
      return (
        <svg {...s}>
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 5.5v13" opacity="0.6" strokeDasharray="2.2 2.2" />
        </svg>
      );
    case 'progressive':
      return (
        <svg {...s}>
          <path d="M4 20v-4h5v4M9.5 20v-8h5v8M15 20V7h5v13" />
        </svg>
      );
    case 'racing':
      return (
        <svg {...s}>
          <path d="M6 21V4" />
          <rect x="6" y="4" width="4.4" height="3.6" fill="currentColor" stroke="none" opacity="0.9" />
          <rect x="10.4" y="4" width="4.4" height="3.6" stroke="none" fill="currentColor" opacity="0.35" />
          <rect x="6" y="7.6" width="4.4" height="3.6" stroke="none" fill="currentColor" opacity="0.35" />
          <rect x="10.4" y="7.6" width="4.4" height="3.6" fill="currentColor" stroke="none" opacity="0.9" />
          <rect x="14.8" y="4" width="4.4" height="3.6" fill="currentColor" stroke="none" opacity="0.9" />
          <rect x="14.8" y="7.6" width="4.4" height="3.6" stroke="none" fill="currentColor" opacity="0.35" />
        </svg>
      );
  }
}

interface VariantMeta {
  id: Variant;
  name: string;
  subtitle: string;
  chips: string[];
  accent: string;
}

const VARIANTS: VariantMeta[] = [
  { id: 'classic', name: 'Check & Draw', subtitle: 'Classic chess with the Uno-style deck — move, draw, upend the turn.', chips: ['Draw a card each turn', '52-card deck', 'Reverse · swap · wilds'], accent: '#E6B450' },
  { id: 'royal', name: 'Royal Queen', subtitle: 'The queen is royalty. Capture her, check her three times, keep her moving.', chips: ['Queen is royal', '3 checks or capture wins', 'Exposed after 4 stale turns'], accent: '#F0BE4A' },
  { id: 'mono', name: 'Mono-Army', subtitle: 'Draft your back-rank army on 8 tokens, then play chess with it.', chips: ['8-token draft', 'King stays royal', 'Promote to drafted pieces'], accent: '#D08A4E' },
  { id: 'rush', name: 'Three-Check', subtitle: 'First to N total checks wins the moment the last one lands.', chips: ['Check race', 'Mate wins outright', 'King safety is offense'], accent: '#E4572E' },
  { id: 'crazyhouse', name: 'Crazyhouse', subtitle: 'Drop Chess — captures join your reserve in your colour.', chips: ['Move or drop', 'Reserves refill', 'Mate by move or drop'], accent: '#A97FE0' },
  { id: 'fog', name: 'Fog of War', subtitle: 'Dark Chess — you only see what your pieces can reach. Capture their king.', chips: ['Hidden enemy pieces', 'No check exists', 'Hunt in the dark'], accent: '#63B3A6' },
  { id: 'progressive', name: 'Progressive / Marseillais', subtitle: 'Multi-Move Chess — several moves back-to-back every turn.', chips: ['Passing through check', 'Mate on any single move', 'Capture-the-king option'], accent: '#8FC16A' },
  { id: 'racing', name: 'Racing Kings', subtitle: 'Race your king from b1 to rank 8 — first king home wins instantly.', chips: ['Kings start on b1/b8', 'No check · no castling', 'Adjacency blocks'], accent: '#F2B33D' },
];

const DRAFT_MODES: { id: DraftMode; name: string; blurb: string }[] = [
  { id: 'independent', name: 'Independent', blurb: 'You and the AI draft separately.' },
  { id: 'mirror', name: 'Mirror', blurb: 'The AI army mirrors yours file for file.' },
  { id: 'preset', name: 'Preset', blurb: 'Start from a preset army, rearrange freely.' },
  { id: 'custom', name: 'Custom', blurb: 'Full free draft on the 8-token budget.' },
];

function ChipToggle({ on, onChange, label, hint, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={clsx('lobby-chip-toggle', on && 'lobby-chip-on', disabled && 'lobby-chip-disabled')}
      title={hint}
    >
      <span className="lobby-chip-dot" aria-hidden />
      <span>{label}</span>
    </button>
  );
}

export default function StartScreen({
  initial,
  onStart,
  onRules,
  onPlayOnline,
}: {
  initial: Settings;
  onStart: (s: Settings, color: Color | 'auto') => void;
  onRules: () => void;
  onPlayOnline?: () => void;
}) {
  const [s, setS] = useState<Settings>(initial);
  const [color, setColor] = useState<Color | 'auto'>(initial.playerColor);
  const [hoverV, setHoverV] = useState<Variant | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [gaugeDrag, setGaugeDrag] = useState(false);
  const upd = (p: Partial<Settings>) => setS((x) => ({ ...x, ...p }));
  const variant: Variant = s.variant ?? 'classic';
  const previewId: Variant = hoverV ?? variant;
  const previewMeta = VARIANTS.find((v) => v.id === previewId) ?? VARIANTS[0];
  const deckActive = variant === 'classic';
  const royalVariant = variant === 'royal';
  const monoVariant = variant === 'mono';
  const rushVariant = variant === 'rush';
  const fogVariant = variant === 'fog';
  const progVariant = variant === 'progressive';
  const racingVariant = variant === 'racing';
  const rushTarget = Math.max(5, Math.min(15, Math.round(s.rushTarget ?? 10)));
  const draftColor: Color = color === 'b' ? 'b' : 'w';
  const effDraft = s.monoDraft ?? PRESETS.standard.draft;
  const draftReport = useMemo(() => validateDraft(effDraft, draftColor), [effDraft, draftColor]);
  const draftValid = !monoVariant || draftReport.valid;
  const levelIdx = Math.max(0, LEVELS.findIndex((l) => l.id === s.difficulty));
  const level = LEVELS[levelIdx] ?? LEVELS[0];
  const reducedMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches, []);
  const animOn = s.animations && !reducedMotion;

  /* -------- miniature board setup per previewed variant -------- */
  const previewFen = useMemo(() => {
    switch (previewId) {
      case 'mono':
        return setupBoard(effDraft, effDraft);
      case 'racing':
        return RACING_START_FEN;
      case 'fog':
        return FOG_START_FEN;
      default:
        return STANDARD_FEN;
    }
  }, [previewId, effDraft]);
  const fogVisible = useMemo(() => (previewId === 'fog' ? computeVisibility({ fen: FOG_START_FEN }, 'w') : null), [previewId]);

  /* -------- pointer parallax (spring-lerped via rAF) -------- */
  const stageRef = useRef<HTMLDivElement | null>(null);
  const boardTiltRef = useRef<HTMLDivElement | null>(null);
  const targetRef = useRef({ x: 0, y: 0 });
  const curRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!animOn) {
      if (boardTiltRef.current) boardTiltRef.current.style.transform = '';
      return;
    }
    let raf = 0;
    const tick = () => {
      const c = curRef.current;
      const t = targetRef.current;
      c.x += (t.x - c.x) * 0.08;
      c.y += (t.y - c.y) * 0.08;
      const el = boardTiltRef.current;
      if (el) el.style.transform = `rotateX(${8 + c.y}deg) rotateY(${c.x}deg)`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animOn]);
  const onStageMove = (e: React.PointerEvent) => {
    if (!animOn) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const fx = (e.clientX - rect.left) / rect.width - 0.5;
    const fy = (e.clientY - rect.top) / rect.height - 0.5;
    targetRef.current = { x: fx * 10, y: -fy * 7 };
  };
  const onStageLeave = () => {
    targetRef.current = { x: 0, y: 0 };
  };

  /* -------- start (with tactile transition) -------- */
  const handleStart = () => {
    if (!draftValid || starting) return;
    const go = () => onStart({ ...s, variant, hardMode: deckActive && s.reverseMode === 'rotate' && s.hardMode }, color);
    if (animOn) {
      setStarting(true);
      window.setTimeout(go, 480);
    } else {
      go();
    }
  };

  /* -------- keyboard: arrows cycle, Enter starts, Esc closes drawer -------- */
  const onLobbyKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, select')) return;
    if (e.key === 'Escape') {
      if (settingsOpen) setSettingsOpen(false);
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const i = VARIANTS.findIndex((v) => v.id === variant);
      const n = VARIANTS[(i + (e.key === 'ArrowRight' ? 1 : VARIANTS.length - 1)) % VARIANTS.length];
      upd({ variant: n.id });
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = LEVELS[Math.min(4, Math.max(0, levelIdx + (e.key === 'ArrowDown' ? 1 : -1)))];
      upd({ difficulty: n.id });
    } else if (e.key === 'Enter') {
      if (target.closest('button')) return; // native button activation
      e.preventDefault();
      handleStart();
    }
  };

  /* -------- difficulty gauge pointer scrub -------- */
  const gaugeRef = useRef<HTMLDivElement | null>(null);
  const gaugeFromPointer = (e: React.PointerEvent) => {
    const rect = gaugeRef.current?.getBoundingClientRect();
    if (!rect) return;
    const idx = Math.min(4, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * 5)));
    upd({ difficulty: LEVELS[idx].id });
  };

  const { grid } = parseFen(previewFen);
  let pieceSeq = 0;
  const raceDistW = previewId === 'racing' ? distanceToFinish({ fen: previewFen }, 'w') : 0;
  const raceDistB = previewId === 'racing' ? distanceToFinish({ fen: previewFen }, 'b') : 0;

  const tip =
    variant === 'royal'
      ? s.threeCheck === false
        ? 'Pure Royal Queen: only capturing her wins. Move her to a fresh square within 4 turns or she is Exposed.'
        : 'Pure Royal Queen: capture her or check her three times. Move her to a fresh square within 4 turns or she is Exposed.'
      : variant === 'mono'
        ? 'Mono-Army: your drafted back rank is your army. Castle only with a corner rook; promote only to pieces you drafted (queen always allowed).'
        : rushVariant
          ? `Check Rush: reach ${rushTarget} total checks (or checkmate) to win. King safety is offense and defense.`
          : variant === 'crazyhouse'
            ? 'Crazyhouse (Drop Chess): captured pieces join your reserve in your colour — spend your turn moving OR dropping one back. Checkmate wins.'
            : variant === 'fog'
              ? 'Fog of War (Dark Chess): you only see squares your pieces can reach. There is no check — capture the enemy king to win.'
              : variant === 'progressive'
                ? 'Progressive / Marseillais (Multi-Move Chess): make your numbered moves back-to-back each turn. Passing through check is a weapon — mate-in-2 is routine.'
                : variant === 'racing'
                  ? 'Racing Kings: first king to the far rank wins. Clear your king’s path, sprint, and block theirs — the adjacency rule is your shield.'
                  : 'After each move you click the deck to draw your own card. Undo and Redo are available on every turn.';

  return (
    <div
      className={clsx('lobby', starting && 'lobby-starting')}
      style={{ ['--variant-accent' as string]: previewMeta.accent }}
      tabIndex={0}
      onKeyDown={onLobbyKeyDown}
      aria-label="Check and Draw lobby"
    >
      <div className="lobby-frame">
        {/* ------------------------------ STAGE ------------------------------ */}
        <section className="lobby-stage" ref={stageRef} onPointerMove={onStageMove} onPointerLeave={onStageLeave} aria-label="Variant preview">
          <div className="lobby-stage-head">
            <div>
              <p className="lobby-eyebrow">Chess · Cards · Chaos</p>
              <h1 className="lobby-logo">
                Check <span className="lobby-logo-amp">&amp;</span> Draw
              </h1>
            </div>
            <div className="lobby-stage-variant" key={previewId}>
              <span className="lobby-stage-variant-name">{previewMeta.name}</span>
              <span className="lobby-stage-variant-sub">{previewMeta.subtitle}</span>
            </div>
          </div>

          <div className="lobby-board-zone">
            {previewId === 'crazyhouse' && (
              <>
                <div className="lobby-tray lobby-tray-left" aria-hidden>
                  <span className="lobby-tray-label">Reserve</span>
                  <img src={pieceSrc('b', 'q')} alt="" />
                  <img src={pieceSrc('b', 'n')} alt="" />
                  <img src={pieceSrc('b', 'p')} alt="" />
                </div>
                <div className="lobby-tray lobby-tray-right" aria-hidden>
                  <span className="lobby-tray-label">Reserve</span>
                  <img src={pieceSrc('w', 'q')} alt="" />
                  <img src={pieceSrc('w', 'n')} alt="" />
                  <img src={pieceSrc('w', 'p')} alt="" />
                </div>
              </>
            )}

            <div className="lobby-board-tilt" ref={boardTiltRef}>
              <div className={clsx('lobby-board-frame', animOn && 'lobby-idle-float')} key={previewId}>
                <div className="lobby-board" role="img" aria-label={`${previewMeta.name} starting setup preview`}>
                  {grid.map((row, r) =>
                    row.map((ch, c) => {
                      const sq = `${'abcdefgh'[c]}${8 - r}`;
                      const light = (r + c) % 2 === 0;
                      const isFogSq = fogVisible && !fogVisible.has(sq);
                      const pc = ch && !isFogSq ? ch : null;
                      const isQueen = pc?.toLowerCase() === 'q';
                      const idx = pc ? pieceSeq++ : -1;
                      return (
                        <div
                          key={sq}
                          className={clsx(
                            'lobby-sq',
                            light ? 'lobby-sq-light' : 'lobby-sq-dark',
                            isFogSq && 'lobby-sq-fog',
                            previewId === 'racing' && (r === 0 || r === 7) && 'lobby-sq-finish',
                            isQueen && previewId === 'royal' && 'lobby-sq-crowned',
                          )}
                        >
                          {pc && (
                            <img
                              src={pieceSrc(pc === pc.toUpperCase() ? 'w' : 'b', pc.toLowerCase() as PT)}
                              alt=""
                              draggable={false}
                              className={clsx(animOn && 'lobby-piece-in')}
                              style={animOn ? { animationDelay: `${idx * 15}ms` } : undefined}
                            />
                          )}
                          {isQueen && previewId === 'royal' && (
                            <span className="lobby-crown-badge" aria-hidden>
                              ♛
                              <i className="lobby-pips">
                                <b />
                                <b />
                                <b />
                                <b />
                              </i>
                            </span>
                          )}
                          {previewId === 'racing' && sq === 'd8' && (
                            <span className="lobby-finish-crown" aria-hidden>👑</span>
                          )}
                          {previewId === 'racing' && sq === 'd1' && (
                            <span className="lobby-finish-crown" aria-hidden>👑</span>
                          )}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>

              {/* floating HUD badges */}
              {previewId === 'classic' && <div className="lobby-hud lobby-hud-tr">52-card deck</div>}
              {previewId === 'royal' && <div className="lobby-hud lobby-hud-tr">♛ crown is royal</div>}
              {previewId === 'mono' && <div className="lobby-hud lobby-hud-tr lobby-mono-num">{draftReport.tokens} / 8 tokens</div>}
              {previewId === 'rush' && <div className="lobby-hud lobby-hud-tr lobby-mono-num">0 / {rushTarget} checks</div>}
              {previewId === 'crazyhouse' && <div className="lobby-hud lobby-hud-tr">reserves live</div>}
              {previewId === 'fog' && <div className="lobby-hud lobby-hud-tr">👁 dark chess</div>}
              {previewId === 'progressive' && (
                <div className="lobby-hud lobby-hud-tr lobby-mono-num">
                  {(s.progSubmode ?? 'marseillais') === 'progressive' ? 'turn 1 · 1 move' : 'move 1 of 2'}
                </div>
              )}
              {previewId === 'racing' && (
                <div className="lobby-hud lobby-hud-tr lobby-mono-num">
                  White {raceDistW} • Black {raceDistB}
                </div>
              )}
              {previewId === 'fog' && <div className="lobby-hud lobby-hud-bl">you see: your pieces’ reach</div>}
              {previewId === 'racing' && <div className="lobby-hud lobby-hud-bl">🏁 finish ranks</div>}
            </div>

            {previewId === 'classic' && (
              <div className="lobby-classic-side" aria-hidden>
                <div className="lobby-deck-stack">
                  <i />
                  <i />
                  <i className="lobby-deck-top">?</i>
                  {animOn && <i className="lobby-ghost-card">7</i>}
                </div>
                <div className={clsx('lobby-fcards', animOn && 'lobby-fcards-idle')}>
                  <span className="lobby-fcard lobby-fcard-red" style={{ '--rot': '-14deg' } as React.CSSProperties}>7</span>
                  <span className="lobby-fcard lobby-fcard-blue" style={{ '--rot': '-5deg' } as React.CSSProperties}>↩</span>
                  <span className="lobby-fcard lobby-fcard-green" style={{ '--rot': '4deg' } as React.CSSProperties}>+2</span>
                  <span className="lobby-fcard lobby-fcard-wild" style={{ '--rot': '13deg' } as React.CSSProperties}>WILD</span>
                </div>
              </div>
            )}
          </div>

          <p className="lobby-stage-tip">{tip}</p>
        </section>

        {/* ------------------------------ DOCK ------------------------------ */}
        <section className="lobby-dock" aria-label="Match setup">
          <div className="lobby-dock-scroll">
            {/* variant rack */}
            <div className="lobby-dock-head">
              <span className="lobby-micro">Variant</span>
              <span className="lobby-dock-hint">← → keys cycle</span>
            </div>
            <div className="lobby-rack" role="tablist" aria-label="Variant">
              {VARIANTS.map((v) => (
                <button
                  key={v.id}
                  role="tab"
                  aria-selected={variant === v.id}
                  className={clsx('lobby-tab', variant === v.id && 'lobby-tab-active')}
                  onClick={() => upd({ variant: v.id })}
                  onMouseEnter={() => setHoverV(v.id)}
                  onMouseLeave={() => setHoverV(null)}
                  onFocus={() => setHoverV(v.id)}
                  onBlur={() => setHoverV(null)}
                >
                  <span className="lobby-tab-emblem">
                    <Emblem id={v.id} />
                  </span>
                  <span className="lobby-tab-name">{v.name}</span>
                </button>
              ))}
            </div>
            <p className="lobby-active-line" key={variant}>
              <b>{previewMeta.name}</b> — {previewMeta.subtitle}
            </p>
            <div className="lobby-rule-chips" key={`${variant}-chips`}>
              {previewMeta.chips.map((chip) => (
                <span key={chip} className="lobby-rule-chip">{chip}</span>
              ))}
            </div>

            {/* difficulty gauge */}
            <div className="lobby-dock-head">
              <span className="lobby-micro">AI opponent</span>
              <span className="lobby-dock-hint">↑ ↓ keys</span>
            </div>
            <div className="lobby-gauge-row">
              <div className="lobby-ai-badge" key={s.difficulty} title={level.badgeLabel}>
                <img src={pieceSrc('w', level.badgePiece)} alt="" draggable={false} />
                <span>{level.badgeLabel}</span>
              </div>
              <div className="lobby-gauge-main">
                <div
                  className="lobby-gauge"
                  ref={gaugeRef}
                  role="slider"
                  aria-label="AI difficulty"
                  aria-valuemin={1}
                  aria-valuemax={5}
                  aria-valuenow={levelIdx + 1}
                  aria-valuetext={level.name}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    setGaugeDrag(true);
                    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
                    gaugeFromPointer(e);
                  }}
                  onPointerMove={(e) => {
                    if (gaugeDrag) gaugeFromPointer(e);
                  }}
                  onPointerUp={() => setGaugeDrag(false)}
                >
                  {LEVELS.map((l, i) => (
                    <button
                      key={l.id}
                      type="button"
                      className={clsx('lobby-gauge-seg', i <= levelIdx && 'lobby-gauge-on')}
                      style={{ transitionDelay: `${i * 18}ms` }}
                      aria-pressed={s.difficulty === l.id}
                      aria-label={l.name}
                      onClick={() => upd({ difficulty: l.id })}
                      onMouseEnter={() => upd({ difficulty: l.id })}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
                <div className="lobby-gauge-readout" key={s.difficulty}>
                  <b>{level.name}</b>
                  <span className="lobby-mono-num">{level.telemetry}</span>
                </div>
                <p className="lobby-gauge-blurb">{level.blurb}</p>
              </div>
            </div>

            {/* play as */}
            <div className="lobby-dock-head">
              <span className="lobby-micro">Play as</span>
            </div>
            <div className="lobby-coins" role="radiogroup" aria-label="Play as">
              <button type="button" role="radio" aria-checked={color === 'w'} className={clsx('lobby-coin', color === 'w' && 'lobby-coin-active')} onClick={() => setColor('w')}>
                <span className="lobby-coin-face lobby-coin-white" key={`w-${color === 'w'}`}>
                  <img src={pieceSrc('w', 'k')} alt="" draggable={false} />
                </span>
                <span>White</span>
              </button>
              <button type="button" role="radio" aria-checked={color === 'auto'} className={clsx('lobby-coin', color === 'auto' && 'lobby-coin-active')} onClick={() => setColor('auto')}>
                <span className="lobby-coin-face lobby-coin-auto" key={`a-${color === 'auto'}`}>
                  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                    <path d="M4 8h13l-3-3M20 16H7l3 3" />
                  </svg>
                </span>
                <span>Auto</span>
              </button>
              <button type="button" role="radio" aria-checked={color === 'b'} className={clsx('lobby-coin', color === 'b' && 'lobby-coin-active')} onClick={() => setColor('b')}>
                <span className="lobby-coin-face lobby-coin-black" key={`b-${color === 'b'}`}>
                  <img src={pieceSrc('b', 'k')} alt="" draggable={false} />
                </span>
                <span>Black</span>
              </button>
            </div>

            {/* variant modifiers */}
            <div className="lobby-modifiers" key={variant}>
              {deckActive && (
                <section aria-label="Reverse card mode">
                  <span className="lobby-micro">Reverse cards</span>
                  <div className="lobby-seg">
                    {(
                      [
                        ['rotate', 'Board rotation', 'You take the other player’s pieces'],
                        ['extra', 'Extra turn', 'Drawer moves again'],
                      ] as [ReverseMode, string, string][]
                    ).map(([id, n, h]) => (
                      <button key={id} type="button" title={h} className={clsx('lobby-seg-btn', s.reverseMode === id && 'lobby-seg-active')} aria-pressed={s.reverseMode === id} onClick={() => upd({ reverseMode: id })}>
                        {n}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {royalVariant && (
                <section aria-label="Royal Queen options" className="lobby-mod-row">
                  <span className="lobby-micro">Match option</span>
                  <ChipToggle
                    on={s.threeCheck ?? true}
                    onChange={(v) => upd({ threeCheck: v })}
                    label="Three-check win"
                    hint="Give check 3 times in total and you win at once. Off: checks never win — only capturing the queen does."
                  />
                </section>
              )}

              {monoVariant && (
                <>
                  <section aria-label="Draft mode">
                    <span className="lobby-micro">Draft mode</span>
                    <div className="lobby-seg lobby-seg-4">
                      {DRAFT_MODES.map((m) => (
                        <button key={m.id} type="button" title={m.blurb} className={clsx('lobby-seg-btn', (s.monoDraftMode ?? 'independent') === m.id && 'lobby-seg-active')} aria-pressed={(s.monoDraftMode ?? 'independent') === m.id} onClick={() => upd({ monoDraftMode: m.id })}>
                          {m.name}
                        </button>
                      ))}
                    </div>
                  </section>
                  <DraftPanel
                    color={draftColor}
                    draft={s.monoDraft ?? {}}
                    mode={s.monoDraftMode ?? 'independent'}
                    preset={s.monoPreset}
                    onDraft={(d) => upd({ monoDraft: d })}
                    onPreset={(p) => upd({ monoPreset: p })}
                  />
                </>
              )}

              {rushVariant && (
                <section aria-label="Three-Check target">
                  <span className="lobby-micro">Target checks</span>
                  <div className="lobby-rush-row">
                    <input
                      type="range"
                      min={5}
                      max={15}
                      step={1}
                      value={rushTarget}
                      onChange={(e) => upd({ rushTarget: Number(e.target.value) })}
                      className="lobby-rush-slider"
                      aria-label="Target number of checks to win"
                    />
                    <span className="lobby-rush-val lobby-mono-num">🎯 {rushTarget}</span>
                  </div>
                  <div className="lobby-seg">
                    {(
                      [
                        [5, 'Blitz · 5'],
                        [10, 'Standard · 10'],
                        [15, 'Marathon · 15'],
                      ] as [number, string][]
                    ).map(([n, label]) => (
                      <button key={n} type="button" className={clsx('lobby-seg-btn', rushTarget === n && 'lobby-seg-active')} aria-pressed={rushTarget === n} onClick={() => upd({ rushTarget: n })}>
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="lobby-mod-note">First to {rushTarget} total checks wins the moment the {rushTarget}th lands — checkmate still wins outright.</p>
                </section>
              )}

              {fogVariant && (
                <section aria-label="Fog of War assists" className="lobby-mod-row">
                  <span className="lobby-micro">Assists</span>
                  <div className="lobby-chip-row">
                    <ChipToggle on={s.fogThreatWarning ?? false} onChange={(v) => upd({ fogThreatWarning: v })} label="Threat warning" hint="Dotted border on fog squares next to your king" />
                    <ChipToggle on={s.fogLastSeen ?? false} onChange={(v) => upd({ fogLastSeen: v })} label="Last-seen markers" hint="Ghost markers where you last saw an enemy piece" />
                  </div>
                </section>
              )}

              {progVariant && (
                <>
                  <section aria-label="Progressive sub-mode">
                    <span className="lobby-micro">Sub-mode</span>
                    <div className="lobby-seg">
                      {(
                        [
                          ['marseillais', 'Marseillais · 2 per turn', 'White moves once, then both sides make 2 moves every turn.'],
                          ['progressive', 'Progressive · +1 each turn', 'White 1, Black 2, White 3, Black 4… — the move count keeps climbing.'],
                        ] as const
                      ).map(([id, n, h]) => (
                        <button key={id} type="button" title={h} className={clsx('lobby-seg-btn', (s.progSubmode ?? 'marseillais') === id && 'lobby-seg-active')} aria-pressed={(s.progSubmode ?? 'marseillais') === id} onClick={() => upd({ progSubmode: id })}>
                          {n}
                        </button>
                      ))}
                    </div>
                    <div className="lobby-chip-row">
                      <ChipToggle on={s.progPassingThrough ?? true} onChange={(v) => upd({ progPassingThrough: v })} label="Passing through check" hint="A move may leave your king in check mid-turn if a later move this turn resolves it (never end your turn in check)" />
                      <ChipToggle on={s.progCaptureKing ?? false} onChange={(v) => upd({ progCaptureKing: v })} label="Capture the king" hint="Capturing the enemy king wins instantly — off: standard checkmate ends the game" />
                    </div>
                    <p className="lobby-mod-note">You make all your numbered moves back-to-back, then the turn passes. Checkmate can land on any single move.</p>
                  </section>
                </>
              )}

              {racingVariant && (
                <section aria-label="Racing Kings options" className="lobby-mod-row">
                  <span className="lobby-micro">Match option</span>
                  <ChipToggle
                    on={s.racingPathPreview ?? false}
                    onChange={(v) => upd({ racingPathPreview: v })}
                    label="King path preview"
                    hint="Show faint gold dots on your king's shortest route home when it is selected (off by default)"
                  />
                  <p className="lobby-mod-note">Kings race from b1/b8 — first king to the far rank wins. The gold ranks are the finish lines.</p>
                </section>
              )}
            </div>
          </div>

          {/* CTA + settings drawer (sticky on mobile) */}
          <div className="lobby-cta-bar">
            <div className="lobby-settings-row">
              <button type="button" className="lobby-howto" onClick={onRules}>
                📖 How to Play
              </button>
              {onPlayOnline && (
                <button type="button" className="lobby-howto" onClick={onPlayOnline} title="Play people worldwide — accounts, private rooms, Quick Match and Elo">
                  🌐 Play Online
                </button>
              )}
              <button
                type="button"
                className={clsx('lobby-gear', settingsOpen && 'lobby-gear-open')}
                aria-expanded={settingsOpen}
                aria-controls="lobby-settings-drawer"
                onClick={() => setSettingsOpen((o) => !o)}
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
                  <circle cx="15" cy="7" r="2.2" />
                  <circle cx="9" cy="17" r="2.2" />
                </svg>
                Table settings
              </button>
            </div>
            <div id="lobby-settings-drawer" className={clsx('lobby-drawer', settingsOpen && 'lobby-drawer-open')} aria-hidden={!settingsOpen}>
              <div className="lobby-chip-row">
                <ChipToggle on={s.animations} onChange={(v) => upd({ animations: v })} label="Animations" hint="Honors your reduced-motion setting by default" />
                <ChipToggle on={s.sound} onChange={(v) => upd({ sound: v })} label="Sound" hint="Soft synthesized effects" />
                <ChipToggle on={s.colorblind} onChange={(v) => upd({ colorblind: v })} label="Colorblind palette" hint="Blue / orange board" />
                {deckActive && (
                  <ChipToggle
                    on={s.reverseMode === 'rotate' && s.hardMode}
                    disabled={s.reverseMode !== 'rotate'}
                    onChange={(v) => upd({ hardMode: v })}
                    label="Hard mode"
                    hint="You swap colours but the board does not turn — play from across the table (Board rotation only)"
                  />
                )}
              </div>
            </div>
            <button
              type="button"
              className="lobby-start-btn"
              disabled={!draftValid}
              title={draftValid ? undefined : 'Fix the draft first — see the reasons under your army'}
              onClick={handleStart}
            >
              <span>Start Match</span>
              <span className="lobby-start-sub lobby-mono-num">
                {previewMeta.name} · {level.name} · {color === 'auto' ? 'auto side' : color === 'w' ? 'White' : 'Black'}
              </span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
