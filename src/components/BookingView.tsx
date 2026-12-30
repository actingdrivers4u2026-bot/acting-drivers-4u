"use client";

import TripOverview from "./TripOverview";
import SupportEmail from "./SupportEmail";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Quote } from "@/lib/pricing/engine";
import { useApp } from "./AppProvider";
import { Breakup, Row, Verified } from "./ui";
import Stars from "./Stars";
import TripSafety from "./TripSafety";
import BookingCar from "./BookingCar";
import { hms, useTicker, type TripLive } from "./useTicker";
import type { Line } from "@/lib/pricing/engine";
import { BusyOverlay, PageLoader } from "@/components/Loader";

interface View {
  rider: { name: string | null; mobile: string } | null;
  ref: string;
  status: "new" | "assigned" | "ongoing" | "cancelled" | "completed";
  live: TripLive;
  startCode: string | null;
  share: string | null;
  rated: number | null;
  kind: "Hourly" | "Day" | "Hill";
  tripType: string;
  pref: "Any" | "Woman";
  date: string;
  time: string;
  endDate: string | null;
  hours: number | null;
  from: string;
  to: string;
  car: string;
  gear: "Manual" | "Automatic";
  total: number;
  quote: Pick<Quote, "lines" | "notes" | "returnTime">;
  cancelReason: string | null;
  cancelFee: number | null;
  cancel: { free: boolean; fee: number } | null;
  driver: { name: string; verified?: boolean; mobile: string | null; is_woman: boolean; experience_years: number | null; languages: string[]; hill_experienced: boolean; hasPhoto: boolean; rating: { avg: number | null; count: number } | null; tripsCompleted: number } | null;
}

type State = { s: "loading" } | { s: "ok"; v: View } | { s: "notfound" } | { s: "nodb" } | { s: "error" };

