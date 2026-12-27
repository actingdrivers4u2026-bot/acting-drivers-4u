import { NextResponse } from "next/server";
import { getDicts, getPricing } from "@/lib/config";
import { cancelBooking, dbEnabled, getBookingByRef } from "@/lib/db";
import { canAccess } from "@/lib/access";
import { getSession } from "@/lib/session";
import { cancelInfo } from "@/lib/cancel";
import { allow } from "@/lib/rateLimit";
import { adminMobiles, driverLang, nBooking, notify, type Job } from "@/lib/notify";

export async function POST(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (!allow("cancel:" + ip, 10)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });

  let body: { token?: unknown; reason?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }
  const token = typeof body.token === "string" ? body.token : "";
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!b || !(await canAccess(b, token, await getSession(req)))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  // The reason is a position in the English list, so only known reasons are stored.
  const reasons = ((await getDicts()).en.cancelReasons ?? []) as string[];
  const idx = typeof body.reason === "number" ? body.reason : -1;
  if (!Number.isInteger(idx) || idx < 0 || idx >= reasons.length) {
    return NextResponse.json({ error: "INVALID_REASON" }, { status: 400 });
  }
  if (b.status !== "new" && b.status !== "assigned") {
    return NextResponse.json({ error: "NOT_CANCELLABLE" }, { status: 409 });
  }

  const cfg = await getPricing();
  const { fee } = cancelInfo(cfg, b.start_date, b.start_time.slice(0, 5));
  const changed = await cancelBooking(ref, reasons[idx], fee);
  if (!changed) return NextResponse.json({ error: "NOT_CANCELLABLE" }, { status: 409 });
  const jobs: Job[] = (await adminMobiles(b.district)).map((m) => ({ mobile: m, kind: "booking_cancelled" as const, lang: "en" as const, input: { booking: nBooking(b), reason: reasons[idx], who: "customer" as const }, url: `/admin/booking/${ref}`, ref }));
  if (b.drivers) jobs.push({ mobile: b.drivers.mobile, kind: "booking_cancelled", lang: driverLang(b.drivers.languages), input: { booking: nBooking(b), who: "customer" }, url: "/driver", ref });
  notify(jobs);
  return NextResponse.json({ ok: true, fee });
}
