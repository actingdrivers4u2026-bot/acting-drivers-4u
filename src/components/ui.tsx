"use client";

import type { Quote } from "@/lib/pricing/engine";
import { lineParts } from "@/lib/render";
import { useApp } from "./AppProvider";

/** Shown next to a driver whose documents the office has checked and approved. */
export function Verified({ label }: { label: string }) {
  return <span className="verified"><i aria-hidden="true">✓</i>{label}</span>;
}

/** Red = a trip is running. Green = a trip is coming up. The word is shown too, not the colour alone. */
export function DutyDot({ duty }: { duty: "trip" | "upcoming" | null }) {
  if (!duty) return null;
  return <span className="duty"><span className={duty === "upcoming" ? "dot free" : "dot"} aria-hidden="true" />{duty === "trip" ? "On a trip" : "Upcoming trip"}</span>;
}

export function Row({ label, value, sum }: { label: string; value: React.ReactNode; sum?: boolean }) {
  return (
    <div className={sum ? "row sum" : "row"}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  );
}

/** Price lines of a quote, with the total as the last row. */
export function Breakup({ lines, total, totalKey = "bkTotal" }: { lines: Quote["lines"]; total: number; totalKey?: string }) {
  const { tr } = useApp();
  return (
    <div>
      {lines.map((l, i) => {
        const [a, b] = lineParts(tr, l);
        return <Row key={i} label={a} value={b} />;
      })}
      <Row label={tr.t(totalKey)} value={tr.money(total)} sum />
    </div>
  );
}

/** A friendly card for a list with nothing in it. `children` is the button, if there is something to do. */
export function Empty({ icon, title, text, children }: { icon: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="card empty">
      <i aria-hidden="true">{icon}</i>
      <h3>{title}</h3>
      <p>{text}</p>
      {children}
    </div>
  );
}
