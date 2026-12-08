/**
 * Creator profile tab bodies: Overview, Engagement, Content, Audience, Growth, Brands.
 * Server components. Each takes the loaded profile and its computed analysis.
 */
import Link from "next/link";
import { clsx } from "clsx";
import { ArrowUpRight, BadgeCheck, Heart, Lightbulb, MessageCircle, Megaphone, TrendingDown, TrendingUp, Users } from "lucide-react";
import { Avatar, MediaTile, Panel, km } from "@/components/kit";
import { AreaChart, BarList, ColumnChart } from "@/components/crm/charts";
import { StagePill } from "@/components/crm/ui";
import { shortDate } from "@/components/crm/format";
import type { TalentDetail } from "@/app/crm/_lib/data";
import type { TalentRow } from "@/components/crm/types";
import { formatLabel, quickScore, type Analysis } from "@/lib/insights";
import { BenchmarkBar, Checks, ScoreBreakdown, ScorePill, SourceBadge, Stat } from "./score";

const pct = (n: number | null | undefined, d = 1) => (n == null ? "—" : `${n.toFixed(d)}%`);
const rupees = (n: number | null | undefined) => (n == null ? "—" : `₹${Math.round(n).toLocaleString("en-IN")}`);
const rupeesK = (n: number) => (n >= 1000 ? `₹${(n / 1000).toFixed(n % 1000 ? 1 : 0)}K` : `₹${n}`);

