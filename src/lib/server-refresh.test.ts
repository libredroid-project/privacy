import assert from "node:assert/strict";
import test from "node:test";
import { createServerRefresh, type ServerList } from "./server-refresh.ts";
import type { ServerRow } from "./server-status.ts";

function fixture() {
  const pending: { signal: AbortSignal; resolve(rows: ServerRow[]): void; reject(error: Error): void }[] = [];
  const changes: Partial<ServerList>[] = [];
  const loader = createServerRefresh(
    (signal) => new Promise<ServerRow[]>((resolve, reject) => pending.push({ signal, resolve, reject })),
    (change) => changes.push(change),
  );
  return { ...loader, pending, changes };
}

test("polling coalesces overlapping reads and late replies cannot undo a manual refresh", async () => {
  const loader = fixture();
  const slow = loader.refresh(true);
  await loader.refresh(true);
  assert.equal(loader.pending.length, 1);
  const retry = loader.refresh();
  assert.ok(loader.pending[0].signal.aborted);
  loader.pending[1].resolve([{ host: "new" }]);
  await retry;
  loader.pending[0].resolve([{ host: "old" }]);
  await slow;
  assert.deepEqual(loader.changes, [{ loading: true }, { servers: [{ host: "new" }], loading: false, error: "" }]);
});

test("sign-out cancels active work and discards late results and queued retries", async () => {
  const loader = fixture();
  const call = loader.refresh(true);
  loader.dispose();
  assert.ok(loader.pending[0].signal.aborted);
  loader.pending[0].reject(new Error("late error"));
  await call;
  await loader.refresh();
  assert.deepEqual(loader.changes, []);
  assert.equal(loader.pending.length, 1);
});

test("a hung request releases the next poll and cannot replace its result", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const loader = fixture();
  const stuck = loader.refresh();
  t.mock.timers.tick(12_000);
  assert.ok(loader.pending[0].signal.aborted);
  assert.match(loader.changes.at(-1)?.error ?? "", /timed out/);
  const next = loader.refresh(true);
  loader.pending[1].resolve([]);
  await next;
  loader.pending[0].resolve([{ host: "stale" }]);
  await stuck;
  assert.deepEqual(loader.changes.at(-1), { servers: [], loading: false, error: "" });
});

test("an unsuccessful background refresh reports the error and a successful retry clears it", async () => {
  const loader = fixture();
  const call = loader.refresh(true);
  loader.pending[0].reject(new Error("network down"));
  await call;
  assert.deepEqual(loader.changes.at(-1), { loading: false, error: "network down" });
  const retry = loader.refresh();
  loader.pending[1].resolve([{ host: "restored" }]);
  await retry;
  assert.equal(loader.changes.at(-1)?.error, "");
});
