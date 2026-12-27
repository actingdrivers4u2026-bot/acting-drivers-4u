import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { freshSetting, saveSetting } from "@/lib/adminDb";
import { DEFAULT_LANGS, parseLanguages, type LangInfo } from "@/lib/languages";

export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  return NextResponse.json({ languages: (await freshSetting<LangInfo[]>("languages")) ?? DEFAULT_LANGS }, { headers: { "Cache-Control": "no-store" } });
}

/** Saves the whole list: add a language, rename it, switch it on or off. English always stays on. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const r = parseLanguages(((await req.json().catch(() => ({}))) as { languages?: unknown }).languages);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  await saveSetting("languages", r.value);
  await logAdminAction(a.mobile, "languages", null, r.value);
  return NextResponse.json({ ok: true });
}
