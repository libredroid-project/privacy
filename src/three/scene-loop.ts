// Share visibility handling across WebGL scenes and the app recording. Each subscription
// owns exactly one observer and never needs a timer to check for visibility.
export function watchVisibility(container: Element, margin: number, change: (visible: boolean) => void) {
  let inView = typeof IntersectionObserver === "undefined";
  let visible = false;
  let watching = true;
  const update = () => {
    if (!watching) return;
    const next = inView && !document.hidden;
    if (next === visible) return;
    visible = next;
    change(next);
  };
  const observer = inView ? undefined : new IntersectionObserver((entries) => {
    inView = entries[entries.length - 1]?.isIntersecting ?? false;
    update();
  }, { rootMargin: `${margin}px` });
  observer?.observe(container);
  document.addEventListener("visibilitychange", update);
  update();
  return () => {
    watching = false;
    observer?.disconnect();
    document.removeEventListener("visibilitychange", update);
  };
}

/** Fetch code on approach. A late module cannot mount after React tears down the host. */
export function deferScene<T>(
  host: Element,
  load: () => Promise<T>,
  mount: (module: T) => { dispose: () => void },
  fallback: () => void,
) {
  let disposed = false;
  let started = false;
  let scene: ReturnType<typeof mount> | undefined;
  const stop = watchVisibility(host, 240, (visible) => {
    if (!visible || started) return;
    started = true;
    void load().then((module) => {
      if (!disposed) scene = mount(module);
    }).catch(() => { if (!disposed) fallback(); }).finally(() => stop());
  });
  return () => {
    if (disposed) return;
    disposed = true;
    stop();
    scene?.dispose();
  };
}

/** On software renderers allow the GPU to finish before asking for another frame. */
export function runScene(
  host: Element,
  draw: (dt: number) => void,
  software: { gl: WebGL2RenderingContext; delay: number } | null,
) {
  let running = false;
  let lastTime = 0;
  let frame: number | undefined;
  let timer: number | undefined;
  let fence: WebGLSync | null = null;

  function releaseFence() {
    if (software && fence) software.gl.deleteSync(fence);
    fence = null;
  }

  function stop() {
    running = false;
    if (frame !== undefined) window.cancelAnimationFrame(frame);
    if (timer !== undefined) window.clearTimeout(timer);
    frame = timer = undefined;
    releaseFence();
  }

  function drawAgain() { step(performance.now()); }

  function waitForGpu() {
    if (!running || !software) return;
    const { gl, delay } = software;
    if (fence && gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.UNSIGNALED) {
      timer = window.setTimeout(waitForGpu, 8);
      return;
    }
    releaseFence();
    timer = window.setTimeout(drawAgain, delay);
  }

  function step(now: number) {
    if (!running) return;
    frame = timer = undefined;
    const dt = Math.max(0, (now - lastTime) / 1000);
    lastTime = now;
    draw(dt);
    if (!running) return;
    if (!software) {
      frame = window.requestAnimationFrame(step);
      return;
    }
    const { gl, delay } = software;
    if (typeof gl.fenceSync !== "function") {
      timer = window.setTimeout(drawAgain, delay);
      return;
    }
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    timer = window.setTimeout(waitForGpu, 8);
  }

  const unwatch = watchVisibility(host, 0, (visible) => {
    if (!visible) return stop();
    running = true;
    lastTime = performance.now();
    step(lastTime);
  });
  return () => {
    unwatch();
    stop();
  };
}
