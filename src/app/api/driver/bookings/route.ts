import { NextResponse } from "next/server";
import { countCompletedTrips, listDriverRatings, listDriverStatRows, listDriverTrips } from "@/lib/db";
import { requireDriver } from "@/lib/driverAuth";
import { summarize } from "@/lib/rating";
import { driverStats } from "@/lib/driverStats";
import { getPricing } from "@/lib/config";
import { todayLocal } from "@/lib/time";
import { NO_DUES } from "@/lib/commission";
import { duesFor, getRules } from "@/lib/commissionDb";

export async function GET(req: Request) {
  const d = await requireDriver(req);
  if ("res" in d) return d.res;
  const [trips, ratings, done, rows, cfg, dues, rules] = await Promise.all([
    listDriverTrips(d.driver.id, "active"),
    listDriverRatings(d.driver.id),
    countCompletedTrips(d.driver.id),
    listDriverStatRows(d.driver.id),
    getPricing(),
    duesFor([d.driver.id]),
    getRules(),
  ]);
  return NextResponse.json(
    {
      driver: { name: d.driver.name },
      trips,
      tripsCompleted: done,
      commission: { ...(dues.get(d.driver.id) ?? NO_DUES), ...rules, freeLeft: Math.max(0, rules.freeRides - done) },
      summary: summarize(ratings),
      stats: driverStats(rows, todayLocal(cfg)),
      // Comments only, with no customer details.
      comments: ratings.filter((r) => r.comment).slice(0, 10).map((r) => ({ text: r.comment, overall: r.overall, at: r.created_at })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
