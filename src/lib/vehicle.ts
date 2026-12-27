/** "tn 09 ab-1234" -> "TN09AB1234". Returns "" when it is not an Indian registration number (state series or BH series). */
export function vehicleNo(input: unknown): string {
  const s = typeof input === "string" ? input.toUpperCase().replace(/[\s.-]/g, "") : "";
  return /^([A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/.test(s) ? s : "";
}
