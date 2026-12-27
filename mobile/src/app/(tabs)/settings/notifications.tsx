import { useCallback, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Bell, BellOff, BellRing } from 'lucide-react-native';
import type { PermissionStatus } from 'expo-notifications';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { getPushPermissionStatus, registerPushToken } from '@/lib/pushNotifications';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import AnimatedSwitch from '@/components/ui/AnimatedSwitch';

type NotificationKey = 'newFollowers' | 'mentions';

// Port of settings/page.tsx's "Notifications" tab — newFollowers/mentions switches, same
// optimistic-local-state pattern as privacy.tsx/content.tsx. `jobAlerts` existed on web
// too but was removed from both (2026-12-26) — it was never wired to any real
// notification type, and the job-board feature it refers to isn't live anywhere yet.
//
// The permission-status row above the switches has no web equivalent — push itself is
// mobile-only, so there's nothing there to "port"; this is a new, clearly-scoped
// addition the user explicitly approved (unlike an unapproved deviation, this doesn't
// need a web-parity justification).
export default function SettingsNotificationsScreen() {
  const { user, updateUser } = useAuth();
  const bottomInset = useBottomInset();
  const [permissionStatus, setPermissionStatus] = useState<PermissionStatus | 'unsupported' | null>(null);

  useFocusEffect(
    useCallback(() => {
      getPushPermissionStatus().then(setPermissionStatus);
    }, [])
  );

  const [values, setValues] = useState({
    newFollowers: user?.settings?.newFollowers ?? true,
    mentions: user?.settings?.mentions ?? true,
  });

  if (!user) return null;

  const handleToggle = async (key: NotificationKey) => {
    const next = !values[key];
    setValues((prev) => ({ ...prev, [key]: next }));
    const updatedSettings = { ...user.settings, [key]: next };
    try {
      await api.patch('/users/me/', { settings: updatedSettings });
      updateUser({ ...user, settings: updatedSettings });
    } catch {
      setValues((prev) => ({ ...prev, [key]: !next }));
    }
  };

  const handleEnablePush = async () => {
    if (permissionStatus === 'denied') {
      // iOS (and Android 13+) only ever show the system permission dialog once —
      // requestPermissionsAsync() silently no-ops after a denial, so the only way
      // forward is the app's own OS settings page.
      Linking.openSettings();
      return;
    }
    await registerPushToken();
    setPermissionStatus(await getPushPermissionStatus());
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.notifications} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 24 }}
      >
        {permissionStatus === 'granted' ? (
          <View className="flex-row items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
            <Bell size={20} color="#10b981" />
            <Text className="flex-1 font-medium text-white">{strings.pushEnabled}</Text>
          </View>
        ) : permissionStatus === 'denied' ? (
          <Pressable
            onPress={handleEnablePush}
            className="flex-row items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4"
          >
            <BellOff size={20} color="#71717a" />
            <View className="flex-1">
              <Text className="font-medium text-white">{strings.pushDisabled}</Text>
              <Text className="text-xs text-zinc-500">{strings.pushOpenSettings}</Text>
            </View>
          </Pressable>
        ) : permissionStatus === 'undetermined' ? (
          <Pressable
            onPress={handleEnablePush}
            className="flex-row items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4"
          >
            <BellRing size={20} color="#34d399" />
            <Text className="flex-1 font-medium text-emerald-400">{strings.pushEnablePrompt}</Text>
          </Pressable>
        ) : null}

        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <Text className="mb-1 font-bold text-white">{strings.newFollowers}</Text>
            <Text className="text-sm text-zinc-400">{strings.newFollowersDesc}</Text>
          </View>
          <AnimatedSwitch value={values.newFollowers} onValueChange={() => handleToggle('newFollowers')} />
        </View>

        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <Text className="mb-1 font-bold text-white">{strings.mentions}</Text>
            <Text className="text-sm text-zinc-400">{strings.mentionsDesc}</Text>
          </View>
          <AnimatedSwitch value={values.mentions} onValueChange={() => handleToggle('mentions')} />
        </View>
      </ScrollView>
    </View>
  );
}
