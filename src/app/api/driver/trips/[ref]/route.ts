import { NextResponse } from "next/server";
import { getPricing } from "@/lib/config";
import { requireOwnBooking } from "@/lib/driverAuth";
import { earliestTripStartMs, maxBusFare, scheduledStartMs } from "@/lib/trip";
import { contactFromMs, contactHours, contactOpen } from "@/lib/cancelWatch";
import { todayLocal } from "@/lib/time";
import { tripView } from "@/lib/tripView";

export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const o = await requireOwnBooking(req, ref);
  if ("res" in o) return o.res;
  const { b } = o;
  const cfg = await getPricing();
  const canStart = earliestTripStartMs(cfg, b.start_date, b.start_time.slice(0, 5));
  const contactFrom = contactFromMs(scheduledStartMs(cfg, b.start_date, b.start_time.slice(0, 5)), canStart, contactHours(cfg.trip));
  return NextResponse.json(
    {
      ref: b.ref,
      status: b.status,
      kind: b.kind,
      tripType: b.trip_type,
      date: b.start_date,
      time: b.start_time.slice(0, 5),
      endDate: b.end_date,
      hours: b.hours,
      returnTime: b.quote?.returnTime ?? null,
      from: b.pickup,
      to: b.drop_location,
      car: b.car_model,
      gear: b.gear,
      vehicleNo: b.vehicle_no ?? null,
      // the driver picks up whoever travels; the person who booked is shown too
      customer: { name: b.rider_name ?? b.name, mobile: contactOpen(b.status, contactFrom, Date.now()) ? (b.rider_mobile ?? b.mobile) : null },
      bookedBy: b.rider_mobile ? { name: b.name, mobile: contactOpen(b.status, contactFrom, Date.now()) ? b.mobile : null } : null,
      contactFrom: new Date(contactFrom).toISOString(),
      total: b.total,
      estimate: b.quote?.lines ?? [],
      today: todayLocal(cfg),
      driverLanguages: b.drivers?.languages ?? [],
      canStartAt: new Date(canStart).toISOString(),
      needsCode: !!b.user_mobile,
      busMax: b.status === "ongoing" && b.trip_started_at
        ? maxBusFare(cfg, { kind: b.kind as "Hourly" | "Day" | "Hill", trip: b.trip_type as "Round" | "Single", startedAtMs: Date.parse(b.trip_started_at), finishedAtMs: Date.now() })
        : null,
      trip: tripView(b),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
