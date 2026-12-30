import { NextResponse } from "next/server";
import { getPricing } from "@/lib/config";
import { finishTrip, getBookingByRef, logTripEvent, markPaid, recordOnBooking, startTrip } from "@/lib/db";
import { requireOwnBooking } from "@/lib/driverAuth";
import { dayCount } from "@/lib/pricing/engine";
import { allow } from "@/lib/rateLimit";
import { userPin } from "@/lib/pinDb";
import { earliestTripStartMs, finalBill, maxBusFare } from "@/lib/trip";
import { tripView } from "@/lib/tripView";
import { vehicleNo } from "@/lib/vehicle";
import { todayLocal } from "@/lib/time";
import { customerLang, driverLang, nBooking, notify } from "@/lib/notify";
import { chargeCommission, duesFor } from "@/lib/commissionDb";

const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= max ? v : undefined);

export async function POST(req: Request, ctx: { params: Promise<{ ref: string; action: string }> }) {
  const { ref, action } = await ctx.params;
  const o = await requireOwnBooking(req, ref);
  if ("res" in o) return o.res;
  if (!allow("trip:" + o.mobile, 60)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const { b } = o;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const cfg = await getPricing();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const conflict = () => NextResponse.json({ error: "STATE_CHANGED" }, { status: 409 });
  let ok = false;

  if (action === "start") {
    if (b.status !== "assigned") return conflict();
    const from = earliestTripStartMs(cfg, b.start_date, b.start_time.slice(0, 5));
    if (now < from) return NextResponse.json({ error: "TOO_EARLY", canStartAt: new Date(from).toISOString() }, { status: 409 });
    const vehicle = vehicleNo(body.vehicleNo);
    if (!vehicle) return NextResponse.json({ error: "INVALID_VEHICLE" }, { status: 400 });
    if (body.papersChecked !== true) return NextResponse.json({ error: "PAPERS_NOT_CHECKED" }, { status: 400 });
    // The expiry date is optional, but a date already past means the car must not be driven.
    const expiry = typeof body.insuranceExpiry === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.insuranceExpiry) ? body.insuranceExpiry : "";
    if (expiry && expiry < todayLocal(cfg)) return NextResponse.json({ error: "INSURANCE_EXPIRED" }, { status: 400 });
    // last, so a slip elsewhere on the form does not use up a try
    const code = b.user_mobile ? await userPin(b.user_mobile) : null;
    if (code) {
      if (!allow("otp:" + ref, 8, 600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
      if (body.code !== code) return NextResponse.json({ error: "WRONG_CODE" }, { status: 400 });
    }
    const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 60) : "");
    const insurer = text(body.insurer);
    const policyNo = text(body.policyNo);
    ok = await startTrip(ref, nowIso);
    if (ok) {
      await recordOnBooking(ref, { vehicle_no: vehicle });
      await recordOnBooking(ref, { rc_insurance_checked_at: nowIso, ...(expiry ? { insurance_expiry: expiry } : {}), ...(insurer ? { insurer } : {}), ...(policyNo ? { policy_no: policyNo } : {}) });
    }
  } else if (action === "finish") {
    if (b.status !== "ongoing" || !b.trip_started_at) return conflict();
    const busFare = num(body.busFare, 20000);
    const extraHours = num(body.extraHours, 200);
    if ((body.busFare !== undefined && busFare === undefined) || (body.extraHours !== undefined && extraHours === undefined)) {
      return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400 });
    }
    const input = {
      kind: b.kind as "Hourly" | "Day" | "Hill",
      trip: b.trip_type as "Round" | "Single",
      startedAtMs: Date.parse(b.trip_started_at),
      finishedAtMs: now,
      extraHours,
      bookedDays: b.kind !== "Hourly" && b.end_date ? (b.quote?.days ?? dayCount(b.start_date, b.end_date)) : undefined,
    };
    const max = maxBusFare(cfg, input);
    if (busFare !== undefined && max !== null && busFare > max) return NextResponse.json({ error: "BUS_TOO_HIGH", max }, { status: 400 });
    const bill = finalBill(cfg, { ...input, busFare });
    if (bill.error) return NextResponse.json({ error: bill.error }, { status: 400 });
    ok = await finishTrip(ref, {
      trip_finished_at: nowIso,
      final_total: bill.total,
      final_quote: { lines: bill.lines, billedHours: bill.billedHours, days: bill.days },
      trip_inputs: { busFare: busFare ?? null, extraHours: extraHours ?? null },
    });
    if (ok && b.driver_id) {
      const before = (await duesFor([b.driver_id])).get(b.driver_id);
      await chargeCommission(ref, b.driver_id, bill.total, bill.lines);
      const after = (await duesFor([b.driver_id])).get(b.driver_id);
      if (after?.blocked && !before?.blocked && b.drivers) {
        notify([{ mobile: b.drivers.mobile, kind: "commission_due", lang: driverLang(b.drivers.languages), input: { amount: after.due }, url: "/driver" }]);
      }
    }
  } else if (action === "paid") {
    const method = body.method === "cash" || body.method === "upi" ? body.method : null;
    if (!method) return NextResponse.json({ error: "INVALID_METHOD" }, { status: 400 });
    ok = b.status === "completed" && (await markPaid(ref, method, nowIso));
  } else {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  if (!ok) return conflict();
  await logTripEvent(ref, action, nowIso);
  const fresh = await getBookingByRef(ref);
  if (action === "start" || action === "finish") {
    notify([
      {
        mobile: b.user_mobile,
        kind: action === "start" ? "trip_started" : "trip_finished",
        lang: customerLang(b),
        input: { booking: nBooking(b), driverName: b.drivers?.name ?? "", amount: fresh?.final_total ?? undefined },
        url: `/booking/${ref}`,
        ref,
      },
    ]);
  }
  return NextResponse.json({ ok: true, status: fresh?.status, trip: fresh ? tripView(fresh) : null });
}
