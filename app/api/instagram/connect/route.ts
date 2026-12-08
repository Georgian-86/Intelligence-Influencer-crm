import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { isDemo } from "@/lib/demo";
import { getMyTalent, getUser } from "@/lib/session";
import { DEMO_IG_COOKIE, IG_STATE_COOKIE, authorizeUrl, instagramLoginConfigured } from "@/lib/instagram-login";
const back = (req: NextRequest, status: string) => NextResponse.redirect(new URL(`/dashboard/profile?ig=${status}#audience`, req.url));

/** Start Instagram Login for the signed-in creator. */
export async function GET(req: NextRequest) {
  if (isDemo()) {
    const res = back(req, "connected");
    res.cookies.set(DEMO_IG_COOKIE, "1", { path: "/", maxAge: 60 * 60 * 24 * 14, sameSite: "lax" });
    return res;
  }
  const user = await getUser();
  if (!user) return NextResponse.redirect(new URL("/login?next=/dashboard/profile", req.url));
  if (!(await getMyTalent())) return NextResponse.redirect(new URL("/onboarding", req.url));
  if (!instagramLoginConfigured()) return back(req, "unavailable");

  const state = randomBytes(24).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(state));
  // Bound to this user so a code can't be replayed into someone else's session.
  res.cookies.set(IG_STATE_COOKIE, `${state}.${user.id}`, { path: "/api/instagram", maxAge: 600, httpOnly: true, secure: true, sameSite: "lax" });
  return res;
}
