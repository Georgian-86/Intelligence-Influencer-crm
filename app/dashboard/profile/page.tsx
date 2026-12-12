import Link from "next/link";
import { redirect } from "next/navigation";
import { GraduationCap, MapPin, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { InstagramIcon } from "@/components/brand/icons";
import { MediaTile } from "@/components/kit";
import { Photo } from "@/components/onboarding/preview-card";
import { StatsSync } from "@/components/creator/stats-sync";
import { AudiencePanel } from "@/components/audience/audience-panel";
import { InstagramConnect } from "@/components/creator/instagram-connect";
import { AboutSection, ContactSection, PortfolioSection, RatesSection, ShareLink } from "@/components/creator/profile-sections";
import { SITE } from "@/lib/site";
import { getCreator } from "../_lib/data";
import { profileStrength, shortCollege } from "../_lib/score";

export default async function Profile({ searchParams }: { searchParams: Promise<{ saved?: string; ig?: string }> }) {
  const sp = await searchParams;
  const c = await getCreator();
  if (!c) redirect("/onboarding");
  const strength = profileStrength(c);
  const shareUrl = `${SITE.url}/c/${c.handle ?? c.id}`;

  return (
    <div className="space-y-6">
      {sp.saved && <p role="status" className="rounded-[14px] bg-ok-bg px-4 py-3 text-[14px] font-medium text-ok">Profile saved.</p>}

      {/* header */}
      <section className="card p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Photo url={c.photoUrl} name={c.name} size={88} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h1 className="font-display text-[28px] font-semibold leading-tight tracking-[-0.035em] sm:text-[32px]">{c.name}</h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[14px] text-ink-2">
                  {c.handle && <a href={`https://www.instagram.com/${c.handle}/`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium hover:text-cobalt"><InstagramIcon className="h-4 w-4" />@{c.handle}</a>}
                  {c.city && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-mute" />{c.city}</span>}
                  {c.collegeName && <span className="inline-flex items-center gap-1.5"><GraduationCap className="h-4 w-4 text-mute" />{shortCollege(c.collegeName)}{c.gradYear ? ` '${String(c.gradYear).slice(2)}` : ""}</span>}
                  <span className="text-mute">Profile {strength.score}% complete</span>
                </div>
              </div>
              <div className="flex gap-2">
                <ShareLink url={shareUrl} />
                <Link href="/dashboard/profile/edit" className="btn-ghost" aria-label="Edit all details"><SlidersHorizontal className="h-4 w-4" /><span className="hidden sm:inline">All details</span></Link>
              </div>
            </div>
            {(c.categories.length > 0 || c.interests.length > 0) && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {c.categories.map((n) => <span key={n} className="chip h-7 border-cobalt-100 bg-cobalt-50 px-3 text-cobalt-700">{n}</span>)}
                {c.interests.map((n) => <span key={n} className="chip h-7 px-3">{n}</span>)}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* On phones the two columns dissolve (max-lg:contents) so Audience can sit right after the stats. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="max-lg:contents lg:space-y-6">
          <section id="stats" className="scroll-mt-24 max-lg:order-1">
            <StatsSync followers={c.followers} er={c.er} avgViews={c.avgViews} series={c.series} lastSyncedAt={c.lastSyncedAt} accountId={c.igAccountId} fetchStatus={c.fetchStatus} fetchError={c.fetchError} />
          </section>

          <section className="card p-5 max-lg:order-3 sm:p-6" aria-labelledby="content-h">
            <div className="flex items-end justify-between">
              <div>
                <h2 id="content-h" className="font-display text-[18px] font-semibold tracking-[-0.02em]">Recent content</h2>
                <p className="mt-0.5 text-[13px] text-mute">Pulled from Instagram. Brands see your top 9.</p>
              </div>
            </div>
            {c.posts.length ? (
              <div className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
                {c.posts.slice(0, 9).map((p) => p.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a key={p.id} href={p.url ?? undefined} target="_blank" rel="noreferrer"><img src={p.thumb} alt={p.caption?.slice(0, 80) ?? "Instagram post"} className="aspect-[4/5] w-full rounded-[14px] object-cover" /></a>
                ) : <MediaTile key={p.id} hue={p.hue} type={p.type} views={p.views ?? undefined} />)}
              </div>
            ) : <p className="mt-4 rounded-[14px] bg-canvas px-4 py-6 text-center text-[14px] text-mute">Your posts appear here after the first Instagram sync.</p>}
          </section>

          <div className="max-lg:order-4"><AboutSection init={{ bio: c.bio, city: c.city, categories: c.categories, languages: c.languages, gender: c.gender, dob: c.dob }} /></div>
          <div className="max-lg:order-5"><PortfolioSection init={c.portfolio} /></div>
        </div>

        <div className="max-lg:contents lg:space-y-6">
          <section id="audience" className="card scroll-mt-24 overflow-hidden p-5 max-lg:order-2 sm:p-6" aria-labelledby="aud-h">
            <h2 id="aud-h" className="font-display text-[18px] font-semibold tracking-[-0.02em]">Audience</h2>
            {c.audience ? (
              <div className="mt-4"><AudiencePanel view={c.audience} /></div>
            ) : (
              <p className="mt-3 text-[13px] text-mute">Add your city and niche and we<p className="mt-3 text-[13px] text-mute">Your audience appears after your Instagram is linked.</p>apos;ll estimate who follows you.</p>
            )}
            <InstagramConnect c={c} notice={sp.ig} />
          </section>
          <div className="max-lg:order-6"><RatesSection init={{ ratePerPost: c.ratePerPost, rateFullDay: c.rateFullDay, rateNotes: c.rateNotes }} /></div>
          <div className="max-lg:order-7"><ContactSection init={{ whatsapp: c.whatsapp, email: c.email }} /></div>
          <p className="flex items-start gap-2 px-1 max-lg:order-8 text-[12.5px] leading-relaxed text-mute">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ok" /> Brands see your public profile, stats and content. Your rates, phone and email stay with Vigor.
          </p>
        </div>
      </div>
    </div>
  );
}

