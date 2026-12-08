// Usage: npm run audience:benchmark            (prints and saves the scores)
//        npm run audience:benchmark -- --dry   (prints only)
//
// Scores every audience estimate source against creators who connected Instagram:
//  - model:  leave-one-out, each verified creator estimated from all the others
//  - vendor: every stored vendor estimate for a verified creator
// Metrics: gender gap (points), mean age-bucket gap (points), top-5 city overlap, coverage.
// The estimator reads the latest saved row per source to size its ± margins. Re-run quarterly,
// and before choosing or renewing a vendor.
import { createClient } from "@supabase/supabase-js";
import { AGE_BUCKETS, MODEL_VERSION, benchmarkModel, benchmarkVendor } from "../lib/audience/model.ts";

const dry = process.argv.includes("--dry");
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const profile = (r) => ({
  female: Number(r.gender?.female ?? 0),
  age: Object.fromEntries(AGE_BUCKETS.map((b) => [b, Number(r.age?.[b] ?? 0)])),
  cities: (r.cities ?? []).map((x) => ({ name: String(x.name), share: Number(x.share) })),
  states: (r.states ?? []).map((x) => ({ name: String(x.name), share: Number(x.share) })),
});
const ageOf = (dob) => (dob ? Math.floor((Date.now() - Date.parse(dob)) / (365.25 * 86_400_000)) : null);

const { data, error } = await db
  .from("audience_demographics")
  .select("talent_id, source, vendor, gender, age, cities, states, talent_profiles(id, city, gender, date_of_birth, languages, categories, social_accounts(followers, platform))");
if (error) {
  console.error(`Could not read audience_demographics: ${error.message}. Has migration 0009_audience been applied?`);
  process.exit(1);
}

const peers = [];
const vendors = {};
for (const r of data) {
  if (r.source === "vendor") { (vendors[r.vendor] ??= {})[r.talent_id] = profile(r); continue; }
  const t = r.talent_profiles;
  if (!t) continue;
  const ig = (t.social_accounts ?? []).find((a) => a.platform === "instagram");
  peers.push({
    signals: { id: t.id, city: t.city, gender: t.gender, age: ageOf(t.date_of_birth), languages: t.languages ?? [], categories: t.categories ?? [],
      followers: ig?.followers ?? null, campus: (t.categories ?? []).includes("Student / Campus") },
    truth: profile(r),
  });
}

if (peers.length < 10) {
  console.log(`Only ${peers.length} creators have verified insights. Scores need at least 10 to mean anything; nothing saved.`);
  process.exit(0);
}

const results = [{ source: "model", vendor: null, ...benchmarkModel(peers) }];
for (const [vendor, byId] of Object.entries(vendors)) results.push({ source: "vendor", vendor, ...benchmarkVendor(peers, byId) });

console.table(results.map((r) => ({
  source: r.vendor ?? r.source, scored: r.n, coverage: `${Math.round(r.coverage * 100)}%`,
  "gender gap (pts)": r.genderPP.toFixed(1), "age gap (pts)": r.agePP.toFixed(1), "top-5 cities": `${Math.round(r.cityTop5 * 100)}%`,
})));

if (!dry) {
  const rows = results.filter((r) => r.n > 0).map((r) => ({
    source: r.source, vendor: r.vendor, model_version: MODEL_VERSION, n: r.n, coverage: r.coverage,
    gender_pp: r.genderPP, age_pp: r.agePP, city_top5: r.cityTop5, details: { rows: r.rows },
  }));
  const { error: e } = await db.from("audience_benchmarks").insert(rows);
  if (e) { console.error(`Could not save: ${e.message}`); process.exit(1); }
  console.log(`Saved ${rows.length} benchmark row(s).`);
}
