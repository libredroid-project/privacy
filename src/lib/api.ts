import { supabase } from "@/lib/supabase";
import { assertSafeApiPath, isPrivateOrLocalHost } from "@/lib/security";
import { API_BASE, ApiError, checkDebugFault, triggerRateLimit } from "./public-api";
export { ApiError, publicApi, setRateLimitHandler, triggerRateLimit } from "./public-api";

export async function api<T = unknown>(path: string, options: RequestInit = {}): Promise<T> {
  checkDebugFault(path);

  const {
    data: { session },
  } = await supabase.auth.getSession();

  const headers = new Headers(options.headers);
  if (session) headers.set("Authorization", `Bearer ${session.access_token}`);

  const url = assertSafeApiPath(path, API_BASE);
  const res = await fetch(url, { ...options, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;

  if (res.status === 401 && session) {
    // A delayed response must not sign out an account that signed in later.
    const { data } = await supabase.auth.getSession();
    if (data.session?.access_token === session.access_token) {
      await supabase.auth.signOut({ scope: "local" }).catch(() => {});
    }
  }
  if (res.status === 429) {
    triggerRateLimit(Number(body.retry_after) || 30, false);
  }
  if (!res.ok) {
    throw new ApiError(
      typeof body.error === "string" ? body.error : `HTTP ${res.status}`,
      res.status,
      typeof body.error === "string" ? body.error : undefined,
    );
  }
  return body as T;
}

/**
 * Signed upload URLs come from the API, never from user input. Refuse anything
 * that is not a plain https target on a public host before sending bytes there.
 */
export function assertSafeUploadUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("The upload target is not a valid URL.");
  }
  if (url.protocol !== "https:") {
    throw new Error("The upload target must use https.");
  }
  if (url.username || url.password) {
    throw new Error("The upload target must not contain credentials.");
  }
  if (isPrivateOrLocalHost(url.hostname)) {
    throw new Error("The upload target points to a private address.");
  }
}
