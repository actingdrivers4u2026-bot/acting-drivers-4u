import { NextResponse } from "next/server";
import { adminMobiles, notify } from "@/lib/notify";
import { getDicts, getDistricts, getPricing } from "@/lib/config";
import { insertBooking, previousDrivers, recordOnBooking } from "@/lib/db";
import { hashToken, newRef, newToken, parseBooking } from "@/lib/booking";
import { makeTranslator } from "@/lib/i18n";
import { waUrl, whatsappText } from "@/lib/render";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";
import { deleteLead } from "@/lib/leadsDb";
import { isAdminMobile } from "@/lib/admin";
import { getDriverSelf, getWantsDriver } from "@/lib/db";

export async function POST(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (!allow(ip)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });

  const session = await getSession(req);
  if (!session) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  // A driver account does not book drivers. Admins may, for example on a customer's behalf.
  if (((await getDriverSelf(session.mobile)) || (await getWantsDriver(session.mobile))) && !(await isAdminMobile(session.mobile))) {
    return NextResponse.json({ error: "DRIVER_ACCOUNT" }, { status: 403 });
  }

  // Name and mobile always come from the login, never from the request.
  if (!session.name) return NextResponse.json({ error: "INVALID_NAME" }, { status: 400 });
  const cfg = await getPricing();
  const r = parseBooking(cfg, { ...(body as object), name: session.name, mobile: session.mobile }, Date.now(), await getDistricts());
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });

  const { value: v, quote: q } = r;
  if ((body as { carInsured?: unknown }).carInsured !== true) return NextResponse.json({ error: "INSURANCE_REQUIRED" }, { status: 400 });

  // Optional: ask for a driver this customer has travelled with before. It is a request, the admin still assigns.
  let preferred: { id: number; name: string } | null = null;
  const pid = (body as { preferredDriverId?: unknown }).preferredDriverId;
  if (pid !== undefined && pid !== null) {
    const mine = typeof pid === "number" ? (await previousDrivers(session.mobile)).find((d) => d.id === pid) : undefined;
    if (!mine || (v.pref === "Woman" && !mine.isWoman)) return NextResponse.json({ error: "INVALID_PREFERRED_DRIVER" }, { status: 400 });
    preferred = { id: mine.id, name: mine.name };
  }
  const ref = newRef();
  const token = newToken();
  let stored = false;
  try {
    stored = await insertBooking({
      ref,
      name: v.name,
      mobile: v.mobile,
      // only sent when used, so an ordinary booking does not need the new columns
      ...(v.forOther ? { rider_name: v.riderName, rider_mobile: v.riderMobile } : {}),
      car_model: v.car,
      gear: v.gear,
      kind: v.kind,
      trip_type: v.trip,
      driver_pref: v.pref,
      start_date: v.date,
      start_time: v.time,
      end_date: v.endDate ?? null,
      hours: v.hours ?? null,
      district: v.district,
      pickup: v.from,
      drop_location: v.to,
      total: q.total,
      quote: q,
      lang: v.lang,
      token_hash: await hashToken(token),
      user_mobile: session.mobile,
      preferred_driver_id: preferred?.id ?? null,
    });
    // booked, so nothing to follow up
    if (stored) await deleteLead(session.mobile).catch(() => undefined);
  } catch (e) {
    console.error("insertBooking failed", e);
    return NextResponse.json({ error: "SAVE_FAILED" }, { status: 500 });
  }

  if (stored) {
    await recordOnBooking(ref, { car_insured_at: new Date().toISOString() });
    const admins = await adminMobiles(v.district);
    notify(admins.map((m) => ({ mobile: m, kind: "booking_new" as const, lang: "en" as const, input: { booking: { ref, kind: v.kind, date: v.date, time: v.time, from: v.from, to: v.to }, customerName: v.name, requested: preferred?.name }, url: `/admin/booking/${ref}`, ref })));
  }

  // The message to the business is always in English so it is easy to read.
  const en = makeTranslator(cfg, await getDicts(), "en");
  const text = whatsappText(en, v, q, ref);
  return NextResponse.json({ ok: true, ref, token, total: q.total, stored, waUrl: waUrl(cfg, text) });
}
