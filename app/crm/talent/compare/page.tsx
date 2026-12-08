import Link from "next/link";
import { clsx } from "clsx";
import { BadgeCheck, Columns3, Plus, X } from "lucide-react";
import { Avatar, km } from "@/components/kit";
import { PageHeader, RankBadge } from "@/components/crm/ui";
import { ScoreRing, SourceBadge } from "@/components/crm/profile/score";
import { requireAgency } from "@/lib/session";
import { analyse, type Analysis } from "@/lib/insights";
import { aged18to24, audienceKind, getTalentDetail, insightInput, listTalent, type TalentDetail } from "../../_lib/data";

const MAX = 4;

type Col = { t: TalentDetail; a: Analysis };
type Row = { label: string; group: string; get: (c: Col) => number | null; show: (c: Col) => React.ReactNode; best?: "high" | "low" };

const pct = (n: number | null | undefined, d = 1) => (n == null ? "—" : `${n.toFixed(d)}%`);
const fee = (c: Col) => c.a.cost.rate ?? (c.a.cost.estimate ? (c.a.cost.estimate.low + c.a.cost.estimate.high) / 2 : null);

const ROWS: Row[] = [
  { group: "Performance", label: "Followers", get: (c) => c.t.row.followers, show: (c) => km(c.t.row.followers), best: "high" },
  { group: "Performance", label: "Engagement rate", get: (c) => c.a.engagement.er, show: (c) => <>{pct(c.a.engagement.er, 2)}<Sub>{c.a.engagement.vsBench != null ? `${(c.a.engagement.vsBench * 100).toFixed(0)}% of tier median` : ""}</Sub></>, best: "high" },
  { group: "Performance", label: "Avg views", get: (c) => c.a.engagement.avgViews, show: (c) => <>{km(c.a.engagement.avgViews)}<Sub>{c.a.engagement.viewRate != null ? `${c.a.engagement.viewRate.toFixed(0)}% of followers` : ""}</Sub></>, best: "high" },
  { group: "Performance", label: "Avg likes · comments", get: (c) => c.a.engagement.avgLikes, show: (c) => `${km(c.a.engagement.avgLikes)} · ${km(c.a.engagement.avgComments)}`, best: "high" },
  { group: "Performance", label: "Growth, 4 weeks", get: (c) => c.a.growth?.monthly ?? null, show: (c) => (c.a.growth?.monthly != null ? `${c.a.growth.monthly >= 0 ? "+" : ""}${c.a.growth.monthly.toFixed(1)}%` : "—"), best: "high" },
  { group: "Performance", label: "Consistency", get: (c) => c.a.engagement.consistency, show: (c) => (c.a.engagement.consistency != null ? `${c.a.engagement.consistency}/100` : "—"), best: "high" },
  { group: "Quality", label: "Audience quality", get: (c) => c.a.authenticity.score, show: (c) => <>{c.a.authenticity.score ?? "—"}<Sub>{c.a.authenticity.label}</Sub></>, best: "high" },
  { group: "Quality", label: "Paid posts", get: (c) => c.a.brands.paidShare, show: (c) => `${c.a.brands.paidShare}%`, best: "low" },
  { group: "Quality", label: "Reliability", get: (c) => c.t.reliability, show: (c) => (c.t.reliability != null ? `${c.t.reliability}/100` : "—"), best: "high" },
  { group: "Quality", label: "Campaigns with us", get: (c) => c.t.history.length, show: (c) => c.t.history.length, best: "high" },
  { group: "Cost", label: "Cost per post", get: fee, show: (c) => <>{c.a.cost.rate ? `₹${c.a.cost.rate.toLocaleString("en-IN")}` : c.a.cost.estimate ? `₹${km(c.a.cost.estimate.low)}–${km(c.a.cost.estimate.high)}` : "—"}<Sub>{c.a.cost.basis === "quoted" ? "Quoted" : "Estimated"}</Sub></>, best: "low" },
  { group: "Cost", label: "Per 1K views", get: (c) => c.a.cost.cpv, show: (c) => (c.a.cost.cpv != null ? `₹${Math.round(c.a.cost.cpv)}` : "—"), best: "low" },
  { group: "Cost", label: "Per engagement", get: (c) => c.a.cost.cpe, show: (c) => (c.a.cost.cpe != null ? `₹${c.a.cost.cpe.toFixed(2)}` : "—"), best: "low" },
  { group: "Audience", label: "Audience data", get: () => null, show: (c) => (c.t.audience ? <SourceBadge kind={audienceKind(c.t.audience)} /> : <span className="text-mute">None yet</span>) },
  { group: "Audience", label: "Women", get: (c) => c.t.audience?.female ?? null, show: (c) => (c.t.audience ? `${c.t.audience.female}%` : "—") },
  { group: "Audience", label: "Aged 18–24", get: (c) => (c.t.audience ? aged18to24(c.t.audience) : null), show: (c) => (c.t.audience && aged18to24(c.t.audience) != null ? `${aged18to24(c.t.audience)}%` : "—"), best: "high" },
  { group: "Audience", label: "Top city", get: () => null, show: (c) => (c.t.audience?.cities[0] ? `${c.t.audience.cities[0].name} · ${c.t.audience.cities[0].pct}%` : "—") },
  { group: "Content", label: "Main categories", get: () => null, show: (c) => <span className="text-[12.5px] font-normal">{c.a.categories.list.slice(0, 3).map((x) => `${x.label} ${x.pct.toFixed(0)}%`).join(" · ") || "—"}</span> },
  { group: "Content", label: "Best format", get: () => null, show: (c) => (c.a.formats.best ? `${c.a.formats.best.label} · ${pct(c.a.formats.best.er)}` : c.a.formats.list[0]?.label ?? "—") },
  { group: "Content", label: "Posting rhythm", get: (c) => c.a.cadence?.perWeek ?? null, show: (c) => (c.a.cadence ? `${c.a.cadence.perWeek.toFixed(1)} a week` : "—") },
];

