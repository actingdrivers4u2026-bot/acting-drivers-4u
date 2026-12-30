"use client";

import { useCallback, useEffect, useState } from "react";
import { kindKey } from "@/lib/render";
import type { Lead, Stage } from "@/lib/leads";
import { useApp } from "@/components/AppProvider";
import { ListSkeleton } from "@/components/usePaged";
import { Empty, Row } from "../ui";
import { AdminGuard, call, when } from "./common";

type Item = Lead & { mobile: string; name: string | null; joined: string | null };
const STAGE: Record<Stage, string> = { review: "Reached the review page", price: "Checked the price", form: "Opened the booking form" };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });

function List() {
  const { trEn } = useApp();
  const [items, setItems] = useState<Item[] | null>(null);
  const [fail, setFail] = useState(false);
  const [today, setToday] = useState(true);
  const load = useCallback(async () => {
    const r = await call<{ items: Item[] }>("/api/admin/leads");
    if (r.ok) setItems(r.data.items);
    else setFail(true);
  }, []);
  useEffect(() => { void load(); }, [load]);
  const called = async (mobile: string) => {
    const r = await call("/api/admin/leads", { mobile });
    if (r.ok) setItems((list) => list?.filter((x) => x.mobile !== mobile) ?? null);
  };

  if (fail) return <p className="hint err">Could not load. Please try again.</p>;
  if (!items) return <ListSkeleton />;
  const now = day(new Date().toISOString());
  const todays = items.filter((x) => day(x.at) === now);
  const shown = today ? todays : items;
  return (
    <>
      <div className="chips" style={{ marginBottom: 10 }}>
        <button type="button" aria-pressed={today} onClick={() => setToday(true)}>Today ({todays.length})</button>
        <button type="button" aria-pressed={!today} onClick={() => setToday(false)}>Last 14 days ({items.length})</button>
      </div>
      <p className="hint">Logged-in customers who looked but have not booked. They leave this list when they book, or when you mark them as called.</p>
      {shown.length === 0 && <Empty icon="📞" title="Nobody to call" text={today ? "No customer has checked without booking today." : "No customer has checked without booking."} />}
      {shown.map((x) => (
        <div className="card" key={x.mobile}>
          <Row label={x.name || "No name"} value={x.mobile} />
          <Row label={STAGE[x.stage]} value={when(x.at)} />
          {x.kind && <Row label="Trip" value={`${trEn.t(kindKey(x.kind as "Hourly"))}${x.date ? `, ${x.date}${x.time ? " " + x.time : ""}` : ""}`} />}
          {(x.from || x.to) && <Row label={x.from || "-"} value={x.to || "-"} />}
          {x.total && <Row label="Price seen" value={"₹" + x.total} />}
          <p className="hint">{x.checks} check{x.checks === 1 ? "" : "s"}{x.joined ? ` · signed up ${day(x.joined)}` : ""}</p>
          <div className="ppair">
            <a className="btn alt" href={`tel:+91${x.mobile}`}>📞 Call</a>
            <button className="btn alt" type="button" onClick={() => called(x.mobile)}>✓ Called</button>
          </div>
        </div>
      ))}
    </>
  );
}

export default function Leads() {
  return <AdminGuard superOnly>{() => <List />}</AdminGuard>;
}
