import { paged, pageParams } from "@/lib/page";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { listBookings } from "@/lib/adminDb";

export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const p = new URL(req.url).searchParams;
  const page = pageParams(req);
  const rows = await listBookings(a, { status: p.get("status") ?? undefined, q: p.get("q") ?? undefined, district: p.get("district") ?? undefined }, page);
  return NextResponse.json(paged(rows, page.limit), { headers: { "Cache-Control": "no-store" } });
}
