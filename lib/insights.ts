/**
 * Creator insights: pure functions that turn the profile data we already hold (Instagram stats,
 * recent posts, weekly follower snapshots, our own campaign history) into the analysis shown on
 * the creator profile, the compare view, lists and the PDF media kit.
 *
 * Nothing here calls a network. Every number says where it came from, and anything that is a
 * benchmark or an estimate is labelled as one in the UI.
 */
import { followerTier } from "@/lib/constants";

export type InsightPost = {
  id: string;
  type: string;
  likes: number | null;
  comments: number | null;
  views: number | null;
  caption: string | null;
  postedAt: string | null;
};

export type InsightInput = {
  followers: number | null;
  following: number | null;
  er: number | null;
  avgLikes: number | null;
  /** Used when no posts are loaded. */
  avgComments?: number | null;
  avgViews: number | null;
  growth: number[]; // weekly follower snapshots, oldest first
  posts: InsightPost[];
  rate: number | null;
  reliability: number | null; // 0–100, from our own delivery history
  rating: number | null; // 1–5, brand/manager rating
  campaigns: number; // briefs with us that reached confirmed or delivered
  categories: string[];
};

/* ------------------------------------------------------------------ */
/* Benchmarks                                                          */
/* ------------------------------------------------------------------ */

/** Typical Instagram engagement-rate bands for Indian creators by follower tier (industry ranges). */
export const ER_BENCHMARK: Record<string, { low: number; median: number; high: number }> = {
  nano: { low: 3.5, median: 5.5, high: 8 },
  micro: { low: 2.5, median: 3.6, high: 5.5 },
  mid: { low: 1.6, median: 2.4, high: 3.8 },
  macro: { low: 1.1, median: 1.7, high: 2.8 },
  mega: { low: 0.7, median: 1.2, high: 2 },
};

export function benchmarkFor(followers: number | null) {
  const tier = followerTier(followers) ?? followerTier(1000)!;
  return { tier, ...ER_BENCHMARK[tier.key] };
}

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
const mean = (a: number[]) => (a.length ? sum(a) / a.length : 0);
function median(a: number[]) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** Piecewise-linear map through [x, y] points. */
function curve(x: number, pts: [number, number][]) {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x0, y0] = pts[i - 1];
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return pts.at(-1)![1];
}

/* ------------------------------------------------------------------ */
/* Engagement                                                          */
/* ------------------------------------------------------------------ */

export function engagement(i: InsightInput) {
  const f = i.followers ?? 0;
  const per = i.posts
    .filter((p) => p.likes != null)
    .map((p) => ({ ...p, er: f ? (((p.likes ?? 0) + (p.comments ?? 0)) / f) * 100 : 0 }));
  const ers = per.map((p) => p.er);
  const er = i.er ?? (ers.length ? mean(ers) : null);
  const likes = per.map((p) => p.likes ?? 0);
  const comments = per.map((p) => p.comments ?? 0);
  const views = per.map((p) => p.views ?? 0).filter(Boolean);
  const avgLikes = i.avgLikes ?? (likes.length ? mean(likes) : null);
  const avgComments = comments.length ? mean(comments) : (i.avgComments ?? null);
  const avgViews = i.avgViews ?? (views.length ? mean(views) : null);
  const sd = ers.length > 1 ? Math.sqrt(mean(ers.map((v) => (v - mean(ers)) ** 2))) : 0;
  const cv = ers.length > 1 && mean(ers) ? sd / mean(ers) : null;
  const bench = benchmarkFor(i.followers);
  return {
    er,
    medianEr: ers.length ? median(ers) : er,
    avgLikes,
    avgComments,
    avgViews,
    /** Comments as a share of likes. Organic accounts sit roughly between 0.5% and 15%. */
    commentRatio: avgLikes && avgComments != null ? (avgComments / avgLikes) * 100 : null,
    /** Average views as a share of followers. */
    viewRate: avgViews != null && f ? (avgViews / f) * 100 : null,
    /** 0–100: how evenly engagement holds up post to post. */
    consistency: cv == null ? null : Math.round(clamp(100 - cv * 120)),
    bench,
    vsBench: er != null ? er / bench.median : null,
    perPost: per,
  };
}

/* ------------------------------------------------------------------ */
/* Content                                                             */
/* ------------------------------------------------------------------ */

