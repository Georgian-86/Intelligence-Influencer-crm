import { timingSafeEqual } from "node:crypto";
import { NextResponse, after, type NextRequest } from "next/server";
import { syncInstagramAccount } from "@/lib/instagram";
import { getMyTalent, getUser } from "@/lib/session";
import { ConnectError, IG_STATE_COOKIE, exchangeCode, instagramLoginConfigured, saveConnection, syncInsights } from "@/lib/instagram-login";

export const maxDuration = 60;

const back = (req: NextRequest, status: string) => {
  const res = NextResponse.redirect(new URL(`/dashboard/profile?ig=${status}#audience`, req.url));
  res.cookies.set(IG_STATE_COOKIE, "", { path: "/api/instagram", maxAge: 0 });
  return res;
};
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Instagram sends the creator back here with ?code (or ?error when they cancel). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  if (sp.get("error")) return back(req, "denied");
  if (!instagramLoginConfigured()) return back(req, "unavailable");

  const user = await getUser();
  const talent = await getMyTalent();
  const cookie = req.cookies.get(IG_STATE_COOKIE)?.value ?? "";
  const state = sp.get("state") ?? "";
  const code = (sp.get("code") ?? "").replace(/#_$/, "");
  if (!user || !talent || !code || !state || !same(cookie, `${state}.${user.id}`)) return back(req, "expired");

  try {
    const token = await exchangeCode(code);
    const saved = await saveConnection(talent.id, token);
    // A new or changed account has no posts or engagement yet: fetch them once the creator is back.
    if (saved.handleChanged && saved.accountId && process.env.APIFY_TOKEN) {
      const id = saved.accountId;
      after(() => syncInstagramAccount(id).catch((e) => console.error("[instagram-login] post-connect fetch failed", e)));
    }
    const sync = await syncInsights(talent.id);
    return back(req, sync.stored ? "connected" : sync.ok ? "connected_small" : "connected_pending");
  } catch (e) {
    if (e instanceof ConnectError) return back(req, e.code);
    console.error("[instagram-login] callback failed", e);
    return back(req, "failed");
  }
}
