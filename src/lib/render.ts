import { dayCount, type Line, type PackageKind, type PricingConfig, type Quote, type TripType } from "./pricing/engine.ts";
import type { Translator } from "./i18n";

export interface Trip {
  kind: PackageKind;
  trip: TripType;
  pref: "Any" | "Woman";
  date: string;
  time: string;
  hours?: number;
  endDate?: string;
  /** multi-day and hill: approximate time of return */
  endTime?: string;
  district: string;
  /** the place picked for pickup; `from` contains it */
  area?: string;
  from: string;
  to: string;
  name: string;
  mobile: string;
  /** Booked for somebody else: who travels. `name` and `mobile` stay the person who booked. */
  forOther?: boolean;
  riderName?: string;
  riderMobile?: string;
  car: string;
  gear: "Manual" | "Automatic";
  /** A driver from an earlier trip that the customer asks for. The name is only for showing. */
  preferredDriverId?: number;
  preferredDriverName?: string;
}

export const kindKey = (k: PackageKind) => (k === "Hill" ? "hill" : k === "Day" ? "out" : "local");

/** A round trip comes back, so the other end is a destination; on a single trip it is where the customer is dropped. */
export const toKey = (trip: string | undefined) => (trip === "Round" ? "destination" : "drop");

/** [label, value] for one price line. */
export function lineParts(tr: Translator, l: Line): [string, string] {
  return [
    tr.t(l.key, l.params),
    l.amount !== undefined ? tr.money(l.amount) : l.textKey ? tr.t(l.textKey) : "",
  ];
}

/** Rows shown on the review screen and sent in the WhatsApp message. */
export function summaryRows(tr: Translator, r: Trip, q: Quote): [string, string][] {
  const { t } = tr;
  const rows: [string, string][] = [[t("type"), t(kindKey(r.kind))]];
  if (r.kind === "Hourly") {
    rows.push([t("date"), tr.date(r.date)], [t("starttime"), tr.time(r.time)], [t("hrs"), String(r.hours)]);
    if (q.returnHours > 0) rows.push([t("retc"), `${q.returnHours} ${t("hrsu")}`]);
    if (q.overDay) rows.push([t("bill"), t("oneday")]);
  } else {
    const range = tr.date(r.date) + (r.endDate && r.endDate !== r.date ? " - " + tr.date(r.endDate) : "");
    rows.push([t("dates"), range], [t("days"), String(dayCount(r.date, r.endDate || r.date))], [t("starttime"), tr.time(r.time)]);
    if (q.returnTime) rows.push([t("returnTime"), `${tr.date(r.endDate || r.date)}, ${tr.time(q.returnTime)}`]);
  }
  rows.push(
    [t("district"), r.district],
    [t("pickup"), r.from],
    [t(toKey(r.trip)), r.to],
    [t("ttype"), t(r.trip === "Round" ? "round" : "single")],
    [t("drvPref"), t(r.pref === "Woman" ? "prefWoman" : "prefAny")],
    ...(r.preferredDriverId && r.preferredDriverName ? ([[t("reqDriver"), r.preferredDriverName]] as [string, string][]) : []),
    [t("name"), r.name],
    [t("mobile"), r.mobile],
    ...(r.forOther && r.riderName && r.riderMobile ? ([[t("riderName"), r.riderName], [t("riderMobile"), r.riderMobile]] as [string, string][]) : []),
    // the car is optional while booking
    ...(r.car ? ([[t("car"), `${r.car}, ${t(r.gear === "Manual" ? "manual" : "auto")}`]] as [string, string][]) : []),
  );
  return rows;
}

/** Plain text for WhatsApp. Pass an English translator so the owner can always read it. */
export function whatsappText(tr: Translator, r: Trip, q: Quote, ref?: string): string {
  const out = [tr.t("waTitle")];
  if (ref) out.push(`${tr.t("bkRef")}: ${ref}`);
  for (const [l, v] of summaryRows(tr, r, q)) out.push(`${l}: ${v}`);
  out.push("", tr.t("pbTitle") + ":");
  for (const l of q.lines) {
    const [a, b] = lineParts(tr, l);
    out.push(`${a} = ${b}`);
  }
  out.push(`${tr.t("approx")}: ${tr.money(q.total)}`);
  return out.join("\n");
}

export function waUrl(cfg: PricingConfig, text: string, phone?: string): string {
  return `https://wa.me/${phone ?? cfg.business.phone}?text=${encodeURIComponent(text)}`;
}

/** WhatsApp text for sharing a price (estimate or final bill). */
export function priceShareText(
  tr: Translator,
  header: [string, string][],
  lines: Line[],
  total: number,
): string {
  return [
    tr.t("shareTitle"),
    "",
    ...header.map(([a, b]) => `${a}: ${b}`),
    "",
    ...lines.map((l) => {
      const [a, b] = lineParts(tr, l);
      return `${a} = ${b}`;
    }),
    `${tr.t("bkTotal")} = ${tr.money(total)}`,
    "",
    tr.t("shareContact"),
  ].join("\n");
}

/** wa.me link to a customer's number (10 digits) or to the share picker when empty. */
export function customerWaUrl(cfg: PricingConfig, text: string, mobile: string): string {
  const ok = /^[6-9]\d{9}$/.test(mobile);
  return `https://wa.me/${ok ? cfg.business.countryCode + mobile : ""}?text=${encodeURIComponent(text)}`;
}
