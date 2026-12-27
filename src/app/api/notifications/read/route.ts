import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { markAllRead, markRead } from "@/lib/notifyDb";
import { getSession } from "@/lib/session";

// Body {} marks everything read, {id} marks one.
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ ok: true });
  const body = (await req.json().catch(() => ({}))) as { id?: unknown };
  if (typeof body.id === "number" && Number.isInteger(body.id)) await markRead(s.mobile, body.id);
  else await markAllRead(s.mobile);
  return NextResponse.json({ ok: true });
}
