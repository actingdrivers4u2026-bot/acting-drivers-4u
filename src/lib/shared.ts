import { getBookingByRef, type StoredBooking } from "./db.ts";
import { allow } from "./rateLimit.ts";
import { shareKey } from "./tripCodes.ts";

/** The booking behind a family share link, or null when the link is wrong. */
export async function sharedBooking(req: Request, ref: string): Promise<StoredBooking | null> {
  const k = new URL(req.url).searchParams.get("k") ?? "";
  const ip = (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
  if (!allow("share:" + ip, 60) || !/^AD[A-Z0-9]{6}$/.test(ref) || !/^[0-9a-f]{24}$/.test(k)) return null;
  const b = await getBookingByRef(ref);
  return b && (await shareKey(b)) === k ? b : null;
}

/** The driver is shown only while the trip is coming or running. */
export const showsDriver = (b: StoredBooking) => (b.status === "assigned" || b.status === "ongoing") && !!b.drivers;
