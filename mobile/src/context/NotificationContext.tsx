import { createContext, ReactNode, useCallback, useContext, useMemo } from 'react';
import useSWR from 'swr';

import api, { fetcher } from '@/lib/api';
import { useAuth } from './AuthContext';

interface Counts {
  messages: number;
  notifications: number;
}

interface NotificationContextValue {
  unreadNotifications: number;
  fetchCounts: () => Promise<void>;
  markNotificationsRead: () => void;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

// Mirrors frontend/src/context/NotificationContext.tsx's `/users/counts/` polling layer
// only — web additionally pushes live updates over a WebSocket (`/ws/updates/`) and also
// tracks unread messages/`isChatFullscreen`, neither of which applies yet: messaging
// doesn't exist on mobile (Faz 5), so there's no fullscreen chat to hide the tab bar for,
// and the message badge stays hardcoded 0 in MobileTabBar/BottomBarStack until then. The
// 30s poll below is the same baseline cadence web's own WebSocket falls back to, so this
// is a straight subset, not a degraded port.
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  const { data, mutate } = useSWR<Counts>(user ? '/users/counts/' : null, fetcher, {
    refreshInterval: 30000,
    revalidateOnFocus: false,
  });

  const unreadNotifications = data?.notifications ?? 0;

  const fetchCounts = useCallback(async () => {
    await mutate();
  }, [mutate]);

  const markNotificationsRead = useCallback(() => {
    mutate((current) => ({ messages: current?.messages ?? 0, notifications: 0 }), { revalidate: false });
    api.post('/notifications/mark_all_read/').catch((error) => {
      console.error('Failed to mark notifications as read:', error);
    });
  }, [mutate]);

  const value = useMemo<NotificationContextValue>(
    () => ({ unreadNotifications, fetchCounts, markNotificationsRead }),
    [unreadNotifications, fetchCounts, markNotificationsRead]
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
