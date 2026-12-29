import { test } from "node:test";
import assert from "node:assert/strict";
import { newestApproved, releaseDiff, releasePair } from "./release-diff.ts";
import { latestVersion, reviewStatus, type DevVersion, type DevExtension } from "../developer/types.ts";

const version = (version_code: number, status: DevVersion["status"] = "APPROVED"): DevVersion =>
  ({ version_code, status, version: "1." + version_code });
const versions = [version(3, "REJECTED"), version(1), version(4, "PENDING"), version(2)];

test("pending changes compare with the last approval and explicit selection can reverse the order", () => {
  const before = JSON.stringify(versions);
  const pair = releasePair(versions, null);
  assert.equal(pair?.baseline.version_code, 2);
  assert.equal(pair?.target.version_code, 4);
  const reverse = releasePair(versions, {from:4, to:1});
  assert.equal(reverse?.baseline.version_code, 4);
  assert.equal(reverse?.target.version_code, 1);
  assert.equal(releasePair(versions, {from:99, to:3})?.baseline.version_code, 2);
  assert.equal(releasePair(versions, {from:1, to:1})?.baseline.version_code, 4);
  assert.equal(JSON.stringify(versions), before);
  assert.equal(newestApproved(versions)?.version_code, 2);
  assert.equal(releasePair([], null), null);
  assert.equal(releasePair([version(1)], null), null);
  assert.equal(releasePair([version(1), version(1)], null), null);
});

test("permissions, file sizes, minimum build zero and equal archives remain distinct", () => {
  const before = { permissions: ["storage","servers.read"], min_app_version: 0, file_size: 30001, sha256:"a".repeat(64) };
  const after = { permissions: ["servers.read","console.send","console.send"], min_app_version: 8700, file_size: 30000, sha256:"A".repeat(64) };
  assert.deepEqual(releaseDiff(before, after), {
    permissions:{added:["console.send"],removed:["storage"],kept:["servers.read"]},
    build:8700, bytes:-1, identical:true,
  });
  assert.equal(releaseDiff(after,before).bytes,1);
  assert.equal(releaseDiff(after,before).build,-8700);
  assert.equal(releaseDiff(after,{...before,sha256:"b".repeat(64)}).identical,false);
  assert.deepEqual(releaseDiff(before,{permissions:[]}).permissions?.removed,before.permissions);
});

test("unknown metadata must not look like permission removal, a zero-byte package or an unrestricted build", () => {
  const a = {permissions:["servers.read"],min_app_version:8500,file_size:0,sha256:"invalid"};
  assert.deepEqual(releaseDiff(a,{}),{permissions:null, build:null, bytes:null, identical:null});
  assert.equal(releaseDiff(a,{file_size:1024}).bytes,null);
});

test("the pending filter matches an approved extension with an update under review", () => {
  const listing: DevExtension = { ext_id:"demo.compass", name:"Compass", status:"APPROVED", versions, downloads:1 };
  assert.equal(reviewStatus(listing),"PENDING");
  assert.equal(latestVersion(listing)?.version_code,4);
  assert.equal(reviewStatus({...listing,versions:[version(2)]}),"APPROVED");
});
