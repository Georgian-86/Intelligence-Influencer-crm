// Run: npm run test:audience  (node --experimental-strip-types --test tests/)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AGE_BUCKETS, BASELINE, benchmarkModel, benchmarkVendor, estimateAudience, readCaptions, score, signalPrior, toView, wholePercents,
} from "../lib/audience/model.ts";

/* A synthetic world whose rules differ from the model's starting assumptions, so the test shows
   the model learning them from verified peers rather than echoing its own priors. */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const CITIES = ["Mumbai", "Pune", "Delhi", "Bangalore", "Chennai", "Kolkata", "Hyderabad", "Ahmedabad"];
const NICHES = ["Beauty", "Fashion", "Tech", "Gaming", "Food", "Fitness", "Finance", "Comedy"];
const NICHE_F = { Beauty: 0.85, Fashion: 0.7, Tech: 0.15, Gaming: 0.1, Food: 0.5, Fitness: 0.35, Finance: 0.2, Comedy: 0.4 };
function world(n, seed = 7) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const city = CITIES[Math.floor(r() * CITIES.length)];
    const niche = NICHES[Math.floor(r() * NICHES.length)];
    const gender = r() < 0.5 ? "female" : "male";
    const age = 19 + Math.floor(r() * 16);
    const followers = Math.round(3000 * Math.exp(r() * 5));
    const female = Math.min(0.95, Math.max(0.05, NICHE_F[niche] + (gender === "female" ? 0.08 : -0.08) + (r() - 0.5) * 0.06));
    const young = age < 25 ? 0.55 : 0.3;
    const ageD = { "13-17": 0.05, "18-24": young, "25-34": 0.8 - young - 0.1, "35-44": 0.07, "45+": 0.03 };
    const home = followers < 20000 ? 0.5 : 0.25;
    const cities = [{ name: city, share: home }, ...CITIES.filter((c) => c !== city).map((c, k) => ({ name: c, share: (0.4 - k * 0.04) / 4 }))];
    return {
      signals: { id: `c${i}`, city, gender, age, languages: ["English"], categories: [niche], followers, campus: age < 23 },
      truth: { female, age: ageD, cities, states: [] },
    };
  });
}

test("rounded percentages add up to 100", () => {
  assert.equal(wholePercents([0.333, 0.333, 0.334]).reduce((a, b) => a + b, 0), 100);
  assert.equal(wholePercents([0.06, 0.4, 0.36, 0.12, 0.06]).reduce((a, b) => a + b, 0), 100);
});

test("captions reveal script languages and city mentions", () => {
  const r = readCaptions(["மிக நல்ல உணவு சென்னை", "Best dosa in #chennaifoodie spots", "Weekend in Bengaluru"]);
  assert.ok(r.languages.Tamil >= 1);
  assert.ok(r.cities.Chennai >= 1);
  assert.ok(r.cities.Bangalore >= 1);
});

test("with no peers the estimate is the signal prior, with a wide margin", () => {
  const s = { id: "x", city: "Pune", gender: "female", age: 21, languages: ["English", "Marathi"], categories: ["Beauty"], followers: 8000, campus: true };
  const e = estimateAudience(s, []);
  assert.ok(e.female > BASELINE.female + 0.2, "female creator in beauty skews female");
  assert.equal(e.cities[0].name, "Pune");
  assert.equal(e.states[0].name, "Maharashtra");
  assert.ok(e.genderMargin > 9);
  const v = toView(e);
  assert.equal(v.confidence, "low");
  assert.equal(v.female + v.male, 100);
  assert.equal(v.age.reduce((a, b) => a + b.pct, 0), 100);
  assert.ok(v.cities.every((c) => c.pct >= 2), "no thin cities");
});

test("peers beat the platform-average guess, and more peers help", () => {
  const all = world(240);
  const truthOnly = all.slice(0, 200);
  const baseline = truthOnly.map((p) => score(p.truth, { female: BASELINE.female, age: BASELINE.age, cities: [], states: [] }));
  const baseGender = baseline.reduce((a, b) => a + b.genderPP, 0) / baseline.length;
  const few = benchmarkModel(all.slice(0, 20));
  const many = benchmarkModel(truthOnly);
  console.log(`gender gap pts: platform avg ${baseGender.toFixed(1)}, 20 peers ${few.genderPP.toFixed(1)}, 200 peers ${many.genderPP.toFixed(1)}; age ${many.agePP.toFixed(1)}; top-5 cities ${(many.cityTop5 * 100).toFixed(0)}%`);
  assert.ok(many.genderPP < baseGender / 2, "learned estimate should halve the platform-average error");
  assert.ok(many.genderPP <= few.genderPP + 0.5);
  assert.ok(many.cityTop5 >= 0.6);
  assert.equal(many.coverage, 1);
});

