import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { dashboardStats, liveTrips, unassignedSoon } from "@/lib/adminDb";
import { getPricing } from "@/lib/config";
import { todayLocal } from "@/lib/time";

export async function GET(req: Request) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const cfg = await getPricing();
  const now = Date.now();
  const [stats, live, waiting] = await Promise.all([
    dashboardStats(a, todayLocal(cfg, now), todayLocal(cfg, now - 30 * 86400000)),
    liveTrips(a),
    unassignedSoon(a),
  ]);
  // Elapsed time is counted on the server clock so the page cannot show a wrong time.
  const trips = live.map((t) => {
    const started = t.trip_started_at ? Date.parse(t.trip_started_at) : now;
    return { ...t, elapsedMs: now - started };
  });
  return NextResponse.json({ stats, live: trips, waiting, serverNow: now }, { headers: { "Cache-Control": "no-store" } });
}
