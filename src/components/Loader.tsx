"use client";

import { useSyncExternalStore } from "react";
import { useApp } from "./AppProvider";
import Logo from "./Logo";

/** The app logo (hands on the steering wheel) turning inside a moving ring. */
function Wheel() {
  return (
    <span className="ldr" aria-hidden="true">
      <i />
      <Logo color="currentColor" />
    </span>
  );
}

/** Shown in the middle of the page while its data loads. */
export function PageLoader() {
  const { tr } = useApp();
  return (
    <div className="pageload" role="status">
      <Wheel />
      <b>{tr.t("loading")}</b>
    </div>
  );
}

/** Covers the screen while something is being sent or saved, and blocks double taps. */
export function BusyOverlay({ show, text }: { show: boolean; text?: string }) {
  const { tr } = useApp();
  if (!show) return null;
  return (
    <div className="busy" role="status">
      <div>
        <Wheel />
        <b>{text ?? tr.t("pleaseWait")}</b>
      </div>
    </div>
  );
}

// Admin pages save through one helper (`call`), so its running saves are counted here.
let running = 0;
const listeners = new Set<() => void>();
const change = (n: number) => {
  running += n;
  listeners.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

export async function trackSave<T>(work: () => Promise<T>): Promise<T> {
  change(1);
  try {
    return await work();
  } finally {
    change(-1);
  }
}

export function SaveOverlay() {
  return <BusyOverlay show={useSyncExternalStore(subscribe, () => running > 0, () => false)} />;
}
