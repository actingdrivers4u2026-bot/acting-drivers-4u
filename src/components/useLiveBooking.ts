"use client";

import { useEffect, useState } from "react";

export type LiveState = "live" | "upcoming" | null;
interface Item { status: string; start_date: string; end_date: string | null }

/** Whether there is a trip running now ("live") or one still to come ("upcoming"), from the given list. Checked every minute. */
export function useLiveBooking(on: boolean, path: string, url = "/api/me/bookings?group=active&limit=20"): LiveState {
  const [state, setState] = useState<LiveState>(null);
  useEffect(() => {
    if (!on) return setState(null);
    let alive = true;
    const check = async () => {
      if (document.hidden) return;
      const r = await fetch(url, { cache: "no-store" }).catch(() => null);
      if (!r?.ok || !alive) return;
      const { items } = (await r.json()) as { items: Item[] };
      // a day of slack, so a booking does not drop off while its last day is still going on somewhere
      const since = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      if (!alive) return;
      setState(
        items.some((b) => b.status === "ongoing") ? "live"
          : items.some((b) => (b.status === "new" || b.status === "assigned") && (b.end_date ?? b.start_date) >= since) ? "upcoming"
          : null,
      );
    };
    void check();
    const id = setInterval(check, 60_000);
    document.addEventListener("visibilitychange", check);
    return () => {
      alive = false;
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [on, path, url]);
  return state;
}
