"use client";

import { useEffect } from "react";
import { useApp } from "./AppProvider";
import Logo from "./Logo";

const SHOW_MS = 1800;

/** The opening screen of the app: logo, name and tag line. Hidden unless the script above asked for it. */
export default function Splash() {
  const { tr } = useApp();
  useEffect(() => {
    const root = document.documentElement;
    if (!root.classList.contains("splashing")) return;
    const id = setTimeout(() => {
      root.classList.remove("splashing");
      try {
        sessionStorage.setItem("splashed", "1");
      } catch {
        /* ignore */
      }
    }, SHOW_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    <div className="splash" aria-hidden="true">
      <Logo bg="#ffc928" />
      <h1>Acting Drivers 4U</h1>
      <p>{tr.t("tag")}</p>
    </div>
  );
}
