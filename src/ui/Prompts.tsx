import clsx from 'clsx';
import type { Color, PT } from '../engine/types';
import { PIECE_NAMES } from '../engine/chess';
import { pieceSrc } from './pieces';

export function WildPicker({ color, onPick, types }: { color: Color; onPick: (t: PT) => void; types?: PT[] }) {
  const list: PT[] = types ?? ['p', 'n', 'b', 'r', 'q', 'k'];
  return (
    <div className="prompt-box" role="dialog" aria-label="Choose a piece type">
      <h3>Wild — name a piece type</h3>
      <p className="text-xs text-slate-300 mb-3">Your opponent must move this type if a legal move exists.</p>
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {list.map((t) => (
          <button key={t} className="pick-btn" onClick={() => onPick(t)} aria-label={PIECE_NAMES[t]}>
            <img src={pieceSrc(color, t)} alt="" className="w-10 h-10" />
            <span>{PIECE_NAMES[t]}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ColorPicker({ onPick }: { onPick: (c: 'light' | 'dark') => void }) {
  return (
    <div className="prompt-box" role="dialog" aria-label="Choose square color">
      <h3>Square Color — light or dark?</h3>
      <p className="text-xs text-slate-300 mb-3">Your opponent must move a piece standing on that square color.</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="pick-btn" onClick={() => onPick('light')}>
          <span className="w-12 h-12 rounded-md border-2 border-white/40" style={{ background: 'var(--sq-light)' }} />
          <span>Light squares</span>
        </button>
        <button className="pick-btn" onClick={() => onPick('dark')}>
          <span className="w-12 h-12 rounded-md border-2 border-white/40" style={{ background: 'var(--sq-dark)' }} />
          <span>Dark squares</span>
        </button>
      </div>
    </div>
  );
}

export function PromotionPicker({ color, onPick, onCancel, types }: { color: Color; onPick: (t: PT) => void; onCancel: () => void; types?: PT[] }) {
  const list: PT[] = types ?? ['q', 'r', 'b', 'n'];
  return (
    <div className="modal-back" onClick={onCancel}>
      <div className="prompt-box" role="dialog" aria-label="Promote pawn" onClick={(e) => e.stopPropagation()}>
        <h3>Promote your pawn</h3>
        <div className="grid grid-cols-4 gap-2 mt-3">
          {list.map((t) => (
            <button key={t} className="pick-btn" onClick={() => onPick(t)} aria-label={PIECE_NAMES[t]}>
              <img src={pieceSrc(color, t)} alt="" className="w-12 h-12" />
              <span>{PIECE_NAMES[t]}</span>
            </button>
          ))}
        </div>
        <button className="btn-ghost mt-3 w-full" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function PlacementPanel({
  color,
  kindLabel,
  options,
  type,
  square,
  onType,
  onConfirm,
  onCancel,
}: {
  color: Color;
  kindLabel: string;
  options: { type: PT; squares: string[] }[];
  type: PT | null;
  square: string | null;
  onType: (t: PT) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="panel border-amber-400/60 bg-amber-400/10" aria-live="polite">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-amber-300 font-semibold text-sm tracking-wide uppercase">✨ {kindLabel} — placement</h3>
      </div>
      <p className="text-xs text-slate-200 mb-2">
        Your move is replaced: add one piece to an empty square on your back two ranks. Glowing squares are legal.
      </p>
      <div className="flex gap-2 flex-wrap mb-3">
        {options.map((o) => (
          <button key={o.type} className={clsx('pick-btn !flex-row !py-1.5 !px-2.5', type === o.type && 'pick-btn-active')} onClick={() => onType(o.type)}>
            <img src={pieceSrc(color, o.type)} alt="" className="w-8 h-8" />
            <span>{PIECE_NAMES[o.type]}</span>
          </button>
        ))}
      </div>
      <div className="text-xs text-slate-300 mb-2 min-h-4">
        {!type ? 'Choose a piece type…' : !square ? `Tap a glowing square for your ${PIECE_NAMES[type]}.` : `Place ${PIECE_NAMES[type]} on ${square}?`}
      </div>
      <div className="flex gap-2">
        <button className="btn-primary flex-1" disabled={!type || !square} onClick={onConfirm}>
          Confirm
        </button>
        <button className="btn-ghost flex-1" disabled={!type && !square} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
