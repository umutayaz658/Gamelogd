import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { Eye, EyeOff, Gamepad2 } from 'lucide-react-native';
import useSWR from 'swr';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { Image } from '@/components/ui/Image';
import api, { fetcher } from '@/lib/api';
import { strings } from '@/lib/strings';
import { User } from '@/types';

interface SteamStatus {
  is_playing: boolean;
  game_title: string | null;
  steam_appid: number | null;
  cover_image: string | null;
}

interface CurrentlyPlayingWidgetProps {
  profileUser: User;
  isOwnProfile: boolean;
  canView: boolean;
  onUpdate: (patch: Partial<User>) => void;
}

const FALLBACK_COVER = 'https://images.unsplash.com/photo-1511512578047-dfb367046420?q=80&w=2071&auto=format&fit=crop';

// Mirrors ProfileClient.tsx's mobile-only compact "Currently Playing" chip — including
// the owner-only Eye/EyeOff privacy toggle, which was missing from web's OWN mobile view
// too (only its desktop sidebar card had it) until the same pass that built this port
// fixed it there — an oversight on web, not an intentional mobile-only omission to match.
// Sits between TopFavoritesGrid and the Game DNA accordion, same spot as web.
export default function CurrentlyPlayingWidget({ profileUser, isOwnProfile, canView, onUpdate }: CurrentlyPlayingWidgetProps) {
  const { username, steam_id: steamId } = profileUser;
  const { data: steamStatus, isLoading, mutate } = useSWR<SteamStatus>(
    canView && steamId ? `/users/${username}/steam-status/` : null,
    fetcher
  );
  // `optimisticPrivate` only exists for the brief window of an in-flight PATCH — once it
  // resolves, `onUpdate` has already set the real value on `profileUser`, so clearing
  // this back to null lets that prop (the single source of truth otherwise) take back
  // over instead of keeping a second, separately-synced copy of the same boolean.
  const [optimisticPrivate, setOptimisticPrivate] = useState<boolean | null>(null);
  const [isUpdatingPrivacy, setIsUpdatingPrivacy] = useState(false);
  const isPrivate = optimisticPrivate ?? !!profileUser.settings?.steamStatusPrivate;

  const togglePrivacy = async () => {
    const next = !isPrivate;
    setOptimisticPrivate(next);
    setIsUpdatingPrivacy(true);
    try {
      const updatedSettings = { ...(profileUser.settings || {}), steamStatusPrivate: next };
      const res = await api.patch('/users/me/', { settings: updatedSettings });
      onUpdate(res.data);
      mutate();
    } catch (err) {
      console.error('Failed to update Steam status privacy:', err);
      // No explicit revert needed — falling back to `profileUser.settings` below (once
      // this is cleared) already shows the pre-toggle value, since onUpdate was never
      // reached on this path.
    } finally {
      setIsUpdatingPrivacy(false);
      setOptimisticPrivate(null);
    }
  };

  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(0.4, { duration: 800 }), -1, true);
  }, [pulse]);
  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const privacyToggle =
    isOwnProfile && steamId ? (
      <Pressable onPress={togglePrivacy} disabled={isUpdatingPrivacy} hitSlop={8} className="rounded-lg p-1.5">
        {isPrivate ? <EyeOff size={16} color="#71717a" /> : <Eye size={16} color="#10b981" />}
      </Pressable>
    ) : null;

  if (isLoading) {
    return (
      <View className="mx-4 mb-3 h-16 flex-row items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 px-4">
        <ActivityIndicator size="small" color="#10b981" />
        <Text className="flex-1 text-xs font-semibold text-zinc-500">{strings.currentlyPlaying}</Text>
        {privacyToggle}
      </View>
    );
  }

  if (steamStatus && steamStatus.is_playing) {
    return (
      <View className="mx-4 mb-3 h-16 flex-row items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900 pl-4 pr-2">
        <Animated.View style={[{ height: 8, width: 8, borderRadius: 4, backgroundColor: '#34d399' }, dotStyle]} />
        <Text numberOfLines={1} className="flex-1 text-sm font-bold text-white">
          {strings.playing} {steamStatus.game_title}
        </Text>
        {privacyToggle}
        <View className="h-12 w-12 overflow-hidden rounded-lg">
          <Image source={{ uri: steamStatus.cover_image || FALLBACK_COVER }} style={{ flex: 1 }} contentFit="cover" />
        </View>
      </View>
    );
  }

  return (
    <View className="mx-4 mb-3 h-16 flex-row items-center gap-3 rounded-2xl border border-dashed border-zinc-800 bg-zinc-900 px-4">
      <Gamepad2 size={20} color="#71717a" style={{ opacity: 0.4 }} />
      <Text className="text-xs font-bold uppercase tracking-wider text-zinc-500">{strings.notPlaying}</Text>
      {isOwnProfile && !steamId && (
        // Settings (Steam connect) is a Faz 7 screen — not built yet, same "render
        // faithfully, wire later" treatment as other not-yet-built destinations.
        <Text className="ml-auto text-[11px] font-semibold text-emerald-500">{strings.connectSteamAccount}</Text>
      )}
      {isOwnProfile && !!steamId && <View className="ml-auto">{privacyToggle}</View>}
    </View>
  );
}
