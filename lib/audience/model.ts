/**
 * Audience estimation model.
 *
 * Shows an audience split (gender, age, cities, states) for creators who have not connected
 * Instagram, without scraping follower lists. It blends three layers, best first:
 *
 *  1. Peers: creators who connected Instagram give us their real follower_demographics. For a
 *     creator without insights we average the audiences of the most similar connected creators,
 *     with a separate similarity per dimension (gender is driven by creator gender and niche,
 *     age by creator age and niche, geography by home city, languages and size).
 *  2. Signals: a starting estimate from public signals we already hold (home city, languages,
 *     niches, creator gender and age, follower tier, the scripts and city names in captions).
 *     Peers override it as soon as there are enough of them.
 *  3. Vendor: an optional bought estimate, blended by how far off it measured against verified
 *     creators in the last benchmark.
 *
 * Every estimate carries a margin of error and a confidence level, and cities backed by too few
 * people are folded into "Other cities". Pure TypeScript with no imports, so the benchmark script
 * and the tests can load it with `node --experimental-strip-types`.
 */

export const MODEL_VERSION = "aud-1.0";

/* ------------------------------------------------------------------ types */
export const AGE_BUCKETS = ["13-17", "18-24", "25-34", "35-44", "45+"] as const;
export type AgeBucket = (typeof AGE_BUCKETS)[number];
export type Share = { name: string; share: number };

/** One audience breakdown. Shares are fractions (0–1). */
export type AudienceProfile = {
  female: number;
  age: Record<AgeBucket, number>;
  cities: Share[];
  states: Share[];
};

export type AudienceSource = "instagram_insights" | "vendor" | "model";

/** A stored breakdown: verified insights, or a vendor's estimate. */
export type AudienceRecord = AudienceProfile & {
  source: AudienceSource;
  vendor?: string | null;
  /** People behind the numbers: followers for verified insights, sampled profiles for a vendor. */
  sampleSize?: number | null;
  capturedAt?: string | null;
};

/** What we know about a creator without their insights. */
export type CreatorSignals = {
  id: string;
  city: string | null;
  gender: string | null;
  age: number | null;
  languages: string[];
  categories: string[];
  followers: number | null;
  campus: boolean;
  captions?: string[];
  bio?: string | null;
};

/** A connected creator: signals plus real insights. */
export type Peer = { signals: CreatorSignals; truth: AudienceProfile };

/** Measured error from the latest benchmark, in percentage points. */
export type ErrorStats = { genderPP: number; agePP: number; cityTop5: number; n: number };

export type Confidence = "high" | "medium" | "low";

/** What the UI shows. Shares are whole-number percentages. */
export type AudienceView = {
  source: AudienceSource;
  vendor: string | null;
  confidence: Confidence;
  female: number;
  male: number;
  /** ± percentage points on the gender split (0 for verified). */
  genderMargin: number;
  age: { bucket: AgeBucket; pct: number }[];
  ageMargin: number;
  cities: { name: string; pct: number }[];
  otherCitiesPct: number;
  states: { name: string; pct: number }[];
  /** Verified creators the estimate learned from (model only). */
  peers: number;
  sampleSize: number | null;
  signals: string[];
  capturedAt: string | null;
  modelVersion: string | null;
};

/* ------------------------------------------------------------------ geography */
/**
 * City → state, with a weight for the city's share of India's urban Instagram audience. Weights
 * are urban-agglomeration populations in millions (Census 2011 projections), a stand-in until
 * verified creators replace them.
 */
