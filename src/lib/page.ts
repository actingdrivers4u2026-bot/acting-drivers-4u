export const PAGE_SIZE = 15;

/** `offset` and `limit` from a list request, kept within safe bounds. */
export function pageParams(req: Request): { offset: number; limit: number } {
  const p = new URL(req.url).searchParams;
  const n = (k: string, fallback: number, min: number, max: number) => {
    const v = Math.trunc(Number(p.get(k) ?? fallback));
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
  };
  return { offset: n("offset", 0, 0, 100_000), limit: n("limit", PAGE_SIZE, 1, 100) };
}

/** Queries ask for one row more than the page, which shows whether there is a next page. */
export const paged = <T>(rows: T[], limit: number) => ({ items: rows.slice(0, limit), more: rows.length > limit });
