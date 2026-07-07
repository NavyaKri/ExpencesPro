/**
 * Auth context — Emergent Google Auth + dev login fallback.
 */
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import * as WebBrowser from "expo-web-browser";
import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Platform } from "react-native";
import { api, getToken, setToken, User } from "@/src/api";

type AuthState = {
  user: User | null;
  loading: boolean;
  loginWithGoogle: () => Promise<void>;
  loginDev: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthCtx = createContext<AuthState | null>(null);

async function registerPush(user_id: string) {
  try {
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== "granted") return;
    const tokenResp = await Notifications.getDevicePushTokenAsync();
    await api.post(
      "/register-push",
      {
        user_id,
        platform: Platform.OS,
        device_token: tokenResp.data,
      },
      { auth: false }
    );
  } catch {
    // silent — device may not support / dev environment
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const u = await api.get<User>("/auth/me");
      setUser(u);
      // Register push token after login (best-effort, mobile only)
      if (Platform.OS !== "web") {
        registerPush(u.user_id).catch(() => {});
      }
    } catch {
      setUser(null);
      await setToken(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const t = await getToken();
      if (t) {
        await refreshUser();
      }
      setLoading(false);
    })();
  }, [refreshUser]);

  const processSessionId = useCallback(
    async (sessionId: string) => {
      const resp = await api.post<{ session_token: string; user: User }>(
        "/auth/session",
        { session_token: sessionId },
        { auth: false }
      );
      await setToken(resp.session_token);
      setUser(resp.user);
      if (Platform.OS !== "web") registerPush(resp.user.user_id).catch(() => {});
    },
    []
  );

  const loginWithGoogle = useCallback(async () => {
    const redirectUrl =
      Platform.OS === "web"
        ? (typeof window !== "undefined" ? window.location.origin + "/" : "/")
        : Linking.createURL("auth");
    const authUrl = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;

    if (Platform.OS === "web") {
      if (typeof window !== "undefined") window.location.href = authUrl;
      return;
    }

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUrl);
    if (result.type !== "success" || !result.url) return;
    // parse session_id from hash or query
    const url = result.url;
    let sessionId: string | null = null;
    const hashIdx = url.indexOf("#");
    if (hashIdx >= 0) {
      const params = new URLSearchParams(url.substring(hashIdx + 1));
      sessionId = params.get("session_id");
    }
    if (!sessionId) {
      const qIdx = url.indexOf("?");
      if (qIdx >= 0) {
        const params = new URLSearchParams(url.substring(qIdx + 1));
        sessionId = params.get("session_id");
      }
    }
    if (sessionId) await processSessionId(sessionId);
  }, [processSessionId]);

  // Web: parse session_id fragment on mount
  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const hash = window.location.hash || "";
    const search = window.location.search || "";
    let sid: string | null = null;
    if (hash.startsWith("#")) {
      const p = new URLSearchParams(hash.substring(1));
      sid = p.get("session_id");
    }
    if (!sid && search) {
      const p = new URLSearchParams(search);
      sid = p.get("session_id");
    }
    if (sid) {
      processSessionId(sid).finally(() => {
        window.history.replaceState(null, "", window.location.pathname);
      });
    }
  }, [processSessionId]);

  const loginDev = useCallback(async (email: string) => {
    const resp = await api.post<{ session_token: string; user: User }>(
      "/auth/dev-login",
      { email },
      { auth: false }
    );
    await setToken(resp.session_token);
    setUser(resp.user);
    if (Platform.OS !== "web") registerPush(resp.user.user_id).catch(() => {});
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    await setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, loginWithGoogle, loginDev, logout, refreshUser }),
    [user, loading, loginWithGoogle, loginDev, logout, refreshUser]
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
