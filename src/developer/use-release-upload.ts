import { useEffect, useRef, useState } from "react";
import { InterruptedRelease, publishErrorText, publishVersion, type PublishOptions } from "./publish";
import type { DevExtension } from "./types";

export function useReleaseUpload(ext: DevExtension, active: boolean, nextCode: number) {
  const [interrupted, setInterrupted] = useState<InterruptedRelease | null>(null);
  const request = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setInterrupted(null);
    setBusy(false);
    setStage("");
    setError("");
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [ext.ext_id, nextCode, active]);

  async function submit(
    prepare: (signal: AbortSignal) => Uint8Array | Promise<Uint8Array>,
    options: PublishOptions,
  ): Promise<boolean> {
    if (!active || request.current) return false;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError("");
    const progress = { signal: controller.signal, stage: setStage };
    try {
      if (interrupted) await interrupted.resume(progress);
      else {
        setStage("Preparing the package…");
        const bytes = await prepare(controller.signal);
        controller.signal.throwIfAborted();
        await publishVersion(ext, bytes, options, progress);
      }
      if (controller.signal.aborted) return false;
      setInterrupted(null);
      return true;
    } catch (err) {
      if (!controller.signal.aborted) {
        setInterrupted(err instanceof InterruptedRelease ? err : null);
        setError(publishErrorText(err));
      }
      return false;
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        setStage("");
      }
    }
  }

  return { busy, stage, error, setError, interrupted, submit };
}
