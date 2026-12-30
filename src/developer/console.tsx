import { lazy, useEffect, useMemo, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  ChevronRight,
  Copy,
  ExternalLink,
  LayoutDashboard,
  LifeBuoy,
  Loader2,
  LogOut,
  Moon,
  Trash2,
  RefreshCw,
  PackageOpen,
  Plus,
  Puzzle,
  Rocket,
  Search,
  Sun,
} from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AnimatedSidebarNav, type AnimatedSidebarItem } from "@/components/animated-sidebar-nav";
import { AnimatedSwitch } from "@/components/animated-switch";
import { SectionLoader } from "@/components/section-loader";
import { ErrorState } from "@/components/error-state";
import { SiteFooter } from "@/components/site-footer";
import type { DevExtension, DeveloperMe } from "@/developer/types";
import {
  displayStatus,
  displayStatusDotClasses,
  formatBytes,
  formatDate,
  formatDateTime,
  isEnded,
  latestVersion,
  pendingVersion,
  reviewStatus,
  statusDotClasses,
} from "@/developer/types";
import { VerifyEmail } from "@/developer/verify-email";
import { ListingAction, ExtensionTrash, type TrashedExtension } from "@/developer/management";
import type { MyExtension } from "@/store/types";
import { ExtensionIcon } from "@/store/extension-icon";
import { cn } from "@/lib/utils";

type View = "trash" | "overview" | "extensions" | "releases" | "analytics" | "support" | "account";
type WorkspaceTab = "listing" | "releases" | "code";

interface ConsoleRoute {
  view: View;
  extId: string | null;
  tab: WorkspaceTab;
  release: boolean;
  versionCode?: number;
}

const SIMPLE_VIEWS: View[] = ["trash", "releases", "analytics", "support", "account"];

function parseRoute(pathname: string): ConsoleRoute {
  const parts = pathname.replace(/\/+$/, "").split("/").filter(Boolean);
  const rest = parts[0] === "developer" ? parts.slice(1) : [];
  const empty: ConsoleRoute = { view: "overview", extId: null, tab: "listing", release: false };

  if (rest[0] === "extensions") {
    if (!rest[1]) return { ...empty, view: "extensions" };
    let extId: string;
    try {
      extId = decodeURIComponent(rest[1]);
    } catch {
      return { ...empty, view: "extensions" };
    }
    const tabPart = rest[2] || "listing";
    const version = new URLSearchParams(window.location.search).get("version");
    const tab: WorkspaceTab = tabPart === "code" ? "code" : tabPart === "releases" ? "releases" : "listing";
    return {
      view: "extensions",
      extId,
      tab,
      release: tab === "releases" && rest[3] === "new",
      versionCode: tab === "releases" && !rest[3] && version && /^[1-9]\d{0,9}$/.test(version)
        ? Number(version) : undefined,
    };
  }
  if (rest[0] && SIMPLE_VIEWS.includes(rest[0] as View)) {
    return { ...empty, view: rest[0] as View };
  }
  return empty;
}

function routePath(route: ConsoleRoute): string {
  if (route.view === "overview") return "/developer";
  if (route.view === "extensions") {
    if (!route.extId) return "/developer/extensions";
    const base = `/developer/extensions/${encodeURIComponent(route.extId)}/${route.tab}`;
    if (route.release) return `${base}/new`;
    return route.tab === "releases" && route.versionCode ? `${base}?version=${route.versionCode}` : base;
  }
  return `/developer/${route.view}`;
}

function navigate(route: ConsoleRoute, replace = false) {
  const path = routePath(route);
  if (window.location.pathname + window.location.search !== path) {
    if (replace) window.history.replaceState({}, "", path);
    else window.history.pushState({}, "", path);
  }
  return route;
}

