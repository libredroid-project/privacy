import type { EditorFiles } from "./editor-package.worker";

export function processPackage(input: { files: EditorFiles }, signal: AbortSignal): Promise<Uint8Array>;
export function processPackage(input: { bytes: ArrayBuffer }, signal: AbortSignal): Promise<EditorFiles>;
export function processPackage(input: { files: EditorFiles } | { bytes: ArrayBuffer }, signal: AbortSignal) {
  return new Promise<EditorFiles | Uint8Array>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL("./editor-package.worker.ts", import.meta.url), { type: "module" });
    function close() {
      signal.removeEventListener("abort", cancel);
      worker.terminate();
    }
    function cancel() {
      close();
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
    worker.onmessage = ({ data }) => {
      close();
      if (data.error) reject(new Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = worker.onmessageerror = () => {
      close();
      reject(new Error("Could not start the package worker. Reload and try again."));
    };
    try {
      // Detach only downloaded bytes. Editor buffers must remain usable during a save.
      worker.postMessage(input, "bytes" in input ? [input.bytes] : []);
    } catch (err) {
      close();
      reject(err);
    }
  });
}
