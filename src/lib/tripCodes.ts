// The family share key. It comes from the booking's stored token hash, so no database column is needed.
import { hashToken } from "./booking.ts";

/** The secret part of the link sent to family. */
export async function shareKey(b: { token_hash?: string | null }): Promise<string | null> {
  return b.token_hash ? (await hashToken("share:" + b.token_hash)).slice(0, 24) : null;
}
