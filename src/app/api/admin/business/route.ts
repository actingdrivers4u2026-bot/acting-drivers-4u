import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { freshSetting, saveSetting } from "@/lib/adminDb";
import { parseBusiness } from "@/lib/adminConfig";
import { getPricing } from "@/lib/config";
import type { PricingConfig } from "@/lib/pricing/engine";

const current = async () => (await freshSetting<PricingConfig>("pricing")) ?? (await getPricing());

export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const b = (await current()).business;
  return NextResponse.json(
    { phone: b.phone.slice(b.countryCode.length), email: b.email ?? "", logoV: b.logoV ?? null, androidUrl: b.androidUrl ?? "", iosUrl: b.iosUrl ?? "" },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Body: { phone?, email?, logo? }  logo = data URL to replace it, null to go back to the built-in logo. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const body = await req.json().catch(() => null);
  const r = parseBusiness(await current(), body, Date.now());
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  // The picture first, then the settings that point to it.
  if (r.logo === "remove") await saveSetting("logo", null);
  else if (r.logo !== "keep") await saveSetting("logo", r.logo);
  await saveSetting("pricing", r.value);
  await logAdminAction(a.mobile, "config_business", null, { phone: r.value.business.phoneDisplay, email: r.value.business.email ?? null, logo: r.logo === "keep" ? "unchanged" : r.logo === "remove" ? "removed" : "replaced" });
  const b = r.value.business;
  return NextResponse.json({ ok: true, phone: b.phone.slice(b.countryCode.length), email: b.email ?? "", logoV: b.logoV ?? null });
}
