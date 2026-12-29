import { test } from "node:test";
import assert from "node:assert/strict";
import { listingRequest, moveScreenshot } from "./extension-actions.ts";

const item = { ext_id: "example.ocean", updated_at: "2026-12-29T00:00:00Z" };
test("delete requires the exact id and a listing revision", () => {
  assert.throws(() => listingRequest(item, "delete", "example"));
  assert.throws(() => listingRequest({ ext_id: item.ext_id }, "delete", item.ext_id));
  const req = listingRequest(item, "delete", item.ext_id);
  assert.equal(req.path, "/v1/extensions/example.ocean");
  assert.equal(req.init.method, "DELETE");
  assert.deepEqual(JSON.parse(req.init.body), { updated_at: item.updated_at, confirm: item.ext_id });
});
test("restore and cancel target separate owner actions", () => {
  assert.throws(() => listingRequest(item, "cancel"));
  const cancel = listingRequest(item, "cancel", "", 4);
  assert.equal(cancel.path, "/v1/extensions/example.ocean/cancel");
  assert.equal(JSON.parse(cancel.init.body).version_code, 4);
  const restore = listingRequest(item, "restore");
  assert.equal(restore.path, "/v1/extensions/example.ocean/restore");
  assert.deepEqual(JSON.parse(restore.init.body), { updated_at: item.updated_at });
});
test("reordering leaves the saved listing intact until Save", () => {
  const saved = ["cover","second","third"];
  assert.deepEqual(moveScreenshot(saved, 2, 1), ["cover","third","second"]);
  assert.deepEqual(moveScreenshot(saved, 0, -1), saved);
  assert.deepEqual(saved, ["cover","second","third"]);
});
