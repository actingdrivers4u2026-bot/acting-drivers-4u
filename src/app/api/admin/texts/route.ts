import { NextResponse } from "next/server";
import { logAdminAction, requireAdmin } from "@/lib/admin";
import { freshSetting, saveSetting } from "@/lib/adminDb";
import { parseTextEdit } from "@/lib/adminConfig";
import { DEFAULT_LANGS, type LangInfo } from "@/lib/languages";

/** Read fresh (not cached), so a language added a moment ago is found at once. */
const getLanguageList = async () => (await freshSetting<LangInfo[]>("languages")) ?? DEFAULT_LANGS;
import enJson from "@/data/i18n/en.json";
import taJson from "@/data/i18n/ta.json";
import type { Dict } from "@/lib/i18n";

const FILES: Record<string, Dict> = { en: enJson as Dict, ta: taJson as Dict };
/** Default texts of a language. A new language has none, so English is the reference and the starting point. */
const baseOf = (lang: string): Dict => FILES[lang] ?? (enJson as Dict);

/** Every text of one language: the default, and the admin's own version if there is one. */
export async function GET(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const lang = new URL(req.url).searchParams.get("lang") ?? "en";
  if (!(await getLanguageList()).some((l) => l.code === lang)) return NextResponse.json({ error: "INVALID_LANG" }, { status: 400 });
  const over = (await freshSetting<Record<string, string>>(`i18n_${lang}`)) ?? {};
  const own = !!FILES[lang];
  const items = Object.entries(baseOf(lang))
    .filter(([k, v]) => typeof v === "string" && k !== "langName" && k !== "loc")
    .map(([key, v]) => ({
      key, base: own ? (v as string) : "", value: over[key] ?? (own ? (v as string) : ""), custom: key in over,
      english: (FILES.en[key] as string) ?? "",
    }));
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
}

/** Changes one text (value) or puts it back to the default (value: null). Customers see it within about a minute. */
export async function POST(req: Request) {
  const a = await requireAdmin(req, { superOnly: true });
  if ("res" in a) return a.res;
  const b = (await req.json().catch(() => ({}))) as { lang?: unknown; key?: unknown; value?: unknown; bulk?: unknown };
  const list = await getLanguageList();
  const lang = typeof b.lang === "string" && list.some((l) => l.code === b.lang) ? b.lang : "";
  if (!lang) return NextResponse.json({ error: "INVALID_LANG" }, { status: 400 });
  // Placeholders are always checked against the English text, the same for every language.
  const reference = enJson as Dict;
  const over = { ...((await freshSetting<Record<string, string>>(`i18n_${lang}`)) ?? {}) };

  if (b.bulk !== undefined) {
    // Many texts at once, for example a whole Hindi translation pasted as JSON.
    if (!b.bulk || typeof b.bulk !== "object" || Array.isArray(b.bulk)) return NextResponse.json({ error: "INVALID_BULK" }, { status: 400 });
    let saved = 0;
    const skipped: string[] = [];
    for (const [k, v] of Object.entries(b.bulk as Record<string, unknown>)) {
      const r = parseTextEdit(reference, k, v);
      if (r.ok && r.value !== null) { over[k] = r.value; saved++; } else skipped.push(k);
    }
    if (saved > 0) await saveSetting(`i18n_${lang}`, over);
    await logAdminAction(a.mobile, "text_import", lang, { saved, skipped: skipped.length });
    return NextResponse.json({ ok: true, saved, skipped: skipped.slice(0, 20), skippedCount: skipped.length });
  }

  const r = parseTextEdit(reference, b.key, b.value);
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 });
  if (r.value === null) delete over[r.key];
  else over[r.key] = r.value;
  await saveSetting(`i18n_${lang}`, over);
  await logAdminAction(a.mobile, r.value === null ? "text_reset" : "text_edit", `${lang}:${r.key}`, r.value === null ? null : { value: r.value });
  return NextResponse.json({ ok: true });
}