const CITY: Record<string, { state: string; w: number }> = {
  Delhi: { state: "Delhi", w: 32 }, Mumbai: { state: "Maharashtra", w: 21 }, Kolkata: { state: "West Bengal", w: 15 },
  Bangalore: { state: "Karnataka", w: 13 }, Chennai: { state: "Tamil Nadu", w: 11.5 }, Hyderabad: { state: "Telangana", w: 10.5 },
  Ahmedabad: { state: "Gujarat", w: 8.5 }, Surat: { state: "Gujarat", w: 7.5 }, Pune: { state: "Maharashtra", w: 7 },
  Jaipur: { state: "Rajasthan", w: 4 }, Lucknow: { state: "Uttar Pradesh", w: 3.8 }, Kanpur: { state: "Uttar Pradesh", w: 3.2 },
  Indore: { state: "Madhya Pradesh", w: 3.2 }, Nagpur: { state: "Maharashtra", w: 3 }, Thane: { state: "Maharashtra", w: 2.5 },
  Bhopal: { state: "Madhya Pradesh", w: 2.5 }, Patna: { state: "Bihar", w: 2.5 }, Vadodara: { state: "Gujarat", w: 2.3 },
  Kochi: { state: "Kerala", w: 2.3 }, Coimbatore: { state: "Tamil Nadu", w: 2.3 }, Visakhapatnam: { state: "Andhra Pradesh", w: 2.2 },
  Ludhiana: { state: "Punjab", w: 2 }, Nashik: { state: "Maharashtra", w: 2 }, Agra: { state: "Uttar Pradesh", w: 1.9 },
  Varanasi: { state: "Uttar Pradesh", w: 1.7 }, Madurai: { state: "Tamil Nadu", w: 1.6 }, Rajkot: { state: "Gujarat", w: 1.6 },
  Meerut: { state: "Uttar Pradesh", w: 1.5 }, Srinagar: { state: "Jammu and Kashmir", w: 1.4 }, Aurangabad: { state: "Maharashtra", w: 1.4 },
  Amritsar: { state: "Punjab", w: 1.3 }, Vijayawada: { state: "Andhra Pradesh", w: 1.5 }, Ranchi: { state: "Jharkhand", w: 1.3 },
  Jodhpur: { state: "Rajasthan", w: 1.2 }, Raipur: { state: "Chhattisgarh", w: 1.2 }, Guwahati: { state: "Assam", w: 1.2 },
  Chandigarh: { state: "Chandigarh", w: 1.2 }, Bhubaneswar: { state: "Odisha", w: 1.1 }, Mysore: { state: "Karnataka", w: 1.1 },
  Thiruvananthapuram: { state: "Kerala", w: 1.7 }, Kozhikode: { state: "Kerala", w: 2 }, Dehradun: { state: "Uttarakhand", w: 0.8 },
  Mangalore: { state: "Karnataka", w: 0.7 }, Goa: { state: "Goa", w: 0.6 }, Gurgaon: { state: "Haryana", w: 1.5 },
  Noida: { state: "Uttar Pradesh", w: 1.2 }, Navi_Mumbai: { state: "Maharashtra", w: 1.5 }, Udaipur: { state: "Rajasthan", w: 0.6 },
  Kolhapur: { state: "Maharashtra", w: 0.6 }, Hubli: { state: "Karnataka", w: 0.9 }, Tiruchirappalli: { state: "Tamil Nadu", w: 1 },
  Warangal: { state: "Telangana", w: 0.8 }, Siliguri: { state: "West Bengal", w: 0.7 }, Jalandhar: { state: "Punjab", w: 0.9 },
};

const ALIAS: Record<string, string> = {
  bengaluru: "Bangalore", bombay: "Mumbai", "new delhi": "Delhi", madras: "Chennai", calcutta: "Kolkata", gurugram: "Gurgaon",
  "navi mumbai": "Navi_Mumbai", mysuru: "Mysore", mangaluru: "Mangalore", trivandrum: "Thiruvananthapuram", cochin: "Kochi",
  vizag: "Visakhapatnam", baroda: "Vadodara", calicut: "Kozhikode", panaji: "Goa", trichy: "Tiruchirappalli", poona: "Pune",
};

/** Normalise a city name to the table's key, or keep the input when unknown. */
export function canonicalCity(name: string | null | undefined): string | null {
  if (!name) return null;
  const t = name.trim();
  const low = t.toLowerCase();
  if (ALIAS[low]) return ALIAS[low];
  const hit = Object.keys(CITY).find((k) => k.toLowerCase() === low || k.replace("_", " ").toLowerCase() === low);
  return hit ?? t;
}
export const cityLabel = (k: string) => k.replace("_", " ");
export const stateOf = (city: string | null) => (city && CITY[city] ? CITY[city].state : null);

