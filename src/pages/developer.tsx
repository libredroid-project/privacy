import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { OverloadDialog } from "@/components/overload-dialog";
import { LoginView } from "@/dashboard/login-view";
import { api, setRateLimitHandler } from "@/lib/api";
import { useSession } from "@/store/use-session";
import type { DevExtension, DeveloperMe } from "@/developer/types";
import { DeveloperConsole } from "@/developer/console";

import type { TrashedExtension } from "@/developer/management";

if (window.location.pathname.replace(/\/+$/, "") === "/developer/studio") {
  window.history.replaceState({}, "", "/developer/extensions");
}

export function DeveloperPage() {
  const { session, ready, signOut } = useSession();
  const userId = session?.user.id || "";

  const [me, setMe] = useState<DeveloperMe | null>(null);
  const [trash, setTrash] = useState<TrashedExtension[]>([]);
  const request = useRef(0);
  const [extensions, setExtensions] = useState<DevExtension[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [overload, setOverload] = useState({ open: false, seconds: 30, nonce: 0 });

  useEffect(() => {
    setRateLimitHandler((seconds) =>
      setOverload((current) => ({ open: true, seconds, nonce: current.nonce + 1 })),
    );
    return () => setRateLimitHandler(null);
  }, []);

  const loadMe = useCallback(async () => {
    try {
      const data = await api<{ me: DeveloperMe }>("/v1/me");
      setMe(data.me);
    } catch {
      // the extension list below shows the real error
    }
  }, []);

  const loadExtensions = useCallback(async () => {
    const seq = ++request.current;
    setLoading(true);
    setError("");
    try {
      const data = await api<{ items: DevExtension[]; trash?: TrashedExtension[] }>("/v1/me/extensions");
      if (request.current !== seq) return;
      if (!Array.isArray(data.items)) throw new Error("Missing extension data");
      setExtensions(data.items);
      setTrash(data.trash ?? []);
    } catch (err) {
      if (request.current === seq) setError((err as Error).message);
    } finally {
      if (request.current === seq) setLoading(false);
    }
  }, []);

  const reload = useCallback(() => {
    void loadExtensions();
    void loadMe();
  }, [loadExtensions, loadMe]);

  useEffect(() => {
    if (!userId) {
      request.current++;
      setTrash([]);
      setMe(null);
      setExtensions([]);
      return;
    }
    void loadExtensions();
    void loadMe();
  }, [userId, loadExtensions, loadMe]);

  if (!ready) {
    return (
      <div className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading the developer console…
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <LoginView intent="developer" />
        <Toaster position="bottom-right" />
      </>
    );
  }

  return (
    <>
      <DeveloperConsole
        me={me}
        extensions={extensions}
        trash={trash}
        loading={loading}
        error={error}
        signOut={() => void signOut()}
        onReload={reload}
        onReloadMe={() => void loadMe()}
      />
      <OverloadDialog
        open={overload.open}
        seconds={overload.seconds}
        nonce={overload.nonce}
        onDismiss={() => setOverload((current) => ({ ...current, open: false }))}
      />
      <Toaster position="bottom-right" />
    </>
  );
}
