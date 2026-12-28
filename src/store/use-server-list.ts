import { useCallback, useEffect, useRef, useState } from "react";
import { createServerRefresh, type ServerList } from "@/lib/server-refresh";
import { watchServerStatus, type ServerRow } from "@/lib/server-status";
import { supabase } from "@/lib/supabase";

const summary = "id,host,base_domain,server_version,last_online,kodadash_port,is_banned";
// Fetch the owner token only when opening a fresh KodaDash tab.
const dashboard = summary + ",ram_mb,online_players,max_players,is_guest,app_state,app_last_ping,"
  + "device_model,os_version,app_version,total_ram_mb,free_ram_mb,cpu_cores,battery_level,is_charging,network_type,screen_resolution";

export function useServerList(userId: string, view: "dashboard" | "mcp") {
  const [list, setList] = useState<ServerList>({ servers: [], loading: !!userId, error: "" });
  const reader = useRef<ReturnType<typeof createServerRefresh> | null>(null);
  const fetchServers = useCallback(async () => { await reader.current?.refresh(); }, []);

  useEffect(() => {
    if (!userId) return;
    const loader = createServerRefresh(async (signal) => {
      const { data, error } = await supabase.rpc("rpc_get_servers_for_auth")
        .select(view === "mcp" ? summary : dashboard)
        .abortSignal(signal);
      if (error) throw new Error(error.message);
      const rows: unknown = data;
      if (!Array.isArray(rows) || !rows.every((row) => typeof row?.host === "string")) {
        throw new Error("The server list was incomplete. Please try again.");
      }
      return rows as ServerRow[];
    }, (change) => setList((current) => ({ ...current, ...change })));
    reader.current = loader;
    void loader.refresh();
    const stop = watchServerStatus(() => void loader.refresh(true));
    return () => {
      stop();
      reader.current = null;
      loader.dispose();
    };
  }, [userId, view]);

  return { ...list, fetchServers };
}
