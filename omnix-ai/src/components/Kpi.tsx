import type { ReactNode } from "react";
import { Icon } from "./Icon";

/** Shared premium KPI building blocks (dashboard, analytics, inventory). */
export function Spark({ values, color = "currentColor", h = 36, fill = true }: { values: number[]; color?: string; h?: number; fill?: boolean }) {
  const w = 120;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, h - 3 - (v / max) * (h - 6)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `sg${color.replace(/\W/g, "")}`;
  return (
    <svg className="db-spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden>
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} stopOpacity=".28" /><stop offset="1" stopColor={color} stopOpacity="0" /></linearGradient></defs>
      {fill && <path d={`${d} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />}
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function Delta({ v }: { v: number }) {
  if (!isFinite(v) || v === 0) return <span className="db-delta flat">0%</span>;
  return <span className={`db-delta ${v > 0 ? "up" : "down"}`}>{v > 0 ? "↑" : "↓"} {Math.abs(v).toFixed(1)}%</span>;
}


export function KpiCard({ label, value, unit, delta, spark, color, icon, foot }: { label: string; value: ReactNode; unit?: string; delta?: number; spark?: number[]; color: string; icon: string; foot?: ReactNode }) {
  return (
    <div className="db-kpi" style={{ ["--c" as never]: color }}>
      <div className="db-kpi-h"><span className="db-kpi-ic"><Icon name={icon as never} size={16} /></span><small>{label}</small>{delta !== undefined && <Delta v={delta} />}</div>
      <b>{value}{unit && <> <i>{unit}</i></>}</b>
      {spark ? <Spark values={spark} color={color} /> : foot ? <em className="db-kpi-f">{foot}</em> : null}
    </div>
  );
}

/** Split a daily series into n buckets (for sparklines). */
export function buckets(arr: number[], n = 12) {
  const k = Math.min(n, arr.length || 1);
  const size = arr.length / k;
  return Array.from({ length: k }, (_, i) => arr.slice(Math.floor(i * size), Math.floor((i + 1) * size)).reduce((a, b) => a + b, 0));
}
