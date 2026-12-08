import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarCheck2, Star } from "lucide-react";
import { Avatar, AvatarStack, km } from "@/components/kit";
import { HandleDemo, type DemoProfile } from "@/components/landing/handle-demo";
import { CREATORS, ME, PLATFORM_STATS } from "@/lib/demo/fixtures";

const PROFILES: DemoProfile[] = [
  { handle: ME.handle, name: ME.display_name, hue: ME.hue, followers: ME.followers, er: ME.engagement_rate, views: ME.avg_views, college: "NMIMS '27", city: ME.city, growth: ME.growth.map((g, i) => g * (ME.followers / ME.growth[11]) * (0.98 + i * 0.002)) },
  ...CREATORS.filter((c) => c.in_college && c.followers > 20_000 && c.followers < 400_000).slice(0, 2).map((c) => ({
    handle: c.handle, name: c.display_name, hue: c.hue, followers: c.followers, er: c.engagement_rate, views: c.avg_views,
    college: `${(c.college_name ?? "").split(",")[0].replace(/^SVKM's /, "")} '${String(c.grad_year ?? 2027).slice(2)}`, city: c.city, growth: c.growth,
  })),
];

const FLOATERS = CREATORS.filter((c) => c.status === "approved" && c.followers > 30_000).slice(0, 2);

export function Hero() {
  const shortlist = FLOATERS.concat(CREATORS.filter((c) => c.status === "approved" && c.followers > 10_000).slice(2, 3));
  return (
    <section className="relative pb-16 pt-28 sm:pt-32 lg:pb-24 lg:pt-36" aria-labelledby="hero-title">
      <div className="mx-auto grid max-w-[1240px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_440px] lg:gap-16">
        <div>
          <Link href="/#how" className="group inline-flex h-8 items-center gap-2 rounded-full border border-line bg-surface pl-3 pr-3 text-[13px] font-medium text-ink-2 transition-colors hover:border-line-2">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden />
            {PLATFORM_STATS.briefs_live} brand briefs open now
            <ArrowRight className="h-3.5 w-3.5 text-mute" aria-hidden />
          </Link>

          <h1 id="hero-title" className="mt-6 max-w-[14ch] font-display text-[clamp(2.6rem,5.6vw,4.5rem)] font-semibold leading-[1.02] tracking-[-0.04em] text-ink">
            Campus creators for brand campaigns
          </h1>
          <p className="mt-6 max-w-[520px] text-pretty text-[17px] leading-[1.6] text-ink-2">
            The creator network by Vigor Launchpad. Creators sign up with their Instagram handle and we pull
            followers, engagement and reach automatically. Brands get a vetted shortlist within a working day.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/register?type=influencer" className="btn-primary btn-lg">
              Join as a creator <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
            <Link href="/brands" className="btn-ghost btn-lg">I&apos;m a brand</Link>
          </div>
          <p className="mt-4 text-[13px] text-mute">Free for creators and event talent. Sign-up takes about 2 minutes.</p>

          <div className="mt-10 flex items-center gap-4 border-t border-line pt-6">
            <AvatarStack people={CREATORS.slice(3, 8).map((c) => ({ name: c.display_name, hue: c.hue }))} size={32} max={5} />
            <p className="text-[14px] leading-snug text-ink-2">
              <b className="font-semibold text-ink">{PLATFORM_STATS.signups_week.at(-1)} creators</b> joined this week, from {PLATFORM_STATS.campuses} campuses
            </p>
          </div>
        </div>

        {/* product preview: the real sign-up card and a shortlist, no decoration */}
        <div className="space-y-4">
          <HandleDemo profiles={PROFILES} />
          <div className="rounded-[16px] border border-line bg-surface p-4">
            <div className="flex items-center justify-between text-[12.5px]">
              <span className="font-semibold text-ink">Shortlist · Campus Fest</span>
              <span className="inline-flex items-center gap-1 text-mute"><BadgeCheck className="h-3.5 w-3.5 text-cobalt" aria-hidden /> Verified stats</span>
            </div>
            <ul className="mt-3 divide-y divide-line">
              {shortlist.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2.5">
                  <Avatar name={c.display_name} hue={c.hue} size={32} />
                  <div className="min-w-0 flex-1 leading-tight">
                    <div className="truncate text-[13.5px] font-semibold text-ink">@{c.handle}</div>
                    <div className="truncate text-[12px] text-mute">{c.categories[0]} · {c.city}</div>
                  </div>
                  <div className="w-16 text-right text-[12.5px] tabular-nums text-ink-2"><b className="font-semibold text-ink">{km(c.followers)}</b></div>
                  <div className="w-14 text-right text-[12.5px] tabular-nums text-ink-2">{c.engagement_rate.toFixed(1)}%</div>
                  <span className="hidden w-14 items-center justify-end gap-0.5 text-[12px] text-ink-2 sm:inline-flex"><Star className="h-3.5 w-3.5 fill-gold text-gold" aria-hidden />{c.rating}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex items-center gap-1.5 text-[12px] text-ok"><CalendarCheck2 className="h-3.5 w-3.5" aria-hidden /> Shortlist sent within 24 hours</div>
          </div>
        </div>
      </div>
    </section>
  );
}
