"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "./AppProvider";

/** For someone who tapped "become a driver" and has not sent the registration yet. */
export default function BackToCustomer() {
  const { tr, refreshUser } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const back = async () => {
    setBusy(true);
    setFailed(false);
    const r = await fetch("/api/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "customer" }) }).catch(() => null);
    if (r?.ok) {
      await refreshUser();
      router.push("/");
    } else setFailed(true);
    setBusy(false);
  };
  return (
    <>
      <button className="btn alt" type="button" disabled={busy} onClick={back}>{tr.t("drvBack")}</button>
      {failed && <p className="hint err">{tr.t("tripErr")}</p>}
    </>
  );
}
