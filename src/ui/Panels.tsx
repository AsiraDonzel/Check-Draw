import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import type { Card, Color, Difficulty, GameState, PT } from '../engine/types';
import { PIECE_NAMES, other } from '../engine/chess';
import { constraintText } from '../engine/cards';
import { cardName } from '../engine/deck';
import { CardBack, CardFace } from './CardDraw';
import { pieceSrc } from './pieces';
import { threeCheckOn } from '../variants/royalQueen';
import { canResolveCheck, colorOfTurn, formatN, isKingInCheck as progKingInCheck, turnNForIndex } from '../variants/progressiveMarseillais';
import { distanceToFinish, kingPathClear } from '../variants/racingKings';
import { kingSquare } from '../engine/chess';

const PIECE_ORDER: PT[] = ['q', 'r', 'b', 'n', 'p'];

export function PlayerBar({
  name,
  color,
  captured,
  active,
  thinking,
  badge,
  exposure,
}: {
  name: string;
  color: Color;
  captured: PT[];
  active: boolean;
  thinking?: boolean;
  badge?: string;
  /** Royal Queen exposure counter 0..4 for this player's queen; renders 4 pips when present */
  exposure?: number;
}) {
  const sorted = [...captured].sort((a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b));
  const capColor = other(color); // pieces this player has captured are of the other colour
  return (
    <div className={clsx('player-bar', active && 'player-bar-active')}>
      <span className={clsx('avatar', color === 'w' ? 'avatar-w' : 'avatar-b')} />
      {exposure !== undefined && (
        <span className={clsx('exp-pips', exposure >= 4 && 'exp-pips-exposed', exposure === 3 && 'exp-pips-warn')} title={`Exposure ${exposure}/4${exposure >= 4 ? ' — Exposed!' : ''}`} aria-label={`Exposure ${exposure} of 4`}>
          {[0, 1, 2, 3].map((i) => (
            <i key={i} className={clsx('exp-pip', i < exposure && 'exp-pip-on')} />
          ))}
        </span>
      )}
      <div className="min-w-0">
        <div className="font-semibold text-sm leading-tight truncate">
          {name} {badge && <span className="text-[10px] uppercase tracking-wider text-amber-300 ml-1">{badge}</span>}
        </div>
        {thinking ? (
          <div className="text-[11px] text-sky-300 thinking">thinking<span>.</span><span>.</span><span>.</span></div>
        ) : (
          <div className="text-[11px] text-slate-400">{active ? 'to move' : 'waiting'}</div>
        )}
      </div>
      <div className="tray" data-tray={color} aria-label="Captured pieces">
        {sorted.map((t, i) => (
          <img key={i} src={pieceSrc(capColor, t)} alt={t} className="w-5 h-5 -ml-1.5 first:ml-0" />
        ))}
      </div>
    </div>
  );
}

/** Royal Queen HUD: checks given (three crowns) and both queens' exposure counters. */
export function RoyalHud({ game, human, oppLabel = 'AI' }: { game: GameState; human: Color; oppLabel?: string }) {
  const royal = game.royal;
  if (!royal) return null;
  const ai: Color = other(human);
  const crowns = (n: number) => (
    <span className="check-crowns" aria-label={`${n} of 3 checks`}>
      {[0, 1, 2].map((i) => (
        <span key={i} className={clsx('check-crown', i < n && 'check-crown-on')}>
          ♛
        </span>
      ))}
    </span>
  );
  const pips = (n: number) => (
    <span className={clsx('exp-pips', n >= 4 && 'exp-pips-exposed', n === 3 && 'exp-pips-warn')}>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} className={clsx('exp-pip', i < n && 'exp-pip-on')} />
      ))}
    </span>
  );
  return (
    <div className="panel royal-hud" aria-live="polite">
      <div className="panel-title">Royal Queen</div>
      {threeCheckOn(game) && (
        <div className="royal-hud-row">
          <span className="royal-hud-label">Checks given</span>
          {crowns(royal.checkCount)}
          <span className="text-[11px] text-slate-400">{royal.checkCount}/3</span>
        </div>
      )}
      <div className="royal-hud-row">
        <span className="royal-hud-label">Your queen exposure</span>
        {pips(royal.exposureCounter[human])}
        <span className={clsx('text-[11px]', royal.exposureCounter[human] >= 4 ? 'text-red-300 font-bold' : 'text-slate-400')}>
          {royal.exposureCounter[human] >= 4 ? 'EXPOSED' : `${royal.exposureCounter[human]}/4`}
        </span>
      </div>
      <div className="royal-hud-row">
        <span className="royal-hud-label">{oppLabel} queen exposure</span>
        {pips(royal.exposureCounter[ai])}
        <span className={clsx('text-[11px]', royal.exposureCounter[ai] >= 4 ? 'text-red-300 font-bold' : 'text-slate-400')}>
          {royal.exposureCounter[ai] >= 4 ? 'EXPOSED' : `${royal.exposureCounter[ai]}/4`}
        </span>
      </div>
      <p className="text-[11px] text-slate-500 mt-1">Move your queen to a fresh square every 4 turns, or she can be captured.</p>
    </div>
  );
}

