import { NextResponse } from "next/server";
import { lastCar, previousDrivers } from "@/lib/db";
import { getSession } from "@/lib/session";

// What the booking form remembers about the logged-in customer: the drivers they travelled with before
// (name and trip count only, no phone number) and the car of their latest booking.
export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ drivers: [] }, { status: 401 });
  try {
    const [drivers, car] = await Promise.all([previousDrivers(s.mobile), lastCar(s.mobile)]);
    return NextResponse.json({ drivers, last: car }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("previous drivers failed", e);
    return NextResponse.json({ drivers: [] });
  }
}
