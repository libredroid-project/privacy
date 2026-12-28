import test from "node:test";
import assert from "node:assert/strict";
import { zipSync } from "fflate";
import { buildPackage, initial, project, unpack, presets, ink, contrast } from "./studio.ts";
import { themeProblem } from "./extension-themes.ts";
test("theme-only and monitor builds disclose exactly the capabilities they include", async () => {
  for (const dashboard of [false, true]) {
    const file = buildPackage({ ...initial, dashboard, commands: "list\nlist\ntime query daytime" });
    const files = unpack(new Uint8Array(await file.arrayBuffer()));
    const m = JSON.parse(new TextDecoder().decode(files["manifest.json"]));
    assert.deepEqual(m.permissions, dashboard ? ["servers.read"] : []);
    assert.equal(!!files["monitor.html"], dashboard);
    assert.deepEqual(m.contributes.ui.console_chips, ["list", "time query daytime"]);
    assert.equal(themeProblem(m.contributes.themes), "");
  }
});
test("studio and installer bounds", () => {
  const [theme] = project(initial).manifest.contributes.themes;
  for (const input of [
    [theme, theme],
    {},
    [null],
    [{ ...theme, cardRadius: -1 }],
    [{ ...theme, lightColors: { extra: "#000000" } }],
    [{ ...theme, colors: [] }],
    [{ ...theme, buttonRadius: 4.2 }],
  ])
    assert.ok(themeProblem(input));
  assert.throws(() => buildPackage({ ...initial, id: "../file" }));
  assert.throws(() => unpack(zipSync({ "../a": new Uint8Array() })));
  assert.throws(() => unpack(zipSync({ large: new Uint8Array(5 * 1024 * 1024 + 1) })));
});
test("both variants of every preset have readable labels", () => {
  for (const pair of Object.values(presets))
    for (const p of Object.values(pair)) {
      assert.ok(contrast(p.text, p.card) >= 4.5 && contrast(p.text_dim, p.surface) >= 4.5);
      assert.ok(contrast(ink(p.primary), p.primary) >= 4.5);
    }
});
