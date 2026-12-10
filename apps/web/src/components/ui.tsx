// Small building blocks from the design system: Badge, Avatar, Tile, Seg, PageHead, Toast.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import type { Job } from '../data/types';
import type { BadgeTone } from '@cycle360/shared';
import { jobBadge } from '../lib/present';
import { Icon } from './Icon';

export function Badge({ tone, children, small }: { tone: BadgeTone; children: ReactNode; small?: boolean }) {
  return (
    <span className={`bc-badge bc-badge--${tone}${small ? ' bc-badge--sm' : ''}`}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}

export function JobBadge({ job }: { job: Job }) {
  const b = jobBadge(job);
  return <Badge tone={b.tone}>{b.label}</Badge>;
}

/** "DI" for Dinakar; "SH" for Studio head (first letters of the first two words). */
export const initials = (name: string) => {
  const w = name.trim().split(/\s+/);
  return (w.length > 1 ? w[0][0] + w[1][0] : name.slice(0, 2)).toUpperCase();
};

export function Avatar({ name, size = 'md', ring }: { name: string; size?: 'xs' | 'sm' | 'md' | 'lg'; ring?: string }) {
  return (
    <span className={`avatar avatar--${size}`} style={ring ? { background: ring } : undefined} aria-hidden="true">
      <span>{initials(name)}</span>
    </span>
  );
}

const TILES: Record<string, string> = {
  HRD: 'linear-gradient(135deg,#ff5a5f,#c8102e)',
  AD: 'linear-gradient(135deg,#f59e0b,#b42318)',
  BRO: 'linear-gradient(135deg,#14b8a6,#0b5f63)',
  ADP: 'linear-gradient(135deg,#ff2d87,#8e1450)',
  WEB: 'linear-gradient(135deg,#5b84ff,#1d3fd1)',
  FLY: 'linear-gradient(135deg,#f59e0b,#b42318)',
  KV: 'linear-gradient(135deg,#14b8a6,#0b5f63)',
  VID: 'linear-gradient(135deg,#7c3aed,#3b0f8f)',
};
export const tileBg = (kind: string) => TILES[kind] ?? 'linear-gradient(135deg,#ff2d87,#8e1450)';

export function Tile({ kind, large }: { kind: string; large?: boolean }) {
  return <div className={`tile${large ? ' tile--lg' : ''}`} style={{ background: tileBg(kind) }} aria-hidden="true">{kind}</div>;
}

export function Seg<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div className="bc-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className="bc-tab" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PageHead({ eyebrow, live, title, accent, after, summary, actions }: {
  eyebrow: string; live?: boolean; title: string; accent?: string; after?: string; summary?: ReactNode; actions?: ReactNode;
}) {
  return (
    <header className="page-head">
      <div className="page-head__text">
        {live ? (
          <span className="chip bc-glass"><span className="live-dot" aria-hidden="true" /><span className="lbl">{eyebrow}</span></span>
        ) : (
          <span className="lbl">{eyebrow}</span>
        )}
        <h1 className="h1">
          {title}{accent && <> <span className="bc-gradient-text">{accent}</span></>}{after}
        </h1>
        {summary && <p className="lead">{summary}</p>}
      </div>
      {actions && <div className="page-head__actions">{actions}</div>}
    </header>
  );
}

type ToastTone = 'success' | 'error';
const ToastCtx = createContext<(msg: string, tone?: ToastTone) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; tone: ToastTone } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((text: string, tone: ToastTone = 'success') => {
    setMsg({ text, tone });
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), tone === 'error' ? 6000 : 3200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div aria-live="polite">
        {msg && (
          <div className="toast bc-glass" role={msg.tone === 'error' ? 'alert' : undefined}>
            <span className={`bc-badge bc-badge--${msg.tone === 'error' ? 'urgent' : 'approved'}`} style={{ padding: 4 }}>
              <Icon name={msg.tone === 'error' ? 'alert' : 'check'} size={14} />
            </span>
            {msg.text}
          </div>
        )}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
