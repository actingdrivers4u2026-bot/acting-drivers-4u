"use client";

import { useState } from "react";
import { useApp } from "./AppProvider";

/** The start code to tell the driver, and the link to send to family. */
export default function TripSafety({ refId, code, share }: { refId: string; code: string | null; share: string | null }) {
  const { tr } = useApp();
  const { t } = tr;
  const [copied, setCopied] = useState(false);
  if (!code && !share) return null;
  const link = () => `${window.location.origin}/shared/${refId}?k=${share}`;
  return (
    <div className="card">
      {code && (
        <>
          <h2>{t("startTitle")}</h2>
          <p className="startcode">{code}</p>
          <p className="hint">{t("startNote")}</p>
        </>
      )}
      {share && (
        <>
          <a className="btn" href={"https://wa.me/?text=" + encodeURIComponent(`${t("shText")}\n${link()}`)} target="_blank" rel="noopener noreferrer">👨‍👩‍👧 {t("shBtn")}</a>
          <button className="btn alt" type="button" onClick={() => navigator.clipboard?.writeText(link()).then(() => setCopied(true)).catch(() => undefined)}>{copied ? "✓ " + t("shCopied") : t("shCopy")}</button>
          <p className="hint">{t("shNote")}</p>
        </>
      )}
    </div>
  );
}
