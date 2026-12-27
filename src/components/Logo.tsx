"use client";

import { useApp } from "./AppProvider";

/** The logo the admin uploaded, or the built-in one: two hands on a steering wheel ("your car in safe hands"). Keep the built-in in step with public/icon.svg. */
export default function Logo({ color = "#0f4c43", bg }: { color?: string; bg?: string }) {
  const { cfg } = useApp();
  const v = cfg.business.logoV;
  if (v) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={bg ? "logo" : "wm"} src={`/api/logo?v=${v}`} alt="" style={{ objectFit: "contain", background: bg, borderRadius: bg ? 14 : 0 }} />;
  }
  return (
    <svg className={bg ? "logo" : "wm"} viewBox="0 0 64 64" aria-hidden="true">
      {bg && <rect width="64" height="64" rx="16" fill={bg} />}
      <circle cx="32" cy="34" r="18" fill="none" stroke={color} strokeWidth="5" />
      <circle cx="32" cy="34" r="5" fill={color} />
      <path d="M27 36L16 38M37 36L48 38M32 39v10" stroke={color} strokeWidth="4" strokeLinecap="round" />
      <g fill="#fff" stroke={color} strokeWidth="2.2" strokeLinejoin="round">
        <rect x="9" y="28" width="10" height="13" rx="4.5" />
        <ellipse cx="18" cy="29" rx="2.6" ry="2.1" />
        <rect x="45" y="28" width="10" height="13" rx="4.5" />
        <ellipse cx="46" cy="29" rx="2.6" ry="2.1" />
      </g>
      <path d="M10.5 33h7M10.5 36.5h7M46.5 33h7M46.5 36.5h7" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