const FORMAT_LABEL: Record<string, string> = { reel: "Reels", video: "Reels", clips: "Reels", post: "Photos", image: "Photos", sidecar: "Carousels", carousel: "Carousels" };
export const formatLabel = (t: string) => FORMAT_LABEL[t.toLowerCase()] ?? "Posts";

export function formats(i: InsightInput) {
  const f = i.followers ?? 0;
  const by = new Map<string, InsightPost[]>();
  for (const p of i.posts) by.set(formatLabel(p.type), [...(by.get(formatLabel(p.type)) ?? []), p]);
  const out = [...by.entries()].map(([label, ps]) => {
    const eng = ps.map((p) => (p.likes ?? 0) + (p.comments ?? 0));
    const v = ps.map((p) => p.views ?? 0).filter(Boolean);
    return { label, count: ps.length, share: Math.round((ps.length / i.posts.length) * 100), avgEngagement: mean(eng), er: f ? (mean(eng) / f) * 100 : 0, avgViews: v.length ? mean(v) : null };
  });
  out.sort((a, b) => b.count - a.count);
  const best = [...out].sort((a, b) => b.er - a.er)[0] ?? null;
  return { list: out, best: out.length > 1 ? best : null };
}

/** Keyword map used to read content themes from captions and hashtags. */
const THEMES: Record<string, string[]> = {
  Food: ["food", "chai", "café", "cafe", "snack", "pizza", "menu", "recipe", "eat", "biryani", "coffee", "foodie", "restaurant"],
  Fashion: ["outfit", "ootd", "style", "styled", "drop", "kicks", "sneaker", "fashion", "wear", "lookbook"],
  Beauty: ["grwm", "skin", "skincare", "makeup", "glow", "beauty", "hair", "lip"],
  Travel: ["trip", "travel", "weekend", "monsoon", "diaries", "goa", "trek", "explore"],
  Fitness: ["gym", "workout", "fitness", "run", "yoga", "protein"],
  Tech: ["tech", "unboxing", "gadget", "phone", "laptop", "setup", "app"],
  Comedy: ["pov", "comedy", "funny", "meme", "relatable"],
  Music: ["music", "song", "cover", "dj", "playlist", "singing"],
  Dance: ["dance", "choreo", "routine", "crew"],
  "Student / Campus": ["campus", "college", "fest", "semester", "exam", "study", "farewell", "internship", "freshers", "hostel"],
  Finance: ["money", "budget", "invest", "₹", "saving", "finance"],
  Lifestyle: ["day in", "vlog", "routine", "life", "behind the scenes", "lifestyle"],
};

/**
 * Content categories with their share of recent posts. Each post counts once, toward the themes
 * its caption shows; declared categories break ties, so a creator's own niche leads when posts
 * say nothing.
 */