test("measured error tightens margins and a vendor blends by its error", () => {
  const peers = world(120);
  const target = { ...peers[0].signals, id: "new" };
  const loose = estimateAudience(target, peers);
  const tight = estimateAudience(target, peers, { errors: { model: { genderPP: 3, agePP: 2, cityTop5: 0.8, n: 120 } } });
  assert.ok(tight.genderMargin < loose.genderMargin || tight.genderMargin === 3.75);
  const vendor = { source: "vendor", vendor: "acme", sampleSize: 800, female: 0.9, age: BASELINE.age, cities: [{ name: "Mumbai", share: 0.3 }], states: [] };
  const goodVendor = estimateAudience(target, peers, { vendor, errors: { model: { genderPP: 10, agePP: 5, cityTop5: 0.5, n: 50 }, vendor: { genderPP: 2, agePP: 2, cityTop5: 0.9, n: 50 } } });
  const badVendor = estimateAudience(target, peers, { vendor, errors: { model: { genderPP: 2, agePP: 2, cityTop5: 0.9, n: 50 }, vendor: { genderPP: 15, agePP: 9, cityTop5: 0.3, n: 50 } } });
  assert.ok(Math.abs(goodVendor.female - 0.9) < Math.abs(badVendor.female - 0.9));
  assert.equal(goodVendor.source, "vendor");
  const bv = benchmarkVendor(peers, { c1: peers[1].truth });
  assert.equal(bv.n, 1);
  assert.equal(bv.genderPP, 0);
});

test("verified views hide cities with too few people", () => {
  const v = toView({ source: "instagram_insights", female: 0.6, age: { "13-17": 0.05, "18-24": 0.5, "25-34": 0.3, "35-44": 0.1, "45+": 0.05 },
    cities: [{ name: "Mumbai", share: 0.4 }, { name: "Akola", share: 0.01 }], states: [], sampleSize: 1500 });
  assert.deepEqual(v.cities.map((c) => c.name), ["Mumbai"]);
  assert.equal(v.confidence, "high");
  assert.equal(v.genderMargin, 0);
  assert.equal(AGE_BUCKETS.length, v.age.length);
});

test("one lone verified lookalike never leaks its numbers", () => {
  const twin = { signals: { id: "twin", city: "Pune", gender: "female", age: 21, languages: ["English"], categories: ["Beauty"], followers: 8000, campus: true },
    truth: { female: 0.99, age: { "13-17": 0, "18-24": 1, "25-34": 0, "35-44": 0, "45+": 0 }, cities: [{ name: "Pune", share: 0.97 }], states: [] } };
  const target = { ...twin.signals, id: "t" };
  const e = estimateAudience(target, [twin]);
  const prior = signalPrior(target);
  assert.ok(Math.abs(e.female - prior.female) < 1e-9);
  assert.equal(e.peers, 0);
});

test("Meta follower_demographics become an audience profile", async () => {
  const { countsFrom, profileFromMeta } = await import("../lib/audience/meta.ts");
  const res = (dim, rows) => ({ data: [{ name: "follower_demographics", total_value: { breakdowns: [{ dimension_keys: ["timeframe", dim], results: rows.map(([k, v]) => ({ dimension_values: ["THIS_MONTH", k], value: v })) }] } }] });
  const p = profileFromMeta({
    gender: countsFrom(res("gender", [["F", 600], ["M", 380], ["U", 20]]), "gender"),
    age: countsFrom(res("age", [["18-24", 500], ["25-34", 300], ["45-54", 100], ["65+", 100]]), "age"),
    city: countsFrom(res("city", [["Mumbai, Maharashtra", 400], ["Pune, Maharashtra", 100], ["Delhi, Delhi", 50]]), "city"),
    country: countsFrom(res("country", [["IN", 950]]), "country"),
  });
  assert.ok(Math.abs(p.female - 600 / 980) < 1e-9);
  assert.equal(p.age["45+"], 0.2);
  assert.equal(p.cities[0].name, "Mumbai");
  assert.equal(p.cities[0].share, 0.4);
  assert.equal(p.states[0].name, "Maharashtra");
  assert.equal(p.states[0].share, 0.5);
  assert.equal(profileFromMeta({ gender: {}, age: {} }), null);
});
