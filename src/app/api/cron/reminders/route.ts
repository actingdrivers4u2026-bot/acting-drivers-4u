import { NextResponse } from "next/server";
import { dbEnabled, rest } from "@/lib/db";
import { contactHours } from "@/lib/cancelWatch";
import { getPricing } from "@/lib/config";
import { customerLang, driverLang, nBooking, notify, type Job } from "@/lib/notify";
import { startsSoon } from "@/lib/notifyText";
import type { StoredBooking } from "@/lib/db";

// Called every 15 minutes by a scheduler (vercel.json). Sends "your trip starts soon" once, about 2 hours before pickup.
// Needs the header  Authorization: Bearer <CRON_SECRET>.
const WINDOW_MS = 2 * 3_600_000;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "FORBIDDEN" }, { status: 403 });
  if (!dbEnabled()) return NextResponse.json({ ok: true, sent: 0 });
  const now = Date.now();
  const today = new Date(now + 330 * 60_000).toISOString().slice(0, 10);
  const tomorrow = new Date(now + 330 * 60_000 + 86_400_000).toISOString().slice(0, 10);
  const res = await rest(
    `bookings?status=eq.assigned&reminded_at=is.null&driver_id=not.is.null&start_date=in.(${today},${tomorrow})&select=*,drivers!bookings_driver_id_fkey(id,name,mobile,languages)&limit=200`,
    { cache: "no-store" },
  );
  const rows = ((await res.json()) as StoredBooking[]).filter((b) => b.drivers && startsSoon(b.start_date, b.start_time.slice(0, 5), now, WINDOW_MS));
  const jobs: Job[] = [];
  const contact = contactHours((await getPricing()).trip);
  for (const b of rows) {
    // Claim the booking first, so two overlapping runs cannot send it twice.
    const claim = await rest(`bookings?ref=eq.${b.ref}&reminded_at=is.null`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ reminded_at: new Date(now).toISOString() }) });
    if (((await claim.json()) as unknown[]).length === 0) continue;
    const d = b.drivers!;
    jobs.push({ mobile: b.user_mobile, kind: "trip_reminder", lang: customerLang(b), input: { booking: nBooking(b), driverName: d.name, who: "customer" }, url: `/booking/${b.ref}`, ref: b.ref });
    jobs.push({ mobile: d.mobile, kind: "trip_reminder", lang: driverLang(d.languages), input: { booking: nBooking(b), who: "admin", contactHours: contact }, url: `/driver/trip/${b.ref}`, ref: b.ref });
  }
  notify(jobs);
  return NextResponse.json({ ok: true, sent: rows.length });
}