/** Three-Check race HUD: both tallies toward the target, pulsing as either player nears it. */
export function RushHud({ game, human, oppLabel = 'AI' }: { game: GameState; human: Color; oppLabel?: string }) {
  const rush = game.rush;
  if (!rush) return null;
  const ai: Color = other(human);
  const row = (label: string, c: Color) => {
    const n = rush.checkCount[c];
    const mood = n >= rush.target - 1 ? 'rush-hot' : n === rush.target - 2 ? 'rush-warm' : '';
    return (
      <div className="royal-hud-row" key={c}>
        <span className="royal-hud-label">{label}</span>
        <span className={clsx('rush-count', mood)}>
          <b key={n} className="rush-pop">{n}</b>
          <span className="text-slate-400"> / {rush.target}</span>
        </span>
      </div>
    );
  };
  return (
    <div className="panel rush-hud" aria-live="polite">
      <div className="panel-title">♛ Check Rush — first to {rush.target}</div>
      {row('You', human)}
      {row(oppLabel, ai)}
      <p className="text-[11px] text-slate-500 mt-1">Every check you give counts. Checkmate still wins outright.</p>
    </div>
  );
}

/** Progressive / Marseillais HUD: move counter, check warnings, last-turn sequence, upcoming-N preview. */
export function ProgHud({ game, human, oppLabel = 'AI' }: { game: GameState; human: Color; oppLabel?: string }) {
  const prog = game.prog;
  if (!prog) return null;
  const ai: Color = other(human);
  const name = (c: Color) => (c === human ? 'You' : oppLabel);
  const activeColor = colorOfTurn(prog.turnIndex);
  const humanInCheck = progKingInCheck(game.fen, human);
  const aiInCheck = progKingInCheck(game.fen, ai);
  // Stronger warning when the human (to move) has no resolving continuation within their remaining moves.
  const humanDoomed =
    !game.result && humanInCheck && turnOfFen(game) === human && prog.movesRemaining <= 6 && !canResolveCheck(game, human, prog.movesRemaining);
  const summary = prog.lastTurnSummary;
  const next1 = prog.turnIndex + 1;
  const next2 = prog.turnIndex + 2;
  return (
    <div className="panel prog-hud" aria-live="polite">
      <div className="panel-title">♟ Multi-Move — {prog.submode === 'progressive' ? 'Progressive' : 'Marseillais'}</div>
      <div className="prog-hud-row">
        <span className="royal-hud-label">Turn {prog.turnIndex + 1}</span>
        <span className="text-sm font-bold text-amber-200">
          {name(activeColor)} make{activeColor === human ? '' : 's'} {formatN(prog.turnN)} move{prog.turnN === 1 ? '' : 's'}
          {prog.turnN > 1 && <span className="text-slate-300 font-semibold"> ({prog.movesRemaining} left)</span>}
        </span>
      </div>
      {prog.turnMoves.length > 0 && (
        <div className="text-[12px] text-slate-300">
          This turn: <b>{activeColor === human ? 'You' : oppLabel}: {prog.turnMoves.join(', ')}</b>
        </div>
      )}
      {humanDoomed ? (
        <div className="prog-check-warn prog-check-warn-strong">⚠ Checkmate — you lose (no resolving move available)</div>
      ) : humanInCheck && turnOfFen(game) === human ? (
        <div className="prog-check-warn">
          ⚠ Your king is in check — resolve by end of turn ({prog.movesRemaining} move{prog.movesRemaining === 1 ? '' : 's'} remaining)
        </div>
      ) : aiInCheck && turnOfFen(game) === ai ? (
        <div className="text-[12px] text-emerald-300 font-semibold">{oppLabel} king is in check — they must resolve it this turn.</div>
      ) : null}
      {summary && (
        <div className="text-[12px] text-slate-400">
          Last turn — {summary.color === 'w' ? 'White' : 'Black'}: <span className="text-slate-200">{summary.moves.join(', ')}</span>
        </div>
      )}
      {prog.submode === 'progressive' && (
        <div className="text-[11px] text-slate-500">
          Next: {colorOfTurn(next1) === 'w' ? 'White' : 'Black'} {formatN(turnNForIndex(prog.submode, next1))}, {colorOfTurn(next2) === 'w' ? 'White' : 'Black'}{' '}
          {formatN(turnNForIndex(prog.submode, next2))}
        </div>
      )}
      {!prog.passingThrough && <div className="text-[11px] text-slate-500">Passing through check: OFF — every move must leave your king safe.</div>}
      {prog.captureKing && <div className="text-[11px] text-red-300">Capture the King: ON — capturing the king wins instantly.</div>}
    </div>
  );
}

