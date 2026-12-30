"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DistrictSearch } from "../PlaceSearch";
import { Row } from "../ui";
import { AdminGuard, BookingDot, STATUS_LABEL, type Me } from "./common";
import { ListEnd, ListSkeleton, usePaged } from "../usePaged";

interface Item {
  ref: string; status: string; kind: string; district: string | null; start_date: string; start_time: string;
  pickup: string; drop_location: string; name: string; mobile: string; total: number; final_total: number | null; drivers: { name: string } | null;
}

function List({ me }: { me: Me }) {
  const [status, setStatus] = useState("");
  const [district, setDistrict] = useState("");
  const [q, setQ] = useState("");
  const [typed, setTyped] = useState("");
  // A dashboard tile opens this page straight on its list.
  useEffect(() => {
    const asked = new URLSearchParams(window.location.search).get("status");
    if (asked) setStatus(asked);
  }, []);

  // Waits for a pause in typing before searching.
  useEffect(() => {
    const id = setTimeout(() => setTyped(q.trim()), 300);
    return () => clearTimeout(id);
  }, [q]);

  const p = new URLSearchParams();
  if (status) p.set("status", status);
  if (district) p.set("district", district);
  if (typed) p.set("q", typed);
  const rows = usePaged<Item>("/api/admin/bookings?" + p, me.name);
  const items = rows.items;

  return (
    <>
      <div className="card">
        <div className="two">
          <label><span>Status</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All</option>
              {["new", "assigned", "ongoing", "completed", "cancelled"].map((s) => <option key={s} value={s}>{s === "new" ? "Need a driver" : s === "assigned" ? "Assigned, not started" : STATUS_LABEL[s]}</option>)}
            </select></label>
          {me.role === "area" ? (
            <label><span>District</span>
              <select value={district} onChange={(e) => setDistrict(e.target.value)}>
                <option value="">All of mine</option>
                {me.districts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select></label>
          ) : (
            <DistrictSearch label="District" placeholder="All (type to search)" value={district} onChange={setDistrict} />
          )}
        </div>
        <label style={{ marginTop: 10 }}><span>Search booking ID, name or mobile</span><input value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {rows.error && <p className="hint err">Could not load. Please try again.</p>}
      {items === null && !rows.error && <ListSkeleton />}
      {items?.length === 0 && <p className="hint">No bookings found.</p>}
      {items?.map((b) => (
        <div className="card" key={b.ref}>
          <Row label={`${b.ref} · ${b.district ?? "No district"}`} value={<><BookingDot status={b.status} />{STATUS_LABEL[b.status] ?? b.status}</>} />
          <Row label={b.start_date + " " + b.start_time.slice(0, 5)} value={"₹" + (b.final_total ?? b.total)} />
          <Row label={b.name + " · " + b.mobile} value={b.drivers?.name ?? "No driver"} />
          <Row label={b.pickup} value={b.drop_location} />
          <Link className="btn alt" href={`/admin/booking/${b.ref}`}>Open</Link>
        </div>
      ))}
      <ListEnd list={rows} />
    </>
  );
}

export default function AdminBookings() {
  return <AdminGuard>{(me) => <List me={me} />}</AdminGuard>;
}
