import "server-only";
/**
 * Slot for a bought audience estimate. No vendor is wired in yet: choosing one (Modash,
 * influencers.club, IQData or HypeAuditor) and paying for it is Arovas's call.
 *
 * To add one: implement AudienceVendor for its API, register it in VENDORS, set AUDIENCE_VENDOR
 * and AUDIENCE_VENDOR_KEY, import estimates for creators who already have verified insights, and
 * run `npm run audience:benchmark`. The estimator then blends the vendor in by its measured error,
 * so a vendor that scores badly barely moves the numbers.
 *
 * Check the contract allows storing and showing the data to brands, and keep totals only.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { AudienceRecord } from "./model";

export type AudienceVendor = {
  name: string;
  /** One creator's estimate by Instagram handle, or null when the vendor has none. */
  fetchByHandle(handle: string, apiKey: string): Promise<Omit<AudienceRecord, "source" | "vendor"> | null>;
};

const VENDORS: Record<string, AudienceVendor> = {};

export function activeVendor(): { vendor: AudienceVendor; key: string } | null {
  const name = process.env.AUDIENCE_VENDOR;
  const key = process.env.AUDIENCE_VENDOR_KEY;
  if (!name || !key || !VENDORS[name]) return null;
  return { vendor: VENDORS[name], key };
}

/** Fetch and store a vendor estimate for one creator. Returns false when no vendor is configured or it has no data. */
export async function importVendorAudience(talentId: string, handle: string): Promise<boolean> {
  const active = activeVendor();
  if (!active || !process.env.SUPABASE_SERVICE_ROLE_KEY) return false;
  const rec = await active.vendor.fetchByHandle(handle, active.key);
  if (!rec) return false;
  const db = createAdminClient();
  const { error } = await db.from("audience_demographics").upsert({
    talent_id: talentId, source: "vendor", vendor: active.vendor.name, sample_size: rec.sampleSize ?? null,
    gender: { female: rec.female, male: 1 - rec.female }, age: rec.age, cities: rec.cities, states: rec.states,
    captured_at: new Date().toISOString(),
  }, { onConflict: "talent_id,source,vendor" });
  return !error;
}
