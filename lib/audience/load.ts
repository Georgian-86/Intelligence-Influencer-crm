import "server-only";
/**
 * Live audience loader. Returns verified insights when the creator connected Instagram, otherwise
 * an estimate learned from connected creators (and a vendor record, once one is configured).
 *
 * Peers are read with the service-role key because the estimate learns from every connected
 * creator, not only the ones the viewer may open. Only the blended totals leave this file, and the
 * model refuses to lean on fewer than five peers or let one peer dominate.
 */
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  AGE_BUCKETS, estimateAudience, toView,
  type AgeBucket, type AudienceRecord, type AudienceView, type CreatorSignals, type ErrorStats, type Peer, type Share,
} from "./model";

type AudRow = {
  talent_id: string; source: "instagram_insights" | "vendor"; vendor: string | null; sample_size: number | null;
  gender: { female?: number; male?: number } | null; age: Partial<Record<AgeBucket, number>> | null;
  cities: Share[] | null; states: Share[] | null; captured_at: string;
};

export type TalentFacts = {
  id: string; city: string | null; gender: string | null; date_of_birth: string | null;
  languages: string[] | null; categories: string[] | null;
};

const db = () => (process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NEXT_PUBLIC_SUPABASE_URL ? createAdminClient() : null);

function ageFrom(dob: string | null, now = Date.now()) {
  if (!dob) return null;
  const t = Date.parse(dob);
  return Number.isNaN(t) ? null : Math.floor((now - t) / (365.25 * 86_400_000));
}

export function signalsFrom(t: TalentFacts, ig: { followers: number | null; biography?: string | null } | null, captions: string[] = []): CreatorSignals {
  const categories = t.categories ?? [];
  return {
    id: t.id, city: t.city, gender: t.gender, age: ageFrom(t.date_of_birth), languages: t.languages ?? [], categories,
    followers: ig?.followers ?? null, campus: categories.includes("Student / Campus"), captions, bio: ig?.biography ?? null,
  };
}

function toRecord(r: AudRow): AudienceRecord {
  const female = Number(r.gender?.female ?? 0);
  const age = Object.fromEntries(AGE_BUCKETS.map((b) => [b, Number(r.age?.[b] ?? 0)])) as Record<AgeBucket, number>;
  const shares = (xs: Share[] | null) => (xs ?? []).map((x) => ({ name: String(x.name), share: Number(x.share) })).filter((x) => x.share > 0);
  return { source: r.source, vendor: r.vendor, sampleSize: r.sample_size, capturedAt: r.captured_at, female, age, cities: shares(r.cities), states: shares(r.states) };
}

/** Every connected creator with their real insights. Empty until 0009_audience is applied and creators connect. */
export const loadPeers = cache(async (): Promise<Peer[]> => {
  const d = db();
  if (!d) return [];
  const { data, error } = await d
    .from("audience_demographics")
    .select("talent_id, source, vendor, sample_size, gender, age, cities, states, captured_at, talent_profiles(id, city, gender, date_of_birth, languages, categories, social_accounts(followers, platform))")
    .eq("source", "instagram_insights")
    .limit(5000);
  if (error || !data) return [];
  return data.flatMap((r) => {
    const t = r.talent_profiles as unknown as (TalentFacts & { social_accounts: { followers: number | null; platform: string }[] }) | null;
    if (!t) return [];
    const ig = t.social_accounts?.find((a) => a.platform === "instagram") ?? null;
    return [{ signals: signalsFrom(t, ig), truth: toRecord(r as unknown as AudRow) }];
  });
});

