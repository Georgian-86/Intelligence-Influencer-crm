/** Vigor score visuals and small insight primitives (server-safe, no client JS). */
import { clsx } from "clsx";
import { CircleCheck, CircleAlert, CircleHelp } from "lucide-react";
import type { Check, ScorePart } from "@/lib/insights";
import { grade } from "@/lib/insights";

const TONE = { ok: "var(--color-ok)", cobalt: "var(--color-cobalt)", warn: "var(--color-warn)", bad: "var(--color-bad)" } as const;

export function ScoreRing({ value, size = 96, stroke = 9, label = "Vigor score" }: { value: number; size?: number; stroke?: number; label?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const g = grade(value);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`${label} ${value} out of 100, ${g.label}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-canvas-2)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={TONE[g.tone]} strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display font-bold leading-none tracking-[-0.04em] tabular-nums" style={{ fontSize: size * 0.3 }}>{value}</div>
          {size >= 72 && <div className="mt-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-mute">{g.label}</div>}
        </div>
      </div>
    </div>
  );
}

export function ScorePill({ value, className }: { value: number; className?: string }) {
  const g = grade(value);
  return (
    <span title={`Vigor score ${value}/100 · ${g.label}`} className={clsx("inline-flex h-6 min-w-9 items-center justify-center rounded-full px-2 text-[12px] font-bold tabular-nums",
      g.tone === "ok" ? "bg-ok-bg text-ok" : g.tone === "warn" ? "bg-warn-bg text-warn" : g.tone === "bad" ? "bg-bad-bg text-bad" : "bg-cobalt-50 text-cobalt-700", className)}>
      {value}
    </span>
  );
}

export function ScoreBreakdown({ parts }: { parts: ScorePart[] }) {
  return (
    <ul className="space-y-3">
      {parts.map((p) => {
        const g = grade(p.value);
        return (
          <li key={p.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
            <span className="text-[13.5px] font-medium text-ink-2">{p.label} <span className="text-[11.5px] font-normal text-faint">· {p.weight}%</span></span>
            <span className="text-[13px] font-semibold tabular-nums">{p.value}</span>
            <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-canvas-2">
              <span className="block h-full rounded-full" style={{ width: `${p.value}%`, background: TONE[g.tone] }} />
            </span>
            <span className="col-span-2 text-[12px] text-mute">{p.note}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Where a value sits against a low–median–high band (e.g. ER vs tier benchmark). */
export function BenchmarkBar({ value, low, median, high, format, caption }: { value: number; low: number; median: number; high: number; format: (n: number) => string; caption: string }) {
  const max = Math.max(high * 1.5, value * 1.08);
  const pos = (n: number) => `${Math.min(100, (n / max) * 100)}%`;
  return (
    <figure>
      <div className="relative h-2.5 rounded-full bg-canvas-2">
        <span className="absolute inset-y-0 rounded-full bg-cobalt-100" style={{ left: pos(low), width: `calc(${pos(high)} - ${pos(low)})` }} />
        <span className="absolute -inset-y-1 w-px bg-cobalt-300" style={{ left: pos(median) }} />
        <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-surface bg-cobalt shadow-sm" style={{ left: pos(value) }} />
      </div>
      <div className="relative mt-2 h-4 text-[11px] tabular-nums text-mute">
        <span className="absolute -translate-x-1/2" style={{ left: pos(low) }}>{format(low)}</span>
        <span className="absolute -translate-x-1/2 font-semibold text-ink-2" style={{ left: pos(median) }}>{format(median)}</span>
        <span className="absolute -translate-x-1/2" style={{ left: pos(high) }}>{format(high)}</span>
      </div>
      <figcaption className="mt-1.5 text-[12px] text-mute">{caption}</figcaption>
    </figure>
  );
}

export function Checks({ items }: { items: Check[] }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((c) => (
        <li key={c.label} className="flex gap-3 py-3 first:pt-0 last:pb-0">
          {c.ok == null ? <CircleHelp className="mt-0.5 h-[18px] w-[18px] shrink-0 text-faint" /> : c.ok ? <CircleCheck className="mt-0.5 h-[18px] w-[18px] shrink-0 text-ok" /> : <CircleAlert className="mt-0.5 h-[18px] w-[18px] shrink-0 text-warn" />}
          <div>
            <div className="text-[13.5px] font-semibold text-ink">{c.label}</div>
            <p className="mt-0.5 text-[12.5px] leading-relaxed text-mute">{c.detail}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Small stat tile used across the profile tabs. */
export function Stat({ label, value, hint, tone }: { label: string; value: React.ReactNode; hint?: React.ReactNode; tone?: "ok" | "warn" }) {
  return (
    <div className="rounded-[14px] border border-line bg-surface px-4 py-3">
      <div className="text-[12px] font-medium text-mute">{label}</div>
      <div className={clsx("mt-1 font-display text-[22px] font-semibold tabular-nums tracking-[-0.03em]", tone === "ok" && "text-ok", tone === "warn" && "text-warn")}>{value}</div>
      {hint && <div className="mt-0.5 text-[12px] text-mute">{hint}</div>}
    </div>
  );
}

/** A labelled source badge: tells the reader whether a number is measured or estimated. */
export function SourceBadge({ kind, children }: { kind: "verified" | "estimated" | "benchmark"; children?: React.ReactNode }) {
  return (
    <span className={clsx("inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11.5px] font-semibold",
      kind === "verified" ? "bg-ok-bg text-ok" : kind === "estimated" ? "bg-warn-bg text-warn" : "bg-canvas-2 text-ink-2")}>
      <span className={clsx("h-1.5 w-1.5 rounded-full", kind === "verified" ? "bg-ok" : kind === "estimated" ? "bg-warn" : "bg-mute")} />
      {children ?? (kind === "verified" ? "Verified" : kind === "estimated" ? "Estimated" : "Benchmark")}
    </span>
  );
}
