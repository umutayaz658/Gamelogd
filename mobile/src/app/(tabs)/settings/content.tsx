import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import AnimatedSwitch from '@/components/ui/AnimatedSwitch';

type ContentKey = 'blurSpoilers' | 'matureContent';

// Port of settings/page.tsx's "Content Preferences" tab — 2 switches, same optimistic-
// local-state pattern as privacy.tsx (see that file's own notes on why).
export default function SettingsContentScreen() {
  const { user, updateUser } = useAuth();
  const bottomInset = useBottomInset();

  const [values, setValues] = useState({
    blurSpoilers: user?.settings?.blurSpoilers ?? true,
    matureContent: user?.settings?.matureContent ?? false,
  });

  if (!user) return null;

  const handleToggle = async (key: ContentKey) => {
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

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.contentPreferences} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 24 }}
      >
        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <Text className="mb-1 font-bold text-emerald-400">{strings.blurSpoilers}</Text>
            <Text className="text-sm text-zinc-400">{strings.blurSpoilersDesc}</Text>
          </View>
          <AnimatedSwitch value={values.blurSpoilers} onValueChange={() => handleToggle('blurSpoilers')} />
        </View>

        <View className="flex-row items-center justify-between gap-4">
          <View className="flex-1">
            <Text className="mb-1 font-bold text-white">{strings.showMatureContent}</Text>
            <Text className="text-sm text-zinc-400">{strings.showMatureContentDesc}</Text>
          </View>
          <AnimatedSwitch value={values.matureContent} onValueChange={() => handleToggle('matureContent')} />
        </View>
      </ScrollView>
    </View>
  );
}
