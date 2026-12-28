import { NextResponse } from "next/server";
import { freshSetting, saveSetting } from "@/lib/adminDb";
import { getDistricts } from "@/lib/config";
import { dbEnabled } from "@/lib/db";
import { areasOf, districtStates, searchPlaces, userKey } from "@/lib/geo";
import { PLACE_RE, searchNames, soundKey } from "@/lib/placeSearch";
import { allow } from "@/lib/rateLimit";
import { getSession } from "@/lib/session";

/** No district: the states and districts. With a district: up to 20 areas that match `q`. With `pickup` or `drop`: places in the switched-on districts, or anywhere. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  if (p.has("pickup") || p.has("drop")) {
    const q = (p.get("q") ?? "").slice(0, 60);
    const on = p.has("pickup") ? await getDistricts() : undefined;
    // with only a few districts switched on, a place that is not found can be added to one of them
    return NextResponse.json({ places: await searchPlaces(q, on && new Set(on)), addTo: on && on.length <= 3 ? on : [] }, { headers: { "Cache-Control": "no-store" } });
  }
  const district = p.get("district");
  if (!district) return NextResponse.json({ states: await districtStates() }, { headers: { "Cache-Control": "public, max-age=300" } });
  if (!(await getDistricts()).includes(district)) return NextResponse.json({ error: "INVALID_DISTRICT" }, { status: 400 });
  const found = searchNames(await areasOf(district), (p.get("q") ?? "").slice(0, 60), (a) => a.name);
  return NextResponse.json({ areas: found.map((a) => a.name) }, { headers: { "Cache-Control": "no-store" } });
}

/** A logged-in person adds a place that the search did not find. The super admin can remove it. */
export async function POST(req: Request) {
  const s = await getSession(req);
  if (!s) return NextResponse.json({ error: "NOT_LOGGED_IN" }, { status: 401 });
  if (!allow("place:" + s.mobile, 5, 3_600_000)) return NextResponse.json({ error: "RATE_LIMITED" }, { status: 429 });
  if (!dbEnabled()) return NextResponse.json({ error: "NO_DB" }, { status: 503 });
  const body = (await req.json().catch(() => ({}))) as { district?: unknown; name?: unknown };
  const district = String(body.district ?? "");
  const name = String(body.name ?? "").replace(/\s+/g, " ").trim();
  if (!(await getDistricts()).includes(district) || !PLACE_RE.test(name)) return NextResponse.json({ error: "INVALID_PLACE" }, { status: 400 });
  // already listed, maybe under another spelling: nothing to add
  const same = (await areasOf(district)).find((a) => soundKey(a.name) === soundKey(name));
  if (same) return NextResponse.json({ ok: true, name: same.name });
  const added = (await freshSetting<string[]>(userKey(district))) ?? [];
  if (!added.includes(name)) {
    if (added.length >= 500) return NextResponse.json({ error: "INVALID_PLACE" }, { status: 400 });
    await saveSetting(userKey(district), [...added, name]);
  }
  return NextResponse.json({ ok: true, name });
}
