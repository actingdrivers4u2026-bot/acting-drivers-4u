import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { freshSetting, saveSetting } from "@/lib/adminDb";
import { parseAreaLines, type Area } from "@/lib/areas";
import { mergePricing, parseDistricts } from "@/lib/adminConfig";
import { parseCars, type CarMake } from "@/lib/cars";
import { DEFAULT_RULES, parseRules } from "@/lib/commission";
import { getAreas, getCars, getPricing } from "@/lib/config";
import districtsJson from "@/data/districts.json";
import statesJson from "@/data/geo/states.json";
import { activeDistricts, stateMap } from "@/lib/states";
import { userKey } from "@/lib/geo";
import { PLACE_RE } from "@/lib/placeSearch";
import type { PricingConfig } from "@/lib/pricing/engine";

/** Everything the admin switched on, also in states that are switched off at present. */
const chosenDistricts = async () => (await freshSetting<string[]>("districts")) ?? (districtsJson as string[]);

export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  // one district's places that people added themselves
  const district = new URL(req.url).searchParams.get("district");
  if (district) return NextResponse.json({ added: (await freshSetting<string[]>(userKey(district))) ?? [] }, { headers: { "Cache-Control": "no-store" } });
  const pricing = (await freshSetting<PricingConfig>("pricing")) ?? (await getPricing());
  const districts = await chosenDistricts();
  const statesOff = (await freshSetting<string[]>("states_off")) ?? [];
  const statesAdded = (await freshSetting<string[]>("states_added")) ?? [];
  const districtStates = (await freshSetting<Record<string, string>>("district_states")) ?? {};
  const cars = (await freshSetting<CarMake[]>("cars")) ?? (await getCars());
  const areas = (await freshSetting<Area[]>("areas")) ?? (await getAreas());
  const commission = { ...DEFAULT_RULES, ...((await freshSetting<object>("commission")) ?? {}) };
  return NextResponse.json({ commission, pricing, districts, statesOff, statesAdded, districtStates, cars, areas }, { headers: { "Cache-Control": "no-store" } });
}

/** Saves rates and/or the district list. Customers see the new values within about a minute. Bookings already made keep their price. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const body = (await req.json().catch(() => ({}))) as { pricing?: unknown; districts?: unknown; cars?: unknown; areas?: { district?: unknown; text?: unknown }; newDistrict?: { state?: unknown; name?: unknown }; newState?: unknown; statesOff?: unknown; commission?: unknown };
  const done: string[] = [];
  if (body.pricing !== undefined) {
    const current = (await freshSetting<PricingConfig>("pricing")) ?? (await getPricing());
    const r = mergePricing(current, body.pricing);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
    await saveSetting("pricing", r.value);
    await logAdminAction(a.mobile, "config_pricing", null, r.value);
    done.push("pricing");
  }
  if (body.commission !== undefined) {
    const rules = parseRules(body.commission);
    if (!rules) return NextResponse.json({ error: "INVALID_COMMISSION" }, { status: 400 });
    await saveSetting("commission", rules);
    await logAdminAction(a.mobile, "config_commission", null, rules);
    done.push("commission");
  }
  if (body.districts !== undefined) {
    const d = parseDistricts(body.districts);
    if (!d) return NextResponse.json({ error: "INVALID_DISTRICTS" }, { status: 400 });
    if (body.statesOff !== undefined) {
      const off = Array.isArray(body.statesOff) ? body.statesOff.filter((x): x is string => typeof x === "string" && PLACE_RE.test(x)) : null;
      const added = (await freshSetting<Record<string, string>>("district_states")) ?? {};
      // customers must always have something to choose
      if (!off || !activeDistricts(d, off, stateMap(statesJson, added)).length) return NextResponse.json({ error: "INVALID_DISTRICTS" }, { status: 400 });
      await saveSetting("states_off", off);
    }
    await saveSetting("districts", d);
    await logAdminAction(a.mobile, "config_districts", null, { count: d.length });
    done.push("districts");
  }
  // a state or district that is not in the built-in list
  if (body.newState !== undefined || body.newDistrict !== undefined) {
    const current = await chosenDistricts();
    const districtStates = (await freshSetting<Record<string, string>>("district_states")) ?? {};
    const statesAdded = (await freshSetting<string[]>("states_added")) ?? [];
    const states = [...Object.keys(statesJson), ...statesAdded];
    const bad = () => NextResponse.json({ error: "INVALID_DISTRICTS" }, { status: 400 });
    if (body.newState !== undefined) {
      const state = String(body.newState).trim();
      if (!PLACE_RE.test(state) || states.some((x) => x.toLowerCase() === state.toLowerCase())) return bad();
      await saveSetting("states_added", [...statesAdded, state]);
      await logAdminAction(a.mobile, "config_districts", null, { addedState: state });
      return NextResponse.json({ ok: true, statesAdded: [...statesAdded, state] });
    }
    const state = String(body.newDistrict?.state ?? "").trim();
    const name = String(body.newDistrict?.name ?? "").trim();
    const known = [...Object.values(statesJson).flat(), ...Object.keys(districtStates)];
    if (!states.includes(state) || !PLACE_RE.test(name) || known.some((x) => x.toLowerCase() === name.toLowerCase())) return bad();
    await saveSetting("district_states", { ...districtStates, [name]: state });
    await saveSetting("districts", [...current, name]);
    await logAdminAction(a.mobile, "config_districts", null, { added: name, state });
    return NextResponse.json({ ok: true, districts: [...current, name], districtStates: { ...districtStates, [name]: state } });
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
    const districts = await chosenDistricts();
    const list = districts.includes(district) ? parseAreaLines(district, body.areas?.text) : null;
    if (!list) return NextResponse.json({ error: "INVALID_AREAS" }, { status: 400 });
    // Only this district's areas are replaced.
    const current = (await freshSetting<Area[]>("areas")) ?? (await getAreas());
    const areas = [...current.filter((x) => x.district !== district), ...list];
    await saveSetting("areas", areas);
    // what people added is now part of the saved list (or was removed from it)
    await saveSetting(userKey(district), []);
    await logAdminAction(a.mobile, "config_areas", null, { district, count: list.length });
    return NextResponse.json({ ok: true, areas });
  }
  return NextResponse.json({ ok: true, saved: done });
}
