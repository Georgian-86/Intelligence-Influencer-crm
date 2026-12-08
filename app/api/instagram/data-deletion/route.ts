import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { SITE } from "@/lib/site";
import { disconnectByIgUser, parseSignedRequest } from "@/lib/instagram-login";

/** Meta's data deletion request callback. Deletes the connection and its insights right away. */
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const data = parseSignedRequest(String(form?.get("signed_request") ?? ""));
  if (!data?.user_id) return new NextResponse("Bad request", { status: 400 });
  await disconnectByIgUser(String(data.user_id));
  const code = randomBytes(8).toString("hex");
  return NextResponse.json({ url: `${SITE.url.replace(/\/$/, "")}/data-deletion?code=${code}`, confirmation_code: code });
}
