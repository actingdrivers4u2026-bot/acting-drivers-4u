import { NextResponse } from "next/server";
import { countCompletedTrips } from "@/lib/db";
import { requireDriver } from "@/lib/driverAuth";
import { accountFor, getRules } from "@/lib/commissionDb";

/** The logged-in driver's own commission account. */
export async function GET(req: Request) {
  const d = await requireDriver(req);
  if ("res" in d) return d.res;
  const rules = await getRules();
  const [account, done] = await Promise.all([accountFor(d.driver.id, rules), countCompletedTrips(d.driver.id)]);
  // the payment rows (and the admin's number on them) are not sent to the driver
  const { payments: _, ...totals } = account;
  return NextResponse.json(
    {
      ...rules,
      ...totals,
      freeLeft: Math.max(0, rules.freeRides - done),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
