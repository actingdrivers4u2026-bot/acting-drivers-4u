import { NextResponse } from "next/server";
import { previousDrivers } from "@/lib/db";
import { getSession } from "@/lib/session";

// Drivers the logged-in customer has travelled with before (name and trip count only, no phone number).
export async function GET(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ drivers: [] }, { status: 401 });
  try {
    return NextResponse.json({ drivers: await previousDrivers(s.mobile) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("previous drivers failed", e);
    return NextResponse.json({ drivers: [] });
  }
}
