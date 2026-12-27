export const ASPECTS = ["safety", "punctuality", "behaviour", "carCare", "overall"] as const;
export type Aspect = (typeof ASPECTS)[number];

export interface RatingInput {
  safety: number;
  punctuality: number;
  behaviour: number;
  carCare: number;
  overall: number;
  comment: string;
}

export type RatingCheck = { ok: true; value: RatingInput } | { ok: false; error: string };

export function parseRating(b: unknown): RatingCheck {
  const o = (b ?? {}) as Record<string, unknown>;
  const out: Record<string, number> = {};
  for (const k of ASPECTS) {
    const n = o[k];
    if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 5) return { ok: false, error: "INVALID_RATING" };
    out[k] = n;
  }
  const comment =
    typeof o.comment === "string" ? o.comment.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 300) : "";
  return { ok: true, value: { ...(out as Omit<RatingInput, "comment">), comment } };
}

export interface RatingRow {
  safety: number;
  punctuality: number;
  behaviour: number;
  car_care: number;
  overall: number;
  comment: string | null;
  created_at: string;
}

export interface Summary {
  count: number;
  avg: Record<Aspect, number> | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function summarize(rows: RatingRow[]): Summary {
  if (rows.length === 0) return { count: 0, avg: null };
  const mean = (f: (r: RatingRow) => number) => r1(rows.reduce((s, r) => s + f(r), 0) / rows.length);
  return {
    count: rows.length,
    avg: {
      safety: mean((r) => r.safety),
      punctuality: mean((r) => r.punctuality),
      behaviour: mean((r) => r.behaviour),
      carCare: mean((r) => r.car_care),
      overall: mean((r) => r.overall),
    },
  };
}