export default function BookingView({ refId, token }: { refId: string; token: string }) {
  const { cfg, tr } = useApp();
  const { t } = tr;
  const [st, setSt] = useState<State>({ s: "loading" });
  const [wa, setWa] = useState("");
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [stars, setStars] = useState<Record<string, number>>({ safety: 0, punctuality: 0, behaviour: 0, carCare: 0, overall: 0 });
  const [comment, setComment] = useState("");
  const [rateErr, setRateErr] = useState("");
  const [thanks, setThanks] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/bookings/${refId}?t=${encodeURIComponent(token)}`, { cache: "no-store" });
      if (res.ok) return setSt({ s: "ok", v: await res.json() });
      if (res.status === 503) return setSt({ s: "nodb" });
      setSt({ s: res.status === 404 ? "notfound" : "error" });
    } catch {
      setSt((p) => (p.s === "ok" ? p : { s: "error" }));
    }
  }, [refId, token]);

  // said once, right after booking
  const [booked, setBooked] = useState(false);
  useEffect(() => {
    try {
      if (sessionStorage.getItem("booked") === refId) {
        sessionStorage.removeItem("booked");
        setBooked(true);
      }
    } catch {
      /* ignore */
    }
  }, [refId]);

  useEffect(() => {
    load();
    try {
      setWa(sessionStorage.getItem("wa_" + refId) ?? "");
    } catch {
      /* ignore */
    }
  }, [load, refId]);

  // While the booking is open, check again every 30 seconds so the driver shows up by itself.
  const open = st.s === "ok" && (st.v.status === "new" || st.v.status === "assigned" || st.v.status === "ongoing");
  const tk = useTicker(st.s === "ok" ? st.v.live : null);
  useEffect(() => {
    if (!open) return;
    const tick = () => { if (!document.hidden) load(); };
    const id = setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [open, load]);

  const rate = async () => {
    if (busy) return;
    if (Object.values(stars).some((n) => n < 1)) return setRateErr(t("ratePickAll"));
    setBusy(true);
    setRateErr("");
    try {
      const res = await fetch(`/api/bookings/${refId}/rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...stars, comment, token }),
      });
      if (res.ok || res.status === 409) {
        setThanks(true);
        await load();
      } else setRateErr(t("rateErr"));
    } catch {
      setRateErr(t("rateErr"));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (reason < 0 || busy) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/bookings/${refId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, reason }),
      });
      if (!res.ok) {
        setErr(t("cancelErr"));
        return;
      }
      setAsking(false);
      await load();
    } catch {
      setErr(t("cancelErr"));
    } finally {
      setBusy(false);
    }
  };

  if (st.s === "loading") return <PageLoader />;
  if (st.s === "nodb" || st.s === "notfound" || st.s === "error") {
    return (
      <div className="wrap">
        <div className="card">
          <p className="hint err">{t(st.s === "nodb" ? "bkNoDb" : st.s === "notfound" ? "bkNotFound" : "sendErr")}</p>
          {wa && (
            <a className="btn" href={wa} target="_blank" rel="noopener noreferrer">{t("bkOpenWa")}</a>
          )}
          <a className="btn alt" href={`tel:+${cfg.business.phone}`}>{t("callUs")}</a>
          <SupportEmail />
          <Link className="btn alt" href="/bookings">{t("openLocal")}</Link>
        </div>
      </div>
    );
  }

  const v = st.v;
  const statusKey = { new: "statusNew", assigned: "statusAssigned", ongoing: "statusOngoing", cancelled: "statusCancelled", completed: "statusCompleted" }[v.status];
  const reasons = tr.list("cancelReasons");
  return (
    <div className="wrap">
      <BusyOverlay show={busy} />
      <div className="card">
        <div className="headrow">
          <h2>{v.ref}</h2>
          <span className={v.status === "cancelled" ? "badge no" : "badge"}>{t(statusKey)}</span>
        </div>
        {v.status === "new" && (
          <>
            <p className="hint">{t("drvWait")}</p>
            <button className="btn alt" type="button" onClick={load}>{t("refresh")}</button>
          </>
        )}
      </div>
      {/* while a trip is on: the clock first, then who is driving */}
      {v.status === "ongoing" && (
        <div className="card">
          <h2>{t("tripOngoingCust")}</h2>
          <p className="timer">{hms(tk.elapsed)}</p>
          <p className="hint" style={{ textAlign: "center" }}>{t("tripRunning")}</p>
        </div>
      )}

      {v.driver && (
        <div className="card">
          <div className="headrow">
            <h2>{t("drvDetails")}</h2>
            {v.driver.verified && <Verified label={t("verified")} />}
          </div>
          {v.driver.hasPhoto && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="dphoto" alt="" src={`/api/bookings/${refId}/driver-photo?t=${encodeURIComponent(token)}`} />
          )}
          <Row label={t("name")} value={v.driver.name} />
          {v.driver.mobile && <Row label={t("mobile")} value={v.driver.mobile} />}
          <Row label={t("rOverall")} value={v.driver.rating?.avg != null ? t("drvRatingVal", { avg: v.driver.rating.avg, n: v.driver.rating.count }) : t("drvNewDriver")} />
          <Row label={t("drvTripsDone")} value={String(v.driver.tripsCompleted)} />
          {v.driver.is_woman && <Row label={t("drvPref")} value={t("drvWoman")} />}
          {v.driver.experience_years != null && <Row label={t("drvExp")} value={t("drvExpVal", { n: v.driver.experience_years })} />}
          {v.driver.languages.length > 0 && <Row label={t("drvLangs")} value={v.driver.languages.map((l) => t(l)).join(", ")} />}
          {v.driver.hill_experienced && <Row label={t("drvHill")} value={t("drvYes")} />}
          {v.driver.mobile && <a className="btn" href={`tel:+${cfg.business.countryCode}${v.driver.mobile}`}>{t("drvCall")}</a>}
        </div>
      )}

      <TripSafety refId={refId} code={v.startCode} share={null} />

      <TripOverview kind={v.kind} trip={v.tripType} from={v.from} to={v.to} date={v.date} time={v.time} hours={v.hours} endDate={v.endDate} returnTime={v.quote.returnTime} />
      {v.pref === "Woman" && (
        <div className="card rvline">
          <i aria-hidden="true">👩</i>
          <div>
            <b>{t("prefWoman")}</b>
            <small>{t("drvPref")}</small>
          </div>
        </div>
      )}
      {v.rider && (
        <div className="card rvline">
          <i aria-hidden="true">👤</i>
          <div>
            <b>{v.rider.name}</b>
            <small>{v.rider.mobile}</small>
          </div>
        </div>
      )}
      {/* before the trip starts the car has its own card below, where it can be changed */}
      {v.car && v.status !== "new" && v.status !== "assigned" && (
        <div className="card rvline">
          <i aria-hidden="true">🚗</i>
          <div>
            <b>{v.car}</b>
            <small>{t(v.gear === "Manual" ? "manual" : "auto")}</small>
          </div>
        </div>
      )}

      {booked && (
        <div className="busy done" role="dialog" aria-modal="true" aria-label={t("bkSuccess")}>
          <div>
            <span className="okmark" aria-hidden="true">✓</span>
            <b>{t("bkSuccess")}</b>
            <p className="refchip">{t("bkRef")}<strong>{refId}</strong></p>
            <p className="hint">{t("bkDoneNote")}</p>
            <button className="btn" type="button" autoFocus onClick={() => setBooked(false)}>{t("okBtn")}</button>
          </div>
        </div>
      )}

      {(v.status === "new" || v.status === "assigned") && <BookingCar refId={refId} token={token} car={v.car} gear={v.gear} onSaved={load} />}
      {/* family share sits right after the car */}
      <TripSafety refId={refId} code={null} share={v.share} />


      {v.status === "completed" && v.live.final && (
        <div className="card">
          <h2>{t("tripDoneCust")}</h2>
          <Breakup lines={v.live.final.lines as Line[]} total={v.live.final.total} totalKey="finalTotal" />
          <Row label={t("tripTime")} value={hms(v.live.elapsedMs)} />
          <p className="hint" style={{ marginTop: 12 }}>{t("tripToPay")}</p>
          <p className="big">{tr.money(v.live.final.total)}</p>
          <p className="hint">{t("tripPayNote")}</p>
          <p className="hint">{v.live.final.paid ? "✅ " + t("tripPaidNote", { method: t(v.live.final.paidMethod === "upi" ? "paidUpi" : "paidCash") }) : t("tripNotPaid")}</p>
        </div>
      )}

      {v.status === "completed" && v.driver && (
        <div className="card">
          {v.rated != null || thanks ? (
            <p>✅ {t("rateThanks")}</p>
          ) : (
            <>
              <h2>{t("rateTitle")}</h2>
              <p className="hint">{t("rateSub")}</p>
              {([["safety", "rSafety"], ["punctuality", "rPunctual"], ["behaviour", "rBehave"], ["carCare", "rCar"], ["overall", "rOverall"]]).map(([k, label]) => (
                <div key={k}>
                  <span className="hint">{t(label)}</span>
                  <Stars value={stars[k]} onChange={(n) => setStars((p) => ({ ...p, [k]: n }))} />
                </div>
              ))}
              <label><span>{t("rateComment")}</span><textarea maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} /></label>
              {rateErr && <p className="hint err">{rateErr}</p>}
              <button className="btn" type="button" disabled={busy} onClick={rate}>{t("rateSubmit")}</button>
            </>
          )}
        </div>
      )}

      {v.status !== "completed" && (
        <div className="card">
          <h2>{t("pbTitle")}</h2>
          <Breakup lines={v.quote.lines as Quote["lines"]} total={v.total} />
        </div>
      )}

      {v.status === "cancelled" && (
        <div className="card">
          <p className="hint err">{t("cancelDone")}</p>
          {v.cancelReason && <Row label={t("cancelReasonShown")} value={v.cancelReason} />}
          {!!v.cancelFee && <p className="hint">{t("cancelFeeDone")}</p>}
        </div>
      )}

      {v.cancel && (
        <div className="card">
          {!asking ? (
            <>
              <p className="hint">{t(v.cancel.free ? "cancelFree" : "cancelFeeNote")}</p>
              <button className="btn alt" type="button" onClick={() => setAsking(true)}>{t("cancelBtn")}</button>
            </>
          ) : (
            <>
              <label>
                <span>{t("cancelWhy")}</span>
                <select value={reason} onChange={(e) => setReason(Number(e.target.value))}>
                  <option value={-1}>{t("cancelPick")}</option>
                  {reasons.map((r, i) => (
                    <option key={i} value={i}>{r}</option>
                  ))}
                </select>
              </label>
              <p className="hint">{t(v.cancel.free ? "cancelFree" : "cancelFeeNote")}</p>
              {err && <p className="hint err">{err}</p>}
              <button className="btn" type="button" disabled={reason < 0 || busy} onClick={cancel}>{t("cancelConfirm")}</button>
              <button className="btn alt" type="button" onClick={() => setAsking(false)}>{t("cancelKeep")}</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
