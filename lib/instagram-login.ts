import "server-only";
/**
 * Instagram Login (Instagram API with Instagram Login, "Business Login for Instagram").
 *
 * A creator with a professional (Business or Creator) account authorises us; we keep a long-lived
 * token (60 days, refreshed before it runs out) encrypted at rest, and read their real follower
 * demographics into audience_demographics as source = 'instagram_insights'. Those rows are the
 * Verified badge on their profile and the ground truth every estimate learns from.
 *
 * Env: INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, INSTAGRAM_TOKEN_KEY (any long random string),
 * NEXT_PUBLIC_SITE_URL (the redirect URI is <site>/api/instagram/callback; add it in the Meta App
 * Dashboard under Business login settings > OAuth redirect URIs).
 */
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE } from "@/lib/site";
import { countsFrom, profileFromMeta, type MetaBreakdown, type MetaBreakdownResponse } from "@/lib/audience/meta";

export const IG_STATE_COOKIE = "vtn_ig_state";
/** Demo mode: the demo creator pressed Connect Instagram. */
export const DEMO_IG_COOKIE = "vtn_demo_ig";

export const IG_SCOPES = ["instagram_business_basic", "instagram_business_manage_insights"];
const GRAPH = "https://graph.instagram.com/v27.0";
/** Refresh a token when it has this many days or fewer left (Meta allows it once it is 24h old). */
const REFRESH_WITHIN_DAYS = 15;

export const instagramLoginConfigured = () =>
  !!(process.env.INSTAGRAM_APP_ID && process.env.INSTAGRAM_APP_SECRET && process.env.INSTAGRAM_TOKEN_KEY && process.env.SUPABASE_SERVICE_ROLE_KEY);

export const redirectUri = () => `${SITE.url.replace(/\/$/, "")}/api/instagram/callback`;

export function authorizeUrl(state: string) {
  const q = new URLSearchParams({
    client_id: process.env.INSTAGRAM_APP_ID!, redirect_uri: redirectUri(), response_type: "code",
    scope: IG_SCOPES.join(","), state, enable_fb_login: "false",
  });
  return `https://www.instagram.com/oauth/authorize?${q}`;
}

/* ------------------------------------------------------------------ token crypto */
const key = () => createHash("sha256").update(process.env.INSTAGRAM_TOKEN_KEY ?? "").digest();

