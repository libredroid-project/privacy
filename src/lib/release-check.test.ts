import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectPackage, reviewPackage } from "../developer/preflight.ts";
import type { DevExtension } from "../developer/types.ts";

const extension: DevExtension = {
  ext_id: "demo.compass", name: "Compass", downloads: 0, status: "APPROVED",
  summary: "Check server activity.", description: "Check your server activity in a separate tab.", license: "MIT",
  versions: [{ version_code: 3, version: "1.2.0", status: "APPROVED" }],
};
const options = { version: "1.3.0", versionCode: 4, permissions: ["servers.read"], minAppVersion: 8535, changelog: "List all servers." };
const bytes = (value: string) => new TextEncoder().encode(value);
function files(changes = {}) {
  const manifest = { schema: 1, name: "Compass", id: extension.ext_id, license: "MIT",
    ui: { entry: "index.html" }, ...options, ...changes };
  return { "manifest.json": bytes(JSON.stringify(manifest)), "index.html": bytes("<html>List</html>") };
}

test("editing a release only updates form checks and leaves the package audit intact", () => {
  const audit = inspectPackage(extension, files());
  const original = JSON.stringify(audit);
  const report = reviewPackage(audit, options);
  assert.deepEqual(report.checks.filter(check => check.level === "fail"), []);
  assert.equal(report.ok, true);
  const changed = reviewPackage(audit, { ...options, permissions: ["storage"], minAppVersion: 8400, versionCode: 3 });
  assert.equal(changed.ok, false);
  assert.deepEqual(changed.checks.filter(check => check.level === "fail").map(check => check.id).sort(), [
    "manifest.min_app_sync", "manifest.permissions_sync", "manifest.version_code", "release.code_higher",
  ]);
  assert.equal(JSON.stringify(audit), original);
  assert.deepEqual(reviewPackage(audit, options), report);
});

test("permissions must be unique strings and the app build must be an integer", () => {
  for (const permissions of ["servers.read", [null], [1], ["servers.read","servers.read"]]) {
    const audit = inspectPackage(extension, files({ permissions }));
    assert.equal(audit.checks.find(c => c.id === "manifest.permission_format")?.level, "fail");
  }
  for (const minAppVersion of [-1, 0.1, 1000000001]) {
    const audit = inspectPackage(extension, files({ minAppVersion }));
    assert.equal(audit.checks.find(c => c.id === "manifest.min_app")?.level, "fail");
  }
});

test("compressed and unpacked limits are separate and Android can read the manifest", () => {
  const packageFiles: Record<string, Uint8Array> = files();
  const part = new Uint8Array(4 * 1024 * 1024);
  for (let i=0; i<6; i++) packageFiles[i+".bin"] = part;
  const size = () => inspectPackage(extension, packageFiles).checks.find(c => c.id === "package.size");
  assert.equal(size()?.level, "warn");
  for (let i=6; i<16; i++) packageFiles[i+".bin"] = part;
  assert.equal(size()?.level, "fail");
  const huge = inspectPackage(extension, files({ description: "a".repeat(256 * 1024) }));
  assert.equal(huge.manifest, null);
  assert.equal(huge.checks.find(c => c.id === "manifest.json")?.level, "fail");
});

test("invalid archives cannot become reviewable through edits", () => {
  const invalid: Record<string, Uint8Array>[] = [{}, {"manifest.json": bytes("false")}, files({schema:9}), files({id:"wrong.id"})];
  for (const archive of invalid) {
    const report = reviewPackage(inspectPackage(extension,archive),options);
    assert.equal(report.ok,false);
    assert.ok(report.fails);
  }
});
