import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { assignDriver, conflictFor, unassignDriver, getBookingByRef, getDriverFull } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";
import { getPricing } from "@/lib/config";
import { duesFor } from "@/lib/commissionDb";
import { customerLang, driverLang, nBooking, notify, type Job } from "@/lib/notify";
import { licenceExpired } from "@/lib/assign";
import { todayLocal } from "@/lib/time";

export async function POST(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const { ref } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { driverId?: unknown; remove?: unknown; override?: unknown; manOk?: unknown };
  const driverId = typeof body.driverId === "number" && Number.isInteger(body.driverId) ? body.driverId : 0;
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!b || !inScope(a, b.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (body.remove === true) {
    if (!b.driver_id || !(await unassignDriver(ref))) return NextResponse.json({ error: "NOT_ASSIGNABLE" }, { status: 409 });
    if (b.drivers) notify([{ mobile: b.drivers.mobile, kind: "driver_removed", lang: driverLang(b.drivers.languages), input: { booking: nBooking(b) }, url: "/driver", ref }]);
    await logAdminAction(a.mobile, "unassign", ref, { previous: b.driver_id });
    return NextResponse.json({ ok: true });
  }
  const d = driverId ? await getDriverFull(driverId) : null;
  if (!d || !inScope(a, d.district)) return NextResponse.json({ error: "DRIVER_NOT_FOUND" }, { status: 404 });
  if (d.status !== "approved") return NextResponse.json({ error: "DRIVER_NOT_APPROVED" }, { status: 409 });
  if (b.status !== "new" && b.status !== "assigned") return NextResponse.json({ error: "NOT_ASSIGNABLE" }, { status: 409 });
  const cfg = await getPricing();
  if (licenceExpired((d as { licence_expiry?: string | null }).licence_expiry, todayLocal(cfg), b.end_date ?? b.start_date)) {
    return NextResponse.json({ error: "LICENCE_EXPIRED" }, { status: 409 });
  }
  // The customer asked for a woman driver. A man is given only when the admin confirms that no woman is free.
  const manForWoman = b.driver_pref === "Woman" && !d.is_woman;
  if (manForWoman && body.manOk !== true) return NextResponse.json({ error: "WOMAN_DRIVER_REQUIRED" }, { status: 409 });
  const busy = await conflictFor(cfg, driverId, { ref: b.ref, status: b.status, kind: b.kind, start_date: b.start_date, start_time: b.start_time, end_date: b.end_date, hours: b.hours });
  if (busy) return NextResponse.json({ error: "DRIVER_BUSY", ref: busy.ref, reason: busy.reason }, { status: 409 });
  // Unpaid commission stops new trips, unless the admin decides there is no other way.
  const dues = (await duesFor([driverId])).get(driverId);
  const overridden = !!dues?.blocked && b.driver_id !== driverId;
  if (overridden && body.override !== true) return NextResponse.json({ error: "COMMISSION_DUE", due: dues.due }, { status: 409 });
  if (!(await assignDriver(ref, driverId))) return NextResponse.json({ error: "NOT_ASSIGNABLE" }, { status: 409 });
  // Tell the customer and the drivers. Nothing to send if the same driver was picked again.
  if (b.driver_id !== driverId) {
    const nb = nBooking(b);
    const pid = (b as { preferred_driver_id?: number | null }).preferred_driver_id ?? null;
    const asked = pid ? { name: pid === driverId ? d.name : (await getDriverFull(pid))?.name ?? "Your driver", got: pid === driverId } : undefined;
    const url = `/booking/${ref}`;
    const jobs: Job[] = [
      { mobile: b.user_mobile, kind: b.driver_id ? "driver_changed" : "driver_assigned", lang: customerLang(b), input: { booking: nb, driverName: d.name, who: "customer", asked }, url, ref },
      { mobile: d.mobile, kind: "driver_assigned", lang: driverLang(d.languages as string[] | null), input: { booking: nb, customerName: b.name, who: "admin", amount: b.total }, url: `/driver/trip/${ref}`, ref },
    ];
    if (b.drivers) jobs.push({ mobile: b.drivers.mobile, kind: "driver_removed", lang: driverLang(b.drivers.languages), input: { booking: nb }, url: "/driver", ref });
    notify(jobs);
  }
  await logAdminAction(a.mobile, "assign", ref, { driverId, driver: d.name, previous: b.driver_id, ...(overridden ? { commissionDue: dues.due } : {}), ...(manForWoman ? { manForWomanRequest: true } : {}) });
  return NextResponse.json({ ok: true, driver: { name: d.name, mobile: d.mobile } });
}
