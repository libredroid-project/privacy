import { lazy, useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Toaster } from "@/components/ui/sonner";
import { OverloadDialog } from "@/components/overload-dialog";
import { SectionLoader } from "@/components/section-loader";
import { api, setRateLimitHandler } from "@/lib/api";
import { useSession } from "@/store/use-session";
import type { DevExtension, DeveloperMe } from "@/developer/types";
import type { TrashedExtension } from "@/developer/management";

const LoginView = lazy(() => import("@/dashboard/login-view").then(m => ({ default: m.LoginView })));
const DeveloperConsole = lazy(() => import("@/developer/console").then(m => ({ default: m.DeveloperConsole })));

if (window.location.pathname.replace(/\/+$/, "") === "/developer/studio") {
  window.history.replaceState({}, "", "/developer/extensions");
}

export function DeveloperPage() {
  const { session, ready, signOut } = useSession();
  const [overload, setOverload] = useState({ open: false, seconds: 30, nonce: 0 });

  useEffect(() => {
    setRateLimitHandler((seconds) =>
      setOverload((current) => ({ open: true, seconds, nonce: current.nonce + 1 })),
    );
    return () => setRateLimitHandler(null);
  }, []);

  if (!ready) {
    return (
      <div role="status" className="flex min-h-svh items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 motion-safe:animate-spin" /> Loading the developer console…
      </div>
    );
  }

  return (
    <>
      {session ? (
        <AccountConsole key={session.user.id} signOut={() => void signOut()} />
      ) : (
        <SectionLoader label="sign in"><LoginView intent="developer" /></SectionLoader>
      )}
      <OverloadDialog {...overload} onDismiss={() => setOverload(current => ({ ...current, open: false }))} />
      <Toaster position="bottom-right" />
    </>
  );
}

// Each account owns its data and in-flight requests. Start these alongside the console import.
function AccountConsole({ signOut }: { signOut: () => void }) {
  const [me, setMe] = useState<DeveloperMe | null>(null);
  const [trash, setTrash] = useState<TrashedExtension[]>([]);
  const [extensions, setExtensions] = useState<DevExtension[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const profile = useRef<AbortController | null>(null);
  const catalogue = useRef<AbortController | null>(null);

  const loadMe = useCallback(async () => {
    profile.current?.abort();
    const { signal } = profile.current = new AbortController();
    try {
      const data = await api<{ me: DeveloperMe }>("/v1/me", { signal });
      if (!signal.aborted) setMe(data.me);
    } catch {
      // The listing request below handles service errors.
    }
  }, []);

  const reload = useCallback(async () => {
    catalogue.current?.abort();
    const { signal } = catalogue.current = new AbortController();
    setLoading(true);
    setError("");
    void loadMe();
    try {
      const data = await api<{ items: DevExtension[]; trash?: TrashedExtension[] }>("/v1/me/extensions", { signal });
      if (signal.aborted) return;
      if (!Array.isArray(data.items)) throw new Error("Missing extension data");
      setExtensions(data.items);
      setTrash(Array.isArray(data.trash) ? data.trash : []);
    } catch (err) {
      if (!signal.aborted) setError((err as Error).message);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [loadMe]);

  useEffect(() => {
    void reload();
    return () => {
      catalogue.current?.abort();
      profile.current?.abort();
    };
  }, [reload]);

  return (
    <SectionLoader label="the developer console">
      <DeveloperConsole
        me={me}
        extensions={extensions}
        trash={trash}
        loading={loading}
        error={error}
        signOut={signOut}
        onReload={reload}
        onReloadMe={loadMe}
      />
    </SectionLoader>
  );
}
