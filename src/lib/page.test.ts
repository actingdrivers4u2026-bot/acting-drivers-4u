import test from "node:test";
import assert from "node:assert/strict";
import { pageParams, paged } from "./page.ts";

const q = (s: string) => pageParams(new Request("http://x/api?" + s));

test("page parameters default and stay within bounds", () => {
  assert.deepEqual(q(""), { offset: 0, limit: 15 });
  assert.deepEqual(q("offset=30&limit=15"), { offset: 30, limit: 15 });
  assert.deepEqual(q("offset=-5&limit=9999"), { offset: 0, limit: 100 });
  assert.deepEqual(q("offset=abc&limit=abc"), { offset: 0, limit: 15 });
});

test("the extra row only says that there is more", () => {
  assert.deepEqual(paged([1, 2, 3], 2), { items: [1, 2], more: true });
  assert.deepEqual(paged([1, 2], 2), { items: [1, 2], more: false });
});
