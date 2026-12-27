export interface StatRow {
  status: string;
  start_date: string;
  final_total: number | null;
  paid_at: string | null;
  trip_started_at: string | null;
  trip_finished_at: string | null;
  trip_paused_ms: number | null;
}

export interface Period {
  trips: number;
  /** driving hours, pauses left out, to one decimal */
  hours: number;
  /** final bills of the finished trips */
  billed: number;
}

/** `today` is YYYY-MM-DD in India time. A trip belongs to the month it was booked to start in. */
export function driverStats(rows: StatRow[], today: string): { month: Period; all: Period; upcoming: number; unpaid: number } {
  const done = rows.filter((r) => r.status === "completed");
  const sum = (list: StatRow[]): Period => {
    let ms = 0;
    let billed = 0;
    for (const r of list) {
      billed += r.final_total ?? 0;
      const worked = Date.parse(r.trip_finished_at ?? "") - Date.parse(r.trip_started_at ?? "") - (r.trip_paused_ms ?? 0);
      if (worked > 0) ms += worked;
    }
    return { trips: list.length, hours: Math.round(ms / 360000) / 10, billed };
  };
  return {
    month: sum(done.filter((r) => r.start_date.slice(0, 7) === today.slice(0, 7))),
    all: sum(done),
    upcoming: rows.filter((r) => r.status === "assigned").length,
    unpaid: done.filter((r) => !r.paid_at).length,
  };
}
