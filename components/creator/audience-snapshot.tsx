/**
 * "Your audience" card on the creator home: the headline of who follows them (estimated or
 * verified), and, while it is still an estimate, the push to connect Instagram for exact numbers.
 * Server component.
 */
import Link from "next/link";
import { ArrowRight, BadgeCheck, Lock } from "lucide-react";
import { InstagramIcon } from "@/components/brand/icons";
import { SourceBadge } from "@/components/audience/audience-panel";
import type { CreatorVM } from "@/app/dashboard/_lib/types";

const CONF = { high: "High confidence", medium: "Medium confidence", low: "Low confidence" } as const;

export function AudienceSnapshot({ c }: { c: Pick<CreatorVM, "audience" | "igConnection" | "igLoginAvailable"> }) {
  const v = c.audience;
  if (!v) return null;
  const verified = v.source === "instagram_insights";
  const topAge = [...v.age].sort((a, b) => b.pct - a.pct)[0];
  const cities = v.cities.slice(0, 3);
  const pm = (m: number) => (!verified && m ? <span className="ml-1 text-[13px] font-medium text-mute">±{m}</span> : null);
  const needsReconnect = c.igConnection?.status === "needs_reconnect";

  return (
    <section className="card overflow-hidden" aria-labelledby="aud-snap-h">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="aud-snap-h" className="font-display text-[18px] font-semibold tracking-[-0.02em]">{verified ? "Your audience" : "Your estimated audience"}</h2>
            <SourceBadge view={v} />
            {!verified && <span className="rounded-full bg-canvas-2 px-2.5 py-1 text-[12px] font-medium text-ink-2">{CONF[v.confidence]}</span>}
          </div>
          <p className="mt-1 text-[13px] text-mute">
            {verified ? "Straight from your Instagram insights. This is what brands see." : "Our best estimate of who follows you, from your profile and creators like you. Brands see it marked as estimated."}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-[14px] bg-canvas p-3.5">
              <dt className="text-[12px] font-medium text-mute">Women</dt>
              <dd className="mt-1 font-display text-[24px] font-semibold tracking-[-0.03em]">{Math.round(v.female)}%{pm(v.genderMargin)}</dd>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-cobalt-100" aria-hidden><div className="h-full rounded-full bg-cobalt" style={{ width: `${v.female}%` }} /></div>
            </div>
            {topAge && (
              <div className="rounded-[14px] bg-canvas p-3.5">
                <dt className="text-[12px] font-medium text-mute">Biggest age group</dt>
                <dd className="mt-1 font-display text-[24px] font-semibold tracking-[-0.03em]">{topAge.bucket}</dd>
                <div className="mt-1 text-[12.5px] text-ink-2">{Math.round(topAge.pct)}% of followers{!verified && v.ageMargin ? ` (±${v.ageMargin})` : ""}</div>
              </div>
            )}
            <div className="col-span-2 rounded-[14px] bg-canvas p-3.5 sm:col-span-1">
              <dt className="text-[12px] font-medium text-mute">Top cities</dt>
              <dd className="mt-1.5 space-y-1">
                {cities.length ? cities.map((ct) => (
                  <div key={ct.name} className="flex items-baseline justify-between gap-2 text-[13.5px]"><span className="truncate font-semibold">{ct.name}</span><span className="text-ink-2">{Math.round(ct.pct)}%</span></div>
                )) : <span className="text-[13px] text-mute">Spread across India</span>}
              </dd>
            </div>
          </dl>
          <Link href="/dashboard/profile#audience" className="mt-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-cobalt hover:underline">Full breakdown <ArrowRight className="h-3.5 w-3.5" /></Link>
        </div>

        <div className={verified && !needsReconnect ? "flex flex-col justify-center gap-2 border-t border-line bg-ok-bg/50 p-5 sm:p-6 lg:border-l lg:border-t-0" : "flex flex-col justify-center gap-2 border-t border-line bg-cobalt-50 p-5 sm:p-6 lg:border-l lg:border-t-0"}>
          {verified && !needsReconnect ? (
            <>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-surface text-ok"><BadgeCheck className="h-5 w-5" /></span>
              <div className="text-[15px] font-semibold">Verified by Instagram</div>
              <p className="text-[13px] text-ink-2">{c.igConnection ? `Connected as @${c.igConnection.username}. We refresh it daily.` : "Your audience comes from Instagram insights."} Verified creators rank higher in matching.</p>
            </>
          ) : (
            <>
              <span className="grid h-10 w-10 place-items-center rounded-full bg-surface text-cobalt"><Lock className="h-[18px] w-[18px]" /></span>
              <div className="text-[15px] font-semibold">{needsReconnect ? "Reconnect for verified numbers" : "Get exact numbers"}</div>
              <p className="text-[13px] leading-relaxed text-ink-2">
                {needsReconnect
                  ? "Instagram stopped sharing your insights. Reconnect so brands keep seeing verified numbers."
                  : <>Estimates can be off by a few points. Connect Instagram and brands see your real audience, marked <span className="font-semibold text-ok">Verified</span>, so you rank higher in matching. We only read follower stats and never post.</>}
              </p>
              {c.igLoginAvailable
                ? <a href="/api/instagram/connect" className="btn-primary mt-1 self-start"><InstagramIcon className="h-4 w-4" /> {needsReconnect ? "Reconnect Instagram" : "Connect Instagram"}</a>
                : <button type="button" disabled className="btn-primary mt-1 self-start">Connect Instagram · soon</button>}
              <span className="text-[11.5px] text-mute">Needs a free Creator or Business account.</span>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
