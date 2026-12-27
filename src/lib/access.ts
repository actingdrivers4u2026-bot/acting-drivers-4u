import { hashToken } from "./booking.ts";

/** A booking can be seen or cancelled by its owner (logged in) or by someone holding its secret link token. */
export async function canAccess(
  b: { token_hash: string | null; user_mobile: string | null },
  token: string,
  session: { mobile: string } | null,
): Promise<boolean> {
  if (session && b.user_mobile && session.mobile === b.user_mobile) return true;
  if (!token || !/^[0-9a-f]{32}$/.test(token) || !b.token_hash) return false;
  return b.token_hash === (await hashToken(token));
}
