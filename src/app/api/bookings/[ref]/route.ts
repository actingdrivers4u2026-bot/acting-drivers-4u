import { NextResponse } from "next/server";
import { getPricing } from "@/lib/config";
import { countCompletedTrips, dbEnabled, getBookingByRef, getRatingForBooking, listDriverRatings } from "@/lib/db";
import { summarize } from "@/lib/rating";
import { tripView } from "@/lib/tripView";
import { shareKey } from "@/lib/tripCodes";
import { userPin } from "@/lib/pinDb";
import { canAccess } from "@/lib/access";
import { getSession } from "@/lib/session";
import { cancelInfo } from "@/lib/cancel";
import { allow } from "@/lib/rateLimit";

export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const token = new URL(req.url).searchParams.get("t") ?? "";
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (!allow("get:" + ip, 60)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });
  if (!/^AD[A-Z0-9]{6}$/.test(ref)) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  const b = await getBookingByRef(ref);
  // Same answer for a wrong ref and a wrong token, so refs cannot be probed.
  if (!b || !(await canAccess(b, token, await getSession(req)))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const cfg = await getPricing();
  const open = b.status === "new" || b.status === "assigned";
  const hasDriver = b.status === "assigned" || b.status === "ongoing" || b.status === "completed";
  const stats = hasDriver && b.drivers ? { ratings: summarize(await listDriverRatings(b.drivers.id)), trips: await countCompletedTrips(b.drivers.id) } : null;
  const rated = b.status === "completed" ? await getRatingForBooking(b.id) : null;
  return NextResponse.json({
    ref: b.ref,
    status: b.status,
    kind: b.kind,
    tripType: b.trip_type,
    pref: b.driver_pref,
    date: b.start_date,
    time: b.start_time.slice(0, 5),
    endDate: b.end_date,
    hours: b.hours,
    car: b.car_model,
    gear: b.gear,
    from: b.pickup,
    to: b.drop_location,
    total: b.total,
    rider: b.rider_mobile ? { name: b.rider_name, mobile: b.rider_mobile } : null,
    quote: b.quote,
    live: tripView(b),
    startCode: b.status === "assigned" && b.user_mobile ? await userPin(b.user_mobile) : null,
    share: b.status === "assigned" || b.status === "ongoing" ? await shareKey(b) : null,
    rated: rated ? rated.overall : null,
    cancelReason: b.cancel_reason,
    cancelFee: b.cancel_fee,
    cancel: open ? cancelInfo(cfg, b.start_date, b.start_time.slice(0, 5)) : null,
    // Driver details are shown once a driver is assigned.
    // Customers see only these fields. Address, licence, Aadhaar and documents are never sent.
    driver:
      hasDriver && b.drivers
        ? {
            name: b.drivers.name,
            verified: b.drivers.status === "approved",
            // not needed once the trip is over
            mobile: b.status === "completed" || b.status === "cancelled" ? null : b.drivers.mobile,
            is_woman: b.drivers.is_woman,
            experience_years: b.drivers.experience_years,
            languages: b.drivers.languages ?? [],
            hill_experienced: b.drivers.hill_experienced,
            hasPhoto: !!b.drivers.photo_path,
            rating: stats ? { avg: stats.ratings.avg?.overall ?? null, count: stats.ratings.count } : null,
            tripsCompleted: stats?.trips ?? 0,
          }
        : null,
  });
}
