// Client brand helpers shared by the Clients and Reports screens. Falls back to 360 BC gold (as the PDF/PPT do).
import type { CSSProperties } from 'react';

interface Brandish { name: string; brandPrimary: string | null; brandSecondary: string | null; logoUrl: string | null }

export const GOLD = ['#d9b45a', '#f6e2a4'] as const;

export function mix(a: string, b: string, t: number) {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

export function brand(c: Pick<Brandish, 'brandPrimary' | 'brandSecondary'>) {
  const b1 = c.brandPrimary ?? GOLD[0];
  const b2 = c.brandSecondary ?? (c.brandPrimary ? mix(c.brandPrimary, '#ffffff', 0.45) : GOLD[1]);
  return { b1, b2, ink: mix(b1, '#0b0b10', 0.82) };
}

export const brandVars = (c: Pick<Brandish, 'brandPrimary' | 'brandSecondary'>) => {
  const { b1, b2, ink } = brand(c);
  return { '--b1': b1, '--b2': b2, '--bink': ink } as CSSProperties;
};

export const mark = (name: string) => name.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase() || '•';

/** Square client logo, or its initials on the brand gradient. */
export function ClientLogo({ c, size = 40 }: { c: Brandish; size?: number }) {
  const { b1, b2 } = brand(c);
  return c.logoUrl
    ? <span className="p6-client__logo p6-client__logo--img" style={{ width: size, height: size }}><img src={c.logoUrl} alt="" /></span>
    : <span className="p6-client__logo" style={{ width: size, height: size, background: `linear-gradient(135deg,${b1},${b2})` }} aria-hidden="true">{mark(c.name)}</span>;
}
