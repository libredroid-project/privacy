import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { deferScene, runScene } from "./scene-loop.ts";

function fixture(t: TestContext) {
  const events = Object.assign(new EventTarget(), { hidden: false });
  let observer!: (entries: { isIntersecting: boolean }[]) => void;
  class Observer {
    constructor(callback: typeof observer) { observer = callback; }
    observe() {}
    disconnect() {}
  }
  let frame: FrameRequestCallback | undefined;
  let timer: (() => void) | undefined;
  const clock = {
    requestAnimationFrame(run: FrameRequestCallback) { frame = run; return 0; },
    cancelAnimationFrame(id: number) { assert.equal(id, 0); frame = undefined; },
    setTimeout(run: () => void) { timer = run; return 7; },
    clearTimeout(id: number) { assert.equal(id, 7); timer = undefined; },
  };
  const globals = { document: events, IntersectionObserver: Observer, window: clock };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  return {
    host: {} as Element,
    visible: (isIntersecting: boolean) => observer([{ isIntersecting }]),
    hidden(value: boolean) { events.hidden = value; events.dispatchEvent(new Event("visibilitychange")); },
    get frame() { return frame; },
    get timer() { return timer; },
  };
}

test("GPU scenes run a single loop, stop completely offscreen and restart without a time jump", (t) => {
  const f = fixture(t);
  const frames: number[] = [];
  const stop = runScene(f.host, (dt) => frames.push(dt), null);
  assert.equal(f.frame, undefined);
  f.visible(true);
  f.visible(true);
  assert.deepEqual(frames, [0]);
  assert.ok(typeof f.frame === "function");
  f.hidden(true);
  assert.equal(f.frame, undefined);
  assert.equal(f.timer, undefined);
  f.visible(false);
  f.hidden(false);
  assert.equal(f.frame, undefined);
  f.visible(true);
  assert.deepEqual(frames, [0, 0]);
  stop();
  f.visible(false);
  f.visible(true);
  assert.equal(f.frame, undefined);
  assert.equal(frames.length, 2);
});

test("software rendering releases its GPU fence and timer when the tab hides", (t) => {
  const f = fixture(t);
  let liveFences = 0;
  const gl = {
    fenceSync() { liveFences++; return {}; },
    deleteSync() { liveFences--; },
    flush() {},
    getSyncParameter: () => 1,
    UNSIGNALED: 1,
  } as unknown as WebGL2RenderingContext;
  const stop = runScene(f.host, () => {}, { gl, delay: 85 });
  f.visible(true);
  assert.equal(liveFences, 1);
  f.timer?.();
  f.hidden(true);
  assert.equal(f.timer, undefined);
  assert.equal(liveFences, 0);
  f.hidden(false);
  assert.equal(liveFences, 1);
  stop();
  assert.equal(liveFences, 0);
  assert.equal(f.timer, undefined);
});

test("late imports never mount a scene after its host goes away", async (t) => {
  const f = fixture(t);
  let loads = 0;
  let mounts = 0;
  const stop = deferScene(f.host, async () => ++loads, () => {
    mounts++;
    return { dispose() {} };
  }, () => assert.fail());
  f.hidden(true);
  f.visible(true);
  assert.equal(loads, 0);
  f.hidden(false);
  f.visible(false);
  f.visible(true);
  stop();
  await Promise.resolve();
  assert.equal(loads, 1);
  assert.equal(mounts, 0);
});

test("a failed WebGL import keeps the static preview and triggers one fallback", async (t) => {
  const f = fixture(t);
  let failed = 0;
  const stop = deferScene(f.host, async () => { throw new Error("offline"); }, () => assert.fail(), () => failed++);
  f.visible(true);
  await new Promise<void>((resolve) => setImmediate(resolve));
  assert.equal(failed, 1);
  stop();
});