const DeveloperOverview = lazy(() => import("@/developer/overview").then(m => ({ default: m.DeveloperOverview })));
const ListingEditor = lazy(() => import("@/developer/listing-editor").then(m => ({ default: m.ListingEditor })));
const VersionsPanel = lazy(() => import("@/developer/versions").then(m => ({ default: m.VersionsPanel })));
const DeveloperSupport = lazy(() => import("@/developer/support").then(m => ({ default: m.DeveloperSupport })));
const DeveloperAnalytics = lazy(() => import("@/developer/analytics").then(m => ({ default: m.DeveloperAnalytics })));
const ReleaseScreen = lazy(() => import("@/developer/release-screen").then(m => ({ default: m.ReleaseScreen })));
const SubmitDialog = lazy(() => import("@/store/submit-dialog").then(m => ({ default: m.SubmitDialog })));
const CodeEditor = lazy(() =>
  import("@/developer/editor").then((module) => ({ default: module.CodeEditor })),
);



const NAV: { id: View; label: string; icon: typeof Puzzle }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "extensions", label: "Extensions", icon: Puzzle },
  { id: "releases", label: "Releases", icon: Rocket },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "support", label: "Support", icon: LifeBuoy },
  { id: "trash", label: "Trash", icon: Trash2 },
];

function StatusFilters({
  value,
  onChange,
  counts,
}: {
  value: string;
  onChange: (value: string) => void;
  counts: Record<string, number>;
}) {
  const items = ["all", "APPROVED", "PENDING", "REJECTED", "DELISTED", "WITHDRAWN"];
  return (
    <AnimatedSwitch<string>
      ariaLabel="Filter extensions by status"
      size="sm"
      value={value}
      onChange={onChange}
      options={items.map((item) => {
        const label = item === "all" ? "All" : item.charAt(0) + item.slice(1).toLowerCase();
        return {
          id: item,
          label: (
            <span className="inline-flex items-center gap-1.5">
              <span>{label}</span>
              <span className="font-mono text-[11px] opacity-65 tabular">{counts[item] ?? 0}</span>
            </span>
          ),
        };
      })}
    />
  );
}

