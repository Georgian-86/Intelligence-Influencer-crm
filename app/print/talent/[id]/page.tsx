import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { clsx } from "clsx";
import { BadgeCheck, Mail, MapPin, Phone } from "lucide-react";
import { Avatar, MediaTile, km } from "@/components/kit";
import { Logo } from "@/components/ui";
import { AreaChart, BarList } from "@/components/crm/charts";
import { shortDate } from "@/components/crm/format";
import { BenchmarkBar, Checks, ScoreBreakdown, ScoreRing, SourceBadge } from "@/components/crm/profile/score";
import { highlights } from "@/components/crm/profile/sections";
import { PrintBar } from "@/components/crm/profile/print-bar";
import { requireAgency } from "@/lib/session";
import { analyse } from "@/lib/insights";
import { crmNow, getTalentDetail, insightInput } from "@/app/crm/_lib/data";

export const metadata: Metadata = { title: "Creator media kit", robots: { index: false, follow: false } };

const pct = (n: number | null | undefined, d = 1) => (n == null ? "—" : `${n.toFixed(d)}%`);

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("break-inside-avoid rounded-[16px] border border-line p-5", className)}>
      <h2 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-mute">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Printable media kit for one creator (Download PDF on the profile). Contact details and fees are
 * left out unless asked for, so the PDF can go straight to a brand.
 */
