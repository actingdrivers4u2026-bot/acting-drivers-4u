// How close a driver is to a pickup. Works today from district, city and pincode words.
// When coordinates exist (drivers.base_lat/base_lng and bookings.pickup_lat/pickup_lng, filled by a maps service later),
// the real distance in km is used instead. Nothing else in the app has to change.

export type Level = "distance" | "pincode" | "city" | "district" | "other";

export interface Place { district?: string | null; city?: string | null; pincode?: string | null; lat?: number | null; lng?: number | null; text?: string | null }

export interface Nearness { level: Level; km: number | null }

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const r = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(r(bLat - aLat) / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(r(bLng - aLng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

const has = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const norm = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** `pickup` is the booking, `driver` is the driver's home base. */
export function nearness(pickup: Place, driver: Place): Nearness {
  if (has(pickup.lat) && has(pickup.lng) && has(driver.lat) && has(driver.lng)) {
    return { level: "distance", km: Math.round(haversineKm(pickup.lat, pickup.lng, driver.lat, driver.lng) * 10) / 10 };
  }
  const text = ` ${norm(pickup.text)} `;
  const pin = driver.pincode && /^\d{6}$/.test(driver.pincode) ? driver.pincode : null;
  if (pin && text.includes(` ${pin} `)) return { level: "pincode", km: null };
  const city = norm(driver.city);
  if (city.length >= 3 && text.includes(` ${city} `)) return { level: "city", km: null };
  if (pickup.district && driver.district && pickup.district === driver.district) return { level: "district", km: null };
  return { level: "other", km: null };
}

const RANK: Record<Level, number> = { distance: 0, pincode: 1, city: 2, district: 3, other: 4 };

/** Smaller is closer. Real distances beat word matches. */
export function closeness(n: Nearness): number {
  if (n.level === "distance") return n.km ?? 9999;
  return 10000 + RANK[n.level] * 100;
}
