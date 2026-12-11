// Small charts for the stats screens (Midnight Gold).
import { useId } from 'react';

/** Gold area chart. Values may be null (gaps are drawn as zero-height). */
export function TrendChart({ data, labels, max: fixedMax, format = String }: { data: (number | null)[]; labels: string[]; max?: number; format?: (n: number) => string }) {
  const id = useId();
  const vals = data.map((v) => v ?? 0);
  const max = fixedMax ?? Math.max(1, ...vals) * 1.15;
  const n = Math.max(1, vals.length - 1);
  const pts = vals.map((v, i) => [(i / n) * 600, 160 - (v / max) * 150] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
  // Too many labels (a month has 31 days): show about 12.
  const step = Math.ceil(labels.length / 12);
  return (
    <div className="p5-trend">
      <svg viewBox="0 0 600 170" preserveAspectRatio="none" width="100%" height="170" role="img"
        aria-label={labels.map((l, i) => `${l}: ${data[i] == null ? 'none' : format(data[i]!)}`).join(', ')}>
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#d9b45a" stopOpacity=".38" /><stop offset="1" stopColor="#d9b45a" stopOpacity="0" /></linearGradient></defs>
        {[40, 80, 120].map((y) => <line key={y} x1="0" x2="600" y1={y} y2={y} className="p5-grid" />)}
        <path d={`${line} L600 170 L0 170Z`} fill={`url(#${id})`} />
        <path d={line} fill="none" stroke="#d9b45a" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="p5-trend__x">{labels.map((l, i) => <span key={i} style={{ visibility: i % step === 0 || i === labels.length - 1 ? 'visible' : 'hidden' }}>{l}</span>)}</div>
    </div>
  );
}

export function RatingRing({ value, jobs, size = 132 }: { value: number | null; jobs?: number; size?: number }) {
  const pct = value == null ? 0 : value / 5;
  return (
    <div className="p5-ring" style={{ width: size, height: size, background: `conic-gradient(#d9b45a ${pct * 360}deg, var(--track) 0)` }}
      role="img" aria-label={value == null ? 'Rating: not enough jobs yet' : `Rating ${value.toFixed(1)} of 5`}>
      <div className="p5-ring__in">
        {value == null
          ? <span className="small muted" style={{ textAlign: 'center', padding: 10 }}>Not enough jobs yet{jobs != null && <><br /><b>{jobs} of 5</b></>}</span>
          : <><span className="num" style={{ fontSize: size / 3.4 }}>{value.toFixed(1)}</span><span className="small muted">of 5</span></>}
      </div>
    </div>
  );
}
