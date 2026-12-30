"use client";

import TripOverview from "./TripOverview";
import { phoneDateTime } from "./DriverTripCard";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Line } from "@/lib/pricing/engine";
import { SAFETY_TEXT, voiceOrder } from "@/lib/voice";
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
  hours: number | null;
  returnTime: string | null;
  from: string;
  to: string;
  car: string;
  gear: string;
  vehicleNo: string | null;
  customer: { name: string; mobile: string | null };
  bookedBy: { name: string; mobile: string | null } | null;
  driverLanguages: string[];
  total: number;
  /** price breakup of the estimate */
  estimate: unknown[];
  canStartAt: string;
  needsCode: boolean;
  /** the most that may be entered as return fare */
  busMax: number | null;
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
  const [code, setCode] = useState("");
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

  // Heard in the language it is shown in (the recording in public/voice, else the phone's own voice); in English when there is neither.
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const spoken = voiceOrder(lang, v?.driverLanguages ?? [])[0];
  const stopVoice = useCallback(() => {
    audio.current?.pause();
    audio.current = null;
    window.speechSynthesis?.cancel(); // missing inside the Android app
    setPlaying(false);
  }, []);
  const playSafety = async () => {
    stopVoice();
    setPlaying(true);
    const a = new Audio(`/voice/${spoken}.m4a`);
    a.onended = () => setPlaying(false);
    audio.current = a;
    try {
      return await a.play();
    } catch {
      if (audio.current !== a) return; // stopped while it was loading
    }
    const synth = window.speechSynthesis;
    const voice = synth?.getVoices().find((x) => x.lang.toLowerCase().startsWith(spoken));
    if (!synth || !voice) {
      const english = new Audio("/voice/en.m4a");
      english.onended = () => setPlaying(false);
      audio.current = english;
      return english.play().catch(() => setPlaying(false));
    }
    const say = new SpeechSynthesisUtterance(SAFETY_TEXT[spoken] ?? SAFETY_TEXT.en);
    say.voice = voice;
    say.lang = voice.lang;
    say.onend = () => setPlaying(false);
    synth.speak(say);
  };
  // some browsers list their voices only after being asked once; the voice stops when the page is left
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    return stopVoice;
  }, [stopVoice]);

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
        setMsg(d.error === "TOO_EARLY" ? t("tripTooEarly", { time: phoneDateTime(tr, d.canStartAt) }) : t("tripStale"));
      } else if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        setMsg(d.error === "BUS_TOO_HIGH" ? t("busMax", { amount: tr.money(d.max) }) : t(d.error === "WRONG_CODE" ? "startWrong" : d.error === "RATE_LIMITED" ? "startWait" : "tripErr"));
      }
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
        <div className="headrow">
          <h2>{v.ref}</h2>
          <span className={v.status === "cancelled" ? "badge no" : "badge"}>{t({ assigned: "statusAssigned", ongoing: "statusOngoing", completed: "statusCompleted", cancelled: "statusCancelled" }[v.status] ?? "statusNew")}</span>
        </div>
      </div>
      <TripOverview kind={v.kind} trip={v.tripType} from={v.from} to={v.to} date={v.date} time={v.time} hours={v.hours} endDate={v.endDate} returnTime={v.returnTime} />
      <div className="card rvline">
        <i aria-hidden="true">🚗</i>
        <div>
          <b>{v.car || t("carNone")}</b>
          <small>{[v.car && t(v.gear === "Manual" ? "manual" : "auto"), v.vehicleNo].filter(Boolean).join(" · ")}</small>
        </div>
      </div>
      <div className="card">
        <Row label={t("drvCustomer")} value={v.customer.name} />
        {v.status === "cancelled" ? (
          <p className="hint err">{t("statusCancelled")}</p>
        ) : v.customer.mobile ? (
          <a className="btn alt" href={`tel:+91${v.customer.mobile}`}>{v.customer.mobile}</a>
        ) : (
          v.status === "assigned" && <p className="hint">{t("drvNumberLater")}</p>
        )}
        {v.bookedBy && (
          <>
            <Row label={t("bookedBy")} value={v.bookedBy.name} />
            {v.status !== "cancelled" && v.bookedBy.mobile && <a className="btn alt" href={`tel:+91${v.bookedBy.mobile}`}>{v.bookedBy.mobile}</a>}
          </>
        )}
      </div>

      {(v.status === "assigned" || v.status === "ongoing") && (
        <div className="card">
          <h2>{t("approx")}</h2>
          <Breakup lines={v.estimate as Line[]} total={v.total} totalKey="approx" />
          <p className="hint">{t("estNote")}</p>
          <p className="notice">{t("stayDriver")}</p>
        </div>
      )}

      {st === "running" && (
        <div className="card">
          <h2>{t("tripRunning")}</h2>
          <p className="timer">{hms(tk.elapsed)}</p>
            <p className="hint" lang={spoken}>{spoken === lang ? t("tripVoice") : (SAFETY_TEXT[spoken] ?? t("tripVoice"))}</p>
            <button className="btn alt" type="button" onClick={playing ? stopVoice : playSafety}>{playing ? "⏹ " + t("voiceStop") : "🔊 " + t("tripVoicePlay")}</button>
            <button className="btn danger" type="button" disabled={busy} onClick={() => setFinishing(true)}>{t("tripFinish")}</button>
        </div>
      )}

      {finishing && (
        <div className="busy done" role="alertdialog" aria-modal="true" aria-label={t("tripFinishAsk")} onKeyDown={(e) => e.key === "Escape" && setFinishing(false)}>
          <div>
          <span className="okmark warn" aria-hidden="true">🏁</span>
          <b>{t("tripFinishAsk")}</b>
          <p className="timer">{hms(tk.elapsed)}</p>
          {v.tripType === "Single" && (
            <label><span>{t("tripBusFare")} ({tr.money(0).replace(/[\d.,]/g, "")})</span>
              <input type="number" min={0} max={v.busMax ?? undefined} inputMode="numeric" value={bus} onChange={(e) => setBus(e.target.value)} /></label>
          )}
          {v.tripType === "Single" && v.busMax !== null && (
            <p className={Number(bus) > v.busMax ? "hint err" : "hint"}>{t("busMax", { amount: tr.money(v.busMax) })}</p>
          )}
          {multi && (
            <label><span>{t("tripExtraH")}</span>
              <input type="number" min={0} step={0.5} inputMode="decimal" value={extra} onChange={(e) => setExtra(e.target.value)} /></label>
          )}
          <button className="btn danger" type="button" disabled={busy || (v.busMax !== null && Number(bus) > v.busMax)} onClick={() => act("finish", { busFare: bus ? Number(bus) : undefined, extraHours: extra ? Number(extra) : undefined })}>{busy ? t("pleaseWait") : t("tripFinish")}</button>
          <button className="btn alt" type="button" autoFocus disabled={busy} onClick={() => setFinishing(false)}>{t("tripKeep")}</button>
          {msg && <p className="hint err">{msg}</p>}
          </div>
        </div>
      )}

      {st === "idle" && v.status === "assigned" && (
        <div className="card">
          {early && <p className="hint">{t("tripTooEarly", { time: phoneDateTime(tr, v.canStartAt) })}</p>}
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
          {v.needsCode && (
            <label style={{ marginTop: 18 }}>
              <span>{t("startAsk")}</span>
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" autoComplete="off" placeholder="0000" />
            </label>
          )}
          {msg && <p className="hint err">{msg}</p>}
          <button className="btn" type="button" disabled={busy || (v.needsCode && code.length !== 4) || early || !vehicleNo(vehicle) || !papers || expired} onClick={() => act("start", { vehicleNo: vehicle, papersChecked: papers, insuranceExpiry: expiry || undefined, insurer, policyNo: policy, code })}>{t("tripStart")}</button>
        </div>
      )}

      {final && (
        <div className="card">
          <h2>{t("tripBill")}</h2>
          <Breakup lines={final.lines as Line[]} total={final.total} totalKey="finalTotal" />
          <Row label={t("tripTime")} value={hms(v.trip.elapsedMs)} />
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
      {msg && !(st === "idle" && v.status === "assigned") && <p className="hint err">{msg}</p>}
      <Link className="btn alt" href="/driver">{t("tripBack")}</Link>
    </div>
  );
}
