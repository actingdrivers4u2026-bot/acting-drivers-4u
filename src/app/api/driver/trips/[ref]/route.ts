import { NextResponse } from "next/server";
import { getPricing } from "@/lib/config";
import { requireOwnBooking } from "@/lib/driverAuth";
import { earliestTripStartMs } from "@/lib/trip";
import { todayLocal } from "@/lib/time";
import { tripView } from "@/lib/tripView";

export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const o = await requireOwnBooking(req, ref);
  if ("res" in o) return o.res;
  const { b } = o;
  const cfg = await getPricing();
  return NextResponse.json(
    {
      ref: b.ref,
      status: b.status,
      kind: b.kind,
      tripType: b.trip_type,
      date: b.start_date,
      time: b.start_time.slice(0, 5),
      endDate: b.end_date,
      from: b.pickup,
      to: b.drop_location,
      car: b.car_model,
      gear: b.gear,
      vehicleNo: b.vehicle_no ?? null,
      customer: { name: b.name, mobile: b.mobile },
      total: b.total,
      today: todayLocal(cfg),
      canStartAt: new Date(earliestTripStartMs(cfg, b.start_date, b.start_time.slice(0, 5))).toISOString(),
      trip: tripView(b),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
