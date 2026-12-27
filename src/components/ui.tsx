"use client";

import type { Quote } from "@/lib/pricing/engine";
import { lineParts } from "@/lib/render";
import { useApp } from "./AppProvider";

export function Row({ label, value, sum }: { label: string; value: string; sum?: boolean }) {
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
