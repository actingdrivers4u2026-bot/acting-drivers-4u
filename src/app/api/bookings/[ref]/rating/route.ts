import { NextResponse } from "next/server";
import { canAccess } from "@/lib/access";
import { getBookingByRef, insertRating } from "@/lib/db";
import { allow } from "@/lib/rateLimit";
import { parseRating } from "@/lib/rating";
import { getSession } from "@/lib/session";

export async function POST(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const { ref } = await ctx.params;
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (!allow("rate:" + ip, 20)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const session = await getSession(req);
  const b = /^AD[A-Z0-9]{6}$/.test(ref) ? await getBookingByRef(ref) : null;
  if (!b || !(await canAccess(b, token, session))) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  if (b.status !== "completed" || !b.driver_id) return NextResponse.json({ error: "NOT_COMPLETED" }, { status: 409 });
  const r = parseRating(body);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  const v = r.value;
  const saved = await insertRating({
    booking_id: b.id, driver_id: b.driver_id, user_mobile: b.user_mobile,
    safety: v.safety, punctuality: v.punctuality, behaviour: v.behaviour, car_care: v.carCare, overall: v.overall,
    comment: v.comment || null,
  });
  if (!saved) return NextResponse.json({ error: "ALREADY_RATED" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
