import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { listNotifications, unreadCount } from "@/lib/notifyDb";
import { paged, pageParams } from "@/lib/page";
import { getSession } from "@/lib/session";

const NO_STORE = { "Cache-Control": "no-store" };

// ?count=1 gives only the number for the bell, which is polled often.
export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ unread: 0, items: [], more: false });
  try {
    if (new URL(req.url).searchParams.get("count")) return NextResponse.json({ unread: await unreadCount(s.mobile) }, { headers: NO_STORE });
    const page = pageParams(req);
    return NextResponse.json(paged(await listNotifications(s.mobile, page), page.limit), { headers: NO_STORE });
  } catch (e) {
    console.error("notifications failed", e);
    return NextResponse.json({ error: "FAILED" }, { status: 500, headers: NO_STORE });
  }
}
