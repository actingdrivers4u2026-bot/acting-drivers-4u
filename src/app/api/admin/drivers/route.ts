import { paged, pageParams } from "@/lib/page";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { listDrivers, listNotRegistered } from "@/lib/adminDb";

export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const p = new URL(req.url).searchParams;
  const page = pageParams(req);
  const drivers = p.get("status") === "not_registered"
    ? await listNotRegistered(a, page)
    : await listDrivers(a, { status: p.get("status") ?? undefined, district: p.get("district") ?? undefined }, page);
  return NextResponse.json(paged(drivers, page.limit), { headers: { "Cache-Control": "no-store" } });
}
