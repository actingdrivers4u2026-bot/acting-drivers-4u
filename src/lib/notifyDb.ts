import { rest } from "./db.ts";

export interface NotificationRow { id: number; kind: string; title: string; body: string; url: string | null; ref: string | null; created_at: string; read_at: string | null }

const enc = encodeURIComponent;

export async function insertNotification(n: { mobile: string; kind: string; title: string; body: string; url?: string; ref?: string }) {
  await rest("notifications", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...n, url: n.url ?? null, ref: n.ref ?? null }) });
}
/** A read notification is listed for this long; an unread one stays until it is tapped. */
const KEEP_DAYS = 2;

export async function listNotifications(mobile: string, page = { offset: 0, limit: 50 }): Promise<NotificationRow[]> {
  const since = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
  const res = await rest(`notifications?mobile=eq.${enc(mobile)}&or=(read_at.is.null,created_at.gte.${since})&select=id,kind,title,body,url,ref,created_at,read_at&order=created_at.desc,id.desc&limit=${page.limit + 1}&offset=${page.offset}`, { cache: "no-store" });
  return (await res.json()) as NotificationRow[];
}
export async function unreadCount(mobile: string): Promise<number> {
  const res = await rest(`notifications?mobile=eq.${enc(mobile)}&read_at=is.null&select=id&limit=100`, { cache: "no-store" });
  return ((await res.json()) as unknown[]).length;
}
export async function markAllRead(mobile: string) {
  await rest(`notifications?mobile=eq.${enc(mobile)}&read_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ read_at: new Date().toISOString() }) });
}
export async function markRead(mobile: string, id: number) {
  await rest(`notifications?mobile=eq.${enc(mobile)}&id=eq.${id}&read_at=is.null`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ read_at: new Date().toISOString() }) });
}
export async function saveToken(token: string, mobile: string, platform: string) {
  await rest("push_tokens?on_conflict=token", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ token, mobile, platform, updated_at: new Date().toISOString() }),
  });
}
export async function deleteToken(token: string, mobile?: string) {
  await rest(`push_tokens?token=eq.${enc(token)}${mobile ? `&mobile=eq.${enc(mobile)}` : ""}`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
}
export async function tokensFor(mobile: string): Promise<string[]> {
  const res = await rest(`push_tokens?mobile=eq.${enc(mobile)}&select=token&limit=10&order=updated_at.desc`, { cache: "no-store" });
  return ((await res.json()) as { token: string }[]).map((r) => r.token);
}