/** States where a language is mainly spoken. Hindi spreads thinly across the north. */
const LANG_STATES: Record<string, string[]> = {
  Marathi: ["Maharashtra"], Gujarati: ["Gujarat"], Tamil: ["Tamil Nadu"], Telugu: ["Telangana", "Andhra Pradesh"],
  Kannada: ["Karnataka"], Malayalam: ["Kerala"], Bengali: ["West Bengal"], Punjabi: ["Punjab", "Chandigarh"],
  Hindi: ["Delhi", "Uttar Pradesh", "Rajasthan", "Madhya Pradesh", "Bihar", "Haryana"],
};

/** Unicode script → language, for reading captions. */
const SCRIPTS: [RegExp, string][] = [
  [/[஀-௿]/g, "Tamil"], [/[ఀ-౿]/g, "Telugu"], [/[ಀ-೿]/g, "Kannada"], [/[ഀ-ൿ]/g, "Malayalam"],
  [/[ঀ-৿]/g, "Bengali"], [/[઀-૿]/g, "Gujarati"], [/[਀-੿]/g, "Punjabi"], [/[ऀ-ॿ]/g, "Hindi"],
];

/** Languages and city mentions found in captions and bio. */
export function readCaptions(texts: string[]): { languages: Record<string, number>; cities: Record<string, number> } {
  const languages: Record<string, number> = {};
  const cities: Record<string, number> = {};
  const names = [...Object.keys(CITY).map((k) => [k.replace("_", " ").toLowerCase(), k] as const), ...Object.entries(ALIAS)];
  for (const raw of texts) {
    if (!raw) continue;
    for (const [re, lang] of SCRIPTS) if ((raw.match(re)?.length ?? 0) >= 4) languages[lang] = (languages[lang] ?? 0) + 1;
    const low = raw.toLowerCase();
    for (const [n, key] of names) {
      // "#punefoodie", "Pune", "in mumbai" all count; "pune" inside another word does not
      if (new RegExp(`(^|[^a-z])#?${n.replace(" ", "\\s?")}`).test(low)) cities[key] = (cities[key] ?? 0) + 1;
    }
  }
  return { languages, cities };
}

/* ------------------------------------------------------------------ baselines */
/**
 * India's Instagram audience. Gender: 29.2% of the adult ad audience is female (DataReportal,
 * Digital 2025 India, from Meta's ad tools). Age: an assumption skewed young; it is the first
 * thing the benchmark replaces once enough creators connect.
 */
export const BASELINE = {
  female: 0.292,
  age: { "13-17": 0.06, "18-24": 0.4, "25-34": 0.36, "35-44": 0.12, "45+": 0.06 } as Record<AgeBucket, number>,
};

/** Niche effects on the share of women, in fraction points, before peers correct them. */
const NICHE_FEMALE: Record<string, number> = {
  Beauty: 0.3, Fashion: 0.2, Parenting: 0.22, Lifestyle: 0.1, Dance: 0.1, Food: 0.04, Education: 0.02, "Art & Design": 0.06,
  Travel: 0, Photography: -0.03, Music: -0.02, Fitness: -0.03, Comedy: -0.04, Finance: -0.09, Sports: -0.12, Tech: -0.13,
  Gaming: -0.16, Automotive: -0.19,
};
/** Niche effects on age: mass moved toward a bucket. */
const NICHE_AGE: Record<string, Partial<Record<AgeBucket, number>>> = {
  "Student / Campus": { "13-17": 0.05, "18-24": 0.2 }, Gaming: { "13-17": 0.06, "18-24": 0.12 }, Dance: { "13-17": 0.05, "18-24": 0.08 },
  Comedy: { "18-24": 0.06 }, Fashion: { "18-24": 0.06 }, Beauty: { "18-24": 0.04, "25-34": 0.04 }, Parenting: { "25-34": 0.18, "35-44": 0.1 },
  Finance: { "25-34": 0.14, "35-44": 0.06 }, Automotive: { "25-34": 0.1 }, Travel: { "25-34": 0.08 }, Food: { "25-34": 0.05 },
};

