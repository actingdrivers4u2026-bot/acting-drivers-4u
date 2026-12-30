// The dot of a driver: red while a trip is running, green when a trip is coming up, nothing otherwise.
import { rest } from "./db.ts";

export type Duty = "trip" | "upcoming" | null;

export const dutyOf = (statuses: { status: string; start_date: string }[], today: string): Duty =>
  statuses.some((b) => b.status === "ongoing") ? "trip" : statuses.some((b) => b.status === "assigned" && b.start_date >= today) ? "upcoming" : null;

/** The dot for any driver id. */
export async function dutyStates(today: string): Promise<(id: number) => Duty> {
  const res = await rest(`bookings?or=(status.eq.ongoing,and(status.eq.assigned,start_date.gte.${today}))&driver_id=not.is.null&select=driver_id,status,start_date`, { cache: "no-store" });
  const by = new Map<number, { status: string; start_date: string }[]>();
  for (const b of (await res.json()) as { driver_id: number; status: string; start_date: string }[]) by.set(b.driver_id, [...(by.get(b.driver_id) ?? []), b]);
  return (id) => dutyOf(by.get(id) ?? [], today);
}
