/**
 * Demo audiences. Creators marked verified_insights get a full "real" breakdown built from their
 * fixture numbers; everyone else gets the same estimate the live app shows, learned from those
 * verified demo creators.
 */
import { estimateAudience, toView, type AudienceProfile, type AudienceView, type CreatorSignals, type Peer } from "@/lib/audience/model";
import { CREATORS, type DemoCreator } from "./fixtures";

const SPREAD = ["Mumbai", "Delhi", "Bangalore", "Pune", "Hyderabad", "Chennai", "Kolkata", "Ahmedabad", "Jaipur", "Surat", "Lucknow", "Indore"];

function hash(s: string) { return [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 11); }

export function demoTruth(c: DemoCreator): AudienceProfile {
  const young = c.audience.age_18_24 / 100;
  const rest = 1 - young;
  const age = { "13-17": rest * 0.12, "18-24": young, "25-34": rest * 0.6, "35-44": rest * 0.18, "45+": rest * 0.1 };
  const top = c.audience.top_cities.map((x) => ({ name: x.city, share: x.pct / 100 }));
  const left = 1 - top.reduce((a, x) => a + x.share, 0);
  const others = SPREAD.filter((n) => !top.some((t) => t.name === n));
  const h = hash(c.id);
  const tail = others.map((name, i) => ({ name, share: (left * 0.45 * (1 + ((h >> i) & 3))) / (others.length * 2.5) }));
  return { female: c.audience.female / 100, age, cities: [...top, ...tail].sort((a, b) => b.share - a.share), states: [] };
}

export function demoSignals(c: DemoCreator, gender: string | null = c.gender, languages: string[] = c.languages): CreatorSignals {
  return {
    id: c.id, city: c.city, gender, age: c.in_college ? 20 : null, languages, categories: c.categories, followers: c.followers,
    campus: c.in_college, captions: c.posts.map((p) => p.caption), bio: c.bio,
  };
}

export const DEMO_PEERS: Peer[] = CREATORS.filter((c) => c.verified_insights).map((c) => ({ signals: demoSignals(c), truth: demoTruth(c) }));

export function demoAudienceView(c: DemoCreator, over?: { gender?: string | null; languages?: string[] }): AudienceView {
  if (c.verified_insights) {
    return toView({ ...demoTruth(c), source: "instagram_insights", sampleSize: c.followers, capturedAt: c.last_fetched_at });
  }
  const s = demoSignals(c, over?.gender ?? c.gender, over?.languages ?? c.languages);
  return toView(estimateAudience(s, DEMO_PEERS));
}
