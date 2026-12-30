"use client";

import TripOverview from "./TripOverview";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "./AppProvider";
import { Breakup, Row } from "./ui";
import { quote } from "@/lib/pricing/engine";
import { trackLead } from "@/lib/trackLead";
import { BusyOverlay, PageLoader } from "./Loader";

type Done = { ref: string; total: number; waUrl: string };

/** The last look before booking: in sections, with the two ticks and Confirm. Used by the booking form's sheet and by /review. */
export default function ReviewBooking({ inSheet = false }: { inSheet?: boolean }) {
  const router = useRouter();
  const { cfg, tr, lang, draft, setDraft, addBooking, user } = useApp();
  const { t } = tr;
  const [agree, setAgree] = useState(false);
  const [insured, setInsured] = useState(false);
  const [tried, setTried] = useState(false);
  const insureBox = useRef<HTMLInputElement>(null);
  const agreeBox = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [leaving, setLeaving] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const wrap = inSheet ? "rv" : "wrap";

  const q = useMemo(() => (draft ? quote(cfg, draft) : null), [cfg, draft]);

  useEffect(() => {
    document.title = "Acting Drivers 4U";
  }, []);

  // the office may call someone who got this far and did not book
  const seen = !!user?.name && !done && !leaving;
  useEffect(() => {
    if (seen && draft && q) trackLead("review", { kind: draft.kind, date: draft.date, time: draft.time, from: draft.from, to: draft.to, total: q.total });
  }, [seen, draft, q]);

  if (done) {
    return (
      <div className={wrap}>
        <div className="card">
          <h2>✅ {t("bkDone")}</h2>
          <Row label={t("bkRef")} value={done.ref} />
          <Row label={t("approx")} value={tr.money(done.total)} />
          <p className="hint">{t("bkDoneNote")}</p>
          <a className="btn" href={done.waUrl} target="_blank" rel="noopener noreferrer">
            {t("bkOpenWa")}
          </a>
          <Link className="btn alt" href="/bookings">
            {t("tabBookings")}
          </Link>
        </div>
      </div>
    );
  }

  if (leaving) return <PageLoader />;

  if (!draft || !q) {
    return (
      <div className={wrap}>
        <p className="hint">{t("bkEmpty")}</p>
        <Link className="btn" href="/book">
          {t("heroBtn")}
        </Link>
      </div>
    );
  }

  if (user === undefined) return <PageLoader />;
  if (user === null || !user.name) {
    return (
      <div className={wrap}>
        <div className="card">
          <p>{t("loginNeed")}</p>
          <Link className="btn" href="/login?next=/review">
            {t("loginBtn")}
          </Link>
        </div>
      </div>
    );
  }

  const send = async () => {
    setTried(true);
    // bring the first box that is not ticked into view, above the fixed button
    const missing = !insured ? insureBox.current : !agree ? agreeBox.current : null;
    if (missing) {
      missing.focus({ preventScroll: true });
      missing.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (busy) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...draft, lang, accepted: true, carInsured: true }),
      });
      const data = await res.json();
      if (res.status === 401) {
        router.push("/login?next=/review");
        return;
      }
      if (!res.ok) {
        setErr(data.error === "TOO_SOON" ? t("tooSoon") : t("sendErr"));
        return;
      }
      addBooking({
        ref: data.ref, token: data.token, ts: Date.now(), kind: draft.kind, trip: draft.trip, date: draft.date, endDate: draft.endDate,
        from: draft.from, to: draft.to, total: data.total, mobile: user.mobile,
      });
      if (data.stored) setLeaving(true); // the booking page is opening
      setDraft(null);
      // The booking page shows the WhatsApp button once; keep the link only for this tab.
      try {
        sessionStorage.setItem("wa_" + data.ref, data.waUrl);
        sessionStorage.setItem("booked", data.ref);
      } catch {
        /* ignore */
      }
      // from the sheet, take the place of its history entry so Back does not return to it
      router[inSheet ? "replace" : "push"](`/booking/${data.ref}?t=${data.token}`);
      if (!data.stored) setDone({ ref: data.ref, total: data.total, waUrl: data.waUrl });
    } catch {
      setErr(t("sendErr"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={wrap}>
      <BusyOverlay show={busy} text={t("sending")} />
      <TripOverview
        kind={draft.kind} trip={draft.trip} from={draft.from} to={draft.to} date={draft.date} time={draft.time}
        hours={draft.hours} endDate={draft.endDate} returnTime={q.returnTime}
        extra={[...(q.returnHours > 0 ? [`${t("retc")}: ${q.returnHours} ${t("hrsu")}`] : []), ...(q.overDay ? [t("oneday")] : [])]}
      />
      {draft.car && (
        <div className="card rvline">
          <i aria-hidden="true">🚗</i>
          <div>
            <b>{draft.car}</b>
            <small>{t(draft.gear === "Manual" ? "manual" : "auto")}</small>
          </div>
        </div>
      )}
      {draft.pref === "Woman" && (
        <div className="card rvline">
          <i aria-hidden="true">👩</i>
          <div>
            <b>{t("prefWoman")}</b>
            <small>{t("prefNote")}</small>
          </div>
        </div>
      )}
      {draft.preferredDriverId && draft.preferredDriverName && (
        <div className="card rvline">
          <i aria-hidden="true">⭐</i>
          <div>
            <b>{draft.preferredDriverName}</b>
            <small>{t("reqDriver")}</small>
          </div>
        </div>
      )}
      <div className="card">
        <div className="rvtotal">
          <span>{t("approx")}</span>
          <b>{tr.money(q.total)}</b>
        </div>
        <details className="rvbreak">
          <summary>{t("pbLink")}</summary>
          <Breakup lines={q.lines} total={q.total} />
          <p className="hint">{q.notes.map((n) => t(n.key, n.params)).join(" ")}</p>
        </details>
      </div>
      <label className="chk">
        <input ref={insureBox} type="checkbox" checked={insured} onChange={(e) => setInsured(e.target.checked)} />
        <span>{t("insureOk")}</span>
      </label>
      {tried && !insured && <p className="hint err">{t("insureErr")}</p>}
      <label className="chk">
        <input ref={agreeBox} type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
        <span>
          {t("agree")} (<Link href="/terms">{t("viewTerms")}</Link>)
        </span>
      </label>
      {tried && !agree && <p className="hint err">{t("agreeErr")}</p>}
      {err && <p className="hint err">{err}</p>}
      <p className="hint">{t("wanote")}</p>
      <div className={inSheet ? "rvgo" : "act"}>
        <div>
          <button className="btn full" type="button" onClick={send} disabled={busy}>
            {busy ? t("sending") : t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
