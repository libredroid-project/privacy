import { lazy, useEffect, useMemo, useState } from "react";
import { Bookmark, Download, FileText, Plus, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Toaster } from "@/components/ui/sonner";
import { AnimatedSwitch } from "@/components/animated-switch";
import { ErrorState } from "@/components/error-state";
import { OverloadDialog } from "@/components/overload-dialog";
import { Reveal } from "@/components/reveal";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { publicApi, setRateLimitHandler } from "@/lib/public-api";
import { plural } from "@/lib/format";
import { ExtensionIcon } from "@/store/extension-icon";
import { useSaved } from "@/store/use-saved";
import { hasUpdate } from "@/lib/saved-extensions";
import { applyDocumentSeo, SEO_PAGES } from "@/lib/seo";
import { SectionLoader } from "@/components/section-loader";
import type { CatalogItem, StoreStatus } from "@/store/types";
import { CATEGORIES } from "@/store/types";
import { cn } from "@/lib/utils";

const DetailDialog = lazy(() => import("@/store/detail-dialog").then(m => ({ default: m.DetailDialog })));
const StoreAccount = lazy(() => import("@/store/store-account").then(m => ({ default: m.StoreAccount })));
const authKey = /^sb-.+-auth-token(?:-code-verifier)?$/;

// This is only a bundle-loading hint. The session and account data always come from Supabase.
function needsAccount() {
  if (new URLSearchParams(location.search).has("code") || /(?:^#|&)access_token=/.test(location.hash)) return true;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      if (authKey.test(localStorage.key(i) || "")) return true;
    }
    return false;
  } catch {
    return true;
  }
}

function updateQuery(updates: Record<string, string | null>, push = false) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value === null || value === "") url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  if (push) history.pushState({ kodaStoreDetail: true }, "", url.pathname + url.search);
  else history.replaceState(history.state, "", url.pathname + url.search);
}

