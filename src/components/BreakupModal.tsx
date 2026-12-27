"use client";

import { useEffect, useRef } from "react";
import type { Quote } from "@/lib/pricing/engine";
import { priceShareText, waUrl } from "@/lib/render";
import { useApp } from "./AppProvider";
import { Breakup } from "./ui";

export default function BreakupModal({
  open,
  onClose,
  q,
  header,
}: {
  open: boolean;
  onClose: () => void;
  q: Quote | null;
  header: [string, string][];
}) {
  const { cfg, tr } = useApp();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open || !q) return null;
  const note = q.notes.map((n) => tr.t(n.key, n.params)).join(" ");
  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="mTitle">
        <h2 id="mTitle">{tr.t("pbTitle")}</h2>
        <Breakup lines={q.lines} total={q.total} />
        <p className="hint">{note}</p>
        <a className="btn alt" target="_blank" rel="noopener noreferrer" href={waUrl(cfg, priceShareText(tr, header, q.lines, q.total), "")}>
          {tr.t("share")}
        </a>
        <button className="btn alt" type="button" ref={closeRef} onClick={onClose}>
          {tr.t("close")}
        </button>
      </div>
    </div>
  );
}
