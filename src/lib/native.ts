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

/**
 * Set once the visitor has gone past the website home page into the app. Kept in memory only, so Back inside the
 * app stays in the app, while typing the address or reloading shows the home page about the app again.
 */
let inside = false;
export const markInside = () => {
  inside = true;
};
export const wasInside = () => inside;