/* ------------------------------------------------------------------ */
/* Highlights: plain-language strengths and watch-outs                 */
/* ------------------------------------------------------------------ */
export function highlights(t: TalentDetail, a: Analysis) {
  const good: string[] = [];
  const watch: string[] = [];
  const e = a.engagement;
  if (e.vsBench != null && e.vsBench >= 1.25) good.push(`Engagement is ${(e.vsBench).toFixed(1)}× the typical ${e.bench.tier.label.split(" ")[0]} creator.`);
  if (e.vsBench != null && e.vsBench < 0.6) watch.push(`Engagement is well below the ${e.bench.median}% typical for this size.`);
  if (e.viewRate != null && e.viewRate >= 100) good.push(`Reels average ${km(e.avgViews)} views, more than the follower count.`);
  if (a.formats.best) good.push(`${a.formats.best.label} perform best, at ${pct(a.formats.best.er)} engagement.`);
  if (a.growth && (a.growth.monthly ?? 0) >= 3) good.push(`Growing fast: +${a.growth.monthly!.toFixed(1)}% followers in 4 weeks.`);
  if (a.growth?.spikes.length) watch.push(`Follower count jumped suddenly in ${a.growth.spikes.length} week${a.growth.spikes.length > 1 ? "s" : ""}.`);
  if (a.brands.paidEr != null && a.brands.organicEr != null && a.brands.paidEr >= a.brands.organicEr * 0.9) good.push("Paid posts hold engagement as well as organic ones.");
  if (a.brands.paidEr != null && a.brands.organicEr != null && a.brands.paidEr < a.brands.organicEr * 0.7) watch.push("Paid posts get noticeably less engagement than organic ones.");
  if (a.brands.paidShare >= 40) watch.push(`${a.brands.paidShare}% of recent posts are paid, so the feed is ad-heavy.`);
  if (t.reliability != null && t.reliability >= 90) good.push(`Reliability ${t.reliability}/100: delivers on time.`);
  if (t.audience?.source === "verified") good.push("Audience data comes from the creator's own Instagram insights.");
  return { good: good.slice(0, 4), watch: watch.slice(0, 3) };
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */
export function OverviewTab({ t, a, similar, base }: { t: TalentDetail; a: Analysis; similar: TalentRow[]; base: string }) {
  const h = highlights(t, a);
  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Vigor score breakdown" subtitle="What the score is made of. Track record uses our own campaign data.">
          <ScoreBreakdown parts={a.score.parts} />
        </Panel>
        <Panel title="At a glance" subtitle="Written from the numbers on this page">
          {h.good.length + h.watch.length === 0 ? <p className="text-[13px] text-mute">Not enough data yet. Insights appear once posts and weekly snapshots sync.</p> : (
            <div className="space-y-4">
              {h.good.length > 0 && (
                <ul className="space-y-2.5">
                  {h.good.map((g) => <li key={g} className="flex gap-2.5 text-[13.5px] text-ink-2"><TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-ok" />{g}</li>)}
                </ul>
              )}
              {h.watch.length > 0 && (
                <div className="rounded-[14px] bg-warn-bg/60 p-3">
                  <div className="mb-1.5 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-warn">Watch out</div>
                  <ul className="space-y-1.5">{h.watch.map((w) => <li key={w} className="flex gap-2 text-[13px] text-ink-2"><TrendingDown className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warn" />{w}</li>)}</ul>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Content categories" subtitle={`Read from the last ${a.categories.sample} posts and the creator's own niches`} action={<Link href={`${base}?tab=content`} className="whitespace-nowrap text-[12.5px] font-semibold text-cobalt hover:text-cobalt-700">Content →</Link>}>
          <Categories a={a} />
        </Panel>
        <Panel title="Audience snapshot" subtitle={t.audience ? undefined : "Not available yet"} action={<Link href={`${base}?tab=audience`} className="whitespace-nowrap text-[12.5px] font-semibold text-cobalt hover:text-cobalt-700">Audience →</Link>}>
          <AudienceSummary t={t} />
        </Panel>
      </div>

      <Panel title="Recent content" subtitle={t.posts ? `${t.posts.toLocaleString("en-IN")} posts on Instagram` : undefined} action={<Link href={`${base}?tab=content`} className="whitespace-nowrap text-[12.5px] font-semibold text-cobalt hover:text-cobalt-700">All posts →</Link>}>
        <PostGrid t={t} limit={6} cols="grid-cols-3 sm:grid-cols-6" />
      </Panel>

      {similar.length > 0 && (
        <Panel title="Similar creators" subtitle="Same niches, similar size, nearby audience">
          <SimilarList rows={similar} />
        </Panel>
      )}
    </div>
  );
}

export function SimilarList({ rows }: { rows: TalentRow[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {rows.map((r) => (
        <li key={r.id}>
          <Link href={`/crm/talent/${r.id}`} className="flex items-center gap-3 rounded-[14px] border border-line p-3 transition-colors hover:border-cobalt-200 hover:bg-cobalt-50/40">
            <Avatar name={r.name} hue={r.hue} size={38} />
            <span className="min-w-0 flex-1 leading-tight">
              <span className="flex items-center gap-1 truncate text-[13.5px] font-semibold">{r.name}{r.verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-cobalt" />}</span>
              <span className="block truncate text-[12px] text-mute">{km(r.followers)} · {pct(r.er)} ER · {r.city ?? "—"}</span>
            </span>
            <ScorePill value={quickScore(r)} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Categories({ a }: { a: Analysis }) {
  if (!a.categories.list.length) return <p className="text-[13px] text-mute">No categories yet.</p>;
  return <BarList items={a.categories.list.map((c) => ({ label: c.label, value: Math.round(c.pct * 10) / 10, sub: c.declared ? "· declared" : undefined }))} format={(n) => `${n.toFixed(1)}%`} />;
}

/* ------------------------------------------------------------------ */
/* Engagement                                                          */
/* ------------------------------------------------------------------ */
export function EngagementTab({ t, a }: { t: TalentDetail; a: Analysis }) {
  const e = a.engagement;
  const posts = [...e.perPost].reverse(); // oldest → newest, left to right
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Engagement rate" value={pct(e.er, 2)} hint={e.vsBench != null ? `${e.vsBench >= 1 ? "Above" : "Below"} the ${e.bench.median}% tier median` : undefined} tone={e.vsBench != null && e.vsBench >= 1 ? "ok" : undefined} />
        <Stat label="Avg likes" value={km(e.avgLikes)} hint={e.avgComments != null ? `${km(e.avgComments)} avg comments` : undefined} />
        <Stat label="Avg views" value={km(e.avgViews)} hint={e.viewRate != null ? `${e.viewRate.toFixed(0)}% of followers` : undefined} />
        <Stat label="Consistency" value={e.consistency != null ? `${e.consistency}/100` : "—"} hint="How evenly posts perform" />
      </div>

      {e.er != null && (
        <Panel title="Against similar-sized creators" subtitle={`${e.bench.tier.label} on Instagram in India`} action={<SourceBadge kind="benchmark">Industry range</SourceBadge>}>
          <BenchmarkBar value={e.er} low={e.bench.low} median={e.bench.median} high={e.bench.high} format={(n) => `${n.toFixed(1)}%`}
            caption={`Shaded band is the typical range; the line is the median. ${t.row.name.split(" ")[0]} sits at ${e.er.toFixed(2)}%.`} />
        </Panel>
      )}

      <Panel title="Engagement by post" subtitle={posts.length ? `Likes + comments as a share of followers, last ${posts.length} posts, oldest first` : undefined}>
        {posts.length ? <ColumnChart data={posts.map((p) => Math.round(p.er * 100) / 100)} labels={posts.map((p) => (p.postedAt ? shortDate(p.postedAt) : formatLabel(p.type).slice(0, 1)))} format={(n) => `${n.toFixed(2)}%`} highlightLast={false} /> : <p className="text-[13px] text-mute">No posts synced yet.</p>}
      </Panel>

      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="By format" subtitle="Which kind of post lands best">
          <FormatTable a={a} />
        </Panel>
        <Panel title="Paid vs organic" subtitle="Posts tagged #ad, #collab or paid partnership">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Organic ER" value={pct(a.brands.organicEr)} />
            <Stat label="Paid ER" value={pct(a.brands.paidEr)} hint={a.brands.paidEr == null ? "No paid posts in the sample" : undefined} />
          </div>
          <p className="mt-3 text-[12.5px] text-mute">{a.brands.paidShare}% of recent posts are paid. {e.commentRatio != null && `${e.commentRatio.toFixed(1)} comments per 100 likes overall.`}</p>
        </Panel>
      </div>
    </div>
  );
}

function FormatTable({ a }: { a: Analysis }) {
  if (!a.formats.list.length) return <p className="text-[13px] text-mute">No posts synced yet.</p>;
  return (
    <table className="w-full text-[13.5px] [&_td]:py-2 [&_th]:pb-2 [&_th]:text-left [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.08em] [&_th]:text-mute">
      <thead><tr><th>Format</th><th className="!text-right">Share</th><th className="!text-right">ER</th><th className="!text-right">Avg views</th></tr></thead>
      <tbody className="divide-y divide-line">
        {a.formats.list.map((f) => (
          <tr key={f.label}>
            <td className="font-medium">{f.label}{a.formats.best?.label === f.label && <span className="ml-2 rounded-full bg-ok-bg px-1.5 py-0.5 text-[10.5px] font-bold uppercase text-ok">Best</span>}</td>
            <td className="text-right tabular-nums text-ink-2">{f.share}%</td>
            <td className="text-right font-semibold tabular-nums">{pct(f.er)}</td>
            <td className="text-right tabular-nums text-ink-2">{km(f.avgViews)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */
export function ContentTab({ t, a, sort, base }: { t: TalentDetail; a: Analysis; sort: string; base: string }) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Posts on Instagram" value={km(t.posts)} />
        <Stat label="Posting rhythm" value={a.cadence ? `${a.cadence.perWeek.toFixed(1)}/wk` : "—"} hint={a.cadence ? `Last post ${shortDate(a.cadence.last)}` : undefined} />
        <Stat label="Main format" value={a.formats.list[0]?.label ?? "—"} hint={a.formats.list[0] ? `${a.formats.list[0].share}% of posts` : undefined} />
        <Stat label="Paid posts" value={`${a.brands.paidShare}%`} hint="Of recent posts" />
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Content categories" subtitle={`${a.categories.tagged} of ${a.categories.sample} recent posts matched a theme`}><Categories a={a} /></Panel>
        <Panel title="Top hashtags" subtitle="Most used in recent captions">
          {a.hashtags.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {a.hashtags.map((h) => <li key={h.tag} className="chip">#{h.tag}<span className="text-mute">{h.n}</span></li>)}
            </ul>
          ) : <p className="text-[13px] text-mute">No hashtags in recent captions.</p>}
        </Panel>
      </div>
      <Panel title="Posts" subtitle="Tap a post to open it on Instagram" action={
        <nav className="flex rounded-full border border-line bg-canvas-2/70 p-0.5 text-[12.5px] font-medium" aria-label="Sort posts">
          {[["recent", "Recent"], ["top", "Top engagement"], ["views", "Most viewed"]].map(([k, l]) => (
            <Link key={k} href={`${base}?tab=content&sort=${k}`} scroll={false} aria-current={sort === k ? "page" : undefined}
              className={clsx("rounded-full px-3 py-1", sort === k ? "bg-surface text-ink shadow-xs" : "text-mute hover:text-ink")}>{l}</Link>
          ))}
        </nav>
      }>
        <PostGrid t={t} sort={sort} cols="grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" detail />
      </Panel>
    </div>
  );
}

export function PostGrid({ t, limit, sort = "recent", cols, detail = false }: { t: TalentDetail; limit?: number; sort?: string; cols: string; detail?: boolean }) {
  if (!t.content.length) return <p className="text-[13px] text-mute">No posts synced yet.</p>;
  const f = t.row.followers ?? 0;
  const eng = (p: TalentDetail["content"][number]) => (p.likes ?? 0) + (p.comments ?? 0);
  const posts = [...t.content].sort((x, y) => (sort === "top" ? eng(y) - eng(x) : sort === "views" ? (y.views ?? 0) - (x.views ?? 0) : 0)).slice(0, limit);
  return (
    <ul className={clsx("grid gap-2 sm:gap-3", cols)}>
      {posts.map((p) => (
        <li key={p.id} className="min-w-0">
          <a href={p.url ?? t.igUrl ?? "#"} target="_blank" rel="noreferrer" className="block" title={p.caption ?? undefined}>
            {p.thumb
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={p.thumb} alt="" referrerPolicy="no-referrer" className="aspect-[4/5] w-full rounded-[14px] object-cover" />
              : <MediaTile hue={p.hue} type={p.type} views={p.views ?? undefined} />}
          </a>
          <div className="mt-1.5 flex flex-wrap gap-x-2 text-[11.5px] tabular-nums text-mute">
            <span className="inline-flex items-center gap-1"><Heart className="h-3 w-3" />{km(p.likes)}</span>
            <span className="inline-flex items-center gap-1"><MessageCircle className="h-3 w-3" />{km(p.comments)}</span>
            {detail && f > 0 && <span className="ml-auto font-semibold text-ink-2">{((eng(p) / f) * 100).toFixed(1)}%</span>}
          </div>
          {detail && p.caption && <p className="mt-1 line-clamp-2 text-[12px] text-ink-2">{p.caption}</p>}
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Audience                                                            */
/* ------------------------------------------------------------------ */
function AudienceSummary({ t }: { t: TalentDetail }) {
  if (!t.audience) return <p className="text-[13px] text-mute">Audience splits appear when the creator connects Instagram insights, or once an estimate is ready.</p>;
  const au = t.audience;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2"><SourceBadge kind={au.source} />{au.source === "estimated" && au.sample ? <span className="text-[12px] text-mute">from {au.sample.toLocaleString("en-IN")} sampled followers</span> : au.source === "verified" ? <span className="text-[12px] text-mute">from the creator&rsquo;s own Instagram insights</span> : null}</div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-[12px] bg-canvas px-3 py-2.5"><div className="text-[11.5px] text-mute">Aged 18–24</div><div className="font-display text-[20px] font-semibold tabular-nums">{au.age_18_24}%</div></div>
        <div className="rounded-[12px] bg-canvas px-3 py-2.5"><div className="text-[11.5px] text-mute">Women</div><div className="font-display text-[20px] font-semibold tabular-nums">{au.female}%</div></div>
      </div>
      <BarList items={au.top_cities.slice(0, 3).map((c) => ({ label: c.city, value: c.pct }))} format={(n) => `${n}%`} />
    </div>
  );
}

export function AudienceTab({ t }: { t: TalentDetail }) {
  const au = t.audience;
  if (!au) {
    return (
      <Panel>
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-cobalt-50 text-cobalt"><Users className="h-5 w-5" /></span>
          <div className="font-display text-[17px] font-semibold">No audience data yet</div>
          <p className="max-w-md text-[13.5px] text-mute">When {t.row.name.split(" ")[0]} connects Instagram, we show their real audience, marked Verified. Until then an estimate appears here, marked Estimated, with the sample it came from.</p>
        </div>
      </Panel>
    );
  }
  const male = Math.max(0, 100 - au.female);
  return (
    <div className="space-y-6">
      <div className={clsx("flex flex-wrap items-center gap-3 rounded-[16px] border px-4 py-3", au.source === "verified" ? "border-ok/25 bg-ok-bg/50" : "border-warn/25 bg-warn-bg/50")}>
        <SourceBadge kind={au.source} />
        <p className="text-[13px] text-ink-2">
          {au.source === "verified"
            ? "Measured: these splits come from the creator's own Instagram insights, which they authorised."
            : `Estimated from a sample of public followers${au.sample ? ` (${au.sample.toLocaleString("en-IN")} profiles)` : ""}. Treat the splits as a guide, not a measurement.`}
        </p>
      </div>
      <div className="grid gap-6 md:grid-cols-2">
        <Panel title="Gender">
          <div className="flex h-3 overflow-hidden rounded-full bg-canvas-2">
            <span className="h-full bg-cobalt" style={{ width: `${au.female}%` }} />
            <span className="h-full bg-cobalt-200" style={{ width: `${male}%` }} />
          </div>
          <div className="mt-3 flex justify-between text-[13px]">
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-cobalt" />Women <strong className="tabular-nums">{au.female}%</strong></span>
            <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-cobalt-200" />Men <strong className="tabular-nums">{male}%</strong></span>
          </div>
        </Panel>
        <Panel title="Age">
          <div className="flex items-end gap-4">
            <div className="font-display text-[40px] font-semibold leading-none tabular-nums tracking-[-0.04em]">{au.age_18_24}%</div>
            <p className="pb-1 text-[13px] text-mute">of the audience is aged 18–24{au.age_18_24 >= 55 ? ", a strong fit for campus and Gen Z briefs" : ""}.</p>
          </div>
        </Panel>
      </div>
      <Panel title="Top cities" subtitle="Share of audience">
        <BarList items={au.top_cities.map((c) => ({ label: c.city, value: c.pct }))} format={(n) => `${n}%`} />
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Growth                                                              */
/* ------------------------------------------------------------------ */
export function GrowthTab({ t, a, refresh }: { t: TalentDetail; a: Analysis; refresh?: React.ReactNode }) {
  const g = a.growth;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Followers" value={km(t.row.followers)} />
        <Stat label="Last 4 weeks" value={g?.monthly != null ? `${g.monthly >= 0 ? "+" : ""}${g.monthly.toFixed(1)}%` : "—"} tone={g?.monthly != null && g.monthly > 0 ? "ok" : undefined} />
        <Stat label="Avg weekly gain" value={g ? `${g.avgWeekly >= 0 ? "+" : ""}${km(Math.round(g.avgWeekly))}` : "—"} />
        <Stat label="Weeks tracked" value={g ? g.weeks + 1 : "—"} hint={g?.lost ? `${g.lost} week${g.lost > 1 ? "s" : ""} lost followers` : undefined} />
      </div>
      <Panel title="Follower growth" subtitle="Weekly snapshots" action={refresh}>
        {t.row.growth.length > 1
          ? <AreaChart data={t.row.growth} labels={t.growthDates.map((d) => shortDate(d))} format={km} label="Followers by week" height={220} />
          : <p className="text-[13px] text-mute">Growth appears after two weekly snapshots. We snapshot every creator once a week.</p>}
      </Panel>
      <Panel title="Audience quality" subtitle="Checks for bought followers and inflated engagement" action={a.authenticity.score != null ? <span className="text-[13px] font-semibold tabular-nums">{a.authenticity.score}/100 · {a.authenticity.label}</span> : undefined}>
        <Checks items={a.authenticity.checks} />
      </Panel>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Brands                                                              */
/* ------------------------------------------------------------------ */
export function BrandsTab({ t, a }: { t: TalentDetail; a: Analysis }) {
  const b = a.brands;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Brands tagged" value={b.list.length} hint="In recent posts" />
        <Stat label="Paid posts" value={`${b.paidShare}%`} />
        <Stat label="Campaigns with us" value={t.history.length} />
        <Stat label="Cost per post" value={a.cost.rate ? rupeesK(a.cost.rate) : a.cost.estimate ? `${rupeesK(a.cost.estimate.low)}–${rupeesK(a.cost.estimate.high)}` : "—"} hint={a.cost.basis === "quoted" ? "Creator's quoted rate" : "Market estimate"} />
      </div>
      <Panel title="Brands in recent posts" subtitle="Accounts tagged in captions. Paid means the post carried #ad, #collab or a paid-partnership label." bodyClass="px-0 pb-0">
        {b.list.length === 0 ? <p className="px-5 pb-5 text-[13px] text-mute">No brand tags in the recent posts we hold.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-[13.5px] [&_td]:border-t [&_td]:border-line [&_td]:px-5 [&_td]:py-3 [&_th]:bg-canvas-2/70 [&_th]:px-5 [&_th]:py-2 [&_th]:text-left [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.08em] [&_th]:text-mute">
              <thead><tr><th>Brand</th><th className="!text-right">Posts</th><th>Type</th><th className="!text-right">ER on these</th><th className="!text-right">Last</th></tr></thead>
              <tbody>
                {b.list.map((x) => (
                  <tr key={x.handle}>
                    <td><a href={`https://instagram.com/${x.handle}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold hover:text-cobalt">@{x.handle}<ArrowUpRight className="h-3 w-3 text-faint" /></a></td>
                    <td className="text-right tabular-nums">{x.posts}</td>
                    <td>{x.sponsored ? <span className="chip !h-6 !text-[11.5px]"><Megaphone className="h-3 w-3" />Paid</span> : <span className="text-[12.5px] text-mute">Mention</span>}</td>
                    <td className="text-right tabular-nums">{pct(x.avgEr)}</td>
                    <td className="text-right tabular-nums text-mute">{x.last ? shortDate(x.last) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      <CampaignHistory t={t} />
      <Panel title="Cost and value" subtitle={a.cost.basis === "quoted" ? "From the creator's quoted rate" : "From typical Indian market rates for this follower tier"} action={<SourceBadge kind={a.cost.basis === "quoted" ? "verified" : "estimated"}>{a.cost.basis === "quoted" ? "Quoted" : "Estimated"}</SourceBadge>}>
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Per post" value={a.cost.rate ? rupees(a.cost.rate) : a.cost.estimate ? `${rupeesK(a.cost.estimate.low)}–${rupeesK(a.cost.estimate.high)}` : "—"} />
          <Stat label="Per 1K views" value={a.cost.cpv != null ? rupees(a.cost.cpv) : "—"} />
          <Stat label="Per engagement" value={a.cost.cpe != null ? `₹${a.cost.cpe.toFixed(2)}` : "—"} />
        </div>
      </Panel>
    </div>
  );
}

export function CampaignHistory({ t }: { t: TalentDetail }) {
  return (
    <Panel title="Campaigns with us" subtitle="Briefs this creator has been on with your agency" bodyClass="px-0 pb-0">
      {t.history.length === 0 ? <p className="flex items-center gap-2 px-5 pb-5 text-[13px] text-mute"><Lightbulb className="h-4 w-4" />Not in any of your briefs yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13.5px] [&_td]:border-t [&_td]:border-line [&_td]:px-5 [&_td]:py-3 [&_th]:bg-canvas-2/70 [&_th]:px-5 [&_th]:py-2 [&_th]:text-left [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.08em] [&_th]:text-mute">
            <thead><tr><th>Brief</th><th>Stage</th><th className="!text-right">Fee</th><th className="!text-right">Updated</th></tr></thead>
            <tbody>
              {t.history.map((h) => (
                <tr key={h.id}>
                  <td><Link href={`/crm/briefs/${h.briefId}`} className="font-semibold hover:text-cobalt-700">{h.brief}</Link><div className="text-[12px] text-mute">{h.campaign}</div></td>
                  <td><StagePill stage={h.stage} /></td>
                  <td className="text-right tabular-nums">{h.agreed ? `₹${h.agreed.toLocaleString("en-IN")}` : <span className="text-mute">quoted ₹{(h.quoted ?? 0).toLocaleString("en-IN")}</span>}</td>
                  <td className="text-right tabular-nums text-mute">{shortDate(h.at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
