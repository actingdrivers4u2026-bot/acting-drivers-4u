import { NextResponse } from "next/server";
import { dbEnabled, listBookings } from "@/lib/db";
import { paged, pageParams } from "@/lib/page";
import { getSession } from "@/lib/session";

export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ items: [], more: false, nodb: true });
  const page = pageParams(req);
  const g = new URL(req.url).searchParams.get("group");
  return NextResponse.json(paged(await listBookings(s.mobile, page, g === "active" || g === "done" || g === "cancelled" ? g : undefined), page.limit), { headers: { "Cache-Control": "no-store" } });
}
