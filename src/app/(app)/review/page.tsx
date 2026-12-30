"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Breakup, Row } from "@/components/ui";
import { quote } from "@/lib/pricing/engine";
import { summaryRows } from "@/lib/render";
import { trackLead } from "@/lib/trackLead";
import { BusyOverlay, PageLoader } from "@/components/Loader";

type Done = { ref: string; total: number; waUrl: string };

export default function Review() {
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
      <div className="wrap">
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
      <div className="wrap">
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
      <div className="wrap">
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
      router.push(`/booking/${data.ref}?t=${data.token}`);
      if (!data.stored) setDone({ ref: data.ref, total: data.total, waUrl: data.waUrl });
    } catch {
      setErr(t("sendErr"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wrap">
      <BusyOverlay show={busy} text={t("sending")} />
      <div className="card">
        <h2>{t("summary")}</h2>
        {summaryRows(tr, draft, q).map(([l, v], i) => (
          <Row key={i} label={l} value={v} />
        ))}
      </div>
      <div className="card">
        <h2>{t("pbTitle")}</h2>
        <Breakup lines={q.lines} total={q.total} />
        <p className="hint" style={{ marginTop: 12 }}>{t("approx")}</p>
        <p className="big">{tr.money(q.total)}</p>
        <p className="hint">{q.notes.map((n) => t(n.key, n.params)).join(" ")}</p>
        <p className="notice">{t("stayNote")}</p>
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
      <div className="act">
        <div>
          <button className="btn full" type="button" onClick={send} disabled={busy}>
            {busy ? t("sending") : t("confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
