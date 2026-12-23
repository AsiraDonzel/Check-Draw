import { useMemo } from 'react';
import clsx from 'clsx';

export interface ToastItem {
  id: number;
  text: string;
  kind: 'info' | 'check' | 'fizzle' | 'ai' | 'good';
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div className="toast-stack" aria-live="polite" role="status">
      {items.map((t) => (
        <div key={t.id} className={clsx('toast', `toast-${t.kind}`)}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

const COLORS = ['#fbbf24', '#f87171', '#60a5fa', '#34d399', '#e879f9', '#ffffff', '#fb923c'];

export function Confetti() {
  const items = useMemo(
    () =>
      Array.from({ length: 120 }, () => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.8,
        dur: 2.6 + Math.random() * 2.4,
        size: 6 + Math.random() * 8,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rot: Math.random() * 360,
        drift: (Math.random() - 0.5) * 240,
        round: Math.random() > 0.6,
      })),
    [],
  );
  return (
    <div className="confetti" aria-hidden>
      {items.map((c, i) => (
        <i
          key={i}
          style={{
            left: `${c.left}%`,
            width: c.size,
            height: c.size * (c.round ? 1 : 0.5),
            borderRadius: c.round ? '50%' : 2,
            background: c.color,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.dur}s`,
            ['--drift' as string]: `${c.drift}px`,
            ['--rot' as string]: `${c.rot}deg`,
          }}
        />
      ))}
    </div>
  );
}