export function sealToken(token: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(token, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

export function openToken(sealed: string) {
  const [iv, tag, enc] = sealed.split(".").map((s) => Buffer.from(s, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

/* ------------------------------------------------------------------ Meta calls */
class MetaError extends Error {
  constructor(message: string, public code?: number, public type?: string) { super(message); }
}

async function metaJson<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.error || body?.error_type) {
    const e = body?.error ?? body;
    throw new MetaError(e?.message ?? e?.error_message ?? `Instagram returned ${res.status}`, e?.code, e?.type ?? e?.error_type);
  }
  return body as T;
}

/** Authorization code → long-lived token (60 days). */
export async function exchangeCode(code: string) {
  const form = new FormData();
  form.set("client_id", process.env.INSTAGRAM_APP_ID!);
  form.set("client_secret", process.env.INSTAGRAM_APP_SECRET!);
  form.set("grant_type", "authorization_code");
  form.set("redirect_uri", redirectUri());
  form.set("code", code);
  const short = await metaJson<{ access_token?: string; user_id?: string | number; permissions?: string | string[]; data?: { access_token: string; user_id: string; permissions: string }[] }>(
    await fetch("https://api.instagram.com/oauth/access_token", { method: "POST", body: form }),
  );
  const s = short.data?.[0] ?? short;
  const perms = Array.isArray(s.permissions) ? s.permissions : String(s.permissions ?? "").split(",").filter(Boolean);
  const q = new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: process.env.INSTAGRAM_APP_SECRET!, access_token: String(s.access_token) });
  const long = await metaJson<{ access_token: string; expires_in: number }>(await fetch(`https://graph.instagram.com/access_token?${q}`));
  return { token: long.access_token, expiresAt: new Date(Date.now() + long.expires_in * 1000), scopes: perms, appScopedId: s.user_id != null ? String(s.user_id) : null };
}

async function refreshToken(token: string) {
  const q = new URLSearchParams({ grant_type: "ig_refresh_token", access_token: token });
  const r = await metaJson<{ access_token: string; expires_in: number }>(await fetch(`https://graph.instagram.com/refresh_access_token?${q}`));
  return { token: r.access_token, expiresAt: new Date(Date.now() + r.expires_in * 1000) };
}

export type IgProfile = {
  user_id: string; username: string; account_type?: string; name?: string; biography?: string;
  profile_picture_url?: string; followers_count?: number; follows_count?: number; media_count?: number;
};

export async function fetchMe(token: string) {
  const fields = "user_id,username,account_type,name,biography,profile_picture_url,followers_count,follows_count,media_count";
  return metaJson<IgProfile>(await fetch(`${GRAPH}/me?fields=${fields}&access_token=${encodeURIComponent(token)}`));
}

async function fetchBreakdown(igUserId: string, token: string, dim: MetaBreakdown) {
  const q = new URLSearchParams({
    metric: "follower_demographics", period: "lifetime", timeframe: "this_month", metric_type: "total_value", breakdown: dim, access_token: token,
  });
  const res = await metaJson<MetaBreakdownResponse>(await fetch(`${GRAPH}/${igUserId}/insights?${q}`));
  return countsFrom(res, dim);
}

/* ------------------------------------------------------------------ storage */
const db = () => createAdminClient();

export class ConnectError extends Error {
  constructor(public code: "personal_account" | "claimed" | "no_talent", message: string) { super(message); }
}

/**
 * Store a new connection for this creator. Their Instagram social account becomes the connected
 * handle, unless another creator already has that handle.
 */
export async function saveConnection(talentId: string, t: { token: string; expiresAt: Date; scopes: string[]; appScopedId: string | null }) {
  const me = await fetchMe(t.token);
  if (me.account_type && !["BUSINESS", "MEDIA_CREATOR"].includes(me.account_type)) {
    throw new ConnectError("personal_account", "This is a personal Instagram account. Switch it to a Creator or Business account in Instagram settings, then connect again.");
  }
  const d = db();
  const handle = me.username.toLowerCase();
  const { data: owner } = await d.from("social_accounts").select("id, talent_id").eq("platform", "instagram").eq("handle", handle).maybeSingle();
  if (owner && owner.talent_id !== talentId) {
    throw new ConnectError("claimed", `@${handle} is already linked to another creator on Vigor. Contact support if it is yours.`);
  }
  const { data: other } = await d.from("instagram_connections").select("talent_id").eq("ig_user_id", String(me.user_id)).maybeSingle();
  if (other && other.talent_id !== talentId) {
    throw new ConnectError("claimed", `@${handle} is already connected by another creator on Vigor.`);
  }

  const profile = {
    full_name: me.name ?? null, biography: me.biography ?? null, profile_pic_url: me.profile_picture_url ?? null,
    followers: me.followers_count ?? null, following: me.follows_count ?? null, posts_count: me.media_count ?? null,
  };
  const { data: mine } = await d.from("social_accounts").select("id, handle").eq("talent_id", talentId).eq("platform", "instagram").maybeSingle();
  let accountId: string | null = owner?.id ?? mine?.id ?? null;
  let handleChanged = false;
  if (owner) {
    await d.from("social_accounts").update(profile).eq("id", owner.id);
  } else if (mine) {
    // They connected a different account from the one typed at signup: the old posts and metrics
    // belong to that other account, so clear them until the new one is fetched.
    handleChanged = mine.handle !== handle;
    const reset = handleChanged
      ? { avg_likes: null, avg_comments: null, avg_views: null, engagement_rate: null, view_rate: null, fetch_status: "pending", fetch_error: null, last_fetched_at: null }
      : {};
    const { error } = await d.from("social_accounts").update({ handle, url: `https://instagram.com/${handle}`, ...profile, ...reset }).eq("id", mine.id);
    if (error) throw new Error(error.message);
    if (handleChanged) await d.from("social_posts").delete().eq("account_id", mine.id);
  } else {
    const { data: row, error } = await d.from("social_accounts")
      .insert({ talent_id: talentId, platform: "instagram", handle, url: `https://instagram.com/${handle}`, ...profile }).select("id").single();
    if (error) throw new Error(error.message);
    accountId = row.id;
    handleChanged = true;
  }

  const { error } = await d.from("instagram_connections").upsert({
    talent_id: talentId, ig_user_id: String(me.user_id), app_scoped_id: t.appScopedId, username: handle, account_type: me.account_type ?? null,
    token_ciphertext: sealToken(t.token), token_expires_at: t.expiresAt.toISOString(), scopes: t.scopes,
    status: "active", last_error: null, connected_at: new Date().toISOString(), token_refreshed_at: new Date().toISOString(),
  }, { onConflict: "talent_id" });
  if (error) throw new Error(error.message);
  return { handle, followers: me.followers_count ?? null, accountId, handleChanged };
}

/**
 * Read follower demographics and store them as verified insights. Refreshes the token first when it
 * is close to expiring. Returns whether demographics were stored (accounts under 100 followers get none).
 */
export async function syncInsights(talentId: string): Promise<{ ok: boolean; stored: boolean; error?: string }> {
  const d = db();
  const { data: c } = await d.from("instagram_connections").select("*").eq("talent_id", talentId).maybeSingle();
  if (!c) return { ok: false, stored: false, error: "Not connected" };
  try {
    let token = openToken(c.token_ciphertext);
    const left = (Date.parse(c.token_expires_at) - Date.now()) / 86_400_000;
    if (left <= REFRESH_WITHIN_DAYS && Date.now() - Date.parse(c.token_refreshed_at) > 86_400_000) {
      const r = await refreshToken(token);
      token = r.token;
      await d.from("instagram_connections").update({ token_ciphertext: sealToken(token), token_expires_at: r.expiresAt.toISOString(), token_refreshed_at: new Date().toISOString() }).eq("talent_id", talentId);
    }
    const me = await fetchMe(token);
    const dims: MetaBreakdown[] = ["gender", "age", "city", "country"];
    const counts = Object.fromEntries(await Promise.all(dims.map(async (k) => [k, await fetchBreakdown(c.ig_user_id, token, k).catch(() => ({}))] as const)));
    const p = profileFromMeta(counts);
    const { data: acct } = await d.from("social_accounts").select("id").eq("talent_id", talentId).eq("platform", "instagram").maybeSingle();
    if (acct) await d.from("social_accounts").update({ followers: me.followers_count ?? null, following: me.follows_count ?? null, posts_count: me.media_count ?? null }).eq("id", acct.id);
    if (p) {
      const { error } = await d.from("audience_demographics").upsert({
        talent_id: talentId, account_id: acct?.id ?? null, source: "instagram_insights", vendor: null,
        sample_size: me.followers_count ?? p.people, gender: { female: p.female, male: 1 - p.female }, age: p.age,
        cities: p.cities, states: p.states, countries: p.countries, captured_at: new Date().toISOString(),
      }, { onConflict: "talent_id,source,vendor" });
      if (error) throw new Error(error.message);
    }
    await d.from("instagram_connections").update({ status: "active", last_error: null, last_synced_at: new Date().toISOString() }).eq("talent_id", talentId);
    return { ok: true, stored: !!p };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Sync failed";
    // 190 = token invalid or revoked: the creator has to connect again.
    const dead = e instanceof MetaError && (e.code === 190 || e.type === "OAuthException");
    await d.from("instagram_connections").update({ last_error: msg, ...(dead ? { status: "needs_reconnect" } : {}) }).eq("talent_id", talentId);
    return { ok: false, stored: false, error: msg };
  }
}

/** Remove the connection and the verified insights it produced (Meta's terms: delete on revoke). */
export async function disconnect(talentId: string) {
  const d = db();
  await d.from("audience_demographics").delete().eq("talent_id", talentId).eq("source", "instagram_insights");
  await d.from("instagram_connections").delete().eq("talent_id", talentId);
}

export async function disconnectByIgUser(igUserId: string) {
  if (!/^\d{1,40}$/.test(igUserId)) return false;
  const { data } = await db().from("instagram_connections").select("talent_id").or(`ig_user_id.eq.${igUserId},app_scoped_id.eq.${igUserId}`);
  for (const r of data ?? []) await disconnect(r.talent_id);
  return !!data?.length;
}

export async function connectionStatus(talentId: string) {
  if (!instagramLoginConfigured()) return null;
  const { data } = await db().from("instagram_connections").select("username, status, connected_at, last_synced_at, last_error").eq("talent_id", talentId).maybeSingle();
  return data as { username: string; status: "active" | "needs_reconnect"; connected_at: string; last_synced_at: string | null; last_error: string | null } | null;
}

/** Connections whose token or insights need attention, for the daily job. */
export async function dueConnections(limit = 200) {
  const { data } = await db().from("instagram_connections").select("talent_id, last_synced_at").eq("status", "active").order("last_synced_at", { ascending: true, nullsFirst: true }).limit(limit);
  return (data ?? []).filter((c) => !c.last_synced_at || Date.now() - Date.parse(c.last_synced_at) > 20 * 3_600_000).map((c) => c.talent_id as string);
}

/* ------------------------------------------------------------------ Meta callbacks */
/** Verify a Meta signed_request (deauthorize and data-deletion callbacks). Returns its payload or null. */
export function parseSignedRequest(signed: string): { user_id?: string; algorithm?: string } | null {
  const [sig, payload] = signed.split(".");
  if (!sig || !payload) return null;
  const expected = createHmac("sha256", process.env.INSTAGRAM_APP_SECRET ?? "").update(payload).digest();
  const got = Buffer.from(sig.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  if (got.length !== expected.length || !timingSafeEqual(got, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data?.algorithm?.toUpperCase() === "HMAC-SHA256" ? data : null;
  } catch { return null; }
}
