import { contactHours } from "./cancelWatch.ts";
import type { PricingConfig, Params } from "./pricing/engine";

export type Dict = Record<string, string | string[]>;
export type Dicts = Record<string, Dict>;

// Numeric params with these names are shown as money (for example 120 -> ₹120).
const MONEY = new Set([
  "rate", "rateNow", "amount", "rate1", "rate2", "dayPrice", "hillPrice",
  "hillExtra", "extraRate", "night", "fareRate", "cancelFee",
]);

export function fmtMoney(cfg: PricingConfig, n: number): string {
  return cfg.currency + n.toLocaleString("en-IN");
}
export function fmtDate(date: string, loc: string): string {
  return new Date(date + "T00:00:00Z").toLocaleDateString(loc, {
    timeZone: "UTC", day: "numeric", month: "short", year: "numeric",
  });
}
export function fmtTime(time: string, loc: string): string {
  return new Date("2000-01-01T" + time + ":00Z").toLocaleTimeString(loc, {
    timeZone: "UTC", hour: "numeric", minute: "2-digit", hour12: true,
  });
}

export interface Translator {
  lang: string;
  loc: string;
  t: (key: string, params?: Params) => string;
  list: (key: string, params?: Params) => string[];
  money: (n: number) => string;
  date: (d: string) => string;
  time: (t: string) => string;
}

export function makeTranslator(cfg: PricingConfig, dicts: Dicts, lang: string): Translator {
  const en = dicts.en ?? {};
  const dict = dicts[lang] ?? en;
  const loc = String(dict.loc ?? "en-IN");
  const money = (n: number) => fmtMoney(cfg, n);
  const hourText = (h: number) =>
    new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString(loc, {
      timeZone: "UTC", hour: "numeric", hour12: true,
    });

  const minH = cfg.hourly.minHours;
  const eligible = cfg.slabs.filter((s) => s.upToHours >= minH);
  const s1 = eligible[0] ?? cfg.slabs[0];
  const s2 = eligible[1] ?? s1;
  const maxH = cfg.slabs[cfg.slabs.length - 1].upToHours;
  const slabFmt = String(dict.slabFmt ?? en.slabFmt ?? "");
  // "30 minutes", "1 hour", "2 hours"
  const mins = Math.round(cfg.leadHours * 60);
  const [leadKey, leadN] = !mins || mins % 60 ? ["leadMin", mins] : [mins === 60 ? "leadHour" : "leadHours", mins / 60];
  const leadText = String(dict[leadKey] ?? en[leadKey] ?? "{x}").replace("{x}", String(leadN));
  // the same wording for how long before the trip the driver sees the number
  const cMins = Math.round(contactHours(cfg.trip) * 60);
  const [cKey, cN] = cMins % 60 ? ["leadMin", cMins] : [cMins === 60 ? "leadHour" : "leadHours", cMins / 60];
  const globals: Record<string, string> = {
    contact: String(dict[cKey] ?? en[cKey] ?? "{x}").replace("{x}", String(cN)),
    rate1: money(s1.rate), up1: String(s1.upToHours),
    rate2: money(s2.rate), up2: String(s2.upToHours),
    night: money(cfg.night.perHour), minH: String(minH), maxH: String(maxH),
    dayPrice: money(cfg.fullDay.price), dayHours: String(cfg.fullDay.hours),
    extraRate: money(cfg.fullDay.extraHourRate),
    hillPrice: money(cfg.hillStation.price), hillHours: String(cfg.hillStation.hours),
    hillExtra: money(cfg.hillStation.extraHourRate),
    lead: leadText, grace: String(cfg.billing.graceMinutes ?? 15), step: String(cfg.billing.stepMinutes),
    cancelHours: String(cfg.cancel.freeBeforeHours), cancelFee: money(cfg.cancel.fee),
    phone: cfg.business.phoneDisplay, fareRate: money(cfg.returnFare.perHour),
    nightFrom: hourText(cfg.night.startHour), nightTo: hourText(cfg.night.endHour),
    slabText: eligible
      .map((x, i) =>
        slabFmt
          .replace("{from}", String(i ? eligible[i - 1].upToHours : minH))
          .replace("{to}", String(x.upToHours))
          .replace("{rate}", money(x.rate)),
      )
      .join("; "),
  };

  const fill = (s: string, params?: Params) => {
    const g: Record<string, string> = { ...globals };
    for (const [k, v] of Object.entries(params ?? {})) {
      g[k] = typeof v === "number" && MONEY.has(k) ? money(v) : String(v);
    }
    return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in g ? g[k] : m));
  };
  const pick = (key: string): string | string[] => dict[key] ?? en[key] ?? key;

  const t = (key: string, params?: Params) => {
    const k = params?.n === 1 && (`${key}_1` in dict || `${key}_1` in en) ? `${key}_1` : key;
    const v = pick(k);
    return fill(Array.isArray(v) ? v.join(" ") : v, params);
  };
  const list = (key: string, params?: Params) => {
    const v = pick(key);
    return (Array.isArray(v) ? v : [v]).map((s) => fill(s, params));
  };
  return { lang, loc, t, list, money, date: (d) => fmtDate(d, loc), time: (x) => fmtTime(x, loc) };
}