function ExtensionList({
  extensions,
  onOpen,
  onNew,
}: {
  extensions: DevExtension[];
  onOpen: (extId: string) => void;
  onNew: () => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const counts = useMemo(() => {
    const next: Record<string, number> = { all: extensions.length };
    for (const ext of extensions) {
      const current = reviewStatus(ext);
      next[current] = (next[current] || 0) + 1;
    }
    return next;
  }, [extensions]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return extensions.filter((ext) => {
      if (status !== "all" && reviewStatus(ext) !== status) return false;
      if (!term) return true;
      return (
        ext.name.toLowerCase().includes(term) ||
        ext.ext_id.toLowerCase().includes(term) ||
        (ext.author || "").toLowerCase().includes(term)
      );
    });
  }, [extensions, search, status]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-medium tracking-[-0.03em] text-zinc-950 dark:text-white">
            Extensions
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Store listing, releases, and package source for everything you publish.
          </p>
        </div>
        <button type="button" onClick={onNew} className="koda-btn-black h-9 px-4 text-xs">
          <Plus className="size-3.5" /> New extension
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <StatusFilters value={status} onChange={setStatus} counts={counts} />
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name or id"
            className="h-9 rounded-full border-zinc-200 bg-zinc-100/70 pl-9 text-xs text-zinc-950 placeholder:text-zinc-400 focus-visible:ring-1 focus-visible:ring-zinc-400/50 dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-white dark:placeholder:text-zinc-500 dark:focus-visible:ring-white/20"
            aria-label="Search extensions"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="resend-glass-panel rounded-2xl p-12 text-center">
          <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl bg-zinc-100 text-zinc-500 dark:bg-white/[0.05] dark:text-zinc-400">
            <PackageOpen className="size-5" />
          </div>
          <p className="font-display text-sm font-medium text-zinc-950 dark:text-white">
            {extensions.length === 0 ? "No extensions yet" : "Nothing matches this filter"}
          </p>
          <p className="mx-auto mt-1 max-w-md text-sm text-zinc-600 dark:text-zinc-400">
            {extensions.length === 0
              ? "Upload a .kodaext package to get started. The first version goes through review."
              : "Clear the search or pick another status."}
          </p>
          {extensions.length === 0 ? (
            <button type="button" onClick={onNew} className="koda-btn-black mt-5 h-9 px-4 text-xs">
              <Plus className="size-3.5" /> New extension
            </button>
          ) : null}
        </div>
      ) : (
        <div className="resend-glass-panel @container overflow-hidden rounded-2xl">
          <div aria-hidden className="hidden grid-cols-[minmax(0,1.8fr)_7rem_1fr_6rem_6rem_1rem] gap-3 bg-zinc-50/80 px-5 py-3 font-mono text-[10.5px] tracking-wide text-zinc-500 uppercase @min-[690px]:grid dark:bg-white/[0.02]">
            <span>Extension</span><span>Status</span><span>Latest</span><span>Downloads</span><span>Updated</span>
          </div>
          <ul aria-label="Your extensions" className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
            {filtered.map(ext => {
              const latest = latestVersion(ext);
              const tone = displayStatusDotClasses(ext);
              return (
                <li key={ext.ext_id}>
                  <button type="button" onClick={() => onOpen(ext.ext_id)}
                    className="group grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2.5 px-4 py-4 text-left text-xs transition-colors hover:bg-black/[0.025] focus-visible:outline-2 focus-visible:-outline-offset-2 @min-[690px]:grid-cols-[minmax(0,1.8fr)_7rem_1fr_6rem_6rem_1rem] @min-[690px]:px-5 dark:hover:bg-white/[0.03]">
                    <span className="flex min-w-0 items-center gap-3">
                      <ExtensionIcon name={ext.name} url={ext.icon_url} size="size-9" />
                      <span className="min-w-0">
                        <span className="block truncate font-display text-sm font-medium text-zinc-950 dark:text-white">{ext.name}</span>
                        <span className="block truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{ext.ext_id}</span>
                      </span>
                    </span>
                    <span className={cn("inline-flex items-center gap-1.5 font-mono text-[11px] font-medium", tone.text)}>
                      <span className={cn("size-1.5 rounded-full", tone.dot)} />{displayStatus(ext)}
                    </span>
                    <span className="font-mono break-all text-zinc-700 dark:text-zinc-300">
                      {latest ? `v${latest.version} (${latest.version_code})` : "No releases"}
                    </span>
                    <span className="text-right font-mono tabular-nums text-zinc-500 @min-[690px]:text-left dark:text-zinc-400">
                      {ext.downloads.toLocaleString()}<span className="font-sans @min-[690px]:hidden"> downloads</span>
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400"><span className="@min-[690px]:hidden">Updated </span>{formatDate(ext.updated_at)}</span>
                    <ChevronRight className="ml-auto size-4 text-zinc-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Workspace({
  ext,
  tab,
  releaseOpen,
  versionCode,
  onTab,
  onBack,
  onReleaseChange,
  onChanged,
}: {
  ext: DevExtension;
  tab: WorkspaceTab;
  releaseOpen: boolean;
  versionCode?: number;
  onTab: (tab: WorkspaceTab) => void;
  onBack: () => void;
  onReleaseChange: (open: boolean) => void;
  onChanged: () => void;
}) {
  const latest = latestVersion(ext);
  const tone = displayStatusDotClasses(ext);
  const tabs: { id: WorkspaceTab; label: string }[] = [
    { id: "listing", label: "Store listing" },
    { id: "releases", label: "Releases" },
    { id: "code", label: "Code editor" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-500 transition-colors hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
        >
          <ArrowLeft className="size-3.5" /> All extensions
        </button>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <ExtensionIcon name={ext.name} url={ext.icon_url} size="size-12" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="truncate font-display text-xl font-medium tracking-[-0.02em] text-zinc-950 dark:text-white">
                  {ext.name}
                </h1>
                <span className={cn("inline-flex items-center gap-1.5 font-mono text-[11px] font-medium", tone.text)}>
                  <span className={cn("size-1.5 rounded-full", tone.dot)} />
                  {displayStatus(ext)}
                </span>
              </div>
              <p className="mt-1 break-all font-mono text-xs text-zinc-500 dark:text-zinc-400">{ext.ext_id}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                {latest && <span className="font-mono break-all">v{latest.version} ({latest.version_code})</span>}
                <span>{ext.downloads.toLocaleString()} downloads</span>
              </p>
            </div>
          </div>
          {ext.status === "APPROVED" && (
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button
                type="button"
                onClick={async () => {
                  const link = `${window.location.origin}/store?ext=${encodeURIComponent(ext.ext_id)}`;
                  try {
                    await navigator.clipboard.writeText(link);
                    toast.success("Store link copied.");
                  } catch {
                    toast.error("Clipboard unavailable. Use the store link to copy the address.");
                  }
                }}
                className="koda-btn-pill h-10 flex-1 px-3 text-xs sm:flex-none"
              >
                <Copy className="size-3.5" /> Copy link
              </button>
              <a
                href={`/store?ext=${encodeURIComponent(ext.ext_id)}`}
                className="koda-btn-black h-10 flex-1 px-3 text-xs sm:flex-none"
              >
                View in store <ExternalLink className="size-3.5 opacity-80" />
              </a>
            </div>
          )}
        </div>
      </div>

      {ext.review_note && isEnded(ext.status) ? (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-4 dark:bg-red-500/10">
          <p className="font-display text-sm font-medium text-red-700 dark:text-red-400">
            {ext.status === "REJECTED" ? "Review rejected this extension" : "Delisted"}
          </p>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-300">{ext.review_note}</p>
        </div>
      ) : null}

      {releaseOpen ? (
        <ReleaseScreen
          ext={ext}
          onBack={() => {
            onReleaseChange(false);
            onTab("releases");
          }}
          onPublished={onChanged}
          onEditListing={() => {
            onReleaseChange(false);
            onTab("listing");
          }}
        />
      ) : (
        <>
          <AnimatedSwitch<WorkspaceTab>
            role="tablist"
            ariaLabel="Extension workspace sections"
            size="sm"
            value={tab}
            onChange={onTab}
            options={tabs}
          />

          {tab === "listing" && (
            <>
              <ListingEditor ext={ext} onSaved={onChanged} />
              <section aria-label="Remove listing" className="resend-glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-5">
                <div className="min-w-0 flex-1 basis-64">
                  <h2 className="font-display font-medium">Remove listing</h2>
                  <p className="mt-1 text-sm leading-5 text-zinc-600 dark:text-zinc-400">
                    Move this extension and its release history to Trash. You can restore it as unpublished.
                  </p>
                </div>
                <ListingAction ext={ext} action="delete" onChanged={() => { onBack(); onChanged(); }} />
              </section>
            </>
          )}
          {tab === "releases" ? (
            <VersionsPanel
              key={versionCode ?? "history"}
              versionCode={versionCode}
              ext={ext}
              onChanged={onChanged}
              onEditCode={() => onTab("code")}
              onNewRelease={() => onReleaseChange(true)}
            />
          ) : null}
          {tab === "code" ? (
            <CodeEditor ext={ext} onPublished={onChanged} />
          ) : null}
        </>
      )}
    </div>
  );
}

function ReleasesView({
  extensions,
  onOpen,
}: {
  extensions: DevExtension[];
  onOpen: (extId: string, versionCode: number) => void;
}) {
  const [filter, setFilter] = useState("ALL");
  const rows = useMemo(() => {
    const all = extensions.flatMap((ext) =>
      ext.versions.map((version) => ({ ext, version })),
    );
    all.sort((a, b) => {
      const at = a.version.created_at ? Date.parse(a.version.created_at) : 0;
      const bt = b.version.created_at ? Date.parse(b.version.created_at) : 0;
      return bt - at;
    });
    if (filter === "ALL") return all;
    return all.filter((row) => row.version.status === filter);
  }, [extensions, filter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-medium tracking-[-0.03em] text-zinc-950 dark:text-white">
          Releases
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Every version across your extensions, newest first.
        </p>
      </div>

      <AnimatedSwitch<string>
        ariaLabel="Filter releases by status"
        size="sm"
        value={filter}
        onChange={setFilter}
        options={["ALL", "PENDING", "APPROVED", "REJECTED"].map((item) => ({
          id: item,
          label: item === "ALL" ? "All" : item.charAt(0) + item.slice(1).toLowerCase(),
        }))}
      />

      {rows.length === 0 ? (
        <div className="resend-glass-panel rounded-2xl p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
          No release matches this filter.
        </div>
      ) : (
        <div className="resend-glass-panel @container overflow-hidden rounded-2xl">
          <div aria-hidden className="hidden grid-cols-[minmax(0,1.4fr)_1fr_6rem_4rem_8rem_minmax(0,1fr)] gap-3 bg-zinc-50/80 px-5 py-3 font-mono text-[10.5px] tracking-wide text-zinc-500 uppercase @min-[730px]:grid dark:bg-white/[0.02]">
            <span>Extension</span><span>Version</span><span>Status</span><span>Size</span><span>Uploaded</span><span>Review note</span>
          </div>
          <ul aria-label="All releases" className="divide-y divide-zinc-200/70 dark:divide-white/[0.06]">
            {rows.map(({ ext, version }) => {
              const tone = statusDotClasses(version.status);
              return (
                <li key={`${ext.ext_id}-${version.version_code}`}>
                  <button type="button" onClick={() => onOpen(ext.ext_id, version.version_code)}
                    className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-4 text-left text-xs transition-colors hover:bg-black/[0.025] focus-visible:outline-2 focus-visible:-outline-offset-2 @min-[730px]:grid-cols-[minmax(0,1.4fr)_1fr_6rem_4rem_8rem_minmax(0,1fr)] @min-[730px]:px-5 dark:hover:bg-white/[0.03]">
                    <span className="min-w-0">
                      <span className="block truncate font-display text-sm font-medium text-zinc-950 dark:text-white">{ext.name}</span>
                      <span className="block truncate font-mono text-[11px] text-zinc-500 dark:text-zinc-400">{ext.ext_id}</span>
                    </span>
                    <span className="font-mono break-all text-zinc-700 dark:text-zinc-300">{version.version} ({version.version_code})</span>
                    <span className={cn("col-start-2 row-start-1 inline-flex items-center gap-1.5 font-mono text-[11px] font-medium @min-[730px]:col-auto @min-[730px]:row-auto", tone.text)}>
                      <span className={cn("size-1.5 rounded-full", tone.dot)} />{version.status}
                    </span>
                    <span className="font-mono text-zinc-500 dark:text-zinc-400">{formatBytes(version.file_size)}</span>
                    <span className="col-span-2 text-zinc-500 @min-[730px]:col-auto dark:text-zinc-400">{formatDateTime(version.created_at)}</span>
                    <span className={cn("col-span-2 truncate text-zinc-500 @min-[730px]:col-auto dark:text-zinc-400", !version.review_note && "hidden @min-[730px]:block")}>{version.review_note || "—"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function AccountView({
  me,
  extensions,
  onVerified,
  onReloadMe,
  signOut,
}: {
  me: DeveloperMe | null;
  extensions: DevExtension[];
  onVerified: () => void;
  onReloadMe: () => void;
  signOut: () => void;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-medium tracking-[-0.03em] text-zinc-950 dark:text-white">
          Account
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          The KodaHosting account that publishes under your name.
        </p>
      </div>

      <VerifyEmail me={me} onVerified={() => { onVerified(); onReloadMe(); }} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="resend-glass-panel rounded-2xl p-6">
          <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">
            Account details
          </h2>
          <dl className="mt-4 divide-y divide-zinc-200/70 text-sm dark:divide-white/[0.06]">
            <div className="flex items-center justify-between gap-4 py-2.5 first:pt-0">
              <dt className="text-zinc-500">E-mail</dt>
              <dd className="truncate font-mono text-xs text-zinc-900 dark:text-zinc-100">
                {me?.email || "-"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-zinc-500">Status</dt>
              <dd
                className={cn(
                  "inline-flex items-center gap-1.5 font-mono text-xs",
                  me?.email_verified
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-300",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    me?.email_verified ? "bg-emerald-500 dark:bg-emerald-400" : "bg-amber-500 dark:bg-amber-400",
                  )}
                />
                {me?.email_verified ? "Verified" : "Not verified"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-zinc-500">Member since</dt>
              <dd className="font-mono text-xs text-zinc-900 dark:text-zinc-100">
                {formatDate(me?.member_since)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-zinc-500">Extensions</dt>
              <dd className="font-mono text-xs tabular-nums text-zinc-900 dark:text-zinc-100">
                {extensions.length}
              </dd>
            </div>
            {me?.mc_username ? (
              <div className="flex items-center justify-between gap-4 py-2.5 last:pb-0">
                <dt className="text-zinc-500">Minecraft name</dt>
                <dd className="font-mono text-xs text-zinc-900 dark:text-zinc-100">{me.mc_username}</dd>
              </div>
            ) : null}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-zinc-200/70 pt-4 dark:border-white/[0.06]">
            <a href="/dashboard" className="koda-btn-pill h-8 px-3.5 text-xs">
              Dashboard
            </a>
            <button
              type="button"
              onClick={signOut}
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-zinc-600 transition-colors hover:bg-black/[0.05] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              <LogOut className="size-3.5" /> Sign out
            </button>
          </div>
        </div>

        <div className="resend-glass-panel flex flex-col justify-between rounded-2xl p-6">
          <div>
            <h2 className="font-display text-sm font-medium text-zinc-950 dark:text-white">
              Publishing rules
            </h2>
            <div className="mt-3 space-y-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
              <p>
                Every new extension and release is reviewed by hand before appearing in the store. You get the decision in the app and the exact reason stays visible here.
              </p>
              <p>
                Each package must contain a valid <code className="rounded bg-black/[0.06] px-1.5 py-0.5 font-mono text-xs dark:bg-white/[0.08]">manifest.json</code> matching the extension id, announced versionCode, and license.
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2 border-t border-zinc-200/70 pt-4 dark:border-white/[0.06]">
            <a href="/docs" className="koda-btn-pill h-8 px-3.5 text-xs">
              Documentation
            </a>
            <a
              href="https://github.com/libredroid-project/KodaNetwork/tree/main/extensions"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs text-zinc-600 transition-colors hover:bg-black/[0.05] hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white"
            >
              Extension examples <ExternalLink className="size-3.5 opacity-75" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DeveloperConsole({
  me,
  extensions,
  trash,
  loading,
  error,
  signOut,
  onReload,
  onReloadMe,
}: {
  me: DeveloperMe | null;
  extensions: DevExtension[];
  trash: TrashedExtension[];
  loading: boolean;
  error: string;
  signOut: () => void;
  onReload: () => void;
  onReloadMe: () => void;
}) {
  const [route, setRoute] = useState<ConsoleRoute>(() => parseRoute(window.location.pathname));
  const [submitOpen, setSubmitOpen] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get("new") === "1" || params.get("submit") === "1";
  });
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem("koda_console_theme") === "light";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.has("new") || url.searchParams.has("submit")) {
      url.searchParams.delete("new");
      url.searchParams.delete("submit");
      window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", !light);
    try {
      localStorage.setItem("koda_console_theme", light ? "light" : "dark");
    } catch {
      // private mode, the toggle still works for this visit
    }
  }, [light]);

  useEffect(() => {
    const onPop = () => {
      setRoute(parseRoute(window.location.pathname));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const active = extensions.find((ext) => ext.ext_id === route.extId) || null;
  const inReview = Boolean(active && pendingVersion(active));

  useEffect(() => {
    if (!loading && inReview && route.release) {
      setRoute(navigate({ ...route, release: false }, true));
    }
  }, [loading, inReview, route]);

  function go(next: ConsoleRoute, replace = false) {
    setRoute(navigate(next, replace));
    window.scrollTo({ top: 0 });
  }

  function openExtension(extId: string) {
    go({ view: "extensions", extId, tab: "listing", release: false });
  }

  function switchView(next: View) {
    go({ view: next, extId: null, tab: "listing", release: false });
  }

  const mineItems: MyExtension[] = useMemo(() => submitOpen ? extensions.map((ext) => ({
    ext_id: ext.ext_id,
    name: ext.name,
    status: ext.status,
    review_note: ext.review_note ?? undefined,
    downloads: ext.downloads,
    versions: ext.versions.map((version) => ({
      version: version.version,
      version_code: version.version_code,
    })),
  })) : [], [extensions, submitOpen]);

  const consoleNavItems: AnimatedSidebarItem[] = useMemo(
    () =>
      NAV.map((item) => ({
        id: item.id,
        label: item.label,
        icon: item.icon,
        onClick: () => switchView(item.id),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const resourceItems: AnimatedSidebarItem[] = useMemo(
    () => [
      { id: "docs", label: "Documentation", icon: BookOpen, href: "/docs" },
      { id: "store", label: "Store", icon: Puzzle, href: "/store" },
      { id: "support-mail", label: "Email support", icon: LifeBuoy, href: "mailto:support@kodaserv.eu" },
    ],
    [],
  );

  return (
    <>
      <SidebarProvider>
        <Sidebar className="border-r border-zinc-200 bg-zinc-50 dark:border-white/[0.06] dark:bg-black">
          <div aria-hidden="true" className="dev-rainbow-line h-[3px] w-full shrink-0" />
          <SidebarHeader className="border-b border-zinc-200/80 px-4 py-4 dark:border-white/[0.06]">
            <a href="/" className="flex items-center gap-2.5">
              <AppIcon size="sm" />
              <span className="font-display text-[15px] font-semibold tracking-[-0.025em] text-zinc-950 dark:text-white">
                Koda<span className="text-brand-ink">Hosting</span>
              </span>
            </a>
          </SidebarHeader>

          <SidebarContent className="px-2.5 py-4">
            <SidebarGroup className="p-0">
              <SidebarGroupLabel className="mb-1 h-6 px-2.5 font-mono text-[10.5px] font-medium tracking-[0.08em] text-zinc-500 uppercase dark:text-zinc-600">
                Console
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <AnimatedSidebarNav
                  items={consoleNavItems}
                  activeId={route.view === "account" ? null : route.view}
                />
              </SidebarGroupContent>
            </SidebarGroup>

            <SidebarGroup className="mt-6 p-0">
              <SidebarGroupLabel className="mb-1 h-6 px-2.5 font-mono text-[10.5px] font-medium tracking-[0.08em] text-zinc-500 uppercase dark:text-zinc-600">
                Resources
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <AnimatedSidebarNav items={resourceItems} activeId={null} />
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter className="border-t border-zinc-200/80 p-2.5 dark:border-white/[0.06]">
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={route.view === "account"}
                  onClick={() => switchView("account")}
                  className={cn(
                    "relative h-auto rounded-lg px-2.5 py-2 font-display transition-colors",
                    route.view === "account"
                      ? "!bg-black/[0.06] !text-zinc-950 dark:!bg-white/[0.065] dark:!text-white"
                      : "text-zinc-600 hover:!bg-black/[0.04] hover:!text-zinc-950 dark:text-zinc-300 dark:hover:!bg-white/[0.04] dark:hover:!text-white",
                  )}
                >
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-black/[0.07] font-mono text-[11px] font-medium text-zinc-950 dark:bg-white/[0.08] dark:text-white">
                    {(me?.email || "A").charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 text-left">
                    <div className="truncate text-xs font-medium text-zinc-950 dark:text-white">
                      {me?.mc_username || "Account"}
                    </div>
                    <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-500">
                      {me?.email || "Developer settings"}
                    </div>
                  </div>
                  <ChevronRight className="size-3.5 shrink-0 text-zinc-400 dark:text-zinc-600" />
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarFooter>
        </Sidebar>

        <SidebarInset className="bg-white text-zinc-950 dark:bg-black dark:text-zinc-100">
          <header className="sticky top-0 z-30 flex h-16 min-w-0 items-center gap-1.5 border-b border-zinc-200/80 bg-white/85 px-3 backdrop-blur-md sm:gap-3 sm:px-4 md:px-6 dark:border-white/[0.06] dark:bg-black/80">
            <SidebarTrigger className="size-10 shrink-0 rounded-lg sm:size-8 text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-white/[0.06] dark:hover:text-white" />
            <span className="min-w-0 truncate font-display text-sm font-medium text-zinc-950 dark:text-white">
              Developer<span className="hidden min-[360px]:inline"> console</span>
            </span>
            <div className="flex-1" />
            {route.extId === null && <button type="button" aria-label="Refresh extensions" onClick={onReload}
              className="koda-btn-pill size-10 shrink-0 sm:size-8" disabled={loading}>
              <RefreshCw className={cn("size-3.5", loading && "motion-safe:animate-spin")} />
            </button>}
            <button
              type="button"
              onClick={() => setLight((value) => !value)}
              aria-label={light ? "Switch to dark mode" : "Switch to light mode"}
              className="koda-btn-pill size-10 shrink-0 text-xs whitespace-nowrap sm:h-8 sm:w-auto sm:px-3"
            >
              {light ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
              <span className="hidden sm:inline">{light ? "Dark" : "Light"}</span>
            </button>
            <a
              href="/dashboard"
              aria-label="Dashboard"
              className="koda-btn-pill size-10 shrink-0 text-xs whitespace-nowrap sm:h-8 sm:w-auto sm:px-3.5"
            >
              <span className="hidden sm:inline">Dashboard</span> <ExternalLink className="size-3.5 opacity-70" />
            </a>
          </header>

          <div className="p-4 md:p-8">
            <div
              key={`${route.view}:${route.extId ?? ""}:${route.tab}:${route.release ? "new" : ""}`}
              className="page-reveal mx-auto w-full max-w-5xl"
            >
              <SectionLoader label={route.release ? "the release form" : route.extId ? route.tab : route.view}>
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-24 text-sm text-zinc-500 dark:text-zinc-400">
                  <Loader2 className="size-4 animate-spin" /> Loading your extensions...
                </div>
              ) : error ? (
                <ErrorState
                  code="CONSOLE UNAVAILABLE"
                  title="The console could not load"
                  description="We could not reach the KodaHosting developer API. Check your network connection and try again."
                  detail={error}
                  onRetry={onReload}
                  secondaryAction={
                    <a href="/dashboard" className="koda-btn-pill h-9 px-4 text-xs">
                      Open dashboard
                    </a>
                  }
                />
              ) : route.view === "trash" ? (
                <ExtensionTrash items={trash} onChanged={onReload} />
              ) : route.view === "overview" ? (
                <DeveloperOverview
                  me={me}
                  extensions={extensions}
                  onOpenExtension={openExtension}
                  onNew={() => setSubmitOpen(true)}
                  onVerified={onReloadMe}
                  onShowAccount={() => switchView("account")}
                />
              ) : route.view === "extensions" ? (
                active ? (
                  <Workspace
                    ext={active}
                    tab={route.tab}
                    versionCode={route.versionCode}
                    releaseOpen={route.release && !inReview}
                    onTab={(next) => go({ ...route, tab: next, release: false, versionCode: undefined })}
                    onBack={() => go({ ...route, extId: null, tab: "listing", release: false, versionCode: undefined })}
                    onReleaseChange={(open) => go({ ...route, release: open, versionCode: undefined })}
                    onChanged={onReload}
                  />
                ) : route.extId ? (
                  <ErrorState title="Listing unavailable" description="This extension may have moved to Trash or belong to another account."
                    onRetry={onReload} secondaryAction={<button onClick={() => switchView("extensions")} className="koda-btn-pill px-4 py-2 text-xs">All extensions</button>} />
                ) : (
                  <ExtensionList
                    extensions={extensions}
                    onOpen={openExtension}
                    onNew={() => setSubmitOpen(true)}
                  />
                )
              ) : route.view === "releases" ? (
                <ReleasesView extensions={extensions} onOpen={(extId, versionCode) =>
                  go({ view: "extensions", extId, tab: "releases", release: false, versionCode })} />
              ) : route.view === "analytics" ? (
                <DeveloperAnalytics extensions={extensions} />
              ) : route.view === "support" ? (
                <DeveloperSupport extensions={extensions} />
              ) : (
                <AccountView
                  me={me}
                  extensions={extensions}
                  onVerified={onReloadMe}
                  onReloadMe={onReloadMe}
                  signOut={signOut}
                />
              )}
              </SectionLoader>
            </div>
          </div>

          <SiteFooter className="mt-10 [&>div]:max-w-5xl" />
        </SidebarInset>
      </SidebarProvider>

      {submitOpen && (
        <SectionLoader floating label="extension submission">
          <SubmitDialog open onOpenChange={setSubmitOpen} mineItems={mineItems} onSubmitted={onReload} />
        </SectionLoader>
      )}
    </>
  );
}
