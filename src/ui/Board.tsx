import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import type { Color, PT } from '../engine/types';
import { FILES, PIECE_NAMES, other, parseFen, rcToSq, sqToRC } from '../engine/chess';
import { pieceSrc } from './pieces';

interface PieceObj {
  id: number;
  type: PT;
  color: Color;
  sq: string;
  fresh?: boolean;
}

function gridPieces(fen: string): { sq: string; type: PT; color: Color }[] {
  const { grid } = parseFen(fen);
  const out: { sq: string; type: PT; color: Color }[] = [];
  for (let r = 0; r < 8; r++)
    for (let c = 0; c < 8; c++) {
      const ch = grid[r][c];
      if (ch) out.push({ sq: rcToSq(r, c), type: ch.toLowerCase() as PT, color: ch === ch.toUpperCase() ? 'w' : 'b' });
    }
  return out;
}

const dist = (a: string, b: string) => {
  const [r1, c1] = sqToRC(a);
  const [r2, c2] = sqToRC(b);
  return Math.abs(r1 - r2) + Math.abs(c1 - c2);
};

/** Keep stable piece identities across positions so CSS transitions can slide pieces. */
function reconcile(prev: PieceObj[], fen: string, nextId: { current: number }) {
  const target = gridPieces(fen);
  const prevBySq = new Map(prev.map((p) => [p.sq, p]));
  const used = new Set<number>();
  const next: PieceObj[] = [];
  const unmatched: typeof target = [];
  for (const t of target) {
    const p = prevBySq.get(t.sq);
    if (p && p.type === t.type && p.color === t.color) {
      next.push({ ...p, fresh: false });
      used.add(p.id);
    } else unmatched.push(t);
  }
  let leftover = prev.filter((p) => !used.has(p.id));
  for (const t of unmatched) {
    let cands = leftover.filter((p) => p.color === t.color && p.type === t.type);
    if (!cands.length && t.type !== 'p') cands = leftover.filter((p) => p.color === t.color && p.type === 'p'); // promotion
    if (cands.length) {
      cands.sort((a, b) => dist(a.sq, t.sq) - dist(b.sq, t.sq));
      const p = cands[0];
      leftover = leftover.filter((x) => x.id !== p.id);
      next.push({ id: p.id, type: t.type, color: t.color, sq: t.sq });
    } else {
      next.push({ id: nextId.current++, type: t.type, color: t.color, sq: t.sq, fresh: true });
    }
  }
  return { next, removed: leftover };
}

