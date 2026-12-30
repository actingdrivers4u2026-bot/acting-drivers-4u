"use client";

import { useEffect, useState } from "react";
import { useApp } from "./AppProvider";

/** The logged-in customer's PIN, where it is easy to find. Nothing for visitors, drivers and admins. */
export default function TripPin() {
  const { tr, user } = useApp();
  const [pin, setPin] = useState<string | null>(null);
  const mobile = user && !user.isAdmin && !user.isDriver && !user.driverStatus ? user.mobile : null;
  useEffect(() => {
    setPin(null);
    if (!mobile) return;
    let live = true;
    fetch("/api/me/pin", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { pin: string | null } | null) => live && setPin(d?.pin ?? null))
      .catch(() => undefined);
    return () => { live = false; };
  }, [mobile]);
  if (!pin) return null;
  return (
    <div className="card pinbar">
      <div>
        <h2>{tr.t("startTitle")}</h2>
        <p className="hint">{tr.t("pinSame")}</p>
      </div>
      <strong>{pin}</strong>
    </div>
  );
}