export function contentCategories(i: InsightInput) {
  const counts = new Map<string, number>();
  let tagged = 0;
  for (const p of i.posts) {
    const text = (p.caption ?? "").toLowerCase();
    const hits = Object.entries(THEMES).filter(([, words]) => words.some((w) => text.includes(w))).map(([k]) => k);
    if (!hits.length) continue;
    tagged++;
    for (const h of hits) counts.set(h, (counts.get(h) ?? 0) + 1 / hits.length);
  }
  i.categories.forEach((c, k) => counts.set(c, (counts.get(c) ?? 0) + 0.75 / (k + 1)));
  const total = sum([...counts.values()]) || 1;
  const list = [...counts.entries()]
    .map(([label, v]) => ({ label, pct: (v / total) * 100, declared: i.categories.includes(label) }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 6);
  return { list, tagged, sample: i.posts.length };
}

export function hashtags(i: InsightInput) {
  const tags = new Map<string, number>();
  for (const p of i.posts) for (const m of (p.caption ?? "").matchAll(/#([\p{L}\p{N}_]+)/gu)) tags.set(m[1].toLowerCase(), (tags.get(m[1].toLowerCase()) ?? 0) + 1);
  return [...tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tag, n]) => ({ tag, n }));
}

const SPONSOR = /(#ad\b|#sponsored|#collab|#partner|paid partnership|#gifted|in collaboration with|#brandambassador)/i;

/** Brands the creator has tagged in recent posts, and whether the post was marked as paid. */
export function brandMentions(i: InsightInput) {
  const by = new Map<string, { handle: string; posts: number; sponsored: number; last: string | null; er: number[] }>();
  const f = i.followers ?? 0;
  for (const p of i.posts) {
    const cap = p.caption ?? "";
    const paid = SPONSOR.test(cap);
    for (const m of cap.matchAll(/@([a-z0-9._]{2,30})/gi)) {
      const h = m[1].replace(/\.$/, "").toLowerCase();
      const e = by.get(h) ?? { handle: h, posts: 0, sponsored: 0, last: null, er: [] };
      e.posts++;
      if (paid) e.sponsored++;
      if (p.postedAt && (!e.last || p.postedAt > e.last)) e.last = p.postedAt;
      if (f) e.er.push((((p.likes ?? 0) + (p.comments ?? 0)) / f) * 100);
      by.set(h, e);
    }
  }
  const list = [...by.values()].map((b) => ({ ...b, avgEr: b.er.length ? mean(b.er) : null })).sort((a, b) => b.posts - a.posts);
  const paidPosts = i.posts.filter((p) => SPONSOR.test(p.caption ?? ""));
  const paidEr = f && paidPosts.length ? mean(paidPosts.map((p) => (((p.likes ?? 0) + (p.comments ?? 0)) / f) * 100)) : null;
  const organic = i.posts.filter((p) => !SPONSOR.test(p.caption ?? ""));
  const organicEr = f && organic.length ? mean(organic.map((p) => (((p.likes ?? 0) + (p.comments ?? 0)) / f) * 100)) : null;
  return { list, paidShare: i.posts.length ? Math.round((paidPosts.length / i.posts.length) * 100) : 0, paidEr, organicEr };
}

/** Posts per week across the dated posts we hold. */
export function cadence(i: InsightInput) {
  const d = i.posts.map((p) => (p.postedAt ? Date.parse(p.postedAt) : NaN)).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b);
  if (d.length < 2) return null;
  const weeks = Math.max(1, (d.at(-1)! - d[0]) / (7 * 86400000));
  return { perWeek: (d.length - 1) / weeks, last: new Date(d.at(-1)!).toISOString() };
}

/* ------------------------------------------------------------------ */
/* Growth                                                              */
/* ------------------------------------------------------------------ */

export function growth(i: InsightInput) {
  const g = i.growth;
  if (g.length < 2) return null;
  const pct = (a: number, b: number) => (a ? ((b - a) / a) * 100 : 0);
  const gains = g.slice(1).map((v, k) => v - g[k]);
  const typical = median(gains.map(Math.abs));
  // A week that adds more than 3x the usual weekly gain and over 2% of followers looks bought.
  const spikes = gains.map((v, k) => ({ week: k + 1, gain: v, pct: pct(g[k], g[k + 1]) })).filter((s) => s.gain > Math.max(typical * 3, g[s.week - 1] * 0.02));
  return {
    w4: g.length > 4 ? pct(g.at(-5)!, g.at(-1)!) : pct(g[0], g.at(-1)!),
    total: pct(g[0], g.at(-1)!),
    weeks: g.length - 1,
    avgWeekly: mean(gains),
    monthly: g.length > 4 ? pct(g.at(-5)!, g.at(-1)!) : null,
    gains,
    spikes,
    lost: gains.filter((v) => v < 0).length,
  };
}

/* ------------------------------------------------------------------ */
/* Audience quality (authenticity)                                     */
/* ------------------------------------------------------------------ */

export type Check = { label: string; ok: boolean | null; detail: string };

export function authenticity(i: InsightInput) {
  const e = engagement(i);
  const gr = growth(i);
  const checks: Check[] = [];
  if (e.er != null) {
    const r = e.vsBench ?? 0;
    checks.push({
      label: "Engagement fits the follower count",
      ok: r >= 0.45 && r <= 2.6,
      detail: r < 0.45 ? `${e.er.toFixed(1)}% is far below the ${e.bench.median}% typical for ${e.bench.tier.label.split(" ")[0]} creators, a sign of inactive followers.`
        : r > 2.6 ? `${e.er.toFixed(1)}% is unusually high for this size. Check comments for engagement pods.`
        : `${e.er.toFixed(1)}% sits in the normal band for ${e.bench.tier.label.split(" ")[0]} creators.`,
    });
  }
  if (e.commentRatio != null) {
    const c = e.commentRatio;
    checks.push({
      label: "Real conversation in comments",
      ok: c >= 0.4 && c <= 18,
      detail: c < 0.4 ? `Only ${c.toFixed(1)} comments per 100 likes. Likes may be inflated.` : c > 18 ? `${c.toFixed(0)} comments per 100 likes is high. Check for giveaway or pod comments.` : `${c.toFixed(1)} comments per 100 likes, a healthy ratio.`,
    });
  }
  if (gr) {
    checks.push({
      label: "Steady follower growth",
      ok: gr.spikes.length === 0,
      detail: gr.spikes.length ? `${gr.spikes.length} sudden jump${gr.spikes.length > 1 ? "s" : ""} (week ${gr.spikes.map((s) => s.week).join(", ")}). Spikes like this often mean bought followers or a giveaway.` : `No sudden jumps over ${gr.weeks} weeks of snapshots.`,
    });
  }
  if (e.viewRate != null) {
    checks.push({
      label: "Reels reach beyond followers",
      ok: e.viewRate >= 15,
      detail: `Average views are ${e.viewRate.toFixed(0)}% of followers${e.viewRate >= 100 ? ", so content travels well past the follower base" : e.viewRate < 15 ? ", which is low" : ""}.`,
    });
  }
  if (i.following != null && i.followers) {
    const r = i.following / i.followers;
    checks.push({ label: "Not a follow-for-follow account", ok: r < 0.8, detail: `Follows ${i.following.toLocaleString("en-IN")} accounts, ${(r * 100).toFixed(0)}% of their follower count.` });
  }
  const scored = checks.filter((c) => c.ok != null);
  const score = scored.length ? Math.round((scored.filter((c) => c.ok).length / scored.length) * 100) : null;
  return { checks, score, label: score == null ? "Not enough data" : score >= 80 ? "High quality" : score >= 50 ? "Mixed signals" : "Needs a closer look" };
}

/* ------------------------------------------------------------------ */
/* Cost                                                                */
/* ------------------------------------------------------------------ */

/** Typical Indian market fee per Instagram post, in ₹ per follower, by tier. */
const RATE_PER_FOLLOWER: Record<string, [number, number]> = {
  nano: [0.25, 0.6], micro: [0.08, 0.2], mid: [0.05, 0.12], macro: [0.035, 0.08], mega: [0.02, 0.05],
};

export function cost(i: InsightInput) {
  const e = engagement(i);
  const tier = followerTier(i.followers);
  const band = tier ? RATE_PER_FOLLOWER[tier.key] : null;
  const round = (n: number) => (n < 10000 ? Math.round(n / 500) * 500 : Math.round(n / 1000) * 1000);
  const estimate = band && i.followers ? { low: Math.max(1000, round(i.followers * band[0])), high: Math.max(2000, round(i.followers * band[1])) } : null;
  const fee = i.rate ?? (estimate ? (estimate.low + estimate.high) / 2 : null);
  const engagements = (e.avgLikes ?? 0) + (e.avgComments ?? 0);
  return {
    rate: i.rate,
    estimate,
    /** ₹ per 1,000 views. */
    cpv: fee && e.avgViews ? (fee / e.avgViews) * 1000 : null,
    /** ₹ per like or comment. */
    cpe: fee && engagements ? fee / engagements : null,
    basis: i.rate ? "quoted" as const : "estimated" as const,
  };
}

/* ------------------------------------------------------------------ */
/* Vigor score                                                         */
/* ------------------------------------------------------------------ */

export type ScorePart = { key: string; label: string; weight: number; value: number; note: string };

/**
 * One 0–100 score with every part shown. Unlike a black-box rank, each part says what drove it,
 * and the track-record part uses our own delivery data, which no outside tool has.
 */
export function vigorScore(i: InsightInput) {
  const e = engagement(i);
  const gr = growth(i);
  const auth = authenticity(i);
  const parts: ScorePart[] = [];

  const r = e.vsBench;
  const engVal = r == null ? 50 : r > 2.6 ? 70 : curve(r, [[0.3, 15], [0.6, 40], [1, 65], [1.5, 85], [2, 95]]);
  parts.push({ key: "engagement", label: "Engagement", weight: 30, value: Math.round(engVal), note: r == null ? "No engagement data yet" : `${(r * 100).toFixed(0)}% of the tier median` });

  const vr = e.viewRate;
  const reachVal = vr == null ? 50 : curve(vr, [[5, 15], [20, 40], [50, 65], [100, 85], [200, 97]]);
  parts.push({ key: "reach", label: "Reach", weight: 20, value: Math.round(reachVal), note: vr == null ? "No view data yet" : `Views reach ${vr.toFixed(0)}% of followers` });

  const growVal = gr == null ? 50 : clamp(curve(gr.monthly ?? gr.total, [[-3, 20], [0, 45], [2, 62], [5, 78], [12, 92]]) - gr.spikes.length * 15);
  parts.push({ key: "growth", label: "Growth", weight: 15, value: Math.round(growVal), note: gr == null ? "Needs two weekly snapshots" : `${(gr.monthly ?? gr.total) >= 0 ? "+" : ""}${(gr.monthly ?? gr.total).toFixed(1)}% in 4 weeks${gr.spikes.length ? ", with spikes" : ""}` });

  parts.push({ key: "quality", label: "Audience quality", weight: 15, value: auth.score ?? 50, note: auth.label });

  const hasTrack = i.reliability != null && i.campaigns > 0;
  const trackVal = hasTrack ? clamp((i.reliability ?? 60) * 0.7 + ((i.rating ?? 4) / 5) * 30) : i.reliability != null ? clamp(i.reliability * 0.6 + 20) : 55;
  parts.push({ key: "track", label: "Track record", weight: 20, value: Math.round(trackVal), note: hasTrack ? `${i.campaigns} campaign${i.campaigns > 1 ? "s" : ""} with us${i.rating ? `, rated ${i.rating}/5` : ""}` : i.reliability != null ? `Reliability ${i.reliability}/100 from screening` : "No campaigns with us yet" });

  const total = Math.round(sum(parts.map((p) => p.value * p.weight)) / sum(parts.map((p) => p.weight)));
  return { total, grade: grade(total), parts };
}

export function grade(n: number) {
  return n >= 85 ? { label: "Excellent", tone: "ok" as const } : n >= 70 ? { label: "Strong", tone: "cobalt" as const } : n >= 55 ? { label: "Good", tone: "cobalt" as const } : n >= 40 ? { label: "Fair", tone: "warn" as const } : { label: "Weak", tone: "bad" as const };
}

/** Everything the profile needs, computed once. */
export function analyse(i: InsightInput) {
  return {
    engagement: engagement(i),
    formats: formats(i),
    categories: contentCategories(i),
    hashtags: hashtags(i),
    brands: brandMentions(i),
    cadence: cadence(i),
    growth: growth(i),
    authenticity: authenticity(i),
    cost: cost(i),
    score: vigorScore(i),
  };
}
export type Analysis = ReturnType<typeof analyse>;

/** A lighter score for table rows that only have summary stats (no posts). */
export function quickScore(r: { followers: number | null; er: number | null; avgViews: number | null; avgLikes: number | null; growth: number[]; rate: number | null; rating: number | null; categories: string[]; score?: number | null }, reliability: number | null = null) {
  if (r.score != null) return r.score;
  return vigorScore({ followers: r.followers, following: null, er: r.er, avgLikes: r.avgLikes, avgViews: r.avgViews, growth: r.growth, posts: [], rate: r.rate, reliability, rating: r.rating, campaigns: 0, categories: r.categories }).total;
}

/** Fee for one post from summary stats: the quoted rate, else the middle of the market estimate. */
export function rowFee(r: { followers: number | null; rate: number | null }) {
  if (r.rate) return { fee: r.rate, estimated: false };
  const c = cost({ followers: r.followers, following: null, er: null, avgLikes: null, avgViews: null, growth: [], posts: [], rate: null, reliability: null, rating: null, campaigns: 0, categories: [] });
  return { fee: c.estimate ? (c.estimate.low + c.estimate.high) / 2 : null, estimated: true };
}

/** Totals for a group of creators (a list or a selection). */
export function groupSummary(rows: { followers: number | null; er: number | null; avgViews: number | null; rate: number | null; categories: string[]; city: string | null }[]) {
  const reach = rows.reduce((s, r) => s + (r.followers ?? 0), 0);
  const weighted = rows.reduce((s, r) => s + (r.followers ?? 0) * (r.er ?? 0), 0);
  const views = rows.reduce((s, r) => s + (r.avgViews ?? 0), 0);
  const fees = rows.map(rowFee);
  const budget = fees.reduce((s, f) => s + (f.fee ?? 0), 0);
  const tally = (vals: (string | null)[]) => {
    const m = new Map<string, number>();
    vals.forEach((v) => v && m.set(v, (m.get(v) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => ({ label: k, n }));
  };
  return {
    count: rows.length, reach, er: reach ? weighted / reach : null, views, budget,
    estimated: fees.some((f) => f.estimated), cpv: views ? (budget / views) * 1000 : null,
    cities: tally(rows.map((r) => r.city)), niches: tally(rows.flatMap((r) => r.categories)),
  };
}
