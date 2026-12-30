import { test } from "node:test";
import assert from "node:assert/strict";
import { shareKey } from "./tripCodes.ts";

test("the share key is stable, and absent without a token", async () => {
  const b = { token_hash: "abc" };
  assert.match((await shareKey(b))!, /^[0-9a-f]{24}$/);
  assert.equal(await shareKey(b), await shareKey(b));
  assert.equal(await shareKey({}), null);
});