/** Share of the audience in the creator's own city, by follower count (local reach fades with size). */
function homeShareFor(followers: number | null, vernacular: boolean) {
  const f = followers ?? 20_000;
  const base = f < 10_000 ? 0.4 : f < 50_000 ? 0.3 : f < 250_000 ? 0.22 : f < 1_000_000 ? 0.15 : 0.1;
  return Math.min(0.6, vernacular ? base * 1.3 : base);
}

const ageBucketOf = (age: number | null): AgeBucket | null =>
  age == null ? null : age < 18 ? "13-17" : age < 25 ? "18-24" : age < 35 ? "25-34" : age < 45 ? "35-44" : "45+";
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const norm = <K extends string>(d: Record<K, number>): Record<K, number> => {
  const s = Object.values<number>(d).reduce((a, b) => a + b, 0) || 1;
  return Object.fromEntries(Object.entries<number>(d).map(([k, v]) => [k, v / s])) as Record<K, number>;
};
const sortShares = (m: Record<string, number>) => Object.entries(m).map(([name, share]) => ({ name, share })).sort((a, b) => b.share - a.share);

function rollupStates(cities: Share[]): Share[] {
  const m: Record<string, number> = {};
  for (const c of cities) {
    const s = stateOf(canonicalCity(c.name));
    if (s) m[s] = (m[s] ?? 0) + c.share;
  }
  return sortShares(m);
}

/* ------------------------------------------------------------------ signals prior */
function signalLanguages(s: CreatorSignals) {
  const fromCaptions = readCaptions([...(s.captions ?? []), s.bio ?? ""]);
  const langs = new Set(s.languages);
  const n = Math.max(1, (s.captions ?? []).length);
  for (const [l, k] of Object.entries(fromCaptions.languages)) if (k / n >= 0.2) langs.add(l);
  return { langs: [...langs], cityMentions: fromCaptions.cities };
}

/** The estimate from public signals alone. */
export function signalPrior(s: CreatorSignals): AudienceProfile & { used: string[] } {
  const used: string[] = [];
  const cats = s.categories.filter((c) => c in NICHE_FEMALE || c in NICHE_AGE);

  // gender
  let female = BASELINE.female;
  if (s.gender === "female") { female += 0.2; used.push("creator gender"); }
  else if (s.gender === "male") { female -= 0.04; used.push("creator gender"); }
  const nicheF = cats.map((c) => NICHE_FEMALE[c] ?? 0);
  if (nicheF.length) { female += nicheF.reduce((a, b) => a + b, 0) / nicheF.length; used.push("niche"); }
  female = clamp(female, 0.08, 0.92);

  // age: platform base, pulled toward the creator's own age and their niches
  const age: Record<AgeBucket, number> = { ...BASELINE.age };
  const own = ageBucketOf(s.age) ?? (s.campus ? "18-24" : null);
  if (own) {
    const i = AGE_BUCKETS.indexOf(own);
    AGE_BUCKETS.forEach((b, j) => { age[b] = age[b] * 0.65 + (j === i ? 0.21 : Math.abs(j - i) === 1 ? 0.07 : 0); });
    used.push(s.age != null ? "creator age" : "campus");
  }
  for (const c of cats) for (const [b, v] of Object.entries(NICHE_AGE[c] ?? {})) age[b as AgeBucket] += (v as number) / Math.max(1, cats.length);

  // geography
  const home = canonicalCity(s.city);
  const homeState = stateOf(home);
  const { langs, cityMentions } = signalLanguages(s);
  const vernacular = s.categories.includes("Regional / Vernacular");
  const cities: Record<string, number> = {};
  const add = (c: string, v: number) => { cities[c] = (cities[c] ?? 0) + v; };
  let left = 1;
  if (home) {
    const h = homeShareFor(s.followers, vernacular);
    add(home, h); left -= h; used.push("home city");
    if (homeState) {
      const same = Object.entries(CITY).filter(([k, v]) => v.state === homeState && k !== home);
      const tot = same.reduce((a, [, v]) => a + v.w, 0);
      for (const [k, v] of same) add(k, (0.1 * v.w) / tot);
      if (same.length) left -= 0.1;
    }
  }
  const regional = langs.filter((l) => l !== "English" && LANG_STATES[l]);
  if (regional.length) {
    used.push("languages");
    const per = (vernacular ? 0.1 : 0.06) / regional.length;
    for (const l of regional) {
      const states = LANG_STATES[l];
      const pool = Object.entries(CITY).filter(([, v]) => states.includes(v.state));
      const tot = pool.reduce((a, [, v]) => a + v.w, 0);
      for (const [k, v] of pool) add(k, (per * v.w) / tot);
      left -= per;
    }
  }
  const mentions = Object.entries(cityMentions).filter(([c]) => c !== home);
  if (mentions.length) {
    used.push("captions");
    for (const [c, k] of mentions.slice(0, 5)) { const v = Math.min(0.05, 0.015 * k); add(c, v); left -= v; }
  }
  // national spread: a bit over half of the rest lands in big cities, the rest is long tail
  const national = Math.max(0, left) * 0.55;
  const totW = Object.values(CITY).reduce((a, v) => a + v.w, 0);
  for (const [k, v] of Object.entries(CITY)) add(k, (national * v.w) / totW);

  const cityList = sortShares(cities);
  return { female, age: norm(age), cities: cityList, states: rollupStates(cityList), used };
}

