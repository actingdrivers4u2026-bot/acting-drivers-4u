import { rest } from "./db.ts";
import type { Lead } from "./leads.ts";
import { allPages, chunks } from "./paging.ts";

const key = (mobile: string) => encodeURIComponent(`lead_${mobile}`);

export async function readLead(mobile: string): Promise<Lead | null> {
  const res = await rest(`settings?key=eq.${key(mobile)}&select=value`, { cache: "no-store" });
  return ((await res.json()) as { value: Lead }[])[0]?.value ?? null;
}

export async function saveLead(mobile: string, lead: Lead): Promise<void> {
  await rest("settings?on_conflict=key", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify({ key: `lead_${mobile}`, value: lead }) });
}

export async function deleteLead(mobile: string): Promise<void> {
  await rest(`settings?key=eq.${key(mobile)}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}

/** Every row, with the name and sign-up date of its owner. */
export async function allLeads(): Promise<(Lead & { mobile: string; name: string | null; joined: string | null })[]> {
  const rows = await allPages(async (offset, limit) => (await (await rest(`settings?key=like.lead_*&select=key,value&order=key.asc&limit=${limit}&offset=${offset}`, { cache: "no-store" })).json()) as { key: string; value: Lead }[]);
  const list = rows.map((r) => ({ ...r.value, mobile: r.key.slice(5) }));
  const users = new Map<string, { name: string | null; created_at?: string }>();
  for (const part of chunks(list.map((x) => x.mobile), 200)) {
    const res = await rest(`users?mobile=in.(${part.map(encodeURIComponent).join(",")})&select=*`, { cache: "no-store" });
    for (const u of (await res.json()) as { mobile: string; name: string | null; created_at?: string }[]) users.set(u.mobile, u);
  }
  return list.map((x) => ({ ...x, name: users.get(x.mobile)?.name ?? null, joined: users.get(x.mobile)?.created_at ?? null }));
}
