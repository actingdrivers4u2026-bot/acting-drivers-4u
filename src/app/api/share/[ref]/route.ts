import { NextResponse } from "next/server";
import { sharedBooking, showsDriver } from "@/lib/shared";

export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const b = await sharedBooking(req, ref);
  if (!b) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const live = b.status !== "completed" && b.status !== "cancelled";
  return NextResponse.json(
    {
      status: b.status,
      // a finished or cancelled trip tells nothing more
      trip: live ? { date: b.start_date, time: b.start_time.slice(0, 5), tripType: b.trip_type, from: b.pickup, to: b.drop_location, car: b.car_model, vehicleNo: b.vehicle_no ?? null, startedAt: b.trip_started_at } : null,
      driver: showsDriver(b) ? { name: b.drivers!.name, mobile: b.drivers!.mobile, verified: b.drivers!.status === "approved", hasPhoto: !!b.drivers!.photo_path } : null,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
