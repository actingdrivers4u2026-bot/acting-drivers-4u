// A short memory cache for numbers that are costly to work out and may be a little old. Each server instance keeps its own.
const kept = new Map<string, { until: number; value: Promise<unknown> }>();

/** Runs `load` at most once per `ms` for a key. Callers who arrive while it runs share the same answer. */
export function cached<T>(key: string, ms: number, load: () => Promise<T>, now: number = Date.now()): Promise<T> {
  const hit = kept.get(key);
  if (hit && hit.until > now) return hit.value as Promise<T>;
  for (const [k, v] of kept) if (v.until <= now) kept.delete(k);
  const value = load();
  kept.set(key, { until: now + ms, value });
  // A failure is not kept: the next caller tries again.
  value.catch(() => {
    if (kept.get(key)?.value === value) kept.delete(key);
  });
  return value;
}
