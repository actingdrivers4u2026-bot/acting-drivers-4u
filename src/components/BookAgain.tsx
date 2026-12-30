"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "./AppProvider";

/** Opens the booking form already filled from an earlier trip; only the date and time are left to check. */
export default function BookAgain({ refId }: { refId: string }) {
  const { tr, user, cfg, setDraft } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState(false);
  if (!user) return null;
  const go = async () => {
    setBusy(true);
    setFail(false);
    try {
      const r = await fetch(`/api/bookings/${refId}/again`, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const old = await r.json();
      setDraft({ hours: cfg.hourly.minHours, ...old, date: "", time: "", endDate: "", endTime: "", name: user.name ?? "", mobile: user.mobile });
      router.push("/book");
    } catch {
      setFail(true);
      setBusy(false);
    }
  };
  return (
    <>
      <button className="btn full" type="button" disabled={busy} onClick={go}>🔁 {busy ? tr.t("pleaseWait") : tr.t("bookAgain")}</button>
      {fail && <p className="hint err">{tr.t("sendErr")}</p>}
    </>
  );
}