/* ------------------------------------------------------------------ peers */
const tierIndex = (f: number | null) => (f == null ? 2 : f < 10_000 ? 0 : f < 50_000 ? 1 : f < 250_000 ? 2 : f < 1_000_000 ? 3 : 4);
const jaccard = (a: string[], b: string[]) => {
  if (!a.length && !b.length) return 1;
  const A = new Set(a), B = new Set(b);
  const inter = [...A].filter((x) => B.has(x)).length;
  return inter / (A.size + B.size - inter);
};

type Dim = "gender" | "age" | "geo";
/** How much each mismatch costs, per dimension. Distances become weights as exp(-d). */
const COST: Record<Dim, { gender: number; niche: number; age: number; city: number; lang: number; tier: number; campus: number }> = {
  gender: { gender: 1.4, niche: 1.6, age: 0.3, city: 0.2, lang: 0.2, tier: 0.15, campus: 0.3 },
  age: { gender: 0.3, niche: 1.0, age: 1.4, city: 0.2, lang: 0.2, tier: 0.2, campus: 1.0 },
  geo: { gender: 0.1, niche: 0.3, age: 0.1, city: 2.5, lang: 0.8, tier: 0.6, campus: 0.2 },
};

export function similarity(a: CreatorSignals, b: CreatorSignals, dim: Dim) {
  const c = COST[dim];
  const ca = canonicalCity(a.city), cb = canonicalCity(b.city);
  const cityD = ca && cb ? (ca === cb ? 0 : stateOf(ca) && stateOf(ca) === stateOf(cb) ? 0.5 : 1) : 0.6;
  const ageD = a.age != null && b.age != null ? Math.min(1, Math.abs(a.age - b.age) / 10) : 0.4;
  const genderD = a.gender && b.gender ? (a.gender === b.gender ? 0 : 1) : 0.5;
  const d =
    c.gender * genderD + c.niche * (1 - jaccard(a.categories, b.categories)) + c.age * ageD + c.city * cityD +
    c.lang * (1 - jaccard(a.languages, b.languages)) + c.tier * Math.min(2, Math.abs(tierIndex(a.followers) - tierIndex(b.followers))) / 2 +
    c.campus * (a.campus === b.campus ? 0 : 1);
  return Math.exp(-d);
}

/** Fewest similar verified creators before peers are used at all. */
export const MIN_PEERS = 5;
/** Most of the peer weight any one verified creator may carry. */
export const MAX_PEER_SHARE = 0.3;

/** Pseudo-peers the signal prior is worth, per dimension. */
const PRIOR_WEIGHT: Record<Dim, number> = { gender: 1.5, age: 1.5, geo: 1 };