export function StorePage() {
  const params = new URLSearchParams(window.location.search);
  const [loadAccount, setLoadAccount] = useState(needsAccount);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (loadAccount) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key && authKey.test(event.key)) setLoadAccount(true);
    };
    window.addEventListener("storage", onStorage);
    if (needsAccount()) setLoadAccount(true);
    return () => window.removeEventListener("storage", onStorage);
  }, [loadAccount]);

  async function signOut() {
    try {
      const { supabase } = await import("@/lib/supabase");
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      toast.success("Signed out.");
    } catch {
      toast.error("Could not sign out. Try again.");
    }
  }

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const { saved, changeSaved, temporary } = useSaved();
  const [savedOnly, setSavedOnly] = useState(false);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [publisher, setPublisher] = useState(() => (params.get("author") || "").trim());

  const [detailId, setDetailId] = useState<string | null>(() => params.get("ext"));
  const [loginOpen, setLoginOpen] = useState(false);
  const [status, setStatus] = useState<StoreStatus | null>(null);
  const [statusError, setStatusError] = useState(false);
  const [overload, setOverload] = useState({ open: false, seconds: 30, nonce: 0 });

  useEffect(() => {
    setRateLimitHandler((seconds) =>
      setOverload((current) => ({ open: true, seconds, nonce: current.nonce + 1 })),
    );
    return () => setRateLimitHandler(null);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    publicApi<{ items?: CatalogItem[] }>("/v1/extensions", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setItems(data.items || []);
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  useEffect(() => {
    const controller = new AbortController();
    setStatusError(false);
    publicApi<StoreStatus>("/v1/status", { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setStatus(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatusError(true);
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  useEffect(() => {
    const baseSeo = SEO_PAGES["store.html"];
    if (publisher) {
      applyDocumentSeo({
        title: `${publisher} | KodaHosting Extension Store`,
        description: `Browse verified KodaHosting extensions published by ${publisher}.`,
      });
    } else {
      applyDocumentSeo({
        title: baseSeo.title,
        description: baseSeo.description,
        ogTitle: baseSeo.ogTitle,
        ogDescription: baseSeo.ogDescription,
        twitterTitle: baseSeo.twitterTitle,
        twitterDescription: baseSeo.twitterDescription,
      });
    }
  }, [publisher]);

  useEffect(() => {
    const sync = () => setDetailId(new URLSearchParams(location.search).get("ext"));
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  function openDetail(extId: string) {
    setDetailId(extId);
    updateQuery({ ext: extId }, true);
  }

  function closeDetail() {
    if (history.state?.kodaStoreDetail) {
      history.back();
      return;
    }
    setDetailId(null);
    updateQuery({ ext: null });
  }

  function applyPublisher(author: string) {
    setPublisher(author);
    updateQuery({ author: author || null });
  }

  const term = search.trim().toLowerCase();
  const index = useMemo(() => items.map(item => ({
    item, text: `${item.name} ${item.summary || ""} ${item.author || ""} ${item.ext_id}`.toLowerCase(),
  })), [items]);
  const visible = useMemo(() => index.filter(({ item, text }) => {
    if (savedOnly && !saved.has(item.ext_id)) return false;
    if (publisher && (item.author || "") !== publisher) return false;
    if (category !== "all" && item.category !== category) return false;
    return !term || text.includes(term);
  }).map(({ item }) => item), [index, term, category, publisher, saved, savedOnly]);
  const counts = useMemo(() => {
    let count = 0;
    let updates = 0;
    for (const item of items) {
      if (!saved.has(item.ext_id)) continue;
      count++;
      if (hasUpdate(saved, item.ext_id, item.latest_version?.version_code)) updates++;
    }
    return { count, updates };
  }, [items, saved]);
  const publisherCount = publisher
    ? items.filter((item) => (item.author || "") === publisher).length
    : 0;

  const emptyText = savedOnly && counts.count === 0
    ? "No saved extensions are available. Use the bookmark on an extension to save it here."
    : term || category !== "all" || savedOnly
      ? "No extensions match these filters."
      : publisher
        ? "This publisher has no extensions in the store right now."
        : "Nothing here yet. The first extensions will appear after review.";

  const statusLine = status
    ? `API online · ${status.servers?.online ?? status.servers?.total ?? 0} servers${status.servers?.online == null ? "" : " online"} · ${status.servers?.players_online ?? 0} players · ${plural(status.extensions?.published ?? 0, "extension")}`
    : statusError
      ? "API status unavailable"
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-black text-zinc-100">
      <SiteHeader
        active="store"
        auth={{
          signedIn,
          onSignIn: () => { setLoadAccount(true); setLoginOpen(true); },
          onSignOut: () => void signOut(),
        }}
      />

      <main className="flex-1">
        <div className="mx-auto w-full max-w-6xl px-4 pt-28 pb-16 sm:px-6">
          <div className="flex flex-col justify-between gap-6 pb-8 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-xs text-brand-ink">Verified .kodaext registry</p>
              <h1 className="resend-title mt-2 font-display text-3xl font-medium tracking-[-0.035em] sm:text-4xl lg:text-5xl">
                {publisher ? publisher : "Extension Store"}
              </h1>
              {publisher ? null : (
                <p className="mt-3 max-w-xl text-[15px] leading-7 text-zinc-400">
                  Language packs, themes, tools, and interface add-ons for KodaHosting. Every
                  package release is checked manually before listing.
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => setReloadNonce((value) => value + 1)}
                disabled={loading}
                className="koda-btn-pill h-9 px-3.5 text-xs whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
                Refresh
              </button>
              <a
                href="/developer?new=1"
                className="koda-btn-black h-9 px-4 text-xs whitespace-nowrap shrink-0"
              >
                <Plus className="size-3.5 text-brand-ink" />
                Submit extension
              </a>
            </div>
          </div>

          {publisher ? (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#09090b] px-4 py-3">
              <div className="text-sm">
                <span className="font-medium text-white">{publisher}</span>
                <span className="text-zinc-400">
                  {" · "}
                  {publisherCount} {publisherCount === 1 ? "published extension" : "published extensions"}
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => applyPublisher("")}>
                Show all
              </Button>
            </div>
          ) : null}

          {status?.maintenance?.active ? (
            <Alert className="mt-6 tone-pending">
              <AlertTitle>Maintenance in progress</AlertTitle>
              <AlertDescription>{status.maintenance.reason || "Some features may be unavailable."}</AlertDescription>
            </Alert>
          ) : null}

          <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-500" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by name, summary or author"
                className="h-10 rounded-full border-0 bg-white/[0.06] pl-10 text-sm text-white placeholder:text-zinc-500 focus-visible:ring-1 focus-visible:ring-white/20"
                aria-label="Search extensions"
              />
            </div>

            <AnimatedSwitch<string>
              role="group"
              ariaLabel="Extension categories"
              size="sm"
              value={category}
              onChange={setCategory}
              options={CATEGORIES.map(([value, label]) => ({ id: value, label }))}
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <span aria-live="polite" className="font-mono text-xs text-zinc-400 tabular">
              {loading ? "Loading store…" : plural(visible.length, "extension")}
            </span>
            <button type="button" aria-pressed={savedOnly} aria-label="Show saved extensions"
              onClick={() => setSavedOnly(value => !value)}
              className={cn("inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-xs transition-colors",
                savedOnly ? "bg-white/[0.12] text-white" : "text-zinc-300 hover:bg-white/[0.05]")}>
              <Bookmark className="size-3.5" fill={savedOnly ? "currentColor" : "none"} aria-hidden />
              Saved {counts.count}
              {counts.updates > 0 && <span className="text-blue-300">{plural(counts.updates, "update")}</span>}
            </button>
          </div>
          {savedOnly && <p className="text-xs leading-5 text-zinc-400">
            {temporary ? "Saved for this visit." : "Saved in this browser."} New versions are marked until you review them.
          </p>}

          <div className="mt-4">
            {error ? (
              <ErrorState
                code="REGISTRY UNAVAILABLE"
                title="The store could not be loaded"
                description="We could not reach the KodaHosting extension catalog right now."
                detail={error}
                onRetry={() => setReloadNonce((value) => value + 1)}
              />
            ) : loading ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="rounded-2xl bg-[#09090b] p-5">
                    <div className="flex gap-3">
                      <Skeleton className="size-11 rounded-xl" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-3 w-1/2" />
                      </div>
                    </div>
                    <Skeleton className="mt-4 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-4/5" />
                  </div>
                ))}
              </div>
            ) : visible.length === 0 ? (
              <div className="rounded-2xl bg-[#09090b] p-12 text-center text-sm text-zinc-400">
                {emptyText}
                {(savedOnly || term || category !== "all" || publisher) &&
                  <div className="mt-4"><button type="button" className="koda-btn-pill h-10 px-4 text-xs"
                    onClick={() => { setSavedOnly(false); setSearch(""); setCategory("all"); applyPublisher(""); }}>
                    Clear filters
                  </button></div>}
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {visible.map((item, index) => {
                  const version = item.latest_version;
                  const bookmarked = saved.has(item.ext_id);
                  const updated = hasUpdate(saved, item.ext_id, version?.version_code);
                  return (
                    <Reveal key={item.ext_id} delay={Math.min(index * 24, 120)} className="h-full">
                      <article className="relative flex h-full min-w-0 flex-col justify-between rounded-2xl bg-[#09090b] p-5 text-left transition-colors duration-150 hover:bg-white/[0.05]">
                        <div>
                          <div className="flex items-start gap-3">
                            <ExtensionIcon url={item.icon_url} name={item.name} />
                            <div className="min-w-0 flex-1">
                              <h2 className="truncate font-display text-base font-medium text-white">
                                <button type="button" className="block max-w-full truncate text-left outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-white/60"
                                  onClick={() => openDetail(item.ext_id)}>
                                  {item.name}
                                </button>
                              </h2>
                              <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-zinc-400">
                                {item.author ? (
                                  <button type="button" className="relative truncate text-left underline decoration-transparent underline-offset-4 transition-colors hover:text-zinc-200 hover:decoration-white/25"
                                    onClick={() => applyPublisher(item.author || "")}>
                                    {item.author}
                                  </button>
                                ) : <span>Unknown author</span>}
                              </div>
                            </div>
                            {version?.version_code && (
                              <button type="button" aria-pressed={bookmarked}
                                aria-label={bookmarked ? `Remove ${item.name} from saved` : `Save ${item.name}`}
                                title={bookmarked ? "Remove from saved" : "Save in this browser"}
                                className={cn("relative -mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/[0.07]",
                                  bookmarked ? "text-white" : "text-zinc-400")}
                                onClick={() => changeSaved(item.ext_id, bookmarked ? null : version.version_code)}>
                                <Bookmark aria-hidden className="size-[18px]" fill={bookmarked ? "currentColor" : "none"} />
                              </button>
                            )}
                          </div>
                          <p className="mt-4 line-clamp-2 min-h-[2.75rem] text-sm leading-6 text-zinc-400 [overflow-wrap:anywhere]">
                            {item.summary || ""}
                          </p>
                        </div>
                        <div className="mt-5 flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 font-mono text-xs text-zinc-400 tabular">
                          {version && <span className="inline-flex max-w-full items-center gap-2">
                            <span className="truncate">v{version.version}</span>
                            {updated && <span className="shrink-0 rounded-full bg-blue-400/10 px-2 py-1 font-sans text-[11px] font-medium text-blue-300">Updated</span>}
                          </span>}
                          <span className="inline-flex items-center gap-1.5">
                            <Download className="size-3.5" aria-hidden />
                            {(item.downloads || 0).toLocaleString()}<span className="sr-only"> downloads</span>
                          </span>
                          {item.license && (
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <FileText className="size-3.5 shrink-0" aria-hidden />
                              <span className="truncate">{item.license}</span>
                            </span>
                          )}
                        </div>
                      </article>
                    </Reveal>
                  );
                })}
              </div>
            )}
          </div>

          {loadAccount && (
            <SectionLoader label="your account">
              <StoreAccount
                loginOpen={loginOpen}
                onOpenChange={setLoginOpen}
                onMember={setSignedIn}
                onChanged={() => setReloadNonce(current => current + 1)}
              />
            </SectionLoader>
          )}
        </div>
      </main>

      <SiteFooter statusLine={statusLine} />

      {detailId && (
        <SectionLoader floating label="the extension">
          <DetailDialog key={detailId} extId={detailId} preview={items.find(item => item.ext_id === detailId)}
            saved={saved} onSave={changeSaved} onClose={closeDetail} />
        </SectionLoader>
      )}
      <OverloadDialog
        open={overload.open}
        seconds={overload.seconds}
        nonce={overload.nonce}
        onDismiss={() => setOverload((current) => ({ ...current, open: false }))}
      />
      <Toaster position="bottom-right" />
    </div>
  );
}
