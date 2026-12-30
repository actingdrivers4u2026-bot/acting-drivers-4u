"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DutyDot, Row } from "../ui";
import { AdminGuard, STATUS_LABEL } from "./common";
import { ListEnd, ListSkeleton, usePaged } from "../usePaged";

interface D { duty?: "trip" | "upcoming" | null; id: number; name: string; mobile: string; district: string | null; city: string | null; status: string; is_woman: boolean; hill_experienced: boolean; experience_years: number | null; cancels?: { count: number; asked: number; repeat: boolean }; dues?: { due: number; trips: number; blocked: boolean } }

function List({ who }: { who: string }) {
  const [status, setStatus] = useState("pending");
  // The dashboard tile opens this page straight on its list.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("status");
    if (asked) setStatus(asked);
  }, []);
  const waiting = status === "not_registered";
  const rows = usePaged<D>(`/api/admin/drivers?status=${status}`, who);
  const items = rows.items;
  return (
    <>
      <div className="chips" style={{ marginBottom: 14 }}>
        {["pending", "needs_update", "approved", "hold", "suspended", "rejected", "not_registered", "watch", "due"].map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>{s === "not_registered" ? "Not registered" : s === "watch" ? "⚠️ Watch list" : s === "due" ? "₹ Commission due" : STATUS_LABEL[s]}</button>
        ))}
      </div>
      {rows.error && <p className="hint err">Could not load. Please try again.</p>}
      {items === null && !rows.error && <ListSkeleton />}
      {items?.length === 0 && <p className="hint">{waiting ? "Everyone who chose Driver has registered." : status === "watch" ? "No driver to check." : status === "due" ? "No commission is due." : `No ${status} drivers.`}</p>}
      {waiting && items?.map((d) => (
        <div className="card" key={d.id}>
          <Row label={d.name || "No name"} value={d.mobile} />
          <p className="hint">Signed up as a driver, registration not sent.</p>
          <a className="btn alt" href={`tel:+91${d.mobile}`}>Call</a>
        </div>
      ))}
      {!waiting && items?.map((d) => (
        <div className="card" key={d.id}>
          <Row label={d.name} value={d.mobile} />
          {d.duty && <DutyDot duty={d.duty} />}
          <Row label={[d.district, d.city].filter(Boolean).join(", ") || "No district"} value={d.experience_years != null ? `${d.experience_years} yrs` : "-"} />
          <p className="hint">{d.is_woman ? "Woman driver · " : ""}{d.hill_experienced ? "Hill experience" : ""}</p>
          {d.dues && <p className={d.dues.blocked ? "hint err" : "hint"}>₹{d.dues.due} due ({d.dues.trips} trips){d.dues.blocked && <><br />Limit reached.</>}</p>}
          {d.cancels && (
            <>
              <p className="hint err">
                {d.cancels.count} trip(s) cancelled by customers after assigning (last 90 days).
                {d.cancels.asked > 0 ? ` ${d.cancels.asked} customer(s) said the driver asked them to cancel.` : ""}
                {d.cancels.repeat ? " The same customer cancelled more than once." : ""}
              </p>
              <a className="btn alt" href={`tel:+91${d.mobile}`}>Call</a>
            </>
          )}
          <Link className="btn alt" href={`/admin/driver/${d.id}`}>{status === "pending" ? "Review" : "Open"}</Link>
        </div>
      ))}
      <ListEnd list={rows} />
    </>
  );
}

export default function AdminDrivers() {
  return <AdminGuard>{(me) => <List who={me.name} />}</AdminGuard>;
}