function blend<T>(prior: T, peers: { w: number; v: T }[], k: number, mix: (items: { w: number; v: T }[]) => T) {
  return mix([{ w: k, v: prior }, ...peers]);
}
const effN = (ws: number[]) => { const s = ws.reduce((a, b) => a + b, 0); const s2 = ws.reduce((a, b) => a + b * b, 0); return s2 ? (s * s) / s2 : 0; };
const mixNum = (items: { w: number; v: number }[]) => items.reduce((a, i) => a + i.w * i.v, 0) / items.reduce((a, i) => a + i.w, 0);
const mixDist = <K extends string>(items: { w: number; v: Record<K, number> }[]) => {
  const out: Record<string, number> = {};
  for (const { w, v } of items) for (const [k, x] of Object.entries<number>(v)) out[k] = (out[k] ?? 0) + w * x;
  return norm(out) as Record<K, number>;
};
const toMap = (xs: Share[]) => Object.fromEntries(xs.map((x) => [canonicalCity(x.name) ?? x.name, x.share]));

export type Estimate = AudienceProfile & {
  source: AudienceSource;
  vendor: string | null;
  peers: number;
  peerWeight: { gender: number; age: number; geo: number };
  signals: string[];
  genderMargin: number;
  ageMargin: number;
  sampleSize: number | null;
};

/**
 * Estimate one creator's audience from peers and signals, and blend in a vendor record if there is one.
 * `errors` are the latest benchmark results for the model and the vendor, when a benchmark has run.
 */
export function estimateAudience(
  target: CreatorSignals,
  peers: Peer[],
  opts: { vendor?: AudienceRecord | null; errors?: { model?: ErrorStats | null; vendor?: ErrorStats | null } } = {},
): Estimate {
  const prior = signalPrior(target);
  const others = peers.filter((p) => p.signals.id !== target.id);
  const weigh = (dim: Dim) => {
    const list = others.map((p) => ({ p, w: similarity(target, p.signals, dim) })).filter((x) => x.w > 0.02).sort((a, b) => b.w - a.w).slice(0, 25);
    // Privacy: never let an estimate echo one creator's real insights. Use peers only when there
    // are at least MIN_PEERS of them, and cap any one peer at MAX_PEER_SHARE of the peer weight.
    if (list.length < MIN_PEERS) return [];
    const total = list.reduce((a, x) => a + x.w, 0);
    return list.map((x) => ({ ...x, w: Math.min(x.w, total * MAX_PEER_SHARE) }));
  };

  const gp = weigh("gender"), ap = weigh("age"), cp = weigh("geo");
  const female = blend(prior.female, gp.map(({ p, w }) => ({ w, v: p.truth.female })), PRIOR_WEIGHT.gender, mixNum);
  const age = blend(prior.age, ap.map(({ p, w }) => ({ w, v: p.truth.age })), PRIOR_WEIGHT.age, mixDist);

  // Geography: peers in the same city tell us the city mix directly; all peers tell us how much of
  // an audience stays in the home city at this size, which rescales the signal layout.
  let cityMap = toMap(prior.cities);
  const home = canonicalCity(target.city);
  if (home && others.length >= MIN_PEERS) {
    const homeShares = others.map((p) => {
      const ph = canonicalCity(p.signals.city);
      return { w: Math.exp(-0.8 * Math.abs(tierIndex(p.signals.followers) - tierIndex(target.followers))), v: ph ? toMap(p.truth.cities)[ph] ?? 0 : 0 };
    }).filter((x) => x.v > 0);
    if (homeShares.length >= MIN_PEERS) {
      const learned = blend(cityMap[home] ?? 0, homeShares, PRIOR_WEIGHT.geo, mixNum);
      const rest = 1 - (cityMap[home] ?? 0);
      const scale = rest > 0 ? (1 - learned) / rest : 1;
      cityMap = Object.fromEntries(Object.entries(cityMap).map(([k, v]) => [k, k === home ? learned : v * scale]));
    }
  }
  const local = cp.filter(({ p }) => canonicalCity(p.signals.city) === home);
  if (local.length >= MIN_PEERS) {
    const items = [{ w: PRIOR_WEIGHT.geo, v: cityMap }, ...local.map(({ p, w }) => ({ w, v: toMap(p.truth.cities) }))];
    const out: Record<string, number> = {};
    const tw = items.reduce((a, i) => a + i.w, 0);
    for (const { w, v } of items) for (const [k, x] of Object.entries(v)) out[k] = (out[k] ?? 0) + (w * x) / tw;
    cityMap = out;
  }

  const nG = effN(gp.map((x) => x.w)), nA = effN(ap.map((x) => x.w));
  const wG = gp.reduce((a, x) => a + x.w, 0), wA = ap.reduce((a, x) => a + x.w, 0);
  // Margins: the benchmark's measured error when we have one, otherwise shrink with peer weight.
  const me = opts.errors?.model;
  let genderMargin = me && me.n >= 10 ? me.genderPP * 1.25 : 15 / Math.sqrt(1 + wG / PRIOR_WEIGHT.gender);
  let ageMargin = me && me.n >= 10 ? me.agePP * 1.25 : 9 / Math.sqrt(1 + wA / PRIOR_WEIGHT.age);
  genderMargin = Math.max(3, genderMargin);
  ageMargin = Math.max(2, ageMargin);

  let est: Estimate = {
    female, age, cities: sortShares(cityMap), states: [], source: "model", vendor: null,
    peers: Math.round(Math.max(nG, nA)), peerWeight: { gender: wG, age: wA, geo: local.reduce((a, x) => a + x.w, 0) },
    signals: prior.used, genderMargin, ageMargin, sampleSize: null,
  };

  // Vendor blend: inverse-variance weights from the benchmark; assume ±8 points until measured.
  const v = opts.vendor;
  if (v) {
    const ve = opts.errors?.vendor;
    const vm = Math.max(2, ve && ve.n >= 10 ? ve.genderPP * 1.25 : 8);
    const va = Math.max(2, ve && ve.n >= 10 ? ve.agePP * 1.25 : 6);
    const wv = 1 / vm ** 2, wm = 1 / est.genderMargin ** 2;
    const wva = 1 / va ** 2, wma = 1 / est.ageMargin ** 2;
    const cityW = ve && me && ve.n >= 10 && me.n >= 10 ? ve.cityTop5 / Math.max(0.01, ve.cityTop5 + me.cityTop5) : 0.6;
    const vc = toMap(v.cities), mc = toMap(est.cities);
    const keys = new Set([...Object.keys(vc), ...Object.keys(mc)]);
    est = {
      ...est,
      female: (v.female * wv + est.female * wm) / (wv + wm),
      age: mixDist([{ w: wva, v: v.age }, { w: wma, v: est.age }]),
      cities: sortShares(Object.fromEntries([...keys].map((k) => [k, (vc[k] ?? 0) * cityW + (mc[k] ?? 0) * (1 - cityW)]))),
      source: "vendor", vendor: v.vendor ?? null, sampleSize: v.sampleSize ?? null,
      genderMargin: Math.max(2, 1 / Math.sqrt(wv + wm)), ageMargin: Math.max(2, 1 / Math.sqrt(wva + wma)),
      signals: [...est.signals, "vendor sample"],
    };
  }
  est.states = rollupStates(est.cities);
  return est;
}

