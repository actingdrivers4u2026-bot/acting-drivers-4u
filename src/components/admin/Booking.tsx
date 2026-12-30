"use client";

import { useCallback, useEffect, useState } from "react";
import type { Line } from "@/lib/pricing/engine";
import { useApp } from "../AppProvider";
import { Breakup, DutyDot, Row } from "../ui";
import { customerMessage, driverMessage, waLink, type WaLang } from "@/lib/waMessages";
import { FLAG_AT } from "@/lib/cancelWatch";
import { customerWaUrl } from "@/lib/render";
import { contactHours } from "@/lib/cancelWatch";
import { AdminGuard, call, fmtMs, STATUS_LABEL, when } from "./common";
import { PageLoader } from "@/components/Loader";

interface Driver {
  duty: "trip" | "upcoming" | null;
  id: number; name: string; mobile: string; district: string | null; city: string | null; is_woman: boolean; hill_experienced: boolean;
  experience_years: number | null; conflict: { ref: string; status: string; reason: "ongoing" | "overlap" } | null;
  requested?: boolean;
  cancels: { count: number; asked: number } | null;
  about: { rating: number | null; trips: number; cancelPct: number };
  dues: { due: number; trips: number; blocked: boolean };
  licenceExpired?: boolean; licence_expiry?: string | null; near: { level: "distance" | "pincode" | "city" | "district" | "other"; km: number | null }; fit: { district: boolean; woman: boolean; hill: boolean; gear: boolean };
}
interface Detail {
  requested: { id: number; name: string; available: boolean; why: string } | null;
  booking: {
    ref: string; status: string; kind: string; tripType: string; pref: string; district: string | null; date: string; time: string; endDate: string | null; hours: number | null;
    from: string; to: string; customer: { name: string; mobile: string }; rider: { name: string; mobile: string } | null; car: string; gear: string; vehicleNo: string | null; papersAt: string | null; insuranceExpiry: string | null; insurer: string | null; policyNo: string | null; insuredAt: string | null; total: number; cancelReason: string | null;
    driver: { id: number; name: string; mobile: string } | null;
    quote?: { returnTime?: string; lines?: Line[] };
    live: { state: string; startedAt: string | null; elapsedMs: number; serverNow: number; final: { total: number; lines: unknown[]; paid: boolean; paidMethod: string | null } | null };
  };
  events: { type: string; at: string }[];
  rating: Record<string, number | string | boolean | null> | null;
  drivers: Driver[];
  totalDrivers?: number;
}

