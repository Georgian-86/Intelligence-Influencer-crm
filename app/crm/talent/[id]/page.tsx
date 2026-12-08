import Link from "next/link";
import { notFound } from "next/navigation";
import { clsx } from "clsx";
import { BadgeCheck, Columns3, Download, Lock, Mail, MapPin, Phone, RefreshCw, Star } from "lucide-react";
import { Avatar, Panel, km } from "@/components/kit";
import { InstagramIcon, WhatsAppIcon } from "@/components/brand/icons";
import { NotesPanel } from "@/components/crm/notes-panel";
import { RankBadge } from "@/components/crm/ui";
import { ago } from "@/components/crm/format";
import { ScoreRing, SourceBadge } from "@/components/crm/profile/score";
import { AudienceTab, BrandsTab, ContentTab, EngagementTab, GrowthTab, OverviewTab } from "@/components/crm/profile/sections";
import { AddToList, FavouriteButton } from "@/components/crm/profile/list-controls";
import { can, requireAgency } from "@/lib/session";
import { isDemo } from "@/lib/demo";
import { analyse } from "@/lib/insights";
import { inviteTalent, refreshInstagram } from "../../actions";
import { audienceKind, crmNow, getTalentDetail, insightInput, listOpenBriefs, similarTalent } from "../../_lib/data";
import { getLists } from "../../_lib/lists";

const WA_TEMPLATES = [
  { label: "Send brief", text: (n: string) => `Hi ${n}! Vigor here 👋 We have a paid brief that fits your content. Can I share details?` },
  { label: "Ask rate card", text: (n: string) => `Hi ${n}, could you share your current rate card for Reels + Stories?` },
  { label: "Request draft", text: (n: string) => `Hi ${n}, gentle reminder, please upload your draft to the review link today 🙏` },
  { label: "Payment update", text: (n: string) => `Hi ${n}, your payment has been processed and should reflect in 2–3 working days.` },
];

const TABS = [
  ["overview", "Overview"], ["engagement", "Engagement"], ["content", "Content"], ["audience", "Audience"], ["growth", "Growth"], ["brands", "Brands"],
] as const;
type Tab = (typeof TABS)[number][0];

