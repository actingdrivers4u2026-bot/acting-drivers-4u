"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import DriverTripCard, { type DriverTripSummary } from "@/components/DriverTripCard";
import { ListEnd, ListSkeleton, usePaged } from "@/components/usePaged";

const TABS = [["active", "trActive"], ["completed", "statusCompleted"], ["cancelled", "statusCancelled"]] as const;

/** The driver's own trips, split by where each one stands. */
export default function DriverTrips() {
  const { tr, user } = useApp();
  const { t } = tr;
  const [group, setGroup] = useState<(typeof TABS)[number][0]>("active");
  const list = usePaged<DriverTripSummary>(user ? `/api/driver/history?group=${group}` : null, user?.mobile ?? "");
  const [seen, setSeen] = useState<Record<string, number>>({});
  const counts = list.data.counts as Record<string, number> | undefined;
  // Keeps the numbers on the tabs while another group is loading.
  if (counts && JSON.stringify(counts) !== JSON.stringify(seen)) setSeen(counts);

  if (user === null) return <div className="wrap"><div className="card"><Link className="btn" href="/login?next=/driver/trips">{t("loginBtn")}</Link></div></div>;
  return (
    <div className="wrap">
      <div className="seg">
        {TABS.map(([g, key]) => (
          <button key={g} type="button" aria-pressed={group === g} onClick={() => setGroup(g)}>
            {t(key)}{seen[g] != null && ` (${seen[g]})`}
          </button>
        ))}
      </div>
      {list.error && <p className="hint err">{t("tripErr")}</p>}
      {!list.items && !list.error && <ListSkeleton />}
      {list.items?.length === 0 && <p className="hint">{t("trNone")}</p>}
      {list.items?.map((b) => <DriverTripCard key={b.ref} b={b} />)}
      <ListEnd list={list} />
    </div>
  );
}
