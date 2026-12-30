// WhatsApp messages the admin sends after a driver is assigned. The admin taps a button, WhatsApp opens with the text ready, and the admin presses Send.
import { hoursText } from "./cancelWatch.ts";

export interface WaBooking {
  ref: string;
  kind: string; // Hourly | Day | Hill
  tripType: string; // Round | Single
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  endDate: string | null;
  returnTime?: string;
  hours: number | null;
  from: string;
  to: string;
  car: string;
  gear: string;
  total: number;
  customer: { name: string; mobile: string };
  driver: { name: string; mobile: string };
  /** hours before the trip when the driver sees the number */
  contactHours?: number;
  /** who travels, when booked for somebody else */
  rider?: { name: string; mobile: string } | null;
}

export type WaLang = "en" | "ta";

const kindName: Record<WaLang, Record<string, string>> = {
  en: { Hourly: "Hourly", Day: "Multi-day", Hill: "Hill station" },
  ta: { Hourly: "மணி நேரம்", Day: "பல நாள்", Hill: "மலைப்பகுதி" },
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Written by hand for English, so the text is the same on every server. Tamil uses the system's Tamil calendar names. */
function when(lang: WaLang, date: string, time: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  if (lang === "ta") {
    const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("ta-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", year: "numeric" });
    const t = new Date(Date.UTC(2000, 0, 1, hh, mm)).toLocaleTimeString("ta-IN", { timeZone: "UTC", hour: "numeric", minute: "2-digit", hour12: true });
    return `${day}, ${t}`;
  }
  const dow = DAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${dow}, ${d} ${MONTHS[m - 1]} ${y}, ${h12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`;
}

const back = (lang: WaLang, b: WaBooking) => (b.returnTime ? [`↩️ ${lang === "ta" ? "திரும்பும் நேரம் (தோராயம்)" : "Return (approx)"}: ${when(lang, b.endDate ?? b.date, b.returnTime)}`] : []);

const stay = (lang: WaLang) => [lang === "ta" ? "🍽️ டிரைவரின் உணவும் தங்குமிடமும் உங்கள் பொறுப்பு (கட்டணத்தில் சேராது)." : "🍽️ The driver's food and stay are your responsibility (not included in the price)."];

const stayDriver = (lang: WaLang) => [lang === "ta" ? "🍽️ உணவும் தங்குமிடமும் கார் உரிமையாளர் தர வேண்டும்." : "🍽️ Food and stay are to be provided by the car owner."];

function length(lang: WaLang, b: WaBooking): string {
  if (b.kind === "Hourly") return b.hours ? (lang === "ta" ? `${b.hours} மணி நேரம்` : `${b.hours} hours`) : "";
  return b.endDate && b.endDate !== b.date ? (lang === "ta" ? `${b.date} முதல் ${b.endDate} வரை` : `${b.date} to ${b.endDate}`) : lang === "ta" ? "1 நாள்" : "1 day";
}

const money = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

export function customerMessage(lang: WaLang, b: WaBooking, appUrl: string): string {
  const c = b.customer.name;
  const trip = `${kindName[lang][b.kind] ?? b.kind}, ${b.tripType === "Single" ? (lang === "ta" ? "ஒரு வழி" : "one way") : lang === "ta" ? "போக வர" : "round trip"}`;
  if (lang === "ta") {
    return [
      `வணக்கம் ${c}, Acting Drivers 4U 🚗`,
      `உங்கள் புக்கிங் ${b.ref} க்கு டிரைவர் ஒதுக்கப்பட்டுள்ளார்.`,
      ``,
      `👤 டிரைவர்: ${b.driver.name}`,
      `📞 மொபைல்: ${b.driver.mobile}`,
      ``,
      `🗓 ${when(lang, b.date, b.time)}`,
      ...back(lang, b),
      `🚘 ${trip}${length(lang, b) ? ", " + length(lang, b) : ""}`,
      `📍 பிக்அப்: ${b.from}`,
      `🏁 ${b.tripType === "Round" ? "செல்லும் இடம்" : "டிராப்"}: ${b.to}`,
      `🚗 கார்: ${b.car ? `${b.car} (${b.gear})` : "-"}`,
      `💰 மதிப்பீடு: ${money(b.total)} (பயணம் முடிந்ததும் இறுதி பில் டிரைவரிடம் செலுத்துங்கள்)`,
      ...stay(lang),
      ``,
      `முழு விவரம் பார்க்க ${appUrl} இல் இந்த மொபைல் எண்ணுடன் லாக்இன் செய்யுங்கள்.`,
      `Acting Drivers 4U: உங்கள் கார் பாதுகாப்பான கைகளில்`,
    ].join("\n");
  }
  return [
    `Hello ${c}, Acting Drivers 4U 🚗`,
    `A driver is assigned to your booking ${b.ref}.`,
    ``,
    `👤 Driver: ${b.driver.name}`,
    `📞 Mobile: ${b.driver.mobile}`,
    ``,
    `🗓 ${when(lang, b.date, b.time)}`,
    ...back(lang, b),
    `🚘 ${trip}${length(lang, b) ? ", " + length(lang, b) : ""}`,
    `📍 Pickup: ${b.from}`,
    `🏁 ${b.tripType === "Round" ? "Destination" : "Drop"}: ${b.to}`,
    `🚗 Car: ${b.car ? `${b.car} (${b.gear})` : "-"}`,
    `💰 Estimate: ${money(b.total)} (pay the final bill to the driver after the trip)`,
    ...stay(lang),
    ``,
    `See full details: log in at ${appUrl} with this mobile number.`,
    `Acting Drivers 4U: Your car in safe hands`,
  ].join("\n");
}

export function driverMessage(lang: WaLang, b: WaBooking, appUrl: string): string {
  const trip = `${kindName[lang][b.kind] ?? b.kind}, ${b.tripType === "Single" ? (lang === "ta" ? "ஒரு வழி" : "one way") : lang === "ta" ? "போக வர" : "round trip"}`;
  if (lang === "ta") {
    return [
      `வணக்கம் ${b.driver.name}, Acting Drivers 4U 🚗`,
      `உங்களுக்கு புதிய டிரிப் ஒதுக்கப்பட்டுள்ளது: ${b.ref}`,
      ``,
      `👤 வாடிக்கையாளர்: ${b.rider?.name ?? b.customer.name}`,
      ...(b.rider ? [`🧾 புக் செய்தவர்: ${b.customer.name}`] : []),
      `📞 வாடிக்கையாளர் எண் பயணத்துக்கு ${hoursText(b.contactHours ?? 1, "ta")} முன் ஆப்பில் தெரியும்.`,
      ``,
      `🗓 ${when(lang, b.date, b.time)}`,
      ...back(lang, b),
      `🚘 ${trip}${length(lang, b) ? ", " + length(lang, b) : ""}`,
      `📍 பிக்அப்: ${b.from}`,
      `🏁 ${b.tripType === "Round" ? "செல்லும் இடம்" : "டிராப்"}: ${b.to}`,
      `🚗 கார்: ${b.car ? `${b.car} (${b.gear})` : "-"}`,
      `💰 மதிப்பீடு: ${money(b.total)}`,
      ...stayDriver(lang),
      ``,
      `டிரிப்பை தொடங்க/முடிக்க ${appUrl}/driver இல் லாக்இன் செய்யுங்கள். சரியான நேரத்தில் வாடிக்கையாளரை அழைத்து உறுதி செய்யுங்கள்.`,
    ].join("\n");
  }
  return [
    `Hello ${b.driver.name}, Acting Drivers 4U 🚗`,
    `A new trip is assigned to you: ${b.ref}`,
    ``,
    `👤 Customer: ${b.rider?.name ?? b.customer.name}`,
    ...(b.rider ? [`🧾 Booked by: ${b.customer.name}`] : []),
    `📞 The customer's number shows in the app ${hoursText(b.contactHours ?? 1)} before the trip.`,
    ``,
    `🗓 ${when(lang, b.date, b.time)}`,
    ...back(lang, b),
    `🚘 ${trip}${length(lang, b) ? ", " + length(lang, b) : ""}`,
    `📍 Pickup: ${b.from}`,
    `🏁 ${b.tripType === "Round" ? "Destination" : "Drop"}: ${b.to}`,
    `🚗 Car: ${b.car ? `${b.car} (${b.gear})` : "-"}`,
    `💰 Estimate: ${money(b.total)}`,
    ...stayDriver(lang),
    ``,
    `Start and finish the trip in the app: log in at ${appUrl}/driver. Please call the customer to confirm the pickup.`,
  ].join("\n");
}

/** A wa.me link with the text ready. `mobile` is the 10 digit number. */
export function waLink(countryCode: string, mobile: string, text: string): string {
  return `https://wa.me/${countryCode}${mobile}?text=${encodeURIComponent(text)}`;
}