/** Latest benchmark per source, used to size margins of error. */
export const loadErrors = cache(async (): Promise<{ model: ErrorStats | null; vendors: Record<string, ErrorStats> }> => {
  const d = db();
  const out = { model: null as ErrorStats | null, vendors: {} as Record<string, ErrorStats> };
  if (!d) return out;
  const { data, error } = await d.from("audience_benchmarks").select("source, vendor, n, gender_pp, age_pp, city_top5").order("run_at", { ascending: false }).limit(50);
  if (error || !data) return out;
  for (const r of data) {
    const e = { n: r.n, genderPP: Number(r.gender_pp), agePP: Number(r.age_pp), cityTop5: Number(r.city_top5) };
    if (r.source === "model" && !out.model) out.model = e;
    if (r.source === "vendor" && r.vendor && !out.vendors[r.vendor]) out.vendors[r.vendor] = e;
  }
  return out;
});

/**
 * The audience for one creator. Callers must already have checked the viewer may see this creator.
 * Never throws: with no database access or before the migration, it falls back to public signals.
 */
export async function audienceFor(t: TalentFacts, ig: { followers: number | null; biography?: string | null } | null, captions: string[] = []): Promise<AudienceView> {
  const d = db();
  let own: AudienceRecord[] = [];
  if (d) {
    const { data } = await d.from("audience_demographics").select("talent_id, source, vendor, sample_size, gender, age, cities, states, captured_at").eq("talent_id", t.id);
    own = ((data ?? []) as AudRow[]).map(toRecord);
  }
  const verified = own.find((r) => r.source === "instagram_insights");
  if (verified) return toView({ ...verified, source: "instagram_insights" }, { followers: ig?.followers ?? null });

  const [peers, errors] = await Promise.all([loadPeers(), loadErrors()]);
  const vendor = own.filter((r) => r.source === "vendor").sort((a, b) => String(b.capturedAt).localeCompare(String(a.capturedAt)))[0] ?? null;
  const est = estimateAudience(signalsFrom(t, ig, captions), peers, {
    vendor, errors: { model: errors.model, vendor: vendor?.vendor ? errors.vendors[vendor.vendor] ?? null : null },
  });
  return toView(est, { capturedAt: vendor?.capturedAt ?? null });
}

/**
 * Audiences for several creators by id, for callers that only hold ids (the brand shortlist).
 * Callers must already have checked the viewer may see every id passed in.
 */
export async function audienceForIds(ids: string[]): Promise<Record<string, AudienceView>> {
  const d = db();
  if (!d || !ids.length) return {};
  const { data } = await d
    .from("talent_profiles")
    .select("id, city, gender, date_of_birth, languages, categories, social_accounts(id, followers, biography, platform)")
    .in("id", ids);
  const out: Record<string, AudienceView> = {};
  await Promise.all((data ?? []).map(async (t) => {
    const ig = (t.social_accounts as { id: string; followers: number | null; biography: string | null; platform: string }[] | null)?.find((a) => a.platform === "instagram") ?? null;
    if (!ig) return;
    const { data: posts } = await d.from("social_posts").select("caption").eq("account_id", ig.id).order("posted_at", { ascending: false }).limit(12);
    out[t.id] = await audienceFor(t as TalentFacts, ig, (posts ?? []).map((p) => p.caption ?? ""));
  }));
  return out;
}

/**
 * An estimate from signals alone, for a creator who isn't saved yet (onboarding). Learns from the
 * same connected peers as audienceFor; `fallbackPeers` stands in when there's no database (demo).
 */
export async function estimateFromSignals(s: CreatorSignals, fallbackPeers: Peer[] = []): Promise<AudienceView> {
  const [peers, errors] = await Promise.all([loadPeers(), loadErrors()]);
  return toView(estimateAudience(s, peers.length ? peers : fallbackPeers, { vendor: null, errors: { model: errors.model, vendor: null } }));
}

/** Ids of creators whose audience comes from their own Instagram insights. For agency views only. */
export const verifiedTalentIds = cache(async (): Promise<Set<string>> => {
  const d = db();
  if (!d) return new Set();
  const { data } = await d.from("audience_demographics").select("talent_id").eq("source", "instagram_insights").limit(10000);
  return new Set((data ?? []).map((r) => r.talent_id as string));
});
