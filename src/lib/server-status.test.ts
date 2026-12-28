import assert from "node:assert/strict";
import test from "node:test";
import { appStateDetails, getStatusDetails, hostDevice, kodadashUrl, versionLabel, resolveKodaDashUrl, type ServerRow } from "./server-status.ts";

const forge: ServerRow = {
  id: "original",
  host: "forge",
  server_version: "1.12.2",
  last_online: new Date().toISOString(),
  base_domain: "kodaserv.eu",
  kodadash_port: 31789,
  kodadash_token: null,
};

test("KodaDash never opens a tokenless URL or uses the MCP token", () => {
  const row = { ...forge, mcp_token: "separate" };
  for (const token of [null, undefined, "", "   "]) {
    assert.equal(kodadashUrl({ ...row, kodadash_token: token }), "");
  }
  const valid = { ...row, kodadash_token: "owner" };
  assert.equal(kodadashUrl({ ...valid, host: "bad/host" }), "");
  assert.equal(kodadashUrl({ ...valid, kodadash_port: 0 }), "");
  assert.equal(kodadashUrl({ ...valid, server_version: "CMD:INSTALL_DB" }), "");
});

test("Forge 1.12.2 waits for the owner token even if the server is already online", async () => {
  let elapsed = 0;
  const url = await resolveKodaDashUrl(forge, async () => [
    { ...forge, id: "another", host: "other", kodadash_token: "wrong" },
    elapsed < 10000 ? forge : { ...forge, kodadash_token: "own+er&?=%" },
  ], async (ms) => { elapsed += ms; });
  assert.equal(url, "https://forge.kodaserv.eu/?token=own%2Ber%26%3F%3D%25");
  assert.equal(new URL(url).searchParams.get("token"), "own+er&?=%");
});

test("KodaDash uses the refreshed token and never exposes the tunnel port", async () => {
  const url = await resolveKodaDashUrl({ ...forge, kodadash_token: "stale" }, async () => [
    { ...forge, kodadash_token: "current", kodadash_port: 32777 },
  ]);
  assert.equal(url, "https://forge.kodaserv.eu/?token=current");
});

test("KodaDash stops on missing access, a reused hostname or an offline server", async () => {
  const previous = { ...forge, kodadash_token: "stale" };
  for (const rows of [[], [{ ...previous, id: "other" }], [{ ...previous, server_version: "OFFLINE|1.12.2" }]]) {
    await assert.rejects(resolveKodaDashUrl(previous, async () => rows), /no longer available/);
  }
});

test("KodaDash reports a missing token after a bounded wait", async () => {
  let calls = 0;
  await assert.rejects(resolveKodaDashUrl(forge, async () => {
    calls++;
    return [forge];
  }, async () => {}), /hasn't synced/);
  assert.equal(calls, 6);
});

test("a missed server heartbeat expires without masking pending commands or hibernation", () => {
  const old = new Date(Date.now() - 60_000).toISOString();
  const fresh = new Date(Date.now() - 10_000).toISOString();
  for (const seen of [old, null, undefined, "broken", new Date(Date.now() + 600_000).toISOString()]) {
    assert.equal(getStatusDetails("1.12.2 | Alex", seen).tone, "offline");
    assert.equal(getStatusDetails("CMD:START", seen).tone, "pending");
    assert.equal(getStatusDetails("HIBERNATED", seen).label, "Hibernated");
    assert.equal(getStatusDetails("DELETED", seen).label, "Deleted");
  }
  assert.equal(getStatusDetails("OFFLINE|1.12.2", fresh).tone, "offline");
  assert.equal(getStatusDetails("1.12.2", fresh).tone, "online");
});

test("a recent app ping cannot keep a stale world or its KodaDash link online", async () => {
  const stale = { ...forge, app_last_ping: new Date().toISOString(),
    last_online: new Date(Date.now() - 90_000).toISOString(), kodadash_token: "unused" };
  await assert.rejects(resolveKodaDashUrl(forge, async () => [stale]), /no longer available/);
});

test("KodaDash refuses missing heartbeats and suspended servers, even with a token", async () => {
  const valid = { ...forge, kodadash_token: "unused" };
  assert.equal(kodadashUrl({ ...valid, is_banned: true }), "");
  for (const row of [{ ...valid, is_banned: true }, { ...valid, last_online: undefined }]) {
    await assert.rejects(resolveKodaDashUrl(valid, async () => [row]), /no longer available/);
  }
  assert.equal(versionLabel(" OFFLINE|1.21.1 "), "1.21.1");
  assert.equal(versionLabel("OFFLINE"), "Unknown");
});

test("host details follow the newest own phone and expire independently of world status", () => {
  const old = { host: "old", app_state: "FOREGROUND", app_last_ping: new Date(Date.now() - 40_000).toISOString() };
  const recent = { host: "fresh", app_state: "BACKGROUND", app_last_ping: new Date(Date.now() - 5_000).toISOString() };
  const guest = { ...recent, host: "shared", is_guest: true, app_last_ping: new Date().toISOString() };
  const skew = { ...recent, app_last_ping: new Date(Date.now() + 600_000).toISOString() };
  assert.equal(hostDevice([skew, recent]), recent);
  assert.equal(appStateDetails(skew.app_state, skew.app_last_ping)?.badge, "OFFLINE");
  assert.equal(hostDevice([guest]), undefined);
  assert.equal(hostDevice([{ ...old, app_last_ping: "invalid" }, old, guest, recent]), recent);
  assert.equal(hostDevice([recent, old]), recent);
  assert.equal(appStateDetails(old.app_state, old.app_last_ping)?.tone, "offline");
  assert.equal(appStateDetails(recent.app_state, recent.app_last_ping)?.tone, "warn");
});

test("an in-flight dashboard open follows a rename only for the same server ID", async () => {
  const old = { ...forge, id: "reused", kodadash_token: "wrong" };
  const moved = { ...forge, host: "new--name", base_domain: "kodanetwork.eu", kodadash_token: "current" };
  assert.equal(await resolveKodaDashUrl(forge, async () => [old, moved]),
    "https://new--name.kodanetwork.eu/?token=current");
  assert.equal(kodadashUrl({ ...moved, base_domain: "invalid.tld" }), "");
});

test("the browser and status API use the same millisecond expiry boundary", () => {
  const now = Date.parse("2026-12-28T15:00:00.000Z");
  const heartbeat = new Date(now - 60_000).toISOString();
  assert.equal(getStatusDetails("1.21", heartbeat, now-1).tone, "online");
  assert.equal(getStatusDetails("1.21", heartbeat, now).tone, "offline");
  assert.equal(getStatusDetails("1.21", heartbeat, now+1).tone, "offline");
});
