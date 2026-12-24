import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { SharedValue, useSharedValue } from 'react-native-reanimated';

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
  // Generic version of the same mechanism for any other screen nested under (tabs) that
  // needs the bottom bar gone while it's focused — e.g. the dashboard screens, where the
  // keyboard opening over a text field otherwise leaves BottomBarStack floating right
  // above the keyboard (the whole (tabs) window resizes on Android's default
  // adjustResize, but BottomBarStack itself doesn't know to get out of the way). Kept
  // separate from isChatFullscreen rather than reusing it, since "chat fullscreen" is a
  // misleading name for a settings form.
  isBottomBarHidden: boolean;
  setBottomBarHidden: (value: boolean) => void;
  // Mirrors web's MobileTabBar.tsx own "close the drawer on any tap outside the nav bar"
  // document-level mousedown listener — RN has no generic equivalent, so instead any
  // screen/component that opens something else overtaking the UI (currently: TopHeader's
  // search overlay) calls requestCollapseDrawer() explicitly. MobileTabBar watches this
  // token and collapses its own expanded News/Recommended drawer in response; the token
  // (not a boolean) so firing it twice in a row without MobileTabBar re-rendering between
  // still reliably triggers a change.
  collapseDrawerToken: number;
  requestCollapseDrawer: () => void;
  // Mirrors web's per-page `useHideOnScroll()` (frontend/src/hooks/useHideOnScroll.ts) —
  // there it's called once inside MobileTabBar itself, reading a single continuous
  // `window.scrollY`; here each screen's own FlatList has its own separate scroll
  // timeline, so `mobile/src/lib/hooks/useHideOnScroll.ts` is called per-screen instead,
  // all writing into this one shared value so MobileTabBar/BottomBarStack's FAB (which
  // live outside any single screen) can react to whichever one is currently focused.
  // A Reanimated SharedValue, not React state: every screen that's ever been visited
  // stays mounted (Expo Router keeps tab screens alive), so each one has its own live
  // `useHideOnScroll()` subscribed to this — plain state would re-render ALL of them on
  // every scroll-direction change, not just the focused one, and that fan-out cost (worse
  // the more screens you'd visited) is what made the hide/show start feeling laggy after
  // navigating around for a while. A shared value's `.value` mutation never goes through
  // React's render cycle at all, on either the writing or the reading (MobileTabBar/FAB's
  // own useAnimatedStyle) side — same reasoning as this file's own `drawerProgress`.
  scrollHiddenBottomBar: SharedValue<number>;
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
  const [isBottomBarHidden, setBottomBarHidden] = useState(false);
  const [collapseDrawerToken, setCollapseDrawerToken] = useState(0);
  const requestCollapseDrawer = useCallback(() => setCollapseDrawerToken((t) => t + 1), []);
  const scrollHiddenBottomBar = useSharedValue(0);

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
      isBottomBarHidden,
      setBottomBarHidden,
      collapseDrawerToken,
      requestCollapseDrawer,
      scrollHiddenBottomBar,
    }),
    [
      unreadNotifications,
      unreadMessages,
      fetchCounts,
      markNotificationsRead,
      markMessagesRead,
      isChatFullscreen,
      isBottomBarHidden,
      collapseDrawerToken,
      requestCollapseDrawer,
      scrollHiddenBottomBar,
    ]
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
