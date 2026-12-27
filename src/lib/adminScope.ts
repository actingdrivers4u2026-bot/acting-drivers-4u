export interface AdminCtx {
  mobile: string;
  name: string;
  role: "super" | "admin" | "area";
  /** empty for super (all districts) */
  districts: string[];
  canViewDocs: boolean;
}

/** Super admins and full admins see everything. Area admins see only their districts, and nothing that has no district. */
export const inScope = (a: AdminCtx, district: string | null | undefined): boolean =>
  a.role !== "area" || (!!district && a.districts.includes(district));

/** PostgREST filter for a list query, or "" for super admins. */
export function scopeFilter(a: AdminCtx, column = "district"): string {
  if (a.role !== "area") return "";
  const list = a.districts.length ? a.districts.map((d) => `"${d.replace(/"/g, "")}"`).join(",") : '"-"';
  return `&${column}=in.(${encodeURIComponent(list)})`;
}
