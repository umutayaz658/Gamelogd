import { useEffect, useState } from 'react';
import { Bell, Bookmark, LogOut, MessageSquare, PlusCircle, Search, Settings, User } from 'lucide-react-native';
import { Dimensions, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useAuth } from '@/context/AuthContext';
import { useNotifications } from '@/context/NotificationContext';
import { getImageUrl } from '@/lib/utils';
import { strings } from '@/lib/strings';
import Avatar from '@/components/ui/Avatar';
import LogGameModal from '@/components/game/LogGameModal';

const ANIMATION_DURATION = 300;
const PANEL_WIDTH = Math.min(Dimensions.get('window').width * 0.8, 320);

interface AccountDrawerProps {
  visible: boolean;
  onClose: () => void;
}

interface MenuItem {
  key: string;
  label: string;
  Icon: typeof Bell;
  badge?: number;
  onPress: () => void;
}

// Mirrors frontend/src/components/MobileSidebarDrawer.tsx — left slide, 80%-width-
// capped-at-320px panel, dark backdrop, and now its full LeftSidebarContent menu too
// (Explore/Notifications/Messages/Bookmarks/Profile/Settings + Log Game), not the
// cut-down Bookmarks+Profile-only version Faz 1 plan decision 7 shipped. Web keeps those
// items despite having its own bottom tab bar for the same three — matching that here
// instead of re-litigating the redundancy. Settings still has no screen (Faz 7) —
// rendered with full visual fidelity but inert on tap, same stub pattern as Faz 1's
// message button before composer existed. The user/organisation/project search
// (EntitySearch) that briefly lived here moved to the top of explore.tsx instead — the
// Explore entry above (and web's own) is a magnifying glass now specifically because
// that's where it points.
export default function AccountDrawer({ visible, onClose }: AccountDrawerProps) {
  const { user, logout } = useAuth();
  const { unreadNotifications, unreadMessages } = useNotifications();
  const [isMounted, setIsMounted] = useState(visible);
  const [logModalVisible, setLogModalVisible] = useState(false);
  const progress = useSharedValue(0);

  // Mount immediately when `visible` turns true — a direct render-phase state adjustment
  // (React's documented pattern for reacting to a prop change), not a side effect.
  if (visible && !isMounted) {
    setIsMounted(true);
  }

  useEffect(() => {
    if (visible) {
      progress.value = withTiming(1, { duration: ANIMATION_DURATION });
      return undefined;
    }

    progress.value = withTiming(0, { duration: ANIMATION_DURATION });
    const timeout = setTimeout(() => setIsMounted(false), ANIMATION_DURATION);
    return () => clearTimeout(timeout);
  }, [visible, progress]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: progress.value * 0.6 }));
  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (progress.value - 1) * PANEL_WIDTH }],
  }));

  if (!user) return null;

  const handleLogout = () => {
    onClose();
    logout();
  };

  const navigateTo = (href: string) => {
    onClose();
    router.push(href as never);
  };

  // Deferred past the drawer's own close animation — opening LogGameModal (its own
  // native Modal) in the same tick would briefly stack two translucent backdrops while
  // this one is still animating out.
  const handleLogGame = () => {
    onClose();
    setTimeout(() => setLogModalVisible(true), ANIMATION_DURATION);
  };

  const menuItems: MenuItem[] = [
    { key: 'explore', label: strings.explore, Icon: Search, onPress: () => navigateTo('/explore') },
    { key: 'notifications', label: strings.notifications, Icon: Bell, badge: unreadNotifications, onPress: () => navigateTo('/notifications') },
    { key: 'messages', label: strings.messages, Icon: MessageSquare, badge: unreadMessages, onPress: () => navigateTo('/messages') },
    { key: 'bookmarks', label: strings.bookmarks, Icon: Bookmark, onPress: () => navigateTo('/bookmarks') },
    { key: 'profile', label: strings.viewProfile, Icon: User, onPress: () => navigateTo(`/${user.username}`) },
    // No screen yet (Faz 7) — visually identical row, tap is a no-op.
    { key: 'settings', label: strings.settings, Icon: Settings, onPress: () => {} },
  ];

  return (
    <>
      {isMounted && (
        <Modal visible transparent animationType="none" onRequestClose={onClose}>
          <View style={{ flex: 1 }}>
            <Animated.View style={[{ flex: 1, backgroundColor: '#000000' }, backdropStyle]}>
              <Pressable style={{ flex: 1 }} onPress={onClose} />
            </Animated.View>

            <Animated.View
              style={[{ position: 'absolute', left: 0, top: 0, bottom: 0, width: PANEL_WIDTH }, panelStyle]}
              className="border-r border-zinc-800 bg-zinc-950"
            >
              <Pressable
                onPress={() => navigateTo(`/${user.username}`)}
                className="flex-row items-center gap-3 border-b border-zinc-800 p-4"
              >
                <Avatar
                  uri={getImageUrl(user.avatar, user.real_name || user.username)}
                  className="h-11 w-11 rounded-full bg-zinc-700"
                />
                <View className="flex-shrink">
                  <Text numberOfLines={1} className="text-sm font-bold text-white">
                    {user.real_name || user.username}
                  </Text>
                  <Text numberOfLines={1} className="text-xs text-zinc-400">
                    @{user.username.toLowerCase()}
                  </Text>
                </View>
              </Pressable>

              <ScrollView className="flex-1 p-2">
                {menuItems.map((item) => (
                  <Pressable key={item.key} onPress={item.onPress} className="flex-row items-center gap-4 rounded-xl px-4 py-3">
                    <View>
                      <item.Icon size={20} color="#a1a1aa" />
                      {!!item.badge && item.badge > 0 && (
                        <View className="absolute -right-2 -top-1 h-4 min-w-4 items-center justify-center rounded-full border-2 border-zinc-950 bg-emerald-600 px-0.5">
                          <Text
                            style={{
                              height: 14,
                              lineHeight: 14,
                              fontSize: 9,
                              fontWeight: 'bold',
                              color: '#ffffff',
                              textAlign: 'center',
                              textAlignVertical: 'center',
                              includeFontPadding: false,
                            }}
                          >
                            {item.badge > 9 ? '9+' : item.badge}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text className="text-base font-medium text-zinc-400">{item.label}</Text>
                  </Pressable>
                ))}

                <Pressable
                  onPress={handleLogGame}
                  className="mt-4 flex-row items-center gap-4 rounded-xl bg-emerald-600 px-4 py-3"
                >
                  <PlusCircle size={20} color="#ffffff" />
                  <Text className="text-base font-bold text-white">{strings.logGame}</Text>
                </Pressable>
              </ScrollView>

              <Pressable onPress={handleLogout} className="m-2 flex-row items-center gap-3 rounded-xl px-4 py-3">
                <LogOut size={16} color="#f43f5e" />
                <Text className="text-sm text-rose-500">{strings.logOut}</Text>
              </Pressable>
            </Animated.View>
          </View>
        </Modal>
      )}

      <LogGameModal visible={logModalVisible} onClose={() => setLogModalVisible(false)} />
    </>
  );
}
