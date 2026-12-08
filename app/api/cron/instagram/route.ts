import { NextResponse, type NextRequest } from "next/server";
import { dueConnections, instagramLoginConfigured, syncInsights } from "@/lib/instagram-login";

export const maxDuration = 300;

/** Daily: refresh tokens close to expiry and re-read follower demographics. Vercel Cron sends CRON_SECRET. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("Unauthorized", { status: 401 });
  if (!instagramLoginConfigured()) return NextResponse.json({ skipped: "Instagram Login is not configured" });
  const started = Date.now();
  let synced = 0, failed = 0;
  for (const id of await dueConnections()) {
    if (Date.now() - started > 240_000) break;
    const r = await syncInsights(id);
    if (r.ok) synced++; else failed++;
  }
  return NextResponse.json({ synced, failed });
}
