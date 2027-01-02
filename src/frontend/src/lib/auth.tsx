import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { api, getToken, setToken } from "./api";

export type Role = "customer" | "bank" | "admin";

export interface User {
  role: Role;
  sub: number;
  name: string;
  email: string;
  token?: string;
  bank_id?: number;
  bank_code?: string;
  bank_name?: string;
  title?: string;
  fv?: number;
  session_ip?: string;
}

export interface FaceChallenge {
  stage: "face";
  challenge: string;
  face: { enrolled: boolean; algorithm?: string; enrolled_at?: string; last_verified_at?: string };
  user: User;
  ip: string;
}

export type LoginResult =
  | { kind: "session"; user: User }
  | { kind: "face"; challenge: FaceChallenge };

interface AuthCtx {
  user: User | null;
  ready: boolean;
  login: (portal: Role, email: string, password: string) => Promise<LoginResult>;
  completeFace: (challenge: FaceChallenge, template: string, motion: number) => Promise<User>;
  logout: () => void;
}

const Ctx = createContext<AuthCtx>(null as unknown as AuthCtx);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  const load = useCallback(async () => {
    if (!getToken()) {
      setReady(true);
      return;
    }
    try {
      const res = await api<{ user: User }>("/api/auth/me");
      setUser(res.user);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    load();
    const onLogout = () => setUser(null);
    window.addEventListener("kavach:logout", onLogout);
    return () => window.removeEventListener("kavach:logout", onLogout);
  }, [load]);

  const login = useCallback(async (portal: Role, email: string, password: string): Promise<LoginResult> => {
    const res = await api<{ token?: string; user: User; stage?: string; challenge?: string; face?: any; ip?: string }>(
      "/api/auth/login",
      { body: { email, password, portal } }
    );
    if (res.stage === "face" && res.challenge) {
      return {
        kind: "face",
        challenge: {
          stage: "face",
          challenge: res.challenge,
          face: res.face || { enrolled: false },
          user: res.user,
          ip: res.ip || "",
        },
      };
    }
    setToken(res.token || null);
    setUser(res.user);
    return { kind: "session", user: res.user };
  }, []);

  const completeFace = useCallback(async (challenge: FaceChallenge, template: string, motion: number) => {
    const path = challenge.face.enrolled ? "/api/auth/face/verify" : "/api/auth/face/enroll";
    const res = await api<{ token: string; user: User }>(path, {
      body: { challenge: challenge.challenge, template, motion },
    });
    setToken(res.token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, ready, login, completeFace, logout }),
    [user, ready, login, completeFace, logout]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  return useContext(Ctx);
}

/* ------------------------------------------------------------------ */
/* live event stream                                                   */
/* ------------------------------------------------------------------ */

export type LiveEvent = { type: string; at?: string; [key: string]: any };

interface LiveCtx {
  connected: boolean;
  events: LiveEvent[];
  lastAlert: LiveEvent | null;
  lastTxn: LiveEvent | null;
  subscribe: (cb: (e: LiveEvent) => void) => () => void;
}

const LiveContext = createContext<LiveCtx>({
  connected: false,
  events: [],
  lastAlert: null,
  lastTxn: null,
  subscribe: () => () => {},
});

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<LiveEvent[]>([]);
  const [lastAlert, setLastAlert] = useState<LiveEvent | null>(null);
  const [lastTxn, setLastTxn] = useState<LiveEvent | null>(null);
  const listeners = useRef(new Set<(e: LiveEvent) => void>());
  const sourceRef = useRef<EventSource | null>(null);

  const subscribe = useCallback((cb: (e: LiveEvent) => void) => {
    listeners.current.add(cb);
    return () => listeners.current.delete(cb);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let retry: number | undefined;

    const connect = async () => {
      try {
        const { ticket } = await api<{ ticket: string }>("/api/live/ticket", { method: "POST" });
        if (cancelled) return;
        const es = new EventSource(`/api/live/stream?ticket=${encodeURIComponent(ticket)}`);
        sourceRef.current = es;
        es.onopen = () => setConnected(true);
        es.onmessage = (msg) => {
          try {
            const evt = JSON.parse(msg.data) as LiveEvent;
            if (evt.type === "hello") return;
            setEvents((prev) => [evt, ...prev].slice(0, 300));
            if (evt.type === "alert") setLastAlert(evt);
            if (evt.type === "txn") setLastTxn(evt);
            listeners.current.forEach((cb) => cb(evt));
          } catch {
            /* ignore malformed frame */
          }
        };
        es.onerror = () => {
          setConnected(false);
          es.close();
          sourceRef.current = null;
          if (!cancelled) retry = window.setTimeout(connect, 4000);
        };
      } catch {
        if (!cancelled) retry = window.setTimeout(connect, 5000);
      }
    };

    connect();
    return () => {
      cancelled = true;
      if (retry) window.clearTimeout(retry);
      sourceRef.current?.close();
      sourceRef.current = null;
      setConnected(false);
    };
  }, [user]);

  const value = useMemo(
    () => ({ connected, events, lastAlert, lastTxn, subscribe }),
    [connected, events, lastAlert, lastTxn, subscribe]
  );
  return <LiveContext.Provider value={value}>{children}</LiveContext.Provider>;
}

export function useLive() {
  return useContext(LiveContext);
}

export function useLiveHandler(cb: (e: LiveEvent) => void) {
  const { subscribe } = useLive();
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe]);
}
