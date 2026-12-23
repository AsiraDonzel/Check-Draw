import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import type { Card, CardKind } from '../engine/types';
import { CARD_SPECS } from '../engine/deck';

const THEME: Record<CardKind, { c1: string; c2: string; glow: string }> = {
  number: { c1: '#64748b', c2: '#1e293b', glow: '148,163,184' },
  skip: { c1: '#f87171', c2: '#991b1b', glow: '248,113,113' },
  reverse: { c1: '#38bdf8', c2: '#1d4ed8', glow: '56,189,248' },
  wild: { c1: '#d946ef', c2: '#4338ca', glow: '217,70,239' },
  swap: { c1: '#fcd34d', c2: '#b45309', glow: '251,191,36' },
  supports: { c1: '#fcd34d', c2: '#a16207', glow: '251,191,36' },
  minor: { c1: '#fde68a', c2: '#b45309', glow: '251,191,36' },
  checkOrder: { c1: '#fcd34d', c2: '#92400e', glow: '251,191,36' },
  capture: { c1: '#fb7185', c2: '#9f1239', glow: '251,113,133' },
  pawn: { c1: '#34d399', c2: '#047857', glow: '52,211,153' },
  copycat: { c1: '#2dd4bf', c2: '#0f766e', glow: '45,212,191' },
  redraw: { c1: '#a3e635', c2: '#4d7c0f', glow: '163,230,53' },
  quiet: { c1: '#94a3b8', c2: '#334155', glow: '148,163,184' },
  color: { c1: '#f1f5f9', c2: '#0f172a', glow: '203,213,225' },
};

export function cardGlow(kind: CardKind): string {
  const tier = CARD_SPECS[kind].tier;
  if (tier === 'number') return '148,163,184';
  if (tier === 'special') return '251,191,36';
  return THEME[kind].glow;
}

export function CardFace({ card, width = 150, className }: { card: Card; width?: number; className?: string }) {
  const spec = CARD_SPECS[card.kind];
  const t = THEME[card.kind];
  const bg =
    card.kind === 'color'
      ? 'linear-gradient(135deg,#f1f5f9 0%,#f1f5f9 50%,#0f172a 50%,#0f172a 100%)'
      : `linear-gradient(150deg, ${t.c1}, ${t.c2})`;
  return (
    <div
      className={clsx('cface', spec.tier === 'special' && 'cface-gold', className)}
      style={{ ['--cw' as string]: `${width}px`, background: bg }}
    >
      <div className="cface-inner">
        <span className="cface-corner">{card.kind === 'number' ? card.value : spec.icon}</span>
        <span className="cface-corner br">{card.kind === 'number' ? card.value : spec.icon}</span>
        <div className="cface-center">
          {card.kind === 'number' ? <span className="cface-num">{card.value}</span> : <span className="cface-icon">{spec.icon}</span>}
        </div>
        <div className="cface-name">{spec.name === 'Number 0–9' ? `Number ${card.value}` : spec.name}</div>
        <div className="cface-desc">{spec.short}</div>
      </div>
    </div>
  );
}

export function CardBack({ width = 150, className }: { width?: number; className?: string }) {
  return (
    <div className={clsx('cface cback', className)} style={{ ['--cw' as string]: `${width}px` }}>
      <div className="cback-inner">
        <span>♞</span>
        <small>CHECK &amp; DRAW</small>
      </div>
    </div>
  );
}

export type CardPhase = 'enter' | 'flip' | 'show' | 'fizzle' | 'exit';

export interface CardViewState {
  card: Card;
  phase: CardPhase;
  stamp?: string;
  fizzled?: boolean;
  nullified?: boolean;
  caption?: string;
}

