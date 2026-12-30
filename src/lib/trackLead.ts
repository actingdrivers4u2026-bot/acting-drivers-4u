import type { Stage } from "./leads.ts";

/** Tells the server a logged-in customer is looking. Failures are ignored; the person is never held up. */
export function trackLead(stage: Stage, trip: { kind?: string; date?: string; time?: string; from?: string; to?: string; total?: number } = {}) {
  void fetch("/api/lead", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stage, ...trip }), keepalive: true }).catch(() => undefined);
}
