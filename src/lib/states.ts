// A district is usable when it is switched on and its state is not switched off.

/** district → state, for the built-in list and the districts the admin added. */
export function stateMap(builtIn: Record<string, string[]>, added: Record<string, string> = {}): Map<string, string> {
  const out = new Map<string, string>(Object.entries(added));
  for (const [state, list] of Object.entries(builtIn)) for (const d of list) out.set(d, state);
  return out;
}

export function activeDistricts(on: string[], statesOff: string[], stateOf: Map<string, string>): string[] {
  const off = new Set(statesOff);
  return on.filter((d) => !off.has(stateOf.get(d) ?? ""));
}
