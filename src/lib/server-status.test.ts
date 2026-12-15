import assert from "node:assert/strict";
import test from "node:test";
import { kodadashUrl, resolveKodaDashUrl, type ServerRow } from "./server-status.ts";

const forge: ServerRow = {
  id: "original",
  host: "forge",
  server_version: "1.12.2",
  base_domain: "kodaserv.eu",
  kodadash_port: 31789,
  kodadash_token: null,
};

test("KodaDash never opens a tokenless URL or uses the MCP token", () => {
  const row = { ...forge, mcp_token: "separate" };
  for (const https of [false, true]) {
    for (const token of [null, undefined, "", "   "]) {
      assert.equal(kodadashUrl({ ...row, kodadash_token: token }, https), "");
    }
    const valid = { ...row, kodadash_token: "owner" };
    assert.equal(kodadashUrl({ ...valid, host: "bad/host" }, https), "");
    assert.equal(kodadashUrl({ ...valid, kodadash_port: 0 }, https), "");
    assert.equal(kodadashUrl({ ...valid, server_version: "CMD:INSTALL_DB" }, https), "");
  }
});

test("Forge 1.12.2 waits for the owner token even if the server is already online", async () => {
  let elapsed = 0;
  const url = await resolveKodaDashUrl(forge, true, async () => [
    { ...forge, id: "another", host: "other", kodadash_token: "wrong" },
    elapsed < 10000 ? forge : { ...forge, kodadash_token: "own+er&?=%" },
  ], async (ms) => { elapsed += ms; });
  assert.equal(url, "https://forge.kodaserv.eu/?token=own%2Ber%26%3F%3D%25");
  assert.equal(new URL(url).searchParams.get("token"), "own+er&?=%");
});

test("KodaDash uses the refreshed token and tunnel port, never the cached card", async () => {
  const url = await resolveKodaDashUrl({ ...forge, kodadash_token: "stale" }, false, async () => [
    { ...forge, kodadash_token: "current", kodadash_port: 32777 },
  ]);
  assert.equal(url, "http://forge.kodaserv.eu:32777/?token=current");
});

test("KodaDash stops on missing access, a reused hostname or an offline server", async () => {
  const previous = { ...forge, kodadash_token: "stale" };
  for (const rows of [[], [{ ...previous, id: "other" }], [{ ...previous, server_version: "OFFLINE|1.12.2" }]]) {
    await assert.rejects(resolveKodaDashUrl(previous, true, async () => rows), /no longer available/);
  }
});

test("KodaDash reports a missing token after a bounded wait", async () => {
  let calls = 0;
  await assert.rejects(resolveKodaDashUrl(forge, true, async () => {
    calls++;
    return [forge];
  }, async () => {}), /hasn't synced/);
  assert.equal(calls, 6);
});
