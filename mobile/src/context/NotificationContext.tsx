import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';

import api, { fetcher } from '@/lib/api';
import { useAuth } from './AuthContext';
import { useRealtimeSocket } from '@/lib/realtimeSocket';

interface Counts {
  messages: number;
  notifications: number;
}

interface NotificationContextValue {
  unreadNotifications: number;
  unreadMessages: number;
  fetchCounts: () => Promise<void>;
  markNotificationsRead: () => void;
  markMessagesRead: () => void;
  // Faz 5: mirrors web's `isChatFullscreen` — set by the open conversation thread screen
  // so the tab bar/bottom chrome can hide itself the same way a pushed status/review
  // detail screen already can, see (tabs)/_layout.tsx.
  isChatFullscreen: boolean;
  setChatFullscreen: (value: boolean) => void;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

// Mirrors frontend/src/context/NotificationContext.tsx's counts layer — WebSocket
// (`/ws/updates/`, owned by RealtimeSocketProvider, mounted just above this one in
// _layout.tsx) is now the PRIMARY source, same as web; the SWR poll below is only a
// resilience backstop (much slower than web's old 30s baseline, since the socket is
// expected to be the one actually keeping this fresh) for the gap before the socket's
// first message arrives, or while it's down/reconnecting.
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { subscribe } = useRealtimeSocket();
  const [isChatFullscreen, setChatFullscreen] = useState(false);

  const { data, mutate } = useSWR<Counts>(user ? '/users/counts/' : null, fetcher, {
    refreshInterval: 60000,
    revalidateOnFocus: false,
  });

  useEffect(() => {
    return subscribe((event) => {
      if (event.type === 'counts') {
        mutate({ messages: event.messages as number, notifications: event.notifications as number }, { revalidate: false });
      }
    });
  }, [subscribe, mutate]);

  const unreadNotifications = data?.notifications ?? 0;
  const unreadMessages = data?.messages ?? 0;

  const fetchCounts = useCallback(async () => {
    await mutate();
  }, [mutate]);

  const markNotificationsRead = useCallback(() => {
    mutate((current) => ({ messages: current?.messages ?? 0, notifications: 0 }), { revalidate: false });
    api.post('/notifications/mark_all_read/').catch((error) => {
      console.error('Failed to mark notifications as read:', error);
    });
  }, [mutate]);

  // Matches web's own markMessagesRead exactly: an optimistic local zero only — the real
  // server-side marking happens when a conversation screen actually reads its messages
  // (GET /messages/ or the explicit mark-read action), not through this function.
  const markMessagesRead = useCallback(() => {
    mutate((current) => ({ messages: 0, notifications: current?.notifications ?? 0 }), { revalidate: false });
  }, [mutate]);

  const value = useMemo<NotificationContextValue>(
    () => ({
      unreadNotifications,
      unreadMessages,
      fetchCounts,
      markNotificationsRead,
      markMessagesRead,
      isChatFullscreen,
      setChatFullscreen,
    }),
    [unreadNotifications, unreadMessages, fetchCounts, markNotificationsRead, markMessagesRead, isChatFullscreen]
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications(): NotificationContextValue {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}