function View({ refId }: { refId: string }) {
  const { cfg } = useApp();
  const [d, setD] = useState<Detail | null>(null);
  const [msg, setMsg] = useState("");
  const [fail, setFail] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [removing, setRemoving] = useState(false);
  // a choice that needs a yes first: a man for a woman-driver request, or a driver past the commission limit
  const [ask, setAsk] = useState<{ id: number; name: string; due: number; man: boolean } | null>(null);
  const [justAssigned, setJustAssigned] = useState(false);
  const [waLang, setWaLang] = useState<WaLang>("en");
  const [otherNo, setOtherNo] = useState("");

  const load = useCallback(async () => {
    const r = await call<Detail>(`/api/admin/bookings/${refId}`);
    if (r.ok) setD(r.data);
    else setFail(true);
  }, [refId]);
  useEffect(() => { load(); }, [load]);

  if (fail) return <div className="card"><p className="hint err">Booking not found.</p></div>;
  if (!d) return <PageLoader />;
  const b = d.booking;

  const assign = async (driverId: number, override = false, manOk = false) => {
    setMsg("");
    const r = await call<{ error?: string; driver?: { name: string; mobile: string } }>(`/api/admin/bookings/${refId}/assign`, { driverId, override, manOk });
    if (r.ok && r.data.driver) setJustAssigned(true);
    else setMsg("Could not assign: " + (r.data.error ?? r.status));
    load();
  };
  const removeDriver = async () => {
    setRemoving(false);
    setMsg("");
    const r = await call<{ error?: string }>(`/api/admin/bookings/${refId}/assign`, { remove: true });
    if (r.ok) setJustAssigned(false);
    else setMsg("Could not remove: " + (r.data.error ?? r.status));
    load();
  };
  const cancel = async () => {
    const r = await call<{ error?: string }>(`/api/admin/bookings/${refId}/cancel`, { reason });
    if (r.ok) { setCancelling(false); setReason(""); } else setMsg("Could not cancel: " + (r.data.error ?? r.status));
    load();
  };
  // Messages are built from the booking as it is now, so they are right after a driver change too.
  const waBooking = b.driver
    ? { ref: b.ref, kind: b.kind, tripType: b.tripType, date: b.date, time: b.time, endDate: b.endDate, returnTime: b.quote?.returnTime, hours: b.hours, from: b.from, to: b.to, car: b.car, gear: b.gear, total: b.total, customer: b.customer, rider: b.rider, driver: b.driver, contactHours: contactHours(cfg.trip) }
    : null;
  const appUrl = typeof window !== "undefined" ? window.location.origin : "";
  const cc = cfg.business.countryCode;
  const open = b.status === "new" || b.status === "assigned";
  const womanFree = d.drivers.some((x) => x.fit.woman && !x.conflict && !x.licenceExpired && !x.dues.blocked);
  // Empty = WhatsApp asks who to send to. A half typed number must not open anything.
  const otherOk = otherNo === "" || /^[6-9]\d{9}$/.test(otherNo);

  return (
    <>
      <div className="card">
        <h2>{b.ref} · {STATUS_LABEL[b.status]}</h2>
        <Row label="District" value={b.district ?? "-"} />
        <Row label="Type" value={`${b.kind}, ${b.tripType}, ${b.pref === "Woman" ? "woman driver" : "any driver"}`} />
        <Row label="When" value={b.date + (b.endDate && b.endDate !== b.date ? " to " + b.endDate : "") + " " + b.time} />
        {b.quote?.returnTime && <Row label="Return (approx)" value={(b.endDate ?? b.date) + " " + b.quote.returnTime} />}
        <Row label="Pickup" value={b.from} />
        <Row label={b.tripType === "Round" ? "Destination" : "Drop"} value={b.to} />
        <Row label="Customer" value={b.customer.name} />
        <a className="btn alt" href={`tel:+91${b.customer.mobile}`}>{b.customer.mobile}</a>
        {b.rider && (
          <>
            <Row label="Travelling (booked for them)" value={b.rider.name} />
            <a className="btn alt" href={`tel:+91${b.rider.mobile}`}>{b.rider.mobile}</a>
          </>
        )}
        <Row label="Car" value={`${b.car}, ${b.gear}`} />
        {b.vehicleNo && <Row label="Vehicle number" value={b.vehicleNo} />}
        {b.papersAt && <Row label="RC and insurance" value={"Driver checked, " + when(b.papersAt)} />}
        {b.insurer && <Row label="Insurance company" value={b.insurer} />}
        {b.policyNo && <Row label="Policy number" value={b.policyNo} />}
        {b.insuranceExpiry && <Row label="Insurance valid until" value={b.insuranceExpiry} />}
        <Row label="Car insurance" value={b.insuredAt ? "Customer confirmed, " + when(b.insuredAt) : "Not recorded"} />
        {b.quote?.lines ? <Breakup lines={b.quote.lines} total={b.total} totalKey="approx" /> : <Row label="Estimate" value={"₹" + b.total} />}
        {b.cancelReason && <Row label="Cancelled" value={b.cancelReason} />}
        {b.driver && <Row label="Driver" value={`${b.driver.name} · ${b.driver.mobile}`} />}
        {b.driver && b.status === "assigned" && (
          <>
            <button className="btn alt" type="button" onClick={() => document.getElementById("pick-driver")?.scrollIntoView({ behavior: "smooth" })}>Change driver</button>
            <button className="btn danger" type="button" onClick={() => setRemoving(true)}>Remove driver</button>
          </>
        )}
      </div>

      {removing && b.driver && (
        <div className="busy done" role="alertdialog" aria-modal="true" aria-label="Remove driver" onKeyDown={(e) => e.key === "Escape" && setRemoving(false)}>
          <div>
            <span className="okmark warn" aria-hidden="true">!</span>
            <b>Remove driver?</b>
            <p className="refchip">{b.driver.mobile}<strong>{b.driver.name}</strong></p>
            <p className="hint">{b.ref} goes back to New, and the driver is told. Call the customer if a new driver will take time.</p>
            <button className="btn danger" type="button" onClick={removeDriver}>Yes, remove</button>
            <button className="btn alt" type="button" autoFocus onClick={() => setRemoving(false)}>Keep driver</button>
          </div>
        </div>
      )}

      {ask && (
        <div className="busy done" role="alertdialog" aria-modal="true" aria-label="Confirm assigning" onKeyDown={(e) => e.key === "Escape" && setAsk(null)}>
          <div>
            <span className="okmark warn" aria-hidden="true">!</span>
            <b>{ask.man ? "Assign a man driver?" : "Commission limit reached"}</b>
            {ask.man && <p className="hint">The customer asked for a woman driver and none is free. Call the customer first, and assign {ask.name} only if they agree.</p>}
            {ask.due > 0 && <p className="hint">{ask.name} has not paid ₹{ask.due} commission.<br />The limit is reached.<br />Assign the trip anyway?</p>}
            <button className="btn" type="button" onClick={() => { const c = ask; setAsk(null); void assign(c.id, !!c.due, c.man); }}>{ask.man ? "Customer agreed, assign" : "Yes, assign"}</button>
            <button className="btn alt" type="button" autoFocus onClick={() => setAsk(null)}>Cancel</button>
          </div>
        </div>
      )}

      {waBooking && (b.status === "assigned" || b.status === "ongoing") && (
        <div className="card">
          <h2>{justAssigned ? "✅ Driver assigned. Send the details" : "Send details on WhatsApp"}</h2>
          <p className="hint">WhatsApp opens with the full details ready. Check it and press Send.</p>
          <div className="chips">
            <button type="button" aria-pressed={waLang === "en"} onClick={() => setWaLang("en")}>English</button>
            <button type="button" aria-pressed={waLang === "ta"} onClick={() => setWaLang("ta")}>தமிழ்</button>
          </div>
          <a className="btn" href={waLink(cc, b.customer.mobile, customerMessage(waLang, waBooking, appUrl))} target="_blank" rel="noopener noreferrer">
            Send to customer: {b.customer.name}
          </a>
          <a className="btn" href={waLink(cc, waBooking.driver.mobile, driverMessage(waLang, waBooking, appUrl))} target="_blank" rel="noopener noreferrer">
            Send to driver: {waBooking.driver.name}
          </a>

          <label style={{ marginTop: 16 }}>
            <span>Send to another number (10 digits)</span>
            <input type="tel" inputMode="numeric" maxLength={10} value={otherNo} onChange={(e) => setOtherNo(e.target.value.replace(/\D/g, ""))} />
          </label>
          <p className={otherOk ? "hint" : "hint err"}>{otherOk ? "Leave it empty to choose the contact inside WhatsApp." : "Enter the full 10-digit mobile number."}</p>
          {otherOk && (
            <>
              <a className="btn alt" href={customerWaUrl(cfg, customerMessage(waLang, waBooking, appUrl), otherNo)} target="_blank" rel="noopener noreferrer">
                Send customer message
              </a>
              <a className="btn alt" href={customerWaUrl(cfg, driverMessage(waLang, waBooking, appUrl), otherNo)} target="_blank" rel="noopener noreferrer">
                Send driver message
              </a>
            </>
          )}
        </div>
      )}

      {open && (
        <div className="card" id="pick-driver">
          <h2>{b.status === "assigned" ? "Change driver" : "Assign a driver"}</h2>
          {d.requested && (
            <p className={d.requested.available ? "hint" : "hint err"}>
              ⭐ Customer asked for <b>{d.requested.name}</b> (driven them before).{" "}
              {d.requested.available ? "Free at that time." : `Cannot be assigned: ${d.requested.why}. Pick another driver and tell the customer.`}
              {d.requested.available && d.requested.id !== b.driver?.id && (
                <button className="btn" type="button" onClick={() => assign(d.requested!.id)}>Assign {d.requested.name} (asked by customer)</button>
              )}
            </p>
          )}
          <p className="hint">Best first: free, matching, near, then rating, few cancellations and a fair share of trips. Green = matches this booking.</p>
          {b.driver && d.drivers.every((x) => x.id === b.driver?.id) && (
            <p className="hint err">There is no other approved driver to change to. Approve one on the Drivers page.</p>
          )}
          {d.drivers.every((x) => x.conflict || x.id === b.driver?.id) && (
            <p className="hint err">No free driver for this time. Ask the customer to change the time, or cancel below.</p>
          )}
          {(d.totalDrivers ?? 0) > d.drivers.length && <p className="hint">Showing the best {d.drivers.length} of {d.totalDrivers} approved drivers, nearest first.</p>}
          {d.drivers.map((x) => (
            <div key={x.id} style={{ marginBottom: 14 }}>
              <Row label={x.name + (x.id === b.driver?.id ? " (current)" : "")} value={x.mobile} />
              <DutyDot duty={x.duty} />
              <p className="hint" style={{ margin: "0 0 6px" }}>{[x.district, x.city].filter(Boolean).join(", ")}{x.experience_years != null ? ` · ${x.experience_years} yrs` : ""}</p>
              <p className="hint" style={{ margin: "0 0 6px" }}>
                {x.about.rating === null ? "No rating yet" : `⭐ ${x.about.rating}`} · {x.about.trips ? `${x.about.trips} trips` : "New driver"}{x.about.cancelPct ? ` · ${x.about.cancelPct}% cancel` : ""}
              </p>
              {x.dues.due > 0 && (
                <p className={x.dues.blocked ? "hint err" : "hint"} style={{ margin: "0 0 6px" }}>
                  Commission due ₹{x.dues.due} ({x.dues.trips} trip{x.dues.trips === 1 ? "" : "s"}){x.dues.blocked && <><br />Limit reached.</>}
                </p>
              )}
              {x.requested && <span className="badge">⭐ Asked by customer</span>}
              <span className={x.near.level === "other" ? "badge no" : "badge"}>
                {x.near.level === "distance" ? `${x.near.km} km away` : x.near.level === "pincode" ? "Same pincode" : x.near.level === "city" ? "Same city" : x.near.level === "district" ? "Same district" : "Far (other district)"}
              </span>
              <span className={x.fit.woman ? "badge" : "badge no"}>{b.pref === "Woman" ? "Woman driver" : "Driver type"}</span>
              <span className={x.fit.hill ? "badge" : "badge no"}>{b.kind === "Hill" ? "Hill experience" : "Hill"}</span>
              <span className={x.fit.gear ? "badge" : "badge no"}>{b.gear}</span>
              {x.cancels && (x.cancels.count >= FLAG_AT || x.cancels.asked > 0) && (
                <p className="hint err" style={{ margin: "4px 0" }}>
                  ⚠️ {x.cancels.count} trip(s) cancelled after assigning.{x.cancels.asked ? " A customer said this driver asked them to cancel." : ""}
                </p>
              )}
              {x.conflict && (
                <p className="hint err" style={{ margin: "4px 0" }}>
                  {x.conflict.reason === "ongoing" ? `On a trip now (${x.conflict.ref}).` : `Already has booking ${x.conflict.ref} at that time.`}<br />Cannot be assigned.
                </p>
              )}
              {x.licenceExpired && <p className="hint err" style={{ margin: "4px 0" }}>Driving licence expired{x.licence_expiry ? ` (valid until ${x.licence_expiry})` : ""}.<br />Cannot be assigned.</p>}
              {!x.fit.woman && <p className="hint err" style={{ margin: "4px 0" }}>Customer asked for a woman driver.<br />{womanFree ? "A woman driver is free." : "No woman driver is free."}</p>}
              <button
                className="btn alt" type="button"
                // a man can be picked for a woman-driver request only when no woman is free
                disabled={x.id === b.driver?.id || !!x.conflict || !!x.licenceExpired || (!x.fit.woman && womanFree)}
                onClick={() => (x.fit.woman && !x.dues.blocked ? void assign(x.id) : setAsk({ id: x.id, name: x.name, due: x.dues.blocked ? x.dues.due : 0, man: !x.fit.woman }))}
              >
                Assign {x.name}
              </button>
            </div>
          ))}
        </div>
      )}

      {b.live.state === "running" && (
        <div className="card">
          <h2>Trip running</h2>
          <Row label="Started" value={b.live.startedAt ? when(b.live.startedAt) : "-"} />
          <Row label="Driving time so far" value={fmtMs(b.live.elapsedMs)} />
          <p className="hint">Refresh the page to see the latest time.</p>
        </div>
      )}
      {b.live.final && (
        <div className="card">
          <h2>Final bill</h2>
          <Breakup lines={b.live.final.lines as Line[]} total={b.live.final.total} totalKey="finalTotal" />
          <p className="hint">{b.live.final.paid ? `Driver marked paid: ${b.live.final.paidMethod}` : "Not marked as paid yet"}</p>
        </div>
      )}
      {d.events.length > 0 && (
        <div className="card">
          <h2>Trip timeline</h2>
          {d.events.map((e, i) => <Row key={i} label={e.type} value={when(e.at)} />)}
        </div>
      )}
      {d.rating && (
        <div className="card">
          <h2>Customer rating</h2>
          {(["safety", "punctuality", "behaviour", "car_care", "overall"] as const).map((k) => <Row key={k} label={k.replace("_", " ")} value={`${d.rating![k]} ★`} />)}
          {d.rating.comment && <p className="hint">“{d.rating.comment}”</p>}
        </div>
      )}

      {open && (
        <div className="card">
          {!cancelling ? (
            <button className="btn alt" type="button" onClick={() => setCancelling(true)}>Cancel this booking</button>
          ) : (
            <>
              <div className="chips">
                {["No driver available", "Customer asked to cancel", "Could not reach the customer"].map((r) => (
                  <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)}>{r}</button>
                ))}
              </div>
              <label><span>Reason (the customer will see it)</span><input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={120} /></label>
              <button className="btn danger" type="button" disabled={reason.trim().length < 3} onClick={cancel}>Confirm cancel, no fee</button>
              <button className="btn alt" type="button" onClick={() => setCancelling(false)}>Keep booking</button>
            </>
          )}
        </div>
      )}
      {msg && <p className="hint err">{msg}</p>}
    </>
  );
}

export default function AdminBooking({ refId }: { refId: string }) {
  return <AdminGuard>{() => <View refId={refId} />}</AdminGuard>;
}
