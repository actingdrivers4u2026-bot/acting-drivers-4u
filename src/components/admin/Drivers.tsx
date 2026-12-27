"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Row } from "../ui";
import { AdminGuard, STATUS_LABEL } from "./common";
import { ListEnd, ListSkeleton, usePaged } from "../usePaged";

interface D { id: number; name: string; mobile: string; district: string | null; city: string | null; status: string; is_woman: boolean; hill_experienced: boolean; experience_years: number | null }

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
        {["pending", "needs_update", "approved", "hold", "suspended", "rejected", "not_registered"].map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}>{s === "not_registered" ? "Not registered" : STATUS_LABEL[s]}</button>
        ))}
      </div>
      {rows.error && <p className="hint err">Could not load. Please try again.</p>}
      {items === null && !rows.error && <ListSkeleton />}
      {items?.length === 0 && <p className="hint">{waiting ? "Everyone who chose Driver has registered." : `No ${status} drivers.`}</p>}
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
          <Row label={[d.district, d.city].filter(Boolean).join(", ") || "No district"} value={d.experience_years != null ? `${d.experience_years} yrs` : "-"} />
          <p className="hint">{d.is_woman ? "Woman driver · " : ""}{d.hill_experienced ? "Hill experience" : ""}</p>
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
