import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import api from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useBottomInset } from '@/context/BottomInsetContext';
import { strings } from '@/lib/strings';
import SettingsCategoryHeader from '@/components/settings/SettingsCategoryHeader';
import AnimatedSwitch from '@/components/ui/AnimatedSwitch';

type PrivacyKey = 'privateProfile' | 'directMessages' | 'shareActivity';

// Port of settings/page.tsx's "Privacy & Safety" tab — just 3 switches, already enforced
// server-side. Web also declares (but never renders) a follow-requests list state on
// this page; the real one lives in the Notifications page/bell (NotificationRow.tsx),
// already ported in Faz 4 — nothing to add here for that.
//
// Each Switch's `value` is driven by local state, not `user.settings` directly — on
// device, routing every tap through `updateUser` (AuthContext, read broadly across the
// app) made the native toggle animation stutter/feel unresponsive, since that triggers a
// much wider re-render than this one row needs. Local state keeps the tap-to-visual-
// feedback path cheap and isolated to this screen; the PATCH + AuthContext sync still
// happen, just without gating the animation on them.
export default function SettingsPrivacyScreen() {
  const { user, updateUser } = useAuth();
  const bottomInset = useBottomInset();

  const [values, setValues] = useState({
    privateProfile: user?.settings?.privateProfile ?? false,
    directMessages: user?.settings?.directMessages ?? true,
    shareActivity: user?.settings?.shareActivity ?? true,
  });

  if (!user) return null;

  const handleToggle = async (key: PrivacyKey) => {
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

  const rows: { key: PrivacyKey; label: string; desc: string }[] = [
    { key: 'privateProfile', label: strings.privateProfile, desc: strings.privateProfileDesc },
    { key: 'directMessages', label: strings.allowDms, desc: strings.allowDmsDesc },
    { key: 'shareActivity', label: strings.shareActivity, desc: strings.shareActivityDesc },
  ];

  return (
    <View className="flex-1 bg-zinc-950">
      <SettingsCategoryHeader label={strings.privacySafety} />
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: bottomInset + 16, gap: 24 }}
      >
        {rows.map((row) => (
          <View key={row.key} className="flex-row items-center justify-between gap-4">
            <View className="flex-1">
              <Text className="mb-1 font-bold text-white">{row.label}</Text>
              <Text className="text-sm text-zinc-400">{row.desc}</Text>
            </View>
            <AnimatedSwitch value={values[row.key]} onValueChange={() => handleToggle(row.key)} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