/* ------------------------------------------------------------------ view */
export const confidenceOf = (genderMargin: number): Confidence => (genderMargin <= 5 ? "high" : genderMargin <= 9 ? "medium" : "low");

/** Fewest people a city needs behind it before we show it on its own. */
export const MIN_CITY_PEOPLE = 25;
/** Smallest share an estimated city needs to be shown on its own. */
export const MIN_ESTIMATED_CITY_SHARE = 0.02;

/** Round shares to whole percentages that add up to 100 (largest remainder). */
export function wholePercents(shares: number[]): number[] {
  const total = shares.reduce((a, b) => a + b, 0) || 1;
  const raw = shares.map((s) => (s / total) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

/**
 * Turn a verified record or an estimate into what the UI shows. Cities backed by fewer than
 * MIN_CITY_PEOPLE people (or, for model estimates, under 2%) go into "Other cities", and at most
 * six are listed.
 */
export function toView(
  input: (AudienceRecord & { source: "instagram_insights" }) | Estimate,
  extra: { followers?: number | null; capturedAt?: string | null } = {},
): AudienceView {
  const verified = input.source === "instagram_insights";
  const people = verified ? (input.sampleSize ?? extra.followers ?? null) : input.sampleSize;
  const keep = input.cities.filter((c) => {
    if (people != null && c.share * people < MIN_CITY_PEOPLE) return false;
    if (!verified && c.share < MIN_ESTIMATED_CITY_SHARE) return false;
    return true;
  }).slice(0, 6);
  const shown = keep.map((c) => Math.round(c.share * 100));
  const ages = wholePercents(AGE_BUCKETS.map((b) => input.age[b] ?? 0));
  const female = Math.round(input.female * 100);
  const est = verified ? null : (input as Estimate);
  return {
    source: input.source,
    vendor: est?.vendor ?? (input as AudienceRecord).vendor ?? null,
    confidence: verified ? "high" : confidenceOf(Math.round(est!.genderMargin)),
    female, male: 100 - female,
    genderMargin: verified ? 0 : Math.round(est!.genderMargin),
    age: AGE_BUCKETS.map((bucket, i) => ({ bucket, pct: ages[i] })),
    ageMargin: verified ? 0 : Math.round(est!.ageMargin),
    cities: keep.map((c, i) => ({ name: cityLabel(c.name), pct: shown[i] })).filter((c) => c.pct > 0),
    otherCitiesPct: Math.max(0, 100 - shown.reduce((a, b) => a + b, 0)),
    states: (input.states.length ? input.states : rollupStates(input.cities)).slice(0, 4).map((s) => ({ name: s.name, pct: Math.round(s.share * 100) })).filter((s) => s.pct > 0),
    peers: est?.peers ?? 0,
    sampleSize: people ?? null,
    signals: est?.signals ?? [],
    capturedAt: extra.capturedAt ?? (input as AudienceRecord).capturedAt ?? null,
    modelVersion: verified ? null : MODEL_VERSION,
  };
}

/** Age 18–24 and women, as whole percentages, for compact cards. */
export const audienceHeadline = (v: AudienceView) => ({ audience_18_24: v.age.find((a) => a.bucket === "18-24")?.pct ?? 0, female: v.female });

/* ------------------------------------------------------------------ benchmark */
export type Score = { genderPP: number; agePP: number; cityTop5: number };

/** Gender gap in points, mean age-bucket gap in points, and how many of the true top 5 cities we named. */
export function score(truth: AudienceProfile, est: AudienceProfile): Score {
  const top = (xs: Share[]) => [...xs].sort((a, b) => b.share - a.share).slice(0, 5).map((x) => canonicalCity(x.name));
  const t5 = top(truth.cities), e5 = new Set(top(est.cities));
  return {
    genderPP: Math.abs(truth.female - est.female) * 100,
    agePP: (AGE_BUCKETS.reduce((a, b) => a + Math.abs((truth.age[b] ?? 0) - (est.age[b] ?? 0)), 0) / AGE_BUCKETS.length) * 100,
    cityTop5: t5.length ? t5.filter((c) => e5.has(c)).length / t5.length : 0,
  };
}

export type BenchmarkResult = ErrorStats & { coverage: number; rows: ({ id: string } & Score)[] };

const summarise = (rows: ({ id: string } & Score)[], total: number): BenchmarkResult => {
  const avg = (k: keyof Score) => (rows.length ? rows.reduce((a, r) => a + r[k], 0) / rows.length : 0);
  return { n: rows.length, coverage: total ? rows.length / total : 0, genderPP: avg("genderPP"), agePP: avg("agePP"), cityTop5: avg("cityTop5"), rows };
};

/** Leave-one-out: estimate each verified creator from all the others and score it against the truth. */
export function benchmarkModel(peers: Peer[]): BenchmarkResult {
  const rows = peers.map((p) => ({ id: p.signals.id, ...score(p.truth, estimateAudience(p.signals, peers)) }));
  return summarise(rows, peers.length);
}

/** Score a vendor's estimates for verified creators. Coverage = share of verified creators the vendor returned. */
export function benchmarkVendor(peers: Peer[], vendorById: Record<string, AudienceProfile | undefined>): BenchmarkResult {
  const rows = peers.flatMap((p) => { const v = vendorById[p.signals.id]; return v ? [{ id: p.signals.id, ...score(p.truth, v) }] : []; });
  return summarise(rows, peers.length);
}
