// Texts of the notifications. Pure functions, so they are easy to test and to translate.
// Each returns a title and a body in the language of the person who receives it.

import { hoursText } from "./cancelWatch.ts";

export type NLang = "en" | "ta";
export type NKind =
  | "booking_new" | "driver_assigned" | "driver_changed" | "driver_removed" | "booking_cancelled"
  | "trip_started" | "trip_finished" | "trip_reminder" | "driver_review" | "driver_status" | "commission_due" | "commission_received";

export interface NBooking {
  ref: string;
  kind: string;
  date: string;
  time: string; // HH:MM
  from: string;
  to: string;
}
export interface NText { title: string; body: string }

const KIND_TA: Record<string, string> = { Hourly: "மணி நேர", Day: "பல நாள்", Hill: "மலைப்பகுதி" };
const KIND_EN: Record<string, string> = { Hourly: "Hourly", Day: "Multi-day", Hill: "Hill station" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function shortWhen(date: string, time: string): string {
  const [, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${d} ${MONTHS[m - 1]}, ${h12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`;
}
const money = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");
const route = (b: NBooking) => (b.to ? `${b.from} → ${b.to}` : b.from);

export interface NInput {
  booking?: NBooking;
  driverName?: string;
  customerName?: string;
  amount?: number;
  discount?: number;
  /** commission still to be paid after this payment */
  balance?: number;
  reason?: string;
  status?: string;
  who?: "customer" | "admin";
  /** hours before the trip when the driver sees the number */
  contactHours?: number;
  /** Name of the driver the customer asked for, if any. */
  requested?: string;
  /** For driver_assigned: the customer asked for this driver and got them, or asked for someone else who was not free. */
  asked?: { name: string; got: boolean };
}

const askedEn = (i: NInput) => (i.asked ? (i.asked.got ? " As you asked." : ` ${i.asked.name} was not free at that time.`) : "");
const askedTa = (i: NInput) => (i.asked ? (i.asked.got ? " நீங்கள் கேட்டபடியே." : ` ${i.asked.name} அந்த நேரத்தில் இல்லை.`) : "");

export function notifyText(kind: NKind, lang: NLang, i: NInput): NText {
  const b = i.booking;
  const when = b ? shortWhen(b.date, b.time) : "";
  const ref = b?.ref ?? "";
  const ta = lang === "ta";
  switch (kind) {
    case "booking_new":
      return ta
        ? { title: "புதிய புக்கிங் " + ref, body: `${KIND_TA[b!.kind] ?? b!.kind}, ${when}. ${route(b!)}. ${i.customerName ?? ""}${i.requested ? `. கேட்ட டிரைவர்: ${i.requested}` : ""}` }
        : { title: "New booking " + ref, body: `${KIND_EN[b!.kind] ?? b!.kind}, ${when}. ${route(b!)}. ${i.customerName ?? ""}${i.requested ? `. Asked for driver: ${i.requested}` : ""}` };
    case "driver_assigned":
      if (i.who === "customer")
        return ta
          ? { title: "டிரைவர் ஒதுக்கப்பட்டார் 🚗", body: `${i.driverName} உங்கள் புக்கிங் ${ref} க்கு (${when}) ஒதுக்கப்பட்டுள்ளார்.${askedTa(i)} விவரம் பார்க்கவும்.` }
          : { title: "Driver assigned 🚗", body: `${i.driverName} will drive you on ${when} (booking ${ref}).${askedEn(i)} Tap to see details.` };
      return ta
        ? { title: "புதிய டிரிப் ஒதுக்கப்பட்டது", body: `${when}. ${route(b!)}. வாடிக்கையாளர்: ${i.customerName ?? ""}${i.amount ? `. தோராயக் கட்டணம் ₹${i.amount}` : ""}` }
        : { title: "New trip assigned", body: `${when}. ${route(b!)}. Customer: ${i.customerName ?? ""}${i.amount ? `. Estimated price ₹${i.amount}` : ""}` };
    case "driver_changed":
      return ta
        ? { title: "டிரைவர் மாற்றப்பட்டார்", body: `புக்கிங் ${ref} க்கு இப்போது ${i.driverName} ஒதுக்கப்பட்டுள்ளார்.` }
        : { title: "Your driver has changed", body: `${i.driverName} will now drive you for booking ${ref}.` };
    case "driver_removed":
      return ta
        ? { title: "டிரிப் நீக்கப்பட்டது", body: `${when} புக்கிங் ${ref} வேறு டிரைவருக்கு மாற்றப்பட்டது.` }
        : { title: "Trip removed", body: `The trip on ${when} (booking ${ref}) was given to another driver.` };
    case "booking_cancelled": {
      const r = i.reason ? ` ${i.reason}` : "";
      return ta
        ? { title: "புக்கிங் ரத்து " + ref, body: `${when} புக்கிங் ரத்து செய்யப்பட்டது.${r}` }
        : { title: "Booking cancelled " + ref, body: `The booking on ${when} was cancelled.${r}` };
    }
    case "trip_started":
      return ta
        ? { title: "பயணம் தொடங்கியது", body: `${i.driverName} உங்கள் பயணத்தை தொடங்கினார். பாதுகாப்பான பயணம்!` }
        : { title: "Your trip has started", body: `${i.driverName} has started your trip. Have a safe journey!` };
    case "trip_finished":
      return ta
        ? { title: "பயணம் முடிந்தது", body: `இறுதி பில் ${money(i.amount ?? 0)}. டிரைவரை மதிப்பிட்டு உதவுங்கள் ⭐` }
        : { title: "Trip finished", body: `Final bill ${money(i.amount ?? 0)}. Please rate your driver ⭐` };
    case "trip_reminder":
      if (i.who === "customer")
        return ta
          ? { title: "உங்கள் பயணம் நெருங்கிவிட்டது 🎒", body: `${when} பிக்அப்: ${b!.from}. டிரைவர்: ${i.driverName}. பை, தேவையான பொருட்கள், கார் சாவி, RC, காப்பீடு எல்லாம் தயாராக வைத்துக்கொள்ளுங்கள். இனிய, பாதுகாப்பான பயணம் அமையட்டும்! 😊` }
          : { title: "Your trip is coming up 🎒", body: `Pickup ${when} at ${b!.from}. Driver: ${i.driverName}. Pack your things and keep the car key, RC and insurance ready. Have a happy and safe journey! 😊` };
      return ta
        ? { title: "பயணத்துக்கு தயாரா? 🚗", body: `${when} பிக்அப்: ${b!.from}. லைசென்ஸ் எடுத்துக்கொண்டு சரியான நேரத்தில் செல்லுங்கள். வாடிக்கையாளர் எண் பயணத்துக்கு ${hoursText(i.contactHours ?? 1, "ta")} முன் தெரியும். பாதுகாப்பாக ஓட்டுங்கள், இனிய பயணம்! 👍` }
        : { title: "Ready for your trip? 🚗", body: `Pickup ${when} at ${b!.from}. Carry your licence and reach on time. The customer's number shows ${hoursText(i.contactHours ?? 1)} before. Drive safe and have a great trip! 👍` };
    case "driver_review":
      return ta
        ? { title: "புதிய டிரைவர் பதிவு", body: `${i.driverName} சரிபார்ப்புக்கு காத்திருக்கிறார்.` }
        : { title: "New driver to verify", body: `${i.driverName} is waiting for your review.` };
    case "commission_due":
      return ta
        ? { title: "கமிஷன் செலுத்துங்கள்", body: `₹${i.amount ?? 0} கமிஷன் பாக்கி உள்ளது. செலுத்தும் வரை புதிய பயணம் கிடைக்காது.` }
        : { title: "Please pay your commission", body: `₹${i.amount ?? 0} commission is due. You will not get new trips until it is paid.` };
    case "commission_received": {
      const left = i.balance ?? 0;
      return ta
        ? { title: "கமிஷன் பெறப்பட்டது ✅", body: `₹${i.amount ?? 0} பெற்றுக்கொண்டோம். ${i.discount ? `₹${i.discount} தள்ளுபடி. ` : ""}${left > 0 ? `இன்னும் ₹${left} பாக்கி உள்ளது.` : "பாக்கி எதுவும் இல்லை. நன்றி!"}` }
        : { title: "Commission received ✅", body: `We received ₹${i.amount ?? 0}. ${i.discount ? `Discount ₹${i.discount}. ` : ""}${left > 0 ? `₹${left} is still to be paid.` : "Nothing more is due. Thank you!"}` };
    }
    case "driver_status": {
      const r = i.reason ? ` ${i.reason}` : "";
      const m: Record<string, [string, string, string, string]> = {
        approved: ["நீங்கள் அங்கீகரிக்கப்பட்டீர்கள் ✅", "இனி டிரிப்கள் பெறலாம். டாஷ்போர்டை திறக்கவும்.", "You are approved ✅", "You can now receive trips. Open your dashboard."],
        needs_update: ["விவரங்களை புதுப்பிக்கவும்", "நிர்வாகி சில மாற்றங்கள் கேட்டுள்ளார்." + r, "Please update your details", "The admin asked for some changes." + r],
        rejected: ["பதிவு ஏற்கப்படவில்லை", "உங்கள் பதிவு ஏற்கப்படவில்லை." + r, "Registration not accepted", "Your registration was not accepted." + r],
        suspended: ["கணக்கு நிறுத்தப்பட்டது", "உங்கள் கணக்கு தற்காலிகமாக நிறுத்தப்பட்டுள்ளது." + r, "Account suspended", "Your account is suspended for now." + r],
      };
      m.hold = ["கணக்கு நிறுத்திவைப்பில் உள்ளது", "விடுவிக்கும் வரை டிரிப் கிடைக்காது." + r, "Your account is on hold", "You will not get trips until it is released." + r];
      const x = m[i.status ?? ""] ?? m.needs_update;
      return ta ? { title: x[0], body: x[1] } : { title: x[2], body: x[3] };
    }
  }
}

/** "Starts within the next `windowMs`" for a booking whose start is given in India time. */
export function startsSoon(date: string, time: string, nowMs: number, windowMs: number, tzMin = 330): boolean {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const startMs = Date.UTC(y, m - 1, d, hh, mm) - tzMin * 60_000;
  return startMs > nowMs && startMs - nowMs <= windowMs;
}
