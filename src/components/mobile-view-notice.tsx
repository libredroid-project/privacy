import { useLayoutEffect, useRef, useState } from "react";
import { CircleAlert, Monitor, Smartphone } from "lucide-react";

const preferenceKey = "koda.siteView";
const mobileQuery = "(width < 48rem)";
type View = "mobile" | "desktop";

function preference() {
  try {
    const view = sessionStorage.getItem(preferenceKey);
    return view === "mobile" || view === "desktop" ? view : null;
  } catch {
    return null;
  }
}

export function MobileViewNotice() {
  const [view, setView] = useState<View | null>(preference);
  const [narrow, setNarrow] = useState(() => matchMedia(mobileQuery).matches);
  const [manual, setManual] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  function choose(next: View) {
    setView(next);
    try {
      sessionStorage.setItem(preferenceKey, next);
    } catch {
      // The current page still works in browsers that block session storage.
    }
  }

  useLayoutEffect(() => {
    const query = matchMedia(mobileQuery);
    const resize = () => setNarrow(query.matches);
    const restore = () => {
      const saved = preference();
      if (saved) setView(saved);
      resize();
    };
    query.addEventListener("change", resize);
    window.addEventListener("pageshow", restore);
    return () => {
      query.removeEventListener("change", resize);
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  useLayoutEffect(() => {
    if (view !== "desktop") return;
    const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!viewport) return;
    const previous = viewport.content;
    // Leave zoom enabled. A desktop browser with a narrow window ignores viewport metadata.
    viewport.content = "width=1280";
    const timer = window.setTimeout(() => {
      if (window.innerWidth < 1024) {
        setManual(true);
        setView(null);
        try { sessionStorage.removeItem(preferenceKey); } catch { /* storage disabled */ }
      }
    }, 500);
    return () => {
      window.clearTimeout(timer);
      viewport.content = previous;
    };
  }, [view]);

  useLayoutEffect(() => {
    const notice = dialog.current;
    if (!notice) return;
    notice.showModal();
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      notice.close();
      root.style.overflow = previous;
    };
  }, [narrow, view]);

  if (view === "desktop") {
    return (
      <button
        type="button"
        onClick={() => choose("mobile")}
        className="fixed bottom-6 left-6 z-50 inline-flex min-h-24 items-center gap-3 rounded-full border border-white/15 bg-zinc-900 px-8 text-3xl text-white shadow-xl"
      >
        <Smartphone className="size-8" aria-hidden="true" />
        Mobile view
      </button>
    );
  }
  if (!narrow || view === "mobile") return null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="view-title"
      aria-describedby="view-message"
      onCancel={() => choose("mobile")}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto overscroll-contain border-0 bg-black p-0 text-zinc-100 backdrop:bg-black"
    >
      <div className="mx-auto flex min-h-full max-w-md flex-col items-center px-6 py-8 text-center">
        <div className="my-auto flex flex-col items-center py-6">
          <h1 id="view-title" className="text-balance font-display text-[26px] font-medium tracking-tight">
            Desktop view recommended
          </h1>
          <CircleAlert className="mt-9 size-10 text-[#ef495b]" aria-hidden="true" />
          <p id="view-message" className="mt-4 max-w-xs text-balance text-[17px] leading-6 text-zinc-300">
            {manual
              ? "Widen this window or select “Desktop site” in your browser menu."
              : "This website was designed for computers. Some controls may be harder to use on a phone."}
          </p>
        </div>
        <div className="flex w-full max-w-xs flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
          {!manual && (
            <button type="button" className="koda-btn-black h-12 text-base" onClick={() => choose("desktop")}>
              <Monitor className="size-5 text-brand-ink" aria-hidden="true" />
              Use desktop view
            </button>
          )}
          <button type="button" onClick={() => choose("mobile")} className="min-h-12 rounded-full font-medium text-zinc-200">
            Continue on mobile
          </button>
        </div>
      </div>
    </dialog>
  );
}
