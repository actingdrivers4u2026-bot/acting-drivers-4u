// Drivers a customer has already travelled with, for the "ask for the same driver" choice.

export interface PrevRow {
  ref: string;
  start_date: string;
  driver_id: number | null;
  drivers: { id: number; name: string; is_woman: boolean; status: string } | null;
}
export interface PrevDriver { id: number; name: string; isWoman: boolean; trips: number; lastDate: string; lastRef: string }

/** One entry per driver. Most trips together first, then the most recent trip. Drivers who are no longer approved are left out. */
export function groupPrevious(rows: PrevRow[]): PrevDriver[] {
  const m = new Map<number, PrevDriver>();
  for (const r of rows) {
    const d = r.drivers;
    if (!d || d.status !== "approved" || r.driver_id !== d.id) continue;
    const e = m.get(d.id);
    if (!e) m.set(d.id, { id: d.id, name: d.name, isWoman: d.is_woman, trips: 1, lastDate: r.start_date, lastRef: r.ref });
    else {
      e.trips++;
      if (r.start_date > e.lastDate) { e.lastDate = r.start_date; e.lastRef = r.ref; }
    }
  }
  return [...m.values()].sort((a, b) => b.trips - a.trips || (a.lastDate < b.lastDate ? 1 : -1));
}
