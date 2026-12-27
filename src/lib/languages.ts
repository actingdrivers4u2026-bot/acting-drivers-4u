// The list of app languages. English is the base and can never be switched off, because any text that is not translated yet falls back to English.
export interface LangInfo {
  code: string;
  name: string;
  enabled: boolean;
}

export const DEFAULT_LANGS: LangInfo[] = [
  { code: "en", name: "English", enabled: true },
  { code: "ta", name: "தமிழ்", enabled: true },
];

const CODE_RE = /^[a-z]{2,3}$/;

export function parseLanguages(input: unknown): { ok: true; value: LangInfo[] } | { ok: false; error: string } {
  if (!Array.isArray(input) || input.length < 1 || input.length > 12) return { ok: false, error: "INVALID_LANGUAGES" };
  const out: LangInfo[] = [];
  for (const x of input) {
    const o = (x ?? {}) as Record<string, unknown>;
    const code = typeof o.code === "string" ? o.code.trim().toLowerCase() : "";
    const name = typeof o.name === "string" ? o.name.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 30) : "";
    if (!CODE_RE.test(code)) return { ok: false, error: "INVALID_CODE" };
    if (name.length < 1) return { ok: false, error: "INVALID_NAME" };
    if (out.some((l) => l.code === code)) return { ok: false, error: "DUPLICATE_LANGUAGE" };
    out.push({ code, name: code === "en" ? "English" : name, enabled: code === "en" ? true : o.enabled !== false });
  }
  if (!out.some((l) => l.code === "en")) return { ok: false, error: "ENGLISH_REQUIRED" };
  return { ok: true, value: out };
}
