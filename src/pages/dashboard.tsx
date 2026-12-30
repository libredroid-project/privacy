import { lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppIcon } from "@/components/app-icon";
import { SectionLoader } from "@/components/section-loader";
import { useServerList } from "@/store/use-server-list";
import { useSession } from "@/store/use-session";
import {
  Activity,
  ArrowUpRight,
  Database,
  FileText,
  Loader2,
  LogOut,
  MessagesSquare,
  Puzzle,
  Scale,
  Server,
  Terminal,
  UserRound,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import { AnimatedSidebarNav, type AnimatedSidebarItem } from "@/components/animated-sidebar-nav";
import { OverloadDialog } from "@/components/overload-dialog";
import { SiteFooter } from "@/components/site-footer";
import { api, setRateLimitHandler } from "@/lib/api";
import { avatarInitial, avatarUrl, appStateDetails, resolveKodaDashUrl, hostDevice, type AppStateDetails, type Me, type ServerRow } from "@/lib/server-status";
import { supabase } from "@/lib/supabase";
import { DatabasesView, ServersView, AppStatusCard } from "@/dashboard/servers-view";
import type { DeviceRow, ExtensionItem, MyExtensionItem } from "@/dashboard/types";

const AccountView = lazy(() => import("@/dashboard/account-view").then(m => ({ default: m.AccountView })));
const ExtensionsView = lazy(() => import("@/dashboard/extensions-view").then(m => ({ default: m.ExtensionsView })));
const LegalView = lazy(() => import("@/dashboard/legal-view").then(m => ({ default: m.LegalView })));
const LicensesView = lazy(() => import("@/dashboard/licenses-view").then(m => ({ default: m.LicensesView })));
const LoginView = lazy(() => import("@/dashboard/login-view").then(m => ({ default: m.LoginView })));
const StatusView = lazy(() => import("@/dashboard/status-view").then(m => ({ default: m.StatusView })));
const TicketsView = lazy(() => import("@/dashboard/tickets-view").then(m => ({ default: m.TicketsView })));

type TabId =
  | "servers"
  | "databases"
  | "tickets"
  | "extensions"
  | "account"
  | "status"
  | "licenses"
  | "legal";

type Feedback = { tone: "ok" | "err"; text: string };

const MANAGE: { id: TabId; label: string; icon: typeof Server }[] = [
  { id: "servers", label: "Servers", icon: Server },
  { id: "databases", label: "Databases", icon: Database },
  { id: "tickets", label: "Support Tickets", icon: MessagesSquare },
  { id: "extensions", label: "Extensions", icon: Puzzle },
  { id: "account", label: "Account", icon: UserRound },
];

const INFO: { id: TabId; label: string; icon: typeof Server }[] = [
  { id: "status", label: "Status", icon: Activity },
  { id: "licenses", label: "Licenses", icon: FileText },
  { id: "legal", label: "Legal", icon: Scale },
];

interface ShellProps {
  userId: string;
  signOut: () => Promise<unknown>;
  me: Me | null;
  devices: DeviceRow[];
  accountLoading: boolean;
  accountError: string;
  deviceError: string;
  loadAccount: () => Promise<void>;
  servers: ServerRow[];
  serversError: string;
  appStatus: AppStateDetails | null;
  busyHosts: ReadonlySet<string>;
  serversLoading: boolean;
  feedback: Record<string, Feedback>;
  sendCommand: (row: ServerRow, action: "start" | "restart" | "stop") => void;
  openKodaDash: (row: ServerRow) => void;
  fetchServers: () => Promise<void>;
  allExt: ExtensionItem[];
  mineExt: MyExtensionItem[];
  extLoading: boolean;
  extError: string;
  loadExtensions: () => Promise<void>;
}

function DashboardShell(props: ShellProps) {
  const { setOpenMobile } = useSidebar();
  const [tab, setTab] = useState<TabId>("servers");
  const [inviteBanner, setInviteBanner] = useState<Feedback | null>(null);
  const inviteHandled = useRef(false);
  const inviteToken = useMemo(
    () => (new URLSearchParams(window.location.search).get("invite") || "").trim().toLowerCase(),
    [],
  );

  function switchTab(next: TabId) {
    setTab(next);
    window.scrollTo({ top: 0 });
    setOpenMobile(false);
    if (next === "account") void props.loadAccount();
    if (next === "extensions") void props.loadExtensions();
  }

  useEffect(() => {
    if (!props.userId || inviteHandled.current) return;
    if (!/^[a-f0-9]{18}$/.test(inviteToken)) return;
    inviteHandled.current = true;
    api(`/v1/invite/${encodeURIComponent(inviteToken)}/accept`, {
      method: "POST",
      referrerPolicy: "no-referrer",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })
      .then(() => {
        const url = new URL(window.location.href);
        if (url.searchParams.get("invite")?.toLowerCase() === inviteToken) {
          url.searchParams.delete("invite");
          history.replaceState(history.state, "", url);
        }
        setInviteBanner({
          tone: "ok",
          text: "Invite accepted. The shared server is in your list below.",
        });
        switchTab("servers");
        void props.fetchServers();
      })
      .catch((err: Error) => {
        setInviteBanner({
          tone: "err",
          text: err.message === "invite_invalid"
            ? "This invite expired, was revoked, or has already been used. Ask the owner for a new link."
            : "Could not confirm the invite. Reload to try again.",
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.userId, inviteToken]);

  function renderTab() {
    switch (tab) {
      case "servers":
        return (
          <ServersView
            rows={props.servers}
            error={props.serversError}
            busyHosts={props.busyHosts}
            loading={props.serversLoading}
            feedback={props.feedback}
            inviteBanner={inviteBanner}
            onCommand={props.sendCommand}
            onOpenDash={props.openKodaDash}
            onRetry={() => void props.fetchServers()}
            onDismissInvite={() => setInviteBanner(null)}
          />
        );
      case "databases":
        return <DatabasesView rows={props.servers} loading={props.serversLoading} error={props.serversError} onRetry={() => void props.fetchServers()} />;
      case "tickets":
        return <TicketsView />;
      case "extensions":
        return (
          <ExtensionsView
            all={props.allExt}
            mine={props.mineExt}
            loading={props.extLoading}
            error={props.extError}
            onRetry={() => void props.loadExtensions()}
          />
        );
      case "account":
        return (
          <AccountView
            me={props.me}
            devices={props.devices}
            loading={props.accountLoading}
            error={props.accountError}
            deviceError={props.deviceError}
            onReload={props.loadAccount}
          />
        );
      case "status":
        return <StatusView />;
      case "licenses":
        return <LicensesView />;
      case "legal":
        return <LegalView />;
      default:
        return null;
    }
  }

  const manageItems: AnimatedSidebarItem[] = useMemo(() => {
    const isControl = props.me?.account_type === "control";
    // control accounts exist only to run servers shared by other people: servers
    // and account, nothing else. the mcp docs link is a normal-account extra too.
    const items: AnimatedSidebarItem[] = [];
    for (const item of MANAGE) {
      if (isControl && item.id !== "servers" && item.id !== "account") continue;
      items.push({
        id: item.id,
        label: item.label,
        icon: item.icon,
        onClick: () => switchTab(item.id),
      });
    }
    if (!isControl) {
      items.push({
        id: "mcp",
        label: "KodaDash MCP",
        icon: Terminal,
        href: "/mcp",
      });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.me?.account_type]);

  const infoItems: AnimatedSidebarItem[] = useMemo(
    () =>
      INFO.map((item) => ({
        id: item.id,
        label: item.label,
        icon: item.icon,
        onClick: () => switchTab(item.id),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <>
      <Sidebar className="border-r border-white/[0.06] bg-black">
        <SidebarHeader className="border-b border-white/[0.06] px-4 py-4">
          <a href="/" className="flex items-center gap-2.5">
            <AppIcon size="sm" />
            <span className="font-display text-[15px] font-semibold tracking-[-0.025em] text-white">
              Koda<span className="text-brand-ink">Hosting</span>
            </span>
          </a>
        </SidebarHeader>

        <SidebarContent className="px-2.5 py-4">
          <SidebarGroup className="p-0">
            <SidebarGroupLabel className="mb-1 h-6 px-2.5 font-mono text-[10.5px] font-medium tracking-[0.08em] text-zinc-600 uppercase">
              Manage
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <AnimatedSidebarNav items={manageItems} activeId={tab} />
            </SidebarGroupContent>
          </SidebarGroup>

          <SidebarGroup className="mt-6 p-0">
            <SidebarGroupLabel className="mb-1 h-6 px-2.5 font-mono text-[10.5px] font-medium tracking-[0.08em] text-zinc-600 uppercase">
              Info
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <AnimatedSidebarNav items={infoItems} activeId={tab} />
            </SidebarGroupContent>
          </SidebarGroup>

          {props.me?.account_type !== "control" ? (
            <SidebarGroup className="mt-6 p-0">
              <SidebarGroupLabel className="mb-1 h-6 px-2.5 font-mono text-[10.5px] font-medium tracking-[0.08em] text-zinc-600 uppercase">
                This device
              </SidebarGroupLabel>
              <SidebarGroupContent className="px-1">
                <AppStatusCard status={props.appStatus} />
              </SidebarGroupContent>
            </SidebarGroup>
          ) : null}
        </SidebarContent>

        <SidebarFooter className="border-t border-white/[0.06] p-2.5">
          <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
            <Avatar className="size-7 rounded-lg">
              <AvatarImage src={avatarUrl(props.me) || undefined} alt="" />
              <AvatarFallback className="rounded-lg bg-white/[0.08] font-mono text-[11px] text-white">
                {avatarInitial(props.me)}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display text-xs font-medium text-white">
                {props.me?.nickname || "Account"}
              </div>
              <div className="truncate text-[11px] text-zinc-500">{props.me?.email || "Signed in"}</div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => void props.signOut()}
              aria-label="Sign out"
              className="rounded-lg text-zinc-500 hover:bg-white/[0.06] hover:text-white"
            >
              <LogOut className="size-3.5" />
            </Button>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="bg-black">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-white/[0.06] bg-black/80 px-4 backdrop-blur-md md:px-6">
          <SidebarTrigger className="rounded-lg text-zinc-400 hover:bg-white/[0.06] hover:text-white" />
          <span className="font-display text-sm font-medium text-white">Dashboard</span>
          <div className="flex-1" />
          <a href="/" className="koda-btn-pill h-8 px-3.5 text-xs whitespace-nowrap shrink-0">
            Website
            <ArrowUpRight className="size-3.5 text-zinc-400" />
          </a>
        </header>

        <div className="p-4 md:p-8">
          <div key={tab} className="page-reveal mx-auto w-full max-w-5xl">
            {props.me?.account_type === "control" ? (
              <div className="mb-6 rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] px-4 py-3.5 text-sm leading-6 text-amber-200">
                <span className="font-medium text-amber-100">Control account.</span>{" "}
                This account exists only to control servers shared with you. It becomes a full
                account automatically as soon as you create your own server in the KodaHosting app.
              </div>
            ) : null}
            <SectionLoader label={tab}>{renderTab()}</SectionLoader>
          </div>
        </div>

        <SiteFooter className="mt-10 [&>div]:max-w-5xl" />
      </SidebarInset>
    </>
  );
}

export function DashboardPage() {
  const { session, ready, signOut } = useSession();
  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading the dashboard…
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <SectionLoader label="sign in"><LoginView /></SectionLoader>
        <Toaster position="bottom-right" />
      </>
    );
  }

  return <AccountDashboard key={session.user.id} userId={session.user.id} signOut={signOut} />;
}

function AccountDashboard({ userId, signOut }: Pick<ShellProps, "userId" | "signOut">) {
  const { servers, error: serversError, loading: serversLoading, fetchServers } = useServerList(userId, "dashboard");
  const phone = hostDevice(servers);
  const appStatus = phone && !serversError ? appStateDetails(phone.app_state, phone.app_last_ping) : null;
  const [busyHosts, setBusyHosts] = useState<Set<string>>(new Set());
  const pendingTabs = useRef(new Set<() => void>());
  const refreshTimers = useRef(new Set<number>());
  const pendingCommands = useRef(new Map<string, AbortController>());
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});

  const [me, setMe] = useState<Me | null>(null);
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState("");
  const [deviceError, setDeviceError] = useState("");

  const [allExt, setAllExt] = useState<ExtensionItem[]>([]);
  const [mineExt, setMineExt] = useState<MyExtensionItem[]>([]);
  const [extLoading, setExtLoading] = useState(false);
  const [extError, setExtError] = useState("");

  const [overload, setOverload] = useState({ open: false, seconds: 30, nonce: 0 });

  useEffect(() => {
    setRateLimitHandler((seconds) =>
      setOverload((current) => ({ open: true, seconds, nonce: current.nonce + 1 })),
    );
    return () => setRateLimitHandler(null);
  }, []);

  const accountRequest = useRef<AbortController | null>(null);
  const loadAccount = useCallback(async (includeDevices = true) => {
    accountRequest.current?.abort();
    const request = new AbortController();
    accountRequest.current = request;
    const { signal } = request;
    setAccountLoading(true);
    setAccountError("");
    setDeviceError("");
    const profile = api<{ me: Me }>("/v1/me", { signal })
      .then(({ me }) => { if (!signal.aborted) setMe(me); })
      .catch((err: Error) => { if (!signal.aborted) setAccountError(err.message); });
    // The sidebar only needs the profile. Load the device list on the Account tab.
    const devices = includeDevices && api<{ items?: DeviceRow[] }>("/v1/me/devices", { signal })
      .then(({ items }) => { if (!signal.aborted) setDevices(items || []); })
      .catch((err: Error) => { if (!signal.aborted) setDeviceError(err.message); });
    await Promise.all([profile, devices]);
    if (accountRequest.current === request) {
      setAccountLoading(false);
      accountRequest.current = null;
    }
  }, []);

  const loadExtensions = useCallback(async () => {
    setExtLoading(true);
    setExtError("");
    try {
      const [all, mine] = await Promise.all([
        api<{ items?: ExtensionItem[] }>("/v1/extensions"),
        api<{ items?: MyExtensionItem[] }>("/v1/me/extensions"),
      ]);
      setAllExt(all.items || []);
      setMineExt(mine.items || []);
    } catch (err) {
      setExtError((err as Error).message);
    } finally {
      setExtLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccount(false);
    const tabs = pendingTabs.current;
    const timers = refreshTimers.current;
    const commands = pendingCommands.current;
    return () => {
      accountRequest.current?.abort();
      accountRequest.current = null;
      for (const close of tabs) close();
      for (const timer of timers) window.clearTimeout(timer);
      for (const command of commands.values()) command.abort();
      commands.clear();
      tabs.clear();
      timers.clear();
    };
  }, [loadAccount]);

  function sendCommand(row: ServerRow, action: "start" | "restart" | "stop") {
    const key = row.id || row.host;
    if (pendingCommands.current.has(key) || row.is_banned || serversError) return;
    const request = new AbortController();
    pendingCommands.current.set(key, request);
    const timeout = window.setTimeout(() => request.abort(), 12_000);
    setBusyHosts((current) => new Set(current).add(key));
    setFeedback((current) => ({
      ...current,
      [key]: { tone: "ok", text: `Sending ${action}…` },
    }));
    api(`/v1/me/servers/${encodeURIComponent(row.host)}/action`, {
      method: "POST",
      signal: request.signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, server_id: row.id }),
    })
      .then(() => {
        if (pendingCommands.current.get(key) !== request) return;
        setFeedback((current) => ({
          ...current,
          [key]: { tone: "ok", text: `${action} sent. The list refreshes in a moment.` },
        }));
        const timer = window.setTimeout(() => {
          refreshTimers.current.delete(timer);
          void fetchServers();
        }, 3000);
        refreshTimers.current.add(timer);
      })
      .catch((err: Error) => {
        if (pendingCommands.current.get(key) !== request) return;
        const text = request.signal.aborted
          ? "No confirmation received. Check the server status before retrying."
          : err.message;
        setFeedback((current) => ({ ...current, [key]: { tone: "err", text } }));
        void fetchServers();
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (pendingCommands.current.get(key) !== request) return;
        pendingCommands.current.delete(key);
        setBusyHosts((current) => {
          const next = new Set(current);
          next.delete(key);
          return next;
        });
      });
  }

  async function openKodaDash(row: ServerRow) {
    // Reserve the tab during the click so the async account refresh isn't blocked.
    const tab = window.open("about:blank", "_blank");
    const showError = (text: string) =>
      setFeedback((current) => ({ ...current, [row.id || row.host]: { tone: "err", text } }));
    if (!tab) {
      showError("Allow pop-ups to open KodaDash and try again.");
      return;
    }
    tab.opener = null;
    const pending = tab.document;
    const policy = pending.createElement("meta");
    policy.name = "referrer";
    policy.content = "no-referrer";
    pending.head.append(policy);
    pending.title = "Connecting to KodaDash";
    pending.documentElement.style.colorScheme = "dark";
    pending.body.style.cssText = "font: 15px system-ui; display: grid; min-height: 90vh; place-items: center";
    pending.body.textContent = "Connecting to KodaDash…";
    const waiting = () => {
      try { return !tab.closed && tab.document === pending; }
      catch { return false; } // The user navigated away.
    };
    const close = () => { if (waiting()) tab.close(); };
    pendingTabs.current.add(close);
    try {
      const url = await resolveKodaDashUrl(row, async () => {
        if (!waiting()) return [];
        const lookup = supabase.rpc("rpc_get_servers_for_auth")
          .select("id,host,base_domain,server_version,last_online,kodadash_port,kodadash_token,is_banned");
        const query = row.id ? lookup.eq("id", row.id) : lookup.eq("host", row.host);
        const { data, error } = await query.abortSignal(AbortSignal.timeout(12_000));
        if (error) throw new Error("Could not refresh KodaDash access. Sign in again and retry.");
        return (data || []) as ServerRow[];
      });
      if (waiting()) tab.location.replace(url);
    } catch (error) {
      if (!waiting()) return;
      tab.close();
      showError(error instanceof Error ? error.message : "Could not open KodaDash. Try again.");
    } finally {
      pendingTabs.current.delete(close);
    }
  }

  return (
    <>
      <SidebarProvider>
        <DashboardShell
          userId={userId}
          signOut={signOut}
          me={me}
          devices={devices}
          accountLoading={accountLoading}
          accountError={accountError}
          deviceError={deviceError}
          loadAccount={loadAccount}
          servers={servers}
          serversError={serversError}
          appStatus={appStatus}
          busyHosts={busyHosts}
          serversLoading={serversLoading}
          feedback={feedback}
          sendCommand={sendCommand}
          openKodaDash={openKodaDash}
          fetchServers={fetchServers}
          allExt={allExt}
          mineExt={mineExt}
          extLoading={extLoading}
          extError={extError}
          loadExtensions={loadExtensions}
        />
      </SidebarProvider>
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
