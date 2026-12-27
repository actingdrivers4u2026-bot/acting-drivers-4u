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
    const pausedNow = t.trip_pause_started_at ? now - Date.parse(t.trip_pause_started_at) : 0;
    const paused = (t.trip_paused_ms ?? 0) + pausedNow;
    return { ...t, state: t.trip_pause_started_at ? "paused" : "running", elapsedMs: now - started, activeMs: now - started - paused };
  });
  return NextResponse.json({ stats, live: trips, waiting, serverNow: now }, { headers: { "Cache-Control": "no-store" } });
}
