import assert from "node:assert/strict";
import test from "node:test";
import docs from "../generated/docs.json" with { type: "json" };
import { ENGINES } from "../three/choreography.ts";

test("the published hosting guides have working anchors and search entries", () => {
  const sections = docs.groups.flatMap(group => group.sections);
  const anchors = new Set(sections.map(section => section.id));
  for (const section of sections) {
    for (const [, id] of section.html.matchAll(/\bid="([^"]+)"/g)) anchors.add(id);
  }
  const links = ENGINES.flatMap(engine => engine.guide ? [engine.guide] : []);
  for (const link of [...links, "/docs#databases", "/docs#bedrock"]) {
    const id = link.split("#")[1];
    const section = sections.find(item => item.id === id);
    assert.ok(section, `Missing ${link}. Run npm run docs after changing the guides.`);
    const entries = docs.index.filter(item => item.s === id);
    assert.ok(entries.length > 0, `Missing search entry for ${id}`);
    for (const entry of entries) assert.ok(anchors.has(entry.a), `Missing search anchor ${entry.a}`);
    for (const [, target] of section.html.matchAll(/href="#([^"]+)"/g)) {
      assert.ok(anchors.has(target), `Missing target ${target} in ${id}`);
    }
  }
});