function Ghost({ g, flip, animations, onDone, fx }: { g: PieceObj; flip: boolean; animations: boolean; onDone: (id: number) => void; fx?: 'swoop' | 'shatter' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!animations || typeof el.animate !== 'function') {
      onDone(g.id);
      return;
    }
    const tray = document.querySelector(`[data-reserve="${other(g.color)}"]`) ?? document.querySelector(`[data-tray="${other(g.color)}"]`);
    const a = el.getBoundingClientRect();
    let dx = 0;
    let dy = -80;
    if (tray) {
      const t = tray.getBoundingClientRect();
      dx = t.left + t.width / 2 - (a.left + a.width / 2);
      dy = t.top + t.height / 2 - (a.top + a.height / 2);
    }
    if (flip) {
      dx = -dx;
      dy = -dy;
    }
    const keyframes =
      fx === 'swoop'
        ? [
            { transform: 'translate(0,0) scale(1)', opacity: 1, filter: 'blur(0px)' },
            { transform: `translate(${dx * 0.55}px, ${dy * 0.55}px) scale(1.08)`, opacity: 1, filter: 'blur(3px)', offset: 0.55 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.9)`, opacity: 0, filter: 'blur(0px)' },
          ]
        : [
            { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1 },
            { transform: `translate(${dx * 0.15}px, ${dy * 0.15 - 14}px) scale(0.85) rotate(14deg)`, opacity: 1, offset: 0.3 },
            { transform: `translate(${dx}px, ${dy}px) scale(0.3) rotate(140deg)`, opacity: 0 },
          ];
    const anim = el.animate(keyframes, {
      duration: fx === 'swoop' ? 380 : fx === 'shatter' ? 1150 : 700,
      delay: fx === 'swoop' ? 60 : 140,
      easing: fx === 'swoop' ? 'cubic-bezier(.7,0,.9,.6)' : 'cubic-bezier(.5,0,.8,.6)',
      fill: 'both',
    });
    anim.onfinish = () => onDone(g.id);
    return () => anim.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [r, c] = sqToRC(g.sq);
  return (
    <div className="piece" style={{ transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 2, transition: 'none' }}>
      <div ref={ref} className="piece-inner">
        <img src={pieceSrc(g.color, g.type)} alt="" draggable={false} />
      </div>
    </div>
  );
}

export interface BoardProps {
  fen: string;
  angle: number;
  baseFlip: boolean;
  visualFlip: boolean;
  animations: boolean;
  selected: string | null;
  targets: Set<string>;
  captureTargets: Set<string>;
  movable: Set<string>;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  glow: Set<string>;
  pulse: Set<string>;
  ghost: { square: string; type: PT; color: Color } | null;
  winnerSquare: string | null;
  dim: boolean;
  interactive: boolean;
  turn: Color;
  /** Royal Queen squares whose queen is Exposed (pulsing red-orange glow + stamp) */
  exposedSquares?: Set<string>;
  /** queen destinations that would reset exposure (green dots) */
  freshTargets?: Set<string>;
  /** queen destinations already visited (muted grey dots) */
  staleTargets?: Set<string>;
  /** dramatic queen-capture animation flavour for the captured-piece ghost */
  captureFx?: 'swoop' | 'shatter' | null;
  /** Mono-Army back-rank squares left intentionally empty by the draft (dashed outline) */
  intentionalEmpty?: Set<string>;
  /** king squares where castling is currently a legal move (castle badge) */
  castlingKings?: Set<string>;
  /** Crazyhouse: empty squares where the selected drop would be illegal (grey/red) */
  dropBad?: Set<string>;
  /** Crazyhouse: square a piece was just dropped on (shimmer + particle burst) */
  dropSquare?: string | null;
  /** Crazyhouse: drop a dragged reserve piece onto this square (square, dragged piece type) */
  onDropSquare?: (sq: string, pieceType?: PT) => void;
  /** Fog of War: the viewing player's colour — enemy pieces outside `fogVisible` are not rendered */
  fogViewer?: Color | null;
  /** Fog of War: lit squares for the viewer */
  fogVisible?: Set<string>;
  /** Fog of War assist: fog squares beside the viewer's king get a dotted threat border */
  fogThreat?: Set<string>;
  /** Fog of War assist: last-seen enemy piece per square (ghost markers) */
  lastSeen?: Map<string, PT>;
  /** Fog of War: square of the viewer's king (crown badge) */
  crownSquare?: string | null;
  /** Racing Kings: gold finish-line outline on ranks 8 and 1 (+ crowns mid-rank) */
  finishLine?: boolean;
  /** Racing Kings: finish rank lit gold after a race win */
  raceWon?: boolean;
  /** Racing Kings: squares the selected king may not enter (enemy-king adjacency) — red ✕ */
  adjacencyBlocked?: Set<string>;
  /** Racing Kings: optional shortest-path preview squares for the selected king */
  pathPreview?: string[];
  onSquareClick: (sq: string) => void;
}

export default function Board(p: BoardProps) {
  const [pieces, setPieces] = useState<PieceObj[]>(() => gridPieces(p.fen).map((g, i) => ({ id: i + 1, ...g })));
  const [ghosts, setGhosts] = useState<PieceObj[]>([]);
  // Fog of War fade-in/out tracking for enemy pieces crossing the visibility edge
  const [fogInIds, setFogInIds] = useState<Set<number>>(new Set());
  const [fogGhosts, setFogGhosts] = useState<PieceObj[]>([]);
  const fogPrevRendered = useRef<Map<number, PieceObj>>(new Map());
  const fogGhostTimer = useRef<number | undefined>(undefined);
  const piecesRef = useRef(pieces);
  const nextId = useRef(1000);
  const fenRef = useRef(p.fen);
  const [focusSq, setFocusSq] = useState('e2');
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tilt, setTilt] = useState(false);
  const prevAngle = useRef(p.angle);

  useEffect(() => {
    if (fenRef.current === p.fen) return;
    fenRef.current = p.fen;
    const { next, removed } = reconcile(piecesRef.current, p.fen, nextId);
    piecesRef.current = next;
    setPieces(next);
    if (removed.length) setGhosts((g) => [...g, ...removed]);
  }, [p.fen]);

  useEffect(() => {
    if (!p.fogViewer) return;
    const now = new Map<number, PieceObj>();
    for (const pc of pieces) {
      if (pc.color === p.fogViewer || p.fogVisible?.has(pc.sq)) now.set(pc.id, pc);
    }
    const prev = fogPrevRendered.current;
    const entered = [...now.values()].filter((pc) => !prev.has(pc.id) && pc.color !== p.fogViewer).map((pc) => pc.id);
    const left = [...prev.values()].filter((pc) => pc.color !== p.fogViewer && !now.has(pc.id));
    if (entered.length) setFogInIds(new Set(entered));
    if (left.length) {
      setFogGhosts((g) => [...g.filter((x) => !now.has(x.id)), ...left]);
      window.clearTimeout(fogGhostTimer.current);
      fogGhostTimer.current = window.setTimeout(() => setFogGhosts([]), 380);
    }
    fogPrevRendered.current = now;
  }, [pieces, p.fogVisible, p.fogViewer]);

  useEffect(() => {
    if (prevAngle.current === p.angle) return;
    prevAngle.current = p.angle;
    if (!p.animations) return;
    setTilt(true);
    const t = window.setTimeout(() => setTilt(false), 1300);
    return () => window.clearTimeout(t);
  }, [p.angle, p.animations]);

  const flipLocal = Math.round(p.angle / 180) % 2 !== 0;
  const pieceAt = new Map(pieces.map((x) => [x.sq, x]));

  const onKey = (e: React.KeyboardEvent) => {
    const dirs: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const d = dirs[e.key];
    if (!d) return;
    e.preventDefault();
    const s = p.visualFlip ? -1 : 1;
    const [r, c] = sqToRC(focusSq);
    const nr = Math.min(7, Math.max(0, r + d[0] * s));
    const nc = Math.min(7, Math.max(0, c + d[1] * s));
    const sq = rcToSq(nr, nc);
    setFocusSq(sq);
    btnRefs.current[sq]?.focus();
  };

  const squares = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = rcToSq(r, c);
      const piece = pieceAt.get(sq);
      const isTarget = p.targets.has(sq);
      const isCap = p.captureTargets.has(sq);
      const label =
        `${sq}` +
        (piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}` : ', empty') +
        (p.selected === sq ? ', selected' : '') +
        (isTarget || isCap ? ', legal destination' : '') +
        (p.glow.has(sq) ? ', legal placement' : '') +
        (p.checkSquare === sq ? ', king in check' : '');
      squares.push(
        <button
          key={sq}
          ref={(el) => {
            btnRefs.current[sq] = el;
          }}
          data-sq={sq}
          role="gridcell"
          aria-label={label}
          title={p.freshTargets?.has(sq) ? 'Fresh square — resets exposure' : p.staleTargets?.has(sq) ? 'Already visited — does not reset exposure' : undefined}
          tabIndex={sq === focusSq ? 0 : -1}
          onFocus={() => setFocusSq(sq)}
          onClick={() => p.onSquareClick(sq)}
          onDragOver={
            p.onDropSquare
              ? (e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                }
              : undefined
          }
          onDrop={
            p.onDropSquare
              ? (e) => {
                  e.preventDefault();
                  const t = e.dataTransfer.getData('text/plain') as PT;
                  p.onDropSquare!(sq, t || undefined);
                }
              : undefined
          }
          className={clsx(
            'sq',
            (r + c) % 2 === 0 ? 'sq-light' : 'sq-dark',
            p.lastMove && (p.lastMove.from === sq || p.lastMove.to === sq) && 'sq-last',
            p.selected === sq && 'sq-selected',
            p.checkSquare === sq && 'sq-check',
            p.glow.has(sq) && 'sq-glow',
            p.pulse.has(sq) && 'sq-pulse',
            p.movable.has(sq) && 'sq-movable',
            p.exposedSquares?.has(sq) && 'sq-exposed',
            p.fogViewer && p.fogVisible && !p.fogVisible.has(sq) && 'sq-fog',
            p.fogThreat?.has(sq) && 'sq-fog-threat',
            p.dropBad?.has(sq) && 'sq-drop-bad',
            p.finishLine && (r === 0 || r === 7) && (p.raceWon ? 'sq-finish-lit' : 'sq-finish-line'),
            p.adjacencyBlocked?.has(sq) && 'sq-adjacency-blocked',
            p.pathPreview?.includes(sq) && 'sq-path-preview',
            !piece && p.intentionalEmpty?.has(sq) && 'sq-intentional-empty',
            !p.interactive && 'cursor-default',
          )}
        >
          {c === (p.visualFlip ? 7 : 0) && (
            <span className="coord coord-rank" style={{ transform: p.baseFlip ? 'rotate(180deg)' : undefined }}>
              {8 - r}
            </span>
          )}
          {r === (p.visualFlip ? 0 : 7) && (
            <span className="coord coord-file" style={{ transform: p.baseFlip ? 'rotate(180deg)' : undefined }}>
              {FILES[c]}
            </span>
          )}
          {p.freshTargets?.has(sq) ? (
            <i className="dot dot-fresh" />
          ) : p.staleTargets?.has(sq) ? (
            <i className="dot dot-stale" />
          ) : (
            isTarget && <i className="dot" />
          )}
          {isCap && <i className="ring" />}
          {p.finishLine && sq === 'd8' && <span className="finish-crown" aria-hidden>👑</span>}
          {p.finishLine && sq === 'd1' && <span className="finish-crown" aria-hidden>👑</span>}
          {p.adjacencyBlocked?.has(sq) && <span className="adjacency-x" aria-hidden>✕</span>}
          {p.pathPreview?.includes(sq) && <i className="path-dot" aria-hidden />}
          {p.lastSeen && p.fogViewer && p.fogVisible && !p.fogVisible.has(sq) && p.lastSeen.get(sq) && (
            <img className="last-seen-marker" src={pieceSrc(other(p.fogViewer), p.lastSeen.get(sq)!)} alt="" aria-hidden />
          )}
        </button>,
      );
    }
  }

  return (
    <div className={clsx('board-persp', tilt && 'board-tilt')}>
      <div
        className={clsx('board', p.dim && 'board-over')}
        data-turn={p.turn}
        style={{
          transform: `rotate(${p.angle}deg)`,
          transition: p.animations ? 'transform 1100ms cubic-bezier(.65,0,.25,1), box-shadow 500ms' : 'none',
        }}
      >
        <div className="board-grid" role="grid" aria-label="Chess board" onKeyDown={onKey}>
          {squares}
        </div>
        <div className="pieces-layer">
          {pieces.map((pc) => {
            // Fog of War: enemy pieces on fog squares are not rendered at all.
            if (p.fogViewer && pc.color !== p.fogViewer && !p.fogVisible?.has(pc.sq)) return null;
            const [r, c] = sqToRC(pc.sq);
            const isLast = p.lastMove?.to === pc.sq;
            const exposedQueen = pc.type === 'q' && !!p.exposedSquares?.has(pc.sq);
            return (
              <div
                key={pc.id}
                className={clsx('piece', pc.fresh && p.animations && 'piece-fresh', p.dropSquare === pc.sq && p.animations && 'piece-drop', p.fogViewer && pc.color !== p.fogViewer && fogInIds.has(pc.id) && p.animations && 'piece-fog-in', p.pulse.has(pc.sq) && 'piece-pulse', exposedQueen && 'piece-exposed', p.raceWon && pc.type === 'k' && p.winnerSquare === pc.sq && p.animations && 'piece-race-hop')}
                style={{
                  transform: `translate(${c * 100}%, ${r * 100}%)`,
                  zIndex: isLast ? 4 : 3,
                  transition: p.animations ? 'transform 230ms cubic-bezier(.2,.8,.3,1)' : 'none',
                }}
              >
                <div className="piece-inner" style={{ transform: p.baseFlip ? 'rotate(180deg)' : undefined }}>
                  <img src={pieceSrc(pc.color, pc.type)} alt="" draggable={false} />
                  {pc.type === 'k' && p.crownSquare === pc.sq && (
                    <span className="king-crown" title="Your king" aria-label="Your king">
                      👑
                    </span>
                  )}
                  {exposedQueen && <span className="exposed-stamp">EXPOSED</span>}
                  {pc.type === 'k' && p.castlingKings?.has(pc.sq) && (
                    <span className="castle-badge" title="Castling is legal now" aria-label="Castling available">
                      ♜
                    </span>
                  )}
                </div>
              </div>
            );
          })}
          {fogGhosts.map((g) => {
            const [r, c] = sqToRC(g.sq);
            return (
              <div key={`fogout-${g.id}-${g.sq}`} className="piece piece-fog-out" style={{ transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 2 }} aria-hidden>
                <div className="piece-inner">
                  <img src={pieceSrc(g.color, g.type)} alt="" draggable={false} />
                </div>
              </div>
            );
          })}
          {ghosts.map((g) => (
            <Ghost
              key={g.id}
              g={g}
              flip={flipLocal}
              animations={p.animations}
              fx={p.captureFx === 'swoop' ? 'swoop' : p.captureFx === 'shatter' && g.type === 'q' ? 'shatter' : undefined}
              onDone={(id) => setGhosts((x) => x.filter((y) => y.id !== id))}
            />
          ))}
          {p.captureFx === 'shatter' && (p.winnerSquare || p.lastMove) && p.animations &&
            (() => {
              const [r, c] = sqToRC(p.winnerSquare ?? p.lastMove!.to);
              return (
                <div className="piece queen-burst-wrap" style={{ transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 6 }} aria-hidden>
                  <div className="queen-burst">
                    {Array.from({ length: 16 }, (_, i) => {
                      const a = (Math.PI * 2 * i) / 16;
                      return (
                        <i
                          key={i}
                          style={{
                            ['--px' as string]: `${Math.cos(a) * 70}px`,
                            ['--py' as string]: `${Math.sin(a) * 70}px`,
                            animationDelay: `${(i % 4) * 0.05}s`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          {p.dropSquare && p.animations &&
            (() => {
              const [r, c] = sqToRC(p.dropSquare);
              return (
                <div className="piece drop-burst-wrap" style={{ transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 6 }} aria-hidden>
                  <div className="queen-burst drop-burst">
                    {Array.from({ length: 12 }, (_, i) => {
                      const a = (Math.PI * 2 * i) / 12;
                      return (
                        <i
                          key={i}
                          style={{
                            ['--px' as string]: `${Math.cos(a) * 52}px`,
                            ['--py' as string]: `${Math.sin(a) * 52}px`,
                            animationDelay: `${(i % 4) * 0.05}s`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          {p.ghost &&
            (() => {
              const [r, c] = sqToRC(p.ghost.square);
              return (
                <div className="piece" style={{ transform: `translate(${c * 100}%, ${r * 100}%)`, zIndex: 5, opacity: 0.75, transition: 'none' }}>
                  <div className="piece-inner ghost-preview" style={{ transform: p.baseFlip ? 'rotate(180deg)' : undefined }}>
                    <img src={pieceSrc(p.ghost.color, p.ghost.type)} alt="" draggable={false} />
                  </div>
                </div>
              );
            })()}
        </div>
        {p.dim && <div className="dim-overlay" />}
        {p.winnerSquare && (
          <div
            className="winner-ring"
            style={(() => {
              const [r, c] = sqToRC(p.winnerSquare);
              return { transform: `translate(${c * 100}%, ${r * 100}%)` };
            })()}
          />
        )}
      </div>
    </div>
  );
}
