"use client";

import Link from "next/link";
import { useState } from "react";
import { compress } from "@/lib/compress";
import { useApp } from "./AppProvider";
import { BusyOverlay } from "./Loader";

/** The QR alone on a white screen, as large as it fits, so a customer can scan it easily. */
function QrFull({ src, amount, onClose }: { src: string; amount?: string; onClose: () => void }) {
  const { tr } = useApp();
  return (
    <div className="qrfull" role="dialog" aria-modal="true" aria-label={tr.t("qrTitle")} onClick={(e) => { e.stopPropagation(); onClose(); }}>
      {amount && <p className="big">{amount}</p>}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="QR" src={src} />
      <button className="btn" type="button">{tr.t("close")}</button>
    </div>
  );
}

/** Profile card: add or replace the payment QR code. */
export function DriverQrCard() {
  const { tr } = useApp();
  const { t } = tr;
  const [v, setV] = useState(0);
  const [full, setFull] = useState(false);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<"" | "drvSaved" | "dErrFile">("");

  const send = async (file?: File) => {
    if (!file || busy) return;
    setBusy(true);
    setMsg("");
    try {
      const f = new FormData();
      f.set("qr", await compress(file, 1280, 0.9), "qr.jpg");
      const r = await fetch("/api/driver/qr", { method: "POST", body: f });
      if (!r.ok) return setMsg("dErrFile");
      setMissing(false);
      setV((n) => n + 1);
      setMsg("drvSaved");
    } catch {
      setMsg("dErrFile");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ textAlign: "center" }}>
      <BusyOverlay show={busy} />
      <h2>{t("qrTitle")}</h2>
      <p className="hint">{t("qrHint")}</p>
      {!missing && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="qrimg small" alt="QR" src={`/api/driver/qr?v=${v}`} onClick={() => setFull(true)} onError={() => setMissing(true)} />
      )}
      <label className="btn alt filebtn">
        {t(missing ? "qrAdd" : "qrChange")}
        <input type="file" accept="image/*" onChange={(e) => { send(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {full && !missing && <QrFull src={`/api/driver/qr?v=${v}`} onClose={() => setFull(false)} />}
      {msg && <p className={msg === "drvSaved" ? "hint" : "hint err"}>{t(msg)}</p>}
    </div>
  );
}

/** On a finished trip: the driver's QR, large, with the amount, to hold up to the customer. */
export function ShowQr({ amount }: { amount: string }) {
  const { tr } = useApp();
  const { t } = tr;
  const [open, setOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [missing, setMissing] = useState(false);
  return (
    <>
      <button className="btn" type="button" onClick={() => { setMissing(false); setOpen(true); }}>{t("qrShow")}</button>
      {open && (
        <div className="modal" onClick={() => setOpen(false)}>
          <div className="sheet" role="dialog" aria-modal="true" aria-label={t("qrShow")} style={{ textAlign: "center" }} onClick={(e) => e.stopPropagation()}>
            <p className="big">{amount}</p>
            {missing ? (
              <>
                <p className="hint">{t("qrNone")}</p>
                <Link className="btn" href="/profile">{t("tabProfile")}</Link>
              </>
            ) : (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="qrimg" alt="QR" src="/api/driver/qr" onClick={() => setFull(true)} onError={() => setMissing(true)} />
                {full && <QrFull src="/api/driver/qr" amount={amount} onClose={() => setFull(false)} />}
                <p className="hint">{t("qrScan")}</p>
              </>
            )}
            <button className="btn alt" type="button" onClick={() => setOpen(false)}>{t("close")}</button>
          </div>
        </div>
      )}
    </>
  );
}
