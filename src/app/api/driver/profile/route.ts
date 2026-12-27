import { NextResponse } from "next/server";
import { getDistricts } from "@/lib/config";
import { patchDriverIf } from "@/lib/db";
import { parseDriverContact, SELF_EDIT_STATUSES } from "@/lib/driver";
import { requireEditableDriver } from "@/lib/driverAuth";
import { allow } from "@/lib/rateLimit";

/** A driver updates contact details and skills. Their status does not change. */
export async function POST(req: Request) {
  const d = await requireEditableDriver(req);
  if ("res" in d) return d.res;
  if (!allow("driverprofile:" + d.mobile, 10, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = parseDriverContact(body, d.mobile, await getDistricts());
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  if (!(await patchDriverIf(d.id, SELF_EDIT_STATUSES, r.value))) return NextResponse.json({ error: "NOT_EDITABLE" }, { status: 409 });
  return NextResponse.json({ ok: true });
}
