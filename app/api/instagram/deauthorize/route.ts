import { NextResponse, type NextRequest } from "next/server";
import { disconnectByIgUser, parseSignedRequest } from "@/lib/instagram-login";

/** Meta calls this when a creator removes our app in Instagram settings. Set it as the Deauthorize callback URL. */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const data = parseSignedRequest(String(form?.get("signed_request") ?? ""));
  if (!data?.user_id) return new NextResponse("Bad request", { status: 400 });
  await disconnectByIgUser(String(data.user_id));
  return NextResponse.json({ ok: true });
}
