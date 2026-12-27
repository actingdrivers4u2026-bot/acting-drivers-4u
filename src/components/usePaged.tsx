"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PAGE_SIZE } from "@/lib/page";
import { useApp } from "./AppProvider";

interface State<T> {
  key: string;
  items: T[];
  more: boolean;
  data: Record<string, unknown>;
}

// Lists already seen in this visit, so coming back shows them at once and keeps the scroll position.
const cache = new Map<string, State<unknown>>();
const idOf = (x: unknown) => {
  const o = x as { ref?: string; id?: number };
  return o.ref ?? o.id;
};

/**
 * A list that loads a page at a time as the user scrolls. `url` answers with `{ items, more }`.
 * `owner` is the logged-in mobile, so one person's cached list is never shown to another.
 */
export function usePaged<T>(url: string | null, owner: string) {
  const key = url ? `${owner}|${url}` : "";
  const [state, setState] = useState<State<T> | null>(null);
  const [error, setError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [end, setEnd] = useState<HTMLElement | null>(null);
  const live = useRef(key);
  const busy = useRef("");

  const get = useCallback(
    async (offset: number, limit: number) => {
      const r = await fetch(`${url}${url!.includes("?") ? "&" : "?"}offset=${offset}&limit=${limit}`, { cache: "no-store" });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()) as { items: T[]; more: boolean } & Record<string, unknown>;
    },
    [url],
  );
  const keep = useCallback((s: State<T>) => {
    cache.set(s.key, s);
    if (live.current === s.key) setState(s);
  }, []);

  useEffect(() => {
    live.current = key;
    setError(false);
    setMoreError(false);
    if (!key) return;
    const seen = cache.get(key) as State<T> | undefined;
    if (seen) setState(seen);
    get(0, Math.min(100, Math.max(PAGE_SIZE, seen?.items.length ?? 0)))
      .then(({ items, more, ...data }) => keep({ key, items, more, data }))
      .catch(() => !seen && live.current === key && setError(true));
  }, [key, get, keep]);

  const cur = state?.key === key ? state : ((cache.get(key) as State<T> | undefined) ?? null);

  const loadMore = useCallback(async () => {
    if (!cur?.more || busy.current === cur.key) return;
    busy.current = cur.key;
    setMoreError(false);
    try {
      const d = await get(cur.items.length, PAGE_SIZE);
      const have = new Set(cur.items.map(idOf));
      keep({ ...cur, items: [...cur.items, ...d.items.filter((x) => !have.has(idOf(x)))], more: d.more });
    } catch {
      setMoreError(true);
    } finally {
      busy.current = "";
    }
  }, [cur, get, keep]);

  // The next page is asked for a little before the end of the list comes on screen.
  useEffect(() => {
    if (!end) return;
    const o = new IntersectionObserver((e) => e[0].isIntersecting && loadMore(), { rootMargin: "300px" });
    o.observe(end);
    return () => o.disconnect();
  }, [end, loadMore]);

  return { items: cur?.items ?? null, more: !!cur?.more, data: cur?.data ?? {}, error, moreError, loadMore, setEnd };
}

/** Goes under a paged list. */
export function ListEnd({ list }: { list: { more: boolean; moreError: boolean; loadMore: () => void; setEnd: (el: HTMLElement | null) => void } }) {
  const { tr } = useApp();
  if (!list.more) return null;
  if (list.moreError) return <button type="button" className="btn alt" onClick={list.loadMore}>{tr.t("loadMore")}</button>;
  return (
    <div ref={list.setEnd} className="listend" role="status" aria-label={tr.t("loading")}>
      <i />
    </div>
  );
}

/** Placeholder cards shown while the first page loads. */
export function ListSkeleton() {
  const { tr } = useApp();
  return (
    <div role="status" aria-label={tr.t("loading")}>
      {[0, 1, 2].map((n) => (
        <div className="card skel" key={n}>
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}
