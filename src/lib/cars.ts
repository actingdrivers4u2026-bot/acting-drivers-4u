export interface CarMake {
  make: string;
  models: string[];
  /** small PNG uploaded by the admin, as a data: address */
  logo?: string;
}

const LOGO = /^data:image\/png;base64,[A-Za-z0-9+/=]{20,16000}$/;
const NAME = /^[A-Za-z0-9][A-Za-z0-9 .+&()-]{0,29}$/;

/** Checks the list an admin saves. Returns null when a name is not acceptable or repeated. */
export function parseCars(input: unknown): CarMake[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 60) return null;
  const tidy = (x: unknown) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "");
  const unique = (list: string[]) => new Set(list.map((x) => x.toLowerCase())).size === list.length;
  const out = input.map((x) => ({ make: tidy(x?.make), models: Array.isArray(x?.models) ? (x.models as unknown[]).map(tidy) : [], ...(x?.logo ? { logo: String(x.logo) } : {}) }));
  const ok = out.every((c) => NAME.test(c.make) && (!c.logo || LOGO.test(c.logo)) && c.models.length <= 80 && c.models.every((m) => NAME.test(m)) && unique(c.models));
  return ok && unique(out.map((c) => c.make)) ? out : null;
}
