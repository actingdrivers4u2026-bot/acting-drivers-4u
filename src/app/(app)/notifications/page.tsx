"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { ListEnd, ListSkeleton, usePaged } from "@/components/usePaged";

interface Item { id: number; kind: string; title: string; body: string; url: string | null; created_at: string; read_at: string | null }

const ICON: Record<string, string> = {
  booking_new: "🆕", driver_assigned: "🚗", driver_changed: "🔁", driver_removed: "➖", booking_cancelled: "❌",
  trip_started: "🟢", trip_finished: "🏁", trip_reminder: "⏰", driver_review: "📝", driver_status: "🪪",
};

function stamp(iso: string, lang: string): string {
  const o: Intl.DateTimeFormatOptions = { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" };
  try {
    return new Intl.DateTimeFormat(`${lang}-IN`, o).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat("en-IN", o).format(new Date(iso));
  }
}

export default function Notifications() {
  const { tr, user, lang } = useApp();
  const router = useRouter();
  const list = usePaged<Item>(user ? "/api/notifications" : null, user?.mobile ?? "");
  const items = list.items;
  // a notification is read when it is tapped, not just because the list was opened
  const [opened, setOpened] = useState<Set<number>>(new Set());
  const open = (n: Item) => {
    if (!n.read_at && !opened.has(n.id)) {
      setOpened((s) => new Set(s).add(n.id));
      fetch("/api/notifications/read", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: n.id }) })
        .then(() => window.dispatchEvent(new Event("notif-refresh")))
        .catch(() => undefined);
    }
    if (n.url) router.push(n.url);
  };

  if (user === null)
    return (
      <div className="wrap">
        <div className="card">
          <p className="hint">{tr.t("notifLogin")}</p>
          <Link className="btn" href="/login?next=/notifications">{tr.t("loginBtn")}</Link>
        </div>
      </div>
    );

  return (
    <div className="wrap">
      {list.error && <p className="hint err">{tr.t("bkLoadErr")}</p>}
      {!items && !list.error && <ListSkeleton />}
      {items && items.length === 0 && <p className="hint">{tr.t("notifEmpty")}</p>}
      {items?.map((n) => (
        <button key={n.id} type="button" className={n.read_at || opened.has(n.id) ? "notif" : "notif new"} onClick={() => open(n)}>
          <i>{ICON[n.kind] ?? "🔔"}</i>
          <span>
            <b>{n.title}</b>
            <em>{n.body}</em>
            <small>{stamp(n.created_at, lang)}</small>
          </span>
        </button>
      ))}
      <ListEnd list={list} />
    </div>
  );
}
