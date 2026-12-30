import { todayLocal } from "@/lib/time";
import { userPin } from "@/lib/pinDb";
import { NextResponse } from "next/server";
import { licenceExpired, rankDrivers } from "@/lib/assign";
import { requireAdmin } from "@/lib/admin";
import { candidateDrivers, getBookingByRef, getDriverFull, getRatingFull, listEvents } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";
import { findArea } from "@/lib/areas";
import { getPricing } from "@/lib/config";
import { areasOf } from "@/lib/geo";
import { closeness, nearness } from "@/lib/nearby";
import { tripView } from "@/lib/tripView";

export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const { ref } = await ctx.params;
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  // Same answer for "does not exist" and "not your district".
  if (!b || !inScope(a, b.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const canAssign = b.status === "new" || b.status === "assigned";
  const cfg = await getPricing();
  const drivers = canAssign ? await candidateDrivers(a, cfg, { ref: b.ref, status: b.status, kind: b.kind, start_date: b.start_date, start_time: b.start_time, end_date: b.end_date, hours: b.hours }) : [];
  // Positions come from the area named in the address, so older bookings and drivers are covered too.
  // only places with a known position help here; only the districts of this booking and these drivers are loaded
  const wanted = [...new Set([b.district, ...drivers.map((d) => d.district)].filter((x): x is string => !!x))];
  const areas = (await Promise.all(wanted.map(areasOf))).flat().filter((a) => a.lat !== undefined);
  const at = findArea(areas, b.district, b.pickup);
  const saved = b as unknown as { pickup_lat?: number; pickup_lng?: number };
  const pickup = { text: b.pickup, district: b.district, lat: saved.pickup_lat ?? at?.lat, lng: saved.pickup_lng ?? at?.lng };
  const near = (d: (typeof drivers)[number]) => {
    const x = d as unknown as { pincode?: string; base_lat?: number; base_lng?: number };
    const home = findArea(areas, d.district, d.city);
    return nearness(pickup, { district: d.district, city: d.city, pincode: x.pincode, lat: x.base_lat ?? home?.lat, lng: x.base_lng ?? home?.lng });
  };
  const fitOf = (d: (typeof drivers)[number], n: ReturnType<typeof near>) => ({
    // A driver a short distance away is as good as one in the same district.
    district: d.district === b.district || (n.km ?? Infinity) <= 25,
    woman: b.driver_pref !== "Woman" || d.is_woman,
    hill: b.kind !== "Hill" || d.hill_experienced,
    gear: !b.car_model || !d.gears || d.gears.includes(b.gear),
  });
  // Free drivers who match the booking come first, nearest first. A driver who cannot take it goes last.
  // A driver the customer asked for from an earlier trip.
  const pid = (b as { preferred_driver_id?: number | null }).preferred_driver_id ?? null;
  const asked = pid ? drivers.find((d) => d.id === pid) : undefined;
  // Worked out once per driver, then sorted (see lib/assign). Only the best 100 go to the screen, so it stays quick with thousands of drivers.
  const today = todayLocal(cfg);
  const rows = drivers.map((d) => {
    const cancels = d.cancels?.count ?? 0;
    const about = {
      rating: d.stats.ratings ? Math.round((d.stats.ratingSum / d.stats.ratings) * 10) / 10 : null,
      trips: d.stats.done,
      cancelPct: d.stats.done + cancels ? Math.round((cancels * 100) / (d.stats.done + cancels)) : 0,
    };
    const expired = licenceExpired((d as { licence_expiry?: string | null }).licence_expiry, today, b.end_date ?? b.start_date);
    return { ...d, fit: fitOf(d, near(d)), near: near(d), requested: d.id === pid, about, licenceExpired: expired };
  });
  // Only drivers who can take the trip are listed (all loaded ones are approved): licence good for the trip, free at that
  // time, and not the one already on it.
  const free = rows.filter((d) => !d.licenceExpired && !d.conflict && d.id !== b.driver_id);
  // A man for a woman-driver request is offered only when no woman who is within the commission limit is free.
  // Drivers past the limit are listed too, after the others; assigning one asks for a confirmation.
  const women = free.filter((d) => d.fit.woman);
  const suited = women.some((d) => !d.dues.blocked) ? women : free;
  const best = rankDrivers(suited, (d) => ({ ...d, cancels: d.cancels?.count ?? 0, closeness: closeness(d.near) })).slice(0, 100);
  const requested = pid
    ? {
        id: pid,
        name: asked?.name ?? (await getDriverFull(pid))?.name ?? "Driver",
        available: !!asked && !asked.conflict && !asked.dues.blocked && !licenceExpired((asked as { licence_expiry?: string | null }).licence_expiry, today, b.end_date ?? b.start_date) && (b.driver_pref !== "Woman" || asked.is_woman),
        why: !asked ? "not available to assign (not approved or not in your area)" : licenceExpired((asked as { licence_expiry?: string | null }).licence_expiry, today, b.end_date ?? b.start_date) ? "licence expired" : asked.conflict ? (asked.conflict.reason === "ongoing" ? `on a trip now (${asked.conflict.ref})` : `has booking ${asked.conflict.ref} at that time`) : asked.dues.blocked ? `has unpaid commission of ₹${asked.dues.due}` : b.driver_pref === "Woman" && !asked.is_woman ? "customer wants a woman driver" : "",
      }
    : null;
  const [events, rating] = await Promise.all([listEvents(ref), b.status === "completed" ? getRatingFull(b.id) : null]);
  return NextResponse.json(
    {
      requested,
      booking: {
        ref: b.ref, status: b.status, kind: b.kind, tripType: b.trip_type, pref: b.driver_pref, district: b.district,
        date: b.start_date, time: b.start_time.slice(0, 5), endDate: b.end_date, hours: b.hours, from: b.pickup, to: b.drop_location,
        startCode: b.status === "assigned" && b.user_mobile ? await userPin(b.user_mobile) : null,
        customer: { name: b.name, mobile: b.mobile }, rider: b.rider_mobile ? { name: b.rider_name ?? "", mobile: b.rider_mobile } : null, car: b.car_model, gear: b.gear, vehicleNo: b.vehicle_no ?? null, papersAt: b.rc_insurance_checked_at ?? null, insuranceExpiry: b.insurance_expiry ?? null, insurer: b.insurer ?? null, policyNo: b.policy_no ?? null, insuredAt: (b as { car_insured_at?: string | null }).car_insured_at ?? null, total: b.total, quote: b.quote,
        cancelReason: b.cancel_reason, driver: b.drivers ? { id: b.drivers.id, name: b.drivers.name, mobile: b.drivers.mobile } : null,
        live: tripView(b),
      },
      events,
      rating,
      drivers: best,
      totalDrivers: suited.length,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