const turnOfFen = (game: GameState): Color => game.fen.split(' ')[1] as Color;

/** Racing Kings "race clock" HUD: each king's square + distance to its finish rank. */
export function RacingHud({ game, human, oppLabel = 'AI' }: { game: GameState; human: Color; oppLabel?: string }) {
  const ai: Color = other(human);
  const row = (label: string, c: Color) => {
    const d = distanceToFinish(game, c);
    const sq = kingSquare(game.fen, c) ?? '—';
    const target = c === 'w' ? 8 : 1;
    const hot = d <= 2;
    return (
      <div className="royal-hud-row" key={c}>
        <span className="royal-hud-label">{label} king {sq}</span>
        <span className={clsx('race-clock', hot && 'race-clock-hot')}>
          To rank {target}: <b>{d}</b> move{d === 1 ? '' : 's'}
        </span>
      </div>
    );
  };
  return (
    <div className="panel racing-hud" aria-live="polite">
      <div className="panel-title">🏁 Racing Kings — race clock</div>
      {row('You', human)}
      {row(oppLabel, ai)}
      <p className="text-[11px] text-slate-500 mt-1">
        First king home wins. No check — kings can never be captured or stand adjacent.
        {kingPathClear(game, human) ? ' Your king has a clear path home!' : ''}
      </p>
    </div>
  );
}

export interface FogFeedItem {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'bad' | 'ai';
}

const FOG_TONE: Record<FogFeedItem['tone'], string> = {
  info: 'text-slate-300',
  good: 'text-emerald-300',
  bad: 'text-red-300',
  ai: 'text-sky-300',
};

