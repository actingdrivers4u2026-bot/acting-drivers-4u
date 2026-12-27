import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { freshSetting, saveSetting } from "@/lib/adminDb";
import { parseAreaLines, type Area } from "@/lib/areas";
import { mergePricing, parseDistricts } from "@/lib/adminConfig";
import { parseCars, type CarMake } from "@/lib/cars";
import { getAreas, getCars, getDistricts, getPricing } from "@/lib/config";
import type { PricingConfig } from "@/lib/pricing/engine";

export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const pricing = (await freshSetting<PricingConfig>("pricing")) ?? (await getPricing());
  const districts = (await freshSetting<string[]>("districts")) ?? (await getDistricts());
  const cars = (await freshSetting<CarMake[]>("cars")) ?? (await getCars());
  const areas = (await freshSetting<Area[]>("areas")) ?? (await getAreas());
  return NextResponse.json({ pricing, districts, cars, areas }, { headers: { "Cache-Control": "no-store" } });
}

/** Saves rates and/or the district list. Customers see the new values within about a minute. Bookings already made keep their price. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const body = (await req.json().catch(() => ({}))) as { pricing?: unknown; districts?: unknown; cars?: unknown; areas?: { district?: unknown; text?: unknown } };
  const done: string[] = [];
  if (body.pricing !== undefined) {
    const current = (await freshSetting<PricingConfig>("pricing")) ?? (await getPricing());
    const r = mergePricing(current, body.pricing);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    await saveSetting("pricing", r.value);
    await logAdminAction(a.mobile, "config_pricing", null, r.value);
    done.push("pricing");
  }
  if (body.districts !== undefined) {
    const d = parseDistricts(body.districts);
    if (!d) return NextResponse.json({ error: "INVALID_DISTRICTS" }, { status: 400 });
    await saveSetting("districts", d);
    await logAdminAction(a.mobile, "config_districts", null, { count: d.length });
    done.push("districts");
  }
  if (body.cars !== undefined) {
    const c = parseCars(body.cars);
    if (!c) return NextResponse.json({ error: "INVALID_CARS" }, { status: 400 });
    await saveSetting("cars", c);
    await logAdminAction(a.mobile, "config_cars", null, { companies: c.length });
    done.push("cars");
  }
  if (body.areas !== undefined) {
    const district = String(body.areas?.district ?? "");
    const districts = (await freshSetting<string[]>("districts")) ?? (await getDistricts());
    const list = districts.includes(district) ? parseAreaLines(district, body.areas?.text) : null;
    if (!list) return NextResponse.json({ error: "INVALID_AREAS" }, { status: 400 });
    // Only this district's areas are replaced.
    const current = (await freshSetting<Area[]>("areas")) ?? (await getAreas());
    const areas = [...current.filter((x) => x.district !== district), ...list];
    await saveSetting("areas", areas);
    await logAdminAction(a.mobile, "config_areas", null, { district, count: list.length });
    return NextResponse.json({ ok: true, areas });
  }
  return NextResponse.json({ ok: true, saved: done });
}
