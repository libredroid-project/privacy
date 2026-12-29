import { useState } from "react";
import { ArchiveRestore, CircleStop, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { listingRequest, type ListingChange, type Revision } from "@/lib/extension-actions";
import { formatDateTime, type DevVersion } from "./types";

export type TrashedExtension = Revision & { name: string; deleted_at: string };

export function ListingAction({ ext, action, version, onChanged }: {
  ext: Revision & { name: string };
  action: ListingChange;
  version?: DevVersion;
  onChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const deleting = action === "delete";
  const restoring = action === "restore";
  const Icon = restoring ? ArchiveRestore : deleting ? Trash2 : CircleStop;
  const label = restoring ? "Restore" : deleting ? "Delete extension" : "Cancel review";
  const allowed = !deleting || confirmation.trim() === ext.ext_id;

  async function submit() {
    if (!allowed || busy) return;
    setBusy(true);
    setError("");
    try {
      const { path, init } = listingRequest(ext, action, confirmation, version?.version_code);
      await api(path, init);
      setOpen(false);
      toast.success(restoring ? "Restored as unpublished." : deleting ? "Extension moved to Trash." : "Review canceled.");
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409
        ? "This listing changed. Refresh it and try again."
        : "Could not save this change. Check your connection and try again.");
    } finally { setBusy(false); }
  }

  return (
    <AlertDialog open={open} onOpenChange={next => {
      if (busy) return;
      setConfirmation("");
      setError("");
      setOpen(next);
    }}>
      <AlertDialogTrigger asChild>
        <button type="button" className={restoring ? "koda-btn-pill h-9 px-4 text-xs" :
          "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"}>
          <Icon className="size-3.5" />{label}
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{restoring ? "Restore " : deleting ? "Delete " : "Cancel review for "}{ext.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            {deleting ? "This removes the listing from the store, stops new downloads and cancels pending reviews. Installed copies stay on devices. You can restore the listing and release history from Trash."
              : restoring ? "The listing returns to Extensions as unpublished. Submit a new release for review to publish it again."
              : "Version " + version?.version + " will leave the review queue. Any published version stays available. Your next upload needs a higher version code."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {deleting && <label className="space-y-2 text-sm">Enter <code className="break-all font-medium">{ext.ext_id}</code> to confirm
          <Input className="mt-2 font-mono" autoCapitalize="none" autoComplete="off" spellCheck={false}
            value={confirmation} onChange={event => setConfirmation(event.target.value)} disabled={busy} />
        </label>}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy} className="rounded-full">{action === "cancel" ? "Keep in review" : "Cancel"}</AlertDialogCancel>
          <button type="button" disabled={!allowed || busy} onClick={() => void submit()}
            className={restoring ? "koda-btn-black h-10 px-4 text-sm" : "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-red-600 px-4 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-45"}>
            {busy && <Loader2 className="size-4 animate-spin" />}{deleting ? "Move to Trash" : label}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function ExtensionTrash({ items, onChanged }: { items: TrashedExtension[]; onChanged: () => void }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-medium tracking-tight">Trash</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">Deleted extensions are hidden from the store. Restored listings stay unpublished until a new release passes review.</p>
      </div>
      <div className="resend-glass-panel divide-y divide-zinc-200/70 rounded-2xl dark:divide-white/[0.06]">
        {!items.length && <p className="p-8 text-center text-sm text-zinc-500">No deleted extensions</p>}
        {items.map(item => (
          <div key={item.ext_id} className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="min-w-0">
              <h2 className="break-words font-display font-medium">{item.name}</h2>
              <p className="break-all font-mono text-xs text-zinc-500">{item.ext_id}</p>
              <p className="mt-2 text-xs text-zinc-500">Deleted {formatDateTime(item.deleted_at)}</p>
            </div>
            <ListingAction ext={item} action="restore" onChanged={onChanged} />
          </div>
        ))}
      </div>
    </div>
  );
}