function Sub({ children }: { children: React.ReactNode }) {
  return children ? <span className="block text-[11.5px] font-normal text-mute">{children}</span> : null;
}

export default async function Compare({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const agency = await requireAgency();
  const sp = await searchParams;
  const ids = [...new Set([...(sp.ids ?? "").split(","), sp.add ?? ""].map((s) => s.trim()).filter(Boolean))].slice(0, MAX);
  const [details, all] = await Promise.all([Promise.all(ids.map((id) => getTalentDetail(id, agency.orgId))), listTalent()]);
  const cols: Col[] = details.filter((t): t is TalentDetail => !!t).map((t) => ({ t, a: analyse(insightInput(t)) }));
  const others = all.filter((r) => !ids.includes(r.id)).sort((a, b) => a.name.localeCompare(b.name));
  const href = (list: string[]) => (list.length ? `/crm/talent/compare?ids=${list.join(",")}` : "/crm/talent/compare");
  const groups = [...new Set(ROWS.map((r) => r.group))];
  const scoreBest = Math.max(...cols.map((c) => c.a.score.total));

  return (
    <>
      <PageHeader title="Compare creators" subtitle={`Side by side, up to ${MAX}. The best value in each row is highlighted.`} back={{ href: "/crm/talent", label: "Talent" }} />

      {cols.length < MAX && (
        <form action="/crm/talent/compare" className="card mb-5 flex flex-wrap items-center gap-2 p-3">
          <input type="hidden" name="ids" value={ids.join(",")} />
          <label htmlFor="add" className="pl-2 text-[13px] font-medium text-ink-2">Add a creator</label>
          <select id="add" name="add" required defaultValue="" className="input h-10 min-w-0 flex-1 rounded-full text-[14px] sm:max-w-[360px]">
            <option value="" disabled>Choose…</option>
            {others.map((r) => <option key={r.id} value={r.id}>{r.name}{r.handle ? ` (@${r.handle})` : ""} · {km(r.followers)}</option>)}
          </select>
          <button className="btn-primary btn-sm"><Plus className="h-4 w-4" /> Add</button>
          <span className="ml-auto pr-2 text-[12.5px] text-mute">Tip: select creators in Talent and press Compare.</span>
        </form>
      )}

      {cols.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[20px] border border-dashed border-line-2 bg-surface/60 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-cobalt-50 text-cobalt"><Columns3 className="h-5 w-5" /></span>
          <div className="font-display text-[17px] font-semibold">Pick creators to compare</div>
          <p className="max-w-sm text-[14px] text-mute">Add up to four creators above, or tick them in the Talent table and press Compare.</p>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full border-separate border-spacing-0 text-[13.5px]" style={{ minWidth: 220 + cols.length * 210 }}>
            <thead>
              <tr className="[&>th]:border-b [&>th]:border-line [&>th]:p-4 [&>th]:align-top">
                <th className="sticky left-0 z-10 w-[200px] bg-surface text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Creator</th>
                {cols.map(({ t, a }) => (
                  <th key={t.row.id} className="text-left font-normal">
                    <div className="flex items-start gap-3">
                      <Avatar name={t.row.name} hue={t.row.hue} size={40} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/crm/talent/${t.row.id}`} className="flex items-center gap-1 truncate text-[14.5px] font-semibold text-ink hover:text-cobalt-700">{t.row.name}{t.row.verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-cobalt" />}</Link>
                        <div className="truncate text-[12px] text-mute">{t.row.handle ? `@${t.row.handle}` : "—"} · {t.row.city ?? "—"}</div>
                        <div className="mt-1.5"><RankBadge rank={t.row.rank} /></div>
                      </div>
                      <Link href={href(ids.filter((i) => i !== t.row.id))} aria-label={`Remove ${t.row.name}`} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-faint hover:bg-canvas-2 hover:text-ink"><X className="h-3.5 w-3.5" /></Link>
                    </div>
                    <div className={clsx("mt-3 flex items-center gap-3 rounded-[14px] p-2", a.score.total === scoreBest && cols.length > 1 ? "bg-cobalt-50" : "bg-canvas")}>
                      <ScoreRing value={a.score.total} size={56} stroke={6} />
                      <div className="text-[12px] text-mute"><div className="font-semibold text-ink">Vigor score</div>{a.score.grade.label}</div>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g}>
                <tr><td colSpan={cols.length + 1} className="sticky left-0 bg-canvas-2/70 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{g}</td></tr>
                {ROWS.filter((r) => r.group === g).map((row) => {
                  const vals = cols.map((c) => row.get(c));
                  const nums = vals.filter((v): v is number => v != null);
                  const best = row.best && nums.length > 1 ? (row.best === "high" ? Math.max(...nums) : Math.min(...nums)) : null;
                  return (
                    <tr key={row.label} className="[&>td]:border-b [&>td]:border-line [&>td]:px-4 [&>td]:py-3">
                      <td className="sticky left-0 z-10 bg-surface text-[13px] text-mute">{row.label}</td>
                      {cols.map((c, i) => (
                        <td key={c.t.row.id} className={clsx("font-semibold tabular-nums", best != null && vals[i] === best ? "text-ok" : "text-ink")}>
                          {best != null && vals[i] === best && <span className="mr-1.5 inline-block h-1.5 w-1.5 -translate-y-0.5 rounded-full bg-ok" aria-label="Best" />}
                          {row.show(c)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </>
  );
}