export default async function MediaKit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const agency = await requireAgency();
  const { id } = await params;
  const sp = await searchParams;
  const t = await getTalentDetail(id, agency.orgId);
  if (!t) notFound();
  const showContact = sp.contact === "1";
  const showCost = sp.cost === "1";
  const a = analyse(insightInput(t));
  const h = highlights(t, a);
  const r = t.row;
  const e = a.engagement;
  const g = a.growth;
  const link = (k: "contact" | "cost", on: boolean) => {
    const p = new URLSearchParams({ ...(showContact ? { contact: "1" } : {}), ...(showCost ? { cost: "1" } : {}), auto: "0" });
    if (on) p.set(k, "1"); else p.delete(k);
    return `/print/talent/${id}?${p}`;
  };

  return (
    <div className="min-h-dvh bg-canvas print:bg-white">
      <PrintBar auto={sp.auto !== "0"}>
        <Link href={link("contact", !showContact)} className="chip">{showContact ? "✓ " : ""}Include contact</Link>
        <Link href={link("cost", !showCost)} className="chip">{showCost ? "✓ " : ""}Include fees</Link>
        <Link href={`/crm/talent/${id}`} className="btn-ghost btn-sm">Back to profile</Link>
      </PrintBar>

      <main id="main" className="mx-auto max-w-[860px] space-y-4 bg-white p-8 print:max-w-none print:p-0 [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
        <header className="flex items-start justify-between gap-6 border-b border-line pb-5">
          <div className="flex items-start gap-4">
            <Avatar name={r.name} hue={r.hue} size={72} />
            <div>
              <h1 className="flex items-center gap-2 font-display text-[28px] font-semibold tracking-[-0.035em]">{r.name}{r.verified && <BadgeCheck className="h-6 w-6 text-cobalt" />}</h1>
              <div className="mt-1 flex flex-wrap gap-x-3 text-[13px] text-mute">
                {r.handle && <span>@{r.handle}</span>}
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{r.city ?? "—"}</span>
                {r.college && <span>{r.college}</span>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">{r.categories.map((c) => <span key={c} className="chip">{c}</span>)}</div>
              {showContact && t.contact && (
                <div className="mt-2 flex flex-wrap gap-x-4 text-[12.5px] text-ink-2">
                  {t.contact.phone && <span className="inline-flex items-center gap-1"><Phone className="h-3.5 w-3.5" />{t.contact.phone}</span>}
                  {t.contact.email && <span className="inline-flex items-center gap-1"><Mail className="h-3.5 w-3.5" />{t.contact.email}</span>}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <Logo />
            <ScoreRing value={a.score.total} size={84} stroke={8} />
          </div>
        </header>

        <div className="grid grid-cols-4 gap-3">
          {[
            ["Followers", km(r.followers), g?.monthly != null ? `${g.monthly >= 0 ? "+" : ""}${g.monthly.toFixed(1)}% in 4 weeks` : ""],
            ["Engagement", pct(e.er, 2), e.vsBench != null ? `Tier median ${e.bench.median}%` : ""],
            ["Avg views", km(e.avgViews), e.viewRate != null ? `${e.viewRate.toFixed(0)}% of followers` : ""],
            showCost ? ["Fee per post", a.cost.rate ? `₹${a.cost.rate.toLocaleString("en-IN")}` : a.cost.estimate ? `₹${km(a.cost.estimate.low)}–${km(a.cost.estimate.high)}` : "—", a.cost.basis === "quoted" ? "Quoted" : "Estimate"]
              : ["Audience quality", a.authenticity.score != null ? `${a.authenticity.score}/100` : "—", a.authenticity.label],
          ].map(([l, v, s]) => (
            <div key={l} className="break-inside-avoid rounded-[14px] border border-line p-3.5">
              <div className="text-[11.5px] text-mute">{l}</div>
              <div className="font-display text-[22px] font-semibold tabular-nums tracking-[-0.03em]">{v}</div>
              <div className="text-[11.5px] text-mute">{s}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Section title="Vigor score">
            <ScoreBreakdown parts={a.score.parts} />
          </Section>
          <Section title="Highlights">
            <ul className="space-y-2 text-[13px] text-ink-2">
              {[...h.good, ...h.watch.map((w) => `Note: ${w}`)].map((x) => <li key={x} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cobalt" />{x}</li>)}
              {h.good.length + h.watch.length === 0 && <li className="text-mute">Not enough data yet.</li>}
            </ul>
          </Section>
        </div>

        {e.er != null && (
          <Section title={`Engagement vs ${e.bench.tier.label} creators`}>
            <BenchmarkBar value={e.er} low={e.bench.low} median={e.bench.median} high={e.bench.high} format={(n) => `${n.toFixed(1)}%`} caption="Shaded band: typical range for this follower tier in India. Line: median." />
          </Section>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Section title="Audience">
            {t.audience ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2"><SourceBadge kind={t.audience.source} />{t.audience.source === "estimated" && t.audience.sample ? <span className="text-[11.5px] text-mute">{t.audience.sample} sampled followers</span> : null}</div>
                <div className="flex gap-6 text-[13px]"><span>Women <strong className="tabular-nums">{t.audience.female}%</strong></span><span>Aged 18–24 <strong className="tabular-nums">{t.audience.age_18_24}%</strong></span></div>
                <BarList items={t.audience.top_cities.map((c) => ({ label: c.city, value: c.pct }))} format={(n) => `${n}%`} />
              </div>
            ) : <p className="text-[13px] text-mute">Not available yet.</p>}
          </Section>
          <Section title="Content categories">
            <BarList items={a.categories.list.slice(0, 5).map((c) => ({ label: c.label, value: Math.round(c.pct) }))} format={(n) => `${n}%`} />
          </Section>
        </div>

        {r.growth.length > 1 && (
          <Section title="Follower growth">
            <AreaChart data={r.growth} labels={t.growthDates.map((d) => shortDate(d))} format={km} label="Followers by week" height={150} />
          </Section>
        )}

        <div className="grid grid-cols-2 gap-4">
          <Section title="Format performance">
            <table className="w-full text-[13px] [&_td]:py-1.5">
              <tbody className="divide-y divide-line">
                {a.formats.list.map((f) => <tr key={f.label}><td className="font-medium">{f.label}</td><td className="text-right tabular-nums text-mute">{f.share}% of posts</td><td className="text-right font-semibold tabular-nums">{pct(f.er)}</td></tr>)}
              </tbody>
            </table>
            {a.brands.list.length > 0 && <p className="mt-3 text-[12.5px] text-mute">Brands tagged recently: {a.brands.list.slice(0, 6).map((b) => `@${b.handle}`).join(", ")}</p>}
          </Section>
          <Section title="Audience quality checks">
            <Checks items={a.authenticity.checks.slice(0, 4)} />
          </Section>
        </div>

        {t.content.length > 0 && (
          <Section title="Recent posts">
            <ul className="grid grid-cols-6 gap-2">
              {t.content.slice(0, 6).map((p) => (
                <li key={p.id}>
                  {p.thumb
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.thumb} alt="" referrerPolicy="no-referrer" className="aspect-[4/5] w-full rounded-[10px] object-cover" />
                    : <MediaTile hue={p.hue} type={p.type} className="rounded-[10px]" />}
                  <div className="mt-1 text-[10.5px] tabular-nums text-mute">{km(p.views ?? p.likes)} {p.views ? "views" : "likes"}</div>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <footer className="flex justify-between border-t border-line pt-3 text-[11px] text-mute">
          <span>Prepared by {agency.orgName} · {shortDate(new Date(crmNow()).toISOString())}</span>
          <span>Measured numbers come from Instagram; benchmarks and anything marked Estimated are modelled.</span>
        </footer>
      </main>
    </div>
  );
}
