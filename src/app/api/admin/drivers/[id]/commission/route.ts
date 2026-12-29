import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { getDriverFull } from "@/lib/adminDb";
import { addPayment, duesFor } from "@/lib/commissionDb";
import { driverLang, notify } from "@/lib/notify";

/** The super admin records money received from a driver. The record is kept; the amount due goes down by it. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const d = Number.isInteger(id) && id > 0 ? await getDriverFull(id) : null;
  if (!d) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { amount?: unknown; discount?: unknown; note?: unknown };
  const money = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);
  const amount = money(body.amount);
  const discount = money(body.discount);
  const due = (await duesFor([id])).get(id)?.due ?? 0;
  if (amount + discount <= 0 || amount + discount > due) return NextResponse.json({ error: "INVALID_AMOUNT" }, { status: 400 });
  const note = typeof body.note === "string" ? body.note.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100) : "";
  try {
    await addPayment(id, amount, discount, note, a.mobile);
  } catch (e) {
    console.error("payment not saved", e);
    // most likely the discount column is not in the database yet
    return NextResponse.json({ error: discount ? "DISCOUNT_NEEDS_SQL" : "NOT_SAVED" }, { status: 500 });
  }
  await logAdminAction(a.mobile, "commission_received", null, { driverId: id, amount, discount, note });
  const { mobile, languages } = d as typeof d & { mobile: string; languages?: string[] | null };
  notify([{ mobile, kind: "commission_received", lang: driverLang(languages), input: { amount, discount, balance: due - amount - discount }, url: "/driver" }]);
  return NextResponse.json({ ok: true });
}
