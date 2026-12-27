"use client";

import { useState } from "react";
import { compress } from "@/lib/compress";
import { useApp } from "./AppProvider";
import { BusyOverlay } from "./Loader";

/** Shows the driver's current photo and lets them replace it. */
export default function DriverPhoto() {
  const { tr } = useApp();
  const { t } = tr;
  const [v, setV] = useState(0);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<"" | "drvSaved" | "dErrFile">("");

  const send = async (file?: File) => {
    if (!file || busy) return;
    setBusy(true);
    setMsg("");
    try {
      const f = new FormData();
      f.set("photo", await compress(file), "photo.jpg");
      f.set("thumb", await compress(file, 256, 0.75), "thumb.jpg");
      const r = await fetch("/api/driver/photo", { method: "POST", body: f });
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
      {missing ? (
        <div className="dphoto" style={{ display: "grid", placeItems: "center", fontSize: "2.4rem" }}>👤</div>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="dphoto" alt="" src={`/api/driver/photo?v=${v}`} onError={() => setMissing(true)} />
      )}
      <label className="btn alt filebtn">
        📷 {t("drvPhotoChange")}
        <input type="file" accept="image/*" capture="user" onChange={(e) => { send(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {msg && <p className={msg === "drvSaved" ? "hint" : "hint err"}>{t(msg)}</p>}
    </div>
  );
}
