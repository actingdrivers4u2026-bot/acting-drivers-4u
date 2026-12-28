"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Line } from "@/lib/pricing/engine";
import { kindKey } from "@/lib/render";
import { useApp } from "./AppProvider";
import { Breakup, Row } from "./ui";
import { hms, useTicker, type TripLive } from "./useTicker";
import { ShowQr } from "./DriverQr";
import { vehicleNo } from "@/lib/vehicle";
import { BusyOverlay, PageLoader } from "@/components/Loader";

interface View {
  ref: string;
  status: string;
  kind: "Hourly" | "Day" | "Hill";
  tripType: "Round" | "Single";
  date: string;
  time: string;
  endDate: string | null;
  from: string;
  to: string;
  car: string;
  gear: string;
  vehicleNo: string | null;
  customer: { name: string; mobile: string | null };
  total: number;
  canStartAt: string;
  today: string;
  trip: TripLive;
}

export default function DriverTrip({ refId }: { refId: string }) {
  const { tr, user, lang } = useApp();
  const { t } = tr;
  const [v, setV] = useState<View | null>(null);
  const [fail, setFail] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [bus, setBus] = useState("");
  const [extra, setExtra] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [papers, setPapers] = useState(false);
  const [expiry, setExpiry] = useState("");
  const [insurer, setInsurer] = useState("");
  const [policy, setPolicy] = useState("");
  const tk = useTicker(v?.trip ?? null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/driver/trips/${refId}`, { cache: "no-store" });
      if (!r.ok) return setFail(true);
      setV(await r.json());
    } catch {
      /* keep what is on screen */
    }
  }, [refId]);

  useEffect(() => {
    if (!user) return;
    load();
    const tick = () => { if (!document.hidden) load(); };
    const id = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [user, load]);

  // Recorded files in public/voice/<language>.m4a; English if that language has none yet.
  const playSafety = () => {
    const play = (l: string) => new Audio(`/voice/${l}.m4a`).play();
    play(lang).catch(() => play("en").catch(() => {}));
  };

  const act = async (action: string, body?: object) => {
    if (busy) return;
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`/api/driver/trips/${refId}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      if (r.status === 409) {
        const d = await r.json().catch(() => ({}));
        setMsg(d.error === "TOO_EARLY" ? t("tripTooEarly", { time: tr.time(new Date(d.canStartAt).toTimeString().slice(0, 5)) }) : t("tripStale"));
      } else if (!r.ok) setMsg(t("tripErr"));
      else {
        setFinishing(false);
        if (action === "start") playSafety();
      }
      await load();
    } catch {
      setMsg(t("tripErr"));
    } finally {
      setBusy(false);
    }
  };

  if (user === undefined) return <PageLoader />;
  if (user === null) return <div className="wrap"><div className="card"><Link className="btn" href={`/login?next=/driver/trip/${refId}`}>{t("loginBtn")}</Link></div></div>;
  if (fail) return <div className="wrap"><div className="card"><p className="hint err">{t("bkNotFound")}</p><Link className="btn alt" href="/driver">{t("tripBack")}</Link></div></div>;
  if (!v) return <PageLoader />;

  const st = v.trip.state;
  const early = Date.now() < Date.parse(v.canStartAt);
  const multi = v.kind !== "Hourly";
  const final = v.trip.final;
  const expired = !!expiry && expiry < v.today;

  return (
    <div className="wrap">
      <BusyOverlay show={busy} />
      <div className="card">
        <h2>{v.ref} · {t(kindKey(v.kind))}</h2>
        <Row label={t("date")} value={tr.date(v.date) + (v.endDate && v.endDate !== v.date ? " - " + tr.date(v.endDate) : "") + ", " + tr.time(v.time)} />
        <Row label={t("pickup")} value={v.from} />
        <Row label={t("drop")} value={v.to} />
        <Row label={t("ttype")} value={t(v.tripType === "Round" ? "round" : "single")} />
        <Row label={t("car")} value={`${v.car}, ${t(v.gear === "Manual" ? "manual" : "auto")}`} />
        {v.vehicleNo && <Row label={t("vehNo")} value={v.vehicleNo} />}
        <Row label={t("drvCustomer")} value={v.customer.name} />
        {v.status === "cancelled" ? (
          <p className="hint err">{t("statusCancelled")}</p>
        ) : v.customer.mobile ? (
          <a className="btn alt" href={`tel:+91${v.customer.mobile}`}>{v.customer.mobile}</a>
        ) : (
          v.status === "assigned" && <p className="hint">{t("drvNumberLater")}</p>
        )}
      </div>

      {(st === "running" || st === "paused") && (
        <div className="card">
          <h2>{t(st === "paused" ? "tripPaused" : "tripRunning")}</h2>
          <p className={st === "paused" ? "timer pause" : "timer"}>{hms(tk.elapsed)}</p>
          <Row label={t("tripPausedTime")} value={hms(tk.paused)} />
          {!finishing && (
            <>
              <p className="hint">{t("tripVoice")}</p>
              <button className="btn alt" type="button" onClick={playSafety}>🔊 {t("tripVoicePlay")}</button>
              {st === "running" ? (
                <button className="btn alt" type="button" disabled={busy} onClick={() => act("pause")}>{t("tripPause")}</button>
              ) : (
                <button className="btn" type="button" disabled={busy} onClick={() => act("resume")}>{t("tripResume")}</button>
              )}
              <button className="btn danger" type="button" disabled={busy} onClick={() => setFinishing(true)}>{t("tripFinish")}</button>
            </>
          )}
        </div>
      )}

      {finishing && (
        <div className="card">
          <h2>{t("tripFinishAsk")}</h2>
          {v.tripType === "Single" && (
            <label><span>{t("tripBusFare")} ({tr.money(0).replace(/[\d.,]/g, "")})</span>
              <input type="number" min={0} inputMode="numeric" value={bus} onChange={(e) => setBus(e.target.value)} /></label>
          )}
          {multi && (
            <label><span>{t("tripExtraH")}</span>
              <input type="number" min={0} step={0.5} inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
          )}
          <button className="btn danger" type="button" disabled={busy} onClick={() => act("finish", { busFare: bus ? Number(bus) : undefined, extraHours: extra ? Number(extra) : undefined })}>{t("tripFinish")}</button>
          <button className="btn alt" type="button" onClick={() => setFinishing(false)}>{t("cancelKeep")}</button>
        </div>
      )}

      {st === "idle" && v.status === "assigned" && (
        <div className="card">
          {early && <p className="hint">{t("tripTooEarly", { time: tr.time(new Date(v.canStartAt).toTimeString().slice(0, 5)) })}</p>}
          <label>
            <span>{t("vehNo")}</span>
            <input value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="TN 09 AB 1234" maxLength={15} autoCapitalize="characters" autoComplete="off" />
          </label>
          {vehicle.length >= 6 && !vehicleNo(vehicle) && <p className="hint err">{t("vehErr")}</p>}
          <label>
            <span>{t("insCompany")}</span>
            <input value={insurer} maxLength={60} onChange={(e) => setInsurer(e.target.value)} />
          </label>
          <label>
            <span>{t("insPolicy")}</span>
            <input value={policy} maxLength={60} autoCapitalize="characters" autoComplete="off" onChange={(e) => setPolicy(e.target.value)} />
          </label>
          <label>
            <span>{t("insExpiry")}</span>
            <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
          </label>
          {expired && <p className="hint err">{t("insExpired")}</p>}
          <label className="chk">
            <input type="checkbox" checked={papers} onChange={(e) => setPapers(e.target.checked)} />
            <span>{t("papersOk")}</span>
          </label>
          <button className="btn" type="button" disabled={busy || early || !vehicleNo(vehicle) || !papers || expired} onClick={() => act("start", { vehicleNo: vehicle, papersChecked: papers, insuranceExpiry: expiry || undefined, insurer, policyNo: policy })}>{t("tripStart")}</button>
        </div>
      )}

      {final && (
        <div className="card">
          <h2>{t("tripBill")}</h2>
          <Breakup lines={final.lines as Line[]} total={final.total} totalKey="finalTotal" />
          <Row label={t("tripTime")} value={hms(v.trip.elapsedMs)} />
          <Row label={t("tripPausedTime")} value={hms(v.trip.pausedMs)} />
          <p className="big">{t("tripCollect", { amount: tr.money(final.total) })}</p>
          {final.paid ? (
            <p className="hint">✅ {t(final.paidMethod === "upi" ? "paidUpi" : "paidCash")}</p>
          ) : (
            <>
              <ShowQr amount={tr.money(final.total)} />
              <button className="btn alt" type="button" disabled={busy} onClick={() => act("paid", { method: "cash" })}>{t("payCash")}</button>
              <button className="btn alt" type="button" disabled={busy} onClick={() => act("paid", { method: "upi" })}>{t("payUpi")}</button>
            </>
          )}
        </div>
      )}
      {msg && <p className="hint err">{msg}</p>}
      <Link className="btn alt" href="/driver">{t("tripBack")}</Link>
    </div>
  );
}
