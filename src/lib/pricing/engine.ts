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
    /** Where the phone app can be downloaded. Shown with a QR code on the website. */
    androidUrl?: string;
    iosUrl?: string;
  };
  currency: string;
  hourly: { minHours: number };
  slabs: Slab[];
  fullDay: { price: number; hours: number; extraHourRate: number };
  hillStation: { price: number; hours: number; extraHourRate: number };
  night: { perHour: number; startHour: number; endHour: number };
  /** perHour: bus fare estimate. hoursPct: how much of the driving time is charged again for the way back (100 if not set). */
  returnFare: { perHour: number; hoursPct?: number };
  billing: { stepMinutes: number; graceMinutes?: number };
  leadHours: number;
  cancel: { freeBeforeHours: number; fee: number };
  extras: ExtraField[];
  /** Live trip tracking. startEarlyHours: how early the driver may press Start. */
  /** contactHours: how long before the trip the driver sees the customer's number */
  trip?: { startEarlyHours?: number; contactHours?: number };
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
  /** Day and Hill, optional: approximate time of return. Without it every date counts as a full day. */
  endTime?: string;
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
  /** multi-day and hill: the approximate time of return the customer gave */
  returnTime?: string;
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
  /** multi-day and hill: days booked; the final bill is never more than one day less */
  bookedDays?: number;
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
  // just past the last slab: keep counting by the hour until that reaches the day price, so the bill does not jump
  const last = cfg.slabs[cfg.slabs.length - 1];
  if (hours * last.rate < f.price) return { amount: hours * last.rate, rate: last.rate, day: false };
  const amount =
    hours <= f.hours ? f.price : f.price + (hours - f.hours) * f.extraHourRate;
  return { amount, rate: f.extraHourRate, day: true };
}

export const graceMinutes = (cfg: PricingConfig) => cfg.billing.graceMinutes ?? 15;
const returnShare = (cfg: PricingConfig) => (cfg.returnFare.hoursPct ?? 100) / 100;
/** Whole hours, not counting the first few minutes over. */
const extraHoursOf = (cfg: PricingConfig, mins: number) => Math.max(0, Math.ceil((mins - graceMinutes(cfg)) / 60));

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
    if (i.endTime && !/^\d{2}:\d{2}$/.test(i.endTime)) return "INVALID_END_TIME";
    if (i.endTime && toMs(i.endDate, i.endTime) <= toMs(i.date, i.time)) return "END_BEFORE_START";
  }
  return null;
}

/**
 * Multi-day and hill trips by the clock: every 24 hours from the start is one day. In the last 24 hours, time beyond the
 * package hours is charged by the hour, plus night hours when the whole trip is within that first day,
 * and never more than one more full day.
 */
function clockDays(cfg: PricingConfig, pk: { price: number; hours: number; extraHourRate: number }, startMs: number, mins: number, enteredExtra = 0) {
  const billable = Math.max(1, mins - graceMinutes(cfg));
  const before = Math.ceil(billable / 1440) - 1; // completed days
  let extra = Math.max(extraHoursOf(cfg, mins - before * 1440 - pk.hours * 60), enteredExtra);
  let night = before === 0 ? nightHoursOf(cfg, startMs, Math.max(0, mins - graceMinutes(cfg)) / 60) : nightHoursFirstDay(cfg, startMs, pk.hours);
  let days = before + 1;
  if (extra * pk.extraHourRate + (before === 0 ? night * cfg.night.perHour : 0) >= pk.price) {
    days += 1;
    extra = 0;
    if (before === 0) night = 0;
  }
  return { days, extra, night };
}

const clockTotal = (cfg: PricingConfig, pk: { price: number; hours: number; extraHourRate: number }, c: { days: number; extra: number; night: number }) =>
  c.days * pk.price + c.extra * pk.extraHourRate + c.night * cfg.night.perHour;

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
    const rh = sg ? r2(hrs * returnShare(cfg)) : 0;
    const nh =
      nightHoursOf(cfg, st, hrs) + (rh ? nightHoursOf(cfg, st + hrs * HR, rh) : 0);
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
    } else if (rh) {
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
  let c = { days: d, extra: 0, night: nightHoursFirstDay(cfg, st, pk.hours) };
  if (i.endTime) {
    const mins = Math.round((toMs(i.endDate, i.endTime) - st) / MIN);
    if (!(mins > 0)) return null;
    c = clockDays(cfg, pk, st, mins);
  }
  lines.push({ key: "bkDays", params: { n: c.days, rate: pk.price }, amount: c.days * pk.price });
  if (c.extra > 0) lines.push({ key: "bkExtraH", params: { n: c.extra, rate: pk.extraHourRate }, amount: c.extra * pk.extraHourRate });
  if (c.night > 0) lines.push({ key: "bkNight", params: { n: c.night, rate: NIGHT }, amount: c.night * NIGHT });
  if (sg) lines.push({ key: "bus", textKey: "busv" });
  notes.push({ key: hill ? "nHill" : "nD", params: { n: c.days } });
  if (sg) notes.push({ key: "rn2" });
  if (c.night > 0) notes.push({ key: "nn" });
  return {
    total: sum(lines),
    lines,
    notes,
    returnTime: i.endTime || undefined,
    billedHours: null,
    returnHours: 0,
    days: c.days,
    overDay: false,
    nightHours: c.night,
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
    const worked = (Math.ceil(Math.max(0, mins - graceMinutes(cfg)) / step) * step) / 60;
    drive = Math.max(worked, cfg.hourly.minHours);
    const rh = sg ? r2(drive * returnShare(cfg)) : 0;
    const bill = drive + rh;
    const pr = priceForHours(cfg, bill);
    billedHours = drive;
    nightMins = nightMinutes(cfg, s, mins / 60) + (rh ? nightMinutes(cfg, e, rh) : 0);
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
    } else if (rh) {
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
    const c = clockDays(cfg, pk, s, mins, Math.max(0, i.extraHours ?? 0));
    // booked days before the last one are paid even if the trip ends sooner
    const least = (i.bookedDays ?? 1) - 1;
    if (clockTotal(cfg, pk, c) < least * pk.price) Object.assign(c, { days: least, extra: 0, night: 0 });
    days = c.days;
    nightMins = c.night * 60;
    lines.push({ key: "bkDays", params: { n: days, rate: pk.price }, amount: days * pk.price });
    if (c.extra > 0) {
      lines.push({
        key: "bkExtraH",
        params: { n: c.extra, rate: pk.extraHourRate },
        amount: c.extra * pk.extraHourRate,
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
