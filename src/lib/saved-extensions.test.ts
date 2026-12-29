// SPDX-License-Identifier: GPL-3.0-only
import { test } from "node:test";
import assert from "node:assert/strict";
import { hasUpdate, setSaved, parseSaved } from "./saved-extensions.ts";

test("saved releases only signal newer public builds", () => {
  const saved = setSaved(new Map(), "eu.compass", 9);
  assert(!hasUpdate(saved, "eu.compass", 9));
  assert(!hasUpdate(saved, "eu.compass", 8));
  assert(!hasUpdate(saved, "eu.compass"));
  assert(!hasUpdate(saved, "eu.other", 10));
  assert(!hasUpdate(saved, "eu.compass", Infinity));
  assert(hasUpdate(saved, "eu.compass", 10));
  const read = setSaved(saved, "eu.compass", 10);
  assert(!hasUpdate(read, "eu.compass", 10));
  assert.equal(setSaved(read, "eu.compass", 8).get("eu.compass"), 10);
  assert.equal(saved.get("eu.compass"), 9);
});

test("saved IDs round-trip locally and can be individually removed", () => {
  const saved = setSaved(setSaved(new Map(), "eu.compass", 9), "org.test-2", 28);
  assert.deepEqual(parseSaved(JSON.stringify([...saved])), saved);
  const updated = setSaved(saved, "eu.compass", null);
  assert.deepEqual([...updated], [["org.test-2", 28]]);
  assert.equal(setSaved(updated, "org.no", -11).size, 1);
});

test("unreadable preferences and malformed records do not hide the store", () => {
  for (const text of [null, "", "oops", "null", "{}", "4", "[null]", "[]", "x".repeat(1024 * 1024 + 1)]) {
    assert.equal(parseSaved(text).size, 0);
  }
  const dirty = [["bad id", 5], null, [], {}, [6, 8], ["ok", 1.5], ["ok", "99"], ["a", -1],
    ["a", 0], ["a", 9], ["a", 3], ["b", 32, "extra"], ["a".repeat(500), 12]];
  assert.deepEqual([...parseSaved(JSON.stringify(dirty))], [["a", 9]]);
});
