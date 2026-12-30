"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Empty } from "@/components/ui";
import DriverTripCard, { type DriverTripSummary, type TripFee } from "@/components/DriverTripCard";
import { ListEnd, ListSkeleton, usePaged } from "@/components/usePaged";

const TABS = [["active", "trActive"], ["completed", "statusCompleted"], ["cancelled", "statusCancelled"]] as const;

/** The driver's own trips, split by where each one stands. */
export default function DriverTrips() {
  const { tr, user } = useApp();
  const { t } = tr;
  const [group, setGroup] = useState<(typeof TABS)[number][0]>("active");
  // the dashboard links here with ?view=completed
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "completed") setGroup("completed");
  }, []);
  // commission of each finished trip, asked for only when the Completed tab is opened
  const [fees, setFees] = useState<Record<string, TripFee>>({});
  useEffect(() => {
    if (!user || group !== "completed") return;
    fetch("/api/driver/commission", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setFees(Object.fromEntries((d.ledger as (TripFee & { ref: string })[]).map((x) => [x.ref, x]))))
      .catch(() => undefined);
  }, [user, group]);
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
      {list.items?.length === 0 && (
        <Empty
          icon={group === "active" ? "🗓️" : group === "completed" ? "🏁" : "🚫"}
          title={t(group === "active" ? "trNoneActive" : group === "completed" ? "bkDoneNoneTitle" : "trNoneCancelled")}
          text={t(group === "active" ? "drvNoTrips" : group === "completed" ? "trNoneDoneText" : "trNoneCancelledText")}
        />
      )}
      {list.items?.map((b) => <DriverTripCard key={b.ref} b={b} fee={fees[b.ref]} />)}
      <ListEnd list={list} />
    </div>
  );
}
