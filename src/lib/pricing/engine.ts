// Pricing engine. Pure functions, no framework imports, so it runs in the
// browser, in API routes and in tests. All times are "naive" local times
// (the customer's wall clock, India): they are handled with UTC arithmetic so
// the server time zone and daylight saving can never change a price.

export interface Slab {
  upToHours: number;
  rate: number;
}
export interface ExtraField {
  id: string;
  name: Record<string, string>;
}
export interface PricingConfig {
  business: {
    name: string;
    phone: string;
    phoneDisplay: string;
    countryCode: string;
    timezoneOffsetMinutes: number;
    /** Support email and the version of the uploaded logo. Both are set from the admin Business tab. */
    email?: string;
    logoV?: number;
  };
  currency: string;
  hourly: { minHours: number };
  slabs: Slab[];
  fullDay: { price: number; hours: number; extraHourRate: number };
  hillStation: { price: number; hours: number; extraHourRate: number };
  night: { perHour: number; startHour: number; endHour: number };
  returnFare: { perHour: number };
  billing: { stepMinutes: number };
  leadHours: number;
  cancel: { freeBeforeHours: number; fee: number };
  extras: ExtraField[];
  /** Live trip tracking. billPaused: charge the paused time too. startEarlyHours: how early the driver may press Start. */
  trip?: { billPaused?: boolean; startEarlyHours?: number };
}

export type PackageKind = "Hourly" | "Day" | "Hill";
export type TripType = "Round" | "Single";
export type Params = Record<string, number | string>;

/** One price line. `key` is a translation key, `params` fill its placeholders. */
export interface Line {
  key: string;
  params?: Params;
  amount?: number;
  /** Shown instead of an amount (for example "Actual, paid at the end"). */
  textKey?: string;
}
export interface Note {
  key: string;
  params?: Params;
}

export interface QuoteInput {
  kind: PackageKind;
  trip: TripType;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  hours?: number; // Hourly only
  endDate?: string; // Day and Hill only
}
export interface Quote {
  total: number;
  lines: Line[];
  notes: Note[];
  billedHours: number | null;
  returnHours: number;
  days: number | null;
  overDay: boolean;
  nightHours: number;
}

export interface ActualInput {
  kind: PackageKind;
  trip: TripType;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  actualBus?: number;
  extraHours?: number;
  extras?: { title: string; amount: number }[];
}
export type ActualResult =
  | { error: "END_BEFORE_START" }
  | {
      error?: undefined;
      total: number;
      lines: Line[];
      tripMinutes: number;
      billedHours: number | null;
      days: number | null;
    };

const MIN = 60000;
const HR = 3600000;
const DAY = 86400000;

const r2 = (n: number) => Math.round(n * 100) / 100;

export function toMs(date: string, time: string): number {
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  return Date.UTC(y, m - 1, d, h, mi);
}
function dayNumber(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
}
export function dayCount(startDate: string, endDate: string): number {
  return Math.round(dayNumber(endDate) - dayNumber(startDate)) + 1;
}

export function maxHourlyHours(cfg: PricingConfig): number {
  return cfg.slabs[cfg.slabs.length - 1].upToHours;
}

function inNight(cfg: PricingConfig, ms: number): boolean {
  const h = (ms % DAY) / HR;
  const { startHour: ns, endHour: ne } = cfg.night;
  return ns > ne ? h >= ns || h < ne : h >= ns && h < ne;
}

/** Minutes of [start, start + durH hours] that fall inside the night window. */
function nightMinutes(cfg: PricingConfig, startMs: number, durH: number): number {
  const { startHour: ns, endHour: ne } = cfg.night;
  const end = startMs + durH * HR;
  const sd = new Date(startMs);
  const y = sd.getUTCFullYear();
  const mo = sd.getUTCMonth();
  const d = sd.getUTCDate();
  let m = 0;
  for (let i = -1; i <= Math.ceil(durH / 24) + 1; i++) {
    const ws = Date.UTC(y, mo, d + i, ns);
    const we = Date.UTC(y, mo, d + i + (ne <= ns ? 1 : 0), ne);
    m += Math.max(0, Math.min(end, we) - Math.max(startMs, ws)) / MIN;
  }
  return m;
}
const nightHoursOf = (cfg: PricingConfig, startMs: number, durH: number) =>
  Math.ceil(nightMinutes(cfg, startMs, durH) / 60 - 1e-9);

