import { lazy, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { SectionLoader } from "@/components/section-loader";
import { api } from "@/lib/api";
import { MyExtensions } from "@/store/my-extensions";
import type { MyExtension } from "@/store/types";
import { useSession } from "@/store/use-session";

const LoginDialog = lazy(() => import("@/store/login-dialog").then(m => ({ default: m.LoginDialog })));

export function StoreAccount({
  loginOpen, onOpenChange, onMember, onChanged,
}: {
  loginOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onMember: (signedIn: boolean) => void;
  onChanged: () => void;
}) {
  const { session, ready } = useSession();
  const id = session?.user.id;
  useEffect(() => {
    if (ready) onMember(Boolean(id));
  }, [ready, id, onMember]);

  return (
    <>
      {id && <Submissions key={id} onChanged={onChanged} />}
      {loginOpen && (
        <SectionLoader floating label="sign in">
          <LoginDialog open onOpenChange={onOpenChange} />
        </SectionLoader>
      )}
    </>
  );
}

function Submissions({ onChanged }: { onChanged: () => void }) {
  const [items, setItems] = useState<MyExtension[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");
    api<{ items?: MyExtension[] }>("/v1/me/extensions", { signal })
      .then(data => {
        if (!signal.aborted) setItems(data.items || []);
      })
      .catch((err: Error) => {
        if (!signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  async function withdraw(extId: string) {
    try {
      await api(`/v1/extensions/${encodeURIComponent(extId)}/withdraw`, { method: "POST" });
      setRevision(value => value + 1);
      onChanged();
      toast.success("Extension withdrawn.");
    } catch (err) {
      toast.error("Could not withdraw. " + (err as Error).message);
      throw err;
    }
  }

  return (
    <section id="mine" className="mt-16 scroll-mt-20 pt-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-medium tracking-tight text-white">My submissions</h2>
          <p className="mt-1 text-sm text-zinc-400">Packages submitted for review and currently listed under your account.</p>
        </div>
        <a href="/developer?new=1" className="koda-btn-pill h-9 shrink-0 px-4 text-xs whitespace-nowrap">
          <Plus className="size-3.5" /> Submit in console
        </a>
      </div>
      <div className="mt-5">
        <MyExtensions items={items} loading={loading} error={error} onWithdraw={withdraw} />
      </div>
    </section>
  );
}
