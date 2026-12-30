import { NextResponse } from "next/server";
import { getBookingByRef } from "@/lib/db";
import { getSession } from "@/lib/session";

/** An old booking as a fresh form, without date and time. Only for the person who booked it. */
export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const s = await getSession(req);
  const b = s && /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!s || !b || b.user_mobile !== s.mobile) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  // the area is not stored by itself: it is the part of the pickup just before the district
  const parts = b.pickup.split(",").map((x) => x.trim()).filter(Boolean);
  const area = parts.length > 1 && parts[parts.length - 1] === b.district ? parts[parts.length - 2] : parts[parts.length - 1];
  return NextResponse.json(
    {
      kind: b.kind, trip: b.trip_type, pref: b.driver_pref, hours: b.hours ?? undefined, district: b.district ?? "", area: b.district ? area : "",
      from: b.pickup, to: b.drop_location, car: b.car_model, gear: b.gear,
      ...(b.rider_mobile ? { forOther: true, riderName: b.rider_name ?? "", riderMobile: b.rider_mobile } : {}),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
