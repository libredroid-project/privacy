import type { ServerRow } from "./server-status.ts";

export interface ServerList {
  servers: ServerRow[];
  loading: boolean;
  error: string;
}

/** One active read. A manual retry supersedes polling, while a timer never interrupts a user. */
export function createServerRefresh(
  read: (signal: AbortSignal) => Promise<ServerRow[]>,
  publish: (result: Partial<ServerList>) => void,
) {
  let active: AbortController | undefined;
  let disposed = false;

  async function refresh(background = false) {
    if (disposed || (background && active)) return;
    active?.abort();
    const request = new AbortController();
    active = request;
    if (!background) publish({ loading: true });
    const timer = setTimeout(() => {
      if (request !== active) return;
      active = undefined;
      request.abort();
      publish({ loading: false, error: "Server refresh timed out. Please try again." });
    }, 12_000);
    request.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    try {
      const servers = await read(request.signal);
      if (active === request) publish({ servers, loading: false, error: "" });
    } catch (error) {
      if (active === request) {
        publish({ loading: false, error: error instanceof Error ? error.message : "Server refresh failed." });
      }
    } finally {
      clearTimeout(timer);
      if (active === request) active = undefined;
    }
  }

  return {
    refresh,
    dispose() {
      disposed = true;
      active?.abort();
      active = undefined;
    },
  };
}