function Particles({ rgb, gold }: { rgb: string; gold: boolean }) {
  const items = useMemo(
    () =>
      Array.from({ length: gold ? 30 : 16 }, (_, i) => {
        const a = (Math.PI * 2 * i) / (gold ? 30 : 16) + Math.random() * 0.4;
        const d = 120 + Math.random() * 130;
        return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 3 + Math.random() * 6, delay: Math.random() * 0.3, dur: 0.9 + Math.random() * 0.8 };
      }),
    [gold],
  );
  return (
    <div className="particles" aria-hidden>
      {items.map((p, i) => (
        <i
          key={i}
          style={{
            ['--px' as string]: `${p.x}px`,
            ['--py' as string]: `${p.y}px`,
            width: p.s,
            height: p.s,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            background: gold ? (i % 3 === 0 ? '#fff7cc' : '#fbbf24') : `rgb(${rgb})`,
            boxShadow: `0 0 8px rgb(${gold ? '251,191,36' : rgb})`,
          }}
        />
      ))}
    </div>
  );
}

interface Props {
  view: CardViewState;
  animations: boolean;
  children?: React.ReactNode;
  /** when true the backdrop does not block pointer events (board interaction) */
  passthrough?: boolean;
}

export default function CardDraw({ view, animations, children, passthrough }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [vars, setVars] = useState<{ sx: number; sy: number; ex: number; ey: number }>({ sx: 0, sy: 200, ex: 200, ey: 0 });
  const spec = CARD_SPECS[view.card.kind];
  const rgb = cardGlow(view.card.kind);
  const gold = spec.tier === 'special';
  const width = typeof window !== 'undefined' && window.innerWidth < 640 ? 170 : 210;

  useLayoutEffect(() => {
    const w = wrapRef.current;
    if (!w) return;
    const r = w.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const deck = document.querySelector('[data-deck]')?.getBoundingClientRect();
    const disc = document.querySelector('[data-discard]')?.getBoundingClientRect();
    setVars({
      sx: deck ? deck.left + deck.width / 2 - cx : 0,
      sy: deck ? deck.top + deck.height / 2 - cy : 200,
      ex: disc ? disc.left + disc.width / 2 - cx : 200,
      ey: disc ? disc.top + disc.height / 2 - cy : 0,
    });
    // measure only once per card
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.card.id]);

  const flipped = view.phase !== 'enter';
  return (
    <div className={clsx('card-overlay', view.phase !== 'exit' && !passthrough && 'card-overlay-dim', passthrough && 'pointer-events-none')}>
      <div
        ref={wrapRef}
        className="card-wrap"
        style={{ width, height: width * 1.4, left: '50%', top: 'calc(50% - 50px)', marginLeft: -width / 2, marginTop: -(width * 1.4) / 2 }}
      >
        <div
          className={clsx('card-anim', `ph-${view.phase}`, animations && 'anim-on', view.phase === 'show' && animations && 'card-float')}
          style={{
            ['--sx' as string]: `${vars.sx}px`,
            ['--sy' as string]: `${vars.sy}px`,
            ['--ex' as string]: `${vars.ex}px`,
            ['--ey' as string]: `${vars.ey}px`,
            ['--glow' as string]: rgb,
          }}
        >
          <div className={clsx('flip-inner', flipped ? 'is-front' : 'is-back', view.phase === 'flip' && animations && 'flipping')}>
            <div className="flip-face flip-front">
              <CardFace card={view.card} width={width} className={clsx((view.fizzled || view.nullified) && view.phase !== 'flip' && 'cface-grey')} />
            </div>
            <div className="flip-face flip-back">
              <CardBack width={width} />
            </div>
          </div>
          {(view.phase === 'show' || view.phase === 'fizzle') && animations && spec.tier !== 'number' && <Particles rgb={rgb} gold={gold} />}
          {view.phase === 'show' && !view.stamp && animations && spec.tier === 'number' && <div className="neutral-flash" />}
          {view.phase === 'show' && gold && animations && <div className="gold-shimmer" />}
          {view.stamp && view.phase !== 'exit' && <div className={clsx('stamp', view.nullified && 'stamp-null')}>{view.stamp}</div>}
          {view.phase === 'fizzle' && <div className="fizzle-label">Fizzled</div>}
        </div>
      </div>
      <div className="card-below" style={{ top: `calc(50% - 50px + ${(width * 1.4) / 2 + 14}px)` }}>
        {view.caption && view.phase !== 'exit' && <div className="card-caption">{view.caption}</div>}
        {children}
      </div>
    </div>
  );
}
