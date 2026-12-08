import { useEffect, useRef, useState } from "react";
import { formatShort } from "../lib/utils";

export interface Series {
  name: string;
  color: string;
  values: number[];
}

/** Maydonli chiziqli grafik (bir yoki bir necha seriya), hover tooltip bilan */
export function AreaChart({ labels, series, height = 240, format = formatShort }: { labels: string[]; series: Series[]; height?: number; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height, padL = 68, padB = 28, padT = 12, padR = 12;
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const n = labels.length;
  const x = (i: number) => padL + (i * (W - padL - padR)) / Math.max(1, n - 1);
  const y = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const step = Math.ceil(n / Math.max(3, Math.floor(W / 110)));
  return (
    <div ref={box} style={{ position: "relative" }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="img" aria-label={`Grafik: ${series.map((s) => s.name).join(", ")}`} onMouseLeave={() => setHover(null)}>
        <defs>
          {series.map((s, si) => (
            <linearGradient key={si} id={`ga${si}${s.color.slice(1)}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.28" />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="#eef2f7" />
            <text x={padL - 8} y={y(t) + 4} fontSize="11" textAnchor="end" fill="#64748b">{format(t)}</text>
          </g>
        ))}
        {labels.map((l, i) => (i % step === 0 || i === n - 1 ? <text key={i} x={x(i)} y={H - 8} fontSize="11" textAnchor="middle" fill="#64748b">{l}</text> : null))}
        {series.map((s, si) => {
          const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(" L");
          return (
            <g key={si}>
              <path d={`M${pts} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`} fill={`url(#ga${si}${s.color.slice(1)})`} />
              <path d={`M${pts}`} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round" />
            </g>
          );
        })}
        {labels.map((_, i) => (
          <rect key={i} x={x(i) - (W - padL) / n / 2} y={padT} width={(W - padL) / n} height={H - padT - padB} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={H - padB} stroke="#94a3b8" strokeDasharray="3 3" />
            {series.map((s, si) => <circle key={si} cx={x(hover)} cy={y(s.values[hover])} r="4.5" fill="#fff" stroke={s.color} strokeWidth="2.5" />)}
          </g>
        )}
      </svg>
      {hover !== null && (
        <div style={{ position: "absolute", top: 4, left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > n / 2 ? "-105%" : "5%"})`, background: "#080F1F", color: "#fff", padding: "8px 10px", borderRadius: 10, fontSize: 12, pointerEvents: "none", whiteSpace: "nowrap" }}>
          <b>{labels[hover]}</b>
          {series.map((s) => (
            <div key={s.name}><span style={{ color: s.color }}>●</span> {s.name}: {format(s.values[hover])}</div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ColumnChart({ labels, values, color = "#3478F6", height = 220, format = formatShort }: { labels: string[]; values: number[]; color?: string; height?: number; format?: (n: number) => string }) {
  const W = 720, H = height, padB = 28, padT = 22;
  const max = Math.max(1, ...values);
  const bw = (W / values.length) * 0.62;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Ustunli grafik">
      {values.map((v, i) => {
        const cx = (W / values.length) * (i + 0.5);
        const h = (v / max) * (H - padB - padT);
        return (
          <g key={i}>
            <rect x={cx - bw / 2} y={H - padB - h} width={bw} height={Math.max(2, h)} rx="6" fill={i === values.length - 1 ? "#10B981" : color}>
              <title>{`${labels[i]}: ${format(v)}`}</title>
            </rect>
            <text x={cx} y={H - padB - h - 6} fontSize="11" textAnchor="middle" fill="#334155" fontWeight="600">{format(v)}</text>
            <text x={cx} y={H - 8} fontSize="11" textAnchor="middle" fill="#64748b">{labels[i]}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function Donut({ parts, size = 160 }: { parts: { label: string; value: number; color: string }[]; size?: number }) {
  const total = parts.reduce((s, p) => s + p.value, 0) || 1;
  const r = 60, c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <svg viewBox="0 0 160 160" width={size} height={size} role="img" aria-label="Ulushlar diagrammasi">
      <circle cx="80" cy="80" r={r} fill="none" stroke="#eef2f7" strokeWidth="22" />
      {parts.map((p) => {
        const len = (p.value / total) * c;
        const el = <circle key={p.label} cx="80" cy="80" r={r} fill="none" stroke={p.color} strokeWidth="22" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-acc} transform="rotate(-90 80 80)"><title>{`${p.label}: ${Math.round((p.value / total) * 100)}%`}</title></circle>;
        acc += len;
        return el;
      })}
    </svg>
  );
}

/** Round the axis top so the 4 tick steps are distinct, readable numbers. */
function niceMax(raw: number) {
  const x = Math.max(raw * 1.1, 4) / 4;
  const p = 10 ** Math.floor(Math.log10(x));
  const f = x / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p * 4;
}
