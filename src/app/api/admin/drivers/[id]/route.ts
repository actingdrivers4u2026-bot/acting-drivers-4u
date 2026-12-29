import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getDriverFull } from "@/lib/adminDb";
import { inScope } from "@/lib/adminScope";
import { countCompletedTrips, listDriverRatings } from "@/lib/db";
import { summarize } from "@/lib/rating";
import { accountFor, getRules } from "@/lib/commissionDb";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req);
  if ("res" in a) return a.res;
  const id = Number((await ctx.params).id);
  const d = Number.isInteger(id) && id > 0 ? await getDriverFull(id) : null;
  if (!d || !inScope(a, d.district)) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  // File paths stay on the server. The page loads each document through the doc route.
  const { photo_path, licence_photo_path, aadhaar_photo_path, ...rest } = d as typeof d & Record<string, unknown>;
  const [ratings, trips, account] = await Promise.all([listDriverRatings(id), countCompletedTrips(id), getRules().then((rules) => accountFor(id, rules))]);
  return NextResponse.json(
    { driver: rest, has: { photo: !!photo_path, licence: !!licence_photo_path, aadhaar: !!aadhaar_photo_path }, canViewDocs: a.canViewDocs, summary: summarize(ratings), tripsCompleted: trips, commission: { due: account.due, trips: account.trips, blocked: account.blocked, payments: account.payments, canReceive: a.role === "super" } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