export default async function Creator360({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const agency = await requireAgency();
  const { id } = await params;
  const sp = await searchParams;
  const [t, briefs, lists] = await Promise.all([getTalentDetail(id, agency.orgId), listOpenBriefs(agency.orgId), getLists(agency.orgId)]);
  if (!t) notFound();
  const tab: Tab = (TABS.find(([k]) => k === sp.tab)?.[0] ?? "overview");
  const similar = tab === "overview" ? await similarTalent(t.row) : [];
  const a = analyse(insightInput(t));
  const now = crmNow();
  const demo = isDemo();
  const r = t.row;
  const first = r.name.split(" ")[0];
  const wa = t.contact?.whatsapp?.replace(/\D/g, "");
  const inBriefs = new Set(t.history.map((h) => h.briefId));
  const addable = briefs.filter((b) => !inBriefs.has(b.id));
  const base = `/crm/talent/${id}`;
  const fav = lists.find((l) => l.favourites);
  const myLists = lists.filter((l) => l.ids.includes(r.id));
  const e = a.engagement;
  const g = a.growth;

  const kpis: { label: string; value: string; hint?: string; tone?: "ok" | "warn" }[] = [
    { label: "Followers", value: km(r.followers), hint: g?.monthly != null ? `${g.monthly >= 0 ? "+" : ""}${g.monthly.toFixed(1)}% in 4 weeks` : undefined, tone: g?.monthly != null && g.monthly > 0 ? "ok" : undefined },
    { label: "Engagement", value: e.er != null ? `${e.er.toFixed(2)}%` : "—", hint: e.vsBench != null ? `${e.vsBench >= 1 ? "Above" : "Below"} tier median ${e.bench.median}%` : undefined, tone: e.vsBench != null && e.vsBench >= 1 ? "ok" : undefined },
    { label: "Avg views", value: km(e.avgViews), hint: e.avgLikes != null ? `${km(e.avgLikes)} avg likes` : undefined },
    { label: "Cost per post", value: a.cost.rate ? `₹${a.cost.rate.toLocaleString("en-IN")}` : a.cost.estimate ? `₹${km(a.cost.estimate.low)}–${km(a.cost.estimate.high)}` : "—", hint: a.cost.basis === "quoted" ? (a.cost.cpv ? `₹${Math.round(a.cost.cpv)} per 1K views` : "Quoted") : "Market estimate" },
    { label: "Audience quality", value: a.authenticity.score != null ? `${a.authenticity.score}` : "—", hint: a.authenticity.label, tone: a.authenticity.score != null ? (a.authenticity.score >= 80 ? "ok" : a.authenticity.score < 50 ? "warn" : undefined) : undefined },
  ];

  const refresh = t.lastFetched ? (
    <span className="flex items-center gap-3 text-[12px] text-mute">
      Synced {ago(t.lastFetched, now)} ago
      {t.igId && (
        <form action={refreshInstagram}><input type="hidden" name="account_id" value={t.igId} /><input type="hidden" name="back" value={`${base}?tab=growth`} />
          <button className="inline-flex items-center gap-1 font-semibold text-cobalt hover:text-cobalt-700"><RefreshCw className="h-3 w-3" /> Refresh</button>
        </form>
      )}
    </span>
  ) : undefined;

  return (
    <div className="space-y-5">
      <nav className="flex items-center gap-1.5 text-[13px] font-medium text-mute" aria-label="Breadcrumb">
        <Link href="/crm/talent" className="hover:text-ink">Talent</Link><span aria-hidden>/</span><span className="truncate text-ink-2">{r.name}</span>
      </nav>

      {/* header */}
      <section className="card overflow-hidden">
        <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <span className="relative shrink-0">
              <Avatar name={r.name} hue={r.hue} size={76} />
              <span className={clsx("absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full ring-[3px] ring-surface", r.availability === "available" ? "bg-ok" : r.availability === "busy" ? "bg-warn" : "bg-faint")} title={r.availability} />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="flex flex-wrap items-center gap-2 font-display text-[24px] font-semibold tracking-[-0.035em] sm:text-[28px]">
                {r.name}{r.verified && <BadgeCheck className="h-6 w-6 text-cobalt" aria-label="Verified insights" />}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13.5px] text-mute">
                {r.handle && <a href={t.igUrl ?? "#"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-ink-2 hover:text-cobalt"><InstagramIcon className="h-3.5 w-3.5" />@{r.handle}</a>}
                <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />{r.city ?? "—"}</span>
                {r.college && <span className="truncate">{r.college}</span>}
                {r.rating && <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-gold text-gold" />{r.rating}</span>}
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <RankBadge rank={r.rank} />
                {r.categories.map((c) => <span key={c} className="chip">{c}</span>)}
                {r.event && <span className="chip">Event talent</span>}
                {t.audience && <SourceBadge kind={audienceKind(t.audience)}>{audienceKind(t.audience) === "verified" ? "Verified audience" : "Estimated audience"}</SourceBadge>}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4 border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <ScoreRing value={a.score.total} />
            <div className="max-w-[180px]">
              <div className="text-[12.5px] font-semibold text-ink">Vigor score</div>
              <p className="mt-0.5 text-[12px] leading-snug text-mute">Engagement, reach, growth, audience quality and track record, out of 100.</p>
              <Link href={`${base}?tab=overview#score`} className="mt-1 inline-block text-[12px] font-semibold text-cobalt hover:text-cobalt-700">See breakdown</Link>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line bg-canvas/50 px-5 py-3 sm:px-6">
          <FavouriteButton talentId={r.id} on={!!fav?.ids.includes(r.id)} small />
          <AddToList talentIds={[r.id]} lists={lists.map((l) => ({ id: l.id, name: l.name, favourites: l.favourites, ids: l.ids }))} align="left" small />
          <Link href={`/crm/talent/compare?ids=${r.id}`} className="btn-ghost btn-sm"><Columns3 className="h-3.5 w-3.5" /> Compare</Link>
          <a href={`/print/talent/${r.id}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm"><Download className="h-3.5 w-3.5" /> Download PDF</a>
          <span className="flex-1" />
          {wa && <a href={`https://wa.me/${wa}?text=${encodeURIComponent(WA_TEMPLATES[0].text(first))}`} target="_blank" rel="noreferrer" className="btn-ghost btn-sm"><WhatsAppIcon className="h-3.5 w-3.5 text-[#128C4B]" /> WhatsApp</a>}
          {can(agency, "pipeline.manage") && addable.length > 0 && (
            <form action={inviteTalent} className="flex gap-2">
              <input type="hidden" name="talent_id" value={r.id} /><input type="hidden" name="back" value={base} />
              <label className="sr-only" htmlFor="brief-pick">Brief</label>
              <select id="brief-pick" name="brief_id" required defaultValue={addable[0].id} className="input h-9 w-44 rounded-full !py-0 text-[13px] xl:w-52">
                {addable.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
              </select>
              <button className="btn-primary btn-sm">Add to brief</button>
            </form>
          )}
        </div>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="card p-4">
            <div className="text-[12.5px] font-medium text-mute">{k.label}</div>
            <div className="mt-1 font-display text-[24px] font-semibold tabular-nums tracking-[-0.03em]">{k.value}</div>
            {k.hint && <div className={clsx("mt-0.5 text-[12px]", k.tone === "ok" ? "text-ok" : k.tone === "warn" ? "text-warn" : "text-mute")}>{k.hint}</div>}
          </div>
        ))}
      </div>

      {/* tabs */}
      <nav className="sticky top-0 z-20 -mx-1 flex gap-1 overflow-x-auto border-b border-line bg-canvas/90 px-1 backdrop-blur" aria-label="Profile sections">
        {TABS.map(([k, l]) => {
          const on = k === tab;
          return (
            <Link key={k} href={k === "overview" ? base : `${base}?tab=${k}`} scroll={false} aria-current={on ? "page" : undefined}
              className={clsx("relative inline-flex h-11 shrink-0 items-center px-3 text-[14px] font-medium transition-colors", on ? "text-ink" : "text-mute hover:text-ink")}>
              {l}
              {k === "brands" && a.brands.list.length > 0 && <span className={clsx("ml-1.5 rounded-full px-1.5 text-[11px] font-semibold tabular-nums", on ? "bg-cobalt text-white" : "bg-canvas-2 text-ink-2")}>{a.brands.list.length}</span>}
              {on && <span className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-cobalt" />}
            </Link>
          );
        })}
      </nav>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8" id="score">
          {tab === "overview" && <OverviewTab t={t} a={a} similar={similar} base={base} />}
          {tab === "engagement" && <EngagementTab t={t} a={a} />}
          {tab === "content" && <ContentTab t={t} a={a} sort={sp.sort ?? "recent"} base={base} />}
          {tab === "audience" && <AudienceTab t={t} />}
          {tab === "growth" && <GrowthTab t={t} a={a} refresh={refresh} />}
          {tab === "brands" && <BrandsTab t={t} a={a} />}
        </div>

        <aside className="min-w-0 space-y-6 lg:col-span-4">
          <Panel title="Contact">
            {t.contact ? (
              <ul className="space-y-2.5 text-[14px]">
                {t.contact.phone && <li className="flex items-center gap-2.5"><Phone className="h-4 w-4 text-mute" /><a href={`tel:${t.contact.phone}`} className="tabular-nums hover:text-cobalt">{t.contact.phone}</a></li>}
                {t.contact.email && <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 text-mute" /><a href={`mailto:${t.contact.email}`} className="truncate hover:text-cobalt">{t.contact.email}</a></li>}
              </ul>
            ) : (
              <div className="flex gap-3 rounded-[14px] bg-canvas p-3">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-mute" />
                <p className="text-[13px] text-ink-2">Phone and email unlock once {first} responds to one of your briefs or you add them to one.</p>
              </div>
            )}
            {wa && (
              <div className="mt-4 border-t border-line pt-4">
                <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-2"><WhatsAppIcon className="h-4 w-4 text-[#128C4B]" /> Quick WhatsApp</div>
                <div className="grid grid-cols-2 gap-2">
                  {WA_TEMPLATES.map((w) => (
                    <a key={w.label} href={`https://wa.me/${wa}?text=${encodeURIComponent(w.text(first))}`} target="_blank" rel="noreferrer"
                      className="flex h-10 items-center justify-center rounded-[12px] border border-line text-[13px] font-medium text-ink-2 transition-colors hover:border-[#128C4B]/40 hover:bg-[#e4f6ea] hover:text-[#0d6b3a]">{w.label}</a>
                  ))}
                </div>
              </div>
            )}
          </Panel>

          {tab !== "brands" && <CampaignsMini t={t} />}

          <Panel title="Lists" subtitle={myLists.length ? undefined : "Not saved to a list yet"}>
            {myLists.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {myLists.map((l) => (
                  <li key={l.id}><Link href={`/crm/lists/${l.id}`} className="chip hover:border-cobalt-200 hover:text-cobalt-700">{l.favourites && <Star className="h-3 w-3 fill-gold text-gold" />}{l.name}</Link></li>
                ))}
              </ul>
            )}
            {myLists.length === 0 && <p className="text-[13px] text-mute">Use Add to list above to keep {first} in a shortlist you can share and export.</p>}
          </Panel>

          <Panel title="Profile">
            <dl className="space-y-3 text-[13.5px]">
              {t.bio && <div><dt className="text-[12px] text-mute">Bio</dt><dd className="mt-0.5 text-ink-2">{t.bio}</dd></div>}
              <div><dt className="text-[12px] text-mute">Languages</dt><dd className="mt-0.5 text-ink-2">{t.languages.join(", ") || "—"}</dd></div>
              {t.gender && <div><dt className="text-[12px] text-mute">Gender</dt><dd className="mt-0.5 capitalize text-ink-2">{t.gender}</dd></div>}
              {t.skills.length > 0 && <div><dt className="text-[12px] text-mute">Event skills</dt><dd className="mt-0.5 text-ink-2">{t.skills.join(", ")}</dd></div>}
              <div><dt className="text-[12px] text-mute">Following · Posts</dt><dd className="mt-0.5 tabular-nums text-ink-2">{km(t.following)} · {km(t.posts)}</dd></div>
              {t.reliability != null && <div><dt className="text-[12px] text-mute">Reliability</dt><dd className="mt-0.5 tabular-nums text-ink-2">{t.reliability}/100</dd></div>}
              {t.lastFetched && <div><dt className="text-[12px] text-mute">Instagram data</dt><dd className="mt-0.5 text-ink-2">Synced {ago(t.lastFetched, now)} ago</dd></div>}
            </dl>
          </Panel>

          <Panel title="Team notes" subtitle={`Private to ${agency.orgName}`}>
            <NotesPanel talentId={r.id} notes={t.notes} demo={demo} now={now} canWrite={can(agency, "note.write")} me={demo ? "Kunal Shah" : "You"} />
          </Panel>
        </aside>
      </div>
    </div>
  );
}

function CampaignsMini({ t }: { t: Awaited<ReturnType<typeof getTalentDetail>> & object }) {
  return (
    <Panel title="With your agency" action={t.history.length ? <Link href={`/crm/talent/${t.row.id}?tab=brands`} className="text-[12.5px] font-semibold text-cobalt hover:text-cobalt-700">All →</Link> : undefined}>
      {t.history.length === 0 ? <p className="text-[13px] text-mute">Not in any of your briefs yet.</p> : (
        <ul className="space-y-2.5">
          {t.history.slice(0, 3).map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-3 text-[13.5px]">
              <Link href={`/crm/briefs/${h.briefId}`} className="min-w-0 truncate font-medium hover:text-cobalt-700">{h.brief}</Link>
              <span className="shrink-0 text-[12px] capitalize text-mute">{h.stage}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