/** Multi-day trips: night charge only when the trip STARTS in night hours. */
const nightHoursFirstDay = (cfg: PricingConfig, startMs: number, durH: number) =>
  inNight(cfg, startMs) ? nightHoursOf(cfg, startMs, durH) : 0;

interface HourPrice {
  amount: number;
  rate: number;
  day: boolean;
}
/** Price for a number of billed hours: slabs first, then the full-day package. */
export function priceForHours(cfg: PricingConfig, hours: number): HourPrice {
  for (const s of cfg.slabs) {
    if (hours <= s.upToHours) {
      return { amount: hours * s.rate, rate: s.rate, day: false };
    }
  }
  const f = cfg.fullDay;
  const amount =
    hours <= f.hours ? f.price : f.price + (hours - f.hours) * f.extraHourRate;
  return { amount, rate: f.extraHourRate, day: true };
}

const sum = (lines: Line[]) => r2(lines.reduce((t, l) => t + (l.amount ?? 0), 0));

export function validateQuoteInput(cfg: PricingConfig, i: QuoteInput): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date)) return "INVALID_DATE";
  if (!/^\d{2}:\d{2}$/.test(i.time)) return "INVALID_TIME";
  if (i.kind === "Hourly") {
    const h = i.hours;
    if (!h || !Number.isInteger(h)) return "INVALID_HOURS";
    if (h < cfg.hourly.minHours || h > maxHourlyHours(cfg)) return "HOURS_OUT_OF_RANGE";
  } else {
    if (!i.endDate || !/^\d{4}-\d{2}-\d{2}$/.test(i.endDate)) return "INVALID_END_DATE";
    if (dayCount(i.date, i.endDate) < 1) return "END_BEFORE_START";
    if (dayCount(i.date, i.endDate) > 60) return "TOO_MANY_DAYS";
  }
  return null;
}

/** Estimate before booking. Returns null while the input is incomplete. */
export function quote(cfg: PricingConfig, i: QuoteInput): Quote | null {
  const NIGHT = cfg.night.perHour;
  const RF = cfg.returnFare.perHour;
  const sg = i.trip === "Single";
  const lines: Line[] = [];
  const notes: Note[] = [];
  const st = toMs(i.date, i.time);

  if (i.kind === "Hourly") {
    const hrs = i.hours ?? cfg.hourly.minHours;
    const rh = sg ? hrs : 0;
    const nh =
      nightHoursOf(cfg, st, hrs) + (sg ? nightHoursOf(cfg, st + hrs * HR, hrs) : 0);
    const bill = hrs + rh;
    const pr = priceForHours(cfg, bill);
    const f = cfg.fullDay;
    if (pr.day) {
      lines.push({ key: "bkDay", amount: f.price });
      if (bill > f.hours) {
        lines.push({
          key: "bkExtraH",
          params: { n: bill - f.hours, rate: f.extraHourRate },
          amount: (bill - f.hours) * f.extraHourRate,
        });
      }
    } else if (sg) {
      lines.push(
        { key: "bkDrive", params: { n: hrs, rate: pr.rate }, amount: hrs * pr.rate },
        { key: "bkReturn", params: { n: rh, rate: pr.rate }, amount: rh * pr.rate },
      );
    } else {
      lines.push({ key: "bkHours", params: { n: hrs, rate: pr.rate }, amount: hrs * pr.rate });
    }
    if (nh > 0) lines.push({ key: "bkNight", params: { n: nh, rate: NIGHT }, amount: nh * NIGHT });
    if (sg) lines.push({ key: "bkBus", params: { n: hrs, rate: RF }, amount: hrs * RF });
    notes.push(pr.day ? { key: "dayn" } : { key: "nH", params: { n: bill, rateNow: pr.rate } });
    if (sg) notes.push({ key: "rn" });
    if (nh > 0) notes.push({ key: "nn" });
    return {
      total: sum(lines),
      lines,
      notes,
      billedHours: bill,
      returnHours: rh,
      days: null,
      overDay: pr.day,
      nightHours: nh,
    };
  }

  if (!i.endDate) return null;
  const hill = i.kind === "Hill";
  const pk = hill ? cfg.hillStation : cfg.fullDay;
  const d = dayCount(i.date, i.endDate);
  if (d < 1) return null;
  const nh = nightHoursFirstDay(cfg, st, pk.hours);
  lines.push({
    key: "bkDays",
    params: { n: d, rate: pk.price },
    amount: d * pk.price,
  });
  if (nh > 0) lines.push({ key: "bkNight", params: { n: nh, rate: NIGHT }, amount: nh * NIGHT });
  if (sg) lines.push({ key: "bus", textKey: "busv" });
  notes.push({ key: hill ? "nHill" : "nD", params: { n: d } });
  if (sg) notes.push({ key: "rn2" });
  if (nh > 0) notes.push({ key: "nn" });
  return {
    total: sum(lines),
    lines,
    notes,
    billedHours: null,
    returnHours: 0,
    days: d,
    overDay: false,
    nightHours: nh,
  };
}

