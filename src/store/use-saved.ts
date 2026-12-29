import { useEffect, useState } from "react";
import { toast } from "sonner";
import { parseSaved, savedKey, setSaved, type SavedExtensions } from "@/lib/saved-extensions";

function readLocal() {
  try {
    return parseSaved(localStorage.getItem(savedKey));
  } catch {
    return parseSaved(null);
  }
}

export function useSaved() {
  const [saved, update] = useState<SavedExtensions>(readLocal);
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === savedKey) {
        update(readLocal());
        setTemporary(false);
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  function changeSaved(id: string, version: number | null) {
    const next = setSaved(temporary ? saved : readLocal(), id, version);
    update(next);
    try {
      if (next.size) localStorage.setItem(savedKey, JSON.stringify([...next]));
      else localStorage.removeItem(savedKey);
      setTemporary(false);
    } catch {
      setTemporary(true);
      toast.error("Local storage is unavailable. Changes last until you reload this page.");
    }
  }
  return { saved, changeSaved, temporary };
}
