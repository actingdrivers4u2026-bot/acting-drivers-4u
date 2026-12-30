import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { getBookingByRef } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";
import { cancelBooking } from "@/lib/db";
import { customerLang, driverLang, nBooking, notify, type Job } from "@/lib/notify";

export async function POST(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const { ref } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { reason?: unknown };
  const reason = typeof body.reason === "string" ? body.reason.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 120) : "";
  if (reason.length < 3) return NextResponse.json({ error: "REASON_REQUIRED" }, { status: 400 });
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!b || !inScope(a, b.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (!(await cancelBooking(ref, "Cancelled by Acting Drivers 4U: " + reason, 0))) return NextResponse.json({ error: "NOT_CANCELLABLE" }, { status: 409 });
  const jobs: Job[] = [{ mobile: b.user_mobile, kind: "booking_cancelled", lang: customerLang(b), input: { booking: nBooking(b), reason, who: "admin" }, url: `/booking/${ref}`, ref }];
  if (b.drivers) jobs.push({ mobile: b.drivers.mobile, kind: "booking_cancelled", lang: driverLang(b.drivers.languages), input: { booking: nBooking(b), reason, who: "admin" }, url: "/driver", ref });
  notify(jobs);
  await logAdminAction(a.mobile, "cancel_booking", ref, { reason });
  return NextResponse.json({ ok: true });
}