/** Final bill after the trip, from the real start and end times. */
export function calculateActual(cfg: PricingConfig, i: ActualInput): ActualResult {
  const NIGHT = cfg.night.perHour;
  const RF = cfg.returnFare.perHour;
  const step = cfg.billing.stepMinutes;
  const s = toMs(i.startDate, i.startTime);
  const e = toMs(i.endDate, i.endTime);
  const mins = Math.round((e - s) / MIN);
  if (mins <= 0) return { error: "END_BEFORE_START" };
  const sg = i.trip === "Single";
  const bus = Math.max(0, i.actualBus ?? 0);
  const lines: Line[] = [];
  let nightMins = 0;
  let drive = 0;
  let billedHours: number | null = null;
  let days: number | null = null;

  if (i.kind === "Hourly") {
    drive = Math.max((Math.ceil(mins / step) * step) / 60, cfg.hourly.minHours);
    const rh = sg ? drive : 0;
    const bill = drive + rh;
    const pr = priceForHours(cfg, bill);
    billedHours = drive;
    nightMins = nightMinutes(cfg, s, mins / 60) + (sg ? nightMinutes(cfg, e, drive) : 0);
    const f = cfg.fullDay;
    if (pr.day) {
      lines.push({ key: "bkDay", amount: f.price });
      if (bill > f.hours) {
        lines.push({
          key: "bkExtraH",
          params: { n: r2(bill - f.hours), rate: f.extraHourRate },
          amount: (bill - f.hours) * f.extraHourRate,
        });
      }
    } else if (sg) {
      lines.push(
        { key: "bkDrive", params: { n: r2(drive), rate: pr.rate }, amount: drive * pr.rate },
        { key: "bkReturn", params: { n: r2(rh), rate: pr.rate }, amount: rh * pr.rate },
      );
    } else {
      lines.push({ key: "bkHours", params: { n: r2(drive), rate: pr.rate }, amount: drive * pr.rate });
    }
  } else {
    const hill = i.kind === "Hill";
    const pk = hill ? cfg.hillStation : cfg.fullDay;
    days = dayCount(i.startDate, i.endDate);
    nightMins = inNight(cfg, s) ? nightMinutes(cfg, s, pk.hours) : 0;
    lines.push({ key: "bkDays", params: { n: days, rate: pk.price }, amount: days * pk.price });
    const xh = Math.max(0, i.extraHours ?? 0);
    if (xh > 0) {
      lines.push({
        key: "bkExtraH",
        params: { n: xh, rate: pk.extraHourRate },
        amount: xh * pk.extraHourRate,
      });
    }
  }

  const nh = Math.ceil(nightMins / 60 - 1e-9);
  if (nh > 0) lines.push({ key: "bkNight", params: { n: nh, rate: NIGHT }, amount: nh * NIGHT });

  if (sg) {
    if (bus > 0) lines.push({ key: "bus", amount: bus });
    else if (i.kind === "Hourly") {
      lines.push({ key: "bkBus", params: { n: r2(drive), rate: RF }, amount: drive * RF });
    } else lines.push({ key: "bus", textKey: "busv" });
  }
  for (const x of i.extras ?? []) {
    if (x.amount > 0) {
      lines.push({ key: "custom", params: { title: x.title.trim() }, amount: x.amount });
    }
  }
  return { total: sum(lines), lines, tripMinutes: mins, billedHours, days };
}
