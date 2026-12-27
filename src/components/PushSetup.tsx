"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "./AppProvider";

// Push works only inside the Android app (Capacitor). In a normal browser this does nothing,
// and the bell inside the app still shows the notifications.
interface Handle { remove?: () => void }
interface PushPlugin {
  checkPermissions(): Promise<{ receive: string }>;
  requestPermissions(): Promise<{ receive: string }>;
  register(): Promise<void>;
  createChannel?(c: { id: string; name: string; importance: number }): Promise<void>;
  addListener(ev: string, cb: (x: never) => void): Promise<Handle>;
}
interface CapWindow { Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins?: { PushNotifications?: PushPlugin } } }

export const PUSH_TOKEN_KEY = "push_token";

export default function PushSetup() {
  const { user } = useApp();
  const router = useRouter();
  const mobile = user?.mobile;

  useEffect(() => {
    if (!mobile) return;
    const cap = (window as unknown as CapWindow).Capacitor;
    const P = cap?.isNativePlatform?.() ? cap.Plugins?.PushNotifications : undefined;
    if (!P) return;
    const handles: Handle[] = [];
    let live = true;
    (async () => {
      try {
        await P.createChannel?.({ id: "default", name: "Trips and bookings", importance: 4 });
        let perm = await P.checkPermissions();
        if (perm.receive === "prompt" || perm.receive === "prompt-with-rationale") perm = await P.requestPermissions();
        if (perm.receive !== "granted" || !live) return;
        handles.push(
          await P.addListener("registration", ((t: { value: string }) => {
            try {
              localStorage.setItem(PUSH_TOKEN_KEY, t.value);
            } catch {
              /* ignore */
            }
            fetch("/api/push/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: t.value, platform: cap?.getPlatform?.() === "ios" ? "ios" : "android" }) }).catch(() => undefined);
          }) as never),
          // The app is open: Android shows nothing by itself, so refresh the bell.
          await P.addListener("pushNotificationReceived", (() => window.dispatchEvent(new Event("notif-refresh"))) as never),
          // The person tapped a notification: go to the booking, trip or page it is about.
          await P.addListener("pushNotificationActionPerformed", ((a: { notification?: { data?: { url?: string } } }) => {
            const url = a.notification?.data?.url;
            if (typeof url === "string" && url.startsWith("/") && !url.startsWith("//")) router.push(url);
          }) as never),
        );
        await P.register();
      } catch (e) {
        console.warn("push setup failed", e);
      }
    })();
    return () => {
      live = false;
      handles.forEach((h) => h.remove?.());
    };
  }, [mobile, router]);

  return null;
}
