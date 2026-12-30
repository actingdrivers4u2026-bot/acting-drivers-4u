import { NextResponse } from "next/server";
import { countDriverTrips, listDriverTrips, TRIP_GROUPS, type TripGroup } from "@/lib/db";
import { requireDriver } from "@/lib/driverAuth";
import { paged, pageParams } from "@/lib/page";
import { getPricing } from "@/lib/config";
import { withStartTime } from "@/lib/trip";

/** One page of the driver's own trips in a group, with the number in each group. */
export async function GET(req: Request) {
  const d = await requireDriver(req);
  if ("res" in d) return d.res;
  const q = new URL(req.url).searchParams;
  // the badge on the My trips tab asks every minute, so it gets one small query and nothing else
  if (q.get("dot")) return NextResponse.json({ items: await listDriverTrips(d.driver.id, "active", { offset: 0, limit: 20 }) }, { headers: { "Cache-Control": "no-store" } });
  const asked = q.get("group") ?? "";
  const group = (asked in TRIP_GROUPS ? asked : "active") as TripGroup;
  const page = pageParams(req);
  const names = Object.keys(TRIP_GROUPS) as TripGroup[];
  const [cfg, rows, ...totals] = await Promise.all([getPricing(), listDriverTrips(d.driver.id, group, page), ...names.map((g) => countDriverTrips(d.driver.id, g))]);
  return NextResponse.json(
    { ...paged(withStartTime(cfg, rows), page.limit), counts: Object.fromEntries(names.map((g, i) => [g, totals[i]])) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
