/**
 * Audience breakdown with its provenance: a Verified or Estimated badge, the confidence level,
 * ± margins on estimates, what the estimate is based on, and cities with too few people folded
 * into "Other cities". Server-safe (no client JS); "How this is estimated" uses <details>.
 */
import { BadgeCheck, Info, Sparkles } from "lucide-react";
import { clsx } from "clsx";
import type { AudienceView } from "@/lib/audience/model";

const CONF = {
  high: { label: "High confidence", cls: "bg-ok-bg text-ok" },
  medium: { label: "Medium confidence", cls: "bg-warn-bg text-warn" },
  low: { label: "Low confidence", cls: "bg-canvas-2 text-ink-2" },
} as const;

const fmtPeople = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

export function SourceBadge({ view, className }: { view: Pick<AudienceView, "source">; className?: string }) {
  return view.source === "instagram_insights" ? (
    <span className={clsx("inline-flex items-center gap-1 rounded-full bg-ok-bg px-2.5 py-1 text-[12px] font-semibold text-ok", className)}>
      <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> Verified
    </span>
  ) : (
    <span className={clsx("inline-flex items-center gap-1 rounded-full bg-cobalt-50 px-2.5 py-1 text-[12px] font-semibold text-cobalt-700", className)}>
      <Sparkles className="h-3.5 w-3.5" aria-hidden /> Estimated
    </span>
  );
}

function basisLine(v: AudienceView) {
  if (v.source === "instagram_insights") return v.sampleSize ? `From the creator's own Instagram insights, across ${fmtPeople(v.sampleSize)} followers.` : "From the creator's own Instagram insights.";
  const parts: string[] = [];
  if (v.peers > 0) parts.push(`${v.peers} similar creator${v.peers === 1 ? "" : "s"} with verified insights`);
  if (v.source === "vendor" && v.sampleSize) parts.push(`a sample of ${fmtPeople(v.sampleSize)} followers`);
  const sig = v.signals.filter((s) => s !== "vendor sample");
  if (sig.length) parts.push(sig.join(", "));
  return parts.length ? `Based on ${parts.join("; ")}.` : "Based on India's Instagram averages.";
}

export function AudiencePanel({ view, compact = false }: { view: AudienceView; compact?: boolean }) {
  const est = view.source !== "instagram_insights";
  const pm = (m: number) => (est && m > 0 ? <span className="ml-1 font-normal text-mute">±{m}</span> : null);
  const maxAge = Math.max(1, ...view.age.map((a) => a.pct));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-1.5">
        <SourceBadge view={view} />
        <span className={clsx("rounded-full px-2.5 py-1 text-[12px] font-semibold", CONF[view.confidence].cls)}>{CONF[view.confidence].label}</span>
      </div>

      {/* gender */}
      <div>
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-semibold tabular-nums">{view.female}% women{pm(view.genderMargin)}</span>
          <span className="tabular-nums text-mute">{view.male}% men</span>
        </div>
        <div className="mt-1.5 flex h-2.5 overflow-hidden rounded-full bg-canvas-2" role="img" aria-label={`${view.female}% women, ${view.male}% men`}>
          <span className="bg-cobalt" style={{ width: `${view.female}%` }} />
          <span className="bg-cobalt-200" style={{ width: `${view.male}%` }} />
        </div>
      </div>

      {/* age */}
      <div>
        <div className="mb-2 flex items-baseline justify-between text-[12.5px] font-medium text-ink-2">
          <span>Age</span>{est && view.ageMargin > 0 && <span className="font-normal text-mute">±{view.ageMargin} pts per group</span>}
        </div>
        <ul className="grid grid-cols-5 items-end gap-2" aria-label="Audience by age">
          {view.age.map((a) => (
            <li key={a.bucket} className="text-center">
              <div className="text-[12px] font-semibold tabular-nums">{a.pct}%</div>
              <div className="mx-auto mt-1 flex h-16 w-full max-w-9 items-end overflow-hidden rounded-[6px] bg-canvas-2">
                <span className={clsx("w-full rounded-[6px]", a.pct === maxAge ? "bg-cobalt" : "bg-cobalt-300")} style={{ height: `${(a.pct / maxAge) * 100}%` }} />
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-mute">{a.bucket}</div>
            </li>
          ))}
        </ul>
      </div>

      {/* cities */}
      {!compact && (
        <div>
          <div className="mb-2 text-[12.5px] font-medium text-ink-2">Top cities</div>
          <ul className="space-y-2">
            {view.cities.map((c) => (
              <li key={c.name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
                <span className="truncate text-[13px] text-ink-2">{c.name}</span>
                <span className="text-right text-[13px] font-semibold tabular-nums">{c.pct}%</span>
                <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-canvas-2"><span className="block h-full rounded-full bg-cobalt" style={{ width: `${c.pct}%` }} /></span>
              </li>
            ))}
            {view.otherCitiesPct > 0 && (
              <li className="flex justify-between text-[12.5px] text-mute"><span>Other cities</span><span className="tabular-nums">{view.otherCitiesPct}%</span></li>
            )}
          </ul>
          {view.states.length > 0 && (
            <p className="mt-2.5 text-[12px] text-mute">
              <span className="font-medium text-ink-2">States: </span>
              {view.states.map((s) => `${s.name} ${s.pct}%`).join(" · ")}
            </p>
          )}
        </div>
      )}

      <div className="border-t border-line pt-3 text-[12px] leading-relaxed text-mute">
        <p>{basisLine(view)}</p>
        {est && (
          <details className="group mt-1.5">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-semibold text-cobalt hover:text-cobalt-700">
              <Info className="h-3.5 w-3.5" aria-hidden /> How this is estimated
            </summary>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>We learn from creators who connected Instagram, so the estimate is checked against real insights, not guessed from a handful of follower profiles.</li>
              <li>The closest matches count most: same city and languages for location, same niche and creator gender for the gender split, same age group for age.</li>
              <li>The ± is how far off the estimate may be. It narrows as more creators connect, and is re-measured against verified numbers in every check. Cities under 2% are grouped as Other cities.</li>
              <li>Numbers switch to Verified as soon as the creator connects Instagram.</li>
            </ul>
            {view.modelVersion && <p className="mt-1.5 text-[11px] text-faint">Model {view.modelVersion}</p>}
          </details>
        )}
      </div>
    </div>
  );
}
