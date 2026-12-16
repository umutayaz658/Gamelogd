import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';

import { getToken } from './secureStore';
import { useAuth } from '@/context/AuthContext';

export interface RealtimeSocketEvent {
  type: string;
  [key: string]: unknown;
}

interface RealtimeSocketContextValue {
  send: (payload: Record<string, unknown>) => void;
  subscribe: (handler: (event: RealtimeSocketEvent) => void) => () => void;
}

const RealtimeSocketContext = createContext<RealtimeSocketContextValue | undefined>(undefined);

function deriveWsUrl(token: string): string | null {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL;
  if (!apiUrl) return null;
  try {
    const url = new URL(apiUrl);
    const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${url.host}/ws/updates/?token=${token}`;
  } catch {
    return null;
  }
}

/**
 * Single shared WebSocket connection (mirrors web's NotificationContext.tsx — same
 * /ws/updates/ endpoint, same token-in-query-string auth, same fixed-5s reconnect) that
 * both the unread-counts badge AND the messaging screens' live events (Faz 5) ride on —
 * one socket per session, not one per feature, matching how a real chat app (and web's
 * own single connection) does it.
 *
 * The one thing web doesn't need and this does: React Native has no "background tab"
 * throttling concept, just a hard foreground/background split via AppState — so the
 * connection is explicitly closed when the app backgrounds and reopened on foreground,
 * rather than trusting the OS to keep a backgrounded socket alive (it generally won't,
 * and there's no value in it trying to — nothing can be shown while backgrounded anyway).
 */
export function RealtimeSocketProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const socketRef = useRef<WebSocket | null>(null);
  const subscribersRef = useRef<Set<(event: RealtimeSocketEvent) => void>>(new Set());
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isClosedIntentionallyRef = useRef(false);
  const appStateRef = useRef<AppStateStatus>((AppState.currentState ?? 'active') as AppStateStatus);

  const send = useCallback((payload: Record<string, unknown>) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify(payload));
    }
  }, []);

  const subscribe = useCallback((handler: (event: RealtimeSocketEvent) => void) => {
    subscribersRef.current.add(handler);
    return () => {
      subscribersRef.current.delete(handler);
    };
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    const connect = async () => {
      const token = await getToken();
      if (!token) return;
      const wsUrl = deriveWsUrl(token);
      if (!wsUrl) return;

      const socket = new WebSocket(wsUrl);
      socketRef.current = socket;

      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          subscribersRef.current.forEach((handler) => handler(payload));
        } catch (err) {
          console.error('[RealtimeSocket] Failed to parse message:', err);
        }
      };

      socket.onclose = () => {
        if (socketRef.current === socket) {
          socketRef.current = null;
        }
        if (!isClosedIntentionallyRef.current) {
          reconnectTimeoutRef.current = setTimeout(connect, 5000);
        }
      };

      socket.onerror = () => {
        socket.close();
      };
    };

    isClosedIntentionallyRef.current = false;
    connect();

    // Reconnect on foreground, close on background — see this module's own doc comment
    // for why (no browser-style "throttled but alive" middle state to rely on here).
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      const wasActive = appStateRef.current === 'active';
      const isActive = nextState === 'active';
      appStateRef.current = nextState;

      if (wasActive && !isActive) {
        isClosedIntentionallyRef.current = true;
        socketRef.current?.close();
        if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      } else if (!wasActive && isActive) {
        isClosedIntentionallyRef.current = false;
        connect();
      }
    });

    return () => {
      isClosedIntentionallyRef.current = true;
      socketRef.current?.close();
      socketRef.current = null;
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      appStateSub.remove();
    };
  }, [user]);

  const value = useMemo<RealtimeSocketContextValue>(() => ({ send, subscribe }), [send, subscribe]);

  return <RealtimeSocketContext.Provider value={value}>{children}</RealtimeSocketContext.Provider>;
}

export function useRealtimeSocket(): RealtimeSocketContextValue {
  const ctx = useContext(RealtimeSocketContext);
  if (!ctx) throw new Error('useRealtimeSocket must be used within a RealtimeSocketProvider');
  return ctx;
}
