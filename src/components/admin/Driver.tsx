"use client";

import { useCallback, useEffect, useState } from "react";
import type { Summary } from "@/lib/rating";
import { Row } from "../ui";
import { AdminGuard, call, STATUS_LABEL, when } from "./common";
import { PageLoader } from "@/components/Loader";
import DocPhoto from "./DocPhoto";

type Dr = Record<string, any>;
interface Commission { due: number; trips: number; blocked: boolean; canReceive: boolean; payments: { amount: number; discount?: number; note: string | null; created_at: string }[] }

function CommissionCard({ id, c, done }: { id: string; c: Commission; done: () => void }) {
  const [amount, setAmount] = useState<string | null>(null); // null = everything that is pending
  const [disc, setDisc] = useState("");
  const [method, setMethod] = useState<"Cash" | "GPay">("Cash");
  const [reference, setReference] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(false); // waiting for the admin's yes
  const off = Number(disc) || 0;
  const got = amount === null ? Math.max(0, c.due - off) : Number(amount) || 0;
  const after = c.due - got - off;
  const valid = got + off > 0 && after >= 0;
  const note = method === "GPay" && reference.trim() ? `GPay ${reference.trim()}` : method;
  const receive = async () => {
    setAsk(false);
    setBusy(true);
    const r = await call<{ error?: string }>(`/api/admin/drivers/${id}/commission`, { amount: got, discount: off, note });
    setMsg(
      r.ok ? "✅ Payment saved."
        : r.data.error === "DISCOUNT_NEEDS_SQL" ? "Not saved. Discount needs a one-time database update (SQL). Clear the discount and record again, or run the SQL first."
        : "Not saved: " + (r.data.error ?? r.status),
    );
    if (r.ok) { setAmount(null); setDisc(""); setReference(""); done(); }
    setBusy(false);
  };
  const digits = (v: string) => v.replace(/\D/g, "");
  return (
    <div className="card cmform">
      <h2>Commission pending</h2>
      <p className="big">₹{c.due}</p>
      {c.blocked && <p className="hint err">Limit reached. New trips are not given to this driver.</p>}
      {c.canReceive && c.due > 0 && (
        <>
          <h2 className="sect">Receive payment</h2>
          <div className="chips">
            {(["Cash", "GPay"] as const).map((m) => <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}>{m}</button>)}
          </div>
          <label><span>Amount received (₹)</span><input inputMode="numeric" value={amount ?? String(got)} onChange={(e) => setAmount(digits(e.target.value))} /></label>
          <label><span>Discount, optional (₹)</span><input inputMode="numeric" value={disc} onChange={(e) => setDisc(digits(e.target.value))} /></label>
          {method === "GPay" && <label><span>GPay reference, optional</span><input value={reference} maxLength={60} onChange={(e) => setReference(e.target.value)} /></label>}
          {after < 0 ? <p className="hint err">This is more than the pending ₹{c.due}.</p> : <Row label="Pending after this" value={`₹${after}`} />}
          <button className="btn" type="button" disabled={busy || !valid} onClick={() => setAsk(true)}>Record ₹{got} payment</button>
        </>
      )}
      {msg && <p className={msg.startsWith("✅") ? "hint ok" : "hint err"} role="status">{msg}</p>}
      {c.payments.length > 0 && <h2 className="sect">Last payments</h2>}
      {c.payments.slice(0, 5).map((p, i) => (
        <Row key={i} label={`${when(p.created_at)}${p.note ? ` · ${p.note}` : ""}`} value={`₹${p.amount}${p.discount ? ` + ₹${p.discount} off` : ""}`} />
      ))}
      {ask && (
        <div className="busy done" role="alertdialog" aria-modal="true" aria-label="Confirm payment" onKeyDown={(e) => e.key === "Escape" && setAsk(false)}>
          <div>
            <span className="okmark warn" aria-hidden="true">₹</span>
            <b>{after > 0 ? "Record part payment?" : "Record full payment?"}</b>
            <div style={{ textAlign: "left", width: "100%" }}>
              <Row label="Pending now" value={`₹${c.due}`} />
              <Row label={`Received (${method})`} value={`₹${got}`} />
              {off > 0 && <Row label="Discount" value={`₹${off}`} />}
              <Row label="Pending after this" value={`₹${after}`} />
              {reference.trim() && method === "GPay" && <Row label="Reference" value={reference.trim()} />}
            </div>
            <p className="hint">Check the money has reached you. The driver is told, and this cannot be undone here.</p>
            <button className="btn" type="button" onClick={receive}>Yes, record ₹{got}</button>
            <button className="btn alt" type="button" autoFocus onClick={() => setAsk(false)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

function View({ id }: { id: string }) {
  const [d, setD] = useState<{ driver: Dr; has: Record<string, boolean>; canViewDocs: boolean; summary: Summary; tripsCompleted: number; commission: Commission } | null>(null);
  const [fail, setFail] = useState(false);
  const [asking, setAsking] = useState<"" | "rejected" | "suspended" | "needs_update" | "hold">("");
  const [notes, setNotes] = useState<{ message: string; created_at: string }[]>([]);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState("");
  const [docs, setDocs] = useState(false);

  const load = useCallback(async () => {
    const r = await call<any>(`/api/admin/drivers/${id}`);
    if (r.ok) setD(r.data);
    else setFail(true);
  }, [id]);
  const loadNotes = useCallback(async () => {
    const r = await call<{ notes: { message: string; created_at: string }[] }>(`/api/admin/drivers/${id}/note`);
    if (r.ok) setNotes(r.data.notes);
  }, [id]);
  useEffect(() => { load(); loadNotes(); }, [load, loadNotes]);

  if (fail) return <div className="card"><p className="hint err">Driver not found.</p></div>;
  if (!d) return <PageLoader />;
  const x = d.driver;

  const set = async (status: string, why?: string) => {
    setMsg("");
    const r = await call<{ error?: string; releasedBookings?: number }>(`/api/admin/drivers/${id}/status`, { status, reason: why });
    if (!r.ok) setMsg(r.data.error === "TRIP_IN_PROGRESS" ? "This driver is on a trip now. Try again after it is finished." : r.data.error === "LICENCE_USED" ? "Not approved. Another driver account has the same licence number." : "Could not update: " + (r.data.error ?? r.status));
    else if (r.data.releasedBookings) setMsg(`${r.data.releasedBookings} assigned booking(s) went back to New. Please assign them again.`);
    setAsking("");
    setReason("");
    load();
    loadNotes();
  };
  const sendNote = async () => {
    const r = await call<{ error?: string }>(`/api/admin/drivers/${id}/note`, { message: note });
    if (r.ok) { setNote(""); setMsg("Message sent to the driver."); loadNotes(); } else setMsg("Could not send: " + (r.data.error ?? r.status));
  };
  const expired = x.licence_expiry && x.licence_expiry <= new Date().toISOString().slice(0, 10);
  const status: string = x.status;

  return (
    <>
      <div className="card">
        <h2>{x.name} · {STATUS_LABEL[status]}</h2>
        {x.rejected_reason && <p className="hint err">Reason: {x.rejected_reason}</p>}
        <Row label="Mobile" value={x.mobile} />
        <Row label="Emergency contact" value={x.emergency_mobile ?? "-"} />
        <Row label="Date of birth" value={x.dob ?? "-"} />
        <Row label="Gender" value={x.gender ?? "-"} />
        <Row label="Address" value={x.address ?? "-"} />
        <Row label="District / city" value={[x.district, x.city, x.pincode].filter(Boolean).join(", ")} />
        <Row label="Experience" value={x.experience_years != null ? `${x.experience_years} years${x.hill_experienced ? ", hill" : ""}` : "-"} />
        <Row label="Languages" value={(x.languages ?? []).join(", ") || "-"} />
        <Row label="Cars" value={(x.gears ?? []).join(", ") || "-"} />
      </div>
      <div className="card">
        <h2>Licence and ID</h2>
        <Row label="Licence number" value={x.licence_no ?? "-"} />
        <Row label="Licence valid until" value={(x.licence_expiry ?? "-") + (expired ? " (EXPIRED)" : "")} />
        <Row label="Aadhaar (last 4)" value={x.aadhaar_last4 ?? "-"} />
        {d.canViewDocs ? (
          !docs ? (
            <button className="btn alt" type="button" onClick={() => setDocs(true)}>Show photos and documents (this is logged)</button>
          ) : (
            (["photo", "licence", "aadhaar"] as const).map((k) =>
              d.has[k] ? (
                <div key={k}>
                  <p className="hint" style={{ margin: "8px 0 0" }}>{k === "photo" ? "Driver photo" : k === "licence" ? "Driving licence" : "Aadhaar (uploaded earlier)"}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <DocPhoto label={k === "photo" ? "Driver photo" : k === "licence" ? "Driving licence" : "Aadhaar"} src={`/api/admin/drivers/${id}/doc/${k}`} />
                </div>
              ) : null,
            )
          )
        ) : (
          <p className="hint">You do not have permission to open documents.</p>
        )}
      </div>
      <div className="card">
        <h2>Track record</h2>
        <Row label="Trips completed" value={String(d.tripsCompleted)} />
        <Row label="Average rating" value={d.summary.avg ? `${d.summary.avg.overall} ★ (${d.summary.count})` : "No ratings yet"} />
        {d.summary.avg && <Row label="Safe driving / behaviour" value={`${d.summary.avg.safety} / ${d.summary.avg.behaviour}`} />}
      </div>

      <CommissionCard id={id} c={d.commission} done={load} />

      <div className="card">
        {!asking && (status === "pending" || status === "needs_update") && (
          <>
            <button className="btn" type="button" onClick={() => set("approved")}>Approve</button>
            {status === "pending" && <button className="btn alt" type="button" onClick={() => setAsking("needs_update")}>Ask to update details</button>}
            <button className="btn alt" type="button" onClick={() => setAsking("rejected")}>Reject</button>
          </>
        )}
        {!asking && status === "approved" && (
          <>
            <button className="btn alt" type="button" onClick={() => setAsking("needs_update")}>Ask to update details</button>
            <button className="btn alt" type="button" onClick={() => setAsking("hold")}>Put on hold</button>
            <button className="btn danger" type="button" onClick={() => setAsking("suspended")}>Suspend this driver</button>
          </>
        )}
        {!asking && (status === "pending" || status === "suspended" || status === "needs_update") && <button className="btn alt" type="button" onClick={() => setAsking("hold")}>Put on hold</button>}
        {!asking && (status === "suspended" || status === "rejected" || status === "hold") && <button className="btn" type="button" onClick={() => set("approved")}>Approve again</button>}
        {asking && (
          <>
            <label>
              <span>{asking === "hold" ? "Message to the driver (why they are on hold)" : asking === "suspended" ? "Reason for suspending (the driver will see it)" : asking === "needs_update" ? "What should the driver correct? (the driver will see it)" : "Reason for rejecting (the driver will see it)"}</span>
              <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
            </label>
            {(asking === "suspended" || asking === "hold") && <p className="hint">Trips not yet started go back to New so you can assign another driver. A trip already in progress is not touched.</p>}
            <button className="btn danger" type="button" disabled={reason.trim().length < 3} onClick={() => set(asking, reason)}>Confirm</button>
            <button className="btn alt" type="button" onClick={() => setAsking("")}>Back</button>
          </>
        )}
      </div>
      <div className="card">
        <h2>Feedback to the driver</h2>
        <p className="hint">The driver sees this in the app. It does not change their status.</p>
        <label><span>Message</span><input value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></label>
        <button className="btn alt" type="button" disabled={note.trim().length < 3} onClick={sendNote}>Send message</button>
        {notes.map((n, i) => <p key={i} className="hint" style={{ margin: "6px 0" }}>{when(n.created_at)}: {n.message}</p>)}
      </div>
      {msg && <p className="hint err">{msg}</p>}
    </>
  );
}

export default function AdminDriver({ id }: { id: string }) {
  return <AdminGuard>{() => <View id={id} />}</AdminGuard>;
}
