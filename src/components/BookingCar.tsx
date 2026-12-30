"use client";

import { useState } from "react";
import { useApp } from "./AppProvider";
import CarPicker from "./CarPicker";

type Gear = "Manual" | "Automatic";

/** The car of a booking. Not asked while booking: it can be added here until the trip starts. */
export default function BookingCar({ refId, token, car, gear, onSaved }: { refId: string; token: string; car: string; gear: Gear; onSaved: () => Promise<unknown> }) {
  const { tr } = useApp();
  const { t } = tr;
  const [editing, setEditing] = useState(false);
  const [pick, setPick] = useState(car);
  const [kind, setKind] = useState<Gear>(gear);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false);
  const save = async () => {
    setBusy(true);
    setFail(false);
    try {
      const r = await fetch(`/api/bookings/${refId}/car`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ car: pick, gear: kind, token }) });
      if (!r.ok) throw new Error();
      await onSaved();
      setEditing(false);
    } catch {
      setFail(true);
    } finally {
      setBusy(false);
    }
  };
  // once saved it looks like the car line on the review screen, with a small Change button
  if (car && !editing) {
    return (
      <div className="card rvline">
        <i aria-hidden="true">🚗</i>
        <div>
          <b>{car}</b>
          <small>{t(gear === "Manual" ? "manual" : "auto")}</small>
        </div>
        <button className="rvedit" type="button" onClick={() => { setPick(car); setKind(gear); setEditing(true); }}>{t("carChange")}</button>
      </div>
    );
  }
  return (
    <div className="card">
      <h2>{t("car")}</h2>
          {!car && <p className="hint" style={{ marginTop: 0 }}>{t("carLater")}</p>}
          <CarPicker value={pick} onChange={setPick} />
          {pick && (
            <>
              <div className="chips">
                {(["Manual", "Automatic"] as const).map((x) => (
                  <button key={x} type="button" aria-pressed={kind === x} onClick={() => setKind(x)}>{t(x === "Manual" ? "manual" : "auto")}</button>
                ))}
              </div>
              <button className="btn full" type="button" disabled={busy} onClick={save}>{busy ? t("pleaseWait") : t("carSave")}</button>
            </>
          )}
          {fail && <p className="hint err">{t("sendErr")}</p>}
    </div>
  );
}
