"use client";

import { useEffect, useState } from "react";

/** True inside the installed phone app (Capacitor), false in a browser. */
export const isNativeApp = () => !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/** null until it is known: the server cannot tell the two apart. */
export function useNative() {
  const [native, setNative] = useState<boolean | null>(null);
  useEffect(() => setNative(isNativeApp()), []);
  return native;
}

/** Remembers, for this browser tab, that the visitor has gone past the website home page into the app. */
const INSIDE = "in_app";
export const markInside = () => {
  try { sessionStorage.setItem(INSIDE, "1"); } catch { /* ignore */ }
};
export const wasInside = () => {
  try { return sessionStorage.getItem(INSIDE) === "1"; } catch { return false; }
};
