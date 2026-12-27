"use client";

import { useApp } from "./AppProvider";

/** The support email the admin set in Settings > Business. Shows nothing when there is none. */
export default function SupportEmail({ center }: { center?: boolean }) {
  const { cfg } = useApp();
  const e = cfg.business.email;
  if (!e) return null;
  return (
    <p className="hint" style={center ? { textAlign: "center" } : undefined}>
      ✉️ <a href={`mailto:${e}`}>{e}</a>
    </p>
  );
}
