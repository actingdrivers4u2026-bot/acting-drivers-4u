"use client";
import { Capacitor, registerPlugin } from "@capacitor/core";

/** One contact chosen by the person. The app never reads the rest of the contact list. */
export interface PickedContact {
  name: string;
  mobile: string;
}

// The installed Android app: android/.../ContactPickPlugin.java. Older installed apps do not have it.
const Native = registerPlugin<{ pick(): Promise<Partial<PickedContact>> }>("ContactPick");

type WebContacts = { select(fields: string[], opts: { multiple: boolean }): Promise<{ name?: string[]; tel?: string[] }[]> };
// Chrome on Android has its own picker; iPhone and computers do not.
const web = () => (typeof navigator !== "undefined" ? (navigator as { contacts?: WebContacts }).contacts : undefined);

export const canPickContact = () => Capacitor.isPluginAvailable("ContactPick") || (!Capacitor.isNativePlatform() && !!web()?.select);

/** null when the person closes the list without choosing. */
export async function pickContact(): Promise<PickedContact | null> {
  try {
    if (Capacitor.isPluginAvailable("ContactPick")) {
      const c = await Native.pick();
      return c.mobile ? { name: c.name ?? "", mobile: c.mobile } : null;
    }
    const [c] = (await web()?.select(["name", "tel"], { multiple: false })) ?? [];
    return c?.tel?.[0] ? { name: c.name?.[0] ?? "", mobile: c.tel[0] } : null;
  } catch {
    return null;
  }
}
