import { NextResponse } from "next/server";
import { canAccess } from "@/lib/access";
import { dbEnabled, getBookingByRef, setCar } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";

/** The customer adds or changes the car of a booking that has not started. */
export async function POST(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (!allow("car:" + ip, 20)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { token?: unknown; car?: unknown; gear?: unknown };
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!b || !(await canAccess(b, typeof body.token === "string" ? body.token : "", await getSession(req)))) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const car = typeof body.car === "string" ? body.car.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 60) : "";
  if (car.length < 2) return NextResponse.json({ error: "INVALID_CAR" }, { status: 400 });
  if (!(await setCar(ref, car, body.gear === "Automatic" ? "Automatic" : "Manual"))) return NextResponse.json({ error: "STATE_CHANGED" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
