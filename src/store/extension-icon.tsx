import { useState } from "react";
import { safeImageUrl } from "@/lib/security";
import { cn } from "@/lib/utils";

export function ExtensionIcon({ url, name, size = "size-11" }: { url?: string | null; name: string; size?: string }) {
  const [failed, setFailed] = useState<string>();
  const safe = safeImageUrl(url);
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center overflow-hidden rounded-xl bg-zinc-500/10 font-display font-semibold text-current ring-1 ring-zinc-500/15", size)}>
      {safe && safe !== failed ? (
        <img src={safe} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onError={() => setFailed(safe)} className="size-full object-cover" />
      ) : (name.trim().charAt(0) || "?").toUpperCase()}
    </span>
  );
}
