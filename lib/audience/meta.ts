/**
 * Turns Instagram's follower_demographics insights into an audience breakdown.
 * Pure, with type-only imports, so tests load it with `node --experimental-strip-types`.
 *
 * Meta returns counts (not shares), the top 45 values per breakdown, and only for followers it has
 * demographic data for. Cities come as "Mumbai, Maharashtra".
 */
import type { AgeBucket, AudienceProfile, Share } from "./model";

export type MetaBreakdownResponse = {
  data?: { name?: string; total_value?: { breakdowns?: { dimension_keys?: string[]; results?: { dimension_values?: string[]; value?: number }[] }[] } }[];
};

export type MetaBreakdown = "age" | "gender" | "city" | "country";

/** Counts by dimension value from one breakdown response (the timeframe key, if any, is skipped). */
export function countsFrom(res: MetaBreakdownResponse, dim: MetaBreakdown): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of res.data ?? []) {
    for (const b of d.total_value?.breakdowns ?? []) {
      const i = (b.dimension_keys ?? []).indexOf(dim);
      if (i < 0) continue;
      for (const r of b.results ?? []) {
        const k = r.dimension_values?.[i];
        if (k && typeof r.value === "number") out[k] = (out[k] ?? 0) + r.value;
      }
    }
  }
  return out;
}

const AGE_MAP: Record<string, AgeBucket> = {
  "13-17": "13-17", "18-24": "18-24", "25-34": "25-34", "35-44": "35-44", "45-54": "45+", "55-64": "45+", "65+": "45+",
};

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const sorted = (m: Record<string, number>, total: number): Share[] =>
  Object.entries(m).map(([name, v]) => ({ name, share: total ? v / total : 0 })).filter((x) => x.share > 0).sort((a, b) => b.share - a.share);

/**
 * Build an audience profile from the four breakdowns. Returns null when Meta gave nothing usable
 * (accounts under 100 followers get no demographics).
 */
export function profileFromMeta(counts: Partial<Record<MetaBreakdown, Record<string, number>>>): (AudienceProfile & { countries: Share[]; people: number }) | null {
  const gender = counts.gender ?? {};
  const f = gender.F ?? 0, m = gender.M ?? 0;
  const ageIn = counts.age ?? {};
  const ageTotal = sum(ageIn);
  if (f + m === 0 && ageTotal === 0) return null;

  const age = { "13-17": 0, "18-24": 0, "25-34": 0, "35-44": 0, "45+": 0 } as Record<AgeBucket, number>;
  for (const [k, v] of Object.entries(ageIn)) if (AGE_MAP[k]) age[AGE_MAP[k]] += ageTotal ? v / ageTotal : 0;

  // Cities and countries are top-45 lists, so share is of everyone Meta has data for (the gender
  // total, which includes unknown), leaving the rest as "other".
  const people = Math.max(sum(gender), ageTotal, sum(counts.country ?? {}));
  const cityCounts: Record<string, number> = {};
  const stateCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts.city ?? {})) {
    const [city, ...rest] = k.split(",").map((s) => s.trim());
    if (!city) continue;
    cityCounts[city] = (cityCounts[city] ?? 0) + v;
    const state = rest.join(", ");
    if (state) stateCounts[state] = (stateCounts[state] ?? 0) + v;
  }
  return {
    female: f + m ? f / (f + m) : 0.5,
    age,
    cities: sorted(cityCounts, people),
    states: sorted(stateCounts, people),
    countries: sorted(counts.country ?? {}, people),
    people,
  };
}