/** Fog of War notification feed: captures and enemy pieces appearing/disappearing (last 8, auto-scrolls). */
export function FogFeed({ items }: { items: FogFeedItem[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items.length]);
  return (
    <div className="panel fog-feed" aria-live="polite">
      <div className="panel-title">👁 Fog feed</div>
      {items.length === 0 ? (
        <div className="text-sm text-slate-400">No events yet — explore into the fog.</div>
      ) : (
        <div ref={ref} className="fog-feed-list" tabIndex={0} aria-label="Fog of war events">
          {items.slice(-8).map((it) => (
            <div key={it.id} className={clsx('fog-feed-item', FOG_TONE[it.tone])}>
              {it.text}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const RESERVE_BG: Record<string, string> = {
  q: 'rgba(251,191,36,0.28)',
  r: 'rgba(248,113,113,0.22)',
  b: 'rgba(167,139,250,0.25)',
  n: 'rgba(74,222,128,0.22)',
  p: 'rgba(148,163,184,0.28)',
  k: 'rgba(125,211,252,0.25)',
};

/** Crazyhouse reserve panel: held pieces as drop buttons (your own panel is interactive on your turn). */
export function ReservePanel({
  color,
  reserve,
  mine,
  interactive,
  selectedType,
  landedType,
  onSelect,
  oppLabel = 'AI',
}: {
  color: Color;
  reserve: PT[];
  /** true for the human's own reserve */
  mine: boolean;
  interactive: boolean;
  selectedType?: PT | null;
  /** piece type that just landed in this reserve (glow animation), if any */
  landedType?: PT | null;
  onSelect?: (t: PT) => void;
  oppLabel?: string;
}) {
  const sorted = [...reserve].sort((a, b) => PIECE_ORDER.indexOf(a) - PIECE_ORDER.indexOf(b));
  return (
    <div className="panel reserve-panel" data-reserve={color} aria-label={`${mine ? 'Your' : oppLabel + "'s"} reserve`}>
      <div className="panel-title">{mine ? 'Your reserve' : oppLabel + "'s reserve"} · {sorted.length}</div>
      {sorted.length === 0 ? (
        <div className="text-sm text-slate-400">Empty — capture a piece to hold it here.</div>
      ) : (
        <div className="reserve-row">
          {sorted.map((t, i) => (
            <button
              key={i}
              type="button"
              data-reserve-piece={t}
              data-reserve-color={color}
              className={clsx('reserve-piece', selectedType === t && 'reserve-piece-selected', landedType === t && 'reserve-just-landed')}
              style={{ background: RESERVE_BG[t] }}
              aria-label={mine ? `Drop ${PIECE_NAMES[t]} from reserve` : `${PIECE_NAMES[t]} in reserve`}
              aria-pressed={mine ? selectedType === t : undefined}
              title={mine ? `Drop a ${PIECE_NAMES[t]}` : `${PIECE_NAMES[t]}`}
              draggable={interactive && mine}
              disabled={!interactive || !mine}
              onClick={() => onSelect?.(t)}
              onDragStart={(e) => {
                e.dataTransfer.setData('text/plain', t);
                e.dataTransfer.effectAllowed = 'move';
              }}
            >
              <img src={pieceSrc(color, t)} alt="" draggable={false} />
            </button>
          ))}
        </div>
      )}
      {mine && interactive && <p className="text-[11px] text-slate-500 mt-1">Click a piece, then a highlighted square — or drag it there. Esc cancels.</p>}
    </div>
  );
}

export function PilePanel({
  deckCount,
  discardCount,
  discardTop,
  pulse,
  awaitingDraw,
  onDeckClick,
}: {
  deckCount: number;
  discardCount: number;
  discardTop: Card | null;
  pulse: boolean;
  /** true while the human must click the deck to draw their card */
  awaitingDraw?: boolean;
  onDeckClick?: () => void;
}) {
  return (
    <div className="panel">
      <div className="flex items-end justify-around gap-3">
        <div className="text-center">
          <button
            type="button"
            data-deck
            className={clsx('pile deck-btn', pulse && 'deck-pulse', awaitingDraw && 'deck-awaiting')}
            aria-label={awaitingDraw ? 'Draw a card from the deck' : `Deck: ${deckCount} cards`}
            disabled={!awaitingDraw}
            onClick={onDeckClick}
          >
            <CardBack width={74} className="stack-3" />
            <CardBack width={74} className="stack-2" />
            <CardBack width={74} className="stack-1" />
            <span className="pile-count">{deckCount}</span>
          </button>
          <div className={clsx('text-[11px] uppercase tracking-wider mt-2', awaitingDraw ? 'text-amber-300 font-bold' : 'text-slate-400')}>
            {awaitingDraw ? 'Click deck to draw' : `Deck · ${deckCount}`}
          </div>
        </div>
        <div className="text-center">
          <div data-discard className="pile" aria-label={`Discard pile: ${discardCount} cards`}>
            {discardTop ? <CardFace card={discardTop} width={74} /> : <div className="pile-empty">empty</div>}
          </div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400 mt-2">Discard · {discardCount}</div>
        </div>
      </div>
    </div>
  );
}

export function EffectBanner({ game, human, oppLabel = 'AI' }: { game: GameState; human: Color; oppLabel?: string }) {
  const name = (c: Color) => (c === human ? 'You' : oppLabel);
  const items: { icon: string; text: string; tone: string }[] = [];
  if (game.constraint) items.push({ icon: '⚖️', text: constraintText(game.constraint).replace(game.constraint.target === 'w' ? 'White' : 'Black', name(game.constraint.target)), tone: 'amber' });
  (['w', 'b'] as Color[]).forEach((c) => {
    const p = game.pending[c];
    if (p) items.push({ icon: '✨', text: `${name(c)}: ${p === 'supports' ? 'Add Supports' : 'Add Minor Piece'} pending — placement replaces the next move`, tone: 'gold' });
  });
  if (game.skipFor) items.push({ icon: '⊘', text: `Skip: ${name(game.skipFor)}'s next card will be nullified`, tone: 'red' });
  if (game.royal) {
    (['w', 'b'] as Color[]).forEach((c) => {
      const n = game.royal!.exposureCounter[c];
      if (n >= 4) items.push({ icon: '!', text: `${name(c) === 'You' ? 'Your' : oppLabel + "'s"} queen is EXPOSED — it can be captured`, tone: 'red' });
      else if (n === 3) items.push({ icon: '!', text: `${name(c) === 'You' ? 'Your' : oppLabel + "'s"} queen must reach a fresh square this turn or become Exposed`, tone: 'amber' });
    });
    if (threeCheckOn(game) && game.royal.checkCount === 2) items.push({ icon: '♛', text: 'Next check wins the game (three-check rule)', tone: 'gold' });
  }
  if (game.rush) {
    const t = game.rush.target;
    const mine = game.rush.checkCount[human];
    const theirs = game.rush.checkCount[other(human)];
    if (theirs >= t - 1) items.push({ icon: '♛', text: `${oppLabel} is one check from winning (${theirs}/${t}) — defend your king!`, tone: 'red' });
    else if (theirs === t - 2) items.push({ icon: '♛', text: `${oppLabel} is two checks from winning (${theirs}/${t})`, tone: 'amber' });
    if (mine >= t - 1) items.push({ icon: '♛', text: `One more check wins the game (${mine}/${t})!`, tone: 'gold' });
  }
  return (
    <div className="panel" aria-live="polite">
      <div className="panel-title">Active / pending effect</div>
      {items.length === 0 ? (
        <div className="text-sm text-slate-400">No active effects.</div>
      ) : (
        <ul className="space-y-1.5">
          {items.map((it, i) => (
            <li key={i} className={clsx('effect-item', `effect-${it.tone}`)}>
              <span>{it.icon}</span>
              <span>{it.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function CardLog({ game, human, oppLabel = 'AI' }: { game: GameState; human: Color; oppLabel?: string }) {
  const entries = game.log.filter((l) => l.card || l.text).slice(0, 6);
  const last = game.log.find((l) => l.card);
  return (
    <div className="panel">
      <div className="panel-title">Card log</div>
      {last ? (
        <div className={clsx('last-card', last.fizzled && 'opacity-80')}>
          <span className="text-slate-400">Last card:</span>{' '}
          <b>{cardName(last.card!)}</b> <span className="text-slate-400">({last.by === human ? 'you' : oppLabel})</span>
          <div className="text-slate-200 text-[13px]">{last.text}</div>
        </div>
      ) : (
        <div className="text-sm text-slate-400">No card drawn yet.</div>
      )}
      <ul className="mt-2 space-y-1 max-h-28 overflow-auto pr-1">
        {entries.slice(1).map((e) => (
          <li key={e.id} className={clsx('text-[12px] leading-snug', e.fizzled ? 'text-slate-500' : 'text-slate-300')}>
            • {e.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HistoryPanel({ game }: { game: GameState }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [game.history.length]);
  // Progressive / Marseillais: group each multi-move turn's singles into one row ("White: Nf3, e4").
  if (game.variant === 'progressive') {
    const rows: { n: number; color: Color; text: string }[] = [];
    let n = 0;
    for (const h of game.history) {
      const last = rows[rows.length - 1];
      if (!last || last.color !== h.color) {
        rows.push({ n: ++n, color: h.color, text: h.text });
      } else {
        last.text += `, ${h.text}`;
      }
    }
    return (
      <div className="panel">
        <div className="panel-title">Move history</div>
        <div ref={ref} className="history" tabIndex={0} aria-label="Move history">
          {rows.length === 0 && <div className="text-sm text-slate-400">No moves yet.</div>}
          {rows.map((r) => (
            <div key={r.n} className="history-row">
              <span className="text-slate-500 w-7">{r.n}.</span>
              <span className="flex-1">
                <span className="text-slate-500">{r.color === 'w' ? 'White' : 'Black'}:</span> {r.text}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  // group by full move number — track colour of first entry
  const rows: { n: number; w?: string; b?: string }[] = [];
  let n = 0;
  for (const h of game.history) {
    if (h.color === 'w' || rows.length === 0) {
      rows.push({ n: ++n });
    }
    const row = rows[rows.length - 1];
    if (h.color === 'w') row.w = h.text;
    else row.b = h.text;
  }
  return (
    <div className="panel">
      <div className="panel-title">Move history</div>
      <div ref={ref} className="history" tabIndex={0} aria-label="Move history">
        {rows.length === 0 && <div className="text-sm text-slate-400">No moves yet.</div>}
        {rows.map((r) => (
          <div key={r.n} className="history-row">
            <span className="text-slate-500 w-7">{r.n}.</span>
            <span className="w-16">{r.w ?? '…'}</span>
            <span className="w-16">{r.b ?? ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Easy',
  medium: 'Medium',
  advanced: 'Advanced',
  super: 'Super',
  ultimate: 'Ultimate',
};
