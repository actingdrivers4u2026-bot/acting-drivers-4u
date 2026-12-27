// The database returns at most 1000 rows in one answer, so anything that may be longer is read in pages.
export const DB_PAGE = 1000;

export async function allPages<T>(load: (offset: number, limit: number) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let offset = 0; ; offset += DB_PAGE) {
    const rows = await load(offset, DB_PAGE);
    out.push(...rows);
    if (rows.length < DB_PAGE) return out;
  }
}

/** Cuts a long list into pieces, to keep a request address short. */
export const chunks = <T>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
