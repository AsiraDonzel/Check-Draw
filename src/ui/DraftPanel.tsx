import { useMemo, useState } from 'react';
import clsx from 'clsx';
import type { Color, DraftFile, DraftMode, MonoDraft, MonoPresetId, PT } from '../engine/types';
import { DRAFT_FILES, PRESET_ORDER, PRESETS, TOKEN_BUDGET, TOKEN_COST, validateDraft } from '../variants/monoArmy';
import { pieceSrc } from './pieces';
import { PIECE_NAMES } from '../engine/chess';

const FILE_ORDER: string[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const PALETTE: PT[] = ['r', 'b', 'n'];

export default function DraftPanel({
  color,
  draft,
  mode,
  preset,
  onDraft,
  onPreset,
}: {
  color: Color;
  draft: MonoDraft;
  mode: DraftMode;
  preset?: MonoPresetId;
  onDraft: (d: MonoDraft) => void;
  onPreset: (p: MonoPresetId) => void;
}) {
  const [selType, setSelType] = useState<PT | null>(null);
  const [selSquare, setSelSquare] = useState<DraftFile | null>(null);
  const report = useMemo(() => validateDraft(draft, color), [draft, color]);
  const counts = report.counts;

  const tokensLeft = TOKEN_BUDGET - report.tokens;
  const canAfford = (t: PT) => (TOKEN_COST[t] ?? 0) <= tokensLeft && !(t === 'r' && counts.r >= 4);

  const clickSquare = (f: DraftFile) => {
    if (selSquare && selSquare !== f) {
      // move the selected drafted piece
      const t = draft[selSquare];
      if (t) {
        const next = { ...draft };
        delete next[selSquare];
        next[f] = t;
        onDraft(next);
      }
      setSelSquare(null);
      setSelType(null);
      return;
    }
    if (selType) {
      const next = { ...draft, [f]: selType };
      onDraft(next);
      // keep the palette type armed while it stays affordable
      setSelType(canAffordAfter(selType, next) ? selType : null);
      setSelSquare(null);
      return;
    }
    if (draft[f]) {
      if (selSquare === f) {
        // second click on the same piece removes it
        const next = { ...draft };
        delete next[f];
        onDraft(next);
        setSelSquare(null);
      } else {
        setSelSquare(f);
      }
    }
  };

  const canAffordAfter = (t: PT, d: MonoDraft) => {
    const rep = validateDraft(d, color);
    return (TOKEN_COST[t] ?? 0) <= TOKEN_BUDGET - rep.tokens && !(t === 'r' && rep.counts.r >= 4);
  };

  const clearSquare = (f: DraftFile) => {
    const next = { ...draft };
    delete next[f];
    onDraft(next);
    setSelSquare(null);
  };

  return (
    <section className="mt-5 draft-panel" aria-label="Mono-Army draft">
      <h2 className="sec">Draft your army</h2>
      <p className="text-[11px] text-slate-400 mb-2">
        8 tokens to spend — rook 2, bishop/knight 1 (max 4 rooks). Bishops must alternate square colors. {mode === 'mirror' ? 'The AI army will mirror yours file for file.' : mode === 'preset' ? 'Pick a preset, then rearrange the pieces if you like.' : 'Click a piece type, then a back-rank square. Click a placed piece, then another square, to move it.'}
      </p>

      <div className="flex gap-1.5 flex-wrap mb-3" role="group" aria-label="Draft presets">
        {PRESET_ORDER.map((id) => (
          <button
            key={id}
            type="button"
            className={clsx('opt !py-1.5 !px-3', preset === id && 'opt-active')}
            aria-pressed={preset === id}
            onClick={() => {
              onPreset(id);
              onDraft({ ...PRESETS[id].draft });
              setSelType(null);
              setSelSquare(null);
            }}
          >
            <b className="text-xs">{PRESETS[id].name}</b>
          </button>
        ))}
      </div>

      <div className="draft-strip" role="group" aria-label="Back rank squares">
        {FILE_ORDER.map((f) => {
          if (f === 'd' || f === 'e') {
            const t: PT = f === 'd' ? 'q' : 'k';
            return (
              <span key={f} className={clsx('draft-sq draft-fixed', f === 'd' ? 'sq-light' : 'sq-dark')} title={`${PIECE_NAMES[t]} — fixed`}>
                <img src={pieceSrc(color, t)} alt="" className="w-9 h-9" draggable={false} />
                <i>{f.toUpperCase()}</i>
              </span>
            );
          }
          const file = f as DraftFile;
          const t = draft[file];
          const isDark = (file.charCodeAt(0) + (color === 'w' ? 1 : 8)) % 2 === 0;
          return (
            <button
              key={f}
              type="button"
              className={clsx('draft-sq', isDark ? 'sq-dark' : 'sq-light', !t && 'draft-empty', selSquare === file && 'draft-sel')}
              onClick={() => clickSquare(file)}
              onContextMenu={(e) => {
                e.preventDefault();
                if (t) clearSquare(file);
              }}
              aria-label={t ? `${f}${color === 'w' ? 1 : 8}: ${PIECE_NAMES[t]}` : `${f}${color === 'w' ? 1 : 8}: empty`}
              title={t ? `${PIECE_NAMES[t]} — click to select, click again to remove` : 'Empty — click to place the selected piece'}
            >
              {t ? <img src={pieceSrc(color, t)} alt="" className="w-9 h-9 draft-piece" draggable={false} /> : <span className="draft-empty-mark">·</span>}
              <i>{f.toUpperCase()}</i>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 mt-3 flex-wrap" role="group" aria-label="Piece palette">
        {PALETTE.map((t) => {
          const dis = !canAfford(t) && !(selType === t);
          return (
            <button
              key={t}
              type="button"
              className={clsx('pick-btn !flex-row !py-1.5 !px-3', selType === t && 'pick-btn-active', dis && 'opacity-40 cursor-not-allowed')}
              disabled={dis}
              onClick={() => {
                setSelType(selType === t ? null : t);
                setSelSquare(null);
              }}
              aria-pressed={selType === t}
            >
              <img src={pieceSrc(color, t)} alt="" className="w-8 h-8" />
              <span>
                {PIECE_NAMES[t]} <span className="text-slate-400">· {TOKEN_COST[t]} tok</span>
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className="btn-ghost !py-1.5 !px-3 text-xs"
          onClick={() => {
            onDraft({});
            setSelType(null);
            setSelSquare(null);
          }}
        >
          Clear
        </button>
      </div>

      <div className={clsx('draft-readout mt-3', !report.valid && report.tokens > 0 && 'draft-invalid')} aria-live="polite">
        <span>
          Tokens <b key={report.tokens} className={clsx('draft-tokens', report.tokens >= TOKEN_BUDGET && 'text-emerald-300')}>{report.tokens}/{TOKEN_BUDGET}</b>
        </span>
        <span>Points <b>{report.points}</b></span>
        <span>Pieces <b>{report.pieces}/6</b></span>
        <span>Rooks <b>{counts.r}/4</b></span>
        <span>Bishops <b>{report.bishopDark} dark / {report.bishopLight} light</b></span>
        {report.castling.kingside || report.castling.queenside ? (
          <span className="text-sky-300">♜ castling {report.castling.kingside ? 'O-O' : ''}{report.castling.kingside && report.castling.queenside ? ' · ' : ''}{report.castling.queenside ? 'O-O-O' : ''}</span>
        ) : (
          <span className="text-slate-500">♜ no castling (no corner rook)</span>
        )}
      </div>
      {report.valid ? (
        <p className="draft-ready">✓ Army Ready — {report.points} points</p>
      ) : (
        report.tokens > 0 && (
          <ul className="draft-reasons">
            {report.reasons.map((r) => (
              <li key={r}>✕ {r}</li>
            ))}
          </ul>
        )
      )}
    </section>
  );
}
