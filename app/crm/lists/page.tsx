import Link from "next/link";
import { ListChecks, Star } from "lucide-react";
import { AvatarStack, km } from "@/components/kit";
import { PageHeader } from "@/components/crm/ui";
import { shortDate } from "@/components/crm/format";
import { NewListButton } from "@/components/crm/profile/list-admin";
import { requireAgency } from "@/lib/session";
import { groupSummary } from "@/lib/insights";
import { listTalent } from "../_lib/data";
import { getLists } from "../_lib/lists";

export default async function Lists() {
  const agency = await requireAgency();
  const [lists, talent] = await Promise.all([getLists(agency.orgId), listTalent()]);
  const byId = new Map(talent.map((t) => [t.id, t]));

  return (
    <>
      <PageHeader title="Lists" subtitle="Shortlists your team keeps: saved creators, pitch decks, gifting rosters." actions={<NewListButton />} />
      {lists.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-[20px] border border-dashed border-line-2 bg-surface/60 px-6 py-14 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-cobalt-50 text-cobalt"><ListChecks className="h-5 w-5" /></span>
          <div className="font-display text-[17px] font-semibold">No lists yet</div>
          <p className="max-w-sm text-[14px] text-mute">Star a creator to add them to My creators, or use Add to list on any profile or selection in Talent.</p>
          <Link href="/crm/talent" className="btn-ghost btn-sm">Go to Talent</Link>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {lists.map((l) => {
            const rows = l.ids.map((i) => byId.get(i)).filter((r) => !!r);
            const s = groupSummary(rows);
            return (
              <li key={l.id}>
                <Link href={`/crm/lists/${l.id}`} className="card card-hover block h-full p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="flex items-center gap-1.5 truncate font-display text-[17px] font-semibold tracking-[-0.02em]">{l.favourites && <Star className="h-4 w-4 shrink-0 fill-gold text-gold" />}{l.name}</h2>
                      <p className="mt-0.5 text-[12.5px] text-mute">{s.count} creator{s.count === 1 ? "" : "s"} · since {shortDate(l.createdAt)}</p>
                    </div>
                    {rows.length > 0 && <AvatarStack people={rows.map((r) => ({ name: r.name, hue: r.hue }))} max={4} size={28} />}
                  </div>
                  <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4">
                    {[["Reach", km(s.reach)], ["Avg ER", s.er != null ? `${s.er.toFixed(1)}%` : "—"], [s.estimated ? "Est. cost" : "Cost", s.budget ? `₹${km(s.budget)}` : "—"]].map(([k, v]) => (
                      <div key={k}><dt className="text-[11.5px] text-mute">{k}</dt><dd className="text-[15px] font-semibold tabular-nums">{v}</dd></div>
                    ))}
                  </dl>
                  {s.niches.length > 0 && <p className="mt-3 truncate text-[12px] text-mute">{s.niches.map((n) => n.label).join(" · ")}</p>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
