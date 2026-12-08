import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Columns3, Download, Star, UserPlus } from "lucide-react";
import { Avatar, km } from "@/components/kit";
import { PageHeader, RankBadge } from "@/components/crm/ui";
import { ScorePill } from "@/components/crm/profile/score";
import { ListAdmin, RemoveFromList } from "@/components/crm/profile/list-admin";
import { can, requireAgency } from "@/lib/session";
import { groupSummary, quickScore, rowFee } from "@/lib/insights";
import { listTalent } from "../../_lib/data";
import { getList } from "../../_lib/lists";

export default async function ListPage({ params }: { params: Promise<{ id: string }> }) {
  const agency = await requireAgency();
  const { id } = await params;
  const [list, talent] = await Promise.all([getList(agency.orgId, id), listTalent()]);
  if (!list) notFound();
  const byId = new Map(talent.map((t) => [t.id, t]));
  const rows = list.ids.map((i) => byId.get(i)).filter((r) => !!r);
  const s = groupSummary(rows);
  const ids = rows.map((r) => r.id);

  return (
    <>
      <PageHeader
        back={{ href: "/crm/lists", label: "Lists" }}
        title={<span className="inline-flex items-center gap-2">{list.favourites && <Star className="h-6 w-6 fill-gold text-gold" />}{list.name}</span>}
        subtitle={`${s.count} creator${s.count === 1 ? "" : "s"}${s.cities.length ? ` · mostly ${s.cities.map((c) => c.label).join(", ")}` : ""}`}
        actions={<>
          <ListAdmin id={list.id} name={list.name} favourites={list.favourites} />
          {ids.length > 1 && <Link href={`/crm/talent/compare?ids=${ids.slice(0, 4).join(",")}`} className="btn-ghost btn-sm"><Columns3 className="h-3.5 w-3.5" /> Compare{ids.length > 4 ? " top 4" : ""}</Link>}
          {can(agency, "export") && ids.length > 0 && <a href={`/crm/talent/export?ids=${ids.join(",")}`} className="btn-ghost btn-sm"><Download className="h-3.5 w-3.5" /> CSV</a>}
        </>}
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          ["Creators", String(s.count), s.niches.map((n) => n.label).slice(0, 2).join(" · ")],
          ["Combined reach", km(s.reach), "Followers, before overlap"],
          ["Avg engagement", s.er != null ? `${s.er.toFixed(2)}%` : "—", "Weighted by followers"],
          [s.estimated ? "Est. cost, 1 post each" : "Cost, 1 post each", s.budget ? `₹${s.budget.toLocaleString("en-IN")}` : "—", s.estimated ? "Quoted rates plus market estimates" : "From quoted rates"],
          ["Cost per 1K views", s.cpv != null ? `₹${Math.round(s.cpv)}` : "—", `${km(s.views)} views expected`],
        ].map(([l, v, h]) => (
          <div key={l} className="card p-4">
            <div className="text-[12.5px] font-medium text-mute">{l}</div>
            <div className="mt-1 font-display text-[22px] font-semibold tabular-nums tracking-[-0.03em]">{v}</div>
            {h && <div className="mt-0.5 truncate text-[12px] text-mute">{h}</div>}
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[20px] border border-dashed border-line-2 bg-surface/60 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-cobalt-50 text-cobalt"><UserPlus className="h-5 w-5" /></span>
          <div className="font-display text-[17px] font-semibold">This list is empty</div>
          <p className="max-w-sm text-[14px] text-mute">Select creators in Talent and choose Add to list, or use the button on any profile.</p>
          <Link href="/crm/talent" className="btn-ghost btn-sm">Find creators</Link>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[860px] text-[13.5px] [&_td]:border-t [&_td]:border-line [&_td]:px-4 [&_td]:py-3 [&_th]:bg-canvas-2/70 [&_th]:px-4 [&_th]:py-2.5 [&_th]:text-left [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.08em] [&_th]:text-mute">
            <thead><tr><th>Creator</th><th>City</th><th className="!text-right">Followers</th><th className="!text-right">ER</th><th className="!text-right">Avg views</th><th>Rank</th><th className="!text-right">Cost/post</th><th>Score</th><th className="w-10"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const f = rowFee(r);
                return (
                  <tr key={r.id} className="hover:bg-canvas/60">
                    <td>
                      <Link href={`/crm/talent/${r.id}`} className="flex items-center gap-2.5">
                        <Avatar name={r.name} hue={r.hue} size={32} />
                        <span className="min-w-0 leading-tight"><span className="flex items-center gap-1 font-semibold hover:text-cobalt-700">{r.name}{r.verified && <BadgeCheck className="h-3.5 w-3.5 text-cobalt" />}</span><span className="block text-[12px] text-mute">{r.handle ? `@${r.handle}` : "—"}</span></span>
                      </Link>
                    </td>
                    <td className="text-ink-2">{r.city ?? "—"}</td>
                    <td className="text-right font-semibold tabular-nums">{km(r.followers)}</td>
                    <td className="text-right tabular-nums">{r.er != null ? `${r.er.toFixed(1)}%` : "—"}</td>
                    <td className="text-right tabular-nums text-ink-2">{km(r.avgViews)}</td>
                    <td><RankBadge rank={r.rank} /></td>
                    <td className="text-right tabular-nums">{f.fee ? `₹${km(f.fee)}` : "—"}{f.estimated && f.fee ? <span className="ml-1 text-[11px] text-warn" title="Market estimate">est.</span> : null}</td>
                    <td><ScorePill value={quickScore(r)} /></td>
                    <td><RemoveFromList listId={list.id} talentId={r.id} name={r.name} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
