import '../../global.css';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '@/context/AuthContext';
import { AnonBannerProvider } from '@/context/AnonBannerContext';
import { ToastProvider } from '@/context/ToastContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { RealtimeSocketProvider } from '@/lib/realtimeSocket';
import { AuthGateProvider } from '@/context/AuthGateContext';
import { PostModalProvider } from '@/context/PostModalContext';
import { ReplyModalProvider } from '@/context/ReplyModalContext';
import AuthRequiredPrompt from '@/components/ui/AuthRequiredPrompt';
import PostModal from '@/components/modals/PostModal';
import ReplyQuoteModal from '@/components/modals/ReplyQuoteModal';
import { useRouteGuard } from '@/lib/auth/routeGuard';

function GuardedSlot() {
  const canRenderRoute = useRouteGuard();
  // While a redirect is pending (the effect inside useRouteGuard hasn't fired yet), skip
  // rendering the actual route — otherwise its real content flashes visibly for one
  // frame before router.replace() takes effect.
  if (!canRenderRoute) return <View className="flex-1 bg-zinc-950" />;
  // <Stack> instead of a bare <Slot/> — functionally the same (auto-resolves whichever
  // file-based route matches, same as (auth)/_layout.tsx's own Stack with no
  // <Stack.Screen> children), but it lets us set a default dark `contentStyle`. Without
  // it, the native screen container's own background (white, independent of anything our
  // JS renders) can show for a frame during a cross-group transition — that's what the
  // white flash during an auth-only -> login bounce actually was, not a JS timing issue.
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#09090b' } }} />;
}

export default function RootLayout() {
  return (
    // Required by react-native-gesture-handler (used for the horizontal platform/badge
    // rows nested inside card-wide Pressables) to resolve correctly on Android.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <ToastProvider>
          <AuthProvider>
            <RealtimeSocketProvider>
              <NotificationProvider>
                <AuthGateProvider>
                  <PostModalProvider>
                    <ReplyModalProvider>
                      <AnonBannerProvider>
                        <GuardedSlot />
                      </AnonBannerProvider>
                      <AuthRequiredPrompt />
                      <PostModal />
                      <ReplyQuoteModal />
                    </ReplyModalProvider>
                  </PostModalProvider>
                </AuthGateProvider>
              </NotificationProvider>
            </RealtimeSocketProvider>
          </AuthProvider>
        </ToastProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
