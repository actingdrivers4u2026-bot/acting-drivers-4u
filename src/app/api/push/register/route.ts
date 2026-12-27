import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { deleteToken, saveToken } from "@/lib/notifyDb";
import { getSession } from "@/lib/session";

const validToken = (t: unknown): t is string => typeof t === "string" && t.length >= 20 && t.length <= 512 && /^[\w:.\-]+$/.test(t);

// The phone sends its push address after login. The latest login on that phone owns it.
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ ok: true, nodb: true });
  if (!allow("push:" + s.mobile, 30, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as { token?: unknown; platform?: unknown };
  if (!validToken(body.token)) return NextResponse.json({ error: "INVALID_TOKEN" }, { status: 400 });
  await saveToken(body.token, s.mobile, body.platform === "ios" ? "ios" : "android");
  return NextResponse.json({ ok: true });
}

// On logout the phone stops getting this person's notifications.
export async function DELETE(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ ok: true });
  const body = (await req.json().catch(() => ({}))) as { token?: unknown };
  if (dbEnabled() && validToken(body.token)) await deleteToken(body.token, s.mobile);
  return NextResponse.json({ ok: true });
}
