"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "./AppProvider";

/** Bell with the number of unread notifications. Shown only when logged in. */
export default function Bell() {
  const { user, tr } = useApp();
  const path = usePathname();
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!user) return setN(0);
    let live = true;
    const load = () => {
      if (document.hidden) return;
      fetch("/api/notifications?count=1", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { unread?: number } | null) => live && d && setN(d.unread ?? 0))
        .catch(() => undefined);
    };
    load();
    const id = setInterval(load, 60_000);
    window.addEventListener("notif-refresh", load);
    document.addEventListener("visibilitychange", load);
    return () => {
      live = false;
      clearInterval(id);
      window.removeEventListener("notif-refresh", load);
      document.removeEventListener("visibilitychange", load);
    };
  }, [user, path]);

  if (!user) return null;
  return (
    <Link className="ib bell" href="/notifications" aria-label={tr.t("notifTitle")}>
      🔔{n > 0 && <b className="dot">{n > 9 ? "9+" : n}</b>}
    </Link>
  );
}
