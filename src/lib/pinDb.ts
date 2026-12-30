import { rest } from "./db.ts";

/**
 * A customer's trip PIN: four digits, the same for every trip, told to the driver to start it.
 * Made on first use and kept in the settings table (key "pin_<mobile>"), so no database change is needed.
 */
export async function userPin(mobile: string): Promise<string> {
  const key = `pin_${mobile}`;
  const read = async () => {
    const res = await rest(`settings?key=eq.${encodeURIComponent(key)}&select=value`, { cache: "no-store" });
    return ((await res.json()) as { value: string }[])[0]?.value;
  };
  const old = await read();
  if (old) return old;
  const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
  // two first uses at once: the first one stays, both then read it
  await rest("settings?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ key, value: pin }) });
  return (await read()) ?? pin;
}
